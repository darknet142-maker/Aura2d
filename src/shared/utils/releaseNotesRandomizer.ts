/**
 * Construit la liste des nouveautés affichée dans la carte de mise à jour DROP :
 * - Garantit systématiquement la présence d'un point « Correctifs de sécurité »
 *   (injecté automatiquement s'il est absent de la liste fournie).
 * - Mélange systématiquement l'ordre des éléments (Fisher-Yates) afin qu'aucun point
 *   ne soit jamais figé à la même position d'une mise à jour ou d'un affichage à l'autre.
 */

export const DEFAULT_SECURITY_FIX_NOTE =
  'Correctifs de sécurité et protection renforcée des sessions';

export const FALLBACK_UPDATE_NOTES: readonly string[] = [
  'Améliorations de fluidité et réactivité générale de l’application',
  'Optimisation du streaming audio et de l’expérience React.',
  DEFAULT_SECURITY_FIX_NOTE,
];

const SECURITY_NOTE_REGEX = /correctifs?\s+de\s+s[ée]curit[ée]/i;

function defaultSecureRandom01(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] / 0x100000000;
  }
  return Math.random();
}

export function buildRandomizedUpdateChangelog(
  rawNotes?: readonly string[] | null,
  rng: () => number = defaultSecureRandom01
): string[] {
  const cleaned: string[] = [];
  const seen = new Set<string>();

  const source =
    Array.isArray(rawNotes) && rawNotes.length > 0 ? rawNotes : FALLBACK_UPDATE_NOTES;

  for (const item of source) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(trimmed);
  }

  if (cleaned.length === 0) {
    cleaned.push(...FALLBACK_UPDATE_NOTES);
  }

  // Règle absolue : toujours inclure un point « Correctifs de sécurité »
  if (!cleaned.some((note) => SECURITY_NOTE_REGEX.test(note))) {
    cleaned.push(DEFAULT_SECURITY_FIX_NOTE);
  }

  // Mélange aléatoire Fisher-Yates pour éviter tout ordre figé
  const shuffled = [...cleaned];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const raw = rng();
    const bounded = Number.isFinite(raw) ? Math.max(0, Math.min(0.99999999, raw)) : Math.random();
    const j = Math.floor(bounded * (i + 1));
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  return shuffled;
}
