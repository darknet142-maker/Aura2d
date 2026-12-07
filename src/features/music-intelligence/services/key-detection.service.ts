import type { DjTransitionCompatibility, MusicalMode } from '../types/music-analysis.types';

const PITCH_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const KS_MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KS_MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

const CAMELOT_MAP: Record<string, string> = {
  'C Major': '8B', 'G Major': '9B', 'D Major': '10B', 'A Major': '11B',
  'E Major': '12B', 'B Major': '1B', 'F# Major': '2B', 'C# Major': '3B',
  'Ab Major': '4B', 'Eb Major': '5B', 'Bb Major': '6B', 'F Major': '7B',
  'A Minor': '8A', 'E Minor': '9A', 'B Minor': '10A', 'F# Minor': '11A',
  'C# Minor': '12A', 'Ab Minor': '1A', 'Eb Minor': '2A', 'Bb Minor': '3A',
  'F Minor': '4A', 'C Minor': '5A', 'G Minor': '6A', 'D Minor': '7A',
};

/**
 * Corrélation de Pearson normalisée (centrée-réduite) :
 * élimine totalement le biais mathématique vers les tonalités mineures
 * (car sum(KS_MINOR) > sum(KS_MAJOR) sur un produit scalaire brut).
 */
function pearsonCorrelation(x: Float32Array, shift: number, profile: readonly number[]): number {
  let meanX = 0;
  let meanY = 0;
  for (let i = 0; i < 12; i++) {
    meanX += x[(i + shift) % 12];
    meanY += profile[i];
  }
  meanX /= 12;
  meanY /= 12;

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < 12; i++) {
    const dx = x[(i + shift) % 12] - meanX;
    const dy = profile[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const denom = Math.sqrt(denX * denY);
  return denom > 1e-12 ? num / denom : 0;
}

/**
 * Détecte la tonalité harmonique (Chromagramme 12 demi-tons via Goertzel fenêtré Hann
 * par trames de 0.5s sans stride destructeur + corrélation de Pearson Krumhansl-Schmuckler).
 */
export function detectMusicalKeyAndCamelot(
  samples: Float32Array,
  sampleRate: number
): { detectedKey: string; mode: MusicalMode; camelotKey: string } {
  const chroma = new Float32Array(12);
  const frameLen = Math.min(samples.length, Math.max(512, Math.floor(sampleRate * 0.5)));
  const hopLen = Math.max(256, Math.floor(frameLen * 0.5));
  const maxFrames = Math.min(16, Math.max(1, Math.floor((samples.length - frameLen) / hopLen) + 1));
  const startBase = Math.max(
    0,
    Math.floor((samples.length - (frameLen + (maxFrames - 1) * hopLen)) * 0.5)
  );

  // Fenêtre de Hann précalculée pour réduire la fuite spectrale
  const hann = new Float32Array(frameLen);
  for (let i = 0; i < frameLen; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / Math.max(1, frameLen - 1)));
  }

  for (let f = 0; f < maxFrames; f++) {
    const offset = startBase + f * hopLen;
    for (let pc = 0; pc < 12; pc++) {
      let frameEnergy = 0;
      for (let octave = 2; octave <= 5; octave++) {
        const freq = 440 * Math.pow(2, (12 * (octave + 1) + pc - 69) / 12);
        if (freq >= sampleRate * 0.45) continue;
        // Fréquence angulaire exacte (pas de stride i += 2 qui décalait d'une octave !)
        const omega = (2 * Math.PI * freq) / sampleRate;
        const coeff = 2 * Math.cos(omega);
        let s1 = 0;
        let s2 = 0;
        for (let i = 0; i < frameLen; i++) {
          const s0 = (samples[offset + i] || 0) * hann[i] + coeff * s1 - s2;
          s2 = s1;
          s1 = s0;
        }
        const power = s1 * s1 + s2 * s2 - coeff * s1 * s2;
        frameEnergy += Math.max(0, power);
      }
      chroma[pc] += Math.sqrt(frameEnergy);
    }
  }

  let bestKeyIdx = 0;
  let bestMode: MusicalMode = 'Major';
  let bestCorr = -Infinity;

  for (let shift = 0; shift < 12; shift++) {
    const majCorr = pearsonCorrelation(chroma, shift, KS_MAJOR_PROFILE);
    const minCorr = pearsonCorrelation(chroma, shift, KS_MINOR_PROFILE);
    if (majCorr > bestCorr) {
      bestCorr = majCorr;
      bestKeyIdx = shift;
      bestMode = 'Major';
    }
    if (minCorr > bestCorr) {
      bestCorr = minCorr;
      bestKeyIdx = shift;
      bestMode = 'Minor';
    }
  }

  const rootName = PITCH_NAMES[bestKeyIdx];
  return {
    detectedKey: `${rootName} ${bestMode.toLowerCase()}`,
    mode: bestMode,
    camelotKey: CAMELOT_MAP[`${rootName} ${bestMode}`] || '8B',
  };
}

