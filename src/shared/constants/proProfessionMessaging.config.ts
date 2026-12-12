/**
 * Messages préremplis, services par défaut, délais et conditions adaptés
 * à CHAQUE métier professionnel de l'écosystème DROP.
 * Garantit qu'on n'envoie JAMAIS un texte de beatmaker ou d'ingé son à un réalisateur (et inversement).
 */

export interface ProfessionContactPreset {
  defaultServiceType: string;
  defaultDeadline: string;
  defaultConditions: string;
  defaultBudgetFcfa: number;
  buildOpeningMessage: (params: {
    targetName: string;
    trackTitle?: string | null;
    demoTitle?: string | null;
  }) => string;
  quickReplies: string[];
  acceptedDemoKinds: ('AUDIO' | 'VIDEO' | 'IMAGE')[];
  demoUploadHint: string;
}

const PRESETS: Record<string, ProfessionContactPreset> = {
  DIRECTOR: {
    defaultServiceType: 'Réalisation de clip officiel',
    defaultDeadline: 'Tournage & montage sous 2 à 3 semaines',
    defaultConditions: 'Acompte 40 % au tournage, 60 % à la livraison du clip final 4K.',
    defaultBudgetFcfa: 500_000,
    buildOpeningMessage: ({ targetName, trackTitle, demoTitle }) => {
      if (demoTitle) {
        return `Bonjour ${targetName}, j’ai regardé votre démo visuelle « ${demoTitle} » sur DROP et j’aime beaucoup votre direction. J’aimerais discuter de la réalisation d’un clip officiel${trackTitle ? ` pour le titre « ${trackTitle} »` : ''}.`;
      }
      if (trackTitle) {
        return `Bonjour ${targetName}, j’aimerais vous confier la réalisation du clip officiel du titre « ${trackTitle} » publié sur DROP. Quelles sont vos disponibilités de tournage et vos formules ?`;
      }
      return `Bonjour ${targetName}, j’ai consulté votre profil de réalisateur sur DROP. J’aimerais échanger avec vous sur un projet de clip vidéo (concept, tournage et montage).`;
    },
    quickReplies: [
      'Quel est votre tarif pour un clip complet (tournage + montage + étalonnage) ?',
      'Avez-vous des créneaux de tournage disponibles ce mois-ci ?',
      'Pouvons-nous discuter du scénario et des repérages ?',
    ],
    acceptedDemoKinds: ['VIDEO', 'IMAGE'],
    demoUploadHint: 'Ajoutez un extrait de clip ou showreel de 30s max (compressé automatiquement en 720p haute netteté).',
  },
  SOUND_ENGINEER: {
    defaultServiceType: 'Mixage & Mastering studio',
    defaultDeadline: 'Livraison sous 72 heures ouvrées',
    defaultConditions: '2 séries de révisions incluses, livraison WAV 24-bit calibré -14 LUFS.',
    defaultBudgetFcfa: 100_000,
    buildOpeningMessage: ({ targetName, trackTitle, demoTitle }) => {
      if (demoTitle) {
        return `Bonjour ${targetName}, j’ai écouté votre démo audio « ${demoTitle} » sur DROP : le rendu sonore est très propre. J’aimerais vous confier le mixage/mastering${trackTitle ? ` de « ${trackTitle} »` : ' de mon prochain titre'}.`;
      }
      if (trackTitle) {
        return `Bonjour ${targetName}, je recherche un ingénieur son pour le mixage et le mastering de « ${trackTitle} ». Pouvez-vous me partager vos tarifs par piste et vos délais ?`;
      }
      return `Bonjour ${targetName}, j’ai consulté votre profil d’ingénieur son sur DROP. J’ai des pistes multipistes prêtes pour le mixage et le mastering : quelles sont vos disponibilités ?`;
    },
    quickReplies: [
      'Quel est votre tarif pour un mixage + mastering complet (pistes séparées) ?',
      'Combien de révisions incluez-vous dans votre prestation ?',
      'Acceptez-vous les pistes multipistes à distance ?',
    ],
    acceptedDemoKinds: ['AUDIO'],
    demoUploadHint: 'Ajoutez un extrait audio Avant/Après ou masterisé de 30s max (compressé en Opus 96 kbps transparent).',
  },
  RECORDING_STUDIO: {
    defaultServiceType: 'Réservation session d’enregistrement studio',
    defaultDeadline: 'Session de 4 heures cette semaine',
    defaultConditions: 'Acompte 30 % à la réservation, prise de voix + ingénieur résident inclus.',
    defaultBudgetFcfa: 75_000,
    buildOpeningMessage: ({ targetName, trackTitle, demoTitle }) => {
      if (demoTitle) {
        return `Bonjour ${targetName}, j’ai découvert la qualité de vos prises sur la démo « ${demoTitle} ». Je souhaiterais réserver une session d’enregistrement dans votre studio.`;
      }
      if (trackTitle) {
        return `Bonjour ${targetName}, j’aimerais réserver une session studio pour enregistrer de nouvelles voix autour du projet « ${trackTitle} ». Quels créneaux sont disponibles ?`;
      }
      return `Bonjour ${targetName}, j’ai vu votre studio d’enregistrement sur DROP. Pouvez-vous m’indiquer vos tarifs horaires/forfaits et vos prochains créneaux libres ?`;
    },
    quickReplies: [
      'Quels sont vos tarifs à l’heure et à la demi-journée ?',
      'Un ingénieur son est-il inclus pendant la session ?',
      'Quels créneaux sont libres cette semaine ?',
    ],
    acceptedDemoKinds: ['AUDIO', 'IMAGE', 'VIDEO'],
    demoUploadHint: 'Présentez une démo sonore enregistrée chez vous (30s max) ou des visuels HD de votre cabine.',
  },
  BEATMAKER: {
    defaultServiceType: 'Production de beats / instrumentale sur mesure',
    defaultDeadline: 'Envoi de propositions sous 48 heures',
    defaultConditions: 'Livraison des pistes séparées (stems WAV), licence exclusive ou partage droits à définir.',
    defaultBudgetFcfa: 150_000,
    buildOpeningMessage: ({ targetName, trackTitle, demoTitle }) => {
      if (demoTitle) {
        return `Bonjour ${targetName}, j’ai écouté votre prod « ${demoTitle} » sur DROP et ça colle vraiment à mon univers ! Est-elle disponible ou pouvons-nous créer une instru sur mesure ?`;
      }
      if (trackTitle) {
        return `Bonjour ${targetName}, j’aimerais collaborer avec vous sur des instrumentales dans la lignée de mon titre « ${trackTitle} ». Avez-vous des beats disponibles ?`;
      }
      return `Bonjour ${targetName}, j’ai consulté votre profil de beatmaker sur DROP. Je recherche des instrumentales originales pour mon prochain projet : pouvons-nous écouter vos prods ?`;
    },
    quickReplies: [
      'Cette instrumentale est-elle disponible en licence exclusive avec les stems ?',
      'Faites-vous des productions sur mesure à partir de références ?',
      'Quels sont vos tarifs beat exclusif vs partage de droits ?',
    ],
    acceptedDemoKinds: ['AUDIO'],
    demoUploadHint: 'Ajoutez vos meilleurs extraits de beats de 30s max (encodés en Opus 96 kbps, protégés contre le téléchargement).',
  },
  COLORIST: {
    defaultServiceType: 'Étalonnage & colorisation vidéo',
    defaultDeadline: 'Livraison sous 5 jours ouvrés',
    defaultConditions: '2 passes de retouches colorimétriques incluses, export Master ProRes / H.264.',
    defaultBudgetFcfa: 180_000,
    buildOpeningMessage: ({ targetName, trackTitle, demoTitle }) => {
      if (demoTitle) {
        return `Bonjour ${targetName}, votre rendu colorimétrique sur « ${demoTitle} » m’a beaucoup plu. Je cherche un coloriste pour étalonner mon prochain clip${trackTitle ? ` (« ${trackTitle} »)` : ''}.`;
      }
      return `Bonjour ${targetName}, j’ai consulté votre profil de coloriste sur DROP. J’ai un montage vidéo prêt pour l’étalonnage${trackTitle ? ` pour « ${trackTitle} »` : ''} : quels sont vos tarifs et délais ?`;
    },
    quickReplies: [
      'Travaillez-vous sur fichiers LOG / RAW (RED, Sony S-Log, Blackmagic) ?',
      'Quel est votre tarif et délai pour étalonner un clip de 3 minutes ?',
    ],
    acceptedDemoKinds: ['VIDEO', 'IMAGE'],
    demoUploadHint: 'Publiez un extrait vidéo 30s max ou un visuel Avant/Après étalonnage (compressé sans perte de teinte).',
  },
  CAMERAMAN: {
    defaultServiceType: 'Cadrage & direction photo (DOP)',
    defaultDeadline: 'Journée de tournage à planifier',
    defaultConditions: 'Forfait journée avec matériel caméra/optiques à préciser.',
    defaultBudgetFcfa: 250_000,
    buildOpeningMessage: ({ targetName, trackTitle, demoTitle }) => {
      if (demoTitle) {
        return `Bonjour ${targetName}, j’ai vu votre démo de cadrage « ${demoTitle} » sur DROP. Je recherche un cadreur / DOP pour un tournage${trackTitle ? ` lié au titre « ${trackTitle} »` : ''}.`;
      }
      return `Bonjour ${targetName}, j’ai vu votre profil de cadreur / DOP sur DROP. Êtes-vous disponible pour un prochain tournage de clip ou live session ?`;
    },
    quickReplies: [
      'Quel est votre forfait journée avec caméra et stabilisateur ?',
      'Quelles sont vos prochaines disponibilités de tournage ?',
    ],
    acceptedDemoKinds: ['VIDEO', 'IMAGE'],
    demoUploadHint: 'Ajoutez un extrait de plans tournés de 30s max (720p optimisé).',
  },
  PHOTOGRAPHER: {
    defaultServiceType: 'Shooting photo & direction cover',
    defaultDeadline: 'Shooting + retouches sous 5 jours',
    defaultConditions: 'Sélection de photos retouchées HD + format carré cover streaming inclus.',
    defaultBudgetFcfa: 120_000,
    buildOpeningMessage: ({ targetName, trackTitle, demoTitle }) => {
      if (demoTitle) {
        return `Bonjour ${targetName}, j’aime beaucoup votre visuel « ${demoTitle} » sur DROP. Je souhaite organiser un shooting photo pour ma prochaine pochette${trackTitle ? ` (« ${trackTitle} »)` : ''}.`;
      }
      return `Bonjour ${targetName}, j’ai vu votre portfolio photo sur DROP. Je prépare une sortie musicale et je recherche un photographe pour la cover et le press-kit.`;
    },
    quickReplies: [
      'Combien de photos retouchées inclut votre forfait cover ?',
      'Shootez-vous en studio ou en extérieur à Libreville ?',
    ],
    acceptedDemoKinds: ['IMAGE'],
    demoUploadHint: 'Ajoutez vos meilleures photos / pochettes (converties automatiquement en WebP HD léger).',
  },
  PROMOTER: {
    defaultServiceType: 'Booking scène, concert & promotion',
    defaultDeadline: 'Planification sous 2 semaines',
    defaultConditions: 'Commission ou forfait événementiel à convenir avant signature.',
    defaultBudgetFcfa: 200_000,
    buildOpeningMessage: ({ targetName, trackTitle }) =>
      `Bonjour ${targetName}, j’ai consulté votre profil de promoteur / booking sur DROP. Je souhaite discuter de dates de concert, showcases ou de la promotion${trackTitle ? ` de « ${trackTitle} »` : ' de mon projet'}.`,
    quickReplies: [
      'Quels événements ou scènes programmez-vous prochainement ?',
      'Quelles sont vos conditions d’accompagnement promo / booking ?',
    ],
    acceptedDemoKinds: ['VIDEO', 'IMAGE'],
    demoUploadHint: 'Partagez un aftermovie court (30s max) ou des affiches d’événements déjà produits.',
  },
  CHOREOGRAPHER: {
    defaultServiceType: 'Chorégraphie clip & direction scénique',
    defaultDeadline: 'Répétitions + tournage sous 10 jours',
    defaultConditions: 'Création chorégraphique, répétitions et présence plateau incluses.',
    defaultBudgetFcfa: 180_000,
    buildOpeningMessage: ({ targetName, trackTitle, demoTitle }) => {
      if (demoTitle) {
        return `Bonjour ${targetName}, votre démo chorégraphique « ${demoTitle} » sur DROP est très forte ! Je cherche un(e) chorégraphe pour mon prochain clip${trackTitle ? ` (« ${trackTitle} »)` : ''}.`;
      }
      return `Bonjour ${targetName}, j’ai consulté votre profil de chorégraphe sur DROP. J’aimerais monter une chorégraphie avec danseurs pour un clip ou une scène.`;
    },
    quickReplies: [
      'Pouvez-vous également mobiliser votre équipe de danseurs ?',
      'Quel est votre forfait création + répétitions + journée de tournage ?',
    ],
    acceptedDemoKinds: ['VIDEO', 'IMAGE'],
    demoUploadHint: 'Ajoutez un extrait de chorégraphie de 30s max (720p fluide).',
  },
  ARTIST: {
    defaultServiceType: 'Proposition de collaboration professionnelle',
    defaultDeadline: 'À convenir ensemble',
    defaultConditions: 'Modalités, droits et livrables à valider ensemble dans le chat.',
    defaultBudgetFcfa: 250_000,
    buildOpeningMessage: ({ targetName, trackTitle }) =>
      trackTitle
        ? `Bonjour ${targetName}, j’ai écouté votre titre « ${trackTitle} » sur DROP et j’aimerais vous proposer une collaboration professionnelle sur ce projet.`
        : `Bonjour ${targetName}, j’ai consulté votre profil d’artiste sur DROP et j’aimerais échanger avec vous au sujet d’une collaboration.`,
    quickReplies: [
      'Je souhaite vous proposer mes services sur ce titre.',
      'Êtes-vous ouvert à une collaboration sur votre prochain projet ?',
    ],
    acceptedDemoKinds: ['AUDIO', 'VIDEO', 'IMAGE'],
    demoUploadHint: 'Ajoutez des extraits studio ou maquettes de 30s max pour présenter votre univers.',
  },
};

