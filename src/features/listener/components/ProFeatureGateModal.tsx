import React from 'react';
import { X, Crown } from 'lucide-react';
import { UNIFIED_PLANS } from '../../../shared/constants/plans.config';
import { AccessibleModal } from '../../../shared/ui/AccessibleModal';

export interface ProFeatureGateModalProps {
  isOpen: boolean;
  featureTitle: string;
  featureReason?: string;
  onClose: () => void;
  /** Doit ouvrir le tunnel de paiement vérifié (JAMAIS activer PRO gratuitement !). */
  onUpgradeSuccess: () => void;
}

export const ProFeatureGateModal: React.FC<ProFeatureGateModalProps> = ({
  isOpen,
  featureTitle,
  featureReason,
  onClose,
  onUpgradeSuccess,
}) => {
  const monthly = UNIFIED_PLANS.PREMIUM_MENSUEL;
  const weekly = UNIFIED_PLANS.PASS_7J;

  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={onClose}
      title={featureTitle}
      overlayClassName="fixed inset-0 z-[160] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
      contentClassName="relative w-full max-w-[420px] rounded-t-[28px] sm:rounded-[28px] bg-[#0B0C10] border border-white/[0.1] overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.92)] text-[#F5F2EB] pb-[max(1.25rem,env(safe-area-inset-bottom))] focus:outline-none"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-0 h-24 opacity-50"
        style={{
          background:
            'radial-gradient(ellipse 85% 90% at 50% -15%, rgba(198,136,54,0.36) 0%, rgba(158,34,62,0.18) 50%, transparent 100%)',
        }}
      />

      <div className="relative z-10 p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F4C97A]">
              <Crown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Accès Drop</span>
            </span>
            <h2 className="text-base sm:text-lg font-bold text-white leading-snug">
              {featureTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre"
            className="w-10 h-10 rounded-full text-[#A3A9BA] hover:text-white hover:bg-white/[0.08] flex items-center justify-center shrink-0 transition cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {featureReason && (
          <p className="text-xs sm:text-[13px] text-[#B6BAC7] leading-relaxed">
            {featureReason}
          </p>
        )}

        {/* Deux aperçus sobres sans saturation */}
        <div className="space-y-2.5">
          <div
            className="rounded-2xl p-4 border border-[#D9A441]/45 flex items-center justify-between gap-3"
            style={{
              background:
                'linear-gradient(135deg, rgba(188,136,52,0.22) 0%, rgba(30,24,15,0.82) 60%, rgba(16,16,20,0.95) 100%)',
            }}
          >
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#FBE5B4]">Drop Mensuel</p>
              <p className="text-xs text-[#C7BFA9] mt-0.5">
                FLAC Lossless · OPUS 192 · Hors-ligne illimité
              </p>
            </div>
            <div className="text-right shrink-0">
              <span className="block text-base font-extrabold text-[#F4C97A] tabular-nums">
                {monthly.priceFcfa.toLocaleString('fr-FR')} FCFA
              </span>
              <span className="block text-[10px] text-[#9A9389]">/ 30 jours</span>
            </div>
          </div>

          <div className="rounded-2xl p-3.5 bg-[#14151B] border border-white/[0.08] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white">Pass 7 jours</p>
              <p className="text-xs text-[#9AA1B2] mt-0.5">
                Sans publicité · 25 titres hors-ligne ou {weekly.tokenCost} jetons
              </p>
            </div>
            <span className="text-sm font-bold text-[#F4C97A] tabular-nums shrink-0">
              {weekly.priceFcfa.toLocaleString('fr-FR')} FCFA
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] rounded-2xl bg-white/[0.06] hover:bg-white/[0.11] text-xs font-semibold text-[#CBD5E1] transition cursor-pointer"
          >
            Plus tard
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onUpgradeSuccess();
            }}
            className="min-h-[46px] rounded-2xl bg-[#F4C97A] hover:bg-[#f7d594] text-[#0B0C10] text-xs font-extrabold transition cursor-pointer"
          >
            Voir les offres
          </button>
        </div>
      </div>
    </AccessibleModal>
  );
};
