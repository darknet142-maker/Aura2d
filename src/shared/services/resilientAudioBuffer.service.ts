/**
 * Moteur de mise en mémoire tampon audio résiliente (Anti-Sauts & Anti-Microcoupures DROP).
 *
 * Pourquoi les flux audio sautent sur connexion mobile instable :
 * - Avec `preload="metadata"`, le navigateur demande de petits segments HTTP Range (~5-10s).
 * - Quand la connexion coupe ou perd des paquets pendant un Range OGG/OPUS/VBR, le décodeur
 *   resynchronise sur une page suivante -> sauts audibles de 10s -> 24s -> 38s.
 *
 * Solution de niveau Spotify / Apple Music :
 * 1. Téléchargement complet du titre en arrière-plan vers un Blob RAM (cache LRU borné à 6 titres / 45 Mo)
 *    avec reprises automatiques (backoff exponentiel, 3 tentatives) sur une seule requête propre.
 * 2. Dès que le Blob RAM est prêt (ou en cas de décrochage `stalled`/`waiting` ou saut détecté),
 *    bascule transparente à la milliseconde exacte sur le Blob local en mémoire -> 0 coupure, 0 saut.
 * 3. Préchargement intelligent du titre suivant en arrière-plan pour des enchaînements instantanés.
 * 4. Détecteur anti-saut pur : repère un bond anormal du curseur (> 2,5 s sans action utilisateur)
 *    et renvoie la position exacte de récupération.
 */

export interface CachedRamAudioEntry {
  url: string;
  blobUrl: string;
  sizeBytes: number;
  cachedAtMs: number;
  lastUsedMs: number;
}

const MAX_RAM_TRACKS = 6;
const MAX_RAM_TOTAL_BYTES = 45 * 1024 * 1024; // 45 Mo max en RAM
const MAX_SINGLE_TRACK_BYTES = 28 * 1024 * 1024; // Garde-fou (évite de saturer sur un WAV géant)
const FETCH_RETRY_DELAYS_MS = [350, 1100, 2400];

const ramCache = new Map<string, CachedRamAudioEntry>();
const inFlightPrefetches = new Map<string, Promise<string | null>>();

function getTotalRamBytes(): number {
  let total = 0;
  for (const entry of ramCache.values()) {
    total += entry.sizeBytes;
  }
  return total;
}

function evictLruIfNeeded(protectedUrl?: string): void {
  while (
    ramCache.size > MAX_RAM_TRACKS ||
    getTotalRamBytes() > MAX_RAM_TOTAL_BYTES
  ) {
    let oldestKey: string | null = null;
    let oldestTs = Infinity;
    for (const [key, entry] of ramCache.entries()) {
      if (key === protectedUrl) continue;
      if (entry.lastUsedMs < oldestTs) {
        oldestTs = entry.lastUsedMs;
        oldestKey = key;
      }
    }
    if (!oldestKey) break;
    const evicted = ramCache.get(oldestKey);
    if (evicted) {
      try {
        URL.revokeObjectURL(evicted.blobUrl);
      } catch {
        // Ignore revoke error
      }
      ramCache.delete(oldestKey);
    }
  }
}

export function isCacheableRemoteAudioUrl(url: string | undefined | null): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) return false;
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/')
  );
}

/**
 * Retourne instantanément l'URL `blob:` en RAM si ce titre est déjà intégralement tamponné.
 */
export function getCachedRamBlobUrl(remoteUrl: string | undefined | null): string | null {
  if (!remoteUrl) return null;
  const entry = ramCache.get(remoteUrl);
  if (!entry) return null;
  entry.lastUsedMs = Date.now();
  return entry.blobUrl;
}

/**
 * Vérifie si un téléchargement RAM est déjà en cours pour cette URL.
 */
export function getInFlightRamPrefetch(remoteUrl: string): Promise<string | null> | null {
  return inFlightPrefetches.get(remoteUrl) ?? null;
}

