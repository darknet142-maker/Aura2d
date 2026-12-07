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
    <div className="p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08] space-y-3">
      <div className="flex items-center justify-between border-b border-white/[0.06] pb-2">
        <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-[#F5F2EB]">
          Ventilation Détaillée par Titre ({tracks.length} Chansons)
        </h4>
        <span className="text-xs font-mono text-emerald-400">Basé sur écoutes ECG réelles</span>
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
              className="w-full text-left flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#080A0F] border border-white/[0.06] hover:border-white/20 transition cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#131722] border border-white/10 shrink-0 flex items-center justify-center">
                  {t.cover ? (
                    <img src={t.cover} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <Disc3 className="w-4 h-4 text-[#DE1B34]" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-[#F5F2EB] truncate group-hover:text-[#DE1B34] transition">
                    {t.title}
                  </p>
                  <p className="text-xs text-[#A3A9BA] truncate">
                    {t.album || 'Single'} • {plays.toLocaleString('fr-FR')} écoutes ECG
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0 font-mono text-xs">
                <div className="text-right">
                  <span className="text-[#F5F2EB] font-extrabold block">{gross.toLocaleString('fr-FR')} F</span>
                  <span className="text-xs text-[#A3A9BA]">Brut</span>
                </div>
                <div className="text-right">
                  <span className="text-emerald-400 font-extrabold block">{master.toLocaleString('fr-FR')} F</span>
                  <span className="text-xs text-[#A3A9BA]">Master 48%</span>
                </div>
                <div className="text-right hidden sm:block">
                  <span className="text-amber-400 font-extrabold block">{bugada.toLocaleString('fr-FR')} F</span>
                  <span className="text-xs text-[#A3A9BA]">BUGADA 12%</span>
                </div>
                <Play className="w-4 h-4 text-[#A3A9BA] group-hover:text-[#F5F2EB]" aria-hidden="true" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
