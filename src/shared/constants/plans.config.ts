/**
 * Source de vérité unique des offres d'abonnement DROP (+241).
 * Consommée à la fois par le serveur (validation paiements, quotas hors-ligne, jetons)
 * et par le client (affichage checkout, missions, économie de données).
 * Zéro duplication de prix ni de règles entre composants.
 */

export type UnifiedPlanId = 'FREE' | 'PASS_24H' | 'PASS_7J' | 'PREMIUM_MENSUEL';
export type PaidPlanId = Exclude<UnifiedPlanId, 'FREE'>;

export type AudioBitrateProfile =
  | 'DATA_SAVER_64K'
  | 'STANDARD_128K'
  | 'HIRES_256K';

export interface UnifiedPlanSpec {
  id: UnifiedPlanId;
  label: string;
  shortLabel: string;
  priceFcfa: number;
  /** Prix exact en centimes FCFA (entier, zéro flottant IEEE-754). */
  priceCentimes: number;
  /** Coût 100 % Jetons sponsorisés (Modèle A — Anti-Hybride strict). null = gratuit. */
  tokenCost: number | null;
  durationDays: number;
  /** Nombre maximal de titres téléchargeables hors-ligne (null = illimité, 0 = interdit). */
  offlineTrackCap: number | null;
  withAds: boolean;
  audioProfile: AudioBitrateProfile;
  maxBitrateKbps: number;
  ecgWeight: number;
  dailyEcgCapPerTrack: number;
  dailyAwardsVoteQuota: number;
  hasStudioEqAndLyrics: boolean;
  pitch: string;
  features: readonly string[];
}

export const UNIFIED_PLANS: Record<UnifiedPlanId, UnifiedPlanSpec> = {
  FREE: {
    id: 'FREE',
    label: 'DROP Gratuit',
    shortLabel: 'Gratuit',
    priceFcfa: 0,
    priceCentimes: 0,
    tokenCost: null,
    durationDays: 30,
    offlineTrackCap: 0,
    withAds: true,
    audioProfile: 'DATA_SAVER_64K',
    maxBitrateKbps: 64,
    ecgWeight: 0.5,
    dailyEcgCapPerTrack: 3,
    dailyAwardsVoteQuota: 1,
    hasStudioEqAndLyrics: false,
    pitch: 'Tout le répertoire gabonais et CEMAC en mode Économie de données.',
    features: [
      'Streaming Opus/AAC 64 kbps Éco-Data (~28 Mo / heure)',
      'Publicités audio et bannières',
      'Écoute connectée uniquement',
    ],
  },
  PASS_24H: {
    id: 'PASS_24H',
    label: 'Pass 24 Heures',
    shortLabel: 'Pass 24H',
    priceFcfa: 150,
    priceCentimes: 15_000,
    tokenCost: 50,
    durationDays: 1,
    offlineTrackCap: 10,
    withAds: false,
    audioProfile: 'STANDARD_128K',
    maxBitrateKbps: 128,
    ecgWeight: 0.8,
    dailyEcgCapPerTrack: 5,
    dailyAwardsVoteQuota: 3,
    hasStudioEqAndLyrics: true,
    pitch: 'Accès sans pub pendant 24h via Mobile Money ou 50 Jetons.',
    features: [
      'Sans publicité pendant 24 heures',
      'Qualité Standard 128 kbps',
      'Jusqu’à 10 titres en cache hors-ligne chiffré',
      'Paroles synchronisées & Égaliseur Studio',
    ],
  },
  PASS_7J: {
    id: 'PASS_7J',
    label: 'Pass 7 Jours',
    shortLabel: 'Pass 7J',
    priceFcfa: 500,
    priceCentimes: 50_000,
    tokenCost: 150,
    durationDays: 7,
    offlineTrackCap: 25,
    withAds: false,
    audioProfile: 'STANDARD_128K',
    maxBitrateKbps: 128,
    ecgWeight: 1.0,
    dailyEcgCapPerTrack: 5,
    dailyAwardsVoteQuota: 3,
    hasStudioEqAndLyrics: true,
    pitch: 'Une semaine complète sans engagement, Mobile Money ou 150 Jetons.',
    features: [
      'Sans publicité pendant 7 jours',
      'Qualité Standard 128 kbps',
      'Jusqu’à 25 titres en cache hors-ligne chiffré (TTL 14j)',
      'Paroles synchronisées & Égaliseur Studio',
    ],
  },
  PREMIUM_MENSUEL: {
    id: 'PREMIUM_MENSUEL',
    label: 'DROP Premium Mensuel',
    shortLabel: 'Premium',
    priceFcfa: 1500,
    priceCentimes: 150_000,
    tokenCost: 500,
    durationDays: 30,
    offlineTrackCap: null,
    withAds: false,
    audioProfile: 'HIRES_256K',
    maxBitrateKbps: 256,
    ecgWeight: 1.0,
    dailyEcgCapPerTrack: 5,
    dailyAwardsVoteQuota: 3,
    hasStudioEqAndLyrics: true,
    pitch: 'Expérience Hi-Res illimitée sans épuiser votre forfait mobile.',
    features: [
      'Sans publicité pendant 30 jours',
      'Qualité Supérieure adaptative jusqu’à 256 kbps',
      'Téléchargements hors-ligne illimités (TTL 14j)',
      'Égaliseur paramétrique, spatialisation & paroles synchronisées',
    ],
  },
} as const;

export const PAID_PLAN_IDS: readonly Exclude<UnifiedPlanId, 'FREE'>[] = [
  'PASS_24H',
  'PASS_7J',
  'PREMIUM_MENSUEL',
] as const;

export function isValidPaidPlanId(value: string): value is Exclude<UnifiedPlanId, 'FREE'> {
  return value === 'PASS_24H' || value === 'PASS_7J' || value === 'PREMIUM_MENSUEL';
}
