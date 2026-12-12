/**
 * Configuration partagée Client + Serveur :
 * - Tarifs multi-prestations (Prix fixe, Fourchette, Sur devis)
 * - Clauses commerciales assistées sélectionnables (délais paiement, dégressifs, résiliation, pénalités, livrables)
 * - CGU & Mentions légales propres à chaque professionnel (publiquement consultables)
 * - Tags de fiabilité pour les avis publics entre professionnels
 * - Validation stricte des URLs YouTube pour lecture sécurisée dans l'application (youtube-nocookie.com)
 */

export type ProPricingMode = 'FIXED' | 'RANGE' | 'ON_QUOTE';

export interface ProPricingPackageItem {
  id: string;
  title: string;
  pricingMode: ProPricingMode;
  priceFcfa: number;
  maxPriceFcfa?: number | null;
  unitLabel: string;
  deliveryDays: number;
  negotiable: boolean;
  details: string;
}

export interface ProCommercialTermsConfig {
  paymentDelayOptions: string[];
  volumeDiscountOptions: string[];
  cancellationClauses: string[];
  latePenaltyClauses: string[];
  deliverablesAndRightsClauses: string[];
  customNegotiationNote: string;
}

export interface ProLegalProfile {
  legalStatus: string;
  companyOrTradeName: string;
  registrationNumber: string;
  businessAddress: string;
  professionalContact: string;
  cguText: string;
  mentionsLegalesText: string;
  privacyAndRightsNotice: string;
  updatedAtIso?: string | null;
}

export type ProReviewReliabilityTag =
  | 'PONCTUEL'
  | 'QUALITE_PRO'
  | 'COMMUNICATION_FLUIDE'
  | 'TARIFS_TRANSPARENTS'
  | 'RESPECT_ENGAGEMENTS'
  | 'RETARD_LIVRAISON'
  | 'MANQUE_COMMUNICATION';

export const PRO_REVIEW_TAG_META: Record<
  ProReviewReliabilityTag,
  { label: string; tone: 'positive' | 'warning' }
> = {
  PONCTUEL: { label: 'Ponctuel & réactif', tone: 'positive' },
  QUALITE_PRO: { label: 'Qualité professionnelle', tone: 'positive' },
  COMMUNICATION_FLUIDE: { label: 'Communication claire', tone: 'positive' },
  TARIFS_TRANSPARENTS: { label: 'Tarifs respectés', tone: 'positive' },
  RESPECT_ENGAGEMENTS: { label: 'Fiable sur les engagements', tone: 'positive' },
  RETARD_LIVRAISON: { label: 'Retard constaté', tone: 'warning' },
  MANQUE_COMMUNICATION: { label: 'Communication difficile', tone: 'warning' },
};

export const ASSISTED_COMMERCIAL_PRESETS = {
  paymentDelayOptions: [
    'Acompte 50 % à la commande / Solde 50 % à la livraison',
    '30 % acompte / 40 % tournage ou session / 30 % livraison master',
    '100 % à la réservation (prestation courte)',
    'Paiement sous 7 jours après facture',
    'Paiement sous 15 jours (labels & entreprises)',
    'Paiement échelonné négociable selon projet',
  ],
  volumeDiscountOptions: [
    'Tarif dégressif dès 2 prestations (-10 %)',
    'Pack EP / Album complet (-15 % à -20 %)',
    'Remise fidélité pour clients récurrents',
    'Tarif préférentiel artistes émergents (sur étude)',
    'Négociable au cas par cas selon le volume',
  ],
  cancellationClauses: [
    'Annulation gratuite jusqu’à 7 jours avant la date prévue',
    'Report de date offert 1 fois (préavis 48 h)',
    'Acompte conservé en cas d’annulation tardive (< 48 h)',
    'Résiliation possible avec facturation des étapes déjà réalisées',
    'Conditions de résiliation discutables d’un commun accord',
  ],
  latePenaltyClauses: [
    'Approche amiable prioritaire avant toute pénalité',
    'Suspension de la livraison des masters finaux jusqu’au solde',
    'Pénalité de 5 % par semaine de retard de paiement',
    'Pénalité forfaitaire après 15 jours de retard',
    'Réajustement du calendrier si les éléments client arrivent en retard',
  ],
  deliverablesAndRightsClauses: [
    '2 séries de retouches / révisions incluses',
    '3 séries de retouches incluses',
    'Fichiers sources / pistes séparées (stems / rushs) en option',
    'Cession de droits d’exploitation formalisée par contrat PDF',
    'Crédits obligatoires sur toutes les plateformes & clips',
  ],
} as const;

