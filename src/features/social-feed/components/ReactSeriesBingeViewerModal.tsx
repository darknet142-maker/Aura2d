import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  ChevronLeft,
  ChevronRight,
  Flag,
  Heart,
  Layers,
  MessageCircle,
  Pause,
  Play,
  PlusCircle,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AccessibleModal } from '../../../shared/ui/AccessibleModal';
import { CensoredSafeText } from '../../../shared/ui/CensoredSafeText';
import { globalAudioCoordinator } from '../../../services/globalAudioCoordinator';
import { loadSocialVideoBlob } from '../services/status-video-storage.service';
import type { ReactSeriesBundle } from '../services/react-series.service';
import type {
  SocialFeedPost,
  SocialTargetSubject,
  StudioAudioCaptureMode,
  StudioSeriesLaunchContext,
} from '../types/social-feed.types';
import { FeedAvatar } from './FeedAvatar';

export interface ReactSeriesBingeViewerModalProps {
  series: ReactSeriesBundle | null;
  initialEpisodeIndex?: number;
  currentUserId: string;
  watchedEpisodeIds: string[];
  onClose: () => void;
  onMarkEpisodeWatched: (postId: string) => void;
  onToggleFollowSeries: (seriesId: string, seriesTitle: string) => void;
  onToggleLikeEpisode: (postId: string) => void;
  onOpenComments: (postId: string) => void;
  onReportEpisode: (post: SocialFeedPost) => void;
  onOpenAuthorProfile: (userId: string) => void;
  onRecordNextEpisode?: (
    mode: StudioAudioCaptureMode,
    target: SocialTargetSubject,
    seriesContext: StudioSeriesLaunchContext
  ) => void;
}

const AUTO_NEXT_COUNTDOWN_SEC = 3;

/**
 * Lecteur Série Réact Enchaîné (Multi-épisodes 30s) :
 * - Barre de chapitres segmentée en haut (Ép. 1, Ép. 2, Ép. 3…)
 * - Enchaînement automatique entre épisodes avec compte à rebours 3s annulable
 * - Rail latéral / bas de tous les épisodes avec suivi « Vu ✓ » et reprise exacte
 * - Bouton Suivre la série + Actions complètes par épisode + « + Tourner Ép. suivant » pour l'auteur
 */
