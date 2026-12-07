import React, { useEffect } from 'react';
import { X, Crown, Check, Smartphone } from 'lucide-react';
import { motion } from 'motion/react';
import { SPRING_DRAWER } from '../../../shared/ui/springMotion';
import { UNIFIED_PLANS } from '../../../shared/constants/plans.config';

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
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const premium = UNIFIED_PLANS.PREMIUM_MENSUEL;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[160] bg-[#07090E]/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pro-gate-title"
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={SPRING_DRAWER}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#0D1017] border border-amber-400/40 p-5 sm:p-6 space-y-4 shadow-[0_24px_80px_rgba(6,8,14,0.92)] text-[#F5F2EB] pb-[max(1.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/50 flex items-center justify-center text-amber-300 shrink-0">
              <Crown className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="text-xs uppercase tracking-wider text-amber-300 font-semibold block">
                Offre DROP Premium
              </span>
              <h2 id="pro-gate-title" className="text-base font-extrabold truncate">
                {featureTitle}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre"
            className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/15 text-[#F5F2EB] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {featureReason && (
          <p className="text-xs text-[#A3A9BA] leading-relaxed bg-[#080A0F] p-3 rounded-xl border border-white/5">
            {featureReason}
          </p>
        )}

        <div className="space-y-2 py-1">
          <span className="text-xs text-amber-300 uppercase tracking-wider font-semibold block">
            Inclus avec {premium.label} :
          </span>
          <ul className="space-y-2 text-xs text-[#F5F2EB]/90">
            {premium.features.map((item) => (
              <li key={item} className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#080A0F] border border-white/10 space-y-1.5">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-[#A3A9BA] flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              <span>Airtel Money / Moov Money ou Jetons</span>
            </span>
            <strong className="text-amber-300 font-bold shrink-0">
              {premium.priceFcfa.toLocaleString('fr-FR')} FCFA / mois
            </strong>
          </div>
          <p className="text-xs text-[#A3A9BA]">
            Ou {premium.tokenCost} Jetons sponsorisés (100 % sans frais, zéro cumul hybride). Pass 24H dès {UNIFIED_PLANS.PASS_24H.priceFcfa} FCFA.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-[#F5F2EB] transition"
          >
            Plus tard
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onUpgradeSuccess();
            }}
            className="min-h-[44px] py-2.5 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] text-[#F5F2EB] text-xs font-extrabold shadow-lg transition"
          >
            Choisir mon Pass
          </button>
        </div>
      </motion.div>
    </div>
  );
};
