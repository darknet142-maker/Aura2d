import { useCallback, useEffect, useRef, useState } from 'react';
import { requestImmediateResumeFlush } from '../services/resumeState.service';

declare const __DROP_BUILD_ID__: string | undefined;

const AUTO_UPDATE_ATTEMPT_KEY = 'drop_update_attempt_meta_v2';
const UPDATE_BROADCAST_STORAGE_KEY = 'drop_mandatory_update_broadcast_v1';
const UPDATE_BROADCAST_CHANNEL = 'drop_mandatory_update_channel_v1';
const POLL_INTERVAL_MS = 300_000; // 5 min en fond (+ contrôle immédiat sur changement de route, focus, retour réseau, preloadError)
const DATA_SYNC_MIN_GAP_MS = 15_000;
const RETRY_GRACE_WINDOW_MS = 4_000;

export type UpdateAudience = 'ALL' | 'LISTENER' | 'PARTNER' | 'ADMIN' | 'BUGADA';

export interface VersionManifestPayload {
  buildId?: string;
  builtAt?: string;
  mandatory?: boolean;
  audiences?: UpdateAudience[];
  changelog?: string[];
}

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

export function resolveCurrentUpdateAudience(pathname: string, isAdmin: boolean): UpdateAudience {
  if (/^\/bugada(?:\/|$)/.test(pathname)) return 'BUGADA';
  if (/^\/studio(?:\/|$)/.test(pathname)) return 'PARTNER';
  if (isAdmin || /^\/admin(?:\/|$)/.test(pathname)) return 'ADMIN';
  return 'LISTENER';
}

export function isAudienceTargetedByUpdate(
  manifestAudiences: UpdateAudience[] | undefined,
  currentAudience: UpdateAudience
): boolean {
  if (!Array.isArray(manifestAudiences) || manifestAudiences.length === 0) {
    return true;
  }
  return manifestAudiences.includes('ALL') || manifestAudiences.includes(currentAudience);
}

export interface UseLiveAppAutoUpdaterOptions {
  isPlaying: boolean;
  currentAudience?: UpdateAudience;
  routeKey?: string;
  onSyncLiveData?: () => void;
}

/**
 * Orchestrateur résilient et UNIVERSEL de mise à jour obligatoire :
 * 1) Actif sur 100 % des écrans (Lecteur, Auth, Admin, /studio/:slug, /bugada, pages légales).
 * 2) Par défaut, toute nouvelle build (`audiences: ['ALL']`) déclenche la modale bloquante
 *    pour tout le monde afin d'éviter toute erreur de chunk périmé ou dérive API,
 *    tout en supportant nativement un ciblage par audience (`LISTENER`, `PARTNER`, `ADMIN`, `BUGADA`).
 * 3) Synchronise instantanément tous les onglets ouverts (BroadcastChannel + storage event),
 *    vérifie sur montage, intervalle 20s, changement d'onglet/focus, retour réseau et changement de route.
 * 4) Ne se désactive JAMAIS définitivement si un cache navigateur recharge l'ancien bundle :
 *    la modale réapparaît automatiquement après 4s tant que `currentBuild !== remoteBuildId`.
 */