export const PRO_LEGAL_STATUS_OPTIONS = [
  'Artiste / Créateur indépendant',
  'Entrepreneur individuel / Auto-entrepreneur',
  'Société (SARL / SAS / SA)',
  'Label / Maison de production',
  'Collectif / Studio créatif',
  'Association culturelle',
] as const;

export const EMPTY_COMMERCIAL_TERMS: ProCommercialTermsConfig = {
  paymentDelayOptions: [],
  volumeDiscountOptions: [],
  cancellationClauses: [],
  latePenaltyClauses: [],
  deliverablesAndRightsClauses: [],
  customNegotiationNote: '',
};

export const EMPTY_LEGAL_PROFILE: ProLegalProfile = {
  legalStatus: '',
  companyOrTradeName: '',
  registrationNumber: '',
  businessAddress: '',
  professionalContact: '',
  cguText: '',
  mentionsLegalesText: '',
  privacyAndRightsNotice: '',
  updatedAtIso: null,
};

/**
 * Extrait un identifiant vidéo YouTube officiel (11 caractères stricts) depuis les formats
 * youtube.com/watch?v=, youtu.be/, youtube.com/shorts/, youtube.com/embed/ ou youtube-nocookie.com/embed/.
 * Rejette toute URL non-YouTube ou tentative d'injection.
 */
const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

export function extractYoutubeVideoId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (YOUTUBE_ID_REGEX.test(trimmed)) return trimmed;

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http://') || trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  let candidate: string | null = null;

  if (host === 'youtu.be') {
    candidate = parsed.pathname.split('/').filter(Boolean)[0] || null;
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'music.youtube.com') {
    if (parsed.pathname === '/watch') {
      candidate = parsed.searchParams.get('v');
    } else {
      const segs = parsed.pathname.split('/').filter(Boolean);
      if (segs.length >= 2 && (segs[0] === 'embed' || segs[0] === 'shorts' || segs[0] === 'live' || segs[0] === 'v')) {
        candidate = segs[1];
      }
    }
  } else {
    return null;
  }

  return candidate && YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
}

