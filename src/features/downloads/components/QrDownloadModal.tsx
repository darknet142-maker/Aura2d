import React, { useState, useEffect, useRef, useCallback } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Download,
  Loader2,
  Lock,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { Track } from '../../../shared/types/domain.types';
import type { QrDownloadTicket } from '../types/qr-download.types';
import { createDownloadTicket, getTicketStatus } from '../services/qr-download.service';
import { downloadAndEncryptTrackOffline } from '../services/offlineAudioVault.service';
import { AccessibleModal } from '../../../shared/ui/AccessibleModal';
import { useAuthStore } from '../../auth/stores/useAuthStore';
import {
  DROP_AUDIO_QUALITY_TIERS,
  estimateAudioDownloadMb,
  formatEstimatedMbFr,
  resolveTrackAudioUrlForQuality,
  useAudioQualityPreferences,
} from '../../../shared/constants/audioQuality.config';

export interface QrDownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
  track: Track;
  currentUserId: string;
  onDownloadConfirmed?: (ticket: QrDownloadTicket) => void;
  onToast: (msg: string, dotColor?: string) => void;
}

export const QrDownloadModal: React.FC<QrDownloadModalProps> = ({
  isOpen,
  onClose,
  track,
  currentUserId,
  onDownloadConfirmed,
  onToast,
}) => {
  const [ticket, setTicket] = useState<QrDownloadTicket | null>(null);
  const [timeLeftSec, setTimeLeftSec] = useState(120);
  const [isDownloadingLocal, setIsDownloadingLocal] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [serverBound, setServerBound] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const accessToken = useAuthStore((s) => s.accessToken);
  const authUser = useAuthStore((s) => s.user);
  const effectivePlanId = useAuthStore((s) => s.effectivePlanId);
  const resolvedIsPremium = authUser?.role === 'ADMIN' || effectivePlanId !== 'FREE';
  const {
    isPremiumUser,
    downloadQuality,
    downloadSpec,
    streamingSpec,
    setDownloadQuality,
  } = useAudioQualityPreferences(resolvedIsPremium);
  const estimatedDownloadMb = estimateAudioDownloadMb(track.duration, downloadQuality);

  const initTicket = useCallback(async () => {
    setVaultError(null);
    // 1. Demande un ticket cryptographique serveur si l'utilisateur est authentifié
    if (accessToken) {
      try {
        const res = await fetch('/api/downloads/tickets', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ trackId: track.id }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            ticket?: {
              ticketId: string;
              trackId: string;
              userId: string;
              qrPayload: string;
              expiresAtMs: number;
            };
          };
          if (data.ticket) {
            setServerBound(true);
            const nowIso = new Date().toISOString();
            const expIso = new Date(data.ticket.expiresAtMs || Date.now() + 120_000).toISOString();
            setTicket({
              ticketId: data.ticket.ticketId,
              trackId: track.id,
              trackTitle: track.title,
              trackArtist: track.artist,
              coverUrl: track.cover,
              userId: data.ticket.userId,
              status: 'PENDING',
              createdAtIso: nowIso,
              expiresAtIso: expIso,
              qrPayload: data.ticket.qrPayload,
            });
            setTimeLeftSec(120);
            return;
          }
        }
      } catch {
        // Fallback local ticket hors-ligne
      }
    }

    setServerBound(false);
    const fresh = createDownloadTicket({
      trackId: track.id,
      trackTitle: track.title,
      trackArtist: track.artist,
      coverUrl: track.cover,
      userId: currentUserId,
    });
    setTicket(fresh);
    setTimeLeftSec(120);
  }, [accessToken, track.id, track.title, track.artist, track.cover, currentUserId]);

  useEffect(() => {
    if (isOpen) {
      void initTicket();
    }
  }, [isOpen, initTicket]);

  useEffect(() => {
    if (!isOpen || !ticket || ticket.status === 'CONFIRMED' || ticket.status === 'EXPIRED') return;
    const timer = window.setInterval(() => {
      setTimeLeftSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          const st = getTicketStatus(ticket.ticketId);
          if (st.ticket) setTicket({ ...st.ticket });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, ticket?.ticketId, ticket?.status]);

  useEffect(() => {
    if (!ticket || !canvasRef.current) return;
    QRCode.toCanvas(canvasRef.current, ticket.qrPayload, {
      width: 170,
      margin: 1,
      color: { dark: '#F5F2EB', light: '#0D1017' },
    }).catch(() => {});
  }, [ticket?.qrPayload, isOpen]);

  const handleEncryptedVaultDownload = async () => {
    const resolvedAudioUrl = resolveTrackAudioUrlForQuality(
      track,
      downloadQuality,
      isPremiumUser
    );
    if (!resolvedAudioUrl) {
      setVaultError('Aucun flux audio téléchargeable n’est associé à ce titre.');
      return;
    }
    setVaultError(null);
    setIsDownloadingLocal(true);
    setDownloadProgress(10);
    try {
      const summary = await downloadAndEncryptTrackOffline({
        trackId: track.id,
        audioUrl: resolvedAudioUrl,
        userId: currentUserId,
        authToken: accessToken,
        audioQualityTier: downloadQuality,
        onProgress: (pct) => setDownloadProgress(pct),
      });

      const nowIso = new Date().toISOString();
      const confirmedTicket: QrDownloadTicket = {
        ...(ticket || {
          ticketId: `vault-${Date.now()}`,
          trackId: track.id,
          trackTitle: track.title,
          trackArtist: track.artist,
          coverUrl: track.cover,
          userId: currentUserId,
          createdAtIso: nowIso,
          expiresAtIso: new Date(Date.now() + 120_000).toISOString(),
          qrPayload: '',
        }),
        status: 'CONFIRMED',
        selectedQuality: downloadQuality,
      };
      setTicket(confirmedTicket);
      onDownloadConfirmed?.(confirmedTicket);
      onToast(
        `« ${track.title} » scellé en ${downloadSpec.codecLabel} dans le coffre DRP2 (${Math.round(summary.byteLength / 1024)} Ko • estimation ${formatEstimatedMbFr(estimatedDownloadMb)} • TTL 14j).`,
        'bg-emerald-400'
      );
    } catch (err) {
      setVaultError(
        err instanceof Error
          ? err.message
          : 'Échec du téléchargement dans le coffre hors-ligne chiffré.'
      );
    } finally {
      setIsDownloadingLocal(false);
    }
  };

  const isExpired = Boolean(ticket && (timeLeftSec <= 0 || ticket.status === 'EXPIRED'));

  return (
    <AccessibleModal
      isOpen={isOpen && Boolean(ticket)}
      onClose={onClose}
      title="Téléchargement Hors-Ligne Chiffré DROP"
      overlayClassName="fixed inset-0 z-[180] bg-[#120A2E]/55 backdrop-blur-md flex items-center justify-center p-3 text-xs text-white"
      contentClassName="w-full max-w-sm rounded-3xl bg-white border border-[#DBD2FA] p-4 sm:p-5 space-y-3.5 shadow-2xl text-center focus:outline-none"
    >
      {ticket && (
        <>
          <div className="flex items-center justify-between border-b border-[#E6DFFF] pb-2.5">
            <div className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-[#D97706]" aria-hidden="true" />
              <h3 className="font-extrabold text-sm text-[#4C22B8]">Coffre Hors-Ligne &amp; QR</h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer la fenêtre de téléchargement"
              className="min-w-[44px] min-h-[44px] rounded-full bg-[#F2EEFF] flex items-center justify-center cursor-pointer hover:bg-[#EAE2FF]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-1">
            <p className="font-extrabold text-[#3F445C] truncate text-sm">
              {track.title} — {track.artist}
            </p>
            <p className="text-xs text-[#3F445C]">
              {serverBound
                ? 'Conteneur propriétaire DRP2 scellé in-app (auto-destructeur hors-app • ticket serveur 120s).'
                : 'Stockage exclusivement interne en format DRP2 chiffré (illisible hors de DROP, auto-destructeur).'}
            </p>
          </div>

          {/* Qualité de téléchargement indépendante + Estimation précise avant téléchargement */}
          <div className="rounded-2xl bg-[#F7F4FF] border border-[#35CCF0]/55 p-3 text-left space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#0369A1]">
                Qualité du téléchargement
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#FEF6E4] border border-[#F59E0B]/40 text-[11px] font-mono font-extrabold text-[#B45309]">
                ≈ {formatEstimatedMbFr(estimatedDownloadMb)}
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="Qualité de téléchargement hors ligne"
              className="grid grid-cols-2 gap-1.5"
            >
              {DROP_AUDIO_QUALITY_TIERS.map((tier) => {
                const selected = downloadQuality === tier.id;
                const locked = tier.requiresPremium && !isPremiumUser;
                const tierMb = estimateAudioDownloadMb(track.duration, tier.id);
                return (
                  <button
                    key={tier.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-disabled={locked}
                    onClick={() => {
                      const res = setDownloadQuality(tier.id);
                      if (!res.ok) {
                        setVaultError(
                          `« ${tier.title} » (${tier.codecLabel}) est réservé aux comptes DROP Premium.`
                        );
                      } else {
                        setVaultError(null);
                      }
                    }}
                    className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                      selected
                        ? 'bg-[#ECFAFE] border-sky-400/65 text-[#120A2E]'
                        : locked
                          ? 'bg-white/60 border-[#E6DFFF] text-[#5E6582] opacity-75 hover:border-[#F59E0B]/45'
                          : 'bg-white border-[#E6DFFF] text-[#5E6582] hover:border-[#681BFF]/45'
                    }`}
                  >
                    <span className="text-[11px] font-bold flex items-center justify-between gap-1 truncate">
                      <span className="truncate">{tier.title}</span>
                      {locked && <Lock className="w-3 h-3 text-[#B45309] shrink-0" aria-hidden="true" />}
                    </span>
                    <span className="text-[10px] font-mono text-[#0369A1] block truncate">
                      {tier.codecLabel} • {formatEstimatedMbFr(tierMb)}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="text-[10px] text-[#5E6582] leading-snug">
              Estimation avant téléchargement : <strong className="text-[#120A2E]">{formatEstimatedMbFr(estimatedDownloadMb)}</strong> ({downloadSpec.codecLabel}). Indépendant de votre qualité streaming ({streamingSpec.codecLabel}).
            </p>
          </div>

          <div className="p-3 rounded-2xl bg-[#F7F4FF] border border-[#E6DFFF] flex flex-col items-center justify-center gap-2 relative">
            <canvas
              ref={canvasRef}
              aria-label={`QR Code de transfert hors-ligne pour ${track.title}`}
              className={`rounded-xl ${isExpired ? 'opacity-20' : ''}`}
            />
            {isExpired && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#F7F4FF]/85 rounded-2xl">
                <ShieldAlert className="w-6 h-6 text-[#E0285A]" aria-hidden="true" />
                <span className="text-xs font-bold text-[#BE1847]">QR Code Expiré</span>
                <button
                  type="button"
                  onClick={() => void initTicket()}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#080A0F] font-extrabold text-xs cursor-pointer flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Générer un nouveau QR</span>
                </button>
              </div>
            )}
            {ticket.status === 'CONFIRMED' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[#F7F4FF]/90 rounded-2xl p-3">
                <CheckCircle2 className="w-8 h-8 text-[#0D9488]" aria-hidden="true" />
                <span className="text-sm font-bold text-[#0F766E]">Disponible Hors-Ligne</span>
                <span className="text-xs text-[#5E6582]">
                  Chiffrement Web Crypto AES-256-GCM • Expiration 14 jours
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between text-xs px-1">
            <span className="text-[#5E6582]">
              Expiration QR : <strong className="font-mono text-[#D97706]">{timeLeftSec}s</strong>
            </span>
            <span className="text-[#0D9488] font-mono font-bold flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" /> Usage Unique
            </span>
          </div>

          {vaultError && (
            <div
              role="alert"
              className="p-2.5 rounded-xl bg-[#FFF0F4] border border-[#FF4775]/40 text-[#BE1847] text-xs text-left"
            >
              {vaultError}
            </div>
          )}

          {/* Vrai téléchargement hors-ligne chiffré AES-256-GCM sur l'appareil (zéro simulateur dev factice !) */}
          <button
            type="button"
            disabled={isDownloadingLocal || ticket.status === 'CONFIRMED'}
            onClick={() => void handleEncryptedVaultDownload()}
            className="w-full min-h-[48px] py-2.5 px-3 rounded-xl bg-[#681BFF] hover:bg-[#c0172c] disabled:opacity-55 text-white font-bold text-xs cursor-pointer transition flex items-center justify-center gap-2"
          >
            {isDownloadingLocal ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Chiffrement AES-256-GCM ({downloadProgress}%)...</span>
              </>
            ) : ticket.status === 'CONFIRMED' ? (
              <>
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>Stocké dans le coffre hors-ligne</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>
                  Télécharger ({downloadSpec.codecLabel} • ≈ {formatEstimatedMbFr(estimatedDownloadMb)})
                </span>
              </>
            )}
          </button>
        </>
      )}
    </AccessibleModal>
  );
};
