import React, { useMemo, useState } from 'react';
import { SlidersHorizontal, Trophy, Video } from 'lucide-react';
import type { AnalyticsAlbumNode, AnalyticsTrackItem, StudioEntityRole } from '../../../components/ReusableAnalyticsSheets';
import type {
  FeedLensId,
  SocialFeedPost,
  SocialTargetSubject,
  StudioAudioCaptureMode,
} from '../types/social-feed.types';
import { buildComposerOptionsFromCatalogue } from '../services/social-target-options.service';
import { resolveTargetTrackMatch } from '../services/targetMatchResolver.service';
import { useInlineDropPreviewAudio } from '../hooks/useInlineDropPreviewAudio';
import type { useSocialFeedController } from '../hooks/useSocialFeedController';
import { WhatsAppStyleStatusRail } from './WhatsAppStyleStatusRail';
import { FeedInlineComposer } from './FeedInlineComposer';
import { FeedPostCard } from './FeedPostCard';
import { RecoCommentsDrawer } from './RecoCommentsDrawer';
import { StatusFullscreenViewerModal } from './StatusFullscreenViewerModal';
import { PublishRecoAndStatusModal } from './PublishRecoAndStatusModal';
import { ReportContentModal } from './ReportContentModal';
import { TasteOnboardingVibesModal } from './TasteOnboardingVibesModal';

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
  onOpenCameraStudio: (mode: StudioAudioCaptureMode, target: SocialTargetSubject) => void;
}

const LENS_TABS: { id: FeedLensId; label: string }[] = [
  { id: 'FOR_YOU_VIRAL', label: 'Pour vous' },
  { id: 'TRENDING_REDROPS', label: 'Tendances' },
  { id: 'VIDEO_OPINIONS', label: 'Vidéos 30 s' },
  { id: 'RANDOM_DISCOVERY', label: 'Découverte' },
];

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

  return (
    <div className="max-w-2xl mx-auto space-y-4 pb-6">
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

      {/* 2. Prise de parole directe en tête du Fil */}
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

      {/* 3. Barre de filtres calme et lisible */}
      <div className="flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Filtrer le Fil"
          className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5"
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
                className={`min-h-[36px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#DE1B34] ${
                  active
                    ? 'bg-[#F4F5F7] text-[#0B0D12] font-semibold'
                    : 'text-[#8F96A8] hover:text-[#F4F5F7] hover:bg-white/[0.05]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onOpenScoutsRankings && (
            <button
              type="button"
              onClick={onOpenScoutsRankings}
              aria-label="Classement des éclaireurs"
              title="Top Éclaireurs"
              className="w-9 h-9 rounded-xl text-[#8F96A8] hover:text-[#F4F5F7] hover:bg-white/[0.06] flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#DE1B34]"
            >
              <Trophy className="w-4 h-4" strokeWidth={1.5} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsTasteModalOpen(true)}
            aria-label="Personnaliser mes goûts musicaux"
            title="Mes goûts"
            className="w-9 h-9 rounded-xl text-[#8F96A8] hover:text-[#F4F5F7] hover:bg-white/[0.06] flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#DE1B34]"
          >
            <SlidersHorizontal className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* 4. Flux des publications */}
      {feedCtrl.rankedPosts.length === 0 ? (
        <div className="rounded-2xl bg-[#0D1018] border border-white/[0.07] p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-[#F4F5F7]">
            {feedCtrl.activeLens === 'VIDEO_OPINIONS'
              ? 'Aucune vidéo réact pour le moment'
              : 'Le Fil attend la première prise de parole'}
          </p>
          <p className="text-xs text-[#8F96A8] max-w-sm mx-auto leading-relaxed">
            {feedCtrl.activeLens === 'VIDEO_OPINIONS'
              ? `Enregistrez votre réaction de 30 secondes sur « ${currentTrack.title} » pour lancer la conversation.`
              : `Partagez votre avis sur « ${currentTrack.title} » ou réagissez en vidéo 30 secondes : seules les vraies publications de la communauté apparaissent ici.`}
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            {feedCtrl.activeLens !== 'FOR_YOU_VIRAL' && (
              <button
                type="button"
                onClick={() => feedCtrl.setActiveLens('FOR_YOU_VIRAL')}
                className="min-h-[40px] px-4 rounded-xl bg-[#131722] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-medium text-[#F4F5F7] cursor-pointer"
              >
                Voir tout le Fil
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                inlineAudio.stopInlinePreview();
                onOpenCameraStudio('DROP_MUSIC_30S', defaultTarget);
              }}
              className="min-h-[40px] px-4 rounded-xl bg-[#DE1B34] hover:bg-[#c8182f] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Video className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Réagir en vidéo 30 s</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {feedCtrl.rankedPosts.map((post) => {
            const matchedTrack = resolveTargetTrackMatch(allTracksFlat, post.target)?.track;
            const realPlays =
              typeof matchedTrack?.realPlays === 'number' ? matchedTrack.realPlays : null;
            const canPreview = Boolean(matchedTrack?.audioUrl || post.target.audioUrl);
            const dropMaxSec = Math.min(30, matchedTrack?.dropDuration || post.target.dropDuration || 30);

            return (
              <FeedPostCard
                key={post.id}
                post={post}
                currentUserId={currentUser.id}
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
        onConfirmReport={feedCtrl.handleConfirmReport}
        onClose={() => feedCtrl.setReportingPost(null)}
      />
      <TasteOnboardingVibesModal
        isOpen={isTasteModalOpen}
        onClose={() => setIsTasteModalOpen(false)}
        onApplyVibes={() => feedCtrl.shuffleDiscoveryFeed()}
      />
    </div>
  );
};
