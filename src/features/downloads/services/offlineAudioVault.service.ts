/**
 * Coffre Audio Hors-Ligne Chiffré & Auto-Destructeur DROP-SEALED-V2 (`DRP2`).
 * Protection stricte des auteurs et ayants droit :
 * - Aucun fichier audio (.mp3, .wav, .opus) ne quitte jamais l'application vers le disque OS.
 * - Stockage exclusif en conteneur propriétaire opaque `DRP2` (`application/x-drop-sealed-drm`)
 *   chiffré AES-256-GCM avec clé `CryptoKey` non-extractible (`extractable: false`) en IndexedDB.
 * - Liaison cryptographique AAD (`origin | userId | trackId | expiresAtMs`) : toute copie hors
 *   de l'application, changement de compte, altération d'octets ou dépassement TTL (14 jours)
 *   déclenche l'auto-destruction immédiate (effacement mémoire à zéro + purge IndexedDB + clé).
 */

const VAULT_DB_NAME = 'drop_encrypted_offline_vault_v1';
const VAULT_STORE = 'encrypted_tracks';
const OFFLINE_TTL_MS = 14 * 86_400_000;

export const DROP_SEALED_MAGIC = new Uint8Array([0x44, 0x52, 0x50, 0x32]); // "DRP2"
export const DROP_SEALED_VERSION = 2;
export const DROP_SEALED_HEADER_BYTES = 4 + 1 + 16 + 12; // magic(4) + ver(1) + salt(16) + iv(12) = 33
export const DROP_SEALED_MIME = 'application/x-drop-sealed-drm';

export interface EncryptedVaultRecord {
  trackId: string;
  format: 'DROP-SEALED-V2';
  mimeType: string;
  containerMimeType: typeof DROP_SEALED_MIME;
  audioQualityTier?: 'FLAC_LOSSLESS' | 'OPUS_192' | 'OPUS_128' | 'OPUS_64';
  byteLength: number;
  iv: Uint8Array;
  salt: Uint8Array;
  sealedContainer: ArrayBuffer;
  key: CryptoKey;
  origin: string;
  boundUserId: string;
  downloadedAtMs: number;
  expiresAtMs: number;
}

export interface OfflineVaultTrackSummary {
  trackId: string;
  format: 'DROP-SEALED-V2';
  mimeType: string;
  audioQualityTier?: 'FLAC_LOSSLESS' | 'OPUS_192' | 'OPUS_128' | 'OPUS_64';
  byteLength: number;
  downloadedAtIso: string;
  expiresAtIso: string;
  isExpired: boolean;
}

function getCryptoSubtle(): SubtleCrypto {
  const c = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (!c?.subtle) {
    throw new Error('Web Crypto API (HTTPS requis) indisponible pour le chiffrement DRM hors-ligne.');
  }
  return c.subtle;
}

function getRandomBytes(length: number): Uint8Array {
  const arr = new Uint8Array(length);
  globalThis.crypto.getRandomValues(arr);
  return arr;
}

function getCurrentOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'drop://app-origin';
}

export function buildVaultAad(params: {
  origin: string;
  boundUserId: string;
  trackId: string;
  expiresAtMs: number;
  saltHex: string;
}): Uint8Array {
  const raw = `DRP2|${params.origin}|${params.boundUserId}|${params.trackId}|${params.expiresAtMs}|${params.saltHex}`;
  return new TextEncoder().encode(raw);
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function hasValidDropSealedHeader(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength <= DROP_SEALED_HEADER_BYTES) return false;
  const view = new Uint8Array(buffer, 0, 5);
  return (
    view[0] === DROP_SEALED_MAGIC[0] &&
    view[1] === DROP_SEALED_MAGIC[1] &&
    view[2] === DROP_SEALED_MAGIC[2] &&
    view[3] === DROP_SEALED_MAGIC[3] &&
    view[4] === DROP_SEALED_VERSION
  );
}

/**
 * Scelle un buffer audio en conteneur propriétaire `DRP2` chiffré AES-256-GCM.
 * Impossible à lire dans un lecteur audio externe ; lié à origin + userId + trackId + TTL.
 */
