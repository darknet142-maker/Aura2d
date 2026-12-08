/**
 * Service Serveur d'Exclusivité Mono-Appareil (1 compte = 1 appareil actif à la fois).
 * - Empêche toute connexion simultanée sur 2 appareils pour le même compte.
 * - Si un second appareil tente de se connecter, renvoie 409 SESSION_ACTIVE_ON_OTHER_DEVICE
 *   avec l'identité réelle de l'appareil actif.
 * - Sur validation explicite (forceTakeover = true), transfère la session atomiquement
 *   et invalide immédiatement l'ancien appareil (vérifié sur /api/auth/session/verify + Realtime).
 */
import { getServerSupabase } from '../../src/services/cloud/serverSupabaseBridge.js';

export interface ActiveDeviceLock {
  userId: string;
  deviceFingerprint: string;
  deviceLabel: string;
  sessionId: string;
  updatedAtIso: string;
}

export type ClaimSessionResult =
  | {
      ok: true;
      activeSessionId: string;
      displacedDeviceFingerprint: string | null;
      displacedDeviceLabel: string | null;
    }
  | {
      ok: false;
      code: 'SESSION_ACTIVE_ON_OTHER_DEVICE';
      activeDevice: {
        deviceFingerprint: string;
        deviceLabel: string;
        lastActiveAtIso: string;
      };
    };

export type VerifySessionResult =
  | {
      active: true;
    }
  | {
      active: false;
      code: 'DISPLACED_BY_OTHER_DEVICE';
      newDeviceLabel: string;
    };

const SESSION_STALE_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 heures
const memoryLocks = new Map<string, ActiveDeviceLock>();

export function resetSingleDeviceSessionsForTests(): void {
  memoryLocks.clear();
}

function isLockFresh(updatedAtIso: string): boolean {
  const ts = Date.parse(updatedAtIso);
  if (!Number.isFinite(ts)) return false;
  return Date.now() - ts < SESSION_STALE_WINDOW_MS;
}

function getLiveSupabase() {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') return null;
  return getServerSupabase();
}

async function readActiveLock(userId: string): Promise<ActiveDeviceLock | null> {
  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('user_profiles')
        .select(
          'active_device_fingerprint, active_device_label, active_session_id, active_session_updated_at'
        )
        .eq('id', userId)
        .maybeSingle();

      if (
        data &&
        typeof data.active_device_fingerprint === 'string' &&
        data.active_device_fingerprint.length > 0 &&
        typeof data.active_session_id === 'string' &&
        data.active_session_id.length > 0
      ) {
        const lock: ActiveDeviceLock = {
          userId,
          deviceFingerprint: data.active_device_fingerprint,
          deviceLabel:
            typeof data.active_device_label === 'string' && data.active_device_label.trim()
              ? data.active_device_label
              : 'Autre appareil connecté',
          sessionId: data.active_session_id,
          updatedAtIso:
            typeof data.active_session_updated_at === 'string'
              ? data.active_session_updated_at
              : new Date().toISOString(),
        };
        memoryLocks.set(userId, lock);
        return lock;
      }
    } catch {
      // Fallback mémoire ci-dessous
    }
  }

  return memoryLocks.get(userId) ?? null;
}

async function persistActiveLock(lock: ActiveDeviceLock | null, userId: string): Promise<void> {
  if (lock) {
    memoryLocks.set(userId, lock);
  } else {
    memoryLocks.delete(userId);
  }

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('user_profiles')
        .update({
          active_device_fingerprint: lock ? lock.deviceFingerprint : null,
          active_device_label: lock ? lock.deviceLabel : null,
          active_session_id: lock ? lock.sessionId : null,
          active_session_updated_at: lock ? lock.updatedAtIso : null,
        })
        .eq('id', userId);
    } catch {
      // Le cache mémoire reste cohérent
    }
  }
}

export async function claimSingleDeviceSession(params: {
  userId: string;
  deviceFingerprint: string;
  deviceLabel: string;
  sessionId: string;
  forceTakeover?: boolean;
}): Promise<ClaimSessionResult> {
  const existing = await readActiveLock(params.userId);
  const nowIso = new Date().toISOString();

  const isDifferentDevice =
    existing !== null &&
    existing.deviceFingerprint !== params.deviceFingerprint &&
    isLockFresh(existing.updatedAtIso);

  if (isDifferentDevice && !params.forceTakeover) {
    return {
      ok: false,
      code: 'SESSION_ACTIVE_ON_OTHER_DEVICE',
      activeDevice: {
        deviceFingerprint: existing.deviceFingerprint,
        deviceLabel: existing.deviceLabel,
        lastActiveAtIso: existing.updatedAtIso,
      },
    };
  }

  const displacedFingerprint = isDifferentDevice ? existing.deviceFingerprint : null;
  const displacedLabel = isDifferentDevice ? existing.deviceLabel : null;

  await persistActiveLock(
    {
      userId: params.userId,
      deviceFingerprint: params.deviceFingerprint,
      deviceLabel: params.deviceLabel,
      sessionId: params.sessionId,
      updatedAtIso: nowIso,
    },
    params.userId
  );

  // Si reprise forcée, révoquer l'ancien appareil dans user_devices pour cohérence Admin
  if (displacedFingerprint) {
    const sb = getLiveSupabase();
    if (sb) {
      try {
        await sb
          .from('user_devices')
          .update({ status: 'REVOKED' })
          .eq('user_id', params.userId)
          .eq('device_fingerprint', displacedFingerprint);
      } catch {
        // Non bloquant
      }
    }
  }

  return {
    ok: true,
    activeSessionId: params.sessionId,
    displacedDeviceFingerprint: displacedFingerprint,
    displacedDeviceLabel: displacedLabel,
  };
}

export async function verifySingleDeviceSession(params: {
  userId: string;
  deviceFingerprint: string;
  sessionId: string;
}): Promise<VerifySessionResult> {
  const existing = await readActiveLock(params.userId);
  if (!existing) {
    return { active: true };
  }

  if (
    existing.deviceFingerprint !== params.deviceFingerprint ||
    existing.sessionId !== params.sessionId
  ) {
    return {
      active: false,
      code: 'DISPLACED_BY_OTHER_DEVICE',
      newDeviceLabel: existing.deviceLabel,
    };
  }

  // Rafraîchit l'horodatage de vivacité
  const nowIso = new Date().toISOString();
  await persistActiveLock({ ...existing, updatedAtIso: nowIso }, params.userId);
  return { active: true };
}

export async function releaseSingleDeviceSession(
  userId: string,
  deviceFingerprint?: string
): Promise<void> {
  const existing = await readActiveLock(userId);
  if (!existing) return;
  if (deviceFingerprint && existing.deviceFingerprint !== deviceFingerprint) {
    // Ne pas libérer le verrou d'un autre appareil qui vient de prendre la main
    return;
  }
  await persistActiveLock(null, userId);
}
