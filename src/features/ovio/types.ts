export type OvioVideoCategory =
  | 'CLIPS_OFFICIELS'
  | 'SESSIONS_LIVE'
  | 'FREESTYLES'
  | 'MAKING_OF'
  | 'INTERVIEWS'
  | 'SHORTS';

export type OvioCopyrightStatus =
  | 'VERIFIED'
  | 'PENDING_REVIEW'
  | 'DISPUTED'
  | 'DEMONETIZED'
  | 'TAKEDOWN';

export type OvioLicenseType =
  | 'EXCLUSIVE_DROP_OVIO'
  | 'STANDARD_ARTIST'
  | 'LABEL_DISTRIBUTION'
  | 'CREATIVE_COMMONS';

export type OvioVideoStatus = 'PUBLISHED' | 'PENDING' | 'SUSPENDED' | 'ARCHIVED';

export type OvioVideoQuality = 'AUTO' | '480P' | '720P' | '1080P' | '4K_HDR';

export interface OvioRightsSplits {
  artistPct: number;
  directorPct: number;
  labelPct: number;
  bugadaPct: number;
}

export interface OvioVideoItem {
  id: string;
  contentId: string;
  title: string;
  artistName: string;
  featuringArtists: string[];
  category: OvioVideoCategory;
  description: string;
  videoUrl: string;
  videoUrlHd: string | null;
  videoUrl4k: string | null;
  thumbnailUrl: string;
  durationSeconds: number;
  aspectRatio: '16:9' | '9:16';
  linkedTrackId: string | null;
  releaseYear: number;
  tags: string[];
  isPremiumOnly: boolean;
  copyrightStatus: OvioCopyrightStatus;
  copyrightHolder: string;
  directorName: string;
  producerName: string;
  labelName: string;
  isrcCode: string;
  licenseType: OvioLicenseType;
  territory: string;
  rightsSplits: OvioRightsSplits;
  monetizationEnabled: boolean;
  realViews: number;
  realLikes: number;
  realShares: number;
  watchSecondsTotal: number;
  status: OvioVideoStatus;
  publishedAtIso: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type OvioClaimReason =
  | 'UNLICENSED_AUDIO'
  | 'UNAUTHORIZED_VIDEO_COPY'
  | 'DIRECTOR_PRODUCER_RIGHTS'
  | 'IMPERSONATION'
  | 'OTHER';

export type OvioClaimStatus =
  | 'OPEN'
  | 'UNDER_REVIEW'
  | 'UPHELD_TAKEDOWN'
  | 'UPHELD_DEMONETIZED'
  | 'REJECTED';

export interface OvioCopyrightClaim {
  id: string;
  videoId: string;
  claimantName: string;
  claimantContact: string;
  claimantRole: 'RIGHTS_HOLDER' | 'ARTIST' | 'LABEL' | 'DIRECTOR' | 'BUGADA' | 'LISTENER';
  reason: OvioClaimReason;
  timestampRef: string | null;
  evidenceDetails: string;
  status: OvioClaimStatus;
  adminResolutionNote: string | null;
  resolvedBy: string | null;
  createdAtIso: string;
  resolvedAtIso: string | null;
}

export interface OvioVideoComment {
  id: string;
  videoId: string;
  userId: string;
  authorName: string;
  authorIsVerified: boolean;
  body: string;
  createdAtIso: string;
}

export const OVIO_CATEGORY_LIST: Array<{ id: 'ALL' | OvioVideoCategory; label: string }> = [
  { id: 'ALL', label: 'Tous' },
  { id: 'CLIPS_OFFICIELS', label: 'Clips Officiels' },
  { id: 'SESSIONS_LIVE', label: 'Sessions Live' },
  { id: 'FREESTYLES', label: 'Freestyles' },
  { id: 'MAKING_OF', label: 'Making-of & Docs' },
  { id: 'INTERVIEWS', label: 'Interviews' },
  { id: 'SHORTS', label: 'Shorts' },
];

export const OVIO_LICENSE_LABELS: Record<OvioLicenseType, string> = {
  EXCLUSIVE_DROP_OVIO: 'Exclusivité DROP / OVIO',
  STANDARD_ARTIST: 'Licence Standard Artiste',
  LABEL_DISTRIBUTION: 'Distribution Label Certifiée',
  CREATIVE_COMMONS: 'Creative Commons Attribution',
};

export const OVIO_COPYRIGHT_BADGES: Record<
  OvioCopyrightStatus,
  { label: string; cls: string }
> = {
  VERIFIED: {
    label: 'Droits vérifiés',
    cls: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300',
  },
  PENDING_REVIEW: {
    label: 'Vérification droits',
    cls: 'bg-amber-500/15 border-amber-400/35 text-amber-200',
  },
  DISPUTED: {
    label: 'Réclamation en cours',
    cls: 'bg-rose-500/15 border-rose-400/40 text-rose-200',
  },
  DEMONETIZED: {
    label: 'Démonétisé (Copyright)',
    cls: 'bg-orange-500/15 border-orange-400/40 text-orange-200',
  },
  TAKEDOWN: {
    label: 'Retiré (Atteinte droits)',
    cls: 'bg-rose-600/20 border-rose-500/50 text-rose-200',
  },
};

export const OVIO_CLAIM_REASON_LABELS: Record<OvioClaimReason, string> = {
  UNLICENSED_AUDIO: 'Utilisation audio sans autorisation',
  UNAUTHORIZED_VIDEO_COPY: 'Copie non autorisée d’un clip vidéo',
  DIRECTOR_PRODUCER_RIGHTS: 'Droits réalisateur / producteur non crédités',
  IMPERSONATION: 'Usurpation d’identité artistique / label',
  OTHER: 'Autre atteinte à la propriété intellectuelle',
};

export function formatOvioDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}