export async function encryptBufferToDropSealedContainer(params: {
  plainBytes: Uint8Array;
  trackId: string;
  boundUserId: string;
  origin?: string;
  expiresAtMs?: number;
}): Promise<{
  sealedContainer: ArrayBuffer;
  iv: Uint8Array;
  salt: Uint8Array;
  key: CryptoKey;
  origin: string;
  expiresAtMs: number;
}> {
  const subtle = getCryptoSubtle();
  const origin = params.origin || getCurrentOrigin();
  const expiresAtMs = params.expiresAtMs ?? Date.now() + OFFLINE_TTL_MS;

  const key = await subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false, // Clé strictement non-extractible
    ['encrypt', 'decrypt']
  );

  const salt = getRandomBytes(16);
  const iv = getRandomBytes(12);
  const aad = buildVaultAad({
    origin,
    boundUserId: params.boundUserId,
    trackId: params.trackId,
    expiresAtMs,
    saltHex: bytesToHex(salt),
  });

  const plainCopy = new Uint8Array(params.plainBytes.byteLength);
  plainCopy.set(params.plainBytes);

  const cipherBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource, additionalData: aad as BufferSource },
    key,
    plainCopy.buffer
  );

  // Efface immédiatement la copie en clair en mémoire
  plainCopy.fill(0);

  const cipherBytes = new Uint8Array(cipherBuffer);
  const container = new Uint8Array(DROP_SEALED_HEADER_BYTES + cipherBytes.byteLength);
  container.set(DROP_SEALED_MAGIC, 0);
  container[4] = DROP_SEALED_VERSION;
  container.set(salt, 5);
  container.set(iv, 21);
  container.set(cipherBytes, DROP_SEALED_HEADER_BYTES);

  return {
    sealedContainer: container.buffer,
    iv,
    salt,
    key,
    origin,
    expiresAtMs,
  };
}

/**
 * Déchiffre un conteneur `DRP2` uniquement si l'en-tête, le TTL, l'origine,
 * l'utilisateur lié et le tag d'authenticité AES-GCM sont 100 % valides.
 * En cas d'anomalie, zéro-remplit immédiatement le conteneur (auto-destruction mémoire).
 */
export async function decryptDropSealedContainer(params: {
  sealedContainer: ArrayBuffer;
  key: CryptoKey;
  trackId: string;
  boundUserId: string;
  expectedUserId: string;
  origin: string;
  expectedOrigin?: string;
  expiresAtMs: number;
  nowMs?: number;
}): Promise<
  | { ok: true; plainBuffer: ArrayBuffer }
  | { ok: false; destroyed: true; reason: 'EXPIRED' | 'ORIGIN_MISMATCH' | 'USER_MISMATCH' | 'TAMPERED_OR_INVALID' }
> {
  const destroyInMemory = () => {
    try {
      new Uint8Array(params.sealedContainer).fill(0);
    } catch {
      // Ignore if detached
    }
  };

  const now = params.nowMs ?? Date.now();
  const expectedOrigin = params.expectedOrigin || getCurrentOrigin();

  if (now > params.expiresAtMs) {
    destroyInMemory();
    return { ok: false, destroyed: true, reason: 'EXPIRED' };
  }
  if (params.origin !== expectedOrigin) {
    destroyInMemory();
    return { ok: false, destroyed: true, reason: 'ORIGIN_MISMATCH' };
  }
  if (params.expectedUserId && params.boundUserId && params.boundUserId !== params.expectedUserId) {
    destroyInMemory();
    return { ok: false, destroyed: true, reason: 'USER_MISMATCH' };
  }
  if (!hasValidDropSealedHeader(params.sealedContainer)) {
    destroyInMemory();
    return { ok: false, destroyed: true, reason: 'TAMPERED_OR_INVALID' };
  }

  try {
    const subtle = getCryptoSubtle();
    const fullView = new Uint8Array(params.sealedContainer);
    const salt = new Uint8Array(fullView.slice(5, 21));
    const iv = new Uint8Array(fullView.slice(21, 33));
    const ciphertext = new Uint8Array(fullView.slice(DROP_SEALED_HEADER_BYTES));

    const aad = buildVaultAad({
      origin: expectedOrigin,
      boundUserId: params.expectedUserId || params.boundUserId,
      trackId: params.trackId,
      expiresAtMs: params.expiresAtMs,
      saltHex: bytesToHex(salt),
    });

    const plainBuffer = await subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource, additionalData: aad as BufferSource },
      params.key,
      ciphertext.buffer
    );
    return { ok: true, plainBuffer };
  } catch {
    destroyInMemory();
    return { ok: false, destroyed: true, reason: 'TAMPERED_OR_INVALID' };
  }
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
 * Télécharge le flux audio en mémoire vive, le scelle immédiatement en conteneur `DRP2`
 * chiffré AES-256-GCM (clé non-extractible) et le stocke exclusivement dans IndexedDB.
 * Ne génère JAMAIS de téléchargement fichier sur le système de fichiers utilisateur.
 */
