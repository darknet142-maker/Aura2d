import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Flame,
  FolderKanban,
  Hash,
  MessageSquare,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Video,
  X,
} from 'lucide-react';
import type {
  AnalyticsAlbumNode,
  AnalyticsTrackItem,
  StudioEntityRole,
} from '../../../components/ReusableAnalyticsSheets';
import type {
  FeedLensId,
  SocialFeedPost,
  SocialTargetSubject,
  StudioAudioCaptureMode,
  StudioSeriesLaunchContext,
} from '../types/social-feed.types';
import {
  findSeriesBundleForPost,
  type ReactSeriesBundle,
} from '../services/react-series.service';
import type { useSocialFeedController } from '../hooks/useSocialFeedController';
import { useInlineDropPreviewAudio } from '../hooks/useInlineDropPreviewAudio';
import { buildComposerOptionsFromCatalogue } from '../services/social-target-options.service';
import { resolveTargetTrackMatch } from '../services/targetMatchResolver.service';
import { WhatsAppStyleStatusRail } from './WhatsAppStyleStatusRail';
import { FeedInlineComposer } from './FeedInlineComposer';
import { FeedPostCard } from './FeedPostCard';
import { FilDiscoverySidebar } from './FilDiscoverySidebar';
import { ReactSeriesBingeViewerModal } from './ReactSeriesBingeViewerModal';
import { MyPublicationsAndSeriesModal } from './MyPublicationsAndSeriesModal';
import { RecoCommentsDrawer } from './RecoCommentsDrawer';
import { StatusFullscreenViewerModal } from './StatusFullscreenViewerModal';
import { PublishRecoAndStatusModal } from './PublishRecoAndStatusModal';
import { ReportContentModal } from './ReportContentModal';
import { TasteOnboardingVibesModal } from './TasteOnboardingVibesModal';
import { ReactBrandLogo } from './ReactBrandLogo';

export interface SocialRecommendationsFeedViewProps {
  feedCtrl: ReturnType<typeof useSocialFeedController>;
  currentUser: { id: string; name: string; avatar: string };
  currentTrack: {
    id: string;
    title: string;
    artist: string;
    category: string;
    cover: string;
    artworkType?: AnalyticsTrackItem['artworkType'];
    bpm?: number;
  };
  allTracksFlat: {
    track: AnalyticsTrackItem;
    album: AnalyticsAlbumNode;
    albumIndex: number;
    trackIndex: number;
  }[];
  trackRankMap: Record<string, { rank: number; delta: number }>;
  likedTrackIds?: Record<string, boolean>;
  onToggleSaveTrack?: (trackId: string) => void;
  onPauseMainPlayer: () => void;
  onPlaySpecificTrack: (albumIdx: number, trackIdx: number) => void;
  onOpenTrackSheet: (trackId: string) => void;
  onOpenEntitySheet: (name: string, role?: StudioEntityRole) => void;
  onOpenUserProfile: (userId: string) => void;
  onOpenScoutsRankings?: () => void;
  onOpenCameraStudio: (
    mode: StudioAudioCaptureMode,
    target: SocialTargetSubject,
    seriesContext?: StudioSeriesLaunchContext
  ) => void;
}

type FeedSortMode = 'RELEVANCE' | 'CHRONO' | 'DEBATES';

const LENS_TABS: { id: FeedLensId; label: string }[] = [
  { id: 'FOR_YOU_VIRAL', label: 'Pour vous' },
  { id: 'REACT_SERIES', label: 'Séries' },
  { id: 'TRENDING_REDROPS', label: 'Tendances' },
  { id: 'VIDEO_OPINIONS', label: 'Vidéos 1:1' },
  { id: 'RANDOM_DISCOVERY', label: 'Découverte' },
];

const SORT_MODES: { id: FeedSortMode; label: string; icon: React.ReactNode }[] = [
  { id: 'RELEVANCE', label: 'Pertinence', icon: <Sparkles className="w-3 h-3" aria-hidden="true" /> },
  { id: 'CHRONO', label: 'Chrono réel', icon: <Clock className="w-3 h-3" aria-hidden="true" /> },
  { id: 'DEBATES', label: 'Débats', icon: <MessageSquare className="w-3 h-3" aria-hidden="true" /> },
];

