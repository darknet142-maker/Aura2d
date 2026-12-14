import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  Disc3,
  Flag,
  Heart,
  Layers,
  MessageCircle,
  Mic,
  MoreVertical,
  Play,
  PlusCircle,
  Repeat2,
  Send,
  ThumbsDown,
  Trash2,
  User,
  Video,
} from 'lucide-react';
import type {
  SocialFeedPost,
  StudioAudioCaptureMode,
  StudioSeriesLaunchContext,
} from '../types/social-feed.types';
import {
  formatEpisodeBadge,
  type ReactSeriesBundle,
} from '../services/react-series.service';
import { formatExactDateTimeFr, formatRelativeTimeFr } from '../services/feed-format.service';
import { FeedAvatar } from './FeedAvatar';
import { FeedTargetCard } from './FeedTargetCard';
import { FeedCollaborativeVideoPlayer } from './FeedCollaborativeVideoPlayer';
import { CensoredSafeText } from '../../../shared/ui/CensoredSafeText';
import { parseCensoredTextSegments } from '../../../shared/security/contentSanitizerAndCensor';
import { MAX_REACT_SERIES_EPISODES } from '../services/react-series.service';

export interface FeedPostCardProps {
  post: SocialFeedPost;
  currentUserId: string;
  /** Nombre réel d'écoutes validées (null si inconnu : jamais de chiffre inventé). */
  trackPlays: number | null;
  trackRank?: number;
  waveformPeaks?: number[];
  canPreviewAudio: boolean;
  isInlinePlaying: boolean;
  inlineElapsedSec: number;
  inlineMaxSec: number;
  isTrackSaved?: boolean;
  onToggleSaveTrack?: () => void;
  onToggleInlinePreview: () => void;
  onSeekInlinePreview: (ratio01: number) => void;
  onPlayFullTrack: () => void;
  onBeforePlayVideo: () => void;
  onOpenAuthorProfile: (userId: string) => void;
  onOpenTargetSheet: () => void;
  onOpenArtistProfile: () => void;
  onOpenLyricistProfile?: (name: string) => void;
  onToggleLike: () => void;
  onToggleDislike: () => void;
  onOpenComments: () => void;
  onToggleReDrop: (quote?: string) => void;
  onOpenStudioReaction: (mode: StudioAudioCaptureMode) => void;
  onClickHashtag?: (hashtag: string) => void;
  onDeletePost?: () => void;
  onReportPost?: () => void;
  /** Données complètes de la Série Réact ou du Fil Collaboratif Vidéo si ce post appartient à un fil multi-clips. */
  seriesBundle?: ReactSeriesBundle | null;
  watchedEpisodeIds?: string[];
  /** Met en surbrillance cette carte juste après la publication. */
  isHighlighted?: boolean;
  /** Sélectionne automatiquement ce clip dans le lecteur collaboratif (ex: réponse vidéo fraîchement publiée). */
  focusedClipId?: string | null;
  onOpenSeriesViewer?: (series: ReactSeriesBundle, episodeIndex?: number) => void;
  onToggleFollowSeries?: (seriesId: string, seriesTitle: string) => void;
  onRecordNextSeriesEpisode?: (
    mode: StudioAudioCaptureMode,
    seriesContext: StudioSeriesLaunchContext
  ) => void;
}

/**
 * Met en valeur les #hashtags en or champagne (#F2C45A) et permet de filtrer le Fil en 1 clic.
 */
