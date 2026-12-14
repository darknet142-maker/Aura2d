import React from 'react';
import {
  Building2, Check, ChevronLeft, ChevronRight, Clock, Edit3, Headphones,
  Heart, Layers, Mic2, Play, Repeat, Sliders, Trash2, Users, Zap,
} from 'lucide-react';
import { CoverArtwork } from '../../../../components/CoverArtwork';
import { CertificationBadgeSvg } from '../../../../components/ReusableAnalyticsSheets';
import { ArtistRoyaltyAndTipCard } from '../../../royalties/ArtistRoyaltyAndTipCard';
import { getAlbumCertification, getTrackCertification } from '../../../../utils/rankingEngine';
import type { RoyaltyLedger } from '../../../royalties/royaltyLedger';
import type { RoyaltySettings } from '../../../economics/economicConfig';
import type { AppUser } from '../../../../shared/types/domain.types';
import { RankBadge } from '../../../../shared/ui/RankBadge';
import { formatCompactCount, formatLongDuration, formatTime } from '../../../../shared/utils/mediaFormatters';
import { ensureTrackSurgicalAnalysis, MusicMetadataCard } from '../../../music-intelligence';
import type { EditingTrackState } from '../../backoffice.types';
import type { SelectedTrackDetailData, SelectedArtistAnalyticsData, ConsumerAnalyticsData } from './drilldown.types';

interface AdminTrackDrilldownProps {
  selectedTrackDetail: SelectedTrackDetailData;
  onClose: () => void;
  onSelectArtist: (artistName: string) => void;
  onPlayTrackInPlayer: (detail: SelectedTrackDetailData) => void;
  onEditTrack: (editing: EditingTrackState) => void;
  onDeleteTrack: (albumId: string, trackId: string) => void;
}

