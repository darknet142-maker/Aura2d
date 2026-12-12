import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Flag,
  MessageCircle,
  MoreHorizontal,
  Repeat2,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  User,
  Video,
  Disc3,
} from 'lucide-react';
import type { SocialFeedPost, StudioAudioCaptureMode } from '../types/social-feed.types';
import { formatExactDateTimeFr, formatRelativeTimeFr } from '../services/feed-format.service';
import { FeedAvatar } from './FeedAvatar';
import { FeedTargetCard } from './FeedTargetCard';
import { FeedVideoPlayer } from './FeedVideoPlayer';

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
  onDeletePost?: () => void;
  onReportPost?: () => void;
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
  onDeletePost,
  onReportPost,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reDropMenuOpen, setReDropMenuOpen] = useState(false);
  const [quoteText, setQuoteText] = useState('');
  const [expandedCaption, setExpandedCaption] = useState(false);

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
  const latestRelay = post.reDropRelays.length > 0 ? post.reDropRelays[post.reDropRelays.length - 1] : null;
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

  return (
    <article
      aria-label={`Publication de ${post.authorName} sur ${post.target.title}`}
      className="rounded-2xl bg-[#0D1018] border border-white/[0.07] p-4 space-y-3"
    >
      {latestRelay && (
        <div className="flex items-start gap-2 text-xs text-[#8F96A8] pb-1 border-b border-white/[0.05]">
          <Repeat2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#8F96A8]" strokeWidth={1.5} />
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => onOpenAuthorProfile(latestRelay.userId)}
              className="font-medium text-[#C9CED9] hover:text-[#F4F5F7] cursor-pointer"
            >
              {latestRelay.userName}
            </button>
            <span> a republié</span>
            {latestRelay.quote && (
              <p className="text-[#C9CED9] mt-0.5 break-words">« {latestRelay.quote} »</p>
            )}
          </div>
        </div>
      )}

      {/* En-tête auteur */}
      <header className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onOpenAuthorProfile(post.authorId)}
            aria-label={`Voir le profil de ${post.authorName}`}
            className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DE1B34] cursor-pointer"
          >
            <FeedAvatar initials={post.authorAvatar} size="md" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => onOpenAuthorProfile(post.authorId)}
                className="text-sm font-semibold text-[#F4F5F7] hover:underline truncate cursor-pointer"
              >
                {post.authorName}
              </button>
              <span className="text-xs text-[#6B7285] shrink-0" aria-hidden="true">·</span>
              <time
                dateTime={post.createdAtIso}
                title={exactTime}
                className="text-xs text-[#6B7285] shrink-0 tabular-nums"
              >
                {relativeTime}
              </time>
            </div>
            <p className="text-xs text-[#6B7285] truncate">{post.authorHandle}</p>
          </div>
        </div>

        {/* Menu discret d'options */}
        <div ref={menuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => { setMenuOpen((o) => !o); setConfirmDelete(false); }}
            aria-label="Options de la publication"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="w-10 h-10 -mr-1.5 -mt-1 rounded-xl text-[#8F96A8] hover:text-[#F4F5F7] hover:bg-white/[0.05] flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#DE1B34]"
          >
            <MoreHorizontal className="w-4 h-4" strokeWidth={1.5} />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-10 z-30 w-52 rounded-xl bg-[#131722] border border-white/[0.1] py-1.5 shadow-xl"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => { setMenuOpen(false); onOpenAuthorProfile(post.authorId); }}
                className="w-full px-3.5 py-2.5 text-left text-xs text-[#E6E8EE] hover:bg-white/[0.06] flex items-center gap-2.5 cursor-pointer"
              >
                <User className="w-3.5 h-3.5 text-[#8F96A8]" strokeWidth={1.5} />
                <span>Profil de l’auteur</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => { setMenuOpen(false); onOpenTargetSheet(); }}
                className="w-full px-3.5 py-2.5 text-left text-xs text-[#E6E8EE] hover:bg-white/[0.06] flex items-center gap-2.5 cursor-pointer"
              >
                <Disc3 className="w-3.5 h-3.5 text-[#8F96A8]" strokeWidth={1.5} />
                <span>Ouvrir la fiche musicale</span>
              </button>
              {onDeletePost && (
                confirmDelete ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => { setMenuOpen(false); setConfirmDelete(false); onDeletePost(); }}
                    className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-white bg-[#DE1B34] hover:bg-[#c5172e] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Confirmer la suppression</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => setConfirmDelete(true)}
                    className="w-full px-3.5 py-2.5 text-left text-xs text-[#F87171] hover:bg-white/[0.06] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Supprimer ma publication</span>
                  </button>
                )
              )}
              {!onDeletePost && onReportPost && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { setMenuOpen(false); onReportPost(); }}
                  className="w-full px-3.5 py-2.5 text-left text-xs text-[#F87171] hover:bg-white/[0.06] flex items-center gap-2.5 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Signaler cette publication</span>
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Prise de parole / avis */}
      {post.caption.trim() && (
        <div className={post.archetype === 'LYRIC_EXCERPT' ? 'border-l-2 border-[#DE1B34]/75 pl-3.5 space-y-1' : 'space-y-1'}>
          <p
            className={`text-[14.5px] leading-relaxed text-[#F4F5F7] whitespace-pre-line break-words ${
              post.archetype === 'LYRIC_EXCERPT' ? 'italic' : ''
            } ${!expandedCaption && isLongCaption ? 'line-clamp-4' : ''}`}
          >
            {post.caption}
          </p>
          {isLongCaption && (
            <button
              type="button"
              onClick={() => setExpandedCaption((e) => !e)}
              className="text-xs font-medium text-[#8F96A8] hover:text-[#F4F5F7] cursor-pointer"
            >
              {expandedCaption ? 'Réduire' : 'Voir plus'}
            </button>
          )}
          {post.archetype === 'LYRIC_EXCERPT' && post.target.lyricistName && (
            <p className="text-xs text-[#8F96A8]">
              Paroles :{' '}
              <button
                type="button"
                onClick={() => onOpenLyricistProfile?.(post.target.lyricistName || post.target.entityName)}
                className="text-[#C9CED9] hover:text-[#F4F5F7] hover:underline cursor-pointer"
              >
                {post.target.lyricistName}
              </button>
            </p>
          )}
        </div>
      )}

      {/* Vidéo réact 30s si présente */}
      {post.videoIdbKey && (
        <FeedVideoPlayer
          videoIdbKey={post.videoIdbKey}
          durationSec={post.videoDurationSec || 30}
          captureMode={post.captureMode}
          title={post.target.title}
          onBeforePlay={onBeforePlayVideo}
        />
      )}

      {/* Carte musicale unifiée */}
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
        onTogglePreview={onToggleInlinePreview}
        onSeekPreview={onSeekInlinePreview}
        onPlayFull={onPlayFullTrack}
        onOpenTarget={onOpenTargetSheet}
        onOpenArtist={onOpenArtistProfile}
      />

      {/* Barre d'actions unique : J'aime / Je n'aime pas / Commenter / Re-Drop / Réact vidéo */}
      <div className="pt-1 border-t border-white/[0.06] flex items-center justify-between gap-1">
        <div className="flex items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            onClick={onToggleLike}
            aria-pressed={isLiked}
            aria-label={`J’aime (${post.likedByUserIds.length})`}
            className={`min-h-[44px] px-2.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium transition-colors duration-150 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#DE1B34] ${
              isLiked
                ? 'text-[#DE1B34] bg-[#DE1B34]/12'
                : 'text-[#8F96A8] hover:text-[#F4F5F7] hover:bg-white/[0.04]'
            }`}
          >
            <ThumbsUp className={`w-4 h-4 shrink-0 ${isLiked ? 'fill-current' : ''}`} strokeWidth={1.5} />
            <span className="tabular-nums">{post.likedByUserIds.length}</span>
          </button>

          <button
            type="button"
            onClick={onToggleDislike}
            aria-pressed={isDisliked}
            aria-label={`Je n’aime pas (${post.dislikedByUserIds.length})`}
            className={`min-h-[44px] px-2.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium transition-colors duration-150 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#DE1B34] ${
              isDisliked
                ? 'text-[#F4F5F7] bg-white/[0.10]'
                : 'text-[#8F96A8] hover:text-[#F4F5F7] hover:bg-white/[0.04]'
            }`}
          >
            <ThumbsDown className={`w-4 h-4 shrink-0 ${isDisliked ? 'fill-current' : ''}`} strokeWidth={1.5} />
            <span className="tabular-nums">{post.dislikedByUserIds.length}</span>
          </button>

          <button
            type="button"
            onClick={onOpenComments}
            aria-label={`Commentaires (${post.comments.length})`}
            className="min-h-[44px] px-2.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium text-[#8F96A8] hover:text-[#F4F5F7] hover:bg-white/[0.04] transition-colors duration-150 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#DE1B34]"
          >
            <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            <span className="tabular-nums">{post.comments.length}</span>
          </button>

          <div ref={reDropRef} className="relative">
            <button
              type="button"
              onClick={() => setReDropMenuOpen((o) => !o)}
              aria-pressed={isReDropped}
              aria-expanded={reDropMenuOpen}
              aria-label={`Re-Drop (${post.reDroppedByUserIds.length})`}
              className={`min-h-[44px] px-2.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium transition-colors duration-150 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#DE1B34] ${
                isReDropped
                  ? 'text-emerald-400 bg-emerald-500/10'
                  : 'text-[#8F96A8] hover:text-[#F4F5F7] hover:bg-white/[0.04]'
              }`}
            >
              <Repeat2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
              <span className="tabular-nums">{post.reDroppedByUserIds.length}</span>
            </button>

            {reDropMenuOpen && (
              <div className="absolute left-0 bottom-12 z-30 w-64 rounded-xl bg-[#131722] border border-white/[0.1] p-2.5 shadow-xl space-y-2">
                <button
                  type="button"
                  onClick={handleDirectReDrop}
                  className="w-full px-3 py-2 rounded-lg text-left text-xs font-medium text-[#F4F5F7] hover:bg-white/[0.06] flex items-center gap-2 cursor-pointer"
                >
                  <Repeat2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" strokeWidth={1.5} />
                  <span>{isReDropped ? 'Retirer mon Re-Drop' : 'Re-Drop direct'}</span>
                </button>
                {!isReDropped && (
                  <form onSubmit={handleQuoteReDrop} className="space-y-1.5 pt-1.5 border-t border-white/[0.07]">
                    <input
                      type="text"
                      maxLength={180}
                      value={quoteText}
                      onChange={(e) => setQuoteText(e.target.value)}
                      placeholder="Ajouter un mot en citant…"
                      className="w-full rounded-lg bg-[#0D1018] border border-white/[0.1] px-2.5 py-2 text-xs text-[#F4F5F7] placeholder-[#6B7285] focus:outline-none focus:border-[#DE1B34]"
                    />
                    <button
                      type="submit"
                      disabled={!quoteText.trim()}
                      className="w-full py-1.5 rounded-lg bg-[#DE1B34] disabled:opacity-40 text-white text-xs font-medium cursor-pointer"
                    >
                      Citer et Re-Drop
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenStudioReaction('DROP_MUSIC_30S')}
          aria-label={`Réagir en vidéo 30 secondes à ${post.target.title}`}
          className="min-h-[44px] px-2.5 sm:px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium text-[#C9CED9] hover:text-[#F4F5F7] hover:bg-white/[0.05] transition-colors duration-150 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#DE1B34]"
        >
          <Video className="w-4 h-4 shrink-0 text-[#DE1B34]" strokeWidth={1.5} />
          <span className="hidden sm:inline">Réact 30 s</span>
        </button>
      </div>

      {/* Aperçu du meilleur commentaire pour inviter au débat */}
      {topComment && (
        <button
          type="button"
          onClick={onOpenComments}
          className="w-full rounded-xl bg-[#131722]/75 hover:bg-[#131722] px-3 py-2.5 flex items-start gap-2.5 text-left transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#DE1B34]"
        >
          <FeedAvatar initials={topComment.authorAvatar} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-[#E6E8EE] line-clamp-2 break-words">
              <span className="font-semibold text-[#F4F5F7] mr-1.5">{topComment.authorName}</span>
              {topComment.body}
            </p>
            {post.comments.length > 1 && (
              <span className="inline-block mt-1 text-[11px] font-medium text-[#8F96A8]">
                Voir les {post.comments.length} commentaires
              </span>
            )}
          </div>
        </button>
      )}
    </article>
  );
};
