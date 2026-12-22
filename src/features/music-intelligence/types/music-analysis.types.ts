export type {
  AnalysisEngineMode,
  AnalysisHistoryEntry,
  AnalysisStatusType,
  BpmCandidate,
  MultiBandEnergySummary,
  MusicalMode,
  TrackAnalysis,
} from '../../../shared/types/primitives.types';

export interface AudioValidationResult {
  valid: boolean;
  errorCode?:
    | 'EMPTY_FILE'
    | 'FILE_TOO_LARGE'
    | 'UNSUPPORTED_FORMAT'
    | 'DURATION_TOO_SHORT'
    | 'DURATION_TOO_LONG'
    | 'SILENT_OR_CORRUPTED';
  errorMessage?: string;
  fileSizeBytes: number;
  estimatedDurationSec?: number;
  rmsLevelDb?: number;
}

export interface DjTransitionCompatibility {
  targetTrackId: string;
  targetTitle: string;
  targetArtist: string;
  targetBpm: number;
  targetKey: string;
  bpmDeltaPct: number;
  pitchShiftPct: number;
  harmonicRelation: 'PERFECT_MATCH' | 'RELATIVE_KEY' | 'FIFTH_STEP' | 'ENERGY_BOOST' | 'DISSONANT';
  phaseOffsetMs: number;
  compatibilityScore: number;
  recommendedCrossfadeSec: number;
  sourceOutroStartSec?: number;
  targetIntroEndSec?: number;
  phraseBars?: 4 | 8;
  energyDelta?: number;
}
