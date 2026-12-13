import React, { useState, useEffect, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  Flag,
  Mic,
  Music2,
  Repeat2,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CoverArtwork } from '../../../components/CoverArtwork';
import type { GroupedUserStatusRing } from '../hooks/useStatusStoriesState';
import type { SocialTargetSubject, StudioAudioCaptureMode } from '../types/social-feed.types';
import { loadSocialVideoBlob } from '../services/status-video-storage.service';
import { formatRemaining4hLabel } from './ProfileQuotaCleanupModal';
import { globalAudioCoordinator } from '../../../services/globalAudioCoordinator';
import { FeedAvatar } from './FeedAvatar';

export interface StatusFullscreenViewerModalProps {
  activeUserId: string | null;
  currentUserId: string;
  groupedRings: GroupedUserStatusRing[];
  onClose: () => void;
  onSelectUser: (userId: string) => void;
  onMarkSeen: (statusId: string) => void;
  onToggleLike: (statusId: string) => void;
  onToggleDislike?: (statusId: string) => void;
  onToggleReDrop: (statusId: string) => void;
  onDeleteStatus?: (statusId: string) => void;
  onReportStatus?: (statusId: string, authorName: string) => void;
  onOpenUserProfile: (userId: string) => void;
  onOpenTarget: (target: SocialTargetSubject) => void;
  onReplyWithVideo: (mode: StudioAudioCaptureMode, target: SocialTargetSubject) => void;
}

