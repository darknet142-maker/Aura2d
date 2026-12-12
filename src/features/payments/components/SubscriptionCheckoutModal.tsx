import React, { useId, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { DirectMobileMoneyForm, type MobileOperator } from './DirectMobileMoneyForm';
import { TokenUnlockForm } from './TokenUnlockForm';
import type { PlanTier } from './SubscriptionPlanCard';
import { recordNewSubscription } from '../services/subscription-store.service';
import { UNIFIED_PLANS } from '../../../shared/constants/plans.config';
import { BLUE_BADGE_ADDON_PRICE_FCFA } from '../../../shared/constants/proPlans.config';
import { AccessibleModal } from '../../../shared/ui/AccessibleModal';
import { DropVerifiedBlueBadge, hasDropBlueBadge } from '../../../shared/ui/PremiumIcons';
import { SPRING_SNAPPY } from '../../../shared/ui/springMotion';
import { useAuthStore } from '../../auth/stores/useAuthStore';

export type SubscriptionMode = 'DIRECT_PAID' | 'TOKEN_UNLOCK';
export type { PlanTier };

export interface SubscriptionCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  userBalance: number;
  onActivatePass: (
    planTier: PlanTier,
    method: 'DIRECT_PAID' | 'TOKEN_UNLOCK',
    reference: string
  ) => void;
  onGoToMissions?: () => void;
}

interface OfferSelection {
  planId: PlanTier;
  mode: SubscriptionMode;
}

const PLAN_LABELS: Record<PlanTier, { title: string; priceFcfa: number; tokensCost: number }> = {
  PASS_24H: {
    title: UNIFIED_PLANS.PASS_24H.label,
    priceFcfa: UNIFIED_PLANS.PASS_24H.priceFcfa,
    tokensCost: UNIFIED_PLANS.PASS_24H.tokenCost ?? 50,
  },
  PASS_7J: {
    title: UNIFIED_PLANS.PASS_7J.label,
    priceFcfa: UNIFIED_PLANS.PASS_7J.priceFcfa,
    tokensCost: UNIFIED_PLANS.PASS_7J.tokenCost ?? 150,
  },
  PREMIUM_MENSUEL: {
    title: 'Drop Mensuel',
    priceFcfa: UNIFIED_PLANS.PREMIUM_MENSUEL.priceFcfa,
    tokensCost: UNIFIED_PLANS.PREMIUM_MENSUEL.tokenCost ?? 500,
  },
};

const COMPACT_GRID_OFFERS: {
  key: string;
  planId: PlanTier;
  mode: SubscriptionMode;
  headline: string;
  subline: string;
  tag?: string;
}[] = [
  {
    key: 'paid-24h',
    planId: 'PASS_24H',
    mode: 'DIRECT_PAID',
    headline: 'Pass 24h',
    subline: `${UNIFIED_PLANS.PASS_24H.priceFcfa} FCFA · 10 hors-ligne`,
  },
  {
    key: 'tok-24h',
    planId: 'PASS_24H',
    mode: 'TOKEN_UNLOCK',
    headline: `${UNIFIED_PLANS.PASS_24H.tokenCost ?? 50} jetons`,
    subline: 'Pass 24 heures',
    tag: '0 FCFA',
  },
  {
    key: 'tok-7j',
    planId: 'PASS_7J',
    mode: 'TOKEN_UNLOCK',
    headline: `${UNIFIED_PLANS.PASS_7J.tokenCost ?? 150} jetons`,
    subline: 'Pass 7 jours',
    tag: 'Gratuit',
  },
  {
    key: 'tok-mensuel',
    planId: 'PREMIUM_MENSUEL',
    mode: 'TOKEN_UNLOCK',
    headline: `${UNIFIED_PLANS.PREMIUM_MENSUEL.tokenCost ?? 500} jetons`,
    subline: 'Drop Mensuel',
    tag: 'Populaire',
  },
];

