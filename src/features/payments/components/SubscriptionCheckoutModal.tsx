import React, { useId, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clock,
  Crown,
  Star,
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
import { DropOfficialLogo } from '../../../components/CoverArtwork';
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

const EQ_BAR_HEIGHTS = [24, 48, 34, 68, 52, 86, 44, 72, 58, 92, 46, 64, 38, 54, 30];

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

  const totalDirectFcfa =
    activePlan.priceFcfa + (wantsBlueBadge && !alreadyHasBlueBadge ? BLUE_BADGE_ADDON_PRICE_FCFA : 0);

  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={handleCloseAll}
      title="Offres et Pass Drop"
      overlayClassName="fixed inset-0 flex items-center justify-center p-2.5 sm:p-4 bg-black/88 backdrop-blur-md overflow-y-auto"
      zIndex={210}
      contentClassName="font-sans relative w-full max-w-[424px] pt-[74px] sm:pt-[84px] focus:outline-none my-auto"
    >
      {/* ORNEMENT 3D LUXE DERRIÈRE LE BORD SUPÉRIEUR (NE MASQUE JAMAIS LE LOGO NI LES TEXTES) */}
      <img
        src="/sub-header-ornament.png"
        alt=""
        aria-hidden="true"
        width={480}
        height={224}
        loading="eager"
        decoding="async"
        className="pointer-events-none select-none absolute top-0 left-1/2 -translate-x-1/2 w-[250px] sm:w-[278px] h-auto z-0"
      />

      {/* COQUE PRINCIPALE AU PREMIER PLAN : LOGO & TEXTES 100 % VISIBLES */}
      <div className="relative z-20 rounded-[26px] bg-[#08090D] border border-[#E5B84B]/55 shadow-[0_24px_70px_rgba(0,0,0,0.94),0_0_28px_rgba(232,180,56,0.16)] flex flex-col max-h-[84dvh] text-[#F5F2EB] overflow-hidden">
        {/* EN-TÊTE SCULPTÉ : LOGO OFFICIEL DROP + SOLDE + BOUTON FERMER OR */}
        <div className="relative z-30 flex items-center justify-between gap-2 px-4 pt-4 pb-2.5 bg-gradient-to-b from-[#13141B]/95 via-[#0B0C11]/95 to-transparent border-b border-white/[0.06]">
          <div className="flex items-center gap-2.5 min-w-0">
            {step === 'PAY' && !receipt ? (
              <button
                type="button"
                onClick={() => setStep('SELECT')}
                className="min-h-[38px] px-2.5 -ml-1 rounded-full text-[#E5E7EB] hover:text-white bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 inline-flex items-center gap-1.5 text-xs font-bold transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Offres</span>
              </button>
            ) : (
              <div className="flex flex-col gap-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  <DropOfficialLogo className="h-[20px] sm:h-[22px] w-auto" />
                  <span className="px-2 py-0.5 rounded-full bg-[#E5B84B]/12 border border-[#E5B84B]/35 text-[9.5px] font-bold text-[#F5D276] tabular-nums inline-flex items-center gap-1">
                    <img
                      src="/sub-gold-coins.png"
                      alt=""
                      aria-hidden="true"
                      className="w-3.5 h-3 object-contain"
                    />
                    <span>{userBalance}</span>
                  </span>
                </div>
                <span className="text-[9px] font-semibold tracking-[0.22em] uppercase text-[#C9A85C]">
                  PASS PREMIUM &amp; JETONS
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleCloseAll}
            aria-label="Fermer la fenêtre d'abonnement"
            className="w-10 h-10 rounded-full bg-[#0D0E14] hover:bg-[#191B24] border border-[#E5B84B]/65 text-[#F5D276] hover:text-white flex items-center justify-center shrink-0 transition cursor-pointer shadow-[0_0_12px_rgba(232,186,74,0.2)]"
          >
            <X className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
          </button>
        </div>

        {/* CORPS SCROLLABLE */}
        <div className="relative z-10 px-3.5 sm:px-4 pt-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] overflow-y-auto space-y-2.5">
          {receipt ? (
            <div className="py-6 px-4 rounded-2xl bg-[#101219] border border-emerald-500/35 text-center space-y-3">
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
                className="mt-2 w-full min-h-[44px] px-5 rounded-full bg-[linear-gradient(180deg,#FFF0B4_0%,#F6CA54_35%,#DCA028_100%)] text-[#0B0C10] text-sm font-extrabold cursor-pointer transition"
              >
                Continuer l&apos;écoute
              </button>
            </div>
          ) : step === 'SELECT' ? (
            <>
              {/* CARTE 1 : OFFRE EXCLUSIVE OR — DROP MENSUEL (SANS PUBLICITÉ) */}
              <motion.div
                whileTap={{ scale: 0.99 }}
                transition={SPRING_SNAPPY}
                className={`relative rounded-[20px] p-[1.5px] transition ${
                  isSelected('PREMIUM_MENSUEL', 'DIRECT_PAID')
                    ? 'bg-gradient-to-br from-[#FFF3BA] via-[#EAB743] to-[#966512] shadow-[0_0_24px_rgba(234,183,67,0.3)]'
                    : 'bg-gradient-to-br from-[#E5B84B]/65 via-[#8B6116]/45 to-[#E5B84B]/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelection({ planId: 'PREMIUM_MENSUEL', mode: 'DIRECT_PAID' })}
                  aria-pressed={isSelected('PREMIUM_MENSUEL', 'DIRECT_PAID')}
                  className="relative w-full text-left rounded-[18.5px] px-3 py-3 overflow-hidden cursor-pointer flex items-center gap-2.5"
                  style={{
                    background:
                      'linear-gradient(112deg, rgba(236,174,40,0.34) 0%, rgba(44,30,10,0.92) 32%, rgba(11,12,17,0.98) 72%, rgba(28,20,8,0.96) 100%)',
                  }}
                >
                  {/* Médaillon 3D VIP Or PNG transparent */}
                  <img
                    src="/sub-vip-gold-badge.png"
                    alt=""
                    aria-hidden="true"
                    width={200}
                    height={194}
                    className="w-[66px] h-[66px] sm:w-[74px] sm:h-[74px] object-contain shrink-0"
                  />

                  {/* Bloc texte central */}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[linear-gradient(180deg,#FFE999_0%,#E9B338_100%)] text-[#0B0C10] text-[9px] font-extrabold uppercase tracking-[0.06em]">
                      <span>OFFRE EXCLUSIVE</span>
                      <Crown className="w-2.5 h-2.5 stroke-[2.5]" aria-hidden="true" />
                    </span>
                    <div className="pt-0.5">
                      <span className="block text-[13.5px] sm:text-[14.5px] font-extrabold text-[#FFF4D1] leading-tight">
                        Drop Mensuel (Sans publicité)
                      </span>
                    </div>
                    <p className="text-[10.5px] text-[#D8D2C5] leading-snug line-clamp-2">
                      FLAC Lossless, OPUS 192 kbps &amp; téléchargements hors-ligne illimités.
                    </p>
                  </div>

                  {/* Colonne prix pilule or + mini flèche */}
                  <div className="shrink-0 flex flex-col items-end gap-1.5 pl-1">
                    <div className="px-2.5 py-1 rounded-full bg-[linear-gradient(180deg,#FFF0B4_0%,#F2BD3E_55%,#C98A16_100%)] text-[#0B0C10] shadow-[inset_0_1px_1px_rgba(255,255,255,0.75)] text-right">
                      <span className="block text-[12px] sm:text-[13px] font-extrabold tabular-nums whitespace-nowrap leading-none">
                        {UNIFIED_PLANS.PREMIUM_MENSUEL.priceFcfa.toLocaleString('fr-FR')} FCFA
                      </span>
                    </div>
                    <span className="text-[9.5px] text-[#C8BEAA] font-medium">/ 30 jours</span>
                  </div>
                </button>
              </motion.div>

              {/* CARTE 2 : LE PLUS POPULAIRE VIOLET/OR — PASS 7 JOURS (SANS PUBLICITÉ) */}
              <motion.div
                whileTap={{ scale: 0.99 }}
                transition={SPRING_SNAPPY}
                className={`relative rounded-[20px] p-[1.5px] transition ${
                  isSelected('PASS_7J', 'DIRECT_PAID')
                    ? 'bg-gradient-to-br from-[#F0ABFC] via-[#A855F7] to-[#6D28D9] shadow-[0_0_24px_rgba(168,85,247,0.34)]'
                    : 'bg-gradient-to-br from-[#C084FC]/65 via-[#6D28D9]/50 to-[#A855F7]/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelection({ planId: 'PASS_7J', mode: 'DIRECT_PAID' })}
                  aria-pressed={isSelected('PASS_7J', 'DIRECT_PAID')}
                  className="relative w-full text-left rounded-[18.5px] px-3 py-3 overflow-hidden cursor-pointer flex items-center gap-2.5"
                  style={{
                    background:
                      'linear-gradient(112deg, rgba(147,51,234,0.36) 0%, rgba(28,12,50,0.93) 34%, rgba(11,10,20,0.98) 74%, rgba(36,12,56,0.96) 100%)',
                  }}
                >
                  {/* Barres d'égaliseur audio discrètes en fond (fidèle à la maquette) */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute right-20 top-2 bottom-2 flex items-end gap-[3px] opacity-[0.14]"
                  >
                    {EQ_BAR_HEIGHTS.map((hPct, i) => (
                      <span
                        key={i}
                        style={{ height: `${hPct}%` }}
                        className="w-[3px] rounded-full bg-gradient-to-t from-[#A855F7] to-[#F0ABFC]"
                      />
                    ))}
                  </div>

                  {/* Médaillon 3D Calendrier Violet/Or PNG transparent */}
                  <img
                    src="/sub-vip-purple-badge.png"
                    alt=""
                    aria-hidden="true"
                    width={200}
                    height={198}
                    className="relative z-10 w-[64px] h-[64px] sm:w-[72px] sm:h-[72px] object-contain shrink-0"
                  />

                  {/* Bloc texte central */}
                  <div className="relative z-10 min-w-0 flex-1 space-y-0.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-[#A855F7] to-[#7C3AED] text-white text-[9px] font-extrabold uppercase tracking-[0.06em]">
                      <span>LE PLUS POPULAIRE</span>
                      <Star className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                    </span>
                    <div className="pt-0.5">
                      <span className="block text-[13.5px] sm:text-[14.5px] font-extrabold text-white leading-tight">
                        Pass 7 jours (Sans publicité)
                      </span>
                    </div>
                    <p className="text-[10.5px] text-[#D4CBE3] leading-snug line-clamp-2">
                      Accès complet pendant 1 semaine · 25 titres hors-ligne chiffrés.
                    </p>
                  </div>

                  {/* Prix blanc net + période */}
                  <div className="relative z-10 shrink-0 text-right pl-1">
                    <span className="block text-[14px] sm:text-[15px] font-extrabold text-white tabular-nums whitespace-nowrap">
                      {UNIFIED_PLANS.PASS_7J.priceFcfa.toLocaleString('fr-FR')} FCFA
                    </span>
                    <span className="block text-[9.5px] text-[#C4B5FD]">/ semaine</span>
                  </div>
                </button>
              </motion.div>

              {/* SECTION 3 : PIÈCES & PASS EXPRESS (CADRE OR + GRILLE 2×2 FIDÈLE À LA MAQUETTE) */}
              <div className="rounded-[20px] bg-gradient-to-b from-[#141210] via-[#0B0C11] to-[#0E0C09] border border-[#E5B84B]/50 p-3 space-y-2.5 shadow-[inset_0_1px_0_rgba(255,236,170,0.18)]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src="/sub-gold-coins.png"
                      alt=""
                      aria-hidden="true"
                      width={160}
                      height={128}
                      className="w-8 h-7 object-contain shrink-0"
                    />
                    <div className="min-w-0">
                      <h3 className="text-[12.5px] font-extrabold text-white leading-tight truncate">
                        Pièces &amp; Pass DROP
                      </h3>
                      <p className="text-[10px] text-[#C4B9A3] truncate">
                        Boostez votre expérience ou payez en jetons !
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 px-2.5 py-1 rounded-full bg-[linear-gradient(180deg,#FFE898_0%,#E2A528_100%)] text-[#0B0C10] text-[9.5px] font-extrabold whitespace-nowrap">
                    100 % Jetons
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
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
                        className={`relative overflow-hidden text-left rounded-2xl px-2.5 py-2.5 border transition cursor-pointer flex items-center gap-2 ${
                          selected
                            ? 'bg-gradient-to-br from-[#231B0E] via-[#13131A] to-[#1D160B] border-[#F5CE6B] shadow-[0_0_14px_rgba(245,206,107,0.22)]'
                            : 'bg-[#0E1016] border-[#E5B84B]/30 hover:border-[#E5B84B]/65'
                        }`}
                      >
                        {item.tag && (
                          <span className="absolute top-0 right-0 px-1.5 py-0.5 rounded-bl-lg bg-[linear-gradient(180deg,#FFE58A_0%,#DF9F20_100%)] text-[8.5px] font-extrabold text-[#0B0C10] tracking-wide">
                            {item.tag}
                          </span>
                        )}
                        <img
                          src="/sub-gold-coins.png"
                          alt=""
                          aria-hidden="true"
                          width={160}
                          height={128}
                          className="w-8 h-7 object-contain shrink-0"
                        />
                        <div className="min-w-0 flex-1 pt-1">
                          <span className="block text-[12.5px] font-extrabold text-white tabular-nums truncate leading-tight">
                            {item.headline}
                          </span>
                          <span className="block mt-0.5 text-[10px] text-[#B6B0A4] truncate">
                            {item.subline}
                          </span>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* OPTION SÉPARÉE : BADGE BLEU VÉRIFIÉ */}
              {!alreadyHasBlueBadge && (
                <div className="flex items-start gap-2.5 px-3 py-2.5 rounded-2xl bg-[#0D111C] border border-sky-400/30 hover:border-sky-400/50 transition">
                  <input
                    id={blueBadgeCheckboxId}
                    type="checkbox"
                    checked={wantsBlueBadge}
                    onChange={(e) => setWantsBlueBadge(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded accent-[#1D9BF0] shrink-0 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={blueBadgeCheckboxId}
                        className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-[#F5F2EB] cursor-pointer"
                      >
                        <DropVerifiedBlueBadge className="w-3.5 h-3.5 shrink-0" />
                        <span>Demander le Badge Bleu Vérifié</span>
                      </label>
                      <span className="text-[10.5px] font-extrabold text-sky-300 tabular-nums shrink-0">
                        +{BLUE_BADGE_ADDON_PRICE_FCFA.toLocaleString('fr-FR')} FCFA
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* BOUTON PRINCIPAL OR MÉTALLISÉ EN PILULE */}
              <div className="pt-0.5 space-y-1.5">
                <div className="p-[2px] rounded-full bg-gradient-to-b from-[#FFE69A]/55 via-[#C88E24]/30 to-[#7A510E]/45 shadow-[0_8px_22px_rgba(232,174,48,0.24)]">
                  <button
                    type="button"
                    onClick={() => setStep('PAY')}
                    className="w-full min-h-[46px] px-5 rounded-full bg-[linear-gradient(180deg,#FFF0B4_0%,#F6CA54_32%,#DCA028_82%,#B87C14_100%)] hover:brightness-105 active:scale-[0.99] text-[#0B0C10] text-[13.5px] font-extrabold shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.78)] flex items-center justify-between transition cursor-pointer"
                  >
                    <span className="w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {selection.mode === 'DIRECT_PAID'
                        ? `Continuer · ${totalDirectFcfa.toLocaleString('fr-FR')} FCFA`
                        : `Débloquer avec ${activePlan.tokensCost} jetons${wantsBlueBadge && !alreadyHasBlueBadge ? ' + Badge Bleu' : ''}`}
                    </span>
                    <ChevronRight className="w-4 h-4 stroke-[2.5] shrink-0" aria-hidden="true" />
                  </button>
                </div>
                <p className="text-center text-[10px] text-[#8E95A5]">
                  Mobile Money (Airtel / Moov), Carte ou 100 % Jetons Drop
                </p>
              </div>
            </>
          ) : (
            <div className="space-y-3 pt-1">
              <div className="rounded-2xl bg-[#11131B] border border-[#E5B84B]/35 px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] text-[#A3A9BA]">Offre sélectionnée</p>
                  <p className="text-sm font-bold text-white truncate">
                    {activePlan.title}
                    {wantsBlueBadge && !alreadyHasBlueBadge ? ' + Badge Bleu' : ''}
                  </p>
                </div>
                <span className="text-sm font-extrabold text-[#F5D276] tabular-nums shrink-0">
                  {selection.mode === 'DIRECT_PAID'
                    ? `${totalDirectFcfa.toLocaleString('fr-FR')} FCFA`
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
      </div>
    </AccessibleModal>
  );
};
