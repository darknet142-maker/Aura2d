export type UniversalActionCategory =
  | 'BIBLIOTHEQUE'
  | 'PROFIL_COMPTE'
  | 'LECTEUR_AUDIO'
  | 'DECOUVERTE'
  | 'ADMIN';

export type UniversalActionId =
  | 'OPEN_PROFILE_FAVORITES'
  | 'OPEN_PROFILE_PLAYLISTS'
  | 'OPEN_PROFILE_ARTISTS'
  | 'OPEN_PROFILE_AVATAR'
  | 'OPEN_PROFILE_ACCOUNT'
  | 'OPEN_ADD_TO_PLAYLIST'
  | 'OPEN_QUEUE'
  | 'OPEN_EQUALIZER'
  | 'OPEN_OPTIONS'
  | 'OPEN_LYRICS'
  | 'OPEN_TREND_STUDIO'
  | 'OPEN_OFFLINE_VAULT'
  | 'OPEN_SUBSCRIPTION_PRO'
  | 'OPEN_MISSIONS'
  | 'OPEN_RANKINGS'
  | 'OPEN_EXPLORER'
  | 'OPEN_FEED_RECOS'
  | 'OPEN_AWARDS'
  | 'OPEN_NOTIFICATIONS'
  | 'OPEN_ACTIVE_TRACK_SHEET'
  | 'OPEN_RECOMMEND_MODAL'
  | 'RETURN_TO_PLAYER'
  | 'ACTION_TOGGLE_PLAY'
  | 'ACTION_JUMP_DROP'
  | 'ACTION_TOGGLE_SHUFFLE'
  | 'ACTION_CYCLE_REPEAT'
  | 'OPEN_ADMIN_STUDIO';

export interface UniversalSearchActionItem {
  id: UniversalActionId;
  title: string;
  subtitle: string;
  category: UniversalActionCategory;
  categoryLabel: string;
  badge?: string;
  keywords: string[];
  adminOnly?: boolean;
  requiresAwardsEnabled?: boolean;
}

