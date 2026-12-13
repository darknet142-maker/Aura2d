import React, { useEffect, useState } from 'react';
import {
  Clock,
  Info,
  Loader2,
  LogOut,
  RefreshCw,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { DropOfficialLogo } from '../../../components/CoverArtwork';
import {
  DropDeviceLaptopIcon,
  DropDevicePhoneIcon,
} from '../../../shared/ui/PremiumIcons';
import { SUBTLE_ENTRANCE_VARIANTS } from '../../../shared/ui/springMotion';

export const HANDOVER_RESEND_COOLDOWN_SEC = 30;

export interface SessionTakeoverModalProps {
  activeDeviceLabel: string;
  activeDeviceLastSeenIso: string;
  currentDeviceLabel: string;
  handoverStatus: 'PENDING' | 'DENIED' | 'EXPIRED';
  /** Horodatage (ms) de la dernière demande envoyée, pilote le compte à rebours de relance. */
  lastSentAtMs?: number;
  isRetrying?: boolean;
  errorMessage?: string | null;
  onRetryRequest: () => void;
  onCancelLogout: () => void;
}

function formatLastSeenFr(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (!Number.isFinite(diffSec)) return 'Connecté à l’instant';
  if (diffSec < 60) return 'Connecté il y a : < 1 min';
  if (diffSec < 3600) return `Connecté il y a : ${Math.floor(diffSec / 60)} min`;
  return `Connecté il y a : ${Math.floor(diffSec / 3600)} h`;
}

/**
 * Carte Luxe « Session unique autorisée » — D.A. obsidienne & or champagne DROP.
 * Affiche l'appareil actif, la demande envoyée, un compte à rebours en direct
 * permettant de relancer une demande sans tout recommencer, et ne déconnecte JAMAIS
 * l'appareil actif sans validation expresse du propriétaire.
 */
export const SessionTakeoverModal: React.FC<SessionTakeoverModalProps> = ({
  activeDeviceLabel,
  activeDeviceLastSeenIso,
  currentDeviceLabel,
  handoverStatus,
  lastSentAtMs,
  isRetrying = false,
  errorMessage,
  onRetryRequest,
  onCancelLogout,
}) => {
  const isOtherMobile = /iPhone|Android|Mobile|iPad/i.test(activeDeviceLabel);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const remainingCooldownSec = (() => {
    if (handoverStatus === 'DENIED' || handoverStatus === 'EXPIRED') return 0;
    if (!lastSentAtMs) return 0;
    const elapsedSec = Math.floor((nowMs - lastSentAtMs) / 1000);
    return Math.max(0, HANDOVER_RESEND_COOLDOWN_SEC - elapsedSec);
  })();

  const canResendNow = !isRetrying && remainingCooldownSec === 0;

  return (
    <main
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="takeover-dialog-title"
      aria-describedby="takeover-dialog-desc"
      className="font-sans relative z-40 flex-1 w-full min-h-[100dvh] flex items-center justify-center px-3.5 py-5 sm:p-6 bg-[#040508] overflow-y-auto"
    >
      {/* Halo ambiant obsidienne/champagne discret */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_50%_28%,rgba(229,184,75,0.09)_0%,rgba(4,5,8,0)_60%)]"
      />

      <motion.div
        variants={SUBTLE_ENTRANCE_VARIANTS}
        initial="hidden"
        animate="visible"
        className="relative z-10 w-full max-w-[448px] rounded-[28px] p-[1px] bg-gradient-to-b from-white/[0.18] via-[#E5B84B]/22 to-white/[0.08] shadow-[0_32px_90px_rgba(0,0,0,0.94)]"
      >
        <div className="relative rounded-[27px] bg-[#08090D] overflow-hidden px-5 sm:px-7 pt-5 pb-6 space-y-5">
          {/* En-tête toujours au premier plan (z-30) : Logo officiel DROP + bouton fermer */}
          <header className="relative z-30 flex items-center justify-between gap-2">
            <DropOfficialLogo className="h-[22px] sm:h-[25px] w-auto max-w-[132px]" />
            <button
              type="button"
              onClick={onCancelLogout}
              aria-label="Annuler et revenir à la connexion"
              className="w-10 h-10 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.14] text-[#E5E7EB] hover:text-white flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
            </button>
          </header>

          {/* Scène 3D Appareils + Bouclier Cadenas Or sur socle (optimisée 12 Ko WebP) */}
          <div className="relative z-10 -mx-2 -mt-2 flex items-center justify-center">
            <picture className="w-full max-w-[360px] block">
              <source srcSet="/session-lock-devices.webp" type="image/webp" />
              <img
                src="/session-lock-devices.jpg"
                alt="Session unique DROP sécurisée sur ordinateur, mobile et tablette"
                width={820}
                height={461}
                loading="eager"
                decoding="async"
                fetchPriority="high"
                draggable={false}
                className="w-full h-auto object-contain select-none rounded-2xl"
                style={{
                  WebkitMaskImage:
                    'radial-gradient(ellipse 88% 84% at 50% 50%, #000 66%, transparent 100%)',
                  maskImage:
                    'radial-gradient(ellipse 88% 84% at 50% 50%, #000 66%, transparent 100%)',
                }}
              />
            </picture>
          </div>

          {/* Titre bicolore + Explication */}
          <div className="relative z-20 text-center space-y-2 -mt-2">
            <h1
              id="takeover-dialog-title"
              className="text-[24px] sm:text-[27px] font-extrabold tracking-tight leading-[1.12] text-white"
            >
              {handoverStatus === 'DENIED' ? (
                <>
                  Connexion{' '}
                  <span className="text-rose-400">refusée</span>
                </>
              ) : handoverStatus === 'EXPIRED' ? (
                <>
                  Demande{' '}
                  <span className="text-[#E5B857]">expirée</span>
                </>
              ) : (
                <>
                  Session unique{' '}
                  <span className="bg-gradient-to-b from-[#FCE29F] via-[#E5B857] to-[#C69232] bg-clip-text text-transparent">
                    autorisée
                  </span>
                </>
              )}
            </h1>
            <p
              id="takeover-dialog-desc"
              className="text-[13px] sm:text-[14px] text-[#B8BECE] leading-relaxed max-w-[360px] mx-auto"
            >
              {handoverStatus === 'DENIED' ? (
                <>
                  L’utilisateur connecté sur{' '}
                  <strong className="text-white">{activeDeviceLabel}</strong> a refusé le transfert.
                  Sa session reste protégée.
                </>
              ) : (
                <>
                  Pour des raisons de sécurité, votre compte DROP ne peut être utilisé que sur un
                  seul appareil à la fois. Validez la demande envoyée sur votre appareil actif.
                </>
              )}
            </p>
          </div>

          {/* Carte Appareil actuellement connecté (fidèle au visuel DROP) */}
          <div className="relative z-20 rounded-2xl bg-[#0D0F16] border border-white/[0.12] px-4 py-3.5 space-y-2.5">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-[#07080C] border border-white/[0.1] flex items-center justify-center shrink-0">
                {isOtherMobile ? (
                  <DropDevicePhoneIcon className="w-6 h-6 text-[#E2E8F0]" />
                ) : (
                  <DropDeviceLaptopIcon className="w-6 h-6 text-[#E2E8F0]" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-[11.5px] font-bold text-[#E5B857]">
                  Appareil actuellement connecté
                </p>
                <p className="text-[15px] font-extrabold text-white truncate">
                  {activeDeviceLabel}
                </p>
                <p className="text-[12px] text-[#94A3B8] inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" aria-hidden="true" />
                  <span>{formatLastSeenFr(activeDeviceLastSeenIso)}</span>
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-white/[0.07] flex items-center justify-between gap-2 text-[11px] text-[#8E95A8]">
              <span className="truncate">
                Nouvel appareil : <strong className="text-[#E2E8F0]">{currentDeviceLabel}</strong>
              </span>
              {handoverStatus === 'PENDING' && (
                <span className="inline-flex items-center gap-1.5 text-[#E5B857] font-semibold shrink-0">
                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                  <span>En attente…</span>
                </span>
              )}
            </div>
          </div>

          {errorMessage && (
            <p
              role="alert"
              className="relative z-20 p-3 rounded-xl bg-[#DE1B34]/15 border border-[#DE1B34]/40 text-xs text-rose-200 font-semibold text-center"
            >
              {errorMessage}
            </p>
          )}

          {/* Boutons d'action : Or champagne avec compte à rebours + Obsidienne contour */}
          <div className="relative z-20 space-y-3 pt-0.5">
            <button
              type="button"
              data-testid="handover-resend-btn"
              disabled={!canResendNow}
              onClick={onRetryRequest}
              className={`w-full min-h-[50px] px-5 py-3 rounded-full text-[13.5px] sm:text-[14.5px] font-extrabold flex items-center justify-center gap-2.5 transition cursor-pointer ${
                canResendNow
                  ? 'bg-[linear-gradient(180deg,#F5DA8D_0%,#D9A546_50%,#B8842A_100%)] hover:brightness-105 text-[#090A0E] shadow-[0_10px_28px_-8px_rgba(229,184,75,0.5)] active:scale-[0.99]'
                  : 'bg-[linear-gradient(180deg,rgba(245,218,141,0.34)_0%,rgba(184,132,42,0.28)_100%)] border border-[#E5B857]/40 text-[#F5E7C4] cursor-not-allowed'
              }`}
            >
              {isRetrying ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <RefreshCw className="w-4 h-4 stroke-[2.2] shrink-0" aria-hidden="true" />
              )}
              <span className="tabular-nums" aria-live="polite">
                {isRetrying
                  ? 'Envoi de la demande…'
                  : remainingCooldownSec > 0
                    ? `Relancer la demande (${remainingCooldownSec} s)`
                    : 'Relancer la demande sur cet appareil'}
              </span>
            </button>

            <button
              type="button"
              onClick={onCancelLogout}
              className="w-full min-h-[48px] px-5 py-3 rounded-full bg-[#0A0C12] hover:bg-white/[0.06] border border-white/[0.16] text-[13px] sm:text-[14px] font-semibold text-[#E5E7EB] hover:text-white flex items-center justify-center gap-2.5 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Déconnecter et se connecter ailleurs</span>
            </button>
          </div>

          {/* Pied de sécurité fidèle au visuel */}
          <p className="relative z-20 pt-0.5 text-[11.5px] text-[#8E95A8] flex items-center justify-center gap-1.5 text-center">
            <Info className="w-3.5 h-3.5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
            <span>Cette mesure protège votre compte et vos données.</span>
          </p>
        </div>
      </motion.div>
    </main>
  );
};
