import React, { useEffect, useId, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Calendar,
  Check,
  Download,
  Flame,
  Info,
  Share2,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import { DropOfficialLogo } from '../../../components/CoverArtwork';
import {
  claimDailyRecurringReward,
  DAILY_STREAK_TIERS,
  getDailyStreakInfo,
  type UserStreakInfo,
} from '../services/recurring-reward.service';
import { getOrCreateUserWallet } from '../services/token-ledger.service';
import {
  claimServerDailyRewardRemote,
  fetchServerDailyRewardStatusRemote,
} from '../../../services/remoteServerSync';

export interface RecurringRewardModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  onToast: (msg: string, dotColor?: string) => void;
}

const BARCODE_WEIGHTS = [
  2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 1, 3, 2, 1, 2, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 3, 1, 2,
];

function buildVoucherSerial(userId: string, day: number): string {
  const safe = userId || 'usr-default';
  let hash = 0;
  for (let i = 0; i < safe.length; i += 1) {
    hash = (hash * 31 + safe.charCodeAt(i)) % 99;
  }
  const suffix = String(((hash + day * 11) % 89) + 10).padStart(2, '0');
  const year = new Date().getFullYear();
  return `#DRP-${year}-STK-${suffix}`;
}

/**
 * Exporte une image PNG nette du voucher quotidien DROP pour sauvegarde galerie.
 */
