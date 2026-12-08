import { useCallback, useEffect, useRef, useState } from 'react';
import { requestImmediateResumeFlush } from '../services/resumeState.service';

declare const __DROP_BUILD_ID__: string | undefined;

const AUTO_UPDATE_STORAGE_KEY = 'drop_auto_updated_to_build_id';
const POLL_INTERVAL_MS = 25_000;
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
 * Orchestrateur résilient de mise à jour en direct :
 * 1) Ne coupe JAMAIS l'application brutalement pendant la lecture.
 * 2) Détecte automatiquement les nouvelles versions via `/version.json` (no-store) + Service Worker
 *    et affiche la carte modale obligatoire centrée (impossible à ignorer ou fermer).
 * 3) Intercepte `vite:preloadError` (chunk périmé après déploiement) sans crasher l'interface.
 * 4) Joue une transition de chargement fluide (~1.6s) pendant le nettoyage du cache,
 *    sauvegarde l'état exact de reprise (`requestImmediateResumeFlush()`) et recharge proprement.
 */
export function useLiveAppAutoUpdater(options: UseLiveAppAutoUpdaterOptions) {
  const { onSyncLiveData } = options;
  const [pendingBuildId, setPendingBuildId] = useState<string | null>(null);
  const [staleChunkDetected, setStaleChunkDetected] = useState(false);
  const [isApplyingUpdate, setIsApplyingUpdate] = useState(false);

  const onSyncRef = useRef(onSyncLiveData);
  onSyncRef.current = onSyncLiveData;
  const lastDataSyncMsRef = useRef<number>(0);

  const applyPendingUpdate = useCallback(async (targetBuildId?: string) => {
    if (typeof window === 'undefined' || isApplyingUpdate) return;
    const effectiveBuild = targetBuildId || pendingBuildId || `refresh-${Date.now()}`;
    try {
      window.sessionStorage.setItem(AUTO_UPDATE_STORAGE_KEY, effectiveBuild);
    } catch {
      // Ignore storage restrictions
    }

    // Flusher l'état exact de lecture & navigation avant l'actualisation
    requestImmediateResumeFlush();
    setIsApplyingUpdate(true);

    const minAnimationPromise = new Promise<void>((resolve) => {
      window.setTimeout(resolve, 1650);
    });

    const cleanupPromise = (async () => {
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
    })();

    await Promise.all([minAnimationPromise, cleanupPromise]);
    window.location.reload();
  }, [pendingBuildId, isApplyingUpdate]);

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
    } catch {
      // Hors-ligne ou erreur transitoire : l'application continue normalement sans jamais s'arrêter
    }
  }, []);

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

    // Résilience Vite : un module lazy périmé après un nouveau déploiement ne doit JAMAIS crasher l'app
    const handlePreloadError = (event: Event) => {
      event.preventDefault();
      setStaleChunkDetected(true);
      setPendingBuildId((prev) => prev || `update-${Date.now()}`);
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForNewDeployment();
      }
    }, POLL_INTERVAL_MS);

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('online', handleOnline);
    window.addEventListener('vite:preloadError', handlePreloadError);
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
      window.removeEventListener('vite:preloadError', handlePreloadError);
      navigator.serviceWorker?.removeEventListener?.('message', handleSwMessage);
    };
  }, [checkForNewDeployment]);

  // Mise à jour obligatoire : dès qu'une nouvelle version est détectée, la carte reste active jusqu'à validation
  const showUpdateModal = Boolean(pendingBuildId);

  return {
    pendingBuildId,
    showUpdateModal,
    showUpdatePill: showUpdateModal,
    staleChunkDetected,
    isApplyingUpdate,
    applyNow: () => {
      void applyPendingUpdate(pendingBuildId ?? undefined);
    },
  };
}
