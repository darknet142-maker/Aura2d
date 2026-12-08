import React from 'react';
import { AlertTriangle, Loader2, LogOut, ShieldAlert } from 'lucide-react';
import { motion } from 'motion/react';
import { DropOfficialLogo } from '../../../components/CoverArtwork';
import {
  DropDeviceLaptopIcon,
  DropDevicePhoneIcon,
} from '../../../shared/ui/PremiumIcons';
import { SPRING_SNAPPY, SUBTLE_ENTRANCE_VARIANTS } from '../../../shared/ui/springMotion';

export interface SessionTakeoverModalProps {
  activeDeviceLabel: string;
  activeDeviceLastSeenIso: string;
  currentDeviceLabel: string;
  isSubmitting: boolean;
  errorMessage?: string | null;
  onConfirmTakeover: () => void;
  onCancelLogout: () => void;
}

function formatLastSeenFr(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (!Number.isFinite(diffSec)) return 'Actif à l’instant';
  if (diffSec < 120) return 'En ligne à l’instant';
  if (diffSec < 3600) return `Actif il y a ${Math.floor(diffSec / 60)} min`;
  return `Actif il y a ${Math.floor(diffSec / 3600)} h`;
}

export const SessionTakeoverModal: React.FC<SessionTakeoverModalProps> = ({
  activeDeviceLabel,
  activeDeviceLastSeenIso,
  currentDeviceLabel,
  isSubmitting,
  errorMessage,
  onConfirmTakeover,
  onCancelLogout,
}) => {
  const isOtherMobile = /iPhone|Android|Mobile|iPad/i.test(activeDeviceLabel);

  return (
    <main
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="takeover-dialog-title"
      aria-describedby="takeover-dialog-desc"
      className="relative z-40 flex-1 w-full min-h-[100dvh] flex items-center justify-center p-4 sm:p-6 bg-[#07090F] overflow-y-auto"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div
          className="absolute -top-28 -left-24 w-[420px] h-[420px] rounded-full opacity-25 blur-[120px]"
          style={{ background: 'radial-gradient(circle, #DE1B34 0%, transparent 70%)' }}
        />
        <div
          className="absolute -bottom-28 -right-24 w-[420px] h-[420px] rounded-full opacity-20 blur-[120px]"
          style={{ background: 'radial-gradient(circle, #F59E0B 0%, transparent 70%)' }}
        />
      </div>

      <motion.div
        variants={SUBTLE_ENTRANCE_VARIANTS}
        initial="hidden"
        animate="visible"
        className="relative z-10 w-full max-w-md rounded-[28px] p-[1.5px] shadow-[0_28px_80px_rgba(4,6,14,0.92)]"
        style={{
          background:
            'linear-gradient(135deg, rgba(222,27,52,0.85) 0%, rgba(255,255,255,0.16) 45%, rgba(245,158,11,0.85) 100%)',
        }}
      >
        <div className="rounded-[26.5px] bg-[#0D1018]/96 backdrop-blur-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <DropOfficialLogo className="h-[22px] w-auto max-w-[120px]" />
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#DE1B34]/15 border border-[#DE1B34]/40 text-[11px] font-bold text-[#FF8A9A]">
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
              <span>1 appareil à la fois</span>
            </span>
          </div>

          <div className="space-y-2">
            <h1
              id="takeover-dialog-title"
              className="text-xl sm:text-2xl font-black tracking-tight text-white leading-tight"
            >
              Compte déjà connecté sur un autre appareil
            </h1>
            <p
              id="takeover-dialog-desc"
              className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed"
            >
              Un compte DROP ne peut jamais être connecté simultanément sur 2 appareils. Si vous validez la connexion ici, l’autre appareil sera{' '}
              <strong className="text-[#FDE68A]">immédiatement déconnecté</strong>.
            </p>
          </div>

          {/* Carte appareil actuellement connecté */}
          <div className="rounded-2xl bg-[#131826] border border-amber-400/30 p-4 space-y-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Appareil qui sera déconnecté</span>
            </p>
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#090C14] border border-white/10 flex items-center justify-center shrink-0">
                {isOtherMobile ? (
                  <DropDevicePhoneIcon className="w-6 h-6" />
                ) : (
                  <DropDeviceLaptopIcon className="w-6 h-6" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">
                  {activeDeviceLabel}
                </p>
                <p className="text-xs text-[#A3A9BA]">
                  {formatLastSeenFr(activeDeviceLastSeenIso)}
                </p>
              </div>
            </div>
            <p className="text-[11px] text-[#8A93A8] pt-1 border-t border-white/[0.06]">
              Nouvel appareil : <span className="text-[#E2E8F0] font-medium">{currentDeviceLabel}</span>
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#DE1B34]/15 border border-[#DE1B34]/45 text-xs text-white font-medium"
            >
              {errorMessage}
            </div>
          )}

          <div className="flex flex-col gap-2.5 pt-1">
            <motion.button
              type="button"
              disabled={isSubmitting}
              whileTap={{ scale: 0.985 }}
              transition={SPRING_SNAPPY}
              onClick={onConfirmTakeover}
              className="w-full min-h-[52px] px-5 py-3 rounded-full bg-gradient-to-r from-[#DE1B34] to-[#F59E0B] hover:brightness-110 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-[0_12px_30px_rgba(222,27,52,0.35)] transition cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Déconnexion de l’autre appareil...</span>
                </>
              ) : (
                <span>Déconnecter l’autre appareil et continuer ici</span>
              )}
            </motion.button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={onCancelLogout}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-semibold text-[#CBD5E1] hover:text-white flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Annuler et rester sur l’autre appareil</span>
            </button>
          </div>
        </div>
      </motion.div>
    </main>
  );
};
