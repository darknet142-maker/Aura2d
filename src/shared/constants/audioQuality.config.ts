/**
 * Configuration officielle de la Qualité Audio DROP :
 * - Zéro dégradation automatique imposée par la connexion : l'utilisateur choisit librement.
 * - Deux réglages strictement indépendants et persistés jusqu'à modification :
 *   1. Qualité de streaming (ex : OPUS 64 kbps en données mobiles)
 *   2. Qualité des téléchargements hors ligne (ex : FLAC Lossless en Wi-Fi)
 * - Architecture Master Lossless (FLAC / WAV) -> génération de variantes FLAC & OPUS 192 / 128 / 64 sans perte cumulative.
 */
import { useCallback, useEffect, useState } from 'react';
import type { Track } from '../types/domain.types';

export type DropAudioQualityTier =
  | 'FLAC_LOSSLESS'
  | 'OPUS_192'
  | 'OPUS_128'
  | 'OPUS_64';

export interface DropAudioQualitySpec {
  id: DropAudioQualityTier;
  title: string;
  badge?: string;
  codecLabel: string;
  description: string;
  bitrateKbps: number;
  mbPerMinute: number;
  mbPerHour: number;
  isLossless: boolean;
}

export const DROP_AUDIO_QUALITY_TIERS: readonly DropAudioQualitySpec[] = [
  {
    id: 'FLAC_LOSSLESS',
    title: 'Sans perte',
    badge: 'Premium audio',
    codecLabel: 'FLAC · Lossless',
    description: 'Fidélité intégrale au fichier source. Consommation de données élevée.',
    bitrateKbps: 900,
    mbPerMinute: 6.75,
    mbPerHour: 405,
    isLossless: true,
  },
  {
    id: 'OPUS_192',
    title: 'Très haute qualité',
    codecLabel: 'OPUS · 192 kbps',
    description: 'Qualité compressée très élevée. Consommation modérée.',
    bitrateKbps: 192,
    mbPerMinute: 1.44,
    mbPerHour: 86.4,
    isLossless: false,
  },
  {
    id: 'OPUS_128',
    title: 'Haute qualité',
    codecLabel: 'OPUS · 128 kbps',
    description: 'Excellent compromis entre qualité et consommation.',
    bitrateKbps: 128,
    mbPerMinute: 0.96,
    mbPerHour: 57.6,
    isLossless: false,
  },
  {
    id: 'OPUS_64',
    title: 'Économie de données',
    codecLabel: 'OPUS · 64 kbps',
    description: 'Consommation réduite, avec une perte de fidélité potentielle.',
    bitrateKbps: 64,
    mbPerMinute: 0.48,
    mbPerHour: 28.8,
    isLossless: false,
  },
] as const;

export const DROP_AUDIO_QUALITY_MAP: Record<DropAudioQualityTier, DropAudioQualitySpec> = {
  FLAC_LOSSLESS: DROP_AUDIO_QUALITY_TIERS[0],
  OPUS_192: DROP_AUDIO_QUALITY_TIERS[1],
  OPUS_128: DROP_AUDIO_QUALITY_TIERS[2],
  OPUS_64: DROP_AUDIO_QUALITY_TIERS[3],
};

export interface UserAudioQualityPreferences {
  streamingQuality: DropAudioQualityTier;
  downloadQuality: DropAudioQualityTier;
}

export const DEFAULT_AUDIO_QUALITY_PREFS: UserAudioQualityPreferences = {
  streamingQuality: 'OPUS_128',
  downloadQuality: 'OPUS_192',
};

const STORAGE_KEY = 'drop_audio_quality_prefs_v2';
const SYNC_EVENT_NAME = 'drop:audio-quality-prefs-changed';

export function normalizeAudioQualityTier(
  raw: string | undefined | null,
  fallback: DropAudioQualityTier
): DropAudioQualityTier {
  if (!raw) return fallback;
  if (raw === 'FLAC_LOSSLESS' || raw === 'OPUS_192' || raw === 'OPUS_128' || raw === 'OPUS_64') {
    return raw;
  }
  // Rétrocompatibilité douce avec les anciennes clés de profil
  if (raw === 'HIRES_256K') return 'FLAC_LOSSLESS';
  if (raw === 'STANDARD_128K' || raw === 'STANDARD_96K') return 'OPUS_128';
  if (raw === 'DATA_SAVER_64K' || raw === 'DATA_SAVER_32K') return 'OPUS_64';
  return fallback;
}

