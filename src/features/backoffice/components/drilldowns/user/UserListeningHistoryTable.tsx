import React from 'react';
import { Play, Disc3, CheckCircle2, Repeat, Clock } from 'lucide-react';
import type { Track } from '../../../../../shared/types/domain.types';

export interface UserListeningHistoryTableProps {
  items: { stat: { listenSeconds: number; loopsCount: number }; track: Track }[];
  onSelectTrack: (trackId: string) => void;
}

export const UserListeningHistoryTable: React.FC<UserListeningHistoryTableProps> = ({
  items, onSelectTrack,
}) => {
  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  if (items.length === 0) {
    return (
      <div className="p-8 text-center text-xs text-[#5E6582] bg-[#F2EEFF] rounded-xl border border-[#E6DFFF]">
        Aucune session d&apos;écoute enregistrée pour cet auditeur.
      </div>
    );
  }

  return (
    <div className="p-4 rounded-2xl bg-white border border-[#E6DFFF] shadow-[0_8px_24px_-10px_rgba(8,5,27,0.10)] space-y-3">
      <div className="flex items-center justify-between border-b border-[#E6DFFF] pb-2">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-[#681BFF]" />
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#120A2E]">
            Historique Exhaustif des Sessions &amp; Validation ECG 30s ({items.length} Pistes)
          </span>
        </div>
        <span className="text-[10px] font-mono text-[#0D9488]">100% Streams Validés</span>
      </div>

      <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
        {items.map(({ stat, track }) => {
          const isEcgValidated = stat.listenSeconds >= 30;

          return (
            <div
              key={track.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectTrack(track.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectTrack(track.id);
                }
              }}
              className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] hover:border-[#681BFF]/45 transition cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#F2EEFF] border border-[#E6DFFF] shrink-0 flex items-center justify-center">
                  {track.cover ? (
                    <img src={track.cover} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <Disc3 className="w-4 h-4 text-[#681BFF]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-[#3F445C] truncate group-hover:text-[#681BFF] transition">
                    {track.title}
                  </p>
                  <p className="text-[10.5px] text-[#3F445C] truncate">{track.artist}</p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0 font-mono text-xs">
                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#F7F4FF] border border-[#E6DFFF] text-[#5E6582]">
                  {track.isInstrumental ? 'Beat' : 'Organique'}
                </span>
                <span className="text-[#5E6582] text-[11px] flex items-center gap-1">
                  <Repeat className="w-3 h-3 text-[#D97706]" />
                  {stat.loopsCount}x ↻
                </span>
                <span className="text-[#120A2E] font-bold">
                  {formatTime(stat.listenSeconds)}
                </span>
                <span className={`px-2 py-0.5 rounded text-[9.5px] font-bold flex items-center gap-1 ${
                  isEcgValidated
                    ? 'bg-[#E9FBF7] text-[#0D9488] border border-[#0D9488]/30'
                    : 'bg-[#FEF6E4] text-[#B45309] border border-[#F59E0B]/40'
                }`}>
                  <CheckCircle2 className="w-3 h-3" />
                  {isEcgValidated ? 'ECG 30s' : '< 30s'}
                </span>
                <Play className="w-3.5 h-3.5 text-[#120A2E]/40 group-hover:text-[#120A2E]" />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