export function buildYoutubeEmbedUrl(videoId: string): string {
  return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`;
}

export function buildYoutubeThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export function formatPricingPackageBadge(pkg: Pick<ProPricingPackageItem, 'pricingMode' | 'priceFcfa' | 'maxPriceFcfa' | 'unitLabel'>): string {
  const unit = pkg.unitLabel ? ` / ${pkg.unitLabel}` : '';
  if (pkg.pricingMode === 'ON_QUOTE') {
    return pkg.priceFcfa > 0
      ? `Sur devis (dès ${pkg.priceFcfa.toLocaleString('fr-FR')} FCFA${unit})`
      : 'Sur devis (selon projet)';
  }
  if (pkg.pricingMode === 'RANGE' && pkg.maxPriceFcfa && pkg.maxPriceFcfa > pkg.priceFcfa) {
    return `${pkg.priceFcfa.toLocaleString('fr-FR')} – ${pkg.maxPriceFcfa.toLocaleString('fr-FR')} FCFA${unit}`;
  }
  return `${Math.max(0, pkg.priceFcfa).toLocaleString('fr-FR')} FCFA${unit}`;
}

export function generateAssistedProLegalTemplates(params: {
  entityName: string;
  professionLabel: string;
  city: string;
  legalProfile: Partial<ProLegalProfile>;
  commercialTerms: ProCommercialTermsConfig;
}): { cguText: string; mentionsLegalesText: string; privacyAndRightsNotice: string } {
  const tradeName = params.legalProfile.companyOrTradeName?.trim() || params.entityName;
  const status = params.legalProfile.legalStatus?.trim() || 'Professionnel indépendant';
  const address = params.legalProfile.businessAddress?.trim() || params.city || 'Libreville, Gabon';
  const contact = params.legalProfile.professionalContact?.trim() || 'Via messagerie sécurisée DROP';
  const reg = params.legalProfile.registrationNumber?.trim();

  const paymentLine =
    params.commercialTerms.paymentDelayOptions.length > 0
      ? params.commercialTerms.paymentDelayOptions.join(' ; ')
      : 'Modalités de paiement définies d’un commun accord sur devis ou contrat.';
  const discountLine =
    params.commercialTerms.volumeDiscountOptions.length > 0
      ? params.commercialTerms.volumeDiscountOptions.join(' ; ')
      : 'Des tarifs dégressifs peuvent être négociés selon le volume de prestations.';
  const cancelLine =
    params.commercialTerms.cancellationClauses.length > 0
      ? params.commercialTerms.cancellationClauses.join(' ; ')
      : 'Toute annulation ou report doit être notifié par écrit dans les meilleurs délais.';
  const lateLine =
    params.commercialTerms.latePenaltyClauses.length > 0
      ? params.commercialTerms.latePenaltyClauses.join(' ; ')
      : 'En cas de retard de règlement, une solution amiable est privilégiée avant suspension de livraison.';
  const rightsLine =
    params.commercialTerms.deliverablesAndRightsClauses.length > 0
      ? params.commercialTerms.deliverablesAndRightsClauses.join(' ; ')
      : 'Les livrables, révisions et droits d’exploitation sont précisés avant démarrage du projet.';

  const cguText = [
    `CONDITIONS GÉNÉRALES DE PRESTATION — ${tradeName.toUpperCase()}`,
    `1. Objet : Les présentes conditions encadrent les prestations de ${params.professionLabel} proposées par ${tradeName} via la plateforme DROP.`,
    `2. Devis & Tarification : Les tarifs affichés sont indicatifs ou établis sur devis personnalisé selon l'envergure, la durée et les besoins techniques du projet. Tout se discute et fait l'objet d'un accord écrit dans le chat ou le coffre contrats DROP.`,
    `3. Paiement : ${paymentLine}.`,
    `4. Tarifs dégressifs : ${discountLine}.`,
    `5. Résiliation & Report : ${cancelLine}.`,
    `6. Retards : ${lateLine}.`,
    `7. Livrables & Droits : ${rightsLine}.`,
    params.commercialTerms.customNegotiationNote?.trim()
      ? `8. Note complémentaire : ${params.commercialTerms.customNegotiationNote.trim()}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const mentionsLegalesText = [
    `MENTIONS LÉGALES — ${tradeName}`,
    `• Entité / Raison sociale : ${tradeName}`,
    `• Statut juridique : ${status}`,
    `• Activité principale : ${params.professionLabel}`,
    reg ? `• Immatriculation (RCCM / NIF / BUGADA) : ${reg}` : '',
    `• Domiciliation / Ville : ${address}`,
    `• Contact professionnel : ${contact}`,
    `• Intermédiation technique : Profil hébergé et consultable sur DROP (une entité de Mmedia Universe). Chaque professionnel demeure seul responsable de ses prestations, tarifs et engagements contractuels.`,
  ]
    .filter(Boolean)
    .join('\n');

  const privacyAndRightsNotice = [
    `CONFIDENTIALITÉ & DROITS D'AUTEUR — ${tradeName}`,
    `Les maquettes audio, rushs vidéo, scripts et contrats échangés restent strictement confidentiels entre les parties. Aucune exploitation commerciale n'est autorisée sans validation écrite et respect des droits d'auteur et droits voisins (BUGADA / législation applicable).`,
  ].join('\n\n');

  return { cguText, mentionsLegalesText, privacyAndRightsNotice };
}
