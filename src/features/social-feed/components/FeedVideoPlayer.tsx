import React, { useEffect, useRef, useState } from 'react';
import {
  Flag,
  Maximize2,
  Mic,
  Minimize2,
  Pause,
  Play,
  Repeat,
  Settings,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DropOfficialLogo } from '../../../components/CoverArtwork';
import { formatTime } from '../../../components/player/playerEngineHelpers';
import { getCachedSocialVideoBlob, loadSocialVideoBlob } from '../services/status-video-storage.service';
import type { StudioAudioCaptureMode } from '../types/social-feed.types';
import { useInView } from '../hooks/useInView';

export interface FeedVideoPlayerProps {
  videoIdbKey: string;
  durationSec: number;
  captureMode?: StudioAudioCaptureMode;
  title: string;
  /** Appelé juste avant la lecture pour couper le lecteur principal et l'extrait en cours. */
  onBeforePlay: () => void;
  /** Déclenche le signalement direct depuis les réglages de la vidéo. */
  onReportVideo?: () => void;
  /** Si true, ne boucle pas automatiquement afin de permettre l'enchaînement vers l'épisode ou la réponse suivante. */
  autoAdvanceNext?: boolean;
  /** Appelé en fin de lecture lorsqu'un enchaînement multi-clips est actif. */
  onEnded?: () => void;
}

const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5] as const;

/**
 * Lecteur vidéo carré 1:1 (1080×1080) DROP — 100 % identique au format d'enregistrement :
 * - Zéro recadrage entre la capture et le rendu sur le Fil
 * - Barre de progression interactive (scrubber) + minuteur live
 * - Bouton Réglages Vidéo (vitesse 0.75×–1.5×, boucle ON/OFF, info 1080×1080, signalement direct)
 * - Contrôles Son & Plein écran + badge officiel DROP
 */
