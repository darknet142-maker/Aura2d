import { create } from 'zustand';
import type { UnifiedPlanId } from '../../../shared/constants/plans.config';
import { streamTracker } from '../../../services/offlineStreamTracker';

export type ClientUserRole = 'GUEST' | 'LISTENER' | 'ARTIST' | 'ADMIN';

export interface AuthSessionUser {
  id: string;
  email: string;
  displayName: string;
  role: Exclude<ClientUserRole, 'GUEST'>;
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
  login: (email: string, password: string) => Promise<boolean>;
  register: (displayName: string, email: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  clearError: () => void;
}

const SESSION_TOKEN_KEY = 'drop_session_token_v1';

function readStoredToken(): string | null {
  try {
    return window.sessionStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null): void {
  try {
    if (token) window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    else window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
  } catch {
    // Ignore storage unavailability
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
      const token = readStoredToken();
      if (!token) {
        set({ status: 'guest', user: null, accessToken: null, effectivePlanId: 'FREE' });
        return;
      }
      set({ status: 'loading', accessToken: token });
      await get().refreshProfile();
    },

    refreshProfile: async () => {
      const token = get().accessToken;
      if (!token) {
        set({ status: 'guest', user: null, effectivePlanId: 'FREE', tokenBalance: 0 });
        return;
      }
      try {
        const res = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          writeStoredToken(null);
          set({ status: 'guest', user: null, accessToken: null, effectivePlanId: 'FREE', tokenBalance: 0 });
          return;
        }
        const data = (await res.json()) as {
          user: AuthSessionUser;
          effectivePlanId: UnifiedPlanId;
          wallet?: { availableBalanceTokens?: number };
        };
        set({
          status: 'authenticated',
          user: data.user,
          effectivePlanId: data.effectivePlanId ?? 'FREE',
          tokenBalance: data.wallet?.availableBalanceTokens ?? 0,
          errorMessage: null,
        });
      } catch {
        // Hors-ligne : ne pas déconnecter brutalement l'utilisateur
        set((prev) => ({ status: prev.user ? 'authenticated' : 'guest' }));
      }
    },

    login: async (email, password) => {
      set({ isSubmitting: true, errorMessage: null });
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), password }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          user?: AuthSessionUser;
          accessToken?: string;
          message?: string;
        };
        if (!res.ok || !data.accessToken || !data.user) {
          set({
            isSubmitting: false,
            errorMessage: data.message || 'Identifiants invalides.',
          });
          return false;
        }
        writeStoredToken(data.accessToken);
        set({
          status: 'authenticated',
          user: data.user,
          accessToken: data.accessToken,
          isSubmitting: false,
          errorMessage: null,
        });
        await get().refreshProfile();
        return true;
      } catch {
        set({
          isSubmitting: false,
          errorMessage: 'Serveur d’authentification inaccessible. Vérifiez votre connexion.',
        });
        return false;
      }
    },

    register: async (displayName, email, password) => {
      set({ isSubmitting: true, errorMessage: null });
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            displayName: displayName.trim(),
            email: email.trim(),
            password,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          user?: AuthSessionUser;
          accessToken?: string;
          message?: string;
          issues?: { message: string }[];
        };
        if (!res.ok || !data.accessToken || !data.user) {
          set({
            isSubmitting: false,
            errorMessage:
              data.issues?.[0]?.message || data.message || 'Impossible de créer le compte.',
          });
          return false;
        }
        writeStoredToken(data.accessToken);
        set({
          status: 'authenticated',
          user: data.user,
          accessToken: data.accessToken,
          effectivePlanId: 'FREE',
          isSubmitting: false,
          errorMessage: null,
        });
        return true;
      } catch {
        set({
          isSubmitting: false,
          errorMessage: 'Serveur d’inscription inaccessible. Vérifiez votre connexion.',
        });
        return false;
      }
    },

    logout: async () => {
      const token = get().accessToken;
      if (token) {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => {
          // Révocation locale garantie même hors-ligne
        });
      }
      writeStoredToken(null);
      set({
        status: 'guest',
        user: null,
        accessToken: null,
        effectivePlanId: 'FREE',
        tokenBalance: 0,
        errorMessage: null,
      });
    },
  };
});
