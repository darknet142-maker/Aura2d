import crypto from 'node:crypto';
import path from 'node:path';

export type AllowedMediaKind = 'audio' | 'cover' | 'video';

export interface VerifiedMediaFile {
  ext: string;
  mimeType: string;
  kind: AllowedMediaKind;
  safeFilename: string;
}

const SAFE_MEDIA_ID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(flac|mp3|ogg|opus|m4a|aac|wav|webp|png|jpg|mp4|webm)$/i;

const MIME_BY_EXT: Record<string, string> = {
  '.flac': 'audio/flac',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.wav': 'audio/wav',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

const DANGEROUS_TEXT_MARKERS = [
  '<svg',
  '<?xml',
  '<!doctype',
  '<html',
  '<script',
  'javascript:',
  'onerror=',
  'onload=',
];

/**
 * Vérifie que les premiers octets ne contiennent aucune charge active HTML/SVG/JS polyglotte.
 */
function containsActiveMarkupPrefix(buf: Buffer): boolean {
  const head = buf.subarray(0, Math.min(buf.length, 512)).toString('utf8').toLowerCase();
  return DANGEROUS_TEXT_MARKERS.some((marker) => head.includes(marker));
}

/**
 * Détection stricte par Magic Bytes (jamais par l'extension ou le Content-Type déclaré par le client).
 */
export function detectVerifiedMediaSignature(
  buffer: Buffer,
  expectedKind: AllowedMediaKind
): VerifiedMediaFile | null {
  if (!buffer || buffer.length < 12) return null;
  if (containsActiveMarkupPrefix(buffer)) return null;

  let detected: { ext: string; mimeType: string; kind: AllowedMediaKind } | null = null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    detected = { ext: '.png', mimeType: 'image/png', kind: 'cover' };
  }
  // JPEG: FF D8 FF
  else if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    detected = { ext: '.jpg', mimeType: 'image/jpeg', kind: 'cover' };
  }
  // RIFF container: WEBP or WAV
  else if (buffer.subarray(0, 4).toString('ascii') === 'RIFF') {
    const formatTag = buffer.subarray(8, 12).toString('ascii');
    if (formatTag === 'WEBP') {
      detected = { ext: '.webp', mimeType: 'image/webp', kind: 'cover' };
    } else if (formatTag === 'WAVE') {
      detected = { ext: '.wav', mimeType: 'audio/wav', kind: 'audio' };
    }
  }
  // FLAC Master Lossless: "fLaC" (66 4C 61 43)
  else if (buffer.subarray(0, 4).toString('ascii') === 'fLaC') {
    detected = { ext: '.flac', mimeType: 'audio/flac', kind: 'audio' };
  }
  // OGG / OPUS: "OggS"
  else if (buffer.subarray(0, 4).toString('ascii') === 'OggS') {
    detected = { ext: '.ogg', mimeType: 'audio/ogg', kind: 'audio' };
  }
  // MP3: ID3 tag or MPEG frame sync (FF FB / FF F3 / FF F2)
  else if (
    buffer.subarray(0, 3).toString('ascii') === 'ID3' ||
    (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)
  ) {
    detected = { ext: '.mp3', mimeType: 'audio/mpeg', kind: 'audio' };
  }
  // ISO BMFF (MP4 / M4A): "ftyp" at byte 4
  else if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii');
    if (brand === 'M4A ' || expectedKind === 'audio') {
      detected = { ext: '.m4a', mimeType: 'audio/mp4', kind: 'audio' };
    } else {
      detected = { ext: '.mp4', mimeType: 'video/mp4', kind: 'video' };
    }
  }
  // WebM / EBML: 1A 45 DF A3
  else if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    detected = {
      ext: '.webm',
      mimeType: expectedKind === 'audio' ? 'audio/webm' : 'video/webm',
      kind: expectedKind === 'audio' ? 'audio' : 'video',
    };
  }

  if (!detected || detected.kind !== expectedKind) {
    return null;
  }

  return {
    ...detected,
    safeFilename: `${crypto.randomUUID()}${detected.ext}`,
  };
}

/**
 * Confinement canonique absolu contre tout Path Traversal (../, %2e%2e, \, null-bytes).
 */
export function resolveSafeMediaPath(
  storageRoot: string,
  requestedMediaId: string
): { valid: true; filePath: string; mimeType: string } | { valid: false; error: string } {
  if (!requestedMediaId || typeof requestedMediaId !== 'string') {
    return { valid: false, error: 'Identifiant média requis.' };
  }

  // Rejet immédiat des null bytes, séparateurs et noms non conformes au format UUID.ext
  if (
    requestedMediaId.includes('\0') ||
    requestedMediaId.includes('/') ||
    requestedMediaId.includes('\\') ||
    requestedMediaId.includes('..') ||
    !SAFE_MEDIA_ID_REGEX.test(requestedMediaId)
  ) {
    return { valid: false, error: 'Identifiant média invalide ou non autorisé.' };
  }

  const canonicalRoot = path.resolve(storageRoot);
  const candidate = path.resolve(canonicalRoot, requestedMediaId);

  if (!candidate.startsWith(canonicalRoot + path.sep)) {
    return { valid: false, error: 'Violation de périmètre de stockage bloquée.' };
  }

  const ext = path.extname(requestedMediaId).toLowerCase();
  const mimeType = MIME_BY_EXT[ext];
  if (!mimeType) {
    return { valid: false, error: 'Type de média non supporté.' };
  }

  return { valid: true, filePath: candidate, mimeType };
}

/**
 * Parseur strict d'en-tête HTTP Range (RFC 9110) — zéro NaN, zéro borne négative/inversée.
 */
export function parseHttpByteRange(
  rangeHeader: string,
  fileSize: number
):
  | { valid: true; start: number; end: number }
  | { valid: false; status: 416; contentRange: string } {
  if (fileSize <= 0) {
    return { valid: false, status: 416, contentRange: 'bytes */0' };
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match) {
    return { valid: false, status: 416, contentRange: `bytes */${fileSize}` };
  }

  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) {
    return { valid: false, status: 416, contentRange: `bytes */${fileSize}` };
  }

  let start: number;
  let end: number;

  if (!rawStart && rawEnd) {
    // Suffix byte range: bytes=-500 (last 500 bytes)
    const suffixLength = Number.parseInt(rawEnd, 10);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
      return { valid: false, status: 416, contentRange: `bytes */${fileSize}` };
    }
    start = Math.max(0, fileSize - suffixLength);
    end = fileSize - 1;
  } else {
    start = Number.parseInt(rawStart, 10);
    end = rawEnd ? Number.parseInt(rawEnd, 10) : fileSize - 1;
  }

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start >= fileSize ||
    end < start
  ) {
    return { valid: false, status: 416, contentRange: `bytes */${fileSize}` };
  }

  end = Math.min(end, fileSize - 1);
  return { valid: true, start, end };
}
