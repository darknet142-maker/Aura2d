import type { TrackAnalysis } from '../types/music-analysis.types';
import { MUSIC_INTELLIGENCE_ALGO_VERSION } from './analysis-dsp-core';

const KEY_TO_CAMELOT: Record<string, { key: string; mode: 'Major' | 'Minor'; camelot: string }> = {
  'Fa# Mineur (F#m)': { key: 'F# minor', mode: 'Minor', camelot: '11A' },
  'Do Mineur (Cm)': { key: 'C minor', mode: 'Minor', camelot: '5A' },
  'La Mineur (Am)': { key: 'A minor', mode: 'Minor', camelot: '8A' },
  'Sol Mineur (Gm)': { key: 'G minor', mode: 'Minor', camelot: '6A' },
  'Ré Mineur (Dm)': { key: 'D minor', mode: 'Minor', camelot: '7A' },
  'Mi Mineur (Em)': { key: 'E minor', mode: 'Minor', camelot: '9A' },
  'Do Majeur (C)': { key: 'C major', mode: 'Major', camelot: '8B' },
  'Fa Majeur (F)': { key: 'F major', mode: 'Major', camelot: '7B' },
};

/**
 * Retourne l'analyse DSP authentique d'une piste.
 * ZÉRO fabrication par hash FNV-1a : si aucune analyse acoustique réelle n'a encore été exécutée,
 * renvoie honnêtement un statut `pending` avec les seules métadonnées explicitement déclarées.
 */
export function ensureTrackSurgicalAnalysis(track: {
  id: string;
  title: string;
  category?: string;
  bpm?: number | null;
  musicalKey?: string;
  duration: number;
  waveformPeaks?: number[];
  trackAnalysis?: TrackAnalysis;
}): TrackAnalysis {
  if (track.trackAnalysis?.detectedBpm) {
    return track.trackAnalysis;
  }

  const declaredBpm =
    typeof track.bpm === 'number' && track.bpm >= 45 && track.bpm <= 220 ? track.bpm : null;
  const mappedKey = track.musicalKey ? KEY_TO_CAMELOT[track.musicalKey] ?? null : null;

  return {
    detectedBpm: declaredBpm,
    exactDetectedBpm: declaredBpm,
    confirmedBpm: declaredBpm,
    alternativeBpms: [],
    bpmConfidence: 0,
    detectedKey: mappedKey?.key ?? null,
    confirmedKey: mappedKey?.key ?? null,
    camelotKey: mappedKey?.camelot ?? null,
    mode: mappedKey?.mode ?? null,
    energy: null,
    danceability: null,
    beatPositions: [],
    downbeatOffsetSec: 0,
    introEndSec: 0,
    outroStartSec: Math.max(0, track.duration),
    durationSec: track.duration,
    multiBandSummary: {
      subBassKickPct: 0,
      lowMidGroovePct: 0,
      midTransientPct: 0,
      highPercussionPct: 0,
    },
    segmentConsistencyPct: 0,
    pcmMemoryMib: 0,
    processingTimeMs: 0,
    analysisStatus: 'pending',
    failureReason: 'Analyse acoustique DSP en attente d’exécution sur le fichier audio réel.',
    algorithmVersion: MUSIC_INTELLIGENCE_ALGO_VERSION,
    engineMode: 'WEB_WORKER_MULTIBAND',
    analyzedAt: '',
  };
}

export interface DecodedMusicNaturalQuery {
  targetBpm: number | null;
  bpmRange: [number, number] | null;
  bpmTolerance: number;
  minEnergy: number | null;
  maxEnergy: number | null;
  minDanceability: number | null;
  targetKeyQuery: string | null;
  targetCamelot: string | null;
  targetGenreHint: string | null;
  decodedBadges: string[];
  hasActiveIntelligenceFilter: boolean;
}

export function parseMusicIntelligenceNaturalQuery(rawQuery: string): DecodedMusicNaturalQuery {
  const q = rawQuery.toLowerCase().trim();
  const badges: string[] = [];
  const rangeMatch = q.match(/(\d{2,3})\s*(?:-|à|a|et)\s*(\d{2,3})\s*(?:bpm)?/);
  const singleBpm = !rangeMatch
    ? q.match(/(\d{2,3})\s*bpm/) || q.match(/autour de\s*(\d{2,3})/)
    : null;
  let bpmRange: [number, number] | null = rangeMatch
    ? [Number(rangeMatch[1]), Number(rangeMatch[2])]
    : null;
  const targetBpm = singleBpm ? Number(singleBpm[1]) : null;
  if (!bpmRange && !targetBpm) {
    if (/\b(rapide|fast|uptempo)\b/.test(q)) bpmRange = [118, 165];
    else if (/\b(lent|slow|downtempo)\b/.test(q)) bpmRange = [60, 96];
  }
  if (targetBpm) badges.push(`Tempo ~${targetBpm} BPM (±8)`);
  if (bpmRange) badges.push(`Plage ${bpmRange[0]}–${bpmRange[1]} BPM`);

  let minEnergy: number | null = null;
  let maxEnergy: number | null = null;
  let minDanceability: number | null = null;
  if (/(énergique|energique|sport|festive|intense|club)/.test(q)) {
    minEnergy = 0.76;
    minDanceability = 0.74;
    badges.push('Énergie Haute ≥ 0.76');
  } else if (/(calme|nocturne|chill|doux|repos)/.test(q)) {
    maxEnergy = 0.74;
    badges.push('Ambiance Calme ≤ 0.74');
  }
  if (/(dansant|dance|groove)/.test(q)) {
    minDanceability = Math.max(minDanceability ?? 0, 0.78);
    badges.push('Groove ≥ 0.78');
  }

  const keyMatch = q.match(/\b([a-g][#b]?)\s*(minor|major|mineur|majeur)\b/i);
  const targetKeyQuery = keyMatch
    ? `${keyMatch[1].toUpperCase()} ${keyMatch[2].toLowerCase().startsWith('min') ? 'minor' : 'major'}`
    : null;
  if (targetKeyQuery) badges.push(`Tonalité ${targetKeyQuery}`);

  const camMatch = q.match(/\b(1[0-2]|[1-9])([ab])\b/i);
  const targetCamelot = camMatch ? `${camMatch[1]}${camMatch[2].toUpperCase()}` : null;
  if (targetCamelot) badges.push(`Camelot ${targetCamelot}`);

  const genreMap = [
    'ntcham',
    'afrobeats',
    'amapiano',
    'ndombolo',
    'rumba',
    'hip-hop',
    'gospel',
    'traditionnel',
    'coupé-décalé',
  ];
  const targetGenreHint =
    genreMap.find((g) => q.includes(g.replace('é', 'e')) || q.includes(g)) || null;
  if (targetGenreHint) badges.push(`Genre ${targetGenreHint}`);

  return {
    targetBpm,
    bpmRange,
    bpmTolerance: 8,
    minEnergy,
    maxEnergy,
    minDanceability,
    targetKeyQuery,
    targetCamelot,
    targetGenreHint,
    decodedBadges: badges,
    hasActiveIntelligenceFilter: badges.length > 0,
  };
}
