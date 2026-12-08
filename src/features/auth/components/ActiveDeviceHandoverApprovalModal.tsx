import React from 'react';
import { AlertTriangle, CheckCircle2, Loader2, ShieldCheck, XCircle } from 'lucide-react';
import { motion } from 'motion/react';
import {
  DropDeviceLaptopIcon,
  DropDevicePhoneIcon,
} from '../../../shared/ui/PremiumIcons';
import { SUBTLE_ENTRANCE_VARIANTS } from '../../../shared/ui/springMotion';

export interface ActiveDeviceHandoverApprovalModalProps {
  requestingDeviceLabel: string;
  requestedAtIso: string;
  currentDeviceLabel: string;
  isSubmitting: boolean;
  onDeny: () => void;
  onApprove: () => void;
}

/**
 * Modale affichée sur l'appareil DÉJÀ CONNECTÉ lorsqu'un second appareil demande
 * l'accès au compte. Seul cet appareil connecté a le pouvoir d'autoriser (et se déconnecter)
 * ou de refuser (et continuer son écoute sans aucune coupure).
 */
export const ActiveDeviceHandoverApprovalModal: React.FC<
  ActiveDeviceHandoverApprovalModalProps
> = ({
  requestingDeviceLabel,
  requestedAtIso,
  currentDeviceLabel,
  isSubmitting,
  onDeny,
  onApprove,
}) => {
  const isRequesterMobile = /iPhone|Android|Mobile|iPad/i.test(requestingDeviceLabel);
  const timeStr = (() => {
    try {
      return new Date(requestedAtIso).toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return 'à l’instant';
    }
  })();

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="owner-handover-title"
      aria-describedby="owner-handover-desc"
      className="fixed inset-0 z-[185] bg-[#07090F]/85 backdrop-blur-lg flex items-center justify-center p-4"
    >
      <motion.div
        variants={SUBTLE_ENTRANCE_VARIANTS}
        initial="hidden"
        animate="visible"
        className="w-full max-w-md rounded-[28px] p-[1.5px] shadow-[0_28px_80px_rgba(0,0,0,0.92)]"
        style={{
          background:
            'linear-gradient(135deg, rgba(245,158,11,0.9) 0%, rgba(255,255,255,0.16) 45%, rgba(222,27,52,0.85) 100%)',
        }}
      >
        <div className="rounded-[26.5px] bg-[#0D1018] p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/40 text-[11px] font-extrabold text-amber-300">
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Demande de connexion détectée</span>
            </span>
            <span className="text-[11px] font-mono text-[#A3A9BA]">{timeStr}</span>
          </div>

          <div className="space-y-2">
            <h2
              id="owner-handover-title"
              className="text-lg sm:text-xl font-black text-white leading-tight"
            >
              Un autre appareil souhaite ouvrir votre compte DROP
            </h2>
            <p
              id="owner-handover-desc"
              className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed"
            >
              Votre session sur <strong className="text-white">{currentDeviceLabel}</strong> ne sera{' '}
              <strong className="text-emerald-300">jamais interrompue sans votre accord</strong>. Choisissez si vous autorisez cet autre appareil :
            </p>
          </div>

          <div className="rounded-2xl bg-[#131826] border border-white/12 p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#090C14] border border-white/10 flex items-center justify-center shrink-0">
              {isRequesterMobile ? (
                <DropDevicePhoneIcon className="w-6 h-6" />
              ) : (
                <DropDeviceLaptopIcon className="w-6 h-6" />
              )}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 block">
                Appareil demandeur
              </span>
              <p className="text-sm font-extrabold text-white truncate">
                {requestingDeviceLabel}
              </p>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onDeny}
              className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#07090F] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-emerald-500/20"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Refuser et rester connecté ici</span>
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={onApprove}
              className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[#DE1B34]/20 hover:bg-[#DE1B34]/30 border border-[#DE1B34]/50 disabled:opacity-60 text-rose-100 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-rose-300" aria-hidden="true" />
              )}
              <span>Autoriser et me déconnecter d’ici</span>
            </button>

            <p className="text-[10.5px] text-center text-[#8A93A8] flex items-center justify-center gap-1">
              <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>En cas de doute, refusez : votre écoute continue immédiatement.</span>
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