export const StatusFullscreenViewerModal: React.FC<StatusFullscreenViewerModalProps> = ({
  activeUserId,
  currentUserId,
  groupedRings,
  onClose,
  onSelectUser,
  onMarkSeen,
  onToggleLike,
  onToggleDislike,
  onToggleReDrop,
  onDeleteStatus,
  onReportStatus,
  onOpenUserProfile,
  onOpenTarget,
  onReplyWithVideo,
}) => {
  const userIdx = groupedRings.findIndex((g) => g.userId === activeUserId);
  const currentGroup = userIdx >= 0 ? groupedRings[userIdx] : null;
  const [storyIdx, setStoryIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  const activeStory = currentGroup?.statuses[Math.min(storyIdx, (currentGroup?.statuses.length || 1) - 1)] ?? null;

  useEffect(() => {
    setStoryIdx(0);
    setProgress(0);
  }, [activeUserId]);

  useEffect(() => {
    if (activeStory) globalAudioCoordinator.claim('STORY_STATUS_VIEWER');
    return () => {
      globalAudioCoordinator.release('STORY_STATUS_VIEWER');
    };
  }, [activeStory]);

  useEffect(() => {
    if (!activeStory) return;
    onMarkSeen(activeStory.id);
    setProgress(0);
    let cancelled = false;
    let revoked: string | null = null;
    if (activeStory.videoIdbKey) {
      void loadSocialVideoBlob(activeStory.videoIdbKey).then((b) => {
        if (cancelled) return;
        if (b) {
          revoked = URL.createObjectURL(b);
          setVideoUrl(revoked);
        } else {
          setVideoUrl(null);
        }
      });
    } else {
      setVideoUrl(null);
    }
    return () => {
      cancelled = true;
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [activeStory, onMarkSeen]);

  const goNext = useCallback(() => {
    if (!currentGroup) return;
    if (storyIdx + 1 < currentGroup.statuses.length) setStoryIdx((i) => i + 1);
    else if (userIdx + 1 < groupedRings.length) onSelectUser(groupedRings[userIdx + 1].userId);
    else onClose();
  }, [currentGroup, storyIdx, userIdx, groupedRings, onSelectUser, onClose]);

  const goPrev = useCallback(() => {
    if (storyIdx > 0) setStoryIdx((i) => i - 1);
    else if (userIdx > 0) onSelectUser(groupedRings[userIdx - 1].userId);
  }, [storyIdx, userIdx, groupedRings, onSelectUser]);

  useEffect(() => {
    if (!activeStory || isPaused) return;
    const stepPct = 100 / ((Math.max(5, activeStory.durationSec || 15) * 1000) / 80);
    const timer = window.setInterval(
      () => setProgress((p) => (p + stepPct >= 100 ? (goNext(), 0) : p + stepPct)),
      80
    );
    return () => window.clearInterval(timer);
  }, [activeStory, isPaused, goNext]);

  useEffect(() => {
    if (!activeStory) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeStory, onClose, goNext, goPrev]);

  if (!currentGroup || !activeStory) return null;

  const isLiked = activeStory.likedByUserIds.includes(currentUserId);
  const isDisliked = activeStory.dislikedByUserIds.includes(currentUserId);
  const isReDropped = activeStory.reDroppedByUserIds.includes(currentUserId);
  const isVoiceOnly = activeStory.captureMode === 'VOICE_OPINION_NO_MUSIC';
  const isOwnStory = activeStory.userId === currentUserId;
  const viewsCount = activeStory.seenByUserIds.length;

  const handleDownload = () => {
    if (!videoUrl) return;
    const a = document.createElement('a');
    a.href = videoUrl;
    a.download = `DROP_Statut_${activeStory.target.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.webm`;
    a.click();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Statut de ${currentGroup.userName}`}
      className="fixed inset-0 z-[140] bg-[#07090F]/95 backdrop-blur-xl flex items-center justify-center p-0 sm:p-4"
    >
      <div
        onPointerDown={() => setIsPaused(true)}
        onPointerUp={() => setIsPaused(false)}
        className="relative h-full max-h-[100dvh] sm:max-h-[90dvh] aspect-[9/16] w-auto max-w-full bg-[#0D1018] sm:rounded-3xl border border-white/[0.1] overflow-hidden flex flex-col justify-between"
      >
        {videoUrl ? (
          <video
            src={videoUrl}
            autoPlay
            loop
            playsInline
            muted={isMuted}
            className="absolute inset-0 w-full h-full object-cover"
          >
            <track kind="captions" srcLang="fr" label="Français" />
          </video>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 bg-[#0D1018]">
            <div className="w-44 h-44 rounded-2xl overflow-hidden border border-white/[0.1] mb-5">
              <CoverArtwork
                artworkType={activeStory.target.artworkType}
                coverUrl={activeStory.target.cover}
                title={activeStory.target.title}
                artist={activeStory.target.entityName}
              />
            </div>
            <p className="text-sm sm:text-base font-medium text-[#F4F5F7] text-center max-w-xs leading-relaxed break-words px-2">
              « {activeStory.caption} »
            </p>
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-b from-[#07090F]/80 via-transparent to-[#07090F]/92 pointer-events-none" />

        {/* En-tête + barres de progression */}
        <div className="relative z-20 p-3.5 space-y-2.5" onPointerDown={(e) => e.stopPropagation()}>
          <div className="flex items-center gap-1">
            {currentGroup.statuses.map((st, idx) => (
              <div key={st.id} className="h-1 flex-1 rounded-full bg-white/20 overflow-hidden">
                <div
                  className="h-full bg-[#F4F5F7] transition-[width] duration-75"
                  style={{ width: idx < storyIdx ? '100%' : idx === storyIdx ? `${progress}%` : '0%' }}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => { onClose(); onOpenUserProfile(currentGroup.userId); }}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
            >
              <FeedAvatar initials={currentGroup.userAvatar} size="md" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F4F5F7] truncate">{currentGroup.userName}</p>
                <div className="flex items-center gap-2 text-[11px] text-[#A3A9BA] tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    {isVoiceOnly ? <Mic className="w-3 h-3" strokeWidth={1.5} /> : <Music2 className="w-3 h-3" strokeWidth={1.5} />}
                    {formatRemaining4hLabel(activeStory.expiresAtIso)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Eye className="w-3 h-3" strokeWidth={1.5} />
                    {viewsCount}
                  </span>
                </div>
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              {videoUrl && (
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
                  className="w-9 h-9 rounded-full bg-black/55 border border-white/[0.12] text-[#F4F5F7] flex items-center justify-center cursor-pointer"
                >
                  {isMuted ? <VolumeX className="w-4 h-4" strokeWidth={1.5} /> : <Volume2 className="w-4 h-4" strokeWidth={1.5} />}
                </button>
              )}
              {isOwnStory && onDeleteStatus && (
                <button
                  type="button"
                  onClick={() => onDeleteStatus(activeStory.id)}
                  aria-label="Supprimer ce statut"
                  className="w-9 h-9 rounded-full bg-[#DE1B34]/20 hover:bg-[#DE1B34] border border-[#DE1B34]/45 text-white flex items-center justify-center transition-colors duration-150 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                </button>
              )}
              {activeStory.userId !== currentUserId && onReportStatus && (
                <button
                  type="button"
                  onClick={() => {
                    onReportStatus(activeStory.id, activeStory.userName);
                    onClose();
                  }}
                  aria-label={`Signaler le statut de ${activeStory.userName}`}
                  title="Signaler ce statut"
                  className="w-9 h-9 rounded-full bg-black/55 border border-white/[0.12] text-[#C9CED9] hover:text-rose-300 flex items-center justify-center cursor-pointer"
                >
                  <Flag className="w-4 h-4" strokeWidth={1.6} />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer le statut"
                className="w-9 h-9 rounded-full bg-black/55 border border-white/[0.12] text-[#F4F5F7] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        </div>

        {/* Zones précédent / suivant */}
        <div className="relative z-10 flex-1 flex items-center justify-between px-2">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Statut précédent"
            className="w-11 h-24 flex items-center justify-start text-white/60 hover:text-white cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Statut suivant"
            className="w-11 h-24 flex items-center justify-end text-white/60 hover:text-white cursor-pointer"
          >
            <ChevronRight className="w-6 h-6" strokeWidth={1.5} />
          </button>
        </div>

        {/* Pied de statut : œuvre + actions */}
        <div className="relative z-20 p-3.5 space-y-2.5" onPointerDown={(e) => e.stopPropagation()}>
          {videoUrl && activeStory.caption && (
            <p className="text-xs text-[#F4F5F7] line-clamp-2 break-words">{activeStory.caption}</p>
          )}

          <button
            type="button"
            onClick={() => { onClose(); onOpenTarget(activeStory.target); }}
            className="w-full p-2.5 rounded-xl bg-[#131722]/90 border border-white/[0.1] flex items-center justify-between gap-2.5 text-left hover:border-white/25 transition-colors duration-150 cursor-pointer"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F4F5F7] truncate">{activeStory.target.title}</p>
              <p className="text-[11px] text-[#8F96A8] truncate">{activeStory.target.entityName}</p>
            </div>
            <ExternalLink className="w-4 h-4 text-[#C9CED9] shrink-0" strokeWidth={1.5} />
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleLike(activeStory.id)}
              aria-pressed={isLiked}
              aria-label={`J’aime (${activeStory.likedByUserIds.length})`}
              className={`min-h-[44px] flex-1 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                isLiked
                  ? 'bg-[#DE1B34] border-[#DE1B34] text-white'
                  : 'bg-[#131722] border-white/[0.1] text-[#F4F5F7]'
              }`}
            >
              <ThumbsUp className={`w-3.5 h-3.5 shrink-0 ${isLiked ? 'fill-current' : ''}`} strokeWidth={1.5} />
              <span className="tabular-nums">{activeStory.likedByUserIds.length}</span>
            </button>

            {onToggleDislike && (
              <button
                type="button"
                onClick={() => onToggleDislike(activeStory.id)}
                aria-pressed={isDisliked}
                aria-label={`Je n’aime pas (${activeStory.dislikedByUserIds.length})`}
                className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                  isDisliked
                    ? 'bg-white/[0.16] border-white/25 text-[#F4F5F7]'
                    : 'bg-[#131722] border-white/[0.1] text-[#C9CED9]'
                }`}
              >
                <ThumbsDown className={`w-3.5 h-3.5 shrink-0 ${isDisliked ? 'fill-current' : ''}`} strokeWidth={1.5} />
                <span className="tabular-nums">{activeStory.dislikedByUserIds.length}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onToggleReDrop(activeStory.id)}
              aria-pressed={isReDropped}
              aria-label={`Re-Drop (${activeStory.reDroppedByUserIds.length})`}
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                isReDropped
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                  : 'bg-[#131722] border-white/[0.1] text-[#C9CED9]'
              }`}
            >
              <Repeat2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
              <span className="tabular-nums">{activeStory.reDroppedByUserIds.length}</span>
            </button>

            <button
              type="button"
              onClick={() => { onClose(); onReplyWithVideo('DROP_MUSIC_30S', activeStory.target); }}
              aria-label="Répondre en vidéo 30 secondes"
              className="min-h-[44px] w-11 rounded-xl bg-[#131722] border border-white/[0.1] text-[#DE1B34] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Video className="w-4 h-4" strokeWidth={1.5} />
            </button>

            {videoUrl && (
              <button
                type="button"
                onClick={handleDownload}
                aria-label="Télécharger la vidéo"
                className="min-h-[44px] w-11 rounded-xl bg-[#131722] border border-white/[0.1] text-[#C9CED9] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" strokeWidth={1.5} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
