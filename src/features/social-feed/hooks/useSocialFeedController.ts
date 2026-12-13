import { useState, useMemo, useCallback, useEffect } from 'react';
import type { CommunityRecommendationItem } from '../../../utils/rankingEngine';
import type {
  FeedLensId,
  PostArchetype,
  ReactSeriesMetadata,
  SocialFeedPost,
  SocialTargetSubject,
  StudioAudioCaptureMode,
} from '../types/social-feed.types';
import {
  buildReactSeriesCatalog,
  listCreatorOwnSeries,
  loadFollowedSeriesIds,
  loadWatchedSeriesEpisodeIds,
  persistWatchedSeriesEpisodeId,
  sanitizeReactSeriesMeta,
  toggleFollowedSeriesId,
} from '../services/react-series.service';
import { resolveFlagshipTrackIdForTarget, type MinimalCatalogueTrackRef } from '../services/social-points-ledger.service';
import { rankSocialFeedPosts, type RankableTrackContext } from '../services/viral-feed-ranking.service';
import { countUserActiveProfileItems, deleteSocialVideoBlob, loadPersistedSocialPosts, MAX_ACTIVE_ITEMS_PER_PROFILE, savePersistedSocialPosts, saveSocialVideoBlob } from '../services/status-video-storage.service';
import {
  createManualFeedPost,
  createStudioVideoArtifacts,
  mutateCommentToggleLike,
  mutatePostAddComment,
  mutatePostToggleDislike,
  mutatePostToggleLike,
  mutatePostToggleReDrop,
  type ActingSocialUser,
  type VoiceNoteCommentPayload,
} from '../services/social-feed-mutations.service';
import { normalizePost } from '../services/social-feed-normalize.service';
import { loadUserTasteProfile } from '../components/TasteOnboardingVibesModal';
import { useStatusStoriesState } from './useStatusStoriesState';
import {
  deleteSharedFeedPostRemote,
  fetchSharedFeedPosts,
  publishSharedFeedPost,
  reactSharedFeedPost,
  reportSharedFeedPostRemote,
  subscribeToRemoteLiveEvents,
} from '../../../services/remoteServerSync';
import { earnDropPoints } from '../../../shared/services/dropPointsClient.service';
import type { LegacySocialFeedPost } from '../services/social-feed-normalize.service';

export interface UseSocialFeedControllerParams {
  actor: ActingSocialUser; legacyRecommendations: CommunityRecommendationItem[]; likedTrackIds: Record<string, boolean>;
  catalogueTracks: (MinimalCatalogueTrackRef & RankableTrackContext)[];
  onApplySocialPoints?: (trackId: string, pointsDelta: number, meta?: { recommendationsDelta?: number; entityKey?: string }) => void;
  onToast: (msg: string, dotColor?: string) => void;
}