function exportVoucherPng(params: {
  tokens: number;
  title: string;
  voucherCode: string;
  streakDay: number;
}): boolean {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    const bg = ctx.createLinearGradient(0, 0, 960, 540);
    bg.addColorStop(0, '#090A0E');
    bg.addColorStop(0.5, '#15120B');
    bg.addColorStop(1, '#08090C');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 960, 540);

    // Cadre doré du ticket
    ctx.strokeStyle = '#E5B857';
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 48, 864, 444);

    // Ligne de perforation
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = 'rgba(229, 184, 87, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(660, 62);
    ctx.lineTo(660, 478);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#D7BE82';
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('VOUCHER QUOTIDIEN · DROP', 92, 126);

    const goldGrad = ctx.createLinearGradient(0, 150, 0, 270);
    goldGrad.addColorStop(0, '#FFF1C1');
    goldGrad.addColorStop(0.5, '#E9BA5D');
    goldGrad.addColorStop(1, '#A77424');
    ctx.fillStyle = goldGrad;
    ctx.font = '900 108px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`+${params.tokens}`, 88, 250);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'italic 800 44px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('JETONS', 310, 244);

    ctx.fillStyle = '#E6D6B0';
    ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`⚡ ${params.title}`, 92, 308);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('N° DE VOUCHER', 92, 392);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 28px monospace';
    ctx.fillText(params.voucherCode, 92, 430);

    ctx.fillStyle = '#E5B857';
    ctx.font = '800 38px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('DROP', 715, 256);
    ctx.fillStyle = '#C9B27D';
    ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('PLAY · EARN · MORE', 694, 290);
    ctx.fillText(`SÉRIE ${params.streakDay} / 7`, 725, 336);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `DROP_Voucher_${params.voucherCode.replace(/[^A-Z0-9-]/gi, '')}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  } catch {
    return false;
  }
}

/**
 * Carte Luxe « Voucher Quotidien » — D.A. obsidienne & or champagne DROP.
 * Fidèle au visuel validé : logo officiel DROP en haut à gauche, pilule Série 7 jours,
 * ticket perforé doré avec code-barres & N° de voucher, barre de progression 1/7,
 * bandeau de validation vert émeraude et actions Partager / Télécharger fonctionnelles.
 */
export const RecurringRewardModal: React.FC<RecurringRewardModalProps> = ({
  isOpen,
  onClose,
  userId,
  onToast,
}) => {
  const [streakInfo, setStreakInfo] = useState<UserStreakInfo>(() => getDailyStreakInfo(userId));
  const [serverBalance, setServerBalance] = useState<number | null>(null);
  const [isClaiming, setIsClaiming] = useState(false);
  const [justClaimed, setJustClaimed] = useState(false);
  const [sharedOk, setSharedOk] = useState(false);
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;
    setStreakInfo(getDailyStreakInfo(userId));
    setJustClaimed(false);
    setSharedOk(false);

    // Synchronisation autoritaire depuis Supabase (GET /api/tokens/daily-claim/status)
    let cancelled = false;
    void fetchServerDailyRewardStatusRemote().then((remote) => {
      if (cancelled || !remote) return;
      const tier = DAILY_STREAK_TIERS[remote.effectiveDay] || DAILY_STREAK_TIERS[1];
      const hours = Math.floor(remote.msUntilNextUtcReset / 3_600_000);
      const mins = Math.floor((remote.msUntilNextUtcReset % 3_600_000) / 60_000);
      setServerBalance(remote.availableBalanceTokens);
      setStreakInfo((prev) => ({
        ...prev,
        effectiveDay: remote.effectiveDay,
        currentTier: { ...tier, tokens: remote.rewardTokens },
        canClaimToday: remote.canClaimToday,
        msUntilNextDrop: remote.msUntilNextUtcReset,
        formattedCountdown: `${hours}h ${String(mins).padStart(2, '0')}m`,
      }));
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, userId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const voucherSerial = useMemo(
    () => buildVoucherSerial(userId, streakInfo.effectiveDay),
    [userId, streakInfo.effectiveDay]
  );

  if (!isOpen) return null;

  const currentWallet = getOrCreateUserWallet(userId || 'usr-default');
  const displayBalance = serverBalance ?? currentWallet.availableBalanceTokens;
  const isAvailable = streakInfo.canClaimToday && !justClaimed;
  const activeDay = Math.max(1, Math.min(7, streakInfo.effectiveDay));

  const handleClaim = async () => {
    if (!isAvailable || isClaiming) return;
    setIsClaiming(true);
    try {
      // 1. Appel serveur autoritaire (Supabase DB + Ledger immuable)
      const remoteRes = await claimServerDailyRewardRemote();
      if (remoteRes.ok && typeof remoteRes.rewardTokens === 'number') {
        setJustClaimed(true);
        if (typeof remoteRes.availableBalanceTokens === 'number') {
          setServerBalance(remoteRes.availableBalanceTokens);
        }
        setStreakInfo((prev) => ({ ...prev, canClaimToday: false }));
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('drop:token-balance-updated', {
              detail: {
                userId,
                newBalance: remoteRes.availableBalanceTokens ?? displayBalance + remoteRes.rewardTokens,
                earned: remoteRes.rewardTokens,
              },
            })
          );
        }
        onToast(
          `Voucher validé ! +${remoteRes.rewardTokens} Jetons crédités sur votre compte`,
          'bg-emerald-400'
        );
        return;
      }
      if (remoteRes.alreadyClaimed) {
        setJustClaimed(true);
        setStreakInfo((prev) => ({ ...prev, canClaimToday: false }));
        onToast('Récompense quotidienne déjà validée aujourd’hui.', 'bg-amber-400');
        return;
      }

      // 2. Repli uniquement si session hors-ligne / environnement de test sans token Bearer
      const hasSessionToken =
        typeof window !== 'undefined' &&
        Boolean(window.sessionStorage.getItem('drop_session_token_v1'));
      if (hasSessionToken) {
        onToast(remoteRes.error || 'Impossible de valider le voucher sur le serveur.', 'bg-rose-500');
        return;
      }

      const result = claimDailyRecurringReward(userId);
      if (result.success) {
        setJustClaimed(true);
        setStreakInfo(getDailyStreakInfo(userId));
        onToast(
          `Voucher validé ! +${result.tokensAwarded} Jetons crédités sur votre compte`,
          'bg-emerald-400'
        );
      } else {
        onToast(result.error || 'Impossible de réclamer le voucher.', 'bg-rose-500');
      }
    } catch {
      onToast('Erreur inattendue lors de la réclamation.', 'bg-rose-500');
    } finally {
      setIsClaiming(false);
    }
  };

  const handleShareVoucher = async () => {
    const shareText = `Voucher Quotidien DROP ${voucherSerial} : +${streakInfo.currentTier.tokens} Jetons (${streakInfo.currentTier.title}) · Série ${activeDay}/7 sur DROP !`;
    const shareUrl =
      typeof window !== 'undefined' ? window.location.origin : 'https://aura2d.vercel.app';
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: 'Mon Voucher Quotidien DROP',
          text: shareText,
          url: shareUrl,
        });
      } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
      }
      setSharedOk(true);
      onToast('Voucher copié / prêt à être partagé', 'bg-amber-400');
      window.setTimeout(() => setSharedOk(false), 2200);
    } catch {
      // Partage annulé par l'utilisateur
    }
  };

  const handleDownloadVoucher = () => {
    const ok = exportVoucherPng({
      tokens: streakInfo.currentTier.tokens,
      title: streakInfo.currentTier.title,
      voucherCode: voucherSerial,
      streakDay: activeDay,
    });
    if (ok) {
      onToast(`Reçu ${voucherSerial} enregistré`, 'bg-emerald-400');
    } else {
      onToast('Export indisponible sur cet appareil', 'bg-amber-400');
    }
  };

  return (
    <div
      role="dialog"
      data-dark-surface="true"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[190] bg-black/82 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto select-none"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Fermer en cliquant à l’extérieur"
        className="fixed inset-0 z-0 cursor-default bg-transparent"
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
        data-testid="daily-voucher-luxury-card"
        className="relative z-10 w-full max-w-[440px] rounded-[28px] overflow-hidden bg-[#08090D] border border-[#E5B857]/35 shadow-[0_32px_90px_rgba(0,0,0,0.92)] my-auto"
      >
        {/* Rubans dorés subtils en arrière-plan (z-0, jamais devant le contenu) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0"
          style={{
            background:
              'radial-gradient(ellipse 85% 42% at 50% 0%, rgba(229,184,87,0.16) 0%, transparent 65%), radial-gradient(ellipse 70% 40% at 88% 82%, rgba(212,160,64,0.12) 0%, transparent 62%), radial-gradient(ellipse 65% 38% at 10% 85%, rgba(212,160,64,0.11) 0%, transparent 60%)',
          }}
        />

        <div className="relative z-20 p-5 sm:p-6 space-y-4">
          {/* 1. En-tête : Logo officiel DROP + Pilule Série 7 jours + Fermer */}
          <div className="relative z-30 flex items-center justify-between gap-2">
            <DropOfficialLogo className="h-6 sm:h-7 w-auto shrink-0" />

            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#12100B]/95 border border-[#E5B857]/45 text-[11.5px] font-bold text-[#F5E7C4] shadow-inner">
                <Calendar className="w-3.5 h-3.5 text-[#E5B857] shrink-0" aria-hidden="true" />
                <span className="text-white/25" aria-hidden="true">
                  |
                </span>
                <span>Série 7 jours</span>
                <Flame className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B]/70 shrink-0" aria-hidden="true" />
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer le voucher quotidien"
                className="w-9 h-9 rounded-full bg-[#12141B] hover:bg-white/[0.12] border border-white/[0.14] text-[#CBD5E1] hover:text-white flex items-center justify-center shrink-0 transition cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5B857]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <h2 id={titleId} className="sr-only">
            Voucher quotidien DROP — Série {activeDay} sur 7
          </h2>

          {/* 2. Ticket Perforé Doré Métallique avec brillance traversante luxe (zéro lueur floue) */}
          <div className="relative z-20 rounded-[20px] p-[1.5px] bg-[linear-gradient(135deg,#F7E098_0%,#9E6B1E_30%,#F2D078_52%,#8E5D16_78%,#F7E098_100%)]">
            {/* Encoches semi-circulaires authentiques de ticket */}
            <span
              aria-hidden="true"
              className="absolute -left-2.5 top-1/2 -translate-y-1/2 z-30 w-5 h-5 rounded-full bg-[#08090D] border-r border-[#E5B857]/75"
            />
            <span
              aria-hidden="true"
              className="absolute -right-2.5 top-1/2 -translate-y-1/2 z-30 w-5 h-5 rounded-full bg-[#08090D] border-l border-[#E5B857]/75"
            />

            <div
              className="drop-luxury-sheen relative rounded-[18.5px] overflow-hidden grid grid-cols-[1fr_31%] bg-[#0B0A08]"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(135deg, rgba(229,184,87,0.035) 0px, rgba(229,184,87,0.035) 1px, transparent 1px, transparent 10px)',
              }}
            >
              {/* Partie gauche : Valeur, Titre, N° Voucher & Code-barres */}
              <div className="p-4 sm:p-5 pr-3 flex flex-col justify-between gap-2.5 min-w-0">
                <div className="space-y-1">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D8BE82]">
                    Voucher quotidien
                  </p>

                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-[42px] sm:text-[48px] font-black leading-none tracking-tight tabular-nums bg-gradient-to-b from-[#FFF3C7] via-[#E8B857] to-[#A4701E] bg-clip-text text-transparent">
                      +{streakInfo.currentTier.tokens}
                    </span>
                    <span className="text-lg sm:text-[22px] font-black italic tracking-wide text-white">
                      JETONS
                    </span>
                  </div>

                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8D9B5]">
                    <Zap className="w-3.5 h-3.5 text-[#F2C45A] fill-[#F2C45A] shrink-0" aria-hidden="true" />
                    <span className="truncate">{streakInfo.currentTier.title}</span>
                  </p>
                </div>

                {/* Séparateur doré fin */}
                <div className="h-[1px] w-full bg-gradient-to-r from-[#E5B857]/45 via-[#E5B857]/20 to-transparent" />

                {/* Bas du ticket : N° de voucher + Code-barres vectoriel */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="min-w-0">
                    <span className="block text-[8.5px] font-bold uppercase tracking-[0.14em] text-[#9E957F]">
                      N° de voucher
                    </span>
                    <span className="block text-[11px] sm:text-[12px] font-mono font-extrabold text-white tracking-tight truncate">
                      {voucherSerial}
                    </span>
                  </div>

                  <span className="h-7 w-[1px] bg-white/15 shrink-0" aria-hidden="true" />

                  <svg
                    viewBox="0 0 96 28"
                    className="h-7 w-20 sm:w-24 shrink-0 text-[#E6E8EE]"
                    aria-hidden="true"
                  >
                    {BARCODE_WEIGHTS.reduce<{ x: number; els: React.ReactNode[] }>(
                      (acc, w, idx) => {
                        if (idx % 2 === 0) {
                          acc.els.push(
                            <rect
                              key={idx}
                              x={acc.x}
                              y={1}
                              width={w * 1.45}
                              height={26}
                              fill="currentColor"
                              opacity={0.9}
                            />
                          );
                        }
                        acc.x += w * 1.65;
                        return acc;
                      },
                      { x: 1, els: [] }
                    ).els}
                  </svg>
                </div>
              </div>

              {/* Souche droite séparée par une perforation verticale dorée */}
              <div className="relative border-l border-dashed border-[#E5B857]/45 px-2.5 py-4 flex flex-col items-center justify-center text-center gap-2">
                <div className="w-12 h-12 rounded-2xl bg-[#E5B857]/12 border border-[#E5B857]/35 flex items-center justify-center p-2">
                  <DropOfficialLogo className="h-5 w-auto" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-[11px] font-black tracking-[0.16em] text-[#F2D180]">DROP</p>
                  <p className="text-[7.5px] font-bold uppercase tracking-[0.14em] text-[#C8AE74] leading-tight">
                    PLAY · EARN · MORE
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Capsule Statistiques : Expiration + Série en cours (X / 7 avec 7 points) */}
          <div className="relative z-20 rounded-2xl bg-[#101218]/95 border border-white/[0.1] px-4 py-3.5 grid grid-cols-[44%_56%] items-center gap-2">
            {/* Gauche : Expire dans */}
            <div className="flex items-center gap-2.5 pr-2 border-r border-white/[0.08] min-w-0">
              <div className="w-9 h-9 rounded-full border border-[#E5B857]/60 bg-[#E5B857]/10 flex items-center justify-center shrink-0">
                <Check className="w-4 h-4 text-[#F2C45A]" strokeWidth={2.5} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block text-[10.5px] text-[#94A3B8] truncate">
                  {isAvailable ? 'Expire dans' : 'Prochain dans'}
                </span>
                <span className="block text-base sm:text-[17px] font-extrabold text-[#F2C45A] tabular-nums leading-tight truncate">
                  {isAvailable ? '< 24h' : streakInfo.formattedCountdown}
                </span>
              </div>
            </div>

            {/* Droite : Série en cours + 7 points */}
            <div className="flex items-center gap-2.5 pl-1 min-w-0">
              <TrendingUp className="w-5 h-5 text-[#F2C45A] shrink-0" strokeWidth={2} aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-1">
                <span className="block text-[10.5px] text-[#94A3B8]">Série en cours</span>
                <div className="flex items-center gap-2">
                  <span className="text-[15px] font-extrabold text-white tabular-nums shrink-0">
                    {activeDay} / 7
                  </span>
                  <div
                    className="flex items-center gap-1"
                    aria-label={`Jour ${activeDay} sur 7 de la série`}
                  >
                    {[1, 2, 3, 4, 5, 6, 7].map((dayNum) => {
                      const completed = !isAvailable
                        ? dayNum <= activeDay
                        : dayNum < activeDay;
                      const isCurrent = dayNum === activeDay;
                      return (
                        <span
                          key={dayNum}
                          title={`Jour ${dayNum}`}
                          className={`w-2 h-2 rounded-full transition-all ${
                            isCurrent
                              ? 'bg-[#F5DA8D] ring-2 ring-[#E5B857]/55'
                              : completed
                                ? 'bg-[#D9A546]'
                                : 'bg-white/20'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4. Bandeau Réclamation ou Confirmation Vert Émeraude (zéro lueur floue) */}
          {isAvailable ? (
            <button
              type="button"
              data-testid="claim-daily-voucher-btn"
              disabled={isClaiming}
              onClick={() => void handleClaim()}
              className="relative z-20 w-full min-h-[48px] px-4 py-3 rounded-full bg-[linear-gradient(90deg,rgba(16,86,46,0.92)_0%,rgba(22,126,64,0.95)_50%,rgba(16,86,46,0.92)_100%)] hover:brightness-110 border border-emerald-400/60 text-emerald-50 text-[13.5px] font-extrabold flex items-center justify-center gap-2.5 transition active:scale-[0.99] cursor-pointer disabled:opacity-60"
            >
              <span className="w-5 h-5 rounded-full bg-emerald-400 text-[#062012] flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5" strokeWidth={3} aria-hidden="true" />
              </span>
              <span>
                {isClaiming
                  ? 'Validation du voucher…'
                  : `Récupérer ma récompense (+${streakInfo.currentTier.tokens} Jetons)`}
              </span>
            </button>
          ) : (
            <div
              data-testid="daily-voucher-claimed-banner"
              role="status"
              aria-live="polite"
              className="relative z-20 w-full min-h-[48px] px-4 py-3 rounded-full bg-[linear-gradient(90deg,rgba(14,58,34,0.78)_0%,rgba(16,74,40,0.92)_50%,rgba(14,58,34,0.78)_100%)] border border-emerald-400/55 flex items-center justify-center gap-2.5"
            >
              <span className="w-5 h-5 rounded-full bg-emerald-400 text-[#062012] flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5" strokeWidth={3} aria-hidden="true" />
              </span>
              <span className="text-[13px] sm:text-[13.5px] font-extrabold text-emerald-300">
                Récompense récupérée avec succès !
              </span>
            </div>
          )}

          {/* 5. Bouton Principal Or Champagne « Partager mon voucher » + Bouton Télécharger */}
          <div className="relative z-20 flex items-center gap-2.5">
            <button
              type="button"
              data-testid="share-daily-voucher-btn"
              onClick={() => void handleShareVoucher()}
              className="flex-1 min-h-[50px] px-5 py-3 rounded-full bg-[linear-gradient(180deg,#F5DA8D_0%,#D9A546_50%,#B8842A_100%)] hover:brightness-105 text-[#090A0E] text-[14px] font-extrabold flex items-center justify-center gap-2.5 active:scale-[0.99] transition cursor-pointer"
            >
              <Share2 className="w-4 h-4 stroke-[2.2] shrink-0" aria-hidden="true" />
              <span>{sharedOk ? 'Voucher prêt à partager !' : 'Partager mon voucher'}</span>
            </button>

            <button
              type="button"
              data-testid="download-daily-voucher-btn"
              onClick={handleDownloadVoucher}
              aria-label="Télécharger le voucher en image"
              title="Télécharger mon voucher"
              className="w-[50px] h-[50px] rounded-full bg-[#111216] hover:bg-[#191B22] border border-[#E5B857]/55 text-[#F5E6C8] flex items-center justify-center shrink-0 active:scale-95 transition cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5B857]"
            >
              <Download className="w-5 h-5" strokeWidth={1.9} aria-hidden="true" />
            </button>
          </div>

          {/* 6. Pied informatif discret + solde temps réel */}
          <div className="relative z-20 pt-0.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11.5px] text-[#8E95A8]">
            <span className="inline-flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
              <span>Votre compte est récompensé chaque jour</span>
            </span>
            <span className="text-white/20" aria-hidden="true">
              ·
            </span>
            <span className="text-[#E5B857] font-mono font-bold tabular-nums">
              Solde : {displayBalance.toLocaleString('fr-FR')} jetons
            </span>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
