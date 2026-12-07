import React, { useState } from 'react';
import { Award, CheckCircle2, Clock, Coins, Smartphone, X } from 'lucide-react';
import { DirectMobileMoneyForm, type MobileOperator } from './DirectMobileMoneyForm';
import { TokenUnlockForm } from './TokenUnlockForm';
import {
  SubscriptionPlanCard,
  type PlanTier,
  type PlanSpec,
} from './SubscriptionPlanCard';
import { recordNewSubscription } from '../services/subscription-store.service';
import { UNIFIED_PLANS } from '../../../shared/constants/plans.config';
import { AccessibleModal } from '../../../shared/ui/AccessibleModal';
import { useAuthStore } from '../../auth/stores/useAuthStore';

export type SubscriptionMode = 'DIRECT_PAID' | 'TOKEN_UNLOCK';
export type { PlanTier };

export interface SubscriptionCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  userBalance: number;
  onActivatePass: (planTier: PlanTier, method: 'DIRECT_PAID' | 'TOKEN_UNLOCK', reference: string) => void;
  onGoToMissions?: () => void;
}

const PLANS: PlanSpec[] = [
  {
    id: 'PASS_24H',
    title: UNIFIED_PLANS.PASS_24H.label,
    subtitle: 'Accès express 24h & Éco-Data',
    duration: '24 heures d’accès',
    priceFcfa: UNIFIED_PLANS.PASS_24H.priceFcfa,
    tokensCost: UNIFIED_PLANS.PASS_24H.tokenCost ?? 50,
    badge: 'Flash 24H',
    features: ['Accès illimité 24h', '10 titres hors-ligne chiffrés', 'Zéro engagement'],
  },
  {
    id: 'PASS_7J',
    title: UNIFIED_PLANS.PASS_7J.label,
    subtitle: 'Nomade & 25 titres hors-ligne',
    duration: '7 jours complets',
    priceFcfa: UNIFIED_PLANS.PASS_7J.priceFcfa,
    tokensCost: UNIFIED_PLANS.PASS_7J.tokenCost ?? 150,
    badge: 'Nomade • Hors-Ligne',
    features: ['25 titres hors-ligne chiffrés', 'Zéro coupure pub', 'Qualité Standard 128k'],
  },
  {
    id: 'PREMIUM_MENSUEL',
    title: UNIFIED_PLANS.PREMIUM_MENSUEL.label,
    subtitle: 'Studio Hi-Res & Illimité',
    duration: '30 jours complets',
    priceFcfa: UNIFIED_PLANS.PREMIUM_MENSUEL.priceFcfa,
    tokensCost: UNIFIED_PLANS.PREMIUM_MENSUEL.tokenCost ?? 500,
    badge: 'Recommandé • DROP',
    features: ['Téléchargements illimités', 'Qualité Hi-Res 256k', 'Streams certifiés 1.0 ECG'],
  },
];