export const ReactSeriesBingeViewerModal: React.FC<ReactSeriesBingeViewerModalProps> = ({
  series,
  initialEpisodeIndex = 0,
  currentUserId,
  watchedEpisodeIds,
  onClose,
  onMarkEpisodeWatched,
  onToggleFollowSeries,
  onToggleLikeEpisode,
  onOpenComments,
  onReportEpisode,
  onOpenAuthorProfile,
  onRecordNextEpisode,
}) => {
  const [episodeIdx, setEpisodeIdx] = useState(0);
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [autoAdvanceEnabled, setAutoAdvanceEnabled] = useState(true);
  const [nextCountdownSec, setNextCountdownSec] = useState<number | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const countdownTimerRef = useRef<number | null>(null);

  const clearAutoNextTimer = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setNextCountdownSec(null);
  }, []);

  useEffect(() => {
    if (!series) {
      clearAutoNextTimer();
      return;
    }
    const clamped = Math.max(0, Math.min(series.episodes.length - 1, initialEpisodeIndex));
    setEpisodeIdx(clamped);
    clearAutoNextTimer();
  }, [series?.seriesId, initialEpisodeIndex, clearAutoNextTimer]);

  const activeEpisode = series?.episodes[episodeIdx] ?? null;
  const hasPrev = episodeIdx > 0;
  const hasNext = Boolean(series && episodeIdx + 1 < series.episodes.length);

  // Marquer automatiquement l'épisode en cours comme consulté
  useEffect(() => {
    if (!activeEpisode) return;
    onMarkEpisodeWatched(activeEpisode.id);
    globalAudioCoordinator.claim('STUDIO_VIDEO_PREVIEW');
    return () => {
      globalAudioCoordinator.release('STUDIO_VIDEO_PREVIEW');
    };
  }, [activeEpisode?.id, onMarkEpisodeWatched]);

  // Charger le média vidéo 1080×1080 de l'épisode courant
  useEffect(() => {
    clearAutoNextTimer();
    if (!activeEpisode?.videoIdbKey) {
      setVideoSrc(null);
      return;
    }
    const rawKey = activeEpisode.videoIdbKey;
    if (/^(https?:|blob:|\/api\/media\/)/i.test(rawKey)) {
      setVideoSrc(rawKey);
      return;
    }

    let cancelled = false;
    let revokedUrl: string | null = null;
    void loadSocialVideoBlob(rawKey).then((blob) => {
      if (cancelled) return;
      if (blob) {
        revokedUrl = URL.createObjectURL(blob);
        setVideoSrc(revokedUrl);
      } else {
        setVideoSrc(`/api/media/social/${encodeURIComponent(rawKey)}`);
      }
    });

    return () => {
      cancelled = true;
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [activeEpisode?.id, activeEpisode?.videoIdbKey, clearAutoNextTimer]);

  const goToEpisode = useCallback(
    (idx: number) => {
      if (!series) return;
      clearAutoNextTimer();
      const clamped = Math.max(0, Math.min(series.episodes.length - 1, idx));
      setEpisodeIdx(clamped);
      setIsPlaying(true);
    },
    [series, clearAutoNextTimer]
  );

  const handleVideoEnded = useCallback(() => {
    setIsPlaying(false);
    if (!hasNext || !autoAdvanceEnabled) return;

    clearAutoNextTimer();
    let remaining = AUTO_NEXT_COUNTDOWN_SEC;
    setNextCountdownSec(remaining);
    countdownTimerRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearAutoNextTimer();
        setEpisodeIdx((prev) => prev + 1);
        setIsPlaying(true);
      } else {
        setNextCountdownSec(remaining);
      }
    }, 1000);
  }, [hasNext, autoAdvanceEnabled, clearAutoNextTimer]);

  useEffect(() => () => clearAutoNextTimer(), [clearAutoNextTimer]);

  const togglePlayPause = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const isAuthor = Boolean(series && series.authorId === currentUserId);
  const isLiked = Boolean(activeEpisode?.likedByUserIds.includes(currentUserId));
  const watchedSet = new Set(watchedEpisodeIds);

  return (
    <AccessibleModal
      isOpen={Boolean(series && activeEpisode)}
      onClose={onClose}
      title={series ? `Série Réact : ${series.seriesTitle}` : 'Série Réact'}
      description="Lecteur enchaîné des épisodes Réact 30 secondes"
      overlayClassName="fixed inset-0 flex items-center justify-center p-2 sm:p-5 bg-black/88 backdrop-blur-md overflow-y-auto"
      zIndex={210}
      contentClassName="w-full max-w-4xl max-h-[92dvh] rounded-[24px] bg-[#0B0D14] border border-[#E5B857]/40 shadow-2xl flex flex-col overflow-hidden text-white focus:outline-none my-auto"
    >
      {series && activeEpisode && (
        <>
          {/* 1. En-tête + Barre de chapitres segmentée */}
          <div className="relative z-20 px-4 pt-3.5 pb-3 border-b border-white/[0.08] bg-[#0E111B] space-y-2.5 shrink-0">
            {/* Segments de progression par épisode */}
            <div className="flex items-center gap-1.5" aria-label="Progression des épisodes">
              {series.episodes.map((ep, idx) => {
                const isCurrent = idx === episodeIdx;
                const isDone = idx < episodeIdx || watchedSet.has(ep.id);
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => goToEpisode(idx)}
                    aria-label={`Aller à l’épisode ${ep.series?.episodeNumber ?? idx + 1}`}
                    className={`h-1.5 flex-1 rounded-full transition-all cursor-pointer ${
                      isCurrent
                        ? 'bg-[#F5DA8D] shadow-[0_0_10px_rgba(245,218,141,0.7)]'
                        : isDone
                          ? 'bg-[#D9A546]/75 hover:bg-[#F5DA8D]'
                          : 'bg-white/15 hover:bg-white/30'
                    }`}
                  />
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[#E5B857]/15 border border-[#E5B857]/40 text-[#F5DA8D] flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
                      {series.seriesTitle}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-[#E5B857] text-[#090A0E] text-[10px] font-black shrink-0">
                      ÉP. {activeEpisode.series?.episodeNumber ?? episodeIdx + 1}
                      {series.plannedTotal ? ` / ${series.plannedTotal}` : ` · ${series.totalPublished} dispo`}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-[#94A3B8] truncate">
                    Par{' '}
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAuthorProfile(series.authorId);
                      }}
                      className="text-[#F5E7C4] font-semibold hover:underline cursor-pointer"
                    >
                      {series.authorName}
                    </button>{' '}
                    · Sur « {series.target.title} »
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="series-viewer-follow-btn"
                  onClick={() => onToggleFollowSeries(series.seriesId, series.seriesTitle)}
                  className={`min-h-[38px] px-3 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border transition cursor-pointer ${
                    series.isFollowed
                      ? 'bg-[#E5B857]/20 border-[#E5B857] text-[#F5DA8D]'
                      : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-white'
                  }`}
                >
                  {series.isFollowed ? (
                    <>
                      <BellRing className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Suivie</span>
                    </>
                  ) : (
                    <>
                      <Bell className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Suivre</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fermer le lecteur de série"
                  className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-[#CBD5E1] hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* 2. Corps 2 colonnes : Lecteur carré 1:1 + Liste des épisodes chapitrés */}
          <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_310px]">
            {/* Colonne gauche : Vidéo 1080×1080 + Contrôles épisode */}
            <div className="p-4 flex flex-col items-center gap-3 border-b md:border-b-0 md:border-r border-white/[0.08]">
              <div className="relative w-full max-w-[440px] aspect-square rounded-[20px] overflow-hidden bg-[#07090E] border border-[#E5B857]/35 shadow-xl">
                {videoSrc ? (
                  <video
                    ref={videoRef}
                    key={activeEpisode.id}
                    src={videoSrc}
                    autoPlay
                    playsInline
                    muted={isMuted}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onEnded={handleVideoEnded}
                    className="w-full h-full object-cover"
                  >
                    <track kind="captions" label="Épisode Réact" />
                  </video>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-2 bg-gradient-to-b from-[#15120B] to-[#080A0F]">
                    <FeedAvatar initials={activeEpisode.authorAvatar} size="md" />
                    <p className="text-sm font-bold text-white">
                      {activeEpisode.series?.episodeTitle ||
                        `Épisode ${activeEpisode.series?.episodeNumber ?? episodeIdx + 1}`}
                    </p>
                    <p className="text-xs text-[#A3A9BA] max-w-xs">
                      <CensoredSafeText text={activeEpisode.caption} />
                    </p>
                  </div>
                )}

                {/* Overlay compte à rebours Auto-Next vers l'épisode suivant */}
                {nextCountdownSec !== null && hasNext && (
                  <div
                    data-testid="series-autonext-overlay"
                    className="absolute inset-0 z-30 bg-black/78 backdrop-blur-sm flex flex-col items-center justify-center p-5 text-center gap-3"
                  >
                    <span className="px-2.5 py-1 rounded-full bg-[#E5B857]/20 border border-[#E5B857]/50 text-[#F5DA8D] text-[11px] font-extrabold">
                      Épisode suivant dans {nextCountdownSec} s…
                    </span>
                    <p className="text-sm font-extrabold text-white">
                      Ép. {series.episodes[episodeIdx + 1]?.series?.episodeNumber ?? episodeIdx + 2}
                      {series.episodes[episodeIdx + 1]?.series?.episodeTitle
                        ? ` — ${series.episodes[episodeIdx + 1].series?.episodeTitle}`
                        : ''}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={clearAutoNextTimer}
                        className="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        onClick={() => goToEpisode(episodeIdx + 1)}
                        className="px-4 py-2 rounded-full bg-[#E5B857] hover:brightness-110 text-[#090A0E] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                        <span>Lire maintenant</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Contrôles tactiles bas de la vidéo */}
                {videoSrc && (
                  <div className="absolute bottom-2.5 inset-x-2.5 z-20 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={togglePlayPause}
                        aria-label={isPlaying ? 'Mettre en pause' : 'Lire l’épisode'}
                        className="w-9 h-9 rounded-full bg-black/70 backdrop-blur-md border border-white/20 text-white flex items-center justify-center cursor-pointer"
                      >
                        {isPlaying ? (
                          <Pause className="w-4 h-4 fill-current" />
                        ) : (
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsMuted((m) => !m)}
                        aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
                        className="w-9 h-9 rounded-full bg-black/70 backdrop-blur-md border border-white/20 text-white flex items-center justify-center cursor-pointer"
                      >
                        {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                    </div>

                    <span className="px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-[11px] font-mono font-bold text-[#F5DA8D]">
                      0:{String(activeEpisode.videoDurationSec || 30).padStart(2, '0')}
                    </span>
                  </div>
                )}
              </div>

              {/* Navigation Précédent / Suivant + Actions épisode */}
              <div className="w-full max-w-[440px] space-y-2.5">
                {activeEpisode.series?.episodeTitle && (
                  <p className="text-sm font-extrabold text-[#F5DA8D]">
                    Ép. {activeEpisode.series.episodeNumber} · {activeEpisode.series.episodeTitle}
                  </p>
                )}
                {activeEpisode.caption && (
                  <p className="text-xs text-[#D4D8E3] leading-relaxed">
                    <CensoredSafeText
                      text={activeEpisode.caption}
                      approvedByAdmin={Boolean(activeEpisode.censorApprovedByAdmin)}
                    />
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!hasPrev}
                      onClick={() => goToEpisode(episodeIdx - 1)}
                      aria-label="Épisode précédent"
                      className="min-h-[40px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-35 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Préc.</span>
                    </button>
                    <button
                      type="button"
                      data-testid="series-viewer-next-btn"
                      disabled={!hasNext}
                      onClick={() => goToEpisode(episodeIdx + 1)}
                      aria-label="Épisode suivant"
                      className="min-h-[40px] px-3 rounded-xl bg-[#E5B857]/20 hover:bg-[#E5B857]/30 border border-[#E5B857]/45 text-[#F5DA8D] disabled:opacity-35 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Suiv.</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleLikeEpisode(activeEpisode.id)}
                      aria-pressed={isLiked}
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                        isLiked
                          ? 'bg-[#DE1B34]/20 border-[#DE1B34] text-rose-300'
                          : 'bg-white/[0.05] border-white/10 text-[#CBD5E1] hover:text-white'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                      <span className="tabular-nums">{activeEpisode.likedByUserIds.length}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenComments(activeEpisode.id)}
                      className="min-h-[40px] px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-bold text-[#CBD5E1] hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span className="tabular-nums">{activeEpisode.comments.length}</span>
                    </button>

                    {activeEpisode.authorId !== currentUserId && (
                      <button
                        type="button"
                        onClick={() => onReportEpisode(activeEpisode)}
                        aria-label="Signaler cet épisode"
                        className="min-h-[40px] w-10 rounded-xl bg-white/[0.05] hover:bg-rose-500/20 border border-white/10 text-[#94A3B8] hover:text-rose-300 flex items-center justify-center cursor-pointer"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Colonne droite : Liste chapitrée de tous les épisodes + Auto-Next toggle + "+ Ép. suivant" */}
            <div className="p-4 bg-[#080A10] flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#F5DA8D]">
                  Épisodes ({series.totalPublished}
                  {series.plannedTotal ? ` / ${series.plannedTotal}` : ''})
                </span>
                <button
                  type="button"
                  onClick={() => setAutoAdvanceEnabled((v) => !v)}
                  aria-pressed={autoAdvanceEnabled}
                  className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border cursor-pointer ${
                    autoAdvanceEnabled
                      ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300'
                      : 'bg-white/[0.05] border-white/10 text-[#94A3B8]'
                  }`}
                >
                  Enchaîner : {autoAdvanceEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="space-y-2 flex-1 overflow-y-auto pr-0.5">
                {series.episodes.map((ep, idx) => {
                  const isCurrent = idx === episodeIdx;
                  const isWatched = watchedSet.has(ep.id);
                  const epNum = ep.series?.episodeNumber ?? idx + 1;
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      data-testid={`series-episode-row-${epNum}`}
                      onClick={() => goToEpisode(idx)}
                      className={`w-full text-left p-2.5 rounded-xl border transition flex items-start gap-2.5 cursor-pointer ${
                        isCurrent
                          ? 'bg-[#E5B857]/15 border-[#E5B857]/60'
                          : 'bg-[#10131C] border-white/[0.07] hover:border-white/20'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg text-[11px] font-black flex items-center justify-center shrink-0 ${
                          isCurrent
                            ? 'bg-[#E5B857] text-[#090A0E]'
                            : isWatched
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                              : 'bg-white/[0.08] text-white'
                        }`}
                      >
                        {isWatched && !isCurrent ? <Check className="w-3.5 h-3.5" /> : epNum}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-bold text-white truncate">
                            {ep.series?.episodeTitle || `Épisode ${epNum}`}
                          </span>
                          <span className="text-[10px] font-mono text-[#94A3B8] shrink-0">
                            0:{String(ep.videoDurationSec || 30).padStart(2, '0')}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#8E95A8] line-clamp-1 mt-0.5">
                          {ep.caption || `Réact 30s — Épisode ${epNum}`}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {isAuthor && onRecordNextEpisode && (
                <button
                  type="button"
                  data-testid="series-viewer-add-next-episode-btn"
                  onClick={() => {
                    onClose();
                    onRecordNextEpisode('DROP_MUSIC_30S', series.target, {
                      seriesId: series.seriesId,
                      seriesTitle: series.seriesTitle,
                      nextEpisodeNumber: series.nextEpisodeNumber,
                      plannedTotalEpisodes: series.plannedTotal,
                    });
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[linear-gradient(180deg,#F5DA8D_0%,#D9A546_55%,#B8842A_100%)] hover:brightness-105 text-[#090A0E] text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-lg"
                >
                  <PlusCircle className="w-4 h-4 shrink-0" />
                  <span>Tourner l’épisode {series.nextEpisodeNumber}</span>
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </AccessibleModal>
  );
};
