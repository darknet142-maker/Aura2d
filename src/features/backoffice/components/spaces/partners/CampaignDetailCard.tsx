import React, { useState } from 'react';
import { Target, Pause, Play, BarChart3, Users } from 'lucide-react';
import { CampaignParticipantsList } from './CampaignParticipantsList';
import type { SponsorCampaign } from '../../../../tokens';

export interface CampaignDetailCardProps {
  campaign: SponsorCampaign;
  onToggleStatus: (campaignId: string) => void;
  onAdjustBudget: (campaignId: string) => void;
}

export const CampaignDetailCard: React.FC<CampaignDetailCardProps> = ({
  campaign,
  onToggleStatus,
  onAdjustBudget,
}) => {
  const [viewTab, setViewTab] = useState<'METRICS' | 'AUDITORS'>('METRICS');
  const percent = campaign.totalBudgetTokens > 0
    ? Math.round((campaign.distributedTokens / campaign.totalBudgetTokens) * 100)
    : 0;
  const remaining = Math.max(0, campaign.totalBudgetTokens - campaign.distributedTokens);
  const completions = Math.round(campaign.distributedTokens / (campaign.rewardPerMission || 150));

  return (
    <div className="p-4 rounded-2xl bg-white border border-[#E2E5F1] shadow-[0_8px_24px_-10px_rgba(8,5,27,0.10)] space-y-3 font-mono">
      {/* Header Fiche Campagne */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#E2E5F1] pb-3">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 text-[#D97706]" />
          <div>
            <h3 className="text-xs font-bold text-[#2E2A68]">
              Campagne : {campaign.title}
            </h3>
            <span className="text-[10px] text-[#5E6582]">
              ID: {campaign.id} • Label : {campaign.targetArtistName || 'Partenaire DROP'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleStatus(campaign.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${
              campaign.status === 'ACTIVE'
                ? 'bg-[#F4F5FA] hover:bg-[#E4E7F4] text-[#5E6582] hover:text-[#08051B] border border-[#E2E5F1]'
                : 'bg-[#E9FBF7] hover:bg-[#D2F7EE] text-[#0F766E] border border-[#0D9488]/30'
            }`}
          >
            {campaign.status === 'ACTIVE' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{campaign.status === 'ACTIVE' ? 'Suspendre' : 'Activer'}</span>
          </button>

          <button
            type="button"
            onClick={() => onAdjustBudget(campaign.id)}
            className="px-3 py-1.5 rounded-xl bg-[#F4F5FA] hover:bg-[#E4E7F4] border border-[#E2E5F1] text-[#08051B] text-xs font-semibold cursor-pointer transition"
          >
            Ajuster Budget
          </button>
        </div>
      </div>

      {/* Segmented Control Calme */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] w-fit text-xs">
        <button
          type="button"
          onClick={() => setViewTab('METRICS')}
          className={`px-3 py-1 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer transition ${
            viewTab === 'METRICS'
              ? 'bg-[#EEF0F8] text-[#08051B] shadow-sm'
              : 'text-[#5E6582] hover:text-[#08051B]'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Indicateurs &amp; Budget</span>
        </button>
        <button
          type="button"
          onClick={() => setViewTab('AUDITORS')}
          className={`px-3 py-1 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer transition ${
            viewTab === 'AUDITORS'
              ? 'bg-[#EEF0F8] text-[#08051B] shadow-sm'
              : 'text-[#5E6582] hover:text-[#08051B]'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Auditeurs Validés</span>
        </button>
      </div>

      {viewTab === 'METRICS' ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1]">
              <span className="text-[9.5px] text-[#5E6582] uppercase block">Budget Total</span>
              <span className="text-base font-extrabold text-[#08051B] tabular-nums">
                {campaign.totalBudgetTokens.toLocaleString('fr-FR')}
              </span>
              <span className="text-[9px] text-[#5E6582] block">JTN Alloués</span>
            </div>

            <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1]">
              <span className="text-[9.5px] text-[#5E6582] uppercase block">Distribué</span>
              <span className="text-base font-extrabold text-[#D97706] tabular-nums">
                {campaign.distributedTokens.toLocaleString('fr-FR')}
              </span>
              <span className="text-[9px] text-[#5E6582] block">{percent}% consommés</span>
            </div>

            <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1]">
              <span className="text-[9.5px] text-[#5E6582] uppercase block">Solde Restant</span>
              <span className="text-base font-extrabold text-[#08051B] tabular-nums">
                {remaining.toLocaleString('fr-FR')}
              </span>
              <span className="text-[9px] text-[#5E6582] block">JTN en réserve</span>
            </div>

            <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1]">
              <span className="text-[9.5px] text-[#5E6582] uppercase block">Missions Réussies</span>
              <span className="text-base font-extrabold text-[#0D9488] tabular-nums">
                {completions}
              </span>
              <span className="text-[9px] text-[#5E6582] block">+{campaign.rewardPerMission || 150} JTN / écoute</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-[#5E6582]">Consommation de l&apos;enveloppe</span>
              <span className="text-[#D97706] font-bold tabular-nums">{percent}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#EEF0F8] overflow-hidden">
              <div
                className="h-full bg-amber-400 rounded-full transition-all duration-300"
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>
        </div>
      ) : (
        <CampaignParticipantsList campaign={campaign} />
      )}
    </div>
  );
};
