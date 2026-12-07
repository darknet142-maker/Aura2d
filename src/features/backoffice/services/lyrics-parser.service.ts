export interface ParsedLyricLine {
  time: number;
  text: string;
}

const LRC_META_TAG_REGEX = /^\[(ti|ar|al|au|by|re|ve|length):.*\]$/i;
const LRC_OFFSET_REGEX = /^\[offset:\s*([+-]?\d+)\s*\]$/i;
const MULTI_TIMESTAMP_REGEX = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const LOOSE_LINE_TIMESTAMP_REGEX = /^(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\s+(.*)$/;

function fractionToSeconds(rawFrac?: string): number {
  if (!rawFrac) return 0;
  if (rawFrac.length === 1) return Number.parseInt(rawFrac, 10) / 10;
  if (rawFrac.length === 2) return Number.parseInt(rawFrac, 10) / 100;
  return Number.parseInt(rawFrac.slice(0, 3), 10) / 1000;
}

/**
 * Parseur LRC conforme :
 * - Conserve exactement les millisecondes (`[mm:ss.xx]` / `[mm:ss.xxx]`)
 * - Supporte les multi-timestamps par ligne (`[00:15.20][01:20.45]Refrain`)
 * - Respecte `[offset:+/-ms]` et ignore les en-têtes `[ti:]`, `[ar:]`, `[al:]` sans JAMAIS détruire les autres timestamps !
 */
export function parseRawLyricsInput(
  rawText: string,
  totalDurationSec = 180
): ParsedLyricLine[] {
  if (!rawText || !rawText.trim()) return [];
  const rawLines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length === 0) return [];

  let offsetSec = 0;
  const timedLines: ParsedLyricLine[] = [];
  const plainLines: string[] = [];

  for (const line of rawLines) {
    const offsetMatch = LRC_OFFSET_REGEX.exec(line);
    if (offsetMatch) {
      const ms = Number.parseInt(offsetMatch[1], 10);
      if (Number.isFinite(ms)) offsetSec = ms / 1000;
      continue;
    }
    if (LRC_META_TAG_REGEX.test(line)) {
      continue;
    }

    const matches = Array.from(line.matchAll(MULTI_TIMESTAMP_REGEX));
    if (matches.length > 0) {
      const text = line.replace(MULTI_TIMESTAMP_REGEX, '').trim() || '(Instrumental)';
      for (const m of matches) {
        const min = Number.parseInt(m[1], 10);
        const sec = Number.parseInt(m[2], 10);
        const frac = fractionToSeconds(m[3]);
        const computed = Math.max(0, Math.round((min * 60 + sec + frac + offsetSec) * 1000) / 1000);
        timedLines.push({ time: computed, text });
      }
      continue;
    }

    const loose = LOOSE_LINE_TIMESTAMP_REGEX.exec(line);
    if (loose) {
      const min = Number.parseInt(loose[1], 10);
      const sec = Number.parseInt(loose[2], 10);
      const frac = fractionToSeconds(loose[3]);
      const computed = Math.max(0, Math.round((min * 60 + sec + frac + offsetSec) * 1000) / 1000);
      timedLines.push({ time: computed, text: loose[4].trim() || '(Instrumental)' });
      continue;
    }

    plainLines.push(line);
  }

  // Si des lignes horodatées existent, on les conserve intactes (même si des titres de sections non horodatés coexistent)
  if (timedLines.length > 0) {
    return timedLines.sort((a, b) => a.time - b.time);
  }

  const safeDuration = Math.max(30, totalDurationSec - 10);
  const step = plainLines.length > 1 ? safeDuration / (plainLines.length - 1) : 0;

  return plainLines.map((text, idx) => ({
    time: Math.round(idx * step * 100) / 100,
    text,
  }));
}

export function formatLyricsToRawText(lyrics?: ParsedLyricLine[]): string {
  if (!lyrics || lyrics.length === 0) return '';
  return lyrics
    .map((l) => {
      const totalMs = Math.max(0, Math.round(l.time * 1000));
      const mm = String(Math.floor(totalMs / 60_000)).padStart(2, '0');
      const ss = String(Math.floor((totalMs % 60_000) / 1000)).padStart(2, '0');
      const cs = String(Math.floor((totalMs % 1000) / 10)).padStart(2, '0');
      return `[${mm}:${ss}.${cs}] ${l.text}`;
    })
    .join('\n');
}

export function generateStandardLyricsTemplate(title?: string, artist?: string): string {
  const t = title || 'Titre';
  const a = artist || 'Artiste';
  return [
    `[ti:${t}]`,
    `[ar:${a}]`,
    `[00:00.00] (Introduction musicale — ${t} par ${a})`,
    '[00:15.00] Premier couplet : Dans les rues de la ville, le rythme s’élève...',
    '[00:32.50] Le tempo accélère, les basses résonnent sous le ciel étoilé',
    '[00:48.00] Refrain : Écoute l’appel, le son nous rassemble !',
    '[01:05.00] Deuxième couplet : Chaque parole trace notre histoire et nos pas',
    '[01:25.00] La mélodie prend le dessus, l’énergie ne redescend plus',
    '[01:45.00] Refrain final : La cadence est gravée, le morceau est éternel',
    '[02:10.00] (Outro : Fading vocal et résonance finale)',
  ].join('\n');
}
