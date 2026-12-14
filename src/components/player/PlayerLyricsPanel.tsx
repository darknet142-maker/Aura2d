import React from 'react';
import { X, ChevronRight, Share2 } from 'lucide-react';
import { usePlaybackClockStore } from '../../features/player/stores/usePlaybackStores';
import { LyricLine, PlayerTrackItem } from './types';

export interface PlayerLyricsPanelProps {
  isOpen: boolean;
  isPro: boolean;
  currentTrack: PlayerTrackItem;
  currentTime: number;
  activeLyricIdx: number;
  currentLyricist: string;
  onClose: () => void;
  onSeek: (time: number) => void;
  onOpenLyricistProfile: (lyricist: string) => void;
  onShareExcerpt: (excerptText: string) => void;
  formatTime: (sec: number) => string;
}

export const PlayerLyricsPanel: React.FC<PlayerLyricsPanelProps> = ({
  isOpen,
  isPro,
  currentTrack,
  currentTime,
  activeLyricIdx,
  currentLyricist,
  onClose,
  onSeek,
  onOpenLyricistProfile,
  onShareExcerpt,
  formatTime,
}) => {
  const liveClockTime = usePlaybackClockStore((s) => s.currentTime);
  const clockVersion = usePlaybackClockStore((s) => s.clockVersion);
  const effectiveCurrentTime = clockVersion > 0 ? liveClockTime : currentTime;

  if (!isOpen || !isPro) return null;

  const trackLyrics: LyricLine[] =
    currentTrack.lyrics && currentTrack.lyrics.length > 0 ? currentTrack.lyrics : [];

  let effectiveActiveLyricIdx = activeLyricIdx;
  if (clockVersion > 0 && trackLyrics.length > 0) {
    effectiveActiveLyricIdx = 0;
    trackLyrics.forEach((line, idx) => {
      if (effectiveCurrentTime >= line.time) effectiveActiveLyricIdx = idx;
    });
  }

  return (
    <div className="absolute inset-x-4 sm:inset-x-5 inset-y-1 z-30 rounded-[28px] bg-zinc-950/95 border border-[#DBD2FA] backdrop-blur-2xl p-4 sm:p-5 flex flex-col justify-between shadow-2xl transition-all animate-fade-in">
      <div className="flex items-center justify-between gap-2 border-b border-[#E6DFFF] pb-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold tracking-wide text-[#B45309]">
              Paroles Synchronisées
            </span>
            <span className="px-2 py-0.5 rounded-md bg-[#ECFAFE] border border-[#35CCF0]/55 text-[#0369A1] text-[10px] font-mono">
              Score Plume Actif
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenLyricistProfile(currentLyricist);
            }}
            className="text-[11px] text-[#3F445C] hover:text-[#B45309] flex items-center gap-1 mt-0.5 truncate transition"
          >
            <span className="text-[#5E6582]">Parolier / Auteur :</span>
            <span className="font-semibold text-[#120A2E] underline decoration-white/30">
              {currentLyricist}
            </span>
            <ChevronRight className="w-3 h-3 text-[#5E6582]" />
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer les paroles"
          className="w-9 h-9 rounded-full bg-[#F2EEFF] hover:bg-[#EAE2FF] text-[#3F445C] hover:text-[#120A2E] flex items-center justify-center shrink-0 transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="lyrics-scroll flex-1 overflow-y-auto py-3 space-y-2.5 pr-1">
        {trackLyrics.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8 space-y-1.5">
            <p className="text-sm font-semibold text-[#3F445C]">
              Paroles non encore publiées pour « {currentTrack.title} »
            </p>
            <p className="text-xs text-[#5E6582]">
              Les paroles synchronisées apparaîtront dès leur validation par l’artiste ou DROP.
            </p>
          </div>
        ) : trackLyrics.map((line, i) => {
          const cleanLine = line.text.replace(/^🔥\s*/, '');
          const isActiveLine = i === effectiveActiveLyricIdx;
          return (
            <div
              key={i}
              className={`group flex items-center justify-between gap-2 p-2 rounded-xl transition ${
                isActiveLine
                  ? 'bg-[#F2EEFF] border border-[#F59E0B]/40'
                  : 'hover:bg-[#EAE2FF]'
              }`}
            >
              <button
                type="button"
                onClick={() => onSeek(line.time)}
                className={`lyrics-line flex-1 text-left text-sm sm:text-base font-bold leading-snug cursor-pointer ${
                  isActiveLine ? 'active-lyric text-[#120A2E]' : 'text-[#3F445C]'
                }`}
              >
                {cleanLine}
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onShareExcerpt(`« ${cleanLine.replace('[DROP] ', '')} »`);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#ECFAFE] hover:bg-sky-500/35 border border-[#35CCF0]/55 text-[#0369A1] text-[10px] font-mono font-bold shrink-0 transition flex items-center gap-1 active:scale-95"
                title="Partager cet extrait sur React et valoriser le parolier"
              >
                <span>Extrait</span>
                <Share2 className="w-2.5 h-2.5 text-[#0369A1]" />
              </button>
            </div>
          );
        })}
      </div>

      <div className="pt-2 border-t border-[#E6DFFF] flex items-center justify-between text-[11px] text-[#5E6582]">
        <span>Touchez une phrase pour synchroniser ou « Extrait » pour partager</span>
        <span className="font-mono text-[#3F445C] tabular-nums">{formatTime(effectiveCurrentTime)}</span>
      </div>
    </div>
  );
};

