import React from 'react';
import { Check, ShieldCheck, Sparkles } from 'lucide-react';
import type { GabonSubscriptionPass } from '../../../services/offlineStreamTracker';
import { UNIFIED_PLANS } from '../../../shared/constants/plans.config';

interface PassOption {
  key: GabonSubscriptionPass;
  planId: 'PASS_24H' | 'PASS_7J' | 'PREMIUM_MENSUEL';
  title: string;
  duration: string;
  tokensCost: number;
  features: string[];
}

const PASS_CATALOGUE: PassOption[] = [
  {
    key: 'PASS_JOURNALIER',
    planId: 'PASS_24H',
    title: UNIFIED_PLANS.PASS_24H.label,
    duration: '24 heures d’accès',
    tokensCost: UNIFIED_PLANS.PASS_24H.tokenCost ?? 50,
    features: ['Accès sans pub 24h', '10 titres hors-ligne chiffrés', 'Qualité Standard'],
  },
  {
    key: 'PASS_JOURNALIER',
    planId: 'PASS_7J',
    title: UNIFIED_PLANS.PASS_7J.label,
    duration: '7 jours complets',
    tokensCost: UNIFIED_PLANS.PASS_7J.tokenCost ?? 150,
    features: ['Écoute continue sans pub', '25 titres hors-ligne chiffrés', '1 vote quotidien Awards'],
  },
  {
    key: 'PASS_MENSUEL_HEBDO',
    planId: 'PREMIUM_MENSUEL',
    title: UNIFIED_PLANS.PREMIUM_MENSUEL.label,
    duration: '30 jours complets',
    tokensCost: UNIFIED_PLANS.PREMIUM_MENSUEL.tokenCost ?? 500,
    features: ['Écoutes certifiées 1.0 ECG', 'Coffre hors-ligne illimité', 'Qualité Hi-Res 256k'],
  },
];

export interface UserPassRedemptionListProps {
  userBalance: number;
  currentActivePass?: GabonSubscriptionPass;
  isRedeeming: boolean;
  onRedeemPass: (passKey: GabonSubscriptionPass, cost: number) => void;
}

export const UserPassRedemptionList: React.FC<UserPassRedemptionListProps> = ({
  userBalance,
  currentActivePass,
  isRedeeming,
  onRedeemPass,
}) => {
  return (
    <div className="space-y-3">
      <div className="p-3 rounded-xl bg-[#F4F5FA] border border-[#F59E0B]/40 flex items-center justify-between text-xs">
        <span className="text-[#5E6582]">Modèle 100 % financé par les campagnes labels</span>
        <span className="font-mono font-bold text-[#D97706]">
          {userBalance.toLocaleString('fr-FR')} jetons dispo
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {PASS_CATALOGUE.map((p) => {
          const isActive =
            (p.planId === 'PREMIUM_MENSUEL' && currentActivePass === 'PASS_MENSUEL_HEBDO') ||
            (p.planId === 'PASS_7J' && currentActivePass === 'PASS_JOURNALIER');
          const canAfford = userBalance >= p.tokensCost;

          return (
            <div
              key={p.planId}
              className={`p-3.5 rounded-2xl border transition flex flex-col justify-between gap-3 ${
                isActive
                  ? 'bg-[#E9FBF7] border-emerald-400'
                  : 'bg-white border-[#E2E5F1]'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <h4 className="font-extrabold text-[#2E2A68] text-xs">{p.title}</h4>
                  {isActive && (
                    <span className="px-2 py-0.5 rounded-full bg-[#E9FBF7] text-[#0F766E] text-xs font-bold flex items-center gap-1">
                      <Check className="w-3 h-3" aria-hidden="true" /> Actif
                    </span>
                  )}
                </div>
                <div className="text-xs font-mono text-[#D97706] font-bold">
                  {p.tokensCost.toLocaleString('fr-FR')} jetons
                </div>
                <p className="text-xs text-[#3F445C]">{p.duration}</p>
                <ul className="text-xs text-[#5E6582] space-y-1 pt-1.5 border-t border-[#E2E5F1]">
                  {p.features.map((feat, i) => (
                    <li key={i} className="flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488] shrink-0" aria-hidden="true" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={isActive || !canAfford || isRedeeming}
                onClick={() => onRedeemPass(p.key, p.tokensCost)}
                className={`w-full min-h-[44px] py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                  isActive
                    ? 'bg-[#E9FBF7] text-[#0F766E] opacity-70 cursor-default'
                    : canAfford
                      ? 'bg-[#5448EE] hover:bg-[#c0172c] text-white cursor-pointer'
                      : 'bg-[#F4F5FA] text-[#5E6582] opacity-60 cursor-not-allowed'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isActive
                    ? 'Déjà Actif'
                    : canAfford
                      ? `Débloquer (${p.tokensCost} JTN)`
                      : `Manque ${p.tokensCost - userBalance} JTN`}
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