export const SubscriptionCheckoutModal: React.FC<SubscriptionCheckoutModalProps> = ({
  isOpen,
  onClose,
  userBalance,
  onActivatePass,
  onGoToMissions,
}) => {
  const [selection, setSelection] = useState<OfferSelection>({
    planId: 'PREMIUM_MENSUEL',
    mode: 'DIRECT_PAID',
  });
  const [step, setStep] = useState<'SELECT' | 'PAY'>('SELECT');
  const [wantsBlueBadge, setWantsBlueBadge] = useState(false);
  const blueBadgeCheckboxId = useId();
  const [receipt, setReceipt] = useState<{
    txnId: string;
    label: string;
    isPending: boolean;
    isSandboxMode?: boolean;
  } | null>(null);

  const authUser = useAuthStore((s) => s.user);
  const requestBlueBadge = useAuthStore((s) => s.requestBlueBadge);
  const alreadyHasBlueBadge = hasDropBlueBadge({
    role: authUser?.role,
    blueBadgeVerified: authUser?.blueBadgeVerified,
  });
  const activePlan = PLAN_LABELS[selection.planId];

  const handleCloseAll = () => {
    setReceipt(null);
    setStep('SELECT');
    onClose();
  };

  const handleSuccess = (
    ref: string,
    method: 'DIRECT_PAID' | 'TOKEN_UNLOCK',
    meta?: { operator?: MobileOperator; status?: 'PENDING' | 'CONFIRMED'; isSandboxMode?: boolean }
  ) => {
    const isPending = method === 'DIRECT_PAID' && meta?.status === 'PENDING';
    setReceipt({
      txnId: ref,
      label: isPending
        ? `Demande de paiement ${activePlan.title} enregistrée (en attente de confirmation opérateur).`
        : `${activePlan.title} activé et vérifié par le serveur.`,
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
      userName: authUser?.displayName || 'Auditeur Drop',
      planTitle: activePlan.title,
      method: mappedMethod,
      amountFcfa: method === 'DIRECT_PAID' ? activePlan.priceFcfa : 0,
      tokensCost: method === 'TOKEN_UNLOCK' ? activePlan.tokensCost : undefined,
    });

    if (!isPending) {
      if (wantsBlueBadge && !alreadyHasBlueBadge) {
        void requestBlueBadge(true);
      }
      onActivatePass(selection.planId, method, ref);
    }
  };

  const isSelected = (planId: PlanTier, mode: SubscriptionMode) =>
    selection.planId === planId && selection.mode === mode;

  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={handleCloseAll}
      title="Offres et Pass Drop"
      overlayClassName="fixed inset-0 z-[170] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-md"
      contentClassName="relative w-full max-w-[440px] rounded-t-[28px] sm:rounded-[28px] bg-[#0B0C10] border border-white/[0.1] shadow-[0_28px_80px_rgba(0,0,0,0.92)] overflow-hidden flex flex-col max-h-[92dvh] text-[#F5F2EB] focus:outline-none"
    >
      {/* Lueur d'en-tête très douce façon feuille premium sombre */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-0 h-28 opacity-55"
        style={{
          background:
            'radial-gradient(ellipse 85% 90% at 50% -15%, rgba(198,136,54,0.38) 0%, rgba(158,34,62,0.22) 48%, transparent 100%)',
        }}
      />

      {/* En-tête minimaliste sur 1 ligne */}
      <div className="relative z-10 flex items-center justify-between gap-3 px-5 pt-4 pb-3">
        <div className="flex items-center gap-2.5 min-w-0 text-xs">
          {step === 'PAY' && !receipt ? (
            <button
              type="button"
              onClick={() => setStep('SELECT')}
              className="min-h-[36px] px-2.5 -ml-2 rounded-xl text-[#CBD5E1] hover:text-white hover:bg-white/[0.06] inline-flex items-center gap-1.5 font-semibold transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Offres</span>
            </button>
          ) : (
            <div className="flex items-center gap-3 flex-wrap text-[13px]">
              <span className="font-semibold text-[#F5F2EB]">Offres Drop</span>
              <span className="inline-flex items-center gap-1.5 text-[#CBD5E1] tabular-nums">
                <span className="text-[#8A93A8]">Solde :</span>
                <Coins className="w-3.5 h-3.5 text-[#F4C97A]" aria-hidden="true" />
                <strong className="text-white font-bold">{userBalance}</strong>
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleCloseAll}
          aria-label="Fermer la fenêtre d'abonnement"
          className="w-10 h-10 rounded-full text-[#A3A9BA] hover:text-white hover:bg-white/[0.08] flex items-center justify-center shrink-0 transition cursor-pointer"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Corps de la feuille */}
      <div className="relative z-10 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] overflow-y-auto space-y-3">
        {receipt ? (
          <div className="py-6 px-4 rounded-2xl bg-[#12131A] border border-emerald-500/25 text-center space-y-3">
            <div
              className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto ${
                receipt.isPending
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-emerald-500/15 text-emerald-400'
              }`}
            >
              {receipt.isPending ? (
                <Clock className="w-6 h-6" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              )}
            </div>
            <h4 className="text-sm font-bold text-white">{receipt.label}</h4>
            <p className="text-xs text-[#A3A9BA]">
              Référence : <span className="font-semibold text-emerald-300">{receipt.txnId}</span>
            </p>
            {receipt.isSandboxMode && (
              <p className="text-xs text-amber-200/90 bg-amber-500/10 border border-amber-500/25 rounded-xl p-3 leading-relaxed">
                Mode Bêta : la passerelle opérateur est en cours d&apos;activation ; la confirmation finale est validée côté serveur.
              </p>
            )}
            <button
              type="button"
              onClick={handleCloseAll}
              className="mt-2 w-full min-h-[46px] px-5 rounded-2xl bg-[#F4C97A] hover:bg-[#f7d594] text-[#0B0C10] text-sm font-bold cursor-pointer transition"
            >
              Continuer l&apos;écoute
            </button>
          </div>
        ) : step === 'SELECT' ? (
          <>
            {/* Carte 1 : Drop Mensuel (Or velouté, mise en avant élégante) */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.99 }}
              transition={SPRING_SNAPPY}
              onClick={() => setSelection({ planId: 'PREMIUM_MENSUEL', mode: 'DIRECT_PAID' })}
              aria-pressed={isSelected('PREMIUM_MENSUEL', 'DIRECT_PAID')}
              className={`w-full text-left rounded-2xl p-4 sm:p-5 border transition-colors cursor-pointer ${
                isSelected('PREMIUM_MENSUEL', 'DIRECT_PAID')
                  ? 'border-[#E5B85C] ring-1 ring-[#E5B85C]/40'
                  : 'border-[#D9A441]/30 hover:border-[#E5B85C]/60'
              }`}
              style={{
                background:
                  'linear-gradient(135deg, rgba(188,136,52,0.26) 0%, rgba(36,28,16,0.84) 55%, rgba(18,17,22,0.96) 100%)',
              }}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <Crown className="w-4 h-4 text-[#F4C97A] shrink-0" aria-hidden="true" />
                    <span className="text-[15px] sm:text-base font-bold text-[#FBE5B4] leading-snug">
                      Drop Mensuel (Sans publicité)
                    </span>
                  </div>
                  <p className="text-xs text-[#E2DACB] leading-relaxed">
                    FLAC Lossless, OPUS 192 kbps &amp; téléchargements hors-ligne illimités
                  </p>
                  <p className="text-[11px] text-[#A89E8E]">
                    Sans engagement · Audio studio &amp; hors-ligne
                  </p>
                </div>

                <div className="text-right shrink-0 pt-0.5">
                  <span className="block text-lg sm:text-xl font-extrabold text-[#F4C97A] tabular-nums whitespace-nowrap">
                    {UNIFIED_PLANS.PREMIUM_MENSUEL.priceFcfa.toLocaleString('fr-FR')} FCFA
                  </span>
                  <span className="block text-[11px] text-[#9A9389]">/ 30 jours</span>
                </div>
              </div>
            </motion.button>

            {/* Carte 2 : Pass 7 jours (Noir satiné sobre) */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.99 }}
              transition={SPRING_SNAPPY}
              onClick={() => setSelection({ planId: 'PASS_7J', mode: 'DIRECT_PAID' })}
              aria-pressed={isSelected('PASS_7J', 'DIRECT_PAID')}
              className={`w-full text-left rounded-2xl p-4 sm:p-5 border transition-colors cursor-pointer ${
                isSelected('PASS_7J', 'DIRECT_PAID')
                  ? 'bg-[#17161E] border-[#E5B85C] ring-1 ring-[#E5B85C]/35'
                  : 'bg-[#14151B] border-white/[0.08] hover:border-white/[0.18]'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <Crown className="w-4 h-4 text-[#D9A441] shrink-0" aria-hidden="true" />
                    <span className="text-[15px] font-bold text-[#F5E6C8] leading-snug">
                      Pass 7 jours (Sans publicité)
                    </span>
                  </div>
                  <p className="text-xs text-[#B6BAC7] leading-relaxed">
                    Accès complet pendant 1 semaine · 25 titres hors-ligne chiffrés
                  </p>
                  <p className="text-[11px] text-[#7E8596]">
                    Paiement ponctuel · Aucun prélèvement automatique
                  </p>
                </div>

                <div className="text-right shrink-0 pt-0.5">
                  <span className="block text-lg font-extrabold text-[#F4C97A] tabular-nums whitespace-nowrap">
                    {UNIFIED_PLANS.PASS_7J.priceFcfa.toLocaleString('fr-FR')} FCFA
                  </span>
                  <span className="block text-[11px] text-[#7E8596]">/ semaine</span>
                </div>
              </div>
            </motion.button>

            {/* Grille 2×2 épurée : Pass 24h & déblocages 100 % Jetons */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              {COMPACT_GRID_OFFERS.map((item) => {
                const selected = isSelected(item.planId, item.mode);
                return (
                  <motion.button
                    key={item.key}
                    type="button"
                    whileTap={{ scale: 0.985 }}
                    transition={SPRING_SNAPPY}
                    onClick={() => setSelection({ planId: item.planId, mode: item.mode })}
                    aria-pressed={selected}
                    className={`relative overflow-hidden text-left rounded-2xl px-3.5 py-3.5 border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#17161E] border-[#E5B85C]'
                        : 'bg-[#14151B] border-white/[0.08] hover:border-white/[0.18]'
                    }`}
                  >
                    {item.tag && (
                      <span className="absolute top-0 right-0 px-2 py-0.5 rounded-bl-xl bg-[#DE1B34] text-[10px] font-bold text-white tracking-wide">
                        {item.tag}
                      </span>
                    )}
                    <div className="flex items-center gap-1.5">
                      {item.mode === 'TOKEN_UNLOCK' && (
                        <Coins className="w-4 h-4 text-[#F4C97A] shrink-0" aria-hidden="true" />
                      )}
                      <span className="text-sm font-extrabold text-white tabular-nums truncate">
                        {item.headline}
                      </span>
                    </div>
                    <span className="block mt-1 text-xs text-[#9AA1B2] truncate">
                      {item.subline}
                    </span>
                  </motion.button>
                );
              })}
            </div>

            {/* Option séparée : Demande & activation du Badge Bleu Vérifié */}
            {!alreadyHasBlueBadge && (
              <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#111520] border border-sky-400/25 hover:border-sky-400/45 transition">
                <input
                  id={blueBadgeCheckboxId}
                  type="checkbox"
                  checked={wantsBlueBadge}
                  onChange={(e) => setWantsBlueBadge(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-[#1D9BF0] shrink-0 cursor-pointer"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={blueBadgeCheckboxId}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F5F2EB] cursor-pointer"
                    >
                      <DropVerifiedBlueBadge className="w-4 h-4 shrink-0" />
                      <span>Demander le Badge Bleu Vérifié</span>
                    </label>
                    <span className="text-[11px] font-extrabold text-sky-300 tabular-nums shrink-0">
                      +{BLUE_BADGE_ADDON_PRICE_FCFA.toLocaleString('fr-FR')} FCFA
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9AA1B2] leading-snug">
                    Option séparée de l&apos;abonnement classique : affiche votre badge bleu à côté de votre nom pour tous les auditeurs DROP.
                  </p>
                </div>
              </div>
            )}

            {/* Bouton principal unique et clair */}
            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={() => setStep('PAY')}
                className="w-full min-h-[50px] px-5 rounded-2xl bg-[#F4C97A] hover:bg-[#f7d594] text-[#0B0C10] text-sm font-extrabold transition cursor-pointer"
              >
                {selection.mode === 'DIRECT_PAID'
                  ? `Continuer · ${(activePlan.priceFcfa + (wantsBlueBadge && !alreadyHasBlueBadge ? BLUE_BADGE_ADDON_PRICE_FCFA : 0)).toLocaleString('fr-FR')} FCFA`
                  : `Débloquer avec ${activePlan.tokensCost} jetons${wantsBlueBadge && !alreadyHasBlueBadge ? ' + Badge Bleu' : ''}`}
              </button>
              <p className="text-center text-[11px] text-[#7E8596]">
                Mobile Money (Airtel / Moov), Carte ou 100 % Jetons Drop
              </p>
            </div>
          </>
        ) : (
          <div className="space-y-3 pt-1">
            {/* Récapitulatif sobre de l'offre sélectionnée */}
            <div className="rounded-2xl bg-[#14151B] border border-white/[0.08] px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-[#8A93A8]">Offre sélectionnée</p>
                <p className="text-sm font-bold text-white truncate">
                  {activePlan.title}
                  {wantsBlueBadge && !alreadyHasBlueBadge ? ' + Badge Bleu' : ''}
                </p>
              </div>
              <span className="text-sm font-extrabold text-[#F4C97A] tabular-nums shrink-0">
                {selection.mode === 'DIRECT_PAID'
                  ? `${(activePlan.priceFcfa + (wantsBlueBadge && !alreadyHasBlueBadge ? BLUE_BADGE_ADDON_PRICE_FCFA : 0)).toLocaleString('fr-FR')} FCFA`
                  : `${activePlan.tokensCost} jetons`}
              </span>
            </div>

            {selection.mode === 'DIRECT_PAID' ? (
              <DirectMobileMoneyForm
                planId={selection.planId}
                priceFcfa={activePlan.priceFcfa}
                planTitle={activePlan.title}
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
                planId={selection.planId}
                userBalance={userBalance}
                tokensCost={activePlan.tokensCost}
                planTitle={activePlan.title}
                onSuccess={(rec) => handleSuccess(rec.txnId, 'TOKEN_UNLOCK')}
                onGoToMissions={() => {
                  handleCloseAll();
                  onGoToMissions?.();
                }}
              />
            )}
          </div>
        )}
      </div>
    </AccessibleModal>
  );
};