export function loadAudioQualityPrefs(): UserAudioQualityPreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_AUDIO_QUALITY_PREFS;
    const parsed = JSON.parse(raw) as Partial<UserAudioQualityPreferences>;
    return {
      streamingQuality: normalizeAudioQualityTier(
        parsed.streamingQuality,
        DEFAULT_AUDIO_QUALITY_PREFS.streamingQuality
      ),
      downloadQuality: normalizeAudioQualityTier(
        parsed.downloadQuality,
        DEFAULT_AUDIO_QUALITY_PREFS.downloadQuality
      ),
    };
  } catch {
    return DEFAULT_AUDIO_QUALITY_PREFS;
  }
}

export function saveAudioQualityPrefs(next: UserAudioQualityPreferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SYNC_EVENT_NAME, { detail: next }));
  }
}

/**
 * Estime précisément la consommation en Mo avant un téléchargement
 * à partir de la durée réelle en secondes et du débit officiel du palier choisi.
 */
export function estimateAudioDownloadMb(
  durationSeconds: number,
  tier: DropAudioQualityTier
): number {
  const safeDuration = Math.max(15, Number.isFinite(durationSeconds) ? durationSeconds : 180);
  const spec = DROP_AUDIO_QUALITY_MAP[tier];
  const rawMb = (safeDuration * spec.bitrateKbps) / 8 / 1024;
  return Math.max(0.1, Number(rawMb.toFixed(1)));
}

export function formatEstimatedMbFr(mb: number): string {
  if (mb >= 1000) {
    return `${(mb / 1024).toFixed(2).replace('.', ',')} Go`;
  }
  return `${mb.toFixed(1).replace('.', ',')} Mo`;
}

/**
 * Résout l'URL audio optimale à partir du Master Lossless (FLAC/WAV) et de ses variantes
 * générées (FLAC Lossless, OPUS 192, OPUS 128, OPUS 64) sans perte cumulative.
 */
export function resolveTrackAudioUrlForQuality(
  track: Pick<Track, 'audioUrl' | 'masterAudioUrl' | 'audioVariants'>,
  tier: DropAudioQualityTier
): string | undefined {
  const variants = track.audioVariants;
  if (variants) {
    if (tier === 'FLAC_LOSSLESS' && variants.lossless) return variants.lossless;
    if (tier === 'OPUS_192' && variants.opus192) return variants.opus192;
    if (tier === 'OPUS_128' && variants.opus128) return variants.opus128;
    if (tier === 'OPUS_64' && variants.opus64) return variants.opus64;
  }
  return track.masterAudioUrl || track.audioUrl;
}

/**
 * Hook React synchronisé entre tous les écrans (Profil, Options, Modale de téléchargement).
 */
export function useAudioQualityPreferences() {
  const [prefs, setPrefs] = useState<UserAudioQualityPreferences>(() => loadAudioQualityPrefs());

  useEffect(() => {
    const onExternalUpdate = (e: Event) => {
      const detail = (e as CustomEvent<UserAudioQualityPreferences>).detail;
      if (detail) {
        setPrefs(detail);
      } else {
        setPrefs(loadAudioQualityPrefs());
      }
    };
    window.addEventListener(SYNC_EVENT_NAME, onExternalUpdate);
    return () => window.removeEventListener(SYNC_EVENT_NAME, onExternalUpdate);
  }, []);

  const setStreamingQuality = useCallback((streamingQuality: DropAudioQualityTier) => {
    setPrefs((prev) => {
      const next = { ...prev, streamingQuality };
      saveAudioQualityPrefs(next);
      return next;
    });
  }, []);

  const setDownloadQuality = useCallback((downloadQuality: DropAudioQualityTier) => {
    setPrefs((prev) => {
      const next = { ...prev, downloadQuality };
      saveAudioQualityPrefs(next);
      return next;
    });
  }, []);

  return {
    streamingQuality: prefs.streamingQuality,
    downloadQuality: prefs.downloadQuality,
    streamingSpec: DROP_AUDIO_QUALITY_MAP[prefs.streamingQuality],
    downloadSpec: DROP_AUDIO_QUALITY_MAP[prefs.downloadQuality],
    setStreamingQuality,
    setDownloadQuality,
  };
}
