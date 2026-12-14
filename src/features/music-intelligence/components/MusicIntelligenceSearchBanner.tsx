import React from 'react';
import { Activity, SlidersHorizontal, X } from 'lucide-react';
import { motion } from 'motion/react';
import { SPRING_SNAPPY } from '../../../shared/ui/springMotion';
import { parseMusicIntelligenceNaturalQuery } from '../services/catalogue-intelligence.service';

export interface MusicIntelligenceSearchBannerProps {
  query: string;
  onChangeQuery: (nextQuery: string) => void;
  compact?: boolean;
}

const NATURAL_QUERY_PRESETS = [
  'Afrobeats énergique autour de 110 BPM',
  'Ntcham rapide 126 BPM',
  'Amapiano dansant 112-116 BPM',
  'Nocturne calme A minor',
  'Sport festive 120 BPM',
] as const;

export const MusicIntelligenceSearchBanner: React.FC<MusicIntelligenceSearchBannerProps> = ({
  query,
  onChangeQuery,
  compact = false,
}) => {
  const decoded = parseMusicIntelligenceNaturalQuery(query);

  return (
    <section
      aria-label="Recherche Musicale Intelligente par Tempo, Tonalité et Énergie"
      className="rounded-2xl bg-white/95 border border-[#E6DFFF] shadow-[0_6px_20px_-8px_rgba(76,29,149,0.12)] p-3 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#681BFF] shrink-0" />
          <span className="text-[11.5px] font-extrabold text-[#120A2E] truncate">
            Recherche Music Intelligence (Genre • Tempo BPM • Camelot • Énergie)
          </span>
        </div>
        {query.trim().length > 0 && (
          <button
            type="button"
            onClick={() => onChangeQuery('')}
            className="px-2 py-0.5 rounded-lg bg-[#F2EEFF] hover:bg-[#EAE2FF] text-[10px] font-bold text-[#5E6582] hover:text-[#120A2E] flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Effacer</span>
          </button>
        )}
      </div>

      {!compact && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {NATURAL_QUERY_PRESETS.map((preset) => {
            const isSelected = query.trim().toLowerCase() === preset.toLowerCase();
            return (
              <motion.button
                key={preset}
                type="button"
                whileTap={{ scale: 0.96 }}
                transition={SPRING_SNAPPY}
                onClick={() => onChangeQuery(isSelected ? '' : preset)}
                className={`px-3 py-1 rounded-full text-[10.5px] font-bold whitespace-nowrap border shrink-0 cursor-pointer transition ${
                  isSelected
                    ? 'bg-[#681BFF] border-[#681BFF] text-white shadow-sm'
                    : 'bg-[#F5F1FF] hover:bg-[#EAE1FF] border-[#E1D7FF] text-[#3E2A78] hover:text-[#120A2E]'
                }`}
              >
                « {preset} »
              </motion.button>
            );
          })}
        </div>
      )}

      {decoded.hasActiveIntelligenceFilter && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#E6DFFF]">
          <span className="text-[10px] font-mono text-[#0F766E] flex items-center gap-1 shrink-0">
            <Activity className="w-3 h-3" />
            <span>Critères acoustiques décodés :</span>
          </span>
          {decoded.decodedBadges.map((badge) => (
            <span
              key={badge}
              className="px-2 py-0.5 rounded-md bg-[#E9FBF7] border border-[#0D9488]/30 text-[10px] font-mono font-bold text-[#0F766E]"
            >
              {badge}
            </span>
          ))}
        </div>
      )}
    </section>
  );
};

