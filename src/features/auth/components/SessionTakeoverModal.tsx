import React from 'react';
import { Clock, Loader2, LogOut, RefreshCw, ShieldAlert, XCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { DropOfficialLogo } from '../../../components/CoverArtwork';
import {
  DropDeviceLaptopIcon,
  DropDevicePhoneIcon,
} from '../../../shared/ui/PremiumIcons';
import { SUBTLE_ENTRANCE_VARIANTS } from '../../../shared/ui/springMotion';

export interface SessionTakeoverModalProps {
  activeDeviceLabel: string;
  activeDeviceLastSeenIso: string;
  currentDeviceLabel: string;
  handoverStatus: 'PENDING' | 'DENIED' | 'EXPIRED';
  isRetrying?: boolean;
  errorMessage?: string | null;
  onRetryRequest: () => void;
  onCancelLogout: () => void;
}

function formatLastSeenFr(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (!Number.isFinite(diffSec)) return 'Actif à l’instant';
  if (diffSec < 120) return 'En ligne à l’instant';
  if (diffSec < 3600) return `Actif il y a ${Math.floor(diffSec / 60)} min`;
  return `Actif il y a ${Math.floor(diffSec / 3600)} h`;
}

/**
 * Écran affiché sur le NOUVEL appareil qui demande l'accès.
 * Ne propose JAMAIS de déconnecter de force l'appareil déjà connecté :
 * attend impérativement la validation expresse de l'utilisateur sur l'appareil actif.
 */
export const SessionTakeoverModal: React.FC<SessionTakeoverModalProps> = ({
  activeDeviceLabel,
  activeDeviceLastSeenIso,
  currentDeviceLabel,
  handoverStatus,
  isRetrying = false,
  errorMessage,
  onRetryRequest,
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
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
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
            handoverStatus === 'DENIED'
              ? 'linear-gradient(135deg, rgba(222,27,52,0.95) 0%, rgba(255,255,255,0.14) 100%)'
              : 'linear-gradient(135deg, rgba(56,189,248,0.85) 0%, rgba(255,255,255,0.16) 45%, rgba(245,158,11,0.85) 100%)',
        }}
      >
        <div className="rounded-[26.5px] bg-[#0D1018]/96 backdrop-blur-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <DropOfficialLogo className="h-[22px] w-auto max-w-[120px]" />
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/40 text-[11px] font-bold text-sky-300">
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Validation propriétaire</span>
            </span>
          </div>

          <div className="space-y-2">
            <h1
              id="takeover-dialog-title"
              className="text-xl sm:text-2xl font-black tracking-tight text-white leading-tight"
            >
              {handoverStatus === 'DENIED'
                ? 'Connexion refusée par l’appareil connecté'
                : handoverStatus === 'EXPIRED'
                  ? 'Demande de confirmation expirée'
                  : 'Validation requise sur votre appareil connecté'}
            </h1>
            <p
              id="takeover-dialog-desc"
              className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed"
            >
              {handoverStatus === 'DENIED' ? (
                <>
                  L’utilisateur connecté sur <strong className="text-white">{activeDeviceLabel}</strong>{' '}
                  a refusé le transfert de session. Sa session reste active et cet appareil reste bloqué.
                </>
              ) : (
                <>
                  DROP n’interrompt jamais une session en cours sans accord exprès. Une demande d’autorisation vient d’être envoyée à{' '}
                  <strong className="text-[#FDE68A]">{activeDeviceLabel}</strong> : validez directement depuis cet appareil pour ouvrir DROP ici.
                </>
              )}
            </p>
          </div>

          {/* Carte appareil actuellement connecté */}
          <div className="rounded-2xl bg-[#131826] border border-sky-400/30 p-4 space-y-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
              {handoverStatus === 'DENIED' ? (
                <XCircle className="w-3.5 h-3.5 text-rose-400" aria-hidden="true" />
              ) : handoverStatus === 'EXPIRED' ? (
                <Clock className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
              ) : (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300" aria-hidden="true" />
              )}
              <span>
                {handoverStatus === 'DENIED'
                  ? 'Demande refusée sur l’appareil actif'
                  : handoverStatus === 'EXPIRED'
                    ? 'Aucune réponse reçue dans le délai'
                    : 'En attente de validation sur l’appareil actif...'}
              </span>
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
                <p className="text-sm font-bold text-white truncate">{activeDeviceLabel}</p>
                <p className="text-xs text-[#A3A9BA]">{formatLastSeenFr(activeDeviceLastSeenIso)}</p>
              </div>
            </div>
            <p className="text-[11px] text-[#8A93A8] pt-1 border-t border-white/[0.06]">
              Nouvel appareil demandeur : <strong className="text-[#E2E8F0]">{currentDeviceLabel}</strong>
            </p>
          </div>

          {errorMessage && (
            <p
              role="alert"
              className="p-3 rounded-xl bg-[#DE1B34]/15 border border-[#DE1B34]/40 text-xs text-rose-200 font-semibold"
            >
              {errorMessage}
            </p>
          )}

          <div className="space-y-2.5 pt-1">
            {(handoverStatus === 'DENIED' || handoverStatus === 'EXPIRED') && (
              <button
                type="button"
                disabled={isRetrying}
                onClick={onRetryRequest}
                className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/45 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
              >
                {isRetrying ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                )}
                <span>Renvoyer une demande à l’appareil connecté</span>
              </button>
            )}

            <button
              type="button"
              onClick={onCancelLogout}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/15 text-xs sm:text-sm font-semibold text-[#E2E8F0] flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Annuler et revenir à la connexion</span>
            </button>
          </div>
        </div>
      </motion.div>
    </main>
  );
};
