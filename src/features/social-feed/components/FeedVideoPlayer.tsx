import React, { useEffect, useRef, useState } from 'react';
import { Mic, Music2, Play, Volume2, VolumeX } from 'lucide-react';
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
 * Vidéo d'avis 30 s : le fichier n'est chargé que lorsque la carte approche de l'écran
 * et la lecture se met en pause dès que la carte quitte la zone visible.
 */
export const FeedVideoPlayer: React.FC<FeedVideoPlayerProps> = ({
  videoIdbKey, durationSec, captureMode, title, onBeforePlay,
}) => {
  const { ref, inView } = useInView<HTMLDivElement>({ rootMargin: '400px' });
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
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
      if (!blob) { setLoadFailed(true); return; }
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

  const isVoice = captureMode === 'VOICE_OPINION_NO_MUSIC';

  return (
    <div ref={ref} className="relative aspect-[9/16] w-full max-w-[250px] rounded-xl overflow-hidden bg-[#06080C] border border-white/[0.06]">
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
        <div className="absolute inset-0 flex items-center justify-center text-xs text-[#6B7285] px-4 text-center">
          {loadFailed ? 'Vidéo momentanément indisponible' : 'Chargement de la vidéo'}
        </div>
      )}

      {src && !isPlaying && (
        <button
          type="button"
          onClick={toggle}
          aria-label={`Lire la vidéo : ${title}`}
          className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-[#F4F5F7] text-[#0B0D12] flex items-center justify-center transition-transform duration-150 active:scale-95 cursor-pointer"
        >
          <Play className="w-5 h-5 fill-current ml-0.5" strokeWidth={1.5} />
        </button>
      )}

      <div className="absolute left-2 bottom-2 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-[11px] text-[#F4F5F7]">
        {isVoice ? <Mic className="w-3 h-3" strokeWidth={1.5} /> : <Music2 className="w-3 h-3" strokeWidth={1.5} />}
        <span className="tabular-nums">{isVoice ? 'Avis micro' : 'Vidéo sur la musique'} · {durationSec} s</span>
      </div>

      {src && (
        <button
          type="button"
          onClick={() => setIsMuted((m) => !m)}
          aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
          className="absolute right-2 bottom-2 w-9 h-9 rounded-full bg-black/65 text-[#F4F5F7] flex items-center justify-center cursor-pointer"
        >
          {isMuted ? <VolumeX className="w-4 h-4" strokeWidth={1.5} /> : <Volume2 className="w-4 h-4" strokeWidth={1.5} />}
        </button>
      )}
    </div>
  );
};
