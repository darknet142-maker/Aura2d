/**
 * Registre serveur dédié à l'option séparée Badge Bleu Vérifié DROP.
 * Règle métier :
 * - Super Admin (role === 'ADMIN') et Artistes officiels (role === 'ARTIST') : Badge Bleu activé par défaut.
 * - Tout autre compte (y compris Premium classique) : Badge Bleu désactivé par défaut ;
 *   il s'active uniquement lorsqu'il est coché/demandé séparément ou activé par l'Admin DROP.
 */
import {
  getServerSupabase,
  getServerSupabaseAdmin,
} from '../../src/services/cloud/serverSupabaseBridge.js';

export type BlueBadgeStatus = 'NONE' | 'PENDING' | 'ACTIVE';

export interface UserBlueBadgeState {
  blueBadgeVerified: boolean;
  blueBadgeStatus: BlueBadgeStatus;
  requestedAtIso: string | null;
}

const memoryBadges = new Map<string, UserBlueBadgeState>();

export function resetBlueBadgeRegistryForTests(): void {
  memoryBadges.clear();
}

function getLiveSupabase() {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') return null;
  return getServerSupabaseAdmin() ?? getServerSupabase();
}

export async function getUserBlueBadgeState(
  userId: string,
  role?: string | null
): Promise<UserBlueBadgeState> {
  if (role === 'ADMIN' || role === 'ARTIST') {
    return {
      blueBadgeVerified: true,
      blueBadgeStatus: 'ACTIVE',
      requestedAtIso: null,
    };
  }

  const cached = memoryBadges.get(userId);
  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('user_profiles')
        .select('blue_badge_verified,blue_badge_status,blue_badge_requested_at')
        .eq('id', userId)
        .maybeSingle();
      if (data) {
        const row = data as Record<string, unknown>;
        const verified = Boolean(row.blue_badge_verified);
        const rawStatus = String(row.blue_badge_status || (verified ? 'ACTIVE' : 'NONE'));
        const status: BlueBadgeStatus =
          rawStatus === 'ACTIVE' || rawStatus === 'PENDING' ? rawStatus : 'NONE';
        const state: UserBlueBadgeState = {
          blueBadgeVerified: verified || status === 'ACTIVE',
          blueBadgeStatus: verified ? 'ACTIVE' : status,
          requestedAtIso:
            typeof row.blue_badge_requested_at === 'string'
              ? row.blue_badge_requested_at
              : null,
        };
        memoryBadges.set(userId, state);
        return state;
      }
    } catch {
      // Fallback mémoire
    }
  }

  return (
    cached ?? {
      blueBadgeVerified: false,
      blueBadgeStatus: 'NONE',
      requestedAtIso: null,
    }
  );
}

export async function requestOrActivateUserBlueBadge(params: {
  userId: string;
  activateImmediately?: boolean;
}): Promise<UserBlueBadgeState> {
  const nowIso = new Date().toISOString();
  const active = Boolean(params.activateImmediately);
  const next: UserBlueBadgeState = {
    blueBadgeVerified: active,
    blueBadgeStatus: active ? 'ACTIVE' : 'PENDING',
    requestedAtIso: nowIso,
  };
  memoryBadges.set(params.userId, next);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('user_profiles')
        .update({
          blue_badge_verified: next.blueBadgeVerified,
          blue_badge_status: next.blueBadgeStatus,
          blue_badge_requested_at: nowIso,
        })
        .eq('id', params.userId);
    } catch {
      // Fallback mémoire garanti
    }
  }

  return next;
}

export async function setUserBlueBadgeByAdmin(
  userId: string,
  verified: boolean
): Promise<UserBlueBadgeState> {
  const nowIso = new Date().toISOString();
  const next: UserBlueBadgeState = {
    blueBadgeVerified: verified,
    blueBadgeStatus: verified ? 'ACTIVE' : 'NONE',
    requestedAtIso: verified ? nowIso : null,
  };
  memoryBadges.set(userId, next);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('user_profiles')
        .update({
          blue_badge_verified: next.blueBadgeVerified,
          blue_badge_status: next.blueBadgeStatus,
        })
        .eq('id', userId);
    } catch {
      // Fallback mémoire garanti
    }
  }

  return next;
}

export async function listPendingBlueBadgeRequests(): Promise<
  { userId: string; requestedAtIso: string | null }[]
> {
  const byUser = new Map<string, string | null>();
  for (const [uid, st] of memoryBadges.entries()) {
    if (st.blueBadgeStatus === 'PENDING' && !st.blueBadgeVerified) {
      byUser.set(uid, st.requestedAtIso);
    }
  }
  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('user_profiles')
        .select('id,blue_badge_requested_at')
        .eq('blue_badge_status', 'PENDING')
        .eq('blue_badge_verified', false)
        .limit(100);
      if (Array.isArray(data)) {
        for (const row of data as Record<string, unknown>[]) {
          const uid = String(row.id || '');
          if (uid) {
            byUser.set(
              uid,
              typeof row.blue_badge_requested_at === 'string'
                ? row.blue_badge_requested_at
                : null
            );
          }
        }
      }
    } catch {
      // Fallback mémoire
    }
  }
  return Array.from(byUser.entries()).map(([userId, requestedAtIso]) => ({
    userId,
    requestedAtIso,
  }));
}
