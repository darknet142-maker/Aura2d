import React from 'react';
import { Disc3, Play } from 'lucide-react';
import type { Track } from '../../../../../shared/types/domain.types';

export interface EntityTracksRevenueTableProps {
  tracks: Track[];
  onSelectTrack: (trackId: string) => void;
}

export const EntityTracksRevenueTable: React.FC<EntityTracksRevenueTableProps> = ({
  tracks,
  onSelectTrack,
}) => {
  return (
    <div className="p-4 rounded-2xl bg-white border border-[#E2E5F1] space-y-3">
      <div className="flex items-center justify-between border-b border-[#E2E5F1] pb-2">
        <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-[#2E2A68]">
          Ventilation Détaillée par Titre ({tracks.length} Chansons)
        </h4>
        <span className="text-xs font-mono text-[#0D9488]">Basé sur écoutes ECG réelles</span>
      </div>

      <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
        {tracks.map((t) => {
          const plays = Math.max(0, Math.round(t.realPlays || 0));
          const gross = Math.round(plays * 1.5);
          const master = Math.round(gross * 0.48);
          const bugada = Math.round(gross * 0.12);

          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectTrack(t.id)}
              className="w-full text-left flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#F4F5FA] border border-[#E2E5F1] hover:border-[#5448EE]/45 transition cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#EEF0F8] border border-[#E2E5F1] shrink-0 flex items-center justify-center">
                  {t.cover ? (
                    <img src={t.cover} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <Disc3 className="w-4 h-4 text-[#5448EE]" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-[#3F445C] truncate group-hover:text-[#5448EE] transition">
                    {t.title}
                  </p>
                  <p className="text-xs text-[#3F445C] truncate">
                    {t.album || 'Single'} • {plays.toLocaleString('fr-FR')} écoutes ECG
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0 font-mono text-xs">
                <div className="text-right">
                  <span className="text-[#08051B] font-extrabold block">{gross.toLocaleString('fr-FR')} F</span>
                  <span className="text-xs text-[#5E6582]">Brut</span>
                </div>
                <div className="text-right">
                  <span className="text-[#0D9488] font-extrabold block">{master.toLocaleString('fr-FR')} F</span>
                  <span className="text-xs text-[#5E6582]">Master 48%</span>
                </div>
                <div className="text-right hidden sm:block">
                  <span className="text-[#D97706] font-extrabold block">{bugada.toLocaleString('fr-FR')} F</span>
                  <span className="text-xs text-[#5E6582]">BUGADA 12%</span>
                </div>
                <Play className="w-4 h-4 text-[#5E6582] group-hover:text-[#08051B]" aria-hidden="true" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
