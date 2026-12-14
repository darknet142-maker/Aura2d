import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Pause, Play } from 'lucide-react';
import { globalAudioCoordinator } from '../../services/globalAudioCoordinator';

export interface VoiceNotePlayerProps {
  src: string;
  durationSec?: number;
  waveformPeaks?: number[];
  compact?: boolean;
  label?: string;
}

const PLAYBACK_RATES = [1, 1.5, 2] as const;

function formatVoiceTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function buildFallbackPeaks(seedSource: string, barCount = 26): number[] {
  let hash = 2166136261;
  for (let i = 0; i < Math.min(seedSource.length, 160); i += 1) {
    hash ^= seedSource.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < barCount; i += 1) {
    hash ^= (hash << 13) | 0;
    hash ^= hash >>> 17;
    hash ^= (hash << 5) | 0;
    const raw = (Math.abs(hash) % 100) / 100;
    // Enveloppe naturelle plus ample au centre
    const env = 0.45 + 0.55 * Math.sin(((i + 1) / (barCount + 1)) * Math.PI);
    bars.push(Math.max(0.18, Math.min(1, Number((raw * 0.65 + env * 0.45).toFixed(2)))));
  }
  return bars;
}

/**
 * Lecteur de note vocale DROP (or champagne / obsidienne) :
 * - Exclusivité audio globale (met en pause la musique principale ou une autre note vocale)
 * - Barre d'onde interactive (clic pour avancer/reculer)
 * - Vitesse 1x / 1.5x / 2x
 * - Zéro téléchargement exposé
 */
export const VoiceNotePlayer: React.FC<VoiceNotePlayerProps> = ({
  src,
  durationSec,
  waveformPeaks,
  compact = false,
  label = 'Note vocale',
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const instanceIdRef = useRef<string>(
    `voice-${Math.random().toString(36).slice(2, 9)}`
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [resolvedDuration, setResolvedDuration] = useState<number>(
    durationSec && durationSec > 0 ? durationSec : 0
  );
  const [rateIndex, setRateIndex] = useState(0);
  const [hasError, setHasError] = useState(false);

  const peaks = useMemo(() => {
    if (Array.isArray(waveformPeaks) && waveformPeaks.length >= 8) {
      return waveformPeaks
        .slice(0, 32)
        .map((n) => Math.max(0.15, Math.min(1, Number.isFinite(n) ? n : 0.4)));
    }
    return buildFallbackPeaks(src, compact ? 20 : 26);
  }, [waveformPeaks, src, compact]);

  useEffect(() => {
    const unregister = globalAudioCoordinator.register('VOICE_NOTE_PLAYER', () => {
      const el = audioRef.current;
      if (el && !el.paused) {
        el.pause();
      }
      setIsPlaying(false);
    });
    return () => {
      unregister();
      const el = audioRef.current;
      if (el) {
        el.pause();
      }
    };
  }, []);

  useEffect(() => {
    if (durationSec && durationSec > 0 && resolvedDuration === 0) {
      setResolvedDuration(durationSec);
    }
  }, [durationSec, resolvedDuration]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el || hasError) return;

    if (!el.paused) {
      el.pause();
      setIsPlaying(false);
      globalAudioCoordinator.release('VOICE_NOTE_PLAYER', instanceIdRef.current);
      return;
    }

    const token = globalAudioCoordinator.claim('VOICE_NOTE_PLAYER', instanceIdRef.current);
    el.playbackRate = PLAYBACK_RATES[rateIndex];
    try {
      if (el.readyState === 0) {
        el.load();
      }
      await el.play();
      if (!globalAudioCoordinator.isGenerationActive(token)) {
        el.pause();
        setIsPlaying(false);
        return;
      }
      setHasError(false);
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  };

  const handleCycleRate = () => {
    const nextIdx = (rateIndex + 1) % PLAYBACK_RATES.length;
    setRateIndex(nextIdx);
    if (audioRef.current) {
      audioRef.current.playbackRate = PLAYBACK_RATES[nextIdx];
    }
  };

  const handleSeek = (ratio01: number) => {
    const el = audioRef.current;
    const total =
      el && Number.isFinite(el.duration) && el.duration > 0 ? el.duration : resolvedDuration;
    if (!el || !total) return;
    const clamped = Math.max(0, Math.min(1, ratio01));
    el.currentTime = clamped * total;
    setCurrentTime(clamped * total);
  };

  const progressRatio =
    resolvedDuration > 0 ? Math.max(0, Math.min(1, currentTime / resolvedDuration)) : 0;

  return (
    <div
      data-testid="voice-note-player"
      className={`rounded-2xl border border-[#E5B857]/25 bg-gradient-to-r from-[#14120D] via-[#10131C] to-[#0D1018] ${
        compact ? 'px-2.5 py-2' : 'px-3 py-2.5'
      } flex items-center gap-2.5 max-w-full`}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="auto"
        controlsList="nodownload"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setResolvedDuration(d);
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime || 0);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
          globalAudioCoordinator.release('VOICE_NOTE_PLAYER', instanceIdRef.current);
        }}
        onError={() => {
          setIsPlaying(false);
          setHasError(true);
        }}
      >
        <track kind="captions" label="Note vocale" />
      </audio>

      <button
        type="button"
        onClick={() => void togglePlay()}
        disabled={hasError}
        aria-label={isPlaying ? `Mettre en pause : ${label}` : `Écouter : ${label}`}
        className="w-9 h-9 rounded-full shrink-0 bg-gradient-to-b from-[#E8C073] via-[#D2A151] to-[#A9782F] text-[#09090B] flex items-center justify-center hover:brightness-110 active:scale-95 transition cursor-pointer disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#F2C45A]"
      >
        {isPlaying ? (
          <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
        ) : (
          <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
        )}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <div
          role="slider"
          tabIndex={0}
          aria-label={`Progression de ${label}`}
          aria-valuemin={0}
          aria-valuemax={Math.round(resolvedDuration || 0)}
          aria-valuenow={Math.round(currentTime)}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            if (rect.width > 0) handleSeek((e.clientX - rect.left) / rect.width);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') handleSeek(progressRatio + 0.1);
            if (e.key === 'ArrowLeft') handleSeek(progressRatio - 0.1);
          }}
          className="h-6 flex items-center gap-[2px] cursor-pointer select-none"
        >
          {peaks.map((amp, i) => {
            const barRatio = (i + 0.5) / peaks.length;
            const active = barRatio <= progressRatio;
            return (
              <span
                key={i}
                style={{ height: `${Math.max(22, Math.round(amp * 100))}%` }}
                className={`flex-1 rounded-full transition-colors duration-100 ${
                  active ? 'bg-[#F2C45A]' : 'bg-white/25 hover:bg-white/40'
                }`}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 text-[10.5px] text-[#A3A9BA] tabular-nums">
          <span className="inline-flex items-center gap-1 text-[#E5B857] font-semibold">
            <Mic className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{hasError ? 'Audio indisponible' : label}</span>
          </span>
          <span>
            {formatVoiceTime(isPlaying || currentTime > 0 ? currentTime : resolvedDuration)}
            {resolvedDuration > 0 && (isPlaying || currentTime > 0)
              ? ` / ${formatVoiceTime(resolvedDuration)}`
              : ''}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={handleCycleRate}
        aria-label={`Vitesse de lecture ${PLAYBACK_RATES[rateIndex]}x`}
        className="px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-[10.5px] font-bold text-[#F5E6C8] tabular-nums shrink-0 cursor-pointer"
      >
        {PLAYBACK_RATES[rateIndex]}x
      </button>
    </div>
  );
};
