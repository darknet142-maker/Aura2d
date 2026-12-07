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
      <div className="p-3 rounded-xl bg-[#080A0F] border border-amber-400/25 flex items-center justify-between text-xs">
        <span className="text-[#A3A9BA]">Modèle 100 % financé par les campagnes labels</span>
        <span className="font-mono font-bold text-amber-400">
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
                  ? 'bg-emerald-500/10 border-emerald-400'
                  : 'bg-[#0D1017] border-white/10'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <h4 className="font-extrabold text-[#F5F2EB] text-xs">{p.title}</h4>
                  {isActive && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold flex items-center gap-1">
                      <Check className="w-3 h-3" aria-hidden="true" /> Actif
                    </span>
                  )}
                </div>
                <div className="text-xs font-mono text-amber-400 font-bold">
                  {p.tokensCost.toLocaleString('fr-FR')} jetons
                </div>
                <p className="text-xs text-[#A3A9BA]">{p.duration}</p>
                <ul className="text-xs text-[#A3A9BA] space-y-1 pt-1.5 border-t border-white/10">
                  {p.features.map((feat, i) => (
                    <li key={i} className="flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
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
                    ? 'bg-emerald-500/20 text-emerald-300 opacity-70 cursor-default'
                    : canAfford
                      ? 'bg-[#DE1B34] hover:bg-[#c0172c] text-[#F5F2EB] cursor-pointer'
                      : 'bg-white/5 text-[#A3A9BA] opacity-60 cursor-not-allowed'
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
