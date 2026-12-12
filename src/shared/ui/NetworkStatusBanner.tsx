import React, { useEffect, useRef, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';

export interface NetworkStatusBannerProps {
  /** Nombre de titres téléchargés localement dans le coffre DRP2 */
  offlineDownloadedCount: number;
  /** Nombre d'écoutes hors-ligne en attente de synchronisation */
  queuedOfflinePlaysCount: number;
  /** Force le statut hors-ligne lorsque le tracker réseau détecte une coupure effective */
  effectivelyOnline?: boolean;
}

/**
 * Indicateur temps réel de connectivité réseau :
 * - Hors connexion : bandeau discret et permanent indiquant que seuls les titres téléchargés sont jouables.
 * - Reconnecté : confirmation émeraude automatique pendant 4 secondes après un retour réseau.
 */
export const NetworkStatusBanner: React.FC<NetworkStatusBannerProps> = ({
  offlineDownloadedCount,
  queuedOfflinePlaysCount,
  effectivelyOnline,
}) => {
  const computeOnline = () => {
    const browserOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    return effectivelyOnline === false ? false : browserOnline;
  };

  const [isOnline, setIsOnline] = useState<boolean>(computeOnline);
  const [justReconnected, setJustReconnected] = useState(false);
  const wasOfflineRef = useRef(!computeOnline());
  const hideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const syncStatus = (nextOnline: boolean) => {
      setIsOnline(nextOnline);
      if (!nextOnline) {
        wasOfflineRef.current = true;
        setJustReconnected(false);
        if (hideTimerRef.current) {
          window.clearTimeout(hideTimerRef.current);
          hideTimerRef.current = null;
        }
      } else if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        setJustReconnected(true);
        if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = window.setTimeout(() => {
          setJustReconnected(false);
          hideTimerRef.current = null;
        }, 4200);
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
  }, []);

  useEffect(() => {
    if (effectivelyOnline === undefined) return;
    const browserOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    const nextOnline = browserOnline && effectivelyOnline;
    if (!nextOnline && isOnline) {
      wasOfflineRef.current = true;
      setIsOnline(false);
      setJustReconnected(false);
    } else if (nextOnline && !isOnline) {
      setIsOnline(true);
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        setJustReconnected(true);
        if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = window.setTimeout(() => {
          setJustReconnected(false);
          hideTimerRef.current = null;
        }, 4200);
      }
    }
  }, [effectivelyOnline, isOnline]);

  if (isOnline && !justReconnected) return null;

  if (!isOnline) {
    return (
      <div
        role="status"
        aria-live="assertive"
        data-testid="network-status-offline"
        className="fixed top-2.5 left-1/2 -translate-x-1/2 z-[160] max-w-[94vw] px-3.5 py-2 rounded-full bg-[#10131C]/95 border border-amber-400/50 shadow-xl backdrop-blur-xl flex items-center gap-2 text-[11px] font-semibold text-amber-200"
      >
        <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
        <span className="truncate">
          Hors connexion •{' '}
          {offlineDownloadedCount > 0
            ? `Seuls vos ${offlineDownloadedCount} titre${offlineDownloadedCount > 1 ? 's' : ''} téléchargé${offlineDownloadedCount > 1 ? 's' : ''} sont jouables`
            : 'Aucun titre téléchargé jouable sans réseau'}
          {queuedOfflinePlaysCount > 0
            ? ` · ${queuedOfflinePlaysCount} écoute${queuedOfflinePlaysCount > 1 ? 's' : ''} en attente`
            : ''}
        </span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="network-status-online"
      className="fixed top-2.5 left-1/2 -translate-x-1/2 z-[160] max-w-[94vw] px-3.5 py-2 rounded-full bg-[#0C1A15]/95 border border-emerald-400/50 shadow-xl backdrop-blur-xl flex items-center gap-2 text-[11px] font-semibold text-emerald-200"
    >
      <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
      <span>Connexion rétablie • Streaming en direct disponible</span>
    </div>
  );
};
