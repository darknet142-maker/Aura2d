import { useCallback, useEffect, useRef, useState } from 'react';

declare const __DROP_BUILD_ID__: string | undefined;

const AUTO_UPDATE_STORAGE_KEY = 'drop_auto_updated_to_build_id';
const POLL_INTERVAL_MS = 20_000;
const DATA_SYNC_MIN_GAP_MS = 15_000;

export function getClientBuildId(): string {
  try {
    if (typeof __DROP_BUILD_ID__ === 'string' && __DROP_BUILD_ID__.length > 0) {
      return __DROP_BUILD_ID__;
    }
  } catch {
    // Fallback in non-Vite test environments
  }
  return 'dev-local';
}

export interface UseLiveAppAutoUpdaterOptions {
  isPlaying: boolean;
  onSyncLiveData?: () => void;
}

/**
 * Orchestrateur de mise à jour en direct sans rafraîchissement manuel :
 * 1) Synchronise silencieusement les données (profil, catalogue, rôle) au retour d'onglet / reconnexion.
 * 2) Détecte automatiquement tout nouveau déploiement via `/version.json` (no-store) + Service Worker.
 * 3) Purge les caches obsolètes et applique le nouveau bundle automatiquement dès que l'audio
 *    est à l'arrêt (ou propose un clic instantané / application auto à la pause si un morceau joue).
 */
export function useLiveAppAutoUpdater(options: UseLiveAppAutoUpdaterOptions) {
  const { isPlaying, onSyncLiveData } = options;
  const [pendingBuildId, setPendingBuildId] = useState<string | null>(null);
  const [isApplyingUpdate, setIsApplyingUpdate] = useState(false);

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const onSyncRef = useRef(onSyncLiveData);
  onSyncRef.current = onSyncLiveData;
  const lastDataSyncMsRef = useRef<number>(0);

  const applyPendingUpdate = useCallback(async (targetBuildId: string) => {
    if (typeof window === 'undefined') return;
    try {
      if (window.sessionStorage.getItem(AUTO_UPDATE_STORAGE_KEY) === targetBuildId) {
        return;
      }
      window.sessionStorage.setItem(AUTO_UPDATE_STORAGE_KEY, targetBuildId);
    } catch {
      // Ignore storage restrictions
    }

    setIsApplyingUpdate(true);
    try {
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg?.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
    } catch {
      // Best-effort cache cleanup
    }
    window.location.reload();
  }, []);

  const checkForNewDeployment = useCallback(async () => {
    if (typeof window === 'undefined' || !import.meta.env.PROD) return;
    const currentBuild = getClientBuildId();
    if (!currentBuild || currentBuild === 'dev-local') return;

    try {
      const res = await fetch(`/version.json?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) return;
      const data = (await res.json().catch(() => null)) as { buildId?: string } | null;
      const remoteBuildId = typeof data?.buildId === 'string' ? data.buildId : null;
      if (!remoteBuildId || remoteBuildId === currentBuild) return;

      try {
        if (window.sessionStorage.getItem(AUTO_UPDATE_STORAGE_KEY) === remoteBuildId) {
          return;
        }
      } catch {
        // Ignore
      }

      setPendingBuildId(remoteBuildId);
      if (!isPlayingRef.current) {
        window.setTimeout(() => {
          if (!isPlayingRef.current) {
            void applyPendingUpdate(remoteBuildId);
          }
        }, 900);
      }
    } catch {
      // Hors-ligne ou erreur transitoire
    }
  }, [applyPendingUpdate]);

  // Si une mise à jour était en attente pendant une chanson, on l'applique automatiquement dès la pause
  useEffect(() => {
    if (pendingBuildId && !isPlaying) {
      const timer = window.setTimeout(() => {
        if (!isPlayingRef.current) {
          void applyPendingUpdate(pendingBuildId);
        }
      }, 800);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [pendingBuildId, isPlaying, applyPendingUpdate]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const triggerLiveDataSync = () => {
      const now = Date.now();
      if (now - lastDataSyncMsRef.current < DATA_SYNC_MIN_GAP_MS) return;
      lastDataSyncMsRef.current = now;
      onSyncRef.current?.();
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        triggerLiveDataSync();
        void checkForNewDeployment();
      }
    };

    const handleOnline = () => {
      triggerLiveDataSync();
      void checkForNewDeployment();
    };

    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'DROP_SW_ACTIVATED') {
        void checkForNewDeployment();
      }
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForNewDeployment();
      }
    }, POLL_INTERVAL_MS);

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('online', handleOnline);
    navigator.serviceWorker?.addEventListener?.('message', handleSwMessage);

    // Premier contrôle léger 4s après montage
    const initialTimer = window.setTimeout(() => {
      void checkForNewDeployment();
    }, 4000);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(initialTimer);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('online', handleOnline);
      navigator.serviceWorker?.removeEventListener?.('message', handleSwMessage);
    };
  }, [checkForNewDeployment]);

  return {
    pendingBuildId,
    isApplyingUpdate,
    applyNow: () => {
      if (pendingBuildId) void applyPendingUpdate(pendingBuildId);
    },
  };
}
