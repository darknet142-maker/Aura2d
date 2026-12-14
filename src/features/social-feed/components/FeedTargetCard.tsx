import React, { useMemo } from 'react';
import { Check, Pause, Play, Plus } from 'lucide-react';
import { CoverArtwork } from '../../../components/CoverArtwork';
import { computeDeterministicWaveformPeaks } from '../../../services/musicService';
import { formatCompactPlays, formatTime } from '../../../components/player/playerEngineHelpers';
import type { SocialTargetSubject } from '../types/social-feed.types';

const BAR_COUNT = 44;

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
  isSaved?: boolean;
  onToggleSave?: () => void;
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
  TOPIC: 'Sujet React.',
};

export const FeedTargetCard: React.FC<FeedTargetCardProps> = ({
  target,
  plays,
  playsLabel,
  rank,
  waveformPeaks,
  canPreview,
  isPreviewPlaying,
  previewElapsedSec,
  previewMaxSec,
  isSaved = false,
  onToggleSave,
  onTogglePreview,
  onSeekPreview,
  onPlayFull,
  onOpenTarget,
  onOpenArtist,
}) => {
  const bars = useMemo(
    () =>
      waveformPeaks?.length
        ? waveformPeaks.slice(0, BAR_COUNT)
        : computeDeterministicWaveformPeaks(target.title + target.entityName, BAR_COUNT),
    [waveformPeaks, target.title, target.entityName]
  );

  const ratio =
    isPreviewPlaying && previewMaxSec > 0 ? Math.min(1, previewElapsedSec / previewMaxSec) : 0;

  return (
    <div className="rounded-[18px] bg-[#F2EEFF] border border-[#DBD2FA] p-3.5 space-y-3">
      {/* Ligne supérieure : Pochette + Métadonnées + Bouton circulaire doré (+) */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={canPreview ? onTogglePreview : onOpenTarget}
          aria-label={
            canPreview
              ? isPreviewPlaying
                ? `Mettre en pause l’extrait de ${target.title}`
                : `Écouter un extrait de 30 secondes de ${target.title}`
              : `Ouvrir la fiche de ${target.title}`
          }
          className="relative w-14 h-14 shrink-0 rounded-xl overflow-hidden border border-[#DBD2FA] cursor-pointer group focus-visible:outline-2 focus-visible:outline-[#F2C45A]"
        >
          <CoverArtwork
            artworkType={target.artworkType}
            coverUrl={target.cover}
            title={target.title}
            artist={target.entityName}
          />
          {canPreview && (
            <span
              aria-hidden="true"
              className={`absolute left-1 bottom-1 w-6 h-6 rounded-full flex items-center justify-center border transition ${
                isPreviewPlaying
                  ? 'bg-[#F2C45A] border-[#FFE8A3] text-[#141008]'
                  : 'bg-black/70 border-[#CFC4F5] text-white group-hover:border-[#F2C45A]'
              }`}
            >
              {isPreviewPlaying ? (
                <Pause className="w-3 h-3 fill-current" strokeWidth={2} />
              ) : (
                <Play className="w-3 h-3 fill-current ml-0.5" strokeWidth={2} />
              )}
            </span>
          )}
        </button>

        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium text-[#5E6582]">{KIND_LABEL[target.kind]}</p>
          <button
            type="button"
            onClick={onOpenTarget}
            className="block max-w-full truncate text-left text-[15px] font-extrabold text-[#120A2E] hover:text-[#B45309] transition-colors cursor-pointer"
          >
            {target.title}
          </button>
          <p className="truncate text-xs text-[#3F445C]">
            <button
              type="button"
              onClick={onOpenArtist}
              className="hover:text-[#120A2E] cursor-pointer"
            >
              {target.entityName}
            </button>
            {target.genre ? ` · ${target.genre}` : ''}
          </p>
          {(plays !== null || rank) && (
            <p className="text-[11px] text-[#7D8498] tabular-nums mt-0.5">
              {plays !== null ? `${formatCompactPlays(plays)} ${playsLabel}` : ''}
              {plays !== null && rank ? ' · ' : ''}
              {rank ? `N° ${rank} au classement` : ''}
            </p>
          )}
        </div>

        {/* Médaillon circulaire cerclé d'or : Ajout rapide Favoris (+) ou Lecture complète */}
        <button
          type="button"
          onClick={onToggleSave ?? onPlayFull}
          aria-pressed={onToggleSave ? isSaved : undefined}
          aria-label={
            onToggleSave
              ? isSaved
                ? `Retirer ${target.title} de vos favoris`
                : `Ajouter ${target.title} à vos favoris`
              : `Écouter ${target.title} en entier`
          }
          title={
            onToggleSave
              ? isSaved
                ? 'Dans vos favoris'
                : 'Ajouter aux favoris'
              : 'Écouter en entier'
          }
          className="w-11 h-11 shrink-0 rounded-full p-[3px] border border-[#E5B857]/75 bg-[#F2EEFF] hover:border-[#FFE08A] flex items-center justify-center transition active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2C45A]"
        >
          <span
            className={`w-full h-full rounded-full flex items-center justify-center transition-colors ${
              isSaved
                ? 'bg-[#F2C45A] text-[#141008]'
                : 'bg-white text-[#10121A] hover:bg-[#F7F3E9]'
            }`}
          >
            {isSaved ? (
              <Check className="w-4 h-4" strokeWidth={2.8} aria-hidden="true" />
            ) : (
              <Plus className="w-4 h-4" strokeWidth={2.8} aria-hidden="true" />
            )}
          </span>
        </button>
      </div>

      {/* Forme d'onde audio dorée interactive + timer 0:00 / 0:30 */}
      {canPreview && (
        <div className="flex items-center gap-3 pt-0.5">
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
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                onSeekPreview(Math.min(0.99, ratio + 0.1));
              }
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                onSeekPreview(Math.max(0, ratio - 0.1));
              }
            }}
            className="flex-1 min-w-0 h-7 flex items-center gap-[2px] cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-[#F2C45A]"
          >
            {bars.map((amp, idx) => {
              const barPos = (idx + 0.5) / bars.length;
              const isPlayed = isPreviewPlaying ? barPos <= ratio : barPos <= 0.42;
              return (
                <span
                  key={idx}
                  className={`flex-1 rounded-full transition-colors duration-150 ${
                    isPlayed
                      ? isPreviewPlaying
                        ? 'bg-gradient-to-t from-[#D99B2E] via-[#F2C45A] to-[#FFE8A3]'
                        : 'bg-gradient-to-t from-[#B78223]/75 via-[#E5B857]/85 to-[#F8D986]/90'
                      : 'bg-[#EAE2FF]'
                  }`}
                  style={{ height: `${Math.max(18, Math.min(100, Math.round(amp * 100)))}%` }}
                />
              );
            })}
          </div>

          <span className="shrink-0 text-[11px] font-mono text-[#5E6582] tabular-nums">
            {formatTime(isPreviewPlaying ? previewElapsedSec : 0)} / {formatTime(previewMaxSec)}
          </span>

          <button
            type="button"
            onClick={onPlayFull}
            className="shrink-0 text-[11px] font-bold text-[#B45309] hover:text-[#FFE099] transition-colors cursor-pointer min-h-[32px]"
          >
            Écouter
          </button>
        </div>
      )}
    </div>
  );
};
