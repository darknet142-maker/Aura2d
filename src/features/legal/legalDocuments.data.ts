export type LegalDocumentId = 'CGU' | 'CONFIDENTIALITE' | 'MENTIONS_LEGALES';

export interface LegalSection {
  heading: string;
  paragraphs: string[];
}

export interface LegalDocumentSpec {
  id: LegalDocumentId;
  slug: '/cgu' | '/confidentialite' | '/mentions-legales';
  shortTitle: string;
  fullTitle: string;
  subtitle: string;
  lastUpdated: string;
  sections: LegalSection[];
}

export const DROP_APP_NAME = 'Drop';
export const DROP_PARENT_COMPANY = 'Mmedia Universe';
export const DROP_FOUNDER_CEO = 'Ghislain DIYOMBI MEA';
export const DROP_FOUNDER_TITLE = 'Co-fondateur et PDG de Mmedia Universe';
export const DROP_ORIGIN_SHORT = 'Épamboa (Ngounié, Gabon)';
export const DROP_ORIGIN_DETAIL =
  'Épamboa, regroupement de villages situé au Gabon, dans la province de la Ngounié (département de l’Ogoulou / zone de Mimongo)';
export const DROP_OFFICIAL_SIGNATURE = 'Drop, une entité de Mmedia Universe';
export const DROP_WHATSAPP_SUPPORT_NUMBER = '+24174747013';
export const DROP_WHATSAPP_SUPPORT_DISPLAY = '+241 74 74 70 13';
export const DROP_WHATSAPP_SUPPORT_URL =
  'https://wa.me/24174747013?text=Bonjour%20le%20support%20Drop%20(Mmedia%20Universe)%2C%20j%27ai%20besoin%20d%27assistance.';

export const DROP_LEGAL_LAST_UPDATED = '8 décembre 2026';

