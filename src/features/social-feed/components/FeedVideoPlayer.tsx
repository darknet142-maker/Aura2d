import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Mic, Minimize2, Play, Video, Volume2, VolumeX } from 'lucide-react';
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
}

/**
 * Lecteur vidéo réact 30 s DROP (style carte luxe or/obsidienne) :
 * - Chargement différé à l'approche du viewport + pause automatique hors écran
 * - Pastille durée haut-droite, bouton Play central cerclé or, logo officiel DROP bas-gauche, son & plein écran bas-droite
 */
export const FeedVideoPlayer: React.FC<FeedVideoPlayerProps> = ({
  videoIdbKey,
  durationSec,
  captureMode,
  title,
  onBeforePlay,
}) => {
  const { ref, inView } = useInView<HTMLDivElement>({ rootMargin: '400px' });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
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
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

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

  const isVoice = captureMode === 'VOICE_OPINION_NO_MUSIC';
  const formattedDuration = formatTime(Math.max(1, Math.round(durationSec || 30)));

  return (
    <div
      ref={(node) => {
        ref.current = node;
        containerRef.current = node;
      }}
      className="relative aspect-[4/3] sm:aspect-[16/10] max-h-[380px] w-full rounded-[20px] overflow-hidden bg-[#06070C] border border-[#E5B857]/45"
    >
      {src ? (
        <video
          ref={videoRef}
          src={src}
          loop
          playsInline
          muted={isMuted}
          preload="metadata"
          aria-label={`Avis vidéo : ${title}`}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onClick={toggle}
          className="absolute inset-0 w-full h-full object-cover cursor-pointer"
        >
          <track kind="captions" srcLang="fr" label="Français" />
        </video>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-xs text-[#8E95A8] px-4 text-center">
          {loadFailed ? 'Vidéo momentanément indisponible' : 'Chargement de la vidéo...'}
        </div>
      )}

      {/* Voile léger bas/haut pour garantir le contraste des badges */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/30"
      />

      {/* Pastille durée haut-droite (style caméra + 0:30) */}
      <div className="absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/70 backdrop-blur-md border border-white/15 px-2.5 py-1 text-[11px] font-bold text-white tabular-nums">
        {isVoice ? (
          <Mic className="w-3 h-3 text-[#F2C45A]" strokeWidth={2} aria-hidden="true" />
        ) : (
          <Video className="w-3 h-3 text-white" strokeWidth={2} aria-hidden="true" />
        )}
        <span>{formattedDuration}</span>
      </div>

      {/* Médaillon Play central cerclé d'or quand la vidéo est en pause */}
      {src && !isPlaying && (
        <button
          type="button"
          onClick={toggle}
          aria-label={`Lire la vidéo : ${title}`}
          className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-black/45 backdrop-blur-sm border border-[#F2C45A]/80 text-[#F5C968] hover:bg-black/60 flex items-center justify-center transition active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2C45A]"
        >
          <Play className="w-6 h-6 fill-current ml-0.5" strokeWidth={1.6} aria-hidden="true" />
        </button>
      )}

      {/* Badge officiel DROP bas-gauche (logo officiel réutilisé, jamais redessiné) */}
      <div className="absolute left-2.5 bottom-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/75 backdrop-blur-md border border-[#E5B857]/60 px-2.5 py-1">
        <DropOfficialLogo className="h-[13px] w-auto max-w-[68px]" />
      </div>

      {/* Contrôles bas-droite : Son + Plein écran */}
      {src && (
        <div className="absolute right-2.5 bottom-2.5 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsMuted((m) => !m)}
            aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
            className="w-9 h-9 rounded-full bg-black/70 backdrop-blur-md border border-white/15 hover:border-[#E5B857]/60 text-white flex items-center justify-center transition cursor-pointer"
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Quitter le plein écran' : 'Afficher en plein écran'}
            className="w-9 h-9 rounded-full bg-black/70 backdrop-blur-md border border-white/15 hover:border-[#E5B857]/60 text-white flex items-center justify-center transition cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <Maximize2 className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
            )}
          </button>
        </div>
      )}
    </div>
  );
};
