import React from 'react';
import { CheckCircle2, Info, Loader2, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { DropOfficialLogo } from '../../../components/CoverArtwork';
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
 * Modale Luxe affichée sur l'appareil DÉJÀ CONNECTÉ lorsqu'un second appareil demande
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
      className="font-sans fixed inset-0 z-[230] bg-black/85 backdrop-blur-lg flex items-center justify-center p-4 overflow-y-auto"
    >
      <motion.div
        variants={SUBTLE_ENTRANCE_VARIANTS}
        initial="hidden"
        animate="visible"
        className="w-full max-w-[440px] rounded-[28px] p-[1px] bg-gradient-to-b from-[#FCE29F]/60 via-[#E5B84B]/28 to-white/[0.1] shadow-[0_32px_90px_rgba(0,0,0,0.95)] my-auto"
      >
        <div className="rounded-[27px] bg-[#08090D] p-5 sm:p-6 space-y-4">
          <div className="relative z-30 flex items-center justify-between gap-2">
            <DropOfficialLogo className="h-[22px] w-auto max-w-[124px]" />
            <span className="px-2.5 py-1 rounded-full bg-[#E5B857]/12 border border-[#E5B857]/40 text-[10.5px] font-bold text-[#FCE29F] font-mono">
              Demande · {timeStr}
            </span>
          </div>

          <div className="relative z-10 flex items-center justify-center -my-1">
            <picture className="w-full max-w-[270px] block">
              <source srcSet="/session-lock-devices.webp" type="image/webp" />
              <img
                src="/session-lock-devices.jpg"
                alt="Transfert sécurisé de session DROP"
                width={820}
                height={461}
                loading="eager"
                decoding="async"
                draggable={false}
                className="w-full h-auto object-contain select-none"
                style={{
                  WebkitMaskImage:
                    'radial-gradient(ellipse 88% 84% at 50% 50%, #000 66%, transparent 100%)',
                  maskImage:
                    'radial-gradient(ellipse 88% 84% at 50% 50%, #000 66%, transparent 100%)',
                }}
              />
            </picture>
          </div>

          <div className="relative z-20 text-center space-y-1.5">
            <h2
              id="owner-handover-title"
              className="text-xl font-extrabold text-white leading-tight"
            >
              Autoriser un{' '}
              <span className="bg-gradient-to-b from-[#FCE29F] via-[#E5B857] to-[#C69232] bg-clip-text text-transparent">
                nouvel appareil
              </span>{' '}
              ?
            </h2>
            <p
              id="owner-handover-desc"
              className="text-xs sm:text-[13px] text-[#B8BECE] leading-relaxed"
            >
              Votre session sur <strong className="text-white">{currentDeviceLabel}</strong> ne sera{' '}
              <strong className="text-[#FCE29F]">jamais interrompue sans votre accord</strong>.
            </p>
          </div>

          <div className="relative z-20 rounded-2xl bg-[#0D0F16] border border-white/[0.12] p-3.5 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#07080C] border border-white/[0.1] flex items-center justify-center shrink-0">
              {isRequesterMobile ? (
                <DropDevicePhoneIcon className="w-6 h-6 text-[#E2E8F0]" />
              ) : (
                <DropDeviceLaptopIcon className="w-6 h-6 text-[#E2E8F0]" />
              )}
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-[#E5B857] block">
                Appareil demandeur
              </span>
              <p className="text-sm font-extrabold text-white truncate">
                {requestingDeviceLabel}
              </p>
            </div>
          </div>

          <div className="relative z-20 space-y-2.5 pt-1">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onDeny}
              className="w-full min-h-[48px] px-4 py-3 rounded-full bg-[linear-gradient(180deg,#F5DA8D_0%,#D9A546_50%,#B8842A_100%)] hover:brightness-105 disabled:opacity-60 text-[#090A0E] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer shadow-[0_10px_28px_-8px_rgba(229,184,75,0.45)]"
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
              className="w-full min-h-[48px] px-4 py-3 rounded-full bg-[#0A0C12] hover:bg-[#DE1B34]/15 border border-white/[0.18] hover:border-[#DE1B34]/55 disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#E5B857]" aria-hidden="true" />
              )}
              <span>Autoriser et me déconnecter d’ici</span>
            </button>

            <p className="text-[11px] text-center text-[#8E95A8] flex items-center justify-center gap-1.5">
              <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>En cas de doute, refusez : votre écoute continue immédiatement.</span>
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
