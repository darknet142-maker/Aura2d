/**
 * Matrice centrale des droits & verrouillages DROP Premium.
 * Direction Artistique : expérience gratuite généreuse pour découvrir et engager,
 * fonctionnalités studio, haute fidélité, hors-ligne, vidéo 4K OVIO et zéro-pub
 * réservées aux membres DROP Premium (et débloquées par défaut pour tout compte ADMIN).
 */

export const FREE_MAX_PLAYLISTS = 3;

export type PremiumFeatureId =
  | 'AUDIO_LOSSLESS_FLAC'
  | 'AUDIO_OPUS_192'
  | 'OFFLINE_DOWNLOAD_DRP2'
  | 'DSP_EQUALIZER_STUDIO'
  | 'FULLSCREEN_LYRICS_KARAOKE'
  | 'UNLIMITED_PLAYLISTS'
  | 'SMART_PLAYLISTS_AI'
  | 'OVIO_4K_HDR'
  | 'OVIO_PIP_BACKGROUND'
  | 'OVIO_EXCLUSIVE_CLIPS'
  | 'AD_FREE_EXPERIENCE'
  | 'PRO_ANALYTICS_INSIGHTS'
  | 'FULL_NONSTOP_DEFAULT'
  | 'TREND_STUDIO_HD';

export interface PremiumFeatureSpec {
  id: PremiumFeatureId;
  title: string;
  shortBadge: string;
  reason: string;
  tier: 'PREMIUM';
}

