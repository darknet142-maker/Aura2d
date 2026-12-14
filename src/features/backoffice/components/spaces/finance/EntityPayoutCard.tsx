import React from 'react';
import { DollarSign, ShieldCheck, CheckCircle2, FileText, Send } from 'lucide-react';

export interface EntityPayoutCardProps {
  entityName: string;
  entityType: 'ARTIST' | 'LABEL' | 'ALBUM';
  totalPlays: number;
  grossRevenue: number;
  masterShare: number;
  bugadaShare: number;
  taxDgi: number;
  onEmitStatement: () => void;
  onOrderPayout: () => void;
}

export const EntityPayoutCard: React.FC<EntityPayoutCardProps> = ({
  entityName, entityType, totalPlays, grossRevenue,
  masterShare, bugadaShare, taxDgi, onEmitStatement, onOrderPayout,
}) => {
  return (
    <div className="p-4 rounded-2xl bg-white border border-[#E2E5F1] shadow-[0_8px_24px_-10px_rgba(8,5,27,0.10)] space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E5F1] pb-2.5">
        <div>
          <span className="text-[10px] font-mono text-[#0D9488] uppercase tracking-wider font-bold">
            {entityType === 'ARTIST' ? 'Fiche Financière Artiste' : entityType === 'LABEL' ? 'Fiche Financière Maison de Production' : 'Fiche Projet'}
          </span>
          <h3 className="text-base font-extrabold text-[#2E2A68]">{entityName}</h3>
          <span className="text-[10px] font-mono text-[#5E6582]">
            {totalPlays.toLocaleString('fr-FR')} streams certifiés • Modèle 60/40 Broadcast
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onEmitStatement}
            className="px-3 py-1.5 rounded-xl bg-[#EEF0F8] hover:bg-[#E4E7F4] border border-[#D5DAEE] text-[#08051B] text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer transition"
          >
            <FileText className="w-3.5 h-3.5 text-[#0284C7]" />
            <span>Relevé Certifié</span>
          </button>
          <button
            type="button"
            onClick={onOrderPayout}
            className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#080A0F] text-xs font-mono font-extrabold flex items-center gap-1.5 cursor-pointer shadow-md shadow-emerald-500/25 transition"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Ordonnancer Paie</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
        <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1]">
          <span className="text-[10px] font-mono text-[#5E6582] uppercase block">Brut Généré</span>
          <span className="text-base font-mono font-extrabold text-[#08051B]">
            {grossRevenue.toLocaleString('fr-FR')} F
          </span>
          <span className="text-[9.5px] font-mono text-[#0D9488] block">100% Recettes</span>
        </div>

        <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1]">
          <span className="text-[10px] font-mono text-[#5E6582] uppercase block">Part Master (48%)</span>
          <span className="text-base font-mono font-extrabold text-[#0D9488]">
            {masterShare.toLocaleString('fr-FR')} F
          </span>
          <span className="text-[9.5px] font-mono text-[#5E6582] block">Net Ayant-Droit</span>
        </div>

        <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1]">
          <span className="text-[10px] font-mono text-[#5E6582] uppercase block">BUGADA (12%)</span>
          <span className="text-base font-mono font-extrabold text-[#D97706]">
            {bugadaShare.toLocaleString('fr-FR')} F
          </span>
          <span className="text-[9.5px] font-mono text-[#5E6582] block">Auteurs/Compositeurs</span>
        </div>

        <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1]">
          <span className="text-[10px] font-mono text-[#5E6582] uppercase block">Retenue DGI (9.5%)</span>
          <span className="text-base font-mono font-extrabold text-red-400">
            {taxDgi.toLocaleString('fr-FR')} F
          </span>
          <span className="text-[9.5px] font-mono text-[#5E6582] block">Fisc Gabonais</span>
        </div>
      </div>
    </div>
  );
};

