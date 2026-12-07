import React, { useState, useEffect, useRef, useCallback } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Download,
  Loader2,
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
    if (!track.audioUrl) {
      setVaultError('Aucun flux audio téléchargeable n’est associé à ce titre.');
      return;
    }
    setVaultError(null);
    setIsDownloadingLocal(true);
    setDownloadProgress(10);
    try {
      const summary = await downloadAndEncryptTrackOffline({
        trackId: track.id,
        audioUrl: track.audioUrl,
        userId: currentUserId,
        authToken: accessToken,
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
        selectedQuality: 'HIGH',
      };
      setTicket(confirmedTicket);
      onDownloadConfirmed?.(confirmedTicket);
      onToast(
        `« ${track.title} » scellé dans le coffre interne DRP2 (${Math.round(summary.byteLength / 1024)} Ko • auto-destruction hors-app / TTL 14j).`,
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
      overlayClassName="fixed inset-0 z-[180] bg-[#080A0F]/85 backdrop-blur-md flex items-center justify-center p-3 text-xs text-[#F5F2EB]"
      contentClassName="w-full max-w-sm rounded-3xl bg-[#0D1017] border border-white/15 p-4 sm:p-5 space-y-3.5 shadow-2xl text-center focus:outline-none"
    >
      {ticket && (
        <>
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <div className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <h3 className="font-extrabold text-sm text-[#F5F2EB]">Coffre Hors-Ligne &amp; QR</h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer la fenêtre de téléchargement"
              className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 flex items-center justify-center cursor-pointer hover:bg-white/20"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-1">
            <p className="font-extrabold text-[#F5F2EB] truncate text-sm">
              {track.title} — {track.artist}
            </p>
            <p className="text-xs text-[#A3A9BA]">
              {serverBound
                ? 'Conteneur propriétaire DRP2 scellé in-app (auto-destructeur hors-app • ticket serveur 120s).'
                : 'Stockage exclusivement interne en format DRP2 chiffré (illisible hors de DROP, auto-destructeur).'}
            </p>
          </div>

          <div className="p-3 rounded-2xl bg-[#080A0F] border border-white/10 flex flex-col items-center justify-center gap-2 relative">
            <canvas
              ref={canvasRef}
              aria-label={`QR Code de transfert hors-ligne pour ${track.title}`}
              className={`rounded-xl ${isExpired ? 'opacity-20' : ''}`}
            />
            {isExpired && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#080A0F]/85 rounded-2xl">
                <ShieldAlert className="w-6 h-6 text-rose-400" aria-hidden="true" />
                <span className="text-xs font-bold text-rose-300">QR Code Expiré</span>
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
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[#080A0F]/90 rounded-2xl p-3">
                <CheckCircle2 className="w-8 h-8 text-emerald-400" aria-hidden="true" />
                <span className="text-sm font-bold text-emerald-300">Disponible Hors-Ligne</span>
                <span className="text-xs text-[#A3A9BA]">
                  Chiffrement Web Crypto AES-256-GCM • Expiration 14 jours
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between text-xs px-1">
            <span className="text-[#A3A9BA]">
              Expiration QR : <strong className="font-mono text-amber-400">{timeLeftSec}s</strong>
            </span>
            <span className="text-emerald-400 font-mono font-bold flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" /> Usage Unique
            </span>
          </div>

          {vaultError && (
            <div
              role="alert"
              className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs text-left"
            >
              {vaultError}
            </div>
          )}

          {/* Vrai téléchargement hors-ligne chiffré AES-256-GCM sur l'appareil (zéro simulateur dev factice !) */}
          <button
            type="button"
            disabled={isDownloadingLocal || ticket.status === 'CONFIRMED'}
            onClick={() => void handleEncryptedVaultDownload()}
            className="w-full min-h-[48px] py-2.5 px-3 rounded-xl bg-[#DE1B34] hover:bg-[#c0172c] disabled:opacity-55 text-[#F5F2EB] font-bold text-xs cursor-pointer transition flex items-center justify-center gap-2"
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
                <span>Télécharger sur cet appareil (AES-256-GCM)</span>
              </>
            )}
          </button>
        </>
      )}
    </AccessibleModal>
  );
};
