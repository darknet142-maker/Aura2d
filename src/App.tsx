import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type {
  AppNotification,
  EntityDatabase,
  Track,
  AlbumNode,
  UserTrackStat,
  AppUser,
} from './shared/types/domain.types';
export type {
  AppNotification,
  EntityDatabase,
  Track,
  AlbumNode,
  UserTrackStat,
  AppUser,
};
import { AppTopNavigationHeader } from './shared/ui/AppTopNavigationHeader';
import { NotificationSystem } from './shared/ui/NotificationSystem';
import { FeatureErrorBoundary } from './shared/ui/ErrorBoundary';
import { ImmersivePlayerScreen } from './features/listener/ImmersivePlayerScreen';
import { useDropPlatformController } from './features/listener/hooks/useDropPlatformController';
import { UserCelestialStarBackground } from './features/listener/components/UserCelestialStarBackground';
import { useAuthStore } from './features/auth/stores/useAuthStore';
import { purgeAllOfflineVaultTracks } from './features/downloads/services/offlineAudioVault.service';
import {
  resolveCurrentUpdateAudience,
  useLiveAppAutoUpdater,
} from './shared/hooks/useLiveAppAutoUpdater';
import { clearResumeState } from './shared/services/resumeState.service';
import {
  collectCurrentDeviceProfile,
  getOrCreateDeviceFingerprint,
  reportCurrentDeviceTelemetry,
} from './shared/services/deviceTelemetry.service';
import {
  sendSessionAuditDisconnect,
  sendSessionAuditHeartbeat,
  startSessionAudit24x7,
} from './shared/services/sessionAuditClient.service';
import {
  flushUserAppActivityNow,
  setUserActivityAccessToken,
  trackUserAppActivity,
} from './shared/services/userActivityTracker.service';
import {
  startLivePresenceClient,
  stopLivePresenceClient,
} from './shared/services/realtimePresence.service';
import {
  AdminPanelSkeleton,
  AppScreenSkeleton,
  AuthPortalSkeleton,
  DelayedSkeletonFallback,
  LegalDocumentSkeleton,
  StudioPortalSkeleton,
} from './shared/ui/DropSkeleton';
import {
  broadcastLiveSync,
  subscribeToLiveSync,
} from './services/realtimeSync';
import {
  WelcomeBriefingStage,
  evaluateReturnBriefingEligibility,
  markUserActiveVisit,
  type WelcomeBriefingActionIntent,
} from './features/listener/components/WelcomeBriefingStage';
import { MandatoryAppUpdateModal } from './shared/ui/MandatoryAppUpdateModal';
import { NetworkStatusBanner } from './shared/ui/NetworkStatusBanner';
import { SessionTakeoverModal } from './features/auth/components/SessionTakeoverModal';
import { ActiveDeviceHandoverApprovalModal } from './features/auth/components/ActiveDeviceHandoverApprovalModal';
import { resolveLegalDocFromPathname } from './features/legal/legalDocuments.data';

const LazyAuthPortalView = lazy(() =>
  import('./features/listener/AuthPortalView').then((m) => ({ default: m.AuthPortalView }))
);

const LazyAdminBackofficeScreen = lazy(() =>
  import('./features/backoffice/AdminBackofficeScreen').then((m) => ({
    default: m.AdminBackofficeScreen,
  }))
);

const LazyPartnerStudioPortalScreen = lazy(() =>
  import('./features/partner-portal/PartnerStudioPortalScreen').then((m) => ({
    default: m.PartnerStudioPortalScreen,
  }))
);

const LazyBugadaExclusivePortalScreen = lazy(() =>
  import('./features/bugada-portal/BugadaExclusivePortalScreen').then((m) => ({
    default: m.BugadaExclusivePortalScreen,
  }))
);

const LazyPublicLegalPage = lazy(() =>
  import('./features/legal/PublicLegalPage').then((m) => ({
    default: m.PublicLegalPage,
  }))
);

type ScreenSkeletonVariant = 'PLAYER' | 'AUTH' | 'STUDIO' | 'ADMIN' | 'LEGAL';

function resolveSkeletonVariantForRoute(pathname: string): ScreenSkeletonVariant {
  const lower = pathname.toLowerCase();
  if (lower.startsWith('/auth')) return 'AUTH';
  if (lower.startsWith('/admin')) return 'ADMIN';
  if (lower.startsWith('/studio') || lower.startsWith('/bugada')) return 'STUDIO';
  if (resolveLegalDocFromPathname(pathname)) return 'LEGAL';
  return 'PLAYER';
}

function ScreenLoadingFallback({
  label,
  variant = 'PLAYER',
}: {
  label: string;
  variant?: ScreenSkeletonVariant;
}) {
  return (
    <DelayedSkeletonFallback delayMs={90}>
      {variant === 'AUTH' ? (
        <AuthPortalSkeleton label={label} />
      ) : variant === 'STUDIO' ? (
        <StudioPortalSkeleton label={label} />
      ) : variant === 'ADMIN' ? (
        <AdminPanelSkeleton label={label} />
      ) : variant === 'LEGAL' ? (
        <LegalDocumentSkeleton label={label} />
      ) : (
        <AppScreenSkeleton label={label} />
      )}
    </DelayedSkeletonFallback>
  );
}

/**
 * Orchestrateur Racine DROP (+241) — Architecture Modulaire par Domaine Métier.
 * - Routage URL réel synchronisé avec l'historique navigateur (React Router v7)
 * - Garde RBAC stricte avant même le chargement du chunk Admin (code-splitting lazy)
 * - Moteur audio persistant protégé par ErrorBoundary isolée
 */