export function useLiveAppAutoUpdater(options: UseLiveAppAutoUpdaterOptions) {
  const { onSyncLiveData, currentAudience = 'LISTENER', routeKey } = options;
  const [pendingBuildId, setPendingBuildId] = useState<string | null>(null);
  const [pendingChangelog, setPendingChangelog] = useState<string[]>([]);
  const [staleChunkDetected, setStaleChunkDetected] = useState(false);
  const [isApplyingUpdate, setIsApplyingUpdate] = useState(false);

  const onSyncRef = useRef(onSyncLiveData);
  onSyncRef.current = onSyncLiveData;
  const audienceRef = useRef<UpdateAudience>(currentAudience);
  audienceRef.current = currentAudience;
  const lastDataSyncMsRef = useRef<number>(0);

  const broadcastUpdateToSiblingTabs = useCallback((remoteBuildId: string, audiences?: UpdateAudience[]) => {
    const payload = {
      type: 'DROP_MANDATORY_UPDATE',
      buildId: remoteBuildId,
      audiences: audiences && audiences.length > 0 ? audiences : (['ALL'] as UpdateAudience[]),
      ts: Date.now(),
    };
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(UPDATE_BROADCAST_CHANNEL);
        ch.postMessage(payload);
        ch.close();
      }
    } catch {
      // BroadcastChannel unavailable on older Safari WebViews
    }
    try {
      window.localStorage.setItem(UPDATE_BROADCAST_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota / private mode
    }
  }, []);

  const applyPendingUpdate = useCallback(async (targetBuildId?: string) => {
    if (typeof window === 'undefined' || isApplyingUpdate) return;
    const effectiveBuild = targetBuildId || pendingBuildId || `refresh-${Date.now()}`;
    try {
      window.sessionStorage.setItem(
        AUTO_UPDATE_ATTEMPT_KEY,
        JSON.stringify({ buildId: effectiveBuild, attemptedAt: Date.now() })
      );
    } catch {
      // Ignore storage restrictions
    }

    requestImmediateResumeFlush();
    setIsApplyingUpdate(true);

    const minAnimationPromise = new Promise<void>((resolve) => {
      window.setTimeout(resolve, 1550);
    });

    const cleanupWork = (async () => {
      try {
        if ('caches' in window) {
          const keys = await window.caches.keys();
          await Promise.all(keys.map((k) => window.caches.delete(k)));
        }
        if ('serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(
            regs.map(async (reg) => {
              try {
                if (reg.waiting) {
                  reg.waiting.postMessage({ type: 'SKIP_WAITING' });
                }
                await reg.unregister();
              } catch {
                // Ignore individual SW unregister error
              }
            })
          );
        }
      } catch {
        // Best-effort cache cleanup
      }
    })();

    const boundedCleanup = Promise.race([
      cleanupWork,
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, 950);
      }),
    ]);

    await Promise.all([minAnimationPromise, boundedCleanup]);

    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('_drop_v', Date.now().toString(36));
      window.location.replace(nextUrl.toString());
    } catch {
      window.location.reload();
    }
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
      const data = (await res.json().catch(() => null)) as VersionManifestPayload | null;
      const remoteBuildId = typeof data?.buildId === 'string' ? data.buildId : null;
      if (!remoteBuildId || remoteBuildId === currentBuild) {
        try {
          window.sessionStorage.removeItem(AUTO_UPDATE_ATTEMPT_KEY);
        } catch {
          // Ignore
        }
        return;
      }

      if (!isAudienceTargetedByUpdate(data?.audiences, audienceRef.current)) {
        return;
      }

      // Courte fenêtre anti-boucle (4s) si un rechargement vient tout juste d'être lancé,
      // mais ne désactive JAMAIS définitivement la mise à jour si un ancien cache a été rechargé.
      try {
        const rawAttempt = window.sessionStorage.getItem(AUTO_UPDATE_ATTEMPT_KEY);
        if (rawAttempt) {
          const parsed = JSON.parse(rawAttempt) as { buildId?: string; attemptedAt?: number };
          if (
            parsed.buildId === remoteBuildId &&
            typeof parsed.attemptedAt === 'number' &&
            Date.now() - parsed.attemptedAt < RETRY_GRACE_WINDOW_MS
          ) {
            return;
          }
        }
      } catch {
        // Ignore malformed sessionStorage
      }

      setPendingBuildId(remoteBuildId);
      if (Array.isArray(data?.changelog) && data.changelog.length > 0) {
        setPendingChangelog(
          data.changelog.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        );
      }
      broadcastUpdateToSiblingTabs(remoteBuildId, data?.audiences);
    } catch {
      // Hors-ligne ou erreur transitoire : l'application continue normalement
    }
  }, [broadcastUpdateToSiblingTabs]);

  // Contrôle immédiat à chaque changement de route SPA
  useEffect(() => {
    if (!routeKey) return;
    void checkForNewDeployment();
  }, [routeKey, checkForNewDeployment]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    try {
      const currentUrl = new URL(window.location.href);
      if (currentUrl.searchParams.has('_drop_v')) {
        currentUrl.searchParams.delete('_drop_v');
        window.history.replaceState(null, '', currentUrl.toString());
      }
    } catch {
      // Ignore history API errors
    }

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

    const handleWindowFocus = () => {
      triggerLiveDataSync();
      void checkForNewDeployment();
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

    const applyRemoteAnnouncement = (payload: {
      type?: string;
      buildId?: string;
      audiences?: UpdateAudience[];
    }) => {
      if (payload?.type !== 'DROP_MANDATORY_UPDATE' || typeof payload.buildId !== 'string') return;
      const currentBuild = getClientBuildId();
      if (!currentBuild || currentBuild === 'dev-local' || payload.buildId === currentBuild) return;
      if (!isAudienceTargetedByUpdate(payload.audiences, audienceRef.current)) return;
      setPendingBuildId(payload.buildId);
    };

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(UPDATE_BROADCAST_CHANNEL);
        channel.onmessage = (ev: MessageEvent) => {
          applyRemoteAnnouncement(ev.data);
        };
      }
    } catch {
      channel = null;
    }

    const handleStorageEvent = (ev: StorageEvent) => {
      if (ev.key !== UPDATE_BROADCAST_STORAGE_KEY || !ev.newValue) return;
      try {
        applyRemoteAnnouncement(JSON.parse(ev.newValue));
      } catch {
        // Ignore invalid JSON
      }
    };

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
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('online', handleOnline);
    window.addEventListener('storage', handleStorageEvent);
    window.addEventListener('vite:preloadError', handlePreloadError);
    navigator.serviceWorker?.addEventListener?.('message', handleSwMessage);

    // Premier contrôle rapide (1,5s après montage) pour attraper immédiatement les sessions ouvertes
    const initialTimer = window.setTimeout(() => {
      void checkForNewDeployment();
    }, 1500);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(initialTimer);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('storage', handleStorageEvent);
      window.removeEventListener('vite:preloadError', handlePreloadError);
      navigator.serviceWorker?.removeEventListener?.('message', handleSwMessage);
      try {
        channel?.close();
      } catch {
        // Ignore
      }
    };
  }, [checkForNewDeployment]);

  const showUpdateModal = Boolean(pendingBuildId);

  return {
    pendingBuildId,
    pendingChangelog,
    showUpdateModal,
    showUpdatePill: showUpdateModal,
    staleChunkDetected,
    isApplyingUpdate,
    checkNow: checkForNewDeployment,
    applyNow: () => {
      void applyPendingUpdate(pendingBuildId ?? undefined);
    },
  };
}
