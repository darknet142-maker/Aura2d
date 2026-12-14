import React, { useState, useMemo } from 'react';
import { Search, User, Building2, Disc, Filter } from 'lucide-react';
import { EntityPayoutCard } from './EntityPayoutCard';
import { EntityTracksRevenueTable } from './EntityTracksRevenueTable';
import type { Track } from '../../../../../shared/types/domain.types';

export interface EntityFinancialExplorerProps {
  tracks: Track[];
  onSelectTrack: (trackId: string) => void;
  onToast: (msg: string) => void;
}

export const EntityFinancialExplorer: React.FC<EntityFinancialExplorerProps> = ({
  tracks, onSelectTrack, onToast,
}) => {
  const [scope, setScope] = useState<'ARTIST' | 'LABEL' | 'ALBUM'>('ARTIST');
  const [search, setSearch] = useState('');

  const entities = useMemo(() => {
    const map = new Map<string, Track[]>();
    tracks.forEach((t) => {
      const key = scope === 'ARTIST' ? t.artist : scope === 'LABEL' ? (t.labelName || 'Indépendant') : (t.album || 'Single');
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(t);
    });
    return Array.from(map.entries()).map(([name, tList]) => ({ name, tracks: tList }));
  }, [tracks, scope]);

  const filteredEntities = useMemo(() => {
    if (!search.trim()) return entities;
    const q = search.toLowerCase();
    return entities.filter((e) => e.name.toLowerCase().includes(q));
  }, [entities, search]);

  const [selectedEntityName, setSelectedEntityName] = useState<string>(() => filteredEntities[0]?.name || '');
  const activeEntity = filteredEntities.find((e) => e.name === selectedEntityName) || filteredEntities[0];

  // Calcul fondé exclusivement sur les écoutes certifiées réelles (zéro fabrication `duration * 1.8` !)
  const totalPlays = (activeEntity?.tracks || []).reduce((acc, t) => acc + Math.max(0, Math.round(t.realPlays || 0)), 0);
  const grossRevenue = Math.round(totalPlays * 1.5);
  const masterShare = Math.round(grossRevenue * 0.48);
  const bugadaShare = Math.round(grossRevenue * 0.12);
  const taxDgi = Math.round(masterShare * 0.095);

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* 1. Barres de Sélection et Recherche */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-white border border-[#E6DFFF] shadow-[0_8px_24px_-10px_rgba(8,5,27,0.10)]">
        <div className="flex items-center gap-1.5 bg-[#F2EEFF] p-1 rounded-xl border border-[#E6DFFF] text-xs font-mono">
          <button
            type="button"
            onClick={() => { setScope('ARTIST'); setSelectedEntityName(''); }}
            className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition ${
              scope === 'ARTIST' ? 'bg-[#681BFF] text-white shadow-sm' : 'text-[#5E6582] hover:text-[#120A2E]'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Par Artiste</span>
          </button>
          <button
            type="button"
            onClick={() => { setScope('LABEL'); setSelectedEntityName(''); }}
            className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition ${
              scope === 'LABEL' ? 'bg-[#681BFF] text-white shadow-sm' : 'text-[#5E6582] hover:text-[#120A2E]'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Par Maison de Prod / Label</span>
          </button>
          <button
            type="button"
            onClick={() => { setScope('ALBUM'); setSelectedEntityName(''); }}
            className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition ${
              scope === 'ALBUM' ? 'bg-[#681BFF] text-white shadow-sm' : 'text-[#5E6582] hover:text-[#120A2E]'
            }`}
          >
            <Disc className="w-3.5 h-3.5" />
            <span>Par Album / Projet</span>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-1 max-w-xs bg-[#F2EEFF] border border-[#E6DFFF] rounded-xl px-2.5 py-1.5 text-xs text-[#120A2E]">
          <Search className="w-3.5 h-3.5 text-[#5E6582]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Rechercher un ${scope === 'ARTIST' ? 'artiste' : scope === 'LABEL' ? 'label' : 'album'}...`}
            className="bg-transparent outline-none text-xs text-[#120A2E] placeholder:text-[#5E6582]/60 w-full"
          />
        </div>
      </div>

      {/* 2. Liste Déroulante / Chips des Entités Disponibles */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {filteredEntities.slice(0, 15).map((e) => (
          <button
            key={e.name}
            type="button"
            onClick={() => setSelectedEntityName(e.name)}
            className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold shrink-0 cursor-pointer transition ${
              (activeEntity?.name === e.name)
                ? 'bg-[#E9FBF7] text-[#0F766E] border border-[#0D9488]/30 shadow-sm'
                : 'bg-white text-[#5E6582] hover:text-[#120A2E] border border-[#E6DFFF]'
            }`}
          >
            {e.name} ({e.tracks.length})
          </button>
        ))}
      </div>

      {/* 3. Fiche Financière & Tableau des Redevances */}
      {activeEntity && (
        <div className="space-y-4">
          <EntityPayoutCard
            entityName={activeEntity.name}
            entityType={scope}
            totalPlays={totalPlays}
            grossRevenue={grossRevenue}
            masterShare={masterShare}
            bugadaShare={bugadaShare}
            taxDgi={taxDgi}
            onEmitStatement={() => onToast(`Relevé certifié officiel émis pour ${activeEntity.name} (Modèle 60/40).`)}
            onOrderPayout={() => onToast(`Ordre de virement direct ordonnancé (${masterShare.toLocaleString('fr-FR')} FCFA).`)}
          />

          <EntityTracksRevenueTable
            tracks={activeEntity.tracks}
            onSelectTrack={onSelectTrack}
          />
        </div>
      )}
    </div>
  );
};

