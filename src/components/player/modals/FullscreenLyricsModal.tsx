import React, { useState, useRef, useEffect } from 'react';
import { X, Play, Pause, ChevronRight, Share2, ArrowUp } from 'lucide-react';
import { formatTime } from '../playerEngineHelpers';
import { usePlaybackClockStore } from '../../../features/player/stores/usePlaybackStores';
import type { LyricLine, PlayerTrackItem } from '../types';
import { CoverArtwork } from '../../CoverArtwork';

export interface FullscreenLyricsModalProps {
  isOpen: boolean; currentTrack: PlayerTrackItem; currentTime: number; isPlaying: boolean;
  activeLyricIdx: number; currentLyricist?: string; onClose: () => void;
  onTogglePlay: () => void; onSeek: (timeSec: number) => void;
  onOpenLyricistProfile?: (lyricist: string) => void; onShareExcerpt?: (quoteText: string) => void;
}

const FONT_SIZE_CLASSES = [
  'text-base sm:text-lg md:text-xl',
  'text-lg sm:text-2xl md:text-3xl',
  'text-xl sm:text-3xl md:text-4xl',
  'text-2xl sm:text-4xl md:text-5xl',
];

export const FullscreenLyricsModal: React.FC<FullscreenLyricsModalProps> = ({
  isOpen, currentTrack, currentTime, isPlaying, activeLyricIdx, currentLyricist,
  onClose, onTogglePlay, onSeek, onOpenLyricistProfile, onShareExcerpt,
}) => {
  const [fontSizeLevel, setFontSizeLevel] = useState<number>(1);
  const [blackOpacityPct, setBlackOpacityPct] = useState<number>(90);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const liveClockTime = usePlaybackClockStore((s) => s.currentTime);
  const clockVersion = usePlaybackClockStore((s) => s.clockVersion);
  const effectiveCurrentTime = clockVersion > 0 ? liveClockTime : currentTime;

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const trackLyrics: LyricLine[] = currentTrack.lyrics?.length ? currentTrack.lyrics : [];

  let effectiveActiveLyricIdx = activeLyricIdx;
  if (clockVersion > 0 && trackLyrics.length > 0) {
    effectiveActiveLyricIdx = 0;
    trackLyrics.forEach((line, idx) => {
      if (effectiveCurrentTime >= line.time) effectiveActiveLyricIdx = idx;
    });
  }

  const scrollToTop = () => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSeekToLine = (timeSec: number) => {
    onSeek(timeSec);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={`Paroles plein écran : ${currentTrack.title}`} className="fixed inset-0 z-[125] bg-[#F7F4FF] text-[#120A2E] flex flex-col overflow-hidden animate-fade-in">
      <div className="absolute inset-0 pointer-events-none opacity-25 filter blur-3xl scale-125 z-0">
        <CoverArtwork coverUrl={currentTrack.cover} artworkType={currentTrack.artworkType} title={currentTrack.title} artist={currentTrack.artist} />
      </div>
      <div className="absolute inset-0 pointer-events-none z-[1] transition-colors duration-150" style={{ backgroundColor: `rgba(8, 10, 15, ${blackOpacityPct / 100})` }} />

      <header className="relative z-20 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 border-b border-[#E6DFFF] bg-[#F7F4FF]/90 backdrop-blur-xl">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl overflow-hidden border border-[#DBD2FA] shrink-0 shadow-md">
            <CoverArtwork coverUrl={currentTrack.cover} artworkType={currentTrack.artworkType} title={currentTrack.title} artist={currentTrack.artist} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-[#120A2E] truncate">{currentTrack.title}</h2>
            <div className="flex items-center gap-2 text-xs text-[#5E6582] truncate">
              <span className="font-semibold">{currentTrack.artist}</span>
              {currentLyricist && (
                <button type="button" onClick={() => onOpenLyricistProfile?.(currentLyricist)} className="text-[#B45309] hover:underline flex items-center gap-0.5 cursor-pointer">
                  <span>• Plume : {currentLyricist}</span><ChevronRight className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button type="button" onClick={onTogglePlay} aria-label={isPlaying ? 'Pause' : 'Lecture'} className="w-11 h-11 rounded-full bg-[#681BFF] hover:bg-[#5510E0] text-white flex items-center justify-center transition cursor-pointer">
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>
          <span className="font-mono text-xs text-[#5E6582] tabular-nums hidden sm:inline">{formatTime(effectiveCurrentTime)} / {formatTime(currentTrack.duration)}</span>
          <button type="button" onClick={onClose} aria-label="Fermer les paroles plein écran" className="w-11 h-11 rounded-full bg-[#F2EEFF] hover:bg-[#EAE2FF] text-[#120A2E] flex items-center justify-center transition cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Barre de personnalisation : lecture 100% manuelle, taille de texte et opacité sombre */}
      <div className="relative z-20 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2.5 border-b border-[#E6DFFF] bg-[#F7F4FF]/80 backdrop-blur-md text-xs">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#E9FBF7] border border-[#0D9488]/30 text-[10px] font-mono font-bold text-[#0F766E]">
            Défilement 100% Manuel
          </span>
          <div className="inline-flex items-center rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] p-0.5">
            <button type="button" disabled={fontSizeLevel <= 0} onClick={() => setFontSizeLevel((l) => Math.max(0, l - 1))} className="px-2 py-0.5 rounded-lg text-xs font-bold text-[#120A2E] hover:bg-[#EAE2FF] disabled:opacity-30 cursor-pointer" title="Réduire la police">A-</button>
            <span className="px-1.5 text-[10px] font-mono font-bold text-[#B45309]">{fontSizeLevel + 1}/4</span>
            <button type="button" disabled={fontSizeLevel >= 3} onClick={() => setFontSizeLevel((l) => Math.min(3, l + 1))} className="px-2 py-0.5 rounded-lg text-xs font-bold text-[#120A2E] hover:bg-[#EAE2FF] disabled:opacity-30 cursor-pointer" title="Agrandir la police">A+</button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[#5E6582] text-[11px] font-semibold">Fond noir :</span>
          <div className="inline-flex items-center gap-1 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] p-0.5">
            {[60, 80, 95, 100].map((pct) => (
              <button key={pct} type="button" onClick={() => setBlackOpacityPct(pct)} className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold transition cursor-pointer ${blackOpacityPct === pct ? 'bg-[#681BFF] text-white shadow-sm' : 'text-[#5E6582] hover:text-[#120A2E]'}`}>
                {pct}%
              </button>
            ))}
          </div>
          <button type="button" onClick={scrollToTop} title="Remonter en haut" aria-label="Remonter en haut de page" className="p-1 rounded-lg bg-[#F7F4FF] hover:bg-[#EAE2FF] text-[#5E6582] hover:text-[#120A2E] transition cursor-pointer">
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Conteneur de paroles à défilement 100% libre et manuel (sans saut brusque au scroll) */}
      <div ref={scrollContainerRef} className="relative z-10 flex-1 overflow-y-auto px-4 sm:px-8 md:px-16 pt-8 pb-36 space-y-4 sm:space-y-6 overscroll-contain">
        <div className="max-w-2xl mx-auto space-y-3 sm:space-y-4">
          {trackLyrics.length === 0 ? (
            <div className="rounded-2xl bg-white/90 border border-[#E6DFFF] p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-[#3F445C]">
                Paroles non encore publiées pour « {currentTrack.title} »
              </p>
              <p className="text-xs text-[#5E6582]">
                Les paroles synchronisées apparaîtront ici dès leur ajout par l’artiste ou l’équipe éditoriale DROP.
              </p>
            </div>
          ) : trackLyrics.map((line, idx) => {
            const isActive = idx === effectiveActiveLyricIdx;
            const isPast = idx < effectiveActiveLyricIdx;
            const cleanText = line.text.replace(/^🔥\s*/, '');
            return (
              <div
                key={idx}
                className={`group flex items-start justify-between gap-3 p-3.5 sm:p-4 rounded-2xl transition-colors duration-150 ${
                  isActive
                    ? 'bg-[#F2EEFF] border border-[#F59E0B]/55 shadow-[0_8px_24px_rgba(8,5,27,0.22)]'
                    : isPast
                      ? 'opacity-65 hover:opacity-95 hover:bg-white/10'
                      : 'opacity-85 hover:opacity-100 hover:bg-white/10'
                }`}
              >
                <p
                  className={`${FONT_SIZE_CLASSES[fontSizeLevel]} font-extrabold leading-snug tracking-tight transition-all select-text ${
                    isActive ? 'text-[#120A2E]' : 'text-white'
                  }`}
                >
                  {cleanText}
                </p>
                <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                  <button
                    type="button" onClick={() => handleSeekToLine(line.time)} title={`Écouter à partir de ${formatTime(line.time)}`}
                    className="opacity-40 group-hover:opacity-100 px-2 py-1 rounded-lg bg-[#F2EEFF] hover:bg-amber-400 hover:text-[#080A0F] text-[#120A2E] text-[10px] font-mono font-bold flex items-center gap-1 transition cursor-pointer"
                  >
                    <Play className="w-2.5 h-2.5 fill-current" />
                    <span>{formatTime(line.time)}</span>
                  </button>
                  {onShareExcerpt && (
                    <button type="button" onClick={() => onShareExcerpt(cleanText)} title="Citer cette punchline" aria-label={`Partager : ${cleanText}`} className="min-w-[36px] min-h-[36px] opacity-80 sm:opacity-60 sm:group-hover:opacity-100 p-2 rounded-lg bg-[#F2EEFF] hover:bg-amber-400 hover:text-[#080A0F] text-[#120A2E] flex items-center justify-center transition cursor-pointer">
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
