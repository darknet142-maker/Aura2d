import React from 'react';
import { Play, Edit3, Disc3 } from 'lucide-react';
import type { Track } from '../../../../../shared/types/domain.types';

export interface ReleaseTableViewProps {
  tracks: Track[];
  trackRankMap: Record<string, { rank: number; delta: number }>;
  onSelectTrack: (trackId: string) => void;
  onEditTrack: (track: Track) => void;
}

export const ReleaseTableView: React.FC<ReleaseTableViewProps> = ({
  tracks, trackRankMap, onSelectTrack, onEditTrack,
}) => {
  return (
    <div className="w-full overflow-x-auto bg-white rounded-2xl border border-[#E6DFFF] shadow-[0_8px_24px_-10px_rgba(8,5,27,0.10)]">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-[#E6DFFF] text-[11px] font-mono uppercase text-[#5E6582] bg-[#F2EEFF]/60">
            <th className="py-3 px-4 w-12 text-center">Rang</th>
            <th className="py-3 px-4">Titre &amp; Artiste</th>
            <th className="py-3 px-4 hidden md:table-cell">Album / Projet</th>
            <th className="py-3 px-4 hidden sm:table-cell">Format</th>
            <th className="py-3 px-4">Mastering LUFS</th>
            <th className="py-3 px-4 hidden lg:table-cell">CID / ISRC</th>
            <th className="py-3 px-4 text-right">Durée</th>
            <th className="py-3 px-4 text-center">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E8EBF5] text-xs">
          {tracks.map((track) => {
            const rank = trackRankMap[track.id]?.rank;
            const lufs = track.lufsMasterLevel ?? -14.0;
            const isLufsCompliant = lufs <= -13.5 && lufs >= -14.5;
            const durationSec = track.duration || 0;
            const formattedDuration = `${Math.floor(durationSec / 60)}:${Math.floor(durationSec % 60).toString().padStart(2, '0')}`;

            return (
              <tr
                key={track.id}
                className="hover:bg-[#F7F4FF] transition group"
              >
                <td className="py-2.5 px-4 text-center font-mono text-[11px] text-[#5E6582]">
                  {rank !== undefined ? `#${rank}` : '—'}
                </td>
                <td className="py-2.5 px-4 min-w-[180px]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg overflow-hidden bg-[#F2EEFF] shrink-0 border border-[#E6DFFF] flex items-center justify-center">
                      {track.cover ? (
                        <img src={track.cover} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <Disc3 className="w-4 h-4 text-[#681BFF]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectTrack(track.id)}
                        className="block max-w-full text-left font-extrabold text-[#120A2E] truncate hover:text-[#681BFF] cursor-pointer"
                      >
                        {track.title}
                      </button>
                      <p className="text-[11px] text-[#3F445C] truncate">{track.artist}</p>
                    </div>
                  </div>
                </td>
                <td className="py-2.5 px-4 hidden md:table-cell text-[#5E6582] truncate max-w-[140px]">
                  {track.album || 'Single Broadcast'}
                </td>
                <td className="py-2.5 px-4 hidden sm:table-cell">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {track.releaseStatus === 'DRAFT' ? (
                      <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-zinc-700/60 text-[#3F445C] border border-zinc-600/40">
                        Brouillon
                      </span>
                    ) : track.releaseStatus === 'PENDING' ? (
                      <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-[#FEF6E4] text-[#B45309] border border-[#F59E0B]/40">
                        En attente
                      </span>
                    ) : track.releaseStatus === 'SCHEDULED' ? (
                      <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-[#ECFAFE] text-[#0284C7] border border-cyan-500/40">
                        Programmé
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-[#E9FBF7] text-[#0F766E] border border-[#0D9488]/30">
                        En ligne
                      </span>
                    )}
                    {track.isSponsoredAnnouncement && (
                      <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-[#E6DCFF] text-[#BE1847] border border-[#681BFF]/40">
                        ✦ Sponso
                      </span>
                    )}
                    <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold ${
                      track.isInstrumental
                        ? 'bg-[#FEF6E4] text-[#B45309] border border-[#F59E0B]/40'
                        : 'bg-[#F2EEFF] text-[#120A2E]/80'
                    }`}>
                      {track.isInstrumental ? 'Beat' : 'Vocal'}
                    </span>
                  </div>
                </td>
                <td className="py-2.5 px-4 font-mono font-bold text-[11px]">
                  <span className={isLufsCompliant ? 'text-[#0D9488]' : 'text-[#D97706]'}>
                    {lufs.toFixed(1)} LUFS
                  </span>
                </td>
                <td className="py-2.5 px-4 hidden lg:table-cell font-mono text-[10.5px] text-[#5E6582]">
                  {track.id.slice(0, 8)}
                </td>
                <td className="py-2.5 px-4 text-right font-mono text-[#120A2E]">
                  {formattedDuration}
                </td>
                <td className="py-2.5 px-4 text-center">
                  <div className="flex items-center justify-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEditTrack(track)}
                      className="p-1.5 rounded-lg bg-[#F2EEFF] hover:bg-[#681BFF] text-white border border-[#E6DFFF] cursor-pointer transition"
                      title="Éditer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectTrack(track.id)}
                      className="p-1.5 rounded-lg bg-[#681BFF] hover:bg-[#FF4D64] text-white cursor-pointer transition"
                      title="Inspecter le master"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
