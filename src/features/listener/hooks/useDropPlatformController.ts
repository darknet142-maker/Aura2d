import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { globalAudioCoordinator } from '../../../services/globalAudioCoordinator';
import { earnDropPoints } from '../../../shared/services/dropPointsClient.service';
import {
  streamTracker,
  SyncStatusSnapshot,
  OfflineStreamEvent,
  GabonSubscriptionPass,
  GabonNetworkOperator,
} from '../../../services/offlineStreamTracker';
import {
  ArtworkType,
} from '../../../components/CoverArtwork';
import { LyricLine } from '../../../components/Immersive3DPlayer';
import {
  StudioEntityRole,
} from '../../../components/ReusableAnalyticsSheets';
import {
  CommunityRecommendationItem,
  FeaturingSplitMode,
  CreditHandshakeRecord,
  GABON_PASS_SPECS,
  evaluateEcgStreamValidation,
  computeAllDecoupledStudioRankings,
  computeDropAwardsCategories,
  computeTrackExplosionScore,
  getTrackCertification,
  getAlbumCertification,
} from '../../../utils/rankingEngine';
import {
  getAllTracks,
  uploadLocalTrack,
  addYoutubeTrack,
  deleteTrack as deleteSupabaseTrack,
  syncStudioEntities,
  syncUserLibraryStateToCloud,
  getUserLibraryStateFromCloud,
  loadUserLibraryStateFromStorage,
  saveFullCatalogueSnapshot,
  loadFullCatalogueSnapshot,
  sanitizeRealCatalogue,
  REAL_CATALOGUE_SEED,
  isMockTrack,
  isMockAlbum,
  purgeLegacyMockLocalStorage,
  fileToPersistentDataUrl,
  uploadCoverFile,
  updateTrackMetadataInStorage,
  verifySupabaseHealth,
  isSupabaseConfigured,
  SUPABASE_SQL_SETUP_SCRIPT,
  AdBannerSlide,
  AdBannerSettings,
  AdBannerPlacement,
  AdBannerRedirectType,
  loadAdBannersFromStorage,
  getAdBannersFromCloud,
  loadAdBannerSettingsFromStorage,
  getAdBannerSettingsFromCloud,
  getStudioEntitiesFromCloud,
  getUserPlaylistsFromCloud,
  syncAdBannersToCloud,
  saveAudioBlobToIndexedDb,
  getPersistentAudioBlobUrl,
  computeDeterministicWaveformPeaks,
  generateDropContentId,
  compareWaveformsConcordance,
  WaveformConcordanceResult,
  loadAwardsCeremonyEnabledFromStorage,
  saveAwardsCeremonyEnabledToStorage,
  SupabaseTrackRow,
  deleteStudioEntityFromCloud,
  loadAdminGlobalConfigFromStorage,
  getAdminGlobalConfigFromCloud,
  syncAdminGlobalConfigToCloud,
} from '../../../services/musicService';
import {
  subscribeToLiveSync,
  broadcastLiveSync,
} from '../../../services/realtimeSync';
import { buildRoyaltyLedger } from '../../../features/royalties/royaltyLedger';
import {
  useRoyaltyLedgerState,
  type StatsBaseline,
} from '../../../features/royalties/royaltyLedgerStore';
import {
  getSponsorCampaigns,
  hasUserCompletedCampaign,
  validateAndRewardMission,
} from '../../tokens';
import {
  fetchServerCatalogue,
  syncCatalogueToServer,
} from '../../../services/cloud/serverCatalogueSync.service';
import { subscribeToRemoteLiveEvents } from '../../../services/remoteServerSync';

// --- Architecture Modulaire par Domaine Métier (Feature-Based Architecture) ---
import type {
  AppNotification,
  EntityDatabase,
  Track,
  AlbumNode,
  UserTrackStat,
  AppUser,
} from '../../../shared/types/domain.types';
export type {
  AppNotification,
  EntityDatabase,
  Track,
  AlbumNode,
  UserTrackStat,
  AppUser,
};
import { DEFAULT_CATEGORIES } from '../../../shared/constants/categories';
import {
  loadUsersFromStorage,
  saveUsersToStorage,
  loadCurrentUserFromStorage,
  saveCurrentUserToStorage,
} from '../../../services/cloud/serverUsersSync.service';
import { useAdminDrmSandbox } from '../../backoffice/hooks/useAdminDrmSandbox';
import { useAdminAnalytics } from '../../backoffice/hooks/useAdminAnalytics';
import { useAdminUploadController } from '../../backoffice/hooks/useAdminUploadController';
import type { AdminMainTabId } from '../../backoffice/backoffice.types';
import {
  DSP_BANDS_SPEC,
  createSpatialDspGraph,
  loadSavedPlaybackPrefs,
  useStudioAudioDspEngine,
} from '../../audio-dsp';
import {
  classifyNotificationAudience,
  filterNotificationsForViewer,
  loadNotificationPrefs,
  saveNotificationPrefs,
  shouldDisplayNotificationToast,
  type NotificationPrefs,
} from '../../notifications/notificationGovernance';
import type { QrDownloadTicket } from '../../downloads';
import {
  AUDIO_QUALITY_SYNC_EVENT,
  DROP_AUDIO_QUALITY_MAP,
  enforceAudioQualityForPlan,
  loadAudioQualityPrefs,
  resolveTrackAudioUrlForQuality,
  type DropAudioQualityTier,
} from '../../../shared/constants/audioQuality.config';
import {
  listOfflineVaultSummaries,
  openDecryptedOfflineTrackUrl,
  removeOfflineTrackFromVault,
} from '../../downloads/services/offlineAudioVault.service';
import { usePlaybackClockStore } from '../../player/stores/usePlaybackStores';
import { useAuthStore } from '../../auth/stores/useAuthStore';
import { getOrCreateDeviceFingerprint } from '../../../shared/services/deviceTelemetry.service';
import {
  DROP_SAVE_RESUME_EVENT,
  loadResumeState,
  patchResumeState,
} from '../../../shared/services/resumeState.service';
import {
  clearRamAudioBuffers,
  detectSpuriousForwardJump,
  getCachedRamBlobUrl,
  getInFlightRamPrefetch,
  prefetchTrackToRamBuffer,
} from '../../../shared/services/resilientAudioBuffer.service';

function resolveComparableMediaUrl(rawUrl: string): string {
  try {
    return new URL(rawUrl, window.location.origin).href;
  } catch {
    return rawUrl;
  }
}

function inferArtworkMimeType(url: string): string {
  const lower = url.toLowerCase();
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.png')) return 'image/png';
  return 'image/jpeg';
}

