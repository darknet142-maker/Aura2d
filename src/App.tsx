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
import { useLiveAppAutoUpdater } from './shared/hooks/useLiveAppAutoUpdater';
import { reportCurrentDeviceTelemetry } from './shared/services/deviceTelemetry.service';
import {
  WelcomeBriefingStage,
  type WelcomeBriefingActionIntent,
} from './features/listener/components/WelcomeBriefingStage';

const LazyAuthPortalView = lazy(() =>
  import('./features/listener/AuthPortalView').then((m) => ({ default: m.AuthPortalView }))
);

const LazyAdminBackofficeScreen = lazy(() =>
  import('./features/backoffice/AdminBackofficeScreen').then((m) => ({
    default: m.AdminBackofficeScreen,
  }))
);

function ScreenLoadingFallback({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex-1 w-full flex flex-col items-center justify-center gap-3 bg-[#080A0F] text-[#F5F2EB] font-mono"
    >
      <div className="w-8 h-8 rounded-full border-2 border-[#DE1B34] border-t-transparent animate-spin" />
      <p className="text-xs text-[#A3A9BA]">{label}</p>
    </div>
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

  const liveUpdater = useLiveAppAutoUpdater({
    isPlaying: ctrl.isPlaying,
    onSyncLiveData: () => {
      void refreshProfile();
      void ctrl.refreshAllCloudData?.();
    },
  });

  const isAdmin = authStatus === 'authenticated' && authUser?.role === 'ADMIN';
  const isAuthenticated = authStatus === 'authenticated' && Boolean(authUser);
  const isDeactivated = isAuthenticated && authUser?.accountStatus === 'DEACTIVATED';
  const needsOnboarding = isAuthenticated && authUser?.onboardingCompleted === false;
  const isAccessGranted = isAuthenticated && !needsOnboarding && !isDeactivated;
  const lastDeepLinkRef = useRef<string | null>(null);

  const [welcomeDismissedForUserId, setWelcomeDismissedForUserId] = useState<string | null>(() => {
    try {
      return window.sessionStorage.getItem('drop_welcome_briefing_seen_uid_v1');
    } catch {
      return null;
    }
  });

  const showWelcomeBriefing = Boolean(
    isAccessGranted &&
      authUser &&
      ctrl.appView === 'PLAYER' &&
      welcomeDismissedForUserId !== authUser.id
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

  // Réinitialise l'étape de bienvenue après déconnexion pour qu'elle s'affiche à la reconnexion
  useEffect(() => {
    if (authStatus === 'guest') {
      setWelcomeDismissedForUserId(null);
      try {
        window.sessionStorage.removeItem('drop_welcome_briefing_seen_uid_v1');
      } catch {
        // Ignore storage errors
      }
    }
  }, [authStatus]);

  // Met l'audio en attente pendant le Briefing de bienvenue afin que le clic d'entrée déverrouille 100% l'Autoplay Drop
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
      setWelcomeDismissedForUserId(authUser.id);
      try {
        window.sessionStorage.setItem('drop_welcome_briefing_seen_uid_v1', authUser.id);
      } catch {
        // Ignore storage errors
      }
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

  // Synchronisation descendante des entitlements vérifiés par le serveur
  useEffect(() => {
    if (authStatus === 'authenticated') {
      const serverIsPro = effectivePlanId !== 'FREE';
      ctrl.setUserPlan(serverIsPro ? 'PRO' : 'BASIC');
      if (effectivePlanId === 'PREMIUM_MENSUEL') {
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
  }, [authStatus, effectivePlanId]);

  // Synchronisation URL -> Vue active + Garde d'authentification stricte (zéro accès sans connexion)
  useEffect(() => {
    const pathname = location.pathname;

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
    await purgeAllOfflineVaultTracks();
    await logout();
    ctrl.setAppView('AUTH');
    navigate('/auth', { replace: true });
    ctrl.pushNotification('Déconnexion', 'Votre session DROP et le coffre hors-ligne ont été révoqués sur cet appareil.', 'COMMUNITY');
  };

  return (
    <div className="relative h-[100dvh] w-full max-w-full bg-[#080A0F] text-[#F5F2EB] overflow-hidden flex flex-col">
      {/* Skip-link WCAG 2.2 AA */}
      <a
        href="#app-viewport"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-[#DE1B34] focus:text-[#F5F2EB] focus:text-xs focus:font-bold"
      >
        Aller au contenu principal
      </a>

      {/* Moteurs Audio Persistants (JAMAIS démontés pendant la navigation ; zéro export fichier) */}
      <audio
        ref={ctrl.htmlAudioRef}
        crossOrigin="anonymous"
        className="hidden"
        preload="metadata"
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
        <ScreenLoadingFallback label="Vérification sécurisée de votre session DROP..." />
      ) : !isAccessGranted ? (
        <FeatureErrorBoundary scopeLabel="Portail d’Authentification">
          <Suspense fallback={<ScreenLoadingFallback label="Chargement du portail sécurisé..." />}>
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
                  `Votre studio DROP est calibré (${payload.preferredGenres.length} genres).`,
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
                  ctrl.markAllNotificationsRead();
                }}
                syncSnapshot={ctrl.syncSnapshot}
                isRealtimeConnected={ctrl.isRealtimeConnected}
                isAdmin={isAdmin}
                isAuthenticated={isAuthenticated}
                onLogout={handleLogout}
              />
              <FeatureErrorBoundary scopeLabel="Studio Backoffice Admin">
                <Suspense fallback={<ScreenLoadingFallback label="Chargement du Studio Admin..." />}>
                  <LazyAdminBackofficeScreen ctrl={ctrl} />
                </Suspense>
              </FeatureErrorBoundary>
            </>
          )}
        </>
      )}

      {/* Indicateur discret lorsqu'une mise à jour est prête pendant une lecture active */}
      {liveUpdater.pendingBuildId && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-3 left-1/2 -translate-x-1/2 z-[150] px-3.5 py-2 rounded-full bg-[#0D1017]/95 border border-amber-400/45 shadow-2xl backdrop-blur-xl flex items-center gap-2.5 text-xs text-[#F5F2EB]"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
          <span className="font-semibold">
            {liveUpdater.isApplyingUpdate
              ? 'Application de la mise à jour en direct...'
              : 'Nouvelle version DROP prête (application auto dès la pause)'}
          </span>
          {!liveUpdater.isApplyingUpdate && (
            <button
              type="button"
              onClick={liveUpdater.applyNow}
              className="px-2.5 py-1 rounded-full bg-amber-400 hover:bg-amber-300 text-[#080A0F] font-extrabold text-[11px] cursor-pointer"
            >
              Appliquer
            </button>
          )}
        </div>
      )}

      <NotificationSystem
        activeToast={ctrl.activeToast}
        onDismissToast={() => ctrl.setActiveToast(null)}
        showNotificationsModal={ctrl.showNotificationsModal}
        onCloseNotificationsModal={() => ctrl.setShowNotificationsModal(false)}
        notifications={ctrl.visibleNotifications}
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
