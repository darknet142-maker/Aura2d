import type { ArtworkType } from '../../../components/CoverArtwork';

export type PostArchetype = 'TRACK_VINYL' | 'SPOTLIGHT_VISUAL' | 'VIDEO_OPINION' | 'LYRIC_EXCERPT';
export type StudioAudioCaptureMode = 'DROP_MUSIC_30S' | 'VOICE_OPINION_NO_MUSIC';
export type StudioMediaFormat = 'VIDEO_1_1' | 'AUDIO_ONLY';
export type ReactPublishDestination = 'REACT_ONLY' | 'REACT_AND_STATUS' | 'STATUS_ONLY';
export type SocialTargetKind = 'TRACK' | 'ALBUM' | 'ARTIST' | 'TOPIC';
export type FeedLensId = 'FOR_YOU_VIRAL' | 'TRENDING_REDROPS' | 'VIDEO_OPINIONS' | 'REACT_SERIES' | 'RANDOM_DISCOVERY';

export interface ReactTextOverlayConfig {
  text: string;
  position: 'TOP' | 'CENTER' | 'BOTTOM';
  color: 'WHITE' | 'REACT_GREEN' | 'GOLD';
}

export interface ReactStickerOverlayItem {
  id: string;
  label: string;
  style: 'GREEN' | 'DARK' | 'GOLD' | 'RED';
  xPct: number;
  yPct: number;
}

export type ReactSeriesContributionType = 'AUTHOR_EPISODE' | 'COMMUNITY_REPLY';

export interface ReactSeriesMetadata {
  /** Identifiant unique partagé par tous les épisodes et réponses vidéo du même fil Réact. */
  seriesId: string;
  /** Titre de la série ou du fil collaboratif (ex. « Décryptage AKALEZE »). */
  seriesTitle: string;
  /** Numéro de l'épisode ou de la contribution (1, 2, 3…). */
  episodeNumber: number;
  /** Nombre total d'épisodes prévus (optionnel, ex. 3 pour « Ép. 1 / 3 »). */
  plannedTotalEpisodes?: number | null;
  /** Titre court spécifique à cet épisode (ex. « L’intro qui choque »). */
  episodeTitle?: string;
  /** Distingue une suite officielle de l'auteur d'une réponse vidéo communautaire dans le même lecteur. */
  contributionType?: ReactSeriesContributionType;
  /** ID du post racine (permet de transformer un React simple en série ou d'y attacher des réponses vidéo). */
  rootPostId?: string;
  /** Nom de l'auteur auquel la réponse vidéo répond. */
  replyToAuthorName?: string;
}

export interface StudioSeriesLaunchContext {
  seriesId: string;
  seriesTitle: string;
  nextEpisodeNumber: number;
  plannedTotalEpisodes?: number | null;
  contributionType?: ReactSeriesContributionType;
  rootPostId?: string;
  replyToAuthorName?: string;
}
export type ViralCohortTier = 1 | 2 | 3;

export interface SocialTargetSubject {
  kind: SocialTargetKind;
  id?: string;
  trackId?: string;
  albumId?: string;
  entityName: string;
  title: string;
  subtitle: string;
  genre: string;
  cover: string;
  artworkType?: ArtworkType;
  bpm?: number;
  audioUrl?: string;
  dropStart?: number;
  dropDuration?: number;
  camelotKey?: string;
  lyricistName?: string;
}

export interface ComposerSelectableOption {
  key: string;
  target: SocialTargetSubject;
}

export interface FeedCommentItem {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  body: string;
  /** Note vocale optionnelle (data:audio/... base64 compact ou URL média sécurisée, 30s max). */
  voiceNoteUrl?: string;
  voiceDurationSec?: number;
  voiceWaveformPeaks?: number[];
  createdAtLabel: string;
  createdAtIso: string;
  /** null = commentaire racine ; sinon identifiant du commentaire racine auquel il répond (1 seul niveau) */
  parentId: string | null;
  likedByUserIds: string[];
  awardedPoint: boolean;
  censorApprovedByAdmin?: boolean;
}

export interface ReDropRelayActor {
  userId: string;
  userName: string;
  userAvatar: string;
  quote?: string;
  relayedAtIso: string;
}

export interface SocialFeedPost {
  id: string;
  archetype: PostArchetype;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  caption: string;
  createdAtIso: string;
  createdAtLabel: string;
  lastBoostedAtIso: string;
  target: SocialTargetSubject;
  captureMode?: StudioAudioCaptureMode;
  videoIdbKey?: string;
  videoDurationSec?: number;
  likedByUserIds: string[];
  dislikedByUserIds: string[];
  reDroppedByUserIds: string[];
  reDropRelays: ReDropRelayActor[];
  comments: FeedCommentItem[];
  discoveriesCount: number;
  discovererUserIds: string[];
  discovererInitials: string[];
  totalPointsGenerated: number;
  isRandomDiscoverySlot?: boolean;
  censorApprovedByAdmin?: boolean;
  /** Présent lorsque la publication fait partie d'une Série Réact multi-épisodes (30s par épisode). */
  series?: ReactSeriesMetadata;
}

export interface UserStatusStory {
  id: string;
  userId: string;
  userName: string;
  userHandle: string;
  userAvatar: string;
  captureMode: StudioAudioCaptureMode;
  videoIdbKey?: string;
  caption: string;
  durationSec: number;
  target: SocialTargetSubject;
  createdAtIso: string;
  expiresAtIso: string;
  seenByUserIds: string[];
  likedByUserIds: string[];
  dislikedByUserIds: string[];
  reDroppedByUserIds: string[];
}

export interface StudioLaunchConfig {
  captureMode: StudioAudioCaptureMode;
  targetSubject?: SocialTargetSubject;
  seriesContext?: StudioSeriesLaunchContext;
}