PRESETS.LABEL = PRESETS.ARTIST;
PRESETS.RECORD_HOUSE = PRESETS.ARTIST;

export function getProfessionContactPreset(entityType?: string | null): ProfessionContactPreset {
  if (!entityType) return PRESETS.ARTIST;
  return PRESETS[entityType] || PRESETS.ARTIST;
}

/**
 * Quand un professionnel créatif (ex. Réalisateur ou Beatmaker) contacte un Artiste/Label,
 * le message et le service par défaut doivent refléter le métier de l'EXPÉDITEUR !
 */
export function buildContextualProposalDefaults(params: {
  senderEntityType?: string | null;
  targetEntityType?: string | null;
  targetName: string;
  trackTitle?: string | null;
  demoTitle?: string | null;
}) {
  const targetIsArtistSide =
    params.targetEntityType === 'ARTIST' ||
    params.targetEntityType === 'LABEL' ||
    params.targetEntityType === 'RECORD_HOUSE';
  const senderIsCreative =
    Boolean(params.senderEntityType) &&
    params.senderEntityType !== 'ARTIST' &&
    params.senderEntityType !== 'LABEL' &&
    params.senderEntityType !== 'RECORD_HOUSE';

  if (targetIsArtistSide && senderIsCreative && params.senderEntityType) {
    const senderPreset = getProfessionContactPreset(params.senderEntityType);
    const trackMention = params.trackTitle
      ? ` pour votre titre « ${params.trackTitle} » sur DROP`
      : ' pour votre prochain projet sur DROP';
    return {
      serviceType: senderPreset.defaultServiceType,
      deadlineLabel: senderPreset.defaultDeadline,
      conditionsText: senderPreset.defaultConditions,
      budgetFcfa: senderPreset.defaultBudgetFcfa,
      openingMessage: `Bonjour ${params.targetName}, je vous propose mes services (${senderPreset.defaultServiceType.toLowerCase()})${trackMention}. Vous pouvez consulter mes démos sur mon profil DROP — discutons de vos attentes !`,
      quickReplies: senderPreset.quickReplies,
    };
  }

  const targetPreset = getProfessionContactPreset(params.targetEntityType);
  return {
    serviceType: targetPreset.defaultServiceType,
    deadlineLabel: targetPreset.defaultDeadline,
    conditionsText: targetPreset.defaultConditions,
    budgetFcfa: targetPreset.defaultBudgetFcfa,
    openingMessage: targetPreset.buildOpeningMessage({
      targetName: params.targetName,
      trackTitle: params.trackTitle,
      demoTitle: params.demoTitle,
    }),
    quickReplies: targetPreset.quickReplies,
  };
}