export function useDropPlatformController() {
  const authStatus = useAuthStore((s) => s.status);
  const authUser = useAuthStore((s) => s.user);
  const authAccessToken = useAuthStore((s) => s.accessToken);
  const authEffectivePlanId = useAuthStore((s) => s.effectivePlanId);
  const isAuthAccessGranted =
    authStatus === 'authenticated' &&
    Boolean(authUser) &&
    authUser?.onboardingCompleted === true &&
    authUser?.accountStatus !== 'DEACTIVATED';

  // --- Navigation & Auth State (AUTH par défaut : zéro accès avant authentification) ---
  const [appView, setAppView] = useState<'AUTH' | 'PLAYER' | 'ADMIN'>('AUTH');
  const [catalogue, setCatalogue] = useState<AlbumNode[]>(() => {
    purgeLegacyMockLocalStorage();
    const rawCat = loadFullCatalogueSnapshot<AlbumNode[]>();
    const cleanCat = rawCat && rawCat.length > 0 ? sanitizeRealCatalogue(rawCat) : [];
    const baseCat = cleanCat.length > 0 ? cleanCat : REAL_CATALOGUE_SEED;
    return baseCat.map((alb) => ({
      ...alb,
      tracks: (alb.tracks || []).map((t) => {
        const peaks =
          t.waveformPeaks && t.waveformPeaks.length >= 32
            ? t.waveformPeaks
            : computeDeterministicWaveformPeaks(`${t.id}-${t.title}-${t.artist}`);
        const cid =
          t.dropContentId || generateDropContentId(peaks, t.duration, t.id);
        return {
          ...t,
          waveformPeaks: peaks,
          dropContentId: cid,
        };
      }),
    }));
  });
  const [categories, setCategories] = useState<string[]>(() => {
    const savedCfg = loadAdminGlobalConfigFromStorage();
    if (savedCfg?.categories && Array.isArray(savedCfg.categories) && savedCfg.categories.length > 0) {
      return Array.from(new Set([...DEFAULT_CATEGORIES, ...savedCfg.categories]));
    }
    return DEFAULT_CATEGORIES;
  });
  const [enableAwardsCeremony, setEnableAwardsCeremony] = useState<boolean>(() => {
    const savedCfg = loadAdminGlobalConfigFromStorage();
    if (typeof savedCfg?.enableAwardsCeremony === 'boolean') {
      return savedCfg.enableAwardsCeremony;
    }
    return loadAwardsCeremonyEnabledFromStorage();
  });
  useEffect(() => {
    saveAwardsCeremonyEnabledToStorage(enableAwardsCeremony);
  }, [enableAwardsCeremony]);
  const [users, setUsers] = useState<AppUser[]>(() => loadUsersFromStorage());
  const [currentUser, setCurrentUser] = useState<AppUser>(() => loadCurrentUserFromStorage());

  useEffect(() => {
    saveUsersToStorage(users);
  }, [users]);

  useEffect(() => {
    saveCurrentUserToStorage(currentUser);
  }, [currentUser]);

  // Synchronise currentUser avec la vraie session authentifiée (UUID Supabase réel, email réel, ADMIN = PRO par défaut)
  useEffect(() => {
    if (authStatus !== 'authenticated' || !authUser) return;
    const isAdminOrPro = authUser.role === 'ADMIN' || authEffectivePlanId !== 'FREE';
    setCurrentUser((prev) => {
      const sameId = prev.id === authUser.id;
      return {
        ...prev,
        id: authUser.id,
        name: authUser.displayName || prev.name,
        email: authUser.email,
        role: authUser.role === 'ADMIN' ? 'ADMIN' : 'USER',
        plan: isAdminOrPro ? 'PRO' : 'FREE',
        activeSubscriptionPass: isAdminOrPro,
        avatar: authUser.avatarUrl || prev.avatar || '',
        trackStats: sameId ? prev.trackStats : {},
      };
    });
  }, [
    authStatus,
    authUser?.id,
    authUser?.displayName,
    authUser?.email,
    authUser?.role,
    authUser?.avatarUrl,
    authEffectivePlanId,
  ]);

  // Hydrate l'annuaire Admin avec les VRAIS comptes Supabase (/api/admin/users) afin que les appareils réels matchent 100%
  useEffect(() => {
    if (authStatus !== 'authenticated' || authUser?.role !== 'ADMIN' || !authAccessToken) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/admin/users', {
          headers: { Authorization: `Bearer ${authAccessToken}` },
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          users?: {
            id: string;
            email: string;
            displayName: string;
            role: 'LISTENER' | 'ARTIST' | 'ADMIN';
            plan?: 'PRO' | 'BASIC';
            createdAtIso?: string;
          }[];
        };
        if (!Array.isArray(data.users) || data.users.length === 0 || cancelled) return;
        setUsers((prev) => {
          const prevById = new Map(prev.map((u) => [u.id, u]));
          const realList: AppUser[] = data.users!.map((su, idx) => {
            const existing = prevById.get(su.id);
            const isAdminAccount = su.role === 'ADMIN';
            const isProAccountUser = isAdminAccount || su.plan === 'PRO' || existing?.plan === 'PRO';
            return {
              id: su.id,
              name: su.displayName || su.email || `Membre ${idx + 1}`,
              email: su.email,
              role: isAdminAccount ? 'ADMIN' : 'USER',
              plan: isProAccountUser ? 'PRO' : 'FREE',
              activeSubscriptionPass: isProAccountUser,
              avatar: existing?.avatar || '',
              joinedAt: su.createdAtIso
                ? new Date(su.createdAtIso).toLocaleDateString('fr-FR')
                : existing?.joinedAt || 'Récent',
              totalLikes: existing?.totalLikes || 0,
              totalListenSeconds: existing?.totalListenSeconds || 0,
              totalValidatedPlays: existing?.totalValidatedPlays || 0,
              totalLoops: existing?.totalLoops || 0,
              trackStats: existing?.trackStats || {},
            };
          });
          return realList;
        });
      } catch {
        // Fallback hors-ligne silencieux
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authStatus, authUser?.role, authAccessToken]);

  // Sauvegarde automatique et immédiate de tout le catalogue
  useEffect(() => {
    saveFullCatalogueSnapshot(catalogue);
  }, [catalogue]);

  // --- Gabon Mobile Money Pass & Anti-Fraud Shield State ---
  const [subscriptionPass, setSubscriptionPass] = useState<GabonSubscriptionPass>(
    'FREEMIUM_PUB'
  );
  const [networkOperator, setNetworkOperator] =
    useState<GabonNetworkOperator>('AIRTEL_GABON');
  const [lastEcgValidationMsg, setLastEcgValidationMsg] = useState<string>(
    'Bouclier ECG actif • Seuil 30s • Anti-Mute 0% • Validation Serveur HMAC'
  );
  const dailyUserTrackPlaysRef = useRef<Record<string, number>>({});
  const pendingSeekSecRef = useRef<number | null>(null);
  const activeOfflineRevokeRef = useRef<(() => void) | null>(null);
  const deepLinkAppliedRef = useRef<boolean>(false);
  const autoplayLaunchedRef = useRef<boolean>(false);
  const autoplayPendingGestureRef = useRef<boolean>(false);
  const mutedPrevVolumeRef = useRef<number>(85);

  // --- Offline-First Stream Tracker Snapshot + Détection à la seconde hors-ligne ---
  const [syncSnapshot, setSyncSnapshot] = useState<SyncStatusSnapshot>(() =>
    streamTracker.getSnapshot()
  );
  const prevOnlineStateRef = useRef<boolean>(streamTracker.isEffectivelyOnline());
  const prevSyncedTotalRef = useRef<number>(streamTracker.getSnapshot().totalSyncedCount);

  useEffect(() => {
    return streamTracker.subscribe((snap) => {
      setSyncSnapshot(snap);
      if (prevOnlineStateRef.current && !snap.isOnline) {
        prevOnlineStateRef.current = false;
        setLastEcgValidationMsg(
          'Mode hors-ligne détecté — Comptage local actif (synchronisation et validation dès le retour réseau)'
        );
      } else if (!prevOnlineStateRef.current && snap.isOnline) {
        prevOnlineStateRef.current = true;
      }
      if (snap.totalSyncedCount > prevSyncedTotalRef.current) {
        const delta = snap.totalSyncedCount - prevSyncedTotalRef.current;
        prevSyncedTotalRef.current = snap.totalSyncedCount;
        setLastEcgValidationMsg(
          `${delta} écoute${delta > 1 ? 's' : ''} hors-ligne vérifiée${delta > 1 ? 's' : ''} et comptabilisée${delta > 1 ? 's' : ''} pour les artistes !`
        );
      }
    });
  }, []);

  // --- Reprise exacte après actualisation (F5 / mise à jour) : piste, seconde, mode Drop/Entier ---
  const initialResumeRef = useRef<ReturnType<typeof loadResumeState> | null>(null);
  if (initialResumeRef.current === null) {
    initialResumeRef.current = loadResumeState();
  }
  const resumeAppliedRef = useRef<boolean>(false);

  const resolveResumeCoordinates = (
    cat: AlbumNode[],
    snap: ReturnType<typeof loadResumeState>
  ): { albumIndex: number; trackIndex: number; matched: boolean } => {
    if (!snap || cat.length === 0) return { albumIndex: 0, trackIndex: 0, matched: false };
    if (snap.trackId) {
      for (let aIdx = 0; aIdx < cat.length; aIdx++) {
        const tIdx = (cat[aIdx].tracks || []).findIndex((t) => t.id === snap.trackId);
        if (tIdx !== -1) return { albumIndex: aIdx, trackIndex: tIdx, matched: true };
      }
    }
    if (snap.albumId) {
      const aIdx = cat.findIndex((a) => a.id === snap.albumId);
      if (aIdx !== -1) return { albumIndex: aIdx, trackIndex: 0, matched: true };
    }
    return { albumIndex: 0, trackIndex: 0, matched: false };
  };

  const initialCoords = resolveResumeCoordinates(catalogue, initialResumeRef.current);
  if (initialCoords.matched) {
    resumeAppliedRef.current = true;
  }

  // --- Player 2D Coordinates ---
  const [albumIdx, setAlbumIdx] = useState<number>(initialCoords.albumIndex);
  const [trackIdx, setTrackIdx] = useState<number>(initialCoords.trackIndex);

  // --- Playback & 5-Band Web Audio Equalizer State ---
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isDropMode, setIsDropMode] = useState<boolean>(() => {
    if (typeof initialResumeRef.current?.isDropMode === 'boolean') {
      return initialResumeRef.current.isDropMode;
    }
    return loadSavedPlaybackPrefs().defaultStartMode !== 'FULL_NONSTOP';
  });
  const [currentTime, setCurrentTime] = useState<number>(() => {
    const targetTrack =
      catalogue[initialCoords.albumIndex]?.tracks?.[initialCoords.trackIndex] ??
      catalogue[0]?.tracks?.[0];
    const savedSec = initialResumeRef.current?.currentTimeSec;
    if (
      initialCoords.matched &&
      typeof savedSec === 'number' &&
      Number.isFinite(savedSec) &&
      savedSec >= 0
    ) {
      const maxDur = Math.max(1, (targetTrack?.duration || 180) - 1);
      return Math.min(maxDur, savedSec);
    }
    const startOnDrop = loadSavedPlaybackPrefs().defaultStartMode !== 'FULL_NONSTOP';
    return startOnDrop ? targetTrack?.dropStart || 0 : 0;
  });

  // Si le catalogue serveur arrive après le montage initial, restaurer la piste sauvegardée dès sa disponibilité
  useEffect(() => {
    if (resumeAppliedRef.current || !initialResumeRef.current?.trackId || catalogue.length === 0) {
      return;
    }
    const coords = resolveResumeCoordinates(catalogue, initialResumeRef.current);
    if (coords.matched) {
      resumeAppliedRef.current = true;
      const track = catalogue[coords.albumIndex]?.tracks?.[coords.trackIndex];
      setAlbumIdx(coords.albumIndex);
      setTrackIdx(coords.trackIndex);
      if (typeof initialResumeRef.current.isDropMode === 'boolean') {
        setIsDropMode(initialResumeRef.current.isDropMode);
      }
      if (
        typeof initialResumeRef.current.currentTimeSec === 'number' &&
        Number.isFinite(initialResumeRef.current.currentTimeSec) &&
        track
      ) {
        const clamped = Math.max(
          0,
          Math.min(Math.max(1, track.duration - 1), initialResumeRef.current.currentTimeSec)
        );
        setCurrentTime(clamped);
        pendingSeekSecRef.current = clamped;
      }
    }
  }, [catalogue]);

  // Hydratation de l'état `downloadedOffline` depuis le coffre chiffré IndexedDB DRP2 après actualisation (F5)
  useEffect(() => {
    if (!isAuthAccessGranted || catalogue.length === 0) return;
    let cancelled = false;
    void listOfflineVaultSummaries().then((summaries) => {
      if (cancelled) return;
      const validIds = new Set(
        summaries.filter((s) => !s.isExpired).map((s) => s.trackId)
      );
      if (validIds.size === 0) return;
      setCatalogue((prev) => {
        let changed = false;
        const next = prev.map((alb) => ({
          ...alb,
          tracks: alb.tracks.map((t) => {
            if (validIds.has(t.id) && !t.downloadedOffline) {
              changed = true;
              return { ...t, downloadedOffline: true };
            }
            return t;
          }),
        }));
        return changed ? next : prev;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [isAuthAccessGranted, catalogue.length]);

  // Redirection directe unique vers une chanson via ?track=<id> (ne ré-écrase plus la vue après mutation catalogue)
  useEffect(() => {
    if (deepLinkAppliedRef.current || catalogue.length === 0) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const targetTrackId = params.get('track');
      if (!targetTrackId) {
        deepLinkAppliedRef.current = true;
        return;
      }
      for (let aIdx = 0; aIdx < catalogue.length; aIdx++) {
        const tIdx = catalogue[aIdx].tracks.findIndex(
          (t) =>
            t.id === targetTrackId ||
            t.title.toLowerCase() === targetTrackId.toLowerCase()
        );
        if (tIdx !== -1) {
          deepLinkAppliedRef.current = true;
          setAlbumIdx(aIdx);
          setTrackIdx(tIdx);
          setCurrentTime(catalogue[aIdx].tracks[tIdx].dropStart || 0);
          if (isAuthAccessGranted) {
            setAppView('PLAYER');
          }
          break;
        }
      }
    } catch {
      deepLinkAppliedRef.current = true;
    }
  }, [catalogue]);
  const [likedTrackIds, setLikedTrackIds] = useState<Record<string, boolean>>(
    () => loadUserLibraryStateFromStorage()?.liked_track_ids || {}
  );
  const [recommendedTrackIds, setRecommendedTrackIds] = useState<
    Record<string, boolean>
  >(
    () => loadUserLibraryStateFromStorage()?.recommended_track_ids || {}
  );
  const [subscribedArtists, setSubscribedArtists] = useState<
    Record<string, boolean>
  >(
    () => loadUserLibraryStateFromStorage()?.subscribed_artists || {}
  );

  // Hydratation multi-appareils des likes, recommandations & abonnements depuis Supabase au login
  useEffect(() => {
    if (!isAuthAccessGranted || !authUser?.id) return;
    let cancelled = false;
    void getUserLibraryStateFromCloud(authUser.id).then((cloudLib) => {
      if (cancelled || !cloudLib) return;
      setLikedTrackIds((prev) => ({ ...prev, ...cloudLib.liked_track_ids }));
      setRecommendedTrackIds((prev) => ({ ...prev, ...cloudLib.recommended_track_ids }));
      setSubscribedArtists((prev) => ({ ...prev, ...cloudLib.subscribed_artists }));
    });
    return () => {
      cancelled = true;
    };
  }, [isAuthAccessGranted, authUser?.id]);
  const [artistSubscribers, setArtistSubscribers] = useState<Record<string, number>>(() => {
    try {
      const saved = window.localStorage.getItem('drop_artist_subscribers_v2');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return {};
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem('drop_artist_subscribers_v2', JSON.stringify(artistSubscribers));
      } catch {
        // ignore
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [artistSubscribers]);

  const [communityRecommendations, setCommunityRecommendations] = useState<
    CommunityRecommendationItem[]
  >(() => {
    try {
      if (window.localStorage.getItem('drop_fil_purge_2026_12_12_v1') !== '1') {
        window.localStorage.removeItem('drop_community_recs_v1');
        return [];
      }
      const saved = window.localStorage.getItem('drop_community_recs_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem('drop_community_recs_v1', JSON.stringify(communityRecommendations));
      } catch {
        // ignore
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [communityRecommendations]);

  const [isShuffle, setIsShuffle] = useState<boolean>(false);
  const [repeatMode, setRepeatMode] = useState<number>(0); // 0: Off, 1: All, 2: One
  const isRepeatOne = repeatMode === 2;
  const isRepeatAll = repeatMode === 1;
  const [masterVolume, setMasterVolume] = useState<number>(85);
  const [userPlan, setUserPlan] = useState<'BASIC' | 'PRO'>('BASIC');

  // --- Silent Real Play & Retention Session Tracking ---
  const manualSessionRef = useRef<{
    trackId: string;
    active: boolean;
    listenedSeconds: number;
    playCountedAtOneSec: boolean;
    ecgValidatedAt30Sec: boolean;
    sessionPointsEarned: number;
  }>({
    trackId: catalogue[0]?.tracks?.[0]?.id || '',
    active: false,
    listenedSeconds: 0,
    playCountedAtOneSec: false,
    ecgValidatedAt30Sec: false,
    sessionPointsEarned: 0,
  });

  // --- Auth Form State ---
  const [authMode, setAuthMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [authName, setAuthName] = useState<string>('');
  const [authEmail, setAuthEmail] = useState<string>('');

  // --- Admin Navigation & Sub-tabs ---
  const [adminMainTab, setAdminMainTab] = useState<AdminMainTabId>('CATALOGUE');
  const [catalogueSubTab, setCatalogueSubTab] = useState<
    'REPERTOIRE' | 'ALGO' | 'MUSIC_INTEL' | 'RULES'
  >('REPERTOIRE');
  const {
    state: royaltyLedgerState,
    updateSettings: updateRoyaltySettings,
    resetSettings: resetRoyaltySettings,
    setTaxStatus: setHolderTaxStatus,
    closePeriod: closeRoyaltyPeriod,
    hydrateFromCloudSettings: hydrateRoyaltyFromCloud,
  } = useRoyaltyLedgerState();
  const [lastAdminSavedAt, setLastAdminSavedAt] = useState<string | null>(null);
  const [isSavingAdmin, setIsSavingAdmin] = useState<boolean>(false);

  // --- Bannières Publicitaires Slideshow (Haut & Bas de Central) ---
  const [adBanners, setAdBanners] = useState<AdBannerSlide[]>(() =>
    loadAdBannersFromStorage()
  );
  const [adBannerSettings, setAdBannerSettings] = useState<AdBannerSettings>(
    () => loadAdBannerSettingsFromStorage()
  );
  const [supabaseHealthMsg, setSupabaseHealthMsg] = useState<string>('');
  const [isQrDownloadModalOpen, setIsQrDownloadModalOpen] = useState(false);
  const [isSubscriptionCheckoutOpen, setIsSubscriptionCheckoutOpen] = useState(false);
  const isRemoteSyncInProgressRef = useRef<boolean>(false);

  useEffect(() => {
    if (isRemoteSyncInProgressRef.current) return;
    syncAdBannersToCloud(adBanners, adBannerSettings).catch(() => { });
  }, [adBanners, adBannerSettings]);

  useEffect(() => {
    verifySupabaseHealth()
      .then((res) => setSupabaseHealthMsg(res.message))
      .catch(() => { });
  }, []);

  // --- Persistent Entity Database (Artistes, Labels, Beatmakers, Ingés Son, Auteurs) ---
  const [entityDb, setEntityDb] = useState<EntityDatabase>(() => {
    const initialTracks = (loadFullCatalogueSnapshot<AlbumNode[]>() || []).flatMap((a) => a.tracks || []);
    const defaultArtists = Array.from(
      new Set(
        initialTracks
          .flatMap((t) => [t.artist, ...(t.featuringArtists || [])])
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    const defaultLabels = Array.from(
      new Set(initialTracks.map((t) => t.labelName.trim()).filter(Boolean))
    );
    const defaultBeatmakers = Array.from(
      new Set(initialTracks.map((t) => t.beatmakerName.trim()).filter(Boolean))
    );
    const defaultEngineers = Array.from(
      new Set(
        initialTracks
          .flatMap((t) => [
            t.soundEngineerName,
            t.recordingEngineerName || '',
            t.mixingEngineerName || '',
            t.masteringEngineerName || '',
          ])
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    const defaultLyricists = Array.from(
      new Set(initialTracks.map((t) => t.lyricistName.trim()).filter(Boolean))
    );

    try {
      const saved = window.localStorage.getItem('drop_entity_db_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<EntityDatabase>;
        return {
          artists: Array.from(new Set([...defaultArtists, ...(parsed.artists || [])])),
          labels: Array.from(new Set([...defaultLabels, ...(parsed.labels || [])])),
          beatmakers: Array.from(new Set([...defaultBeatmakers, ...(parsed.beatmakers || [])])),
          engineers: Array.from(new Set([...defaultEngineers, ...(parsed.engineers || [])])),
          lyricists: Array.from(new Set([...defaultLyricists, ...(parsed.lyricists || [])])),
        };
      }
    } catch {
      // Ignore storage parse error
    }
    return {
      artists: defaultArtists,
      labels: defaultLabels,
      beatmakers: defaultBeatmakers,
      engineers: defaultEngineers,
      lyricists: defaultLyricists,
    };
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem('drop_entity_db_v1', JSON.stringify(entityDb));
      } catch {
        // Ignore storage quota error
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [entityDb]);

  const [inlineNewEntityField, setInlineNewEntityField] = useState<string | null>(null);
  const [inlineNewEntityValue, setInlineNewEntityValue] = useState<string>('');

  // --- Real-Time Notifications Center State (100% réel, zéro notification factice/gadget) ---
  const [notifications, setNotifications] = useState<AppNotification[]>(() => {
    try {
      const saved = window.localStorage.getItem('drop_notifications_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed as AppNotification[];
      }
    } catch {
      // Ignore
    }
    return [];
  });
  const [showNotificationsModal, setShowNotificationsModal] = useState<boolean>(false);
  const [activeToast, setActiveToast] = useState<AppNotification | null>(null);
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPrefs>(() =>
    loadNotificationPrefs()
  );
  const appViewRef = useRef(appView);
  appViewRef.current = appView;
  const notificationPrefsRef = useRef(notificationPrefs);
  notificationPrefsRef.current = notificationPrefs;
  const lastToastAtMsRef = useRef<number>(0);
  const recentNotifSigRef = useRef<Map<string, number>>(new Map());
  const isAdminViewer = appView === 'ADMIN';

  const handleChangeNotificationPrefs = useCallback((next: NotificationPrefs) => {
    setNotificationPrefs(next);
    saveNotificationPrefs(next);
    if (next.dndMutePopups) setActiveToast(null);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem('drop_notifications_v2', JSON.stringify(notifications));
      } catch {
        // Ignore
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [notifications]);

  const pushNotification = useCallback(
    (
      title: string,
      message: string,
      type: AppNotification['type'] = 'PUBLISH',
      trackId?: string,
      explicitAudience?: AppNotification['audience'],
      actionMeta?: { actionRoute?: AppNotification['actionRoute']; actionLabel?: string }
    ) => {
      const now = Date.now();
      const sig = `${type}|${title.trim()}|${message.trim()}`;
      const prevTs = recentNotifSigRef.current.get(sig) || 0;
      if (now - prevTs < 12000) return;
      recentNotifSigRef.current.set(sig, now);

      const audience = classifyNotificationAudience(title, message, type, explicitAudience);
      const newNotif: AppNotification = {
        id: `notif-${now}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        message,
        type,
        audience,
        createdAt: new Date().toLocaleTimeString('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        timestampIso: new Date().toISOString(),
        read: false,
        trackId,
        actionRoute: actionMeta?.actionRoute,
        actionLabel: actionMeta?.actionLabel,
      };
      setNotifications((prev) => [newNotif, ...prev.slice(0, 79)]);

      if (
        shouldDisplayNotificationToast({
          notif: newNotif,
          isAdminViewer: appViewRef.current === 'ADMIN',
          prefs: notificationPrefsRef.current,
          lastToastAtMs: lastToastAtMsRef.current,
        })
      ) {
        lastToastAtMsRef.current = now;
        setActiveToast(newNotif);
      }
    },
    []
  );

  useEffect(() => {
    if (!activeToast) return;
    const t = window.setTimeout(() => setActiveToast(null), 4200);
    return () => window.clearTimeout(t);
  }, [activeToast]);

  const visibleNotifications = useMemo(
    () => filterNotificationsForViewer(notifications, isAdminViewer, notificationPrefs),
    [notifications, isAdminViewer, notificationPrefs]
  );

  const unreadNotificationsCount = useMemo(
    () => visibleNotifications.filter((n) => !n.read).length,
    [visibleNotifications]
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const toggleNotificationRead = useCallback((id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: !n.read } : n))
    );
  }, []);

  const deleteNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const clearReadNotifications = useCallback(() => {
    setNotifications((prev) => prev.filter((n) => !n.read));
  }, []);

  const handleRegisterEntityInDb = useCallback(
    (role: keyof EntityDatabase, rawName: string, silent = false) => {
      const names = rawName
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (names.length === 0) return;

      setEntityDb((prev) => {
        const existing = prev[role] || [];
        const existingLower = new Set(existing.map((e) => e.toLowerCase()));
        const added: string[] = [];
        for (const n of names) {
          if (!existingLower.has(n.toLowerCase())) {
            existingLower.add(n.toLowerCase());
            added.push(n);
          }
        }
        if (added.length === 0) return prev;
        return {
          ...prev,
          [role]: [...added, ...existing],
        };
      });

      if (!silent) {
        const roleLabels: Record<keyof EntityDatabase, string> = {
          artists: 'Artiste',
          labels: 'Label',
          beatmakers: 'Beatmaker',
          engineers: 'Ingénieur du son',
          lyricists: 'Auteur / Parolier',
        };
        pushNotification(
          `${roleLabels[role]} enregistré dans la base`,
          `« ${names.join(', ')} » est désormais disponible dans les listes déroulantes.`,
          'DATABASE'
        );
      }
    },
    [pushNotification]
  );

  const handleDeleteEntityFromDb = useCallback((role: keyof EntityDatabase, nameToRemove: string) => {
    setEntityDb((prev) => ({
      ...prev,
      [role]: prev[role].filter((item) => item !== nameToRemove),
    }));
    deleteStudioEntityFromCloud(role, nameToRemove).catch(() => { });
  }, []);

  // Synchronisation du Répertoire des Métiers avec Supabase UNIQUEMENT depuis une session Admin active
  useEffect(() => {
    if (isRemoteSyncInProgressRef.current || appViewRef.current !== 'ADMIN') return;
    syncStudioEntities(entityDb).catch(() => { });
  }, [entityDb]);

  // État pour l'affichage / copie en 1 clic du Script SQL Supabase dans l'Admin
  const [sqlCopiedBanner, setSqlCopiedBanner] = useState<boolean>(false);
  const [showSqlEditorModal, setShowSqlEditorModal] = useState<boolean>(false);

  // --- Refs (Web Audio -14.0 LUFS Uniform Loudness & Parametric 5-Band DSP Engine) ---
  const audioCtxRef = useRef<AudioContext | null>(null);
  const preampGainRef = useRef<GainNode | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const loudnessNormGainRef = useRef<GainNode | null>(null);
  const loudnessCompressorRef = useRef<DynamicsCompressorNode | null>(null);
  const analyserNodeRef = useRef<AnalyserNode | null>(null);
  const eqFiltersRef = useRef<BiquadFilterNode[]>([]);
  const mediaSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const previewMediaSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const fftBinsRef = useRef<Uint8Array | null>(null);
  const floatFreqBinsRef = useRef<Float32Array | null>(null);
  const timeDomainBinsRef = useRef<Uint8Array | null>(null);
  const isPlayingRef = useRef<boolean>(false);
  const stepCounterRef = useRef<number>(0);
  const synthIntervalRef = useRef<number | null>(null);
  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const uploadPreviewAudioRef = useRef<HTMLAudioElement | null>(null);
  const externalPlayerRef = useRef<any>(null);
  const externalApiReadyRef = useRef<boolean>(false);

  const safeAlbumIdx = Math.min(albumIdx, Math.max(0, catalogue.length - 1));
  const currentAlbum = catalogue[safeAlbumIdx] || catalogue[0];
  const safeTrackIdx = Math.min(trackIdx, Math.max(0, (currentAlbum?.tracks?.length || 1) - 1));
  const currentTrack = currentAlbum?.tracks?.[safeTrackIdx] || catalogue[0]?.tracks?.[0] || ({} as Track);


  const isPreviewingUploadDropRef = useRef<boolean>(false);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  const [isRealtimeConnected, setIsRealtimeConnected] = useState<boolean>(false);
  // --- Réconciliation complète et intelligente du catalogue avec les données Cloud Supabase ---
  const reconcileCatalogueWithCloudTracks = useCallback(
    (savedRows: SupabaseTrackRow[]) => {
      if (!savedRows || savedRows.length === 0) return;

      setCatalogue((prevCatalogue) => {
        const cloudIdSet = new Set<string>();
        const rowMap = new Map<string, SupabaseTrackRow>();
        savedRows.forEach((r) => {
          if (r.app_track_id) {
            rowMap.set(r.app_track_id, r);
            cloudIdSet.add(r.app_track_id);
          }
          if (r.id) {
            rowMap.set(r.id, r);
            cloudIdSet.add(r.id);
          }
        });

        // 1. Filtrer et assainir le catalogue existant : ZÉRO mock track, et UNIQUEMENT les pistes présentes dans Supabase
        const cleanPrev = sanitizeRealCatalogue(prevCatalogue);
        const updatedCatalogue = cleanPrev
          .map((album) => {
            return {
              ...album,
              tracks: (album.tracks || [])
                .filter((t) => cloudIdSet.has(t.id) && !isMockTrack(t))
                .map((t) => {
                  const matchedRow = rowMap.get(t.id);
                  if (matchedRow) {
                    rowMap.delete(t.id);
                    if (matchedRow.app_track_id) rowMap.delete(matchedRow.app_track_id);
                    if (matchedRow.id) rowMap.delete(matchedRow.id);

                    const peaks =
                      t.waveformPeaks && t.waveformPeaks.length >= 32
                        ? t.waveformPeaks
                        : computeDeterministicWaveformPeaks(
                          `${t.id}-${matchedRow.title}-${matchedRow.artist}`
                        );
                    const cid =
                      t.dropContentId ||
                      generateDropContentId(
                        peaks,
                        matchedRow.duration || t.duration,
                        t.id
                      );

                    return {
                      ...t,
                      title: matchedRow.title || t.title,
                      artist: matchedRow.artist || t.artist,
                      featuringArtists:
                        matchedRow.featuring_artists && matchedRow.featuring_artists.length > 0
                          ? matchedRow.featuring_artists
                          : t.featuringArtists,
                      featuringSplitMode: matchedRow.featuring_split_mode || t.featuringSplitMode,
                      album: matchedRow.album || t.album,
                      category: matchedRow.category || t.category,
                      labelName: matchedRow.label_name || t.labelName,
                      copyrightText: matchedRow.copyright_text || t.copyrightText,
                      beatmakerName: matchedRow.beatmaker_name || t.beatmakerName,
                      soundEngineerName: matchedRow.sound_engineer_name || t.soundEngineerName,
                      recordingEngineerName:
                        matchedRow.recording_engineer_name || t.recordingEngineerName,
                      mixingEngineerName:
                        matchedRow.mixing_engineer_name || t.mixingEngineerName,
                      masteringEngineerName:
                        matchedRow.mastering_engineer_name || t.masteringEngineerName,
                      lyricistName: matchedRow.lyricist_name || t.lyricistName,
                      isExternalLyricist:
                        matchedRow.is_external_lyricist !== undefined
                          ? Boolean(matchedRow.is_external_lyricist)
                          : t.isExternalLyricist,
                      isInstrumental:
                        matchedRow.is_instrumental !== undefined
                          ? Boolean(matchedRow.is_instrumental)
                          : t.isInstrumental,
                      cover: matchedRow.cover_url || t.cover,
                      duration: Number(matchedRow.duration || t.duration),
                      dropStart: Number(matchedRow.drop_start ?? t.dropStart),
                      dropDuration: Number(matchedRow.drop_duration ?? t.dropDuration),
                      bpm: matchedRow.bpm != null ? Number(matchedRow.bpm) : t.bpm,
                      trackAnalysis: matchedRow.track_analysis ?? t.trackAnalysis,
                      lyrics:
                        matchedRow.lyrics && matchedRow.lyrics.length > 0
                          ? matchedRow.lyrics
                          : t.lyrics,
                      audioUrl:
                        matchedRow.source_type === 'file' && matchedRow.stream_url
                          ? matchedRow.stream_url
                          : t.audioUrl,
                      masterAudioUrl:
                        matchedRow.master_audio_url || t.masterAudioUrl,
                      audioVariants:
                        matchedRow.audio_variants &&
                        Object.keys(matchedRow.audio_variants).length > 0
                          ? matchedRow.audio_variants
                          : t.audioVariants,
                      externalStreamId:
                        matchedRow.source_type === 'youtube' && matchedRow.youtube_id
                          ? matchedRow.youtube_id
                          : t.externalStreamId,
                      waveformPeaks: peaks,
                      dropContentId: cid,
                      isBeatDownloadable: Boolean(matchedRow.is_instrumental),
                      realPlays: Math.max(
                        Math.floor(t.realPlays || 0),
                        Math.floor(Number(matchedRow.real_plays ?? 0))
                      ),
                      likesCount: Math.max(
                        0,
                        Number(matchedRow.likes_count ?? t.likesCount ?? 0)
                      ),
                      recommendationsCount: Math.max(
                        Math.floor(t.recommendationsCount || 0),
                        Math.floor(Number(matchedRow.shares_count ?? 0))
                      ),
                      loopPlaysCount: Math.max(
                        Math.floor(t.loopPlaysCount || 0),
                        Math.floor(Number(matchedRow.loop_plays_count ?? 0))
                      ),
                      totalListenSeconds: Math.max(
                        Math.floor(t.totalListenSeconds || 0),
                        Math.floor(Number(matchedRow.total_listen_seconds ?? 0))
                      ),
                      listenSessions: Math.max(
                        Math.floor(t.listenSessions || 0),
                        Math.floor(Number(matchedRow.listen_sessions ?? 0))
                      ),
                    };
                  }
                  return t;
                }),
            };
          })
          .filter((album) => album.tracks.length > 0);

        // 2. Insérer les pistes nouvelles de Supabase qui n'existaient pas encore localement
        const remainingRows = Array.from(new Set(Array.from(rowMap.values()))).filter(
          (row) => !isMockTrack({ id: row.app_track_id || row.id, title: row.title })
        );

        if (remainingRows.length > 0) {
          const newTracksToInsert: Track[] = remainingRows.map((row) => {
            const trackId = row.app_track_id || row.id;
            const peaks = computeDeterministicWaveformPeaks(
              `${trackId}-${row.title}-${row.artist}`
            );
            const cid = generateDropContentId(peaks, Number(row.duration || 180), trackId);

            return {
              id: trackId,
              title: row.title,
              artist: row.artist,
              featuringArtists:
                row.featuring_artists && row.featuring_artists.length > 0
                  ? row.featuring_artists
                  : undefined,
              featuringSplitMode: row.featuring_split_mode || '70_30',
              album: row.album || 'Single',
              category: row.category || 'Ntcham',
              labelName: row.label_name || 'Indépendant',
              copyrightText:
                row.copyright_text ||
                `Copyright 2026 ${row.label_name || 'DROP'}. Tous droits réservés`,
              beatmakerName: row.beatmaker_name || row.artist,
              soundEngineerName:
                row.sound_engineer_name || 'Studio K',
              recordingEngineerName: row.recording_engineer_name || undefined,
              mixingEngineerName:
                row.mixing_engineer_name || row.sound_engineer_name,
              masteringEngineerName: row.mastering_engineer_name || undefined,
              lyricistName: row.lyricist_name || row.artist,
              isExternalLyricist: Boolean(row.is_external_lyricist),
              isInstrumental: Boolean(row.is_instrumental),
              audioCodec: row.audio_codec || 'OPUS',
              lufsMasterLevel: Number(row.lufs_master_level ?? -14.0),
              cover: row.cover_url || '',
              artworkType: 'creative_yellow',
              ambientPrimary: row.ambient_primary || '#f59e0b',
              ambientSecondary: row.ambient_secondary || '#ef4444',
              duration: Number(row.duration || 180),
              dropStart: Number(row.drop_start ?? 30),
              dropDuration: Number(row.drop_duration ?? 22),
              baseFreq: 120,
              bpm:
                row.bpm != null
                  ? Number(row.bpm)
                  : row.track_analysis?.confirmedBpm ?? row.track_analysis?.detectedBpm ?? 0,
              trackAnalysis: row.track_analysis ?? undefined,
              audioUrl:
                row.source_type === 'file' ? row.stream_url : undefined,
              masterAudioUrl: row.master_audio_url || undefined,
              audioVariants:
                row.audio_variants && Object.keys(row.audio_variants).length > 0
                  ? row.audio_variants
                  : undefined,
              externalStreamId:
                row.source_type === 'youtube'
                  ? row.youtube_id || undefined
                  : undefined,
              realPlays: Number(row.real_plays ?? 0),
              lastActivityAgo: 'Synchronisé Supabase',
              totalListenSeconds: Number(row.total_listen_seconds ?? 0),
              listenSessions: Number(row.listen_sessions ?? 0),
              avgRetentionPct: Number(row.avg_retention_pct ?? 0),
              retention30sPct: 0,
              algoPoints: 0,
              likesCount: Number(row.likes_count ?? 0),
              loopPlaysCount: Number(row.loop_plays_count ?? 0),
              recommendationsCount: Number(row.shares_count ?? 0),
              lyricsOpensCount: 0,
              lyricsSharesCount: 0,
              longevityDays: 1,
              consecutiveLoops: 0,
              baselineRank: 0,
              waveformPeaks: peaks,
              dropContentId: cid,
              isBeatDownloadable: Boolean(row.is_instrumental),
              lyrics: row.lyrics || [],
            };
          });

          newTracksToInsert.forEach((newT) => {
            const albIdx = updatedCatalogue.findIndex(
              (a) =>
                a.artist.toLowerCase() === newT.artist.toLowerCase() &&
                a.albumTitle.toLowerCase() === newT.album.toLowerCase()
            );
            if (albIdx >= 0) {
              const alreadyHas = updatedCatalogue[albIdx].tracks.some(
                (t) => t.id === newT.id
              );
              if (!alreadyHas) {
                updatedCatalogue[albIdx] = {
                  ...updatedCatalogue[albIdx],
                  tracks: [newT, ...updatedCatalogue[albIdx].tracks],
                };
              }
            } else {
              updatedCatalogue.unshift({
                id: `alb-sb-${newT.id}`,
                artist: newT.artist,
                albumTitle: newT.album,
                category: newT.category,
                year: '2026',
                tracks: [newT],
              });
            }
          });
        }

        const finalCatalogue = sanitizeRealCatalogue(
          updatedCatalogue.filter((a) => a.tracks && a.tracks.length > 0)
        );
        saveFullCatalogueSnapshot(finalCatalogue);
        return finalCatalogue;
      });
    },
    []
  );

  // --- Application d'une configuration globale Admin reçue du Cloud Supabase ou WebSocket ---
  const applyRemoteAdminConfig = useCallback(
    (cfg: {
      enableAwardsCeremony?: boolean;
      categories?: string[];
      albumOrderIds?: string[];
      royaltySettings?: Record<string, unknown>;
      taxStatusOverrides?: Record<string, string>;
    }) => {
      isRemoteSyncInProgressRef.current = true;
      if (typeof cfg.enableAwardsCeremony === 'boolean') {
        setEnableAwardsCeremony(cfg.enableAwardsCeremony);
        saveAwardsCeremonyEnabledToStorage(cfg.enableAwardsCeremony);
      }
      if (cfg.categories && Array.isArray(cfg.categories) && cfg.categories.length > 0) {
        setCategories(Array.from(new Set([...DEFAULT_CATEGORIES, ...cfg.categories])));
      }
      if (cfg.albumOrderIds && Array.isArray(cfg.albumOrderIds) && cfg.albumOrderIds.length > 0) {
        const orderIds = cfg.albumOrderIds;
        setCatalogue((prev) => {
          const orderMap = new Map<string, number>();
          orderIds.forEach((id, i) => orderMap.set(id, i));
          return [...prev].sort((a, b) => {
            const idxA = orderMap.has(a.id) ? orderMap.get(a.id)! : 999;
            const idxB = orderMap.has(b.id) ? orderMap.get(b.id)! : 999;
            return idxA - idxB;
          });
        });
      }
      if (cfg.royaltySettings || cfg.taxStatusOverrides) {
        hydrateRoyaltyFromCloud({
          settings: cfg.royaltySettings as Partial<typeof royaltyLedgerState.settings>,
          taxStatusOverrides: cfg.taxStatusOverrides as typeof royaltyLedgerState.taxStatusOverrides,
        });
      }
      window.setTimeout(() => {
        isRemoteSyncInProgressRef.current = false;
      }, 180);
    },
    [hydrateRoyaltyFromCloud, royaltyLedgerState]
  );

  // --- Rafraîchissement global de toutes les données Supabase (Pistes, Bannières, Réglages, Entités, Config Admin) ---
  const refreshAllCloudData = useCallback(async () => {
    try {
      const [savedRows, cloudBanners, cloudSettings, cloudEntities, cloudAdminCfg, serverCatRes] =
        await Promise.all([
          getAllTracks().catch(() => [] as SupabaseTrackRow[]),
          getAdBannersFromCloud().catch(() => []),
          getAdBannerSettingsFromCloud().catch(() => null),
          getStudioEntitiesFromCloud(entityDb).catch(() => null),
          getAdminGlobalConfigFromCloud().catch(() => null),
          fetchServerCatalogue().catch(() => ({ hasData: false, catalogue: [] })),
        ]);

      if (serverCatRes.hasData && serverCatRes.catalogue.length > 0) {
        const cleanServerCat = sanitizeRealCatalogue(serverCatRes.catalogue);
        if (cleanServerCat.length > 0) {
          setCatalogue(cleanServerCat);
          saveFullCatalogueSnapshot(cleanServerCat);
        } else if (savedRows && savedRows.length > 0) {
          reconcileCatalogueWithCloudTracks(savedRows);
        }
      } else if (savedRows && savedRows.length > 0) {
        reconcileCatalogueWithCloudTracks(savedRows);
      }

      if (cloudBanners && cloudBanners.length > 0) {
        isRemoteSyncInProgressRef.current = true;
        setAdBanners(cloudBanners);
        setTimeout(() => {
          isRemoteSyncInProgressRef.current = false;
        }, 150);
      }

      if (cloudSettings) {
        isRemoteSyncInProgressRef.current = true;
        setAdBannerSettings(cloudSettings);
        setTimeout(() => {
          isRemoteSyncInProgressRef.current = false;
        }, 150);
      }

      if (cloudEntities) {
        setEntityDb(cloudEntities);
      }

      if (cloudAdminCfg) {
        applyRemoteAdminConfig(cloudAdminCfg);
      }
    } catch (err) {
      console.warn('[RealtimeSync] Erreur rafraîchissement global:', err);
    }
  }, [reconcileCatalogueWithCloudTracks, entityDb, applyRemoteAdminConfig]);

  // --- Sauvegarde & Synchronisation Globale Explicite (Tous Appareils : Mobile, Tablette, PC) ---
  const handleSaveAndSyncAllAdmin = useCallback(
    async (sectionLabel?: string) => {
      setIsSavingAdmin(true);
      try {
        // 1. Sauvegarder le snapshot complet du catalogue (Local & Serveur Centralisé)
        saveFullCatalogueSnapshot(catalogue);
        await syncCatalogueToServer(catalogue, true);

        // 2. Synchroniser les bannières publicitaires (et supprimer celles retirées)
        await syncAdBannersToCloud(adBanners, adBannerSettings);

        // 3. Synchroniser la base de données des entités studio
        await syncStudioEntities(entityDb);

        // 4. Synchroniser la configuration globale Admin (Awards, Genres, Ordre 2D, Royalties BUGADA & Fiscalité DGI)
        await syncAdminGlobalConfigToCloud(
          {
            enableAwardsCeremony,
            categories,
            albumOrderIds: catalogue.map((a) => a.id),
            royaltySettings: royaltyLedgerState.settings as unknown as Record<string, unknown>,
            taxStatusOverrides: royaltyLedgerState.taxStatusOverrides as Record<string, string>,
            updatedAt: new Date().toISOString(),
          },
          sectionLabel
            ? `Paramètres « ${sectionLabel} » sauvegardés et synchronisés sur tous les appareils.`
            : 'Tous les paramètres Admin, Catalogue, Bannières et Royalties sont synchronisés.'
        );

        // 5. Diffuser immédiatement l'invalidation de cache universelle sur tous les terminaux
        await broadcastLiveSync({
          type: 'TRACKS_UPDATED',
          payload: {
            action: 'UPDATE',
            message: sectionLabel
              ? `Mise à jour « ${sectionLabel} » diffusée sur le réseau.`
              : 'Synchronisation globale de la plateforme effectuée.',
            timestamp: new Date().toISOString(),
          },
        }).catch(() => { });

        const timeStr = new Date().toLocaleTimeString('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        setLastAdminSavedAt(timeStr);
        pushNotification(
          'Sauvegarde & Sync Cloud validées ✓',
          sectionLabel
            ? `« ${sectionLabel} » enregistré à ${timeStr} et diffusé sur mobile, tablette et PC.`
            : `Toutes vos modifications Admin sont persistées à ${timeStr} sur tous les appareils.`,
          'DATABASE'
        );
      } catch (err) {
        console.warn('[AdminSave] Erreur synchronisation:', err);
      } finally {
        setIsSavingAdmin(false);
      }
    },
    [
      catalogue,
      adBanners,
      adBannerSettings,
      entityDb,
      enableAwardsCeremony,
      categories,
      royaltyLedgerState.settings,
      royaltyLedgerState.taxStatusOverrides,
      pushNotification,
    ]
  );

  // Synchronisation des paramètres Admin globaux UNIQUEMENT lorsque l'administrateur édite en vue ADMIN
  useEffect(() => {
    if (isRemoteSyncInProgressRef.current || appViewRef.current !== 'ADMIN') return;
    syncAdminGlobalConfigToCloud({
      enableAwardsCeremony,
      categories,
      albumOrderIds: catalogue.map((a) => a.id),
      royaltySettings: royaltyLedgerState.settings as unknown as Record<string, unknown>,
      taxStatusOverrides: royaltyLedgerState.taxStatusOverrides as Record<string, string>,
      updatedAt: new Date().toISOString(),
    }).catch(() => { });
  }, [
    enableAwardsCeremony,
    categories,
    royaltyLedgerState.settings,
    royaltyLedgerState.taxStatusOverrides,
  ]);

  // --- Synchronisation temps réel continue (WebSocket Supabase + CDC + Inter-onglets) ---
  useEffect(() => {
    let mounted = true;

    // 1. Chargement initial complet immédiat
    refreshAllCloudData();

    // 2. Réhydrater depuis IndexedDB les fichiers audio locaux
    getAllTracks().then((savedRows) => {
      if (!mounted || !savedRows) return;
      reconcileCatalogueWithCloudTracks(savedRows);
      const trackIdsToCheck = catalogue.flatMap((alb) =>
        alb.tracks.map((t) => t.id)
      );
      trackIdsToCheck.forEach(async (tId) => {
        const freshBlobUrl = await getPersistentAudioBlobUrl(tId);
        if (freshBlobUrl && mounted) {
          setCatalogue((prev) =>
            prev.map((alb) => ({
              ...alb,
              tracks: alb.tracks.map((t) =>
                t.id === tId ? { ...t, audioUrl: freshBlobUrl } : t
              ),
            }))
          );
        }
      });
    });

    // 3. Abonnement aux événements temps réel (WebSocket Supabase & BroadcastChannel)
    const unsubscribe = subscribeToLiveSync({
      onTracksUpdated: async (payload) => {
        const freshRows = await getAllTracks();
        reconcileCatalogueWithCloudTracks(freshRows);

        const notifTitle =
          payload.action === 'CREATE'
            ? 'Nouvelle musique publiée'
            : payload.action === 'DELETE'
              ? 'Piste retirée'
              : 'Piste mise à jour en direct';
        const notifMsg =
          payload.message ||
          `Catalogue synchronisé en temps réel avec Supabase.`;

        pushNotification(notifTitle, notifMsg, 'PUBLISH', payload.trackId);
      },
      onBannersUpdated: (payload) => {
        if (payload.banners && payload.banners.length > 0) {
          isRemoteSyncInProgressRef.current = true;
          setAdBanners(payload.banners);
          setTimeout(() => {
            isRemoteSyncInProgressRef.current = false;
          }, 180);
        }
        if (payload.settings && payload.settings.slideIntervalSec) {
          isRemoteSyncInProgressRef.current = true;
          setAdBannerSettings(payload.settings);
          setTimeout(() => {
            isRemoteSyncInProgressRef.current = false;
          }, 180);
        }
      },
      onEntitiesUpdated: async () => {
        isRemoteSyncInProgressRef.current = true;
        try {
          const freshEntities = await getStudioEntitiesFromCloud(entityDb);
          setEntityDb(freshEntities);
        } finally {
          setTimeout(() => {
            isRemoteSyncInProgressRef.current = false;
          }, 220);
        }
      },
      onAdminAnnouncement: (payload) => {
        pushNotification(payload.title, payload.message, 'DATABASE', undefined, 'ADMIN');
      },
      onAdminSettingsUpdated: (payload) => {
        applyRemoteAdminConfig(payload);
      },
      onConnectionChange: (status) => {
        if (mounted) {
          setIsRealtimeConnected(status === 'CONNECTED');
        }
      },
    });

    // 4. Écouteur universel SSE du serveur Node (Synchronisation inter-appareils Wi-Fi & Réseau Local)
    const unsubscribeSse = subscribeToRemoteLiveEvents((ev) => {
      if (!mounted) return;
      if (ev.type === 'CATALOGUE_UPDATED' || ev.type === 'TRACK_SAVED') {
        const payloadCat = (ev.payload as any)?.catalogue;
        if (Array.isArray(payloadCat) && payloadCat.length > 0) {
          const cleanCat = sanitizeRealCatalogue(payloadCat);
          if (cleanCat.length > 0) {
            setCatalogue(cleanCat);
            saveFullCatalogueSnapshot(cleanCat);
            pushNotification(
              'Catalogue synchronisé en direct',
              'Mise à jour instantanée reçue du serveur.',
              'PUBLISH'
            );
            return;
          }
        }
        fetchServerCatalogue().then((serverRes) => {
          if (!mounted) return;
          if (serverRes.hasData && serverRes.catalogue.length > 0) {
            const cleanCat = sanitizeRealCatalogue(serverRes.catalogue);
            if (cleanCat.length > 0) {
              setCatalogue(cleanCat);
              saveFullCatalogueSnapshot(cleanCat);
              pushNotification(
                'Catalogue en direct',
                'Le catalogue s\'est synchronisé instantanément avec les autres appareils.',
                'PUBLISH'
              );
            }
          }
        });
      }
    });

    // 5. Réveil instantané lors du déverrouillage du téléphone ou retour sur l'onglet (attaché sur document !)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshAllCloudData();
        const ctx = audioCtxRef.current;
        if (ctx && (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') && isPlayingRef.current) {
          ctx.resume().catch(() => { });
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleVisibilityChange);

    return () => {
      mounted = false;
      unsubscribe();
      unsubscribeSse();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleVisibilityChange);
      if (activeOfflineRevokeRef.current) {
        activeOfflineRevokeRef.current();
        activeOfflineRevokeRef.current = null;
      }
    };
  }, []);

  // --- Synchronisation des Likes et Abonnements Artistes ---
  useEffect(() => {
    syncUserLibraryStateToCloud({
      user_id: currentUser.id,
      liked_track_ids: likedTrackIds,
      subscribed_artists: subscribedArtists,
      recommended_track_ids: recommendedTrackIds,
    }).catch(() => { });
  }, [currentUser.id, likedTrackIds, subscribedArtists, recommendedTrackIds]);

  // --- Compute Live Ranks & Rank Deltas Across All Tracks ---
  const allTracksFlat = useMemo(() => catalogue.flatMap((a) => a.tracks), [catalogue]);

  const royaltyLedger = useMemo(() => {
    const mappedListeners = users.map((u) => {
      const isPaidPro = u.plan === 'PRO';
      return {
        id: u.id,
        name: u.name,
        billing: {
          plan: isPaidPro ? ('PREMIUM_MENSUEL' as const) : ('FREE' as const),
          channel: 'MOBILE_MONEY' as const,
          passesPurchased: isPaidPro ? 1 : 0,
        },
        trackStats: u.trackStats,
      };
    });
    return buildRoyaltyLedger({
      tracks: allTracksFlat.map((t) => ({
        id: t.id,
        title: t.title,
        isrc: t.dropContentId || `GA-DRP-26-${t.id.replace(/[^0-9A-Za-z]/g, '').slice(-5).padStart(5, '0')}`,
        artist: t.artist,
        featuringArtists: t.featuringArtists,
        featuringSplitMode: t.featuringSplitMode,
        labelName: t.labelName,
        beatmakerName: t.beatmakerName,
        lyricistName: t.lyricistName,
        soundEngineerName: t.soundEngineerName,
        recordingEngineerName: t.recordingEngineerName,
        mixingEngineerName: t.mixingEngineerName,
        masteringEngineerName: t.masteringEngineerName,
        isInstrumental: t.isInstrumental,
        gabonTerritoryPct: t.gabonTerritoryPct,
      })),
      listeners: mappedListeners,
      settings: royaltyLedgerState.settings,
      baseline: royaltyLedgerState.baseline,
      previousBalances: royaltyLedgerState.previousBalances,
      taxStatusOverrides: royaltyLedgerState.taxStatusOverrides,
    });
  }, [allTracksFlat, users, royaltyLedgerState]);

  const trackRankMap = useMemo(() => {
    const sorted = [...allTracksFlat].sort((a, b) => b.algoPoints - a.algoPoints);
    const map: Record<string, { rank: number; delta: number }> = {};
    sorted.forEach((t, idx) => {
      const currentRank = idx + 1;
      const base = t.baselineRank || currentRank;
      const delta = base - currentRank;
      map[t.id] = { rank: currentRank, delta };
    });
    return map;
  }, [allTracksFlat]);

  // MediaSession API gérée de manière complète plus bas (play/pause/prev/next/seek/positionState)

  // --- Silent Background Recording of User & Track Metrics (Calibrated in ECG) ---
  const recordUserAndTrackStats = useCallback(
    (
      trackId: string,
      updates: {
        addListenSeconds?: number;
        addValidatedPlay?: boolean;
        addValidatedEcgWeight?: number;
        addLoop?: boolean;
        currentConsecutiveLoop?: number;
        pointsDelta?: number;
        newRetentionSessionPct?: number;
        resetConsecutiveLoops?: boolean;
      }
    ) => {
      const activePassSpec =
        GABON_PASS_SPECS[subscriptionPass] || GABON_PASS_SPECS.PASS_MENSUEL_HEBDO;
      const ecgDelta =
        updates.addValidatedEcgWeight !== undefined
          ? updates.addValidatedEcgWeight
          : updates.addValidatedPlay
            ? activePassSpec.ecgWeight
            : 0;

      setCatalogue((prev) =>
        prev.map((alb) => ({
          ...alb,
          tracks: alb.tracks.map((t) => {
            if (t.id !== trackId) return t;
            const playCountIncrement = updates.addValidatedPlay || ecgDelta > 0 ? 1 : 0;
            const nextRealPlays = Math.max(0, Math.floor(t.realPlays || 0) + playCountIncrement);
            const nextListenSeconds = t.totalListenSeconds + (updates.addListenSeconds || 0);
            const nextLoopPlays = t.loopPlaysCount + (updates.addLoop ? 1 : 0);
            const nextConsecutiveLoops = updates.resetConsecutiveLoops
              ? 0
              : updates.currentConsecutiveLoop !== undefined
                ? updates.currentConsecutiveLoop
                : t.consecutiveLoops;

            let nextListenSessions = t.listenSessions;
            let nextAvgRetention = t.avgRetentionPct;
            if (updates.newRetentionSessionPct !== undefined) {
              nextListenSessions = t.listenSessions + 1;
              nextAvgRetention = Math.round(
                (t.avgRetentionPct * t.listenSessions + updates.newRetentionSessionPct) /
                nextListenSessions
              );
            }

            const rawPoints = t.algoPoints + (updates.pointsDelta || 0);
            const nextPoints = Math.max(0, Math.round(rawPoints * 100) / 100);

            return {
              ...t,
              realPlays: nextRealPlays,
              displayPlaysFormatted: undefined, // Permet l'affichage dynamique du compteur ECG mis à jour
              lastActivityAgo: ecgDelta > 0 ? 'à l’instant' : t.lastActivityAgo,
              totalListenSeconds: nextListenSeconds,
              loopPlaysCount: nextLoopPlays,
              consecutiveLoops: nextConsecutiveLoops,
              listenSessions: nextListenSessions,
              avgRetentionPct: nextAvgRetention,
              algoPoints: nextPoints,
            };
          }),
        }))
      );

      setUsers((prevUsers) =>
        prevUsers.map((u) => {
          if (u.id !== currentUser.id) return u;
          const prevStat: UserTrackStat = u.trackStats[trackId] || {
            trackId,
            listenSeconds: 0,
            playsCount: 0,
            loopsCount: 0,
            maxConsecutiveLoops: 0,
            liked: !!likedTrackIds[trackId],
            pointsContributed: 0,
            lastListenedAt: 'il y a 1 m.',
          };

          const updatedConsec =
            updates.currentConsecutiveLoop !== undefined
              ? Math.max(prevStat.maxConsecutiveLoops, updates.currentConsecutiveLoop)
              : prevStat.maxConsecutiveLoops;

          const nextStat: UserTrackStat = {
            ...prevStat,
            listenSeconds: prevStat.listenSeconds + (updates.addListenSeconds || 0),
            playsCount: prevStat.playsCount + (ecgDelta > 0 ? 1 : 0),
            loopsCount: prevStat.loopsCount + (updates.addLoop ? 1 : 0),
            maxConsecutiveLoops: updatedConsec,
            pointsContributed:
              Math.round((prevStat.pointsContributed + (updates.pointsDelta || 0)) * 100) / 100,
            lastListenedAt: 'il y a 1 m.',
          };

          return {
            ...u,
            totalListenSeconds: u.totalListenSeconds + (updates.addListenSeconds || 0),
            totalValidatedPlays: u.totalValidatedPlays + (ecgDelta > 0 ? 1 : 0),
            totalLoops: u.totalLoops + (updates.addLoop ? 1 : 0),
            trackStats: {
              ...u.trackStats,
              [trackId]: nextStat,
            },
          };
        })
      );
    },
    [currentUser.id, likedTrackIds, subscriptionPass]
  );

  // --- Silent Session Finalization on Track Switch (Zapping) ---
  const finalizeListeningSessionOnZap = useCallback(() => {
    const session = manualSessionRef.current;
    const prevTrackId = session.trackId;

    let foundTrack: Track | null = null;
    for (const alb of catalogue) {
      for (const t of alb.tracks) {
        if (t.id === prevTrackId) {
          foundTrack = t;
          break;
        }
      }
    }

    if (session.active && session.listenedSeconds > 0 && foundTrack) {
      const listened = session.listenedSeconds;
      const retentionPct = Math.min(100, Math.round((listened / foundTrack.duration) * 100));

      let deltaPoints = 0;
      if (retentionPct >= 85) {
        if (session.sessionPointsEarned < 4) {
          deltaPoints = Math.min(0.25, 4 - session.sessionPointsEarned);
        }
      } else if (retentionPct < 15) {
        deltaPoints = -0.25;
      }

      streamTracker.trackAction(retentionPct >= 85 ? 'complete' : 'skip', prevTrackId, {
        userId: currentUser.id,
        durationPlayedSeconds: listened,
        pointsDelta: deltaPoints,
        retentionPct,
        subscriptionPass,
        networkOperator,
        masterVolumePct: masterVolume,
      });

      recordUserAndTrackStats(prevTrackId, {
        addListenSeconds: listened,
        pointsDelta: deltaPoints,
        newRetentionSessionPct: retentionPct,
        resetConsecutiveLoops: true,
      });
    } else if (foundTrack && foundTrack.consecutiveLoops > 0) {
      recordUserAndTrackStats(prevTrackId, {
        resetConsecutiveLoops: true,
      });
    }

    manualSessionRef.current = {
      trackId: currentTrack.id,
      active: false,
      listenedSeconds: 0,
      playCountedAtOneSec: false,
      ecgValidatedAt30Sec: false,
      sessionPointsEarned: 0,
    };
  }, [
    catalogue,
    currentTrack.id,
    currentUser.id,
    recordUserAndTrackStats,
    subscriptionPass,
    networkOperator,
    masterVolume,
  ]);

  // --- Suppression de l'injection YouTube iframe cachée (non conforme CGU & CSP) ---

  // --- Web Audio API Synthesizer + 5-Band EQ + -14.0 LUFS Uniform Loudness Normalizer ---
  const computeTrackLoudnessGain = useCallback((lufsLevel?: number): number => {
    const sourceLufs = Number.isFinite(lufsLevel) ? (lufsLevel as number) : -14.0;
    // Compense automatiquement l'écart par rapport à la cible broadcast -14.0 LUFS (borné à +/- 9 dB)
    const deltaDb = Math.max(-9, Math.min(9, -14.0 - sourceLufs));
    return Math.pow(10, deltaDb / 20);
  }, []);

  const isProAccount =
    userPlan === 'PRO' ||
    subscriptionPass === 'PASS_MENSUEL_HEBDO' ||
    subscriptionPass === 'PASS_JOURNALIER';
  const isProAccountRef = useRef<boolean>(isProAccount);
  isProAccountRef.current = isProAccount;

  const ensureAudioGraphRef = useRef<() => void>(() => { });
  const dsp = useStudioAudioDspEngine({
    audioCtxRef,
    preampGainRef,
    eqFiltersRef,
    onEnsureAudioContext: () => ensureAudioGraphRef.current(),
    onUnlockFullNonStop: () => {
      if (!isProAccountRef.current) return;
      setIsDropMode((wasDrop) => {
        if (wasDrop) {
          manualSessionRef.current = {
            trackId: currentTrack.id,
            active: true,
            listenedSeconds: 0,
            playCountedAtOneSec: false,
            ecgValidatedAt30Sec: false,
            sessionPointsEarned: 0,
          };
        }
        return false;
      });
    },
  });
  const {
    spatialNodesRef,
    eqGains,
    eqQFactors,
    eqQFactor,
    eqBypassed,
    preampDb,
    effectivePreampDb,
    autoHeadroom,
    phaseInvert,
    spatialConfig,
    playbackPrefs,
    handleChangeEqBand,
    handleChangeBandQ,
    handleChangeEqQFactor,
    handleApplyEqPreset,
    handleApplyPrecisionPreset,
    handleResetEq,
    handleToggleEqBypass,
    handleChangePreampDb,
    handleToggleAutoHeadroom,
    handleTogglePhaseInvert,
    handleChangeSpatialConfig,
    handleChangePlaybackPrefs: rawHandleChangePlaybackPrefs,
  } = dsp;

  const [streamingQualityTier, setStreamingQualityTier] = useState<DropAudioQualityTier>(
    () => loadAudioQualityPrefs().streamingQuality
  );
  const qualityBandwidthFilterRef = useRef<BiquadFilterNode | null>(null);

  useEffect(() => {
    const onQualityChange = () => {
      setStreamingQualityTier(loadAudioQualityPrefs().streamingQuality);
    };
    window.addEventListener(AUDIO_QUALITY_SYNC_EVENT, onQualityChange);
    return () => window.removeEventListener(AUDIO_QUALITY_SYNC_EVENT, onQualityChange);
  }, []);

  const effectiveStreamingQualityTier = enforceAudioQualityForPlan(
    streamingQualityTier,
    authUser?.role === 'ADMIN' || authEffectivePlanId !== 'FREE'
  );

  // Applique la bande passante acoustique exacte en direct (sans JAMAIS interrompre la lecture)
  useEffect(() => {
    const filter = qualityBandwidthFilterRef.current;
    const ctx = audioCtxRef.current;
    if (!filter || !ctx) return;
    try {
      const spec = DROP_AUDIO_QUALITY_MAP[effectiveStreamingQualityTier];
      const now = ctx.currentTime;
      if (spec.bandwidthHz === null) {
        filter.type = 'allpass';
        filter.frequency.setTargetAtTime(20_000, now, 0.02);
      } else {
        filter.type = 'lowpass';
        filter.Q.setTargetAtTime(0.707, now, 0.02);
        filter.frequency.setTargetAtTime(spec.bandwidthHz, now, 0.02);
      }
    } catch {
      // Résilience absolue : ne jamais interrompre la lecture sur erreur DSP
    }
  }, [effectiveStreamingQualityTier]);

  // Règle fondamentale DROP : le démarrage sur le Drop est activé par défaut ;
  // seule une session DROP PRO peut le désactiver (FULL_NONSTOP).
  useEffect(() => {
    if (!isProAccount && playbackPrefs.defaultStartMode === 'FULL_NONSTOP') {
      rawHandleChangePlaybackPrefs({ ...playbackPrefs, defaultStartMode: 'DROP_30S' });
      setIsDropMode(true);
    }
  }, [isProAccount, playbackPrefs, rawHandleChangePlaybackPrefs]);

  // Révocation immédiate de toute URL blob déchiffrée en mémoire au déchargement de la page
  useEffect(() => {
    const revokeNow = () => {
      if (activeOfflineRevokeRef.current) {
        activeOfflineRevokeRef.current();
        activeOfflineRevokeRef.current = null;
      }
    };
    window.addEventListener('beforeunload', revokeNow);
    return () => {
      window.removeEventListener('beforeunload', revokeNow);
      revokeNow();
    };
  }, []);

  const handleChangePlaybackPrefs = useCallback(
    (next: typeof playbackPrefs) => {
      if (next.defaultStartMode === 'FULL_NONSTOP' && !isProAccountRef.current) {
        setIsDropMode(true);
        return;
      }
      rawHandleChangePlaybackPrefs(next);
      if (next.defaultStartMode === 'DROP_30S') {
        setIsDropMode(true);
      } else if (next.defaultStartMode === 'FULL_NONSTOP' && isProAccountRef.current) {
        setIsDropMode(false);
      }
    },
    [rawHandleChangePlaybackPrefs]
  );

  // Refs stables pour initAudioContext (zéro reconstruction ou rechargement sur glissement Volume/EQ)
  const audioInitSnapshotRef = useRef({
    masterVolume,
    eqGains,
    eqQFactors,
    eqBypassed,
    effectivePreampDb,
    phaseInvert,
    spatialConfig,
    lufsMasterLevel: currentTrack.lufsMasterLevel,
  });
  audioInitSnapshotRef.current = {
    masterVolume,
    eqGains,
    eqQFactors,
    eqBypassed,
    effectivePreampDb,
    phaseInvert,
    spatialConfig,
    lufsMasterLevel: currentTrack.lufsMasterLevel,
  };

  const initAudioContext = useCallback(() => {
    const snap = audioInitSnapshotRef.current;
    if (!audioCtxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx: AudioContext = new AudioCtx();
      audioCtxRef.current = ctx;

      ctx.onstatechange = () => {
        if ((ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') && isPlayingRef.current) {
          ctx.resume().catch(() => { });
        }
      };

      // 1. Nœud Master Volume contrôlé par l'utilisateur (connecté en bout de chaîne vers destination)
      const master = ctx.createGain();
      master.gain.value = snap.masterVolume / 100;
      master.connect(ctx.destination);
      masterGainRef.current = master;

      // 2. Analyseur Spectral Mastering placé AVANT MasterGain (vumètres Broadcast indépendants du volume)
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 4096;
      analyser.minDecibels = -90;
      analyser.maxDecibels = -6;
      analyser.smoothingTimeConstant = 0.78;
      analyser.connect(master);
      analyserNodeRef.current = analyser;
      fftBinsRef.current = new Uint8Array(analyser.frequencyBinCount);
      floatFreqBinsRef.current = new Float32Array(analyser.frequencyBinCount);
      timeDomainBinsRef.current = new Uint8Array(analyser.fftSize);

      // 3. Limiteur Transparent True-Peak de sécurité à -1.0 dBTP (zéro écrasement à -16 dB !)
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -1.0;
      limiter.knee.value = 0;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.001;
      limiter.release.value = 0.08;
      limiter.connect(analyser);
      loudnessCompressorRef.current = limiter;

      // 4. Nœud d'Auto-Gain de Normalisation LUFS par piste (Cible : -14.0 LUFS)
      const loudnessNorm = ctx.createGain();
      loudnessNorm.gain.value = computeTrackLoudnessGain(snap.lufsMasterLevel);
      loudnessNorm.connect(limiter);
      loudnessNormGainRef.current = loudnessNorm;

      // 4b. Étage de gestion réelle de la qualité audio choisie (FLAC allpass / OPUS 192 / 128 / 64)
      const qualityFilter = ctx.createBiquadFilter();
      const initialQualitySpec = DROP_AUDIO_QUALITY_MAP[effectiveStreamingQualityTier];
      if (initialQualitySpec.bandwidthHz === null) {
        qualityFilter.type = 'allpass';
        qualityFilter.frequency.value = 20_000;
      } else {
        qualityFilter.type = 'lowpass';
        qualityFilter.Q.value = 0.707;
        qualityFilter.frequency.value = initialQualitySpec.bandwidthHz;
      }
      qualityFilter.connect(loudnessNorm);
      qualityBandwidthFilterRef.current = qualityFilter;

      // 5. Étage de Spatialisation LR4 Stéréo avec bypass sec bit-transparent par défaut
      const spatialGraph = createSpatialDspGraph(ctx, snap.spatialConfig);
      spatialGraph.output.connect(qualityFilter);
      spatialNodesRef.current = spatialGraph;

      // 6. Égaliseur Paramétrique Studio 5 bandes (Q appliqué uniquement aux filtres peaking)
      const filters = DSP_BANDS_SPEC.map((spec, i) => {
        const filter = ctx.createBiquadFilter();
        filter.type = spec.filterType;
        filter.frequency.value = spec.freqHz;
        if (spec.filterType === 'peaking') {
          filter.Q.value = snap.eqQFactors[i] ?? spec.defaultQ;
        }
        filter.gain.value = snap.eqBypassed ? 0 : (snap.eqGains[i] ?? 0);
        return filter;
      });

      for (let i = 0; i < filters.length - 1; i++) {
        filters[i].connect(filters[i + 1]);
      }
      filters[filters.length - 1].connect(spatialGraph.input);
      eqFiltersRef.current = filters;

      // 7. Pré-amplificateur Mastering (0.1 dB + Auto-Headroom + Polarité Ø 180°)
      const preamp = ctx.createGain();
      preamp.gain.value =
        (snap.phaseInvert ? -1 : 1) * Math.pow(10, (snap.eqBypassed ? 0 : snap.effectivePreampDb) / 20);
      preamp.connect(filters[0]);
      preampGainRef.current = preamp;
    }

    const ctx = audioCtxRef.current;
    const entryNode =
      preampGainRef.current ||
      eqFiltersRef.current[0] ||
      loudnessNormGainRef.current ||
      masterGainRef.current;

    if (ctx && entryNode && htmlAudioRef.current && !mediaSourceRef.current) {
      try {
        htmlAudioRef.current.crossOrigin = 'anonymous';
        const srcNode = ctx.createMediaElementSource(htmlAudioRef.current);
        srcNode.connect(entryNode);
        mediaSourceRef.current = srcNode;
      } catch {
        // Fallback transparent sans Web Audio si CORS tiers restrictif
      }
    }

    if (ctx && entryNode && uploadPreviewAudioRef.current && !previewMediaSourceRef.current) {
      try {
        uploadPreviewAudioRef.current.crossOrigin = 'anonymous';
        const prevNode = ctx.createMediaElementSource(uploadPreviewAudioRef.current);
        prevNode.connect(entryNode);
        previewMediaSourceRef.current = prevNode;
      } catch {
        // Ignore
      }
    }

    if (audioCtxRef.current.state === 'suspended' || (audioCtxRef.current.state as string) === 'interrupted') {
      audioCtxRef.current.resume().catch(() => { });
    }
  }, [computeTrackLoudnessGain, spatialNodesRef]);
  ensureAudioGraphRef.current = initAudioContext;

  // --- Ajustement automatique du gain de normalisation (-14.0 LUFS) à chaque changement de chanson ---
  useEffect(() => {
    const targetNormGain = computeTrackLoudnessGain(currentTrack.lufsMasterLevel);
    if (loudnessNormGainRef.current && audioCtxRef.current) {
      const now = audioCtxRef.current.currentTime;
      loudnessNormGainRef.current.gain.cancelScheduledValues(now);
      loudnessNormGainRef.current.gain.setTargetAtTime(targetNormGain, now, 0.015);
    }
    if (htmlAudioRef.current) {
      if (mediaSourceRef.current) {
        htmlAudioRef.current.volume = 1;
      } else {
        const normScalar = Math.min(1.15, Math.max(0.45, targetNormGain));
        htmlAudioRef.current.volume = Math.max(
          0,
          Math.min(1, (masterVolume / 100) * normScalar)
        );
      }
    }
  }, [currentTrack.id, currentTrack.lufsMasterLevel, masterVolume, computeTrackLoudnessGain]);

  const handleChangeMasterVolume = useCallback(
    (vol: number) => {
      const clamped = Math.max(0, Math.min(100, vol));
      setMasterVolume(clamped);
      if (masterGainRef.current && audioCtxRef.current) {
        const now = audioCtxRef.current.currentTime;
        masterGainRef.current.gain.cancelScheduledValues(now);
        masterGainRef.current.gain.setTargetAtTime(
          clamped / 100,
          now,
          0.01
        );
      }
      const normScalar = Math.min(
        1.15,
        Math.max(0.45, computeTrackLoudnessGain(currentTrack.lufsMasterLevel))
      );
      if (htmlAudioRef.current) {
        htmlAudioRef.current.volume = mediaSourceRef.current
          ? 1
          : Math.max(0, Math.min(1, (clamped / 100) * normScalar));
      }
      if (uploadPreviewAudioRef.current) {
        uploadPreviewAudioRef.current.volume = previewMediaSourceRef.current
          ? 1
          : Math.max(0, Math.min(1, (clamped / 100) * normScalar));
      }
      if (externalPlayerRef.current?.setVolume) {
        externalPlayerRef.current.setVolume(Math.round(clamped));
      }
    },
    [computeTrackLoudnessGain, currentTrack.lufsMasterLevel]
  );

  const getAudioSpectrumData = useCallback(() => {
    const analyser = analyserNodeRef.current;
    const fftBins = fftBinsRef.current;
    const floatBins = floatFreqBinsRef.current;
    const timeBins = timeDomainBinsRef.current;
    if (!analyser || !fftBins || !timeBins) return null;
    analyser.getByteFrequencyData(fftBins as Uint8Array<ArrayBuffer>);
    if (floatBins) {
      analyser.getFloatFrequencyData(floatBins as Float32Array<ArrayBuffer>);
    }
    analyser.getByteTimeDomainData(timeBins as Uint8Array<ArrayBuffer>);
    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < timeBins.length; i++) {
      const centered = (timeBins[i] - 128) / 128;
      const abs = Math.abs(centered);
      if (abs > peak) peak = abs;
      sumSq += centered * centered;
    }
    const rms = Math.sqrt(sumSq / timeBins.length);
    const rmsDb = rms > 0.0001 ? Math.max(-60, 20 * Math.log10(rms)) : -60;
    const peakDb = peak > 0.0001 ? Math.max(-60, 20 * Math.log10(peak)) : -60;
    return {
      bins: fftBins,
      floatDbBins: floatBins ?? undefined,
      rmsDb,
      peakDb,
      gainReductionDb: loudnessCompressorRef.current?.reduction ?? 0,
      sampleRate: audioCtxRef.current?.sampleRate ?? 48000,
      fftSize: analyser.fftSize,
    };
  }, []);

  // --- Synthétiseur Iso-Loudness (-14.0 LUFS constant entre tous les titres et modes Drop/Full) ---
  const triggerSynthNote = useCallback(
    (
      freq: number,
      step: number,
      dropActive: boolean,
      customNotes?: number[],
      trackBpm = 118
    ) => {
      const ctx = audioCtxRef.current;
      if (!ctx || ctx.state !== 'running') return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const subOsc = ctx.createOscillator();
      const noteGain = ctx.createGain();
      const subGain = ctx.createGain();

      let targetFreq = freq;
      if (customNotes && customNotes.length > 0) {
        targetFreq = customNotes[step % customNotes.length];
      } else {
        const scaleMultipliers = [1, 1.2, 1.333, 1.5, 1.6, 2];
        const mult = scaleMultipliers[step % scaleMultipliers.length];
        targetFreq = freq * mult * (step % 4 === 0 ? 0.5 : 1);
      }
      // Bornage sécurisé de la fréquence fondamentale pour garantir un équilibre spectral constant
      const safeFreq = Math.max(95, Math.min(587.33, targetFreq));

      osc.type = dropActive ? 'sawtooth' : 'triangle';
      subOsc.type = 'sine';
      osc.frequency.setValueAtTime(safeFreq, now);
      subOsc.frequency.setValueAtTime(safeFreq * 0.5, now);

      // Compensation RMS exacte entre l'onde en dents de scie (Drop) et l'onde triangulaire (Full)
      // + Courbe Iso-Sonie (Fletcher-Munson) pour que les notes aiguës et graves aient le même volume perçu
      const synthHeadroomScalar = 0.32;
      const waveformRmsNorm = (dropActive ? 0.165 : 0.215) * synthHeadroomScalar;
      const isoLoudnessFreqComp = Math.max(
        0.78,
        Math.min(1.22, Math.pow(240 / safeFreq, 0.22))
      );
      const normalizedPeakGain = waveformRmsNorm * isoLoudnessFreqComp;

      // Durée d'enveloppe indexée sur le tempo pour éviter l'accumulation d'énergie sur les BPM rapides
      const stepDurationSec = Math.max(0.22, Math.min(0.35, (60 / Math.max(80, trackBpm)) * 0.42));

      noteGain.gain.setValueAtTime(0.001, now);
      noteGain.gain.linearRampToValueAtTime(normalizedPeakGain, now + 0.035);
      noteGain.gain.exponentialRampToValueAtTime(0.001, now + stepDurationSec);

      // Niveau de sub-basse constant et équilibré
      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.linearRampToValueAtTime(0.11 * synthHeadroomScalar, now + 0.035);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + stepDurationSec);

      osc.connect(noteGain);
      subOsc.connect(subGain);

      const destinationNode =
        preampGainRef.current ||
        eqFiltersRef.current[0] ||
        loudnessNormGainRef.current ||
        loudnessCompressorRef.current ||
        masterGainRef.current ||
        ctx.destination;

      noteGain.connect(destinationNode);
      subGain.connect(destinationNode);

      osc.start(now);
      subOsc.start(now);
      osc.stop(now + stepDurationSec + 0.02);
      subOsc.stop(now + stepDurationSec + 0.02);
    },
    []
  );

  const lastLoadedTrackIdRef = useRef<string | null>(null);
  /** URL logique distante actuellement chargée sur <audio> (même si promue en Blob RAM local) -> zéro rechargement réseau intempestif. */
  const loadedLogicalAudioUrlRef = useRef<string | null>(null);
  /** Dernier horodatage fluide connu (pour détection anti-saut et reprise à la milliseconde près). */
  const lastGoodPlaybackRef = useRef<{ trackId: string; timeSec: number; wallMs: number } | null>(null);
  /** Horodatage du dernier seek volontaire / changement de piste / boucle Drop. */
  const lastIntentionalSeekAtMsRef = useRef<number>(0);
  const stallRecoveryCountRef = useRef<number>(0);

  // --- Synchronize Active Audio Engine (Tampon RAM anti-sauts, zéro double chargement, zéro reload au changement volume/EQ) ---
  useEffect(() => {
    const audio = htmlAudioRef.current;
    if (!audio) return;

    const isPremiumOrAdmin = authUser?.role === 'ADMIN' || authEffectivePlanId !== 'FREE';
    const targetUrl = resolveTrackAudioUrlForQuality(
      currentTrack,
      effectiveStreamingQualityTier,
      isPremiumOrAdmin
    );
    if (!targetUrl) {
      audio.pause();
      return;
    }

    const desiredHref = resolveComparableMediaUrl(targetUrl);
    const isAlreadyLoadedLogically =
      loadedLogicalAudioUrlRef.current === desiredHref &&
      Boolean(audio.src) &&
      (audio.src === desiredHref || audio.src.startsWith('blob:'));

    if (!isAlreadyLoadedLogically) {
      const sameTrackSwitch = lastLoadedTrackIdRef.current === currentTrack.id;
      const liveClockSec = usePlaybackClockStore.getState().currentTime;
      const resumeSec =
        sameTrackSwitch && Number.isFinite(audio.currentTime) && audio.currentTime > 0
          ? audio.currentTime
          : sameTrackSwitch && Number.isFinite(liveClockSec) && liveClockSec > 0
            ? liveClockSec
            : currentTime;
      lastLoadedTrackIdRef.current = currentTrack.id;
      loadedLogicalAudioUrlRef.current = desiredHref;
      stallRecoveryCountRef.current = 0;
      lastIntentionalSeekAtMsRef.current = Date.now();
      lastGoodPlaybackRef.current = {
        trackId: currentTrack.id,
        timeSec: resumeSec,
        wallMs: Date.now(),
      };
      pendingSeekSecRef.current = resumeSec;

      // Si le titre est déjà intégralement tamponné en RAM (préchargé ou déjà écouté), lecture locale immédiate 0 coupure !
      const cachedRamBlobUrl = getCachedRamBlobUrl(targetUrl);
      audio.src = cachedRamBlobUrl || targetUrl;
      try {
        if (audio.readyState >= 1) {
          audio.currentTime = resumeSec;
          pendingSeekSecRef.current = null;
        }
      } catch {
        // Appliqué dans loadedmetadata via pendingSeekSecRef
      }
    } else {
      lastLoadedTrackIdRef.current = currentTrack.id;
    }

    // Tamponnage complet en arrière-plan vers la RAM + préchargement du titre suivant dès que le courant est sécurisé
    const isOnlineNow =
      !(typeof navigator !== 'undefined' && navigator.onLine === false) &&
      streamTracker.isEffectivelyOnline();
    if (isPlaying && isOnlineNow && !isPreviewingUploadDropRef.current) {
      void prefetchTrackToRamBuffer(targetUrl).then((readyBlob) => {
        if (!readyBlob) return;
        // Précharger en silence la piste suivante pour des transitions 100 % fluides sans micro-coupure
        const albumTracks = currentAlbum?.tracks || [];
        const nextTrackInAlbum =
          albumTracks.length > 1
            ? albumTracks[(safeTrackIdx + 1) % albumTracks.length]
            : catalogue.length > 1
              ? catalogue[(safeAlbumIdx + 1) % catalogue.length]?.tracks?.[0]
              : undefined;
        if (nextTrackInAlbum && nextTrackInAlbum.id !== currentTrack.id) {
          const nextUrl = resolveTrackAudioUrlForQuality(
            nextTrackInAlbum,
            effectiveStreamingQualityTier,
            isPremiumOrAdmin
          );
          if (nextUrl) {
            void prefetchTrackToRamBuffer(nextUrl, { isNextTrackPrewarm: true });
          }
        }
      });
    }

    if (isPlaying && !isPreviewingUploadDropRef.current) {
      initAudioContext();
      const targetNormGain = computeTrackLoudnessGain(currentTrack.lufsMasterLevel);
      audio.volume = mediaSourceRef.current
        ? 1
        : Math.max(0, Math.min(1, (masterVolume / 100) * Math.min(1.15, Math.max(0.45, targetNormGain))));

      // Politique stricte hors-connexion : AUCUNE chanson ne peut jouer sans réseau
      // SAUF si elle a été téléchargée et déchiffrée depuis le coffre DRP2 avant la perte de connexion.
      const isNetworkOffline =
        (typeof navigator !== 'undefined' && navigator.onLine === false) ||
        !streamTracker.isEffectivelyOnline();
      if (isNetworkOffline) {
        if (!currentTrack.downloadedOffline) {
          try {
            audio.pause();
            if (audio.src && !audio.src.startsWith('blob:')) {
              audio.removeAttribute('src');
              audio.load();
            }
          } catch {
            // Ignore pause/reset error
          }
          setIsPlaying(false);
          pushNotification(
            'Hors connexion',
            `Connexion requise pour lire « ${currentTrack.title} ». Seuls vos titres téléchargés avant la coupure sont jouables hors ligne.`,
            'COMMUNITY',
            currentTrack.id
          );
          return;
        }
        openDecryptedOfflineTrackUrl(currentTrack.id, currentUser.id)
          .then((decrypted) => {
            if (!htmlAudioRef.current) return;
            if (!decrypted) {
              try {
                htmlAudioRef.current.pause();
                htmlAudioRef.current.removeAttribute('src');
                htmlAudioRef.current.load();
              } catch {
                // Ignore pause/reset error
              }
              setIsPlaying(false);
              pushNotification(
                'Titre indisponible hors ligne',
                `« ${currentTrack.title} » n’est pas présent dans votre coffre hors-ligne. Reconnectez-vous pour l’écouter.`,
                'COMMUNITY',
                currentTrack.id
              );
              return;
            }
            if (activeOfflineRevokeRef.current) {
              activeOfflineRevokeRef.current();
            }
            activeOfflineRevokeRef.current = decrypted.revoke;
            htmlAudioRef.current.src = decrypted.blobUrl;
            pendingSeekSecRef.current = currentTime;
            const p = htmlAudioRef.current.play();
            if (p && typeof p.catch === 'function') {
              p.catch(() => {
                setIsPlaying(false);
              });
            }
          })
          .catch(() => {
            try {
              audio.pause();
            } catch {
              // Ignore
            }
            setIsPlaying(false);
            pushNotification(
              'Hors connexion',
              `Impossible de lire « ${currentTrack.title} » sans connexion internet.`,
              'COMMUNITY',
              currentTrack.id
            );
          });
        return;
      }

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(async (err: unknown) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;

          // Politique Autoplay navigateur : armer la reprise instantanée sur le Drop au tout premier geste utilisateur
          if (err instanceof DOMException && err.name === 'NotAllowedError') {
            autoplayPendingGestureRef.current = true;
            const dropTarget = isDropMode ? currentTrack.dropStart || 0 : currentTime;
            pendingSeekSecRef.current = dropTarget;
            setIsPlaying(false);
            return;
          }

          // 1. Tenter le coffre hors-ligne chiffré DRP2 (auto-destructeur si altéré / expiré / mauvais compte)
          try {
            const decrypted = await openDecryptedOfflineTrackUrl(currentTrack.id, currentUser.id);
            if (decrypted && htmlAudioRef.current) {
              if (activeOfflineRevokeRef.current) {
                activeOfflineRevokeRef.current();
              }
              activeOfflineRevokeRef.current = decrypted.revoke;
              htmlAudioRef.current.src = decrypted.blobUrl;
              pendingSeekSecRef.current = currentTime;
              await htmlAudioRef.current.play();
              return;
            }
          } catch {
            // Coffre hors-ligne indisponible ou expiré
          }

          // 2. Fallback blob IndexedDB local (uploads locaux)
          const freshUrl = await getPersistentAudioBlobUrl(currentTrack.id);
          if (freshUrl && htmlAudioRef.current) {
            htmlAudioRef.current.src = freshUrl;
            pendingSeekSecRef.current = currentTime;
            const retryPromise = htmlAudioRef.current.play();
            if (retryPromise && typeof retryPromise.catch === 'function') {
              retryPromise.catch(() => {
                setIsPlaying(false);
              });
            }
            return;
          }

          // 3. Erreur réseau transparente (fin des bips synthétiques 8-bit !)
          setIsPlaying(false);
          pushNotification(
            'Source audio indisponible',
            `Impossible de lire « ${currentTrack.title} ». Vérifiez votre connexion ou réessayez.`,
            'COMMUNITY',
            currentTrack.id
          );
        });
      }
    } else {
      audio.pause();
    }
  }, [
    isPlaying,
    currentTrack.id,
    currentTrack.audioUrl,
    currentTrack.title,
    currentTrack.downloadedOffline,
    currentTrack.lufsMasterLevel,
    effectiveStreamingQualityTier,
    authEffectivePlanId,
    authUser?.role,
    initAudioContext,
    computeTrackLoudnessGain,
    pushNotification,
  ]);

  // --- Coupure immédiate si perte de connexion sur un titre NON téléchargé hors ligne ---
  useEffect(() => {
    const handleConnectionLost = () => {
      if (!currentTrack.downloadedOffline) {
        if (htmlAudioRef.current) {
          try {
            htmlAudioRef.current.pause();
            loadedLogicalAudioUrlRef.current = null;
            if (htmlAudioRef.current.src) {
              htmlAudioRef.current.removeAttribute('src');
              htmlAudioRef.current.load();
            }
          } catch {
            // Ignore
          }
        }
        setIsPlaying(false);
        pushNotification(
          'Connexion perdue',
          `Lecture mise en pause : « ${currentTrack.title} » n’a pas été téléchargé hors ligne.`,
          'COMMUNITY',
          currentTrack.id
        );
      }
    };
    window.addEventListener('offline', handleConnectionLost);
    return () => window.removeEventListener('offline', handleConnectionLost);
  }, [currentTrack.id, currentTrack.title, currentTrack.downloadedOffline, pushNotification]);

  // --- Arrêt immédiat de l'audio dès que la session n'est plus authentifiée ---
  useEffect(() => {
    if (!isAuthAccessGranted) {
      autoplayLaunchedRef.current = false;
      autoplayPendingGestureRef.current = false;
      loadedLogicalAudioUrlRef.current = null;
      clearRamAudioBuffers();
      setIsPlaying(false);
      if (htmlAudioRef.current) {
        try {
          htmlAudioRef.current.pause();
        } catch {
          // Ignore pause error
        }
      }
    }
  }, [isAuthAccessGranted]);

  // --- Sauvegarde continue de la position exacte pour reprise après F5 / MAJ (zéro re-render 1 Hz) ---
  const flushPlaybackResumeSnapshot = useCallback(() => {
    if (!isAuthAccessGranted || !currentTrack?.id) return;
    const clockState = usePlaybackClockStore.getState();
    const liveAudioSec =
      htmlAudioRef.current &&
      Number.isFinite(htmlAudioRef.current.currentTime) &&
      htmlAudioRef.current.currentTime > 0
        ? htmlAudioRef.current.currentTime
        : clockState.clockVersion > 0
          ? clockState.currentTime
          : currentTime;
    patchResumeState({
      trackId: currentTrack.id,
      albumId: currentAlbum?.id,
      currentTimeSec: Math.max(0, Math.round(liveAudioSec * 10) / 10),
      isDropMode,
      wasPlaying: isPlaying,
    });
  }, [isAuthAccessGranted, currentTrack?.id, currentAlbum?.id, currentTime, isDropMode, isPlaying]);

  useEffect(() => {
    if (!isAuthAccessGranted || !currentTrack?.id || !isPlaying) return;
    const intervalId = window.setInterval(() => {
      flushPlaybackResumeSnapshot();
    }, 8000);
    return () => window.clearInterval(intervalId);
  }, [isAuthAccessGranted, currentTrack?.id, isPlaying, flushPlaybackResumeSnapshot]);

  useEffect(() => {
    if (!isAuthAccessGranted) return;
    flushPlaybackResumeSnapshot();
  }, [isAuthAccessGranted, currentTrack?.id, isDropMode, isPlaying, flushPlaybackResumeSnapshot]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onFlush = () => flushPlaybackResumeSnapshot();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushPlaybackResumeSnapshot();
    };
    window.addEventListener('pagehide', onFlush);
    window.addEventListener('beforeunload', onFlush);
    window.addEventListener(DROP_SAVE_RESUME_EVENT, onFlush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', onFlush);
      window.removeEventListener('beforeunload', onFlush);
      window.removeEventListener(DROP_SAVE_RESUME_EVENT, onFlush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [flushPlaybackResumeSnapshot]);

  // --- Auto-play automatique (respecte la position exacte restaurée après F5, sinon démarre sur le Drop) ---
  useEffect(() => {
    if (autoplayLaunchedRef.current) return;
    if (!isAuthAccessGranted || appView !== 'PLAYER' || !currentTrack.audioUrl || isPreviewingUploadDropRef.current) return;

    autoplayLaunchedRef.current = true;
    const savedSnap = initialResumeRef.current;
    const hasExactResume = Boolean(
      savedSnap &&
        savedSnap.trackId === currentTrack.id &&
        typeof savedSnap.currentTimeSec === 'number' &&
        Number.isFinite(savedSnap.currentTimeSec) &&
        savedSnap.currentTimeSec >= 0
    );

    const shouldStartAtDrop = hasExactResume
      ? Boolean(savedSnap?.isDropMode)
      : !isProAccount || playbackPrefs.defaultStartMode !== 'FULL_NONSTOP';
    const targetStartSec = hasExactResume
      ? Math.max(0, Math.min(Math.max(1, currentTrack.duration - 1), savedSnap!.currentTimeSec!))
      : shouldStartAtDrop
        ? currentTrack.dropStart || 0
        : 0;

    setIsDropMode(shouldStartAtDrop);
    setCurrentTime(targetStartSec);
    pendingSeekSecRef.current = targetStartSec;
    usePlaybackClockStore.getState().setClock(targetStartSec, currentTrack.duration);
    // Le Drop est un aperçu en boucle (hors comptage stream) : active=true uniquement hors mode Drop
    manualSessionRef.current = {
      trackId: currentTrack.id,
      active: !shouldStartAtDrop,
      listenedSeconds: 0,
      playCountedAtOneSec: false,
      ecgValidatedAt30Sec: false,
      sessionPointsEarned: 0,
    };
    if (shouldStartAtDrop) {
      setLastEcgValidationMsg(
        'Aperçu Drop en boucle (hors stream) • Cliquez sur Play pour écouter le titre entier dès 0:00'
      );
    }
    // Respecte la pause explicite lors d'une reprise sur lecture entière après F5/MAJ
    const shouldResumePlaying =
      hasExactResume && !shouldStartAtDrop && savedSnap?.wasPlaying === false
        ? false
        : true;
    setIsPlaying(shouldResumePlaying);
  }, [
    isAuthAccessGranted,
    appView,
    currentTrack.id,
    currentTrack.audioUrl,
    currentTrack.dropStart,
    currentTrack.duration,
    isProAccount,
    playbackPrefs.defaultStartMode,
  ]);

  // --- Reprise immédiate sur le Drop au tout premier geste si le navigateur a bloqué l'autoplay ---
  useEffect(() => {
    const unlockAutoplayOnFirstGesture = (ev: Event) => {
      if (!autoplayPendingGestureRef.current) return;
      if (!isAuthAccessGranted || appView !== 'PLAYER' || isPreviewingUploadDropRef.current) return;
      const targetEl = ev.target as HTMLElement | null;
      if (targetEl?.closest?.('.play-btn-main')) {
        autoplayPendingGestureRef.current = false;
        return;
      }
      autoplayPendingGestureRef.current = false;

      const shouldStartAtDrop =
        !isProAccount || playbackPrefs.defaultStartMode !== 'FULL_NONSTOP';
      const targetStartSec = shouldStartAtDrop ? currentTrack.dropStart || 0 : 0;

      initAudioContext();
      setIsDropMode(shouldStartAtDrop);
      setCurrentTime(targetStartSec);
      pendingSeekSecRef.current = targetStartSec;
      manualSessionRef.current = {
        trackId: currentTrack.id,
        active: !shouldStartAtDrop,
        listenedSeconds: 0,
        playCountedAtOneSec: false,
        ecgValidatedAt30Sec: false,
        sessionPointsEarned: 0,
      };

      const audio = htmlAudioRef.current;
      if (audio && currentTrack.audioUrl) {
        try {
          if (audio.readyState >= 1) {
            audio.currentTime = targetStartSec;
            pendingSeekSecRef.current = null;
          }
        } catch {
          // Appliqué dans loadedmetadata
        }
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            // Géré par l'effet principal
          });
        }
      }
      setIsPlaying(true);
    };

    window.addEventListener('pointerdown', unlockAutoplayOnFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', unlockAutoplayOnFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', unlockAutoplayOnFirstGesture, { capture: true, passive: true });

    return () => {
      window.removeEventListener('pointerdown', unlockAutoplayOnFirstGesture, { capture: true });
      window.removeEventListener('keydown', unlockAutoplayOnFirstGesture, { capture: true });
      window.removeEventListener('touchstart', unlockAutoplayOnFirstGesture, { capture: true });
    };
  }, [
    isAuthAccessGranted,
    appView,
    currentTrack.id,
    currentTrack.audioUrl,
    currentTrack.dropStart,
    initAudioContext,
    isProAccount,
    playbackPrefs.defaultStartMode,
  ]);

  // --- Écouteurs natifs <audio> toujours actifs (loadedmetadata, durationchange, ended, timeupdate, anti-saut & anti-stall) ---
  useEffect(() => {
    const activeAudioEl = htmlAudioRef.current;
    if (!activeAudioEl || !currentTrack.audioUrl) return;

    const isPremiumOrAdmin = authUser?.role === 'ADMIN' || authEffectivePlanId !== 'FREE';
    const currentResolvedUrl =
      resolveTrackAudioUrlForQuality(
        currentTrack,
        effectiveStreamingQualityTier,
        isPremiumOrAdmin
      ) || currentTrack.audioUrl;

    let bufferingBadgeTimer: number | null = null;
    let stallRecoveryTimer: number | null = null;

    const clearStallTimers = () => {
      if (bufferingBadgeTimer !== null) {
        window.clearTimeout(bufferingBadgeTimer);
        bufferingBadgeTimer = null;
      }
      if (stallRecoveryTimer !== null) {
        window.clearTimeout(stallRecoveryTimer);
        stallRecoveryTimer = null;
      }
      usePlaybackClockStore.getState().setBuffering(false);
    };

    const handoverToRamOrRecover = async (recoverAtSec: number) => {
      const el = htmlAudioRef.current;
      if (!el || !isPlaying || isPreviewingUploadDropRef.current) return;
      const isOfflineNow =
        (typeof navigator !== 'undefined' && navigator.onLine === false) ||
        !streamTracker.isEffectivelyOnline();
      if (isOfflineNow && !currentTrack.downloadedOffline) return;

      // 1. Si le Blob RAM est déjà prêt (ou en cours de fin de téléchargement), bascule transparente locale (0 coupure !)
      let ramBlobUrl = getCachedRamBlobUrl(currentResolvedUrl);
      if (!ramBlobUrl) {
        const inFlight = getInFlightRamPrefetch(currentResolvedUrl);
        if (inFlight) {
          ramBlobUrl = await inFlight;
        }
      }
      if (ramBlobUrl && el.src !== ramBlobUrl && lastLoadedTrackIdRef.current === currentTrack.id) {
        lastIntentionalSeekAtMsRef.current = Date.now();
        pendingSeekSecRef.current = recoverAtSec;
        loadedLogicalAudioUrlRef.current = resolveComparableMediaUrl(currentResolvedUrl);
        el.src = ramBlobUrl;
        try {
          if (el.readyState >= 1) {
            el.currentTime = recoverAtSec;
            pendingSeekSecRef.current = null;
          }
        } catch {
          // Appliqué sur loadedmetadata
        }
        const p = el.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
        clearStallTimers();
        return;
      }

      // 2. Sinon reprise propre sur le flux distant à la seconde exacte (max 3 tentatives, jamais de saut en avant)
      if (stallRecoveryCountRef.current >= 3) return;
      stallRecoveryCountRef.current += 1;
      lastIntentionalSeekAtMsRef.current = Date.now();
      pendingSeekSecRef.current = recoverAtSec;
      try {
        el.load();
        const p = el.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch {
        // Ignore recovery error
      }
    };

    const syncMetadata = () => {
      if (pendingSeekSecRef.current !== null && Number.isFinite(activeAudioEl.duration) && activeAudioEl.duration > 0) {
        const clampedSeek = Math.max(0, Math.min(activeAudioEl.duration - 0.25, pendingSeekSecRef.current));
        lastIntentionalSeekAtMsRef.current = Date.now();
        try {
          activeAudioEl.currentTime = clampedSeek;
        } catch {
          // Ignore seek error
        }
        lastGoodPlaybackRef.current = {
          trackId: currentTrack.id,
          timeSec: clampedSeek,
          wallMs: Date.now(),
        };
        pendingSeekSecRef.current = null;
      }

      const rawDuration = activeAudioEl.duration;
      if (Number.isFinite(rawDuration) && rawDuration > 0) {
        const exactDuration = Math.round(rawDuration);
        const safeDropStart = Math.min(
          currentTrack.dropStart,
          Math.max(0, exactDuration - 10)
        );
        const safeDropDuration = Math.min(
          currentTrack.dropDuration,
          Math.max(5, exactDuration - safeDropStart)
        );

        usePlaybackClockStore.getState().setClock(activeAudioEl.currentTime || 0, rawDuration);

        if (
          currentTrack.duration !== exactDuration ||
          currentTrack.dropStart !== safeDropStart ||
          currentTrack.dropDuration !== safeDropDuration
        ) {
          setCatalogue((prev) =>
            prev.map((alb, aIdx) =>
              aIdx === safeAlbumIdx
                ? {
                  ...alb,
                  tracks: alb.tracks.map((t, tIdx) =>
                    tIdx === safeTrackIdx
                      ? {
                        ...t,
                        duration: exactDuration,
                        dropStart: safeDropStart,
                        dropDuration: safeDropDuration,
                      }
                      : t
                  ),
                }
                : alb
            )
          );
        }
      }
    };

    const handleEnded = () => {
      // Un Drop est une boucle d'aperçu stricte : il ne dépasse jamais sa boucle et ne passe pas au titre suivant
      if (isDropMode) {
        const dropStart = Math.max(0, currentTrack.dropStart || 0);
        activeAudioEl.currentTime = dropStart;
        setCurrentTime(dropStart);
        usePlaybackClockStore.getState().setClock(dropStart, currentTrack.duration);
        const loopPromise = activeAudioEl.play();
        if (loopPromise && typeof loopPromise.catch === 'function') {
          loopPromise.catch(() => {});
        }
        return;
      }
      if (isRepeatOne) {
        activeAudioEl.currentTime = 0;
        setCurrentTime(0);
        usePlaybackClockStore.getState().resetClock(currentTrack.duration);
        const repeatPromise = activeAudioEl.play();
        if (repeatPromise && typeof repeatPromise.catch === 'function') {
          repeatPromise.catch(() => {});
        }
        return;
      }
      const tracksLen = currentAlbum?.tracks?.length || 1;
      const isLastTrackInAlbum = safeTrackIdx + 1 >= tracksLen;
      if (!isRepeatAll && !isShuffle && isLastTrackInAlbum && playbackPrefs.chainingMode === 'STOP_AT_END') {
        setIsPlaying(false);
        setCurrentTime(0);
        usePlaybackClockStore.getState().resetClock(currentTrack.duration);
        return;
      }
      if (!isRepeatAll && !isShuffle && isLastTrackInAlbum && catalogue.length <= 1) {
        setIsPlaying(false);
        setCurrentTime(0);
        return;
      }
      navigateTrack(1);
    };

    const handleNativeTimeUpdate = () => {
      if (Number.isFinite(activeAudioEl.currentTime) && Number.isFinite(activeAudioEl.duration)) {
        const nowMs = Date.now();
        const curSec = activeAudioEl.currentTime;
        const durSec = activeAudioEl.duration;

        // Dès que la lecture progresse fluidement, purger tout pendingSeek obsolète pour éviter tout saut sur durationchange
        if (pendingSeekSecRef.current !== null && curSec > 0.35 && !activeAudioEl.paused) {
          pendingSeekSecRef.current = null;
        }

        // Verrouillage strict de la boucle Drop : ne jamais dépasser dropEnd (retour instantané à dropStart)
        if (isDropMode && durSec > 0) {
          const dropStart = Math.max(0, Math.min(currentTrack.dropStart || 0, Math.max(0, durSec - 2)));
          const dropEnd = Math.min(durSec, dropStart + Math.max(5, currentTrack.dropDuration || 30));
          if (curSec >= dropEnd - 0.08 || curSec < dropStart - 0.5) {
            lastIntentionalSeekAtMsRef.current = nowMs;
            try {
              activeAudioEl.currentTime = dropStart;
            } catch {
              // Ignore seek error
            }
            lastGoodPlaybackRef.current = { trackId: currentTrack.id, timeSec: dropStart, wallMs: nowMs };
            setCurrentTime(dropStart);
            usePlaybackClockStore.getState().setClock(dropStart, durSec);
            return;
          }
        } else if (durSec > 0 && !activeAudioEl.paused) {
          // Garde anti-saut (ex: coupure Range OGG/OPUS faisant sauter 10s -> 24s)
          const prevGood = lastGoodPlaybackRef.current;
          const isRecentIntentionalSeek = nowMs - lastIntentionalSeekAtMsRef.current < 1400;
          if (prevGood && prevGood.trackId === currentTrack.id) {
            const jumpCheck = detectSpuriousForwardJump({
              prevTimeSec: prevGood.timeSec,
              nextTimeSec: curSec,
              elapsedWallMs: Math.max(0, nowMs - prevGood.wallMs),
              isIntentionalSeek: isRecentIntentionalSeek,
              isDropMode,
              durationSec: durSec,
            });
            if (jumpCheck.jumped) {
              const ramBlob = getCachedRamBlobUrl(currentResolvedUrl);
              if (ramBlob && activeAudioEl.src !== ramBlob) {
                void handoverToRamOrRecover(jumpCheck.recoverToSec);
                return;
              }
              lastIntentionalSeekAtMsRef.current = nowMs;
              try {
                activeAudioEl.currentTime = jumpCheck.recoverToSec;
              } catch {
                // Ignore seek error
              }
              lastGoodPlaybackRef.current = {
                trackId: currentTrack.id,
                timeSec: jumpCheck.recoverToSec,
                wallMs: nowMs,
              };
              usePlaybackClockStore.getState().setClock(jumpCheck.recoverToSec, durSec);
              return;
            }
          }
          lastGoodPlaybackRef.current = { trackId: currentTrack.id, timeSec: curSec, wallMs: nowMs };
        }

        let bufferedEnd = 0;
        if (activeAudioEl.buffered.length > 0) {
          bufferedEnd = activeAudioEl.buffered.end(activeAudioEl.buffered.length - 1);
        }
        usePlaybackClockStore.getState().setClock(curSec, durSec, bufferedEnd);
      }
    };

    const handleBufferingOrStall = () => {
      if (!isPlaying || activeAudioEl.paused || activeAudioEl.ended) return;
      if (bufferingBadgeTimer === null) {
        bufferingBadgeTimer = window.setTimeout(() => {
          usePlaybackClockStore.getState().setBuffering(true);
        }, 550);
      }
      if (stallRecoveryTimer === null) {
        stallRecoveryTimer = window.setTimeout(() => {
          stallRecoveryTimer = null;
          const recoverAt =
            lastGoodPlaybackRef.current?.trackId === currentTrack.id
              ? lastGoodPlaybackRef.current.timeSec
              : Number.isFinite(activeAudioEl.currentTime)
                ? activeAudioEl.currentTime
                : 0;
          void handoverToRamOrRecover(recoverAt);
        }, 2200);
      }
    };

    const handlePlayingOrCanPlay = () => {
      clearStallTimers();
      stallRecoveryCountRef.current = 0;
    };

    const handleAudioMediaError = () => {
      if (!isPlaying) return;
      const recoverAt =
        lastGoodPlaybackRef.current?.trackId === currentTrack.id
          ? lastGoodPlaybackRef.current.timeSec
          : Number.isFinite(activeAudioEl.currentTime)
            ? activeAudioEl.currentTime
            : 0;
      void handoverToRamOrRecover(recoverAt);
    };

    activeAudioEl.addEventListener('loadedmetadata', syncMetadata);
    activeAudioEl.addEventListener('durationchange', syncMetadata);
    activeAudioEl.addEventListener('ended', handleEnded);
    activeAudioEl.addEventListener('timeupdate', handleNativeTimeUpdate);
    activeAudioEl.addEventListener('waiting', handleBufferingOrStall);
    activeAudioEl.addEventListener('stalled', handleBufferingOrStall);
    activeAudioEl.addEventListener('playing', handlePlayingOrCanPlay);
    activeAudioEl.addEventListener('canplay', handlePlayingOrCanPlay);
    activeAudioEl.addEventListener('error', handleAudioMediaError);

    return () => {
      clearStallTimers();
      activeAudioEl.removeEventListener('loadedmetadata', syncMetadata);
      activeAudioEl.removeEventListener('durationchange', syncMetadata);
      activeAudioEl.removeEventListener('ended', handleEnded);
      activeAudioEl.removeEventListener('timeupdate', handleNativeTimeUpdate);
      activeAudioEl.removeEventListener('waiting', handleBufferingOrStall);
      activeAudioEl.removeEventListener('stalled', handleBufferingOrStall);
      activeAudioEl.removeEventListener('playing', handlePlayingOrCanPlay);
      activeAudioEl.removeEventListener('canplay', handlePlayingOrCanPlay);
      activeAudioEl.removeEventListener('error', handleAudioMediaError);
    };
  }, [
    currentTrack.id,
    currentTrack.audioUrl,
    currentTrack.masterAudioUrl,
    currentTrack.audioVariants,
    currentTrack.downloadedOffline,
    currentTrack.duration,
    currentTrack.dropStart,
    currentTrack.dropDuration,
    effectiveStreamingQualityTier,
    authEffectivePlanId,
    authUser?.role,
    isPlaying,
    safeAlbumIdx,
    safeTrackIdx,
    currentAlbum?.tracks?.length,
    catalogue.length,
    isRepeatOne,
    isRepeatAll,
    isDropMode,
    isShuffle,
    playbackPrefs.chainingMode,
  ]);

  // Exclusion mutuelle audio stricte : coupe net le lecteur principal si un autre son démarre
  useEffect(() => {
    return globalAudioCoordinator.register('MAIN_PLAYER', () => {
      setIsPlaying(false);
      if (htmlAudioRef.current) {
        try { htmlAudioRef.current.pause(); } catch { }
      }
      if (synthIntervalRef.current) {
        window.clearInterval(synthIntervalRef.current);
        synthIntervalRef.current = null;
      }
    });
  }, [htmlAudioRef]);

  useEffect(() => {
    if (isPlaying) {
      globalAudioCoordinator.claim('MAIN_PLAYER');
    }
  }, [isPlaying]);

  const seekAllEngines = useCallback(
    (targetTime: number) => {
      const clamped = Math.max(0, Number.isFinite(targetTime) ? targetTime : 0);
      const nowMs = Date.now();
      lastIntentionalSeekAtMsRef.current = nowMs;
      lastGoodPlaybackRef.current = {
        trackId: currentTrack.id,
        timeSec: clamped,
        wallMs: nowMs,
      };
      setCurrentTime(clamped);
      usePlaybackClockStore.getState().setClock(clamped, currentTrack.duration || 0);
      if (currentTrack.audioUrl && htmlAudioRef.current) {
        // Si le Blob RAM est déjà prêt alors qu'on était sur le flux HTTP, bascule instantanée pour un seek sans latence
        const isPremiumOrAdmin = authUser?.role === 'ADMIN' || authEffectivePlanId !== 'FREE';
        const resolvedUrl =
          resolveTrackAudioUrlForQuality(
            currentTrack,
            effectiveStreamingQualityTier,
            isPremiumOrAdmin
          ) || currentTrack.audioUrl;
        const ramBlob = getCachedRamBlobUrl(resolvedUrl);
        if (ramBlob && htmlAudioRef.current.src !== ramBlob) {
          loadedLogicalAudioUrlRef.current = resolveComparableMediaUrl(resolvedUrl);
          pendingSeekSecRef.current = clamped;
          htmlAudioRef.current.src = ramBlob;
          if (isPlaying) {
            const p = htmlAudioRef.current.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          }
          return;
        }
        if (htmlAudioRef.current.readyState >= 1) {
          htmlAudioRef.current.currentTime = clamped;
          pendingSeekSecRef.current = null;
        } else {
          pendingSeekSecRef.current = clamped;
        }
      }
    },
    [
      currentTrack,
      effectiveStreamingQualityTier,
      authEffectivePlanId,
      authUser?.role,
      isPlaying,
    ]
  );

  const applySmoothCrossfadeRamp = useCallback(
    (targetBpm?: number) => {
      if (playbackPrefs.crossfadeSec <= 0 || !masterGainRef.current || !audioCtxRef.current) return;
      const ctx = audioCtxRef.current;
      const now = ctx.currentTime;
      const targetGain = masterVolume / 100;
      const beatSec = targetBpm && targetBpm > 40 ? 60 / targetBpm : 0.5;
      const rawFade = Math.min(2.8, playbackPrefs.crossfadeSec * 0.45);
      const fadeDur = playbackPrefs.bpmSyncCrossfade
        ? Math.max(0.25, Math.round(rawFade / beatSec) * beatSec)
        : rawFade;
      masterGainRef.current.gain.cancelScheduledValues(now);
      masterGainRef.current.gain.setValueAtTime(targetGain * 0.24, now);
      masterGainRef.current.gain.linearRampToValueAtTime(targetGain, now + fadeDur);
    },
    [playbackPrefs.crossfadeSec, playbackPrefs.bpmSyncCrossfade, masterVolume]
  );

  // --- Select Specific Track Index within Active Album ---
  const handleSelectTrackIndex = useCallback(
    (nextT: number) => {
      const tracksLen = currentAlbum?.tracks?.length || 0;
      if (tracksLen === 0) return;
      const clampedT = ((nextT % tracksLen) + tracksLen) % tracksLen;
      const targetTrack = currentAlbum?.tracks?.[clampedT];
      if (!targetTrack) return;

      initAudioContext();
      finalizeListeningSessionOnZap();
      applySmoothCrossfadeRamp(targetTrack.bpm);

      const fullNonStop = isProAccount && playbackPrefs.defaultStartMode === 'FULL_NONSTOP';
      const startSec = fullNonStop
        ? playbackPrefs.autoTrimSilence && targetTrack.duration > 12
          ? 1
          : 0
        : targetTrack.dropStart;

      setTrackIdx(clampedT);
      setIsDropMode(!fullNonStop);
      setCurrentTime(startSec);
      usePlaybackClockStore.getState().setClock(startSec, targetTrack.duration);

      manualSessionRef.current = {
        trackId: targetTrack.id,
        active: fullNonStop,
        listenedSeconds: 0,
        playCountedAtOneSec: false,
        ecgValidatedAt30Sec: false,
        sessionPointsEarned: 0,
      };
      if (!fullNonStop) {
        setLastEcgValidationMsg(
          'Aperçu Drop en boucle (hors stream) • Cliquez sur Play pour écouter le titre entier dès 0:00'
        );
      }

      const isOfflineNow =
        (typeof navigator !== 'undefined' && navigator.onLine === false) ||
        !streamTracker.isEffectivelyOnline();
      if (isOfflineNow && !targetTrack.downloadedOffline) {
        setTrackIdx(clampedT);
        setIsPlaying(false);
        if (htmlAudioRef.current) {
          try {
            htmlAudioRef.current.pause();
          } catch {
            // Ignore
          }
        }
        pushNotification(
          'Hors connexion',
          `« ${targetTrack.title} » nécessite une connexion internet (non téléchargé hors ligne).`,
          'COMMUNITY',
          targetTrack.id
        );
        return;
      }

      if (targetTrack.audioUrl && htmlAudioRef.current) {
        const isPremiumOrAdmin = authUser?.role === 'ADMIN' || authEffectivePlanId !== 'FREE';
        const resolvedTargetUrl =
          resolveTrackAudioUrlForQuality(
            targetTrack,
            effectiveStreamingQualityTier,
            isPremiumOrAdmin
          ) || targetTrack.audioUrl;
        const desiredHref = resolveComparableMediaUrl(resolvedTargetUrl);
        lastIntentionalSeekAtMsRef.current = Date.now();
        lastGoodPlaybackRef.current = {
          trackId: targetTrack.id,
          timeSec: startSec,
          wallMs: Date.now(),
        };
        if (loadedLogicalAudioUrlRef.current !== desiredHref) {
          lastLoadedTrackIdRef.current = targetTrack.id;
          loadedLogicalAudioUrlRef.current = desiredHref;
          stallRecoveryCountRef.current = 0;
          pendingSeekSecRef.current = startSec;
          const cachedBlob = getCachedRamBlobUrl(resolvedTargetUrl);
          htmlAudioRef.current.src = cachedBlob || resolvedTargetUrl;
        } else {
          htmlAudioRef.current.currentTime = startSec;
        }
      }
      setIsPlaying(true);
    },
    [
      currentAlbum,
      isProAccount,
      initAudioContext,
      finalizeListeningSessionOnZap,
      applySmoothCrossfadeRamp,
      playbackPrefs.defaultStartMode,
      playbackPrefs.autoTrimSilence,
      pushNotification,
    ]
  );

  // --- Select Specific Album Index in 3D Cover Flow or Central Hub ---
  const handleSelectAlbumIndex = useCallback(
    (nextA: number, specificTrackIdx = 0, startFullPlay?: boolean) => {
      const albumsLen = catalogue.length;
      if (albumsLen === 0) return;
      const clampedA = ((nextA % albumsLen) + albumsLen) % albumsLen;
      const targetAlbum = catalogue[clampedA];
      if (!targetAlbum || targetAlbum.tracks.length === 0) return;
      const clampedT = Math.min(specificTrackIdx, targetAlbum.tracks.length - 1);
      const targetTrack = targetAlbum.tracks[clampedT];

      initAudioContext();
      finalizeListeningSessionOnZap();
      applySmoothCrossfadeRamp(targetTrack.bpm);

      const effectiveFullPlay =
        isProAccount &&
        (startFullPlay !== undefined
          ? startFullPlay
          : playbackPrefs.defaultStartMode === 'FULL_NONSTOP');
      const startSec = effectiveFullPlay
        ? playbackPrefs.autoTrimSilence && targetTrack.duration > 12
          ? 1
          : 0
        : targetTrack.dropStart;

      setAlbumIdx(clampedA);
      setTrackIdx(clampedT);
      setIsDropMode(!effectiveFullPlay);
      setCurrentTime(startSec);
      usePlaybackClockStore.getState().setClock(startSec, targetTrack.duration);

      manualSessionRef.current = {
        trackId: targetTrack.id,
        active: effectiveFullPlay,
        listenedSeconds: 0,
        playCountedAtOneSec: false,
        ecgValidatedAt30Sec: false,
        sessionPointsEarned: 0,
      };
      if (!effectiveFullPlay) {
        setLastEcgValidationMsg(
          'Aperçu Drop en boucle (hors stream) • Cliquez sur Play pour écouter le titre entier dès 0:00'
        );
      }

      const isOfflineNow =
        (typeof navigator !== 'undefined' && navigator.onLine === false) ||
        !streamTracker.isEffectivelyOnline();
      if (isOfflineNow && !targetTrack.downloadedOffline) {
        setAlbumIdx(clampedA);
        setTrackIdx(clampedT);
        setIsPlaying(false);
        if (htmlAudioRef.current) {
          try {
            htmlAudioRef.current.pause();
          } catch {
            // Ignore
          }
        }
        pushNotification(
          'Hors connexion',
          `« ${targetTrack.title} » nécessite une connexion internet (non téléchargé hors ligne).`,
          'COMMUNITY',
          targetTrack.id
        );
        return;
      }

      if (targetTrack.audioUrl && htmlAudioRef.current) {
        const isPremiumOrAdmin = authUser?.role === 'ADMIN' || authEffectivePlanId !== 'FREE';
        const resolvedTargetUrl =
          resolveTrackAudioUrlForQuality(
            targetTrack,
            effectiveStreamingQualityTier,
            isPremiumOrAdmin
          ) || targetTrack.audioUrl;
        const desiredHref = resolveComparableMediaUrl(resolvedTargetUrl);
        lastIntentionalSeekAtMsRef.current = Date.now();
        lastGoodPlaybackRef.current = {
          trackId: targetTrack.id,
          timeSec: startSec,
          wallMs: Date.now(),
        };
        if (loadedLogicalAudioUrlRef.current !== desiredHref) {
          lastLoadedTrackIdRef.current = targetTrack.id;
          loadedLogicalAudioUrlRef.current = desiredHref;
          stallRecoveryCountRef.current = 0;
          pendingSeekSecRef.current = startSec;
          const cachedBlob = getCachedRamBlobUrl(resolvedTargetUrl);
          htmlAudioRef.current.src = cachedBlob || resolvedTargetUrl;
        } else {
          htmlAudioRef.current.currentTime = startSec;
        }
      }
      setIsPlaying(true);
    },
    [
      catalogue,
      isProAccount,
      initAudioContext,
      finalizeListeningSessionOnZap,
      applySmoothCrossfadeRamp,
      playbackPrefs.defaultStartMode,
      playbackPrefs.autoTrimSilence,
      pushNotification,
    ]
  );

  // --- Navigate Track (Règle Spotify > 3s sur Précédent + Shuffle sans répétition immédiate) ---
  const navigateTrack = useCallback(
    (dir: 1 | -1) => {
      const tracksLen = currentAlbum?.tracks?.length || 0;
      if (tracksLen === 0) return;

      // Règle standard Spotify : "Précédent" au-delà de 3s ramène au début du morceau en cours
      const activeAudioCur =
        htmlAudioRef.current && Number.isFinite(htmlAudioRef.current.currentTime)
          ? htmlAudioRef.current.currentTime
          : currentTime;
      if (dir === -1 && !isDropMode && activeAudioCur > 3) {
        seekAllEngines(0);
        return;
      }

      if (tracksLen === 1) {
        const albumsLen = catalogue.length;
        if (albumsLen <= 1) return;
        let nextA = (safeAlbumIdx + dir + albumsLen) % albumsLen;
        if (isShuffle && albumsLen > 1) {
          const candidates = catalogue.map((_, idx) => idx).filter((idx) => idx !== safeAlbumIdx);
          nextA = candidates[Math.floor(Math.random() * candidates.length)];
        }
        handleSelectAlbumIndex(nextA, 0);
        return;
      }

      let nextT = (safeTrackIdx + dir + tracksLen) % tracksLen;
      if (isShuffle && tracksLen > 1) {
        const candidates = (currentAlbum?.tracks || [])
          .map((_, idx) => idx)
          .filter((idx) => idx !== safeTrackIdx);
        nextT = candidates[Math.floor(Math.random() * candidates.length)];
      }
      handleSelectTrackIndex(nextT);
    },
    [
      currentAlbum,
      catalogue,
      safeAlbumIdx,
      safeTrackIdx,
      isShuffle,
      isDropMode,
      currentTime,
      seekAllEngines,
      handleSelectAlbumIndex,
      handleSelectTrackIndex,
    ]
  );

  // --- Navigate Album (Axe X : Swipe Horizontal 3D Cover Flow Gauche/Droite entre les projets principaux) ---
  const navigateAlbum = useCallback(
    (dir: 1 | -1) => {
      const albumsLen = catalogue.length;
      if (albumsLen === 0) return;

      let nextA = (safeAlbumIdx + dir + albumsLen) % albumsLen;
      if (isShuffle && albumsLen > 1) {
        const candidates = catalogue.map((_, idx) => idx).filter((idx) => idx !== safeAlbumIdx);
        nextA = candidates[Math.floor(Math.random() * candidates.length)];
      }
      handleSelectAlbumIndex(nextA, 0);
    },
    [catalogue, safeAlbumIdx, isShuffle, handleSelectAlbumIndex]
  );

  // --- Silent Playback Timer, 30s ECG Validation & Anti-Fraud Shield (Zéro effet de bord dans setState !) ---
  useEffect(() => {
    if (!isPlaying || isPreviewingUploadDropRef.current) return;
    const timer = window.setInterval(() => {
      const audio = htmlAudioRef.current;
      const hasActiveAudio = Boolean(currentTrack.audioUrl && audio);
      const actualCur =
        hasActiveAudio && audio && Number.isFinite(audio.currentTime)
          ? audio.currentTime
          : usePlaybackClockStore.getState().currentTime + 1;
      const actualDur =
        hasActiveAudio && audio && Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : currentTrack.duration;

      const dropStart = Math.max(0, currentTrack.dropStart || 0);
      const dropEnd = Math.min(actualDur, dropStart + Math.max(5, currentTrack.dropDuration || 30));
      if (isDropMode) {
        if (actualCur >= dropEnd - 0.1 || actualCur < dropStart - 0.5) {
          seekAllEngines(dropStart);
        } else if (!hasActiveAudio) {
          usePlaybackClockStore.getState().setClock(Math.min(dropEnd, actualCur), actualDur);
        }
        return;
      }

      if (!isDropMode) {
        // Auto-arme proprement la session d'écoute si la lecture intégrale a repris (F5, file d'attente ou hors-ligne)
        if (!manualSessionRef.current.active || manualSessionRef.current.trackId !== currentTrack.id) {
          manualSessionRef.current = {
            trackId: currentTrack.id,
            active: true,
            listenedSeconds: 0,
            playCountedAtOneSec: false,
            ecgValidatedAt30Sec: false,
            sessionPointsEarned: 0,
          };
        }

        // Ne pas compter les secondes si un élément audio réel est explicitement en pause/buffering
        const isAudioActuallyPaused = Boolean(
          hasActiveAudio && audio && audio.paused && audio.readyState > 0
        );
        if (isAudioActuallyPaused) {
          return;
        }

        manualSessionRef.current.listenedSeconds += 1;
        const listenedSec = manualSessionRef.current.listenedSeconds;
        // Seuil unifié client/serveur pour pistes courtes < 60s
        const requiredSec =
          currentTrack.duration < 60
            ? Math.max(10, Math.round(currentTrack.duration * 0.75))
            : 30;

        if (listenedSec < requiredSec && !manualSessionRef.current.ecgValidatedAt30Sec) {
          if (masterVolume <= 0) {
            setLastEcgValidationMsg(
              `REJET MUTE STREAMING (Volume 0%) : L'écoute en cours (${listenedSec}s) vaudra 0.0 ECG.`
            );
          } else {
            const activePass =
              GABON_PASS_SPECS[subscriptionPass] ||
              GABON_PASS_SPECS.FREEMIUM_PUB;
            setLastEcgValidationMsg(
              `Audit ECG en cours : ${listenedSec}s / ${requiredSec}s consécutives (${activePass.shortLabel})`
            );
          }
        }

        if (
          listenedSec >= requiredSec &&
          !manualSessionRef.current.ecgValidatedAt30Sec
        ) {
          manualSessionRef.current.ecgValidatedAt30Sec = true;
          manualSessionRef.current.playCountedAtOneSec = true;
          const trackId = currentTrack.id;

          // Vérification mission sponsorisée : UNIQUEMENT sur un contenu explicitement sponsorisé
          const activeCampaigns = getSponsorCampaigns('ACTIVE');
          const targetCampaign = activeCampaigns.find(
            (c) => c.status === 'ACTIVE' && c.targetTrackId === trackId
          );

          const isSponsoredPlay = Boolean(
            targetCampaign && !hasUserCompletedCampaign(currentUser.id, targetCampaign.id)
          );

          if (isSponsoredPlay && targetCampaign) {
            const rewardResult = validateAndRewardMission({
              userId: currentUser.id,
              campaignId: targetCampaign.id,
              trackId,
              durationPlayedSeconds: listenedSec,
            });

            if (rewardResult.success) {
              pushNotification(
                'Mission Sponsorisée Validée',
                `+${targetCampaign.rewardPerMission} Jetons offerts par ${targetCampaign.targetArtistName || 'le Label'} crédités !`,
                'CERTIFICATION',
                trackId
              );
            }
          }

          const prevDailyCount = dailyUserTrackPlaysRef.current[trackId] || 0;
          const ecgAudit = evaluateEcgStreamValidation({
            trackDurationSec: currentTrack.duration,
            consecutiveListenedSec: listenedSec,
            masterVolumePct: masterVolume,
            passType: subscriptionPass,
            playsOfThisTrackTodayByUser: prevDailyCount,
            roboticLoopHoursWithoutInteraction: listenedSec / 3600,
            offlineCacheAgeDays: 0,
          });

          setLastEcgValidationMsg(
            isSponsoredPlay
              ? `${ecgAudit.statusMessage} • Tag SPONSORED_STREAM (hors pool organique BUGADA)`
              : ecgAudit.statusMessage
          );

          const isValidListen = ecgAudit.countedInChartsAndCerts && ecgAudit.ecgEarned > 0;
          if (isValidListen) {
            dailyUserTrackPlaysRef.current[trackId] = prevDailyCount + 1;

            streamTracker.trackAction('play', trackId, {
              userId: currentUser.id,
              durationPlayedSeconds: listenedSec,
              ecgValue: ecgAudit.ecgEarned,
              subscriptionPass,
              networkOperator,
              masterVolumePct: masterVolume,
              deviceFingerprint: getOrCreateDeviceFingerprint(),
              listenedOffline: !streamTracker.isEffectivelyOnline(),
              streamCategory: isSponsoredPlay ? 'SPONSORED_STREAM' : 'ORGANIC_STREAM',
              campaignId: isSponsoredPlay ? targetCampaign?.id : undefined,
            });

            recordUserAndTrackStats(trackId, {
              addValidatedPlay: true,
              addValidatedEcgWeight: isSponsoredPlay ? 0 : ecgAudit.ecgEarned,
              pointsDelta: isSponsoredPlay ? 0 : ecgAudit.ecgEarned * 0.35,
            });

            // Crédit serveur officiel des Points d'Utilisation DROP (écoutes organiques uniquement)
            if (!isSponsoredPlay) {
              const liveToken = useAuthStore.getState().accessToken;
              void earnDropPoints({
                accessToken: liveToken,
                actionCode: 'TRACK_FULL_LISTEN',
                targetId: trackId,
                detailLabel: currentTrack.title,
                listenSeconds: Math.round(listenedSec),
              });
              if (currentTrack.artist) {
                void earnDropPoints({
                  accessToken: liveToken,
                  actionCode: 'NEW_ARTIST_DISCOVERY',
                  targetId: currentTrack.artist,
                  detailLabel: currentTrack.artist,
                });
              }
            }
          }
        }
      }

      // Transition fin de piste (hors updater setState pur !)
      if ((audio && currentTrack.audioUrl && audio.ended) || (!hasActiveAudio && actualCur >= actualDur)) {
        const trackId = currentTrack.id;
        const session = manualSessionRef.current;

        if (isRepeatOne) {
          const loopNum = currentTrack.consecutiveLoops + 1;
          let loopPointsDelta = 0;
          if (loopNum === 13) loopPointsDelta = -0.5;
          else if (loopNum <= 12) {
            let rawEarned = 0.5;
            if (loopNum === 10) rawEarned += 0.25;
            const remainingCap = Math.max(0, 4 - session.sessionPointsEarned);
            loopPointsDelta = Math.min(rawEarned, remainingCap);
            session.sessionPointsEarned += loopPointsDelta;
          }

          streamTracker.trackAction('loop', trackId, {
            userId: currentUser.id,
            loopCount: 1,
            durationPlayedSeconds: currentTrack.duration,
            pointsDelta: loopPointsDelta,
            retentionPct: 100,
            subscriptionPass,
            networkOperator,
            masterVolumePct: masterVolume,
          });

          recordUserAndTrackStats(trackId, {
            addListenSeconds: currentTrack.duration,
            addLoop: true,
            currentConsecutiveLoop: loopNum,
            pointsDelta: loopPointsDelta,
            newRetentionSessionPct: 100,
          });

          manualSessionRef.current = {
            trackId,
            active: true,
            listenedSeconds: 0,
            playCountedAtOneSec: false,
            ecgValidatedAt30Sec: false,
            sessionPointsEarned: session.sessionPointsEarned,
          };
          seekAllEngines(0);
          return;
        }

        if (!isDropMode && session.active) {
          const remainingCap = Math.max(0, 4 - session.sessionPointsEarned);
          const earn = Math.min(0.25, remainingCap);
          session.sessionPointsEarned += earn;

          streamTracker.trackAction('complete', trackId, {
            userId: currentUser.id,
            durationPlayedSeconds: currentTrack.duration,
            pointsDelta: earn,
            retentionPct: 100,
            subscriptionPass,
            networkOperator,
            masterVolumePct: masterVolume,
          });

          recordUserAndTrackStats(trackId, {
            addListenSeconds: currentTrack.duration,
            pointsDelta: earn,
            newRetentionSessionPct: 100,
          });
          manualSessionRef.current.active = false;
          manualSessionRef.current.listenedSeconds = 0;
        }

        const isLastTrack = safeTrackIdx + 1 >= (currentAlbum?.tracks?.length || 1);
        if (playbackPrefs.chainingMode === 'STOP_AT_END' && !isRepeatAll) {
          setIsPlaying(false);
          setCurrentTime(0);
          usePlaybackClockStore.getState().resetClock(actualDur);
          return;
        }

        if (
          playbackPrefs.chainingMode === 'CATALOGUE_NONSTOP' &&
          !isShuffle &&
          isLastTrack &&
          catalogue.length > 1
        ) {
          handleSelectAlbumIndex((safeAlbumIdx + 1) % catalogue.length, 0);
          return;
        }

        if (!isRepeatAll && !isShuffle && isLastTrack) {
          setIsPlaying(false);
          setCurrentTime(0);
          usePlaybackClockStore.getState().resetClock(actualDur);
          return;
        }

        navigateTrack(1);
        return;
      }

      // Mise à jour isolée dans Zustand uniquement : zéro re-render racine à 1 Hz pendant l'écoute !
      usePlaybackClockStore.getState().setClock(actualCur, actualDur);
    }, 1000);
    return () => clearInterval(timer);
  }, [
    isPlaying,
    isDropMode,
    isRepeatOne,
    isRepeatAll,
    isShuffle,
    safeAlbumIdx,
    safeTrackIdx,
    currentAlbum?.tracks?.length,
    catalogue.length,
    playbackPrefs.chainingMode,
    currentTrack,
    currentUser.id,
    masterVolume,
    subscriptionPass,
    networkOperator,
    seekAllEngines,
    navigateTrack,
    handleSelectAlbumIndex,
    recordUserAndTrackStats,
    pushNotification,
  ]);

  // --- Raccourcis Clavier Globaux (Niveau Spotify/Deezer — jamais déclenchés dans un champ texte ; fin du hijack keydown !) ---
  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if (appViewRef.current !== 'PLAYER') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      switch (e.code) {
        case 'Space': {
          // Ne pas intercepter si le focus est déjà sur un bouton ou lien cliquable
          if (target && (target.tagName === 'BUTTON' || target.tagName === 'A')) return;
          e.preventDefault();
          handleCentralPlayToggle();
          break;
        }
        case 'ArrowRight': {
          if (e.shiftKey) {
            e.preventDefault();
            navigateTrack(1);
          } else {
            e.preventDefault();
            seekAllEngines(Math.min(currentTrack.duration || 0, currentTime + 5));
          }
          break;
        }
        case 'ArrowLeft': {
          if (e.shiftKey) {
            e.preventDefault();
            navigateTrack(-1);
          } else {
            e.preventDefault();
            seekAllEngines(Math.max(0, currentTime - 5));
          }
          break;
        }
        case 'ArrowUp': {
          e.preventDefault();
          handleChangeMasterVolume(Math.min(100, masterVolume + 5));
          break;
        }
        case 'ArrowDown': {
          e.preventDefault();
          handleChangeMasterVolume(Math.max(0, masterVolume - 5));
          break;
        }
        case 'KeyM': {
          e.preventDefault();
          if (masterVolume > 0) {
            mutedPrevVolumeRef.current = masterVolume;
            handleChangeMasterVolume(0);
          } else {
            handleChangeMasterVolume(mutedPrevVolumeRef.current || 85);
          }
          break;
        }
        case 'KeyS': {
          e.preventDefault();
          setIsShuffle((prev) => !prev);
          break;
        }
        case 'KeyR': {
          e.preventDefault();
          setRepeatMode((prev) => (prev + 1) % 3);
          break;
        }
        default:
          break;
      }
    };

    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [
    currentTime,
    currentTrack.duration,
    masterVolume,
    navigateTrack,
    seekAllEngines,
    handleChangeMasterVolume,
  ]);

  // --- MediaSession API Complète (Écran verrouillé, écouteurs Bluetooth, CarPlay/Android Auto) ---
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack?.id) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.labelName
          ? `${currentTrack.artist} • ${currentTrack.labelName}`
          : currentTrack.artist,
        album: currentTrack.album,
        artwork: currentTrack.cover
          ? [
              {
                src: currentTrack.cover,
                sizes: '512x512',
                type: inferArtworkMimeType(currentTrack.cover),
              },
            ]
          : [],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

      const setSafeHandler = (
        action: MediaSessionAction,
        handler: MediaSessionActionHandler | null
      ) => {
        try {
          navigator.mediaSession.setActionHandler(action, handler);
        } catch {
          // Action non supportée sur ce navigateur
        }
      };

      setSafeHandler('play', () => setIsPlaying(true));
      setSafeHandler('pause', () => setIsPlaying(false));
      setSafeHandler('stop', () => {
        setIsPlaying(false);
        seekAllEngines(0);
      });
      setSafeHandler('previoustrack', () => navigateTrack(-1));
      setSafeHandler('nexttrack', () => navigateTrack(1));
      setSafeHandler('seekbackward', (details) => {
        const offset = details.seekOffset ?? 10;
        seekAllEngines(Math.max(0, currentTime - offset));
      });
      setSafeHandler('seekforward', (details) => {
        const offset = details.seekOffset ?? 10;
        seekAllEngines(Math.min(currentTrack.duration || 0, currentTime + offset));
      });
      setSafeHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') {
          seekAllEngines(details.seekTime);
        }
      });

      if (
        typeof navigator.mediaSession.setPositionState === 'function' &&
        Number.isFinite(currentTrack.duration) &&
        currentTrack.duration > 0
      ) {
        navigator.mediaSession.setPositionState({
          duration: currentTrack.duration,
          playbackRate: 1,
          position: Math.max(0, Math.min(currentTrack.duration, currentTime)),
        });
      }
    } catch {
      // Ignore MediaSession browser quirk
    }
  }, [
    currentTrack.id,
    currentTrack.title,
    currentTrack.artist,
    currentTrack.labelName,
    currentTrack.album,
    currentTrack.cover,
    currentTrack.duration,
    isPlaying,
    currentTime,
    navigateTrack,
    seekAllEngines,
  ]);

  // Lancer la lecture complète depuis 0:00 (et activer la comptabilisation streaming réelle)
  const handlePlayFullTrackFromStart = useCallback(() => {
    autoplayPendingGestureRef.current = false;
    initAudioContext();
    setIsDropMode(false);
    seekAllEngines(0);
    manualSessionRef.current = {
      trackId: currentTrack.id,
      active: true,
      listenedSeconds: 0,
      playCountedAtOneSec: false,
      ecgValidatedAt30Sec: false,
      sessionPointsEarned: 0,
    };
    setIsPlaying(true);
  }, [initAudioContext, seekAllEngines, currentTrack.id]);

  // Bouton Play central :
  // - En mode Drop (aperçu boucle), cliquer Play lance TOUJOURS la chanson entière depuis 0:00 (comptée aux streams)
  // - En lecture entière, cliquer bascule normalement Pause / Reprise
  const handleCentralPlayToggle = () => {
    autoplayPendingGestureRef.current = false;
    initAudioContext();

    if (isDropMode) {
      setIsDropMode(false);
      seekAllEngines(0);
      manualSessionRef.current = {
        trackId: currentTrack.id,
        active: true,
        listenedSeconds: 0,
        playCountedAtOneSec: false,
        ecgValidatedAt30Sec: false,
        sessionPointsEarned: 0,
      };
      setIsPlaying(true);
      return;
    }

    if (isPlaying) {
      setIsPlaying(false);
      return;
    }

    if (currentTime >= currentTrack.duration - 2) {
      seekAllEngines(0);
    }
    if (!manualSessionRef.current.active || manualSessionRef.current.trackId !== currentTrack.id) {
      manualSessionRef.current = {
        trackId: currentTrack.id,
        active: true,
        listenedSeconds: 0,
        playCountedAtOneSec: false,
        ecgValidatedAt30Sec: false,
        sessionPointsEarned: 0,
      };
    }
    setIsPlaying(true);
  };

  // --- Silent Like Toggle (+0.25 pt counted silently in background + Offline-First) ---
  const toggleLike = (trackId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const currentlyLiked = !!likedTrackIds[trackId];
    const nextLiked = !currentlyLiked;

    setLikedTrackIds((prev) => ({
      ...prev,
      [trackId]: nextLiked,
    }));

    const pointsDelta = nextLiked ? 0.25 : -0.25;

    if (nextLiked && manualSessionRef.current.trackId === trackId) {
      manualSessionRef.current.sessionPointsEarned = Math.min(
        4,
        manualSessionRef.current.sessionPointsEarned + 0.25
      );
    }

    streamTracker.trackAction(nextLiked ? 'like' : 'unlike', trackId, {
      userId: currentUser.id,
      pointsDelta: nextLiked ? 0.25 : 0,
    });

    if (nextLiked) {
      void earnDropPoints({
        accessToken: useAuthStore.getState().accessToken,
        actionCode: 'LIKE_CONTENT',
        targetId: trackId,
      });
    }

    setCatalogue((prev) =>
      prev.map((alb) => ({
        ...alb,
        tracks: alb.tracks.map((t) => {
          if (t.id !== trackId) return t;
          return {
            ...t,
            likesCount: Math.max(0, t.likesCount + (nextLiked ? 1 : -1)),
            algoPoints: Math.max(0, Math.round((t.algoPoints + pointsDelta) * 100) / 100),
          };
        }),
      }))
    );

    setUsers((prevUsers) =>
      prevUsers.map((u) => {
        if (u.id !== currentUser.id) return u;
        const prevStat: UserTrackStat = u.trackStats[trackId] || {
          trackId,
          listenSeconds: 0,
          playsCount: 0,
          loopsCount: 0,
          maxConsecutiveLoops: 0,
          liked: false,
          pointsContributed: 0,
          lastListenedAt: 'il y a 1 m.',
        };
        return {
          ...u,
          totalLikes: Math.max(0, u.totalLikes + (nextLiked ? 1 : -1)),
          trackStats: {
            ...u.trackStats,
            [trackId]: {
              ...prevStat,
              liked: nextLiked,
              pointsContributed: Math.max(
                0,
                Math.round((prevStat.pointsContributed + pointsDelta) * 100) / 100
              ),
            },
          },
        };
      })
    );
  };

  // --- Toggle Offline Download Cache on Bottom-Right Button (Protocole QR Sécurisé) ---
  const handleToggleOfflineDownload = () => {
    const isCurrentlyDownloaded = Boolean(currentTrack.downloadedOffline);
    if (!isCurrentlyDownloaded) {
      if (subscriptionPass === 'FREEMIUM_PUB' || subscriptionPass === 'ESSAI_GRATUIT') {
        pushNotification(
          'Cache Hors-Ligne réservé aux Pass Mobile Money',
          'Activez un Pass 7 Jours (500 FCFA, max 25 titres) ou le Premium Mensuel (1 500 FCFA, illimité) pour écouter sans consommer votre forfait Internet.',
          'CERTIFICATION',
          currentTrack.id
        );
        setIsSubscriptionCheckoutOpen(true);
        return;
      }
      const downloadedCount = allTracksFlat.filter((t) => t.downloadedOffline).length;
      if (subscriptionPass === 'PASS_JOURNALIER' && downloadedCount >= 25) {
        pushNotification(
          'Plafond Pass 7 Jours atteint (25/25 titres)',
          'Passez au Premium Mensuel (1 500 FCFA) pour débloquer le téléchargement hors-ligne illimité.',
          'CERTIFICATION',
          currentTrack.id
        );
        setIsSubscriptionCheckoutOpen(true);
        return;
      }
      // Ouverture du flux sécurisé QR Code (Téléchargement exclusivement mobile)
      setIsQrDownloadModalOpen(true);
      return;
    }

    void removeOfflineTrackFromVault(currentTrack.id);
    setCatalogue((prev) =>
      prev.map((alb) => ({
        ...alb,
        tracks: alb.tracks.map((t) =>
          t.id === currentTrack.id ? { ...t, downloadedOffline: false } : t
        ),
      }))
    );
    pushNotification(
      'Morceau détruit du coffre DRM',
      `Le conteneur chiffré DRP2 de « ${currentTrack.title} » a été définitivement purgé de l’appareil.`,
      'CERTIFICATION',
      currentTrack.id
    );
    streamTracker.sync();
  };

  const handleDownloadConfirmedByQr = (ticket: QrDownloadTicket) => {
    setCatalogue((prev) =>
      prev.map((alb) => ({
        ...alb,
        tracks: alb.tracks.map((t) =>
          t.id === ticket.trackId ? { ...t, downloadedOffline: true } : t
        ),
      }))
    );
    pushNotification(
      'Téléchargement Mobile Autorisé',
      `Le titre « ${ticket.trackTitle} » est sauvegardé dans le stockage privé de votre application mobile.`,
      'CERTIFICATION',
      ticket.trackId
    );
    streamTracker.sync();
  };

  // --- Recommend Track / Share Lyric Excerpt into Community Feed ---
  const handleRecommendTrack = (
    trackId: string,
    commentOrExcerpt?: string,
    isLyricExcerpt?: boolean
  ) => {
    const targetTrack = allTracksFlat.find((t) => t.id === trackId);
    if (!targetTrack) return;

    const alreadyRec = !!recommendedTrackIds[trackId] && !isLyricExcerpt;
    setRecommendedTrackIds((prev) => ({
      ...prev,
      [trackId]: true,
    }));

    // Persistance réelle (en ligne & hors-ligne) du compteur de partages/recommandations vers Supabase
    if (!alreadyRec || isLyricExcerpt) {
      streamTracker.trackAction('recommend', trackId, {
        userId: currentUser.id,
        pointsDelta: isLyricExcerpt ? 0.45 : 0.35,
      });
      const liveToken = useAuthStore.getState().accessToken;
      void earnDropPoints({
        accessToken: liveToken,
        actionCode: 'SHARE_CONTENT',
        targetId: trackId,
        detailLabel: targetTrack.title,
      });
      if (commentOrExcerpt && commentOrExcerpt.trim().length >= 10) {
        void earnDropPoints({
          accessToken: liveToken,
          actionCode: 'COMMENT_CONSTRUCTIVE',
          targetId: trackId,
          detailLabel: targetTrack.title,
          commentLength: commentOrExcerpt.trim().length,
        });
      }
    }

    setCatalogue((prev) =>
      prev.map((alb) => ({
        ...alb,
        tracks: alb.tracks.map((t) => {
          if (t.id !== trackId) return t;
          const nextRecs = alreadyRec ? t.recommendationsCount : t.recommendationsCount + 1;
          const nextLyricsShares = isLyricExcerpt ? t.lyricsSharesCount + 1 : t.lyricsSharesCount;
          const nextPoints =
            Math.round((t.algoPoints + (isLyricExcerpt ? 0.45 : 0.35)) * 100) / 100;
          return {
            ...t,
            recommendationsCount: nextRecs,
            lyricsSharesCount: nextLyricsShares,
            algoPoints: nextPoints,
            lastActivityAgo: 'à l’instant',
          };
        }),
      }))
    );

    const recItem: CommunityRecommendationItem = {
      id: `rec-${Date.now()}`,
      trackId: targetTrack.id,
      trackTitle: targetTrack.title,
      trackArtist:
        targetTrack.featuringArtists && targetTrack.featuringArtists.length > 0
          ? `${targetTrack.artist} feat. ${targetTrack.featuringArtists.join(', ')}`
          : targetTrack.artist,
      trackCategory: targetTrack.category,
      cover: targetTrack.cover,
      artworkType: targetTrack.artworkType,
      userId: currentUser.id,
      userName: currentUser.name,
      userAvatar: currentUser.avatar,
      commentOrLyricExcerpt:
        commentOrExcerpt ||
        (isLyricExcerpt
          ? `Extrait de paroles partagé (${targetTrack.lyricistName})`
          : 'Recommandé à la communauté DROP'),
      isLyricExcerpt: Boolean(isLyricExcerpt),
      lyricistName: targetTrack.lyricistName,
      createdAt: 'à l’instant',
      boostPoints: isLyricExcerpt ? 0.45 : 0.35,
    };

    setCommunityRecommendations((prev) => [recItem, ...prev.slice(0, 29)]);
    pushNotification(
      isLyricExcerpt ? 'Extrait partagé' : 'Titre recommandé',
      `« ${targetTrack.title} » de ${targetTrack.artist} a été partagé dans le Fil.`,
      'COMMUNITY',
      targetTrack.id
    );
  };

  // --- Ventilation unifiée des points sociaux (+0,25 pt Like Reco, +0,30 pt Re-Drop, +0,50 pt Statut Vidéo, +0,10 pt Commentaire) ---
  const handleApplySocialPointsDelta = (
    trackId: string,
    pointsDelta: number,
    meta?: { recommendationsDelta?: number; entityKey?: string }
  ) => {
    const recDelta = meta?.recommendationsDelta ?? 0;
    if (pointsDelta === 0 && recDelta === 0) return;

    if (pointsDelta > 0) {
      streamTracker.trackAction('recommend', trackId, {
        userId: currentUser.id,
        pointsDelta,
      });
    }

    setCatalogue((prev) =>
      prev.map((alb) => ({
        ...alb,
        tracks: alb.tracks.map((t) => {
          if (t.id !== trackId) return t;
          return {
            ...t,
            recommendationsCount: Math.max(0, t.recommendationsCount + recDelta),
            algoPoints: Math.max(0, Math.round((t.algoPoints + pointsDelta) * 100) / 100),
            lastActivityAgo: 'à l’instant',
          };
        }),
      }))
    );

    if (pointsDelta !== 0) {
      setUsers((prevUsers) =>
        prevUsers.map((u) => {
          if (u.id !== currentUser.id) return u;
          const prevStat: UserTrackStat = u.trackStats[trackId] || {
            trackId,
            listenSeconds: 0,
            playsCount: 0,
            loopsCount: 0,
            maxConsecutiveLoops: 0,
            liked: false,
            pointsContributed: 0,
            lastListenedAt: 'à l’instant',
          };
          return {
            ...u,
            trackStats: {
              ...u.trackStats,
              [trackId]: {
                ...prevStat,
                pointsContributed: Math.max(
                  0,
                  Math.round((prevStat.pointsContributed + pointsDelta) * 100) / 100
                ),
              },
            },
          };
        })
      );
    }
  };

  // --- Subscribe / Unsubscribe to Artist ("+ S'abonner") ---
  const handleToggleSubscribeArtist = (artistName: string) => {
    const cleanName = artistName.trim();
    if (!cleanName) return;
    const isSub = !!subscribedArtists[cleanName];
    setSubscribedArtists((prev) => ({
      ...prev,
      [cleanName]: !isSub,
    }));
    setArtistSubscribers((prev) => {
      const currentCount = prev[cleanName] ?? 0;
      return {
        ...prev,
        [cleanName]: isSub ? Math.max(0, currentCount - 1) : currentCount + 1,
      };
    });
    if (!isSub) {
      void earnDropPoints({
        accessToken: useAuthStore.getState().accessToken,
        actionCode: 'FOLLOW_ARTIST',
        targetId: cleanName,
        detailLabel: cleanName,
      });
      pushNotification(
        `Abonnement activé`,
        `Vous suivez désormais les sorties de ${cleanName}.`,
        'COMMUNITY'
      );
    }
  };

  // --- Record Lyrics Open Engagement (Boosts Parolier Ranking) ---
  const handleRecordLyricsOpen = (trackId: string) => {
    setCatalogue((prev) =>
      prev.map((alb) => ({
        ...alb,
        tracks: alb.tracks.map((t) =>
          t.id === trackId
            ? {
              ...t,
              lyricsOpensCount: t.lyricsOpensCount + 1,
            }
            : t
        ),
      }))
    );
  };

  // --- Governance: Handshake Protocol & Escrow Dispute Resolution (Retroactive Recalculation) ---
  const handleConfirmCreditHandshake = useCallback(
    (
      trackId: string,
      roleKey?:
        | 'beatmakerStatus'
        | 'recordingEngineerStatus'
        | 'mixingEngineerStatus'
        | 'masteringEngineerStatus'
        | 'lyricistStatus'
    ) => {
      setCatalogue((prev) =>
        prev.map((alb) => ({
          ...alb,
          tracks: alb.tracks.map((t) => {
            if (t.id !== trackId) return t;
            const prevHs = t.creditHandshake;
            return {
              ...t,
              creditHandshake: {
                ...prevHs,
                status: 'VERIFIED',
                beatmakerStatus:
                  !roleKey || roleKey === 'beatmakerStatus'
                    ? 'VALIDATED'
                    : prevHs?.beatmakerStatus || 'VALIDATED',
                recordingEngineerStatus:
                  !roleKey || roleKey === 'recordingEngineerStatus'
                    ? 'VALIDATED'
                    : prevHs?.recordingEngineerStatus || 'VALIDATED',
                mixingEngineerStatus:
                  !roleKey || roleKey === 'mixingEngineerStatus'
                    ? 'VALIDATED'
                    : prevHs?.mixingEngineerStatus || 'VALIDATED',
                masteringEngineerStatus:
                  !roleKey || roleKey === 'masteringEngineerStatus'
                    ? 'VALIDATED'
                    : prevHs?.masteringEngineerStatus || 'VALIDATED',
                lyricistStatus:
                  !roleKey || roleKey === 'lyricistStatus'
                    ? 'VALIDATED'
                    : prevHs?.lyricistStatus || 'VALIDATED',
                confirmedByBeatmaker: true,
                confirmedByEngineer: true,
                confirmedByLyricist: true,
                confirmedByLabel: true,
                escrowFrozen: false,
                audit72hCompleted: true,
                dawAuditRequired: prevHs?.dawAuditRequired ?? false,
                qrCertificateHash:
                  prevHs?.qrCertificateHash ||
                  `GABON-ECG-SHA256-${trackId.toUpperCase()}-VERIFIED`,
              },
            };
          }),
        }))
      );
    },
    []
  );

  const handleOpenCreditDispute = useCallback((trackId: string, reason: string) => {
    setCatalogue((prev) =>
      prev.map((alb) => ({
        ...alb,
        tracks: alb.tracks.map((t) => {
          if (t.id !== trackId) return t;
          const prevHs = t.creditHandshake;
          return {
            ...t,
            creditHandshake: {
              ...prevHs,
              status: 'DISPUTED',
              beatmakerStatus: 'DISPUTED_ESCROW',
              confirmedByBeatmaker: false,
              confirmedByEngineer: prevHs?.confirmedByEngineer ?? true,
              confirmedByLyricist: prevHs?.confirmedByLyricist ?? true,
              confirmedByLabel: prevHs?.confirmedByLabel ?? true,
              disputeReason: reason,
              disputeOpenedAt: "À l'instant",
              escrowFrozen: true,
              audit72hCompleted: prevHs?.audit72hCompleted ?? true,
              dawAuditRequired: prevHs?.dawAuditRequired ?? false,
              qrCertificateHash:
                prevHs?.qrCertificateHash || `GABON-ECG-SHA256-${trackId.toUpperCase()}`,
            },
          };
        }),
      }))
    );
  }, []);

  const handleResolveCreditDispute = useCallback(
    (
      trackId: string,
      winnerName = 'Kvnz Beats',
      roleUpdated: 'BEATMAKER' | 'ENGINEER' | 'LYRICIST' = 'BEATMAKER'
    ) => {
      const cleanWinner = winnerName.trim() || 'Kvnz Beats';

      setCatalogue((prev) =>
        prev.map((alb) => ({
          ...alb,
          tracks: alb.tracks.map((t) => {
            if (t.id !== trackId) return t;
            const prevHs = t.creditHandshake;
            return {
              ...t,
              beatmakerName: roleUpdated === 'BEATMAKER' ? cleanWinner : t.beatmakerName,
              soundEngineerName:
                roleUpdated === 'ENGINEER' ? cleanWinner : t.soundEngineerName,
              mixingEngineerName:
                roleUpdated === 'ENGINEER' ? cleanWinner : t.mixingEngineerName,
              lyricistName: roleUpdated === 'LYRICIST' ? cleanWinner : t.lyricistName,
              creditHandshake: {
                ...prevHs,
                status: 'RESOLVED',
                beatmakerStatus: 'VALIDATED',
                recordingEngineerStatus: 'VALIDATED',
                mixingEngineerStatus: 'VALIDATED',
                masteringEngineerStatus: 'VALIDATED',
                lyricistStatus: 'VALIDATED',
                confirmedByBeatmaker: true,
                confirmedByEngineer: true,
                confirmedByLyricist: true,
                confirmedByLabel: true,
                disputeReason: undefined,
                escrowFrozen: false,
                audit72hCompleted: true,
                dawAuditRequired: false,
                retroactiveRecalcAppliedAt: new Date().toLocaleTimeString('fr-FR', {
                  hour: '2-digit',
                  minute: '2-digit',
                }),
                qrCertificateHash:
                  prevHs?.qrCertificateHash ||
                  `GABON-ECG-SHA256-${trackId.toUpperCase()}-RESOLVED`,
              },
            };
          }),
        }))
      );
    },
    []
  );


  // --- Toggle Track in Playlist ---
  const handleToggleInPlaylist = () => {
    setCatalogue((prev) =>
      prev.map((alb) => ({
        ...alb,
        tracks: alb.tracks.map((t) =>
          t.id === currentTrack.id ? { ...t, inPlaylist: !t.inPlaylist } : t
        ),
      }))
    );
  };

  const handleSeekFromPlayer = (targetSec: number) => {
    initAudioContext();
    setIsDropMode(false);
    if (!manualSessionRef.current.active) {
      manualSessionRef.current = {
        trackId: currentTrack.id,
        active: true,
        listenedSeconds: 0,
        playCountedAtOneSec: false,
        ecgValidatedAt30Sec: false,
        sessionPointsEarned: 0,
      };
    }
    seekAllEngines(targetSec);
  };

  // --- Auth Handlers ---
  const handleQuickEnter = (targetView: 'PLAYER' | 'ADMIN', role: 'USER' | 'ADMIN') => {
    if (authMode === 'REGISTER' && authName.trim() && authEmail.trim()) {
      const newUser: AppUser = {
        id: `u-${Date.now()}`,
        name: authName.trim(),
        email: authEmail.trim(),
        role,
        joinedAt: 'Aujourd’hui',
        avatar: authName
          .trim()
          .split(' ')
          .map((n) => n[0])
          .join('')
          .toUpperCase()
          .slice(0, 2),
        totalLikes: 0,
        totalListenSeconds: 0,
        totalValidatedPlays: 0,
        totalLoops: 0,
        trackStats: {},
      };
      setUsers((prev) => [newUser, ...prev]);
      setCurrentUser(newUser);
    }
    setAppView(targetView);
  };



  const drm = useAdminDrmSandbox();
  const analytics = useAdminAnalytics({
    allTracksFlat,
    artistSubscribers,
    categories,
    catalogue,
    trackRankMap,
    users,
  });
  const upload = useAdminUploadController({
    allTracksFlat,
    catalogue,
    categories,
    setCategories,
    setCatalogue,
    setAlbumIdx,
    setTrackIdx,
    setIsDropMode,
    setCurrentTime,
    setAdminMainTab,
    selectedTrackId: analytics.selectedTrackId,
    setSelectedTrackId: analytics.setSelectedTrackId,
    pushNotification,
    handleRegisterEntityInDb,
    setIsPlaying,
    initAudioContext,
    loudnessNormGainRef,
    audioCtxRef,
    computeTrackLoudnessGain,
    uploadPreviewAudioRef,
    masterVolume,
    stepCounterRef,
    triggerSynthNote,
  });

  useEffect(() => {
    isPreviewingUploadDropRef.current = upload.isPreviewingUploadDrop;
  }, [upload.isPreviewingUploadDrop]);

  const isCurrentLiked = !!likedTrackIds[currentTrack.id];
  const currentRankInfo = trackRankMap[currentTrack.id] || { rank: 4, delta: 3 };

  return {
    appView, setAppView, catalogue, setCatalogue, categories, setCategories,
    enableAwardsCeremony, setEnableAwardsCeremony, users, setUsers, currentUser, setCurrentUser,
    subscriptionPass, setSubscriptionPass, networkOperator, setNetworkOperator,
    lastEcgValidationMsg, syncSnapshot, albumIdx, setAlbumIdx, trackIdx, setTrackIdx,
    isPlaying, setIsPlaying, isDropMode, setIsDropMode, currentTime, setCurrentTime,
    likedTrackIds, recommendedTrackIds, subscribedArtists, artistSubscribers,
    communityRecommendations, isShuffle, setIsShuffle, repeatMode, setRepeatMode,
    masterVolume, eqGains, eqQFactors, eqBypassed, preampDb, effectivePreampDb, eqQFactor,
    autoHeadroom, phaseInvert, spatialConfig, playbackPrefs, userPlan, setUserPlan, manualSessionRef,
    authMode, setAuthMode, authName, setAuthName, authEmail, setAuthEmail,
    adminMainTab, setAdminMainTab, catalogueSubTab, setCatalogueSubTab,
    royaltyLedgerState, updateRoyaltySettings, resetRoyaltySettings, setHolderTaxStatus,
    closeRoyaltyPeriod, lastAdminSavedAt, isSavingAdmin, adBanners, setAdBanners,
    adBannerSettings, setAdBannerSettings, supabaseHealthMsg, entityDb,
    inlineNewEntityField, setInlineNewEntityField, inlineNewEntityValue, setInlineNewEntityValue,
    notifications, visibleNotifications, isAdminViewer, notificationPrefs, handleChangeNotificationPrefs,
    setNotifications, showNotificationsModal, setShowNotificationsModal,
    activeToast, setActiveToast, pushNotification, unreadNotificationsCount,
    markAllNotificationsRead, toggleNotificationRead, deleteNotification, clearReadNotifications,
    handleRegisterEntityInDb, handleDeleteEntityFromDb,
    sqlCopiedBanner, setSqlCopiedBanner, showSqlEditorModal, setShowSqlEditorModal,
    htmlAudioRef, uploadPreviewAudioRef, safeAlbumIdx, currentAlbum, safeTrackIdx, currentTrack,
    isRealtimeConnected, handleSaveAndSyncAllAdmin, refreshAllCloudData, allTracksFlat, royaltyLedger,
    trackRankMap, finalizeListeningSessionOnZap, handleChangeMasterVolume,
    handleChangeEqBand, handleChangeBandQ, handleApplyEqPreset, handleApplyPrecisionPreset, handleResetEq,
    handleToggleEqBypass, handleChangePreampDb, handleChangeEqQFactor,
    handleToggleAutoHeadroom, handleTogglePhaseInvert, handleChangeSpatialConfig, handleChangePlaybackPrefs,
    getAudioSpectrumData,
    seekAllEngines,
    handleSelectTrackIndex, handleSelectAlbumIndex, navigateTrack, navigateAlbum,
    handleCentralPlayToggle, handlePlayFullTrackFromStart, toggleLike, handleToggleOfflineDownload,
    isQrDownloadModalOpen, setIsQrDownloadModalOpen, handleDownloadConfirmedByQr,
    isSubscriptionCheckoutOpen, setIsSubscriptionCheckoutOpen,
    handleRecommendTrack, handleApplySocialPointsDelta, handleToggleSubscribeArtist, handleRecordLyricsOpen,
    handleConfirmCreditHandshake, handleOpenCreditDispute, handleResolveCreditDispute,
    handleToggleInPlaylist, handleSeekFromPlayer, handleQuickEnter,
    isCurrentLiked, currentRankInfo,
    ...drm,
    ...analytics,
    ...upload,
  };
}

export type ReturnTypeUseDropPlatformController = ReturnType<typeof useDropPlatformController>;
