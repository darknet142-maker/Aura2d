import type {
  FeedCommentItem,
  PostArchetype,
  ReactSeriesMetadata,
  SocialFeedPost,
  SocialTargetSubject,
  StudioAudioCaptureMode,
  UserStatusStory,
} from '../types/social-feed.types';
import { computeCommentPointDelta, computePostLikePointDelta, computeReDropPointDelta, computeVideoPublishPointDelta, LIKE_RECO_QUARTER_POINT, roundPoints2 } from './social-points-ledger.service';
import { toUserHandle, STATUS_MAX_LIFESPAN_MS } from './social-feed-seeds.service';

export interface ActingSocialUser { id: string; name: string; avatar: string; }

export function mutatePostToggleLike(
  post: SocialFeedPost,
  actor: ActingSocialUser
): { updated: SocialFeedPost; pointsDelta: number; blockedSelfFarm: boolean } {
  const { nextLiked, pointsDelta, blockedSelfFarm } = computePostLikePointDelta(post, actor.id);
  const likedByUserIds = nextLiked
    ? Array.from(new Set([...post.likedByUserIds, actor.id]))
    : post.likedByUserIds.filter((id) => id !== actor.id);
  return {
    updated: {
      ...post,
      likedByUserIds,
      // « J'aime » et « Je n'aime pas » sont exclusifs
      dislikedByUserIds: nextLiked
        ? post.dislikedByUserIds.filter((id) => id !== actor.id)
        : post.dislikedByUserIds,
      totalPointsGenerated: Math.max(0, roundPoints2(post.totalPointsGenerated + pointsDelta)),
    },
    pointsDelta,
    blockedSelfFarm,
  };
}

/** « Je n'aime pas » : n'attribue aucun point, retire seulement un éventuel « J'aime » précédent. */
export function mutatePostToggleDislike(
  post: SocialFeedPost,
  actor: ActingSocialUser
): { updated: SocialFeedPost; pointsDelta: number } {
  const alreadyDisliked = post.dislikedByUserIds.includes(actor.id);
  if (alreadyDisliked) {
    return {
      updated: { ...post, dislikedByUserIds: post.dislikedByUserIds.filter((id) => id !== actor.id) },
      pointsDelta: 0,
    };
  }
  const hadLike = post.likedByUserIds.includes(actor.id);
  const revertsPaidLike = hadLike && post.authorId !== actor.id;
  const pointsDelta = revertsPaidLike ? -LIKE_RECO_QUARTER_POINT : 0;
  return {
    updated: {
      ...post,
      dislikedByUserIds: Array.from(new Set([...post.dislikedByUserIds, actor.id])),
      likedByUserIds: post.likedByUserIds.filter((id) => id !== actor.id),
      totalPointsGenerated: Math.max(0, roundPoints2(post.totalPointsGenerated + pointsDelta)),
    },
    pointsDelta,
  };
}

export function mutatePostToggleReDrop(
  post: SocialFeedPost,
  actor: ActingSocialUser,
  quote?: string
): { updated: SocialFeedPost; pointsDelta: number; recommendationsDelta: number; nextReDropped: boolean } {
  const hasQuote = Boolean(quote && quote.trim().length > 0);
  const { nextReDropped, pointsDelta, recommendationsDelta } = computeReDropPointDelta(post, actor.id, hasQuote);
  const nowIso = new Date().toISOString();
  const reDroppedByUserIds = nextReDropped
    ? Array.from(new Set([...post.reDroppedByUserIds, actor.id]))
    : post.reDroppedByUserIds.filter((id) => id !== actor.id);
  const baseRelays = post.reDropRelays.filter((r) => r.userId !== actor.id);
  const reDropRelays = nextReDropped
    ? [{ userId: actor.id, userName: actor.name, userAvatar: actor.avatar, quote: quote?.trim() || undefined, relayedAtIso: nowIso }, ...baseRelays]
    : baseRelays;

  return {
    updated: {
      ...post,
      reDroppedByUserIds,
      reDropRelays,
      lastBoostedAtIso: nextReDropped ? nowIso : post.lastBoostedAtIso,
      totalPointsGenerated: Math.max(0, roundPoints2(post.totalPointsGenerated + pointsDelta)),
    },
    pointsDelta,
    recommendationsDelta,
    nextReDropped,
  };
}

export const MAX_COMMENT_CHARS = 400;

export interface VoiceNoteCommentPayload {
  url: string;
  durationSec: number;
  waveformPeaks?: number[];
}