export const UNIVERSAL_SEARCH_ACTIONS: UniversalSearchActionItem[] = [
  {
    id: 'OPEN_PROFILE_FAVORITES',
    title: 'Mes Favoris (Titres aimés)',
    subtitle: 'Mon Profil → Bibliothèque → Favoris',
    category: 'BIBLIOTHEQUE',
    categoryLabel: 'Bibliothèque',
    badge: 'Profil',
    keywords: ['favoris', 'favori', 'aimes', 'likes', 'coeur', 'heart', 'biblio', 'bibliotheque', 'sauvegardes'],
  },
  {
    id: 'OPEN_PROFILE_PLAYLISTS',
    title: 'Mes Playlists & Sélections',
    subtitle: 'Mon Profil → Bibliothèque → Playlists',
    category: 'BIBLIOTHEQUE',
    categoryLabel: 'Bibliothèque',
    badge: 'Profil',
    keywords: ['playlist', 'playlists', 'selections', 'listes', 'albums', 'biblio', 'bibliotheque', 'creer playlist'],
  },
  {
    id: 'OPEN_PROFILE_ARTISTS',
    title: 'Artistes suivis & Abonnements',
    subtitle: 'Mon Profil → Bibliothèque → Artistes',
    category: 'BIBLIOTHEQUE',
    categoryLabel: 'Bibliothèque',
    badge: 'Profil',
    keywords: ['artistes suivis', 'abonnements', 'suivis', 'follow', 'following', 'mes artistes'],
  },
  {
    id: 'OPEN_ADD_TO_PLAYLIST',
    title: 'Ajouter le titre en cours à une playlist',
    subtitle: 'Ouvre le sélecteur rapide de playlists',
    category: 'BIBLIOTHEQUE',
    categoryLabel: 'Action rapide',
    keywords: ['ajouter playlist', 'sauvegarder titre', 'enregistrer', 'selection'],
  },
  {
    id: 'OPEN_PROFILE_AVATAR',
    title: 'Mon Profil, Avatar & Nom d’utilisateur',
    subtitle: 'Choisir parmi 12 avatars hors-ligne, pseudo (verrou 6 mois) et préférences audio',
    category: 'PROFIL_COMPTE',
    categoryLabel: 'Profil & Compte',
    badge: '12 Avatars',
    keywords: ['avatar', 'photo', 'profil', 'pseudo', 'username', 'nom utilisateur', 'preferences', 'qualite audio', 'energie'],
  },
  {
    id: 'OPEN_PROFILE_ACCOUNT',
    title: 'Mon Compte, Pause, Suppression & Sécurité',
    subtitle: 'Gérer votre session Google, mettre en pause ou supprimer le compte',
    category: 'PROFIL_COMPTE',
    categoryLabel: 'Profil & Compte',
    badge: 'Sécurité',
    keywords: ['compte', 'supprimer', 'delete', 'desactiver', 'pause', 'deconnexion', 'logout', 'securite', 'google', 'fragment', 'gardien', 'cle'],
  },
  {
    id: 'OPEN_SUBSCRIPTION_PRO',
    title: 'Abonnement DROP PRO & Pass Mobile Money',
    subtitle: 'Pass 24h, 7J, Mensuel via Airtel Money, Moov Money ou 100 % Jetons',
    category: 'PROFIL_COMPTE',
    categoryLabel: 'Abonnement',
    badge: 'PRO',
    keywords: ['pro', 'premium', 'abonnement', 'pass', 'airtel', 'moov', 'payer', 'forfait', 'upgrade', 'drop off'],
  },
  {
    id: 'OPEN_EQUALIZER',
    title: 'Console Égaliseur, Spatialisation 3D & Mode Drop',
    subtitle: 'EQ paramétrique 5 bandes, RTA temps réel, Crossfade & réglage Drop',
    category: 'LECTEUR_AUDIO',
    categoryLabel: 'Audio & Studio',
    badge: 'DSP',
    keywords: ['egaliseur', 'equalizer', 'eq', 'console', 'audio', 'basses', 'bass', 'spatial', '3d', 'crossfade', 'non-stop', 'drop', 'son'],
  },
  {
    id: 'OPEN_OPTIONS',
    title: 'Options & Compte (Volume, Démarrage Drop)',
    subtitle: 'Menu rapide : démarrage Drop, volume master, fiches et profil',
    category: 'LECTEUR_AUDIO',
    categoryLabel: 'Réglages',
    keywords: ['options', 'parametres', 'settings', 'reglages', 'volume', 'demarrage drop', 'compte'],
  },
  {
    id: 'OPEN_QUEUE',
    title: 'File d’attente de lecture',
    subtitle: 'Voir et lancer directement les prochains morceaux',
    category: 'LECTEUR_AUDIO',
    categoryLabel: 'Lecteur',
    keywords: ['file', 'queue', 'attente', 'suivants', 'prochains', 'up next'],
  },
  {
    id: 'OPEN_LYRICS',
    title: 'Paroles Synchronisées (Karaoké)',
    subtitle: 'Affichage temps réel et partage d’extraits (DROP PRO)',
    category: 'LECTEUR_AUDIO',
    categoryLabel: 'Lecteur',
    badge: 'PRO',
    keywords: ['paroles', 'lyrics', 'karaoke', 'texte', 'chant', 'parolier'],
  },
  {
    id: 'OPEN_TREND_STUDIO',
    title: 'Studio Vidéo Trend 30s',
    subtitle: 'Enregistrer une vidéo musicale 30s calée sur le Drop',
    category: 'DECOUVERTE',
    categoryLabel: 'Création',
    badge: '30s',
    keywords: ['trend', 'video', 'camera', '30s', 'filmer', 'clip', 'enregistrer', 'studio video', 'tiktok', 'reel'],
  },
  {
    id: 'OPEN_OFFLINE_VAULT',
    title: 'Coffre Hors-Ligne Chiffré (DRP2)',
    subtitle: 'Écouter sans connexion data dans le coffre DRM interne (DROP PRO)',
    category: 'LECTEUR_AUDIO',
    categoryLabel: 'Audio & DRM',
    badge: 'DRM',
    keywords: ['hors ligne', 'offline', 'telecharger', 'cache', 'coffre', 'drm', 'drp2', 'sans internet', 'sans data'],
  },
  {
    id: 'OPEN_MISSIONS',
    title: 'Missions Sponsorisées & Jetons Gratuits',
    subtitle: 'Écoutez 30s pour gagner des jetons et débloquer DROP PRO',
    category: 'DECOUVERTE',
    categoryLabel: 'Récompenses',
    badge: 'Jetons',
    keywords: ['missions', 'jetons', 'tokens', 'recompenses', 'gagner', 'gratuit', 'bonus', 'sponsorise'],
  },
  {
    id: 'OPEN_RANKINGS',
    title: 'Classements Officiels & Top 10 Gabon',
    subtitle: 'Artistes, Beatmakers, Ingés Son, Paroliers, Labels & Éclaireurs',
    category: 'DECOUVERTE',
    categoryLabel: 'Charts',
    keywords: ['classements', 'classement', 'rangs', 'top', 'charts', 'hit', 'eclaireurs', 'leaderboard', 'tendance'],
  },
  {
    id: 'OPEN_FEED_RECOS',
    title: 'React.',
    subtitle: 'Réactions vidéo/audio 30s, séries (jusqu’à 5 épisodes) et communauté DROP',
    category: 'DECOUVERTE',
    categoryLabel: 'React.',
    keywords: ['react', 'fil', 'feed', 'communaute', 'recommandations', 'recos', 'social', 'statuts', 'amis', 'series'],
  },
  {
    id: 'OPEN_EXPLORER',
    title: 'Explorer le Catalogue DROP',
    subtitle: 'Nouveautés, Drops tendances, genres musicaux et albums',
    category: 'DECOUVERTE',
    categoryLabel: 'Navigation',
    keywords: ['explorer', 'decouvrir', 'accueil', 'home', 'catalogue', 'nouveautes', 'genres'],
  },
  {
    id: 'OPEN_AWARDS',
    title: 'DROP Awards, Palmarès & Certifications',
    subtitle: 'Votes du public, Blind Test jury et disques certifiés',
    category: 'DECOUVERTE',
    categoryLabel: 'Cérémonie',
    requiresAwardsEnabled: true,
    keywords: ['awards', 'palmares', 'certifications', 'trophees', 'blind test', 'votes', 'or', 'platine', 'diamant'],
  },
  {
    id: 'OPEN_NOTIFICATIONS',
    title: 'Centre de Notifications',
    subtitle: 'Alertes missions, certifications et activités récentes',
    category: 'PROFIL_COMPTE',
    categoryLabel: 'Alertes',
    keywords: ['notifications', 'notifs', 'alertes', 'cloche', 'messages'],
  },
  {
    id: 'OPEN_ACTIVE_TRACK_SHEET',
    title: 'Fiche, Crédits Studio & Split Royalties du titre actif',
    subtitle: 'BPM, tonalité Camelot, beatmaker, label et certification',
    category: 'LECTEUR_AUDIO',
    categoryLabel: 'Métadonnées',
    keywords: ['fiche', 'credits', 'royalties', 'split', 'bpm', 'camelot', 'info', 'details titre'],
  },
  {
    id: 'OPEN_RECOMMEND_MODAL',
    title: 'Partager ou créer un React. sur le titre en cours',
    subtitle: 'Publier dans React. ou enregistrer un React. 30s (vidéo/audio)',
    category: 'DECOUVERTE',
    categoryLabel: 'Partage',
    keywords: ['partager', 'share', 'recommander', 'publier', 'react'],
  },
  {
    id: 'ACTION_JUMP_DROP',
    title: 'Sauter directement au Drop du titre actif',
    subtitle: 'Aller instantanément au refrain / section Drop',
    category: 'LECTEUR_AUDIO',
    categoryLabel: 'Commande',
    keywords: ['sauter drop', 'aller au drop', 'cue drop', 'refrain'],
  },
  {
    id: 'ACTION_TOGGLE_PLAY',
    title: 'Lecture / Pause du lecteur',
    subtitle: 'Démarrer ou mettre en pause la piste active',
    category: 'LECTEUR_AUDIO',
    categoryLabel: 'Commande',
    keywords: ['play', 'pause', 'lecture', 'jouer', 'stop', 'arreter'],
  },
  {
    id: 'ACTION_TOGGLE_SHUFFLE',
    title: 'Activer / Désactiver la lecture aléatoire',
    subtitle: 'Mélanger intelligemment l’ordre des titres',
    category: 'LECTEUR_AUDIO',
    categoryLabel: 'Commande',
    keywords: ['aleatoire', 'shuffle', 'melanger', 'random'],
  },
  {
    id: 'ACTION_CYCLE_REPEAT',
    title: 'Changer le mode Répétition (Boucle)',
    subtitle: 'Désactivé → Projet → Titre en boucle',
    category: 'LECTEUR_AUDIO',
    categoryLabel: 'Commande',
    keywords: ['repeter', 'repeat', 'boucle', 'loop'],
  },
  {
    id: 'RETURN_TO_PLAYER',
    title: 'Revenir au Lecteur 3D Cover Flow',
    subtitle: 'Afficher la pochette 3D en plein écran',
    category: 'LECTEUR_AUDIO',
    categoryLabel: 'Navigation',
    keywords: ['lecteur', 'player', 'coverflow', 'pochette', '3d'],
  },
  {
    id: 'OPEN_ADMIN_STUDIO',
    title: 'Studio Admin & Sécurité Super Admin God',
    subtitle: 'Catalogue, Royalties, Coffre 4-Clés 32 car. & Sentinelle',
    category: 'ADMIN',
    categoryLabel: 'Administration',
    badge: 'ADMIN',
    adminOnly: true,
    keywords: ['admin', 'studio admin', 'backoffice', 'super admin', 'god', 'sentinelle', '4 cles', 'gardiens', 'honeypot', 'upload'],
  },
];

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function searchUniversalActions(params: {
  query: string;
  isAdmin: boolean;
  enableAwardsCeremony: boolean;
  limit?: number;
}): { action: UniversalSearchActionItem; score: number }[] {
  const q = normalizeText(params.query);
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);

  const scored: { action: UniversalSearchActionItem; score: number }[] = [];

  for (const action of UNIVERSAL_SEARCH_ACTIONS) {
    if (action.adminOnly && !params.isAdmin) continue;
    if (action.requiresAwardsEnabled && !params.enableAwardsCeremony) continue;

    const normTitle = normalizeText(action.title);
    const normSub = normalizeText(action.subtitle);
    const normCat = normalizeText(action.categoryLabel);
    const normKeywords = action.keywords.map(normalizeText);

    let score = 0;

    if (normTitle === q || normKeywords.includes(q)) {
      score = 120;
    } else if (normTitle.startsWith(q) || normKeywords.some((k) => k.startsWith(q))) {
      score = 100;
    } else if (normTitle.includes(q) || normKeywords.some((k) => k.includes(q))) {
      score = 84;
    } else if (normSub.includes(q) || normCat.includes(q)) {
      score = 62;
    } else if (tokens.length > 1) {
      const haystack = `${normTitle} ${normSub} ${normCat} ${normKeywords.join(' ')}`;
      const matchedTokens = tokens.filter((t) => haystack.includes(t)).length;
      if (matchedTokens === tokens.length) {
        score = 78;
      } else if (matchedTokens > 0 && matchedTokens >= Math.ceil(tokens.length * 0.6)) {
        score = 48;
      }
    }

    if (score > 0) {
      scored.push({ action, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, params.limit ?? 8);
}
