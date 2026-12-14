import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Zap, Play, CheckCircle2, Coins, ShieldCheck, ArrowRight } from 'lucide-react';
import { SPRING_SNAPPY } from '../../../shared/ui/springMotion';
import { getSponsorCampaigns } from '../../tokens/services/sponsor-campaign.service';
import { hasUserCompletedCampaign } from '../../tokens/services/mission-execution.service';
import { getOrCreateUserWallet } from '../../tokens/services/token-ledger.service';

export interface CentralMissionsTabProps {
  currentUser?: { id: string; name?: string } | null;
  catalogue: { tracks: { id: string; [key: string]: any }[] }[];
  onPlayOrToggleTrack: (albumIdx: number, trackIdx: number) => void;
  onOpenWalletModal: () => void;
  onCloseCentral?: () => void;
}

export const CentralMissionsTab: React.FC<CentralMissionsTabProps> = ({
  currentUser, catalogue, onPlayOrToggleTrack, onOpenWalletModal, onCloseCentral,
}) => {
  const [filter, setFilter] = useState<'ALL' | 'AVAILABLE' | 'COMPLETED'>('ALL');
  const userId = currentUser?.id || 'usr-default';
  const wallet = getOrCreateUserWallet(userId);
  const campaigns = getSponsorCampaigns('ACTIVE');

  const filteredCampaigns = campaigns.filter((c) => {
    const isDone = hasUserCompletedCampaign(userId, c.id);
    return filter === 'AVAILABLE' ? !isDone : filter === 'COMPLETED' ? isDone : true;
  });

  const availableCount = campaigns.filter((c) => !hasUserCompletedCampaign(userId, c.id)).length;

  const handleLaunchMission = (targetTrackId?: string) => {
    if (!targetTrackId) return;
    for (let aIdx = 0; aIdx < catalogue.length; aIdx++) {
      const tIdx = catalogue[aIdx].tracks.findIndex((t) => t.id === targetTrackId);
      if (tIdx !== -1) {
        onPlayOrToggleTrack(aIdx, tIdx);
        onCloseCentral?.();
        break;
      }
    }
  };

  return (
    <div className="space-y-3 pr-0.5 text-xs text-[#120A2E]">
      {/* En-tête */}
      <div className="p-3.5 rounded-2xl bg-white border border-[#E6DFFF] shadow-[0_8px_24px_-10px_rgba(8,5,27,0.10)] flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-xl bg-[#FEF6E4] text-[#D97706] border border-[#F59E0B]/40">
              <Zap className="w-4 h-4 fill-amber-400" />
            </div>
            <h2 className="text-sm font-mono font-bold text-[#120A2E]">
              Missions sponsorisées
            </h2>
          </div>
          <p className="text-[10.5px] font-mono text-[#3F445C] mt-0.5">
            Financé à 100% par les labels • Gagnez des jetons pour débloquer vos pass
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenWalletModal}
          className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FEF6E4] hover:bg-[#FDEBC2] border border-[#F59E0B]/40 text-[#B45309] font-mono text-xs font-bold cursor-pointer transition"
        >
          <Coins className="w-3.5 h-3.5" />
          <span>{wallet.availableBalanceTokens.toLocaleString('fr-FR')} JTN</span>
          <ArrowRight className="w-3 h-3 text-[#5E6582]" />
        </button>
      </div>

      {/* Filtres */}
      <div className="flex items-center gap-1.5 bg-[#F2EEFF] p-1 rounded-xl border border-[#E6DFFF] text-[11px] font-mono">
        {(['ALL', 'AVAILABLE', 'COMPLETED'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setFilter(mode)}
            className={`px-3 py-1.5 rounded-lg cursor-pointer transition ${
              filter === mode ? 'bg-amber-500 text-[#080A0F] font-bold shadow-sm' : 'text-[#5E6582] hover:text-[#120A2E]'
            }`}
          >
            {mode === 'ALL' ? `Toutes (${campaigns.length})` : mode === 'AVAILABLE' ? `Disponibles (${availableCount})` : `Accomplies (${campaigns.length - availableCount})`}
          </button>
        ))}
      </div>

      {/* Liste de cartes */}
      <div className="space-y-2">
        {filteredCampaigns.length === 0 ? (
          <div className="p-6 text-center rounded-2xl bg-white border border-[#E6DFFF] text-[#5E6582] font-mono">
            Aucune mission dans cette catégorie.
          </div>
        ) : (
          filteredCampaigns.map((c) => {
            const isDone = hasUserCompletedCampaign(userId, c.id);
            return (
              <div key={c.id} className="depth-3d-parent py-0.5">
                <div
                  style={{
                    '--card-glow': 'rgba(245, 158, 11, 0.3)',
                  } as React.CSSProperties}
                  className="depth-3d-card p-3 rounded-2xl bg-white border border-[#E6DFFF] hover:border-[#F59E0B]/40 flex flex-wrap items-center justify-between gap-3 select-none cursor-pointer"
                >
                  <div className="depth-3d-glass" />
                  <div className="depth-3d-content min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-xs text-[#120A2E] truncate">{c.title}</span>
                      <span className="px-1.5 py-0.5 rounded-md bg-[#FEF6E4] text-[#B45309] font-mono font-bold text-[9.5px] border border-[#F59E0B]/40 shrink-0">
                        +{c.rewardPerMission} JTN
                      </span>
                    </div>
                    <p className="text-[10px] font-mono text-[#3F445C] truncate mt-0.5">
                      {c.targetArtistName} • Condition : 30 secondes d&apos;écoute ECG
                    </p>
                  </div>

                  <div className="depth-3d-actions shrink-0">
                    {isDone ? (
                      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E9FBF7] text-[#0D9488] font-mono text-[10px] font-bold border border-[#0D9488]/30">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Récompensé</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleLaunchMission(c.targetTrackId)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#080A0F] font-mono text-xs font-black shadow-md cursor-pointer transition active:scale-95"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Écouter 30s &amp; Gagner</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Note d'éthique */}
      <div className="p-2.5 rounded-xl bg-[#E9FBF7] border border-emerald-500/20 flex items-center justify-between gap-2 text-[10px] font-mono text-[#0D9488]">
        <div className="flex items-center gap-1.5 min-w-0">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Streams sponsorisés 100% financés par les labels (Exclus de la BUGADA).</span>
        </div>
        <button type="button" onClick={onOpenWalletModal} className="text-[#120A2E] hover:underline shrink-0 font-bold">
          Pass →
        </button>
      </div>
    </div>
  );
};