export function App() {
  const ctrl = useDropPlatformController();
  const location = useLocation();
  const navigate = useNavigate();

  const authUser = useAuthStore((s) => s.user);
  const authStatus = useAuthStore((s) => s.status);
  const accessToken = useAuthStore((s) => s.accessToken);
  const effectivePlanId = useAuthStore((s) => s.effectivePlanId);
  const hydrateSession = useAuthStore((s) => s.hydrateSession);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const logout = useAuthStore((s) => s.logout);

  const isAdmin = authStatus === 'authenticated' && authUser?.role === 'ADMIN';
  const currentUpdateAudience = resolveCurrentUpdateAudience(location.pathname, isAdmin);

  const liveUpdater = useLiveAppAutoUpdater({
    isPlaying: ctrl.isPlaying,
    currentAudience: currentUpdateAudience,
    routeKey: location.pathname,
    onSyncLiveData: () => {
      void refreshProfile();
      void ctrl.refreshAllCloudData?.();
    },
  });

  const isAuthenticated = authStatus === 'authenticated' && Boolean(authUser);
  const isDeactivated = isAuthenticated && authUser?.accountStatus === 'DEACTIVATED';
  const needsOnboarding = isAuthenticated && authUser?.onboardingCompleted === false;
  const isAccessGranted = isAuthenticated && !needsOnboarding && !isDeactivated;
  const partnerStudioMatch = location.pathname.match(/^\/studio\/([^/]+)/);
  const partnerStudioSlug = partnerStudioMatch ? decodeURIComponent(partnerStudioMatch[1]) : null;
  const isBugadaPortalRoute = /^\/bugada(?:\/|$)/.test(location.pathname);
  const publicLegalDocId = resolveLegalDocFromPathname(location.pathname);
  const lastDeepLinkRef = useRef<string | null>(null);
  const livePlaybackRef = useRef<{
    isPlaying: boolean;
    trackId: string | null;
    trackTitle: string | null;
    artistName: string | null;
    audioQuality: string | null;
    isSponsored: boolean;
  }>({
    isPlaying: false,
    trackId: null,
    trackTitle: null,
    artistName: null,
    audioQuality: null,
    isSponsored: false,
  });

  livePlaybackRef.current = {
    isPlaying: Boolean(ctrl.isPlaying),
    trackId: ctrl.currentTrack?.id ?? null,
    trackTitle: ctrl.currentTrack?.title ?? null,
    artistName: ctrl.currentTrack?.artist ?? null,
    audioQuality: ctrl.currentTrack?.audioCodec ?? 'OPUS_128',
    isSponsored: Boolean(ctrl.currentTrack?.sponsoredCampaign),
  };

  const [returnBriefingActiveForUserId, setReturnBriefingActiveForUserId] = useState<string | null>(
    null
  );
  const evaluatedBriefingUserIdRef = useRef<string | null>(null);

  // Verrou d'exclusivité mono-appareil (1 compte = 1 seul appareil connecté à la fois)
  const [clientSessionId] = useState<string>(() => {
    try {
      const existing = window.sessionStorage.getItem('drop_active_session_id_v1');
      if (existing && existing.length >= 8) return existing;
      const created = `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem('drop_active_session_id_v1', created);
      return created;
    } catch {
      return `sess-${Date.now().toString(36)}`;
    }
  });
  const [deviceLockStatus, setDeviceLockStatus] = useState<
    'IDLE' | 'CHECKING' | 'GRANTED' | 'CONFLICT'
  >('IDLE');
  const [conflictDevice, setConflictDevice] = useState<{
    deviceFingerprint: string;
    deviceLabel: string;
    lastActiveAtIso: string;
  } | null>(null);
  const [pendingRequestId, setPendingRequestId] = useState<string | null>(null);
  const [handoverWaitStatus, setHandoverWaitStatus] = useState<'PENDING' | 'DENIED' | 'EXPIRED'>(
    'PENDING'
  );
  const [incomingHandoverRequest, setIncomingHandoverRequest] = useState<{
    requestId: string;
    requestingDeviceLabel: string;
    requestedAtIso: string;
    expiresAtIso: string;
  } | null>(null);
  const [isDecidingHandover, setIsDecidingHandover] = useState<boolean>(false);
  const [currentDeviceLabel, setCurrentDeviceLabel] = useState<string>('Cet appareil');
  const [isRetryingHandover, setIsRetryingHandover] = useState<boolean>(false);
  const [handoverSentAtMs, setHandoverSentAtMs] = useState<number>(() => Date.now());
  const [takeoverError, setTakeoverError] = useState<string | null>(null);
  const claimedForUserIdRef = useRef<string | null>(null);
  const incomingHandoverReceivedAtRef = useRef<number>(0);

  const requestDeviceSessionClaim = async (
    signalCancelled?: () => boolean,
    options?: { forceResend?: boolean }
  ) => {
    if (!authUser || !accessToken) return;
    const profile = await collectCurrentDeviceProfile();
    if (signalCancelled?.()) return;
    setCurrentDeviceLabel(profile.deviceLabel);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      claimedForUserIdRef.current = authUser.id;
      setDeviceLockStatus('GRANTED');
      return;
    }

    try {
      const res = await fetch('/api/auth/session/claim', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          deviceFingerprint: profile.deviceFingerprint,
          deviceLabel: profile.deviceLabel,
          sessionId: clientSessionId,
          forceTakeover: false,
          forceResend: Boolean(options?.forceResend),
        }),
      });

      if (signalCancelled?.()) return;

      if (res.status === 409) {
        const data = (await res.json().catch(() => ({}))) as {
          requestId?: string;
          expiresAtIso?: string;
          activeDevice?: {
            deviceFingerprint: string;
            deviceLabel: string;
            lastActiveAtIso: string;
          };
        };
        ctrl.setIsPlaying(false);
        if (ctrl.htmlAudioRef.current) {
          try {
            ctrl.htmlAudioRef.current.pause();
          } catch {
            // Ignore pause error
          }
        }
        const reqId = data.requestId || `hnd-${Date.now().toString(36)}`;
        setPendingRequestId(reqId);
        setHandoverWaitStatus('PENDING');
        setHandoverSentAtMs(Date.now());
        setConflictDevice(
          data.activeDevice || {
            deviceFingerprint: 'other',
            deviceLabel: 'Autre appareil connecté',
            lastActiveAtIso: new Date().toISOString(),
          }
        );
        try {
          window.sessionStorage.removeItem('drop_device_lock_granted_v1');
        } catch {
          // Ignore storage error
        }
        setDeviceLockStatus('CONFLICT');

        // Réveille immédiatement l'appareil déjà connecté pour afficher la confirmation (< 1s)
        void broadcastLiveSync({
          type: 'SESSION_HANDOVER_REQUEST',
          payload: {
            userId: authUser.id,
            requestId: reqId,
            requestingDeviceFingerprint: profile.deviceFingerprint,
            requestingDeviceLabel: profile.deviceLabel,
            requestedAtIso: new Date().toISOString(),
            expiresAtIso: data.expiresAtIso || new Date(Date.now() + 5 * 60_000).toISOString(),
          },
        });
        return;
      }

      claimedForUserIdRef.current = authUser.id;
      try {
        window.sessionStorage.setItem(
          'drop_device_lock_granted_v1',
          `${authUser.id}:${profile.deviceFingerprint}`
        );
      } catch {
        // Ignore storage error
      }
      setConflictDevice(null);
      setPendingRequestId(null);
      setDeviceLockStatus('GRANTED');
    } catch {
      if (!signalCancelled?.()) {
        claimedForUserIdRef.current = authUser.id;
        setDeviceLockStatus('GRANTED');
      }
    }
  };

  // Revendication du verrou mono-appareil dès l'authentification (JAMAIS d'éjection sans accord de l'appareil connecté)
  useEffect(() => {
    if (!isAccessGranted || !authUser || !accessToken || partnerStudioSlug) {
      claimedForUserIdRef.current = null;
      setDeviceLockStatus('IDLE');
      setConflictDevice(null);
      setPendingRequestId(null);
      setIncomingHandoverRequest(null);
      setTakeoverError(null);
      return;
    }

    if (claimedForUserIdRef.current === authUser.id && deviceLockStatus === 'GRANTED') {
      return;
    }

    let cancelled = false;
    const myFp = getOrCreateDeviceFingerprint();
    let hasCachedSameDeviceGrant = false;
    try {
      hasCachedSameDeviceGrant =
        window.sessionStorage.getItem('drop_device_lock_granted_v1') === `${authUser.id}:${myFp}`;
    } catch {
      hasCachedSameDeviceGrant = false;
    }

    // Reprise instantanée (0 ms) si cet appareil détient déjà le verrou sur cette session navigateur ;
    // la vérification serveur reste immédiatement exécutée en arrière-plan (409 bloque toujours).
    if (hasCachedSameDeviceGrant) {
      claimedForUserIdRef.current = authUser.id;
      setDeviceLockStatus('GRANTED');
    } else {
      setDeviceLockStatus('CHECKING');
    }
    setTakeoverError(null);
    void requestDeviceSessionClaim(() => cancelled);

    return () => {
      cancelled = true;
    };
  }, [isAccessGranted, authUser?.id, accessToken, clientSessionId, partnerStudioSlug]);

  // Côté NOUVEL appareil (en attente) : écoute la validation ou le refus de l'appareil déjà connecté
  useEffect(() => {
    if (
      !isAccessGranted ||
      !authUser ||
      !accessToken ||
      deviceLockStatus !== 'CONFLICT' ||
      !pendingRequestId
    ) {
      return;
    }

    const myFp = getOrCreateDeviceFingerprint();
    let settled = false;

    const grantFromOwnerApproval = () => {
      if (settled) return;
      settled = true;
      claimedForUserIdRef.current = authUser.id;
      setConflictDevice(null);
      setPendingRequestId(null);
      setHandoverWaitStatus('PENDING');
      setDeviceLockStatus('GRANTED');
      ctrl.pushNotification(
        'Connexion autorisée',
        'Votre appareil connecté a validé le transfert de session vers cet appareil.',
        'SECURITY'
      );
    };

    const unsubscribeRealtime = subscribeToLiveSync({
      onSessionHandoverDecision: (payload) => {
        if (payload.userId !== authUser.id || payload.requestId !== pendingRequestId) return;
        if (payload.decision === 'APPROVE') {
          grantFromOwnerApproval();
        } else {
          setHandoverWaitStatus('DENIED');
        }
      },
    });

    const pollStatus = async () => {
      if (settled || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
      try {
        const res = await fetch(
          `/api/auth/session/handover-status?requestId=${encodeURIComponent(
            pendingRequestId
          )}&deviceFingerprint=${encodeURIComponent(myFp)}&sessionId=${encodeURIComponent(
            clientSessionId
          )}`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          status?: 'PENDING' | 'APPROVED' | 'DENIED' | 'EXPIRED';
        };
        if (data.status === 'APPROVED') {
          grantFromOwnerApproval();
        } else if (data.status === 'DENIED') {
          setHandoverWaitStatus('DENIED');
        } else if (data.status === 'EXPIRED') {
          setHandoverWaitStatus('EXPIRED');
        }
      } catch {
        // Continue polling
      }
    };

    const pollTimer = window.setInterval(() => {
      void pollStatus();
    }, 2_500);

    return () => {
      unsubscribeRealtime();
      window.clearInterval(pollTimer);
    };
  }, [isAccessGranted, authUser?.id, accessToken, deviceLockStatus, pendingRequestId, clientSessionId]);

  const handleRetryHandoverRequest = async () => {
    setIsRetryingHandover(true);
    setTakeoverError(null);
    try {
      await requestDeviceSessionClaim(undefined, { forceResend: true });
    } finally {
      setIsRetryingHandover(false);
    }
  };

  // Décision EXPRESSE prise par l'appareil DÉJÀ connecté (APPROVE ou DENY)
  const handleOwnerHandoverDecision = async (decision: 'APPROVE' | 'DENY') => {
    if (!authUser || !accessToken || !incomingHandoverRequest) return;
    setIsDecidingHandover(true);
    const reqTarget = incomingHandoverRequest;
    const myFp = getOrCreateDeviceFingerprint();
    try {
      const res = await fetch('/api/auth/session/handover-decide', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          requestId: reqTarget.requestId,
          deviceFingerprint: myFp,
          sessionId: clientSessionId,
          decision,
        }),
      });

      if (!res.ok) {
        setIncomingHandoverRequest(null);
        return;
      }

      void broadcastLiveSync({
        type: 'SESSION_HANDOVER_DECISION',
        payload: {
          userId: authUser.id,
          requestId: reqTarget.requestId,
          decision,
          decidedByDeviceLabel: currentDeviceLabel,
          timestamp: new Date().toISOString(),
        },
      });

      setIncomingHandoverRequest(null);

      if (decision === 'DENY') {
        ctrl.pushNotification(
          'Connexion refusée',
          `Accès refusé à ${reqTarget.requestingDeviceLabel}. Votre session reste active sur cet appareil.`,
          'SECURITY'
        );
        return;
      }

      // L'utilisateur a EXPRESSÉMENT validé le transfert -> déconnexion propre de cet appareil
      ctrl.setIsPlaying(false);
      if (ctrl.htmlAudioRef.current) {
        try {
          ctrl.htmlAudioRef.current.pause();
        } catch {
          // Ignore pause error
        }
      }
      claimedForUserIdRef.current = null;
      setDeviceLockStatus('IDLE');
      stopLivePresenceClient({
        userId: authUser.id,
        userEmail: authUser.email,
        sessionId: clientSessionId,
      });
      sendSessionAuditDisconnect({
        accessToken,
        sessionId: clientSessionId,
        userId: authUser.id,
        reason: 'HANDOVER',
      });
      await logout({
        deviceFingerprint: myFp,
        preserveOfflineVault: true,
        localOnly: true,
        reasonMessage: `Transfert validé : votre session DROP est désormais ouverte sur ${reqTarget.requestingDeviceLabel}.`,
      });
      ctrl.setAppView('AUTH');
      navigate('/auth', { replace: true });
    } finally {
      setIsDecidingHandover(false);
    }
  };

  // Côté appareil DÉJÀ connecté : surveille les demandes entrantes (JAMAIS de déconnexion sans clic ici !)
  useEffect(() => {
    if (!isAccessGranted || !authUser || !accessToken || deviceLockStatus !== 'GRANTED') {
      return;
    }

    const myFp = getOrCreateDeviceFingerprint();

    // 1. Réception instantanée via Realtime (< 1 seconde)
    const unsubscribeRealtime = subscribeToLiveSync({
      onSessionHandoverRequest: (payload) => {
        if (
          payload.userId === authUser.id &&
          payload.requestingDeviceFingerprint !== myFp
        ) {
          incomingHandoverReceivedAtRef.current = Date.now();
          setIncomingHandoverRequest({
            requestId: payload.requestId,
            requestingDeviceLabel: payload.requestingDeviceLabel,
            requestedAtIso: payload.requestedAtIso,
            expiresAtIso: payload.expiresAtIso,
          });
        }
      },
      onSessionHandoverCancel: (payload) => {
        if (payload.userId === authUser.id) {
          setIncomingHandoverRequest((prev) =>
            prev && prev.requestId === payload.requestId ? null : prev
          );
        }
      },
    });

    // 2. Vérification serveur périodique (5s) + retour réseau / focus
    const verifyLockWithServer = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      try {
        const res = await fetch(
          `/api/auth/session/verify?deviceFingerprint=${encodeURIComponent(
            myFp
          )}&sessionId=${encodeURIComponent(clientSessionId)}`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        );
        if (res.ok) {
          const data = (await res.json().catch(() => ({}))) as {
            pendingHandover?: {
              requestId: string;
              requestingDeviceLabel: string;
              requestedAtIso: string;
              expiresAtIso: string;
            } | null;
          };
          if (data.pendingHandover) {
            incomingHandoverReceivedAtRef.current = Date.now();
            setIncomingHandoverRequest(data.pendingHandover);
          } else {
            // Ne jamais effacer immédiatement une demande tout juste reçue par Realtime (tolérance de réplication 12s)
            setIncomingHandoverRequest((prev) => {
              if (!prev) return null;
              if (Date.now() - incomingHandoverReceivedAtRef.current < 12_000) {
                return prev;
              }
              return null;
            });
          }
        } else if (res.status === 409) {
          const data = (await res.json().catch(() => ({}))) as {
            displaced?: boolean;
            message?: string;
          };
          if (data.displaced) {
            ctrl.setIsPlaying(false);
            if (ctrl.htmlAudioRef.current) {
              try {
                ctrl.htmlAudioRef.current.pause();
              } catch {
                // Ignore pause error
              }
            }
            claimedForUserIdRef.current = null;
            setDeviceLockStatus('IDLE');
            await logout({
              deviceFingerprint: myFp,
              preserveOfflineVault: true,
              localOnly: true,
              reasonMessage:
                data.message || 'Votre session a été transférée sur un autre appareil.',
            });
            ctrl.setAppView('AUTH');
            navigate('/auth', { replace: true });
          }
        }
      } catch {
        // Hors-ligne ou réseau instable : ne jamais interrompre la session active
      }
    };

    const verifyTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void verifyLockWithServer();
      }
    }, 60_000);
    const onFocusOrOnline = () => {
      void verifyLockWithServer();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void verifyLockWithServer();
      }
    };
    window.addEventListener('focus', onFocusOrOnline);
    window.addEventListener('online', onFocusOrOnline);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      unsubscribeRealtime();
      window.clearInterval(verifyTimer);
      window.removeEventListener('focus', onFocusOrOnline);
      window.removeEventListener('online', onFocusOrOnline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isAccessGranted, authUser?.id, accessToken, deviceLockStatus, clientSessionId]);

  // Évalue l'affichage du Briefing de retour UNE seule fois par session :
  // affiché UNIQUEMENT après une absence réelle (>= 48 heures), jamais à chaque reconnexion.
  useEffect(() => {
    if (!isAccessGranted || deviceLockStatus !== 'GRANTED' || !authUser) {
      return;
    }
    if (evaluatedBriefingUserIdRef.current === authUser.id) {
      return;
    }
    evaluatedBriefingUserIdRef.current = authUser.id;
    const { shouldShow } = evaluateReturnBriefingEligibility(authUser.id);
    setReturnBriefingActiveForUserId(shouldShow ? authUser.id : null);
  }, [isAccessGranted, deviceLockStatus, authUser]);

  // Maintient le timestamp de visite active à jour tant que l'utilisateur utilise Drop
  useEffect(() => {
    if (!isAccessGranted || deviceLockStatus !== 'GRANTED' || !authUser) return;
    if (returnBriefingActiveForUserId === authUser.id) return;

    markUserActiveVisit(authUser.id);
    const keepAliveTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        markUserActiveVisit(authUser.id);
      }
    }, 5 * 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        markUserActiveVisit(authUser.id);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(keepAliveTimer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [isAccessGranted, deviceLockStatus, authUser, returnBriefingActiveForUserId]);

  const showWelcomeBriefing = Boolean(
    isAccessGranted &&
      deviceLockStatus === 'GRANTED' &&
      authUser &&
      ctrl.appView === 'PLAYER' &&
      returnBriefingActiveForUserId === authUser.id
  );

  // Télémétrie matérielle réelle de l'appareil connecté (iPhone 13, PC Windows GPU, navigateur, écran...)
  useEffect(() => {
    if (!isAccessGranted || !accessToken) return;
    void reportCurrentDeviceTelemetry(accessToken);
    const interval = window.setInterval(() => {
      void reportCurrentDeviceTelemetry(accessToken);
    }, 10 * 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void reportCurrentDeviceTelemetry(accessToken);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [isAccessGranted, accessToken]);

  // Journal 24/7 + Présence Temps Réel (témoin lumineux instantané côté Admin)
  useEffect(() => {
    if (!isAccessGranted || !accessToken || !authUser) return;
    const activeUid = authUser.id;
    const activeEmail = authUser.email;
    const activeName = authUser.displayName || authUser.email?.split('@')[0] || 'Auditeur';
    let disposed = false;

    void startSessionAudit24x7({ accessToken, sessionId: clientSessionId });

    let stopRealtimePresence = startLivePresenceClient({
      userId: activeUid,
      userEmail: activeEmail,
      userName: activeName,
      deviceLabel: 'Session active',
      sessionId: clientSessionId,
    });

    void collectCurrentDeviceProfile().then((prof) => {
      if (disposed) return;
      startLivePresenceClient({
        userId: activeUid,
        userEmail: activeEmail,
        userName: activeName,
        deviceLabel: prof.deviceLabel,
        sessionId: clientSessionId,
      });
    });

    const hbTimer = window.setInterval(() => {
      if (
        document.visibilityState === 'visible' &&
        (typeof navigator === 'undefined' || navigator.onLine)
      ) {
        const pb = livePlaybackRef.current;
        void sendSessionAuditHeartbeat({
          accessToken,
          sessionId: clientSessionId,
          currentTrackId: pb.trackId,
          currentTrackTitle: pb.trackTitle,
          currentArtistName: pb.artistName,
          isPlaying: pb.isPlaying,
          audioQuality: pb.audioQuality,
          isSponsored: pb.isSponsored,
        });
      }
    }, 60_000);

    const onVisible = () => {
      if (document.visibilityState === 'visible' && (typeof navigator === 'undefined' || navigator.onLine)) {
        const pb = livePlaybackRef.current;
        void sendSessionAuditHeartbeat({
          accessToken,
          sessionId: clientSessionId,
          currentTrackId: pb.trackId,
          currentTrackTitle: pb.trackTitle,
          currentArtistName: pb.artistName,
          isPlaying: pb.isPlaying,
          audioQuality: pb.audioQuality,
          isSponsored: pb.isSponsored,
        });
      }
    };

    const onOnline = () => {
      void refreshProfile();
      flushUserAppActivityNow(accessToken);
      void startSessionAudit24x7({ accessToken, sessionId: clientSessionId });
      stopRealtimePresence = startLivePresenceClient({
        userId: activeUid,
        userEmail: activeEmail,
        userName: activeName,
        deviceLabel: 'Reconnexion réseau',
        sessionId: clientSessionId,
      });
    };

    const onOffline = () => {
      stopLivePresenceClient({
        userId: activeUid,
        userEmail: activeEmail,
        userName: activeName,
        sessionId: clientSessionId,
      });
    };

    const onPageExit = () => {
      flushUserAppActivityNow(accessToken);
      stopLivePresenceClient({
        userId: activeUid,
        userEmail: activeEmail,
        userName: activeName,
        sessionId: clientSessionId,
      });
      sendSessionAuditDisconnect({
        accessToken,
        sessionId: clientSessionId,
        userId: activeUid,
        reason: 'TAB_CLOSED',
        useBeacon: true,
      });
    };

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('pagehide', onPageExit);
    window.addEventListener('beforeunload', onPageExit);
    return () => {
      disposed = true;
      window.clearInterval(hbTimer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('pagehide', onPageExit);
      window.removeEventListener('beforeunload', onPageExit);
      stopRealtimePresence();
    };
  }, [isAccessGranted, accessToken, authUser?.id, authUser?.email, authUser?.displayName, clientSessionId]);

  // Synchronise le token d'accès vers le tracker d'activité léger (zéro import croisé shared -> features)
  useEffect(() => {
    setUserActivityAccessToken(accessToken ?? null);
    if (accessToken) {
      flushUserAppActivityNow(accessToken);
    }
  }, [accessToken]);

  const lastLoggedTrackPlayRef = useRef<{ trackId: string; atMs: number } | null>(null);

  // Impulsion temps réel immédiate (anonymisée côté serveur) + journal permanent d'écoute par titre
  useEffect(() => {
    if (!isAccessGranted || !accessToken || !authUser || partnerStudioSlug || isBugadaPortalRoute) return;
    if (ctrl.isPlaying && ctrl.currentTrack?.id) {
      const nowMs = Date.now();
      const prev = lastLoggedTrackPlayRef.current;
      const isNewPlayEvent =
        !prev || prev.trackId !== ctrl.currentTrack.id || nowMs - prev.atMs > 25_000;
      if (isNewPlayEvent) {
        lastLoggedTrackPlayRef.current = { trackId: ctrl.currentTrack.id, atMs: nowMs };
        trackUserAppActivity({
          category: 'AUDIO',
          eventType: 'TRACK_PLAY_START',
          label: `Écoute de « ${ctrl.currentTrack.title} » — ${ctrl.currentTrack.artist}`,
          screenName: 'Lecteur',
          targetId: ctrl.currentTrack.id,
          targetLabel: `${ctrl.currentTrack.title} — ${ctrl.currentTrack.artist}`,
          metadata: {
            trackTitle: ctrl.currentTrack.title,
            artistName: ctrl.currentTrack.artist,
            album: ctrl.currentTrack.album || 'Single',
            audioQuality: livePlaybackRef.current.audioQuality || 'OPUS_128',
          },
        });
      }
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const pb = livePlaybackRef.current;
    void sendSessionAuditHeartbeat({
      accessToken,
      sessionId: clientSessionId,
      currentTrackId: pb.trackId,
      currentTrackTitle: pb.trackTitle,
      currentArtistName: pb.artistName,
      isPlaying: pb.isPlaying,
      audioQuality: pb.audioQuality,
      isSponsored: pb.isSponsored,
    });
  }, [
    isAccessGranted,
    accessToken,
    authUser?.id,
    partnerStudioSlug,
    isBugadaPortalRoute,
    clientSessionId,
    ctrl.isPlaying,
    ctrl.currentTrack?.id,
  ]);

  // À la déconnexion, réinitialise le marqueur d'évaluation de session sans effacer l'historique d'activité localStorage
  useEffect(() => {
    if (authStatus === 'guest') {
      evaluatedBriefingUserIdRef.current = null;
      setReturnBriefingActiveForUserId(null);
    }
  }, [authStatus]);

  // Met l'audio en attente pendant le Briefing de retour afin que le clic d'entrée déverrouille 100% l'Autoplay Drop
  useEffect(() => {
    if (showWelcomeBriefing && ctrl.isPlaying) {
      ctrl.setIsPlaying(false);
    }
  }, [showWelcomeBriefing, ctrl.isPlaying]);

  const handleCompleteWelcomeBriefing = (
    intent: WelcomeBriefingActionIntent,
    selectTrackId?: string
  ) => {
    if (authUser) {
      markUserActiveVisit(authUser.id);
      setReturnBriefingActiveForUserId(null);
    }

    if (selectTrackId && ctrl.catalogue.length > 0) {
      for (let aIdx = 0; aIdx < ctrl.catalogue.length; aIdx++) {
        const tIdx = ctrl.catalogue[aIdx].tracks.findIndex((t) => t.id === selectTrackId);
        if (tIdx !== -1) {
          ctrl.handleSelectAlbumIndex(aIdx, tIdx, false);
          return;
        }
      }
    }

    if (intent === 'LISTEN_FULL') {
      ctrl.handlePlayFullTrackFromStart();
      return;
    }

    if (intent === 'COMMENT') {
      ctrl.setSelectedTrackId(ctrl.currentTrack.id);
    } else if (intent === 'RECOMMEND') {
      ctrl.pushNotification(
        'Mission Acteur (+25 pts)',
        'Touchez l’icône Partager / Recommander ou ouvrez Central pour propulser votre artiste favori.',
        'COMMUNITY'
      );
    } else if (intent === 'REACTION_VIDEO') {
      ctrl.pushNotification(
        'Studio Vidéo Réaction (+50 pts)',
        'Appuyez sur le bouton caméra rouge 30s du lecteur pour filmer votre réaction Drop.',
        'COMMUNITY'
      );
    }

    // Démarre immédiatement la boucle aperçu Drop dans le geste utilisateur (déverrouillage Autoplay garanti)
    const dropStart = ctrl.currentTrack.dropStart || 0;
    ctrl.setIsDropMode(true);
    ctrl.seekAllEngines(dropStart);
    ctrl.setIsPlaying(true);
  };

  // Hydratation de la session serveur au montage
  useEffect(() => {
    void hydrateSession();
  }, [hydrateSession]);

  // Synchronisation descendante des entitlements vérifiés par le serveur (ADMIN = Premium par défaut)
  useEffect(() => {
    if (authStatus === 'authenticated') {
      const serverIsPro = isAdmin || effectivePlanId !== 'FREE';
      ctrl.setUserPlan(serverIsPro ? 'PRO' : 'BASIC');
      if (isAdmin || effectivePlanId === 'PREMIUM_MENSUEL') {
        ctrl.setSubscriptionPass('PASS_MENSUEL_HEBDO');
      } else if (effectivePlanId === 'PASS_7J' || effectivePlanId === 'PASS_24H') {
        ctrl.setSubscriptionPass('PASS_JOURNALIER');
      } else {
        ctrl.setSubscriptionPass('FREEMIUM_PUB');
      }
    } else if (authStatus === 'guest') {
      ctrl.setUserPlan('BASIC');
      ctrl.setSubscriptionPass('FREEMIUM_PUB');
    }
  }, [authStatus, effectivePlanId, isAdmin]);

  // Synchronisation URL -> Vue active + Garde d'authentification stricte (zéro accès sans connexion)
  useEffect(() => {
    const pathname = location.pathname;

    // Portail dédié Artiste / Label (/studio/:slug) ou pages légales publiques (/cgu, /confidentialite, /mentions-legales)
    if (partnerStudioSlug || isBugadaPortalRoute || publicLegalDocId) {
      if (ctrl.isPlaying) ctrl.setIsPlaying(false);
      if (ctrl.htmlAudioRef.current) {
        try {
          ctrl.htmlAudioRef.current.pause();
        } catch {
          // Ignore pause error
        }
      }
      return;
    }

    // En cours de vérification de session : ne jamais exposer l'application
    if (authStatus === 'loading') return;

    // Accès strictement verrouillé tant que l'utilisateur n'est pas authentifié, actif et onboarding complété
    if (!isAccessGranted) {
      ctrl.setIsPlaying(false);
      if (ctrl.htmlAudioRef.current) {
        try {
          ctrl.htmlAudioRef.current.pause();
        } catch {
          // Ignore pause error
        }
      }
      if (ctrl.appView !== 'AUTH') ctrl.setAppView('AUTH');
      if (!pathname.startsWith('/auth')) {
        navigate('/auth', { replace: true });
      }
      return;
    }

    if (pathname.startsWith('/admin')) {
      if (!isAdmin) {
        ctrl.setAppView('PLAYER');
        navigate('/', { replace: true });
        return;
      }
      if (ctrl.appView !== 'ADMIN') ctrl.setAppView('ADMIN');
      return;
    }

    // Utilisateur authentifié et actif sur /auth -> entrée directe dans l'application
    if (pathname.startsWith('/auth')) {
      const targetView = isAdmin ? 'ADMIN' : 'PLAYER';
      if (ctrl.appView !== targetView) ctrl.setAppView(targetView);
      navigate(isAdmin ? '/admin' : '/', { replace: true });
      return;
    }

    if (ctrl.appView !== 'PLAYER') {
      ctrl.setAppView('PLAYER');
    }

    // Deep-link partageable /track/:trackId (appliqué une seule fois par URL)
    const trackMatch = pathname.match(/^\/track\/([^/]+)/);
    if (trackMatch && ctrl.catalogue.length > 0) {
      const targetId = decodeURIComponent(trackMatch[1]);
      if (lastDeepLinkRef.current !== pathname) {
        for (let aIdx = 0; aIdx < ctrl.catalogue.length; aIdx++) {
          const tIdx = ctrl.catalogue[aIdx].tracks.findIndex((t) => t.id === targetId);
          if (tIdx !== -1) {
            lastDeepLinkRef.current = pathname;
            ctrl.handleSelectAlbumIndex(aIdx, tIdx, false);
            break;
          }
        }
      }
    }

    // Deep-link partageable /album/:albumId
    const albumMatch = pathname.match(/^\/album\/([^/]+)/);
    if (albumMatch && ctrl.catalogue.length > 0) {
      const targetAlbumId = decodeURIComponent(albumMatch[1]);
      if (lastDeepLinkRef.current !== pathname) {
        const aIdx = ctrl.catalogue.findIndex((a) => a.id === targetAlbumId);
        if (aIdx !== -1) {
          lastDeepLinkRef.current = pathname;
          ctrl.handleSelectAlbumIndex(aIdx, 0, false);
        }
      }
    }
  }, [
    location.pathname,
    isAdmin,
    isAccessGranted,
    authStatus,
    ctrl.catalogue.length,
  ]);

  // Garde stricte : empêche tout accès à l'application sans session authentifiée et tout passage ADMIN sans rôle ADMIN
  const handleGuardedSetAppView: React.Dispatch<React.SetStateAction<'AUTH' | 'PLAYER' | 'ADMIN'>> = (
    next
  ) => {
    const target = typeof next === 'function' ? next(ctrl.appView) : next;
    if (!isAccessGranted && target !== 'AUTH') {
      ctrl.setAppView('AUTH');
      if (!location.pathname.startsWith('/auth')) {
        navigate('/auth', { replace: true });
      }
      return;
    }
    if (target === 'ADMIN' && !isAdmin) {
      ctrl.pushNotification(
        'Accès restreint',
        'L’espace Studio Admin requiert une session administrateur authentifiée.',
        'COMMUNITY'
      );
      ctrl.setAppView('PLAYER');
      navigate('/', { replace: true });
      return;
    }
    ctrl.setAppView(target);
    if (target === 'ADMIN' && !location.pathname.startsWith('/admin')) {
      navigate('/admin');
    } else if (target === 'AUTH' && !location.pathname.startsWith('/auth')) {
      navigate('/auth', { replace: true });
    } else if (target === 'PLAYER' && (location.pathname.startsWith('/admin') || location.pathname.startsWith('/auth'))) {
      navigate('/');
    }
  };

  // Durcissement DRM des éléments <audio> natifs (bloque cast/export externe)
  useEffect(() => {
    const els = [ctrl.htmlAudioRef.current, ctrl.uploadPreviewAudioRef.current];
    els.forEach((el) => {
      if (el && 'disableRemotePlayback' in el) {
        (el as HTMLAudioElement & { disableRemotePlayback: boolean }).disableRemotePlayback = true;
      }
    });
  }, [ctrl.htmlAudioRef, ctrl.uploadPreviewAudioRef]);

  const handleLogout = async () => {
    ctrl.setIsPlaying(false);
    if (ctrl.htmlAudioRef.current) {
      try {
        ctrl.htmlAudioRef.current.pause();
      } catch {
        // Ignore pause error
      }
    }
    claimedForUserIdRef.current = null;
    setDeviceLockStatus('IDLE');
    flushUserAppActivityNow(accessToken);
    stopLivePresenceClient({
      userId: authUser?.id,
      userEmail: authUser?.email,
      userName: authUser?.displayName,
      sessionId: clientSessionId,
    });
    sendSessionAuditDisconnect({
      accessToken,
      sessionId: clientSessionId,
      userId: authUser?.id,
      reason: 'LOGOUT',
    });
    clearResumeState();
    await purgeAllOfflineVaultTracks();
    await logout({ deviceFingerprint: getOrCreateDeviceFingerprint() });
    ctrl.setAppView('AUTH');
    navigate('/auth', { replace: true });
    ctrl.pushNotification('Déconnexion', 'Votre session DROP et le coffre hors-ligne ont été révoqués sur cet appareil.', 'COMMUNITY');
  };

  const mandatoryUpdateOverlay = (
    <MandatoryAppUpdateModal
      isOpen={liveUpdater.showUpdateModal}
      isApplying={liveUpdater.isApplyingUpdate}
      staleChunkDetected={liveUpdater.staleChunkDetected}
      changelog={liveUpdater.pendingChangelog}
      onConfirmUpdate={liveUpdater.applyNow}
    />
  );

  if (publicLegalDocId) {
    return (
      <div className="min-h-[100dvh] w-full max-w-full bg-[#080A0F] text-[#F5F2EB] overflow-y-auto">
        <FeatureErrorBoundary scopeLabel="Documents légaux DROP">
          <Suspense
            fallback={
              <ScreenLoadingFallback
                variant="LEGAL"
                label="Chargement du document légal..."
              />
            }
          >
            <LazyPublicLegalPage docId={publicLegalDocId} />
          </Suspense>
        </FeatureErrorBoundary>
        {mandatoryUpdateOverlay}
      </div>
    );
  }

  if (isBugadaPortalRoute) {
    return (
      <div className="min-h-[100dvh] w-full max-w-full bg-[#080A0F] text-[#F5F2EB] overflow-x-hidden">
        <FeatureErrorBoundary scopeLabel="Portail Exclusif BUGADA × DROP">
          <Suspense
            fallback={
              <ScreenLoadingFallback
                variant="STUDIO"
                label="Ouverture du portail exclusif BUGADA..."
              />
            }
          >
            <LazyBugadaExclusivePortalScreen />
          </Suspense>
        </FeatureErrorBoundary>
        {mandatoryUpdateOverlay}
      </div>
    );
  }

  if (partnerStudioSlug) {
    return (
      <div className="min-h-[100dvh] w-full max-w-full bg-[#080A0F] text-[#F5F2EB] overflow-x-hidden">
        <FeatureErrorBoundary scopeLabel="Espace Partenaire Artiste / Label DROP">
          <Suspense
            fallback={
              <ScreenLoadingFallback
                variant="STUDIO"
                label="Ouverture de l’espace partenaire sécurisé..."
              />
            }
          >
            <LazyPartnerStudioPortalScreen slugOverride={partnerStudioSlug} />
          </Suspense>
        </FeatureErrorBoundary>
        {mandatoryUpdateOverlay}
      </div>
    );
  }

  return (
    <div className="relative h-[100dvh] w-full max-w-full bg-[#080A0F] text-[#F5F2EB] overflow-hidden flex flex-col">
      {/* Skip-link WCAG 2.2 AA */}
      <a
        href="#app-viewport"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-[#DE1B34] focus:text-[#F5F2EB] focus:text-xs focus:font-bold"
      >
        Aller au contenu principal
      </a>

      {/* Moteurs Audio Persistants (preload="auto" + tampon RAM anti-sauts ; zéro export fichier) */}
      <audio
        ref={ctrl.htmlAudioRef}
        crossOrigin="anonymous"
        className="hidden"
        preload="auto"
        playsInline
        controlsList="nodownload noplaybackrate"
        onContextMenu={(e) => e.preventDefault()}
      >
        <track kind="captions" />
      </audio>
      <audio
        ref={ctrl.uploadPreviewAudioRef}
        crossOrigin="anonymous"
        className="hidden"
        preload="none"
        controlsList="nodownload noplaybackrate"
        onContextMenu={(e) => e.preventDefault()}
      >
        <track kind="captions" />
      </audio>

      {/* Fond Ambiant Studio léger — Section Auditeur uniquement */}
      {ctrl.appView !== 'ADMIN' && <UserCelestialStarBackground />}

      {authStatus === 'loading' ? (
        <ScreenLoadingFallback
          variant={resolveSkeletonVariantForRoute(location.pathname)}
          label="Vérification sécurisée de votre session DROP..."
        />
      ) : !isAccessGranted ? (
        <FeatureErrorBoundary scopeLabel="Portail d’Authentification">
          <Suspense
            fallback={
              <ScreenLoadingFallback
                variant="AUTH"
                label="Chargement du portail sécurisé..."
              />
            }
          >
            <LazyAuthPortalView
              authMode={ctrl.authMode}
              setAuthMode={ctrl.setAuthMode}
              authName={ctrl.authName}
              setAuthName={ctrl.setAuthName}
              authEmail={ctrl.authEmail}
              setAuthEmail={ctrl.setAuthEmail}
              setUserPlan={ctrl.setUserPlan}
              catalogue={ctrl.catalogue}
              onOnboardingCompleted={(payload) => {
                payload.favoriteArtists.forEach((artistName) => {
                  if (!ctrl.subscribedArtists?.[artistName]) {
                    ctrl.handleToggleSubscribeArtist(artistName);
                  }
                });
                ctrl.pushNotification(
                  `Bienvenue @${payload.username}`,
                  `Votre espace Drop est calibré (${payload.preferredGenres.length} genres).`,
                  'COMMUNITY'
                );
              }}
              onQuickEnter={(targetView, role) => {
                if (targetView === 'ADMIN' && role === 'ADMIN' && isAdmin) {
                  ctrl.setAppView('ADMIN');
                  navigate('/admin', { replace: true });
                } else {
                  ctrl.setAppView('PLAYER');
                  navigate('/', { replace: true });
                }
              }}
            />
          </Suspense>
        </FeatureErrorBoundary>
      ) : deviceLockStatus === 'CONFLICT' && conflictDevice ? (
        <SessionTakeoverModal
          activeDeviceLabel={conflictDevice.deviceLabel}
          activeDeviceLastSeenIso={conflictDevice.lastActiveAtIso}
          currentDeviceLabel={currentDeviceLabel}
          handoverStatus={handoverWaitStatus}
          lastSentAtMs={handoverSentAtMs}
          isRetrying={isRetryingHandover}
          errorMessage={takeoverError}
          onRetryRequest={() => void handleRetryHandoverRequest()}
          onCancelLogout={() => {
            const myFp = getOrCreateDeviceFingerprint();
            if (pendingRequestId && accessToken && authUser) {
              void fetch('/api/auth/session/handover-cancel', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${accessToken}`,
                },
                body: JSON.stringify({
                  requestId: pendingRequestId,
                  deviceFingerprint: myFp,
                }),
              }).catch(() => {});
              void broadcastLiveSync({
                type: 'SESSION_HANDOVER_CANCEL',
                payload: {
                  userId: authUser.id,
                  requestId: pendingRequestId,
                  timestamp: new Date().toISOString(),
                },
              });
            }
            void logout({
              deviceFingerprint: myFp,
              preserveOfflineVault: true,
              localOnly: true,
            }).then(() => {
              ctrl.setAppView('AUTH');
              navigate('/auth', { replace: true });
            });
          }}
        />
      ) : deviceLockStatus === 'CHECKING' ? (
        <ScreenLoadingFallback
          variant={resolveSkeletonVariantForRoute(location.pathname)}
          label="Vérification de session unique sur cet appareil..."
        />
      ) : showWelcomeBriefing && authUser ? (
        <FeatureErrorBoundary scopeLabel="Briefing de Bienvenue DROP">
          <WelcomeBriefingStage
            user={authUser}
            accessToken={accessToken}
            catalogue={ctrl.catalogue}
            onComplete={handleCompleteWelcomeBriefing}
          />
        </FeatureErrorBoundary>
      ) : (
        <>
          {ctrl.appView === 'PLAYER' && (
            <FeatureErrorBoundary scopeLabel="Lecteur Immersif DROP">
              <ImmersivePlayerScreen
                ctrl={ctrl}
                isAdmin={isAdmin}
                onGuardedSetAppView={handleGuardedSetAppView}
              />
            </FeatureErrorBoundary>
          )}

          {ctrl.appView === 'ADMIN' && isAdmin && (
            <>
              <AppTopNavigationHeader
                appView={ctrl.appView}
                setAppView={handleGuardedSetAppView}
                isPlaying={ctrl.isPlaying}
                currentTrack={ctrl.currentTrack}
                unreadNotificationsCount={ctrl.unreadNotificationsCount}
                onOpenNotifications={() => {
                  ctrl.setShowNotificationsModal(true);
                }}
                syncSnapshot={ctrl.syncSnapshot}
                isRealtimeConnected={ctrl.isRealtimeConnected}
                isAdmin={isAdmin}
                isAuthenticated={isAuthenticated}
                onLogout={handleLogout}
              />
              <FeatureErrorBoundary scopeLabel="Studio Backoffice Admin">
                <Suspense
                  fallback={
                    <ScreenLoadingFallback
                      variant="ADMIN"
                      label="Chargement du Studio Admin..."
                    />
                  }
                >
                  <LazyAdminBackofficeScreen ctrl={ctrl} />
                </Suspense>
              </FeatureErrorBoundary>
            </>
          )}
        </>
      )}

      {/* Modale de validation sur l'appareil DÉJÀ connecté (jamais d'éjection sans clic exprès ici) */}
      {isAccessGranted && deviceLockStatus === 'GRANTED' && incomingHandoverRequest && (
        <ActiveDeviceHandoverApprovalModal
          requestingDeviceLabel={incomingHandoverRequest.requestingDeviceLabel}
          requestedAtIso={incomingHandoverRequest.requestedAtIso}
          currentDeviceLabel={currentDeviceLabel}
          isSubmitting={isDecidingHandover}
          onDeny={() => void handleOwnerHandoverDecision('DENY')}
          onApprove={() => void handleOwnerHandoverDecision('APPROVE')}
        />
      )}

      {/* Indicateur temps réel hors-connexion / reconnexion (visible dès perte ou retour réseau) */}
      <NetworkStatusBanner
        offlineDownloadedCount={
          ctrl.catalogue.reduce(
            (sum, alb) => sum + alb.tracks.filter((t) => Boolean(t.downloadedOffline)).length,
            0
          )
        }
        queuedOfflinePlaysCount={ctrl.syncSnapshot.queue.length}
        effectivelyOnline={ctrl.syncSnapshot.isOnline}
        onReconnectConfirmed={() => {
          void refreshProfile();
          flushUserAppActivityNow(accessToken);
        }}
      />

      {/* Carte modale de mise à jour OBLIGATOIRE centrée avec cover Drop et animation de chargement */}
      {mandatoryUpdateOverlay}

      <NotificationSystem
        activeToast={ctrl.activeToast}
        onDismissToast={() => ctrl.setActiveToast(null)}
        showNotificationsModal={ctrl.showNotificationsModal}
        onCloseNotificationsModal={() => ctrl.setShowNotificationsModal(false)}
        notifications={ctrl.visibleNotifications}
        onMarkAllRead={ctrl.markAllNotificationsRead}
        onToggleRead={ctrl.toggleNotificationRead}
        onDeleteNotification={ctrl.deleteNotification}
        onClearReadNotifications={ctrl.clearReadNotifications}
        onClearAllNotifications={() => ctrl.setNotifications([])}
        onSelectTrackFromNotification={(tid) => ctrl.setSelectedTrackId(tid)}
        isAdminViewer={isAdmin}
        notificationPrefs={ctrl.notificationPrefs}
        onChangeNotificationPrefs={ctrl.handleChangeNotificationPrefs}
      />
    </div>
  );
}

export default App;