export const LEGAL_DOCUMENTS: Record<LegalDocumentId, LegalDocumentSpec> = {
  CGU: {
    id: 'CGU',
    slug: '/cgu',
    shortTitle: 'CGU',
    fullTitle: 'Conditions Générales d’Utilisation (CGU)',
    subtitle:
      'Règles d’accès, d’écoute, de sécurité mono-appareil et de participation sur Drop (une entité de Mmedia Universe).',
    lastUpdated: DROP_LEGAL_LAST_UPDATED,
    sections: [
      {
        heading: '1. Objet de l’application Drop',
        paragraphs: [
          'Drop est une application de streaming musical et de mise en valeur des créateurs, éditée par Mmedia Universe et développée à Épamboa (regroupement de villages situé au Gabon, dans la province de la Ngounié, département de l’Ogoulou / zone de Mimongo). Elle permet de découvrir des œuvres via leur aperçu « Drop » en boucle (hors comptage streaming), puis d’écouter les titres en intégralité dès 0:00.',
          'Dans le cadre de la phase Bêta Fermée, certaines fonctionnalités commerciales peuvent être activées progressivement. Les comptes invités bénéficient d’un accès authentifié strictement personnel.',
        ],
      },
      {
        heading: '2. Compte utilisateur et exclusivité mono-appareil',
        paragraphs: [
          'L’accès à Drop requiert une authentification valide via Google (bouton « Continuer avec Google » via Google Cloud / Google OAuth) et la finalisation d’un profil unique identifié par un @pseudo. Un même compte ne peut jamais être actif simultanément sur deux appareils.',
          'En cas de connexion depuis un nouvel appareil, une demande de confirmation expresse est envoyée à l’appareil déjà connecté. Aucune session active n’est interrompue sans la validation explicite de son titulaire.',
        ],
      },
      {
        heading: '3. Qualité audio, certification et Jetons Drop',
        paragraphs: [
          'Chaque auditeur choisit librement sa qualité de streaming et de téléchargement hors-ligne (sans dégradation automatique imposée par le réseau). Les paliers OPUS 64 kbps (Économie de données) et OPUS 128 kbps (Haute qualité) sont accessibles à tous ; les paliers OPUS 192 kbps et FLAC Lossless sont réservés aux comptes certifiés et Administrateurs.',
          'Les téléchargements hors-ligne sont scellés dans un coffre chiffré interne (format propriétaire DRP2) strictement lié au compte utilisateur : aucun fichier brut n’est exporté vers le stockage public de l’appareil. Les écoutes effectuées hors-ligne sont enregistrées localement et transmises pour vérification et comptabilisation juste au retour de la connexion.',
        ],
      },
      {
        heading: '4. Intégrité des écoutes et comportements interdits',
        paragraphs: [
          'Drop récompense exclusivement les écoutes humaines réelles vérifiées (bouclier ECG, durée réelle côté serveur, volume actif). Toute tentative d’automatisation, de contournement de sécurité, de manipulation de compteurs, d’extraction non autorisée de fichiers audio ou d’usurpation d’identité entraîne la suspension immédiate du compte.',
        ],
      },
      {
        heading: '5. Désactivation, suppression du compte et assistance',
        paragraphs: [
          'L’utilisateur peut à tout moment mettre son compte en pause (désactivation réversible) ou demander sa suppression définitive depuis Profil → Compte → Paramètres avancés & Zone sensible. La suppression définitive révoque immédiatement toutes les sessions et purge le coffre hors-ligne.',
          'Pour toute assistance technique ou question relative aux présentes CGU, le support Drop est joignable exclusivement via WhatsApp au +24174747013.',
        ],
      },
    ],
  },

  CONFIDENTIALITE: {
    id: 'CONFIDENTIALITE',
    slug: '/confidentialite',
    shortTitle: 'Confidentialité',
    fullTitle: 'Politique de Confidentialité & Données Personnelles',
    subtitle:
      'Transparence complète sur les données collectées par Drop (Mmedia Universe), leur sécurité et vos droits.',
    lastUpdated: DROP_LEGAL_LAST_UPDATED,
    sections: [
      {
        heading: '1. Données strictement nécessaires collectées',
        paragraphs: [
          'Lors de votre connexion via le bouton Google (Google Cloud / Google OAuth), Drop reçoit uniquement votre adresse email, votre nom d’affichage et votre identifiant de compte. Lors de l’onboarding, vous choisissez votre @pseudo, un avatar vectoriel intégré (sans envoi de photo personnelle obligatoire) et vos préférences musicales et audio.',
          'Pour protéger votre compte contre les connexions non autorisées et assurer la règle mono-appareil, Drop enregistre des caractéristiques techniques de vos appareils autorisés (modèle/type d’appareil, système d’exploitation, navigateur, empreinte technique anonyme et adresse IP masquée).',
        ],
      },
      {
        heading: '2. Finalités d’utilisation et zéro revente',
        paragraphs: [
          'Vos données servent exclusivement à : authentifier votre session via Google, sécuriser l’accès mono-appareil, conserver votre bibliothèque (favoris, playlists, reprise de lecture), valider vos écoutes organiques (en ligne et hors-ligne) afin de rémunérer équitablement les artistes, et vous afficher des notifications utiles et horodatées.',
          'Drop et sa société mère Mmedia Universe ne vendent, ne louent et ne cèdent jamais vos données personnelles à des courtiers publicitaires tiers.',
        ],
      },
      {
        heading: '3. Sécurité, stockage et conservation',
        paragraphs: [
          'Les données de compte, de catalogue et d’écoutes validées sont hébergées sur une infrastructure chiffrée en transit (TLS/HSTS) et au repos (Supabase PostgreSQL avec contrôle d’accès strict par ligne — Row Level Security). L’authentification repose sur Google Cloud / Google OAuth. Les fichiers téléchargés hors-ligne restent chiffrés dans votre navigateur (AES-GCM 256 bits) et sont automatiquement purgés lors de la déconnexion.',
        ],
      },
      {
        heading: '4. Vos droits (accès, rectification, effacement)',
        paragraphs: [
          'Conformément aux principes de protection des données personnelles (loi gabonaise sur la protection des données personnelles / APDPVP et standards RGPD), vous disposez d’un droit d’accès, de rectification, d’opposition et d’effacement de vos données.',
          'Vous pouvez modifier votre nom, vos préférences et vos notifications, désactiver temporairement votre compte ou supprimer définitivement l’intégralité de vos données personnelles directement depuis Profil → Compte, ou contacter directement le support Drop sur WhatsApp au +24174747013.',
        ],
      },
    ],
  },

  MENTIONS_LEGALES: {
    id: 'MENTIONS_LEGALES',
    slug: '/mentions-legales',
    shortTitle: 'Mentions légales',
    fullTitle: 'Mentions Légales, Droits d’Auteur & Conformité BUGADA',
    subtitle:
      'Éditeur (Mmedia Universe), direction, origine Épamboa, infrastructure technique et gouvernance des droits.',
    lastUpdated: DROP_LEGAL_LAST_UPDATED,
    sections: [
      {
        heading: '1. Éditeur, société mère et origine',
        paragraphs: [
          'Application : Drop — une entité de Mmedia Universe.',
          'Société mère : Mmedia Universe. Direction de publication : Ghislain DIYOMBI MEA, Co-fondateur et PDG de Mmedia Universe.',
          'Origine & développement : Drop est développée à Épamboa, regroupement de villages situé au Gabon, dans la province de la Ngounié (département de l’Ogoulou / zone de Mimongo).',
          'Support et contact unique : exclusivement via WhatsApp au +24174747013 (aucune adresse email de support n’est ouverte pour le moment).',
        ],
      },
      {
        heading: '2. Infrastructure technique et hébergement',
        paragraphs: [
          'Authentification & identité : Google Cloud Console / Google OAuth (Google LLC) pour la connexion sécurisée via le bouton « Continuer avec Google ».',
          'Application web & fonctions API : Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis.',
          'Base de données PostgreSQL, gestion de session & stockage audio chiffré : Supabase Inc., 970 Toa Payoh North, Singapour / régions cloud sécurisées.',
        ],
      },
      {
        heading: '3. Propriété intellectuelle et répartition équitable des droits',
        paragraphs: [
          'L’ensemble des œuvres musicales, pochettes, paroles et crédits publiés sur Drop demeure la propriété exclusive de leurs auteurs, compositeurs, beatmakers, interprètes, producteurs et maisons de disques.',
          'Drop applique une séparation comptable stricte entre écoutes organiques validées (éligibles à la répartition des droits et aux classements officiels, en cohérence avec les standards BUGADA) et écoutes issues de campagnes promotionnelles sponsorisées.',
        ],
      },
      {
        heading: '4. Portail Partenaires & procédure de retrait / contestation',
        paragraphs: [
          'Les artistes, labels et maisons de disques disposent d’un espace privé dédié protégé par mot de passe permettant de soumettre leurs œuvres, suivre leurs statistiques réelles, consulter leurs revenus estimés en FCFA et discuter directement avec les administrateurs Drop.',
          'Toute demande de retrait pour atteinte aux droits d’auteur, contestation de crédits ou demande d’assistance est traitée directement via le support WhatsApp officiel de Drop au +24174747013 avec présentation des justificatifs de titularité.',
        ],
      },
    ],
  },
};

export const LEGAL_DOCUMENTS_LIST: LegalDocumentSpec[] = [
  LEGAL_DOCUMENTS.CGU,
  LEGAL_DOCUMENTS.CONFIDENTIALITE,
  LEGAL_DOCUMENTS.MENTIONS_LEGALES,
];

export function resolveLegalDocFromPathname(pathname: string): LegalDocumentId | null {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  if (clean === '/cgu' || clean === '/terms') return 'CGU';
  if (clean === '/confidentialite' || clean === '/privacy') return 'CONFIDENTIALITE';
  if (clean === '/mentions-legales' || clean === '/legal') return 'MENTIONS_LEGALES';
  return null;
}