function waitMs(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Télécharge le fichier audio complet en RAM avec reprise automatique (3 tentatives).
 * Déduplique les appels concurrents pour la même URL.
 */
export function prefetchTrackToRamBuffer(
  remoteUrl: string,
  options?: { signal?: AbortSignal; isNextTrackPrewarm?: boolean }
): Promise<string | null> {
  if (!isCacheableRemoteAudioUrl(remoteUrl)) return Promise.resolve(null);
  if (typeof window === 'undefined' || typeof fetch !== 'function' || typeof URL.createObjectURL !== 'function') {
    return Promise.resolve(null);
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return Promise.resolve(null);
  }

  // En mode économiseur de données OS, on tamponne la piste courante mais on évite le préchargement spéculatif du titre suivant
  if (options?.isNextTrackPrewarm) {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) {
      return Promise.resolve(null);
    }
  }

  const existing = getCachedRamBlobUrl(remoteUrl);
  if (existing) return Promise.resolve(existing);

  const pending = inFlightPrefetches.get(remoteUrl);
  if (pending) return pending;

  const task = (async (): Promise<string | null> => {
    for (let attempt = 0; attempt <= FETCH_RETRY_DELAYS_MS.length; attempt += 1) {
      if (options?.signal?.aborted) return null;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

      try {
        const res = await fetch(remoteUrl, {
          method: 'GET',
          mode: remoteUrl.startsWith('/') ? 'same-origin' : 'cors',
          credentials: remoteUrl.startsWith('/') ? 'include' : 'omit',
          cache: 'default',
          signal: options?.signal,
        });

        if (!res.ok) {
          if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
            return null;
          }
          throw new Error(`HTTP ${res.status}`);
        }

        const contentLenHeader = res.headers.get('content-length');
        const declaredLen = contentLenHeader ? Number(contentLenHeader) : 0;
        if (declaredLen > MAX_SINGLE_TRACK_BYTES) {
          return null;
        }

        const mime = (res.headers.get('content-type') || '').toLowerCase();
        // Vérifie que la réponse est bien un flux audio (évite de cacher une page HTML d'erreur)
        if (mime && (mime.includes('text/html') || mime.includes('application/json'))) {
          return null;
        }

        const arrayBuf = await res.arrayBuffer();
        if (options?.signal?.aborted) return null;
        if (!arrayBuf || arrayBuf.byteLength < 1024 || arrayBuf.byteLength > MAX_SINGLE_TRACK_BYTES) {
          return null;
        }

        const blob = new Blob([arrayBuf], { type: mime || 'audio/ogg' });
        const blobUrl = URL.createObjectURL(blob);
        const now = Date.now();
        const prev = ramCache.get(remoteUrl);
        if (prev) {
          try {
            URL.revokeObjectURL(prev.blobUrl);
          } catch {
            // Ignore
          }
        }
        ramCache.set(remoteUrl, {
          url: remoteUrl,
          blobUrl,
          sizeBytes: blob.size,
          cachedAtMs: now,
          lastUsedMs: now,
        });
        evictLruIfNeeded(remoteUrl);
        return blobUrl;
      } catch {
        if (attempt < FETCH_RETRY_DELAYS_MS.length && !options?.signal?.aborted) {
          await waitMs(FETCH_RETRY_DELAYS_MS[attempt], options?.signal);
        }
      }
    }
    return null;
  })();

  inFlightPrefetches.set(remoteUrl, task);
  task.finally(() => {
    if (inFlightPrefetches.get(remoteUrl) === task) {
      inFlightPrefetches.delete(remoteUrl);
    }
  });

  return task;
}

/**
 * Libère tous les Blobs RAM (ex. déconnexion ou réinitialisation tests).
 */
export function clearRamAudioBuffers(): void {
  for (const entry of ramCache.values()) {
    try {
      URL.revokeObjectURL(entry.blobUrl);
    } catch {
      // Ignore
    }
  }
  ramCache.clear();
  inFlightPrefetches.clear();
}

export function getRamAudioBufferStats(): { count: number; totalBytes: number } {
  return {
    count: ramCache.size,
    totalBytes: getTotalRamBytes(),
  };
}

/**
 * Détecteur pur de saut intempestif du curseur audio (ex. 10s -> 24s sur coupure Range/OGG).
 * Retourne `{ jumped: true, recoverToSec }` si la tête de lecture a bondi anormalement vers l'avant
 * sans action utilisateur ni boucle Drop.
 */
export function detectSpuriousForwardJump(params: {
  prevTimeSec: number;
  nextTimeSec: number;
  elapsedWallMs: number;
  isIntentionalSeek: boolean;
  isDropMode: boolean;
  durationSec: number;
}): { jumped: boolean; recoverToSec: number } {
  const { prevTimeSec, nextTimeSec, elapsedWallMs, isIntentionalSeek, isDropMode, durationSec } =
    params;

  if (
    isIntentionalSeek ||
    isDropMode ||
    !Number.isFinite(prevTimeSec) ||
    !Number.isFinite(nextTimeSec) ||
    prevTimeSec < 0 ||
    nextTimeSec <= prevTimeSec
  ) {
    return { jumped: false, recoverToSec: nextTimeSec };
  }

  // Si l'onglet était en arrière-plan (wall-clock > 4s), le progrès normal correspond au temps écoulé
  const expectedDeltaSec = Math.max(0.25, Math.min(12, elapsedWallMs / 1000));
  const actualDeltaSec = nextTimeSec - prevTimeSec;
  const excessJumpSec = actualDeltaSec - expectedDeltaSec;

  // Un bond net de plus de 2,5 secondes au-delà du temps réel écoulé est un saut décodeur/réseau anormal
  if (excessJumpSec > 2.5 && nextTimeSec < Math.max(0, durationSec - 0.5)) {
    const safeTarget = Math.max(
      0,
      Math.min(
        Math.max(0, durationSec - 0.5),
        prevTimeSec + Math.min(0.35, Math.max(0.05, elapsedWallMs / 1000))
      )
    );
    return { jumped: true, recoverToSec: Number(safeTarget.toFixed(2)) };
  }

  return { jumped: false, recoverToSec: nextTimeSec };
}