export const AdminTrackDrilldownView: React.FC<AdminTrackDrilldownProps> = ({
  selectedTrackDetail,
  onClose,
  onSelectArtist,
  onPlayTrackInPlayer,
  onEditTrack,
  onDeleteTrack,
}) => {
  return (
    <div className="w-full flex flex-col bg-white border border-[#E2E5F1] rounded-2xl p-4 gap-4">
      <div className="w-full flex items-center justify-between gap-2 pb-3 border-b border-[#E2E5F1] shrink-0">
          <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 rounded-xl bg-[#EEF0F8] hover:bg-[#E4E7F4] border border-[#E2E5F1] text-xs font-medium text-[#08051B] flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Retour</span>
        </button>

        <div className="flex items-center gap-2">
          <CertificationBadgeSvg
            cert={getTrackCertification(selectedTrackDetail.track.realPlays)}
          />
          <RankBadge
            rank={selectedTrackDetail.rankInfo.rank}
            delta={selectedTrackDetail.rankInfo.delta}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto flex flex-col gap-4 pr-0.5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-[#F4F5FA] border border-[#E2E5F1] rounded-xl p-4">
          <div className="flex items-center gap-3.5 min-w-0 w-full sm:w-auto">
            <div className="w-16 h-16 rounded-xl overflow-hidden cover-card-bevel cover-gloss-sheen shrink-0">
              <CoverArtwork
                artworkType={selectedTrackDetail.track.artworkType}
                coverUrl={selectedTrackDetail.track.cover}
                title={selectedTrackDetail.track.title}
                artist={selectedTrackDetail.track.artist}
              />
            </div>
            <div className="min-w-0 flex-1">
              <span className="px-2 py-0.5 rounded bg-[#EEECFD] text-[#5448EE] text-[10px] font-mono">
                {selectedTrackDetail.track.category}
              </span>
              <h2 className="text-base font-bold text-[#08051B] truncate mt-1">
                {selectedTrackDetail.track.title}
              </h2>
              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                <button
                  type="button"
                  onClick={() => onSelectArtist(selectedTrackDetail.track.artist)}
                  className="text-xs text-[#5E6582] hover:text-[#08051B] flex items-center gap-1 truncate cursor-pointer"
                >
                  <span className="truncate">{selectedTrackDetail.track.artist}</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0 text-[#5448EE]" />
                </button>
                {selectedTrackDetail.track.featuringArtists &&
                  selectedTrackDetail.track.featuringArtists.map((feat) => (
                    <button
                      key={feat}
                      type="button"
                      onClick={() => onSelectArtist(feat)}
                      className="px-1.5 py-0.5 rounded bg-[#ECFAFE] border border-[#35CCF0]/55 text-[10px] font-mono text-[#0369A1] hover:bg-[#D5F3FC] cursor-pointer"
                    >
                      feat. {feat}
                    </button>
                  ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
            <button
              type="button"
              onClick={() => onPlayTrackInPlayer(selectedTrackDetail)}
              className="px-3.5 py-2 rounded-xl bg-[#5448EE] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Lire</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onEditTrack({
                  albumId: selectedTrackDetail.album.id,
                  track: { ...selectedTrackDetail.track },
                  durationFormatted: formatTime(selectedTrackDetail.track.duration),
                  featuringInput: (selectedTrackDetail.track.featuringArtists || []).join(', '),
                })
              }
              className="p-2 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] text-[#08051B] cursor-pointer"
              title="Modifier"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                onDeleteTrack(selectedTrackDetail.album.id, selectedTrackDetail.track.id)
              }
              className="p-2 rounded-xl bg-[#FFF0F4] border border-[#FF4775]/40 text-[#E0285A] cursor-pointer"
              title="Supprimer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="bg-[#F4F5FA] border border-[#E2E5F1] rounded-xl p-3 flex items-center justify-between">
            <Play className="w-4 h-4 fill-current text-[#5448EE]" />
            <span className="font-mono text-sm font-bold text-[#08051B]">
              {formatCompactCount(
                selectedTrackDetail.track.realPlays,
                selectedTrackDetail.track.displayPlaysFormatted
              )}
            </span>
          </div>
          <div className="bg-[#F4F5FA] border border-[#E2E5F1] rounded-xl p-3 flex items-center justify-between">
            <Repeat className="w-4 h-4 text-[#B45309]" />
            <span className="font-mono text-sm font-bold text-[#B45309]">
              {selectedTrackDetail.track.loopPlaysCount}
            </span>
          </div>
          <div className="bg-[#F4F5FA] border border-[#E2E5F1] rounded-xl p-3 flex items-center justify-between">
            <Heart className="w-4 h-4 fill-current text-[#E0285A]" />
            <span className="font-mono text-sm font-bold text-[#E0285A]">
              {selectedTrackDetail.track.likesCount} •{' '}
              {selectedTrackDetail.track.recommendationsCount} recos
            </span>
          </div>
          <div className="bg-[#F4F5FA] border border-[#E2E5F1] rounded-xl p-3 flex items-center justify-between">
            <Zap className="w-4 h-4 text-[#0D9488]" />
            <span className="font-mono text-sm font-bold text-[#0D9488]">
              30s: {selectedTrackDetail.track.retention30sPct}% / Fin:{' '}
              {selectedTrackDetail.track.avgRetentionPct}%
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="bg-[#F4F5FA] border border-[#E2E5F1] rounded-xl p-4 flex flex-col gap-2.5">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#5E6582]">
              Crédits Studio &amp; Plume
            </span>
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-[#5E6582]">
                <Building2 className="w-3.5 h-3.5 text-[#5448EE]" />
                Label
              </span>
              <span className="font-semibold text-[#08051B] truncate max-w-[160px]">
                {selectedTrackDetail.track.labelName}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-[#5E6582]">
                <Sliders className="w-3.5 h-3.5 text-[#0D9488]" />
                Beatmaker
              </span>
              <span className="font-semibold text-[#08051B] truncate max-w-[160px]">
                {selectedTrackDetail.track.beatmakerName}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-[#5E6582]">
                <Headphones className="w-3.5 h-3.5 text-[#B45309]" />
                Ingé Son
              </span>
              <span className="font-semibold text-[#08051B] truncate max-w-[160px]">
                {selectedTrackDetail.track.soundEngineerName}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-[#5E6582]">
                <Edit3 className="w-3.5 h-3.5 text-[#0284C7]" />
                Parolier (Plume)
              </span>
              <span className="font-semibold text-[#0369A1] truncate max-w-[160px]">
                {selectedTrackDetail.track.lyricistName}
              </span>
            </div>
          </div>

          <div className="bg-[#F4F5FA] border border-[#E2E5F1] rounded-xl p-4 flex flex-col gap-2.5">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#5E6582]">
              Paramètres Audio &amp; Impact Texte
            </span>
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-[#5E6582]">Durée totale</span>
              <span className="text-[#08051B] font-bold">
                {formatTime(selectedTrackDetail.track.duration)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-[#5E6582]">Zone de Drop</span>
              <span className="text-[#F59E0B] font-bold">
                {formatTime(selectedTrackDetail.track.dropStart)} →{' '}
                {formatTime(
                  Math.min(
                    selectedTrackDetail.track.duration,
                    selectedTrackDetail.track.dropStart + selectedTrackDetail.track.dropDuration
                  )
                )}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-[#5E6582]">Ouvertures / Partages Paroles</span>
              <span className="text-[#0369A1] font-bold">
                {selectedTrackDetail.track.lyricsOpensCount} vues •{' '}
                {selectedTrackDetail.track.lyricsSharesCount} extraits
              </span>
            </div>
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-[#5E6582]">Temps d'écoute cumulé</span>
              <span className="text-[#0D9488] font-bold">
                {formatLongDuration(selectedTrackDetail.track.totalListenSeconds)}
              </span>
            </div>
          </div>
        </div>

        {/* Fiche d'Intelligence Musicale Chirurgicale (BPM, Confiance, Tonalité Camelot, Grille & Spectre 4 Bandes) */}
        <MusicMetadataCard
          analysis={ensureTrackSurgicalAnalysis(selectedTrackDetail.track)}
          trackTitle={selectedTrackDetail.track.title}
        />
      </div>
    </div>
  );
};