export const SubscriptionCheckoutModal: React.FC<SubscriptionCheckoutModalProps> = ({
  isOpen,
  onClose,
  userBalance,
  onActivatePass,
  onGoToMissions,
}) => {
  const [selectedPlanId, setSelectedPlanId] = useState<PlanTier>('PREMIUM_MENSUEL');
  const [mode, setMode] = useState<SubscriptionMode>('DIRECT_PAID');
  const [receipt, setReceipt] = useState<{
    txnId: string;
    label: string;
    isPending: boolean;
    isSandboxMode?: boolean;
  } | null>(null);

  const authUser = useAuthStore((s) => s.user);
  const currentPlan = PLANS.find((p) => p.id === selectedPlanId) || PLANS[2];

  const handleSuccess = (
    ref: string,
    method: 'DIRECT_PAID' | 'TOKEN_UNLOCK',
    meta?: { operator?: MobileOperator; status?: 'PENDING' | 'CONFIRMED'; isSandboxMode?: boolean }
  ) => {
    const isPending = method === 'DIRECT_PAID' && meta?.status === 'PENDING';
    setReceipt({
      txnId: ref,
      label: isPending
        ? `Demande de paiement ${currentPlan.title} enregistrée (en attente de confirmation opérateur).`
        : `${currentPlan.title} activé et vérifié par le serveur.`,
      isPending,
      isSandboxMode: meta?.isSandboxMode,
    });

    const mappedMethod =
      method === 'TOKEN_UNLOCK'
        ? 'TOKEN_UNLOCKED'
        : meta?.operator === 'MOOV'
          ? 'MOOV_MONEY'
          : meta?.operator === 'CARD'
            ? 'CARD'
            : 'AIRTEL_MONEY';

    recordNewSubscription({
      userId: authUser?.id || 'guest',
      userName: authUser?.displayName || 'Auditeur DROP',
      planTitle: currentPlan.title,
      method: mappedMethod,
      amountFcfa: method === 'DIRECT_PAID' ? currentPlan.priceFcfa : 0,
      tokensCost: method === 'TOKEN_UNLOCK' ? currentPlan.tokensCost : undefined,
    });

    if (!isPending) {
      onActivatePass(currentPlan.id, method, ref);
    }
  };

  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={() => {
        setReceipt(null);
        onClose();
      }}
      title="Abonnements et Pass DROP"
      overlayClassName="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#080A0F]/85 backdrop-blur-md"
      contentClassName="relative w-full max-w-xl rounded-t-3xl sm:rounded-2xl bg-[#0D1017] border border-white/[0.12] shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] font-mono text-xs text-[#F5F2EB] focus:outline-none"
    >
      {/* 1. Header de Souscription */}
      <div className="flex items-center justify-between p-4 border-b border-white/[0.08] bg-[#080A0F]">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-[#DE1B34]/15 border border-[#DE1B34]/30 text-[#DE1B34]">
            <Award className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#F5F2EB]">
              Abonnements &amp; Pass DROP
            </h3>
            <p className="text-xs text-[#A3A9BA]">
              Paiement Direct (Airtel/Moov/Carte) ou Déblocage 100 % Jetons
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setReceipt(null);
            onClose();
          }}
          aria-label="Fermer la fenêtre d'abonnement"
          className="min-w-[44px] min-h-[44px] rounded-xl bg-white/5 hover:bg-white/15 text-[#F5F2EB] flex items-center justify-center cursor-pointer transition"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] overflow-y-auto space-y-4">
        {receipt ? (
          <div className="p-6 rounded-2xl bg-[#080A0F] border border-emerald-500/30 text-center space-y-3">
            <div
              className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto ${
                receipt.isPending
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-emerald-500/20 text-emerald-400'
              }`}
            >
              {receipt.isPending ? (
                <Clock className="w-6 h-6" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              )}
            </div>
            <h4 className="text-sm font-extrabold text-[#F5F2EB]">{receipt.label}</h4>
            <p className="text-xs text-[#A3A9BA]">
              Référence : <span className="font-bold text-emerald-300">{receipt.txnId}</span>
            </p>
            {receipt.isSandboxMode && (
              <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl p-2.5">
                Environnement Bac à Sable : la passerelle opérateur réelle n’est pas encore
                connectée ; l’activation finale requiert le webhook HMAC signé côté serveur.
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                setReceipt(null);
                onClose();
              }}
              className="mt-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#DE1B34] hover:bg-[#c0172c] text-[#F5F2EB] font-bold cursor-pointer transition"
            >
              Continuer l&apos;Écoute
            </button>
          </div>
        ) : (
          <>
            {/* 2. Sélection de Formule : 3 Cartes alignées UNIFIED_PLANS */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {PLANS.map((plan) => (
                <SubscriptionPlanCard
                  key={plan.id}
                  plan={plan}
                  isSelected={selectedPlanId === plan.id}
                  onSelect={() => setSelectedPlanId(plan.id)}
                />
              ))}
            </div>

            {/* 3. Sélecteur des Deux Modes d'Accès */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#080A0F] border border-white/10">
              <button
                type="button"
                onClick={() => setMode('DIRECT_PAID')}
                className={`min-h-[44px] p-2 rounded-lg font-bold flex items-center justify-center gap-2 cursor-pointer transition text-xs ${
                  mode === 'DIRECT_PAID'
                    ? 'bg-[#DE1B34] text-[#F5F2EB]'
                    : 'text-[#A3A9BA] hover:text-[#F5F2EB]'
                }`}
              >
                <Smartphone className="w-4 h-4" aria-hidden="true" />
                <span>Paiement Direct</span>
              </button>

              <button
                type="button"
                onClick={() => setMode('TOKEN_UNLOCK')}
                className={`min-h-[44px] p-2 rounded-lg font-bold flex items-center justify-center gap-2 cursor-pointer transition text-xs ${
                  mode === 'TOKEN_UNLOCK'
                    ? 'bg-amber-400 text-[#080A0F] font-extrabold'
                    : 'text-[#A3A9BA] hover:text-[#F5F2EB]'
                }`}
              >
                <Coins className="w-4 h-4" aria-hidden="true" />
                <span>100 % Jetons</span>
              </button>
            </div>

            {/* 4. Formulaire Serveur Selon le Mode */}
            {mode === 'DIRECT_PAID' ? (
              <DirectMobileMoneyForm
                planId={currentPlan.id}
                priceFcfa={currentPlan.priceFcfa}
                planTitle={currentPlan.title}
                onSuccess={(rec) =>
                  handleSuccess(rec.txnId, 'DIRECT_PAID', {
                    operator: rec.operator,
                    status: rec.status,
                    isSandboxMode: rec.isSandboxMode,
                  })
                }
              />
            ) : (
              <TokenUnlockForm
                planId={currentPlan.id}
                userBalance={userBalance}
                tokensCost={currentPlan.tokensCost}
                planTitle={currentPlan.title}
                onSuccess={(rec) => handleSuccess(rec.txnId, 'TOKEN_UNLOCK')}
                onGoToMissions={() => {
                  onClose();
                  onGoToMissions?.();
                }}
              />
            )}
          </>
        )}
      </div>
    </AccessibleModal>
  );
};
