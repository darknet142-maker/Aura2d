import React, { useMemo } from 'react';
import { Pause, Play } from 'lucide-react';
import { CoverArtwork } from '../../../components/CoverArtwork';
import { computeDeterministicWaveformPeaks } from '../../../services/musicService';
import { formatCompactPlays, formatTime } from '../../../components/player/playerEngineHelpers';
import type { SocialTargetSubject } from '../types/social-feed.types';

const BAR_COUNT = 36;

export interface FeedTargetCardProps {
  target: SocialTargetSubject;
  /** Écoutes réelles validées (null = inconnu : rien n'est affiché, jamais de chiffre inventé). */
  plays: number | null;
  playsLabel: string;
  rank?: number;
  waveformPeaks?: number[];
  canPreview: boolean;
  isPreviewPlaying: boolean;
  previewElapsedSec: number;
  previewMaxSec: number;
  onTogglePreview: () => void;
  onSeekPreview: (ratio01: number) => void;
  onPlayFull: () => void;
  onOpenTarget: () => void;
  onOpenArtist: () => void;
}

const KIND_LABEL: Record<SocialTargetSubject['kind'], string> = {
  TRACK: 'Chanson',
  ALBUM: 'Projet',
  ARTIST: 'Artiste',
};

export const FeedTargetCard: React.FC<FeedTargetCardProps> = ({
  target, plays, playsLabel, rank, waveformPeaks, canPreview, isPreviewPlaying,
  previewElapsedSec, previewMaxSec, onTogglePreview, onSeekPreview, onPlayFull, onOpenTarget, onOpenArtist,
}) => {
  const bars = useMemo(
    () => (waveformPeaks?.length ? waveformPeaks.slice(0, BAR_COUNT) : computeDeterministicWaveformPeaks(target.title + target.entityName, BAR_COUNT)),
    [waveformPeaks, target.title, target.entityName]
  );
  const ratio = isPreviewPlaying && previewMaxSec > 0 ? Math.min(1, previewElapsedSec / previewMaxSec) : 0;

  return (
    <div className="rounded-xl bg-[#131722] border border-white/[0.06] p-3 space-y-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenTarget}
          aria-label={`Ouvrir la fiche de ${target.title}`}
          className="w-14 h-14 shrink-0 rounded-lg overflow-hidden border border-white/[0.08] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#DE1B34]"
        >
          <CoverArtwork artworkType={target.artworkType} coverUrl={target.cover} title={target.title} artist={target.entityName} />
        </button>

        <div className="min-w-0 flex-1">
          <p className="text-[11px] text-[#6B7285]">{KIND_LABEL[target.kind]}</p>
          <button type="button" onClick={onOpenTarget} className="block max-w-full truncate text-left text-sm font-medium text-[#F4F5F7] hover:underline cursor-pointer">
            {target.title}
          </button>
          <p className="truncate text-xs text-[#A3A9BA]">
            <button type="button" onClick={onOpenArtist} className="hover:text-[#F4F5F7] cursor-pointer">{target.entityName}</button>
            {target.genre ? ` · ${target.genre}` : ''}
          </p>
          {(plays !== null || rank) && (
            <p className="text-xs text-[#6B7285] tabular-nums">
              {plays !== null ? `${formatCompactPlays(plays)} ${playsLabel}` : ''}
              {plays !== null && rank ? ' · ' : ''}
              {rank ? `N° ${rank} au classement` : ''}
            </p>
          )}
        </div>

        {canPreview && (
          <button
            type="button"
            onClick={onTogglePreview}
            aria-label={isPreviewPlaying ? `Mettre en pause l’extrait de ${target.title}` : `Écouter un extrait de 30 secondes de ${target.title}`}
            className="w-11 h-11 shrink-0 rounded-full bg-[#F4F5F7] text-[#0B0D12] flex items-center justify-center transition-transform duration-150 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DE1B34]"
          >
            {isPreviewPlaying ? <Pause className="w-4 h-4 fill-current" strokeWidth={1.5} /> : <Play className="w-4 h-4 fill-current ml-0.5" strokeWidth={1.5} />}
          </button>
        )}
      </div>

      {canPreview && (
        <div className="flex items-center gap-3">
          <div
            role="slider"
            tabIndex={0}
            aria-label="Position dans l’extrait de 30 secondes"
            aria-valuemin={0}
            aria-valuemax={Math.round(previewMaxSec)}
            aria-valuenow={Math.round(previewElapsedSec)}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              if (!isPreviewPlaying) onTogglePreview();
              else onSeekPreview((e.clientX - rect.left) / Math.max(1, rect.width));
            }}
            onKeyDown={(e) => {
              if (!isPreviewPlaying) return;
              if (e.key === 'ArrowRight') { e.preventDefault(); onSeekPreview(Math.min(0.99, ratio + 0.1)); }
              if (e.key === 'ArrowLeft') { e.preventDefault(); onSeekPreview(Math.max(0, ratio - 0.1)); }
            }}
            className="flex-1 min-w-0 h-8 flex items-center gap-[2px] cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-[#DE1B34]"
          >
            {bars.map((amp, idx) => {
              const filled = isPreviewPlaying ? (idx + 0.5) / bars.length <= ratio : false;
              return (
                <span
                  key={idx}
                  className={`flex-1 rounded-full transition-colors duration-150 ${filled ? 'bg-[#DE1B34]' : 'bg-white/[0.16]'}`}
                  style={{ height: `${Math.max(20, Math.min(100, Math.round(amp * 100)))}%` }}
                />
              );
            })}
          </div>
          <span className="shrink-0 text-[11px] text-[#6B7285] tabular-nums">
            {formatTime(isPreviewPlaying ? previewElapsedSec : 0)} / {formatTime(previewMaxSec)}
          </span>
          <button type="button" onClick={onPlayFull} className="shrink-0 text-xs font-medium text-[#C9CED9] hover:text-[#F4F5F7] underline-offset-2 hover:underline cursor-pointer min-h-[32px]">
            Titre complet
          </button>
        </div>
      )}
    </div>
  );
};
