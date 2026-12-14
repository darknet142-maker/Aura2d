import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Zap, Coins, Play, CheckCircle2, ShieldCheck } from 'lucide-react';
import { SPRING_SNAPPY } from '../../../shared/ui/springMotion';
import { getSponsorCampaigns } from '../services/sponsor-campaign.service';
import { hasUserCompletedCampaign } from '../services/mission-execution.service';

export interface SponsoredMissionsModalProps {
  isOpen: boolean;
  userId: string;
  onClose: () => void;
  onPlayTrackById: (trackId?: string) => void;
  onOpenWalletModal: () => void;
}

export const SponsoredMissionsModal: React.FC<SponsoredMissionsModalProps> = ({
  isOpen,
  userId,
  onClose,
  onPlayTrackById,
  onOpenWalletModal,
}) => {
  if (!isOpen) return null;

  const campaigns = getSponsorCampaigns('ACTIVE');

  return (
    <AnimatePresence>
      <div
        onClick={onClose}
        className="fixed inset-0 z-[160] bg-[#EEF0F8]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-fade-in"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          transition={SPRING_SNAPPY}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-lg rounded-2xl bg-white border border-[#D5DAEE] p-4 sm:p-5 space-y-4 shadow-2xl text-xs text-[#08051B]"
        >
          {/* En-tête */}
          <div className="flex items-center justify-between border-b border-[#E2E5F1] pb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-[#FEF6E4] text-[#D97706] border border-[#F59E0B]/40">
                <Zap className="w-4 h-4 fill-amber-400" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold uppercase font-mono tracking-wider text-[#2E2A68]">
                  Missions Sponsorisées &amp; Jetons
                </h3>
                <p className="text-[10px] font-mono text-[#3F445C]">
                  Financé 100% par les labels • Gagnez des jetons pour vos Pass
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#5E6582] hover:text-[#08051B] bg-[#F4F5FA] hover:bg-[#E4E7F4] transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Bannière éthique */}
          <div className="p-2.5 rounded-xl bg-[#E9FBF7] border border-emerald-500/20 flex items-center gap-2 text-[10px] font-mono text-[#0D9488]">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Modèle A : Les auditeurs ne paient aucun jeton. Seuls les labels financent les campagnes.</span>
          </div>

          {/* Liste des campagnes */}
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {campaigns.length === 0 ? (
              <div className="p-6 text-center text-[#5E6582] font-mono text-xs">
                Aucune mission active pour le moment.
              </div>
            ) : (
              campaigns.map((c) => {
                const completed = hasUserCompletedCampaign(userId, c.id);
                return (
                  <div
                    key={c.id}
                    className="p-3 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] hover:border-[#F59E0B]/40 flex items-center justify-between gap-3 transition"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-[#08051B] truncate">
                          {c.title}
                        </span>
                        <span className="px-1.5 py-0.2 rounded text-[9.5px] font-mono font-bold bg-[#FEF6E4] text-[#B45309] border border-[#F59E0B]/40 shrink-0">
                          +{c.rewardPerMission} JTN
                        </span>
                      </div>
                      <p className="text-[10px] font-mono text-[#3F445C] truncate mt-0.5">
                        {c.targetArtistName} • Condition : 30 secondes d&apos;écoute ECG
                      </p>
                    </div>

                    <div className="shrink-0">
                      {completed ? (
                        <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#E9FBF7] text-[#0D9488] font-mono text-[10px] font-bold border border-[#0D9488]/30">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Récompensé</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onPlayTrackById(c.targetTrackId);
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#080A0F] font-mono text-[10.5px] font-black shadow-md cursor-pointer transition active:scale-95"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Écouter 30s</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Pied de page */}
          <div className="pt-2 border-t border-[#E2E5F1] flex items-center justify-between">
            <span className="text-[10px] font-mono text-[#5E6582]">
              1 Pass 24h = 50 JTN • 1 Pass 30j = 200 JTN
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWalletModal();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EEF0F8] hover:bg-[#E4E7F4] text-[#08051B] font-mono text-[10.5px] font-bold border border-[#E2E5F1] cursor-pointer transition"
            >
              <Coins className="w-3.5 h-3.5 text-[#D97706]" />
              <span>Voir mon portefeuille</span>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