export function useSocialFeedController({ actor, legacyRecommendations, likedTrackIds, catalogueTracks, onApplySocialPoints, onToast }: UseSocialFeedControllerParams) {
  const [posts, setPosts] = useState<SocialFeedPost[]>(() => loadPersistedSocialPosts(legacyRecommendations));
  const [activeLens, setActiveLens] = useState<FeedLensId>('FOR_YOU_VIRAL');
  const [randomSeed, setRandomSeed] = useState(1);
  const [activeCommentsPostId, setActiveCommentsPostId] = useState<string | null>(null);
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [isQuotaCleanupOpen, setIsQuotaCleanupOpen] = useState(false);
  const [reportingPost, setReportingPost] = useState<SocialFeedPost | null>(null);
  const [reportedIds, setReportedIds] = useState<string[]>(() => { try { const s = window.localStorage.getItem('drop_reported_posts_v1'); return s ? JSON.parse(s) : []; } catch { return []; } });
  const [watchedSeriesEpisodeIds, setWatchedSeriesEpisodeIds] = useState<string[]>(() => loadWatchedSeriesEpisodeIds());
  const [followedSeriesIds, setFollowedSeriesIds] = useState<string[]>(() => loadFollowedSeriesIds());

  useEffect(() => savePersistedSocialPosts(posts), [posts]);

  useEffect(() => {
    fetchSharedFeedPosts().then((r) => {
      if (r.length > 0) {
        setPosts((p) => {
          const byId = new Map<string, SocialFeedPost>(p.map((x) => [x.id, x]));
          for (const remote of r) byId.set(remote.id, normalizePost(remote));
          return Array.from(byId.values()).sort(
            (a, b) => Date.parse(b.lastBoostedAtIso) - Date.parse(a.lastBoostedAtIso)
          );
        });
      }
    });
    return subscribeToRemoteLiveEvents((ev) => {
      if ((ev.type === 'POST_CREATED' || ev.type === 'POST_UPDATED') && ev.payload && typeof ev.payload === 'object') {
        const incoming = normalizePost(ev.payload as LegacySocialFeedPost);
        setPosts((p) =>
          p.some((x) => x.id === incoming.id)
            ? p.map((x) => (x.id === incoming.id ? incoming : x))
            : [incoming, ...p]
        );
      }
    });
  }, []);
  const tracksById = useMemo(() => new Map(catalogueTracks.map((t) => [t.id, t])), [catalogueTracks]);
  const creditPointsToTarget = useCallback((target: SocialTargetSubject, delta: number, recDelta = 0) => {
    if (delta === 0 && recDelta === 0) return;
    const trackId = resolveFlagshipTrackIdForTarget(target, catalogueTracks);
    if (trackId) onApplySocialPoints?.(trackId, delta, { recommendationsDelta: recDelta, entityKey: `${target.kind}:${target.entityName}` });
  }, [catalogueTracks, onApplySocialPoints]);

  const statusCtrl = useStatusStoriesState({ actorId: actor.id, creditPointsToTarget, onToast });
  const ownActiveItemsCount = useMemo(() => countUserActiveProfileItems(actor.id, posts, statusCtrl.activeStatuses), [actor.id, posts, statusCtrl.activeStatuses]);
  const visiblePosts = useMemo(() => posts.filter((p) => !reportedIds.includes(p.id)), [posts, reportedIds]);
  const seriesCatalog = useMemo(
    () => buildReactSeriesCatalog(visiblePosts, watchedSeriesEpisodeIds, followedSeriesIds),
    [visiblePosts, watchedSeriesEpisodeIds, followedSeriesIds]
  );
  const creatorOwnSeries = useMemo(
    () => listCreatorOwnSeries(visiblePosts, actor.id),
    [visiblePosts, actor.id]
  );
  const rankedPosts = useMemo(() => {
    const raw = rankSocialFeedPosts(visiblePosts, { lens: activeLens, likedTrackIds, tracksById, randomSeed, tasteProfile: loadUserTasteProfile() });
    if (activeLens === 'REACT_SERIES') return raw;
    const now = Date.now();
    const fresh = visiblePosts.filter((p) => {
      const match = p.authorId === actor.id || (now - Date.parse(p.createdAtIso)) < 24 * 3600_000;
      return activeLens === 'VIDEO_OPINIONS' ? match && p.archetype === 'VIDEO_OPINION' : match;
    }).sort((a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso));
    const freshIds = new Set(fresh.map((p) => p.id));
    return [...fresh, ...raw.filter((p) => !freshIds.has(p.id))];
  }, [visiblePosts, activeLens, likedTrackIds, tracksById, randomSeed, actor.id]);

  const handleMarkSeriesEpisodeWatched = useCallback((postId: string) => {
    setWatchedSeriesEpisodeIds((prev) => persistWatchedSeriesEpisodeId(postId, prev));
  }, []);

  const handleToggleFollowSeries = useCallback(
    (seriesId: string, seriesTitle?: string) => {
      let nowFollowed = false;
      setFollowedSeriesIds((prev) => {
        const res = toggleFollowedSeriesId(seriesId, prev);
        nowFollowed = res.isNowFollowed;
        return res.next;
      });
      onToast(
        nowFollowed
          ? `Série « ${seriesTitle || 'Réact'} » suivie`
          : `Série retirée de vos suivis`,
        nowFollowed ? 'bg-amber-400' : 'bg-slate-400'
      );
    },
    [onToast]
  );

  const handleTogglePostLike = useCallback((pId: string) => {
    void reactSharedFeedPost(pId, { action: 'LIKE' });
    setPosts((prev) => prev.map((p) => { if (p.id !== pId) return p; const r = mutatePostToggleLike(p, actor); creditPointsToTarget(p.target, r.pointsDelta); return r.updated; }));
  }, [actor, creditPointsToTarget]);

  const handleTogglePostDislike = useCallback((pId: string) => {
    void reactSharedFeedPost(pId, { action: 'DISLIKE' });
    setPosts((prev) => prev.map((p) => { if (p.id !== pId) return p; const r = mutatePostToggleDislike(p, actor); creditPointsToTarget(p.target, r.pointsDelta); return r.updated; }));
  }, [actor, creditPointsToTarget]);

  const handleToggleCommentLike = useCallback((pId: string, commentId: string) => {
    void reactSharedFeedPost(pId, { action: 'COMMENT_LIKE', commentId });
    setPosts((prev) => prev.map((p) => (p.id === pId ? mutateCommentToggleLike(p, commentId, actor) : p)));
  }, [actor]);

  const handleTogglePostReDrop = useCallback((pId: string, q?: string) => {
    void reactSharedFeedPost(pId, { action: 'REDROP', quote: q });
    setPosts((prev) => prev.map((p) => { if (p.id !== pId) return p; const r = mutatePostToggleReDrop(p, actor, q); creditPointsToTarget(p.target, r.pointsDelta, r.recommendationsDelta); if (r.nextReDropped) onToast('Recommandation republiée', 'bg-emerald-400'); return r.updated; }));
  }, [actor, creditPointsToTarget, onToast]);

  const handleAddComment = useCallback(
    (
      pId: string,
      body: string,
      parentId?: string | null,
      voiceNote?: VoiceNoteCommentPayload | null
    ) => {
      void reactSharedFeedPost(pId, {
        action: 'COMMENT',
        body,
        parentId: parentId ?? null,
        ...(voiceNote
          ? {
              voiceNoteUrl: voiceNote.url,
              voiceDurationSec: voiceNote.durationSec,
              voiceWaveformPeaks: voiceNote.waveformPeaks,
            }
          : {}),
      });
      let commentedTargetTitle: string | null = null;
      let shouldAwardDropPoints = false;
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== pId) return p;
          const r = mutatePostAddComment(p, actor, body, parentId, voiceNote);
          if (!r) return p;
          creditPointsToTarget(p.target, r.pointsDelta);
          if (p.authorId !== actor.id && (body.trim().length >= 8 || Boolean(voiceNote?.url))) {
            shouldAwardDropPoints = true;
            commentedTargetTitle = p.target.title;
          }
          return r.updated;
        })
      );
      if (shouldAwardDropPoints) {
        const token =
          typeof window !== 'undefined'
            ? window.sessionStorage.getItem('drop_session_token_v1')
            : null;
        if (token) {
          void earnDropPoints({
            accessToken: token,
            actionCode: 'COMMENT_CONSTRUCTIVE',
            targetId: pId,
            detailLabel: commentedTargetTitle || 'Fil DROP',
          });
        }
      }
      onToast(
        voiceNote
          ? parentId
            ? 'Réponse vocale publiée'
            : 'Note vocale publiée'
          : parentId
            ? 'Réponse publiée'
            : 'Commentaire publié',
        'bg-amber-400'
      );
    },
    [actor, creditPointsToTarget, onToast]
  );

  const handleRecordDiscovery = useCallback((pId: string) => {
    setPosts((prev) => prev.map((p) => (p.id !== pId || p.authorId === actor.id || p.discovererUserIds.includes(actor.id) ? p : { ...p, discoveriesCount: p.discoveriesCount + 1, discovererUserIds: [...p.discovererUserIds, actor.id], discovererInitials: [actor.avatar, ...p.discovererInitials.slice(0, 2)] })));
  }, [actor]);

  const handleDeletePost = useCallback((pId: string) => {
    void deleteSharedFeedPostRemote(pId);
    setPosts((prev) => {
      const target = prev.find((p) => p.id === pId && p.authorId === actor.id);
      if (target?.videoIdbKey) void deleteSocialVideoBlob(target.videoIdbKey);
      const next = target ? prev.filter((p) => p.id !== pId) : prev;
      savePersistedSocialPosts(next);
      return next;
    });
    onToast('Recommandation supprimée', 'bg-amber-400');
  }, [actor.id, onToast]);
  const handleConfirmReport = useCallback((pId: string, reasonId = 'OTHER') => {
    void reportSharedFeedPostRemote(pId, reasonId);
    setReportedIds((prev) => { const n = [...prev, pId]; try { window.localStorage.setItem('drop_reported_posts_v1', JSON.stringify(n)); } catch { /* ignore storage */ } return n; });
    setReportingPost(null);
    onToast('Publication signalée à la modération et masquée', 'bg-amber-400');
  }, [onToast]);

  const handleCreateFeedPost = useCallback((archetype: PostArchetype, target: SocialTargetSubject, caption: string): boolean => {
    if (countUserActiveProfileItems(actor.id, posts, statusCtrl.activeStatuses) >= MAX_ACTIVE_ITEMS_PER_PROFILE) {
      setIsQuotaCleanupOpen(true); onToast('Quota 10 items atteint : supprimez un statut pour faire de la place.', 'bg-rose-500'); return false;
    }
    const newPost = createManualFeedPost({ archetype, actor, caption, target, initialPoints: 0.35 });
    void publishSharedFeedPost(newPost);
    setPosts((prev) => { const next = [newPost, ...prev]; savePersistedSocialPosts(next); return next; });
    setActiveLens('FOR_YOU_VIRAL'); creditPointsToTarget(target, 0.35, 1); onToast('Recommandation publiée', 'bg-amber-400'); return true;
  }, [actor, posts, statusCtrl.activeStatuses, creditPointsToTarget, onToast]);

  const handlePublishStudioVideo = useCallback(
    async (payload: {
      blob: Blob;
      durationSec: number;
      captureMode: StudioAudioCaptureMode;
      target: SocialTargetSubject;
      caption: string;
      publishToStatus: boolean;
      publishToFeed: boolean;
      series?: ReactSeriesMetadata;
    }): Promise<boolean> => {
      const needed = (payload.publishToStatus ? 1 : 0) + (payload.publishToFeed ? 1 : 0);
      if (
        countUserActiveProfileItems(actor.id, posts, statusCtrl.activeStatuses) + needed >
        MAX_ACTIVE_ITEMS_PER_PROFILE
      ) {
        setIsQuotaCleanupOpen(true);
        onToast(
          `Quota ${MAX_ACTIVE_ITEMS_PER_PROFILE} items atteint : supprimez un statut pour faire de la place.`,
          'bg-rose-500'
        );
        return false;
      }
      const videoIdbKey = `vid-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await saveSocialVideoBlob(videoIdbKey, payload.blob);
      const cleanSeries = sanitizeReactSeriesMeta(payload.series);
      const { status, feedPost, pointsDelta } = createStudioVideoArtifacts({
        actor,
        videoIdbKey,
        ...payload,
        series: cleanSeries,
      });
      if (status) statusCtrl.prependStatus(status);
      if (feedPost) {
        void publishSharedFeedPost(feedPost);
        setPosts((prev) => {
          const next = [feedPost, ...prev];
          savePersistedSocialPosts(next);
          return next;
        });
        setActiveLens(cleanSeries ? 'REACT_SERIES' : 'FOR_YOU_VIRAL');
      }
      creditPointsToTarget(payload.target, pointsDelta, payload.publishToFeed ? 1 : 0);
      onToast(
        cleanSeries
          ? `${cleanSeries.seriesTitle} — Ép. ${cleanSeries.episodeNumber} publié !`
          : 'Vidéo publiée avec succès',
        'bg-emerald-400'
      );
      return true;
    },
    [actor, posts, statusCtrl, creditPointsToTarget, onToast]
  );

  return {
    posts, rankedPosts, seriesCatalog, creatorOwnSeries, watchedSeriesEpisodeIds, followedSeriesIds,
    handleMarkSeriesEpisodeWatched, handleToggleFollowSeries,
    activeLens, setActiveLens, ownActiveItemsCount, maxProfileItems: MAX_ACTIVE_ITEMS_PER_PROFILE,
    isQuotaCleanupOpen, setIsQuotaCleanupOpen, shuffleDiscoveryFeed: () => setRandomSeed((s) => s + 1),
    activeCommentsPostId, setActiveCommentsPostId, isComposerOpen, setIsComposerOpen, reportingPost, setReportingPost,
    handleConfirmReport, handleTogglePostLike, handleTogglePostDislike, handleToggleCommentLike, handleTogglePostReDrop, handleAddComment, handleRecordDiscovery,
    handleDeletePost, handleCreateFeedPost, handlePublishStudioVideo, ...statusCtrl,
  };
}