export async function downloadAndEncryptTrackOffline(params: {
  trackId: string;
  audioUrl: string;
  userId?: string;
  authToken?: string | null;
  audioQualityTier?: 'FLAC_LOSSLESS' | 'OPUS_192' | 'OPUS_128' | 'OPUS_64';
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}): Promise<OfflineVaultTrackSummary> {
  getCryptoSubtle();

  const headers: Record<string, string> = {};
  if (params.authToken) {
    headers.Authorization = `Bearer ${params.authToken}`;
  }
  const response = await fetch(params.audioUrl, { signal: params.signal, headers });
  if (!response.ok) {
    throw new Error(`Impossible de sceller le média hors-ligne (HTTP ${response.status}).`);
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

  const boundUserId = params.userId || 'drop-local-session';
  const nowMs = Date.now();
  const sealed = await encryptBufferToDropSealedContainer({
    plainBytes: rawBytes,
    trackId: params.trackId,
    boundUserId,
    expiresAtMs: nowMs + OFFLINE_TTL_MS,
  });

  // Zéro-remplissage immédiat des octets audio en clair en mémoire vive
  rawBytes.fill(0);

  const record: EncryptedVaultRecord = {
    trackId: params.trackId,
    format: 'DROP-SEALED-V2',
    mimeType,
    containerMimeType: DROP_SEALED_MIME,
    audioQualityTier: params.audioQualityTier,
    byteLength: sealed.sealedContainer.byteLength,
    iv: sealed.iv,
    salt: sealed.salt,
    sealedContainer: sealed.sealedContainer,
    key: sealed.key,
    origin: sealed.origin,
    boundUserId,
    downloadedAtMs: nowMs,
    expiresAtMs: sealed.expiresAtMs,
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
    format: record.format,
    mimeType: record.mimeType,
    audioQualityTier: record.audioQualityTier,
    byteLength: record.byteLength,
    downloadedAtIso: new Date(record.downloadedAtMs).toISOString(),
    expiresAtIso: new Date(record.expiresAtMs).toISOString(),
    isExpired: false,
  };
}

/**
 * Auto-destruction immédiate d'une piste du coffre (effacement + suppression IndexedDB).
 */
export async function selfDestructVaultEntry(trackId: string): Promise<void> {
  await removeOfflineTrackFromVault(trackId);
}

/**
 * Déchiffre une piste hors-ligne `DRP2` exclusivement en mémoire vive pour la lecture interne.
 * Toute anomalie (expiration, mauvaise origine, changement de compte, altération) déclenche
 * l'auto-destruction immédiate de l'entrée du coffre.
 */
export async function openDecryptedOfflineTrackUrl(
  trackId: string,
  expectedUserId?: string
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

  // Ancien enregistrement non-DRP2 → auto-destruction immédiate par sécurité
  if (record.format !== 'DROP-SEALED-V2' || !record.sealedContainer) {
    await selfDestructVaultEntry(trackId);
    return null;
  }

  const decrypted = await decryptDropSealedContainer({
    sealedContainer: record.sealedContainer,
    key: record.key,
    trackId: record.trackId,
    boundUserId: record.boundUserId,
    expectedUserId: expectedUserId || record.boundUserId,
    origin: record.origin,
    expiresAtMs: record.expiresAtMs,
  });

  if (!decrypted.ok) {
    await selfDestructVaultEntry(trackId);
    return null;
  }

  const blob = new Blob([decrypted.plainBuffer], { type: record.mimeType });
  const blobUrl = URL.createObjectURL(blob);
  return {
    blobUrl,
    revoke: () => {
      try {
        URL.revokeObjectURL(blobUrl);
      } catch {
        // Ignore
      }
    },
  };
}

export async function removeOfflineTrackFromVault(trackId: string): Promise<void> {
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(VAULT_STORE, 'readwrite');
      tx.objectStore(VAULT_STORE).delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // Ignore when IndexedDB unavailable
  }
}

/**
 * Purge intégrale du coffre DRM (appelée à la déconnexion, mise en pause ou suppression du compte).
 */
export async function purgeAllOfflineVaultTracks(): Promise<void> {
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(VAULT_STORE, 'readwrite');
      tx.objectStore(VAULT_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // Ignore when IndexedDB unavailable
  }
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
      format: 'DROP-SEALED-V2' as const,
      mimeType: r.mimeType,
      audioQualityTier: r.audioQualityTier,
      byteLength: r.byteLength,
      downloadedAtIso: new Date(r.downloadedAtMs).toISOString(),
      expiresAtIso: new Date(r.expiresAtMs).toISOString(),
      isExpired: now > r.expiresAtMs,
    }));
  } catch {
    return [];
  }
}
