import React, { useState } from 'react';
import { X, Coins, CreditCard, History, Gift, Sparkles } from 'lucide-react';
import {
  getOrCreateUserWallet,
  getUserLedgerHistory,
  applyTokenTransaction,
} from '../services/token-ledger.service';
import { getDailyStreakInfo } from '../services/recurring-reward.service';
import { RecurringRewardModal } from './RecurringRewardModal';
import { UserPassRedemptionList } from './UserPassRedemptionList';
import { UserTokenHistoryList } from './UserTokenHistoryList';
import type { GabonSubscriptionPass } from '../../../services/offlineStreamTracker';

export interface UserTokenWalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  currentActivePass?: GabonSubscriptionPass;
  onPassRedeemed?: (passKey: GabonSubscriptionPass) => void;
  onToast: (msg: string, dotColor?: string) => void;
}

export const UserTokenWalletModal: React.FC<UserTokenWalletModalProps> = ({
  isOpen,
  onClose,
  userId,
  currentActivePass,
  onPassRedeemed,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<'PASS' | 'HISTORY'>('PASS');
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [isRecurringRewardModalOpen, setIsRecurringRewardModalOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  if (!isOpen) return null;

  const wallet = getOrCreateUserWallet(userId || 'anon_user');
  const history = getUserLedgerHistory(userId || 'anon_user');

  const handleRedeemPass = (passKey: GabonSubscriptionPass, cost: number) => {
    setIsRedeeming(true);
    const tx = applyTokenTransaction({
      idempotencyKey: `redeem-${userId}-${passKey}-${Date.now()}`,
      sourceBucket: 'USER_WALLET',
      destinationBucket: 'SUBSCRIPTION_RESERVE',
      amountTokens: cost,
      userId,
      reason: 'PLAN_REDEMPTION',
      referenceNote: `Déblocage 100% Jetons : ${passKey === 'PASS_JOURNALIER' ? 'Pass 7 Jours' : 'Pass Mensuel'}`,
    });

    setIsRedeeming(false);
    if (!tx.success) {
      onToast(tx.error || 'Erreur lors du déblocage', 'bg-rose-500');
      return;
    }

    setRefreshKey((k) => k + 1);
    onToast(`Pass activé (-${cost} jetons)`, 'bg-emerald-400');
    if (onPassRedeemed) onPassRedeemed(passKey);
  };

  return (
    <div
      key={refreshKey}
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      className="fixed inset-0 z-[170] bg-[#F2EEFF]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-fade-in"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Mon Portefeuille de Jetons"
        className="w-full max-w-lg rounded-2xl bg-white border border-[#DBD2FA] p-4 sm:p-5 space-y-4 shadow-2xl text-xs text-[#120A2E]"
      >
        <div className="flex items-center justify-between border-b border-[#E6DFFF] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#FEF6E4] border border-[#F59E0B]/40 flex items-center justify-center text-[#D97706]">
              <Coins className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-[#4C22B8] flex items-center gap-1.5">
                <span>Mon Portefeuille de Jetons</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#FEF6E4] text-[#B45309] font-mono">Modèle A</span>
              </h3>
              <p className="text-[11px] text-[#3F445C]">Financé à 100% par les labels pour débloquer vos abonnements.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-7 h-7 rounded-full bg-[#F2EEFF] text-[#120A2E] flex items-center justify-center cursor-pointer hover:bg-[#EAE2FF] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] text-center">
          <div>
            <span className="text-[10px] text-[#5E6582] block">Solde Disponible</span>
            <span className="text-base font-extrabold font-mono text-[#D97706]">{wallet.availableBalanceTokens.toLocaleString()}</span>
          </div>
          <div className="border-x border-[#E6DFFF]">
            <span className="text-[10px] text-[#5E6582] block">Gains Missions</span>
            <span className="text-base font-extrabold font-mono text-[#0D9488]">{wallet.lifetimeEarnedTokens.toLocaleString()}</span>
          </div>
          <div>
            <span className="text-[10px] text-[#5E6582] block">Dépenses Pass</span>
            <span className="text-base font-extrabold font-mono text-[#120A2E]">{wallet.lifetimeSpentTokens.toLocaleString()}</span>
          </div>
        </div>

        {/* Bannière d'accès rapide au Voucher Quotidien */}
        {(() => {
          const streakInfo = getDailyStreakInfo(userId || 'anon_user');
          return (
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-gradient-to-r from-[#DE1B34]/15 via-amber-400/15 to-transparent border border-[#F59E0B]/40">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[#FEF6E4] text-[#D97706] flex items-center justify-center shrink-0">
                  <Gift className="w-3.5 h-3.5" />
                </div>
                <div>
                  <span className="font-bold text-xs text-[#120A2E] block">
                    Voucher Fidélité Quotidien
                  </span>
                  <span className="text-[10px] text-[#5E6582]">
                    {streakInfo.canClaimToday
                      ? `Prêt à réclamer : +${streakInfo.currentTier.tokens} Jetons`
                      : `Série J${streakInfo.effectiveDay} active • Prochain drop dans ${streakInfo.formattedCountdown}`}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsRecurringRewardModalOpen(true)}
                className={`px-2.5 py-1.5 rounded-lg font-bold text-[11px] transition cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  streakInfo.canClaimToday
                    ? 'bg-gradient-to-r from-[#DE1B34] to-[#F59E0B] text-white shadow-md hover:opacity-95'
                    : 'bg-[#F2EEFF] hover:bg-[#EAE2FF] text-[#120A2E]'
                }`}
              >
                {streakInfo.canClaimToday && <Sparkles className="w-3 h-3 text-[#B45309]" />}
                <span>{streakInfo.canClaimToday ? `Réclamer (+${streakInfo.currentTier.tokens})` : 'Voir Ticket'}</span>
              </button>
            </div>
          );
        })()}

        <div className="flex rounded-xl bg-[#F7F4FF] p-1 border border-[#E6DFFF] gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('PASS')}
            className={`flex-1 py-1.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition ${
              activeTab === 'PASS' ? 'bg-[#681BFF] text-white shadow-sm' : 'text-[#5E6582] hover:text-[#120A2E]'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Débloquer un Pass</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('HISTORY')}
            className={`flex-1 py-1.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition ${
              activeTab === 'HISTORY' ? 'bg-[#681BFF] text-white shadow-sm' : 'text-[#5E6582] hover:text-[#120A2E]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Historique ({history.length})</span>
          </button>
        </div>

        {activeTab === 'PASS' ? (
          <UserPassRedemptionList
            userBalance={wallet.availableBalanceTokens}
            currentActivePass={currentActivePass}
            isRedeeming={isRedeeming}
            onRedeemPass={handleRedeemPass}
          />
        ) : (
          <UserTokenHistoryList history={history} />
        )}

        <RecurringRewardModal
          isOpen={isRecurringRewardModalOpen}
          onClose={() => {
            setIsRecurringRewardModalOpen(false);
            setRefreshKey((k) => k + 1);
          }}
          userId={userId || 'anon_user'}
          onToast={onToast}
        />
      </div>
    </div>
  );
};

