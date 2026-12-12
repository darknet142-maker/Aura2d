/**
 * Grille tarifaire officielle des abonnements Professionnels DROP (Mensuel / Annuel)
 * et de l'option séparée Badge Bleu Vérifié Auditeur.
 */

export type ProPlanTier = 'FREE' | 'PRO_MONTHLY' | 'PRO_ANNUAL';

export interface ProPlanOfferSpec {
  segment: 'ARTIST' | 'LABEL' | 'CREATIVE_PRO';
  productName: string;
  monthlyPriceFcfa: number;
  annualPriceFcfa: number;
  annualSavingsLabel: string;
  freeSummary: string;
  freeFeatures: readonly string[];
  proFeatures: readonly string[];
}

export const PRO_PLAN_OFFERS: Record<'ARTIST' | 'LABEL' | 'CREATIVE_PRO', ProPlanOfferSpec> = {
  ARTIST: {
    segment: 'ARTIST',
    productName: 'DROP Studio Pro',
    monthlyPriceFcfa: 15_000,
    annualPriceFcfa: 150_000,
    annualSavingsLabel: '2 mois offerts (12 500 FCFA/mois)',
    freeSummary: 'Espace gratuit inclus : soumission standard & statistiques essentielles.',
    freeFeatures: [
      'Soumission d’œuvres sur DROP (file d’attente standard, sans priorité)',
      'Statistiques de base (écoutes totales validées, likes, revenus estimés)',
      'Gestion des œuvres publiées & retraits Mobile Money',
      'Assistance Admin standard',
    ],
    proFeatures: [
      'Validation prioritaire en tête de file d’attente Admin',
      'Temps Réel complet (auditeurs en direct par titre, pics simultanés, Jour/Semaine/Mois/Année, territoires & rétention)',
      'Accès complet au Réseau Pro DROP (réalisateurs, ingés son, studios, beatmakers, coloristes) + Chat interne & accords',
      'Statut Clip officiel ouvert aux propositions de réalisateurs',
      'Badge officiel vectorisé « D » (DROP Pro) visible sur votre profil pro',
    ],
  },
  LABEL: {
    segment: 'LABEL',
    productName: 'DROP Label Pro',
    monthlyPriceFcfa: 35_000,
    annualPriceFcfa: 350_000,
    annualSavingsLabel: '2 mois offerts (29 167 FCFA/mois)',
    freeSummary: 'Espace label standard : soumission sans priorité & suivi essentiel.',
    freeFeatures: [
      'Soumission d’œuvres catalogue (file standard, sans priorité)',
      'Statistiques de base par œuvre & revenus FCFA',
      'Gestion des retraits & assistance Admin',
    ],
    proFeatures: [
      'Validation express prioritaire multi-artistes dans la file Admin',
      'Temps Réel multi-artistes, records de pics, comportement & exports CSV détaillés',
      'Accès illimité au Réseau Pro DROP (booking réalisateurs, studios, mix/master) + Chat interne',
      'Badge officiel vectorisé « D » (DROP Pro)',
    ],
  },
  CREATIVE_PRO: {
    segment: 'CREATIVE_PRO',
    productName: 'DROP Réseau Pro',
    monthlyPriceFcfa: 12_000,
    annualPriceFcfa: 120_000,
    annualSavingsLabel: '2 mois offerts (10 000 FCFA/mois)',
    freeSummary: 'Profil pro basique gratuit : présence annuaire & réception des demandes entrantes.',
    freeFeatures: [
      'Présence de base dans l’annuaire des professionnels DROP',
      'Réception des propositions entrantes d’artistes/labels & réponse dans le chat interne',
      'Aperçu limité du radar artistes (3 titres récents)',
    ],
    proFeatures: [
      'Radar Catalogue DROP illimité (toutes les chansons sans clip officiel + tendances live anonymisées)',
      'Prospection directe illimitée vers les artistes & labels sur DROP',
      'Campagnes Publicitaires Pro dans l’espace « Professionnels Recommandés » (tarifs, dispos & conditions)',
      'Mise en avant prioritaire en tête de l’annuaire des professionnels',
      'Badge officiel vectorisé « D » (DROP Pro) visible par tous les artistes & labels',
    ],
  },
};

/** Option séparée Badge Bleu Vérifié pour les auditeurs (indépendante de l'abonnement Premium classique). */
export const BLUE_BADGE_ADDON_PRICE_FCFA = 1_000;

export function resolveProSegmentForEntityType(
  entityType: string
): 'ARTIST' | 'LABEL' | 'CREATIVE_PRO' {
  if (entityType === 'ARTIST') return 'ARTIST';
  if (entityType === 'LABEL' || entityType === 'RECORD_HOUSE') return 'LABEL';
  return 'CREATIVE_PRO';
}