export const PREMIUM_FEATURE_CATALOG: Record<PremiumFeatureId, PremiumFeatureSpec> = {
  AUDIO_LOSSLESS_FLAC: {
    id: 'AUDIO_LOSSLESS_FLAC',
    title: 'Audio Sans Perte (FLAC · Lossless)',
    shortBadge: 'Lossless',
    reason:
      'Fidélité intégrale au fichier master studio (FLAC) réservée aux abonnés DROP.',
    tier: 'PREMIUM',
  },
  AUDIO_OPUS_192: {
    id: 'AUDIO_OPUS_192',
    title: 'Très Haute Qualité (OPUS · 192 kbps)',
    shortBadge: '192 kbps',
    reason:
      'Débit compressé studio OPUS 192 kbps réservé aux membres DROP actifs.',
    tier: 'PREMIUM',
  },
  OFFLINE_DOWNLOAD_DRP2: {
    id: 'OFFLINE_DOWNLOAD_DRP2',
    title: 'Écoute Hors-Ligne Chiffrée (DRP2)',
    shortBadge: 'Hors-ligne',
    reason:
      'Téléchargez vos titres et albums pour écouter sans réseau mobile dans le coffre chiffré DROP.',
    tier: 'PREMIUM',
  },
  DSP_EQUALIZER_STUDIO: {
    id: 'DSP_EQUALIZER_STUDIO',
    title: 'Console Audio DSP & Égaliseur 10 Bandes',
    shortBadge: 'DSP Studio',
    reason:
      'Façonnez votre son avec l’égaliseur paramétrique 10 bandes, le préampli maîtrisé et le spatialiseur Mid/Side 3D.',
    tier: 'PREMIUM',
  },
  FULLSCREEN_LYRICS_KARAOKE: {
    id: 'FULLSCREEN_LYRICS_KARAOKE',
    title: 'Paroles Synchronisées Plein Écran',
    shortBadge: 'Karaoké',
    reason:
      'Suivez chaque couplet synchronisé en plein écran et partagez vos extraits favoris.',
    tier: 'PREMIUM',
  },
  UNLIMITED_PLAYLISTS: {
    id: 'UNLIMITED_PLAYLISTS',
    title: 'Playlists Illimitées',
    shortBadge: 'Illimité',
    reason: `Le compte gratuit inclut jusqu'à ${FREE_MAX_PLAYLISTS} playlists personnelles. Passez sur une offre DROP pour créer des playlists sans limite.`,
    tier: 'PREMIUM',
  },
  SMART_PLAYLISTS_AI: {
    id: 'SMART_PLAYLISTS_AI',
    title: 'Mix Intelligents & Sélections Adaptatives',
    shortBadge: 'Mix IA',
    reason:
      'Débloquez les sélections musicales adaptées à votre énergie, votre BPM et votre rythme d’écoute.',
    tier: 'PREMIUM',
  },
  OVIO_4K_HDR: {
    id: 'OVIO_4K_HDR',
    title: 'OVIO Cinéma 1080p Full HD & 4K HDR',
    shortBadge: '4K HDR',
    reason:
      'Regardez les clips officiels OVIO en 1080p Full HD et 4K HDR sans compression excessive (720p HD inclus gratuitement).',
    tier: 'PREMIUM',
  },
  OVIO_PIP_BACKGROUND: {
    id: 'OVIO_PIP_BACKGROUND',
    title: 'OVIO Image dans l’image (PiP)',
    shortBadge: 'PiP',
    reason:
      'Continuez à regarder vos clips OVIO en fenêtre flottante tout en parcourant DROP ou vos autres applications.',
    tier: 'PREMIUM',
  },
  OVIO_EXCLUSIVE_CLIPS: {
    id: 'OVIO_EXCLUSIVE_CLIPS',
    title: 'Avant-Premières & Clips Exclusifs OVIO',
    shortBadge: 'Exclusif',
    reason:
      'Accédez en avant-première aux clips exclusifs, sessions live privées et documentaires OVIO.',
    tier: 'PREMIUM',
  },
  AD_FREE_EXPERIENCE: {
    id: 'AD_FREE_EXPERIENCE',
    title: 'Expérience Zéro Publicité',
    shortBadge: 'Sans pub',
    reason:
      'Supprimez définitivement les bannières promotionnelles dans Central et les interruptions publicitaires.',
    tier: 'PREMIUM',
  },
  PRO_ANALYTICS_INSIGHTS: {
    id: 'PRO_ANALYTICS_INSIGHTS',
    title: 'Analytique & Statistiques Avancées',
    shortBadge: 'Analytique',
    reason:
      'Explorez les courbes détaillées de performance, la progression des œuvres et les données certifiées.',
    tier: 'PREMIUM',
  },
  FULL_NONSTOP_DEFAULT: {
    id: 'FULL_NONSTOP_DEFAULT',
    title: 'Lecture Complète Directe (Mode Non-Stop)',
    shortBadge: 'Non-Stop',
    reason:
      'Démarrez chaque chanson directement à 0:00 sans passer par l’aperçu Drop automatique.',
    tier: 'PREMIUM',
  },
  TREND_STUDIO_HD: {
    id: 'TREND_STUDIO_HD',
    title: 'Studio Réaction Vidéo 30s HD',
    shortBadge: 'Studio HD',
    reason:
      'Enregistrez et publiez vos réactions vidéo musicales en haute définition sur le fil communautaire.',
    tier: 'PREMIUM',
  },
};

export function resolveIsPremiumAccount(params: {
  userPlan?: string | null;
  effectivePlanId?: string | null;
  role?: string | null;
  isAdmin?: boolean;
}): boolean {
  if (params.isAdmin || params.role === 'ADMIN') return true;
  if (params.userPlan === 'PRO') return true;
  if (params.effectivePlanId && params.effectivePlanId !== 'FREE') return true;
  return false;
}

export function evaluatePremiumEntitlement(
  featureId: PremiumFeatureId,
  isPremium: boolean
): {
  allowed: boolean;
  spec: PremiumFeatureSpec;
} {
  return {
    allowed: isPremium,
    spec: PREMIUM_FEATURE_CATALOG[featureId],
  };
}

export function evaluatePlaylistCreationQuota(
  currentPlaylistsCount: number,
  isPremium: boolean,
  bonusPlaylistSlots = 0
): {
  allowed: boolean;
  maxFree: number;
  spec: PremiumFeatureSpec;
} {
  const effectiveCap = FREE_MAX_PLAYLISTS + Math.max(0, Math.floor(bonusPlaylistSlots));
  return {
    allowed: isPremium || currentPlaylistsCount < effectiveCap,
    maxFree: effectiveCap,
    spec: PREMIUM_FEATURE_CATALOG.UNLIMITED_PLAYLISTS,
  };
}
