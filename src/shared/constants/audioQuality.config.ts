/**
 * Configuration officielle de la Qualité Audio DROP :
 * - Zéro dégradation automatique imposée par la connexion : l'utilisateur garde le contrôle.
 * - Hautes qualités (FLAC · Lossless & OPUS · 192 kbps) réservées aux comptes Premium / PRO et Admins (Premium par défaut).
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
  requiresPremium: boolean;
  /** Fréquence de coupure acoustique appliquée au pipeline Web Audio (null = spectre intégral sans perte) */
  bandwidthHz: number | null;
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
    requiresPremium: true,
    bandwidthHz: null,
  },
  {
    id: 'OPUS_192',
    title: 'Très haute qualité',
    badge: 'Premium',
    codecLabel: 'OPUS · 192 kbps',
    description: 'Qualité compressée très élevée. Consommation modérée.',
    bitrateKbps: 192,
    mbPerMinute: 1.44,
    mbPerHour: 86.4,
    isLossless: false,
    requiresPremium: true,
    bandwidthHz: 20_000,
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
    requiresPremium: false,
    bandwidthHz: 17_500,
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
    requiresPremium: false,
    bandwidthHz: 13_500,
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
  downloadQuality: 'OPUS_128',
};

const STORAGE_KEY = 'drop_audio_quality_prefs_v2';
export const AUDIO_QUALITY_SYNC_EVENT = 'drop:audio-quality-prefs-changed';

export function isAudioQualityAllowedForPlan(
  tier: DropAudioQualityTier,
  isPremium: boolean
): boolean {
  const spec = DROP_AUDIO_QUALITY_MAP[tier];
  if (!spec) return false;
  return !spec.requiresPremium || isPremium;
}

export function enforceAudioQualityForPlan(
  tier: DropAudioQualityTier,
  isPremium: boolean
): DropAudioQualityTier {
  if (isAudioQualityAllowedForPlan(tier, isPremium)) return tier;
  return 'OPUS_128';
}

export function normalizeAudioQualityTier(
  raw: string | undefined | null,
  fallback: DropAudioQualityTier
): DropAudioQualityTier {
  if (!raw) return fallback;
  if (raw === 'FLAC_LOSSLESS' || raw === 'OPUS_192' || raw === 'OPUS_128' || raw === 'OPUS_64') {
    return raw;
  }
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
    window.dispatchEvent(new CustomEvent(AUDIO_QUALITY_SYNC_EVENT, { detail: next }));
  }
}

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
 * générées (FLAC Lossless, OPUS 192, OPUS 128, OPUS 64) en appliquant le niveau de plan.
 */
export function resolveTrackAudioUrlForQuality(
  track: Pick<Track, 'audioUrl' | 'masterAudioUrl' | 'audioVariants'>,
  tier: DropAudioQualityTier,
  isPremium = true
): string | undefined {
  const effectiveTier = enforceAudioQualityForPlan(tier, isPremium);
  const variants = track.audioVariants;
  let candidate: string | undefined;

  if (variants) {
    if (effectiveTier === 'FLAC_LOSSLESS' && variants.lossless) candidate = variants.lossless;
    else if (effectiveTier === 'OPUS_192' && variants.opus192) candidate = variants.opus192;
    else if (effectiveTier === 'OPUS_128' && variants.opus128) candidate = variants.opus128;
    else if (effectiveTier === 'OPUS_64' && variants.opus64) candidate = variants.opus64;
  }

  const baseUrl = candidate || track.masterAudioUrl || track.audioUrl;
  if (!baseUrl) return undefined;

  // Sur notre serveur API DROP (/api/media/...), transmet explicitement la qualité demandée
  if (baseUrl.startsWith('/api/media/') || baseUrl.startsWith('/api/audio/')) {
    const sep = baseUrl.includes('?') ? '&' : '?';
    return `${baseUrl}${sep}quality=${encodeURIComponent(effectiveTier)}`;
  }

  return baseUrl;
}

/**
 * Hook React synchronisé entre tous les écrans (Profil, Options, Modale de téléchargement, Lecteur).
 * Un compte ADMIN bénéficie automatiquement de toutes les qualités Premium par défaut.
 */
export function useAudioQualityPreferences(isPremiumUser: boolean = false) {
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
    window.addEventListener(AUDIO_QUALITY_SYNC_EVENT, onExternalUpdate);
    return () => window.removeEventListener(AUDIO_QUALITY_SYNC_EVENT, onExternalUpdate);
  }, []);

  const effectiveStreamingQuality = enforceAudioQualityForPlan(
    prefs.streamingQuality,
    isPremiumUser
  );
  const effectiveDownloadQuality = enforceAudioQualityForPlan(
    prefs.downloadQuality,
    isPremiumUser
  );

  const setStreamingQuality = useCallback(
    (streamingQuality: DropAudioQualityTier): { ok: boolean; reason?: 'PREMIUM_REQUIRED' } => {
      if (!isAudioQualityAllowedForPlan(streamingQuality, isPremiumUser)) {
        return { ok: false, reason: 'PREMIUM_REQUIRED' };
      }
      setPrefs((prev) => {
        const next = { ...prev, streamingQuality };
        saveAudioQualityPrefs(next);
        return next;
      });
      return { ok: true };
    },
    [isPremiumUser]
  );

  const setDownloadQuality = useCallback(
    (downloadQuality: DropAudioQualityTier): { ok: boolean; reason?: 'PREMIUM_REQUIRED' } => {
      if (!isAudioQualityAllowedForPlan(downloadQuality, isPremiumUser)) {
        return { ok: false, reason: 'PREMIUM_REQUIRED' };
      }
      setPrefs((prev) => {
        const next = { ...prev, downloadQuality };
        saveAudioQualityPrefs(next);
        return next;
      });
      return { ok: true };
    },
    [isPremiumUser]
  );

  return {
    isPremiumUser,
    streamingQuality: effectiveStreamingQuality,
    downloadQuality: effectiveDownloadQuality,
    streamingSpec: DROP_AUDIO_QUALITY_MAP[effectiveStreamingQuality],
    downloadSpec: DROP_AUDIO_QUALITY_MAP[effectiveDownloadQuality],
    setStreamingQuality,
    setDownloadQuality,
  };
}