/**
 * Réseau Social « Fil » DROP reconstruit en 2 colonnes luxe :
 * - Colonne principale : Statuts 4h + Composeur direct + Contrôle algorithmique transparent (Lenses + Tri + Recherche + Filtres) + Flux de cartes carrées 1080×1080
 * - Colonne latérale sociale : Studio Réact 1080×1080 en 1 clic + #Hashtags en direct + Sons à réagir + Top Éclaireurs réels
 */
export const SocialRecommendationsFeedView: React.FC<SocialRecommendationsFeedViewProps> = ({
  feedCtrl,
  currentUser,
  currentTrack,
  allTracksFlat,
  trackRankMap,
  likedTrackIds,
  onToggleSaveTrack,
  onPauseMainPlayer,
  onPlaySpecificTrack,
  onOpenTrackSheet,
  onOpenEntitySheet,
  onOpenUserProfile,
  onOpenScoutsRankings,
  onOpenCameraStudio,
}) => {
  const inlineAudio = useInlineDropPreviewAudio(onPauseMainPlayer);
  const [isTasteModalOpen, setIsTasteModalOpen] = useState(false);
  const [sortMode, setSortMode] = useState<FeedSortMode>('RELEVANCE');
  const [activeHashtag, setActiveHashtag] = useState<string | null>(null);
  const [activeTrackFilterId, setActiveTrackFilterId] = useState<string | null>(null);
  const [filQuery, setFilQuery] = useState<string>('');
  const [activeSeriesViewer, setActiveSeriesViewer] = useState<{
    seriesId: string;
    initialEpisodeIndex: number;
  } | null>(null);
  const [isPublicationsManagerOpen, setIsPublicationsManagerOpen] = useState(false);

  const seriesById = useMemo(
    () => new Map<string, ReactSeriesBundle>(feedCtrl.seriesCatalog.map((s) => [s.seriesId, s])),
    [feedCtrl.seriesCatalog]
  );

  // Redirection & scroll fluide automatique vers le React fraîchement publié (zéro perte de contexte)
  useEffect(() => {
    if (!feedCtrl.focusedPostId) return;
    setActiveHashtag(null);
    setActiveTrackFilterId(null);
    setFilQuery('');
    const targetId = feedCtrl.focusedPostId;
    const timer = window.setTimeout(() => {
      const el = document.querySelector(`[data-post-id="${targetId}"]`);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [feedCtrl.focusedPostId]);

  const openSeriesViewer = (series: ReactSeriesBundle, episodeIndex = 0) => {
    inlineAudio.stopInlinePreview();
    onPauseMainPlayer();
    setActiveSeriesViewer({ seriesId: series.seriesId, initialEpisodeIndex: episodeIndex });
  };

  const defaultTarget: SocialTargetSubject = useMemo(
    () => ({
      kind: 'TRACK',
      trackId: currentTrack.id,
      entityName: currentTrack.artist,
      title: currentTrack.title,
      subtitle: currentTrack.artist,
      genre: currentTrack.category,
      cover: currentTrack.cover,
      artworkType: currentTrack.artworkType,
      bpm: currentTrack.bpm,
    }),
    [currentTrack]
  );

  const { trackOpts, albumOpts, artistOpts } = useMemo(
    () => buildComposerOptionsFromCatalogue(allTracksFlat),
    [allTracksFlat]
  );

  const catalogueAudioLookup = useMemo(
    () =>
      allTracksFlat.map((m) => ({
        id: m.track.id,
        title: m.track.title,
        artist: m.track.artist,
        audioUrl: m.track.audioUrl,
        dropStart: m.track.dropStart,
        dropDuration: m.track.dropDuration,
        bpm: m.track.bpm,
      })),
    [allTracksFlat]
  );

  const visiblePosts = useMemo(() => {
    const q = filQuery.trim().toLowerCase();
    const tagUpper = activeHashtag ? activeHashtag.toUpperCase() : null;

    const filtered = feedCtrl.rankedPosts.filter((post) => {
      if (activeTrackFilterId && post.target.trackId !== activeTrackFilterId) {
        return false;
      }
      if (tagUpper) {
        const inCaption = post.caption.toUpperCase().includes(tagUpper);
        const tagPlain = tagUpper.replace(/^#/, '');
        const inTarget =
          post.target.title.toUpperCase().replace(/[^A-Z0-9]/g, '').includes(tagPlain) ||
          post.target.entityName.toUpperCase().replace(/[^A-Z0-9]/g, '').includes(tagPlain);
        if (!inCaption && !inTarget) return false;
      }
      if (q) {
        const hay = `${post.authorName} ${post.authorHandle} ${post.caption} ${post.target.title} ${post.target.entityName} ${post.target.genre}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // Regrouper les épisodes secondaires et réponses vidéo déjà intégrés dans la carte racine du lecteur unifié
    const filteredIds = new Set(filtered.map((p) => p.id));
    const deduped = filtered.filter((post) => {
      const bundle = findSeriesBundleForPost(post, feedCtrl.seriesCatalog);
      if (!bundle || bundle.episodes.length <= 1) return true;
      const primaryClip = bundle.episodes[0];
      if (!primaryClip || primaryClip.id === post.id) return true;
      // Si la carte racine est déjà visible dans le fil, ce clip est déjà lisible dans le même lecteur !
      return !filteredIds.has(primaryClip.id);
    });

    const getEffectiveTimestamp = (post: SocialFeedPost): number => {
      const bundle = findSeriesBundleForPost(post, feedCtrl.seriesCatalog);
      return Date.parse(bundle?.latestCreatedAtIso || post.createdAtIso);
    };

    if (sortMode === 'CHRONO') {
      return [...deduped].sort((a, b) => getEffectiveTimestamp(b) - getEffectiveTimestamp(a));
    }
    if (sortMode === 'DEBATES') {
      return [...deduped].sort(
        (a, b) =>
          b.comments.length - a.comments.length ||
          b.reDroppedByUserIds.length - a.reDroppedByUserIds.length ||
          getEffectiveTimestamp(b) - getEffectiveTimestamp(a)
      );
    }
    // Remonter en tête la carte qui vient tout juste d'être publiée ou enrichie
    if (feedCtrl.focusedPostId) {
      return [...deduped].sort((a, b) => {
        const aFocus = a.id === feedCtrl.focusedPostId ? 1 : 0;
        const bFocus = b.id === feedCtrl.focusedPostId ? 1 : 0;
        if (aFocus !== bFocus) return bFocus - aFocus;
        return 0;
      });
    }
    return deduped;
  }, [
    feedCtrl.rankedPosts,
    feedCtrl.seriesCatalog,
    feedCtrl.focusedPostId,
    activeTrackFilterId,
    activeHashtag,
    filQuery,
    sortMode,
  ]);

  const activeTrackFilterTitle = useMemo(() => {
    if (!activeTrackFilterId) return null;
    return allTracksFlat.find((m) => m.track.id === activeTrackFilterId)?.track.title || null;
  }, [allTracksFlat, activeTrackFilterId]);

  const navigateToTarget = (target: SocialTargetSubject) => {
    if (target.kind === 'ARTIST' || !target.trackId) onOpenEntitySheet(target.entityName, 'ARTIST');
    else onOpenTrackSheet(target.trackId);
  };

  const playPostTarget = (post: SocialFeedPost) => {
    inlineAudio.stopInlinePreview();
    feedCtrl.handleRecordDiscovery(post.id);
    const match = resolveTargetTrackMatch(allTracksFlat, post.target);
    if (match) onPlaySpecificTrack(match.albumIndex, match.trackIndex);
  };

  const activeCommentsPost = feedCtrl.posts.find((p) => p.id === feedCtrl.activeCommentsPostId) ?? null;
  const hasActiveFilter = Boolean(activeHashtag || activeTrackFilterId || filQuery.trim());

  return (
    <div
      data-testid="fil-two-column-network"
      className="w-full max-w-[1060px] mx-auto pb-8 grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_272px] xl:grid-cols-[minmax(0,1fr)_316px] gap-4 lg:gap-5 items-start"
    >
      {/* ====================================================================
          COLONNE 1 : FLUX ÉDITORIAL « REACT. » (X CLARITY × TIKTOK MEDIA × DROP)
          ==================================================================== */}
      <div className="min-w-0 space-y-3">
        {/* 0. En-tête éditorial épuré React. + Onglets à soulignement net (style X / TikTok) */}
        <header
          data-testid="react-hub-brand-header"
          className="rounded-2xl bg-white border border-[#E6DFFF] overflow-hidden"
        >
          <div className="px-4 pt-3.5 pb-3 flex items-center justify-between gap-3">
            <ReactBrandLogo size="md" showByDrop />

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="fil-open-publications-manager-btn"
                onClick={() => setIsPublicationsManagerOpen(true)}
                aria-label="Gérer mes React., séries et signalements"
                title="Gérer mes React. & séries"
                className="min-h-[36px] px-3 rounded-full bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#DBD2FA] text-[#4C22B8] hover:text-[#120A2E] text-[11px] font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <FolderKanban className="w-3.5 h-3.5 shrink-0" strokeWidth={1.8} />
                <span className="hidden sm:inline">Gérer</span>
              </button>
              {onOpenScoutsRankings && (
                <button
                  type="button"
                  onClick={onOpenScoutsRankings}
                  aria-label="Classement des éclaireurs"
                  title="Top Éclaireurs"
                  className="w-9 h-9 rounded-full text-[#4C22B8] hover:text-[#681BFF] hover:bg-[#EAE2FF] flex items-center justify-center transition cursor-pointer"
                >
                  <Trophy className="w-4 h-4" strokeWidth={1.8} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsTasteModalOpen(true)}
                aria-label="Personnaliser mes goûts musicaux"
                title="Mes goûts"
                className="w-9 h-9 rounded-full text-[#4C22B8] hover:text-[#120A2E] hover:bg-[#EAE2FF] flex items-center justify-center transition cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" strokeWidth={1.8} />
              </button>
              <button
                type="button"
                data-testid="react-hub-create-cta"
                onClick={() => {
                  inlineAudio.stopInlinePreview();
                  onOpenCameraStudio('DROP_MUSIC_30S', defaultTarget);
                }}
                className="min-h-[38px] px-4 rounded-full bg-[linear-gradient(135deg,#8B3DFF_0%,#681BFF_56%,#4F10E8_100%)] hover:brightness-110 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-[0_6px_18px_-4px_rgba(104,27,255,0.48)] transition active:scale-95 cursor-pointer shrink-0"
              >
                <Video className="w-3.5 h-3.5 text-white" strokeWidth={2.2} aria-hidden="true" />
                <span>+ React.</span>
              </button>
            </div>
          </div>

          {/* Barre d'onglets à indicateur souligné style X / TikTok */}
          <div
            role="tablist"
            aria-label="Filtrer React."
            className="flex items-center border-t border-[#E6DFFF] px-2 overflow-x-auto no-scrollbar"
          >
            {LENS_TABS.map(({ id, label }) => {
              const active = feedCtrl.activeLens === id;
              return (
                <button
                  key={id}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => {
                    feedCtrl.setActiveLens(id);
                    if (id === 'RANDOM_DISCOVERY') feedCtrl.shuffleDiscoveryFeed();
                  }}
                  className={`relative min-h-[42px] px-3.5 text-xs font-extrabold whitespace-nowrap shrink-0 transition cursor-pointer focus-visible:outline-2 focus-visible:outline-[#681BFF] ${
                    active ? 'text-[#681BFF]' : 'text-[#6B6589] hover:text-[#120A2E]'
                  }`}
                >
                  <span>{label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 inset-x-3 h-[2.5px] rounded-full bg-[#681BFF]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </header>

        {/* 1. Rail statuts éphémères 4 h */}
        <WhatsAppStyleStatusRail
          currentUserId={currentUser.id}
          currentUserName={currentUser.name}
          currentUserAvatar={currentUser.avatar}
          groupedRings={feedCtrl.groupedStatusRings}
          onOpenViewerForUser={(uId) => {
            inlineAudio.stopInlinePreview();
            onPauseMainPlayer();
            feedCtrl.setActiveStatusUserId(uId);
          }}
          onOpenStudioCapture={(mode) => {
            inlineAudio.stopInlinePreview();
            onOpenCameraStudio(mode, defaultTarget);
          }}
        />

        {/* 2. Prise de parole directe + lancement studio carré 1080×1080 */}
        <FeedInlineComposer
          currentUserAvatar={currentUser.avatar}
          currentUserName={currentUser.name}
          defaultTrackTarget={defaultTarget}
          trackOptions={trackOpts}
          albumOptions={albumOpts}
          artistOptions={artistOpts}
          catalogueLookup={catalogueAudioLookup}
          onPublishCard={feedCtrl.handleCreateFeedPost}
          onOpenCameraStudio={(mode, target) => {
            inlineAudio.stopInlinePreview();
            onOpenCameraStudio(mode, target);
          }}
        />

        {/* 3. Barre discrète Tri + Recherche instantanée dans React. */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1">
            {SORT_MODES.map((m) => {
              const active = sortMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSortMode(m.id)}
                  aria-pressed={active}
                  className={`min-h-[32px] px-3 rounded-full text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                    active
                      ? 'bg-[#681BFF] text-white shadow-xs'
                      : 'text-[#6B6589] hover:text-[#120A2E] hover:bg-[#EAE2FF]'
                  }`}
                >
                  {m.icon}
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          <div className="relative flex-1 min-w-[160px] max-w-[240px]">
            <Search className="w-3.5 h-3.5 text-[#7D8498] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={filQuery}
              onChange={(e) => setFilQuery(e.target.value)}
              placeholder="Rechercher dans React.…"
              aria-label="Rechercher dans React."
              className="w-full pl-8 pr-7 py-1.5 rounded-full bg-[#F2EEFF] border border-[#E6DFFF] text-xs text-[#120A2E] placeholder-[#6B7285] focus:outline-none focus:border-white/35"
            />
            {filQuery && (
              <button
                type="button"
                onClick={() => setFilQuery('')}
                aria-label="Effacer le filtre texte"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5E6582] hover:text-[#120A2E] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Puces de filtres actifs (Hashtag ou Chanson) */}
        {hasActiveFilter && (
          <div className="flex flex-wrap items-center gap-1.5 px-1">
            {activeHashtag && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E5B857]/15 border border-[#E5B857]/40 text-[11px] font-bold text-[#B45309]">
                <Hash className="w-3 h-3" />
                <span>{activeHashtag.replace(/^#/, '')}</span>
                <button
                  type="button"
                  onClick={() => setActiveHashtag(null)}
                  aria-label="Retirer le filtre hashtag"
                  className="hover:text-[#120A2E] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {activeTrackFilterTitle && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F2EEFF] border border-[#DBD2FA] text-[11px] font-bold text-[#120A2E]">
                <Flame className="w-3 h-3 text-[#EF233C]" />
                <span>{activeTrackFilterTitle}</span>
                <button
                  type="button"
                  onClick={() => setActiveTrackFilterId(null)}
                  aria-label="Retirer le filtre chanson"
                  className="hover:text-[#B45309] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
          </div>
        )}

        {/* 4. Flux des publications React. */}
        {visiblePosts.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#E6DFFF] p-8 text-center space-y-3.5">
            <p className="text-base font-extrabold text-[#3F445C]">
              {hasActiveFilter
                ? 'Aucun contenu React. pour ce filtre'
                : feedCtrl.activeLens === 'VIDEO_OPINIONS'
                  ? 'Aucune vidéo React. 1080×1080 pour le moment'
                  : 'React. attend ta première prise de parole'}
            </p>
            <p className="text-xs text-[#5E6582] max-w-sm mx-auto leading-relaxed">
              {hasActiveFilter
                ? 'Réinitialise tes filtres ou lance directement un React. de 30 secondes sur ce sujet.'
                : `Lance la musique ou coupe-la en direct pendant que tu parles sur « ${currentTrack.title} », en 1 prise ou en série jusqu’à 5 épisodes.`}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {(hasActiveFilter || feedCtrl.activeLens !== 'FOR_YOU_VIRAL') && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveHashtag(null);
                    setActiveTrackFilterId(null);
                    setFilQuery('');
                    feedCtrl.setActiveLens('FOR_YOU_VIRAL');
                  }}
                  className="min-h-[40px] px-4 rounded-full bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#DBD2FA] text-xs font-bold text-[#120A2E] cursor-pointer"
                >
                  Voir tout React.
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  inlineAudio.stopInlinePreview();
                  onOpenCameraStudio('DROP_MUSIC_30S', defaultTarget);
                }}
                className="min-h-[42px] px-5 rounded-full bg-[linear-gradient(135deg,#8B3DFF_0%,#681BFF_56%,#4F10E8_100%)] hover:brightness-110 text-white text-xs font-black inline-flex items-center gap-2 shadow-[0_8px_20px_-4px_rgba(104,27,255,0.45)] cursor-pointer"
              >
                <Video className="w-4 h-4 text-white" strokeWidth={2.2} />
                <span>Ouvrir le Studio React.</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {visiblePosts.map((post) => {
              const matchedTrack = resolveTargetTrackMatch(allTracksFlat, post.target)?.track;
              const realPlays =
                typeof matchedTrack?.realPlays === 'number' ? matchedTrack.realPlays : null;
              const canPreview = Boolean(matchedTrack?.audioUrl || post.target.audioUrl);
              const dropMaxSec = Math.min(30, matchedTrack?.dropDuration || post.target.dropDuration || 30);
              const resolvedBundle = findSeriesBundleForPost(post, feedCtrl.seriesCatalog);
              const isCardHighlighted =
                feedCtrl.focusedPostId === post.id ||
                Boolean(
                  feedCtrl.focusedPostId &&
                    resolvedBundle?.episodes.some((ep) => ep.id === feedCtrl.focusedPostId)
                );

              return (
                <FeedPostCard
                  key={post.id}
                  post={post}
                  currentUserId={currentUser.id}
                  seriesBundle={resolvedBundle}
                  watchedEpisodeIds={feedCtrl.watchedSeriesEpisodeIds}
                  isHighlighted={isCardHighlighted}
                  focusedClipId={isCardHighlighted ? feedCtrl.focusedClipId : null}
                  onOpenSeriesViewer={openSeriesViewer}
                  onToggleFollowSeries={feedCtrl.handleToggleFollowSeries}
                  onRecordNextSeriesEpisode={(mode, seriesContext) => {
                    inlineAudio.stopInlinePreview();
                    onOpenCameraStudio(mode, post.target, seriesContext);
                  }}
                  trackPlays={realPlays}
                  trackRank={matchedTrack ? trackRankMap[matchedTrack.id]?.rank : undefined}
                  waveformPeaks={matchedTrack?.waveformPeaks}
                  canPreviewAudio={canPreview}
                  isInlinePlaying={inlineAudio.activePostId === post.id}
                  inlineElapsedSec={inlineAudio.activePostId === post.id ? inlineAudio.elapsedSec : 0}
                  inlineMaxSec={inlineAudio.activePostId === post.id ? inlineAudio.maxSec : dropMaxSec}
                  isTrackSaved={Boolean(matchedTrack && likedTrackIds?.[matchedTrack.id])}
                  onToggleSaveTrack={
                    matchedTrack && onToggleSaveTrack
                      ? () => onToggleSaveTrack(matchedTrack.id)
                      : undefined
                  }
                  onToggleInlinePreview={() =>
                    inlineAudio.toggleInlinePreview(
                      post.id,
                      {
                        id: matchedTrack?.id || post.id,
                        audioUrl: matchedTrack?.audioUrl || post.target.audioUrl,
                        dropStart: matchedTrack?.dropStart || post.target.dropStart || 0,
                        dropDuration: matchedTrack?.dropDuration || post.target.dropDuration || 30,
                        bpm: matchedTrack?.bpm || post.target.bpm,
                      },
                      () => feedCtrl.handleRecordDiscovery(post.id)
                    )
                  }
                  onSeekInlinePreview={(ratio) => inlineAudio.seekInlinePreview(post.id, ratio)}
                  onPlayFullTrack={() => playPostTarget(post)}
                  onBeforePlayVideo={() => {
                    inlineAudio.stopInlinePreview();
                    onPauseMainPlayer();
                  }}
                  onOpenAuthorProfile={onOpenUserProfile}
                  onOpenTargetSheet={() => navigateToTarget(post.target)}
                  onOpenArtistProfile={() => onOpenEntitySheet(post.target.entityName, 'ARTIST')}
                  onOpenLyricistProfile={(name) => onOpenEntitySheet(name, 'LYRICIST')}
                  onToggleLike={() => feedCtrl.handleTogglePostLike(post.id)}
                  onToggleDislike={() => feedCtrl.handleTogglePostDislike(post.id)}
                  onOpenComments={() => feedCtrl.setActiveCommentsPostId(post.id)}
                  onToggleReDrop={(quote) => feedCtrl.handleTogglePostReDrop(post.id, quote)}
                  onOpenStudioReaction={(mode) => {
                    inlineAudio.stopInlinePreview();
                    onOpenCameraStudio(mode, post.target);
                  }}
                  onClickHashtag={(tag) => setActiveHashtag(tag)}
                  onDeletePost={
                    post.authorId === currentUser.id
                      ? () => feedCtrl.handleDeletePost(post.id)
                      : undefined
                  }
                  onReportPost={
                    post.authorId !== currentUser.id
                      ? () =>
                          feedCtrl.setReportingPost(
                            feedCtrl.posts.find((p) => p.id === post.id) || null
                          )
                      : undefined
                  }
                />
              );
            })}
          </div>
        )}
      </div>

      {/* ====================================================================
          COLONNE 2 : SIDEBAR SOCIALE (STUDIO 1080×1080, #HASHTAGS, SONS, ÉCLAIREURS)
          ==================================================================== */}
      <div className="md:sticky md:top-0">
        <FilDiscoverySidebar
          currentTrackTarget={defaultTarget}
          posts={feedCtrl.posts}
          seriesCatalog={feedCtrl.seriesCatalog}
          allTracksFlat={allTracksFlat}
          activeHashtag={activeHashtag}
          activeTrackFilterId={activeTrackFilterId}
          onSelectHashtag={setActiveHashtag}
          onSelectTrackFilter={setActiveTrackFilterId}
          onPlaySpecificTrack={onPlaySpecificTrack}
          onOpenTrackSheet={onOpenTrackSheet}
          onOpenUserProfile={onOpenUserProfile}
          onOpenCameraStudio={(mode, target, seriesContext) => {
            inlineAudio.stopInlinePreview();
            onOpenCameraStudio(mode, target, seriesContext);
          }}
          onOpenSeriesViewer={openSeriesViewer}
          onOpenScoutsRankings={onOpenScoutsRankings}
          onOpenTasteModal={() => setIsTasteModalOpen(true)}
        />
      </div>

      {/* Modales & tiroirs */}
      <RecoCommentsDrawer
        post={activeCommentsPost}
        currentUserId={currentUser.id}
        onClose={() => feedCtrl.setActiveCommentsPostId(null)}
        onSubmitComment={feedCtrl.handleAddComment}
        onToggleCommentLike={feedCtrl.handleToggleCommentLike}
        onOpenUserProfile={onOpenUserProfile}
      />
      <StatusFullscreenViewerModal
        activeUserId={feedCtrl.activeStatusUserId}
        currentUserId={currentUser.id}
        groupedRings={feedCtrl.groupedStatusRings}
        onClose={() => feedCtrl.setActiveStatusUserId(null)}
        onSelectUser={feedCtrl.setActiveStatusUserId}
        onMarkSeen={feedCtrl.handleMarkStatusSeen}
        onToggleLike={feedCtrl.handleToggleStatusLike}
        onToggleDislike={feedCtrl.handleToggleStatusDislike}
        onToggleReDrop={feedCtrl.handleToggleStatusReDrop}
        onDeleteStatus={feedCtrl.handleDeleteStatus}
        onReportStatus={(statusId, authorName) => {
          feedCtrl.setReportingPost({
            id: statusId,
            archetype: 'VIDEO_OPINION',
            authorId: 'status-author',
            authorName,
            authorHandle: '@membre',
            authorAvatar: authorName.slice(0, 2).toUpperCase(),
            caption: 'Statut éphémère signalé',
            createdAtIso: new Date().toISOString(),
            createdAtLabel: 'Récemment',
            lastBoostedAtIso: new Date().toISOString(),
            target: defaultTarget,
            likedByUserIds: [],
            dislikedByUserIds: [],
            reDroppedByUserIds: [],
            reDropRelays: [],
            comments: [],
            discoveriesCount: 0,
            discovererUserIds: [],
            discovererInitials: [],
            totalPointsGenerated: 0,
          });
        }}
        onOpenUserProfile={onOpenUserProfile}
        onOpenTarget={navigateToTarget}
        onReplyWithVideo={onOpenCameraStudio}
      />
      <PublishRecoAndStatusModal
        isOpen={feedCtrl.isComposerOpen}
        defaultTrackTarget={defaultTarget}
        trackOptions={trackOpts}
        albumOptions={albumOpts}
        artistOptions={artistOpts}
        activeCount={feedCtrl.ownActiveItemsCount}
        maxCount={feedCtrl.maxProfileItems}
        onClose={() => feedCtrl.setIsComposerOpen(false)}
        onPublishCard={feedCtrl.handleCreateFeedPost}
        onOpenCameraStudio={onOpenCameraStudio}
        catalogueLookup={catalogueAudioLookup}
      />
      <ReportContentModal
        isOpen={Boolean(feedCtrl.reportingPost)}
        postId={feedCtrl.reportingPost?.id || ''}
        authorName={feedCtrl.reportingPost?.authorName || ''}
        seriesMeta={feedCtrl.reportingPost?.series ?? null}
        onConfirmReport={feedCtrl.handleConfirmReport}
        onClose={() => feedCtrl.setReportingPost(null)}
      />
      <MyPublicationsAndSeriesModal
        isOpen={isPublicationsManagerOpen}
        currentUserId={currentUser.id}
        posts={feedCtrl.posts}
        seriesCatalog={feedCtrl.seriesCatalog}
        onClose={() => setIsPublicationsManagerOpen(false)}
        onEditPost={feedCtrl.handleEditPost}
        onDeletePost={feedCtrl.handleDeletePost}
        onUpdateSeriesMeta={feedCtrl.handleUpdateSeriesMeta}
        onDeleteSeries={feedCtrl.handleDeleteSeries}
        onOpenSeriesViewer={openSeriesViewer}
        onRecordNextEpisode={(mode, target, seriesContext) => {
          inlineAudio.stopInlinePreview();
          onOpenCameraStudio(mode, target, seriesContext);
        }}
      />
      <ReactSeriesBingeViewerModal
        series={activeSeriesViewer ? seriesById.get(activeSeriesViewer.seriesId) ?? null : null}
        initialEpisodeIndex={activeSeriesViewer?.initialEpisodeIndex ?? 0}
        currentUserId={currentUser.id}
        watchedEpisodeIds={feedCtrl.watchedSeriesEpisodeIds}
        onClose={() => setActiveSeriesViewer(null)}
        onMarkEpisodeWatched={feedCtrl.handleMarkSeriesEpisodeWatched}
        onToggleFollowSeries={feedCtrl.handleToggleFollowSeries}
        onToggleLikeEpisode={feedCtrl.handleTogglePostLike}
        onOpenComments={(postId) => {
          setActiveSeriesViewer(null);
          feedCtrl.setActiveCommentsPostId(postId);
        }}
        onReportEpisode={(epPost) => {
          setActiveSeriesViewer(null);
          feedCtrl.setReportingPost(epPost);
        }}
        onOpenAuthorProfile={onOpenUserProfile}
        onRecordNextEpisode={(mode, target, seriesContext) => {
          inlineAudio.stopInlinePreview();
          onOpenCameraStudio(mode, target, seriesContext);
        }}
      />
      <TasteOnboardingVibesModal
        isOpen={isTasteModalOpen}
        onClose={() => setIsTasteModalOpen(false)}
        onApplyVibes={() => feedCtrl.shuffleDiscoveryFeed()}
      />
    </div>
  );
};