export function computeDjTransitionCompatibility(
  source: {
    bpm: number;
    camelotKey?: string | null;
    downbeatOffsetSec?: number;
    energy?: number | null;
    outroStartSec?: number;
  },
  target: {
    id: string;
    title: string;
    artist: string;
    bpm: number;
    key: string;
    camelotKey?: string | null;
    downbeatOffsetSec?: number;
    energy?: number | null;
    introEndSec?: number;
  }
): DjTransitionCompatibility {
  const directDelta = Math.abs(target.bpm - source.bpm);
  const halfTimeDelta = Math.min(
    Math.abs(target.bpm * 2 - source.bpm),
    Math.abs(target.bpm - source.bpm * 2)
  );
  const bpmDeltaPct =
    Math.round((Math.min(directDelta, halfTimeDelta) / Math.max(1, source.bpm)) * 1000) / 10;
  const pitchShiftPct =
    Math.round(((source.bpm - target.bpm) / Math.max(1, target.bpm)) * 1000) / 10;

  const srcCam = source.camelotKey || '8A';
  const tgtCam = target.camelotKey || '8A';
  const srcNum = parseInt(srcCam.slice(0, -1), 10) || 8;
  const srcLet = srcCam.slice(-1);
  const tgtNum = parseInt(tgtCam.slice(0, -1), 10) || 8;
  const tgtLet = tgtCam.slice(-1);
  const ringDist = Math.min(Math.abs(srcNum - tgtNum), 12 - Math.abs(srcNum - tgtNum));

  let harmonicRelation: DjTransitionCompatibility['harmonicRelation'] = 'DISSONANT';
  let harmonicScore = 45;
  if (srcNum === tgtNum && srcLet === tgtLet) {
    harmonicRelation = 'PERFECT_MATCH';
    harmonicScore = 100;
  } else if (srcNum === tgtNum && srcLet !== tgtLet) {
    harmonicRelation = 'RELATIVE_KEY';
    harmonicScore = 92;
  } else if (ringDist === 1 && srcLet === tgtLet) {
    harmonicRelation = 'FIFTH_STEP';
    harmonicScore = 88;
  } else if (ringDist === 2 && srcLet === tgtLet) {
    harmonicRelation = 'ENERGY_BOOST';
    harmonicScore = 78;
  }

  const tempoScore = Math.max(0, 100 - bpmDeltaPct * 7.5);
  const rawEnergyDelta = Math.round(((target.energy ?? 0.78) - (source.energy ?? 0.78)) * 100) / 100;
  const energyScore = Math.max(
    38,
    100 -
      (rawEnergyDelta < -0.18
        ? Math.abs(rawEnergyDelta) * 115
        : Math.abs(rawEnergyDelta) * 75)
  );
  const compatibilityScore = Math.round(
    tempoScore * 0.46 + harmonicScore * 0.36 + energyScore * 0.18
  );
  const phaseOffsetMs = Math.round(
    Math.abs((target.downbeatOffsetSec ?? 0.12) - (source.downbeatOffsetSec ?? 0.12)) * 1000
  );
  const phraseBars: 4 | 8 = compatibilityScore >= 82 ? 8 : 4;
  const recommendedCrossfadeSec =
    Math.round((60 / Math.max(60, source.bpm)) * 4 * (phraseBars === 8 ? 4 : 2) * 10) / 10;

  return {
    targetTrackId: target.id,
    targetTitle: target.title,
    targetArtist: target.artist,
    targetBpm: target.bpm,
    targetKey: `${target.key} (${tgtCam})`,
    bpmDeltaPct,
    pitchShiftPct,
    harmonicRelation,
    phaseOffsetMs,
    compatibilityScore,
    recommendedCrossfadeSec,
    sourceOutroStartSec: source.outroStartSec,
    targetIntroEndSec: target.introEndSec,
    phraseBars,
    energyDelta: rawEnergyDelta,
  };
}
