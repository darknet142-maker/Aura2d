/**
 * Primitives pures de sécurité (CSV Formula Injection, SSRF / URL Allowlist,
 * Prototype Pollution, Sanitization d'identifiants).
 * Zéro dépendance externe — partageable client/serveur.
 */

const DANGEROUS_CSV_PREFIX = /^[=+\-@\t\r]/;

/**
 * Neutralise les injections de formules Excel/LibreOffice (=CMD, +HYPERLINK, -1+1, @SUM)
 * puis échappe selon RFC 4180 (séparateur ';').
 */
export function sanitizeCsvCell(raw: string | number | null | undefined): string {
  const str = String(raw ?? '');
  const neutralized = DANGEROUS_CSV_PREFIX.test(str) ? `'${str}` : str;
  if (/[;"\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

const PRIVATE_IPV4_PATTERNS = [
  /^0\./,
  /^10\./,
  /^127\./,
  /^169\.254\./, // AWS / GCP / Azure metadata & link-local
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, // CGNAT RFC 6598
];

function isPrivateOrBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === '::' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.localhost') ||
    lower === 'metadata.google.internal'
  ) {
    return true;
  }

  // IPv6 private / link-local / unique-local / IPv4-mapped
  if (
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.startsWith('fe80:') ||
    lower.startsWith('::ffff:')
  ) {
    return true;
  }

  // Decimal / hex / octal IPv4 obfuscation (ex: http://2130706433 or http://0x7f000001)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(lower)) {
    return true;
  }

  return PRIVATE_IPV4_PATTERNS.some((rx) => rx.test(lower));
}

export interface SafeUrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
}

/**
 * Valide une URL externe contre XSS (javascript:/data:/vbscript:) et SSRF (IPs privées/loopback/metadata).
 */
export function validateSafeExternalUrl(rawUrl: string): SafeUrlValidationResult {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'URL requise.' };
  }
  if (trimmed.length > 2048) {
    return { valid: false, error: 'URL trop longue (2048 caractères max).' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Format d’URL invalide.' };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      error: 'Seules les URLs HTTPS sécurisées sont autorisées.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      error: 'Les identifiants intégrés dans une URL sont interdits.',
    };
  }

  if (isPrivateOrBlockedHostname(parsed.hostname)) {
    return {
      valid: false,
      error: 'Cible réseau privée ou locale refusée (protection SSRF).',
    };
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Détecte récursivement toute tentative de Prototype Pollution dans un payload JSON.
 */
export function hasPrototypePollutionKey(value: unknown, depth = 0): boolean {
  if (depth > 20 || value === null || typeof value !== 'object') {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => hasPrototypePollutionKey(item, depth + 1));
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(key)) {
      return true;
    }
    if (hasPrototypePollutionKey((value as Record<string, unknown>)[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

/**
 * Valide un identifiant sûr (UUID ou ID applicatif alphanumérique sans caractères PostgREST).
 */
export const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{3,80}$/;

export function isSafeEntityId(id: string): boolean {
  return typeof id === 'string' && SAFE_ID_REGEX.test(id);
}
