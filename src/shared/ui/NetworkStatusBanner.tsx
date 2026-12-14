import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, HardDriveDownload, RefreshCw, ShieldCheck, Wifi, WifiOff } from 'lucide-react';

export interface NetworkStatusBannerProps {
  /** Nombre de titres téléchargés localement dans le coffre DRP2 */
  offlineDownloadedCount: number;
  /** Nombre d'écoutes hors-ligne en attente de synchronisation */
  queuedOfflinePlaysCount: number;
  /** Force le statut hors-ligne lorsque le tracker réseau détecte une coupure effective */
  effectivelyOnline?: boolean;
  /** Callback optionnel déclenché lorsque l'utilisateur clique sur « Vérifier la connexion » et que le réseau répond */
  onReconnectConfirmed?: () => void;
}

/**
 * Carte d'état réseau DROP (Hors-connexion / Reconnexion) :
 * - Lorsque la connexion internet est perdue : affiche une carte claire, posée et rassurante
 *   expliquant que la session reste active (zéro déconnexion), que seuls les titres téléchargés
 *   restent jouables, et propose un bouton « Vérifier la connexion » + mode réduit.
 * - Lorsque la connexion revient : affiche une confirmation émeraude pendant 4,5 secondes.
 */
export const NetworkStatusBanner: React.FC<NetworkStatusBannerProps> = ({
  offlineDownloadedCount,
  queuedOfflinePlaysCount,
  effectivelyOnline,
  onReconnectConfirmed,
}) => {
  const computeOnline = () => {
    const browserOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    return effectivelyOnline === false ? false : browserOnline;
  };

  const [isOnline, setIsOnline] = useState<boolean>(computeOnline);
  const [justReconnected, setJustReconnected] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [checkFeedback, setCheckFeedback] = useState<string | null>(null);
  const wasOfflineRef = useRef(!computeOnline());
  const hideTimerRef = useRef<number | null>(null);

  const triggerReconnectedBanner = useCallback(() => {
    wasOfflineRef.current = false;
    setIsOnline(true);
    setIsMinimized(false);
    setCheckFeedback(null);
    setJustReconnected(true);
    onReconnectConfirmed?.();
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      setJustReconnected(false);
      hideTimerRef.current = null;
    }, 4500);
  }, [onReconnectConfirmed]);

  useEffect(() => {
    const syncStatus = (nextOnline: boolean) => {
      if (!nextOnline) {
        wasOfflineRef.current = true;
        setIsOnline(false);
        setJustReconnected(false);
        setIsMinimized(false);
        setCheckFeedback(null);
        if (hideTimerRef.current) {
          window.clearTimeout(hideTimerRef.current);
          hideTimerRef.current = null;
        }
      } else if (wasOfflineRef.current) {
        triggerReconnectedBanner();
      } else {
        setIsOnline(true);
      }
    };

    const handleOffline = () => syncStatus(false);
    const handleOnline = () => syncStatus(true);

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };
  }, [triggerReconnectedBanner]);

  useEffect(() => {
    if (effectivelyOnline === undefined) return;
    const browserOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    const nextOnline = browserOnline && effectivelyOnline;
    if (!nextOnline && isOnline) {
      wasOfflineRef.current = true;
      setIsOnline(false);
      setJustReconnected(false);
      setIsMinimized(false);
    } else if (nextOnline && !isOnline) {
      if (wasOfflineRef.current) {
        triggerReconnectedBanner();
      } else {
        setIsOnline(true);
      }
    }
  }, [effectivelyOnline, isOnline, triggerReconnectedBanner]);

  const handleManualCheck = async () => {
    if (isChecking) return;
    setIsChecking(true);
    setCheckFeedback(null);
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setCheckFeedback('Toujours aucun accès internet détecté sur cet appareil.');
        return;
      }
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 3500);
      const res = await fetch('/api/health', {
        cache: 'no-store',
        signal: controller.signal,
      });
      window.clearTimeout(timeout);
      if (res.ok) {
        triggerReconnectedBanner();
      } else {
        setCheckFeedback('Réseau instable : le serveur DROP ne répond pas encore.');
      }
    } catch {
      setCheckFeedback('Connexion toujours indisponible. Réessayez dans quelques instants.');
    } finally {
      setIsChecking(false);
    }
  };

  if (isOnline && !justReconnected) return null;

  if (!isOnline) {
    if (isMinimized) {
      return (
        <div
          role="status"
          aria-live="polite"
          data-testid="network-status-offline-minimized"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[180] max-w-[94vw]"
        >
          <button
            type="button"
            onClick={() => setIsMinimized(false)}
            className="min-h-[38px] px-4 py-1.5 rounded-full bg-white/98 border border-[#681BFF]/45 shadow-[0_12px_30px_rgba(8,5,27,0.16)] backdrop-blur-xl flex items-center gap-2 text-[11.5px] font-bold text-[#4C22B8] cursor-pointer hover:bg-[#F1ECFF] transition"
          >
            <WifiOff className="w-3.5 h-3.5 text-[#FF4775] shrink-0" aria-hidden="true" />
            <span>Hors connexion · Session conservée</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#681BFF] shrink-0" aria-hidden="true" />
          </button>
        </div>
      );
    }

    return (
      <div
        role="status"
        aria-live="assertive"
        data-testid="network-status-offline"
        className="fixed top-3.5 left-1/2 -translate-x-1/2 z-[180] w-[calc(100vw-24px)] max-w-[420px] pointer-events-auto"
      >
        <div className="rounded-[22px] p-[1.5px] bg-[linear-gradient(145deg,#681BFF_0%,#35CCF0_55%,#FF4775_100%)] shadow-[0_22px_54px_rgba(8,5,27,0.18)]">
          <div className="rounded-[20.5px] bg-white px-4 py-3.5 text-[#120A2E] space-y-3">
            {/* En-tête de la carte hors-connexion */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#FFF0F4] border border-[#FF4775]/35 flex items-center justify-center text-[#E0285A] shrink-0">
                  <WifiOff className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-[13.5px] font-extrabold tracking-tight text-[#120A2E]">
                      Connexion internet interrompue
                    </h2>
                    <span className="px-2 py-0.5 rounded-full bg-[#FFF0F4] border border-[#FF4775]/35 text-[9.5px] font-bold uppercase tracking-wider text-[#D41E4E]">
                      Hors-ligne
                    </span>
                  </div>
                  <p className="text-[11px] text-[#4C22B8] font-medium mt-0.5 leading-snug">
                    Votre session DROP reste active — vous n&apos;êtes pas déconnecté.
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label="Réduire la carte hors-connexion"
                data-testid="network-offline-minimize-btn"
                onClick={() => setIsMinimized(true)}
                className="min-w-[32px] min-h-[32px] rounded-lg bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#E6DFFF] flex items-center justify-center text-[#4D5470] hover:text-[#120A2E] cursor-pointer shrink-0 transition"
              >
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Détails clairs sur ce qui reste accessible */}
            <div className="rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] px-3 py-2.5 space-y-1.5 text-[11.5px] text-[#3F445C]">
              <div className="flex items-center gap-2">
                <HardDriveDownload className="w-3.5 h-3.5 text-[#681BFF] shrink-0" aria-hidden="true" />
                <span>
                  {offlineDownloadedCount > 0
                    ? `Seuls vos ${offlineDownloadedCount} titre${offlineDownloadedCount > 1 ? 's' : ''} déjà téléchargé${offlineDownloadedCount > 1 ? 's' : ''} restent lisibles hors ligne.`
                    : 'Aucun titre téléchargé disponible : la lecture reprendra dès le retour du réseau.'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[#5E6582]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488] shrink-0" aria-hidden="true" />
                <span>
                  {queuedOfflinePlaysCount > 0
                    ? `${queuedOfflinePlaysCount} écoute${queuedOfflinePlaysCount > 1 ? 's' : ''} hors-ligne en attente — synchronisation automatique au retour d'internet.`
                    : 'Reconnexion et synchronisation automatiques dès le retour du réseau.'}
                </span>
              </div>
            </div>

            {checkFeedback && (
              <p className="text-[11px] text-[#E0285A] font-semibold px-0.5">{checkFeedback}</p>
            )}

            {/* Actions */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="network-offline-retry-btn"
                disabled={isChecking}
                onClick={() => void handleManualCheck()}
                className="flex-1 min-h-[38px] px-3.5 rounded-xl bg-[#681BFF] hover:bg-[#5510E0] text-white text-[12px] font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{isChecking ? 'Vérification…' : 'Vérifier la connexion'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsMinimized(true)}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#D8DDF0] text-[11.5px] font-bold text-[#4C22B8] cursor-pointer transition"
              >
                Réduire
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="network-status-online"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-[180] max-w-[94vw] px-4 py-2 rounded-full bg-[#E9FBF7] border border-[#0D9488]/45 shadow-[0_12px_28px_rgba(8,5,27,0.14)] backdrop-blur-xl flex items-center gap-2 text-[11.5px] font-bold text-[#0F766E]"
    >
      <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0" aria-hidden="true" />
      <Wifi className="w-3.5 h-3.5 text-[#0D9488] shrink-0" aria-hidden="true" />
      <span>Connexion rétablie · Synchronisation DROP active</span>
    </div>
  );
};