export function mutatePostAddComment(
  post: SocialFeedPost,
  actor: ActingSocialUser,
  body: string,
  parentId?: string | null,
  voiceNote?: VoiceNoteCommentPayload | null
): { updated: SocialFeedPost; pointsDelta: number } | null {
  const clean = body.trim().slice(0, MAX_COMMENT_CHARS);
  const hasVoice = Boolean(voiceNote?.url);
  if (!clean && !hasVoice) return null;
  // Un seul niveau de réponses : répondre à une réponse rattache au commentaire racine
  const parent = parentId ? post.comments.find((c) => c.id === parentId) : undefined;
  const rootParentId = parent ? parent.parentId ?? parent.id : null;
  const effectiveTextForPoints = clean || (hasVoice ? 'note vocale communautaire' : '');
  const pointsDelta = computeCommentPointDelta(
    post.authorId,
    post.comments,
    actor.id,
    effectiveTextForPoints
  );
  const nowIso = new Date().toISOString();
  const nextComment: FeedCommentItem = {
    id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    authorId: actor.id,
    authorName: actor.name,
    authorHandle: toUserHandle(actor.name),
    authorAvatar: actor.avatar,
    body: clean,
    ...(hasVoice && voiceNote
      ? {
          voiceNoteUrl: voiceNote.url,
          voiceDurationSec: Math.max(1, Math.min(30, Math.round(voiceNote.durationSec || 3))),
          ...(voiceNote.waveformPeaks?.length
            ? { voiceWaveformPeaks: voiceNote.waveformPeaks }
            : {}),
        }
      : {}),
    createdAtLabel: 'à l’instant',
    createdAtIso: nowIso,
    parentId: rootParentId,
    likedByUserIds: [],
    awardedPoint: pointsDelta > 0,
  };
  return {
    updated: {
      ...post,
      comments: [...post.comments, nextComment],
      totalPointsGenerated: roundPoints2(post.totalPointsGenerated + pointsDelta),
    },
    pointsDelta,
  };
}

export function mutateCommentToggleLike(
  post: SocialFeedPost,
  commentId: string,
  actor: ActingSocialUser
): SocialFeedPost {
  return {
    ...post,
    comments: post.comments.map((c) => {
      if (c.id !== commentId) return c;
      const liked = c.likedByUserIds.includes(actor.id);
      return {
        ...c,
        likedByUserIds: liked
          ? c.likedByUserIds.filter((id) => id !== actor.id)
          : [...c.likedByUserIds, actor.id],
      };
    }),
  };
}

export function createManualFeedPost(params: {
  archetype: PostArchetype;
  actor: ActingSocialUser;
  caption: string;
  target: SocialTargetSubject;
  initialPoints: number;
}): SocialFeedPost {
  const nowIso = new Date().toISOString();
  return {
    id: `post-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    archetype: params.archetype,
    authorId: params.actor.id,
    authorName: params.actor.name,
    authorHandle: toUserHandle(params.actor.name),
    authorAvatar: params.actor.avatar,
    caption: params.caption.trim() || `Découvrez « ${params.target.title} » sur DROP !`,
    createdAtIso: nowIso,
    createdAtLabel: 'à l’instant',
    lastBoostedAtIso: nowIso,
    target: params.target,
    likedByUserIds: [],
    dislikedByUserIds: [],
    reDroppedByUserIds: [],
    reDropRelays: [],
    comments: [],
    discoveriesCount: 0,
    discovererUserIds: [],
    discovererInitials: [],
    totalPointsGenerated: params.initialPoints,
  };
}

export function createStudioVideoArtifacts(params: {
  actor: ActingSocialUser;
  videoIdbKey: string;
  durationSec: number;
  captureMode: StudioAudioCaptureMode;
  target: SocialTargetSubject;
  caption: string;
  publishToStatus: boolean;
  publishToFeed: boolean;
  series?: ReactSeriesMetadata;
}): { status?: UserStatusStory; feedPost?: SocialFeedPost; pointsDelta: number } {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const pointsDelta = computeVideoPublishPointDelta(params.durationSec);
  const dur = Math.min(30, Math.max(1, Math.round(params.durationSec)));
  const seriesPrefix = params.series
    ? `${params.series.seriesTitle} — Ép. ${params.series.episodeNumber}${
        params.series.episodeTitle ? ` : ${params.series.episodeTitle}` : ''
      }`
    : '';
  const cleanCaption =
    params.caption.trim() ||
    seriesPrefix ||
    (params.captureMode === 'VOICE_OPINION_NO_MUSIC'
      ? `Mon avis vocal 30s sur ${params.target.title}`
      : `Statut Drop 30s sur « ${params.target.title} »`);
  const status: UserStatusStory | undefined = params.publishToStatus
    ? {
        id: `st-${now}`,
        userId: params.actor.id,
        userName: params.actor.name,
        userHandle: toUserHandle(params.actor.name),
        userAvatar: params.actor.avatar,
        captureMode: params.captureMode,
        videoIdbKey: params.videoIdbKey,
        caption: cleanCaption,
        durationSec: dur,
        target: params.target,
        createdAtIso: nowIso,
        expiresAtIso: new Date(now + STATUS_MAX_LIFESPAN_MS).toISOString(),
        seenByUserIds: [params.actor.id],
        likedByUserIds: [],
        dislikedByUserIds: [],
        reDroppedByUserIds: [],
      }
    : undefined;
  const feedPost: SocialFeedPost | undefined = params.publishToFeed
    ? {
        ...createManualFeedPost({
          archetype: 'VIDEO_OPINION',
          actor: params.actor,
          caption: cleanCaption,
          target: params.target,
          initialPoints: pointsDelta,
        }),
        captureMode: params.captureMode,
        videoIdbKey: params.videoIdbKey,
        videoDurationSec: dur,
        ...(params.series ? { series: params.series } : {}),
      }
    : undefined;
  return { status, feedPost, pointsDelta };
}
