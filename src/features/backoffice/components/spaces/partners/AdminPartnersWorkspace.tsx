import React, { useState } from 'react';
import { Building2, Coins, ShieldCheck, Activity } from 'lucide-react';
import { CampaignsListTable } from './CampaignsListTable';
import { CampaignDetailCard } from './CampaignDetailCard';
import { AdminPartnerPortalsPanel } from './AdminPartnerPortalsPanel';
import { AdminCreateCampaignModal } from '../../AdminCreateCampaignModal';
import { getSponsorCampaigns, getSponsorAccounts, type SponsorCampaign } from '../../../../tokens';
import type { ReturnTypeUseDropPlatformController } from '../../../../listener/hooks/useDropPlatformController';

export interface AdminPartnersWorkspaceProps {
  ctrl: ReturnTypeUseDropPlatformController;
}

export const AdminPartnersWorkspace: React.FC<AdminPartnersWorkspaceProps> = ({ ctrl }) => {
  const [workspaceTab, setWorkspaceTab] = useState<'PORTALS' | 'SPONSORS'>('PORTALS');
  const [campaigns, setCampaigns] = useState<SponsorCampaign[]>(() => getSponsorCampaigns());
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(() => campaigns[0]?.id || null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const selectedCampaign = campaigns.find((c) => c.id === selectedCampaignId) || campaigns[0] || null;

  const handleToggleStatus = (campId: string) => {
    setCampaigns((prev) =>
      prev.map((c) => (c.id === campId ? { ...c, status: c.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE' } : c))
    );
    ctrl.pushNotification('Statut Campagne Modifié', 'La campagne a été basculée dans le grand livre.', 'COMMUNITY');
  };

  const handleAdjustBudget = () => {
    ctrl.pushNotification('Ajustement Budgétaire', 'Console d’allocation de jetons sponsors B2B activée.', 'COMMUNITY');
  };

  const handleCampaignCreated = (budget: number) => {
    setCampaigns(getSponsorCampaigns());
    ctrl.pushNotification('Campagne Réservée', `${budget.toLocaleString('fr-FR')} jetons engagés et missions actives.`, 'COMMUNITY');
  };

  const activeCount = campaigns.filter((c) => c.status === 'ACTIVE').length;
  const totalEscrow = campaigns.reduce((acc, c) => acc + (c.reservedTokens || c.totalBudgetTokens || 0), 0);

  return (
    <div className="flex flex-col gap-4 w-full font-mono text-xs">
      {/* Sélecteur principal : Portails Privés Artistes/Labels vs Campagnes Sponsors B2B */}
      <div className="flex flex-wrap items-center gap-2 pb-1 border-b border-[#E2E5F1]">
        <button
          type="button"
          onClick={() => setWorkspaceTab('PORTALS')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-extrabold cursor-pointer transition ${
            workspaceTab === 'PORTALS'
              ? 'bg-[#ECFAFE] border-sky-400/60 text-[#08051B] shadow-md shadow-sky-500/15'
              : 'bg-white border-[#E2E5F1] text-[#5E6582] hover:text-[#08051B]'
          }`}
        >
          <Building2 className="w-4 h-4 text-[#0284C7]" />
          <span>Portails Artistes &amp; Labels (/studio)</span>
        </button>
        <button
          type="button"
          onClick={() => setWorkspaceTab('SPONSORS')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-extrabold cursor-pointer transition ${
            workspaceTab === 'SPONSORS'
              ? 'bg-[#FEF6E4] border-[#F59E0B]/45 text-[#08051B] shadow-md shadow-amber-400/15'
              : 'bg-white border-[#E2E5F1] text-[#5E6582] hover:text-[#08051B]'
          }`}
        >
          <Coins className="w-4 h-4 text-[#D97706]" />
          <span>Campagnes Sponsors B2B (Modèle A)</span>
        </button>
      </div>

      {workspaceTab === 'PORTALS' ? (
        <AdminPartnerPortalsPanel
          onRefreshCatalog={() => ctrl.refreshAllCloudData?.()}
          onToast={(title, msg) => ctrl.pushNotification(title, msg, 'COMMUNITY')}
        />
      ) : (
        <>
          {/* 1. Barre de Télémétrie Escrow Partenaires (Calme & Studio Broadcast) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-white border border-[#E2E5F1] shadow-[0_8px_24px_-10px_rgba(8,5,27,0.10)]">
            <div className="p-3 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] flex flex-col justify-between">
              <div className="flex items-center justify-between text-[#5E6582] text-[10px] uppercase">
                <span className="flex items-center gap-1.5 text-[#D97706] font-semibold">
                  <Coins className="w-3.5 h-3.5" />
                  Pool Escrow Partenaires
                </span>
                <span className="text-[#5E6582] text-[9.5px]">100% Sponsorisé</span>
              </div>
              <span className="text-xl font-extrabold text-[#08051B] my-1 tabular-nums">
                {totalEscrow.toLocaleString('fr-FR')} JTN
              </span>
              <span className="text-[9.5px] text-[#5E6582]">
                Financé exclusivement par labels &amp; producteurs
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] flex flex-col justify-between">
              <div className="flex items-center justify-between text-[#5E6582] text-[10px] uppercase">
                <span className="flex items-center gap-1.5 text-[#0D9488] font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Modèle A Certifié
                </span>
                <span className="text-[#0D9488]/80 text-[9.5px]">Conforme</span>
              </div>
              <p className="text-xs font-bold text-[#3F445C] my-1">
                Zéro Achat Utilisateur • Zéro Cashout
              </p>
              <span className="text-[9.5px] text-[#5E6582]">
                Déblocage d&apos;abonnements 100% en jetons
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] flex flex-col justify-between">
              <div className="flex items-center justify-between text-[#5E6582] text-[10px] uppercase">
                <span className="flex items-center gap-1.5 text-[#0284C7] font-semibold">
                  <Activity className="w-3.5 h-3.5" />
                  Missions ECG
                </span>
                <span className="text-[#0D9488] font-bold">{activeCount} actives</span>
              </div>
              <span className="text-xl font-extrabold text-[#08051B] my-1 tabular-nums">
                30s Écoute Validée
              </span>
              <span className="text-[9.5px] text-[#5E6582]">
                Streams sponsorisés hors assiette BUGADA
              </span>
            </div>
          </div>

          {/* 2. Fiche Détaillée Campagne */}
          {selectedCampaign && (
            <CampaignDetailCard
              campaign={selectedCampaign}
              onToggleStatus={handleToggleStatus}
              onAdjustBudget={handleAdjustBudget}
            />
          )}

          {/* 3. Répertoire des Campagnes */}
          <CampaignsListTable
            campaigns={campaigns}
            selectedCampaignId={selectedCampaign?.id || null}
            onSelectCampaign={(c) => setSelectedCampaignId(c.id)}
            onCreateCampaign={() => setIsModalOpen(true)}
          />

          <AdminCreateCampaignModal
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            sponsors={getSponsorAccounts()}
            allTracksFlat={ctrl.allTracksFlat}
            onCreated={handleCampaignCreated}
            onToast={(msg) => ctrl.pushNotification('Sponsors', msg, 'COMMUNITY')}
          />
        </>
      )}
    </div>
  );
};
