export type ArtworkType =
  | 'creative_yellow'
  | 'crimson_bloom'
  | 'pastel_heart'
  | 'emerald_matrix'
  | 'violet_odyssey';

export interface LyricLine {
  time: number;
  text: string;
}

export type AnalysisStatusType =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'needs_review'
  | 'failed';

export type MusicalMode = 'Major' | 'Minor';

export type AnalysisEngineMode =
  | 'ESSENTIA_MULTIBAND_DSP'
  | 'WEB_WORKER_MULTIBAND'
  | 'CLOUD_WORKER_HYBRID';

export interface BpmCandidate {
  bpm: number;
  exactBpm: number;
  relation: 'primary' | 'half_time' | 'double_time' | 'ternary_equiv';
  score: number;
  label: string;
}

export interface MultiBandEnergySummary {
  subBassKickPct: number;
  lowMidGroovePct: number;
  midTransientPct: number;
  highPercussionPct: number;
}

export interface AnalysisHistoryEntry {
  analyzedAt: string;
  algorithmVersion: string;
  engineMode: AnalysisEngineMode;
  detectedBpm: number | null;
  bpmConfidence: number | null;
  detectedKey: string | null;
  processingTimeMs: number;
  pcmMemoryMib: number;
}

export interface TrackAnalysis {
  detectedBpm: number | null;
  exactDetectedBpm?: number | null;
  confirmedBpm: number | null;
  alternativeBpms: BpmCandidate[];
  bpmConfidence: number | null;
  detectedKey: string | null;
  confirmedKey: string | null;
  camelotKey?: string | null;
  mode: MusicalMode | null;
  energy: number | null;
  danceability: number | null;
  beatPositions: number[];
  downbeatOffsetSec?: number;
  introEndSec?: number;
  outroStartSec?: number;
  durationSec: number;
  multiBandSummary?: MultiBandEnergySummary;
  segmentConsistencyPct?: number;
  pcmMemoryMib?: number;
  processingTimeMs?: number;
  analysisHistory?: AnalysisHistoryEntry[];
  analysisStatus: AnalysisStatusType;
  failureReason?: string | null;
  algorithmVersion: string;
  engineMode?: AnalysisEngineMode;
  analyzedAt: string | null;
  confirmedByHumanAt?: string | null;
}
