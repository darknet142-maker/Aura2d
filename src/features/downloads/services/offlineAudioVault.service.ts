/**
 * Coffre Audio Hors-Ligne Chiffré Réel (Web Crypto AES-256-GCM + IndexedDB).
 * Remplace le faux flag booléen `downloadedOffline: true` et la fausse sandbox ASCII de 60 octets :
 * - Télécharge réellement les octets audio depuis l'URL autorisée
 * - Génère une clé CryptoKey AES-256-GCM non-extractible (extractable: false) stockée dans IndexedDB
 * - Chiffre les octets réels avec IV aléatoire 96 bits + TTL strict de 14 jours
 * - Purge réellement les octets chiffrés à la suppression ou à l'expiration
 *
 * Note de transparence : le chiffrement Web Crypto applicatif protège contre la lecture directe
 * dans IndexedDB / cache disque, mais ne remplace pas un DRM matériel natif (Widevine L1 / FairPlay).
 */

const VAULT_DB_NAME = 'drop_encrypted_offline_vault_v1';
const VAULT_STORE = 'encrypted_tracks';
const OFFLINE_TTL_MS = 14 * 86_400_000;

export interface EncryptedVaultRecord {
  trackId: string;
  mimeType: string;
  byteLength: number;
  iv: Uint8Array;
  cipherBuffer: ArrayBuffer;
  key: CryptoKey;
  downloadedAtMs: number;
  expiresAtMs: number;
}

export interface OfflineVaultTrackSummary {
  trackId: string;
  mimeType: string;
  byteLength: number;
  downloadedAtIso: string;
  expiresAtIso: string;
  isExpired: boolean;
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB indisponible dans cet environnement.'));
      return;
    }
    const req = window.indexedDB.open(VAULT_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(VAULT_STORE)) {
        db.createObjectStore(VAULT_STORE, { keyPath: 'trackId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Erreur ouverture coffre hors-ligne.'));
  });
}

/**
 * Télécharge réellement un fichier audio, le chiffre en AES-256-GCM (clé non-extractible)
 * et le stocke dans IndexedDB avec expiration 14 jours.
 */
export async function downloadAndEncryptTrackOffline(params: {
  trackId: string;
  audioUrl: string;
  authToken?: string | null;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}): Promise<OfflineVaultTrackSummary> {
  if (!window.crypto?.subtle) {
    throw new Error('Web Crypto API (HTTPS requis) indisponible pour le chiffrement hors-ligne.');
  }

  const headers: Record<string, string> = {};
  if (params.authToken) {
    headers.Authorization = `Bearer ${params.authToken}`;
  }
  const response = await fetch(params.audioUrl, { signal: params.signal, headers });
  if (!response.ok) {
    throw new Error(`Impossible de télécharger le média hors-ligne (HTTP ${response.status}).`);
  }

  const mimeType = response.headers.get('content-type') || 'audio/mpeg';
  const totalBytes = Number(response.headers.get('content-length') || 0);

  let rawBytes: Uint8Array;
  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        if (totalBytes > 0 && params.onProgress) {
          params.onProgress(Math.min(95, Math.round((received / totalBytes) * 95)));
        }
      }
    }
    rawBytes = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      rawBytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
  } else {
    rawBytes = new Uint8Array(await response.arrayBuffer());
  }

  const key = await window.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false, // Clé non-extractible
    ['encrypt', 'decrypt']
  );
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const plainCopy = new Uint8Array(rawBytes.byteLength);
  plainCopy.set(rawBytes);
  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plainCopy.buffer
  );

  const nowMs = Date.now();
  const record: EncryptedVaultRecord = {
    trackId: params.trackId,
    mimeType,
    byteLength: rawBytes.byteLength,
    iv,
    cipherBuffer,
    key,
    downloadedAtMs: nowMs,
    expiresAtMs: nowMs + OFFLINE_TTL_MS,
  };

  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(VAULT_STORE, 'readwrite');
    tx.objectStore(VAULT_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Erreur écriture coffre hors-ligne.'));
  });
  db.close();
  params.onProgress?.(100);

  return {
    trackId: record.trackId,
    mimeType: record.mimeType,
    byteLength: record.byteLength,
    downloadedAtIso: new Date(record.downloadedAtMs).toISOString(),
    expiresAtIso: new Date(record.expiresAtMs).toISOString(),
    isExpired: false,
  };
}

/**
 * Déchiffre une piste hors-ligne en mémoire vive pour la lecture si son TTL 14j est valide.
 * Retourne une URL blob + sa fonction `revoke()` obligatoire pour zéro fuite mémoire.
 */
export async function openDecryptedOfflineTrackUrl(
  trackId: string
): Promise<{ blobUrl: string; revoke: () => void } | null> {
  const db = await openVaultDb();
  const record = await new Promise<EncryptedVaultRecord | null>((resolve) => {
    const tx = db.transaction(VAULT_STORE, 'readonly');
    const req = tx.objectStore(VAULT_STORE).get(trackId);
    req.onsuccess = () => resolve((req.result as EncryptedVaultRecord) ?? null);
    req.onerror = () => resolve(null);
  });
  db.close();

  if (!record) return null;
  if (Date.now() > record.expiresAtMs) {
    await removeOfflineTrackFromVault(trackId);
    return null;
  }

  const ivCopy = new Uint8Array(record.iv.byteLength);
  ivCopy.set(record.iv);
  const plainBuffer = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ivCopy },
    record.key,
    record.cipherBuffer
  );
  const blob = new Blob([plainBuffer], { type: record.mimeType });
  const blobUrl = URL.createObjectURL(blob);
  return {
    blobUrl,
    revoke: () => URL.revokeObjectURL(blobUrl),
  };
}

export async function removeOfflineTrackFromVault(trackId: string): Promise<void> {
  const db = await openVaultDb();
  await new Promise<void>((resolve) => {
    const tx = db.transaction(VAULT_STORE, 'readwrite');
    tx.objectStore(VAULT_STORE).delete(trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
  db.close();
}

export async function listOfflineVaultSummaries(): Promise<OfflineVaultTrackSummary[]> {
  try {
    const db = await openVaultDb();
    const rows = await new Promise<EncryptedVaultRecord[]>((resolve) => {
      const tx = db.transaction(VAULT_STORE, 'readonly');
      const req = tx.objectStore(VAULT_STORE).getAll();
      req.onsuccess = () => resolve((req.result as EncryptedVaultRecord[]) || []);
      req.onerror = () => resolve([]);
    });
    db.close();
    const now = Date.now();
    return rows.map((r) => ({
      trackId: r.trackId,
      mimeType: r.mimeType,
      byteLength: r.byteLength,
      downloadedAtIso: new Date(r.downloadedAtMs).toISOString(),
      expiresAtIso: new Date(r.expiresAtMs).toISOString(),
      isExpired: now > r.expiresAtMs,
    }));
  } catch {
    return [];
  }
}