export const FeedVideoPlayer: React.FC<FeedVideoPlayerProps> = ({
  videoIdbKey,
  durationSec,
  captureMode,
  title,
  onBeforePlay,
  onReportVideo,
  autoAdvanceNext = false,
  onEnded,
}) => {
  const { ref, inView } = useInView<HTMLDivElement>({ rootMargin: '400px' });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const settingsRef = useRef<HTMLDivElement | null>(null);

  const [src, setSrc] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isLooping, setIsLooping] = useState(!autoAdvanceNext);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [realDurationSec, setRealDurationSec] = useState<number>(Math.max(1, durationSec || 30));
  const [loadFailed, setLoadFailed] = useState(false);
  const hasRequestedRef = useRef(false);

  useEffect(() => {
    if (!inView || hasRequestedRef.current) return;
    hasRequestedRef.current = true;
    let cancelled = false;
    let objectUrl: string | null = null;
    const cached = getCachedSocialVideoBlob(videoIdbKey);
    const resolveBlob = cached ? Promise.resolve(cached) : loadSocialVideoBlob(videoIdbKey);
    void resolveBlob.then((blob) => {
      if (cancelled) return;
      if (!blob) {
        setLoadFailed(true);
        return;
      }
      objectUrl = URL.createObjectURL(blob);
      setSrc(objectUrl);
    });
    return () => {
      cancelled = true;
      hasRequestedRef.current = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [inView, videoIdbKey]);

  useEffect(() => {
    const el = videoRef.current;
    if (!inView && el && !el.paused) el.pause();
  }, [inView]);

  useEffect(() => {
    const el = videoRef.current;
    if (el) {
      el.playbackRate = playbackRate;
    }
  }, [playbackRate, src]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [settingsOpen]);

  const toggle = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      onBeforePlay();
      void el.play().catch(() => setIsPlaying(false));
    } else {
      el.pause();
    }
  };

  const toggleFullscreen = () => {
    const target = containerRef.current || videoRef.current;
    if (!target) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    } else if (typeof target.requestFullscreen === 'function') {
      void target.requestFullscreen().catch(() => {});
    }
  };

  const seekToRatio = (ratio01: number) => {
    const el = videoRef.current;
    const dur = Math.max(1, realDurationSec);
    const clamped = Math.max(0, Math.min(1, ratio01)) * dur;
    if (el && Number.isFinite(clamped)) {
      el.currentTime = clamped;
    }
    setCurrentTimeSec(clamped);
  };

  const isVoice = captureMode === 'VOICE_OPINION_NO_MUSIC';
  const progressPct = Math.min(100, Math.max(0, (currentTimeSec / Math.max(1, realDurationSec)) * 100));

  return (
    <div
      ref={(node) => {
        ref.current = node;
        containerRef.current = node;
      }}
      data-testid="feed-square-video-player"
      data-dark-surface="true"
      className="relative aspect-square w-full max-w-[460px] mx-auto rounded-[20px] overflow-hidden bg-[#0D0820] border border-[#681BFF]/40 shadow-md"
    >
      {src ? (
        <video
          ref={videoRef}
          src={src}
          loop={isLooping && !autoAdvanceNext}
          playsInline
          muted={isMuted}
          preload="metadata"
          aria-label={`Avis vidéo carré 1080×1080 : ${title}`}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setRealDurationSec(d);
          }}
          onTimeUpdate={(e) => {
            setCurrentTimeSec(e.currentTarget.currentTime || 0);
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            setIsPlaying(false);
            if (autoAdvanceNext && onEnded) onEnded();
          }}
          onClick={toggle}
          className="absolute inset-0 w-full h-full object-cover cursor-pointer"
        >
          <track kind="captions" srcLang="fr" label="Français" />
        </video>
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-[#5E6582] px-4 text-center">
          <span>
            {loadFailed ? 'Vidéo momentanément indisponible' : 'Chargement de la vidéo 1080×1080...'}
          </span>
          <span className="text-[10px] font-mono text-[#B45309]/80">Format carré 1:1</span>
        </div>
      )}

      {/* Voile léger bas/haut pour la lisibilité */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/35"
      />

      {/* Pastille haut-gauche : Format 1080×1080 vérifié */}
      <div className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-black/70 backdrop-blur-md border border-white/25 px-2.5 py-0.5 text-[10px] font-mono font-bold text-[#FFE09E]">
        <span>1080×1080</span>
      </div>

      {/* Pastille durée haut-droite */}
      <div className="absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/70 backdrop-blur-md border border-white/25 px-2.5 py-1 text-[11px] font-bold text-white tabular-nums">
        {isVoice ? (
          <Mic className="w-3 h-3 text-[#FFE09E]" strokeWidth={2} aria-hidden="true" />
        ) : (
          <Video className="w-3 h-3 text-white" strokeWidth={2} aria-hidden="true" />
        )}
        <span>{formatTime(isPlaying ? currentTimeSec : realDurationSec)}</span>
      </div>

      {/* Médaillon Play central cerclé d'or quand la vidéo est en pause */}
      {src && !isPlaying && (
        <button
          type="button"
          onClick={toggle}
          aria-label={`Lire la vidéo : ${title}`}
          className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-black/45 backdrop-blur-sm border border-[#F2C45A]/85 text-[#F5C968] hover:bg-black/65 flex items-center justify-center transition active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2C45A]"
        >
          <Play className="w-6 h-6 fill-current ml-0.5" strokeWidth={1.6} aria-hidden="true" />
        </button>
      )}

      {/* Menu Réglages Vidéo + Signalement direct */}
      {settingsOpen && (
        <div
          ref={settingsRef}
          role="dialog"
          aria-label="Réglages vidéo"
          className="absolute right-2.5 bottom-14 z-30 w-56 rounded-2xl bg-white/95 backdrop-blur-xl border border-[#E5B857]/35 p-3 shadow-2xl space-y-2.5 text-xs"
        >
          <div className="flex items-center justify-between pb-1.5 border-b border-[#E6DFFF]">
            <span className="font-extrabold text-[#120A2E]">Réglages vidéo</span>
            <span className="text-[10px] font-mono text-[#B45309]">1:1 • 1080p</span>
          </div>

          <div className="space-y-1">
            <span className="text-[10.5px] text-[#5E6582] font-semibold block">Vitesse</span>
            <div className="grid grid-cols-4 gap-1">
              {PLAYBACK_RATES.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setPlaybackRate(rate)}
                  className={`py-1 rounded-lg text-[11px] font-mono font-bold transition cursor-pointer ${
                    playbackRate === rate
                      ? 'bg-[#F2C45A] text-[#141008]'
                      : 'bg-[#F2EEFF] text-[#5E6582] hover:bg-[#EAE2FF]'
                  }`}
                >
                  {rate}×
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsLooping((v) => !v)}
            className="w-full px-2.5 py-2 rounded-xl bg-[#F7F4FF] hover:bg-[#EAE2FF] flex items-center justify-between text-[#4C22B8] cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Repeat className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
              <span>Boucle auto</span>
            </span>
            <span className={`text-[10.5px] font-bold ${isLooping ? 'text-[#0D9488]' : 'text-[#7D8498]'}`}>
              {isLooping ? 'ON' : 'OFF'}
            </span>
          </button>

          {onReportVideo && (
            <button
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                onReportVideo();
              }}
              className="w-full px-2.5 py-2 rounded-xl bg-[#FFF0F5] hover:bg-[#FFE0EB] border border-[#FF4775]/35 text-[#BE123C] font-bold flex items-center gap-2 cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Signaler cette vidéo</span>
            </button>
          )}
        </div>
      )}

      {/* Zone inférieure : Barre de contrôles + Scrubber interactif */}
      <div className="absolute inset-x-2.5 bottom-2.5 z-20 space-y-2">
        <div className="flex items-center justify-between gap-2">
          {/* Logo officiel DROP bas-gauche */}
          <div
            data-dark-surface="true"
            className="inline-flex items-center gap-1.5 rounded-full bg-black/75 backdrop-blur-md border border-[#E5B857]/60 px-2.5 py-1"
          >
            <DropOfficialLogo className="h-[13px] w-auto max-w-[68px]" />
          </div>

          {/* Boutons : Play/Pause mini + Son + Réglages vidéo + Plein écran */}
          <div className="flex items-center gap-1.5">
            {src && (
              <button
                type="button"
                onClick={toggle}
                aria-label={isPlaying ? 'Mettre en pause la vidéo' : 'Lire la vidéo'}
                className="w-8 h-8 rounded-full bg-black/70 backdrop-blur-md border border-[#DBD2FA] hover:border-[#E5B857]/60 text-white flex items-center justify-center transition cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" aria-hidden="true" />
                )}
              </button>
            )}
            {src && (
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
                className="w-8 h-8 rounded-full bg-black/70 backdrop-blur-md border border-[#DBD2FA] hover:border-[#E5B857]/60 text-white flex items-center justify-center transition cursor-pointer"
              >
                {isMuted ? (
                  <VolumeX className="w-3.5 h-3.5" strokeWidth={1.8} aria-hidden="true" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" strokeWidth={1.8} aria-hidden="true" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setSettingsOpen((o) => !o)}
              aria-label="Configurer la lecture ou signaler la vidéo"
              aria-expanded={settingsOpen}
              className={`w-8 h-8 rounded-full backdrop-blur-md border flex items-center justify-center transition cursor-pointer ${
                settingsOpen
                  ? 'bg-[#F2C45A] border-[#FFE8A3] text-[#141008]'
                  : 'bg-black/70 border-[#DBD2FA] hover:border-[#E5B857]/60 text-white'
              }`}
            >
              <Settings className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
            </button>
            {src && (
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Quitter le plein écran' : 'Afficher en plein écran'}
                className="w-8 h-8 rounded-full bg-black/70 backdrop-blur-md border border-[#DBD2FA] hover:border-[#E5B857]/60 text-white flex items-center justify-center transition cursor-pointer"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.8} aria-hidden="true" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.8} aria-hidden="true" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Barre de progression vidéo interactive (scrubber 1080×1080) */}
        {src && (
          <div
            role="slider"
            tabIndex={0}
            aria-label="Progression de la vidéo"
            aria-valuemin={0}
            aria-valuemax={Math.round(realDurationSec)}
            aria-valuenow={Math.round(currentTimeSec)}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              seekToRatio((e.clientX - rect.left) / Math.max(1, rect.width));
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                seekToRatio((currentTimeSec + 3) / Math.max(1, realDurationSec));
              }
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                seekToRatio((currentTimeSec - 3) / Math.max(1, realDurationSec));
              }
            }}
            className="w-full h-2 rounded-full bg-[#DCE0F2] overflow-hidden cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C45A]"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#D99B2E] via-[#F2C45A] to-[#FFE8A3]"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
