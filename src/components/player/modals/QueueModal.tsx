import React from 'react';
import { X } from 'lucide-react';
import { DropOfficialLogo, CoverArtwork } from '../../CoverArtwork';
import { AccessibleModal } from '../../../shared/ui/AccessibleModal';
import { PlayerAlbumNode } from '../types';

export interface QueueModalProps {
  isOpen: boolean;
  catalogue: PlayerAlbumNode[];
  albumIdx: number;
  trackIdx: number;
  isPlaying: boolean;
  onClose: () => void;
  onSelectTrack: (albumIdx: number, trackIdx: number) => void;
  onOpenTrackSheet?: (trackId: string) => void;
  onOpenArtistProfile?: (artistName: string) => void;
  formatCompactPlays: (count: number, fallback?: string) => string;
  formatTime: (sec: number) => string;
}

export const QueueModal: React.FC<QueueModalProps> = ({
  isOpen,
  catalogue,
  albumIdx,
  trackIdx,
  isPlaying,
  onClose,
  onSelectTrack,
  onOpenTrackSheet,
  onOpenArtistProfile,
  formatCompactPlays,
  formatTime,
}) => {
  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={onClose}
      title="File de lecture DROP"
      description="Sélectionnez un titre dans la file de lecture"
      contentClassName="w-full max-w-lg bg-[#0D1018] border border-white/[0.1] rounded-t-3xl sm:rounded-2xl p-5 space-y-4 focus:outline-none"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <DropOfficialLogo className="h-[18px] w-auto max-w-[90px] shrink-0" />
          <span className="text-xs text-[#8F96A8] font-medium truncate">· File de lecture</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-11 h-11 -mr-1.5 rounded-xl text-[#8F96A8] hover:text-[#F4F5F7] hover:bg-white/[0.06] flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#DE1B34]"
          aria-label="Fermer la file de lecture"
        >
          <X className="w-4 h-4" strokeWidth={1.5} />
        </button>
      </div>

      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
        {catalogue.map((alb, aIdx) =>
          alb.tracks.map((t, tIdx) => {
            const isCurrent = aIdx === albumIdx && tIdx === trackIdx;
            return (
              <div
                key={t.id}
                className={`w-full flex items-center gap-2.5 p-2 rounded-2xl border transition-colors duration-150 ${
                  isCurrent
                    ? 'bg-white/[0.10] border-[#DE1B34]/45'
                    : 'bg-[#131722]/75 border-white/[0.06] hover:bg-[#131722]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectTrack(aIdx, tIdx);
                    onClose();
                  }}
                  aria-label={`Écouter ${t.title} par ${t.artist}`}
                  className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#DE1B34] rounded-xl"
                >
                  <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-white/[0.08]">
                    <CoverArtwork
                      artworkType={t.artworkType}
                      coverUrl={t.cover}
                      title={t.title}
                      artist={t.artist}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#F4F5F7] truncate">{t.title}</p>
                    <p className="text-xs text-[#8F96A8] truncate tabular-nums">
                      {t.artist}
                      {t.featuringArtists && t.featuringArtists.length > 0
                        ? ` feat. ${t.featuringArtists.join(', ')}`
                        : ''}{' '}
                      · {formatCompactPlays(t.realPlays, t.displayPlaysFormatted)} écoutes
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  {onOpenArtistProfile && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenArtistProfile(t.artist);
                      }}
                      aria-label={`Voir le profil de ${t.artist}`}
                      className="min-h-[36px] px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-medium text-[#C9CED9] cursor-pointer"
                    >
                      Artiste
                    </button>
                  )}
                  {onOpenTrackSheet && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenTrackSheet(t.id);
                      }}
                      aria-label={`Ouvrir la fiche de ${t.title}`}
                      className="min-h-[36px] px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-medium text-[#C9CED9] cursor-pointer"
                    >
                      Fiche
                    </button>
                  )}
                  <span className="text-xs font-medium text-[#DE1B34] tabular-nums pl-1">
                    {isCurrent
                      ? isPlaying
                        ? 'En écoute'
                        : 'En pause'
                      : formatTime(t.duration)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </AccessibleModal>
  );
};
