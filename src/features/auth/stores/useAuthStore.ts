import { create } from 'zustand';
import type { UnifiedPlanId } from '../../../shared/constants/plans.config';
import { streamTracker } from '../../../services/offlineStreamTracker';
import { supabase } from '../../../services/cloud/supabaseCoreAndTypes';
import {
  TASTE_PROFILE_STORAGE_KEY,
  TASTE_STORAGE_KEY,
} from '../../social-feed/components/TasteOnboardingVibesModal';
import { purgeAllOfflineVaultTracks } from '../../downloads/services/offlineAudioVault.service';
import {
  loadAudioQualityPrefs,
  normalizeAudioQualityTier,
  saveAudioQualityPrefs,
} from '../../../shared/constants/audioQuality.config';

export type ClientUserRole = 'GUEST' | 'LISTENER' | 'ARTIST' | 'ADMIN';
export type AcousticEnergyChoice = 'CALM' | 'BALANCED' | 'EXPLOSIVE';
export type AudioQualityChoice =
  | 'FLAC_LOSSLESS'
  | 'OPUS_192'
  | 'OPUS_128'
  | 'OPUS_64'
  | 'DATA_SAVER_64K'
  | 'STANDARD_128K'
  | 'HIRES_256K';
export type DiscoveryModeChoice = 'LOCAL_SCENE' | 'BALANCED' | 'BLIND_DISCOVERY';

export interface UserPreferencesState {
  preferredGenres: string[];
  favoriteArtists: string[];
  acousticEnergy: AcousticEnergyChoice;
  preferredAudioQuality: AudioQualityChoice;
  discoveryMode: DiscoveryModeChoice;
}

export interface AuthSessionUser {
  id: string;
  email: string;
  displayName: string;
  username?: string | null;
  avatarUrl?: string | null;
  onboardingCompleted?: boolean;
  accountStatus?: 'ACTIVE' | 'DEACTIVATED' | 'RESTRICTED' | 'SUSPENDED';
  usernameUpdatedAtIso?: string | null;
  nextUsernameChangeAtIso?: string | null;
  canChangeUsername?: boolean;
  deactivatedAtIso?: string | null;
  preferences?: UserPreferencesState;
  role: Exclude<ClientUserRole, 'GUEST'>;
  isSuperAdminGod?: boolean;
  blueBadgeVerified?: boolean;
  blueBadgeStatus?: 'NONE' | 'PENDING' | 'ACTIVE';
}

export interface CompleteOnboardingPayload {
  displayName: string;
  username: string;
  avatarUrl: string;
  preferredGenres: string[];
  favoriteArtists: string[];
  acousticEnergy: AcousticEnergyChoice;
  preferredAudioQuality: AudioQualityChoice;
  discoveryMode: DiscoveryModeChoice;
}

export interface UpdateProfilePayload {
  displayName?: string;
  username?: string;
  avatarUrl?: string;
  preferences?: Partial<UserPreferencesState>;
}

export interface ProfileMutationResult {
  ok: boolean;
  error?: string;
  code?: string;
}

export interface UsernameCheckResult {
  valid: boolean;
  available: boolean;
  normalized: string;
  reason?: string;
}

interface AuthStoreState {
  status: 'loading' | 'guest' | 'authenticated';
  user: AuthSessionUser | null;
  accessToken: string | null;
  effectivePlanId: UnifiedPlanId;
  tokenBalance: number;
  errorMessage: string | null;
  isSubmitting: boolean;