function renderHighlightedCaption(
  caption: string,
  onClickHashtag?: (tag: string) => void,
  approvedByAdmin = false
): React.ReactNode {
  const segments = parseCensoredTextSegments(caption, !approvedByAdmin);
  return segments.map((seg, segIdx) => {
    if (seg.type === 'CENSORED') {
      return (
        <CensoredSafeText
          key={`c-${segIdx}`}
          text={`⟦DROP_CENSORED:${seg.kind}:${seg.cipher}⟧`}
          approvedByAdmin={false}
        />
      );
    }
    const parts = seg.value.split(/(#[A-Za-zÀ-ÖØ-öø-ÿ0-9_-]+)/g);
    return (
      <React.Fragment key={`t-${segIdx}`}>
        {parts.map((part, idx) =>
          part.startsWith('#') && part.length > 1 ? (
            onClickHashtag ? (
              <button
                key={idx}
                type="button"
                onClick={() => onClickHashtag(part)}
                className="font-extrabold text-[#B45309] hover:underline cursor-pointer"
              >
                {part}
              </button>
            ) : (
              <span key={idx} className="font-extrabold text-[#B45309]">
                {part}
              </span>
            )
          ) : (
            <React.Fragment key={idx}>{part}</React.Fragment>
          )
        )}
      </React.Fragment>
    );
  });
}

export const FeedPostCard: React.FC<FeedPostCardProps> = ({
  post,
  currentUserId,
  trackPlays,
  trackRank,
  waveformPeaks,
  canPreviewAudio,
  isInlinePlaying,
  inlineElapsedSec,
  inlineMaxSec,
  isTrackSaved = false,
  onToggleSaveTrack,
  onToggleInlinePreview,
  onSeekInlinePreview,
  onPlayFullTrack,
  onBeforePlayVideo,
  onOpenAuthorProfile,
  onOpenTargetSheet,
  onOpenArtistProfile,
  onOpenLyricistProfile,
  onToggleLike,
  onToggleDislike,
  onOpenComments,
  onToggleReDrop,
  onOpenStudioReaction,
  onClickHashtag,
  onDeletePost,
  onReportPost,
  seriesBundle,
  watchedEpisodeIds = [],
  isHighlighted = false,
  focusedClipId = null,
  onOpenSeriesViewer,
  onToggleFollowSeries,
  onRecordNextSeriesEpisode,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reDropMenuOpen, setReDropMenuOpen] = useState(false);
  const [quoteText, setQuoteText] = useState('');
  const [expandedCaption, setExpandedCaption] = useState(false);
  const [sharedFeedback, setSharedFeedback] = useState(false);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const reDropRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen && !reDropMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuOpen && menuRef.current && !menuRef.current.contains(target)) {
        setMenuOpen(false);
        setConfirmDelete(false);
      }
      if (reDropMenuOpen && reDropRef.current && !reDropRef.current.contains(target)) {
        setReDropMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setConfirmDelete(false);
        setReDropMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen, reDropMenuOpen]);

  const isLiked = post.likedByUserIds.includes(currentUserId);
  const isDisliked = post.dislikedByUserIds.includes(currentUserId);
  const isReDropped = post.reDroppedByUserIds.includes(currentUserId);
  const isLongCaption = post.caption.trim().length > 260;
  const latestRelay =
    post.reDropRelays.length > 0 ? post.reDropRelays[post.reDropRelays.length - 1] : null;
  const relativeTime = formatRelativeTimeFr(post.createdAtIso) || post.createdAtLabel;
  const exactTime = formatExactDateTimeFr(post.createdAtIso);

  const topComment = useMemo(() => {
    if (post.comments.length === 0) return null;
    const roots = post.comments.filter((c) => !c.parentId);
    const pool = roots.length > 0 ? roots : post.comments;
    return [...pool].sort((a, b) => {
      const likeDiff = (b.likedByUserIds?.length ?? 0) - (a.likedByUserIds?.length ?? 0);
      if (likeDiff !== 0) return likeDiff;
      return Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso);
    })[0];
  }, [post.comments]);

  const handleDirectReDrop = () => {
    onToggleReDrop();
    setReDropMenuOpen(false);
  };

  const handleQuoteReDrop = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quoteText.trim();
    if (!cleaned) return;
    onToggleReDrop(cleaned);
    setQuoteText('');
    setReDropMenuOpen(false);
  };

  const handleSharePost = async () => {
    const shareText = `${post.authorName} sur DROP : ${post.caption || post.target.title} — ${post.target.title} (${post.target.entityName})`;
    const shareUrl = typeof window !== 'undefined' ? window.location.origin : 'https://aura2d.vercel.app';
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: `${post.target.title} — DROP`,
          text: shareText,
          url: shareUrl,
        });
      } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${shareText} · ${shareUrl}`);
      }
      setSharedFeedback(true);
      window.setTimeout(() => setSharedFeedback(false), 1800);
    } catch {
      // Annulé par l'utilisateur
    }
  };

  const threadClips = useMemo(() => {
    if (seriesBundle && seriesBundle.episodes.some((ep) => Boolean(ep.videoIdbKey))) {
      return seriesBundle.episodes;
    }
    return post.videoIdbKey ? [post] : [];
  }, [seriesBundle, post]);

  const rootAuthorId = seriesBundle?.authorId || post.authorId;
  const effectiveSeriesId = seriesBundle?.seriesId || post.series?.seriesId || `thread-${post.id}`;
  const effectiveSeriesTitle =
    seriesBundle?.seriesTitle || post.series?.seriesTitle || `Série ${post.target.title}`;
  const nextAuthorEpNum = seriesBundle?.nextEpisodeNumber ?? 2;
  const canAddAuthorFollowUp = nextAuthorEpNum <= MAX_REACT_SERIES_EPISODES;

  const launchAuthorFollowUp = () => {
    onRecordNextSeriesEpisode?.('DROP_MUSIC_30S', {
      seriesId: effectiveSeriesId,
      seriesTitle: effectiveSeriesTitle,
      nextEpisodeNumber: nextAuthorEpNum,
      plannedTotalEpisodes: seriesBundle?.plannedTotal ?? Math.max(3, nextAuthorEpNum),
      contributionType: 'AUTHOR_EPISODE',
      rootPostId: seriesBundle?.rootPostId || post.series?.rootPostId || post.id,
    });
  };

  const launchCommunityVideoReply = () => {
    onRecordNextSeriesEpisode?.('DROP_MUSIC_30S', {
      seriesId: effectiveSeriesId,
      seriesTitle: effectiveSeriesTitle,
      nextEpisodeNumber: (seriesBundle?.totalPublished ?? 1) + 1,
      plannedTotalEpisodes: seriesBundle?.plannedTotal ?? null,
      contributionType: 'COMMUNITY_REPLY',
      rootPostId: seriesBundle?.rootPostId || post.series?.rootPostId || post.id,
      replyToAuthorName: post.authorName,
    });
  };

  return (
    <article
      data-post-id={post.id}
      aria-label={`Publication de ${post.authorName} sur ${post.target.title}`}
      className={`relative rounded-[24px] p-[1.5px] transition-all duration-300 ${
        isHighlighted
          ? 'bg-gradient-to-br from-[#8B3DFF] via-[#681BFF] to-[#FF2D6B] ring-4 ring-[#681BFF]/25 shadow-[0_14px_34px_-10px_rgba(104,27,255,0.42)]'
          : 'bg-gradient-to-b from-[#DBD2FA] via-[#E6DFFF] to-[#DBD2FA]'
      }`}
    >
      <div className="rounded-[22.5px] bg-white p-4 space-y-3.5">
        {/* Bandeau Série Réact / Fil Collaboratif Multi-Épisodes */}
        {(post.series || (seriesBundle && seriesBundle.totalPublished > 1)) && (
          <div
            data-testid="feed-card-series-banner"
            className="rounded-2xl bg-[#F7F4FF] border border-[#681BFF]/30 p-3 space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#681BFF] text-white text-[10px] font-black tracking-wide shrink-0">
                    <Layers className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>
                      {seriesBundle && seriesBundle.communityRepliesCount > 0
                        ? `FIL VIDÉO · ${seriesBundle.totalPublished} vidéos`
                        : post.series
                          ? `SÉRIE · ${formatEpisodeBadge(post.series, seriesBundle?.totalPublished)}`
                          : `SÉRIE · ${seriesBundle?.totalPublished ?? 2} ép.`}
                    </span>
                  </span>
                  {seriesBundle && seriesBundle.totalPublished > 1 && (
                    <span className="text-[10.5px] font-bold text-[#4C22B8] tabular-nums">
                      {seriesBundle.watchedCount}/{seriesBundle.totalPublished} vu
                      {seriesBundle.watchedCount > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-[13px] font-extrabold text-[#120A2E] truncate">
                  {effectiveSeriesTitle}
                  {post.series?.episodeTitle ? (
                    <span className="font-semibold text-[#4C22B8]">
                      {' '}
                      — {post.series.episodeTitle}
                    </span>
                  ) : null}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {seriesBundle && onToggleFollowSeries && (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleFollowSeries(seriesBundle.seriesId, seriesBundle.seriesTitle)
                    }
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold border inline-flex items-center gap-1 transition cursor-pointer ${
                      seriesBundle.isFollowed
                        ? 'bg-[#681BFF]/15 border-[#681BFF] text-[#681BFF]'
                        : 'bg-white hover:bg-[#EAE2FF] border-[#DBD2FA] text-[#120A2E]'
                    }`}
                  >
                    {seriesBundle.isFollowed ? (
                      <>
                        <BellRing className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>Suivie</span>
                      </>
                    ) : (
                      <>
                        <Bell className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>Suivre</span>
                      </>
                    )}
                  </button>
                )}

                {seriesBundle && onOpenSeriesViewer && (
                  <button
                    type="button"
                    data-testid="feed-card-watch-series-btn"
                    onClick={() => {
                      const currentIdx = Math.max(
                        0,
                        seriesBundle.episodes.findIndex((e) => e.id === post.id)
                      );
                      onOpenSeriesViewer(seriesBundle, currentIdx);
                    }}
                    className="px-2.5 py-1 rounded-full bg-[linear-gradient(135deg,#8B3DFF_0%,#681BFF_100%)] hover:brightness-110 text-white text-[10.5px] font-black inline-flex items-center gap-1 shadow-xs transition cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current shrink-0" aria-hidden="true" />
                    <span>
                      {seriesBundle.totalPublished > 1
                        ? `Tout voir (${seriesBundle.totalPublished})`
                        : 'Mode Série'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Chapitres cliquables Ép. 1, Ép. 2… + réponses vidéo + "+ Ép. suivant" */}
            {seriesBundle && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                {seriesBundle.episodes.map((ep, idx) => {
                  const epNum = ep.series?.episodeNumber ?? idx + 1;
                  const isReply =
                    ep.series?.contributionType === 'COMMUNITY_REPLY' ||
                    ep.authorId !== rootAuthorId;
                  const isThisCard = ep.id === post.id;
                  const isWatched = watchedEpisodeIds.includes(ep.id);
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => onOpenSeriesViewer?.(seriesBundle, idx)}
                      className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold border inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer ${
                        isThisCard
                          ? 'bg-[#681BFF] border-[#681BFF] text-white shadow-xs'
                          : isReply
                            ? 'bg-[#FFF0F5] hover:bg-[#FFE0EB] border-[#FF2D6B]/35 text-[#BE123C]'
                            : isWatched
                              ? 'bg-[#E8FBF3] border-[#10B981]/35 text-[#047857]'
                              : 'bg-white hover:bg-[#EAE2FF] border-[#DBD2FA] text-[#4C22B8]'
                      }`}
                    >
                      {isWatched && !isThisCard && (
                        <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                      )}
                      <span>{isReply ? `🎥 ${ep.authorName}` : `Ép. ${epNum}`}</span>
                    </button>
                  );
                })}

                {rootAuthorId === currentUserId && canAddAuthorFollowUp && onRecordNextSeriesEpisode && (
                  <button
                    type="button"
                    onClick={launchAuthorFollowUp}
                    className="px-2.5 py-1 rounded-full text-[10.5px] font-extrabold bg-[#681BFF] hover:bg-[#5510E0] text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer shadow-xs"
                  >
                    <PlusCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>+ Ép. {nextAuthorEpNum}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {latestRelay && (
          <div className="flex items-start gap-2 text-xs text-[#6B6589] pb-2 border-b border-[#E6DFFF]">
            <Repeat2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#681BFF]" strokeWidth={1.8} />
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => onOpenAuthorProfile(latestRelay.userId)}
                className="font-semibold text-[#120A2E] hover:text-[#681BFF] cursor-pointer"
              >
                {latestRelay.userName}
              </button>
              <span> a republié</span>
              {latestRelay.quote && (
                <p className="text-[#3A3556] mt-0.5 break-words">
                  « <CensoredSafeText text={latestRelay.quote} /> »
                </p>
              )}
            </div>
          </div>
        )}

        {/* 1. En-tête auteur (Avatar cerclé or + Nom · heure + @handle + Menu 3 points verticaux) */}
        <header className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onOpenAuthorProfile(post.authorId)}
              aria-label={`Voir le profil de ${post.authorName}`}
              className="shrink-0 rounded-full p-[2px] border border-[#E5B857]/70 bg-[#F2EEFF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2C45A] cursor-pointer"
            >
              <FeedAvatar initials={post.authorAvatar} size="md" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenAuthorProfile(post.authorId)}
                  className="text-[15px] font-extrabold text-[#120A2E] hover:text-[#B45309] transition-colors truncate cursor-pointer"
                >
                  {post.authorName}
                </button>
                <span className="text-xs text-[#7D8498] shrink-0" aria-hidden="true">
                  ·
                </span>
                <time
                  dateTime={post.createdAtIso}
                  title={exactTime}
                  className="text-xs text-[#5E6582] shrink-0 tabular-nums"
                >
                  {relativeTime}
                </time>
              </div>
              <p className="text-xs text-[#7D8498] truncate">{post.authorHandle}</p>
            </div>
          </div>

          {/* Menu discret d'options (3 points verticaux) */}
          <div ref={menuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setMenuOpen((o) => !o);
                setConfirmDelete(false);
              }}
              aria-label="Options de la publication"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="w-10 h-10 -mr-1.5 -mt-1 rounded-xl text-[#5E6582] hover:text-[#120A2E] hover:bg-[#EAE2FF] flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C45A]"
            >
              <MoreVertical className="w-4 h-4" strokeWidth={2} />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-10 z-30 w-52 rounded-xl bg-[#F2EEFF] border border-[#E5B857]/25 py-1.5 shadow-2xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenAuthorProfile(post.authorId);
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs text-[#4C22B8] hover:bg-[#EAE2FF] flex items-center gap-2.5 cursor-pointer"
                >
                  <User className="w-3.5 h-3.5 text-[#5E6582]" strokeWidth={1.6} />
                  <span>Profil de l’auteur</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenTargetSheet();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs text-[#4C22B8] hover:bg-[#EAE2FF] flex items-center gap-2.5 cursor-pointer"
                >
                  <Disc3 className="w-3.5 h-3.5 text-[#5E6582]" strokeWidth={1.6} />
                  <span>Ouvrir la fiche musicale</span>
                </button>
                {onDeletePost &&
                  (confirmDelete ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirmDelete(false);
                        onDeletePost();
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-white bg-[#681BFF] hover:bg-[#5510E0] flex items-center gap-2.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                      <span>Confirmer la suppression</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => setConfirmDelete(true)}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-[#BE123C] hover:bg-[#EAE2FF] flex items-center gap-2.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                      <span>Supprimer ma publication</span>
                    </button>
                  ))}
                {!onDeletePost && onReportPost && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onReportPost();
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-[#BE123C] hover:bg-[#EAE2FF] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" strokeWidth={1.6} />
                    <span>Signaler cette publication</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </header>

        {/* 2. Texte de la publication (hashtags mis en valeur en or champagne) */}
        {post.caption.trim() && (
          <div
            className={post.archetype === 'LYRIC_EXCERPT'
                ? 'border-l-2 border-[#F2C45A]/80 pl-3.5 space-y-1'
                : 'space-y-1'}
          >
            <p
              className={`text-[15px] font-semibold leading-snug text-[#3F445C] whitespace-pre-line break-words ${
                post.archetype === 'LYRIC_EXCERPT' ? 'italic' : ''
              } ${!expandedCaption && isLongCaption ? 'line-clamp-4' : ''}`}
            >
              {renderHighlightedCaption(
                post.caption,
                onClickHashtag,
                Boolean(post.censorApprovedByAdmin)
              )}
            </p>
            {isLongCaption && (
              <button
                type="button"
                onClick={() => setExpandedCaption((e) => !e)}
                className="text-xs font-semibold text-[#B45309] hover:underline cursor-pointer"
              >
                {expandedCaption ? 'Réduire' : 'Voir plus'}
              </button>
            )}
            {post.archetype === 'LYRIC_EXCERPT' && post.target.lyricistName && (
              <p className="text-xs text-[#5E6582]">
                Paroles :{' '}
                <button
                  type="button"
                  onClick={() =>
                    onOpenLyricistProfile?.(post.target.lyricistName || post.target.entityName)
                  }
                  className="text-[#B45309] hover:underline cursor-pointer"
                >
                  {post.target.lyricistName}
                </button>
              </p>
            )}
          </div>
        )}

        {/* 3. Lecteur vidéo 1:1 unifié (épisode unique, série multi-épisodes ET réponses vidéo communautaires) */}
        {threadClips.length > 0 && (
          <FeedCollaborativeVideoPlayer
            clips={threadClips}
            initialClipId={focusedClipId || post.id}
            rootAuthorId={rootAuthorId}
            currentUserId={currentUserId}
            canAddAuthorEpisode={canAddAuthorFollowUp}
            nextAuthorEpisodeNumber={nextAuthorEpNum}
            onBeforePlay={onBeforePlayVideo}
            onReportClip={onReportPost ? () => onReportPost() : undefined}
            onOpenAuthorProfile={onOpenAuthorProfile}
            onAddAuthorFollowUp={onRecordNextSeriesEpisode ? launchAuthorFollowUp : undefined}
            onReplyWithVideo={onRecordNextSeriesEpisode ? launchCommunityVideoReply : undefined}
            onOpenFullSeriesViewer={
              seriesBundle && onOpenSeriesViewer
                ? (idx) => onOpenSeriesViewer(seriesBundle, idx)
                : undefined
            }
          />
        )}

        {/* 4. Carte musicale intégrée avec forme d'onde dorée */}
        <FeedTargetCard
          target={post.target}
          plays={trackPlays}
          playsLabel={trackPlays === 1 ? 'écoute' : 'écoutes'}
          rank={trackRank}
          waveformPeaks={waveformPeaks}
          canPreview={canPreviewAudio}
          isPreviewPlaying={isInlinePlaying}
          previewElapsedSec={inlineElapsedSec}
          previewMaxSec={inlineMaxSec}
          isSaved={isTrackSaved}
          onToggleSave={onToggleSaveTrack}
          onTogglePreview={onToggleInlinePreview}
          onSeekPreview={onSeekInlinePreview}
          onPlayFull={onPlayFullTrack}
          onOpenTarget={onOpenTargetSheet}
          onOpenArtist={onOpenArtistProfile}
        />

        {/* 5. Barre d'actions sociale luxe : Cœur / Dislike / Commenter / Re-Drop / Partager + Pilule dorée Réact 30s */}
        <div className="pt-1 flex items-center justify-between gap-1.5 flex-wrap sm:flex-nowrap">
          <div className="flex items-center gap-0.5 sm:gap-1">
            {/* J'aime (Cœur rouge vif) */}
            <button
              type="button"
              onClick={onToggleLike}
              aria-pressed={isLiked}
              aria-label={`J’aime (${post.likedByUserIds.length})`}
              className={`min-h-[44px] px-2 rounded-xl inline-flex items-center gap-1.5 text-xs font-bold transition-colors duration-150 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C45A] ${
                isLiked
                  ? 'text-[#FF2442]'
                  : 'text-[#5E6582] hover:text-[#120A2E] hover:bg-[#EAE2FF]'
              }`}
            >
              <Heart
                className={`w-[18px] h-[18px] shrink-0 ${
                  isLiked ? 'fill-[#FF2442] text-[#FF2442]' : ''
                }`}
                strokeWidth={1.8}
                aria-hidden="true"
              />
              <span className="tabular-nums">{post.likedByUserIds.length}</span>
            </button>

            {/* Je n'aime pas */}
            <button
              type="button"
              onClick={onToggleDislike}
              aria-pressed={isDisliked}
              aria-label={`Je n’aime pas (${post.dislikedByUserIds.length})`}
              className={`min-h-[44px] px-2 rounded-xl inline-flex items-center gap-1 text-xs font-bold transition-colors duration-150 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C45A] ${
                isDisliked
                  ? 'text-[#120A2E] bg-[#F2EEFF]'
                  : 'text-[#5E6582] hover:text-[#120A2E] hover:bg-[#EAE2FF]'
              }`}
            >
              <ThumbsDown
                className={`w-4 h-4 shrink-0 ${isDisliked ? 'fill-current' : ''}`}
                strokeWidth={1.8}
                aria-hidden="true"
              />
              <span className="tabular-nums">{post.dislikedByUserIds.length}</span>
            </button>

            {/* Commentaires */}
            <button
              type="button"
              onClick={onOpenComments}
              aria-label={`Commentaires (${post.comments.length})`}
              className="min-h-[44px] px-2 rounded-xl inline-flex items-center gap-1.5 text-xs font-bold text-[#5E6582] hover:text-[#120A2E] hover:bg-[#EAE2FF] transition-colors duration-150 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C45A]"
            >
              <MessageCircle className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
              <span className="tabular-nums">{post.comments.length}</span>
            </button>

            {/* Re-Drop */}
            <div ref={reDropRef} className="relative">
              <button
                type="button"
                onClick={() => setReDropMenuOpen((o) => !o)}
                aria-pressed={isReDropped}
                aria-expanded={reDropMenuOpen}
                aria-label={`Re-Drop (${post.reDroppedByUserIds.length})`}
                className={`min-h-[44px] px-2 rounded-xl inline-flex items-center gap-1.5 text-xs font-bold transition-colors duration-150 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C45A] ${
                  isReDropped
                    ? 'text-[#B45309]'
                    : 'text-[#5E6582] hover:text-[#120A2E] hover:bg-[#EAE2FF]'
                }`}
              >
                <Repeat2 className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
                <span className="tabular-nums">{post.reDroppedByUserIds.length}</span>
              </button>

              {reDropMenuOpen && (
                <div className="absolute left-0 bottom-12 z-30 w-64 rounded-xl bg-[#F2EEFF] border border-[#E5B857]/30 p-2.5 shadow-2xl space-y-2">
                  <button
                    type="button"
                    onClick={handleDirectReDrop}
                    className="w-full px-3 py-2 rounded-lg text-left text-xs font-semibold text-[#120A2E] hover:bg-[#EAE2FF] flex items-center gap-2 cursor-pointer"
                  >
                    <Repeat2 className="w-3.5 h-3.5 text-[#B45309] shrink-0" strokeWidth={1.8} />
                    <span>{isReDropped ? 'Retirer mon Re-Drop' : 'Re-Drop direct'}</span>
                  </button>
                  {!isReDropped && (
                    <form
                      onSubmit={handleQuoteReDrop}
                      className="space-y-1.5 pt-1.5 border-t border-[#E6DFFF]"
                    >
                      <input
                        type="text"
                        maxLength={180}
                        value={quoteText}
                        onChange={(e) => setQuoteText(e.target.value)}
                        placeholder="Ajouter un mot en citant…"
                        className="w-full rounded-lg bg-white border border-[#DBD2FA] px-2.5 py-2 text-xs text-[#120A2E] placeholder-[#6B7285] focus:outline-none focus:border-[#F2C45A]"
                      />
                      <button
                        type="submit"
                        disabled={!quoteText.trim()}
                        className="w-full py-1.5 rounded-lg bg-[#681BFF] disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                      >
                        Citer et Re-Drop
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>

            {/* Partager (avion papier fidèle au visuel, 100 % fonctionnel) */}
            <button
              type="button"
              onClick={() => void handleSharePost()}
              aria-label={`Partager la publication de ${post.authorName}`}
              title="Partager"
              className={`min-h-[44px] px-2 rounded-xl inline-flex items-center gap-1 text-xs font-bold transition-colors duration-150 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C45A] ${
                sharedFeedback
                  ? 'text-[#0D9488]'
                  : 'text-[#5E6582] hover:text-[#120A2E] hover:bg-[#EAE2FF]'
              }`}
            >
              {sharedFeedback ? (
                <Check className="w-[17px] h-[17px] shrink-0" strokeWidth={2} aria-hidden="true" />
              ) : (
                <Send className="w-[17px] h-[17px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Pilule Réact 30s (répondre en vidéo dans ce lecteur si vidéo, sinon réagir sur le titre) */}
          <button
            type="button"
            onClick={() =>
              post.videoIdbKey && onRecordNextSeriesEpisode
                ? launchCommunityVideoReply()
                : onOpenStudioReaction('DROP_MUSIC_30S')
            }
            aria-label={
              post.videoIdbKey
                ? `Répondre en vidéo 30 secondes à ${post.authorName}`
                : `Réagir en vidéo 30 secondes à ${post.target.title}`
            }
            className="min-h-[40px] px-3.5 rounded-full bg-[linear-gradient(135deg,#8B3DFF_0%,#681BFF_100%)] hover:brightness-110 inline-flex items-center gap-2 text-xs font-extrabold text-white shadow-sm transition active:scale-95 cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#681BFF]"
          >
            <Video className="w-4 h-4 shrink-0 text-white" strokeWidth={2} aria-hidden="true" />
            <span>{post.videoIdbKey ? 'Répondre 30s' : 'Réact 30s'}</span>
          </button>
        </div>

        {/* 6. Aperçu du meilleur commentaire pour inviter au débat */}
        {topComment && (
          <button
            type="button"
            onClick={onOpenComments}
            className="w-full rounded-2xl bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#E6DFFF] px-3 py-2.5 flex items-start gap-2.5 text-left transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C45A]"
          >
            <FeedAvatar initials={topComment.authorAvatar} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-[#3F445C] line-clamp-2 break-words">
                <span className="font-bold text-[#120A2E] mr-1.5">{topComment.authorName}</span>
                {topComment.voiceNoteUrl && (
                  <span className="inline-flex items-center gap-1 mr-1.5 px-1.5 py-0.5 rounded-full bg-[#E5B857]/15 border border-[#E5B857]/35 text-[10.5px] font-bold text-[#B45309] align-middle">
                    <Mic className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                    <span>
                      Note vocale
                      {topComment.voiceDurationSec
                        ? ` · 0:${String(topComment.voiceDurationSec).padStart(2, '0')}`
                        : ''}
                    </span>
                  </span>
                )}
                {topComment.body ? (
                  <CensoredSafeText
                    text={topComment.body}
                    approvedByAdmin={Boolean(topComment.censorApprovedByAdmin)}
                  />
                ) : null}
              </p>
              {post.comments.length > 1 && (
                <span className="inline-block mt-1 text-[11px] font-semibold text-[#B45309]">
                  Voir les {post.comments.length} commentaires
                </span>
              )}
            </div>
          </button>
        )}
      </div>
    </article>
  );
};