  hydrateSession: () => Promise<void>;
  signInWithGoogle: () => Promise<boolean>;
  checkUsernameAvailability: (username: string) => Promise<UsernameCheckResult>;
  completeOnboarding: (payload: CompleteOnboardingPayload) => Promise<boolean>;
  updateProfile: (payload: UpdateProfilePayload) => Promise<ProfileMutationResult>;
  requestBlueBadge: (activateImmediately?: boolean) => Promise<ProfileMutationResult>;
  deactivateAccount: (reason?: string) => Promise<ProfileMutationResult>;
  reactivateAccount: () => Promise<ProfileMutationResult>;
  deleteAccount: (confirmation: string) => Promise<ProfileMutationResult>;
  logout: (options?: { reasonMessage?: string; deviceFingerprint?: string; preserveOfflineVault?: boolean; localOnly?: boolean }) => Promise<void>;
  refreshProfile: () => Promise<void>;
  clearError: () => void;
}

const SESSION_TOKEN_KEY = 'drop_session_token_v1';
const CACHED_AUTH_SNAPSHOT_KEY = 'drop_cached_auth_profile_v1';
let authListenerBound = false;
let intentionalLogoutInProgress = false;

interface CachedAuthSnapshot {
  user: AuthSessionUser;
  effectivePlanId: UnifiedPlanId;
  tokenBalance: number;
  cachedAtMs: number;
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function readStoredToken(): string | null {
  try {
    return (
      window.sessionStorage.getItem(SESSION_TOKEN_KEY) ||
      window.localStorage.getItem(SESSION_TOKEN_KEY)
    );
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null): void {
  try {
    if (token) {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
      window.localStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
      window.localStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore storage unavailability
  }
}

function readCachedAuthSnapshot(): CachedAuthSnapshot | null {
  try {
    const raw = window.localStorage.getItem(CACHED_AUTH_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedAuthSnapshot>;
    if (!parsed || !parsed.user || typeof parsed.user.id !== 'string') return null;
    // Valide pendant 30 jours pour survie hors-ligne et reprise de session mobile
    if (typeof parsed.cachedAtMs === 'number' && Date.now() - parsed.cachedAtMs > 30 * 86_400_000) {
      window.localStorage.removeItem(CACHED_AUTH_SNAPSHOT_KEY);
      return null;
    }
    return {
      user: parsed.user,
      effectivePlanId: parsed.effectivePlanId ?? 'FREE',
      tokenBalance: typeof parsed.tokenBalance === 'number' ? parsed.tokenBalance : 0,
      cachedAtMs: typeof parsed.cachedAtMs === 'number' ? parsed.cachedAtMs : Date.now(),
    };
  } catch {
    return null;
  }
}

function writeCachedAuthSnapshot(snapshot: CachedAuthSnapshot | null): void {
  try {
    if (snapshot) {
      window.localStorage.setItem(CACHED_AUTH_SNAPSHOT_KEY, JSON.stringify(snapshot));
    } else {
      window.localStorage.removeItem(CACHED_AUTH_SNAPSHOT_KEY);
    }
  } catch {
    // Ignore storage unavailability
  }
}

function syncPreferencesToLocalTaste(prefs: UserPreferencesState): void {
  try {
    window.localStorage.setItem(TASTE_STORAGE_KEY, JSON.stringify(prefs.preferredGenres));
    window.localStorage.setItem(
      TASTE_PROFILE_STORAGE_KEY,
      JSON.stringify({
        selectedStyles: prefs.preferredGenres,
        acousticEnergy: prefs.acousticEnergy,
        blindDiscoveryBoost: prefs.discoveryMode === 'BLIND_DISCOVERY',
      })
    );
    if (prefs.preferredAudioQuality) {
      const currentAudioPrefs = loadAudioQualityPrefs();
      const nextStreaming = normalizeAudioQualityTier(
        prefs.preferredAudioQuality,
        currentAudioPrefs.streamingQuality
      );
      if (currentAudioPrefs.streamingQuality !== nextStreaming) {
        saveAudioQualityPrefs({
          ...currentAudioPrefs,
          streamingQuality: nextStreaming,
        });
      }
    }
  } catch {
    // Ignore storage unavailability
  }
}

function extractOAuthErrorFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const rawError =
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error');
    if (!rawError) return null;

    const cleanUrl = `${window.location.pathname}`;
    window.history.replaceState({}, document.title, cleanUrl);

    if (/access_denied|cancel/i.test(rawError)) {
      return 'Connexion Google annulée. Vous pouvez réessayer à tout moment.';
    }
    return `Authentification Google interrompue : ${decodeURIComponent(rawError.replace(/\+/g, ' '))}`;
  } catch {
    return null;
  }
}

export const useAuthStore = create<AuthStoreState>((set, get) => {
  streamTracker.setAuthTokenProvider(() => get().accessToken);

  return {
    status: 'guest',
    user: null,
    accessToken: readStoredToken(),
    effectivePlanId: 'FREE',
    tokenBalance: 0,
    errorMessage: null,
    isSubmitting: false,

    clearError: () => set({ errorMessage: null }),

    hydrateSession: async () => {
      const oauthUrlError = extractOAuthErrorFromUrl();
      if (oauthUrlError) {
        set({ errorMessage: oauthUrlError });
      }

      if (supabase && !authListenerBound) {
        authListenerBound = true;
        supabase.auth.onAuthStateChange((event, session) => {
          if (event === 'SIGNED_OUT') {
            // Ne JAMAIS éjecter l'utilisateur sur une coupure réseau / perte de connexion temporaire
            if (!intentionalLogoutInProgress && isBrowserOffline()) {
              return;
            }
            writeStoredToken(null);
            writeCachedAuthSnapshot(null);
            set({
              status: 'guest',
              user: null,
              accessToken: null,
              effectivePlanId: 'FREE',
              tokenBalance: 0,
              isSubmitting: false,
            });
            return;
          }
          if (session?.access_token) {
            writeStoredToken(session.access_token);
            set({ accessToken: session.access_token, isSubmitting: false });
            if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
              void get().refreshProfile();
            }
          }
        });
      }

      let token = readStoredToken();
      const cached = readCachedAuthSnapshot();

      if (supabase) {
        try {
          const { data } = await supabase.auth.getSession();
          if (data.session?.access_token) {
            token = data.session.access_token;
            writeStoredToken(token);
            // Nettoyer le paramètre PKCE ?code= ou le hash OAuth de la barre d'adresse
            if (
              typeof window !== 'undefined' &&
              (window.location.search.includes('code=') ||
                window.location.hash.includes('access_token='))
            ) {
              window.history.replaceState({}, document.title, window.location.pathname);
            }
          }
        } catch {
          // Fallback silencieux si Supabase est momentanément injoignable
        }
      }

      if (!token) {
        // Si l'utilisateur est hors connexion mais dispose d'une session locale récente, on le maintient connecté en mode hors-ligne
        if (isBrowserOffline() && cached) {
          set({
            status: 'authenticated',
            user: cached.user,
            accessToken: null,
            effectivePlanId: cached.effectivePlanId,
            tokenBalance: cached.tokenBalance,
            errorMessage: null,
            isSubmitting: false,
          });
          return;
        }
        set({ status: 'guest', user: null, accessToken: null, effectivePlanId: 'FREE' });
        return;
      }

      if (cached) {
        // Hydratation instantanée zéro-latence (et survie 100 % hors-ligne si /api/auth/me échoue)
        set({
          status: 'authenticated',
          user: cached.user,
          accessToken: token,
          effectivePlanId: cached.effectivePlanId,
          tokenBalance: cached.tokenBalance,
          isSubmitting: false,
        });
      } else {
        set({ status: 'loading', accessToken: token });
      }

      if (isBrowserOffline()) {
        return;
      }
      await get().refreshProfile();
    },

    refreshProfile: async () => {
      const currentState = get();
      let token = currentState.accessToken || readStoredToken();
      const cached = currentState.user
        ? {
            user: currentState.user,
            effectivePlanId: currentState.effectivePlanId,
            tokenBalance: currentState.tokenBalance,
            cachedAtMs: Date.now(),
          }
        : readCachedAuthSnapshot();

      // Hors-ligne : ne JAMAIS éjecter la session active
      if (isBrowserOffline()) {
        if (cached) {
          set({
            status: 'authenticated',
            user: cached.user,
            accessToken: token,
            effectivePlanId: cached.effectivePlanId,
            tokenBalance: cached.tokenBalance,
            isSubmitting: false,
          });
        }
        return;
      }

      if (!token) {
        if (supabase) {
          try {
            const { data } = await supabase.auth.refreshSession();
            if (data.session?.access_token) {
              token = data.session.access_token;
              writeStoredToken(token);
              set({ accessToken: token });
            }
          } catch {
            // Réseau instable : garder la session en cache si présente
            if (cached) {
              set({
                status: 'authenticated',
                user: cached.user,
                effectivePlanId: cached.effectivePlanId,
                tokenBalance: cached.tokenBalance,
                isSubmitting: false,
              });
              return;
            }
          }
        }
        if (!token) {
          set({ status: 'guest', user: null, effectivePlanId: 'FREE', tokenBalance: 0 });
          return;
        }
      }

      const fetchMe = (bearer: string) =>
        fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${bearer}` },
        });

      try {
        let res = await fetchMe(token);

        // Sur 401 (JWT expiré après 60 min ou retour de veille), tenter un rafraîchissement silencieux AVANT toute déconnexion !
        if (res.status === 401 && supabase && !isBrowserOffline()) {
          try {
            const { data: refreshed } = await supabase.auth.refreshSession();
            if (refreshed.session?.access_token) {
              token = refreshed.session.access_token;
              writeStoredToken(token);
              set({ accessToken: token });
              res = await fetchMe(token);
            }
          } catch {
            // Si le refresh échoue sur erreur réseau, ne PAS déconnecter
            if (cached) {
              set({
                status: 'authenticated',
                user: cached.user,
                effectivePlanId: cached.effectivePlanId,
                tokenBalance: cached.tokenBalance,
                isSubmitting: false,
              });
              return;
            }
          }
        }

        if (!res.ok) {
          // 5xx / timeout / indisponibilité temporaire : ne JAMAIS déconnecter l'utilisateur
          if (res.status >= 500 || res.status === 429 || res.status === 408) {
            if (cached) {
              set({
                status: 'authenticated',
                user: cached.user,
                effectivePlanId: cached.effectivePlanId,
                tokenBalance: cached.tokenBalance,
                isSubmitting: false,
              });
            }
            return;
          }
          if (res.status === 401 || res.status === 403) {
            // Double vérification hors-ligne avant toute éjection
            if (isBrowserOffline() && cached) {
              set({
                status: 'authenticated',
                user: cached.user,
                effectivePlanId: cached.effectivePlanId,
                tokenBalance: cached.tokenBalance,
                isSubmitting: false,
              });
              return;
            }
            const errBody = (await res.json().catch(() => ({}))) as { message?: string };
            writeStoredToken(null);
            writeCachedAuthSnapshot(null);
            if (supabase) {
              intentionalLogoutInProgress = true;
              await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
              intentionalLogoutInProgress = false;
            }
            set({
              status: 'guest',
              user: null,
              accessToken: null,
              effectivePlanId: 'FREE',
              tokenBalance: 0,
              errorMessage:
                res.status === 403
                  ? errBody.message || 'Votre compte est actuellement suspendu par l’administration.'
                  : null,
              isSubmitting: false,
            });
          }
          return;
        }
        const data = (await res.json()) as {
          user: AuthSessionUser;
          effectivePlanId: UnifiedPlanId;
          wallet?: { availableBalanceTokens?: number };
        };
        if (data.user.preferences && data.user.onboardingCompleted) {
          syncPreferencesToLocalTaste(data.user.preferences);
        }
        const resolvedPlanId: UnifiedPlanId =
          data.user.role === 'ADMIN'
            ? 'PREMIUM_MENSUEL'
            : (data.effectivePlanId ?? 'FREE');
        const resolvedBalance = data.wallet?.availableBalanceTokens ?? 0;
        writeCachedAuthSnapshot({
          user: data.user,
          effectivePlanId: resolvedPlanId,
          tokenBalance: resolvedBalance,
          cachedAtMs: Date.now(),
        });
        set({
          status: 'authenticated',
          user: data.user,
          accessToken: token,
          effectivePlanId: resolvedPlanId,
          tokenBalance: resolvedBalance,
          errorMessage: null,
          isSubmitting: false,
        });
      } catch {
        // Erreur réseau / coupure internet : ne JAMAIS déconnecter un utilisateur déjà authentifié ou en cache
        set((prev) => {
          const fallbackUser = prev.user ?? cached?.user ?? null;
          return {
            status: fallbackUser ? 'authenticated' : 'guest',
            user: fallbackUser,
            effectivePlanId: prev.user ? prev.effectivePlanId : (cached?.effectivePlanId ?? 'FREE'),
            tokenBalance: prev.user ? prev.tokenBalance : (cached?.tokenBalance ?? 0),
            isSubmitting: false,
          };
        });
      }
    },

    signInWithGoogle: async () => {
      if (!supabase) {
        set({
          errorMessage:
            'La connexion Google nécessite la configuration Supabase (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).',
        });
        return false;
      }

      set({ isSubmitting: true, errorMessage: null });
      try {
        const redirectTo = `${window.location.origin}/auth`;
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo,
            queryParams: {
              prompt: 'select_account',
            },
          },
        });
        if (error) {
          set({
            isSubmitting: false,
            errorMessage: /provider is not enabled|unsupported provider/i.test(error.message)
              ? 'Le fournisseur Google OAuth n’est pas encore activé dans Supabase Auth (Authentication → Providers → Google).'
              : error.message || 'Impossible de lancer la connexion Google.',
          });
          return false;
        }
        return true;
      } catch {
        set({
          isSubmitting: false,
          errorMessage: 'Connexion Google temporairement indisponible. Vérifiez votre connexion réseau.',
        });
        return false;
      }
    },

    checkUsernameAvailability: async (username) => {
      const normalized = username.trim().toLowerCase().replace(/^@+/, '');
      if (!/^[a-z0-9_.]{3,24}$/.test(normalized)) {
        return {
          valid: false,
          available: false,
          normalized,
          reason: '3 à 24 caractères (lettres minuscules, chiffres, points ou _).',
        };
      }
      const token = get().accessToken;
      if (!token) {
        return {
          valid: true,
          available: false,
          normalized,
          reason: 'Reconnectez-vous pour vérifier la disponibilité du @pseudo.',
        };
      }
      try {
        const res = await fetch(
          `/api/auth/username-available?username=${encodeURIComponent(normalized)}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!res.ok) {
          return {
            valid: true,
            available: false,
            normalized,
            reason: 'Vérification temporairement indisponible. Réessayez dans un instant.',
          };
        }
        const data = (await res.json()) as UsernameCheckResult;
        return data;
      } catch {
        return {
          valid: true,
          available: false,
          normalized,
          reason: 'Connexion réseau indisponible pour vérifier ce @pseudo.',
        };
      }
    },

    completeOnboarding: async (payload) => {
      const token = get().accessToken;
      if (!token) {
        set({ errorMessage: 'Session expirée. Veuillez vous reconnecter avec Google.' });
        return false;
      }
      set({ isSubmitting: true, errorMessage: null });
      try {
        const res = await fetch('/api/auth/onboarding', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
        const data = (await res.json().catch(() => ({}))) as {
          user?: AuthSessionUser;
          message?: string;
          issues?: { message: string }[];
        };
        if (!res.ok || !data.user) {
          set({
            isSubmitting: false,
            errorMessage:
              data.issues?.[0]?.message ||
              data.message ||
              'Impossible de finaliser votre profil pour le moment.',
          });
          return false;
        }
        if (data.user.preferences) {
          syncPreferencesToLocalTaste(data.user.preferences);
        }
        set({
          status: 'authenticated',
          user: data.user,
          isSubmitting: false,
          errorMessage: null,
        });
        return true;
      } catch {
        set({
          isSubmitting: false,
          errorMessage: 'Connexion serveur interrompue. Veuillez réessayer.',
        });
        return false;
      }
    },

    updateProfile: async (payload) => {
      const token = get().accessToken;
      if (!token) {
        return { ok: false, code: 'UNAUTHORIZED', error: 'Session expirée. Veuillez vous reconnecter.' };
      }
      set({ isSubmitting: true, errorMessage: null });
      try {
        const res = await fetch('/api/auth/profile', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
        const data = (await res.json().catch(() => ({}))) as {
          user?: AuthSessionUser;
          code?: string;
          message?: string;
          issues?: { message: string }[];
        };
        if (!res.ok || !data.user) {
          const errMsg =
            data.issues?.[0]?.message ||
            data.message ||
            'Impossible de mettre à jour votre profil.';
          set({ isSubmitting: false, errorMessage: errMsg });
          return { ok: false, code: data.code, error: errMsg };
        }
        if (data.user.preferences) {
          syncPreferencesToLocalTaste(data.user.preferences);
        }
        set({
          status: 'authenticated',
          user: data.user,
          isSubmitting: false,
          errorMessage: null,
        });
        return { ok: true };
      } catch {
        const msg = 'Connexion serveur interrompue. Veuillez réessayer.';
        set({ isSubmitting: false, errorMessage: msg });
        return { ok: false, error: msg };
      }
    },

    deactivateAccount: async (reason) => {
      const token = get().accessToken;
      if (!token) {
        return { ok: false, code: 'UNAUTHORIZED', error: 'Session expirée.' };
      }
      set({ isSubmitting: true, errorMessage: null });
      try {
        const res = await fetch('/api/auth/account/deactivate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(reason ? { reason } : {}),
        });
        const data = (await res.json().catch(() => ({}))) as {
          code?: string;
          message?: string;
        };
        if (!res.ok) {
          const msg = data.message || 'Impossible de désactiver le compte.';
          set({ isSubmitting: false, errorMessage: msg });
          return { ok: false, code: data.code, error: msg };
        }
        if (supabase) {
          await supabase.auth.signOut().catch(() => {});
        }
        await purgeAllOfflineVaultTracks();
        writeStoredToken(null);
        set({
          status: 'guest',
          user: null,
          accessToken: null,
          effectivePlanId: 'FREE',
          tokenBalance: 0,
          isSubmitting: false,
          errorMessage: null,
        });
        return { ok: true };
      } catch {
        const msg = 'Connexion serveur interrompue.';
        set({ isSubmitting: false, errorMessage: msg });
        return { ok: false, error: msg };
      }
    },

    reactivateAccount: async () => {
      const token = get().accessToken;
      if (!token) {
        return { ok: false, code: 'UNAUTHORIZED', error: 'Session expirée.' };
      }
      set({ isSubmitting: true, errorMessage: null });
      try {
        const res = await fetch('/api/auth/account/reactivate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({}),
        });
        const data = (await res.json().catch(() => ({}))) as {
          code?: string;
          message?: string;
        };
        if (!res.ok) {
          const msg = data.message || 'Impossible de réactiver ce compte.';
          set({ isSubmitting: false, errorMessage: msg });
          return { ok: false, code: data.code, error: msg };
        }
        await get().refreshProfile();
        set({ isSubmitting: false, errorMessage: null });
        return { ok: true };
      } catch {
        const msg = 'Connexion serveur interrompue.';
        set({ isSubmitting: false, errorMessage: msg });
        return { ok: false, error: msg };
      }
    },

    deleteAccount: async (confirmation) => {
      const token = get().accessToken;
      if (!token) {
        return { ok: false, code: 'UNAUTHORIZED', error: 'Session expirée.' };
      }
      set({ isSubmitting: true, errorMessage: null });
      try {
        const res = await fetch('/api/auth/account', {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ confirmation }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          code?: string;
          message?: string;
        };
        if (!res.ok) {
          const msg = data.message || 'Impossible de supprimer le compte.';
          set({ isSubmitting: false, errorMessage: msg });
          return { ok: false, code: data.code, error: msg };
        }
        if (supabase) {
          await supabase.auth.signOut().catch(() => {});
        }
        await purgeAllOfflineVaultTracks();
        writeStoredToken(null);
        try {
          window.localStorage.removeItem('drop_user_library_state_v1');
          window.localStorage.removeItem('drop_user_playlists_v1');
          window.localStorage.removeItem('drop_user_playlists_updated_at_v1');
          window.localStorage.removeItem(TASTE_PROFILE_STORAGE_KEY);
          window.localStorage.removeItem(TASTE_STORAGE_KEY);
        } catch {
          // Ignore storage unavailability
        }
        set({
          status: 'guest',
          user: null,
          accessToken: null,
          effectivePlanId: 'FREE',
          tokenBalance: 0,
          isSubmitting: false,
          errorMessage: null,
        });
        return { ok: true };
      } catch {
        const msg = 'Connexion serveur interrompue.';
        set({ isSubmitting: false, errorMessage: msg });
        return { ok: false, error: msg };
      }
    },

    requestBlueBadge: async (activateImmediately = true) => {
      const token = get().accessToken;
      if (!token) {
        return { ok: false, error: 'Session authentifiée requise pour le Badge Bleu.' };
      }
      set({ isSubmitting: true, errorMessage: null });
      try {
        const res = await fetch('/api/auth/blue-badge/request', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ activateImmediately }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          blueBadgeVerified?: boolean;
          blueBadgeStatus?: 'NONE' | 'PENDING' | 'ACTIVE';
          message?: string;
          code?: string;
        };
        if (!res.ok) {
          const msg = data.message || 'Impossible de traiter la demande de Badge Bleu.';
          set({ isSubmitting: false, errorMessage: msg });
          return { ok: false, code: data.code, error: msg };
        }
        set((prev) => ({
          isSubmitting: false,
          user: prev.user
            ? {
                ...prev.user,
                blueBadgeVerified: Boolean(data.blueBadgeVerified),
                blueBadgeStatus: data.blueBadgeStatus ?? (data.blueBadgeVerified ? 'ACTIVE' : 'PENDING'),
              }
            : null,
        }));
        return { ok: true };
      } catch {
        const msg = 'Connexion serveur interrompue.';
        set({ isSubmitting: false, errorMessage: msg });
        return { ok: false, error: msg };
      }
    },

    logout: async (options) => {
      intentionalLogoutInProgress = true;
      const token = get().accessToken;
      const isLocalOnly = options?.localOnly === true;
      if (token && !isBrowserOffline()) {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            ...(options?.deviceFingerprint ? { deviceFingerprint: options.deviceFingerprint } : {}),
            ...(isLocalOnly ? { localOnly: true } : {}),
          }),
        }).catch(() => {});
      }
      if (supabase) {
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      }
      if (!options?.preserveOfflineVault) {
        await purgeAllOfflineVaultTracks();
      }
      writeStoredToken(null);
      writeCachedAuthSnapshot(null);
      set({
        status: 'guest',
        user: null,
        accessToken: null,
        effectivePlanId: 'FREE',
        tokenBalance: 0,
        errorMessage: options?.reasonMessage ?? null,
        isSubmitting: false,
      });
      intentionalLogoutInProgress = false;
    },
  };
});
