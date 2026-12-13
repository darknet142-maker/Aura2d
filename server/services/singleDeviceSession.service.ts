/**
 * Service Serveur d'Exclusivité Mono-Appareil avec Validation Expresse par l'Appareil Connecté.
 * Règle fondamentale :
 * - 1 compte = 1 seul appareil actif simultanément.
 * - On n'interrompt JAMAIS une session active sans la validation expresse de l'appareil DÉJÀ connecté.
 * - Lorsqu'un nouvel appareil (B) tente de se connecter alors qu'un appareil (A) est actif :
 *   1. Le serveur enregistre une demande en attente (PENDING) et répond 409 APPROVAL_REQUIRED_FROM_ACTIVE_DEVICE.
 *   2. L'appareil connecté (A) reçoit immédiatement la demande (via Realtime + /api/auth/session/verify)
 *      et choisit librement :
 *      - REFUSER (DENY) : A reste connecté sans aucune coupure ; B est bloqué.
 *      - AUTORISER (APPROVE) : le verrou est transféré à B et A se déconnecte proprement après son clic.
 */
import crypto from 'node:crypto';
import {
  getServerSupabase,
  getServerSupabaseAdmin,
} from '../../src/services/cloud/serverSupabaseBridge.js';

export interface ActiveDeviceLock {
  userId: string;
  deviceFingerprint: string;
  deviceLabel: string;
  sessionId: string;
  updatedAtIso: string;
}

export interface PendingHandoverRecord {
  requestId: string;
  userId: string;
  requestingDeviceFingerprint: string;
  requestingDeviceLabel: string;
  requestingSessionId: string;
  status: 'PENDING' | 'APPROVED' | 'DENIED';
  requestedAtIso: string;
  expiresAtIso: string;
}

export type ClaimSessionResult =
  | {
      ok: true;
      activeSessionId: string;
    }
  | {
      ok: false;
      code: 'APPROVAL_REQUIRED_FROM_ACTIVE_DEVICE';
      requestId: string;
      expiresAtIso: string;
      activeDevice: {
        deviceFingerprint: string;
        deviceLabel: string;
        lastActiveAtIso: string;
      };
    };

export type VerifySessionResult =
  | {
      active: true;
      pendingHandover: {
        requestId: string;
        requestingDeviceLabel: string;
        requestedAtIso: string;
        expiresAtIso: string;
      } | null;
    }
  | {
      active: false;
      code: 'HANDOVER_APPROVED_BY_OWNER';
      newDeviceLabel: string;
    };

export type DecideHandoverResult =
  | {
      ok: true;
      decision: 'APPROVE' | 'DENY';
      requestId: string;
      newDeviceLabel: string;
      requestingDeviceFingerprint: string;
      requestingSessionId: string;
    }
  | {
      ok: false;
      code: 'NOT_ACTIVE_OWNER' | 'HANDOVER_NOT_FOUND' | 'HANDOVER_EXPIRED';
      error: string;
    };

export interface HandoverStatusResult {
  status: 'PENDING' | 'APPROVED' | 'DENIED' | 'EXPIRED';
  activeDeviceLabel: string;
}

const SESSION_STALE_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 heures
const HANDOVER_TTL_MS = 5 * 60 * 1000; // 5 minutes pour répondre

const memoryLocks = new Map<string, ActiveDeviceLock>();
const memoryHandovers = new Map<string, PendingHandoverRecord>();

export function resetSingleDeviceSessionsForTests(): void {
  memoryLocks.clear();
  memoryHandovers.clear();
}

function isLockFresh(updatedAtIso: string): boolean {
  const ts = Date.parse(updatedAtIso);
  if (!Number.isFinite(ts)) return false;
  return Date.now() - ts < SESSION_STALE_WINDOW_MS;
}

function isHandoverFresh(requestedAtIso: string): boolean {
  const ts = Date.parse(requestedAtIso);
  if (!Number.isFinite(ts)) return false;
  return Date.now() - ts < HANDOVER_TTL_MS;
}

function getLiveSupabase() {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') return null;
  return getServerSupabaseAdmin() ?? getServerSupabase();
}

const HANDOVER_FALLBACK_DEVICE_PREFIX = '__drop_handover_v1__:';

async function readHandoverFromFallbackTable(
  sb: NonNullable<ReturnType<typeof getLiveSupabase>>,
  userId: string
): Promise<PendingHandoverRecord | null> {
  try {
    const { data } = await sb
      .from('user_devices')
      .select('device_label, last_seen_at')
      .eq('user_id', userId)
      .eq('device_fingerprint', `${HANDOVER_FALLBACK_DEVICE_PREFIX}${userId}`)
      .maybeSingle();
    if (!data || typeof data.device_label !== 'string') return null;
    const parsed = JSON.parse(data.device_label) as Partial<PendingHandoverRecord>;
    if (!parsed.requestId || !parsed.requestingDeviceFingerprint || !parsed.requestingSessionId) {
      return null;
    }
    const requestedAtIso =
      typeof parsed.requestedAtIso === 'string'
        ? parsed.requestedAtIso
        : String(data.last_seen_at || new Date().toISOString());
    return {
      requestId: parsed.requestId,
      userId,
      requestingDeviceFingerprint: parsed.requestingDeviceFingerprint,
      requestingDeviceLabel: parsed.requestingDeviceLabel || 'Nouvel appareil',
      requestingSessionId: parsed.requestingSessionId,
      status:
        parsed.status === 'APPROVED' || parsed.status === 'DENIED' ? parsed.status : 'PENDING',
      requestedAtIso,
      expiresAtIso:
        typeof parsed.expiresAtIso === 'string'
          ? parsed.expiresAtIso
          : new Date(Date.parse(requestedAtIso) + HANDOVER_TTL_MS).toISOString(),
    };
  } catch {
    return null;
  }
}

async function writeHandoverToFallbackTable(
  sb: NonNullable<ReturnType<typeof getLiveSupabase>>,
  handover: PendingHandoverRecord | null,
  userId: string
): Promise<void> {
  const keyFp = `${HANDOVER_FALLBACK_DEVICE_PREFIX}${userId}`;
  try {
    if (!handover) {
      await sb
        .from('user_devices')
        .delete()
        .eq('user_id', userId)
        .eq('device_fingerprint', keyFp);
      return;
    }
    await sb.from('user_devices').upsert(
      {
        user_id: userId,
        device_fingerprint: keyFp,
        device_label: JSON.stringify(handover),
        device_type: 'HANDOVER_STATE',
        status: 'REVOKED',
        last_seen_at: handover.requestedAtIso,
      },
      { onConflict: 'user_id,device_fingerprint' }
    );
  } catch {
    // Non bloquant
  }
}

async function readActiveLockAndHandover(userId: string): Promise<{
  lock: ActiveDeviceLock | null;
  handover: PendingHandoverRecord | null;
}> {
  const sb = getLiveSupabase();
  if (sb) {
    try {
      const fullRes = await sb
        .from('user_profiles')
        .select(
          'active_device_fingerprint, active_device_label, active_session_id, active_session_updated_at, pending_handover_id, pending_handover_fingerprint, pending_handover_label, pending_handover_session_id, pending_handover_status, pending_handover_requested_at'
        )
        .eq('id', userId)
        .maybeSingle();

      let data: Record<string, unknown> | null = (fullRes.data as Record<string, unknown> | null) ?? null;
      if (fullRes.error) {
        // Si les colonnes 0009 ne sont pas encore créées, lire au moins le verrou 0007
        const lockOnly = await sb
          .from('user_profiles')
          .select(
            'active_device_fingerprint, active_device_label, active_session_id, active_session_updated_at'
          )
          .eq('id', userId)
          .maybeSingle();
        data = (lockOnly.data as Record<string, unknown> | null) ?? null;
      }

      let lock: ActiveDeviceLock | null = null;
      if (
        data &&
        typeof data.active_device_fingerprint === 'string' &&
        data.active_device_fingerprint.length > 0 &&
        typeof data.active_session_id === 'string' &&
        data.active_session_id.length > 0
      ) {
        lock = {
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
      }

      let handover: PendingHandoverRecord | null = null;
      if (
        data &&
        typeof data.pending_handover_id === 'string' &&
        data.pending_handover_id.length > 0 &&
        typeof data.pending_handover_fingerprint === 'string' &&
        typeof data.pending_handover_session_id === 'string'
      ) {
        const requestedAtIso =
          typeof data.pending_handover_requested_at === 'string'
            ? data.pending_handover_requested_at
            : new Date().toISOString();
        const st =
          data.pending_handover_status === 'APPROVED' ||
          data.pending_handover_status === 'DENIED'
            ? data.pending_handover_status
            : 'PENDING';
        handover = {
          requestId: data.pending_handover_id,
          userId,
          requestingDeviceFingerprint: data.pending_handover_fingerprint,
          requestingDeviceLabel:
            typeof data.pending_handover_label === 'string' && data.pending_handover_label.trim()
              ? data.pending_handover_label
              : 'Nouvel appareil',
          requestingSessionId: data.pending_handover_session_id,
          status: st,
          requestedAtIso,
          expiresAtIso: new Date(Date.parse(requestedAtIso) + HANDOVER_TTL_MS).toISOString(),
        };
        memoryHandovers.set(userId, handover);
      } else {
        const fallbackHandover = await readHandoverFromFallbackTable(sb, userId);
        if (fallbackHandover) {
          handover = fallbackHandover;
          memoryHandovers.set(userId, fallbackHandover);
        }
      }

      if (lock || handover) {
        return { lock, handover };
      }
    } catch {
      // Fallback mémoire ci-dessous
    }
  }

  return {
    lock: memoryLocks.get(userId) ?? null,
    handover: memoryHandovers.get(userId) ?? null,
  };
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

async function persistPendingHandover(
  handover: PendingHandoverRecord | null,
  userId: string
): Promise<void> {
  if (handover) {
    memoryHandovers.set(userId, handover);
  } else {
    memoryHandovers.delete(userId);
  }

  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { error } = await sb
        .from('user_profiles')
        .update({
          pending_handover_id: handover ? handover.requestId : null,
          pending_handover_fingerprint: handover ? handover.requestingDeviceFingerprint : null,
          pending_handover_label: handover ? handover.requestingDeviceLabel : null,
          pending_handover_session_id: handover ? handover.requestingSessionId : null,
          pending_handover_status: handover ? handover.status : null,
          pending_handover_requested_at: handover ? handover.requestedAtIso : null,
        })
        .eq('id', userId);
      // Toujours synchroniser aussi le stockage de secours inter-instances Serverless
      await writeHandoverToFallbackTable(sb, handover, userId);
      if (error) {
        // Fallback déjà écrit ci-dessus
      }
    } catch {
      await writeHandoverToFallbackTable(sb, handover, userId);
    }
  }
}

/**
 * Revendique la session exclusive sur cet appareil.
 * Si un AUTRE appareil est déjà connecté, n'éjecte JAMAIS cet appareil :
 * ouvre une demande de validation expresse destinée à l'appareil déjà connecté.
 */
export async function claimSingleDeviceSession(params: {
  userId: string;
  deviceFingerprint: string;
  deviceLabel: string;
  sessionId: string;
  forceResend?: boolean;
}): Promise<ClaimSessionResult> {
  const { lock: existing, handover: existingHandover } = await readActiveLockAndHandover(
    params.userId
  );
  const nowIso = new Date().toISOString();

  const isDifferentDevice =
    existing !== null &&
    existing.deviceFingerprint !== params.deviceFingerprint &&
    isLockFresh(existing.updatedAtIso);

  if (isDifferentDevice) {
    // Réutilise la demande en cours si le même appareil rafraîchit, SAUF si forceResend=true (relance après compte à rebours)
    if (
      !params.forceResend &&
      existingHandover &&
      existingHandover.status === 'PENDING' &&
      existingHandover.requestingDeviceFingerprint === params.deviceFingerprint &&
      isHandoverFresh(existingHandover.requestedAtIso)
    ) {
      return {
        ok: false,
        code: 'APPROVAL_REQUIRED_FROM_ACTIVE_DEVICE',
        requestId: existingHandover.requestId,
        expiresAtIso: existingHandover.expiresAtIso,
        activeDevice: {
          deviceFingerprint: existing.deviceFingerprint,
          deviceLabel: existing.deviceLabel,
          lastActiveAtIso: existing.updatedAtIso,
        },
      };
    }

    const requestId = `hnd-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
    const expiresAtIso = new Date(Date.now() + HANDOVER_TTL_MS).toISOString();
    const record: PendingHandoverRecord = {
      requestId,
      userId: params.userId,
      requestingDeviceFingerprint: params.deviceFingerprint,
      requestingDeviceLabel: params.deviceLabel,
      requestingSessionId: params.sessionId,
      status: 'PENDING',
      requestedAtIso: nowIso,
      expiresAtIso,
    };
    await persistPendingHandover(record, params.userId);

    return {
      ok: false,
      code: 'APPROVAL_REQUIRED_FROM_ACTIVE_DEVICE',
      requestId,
      expiresAtIso,
      activeDevice: {
        deviceFingerprint: existing.deviceFingerprint,
        deviceLabel: existing.deviceLabel,
        lastActiveAtIso: existing.updatedAtIso,
      },
    };
  }

  // Aucun autre appareil actif (ou même appareil qui recharge la page) -> accès accordé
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

  // Nettoie une éventuelle ancienne demande terminée si ce même appareil détient déjà le verrou
  if (existingHandover && existingHandover.status !== 'PENDING') {
    await persistPendingHandover(null, params.userId);
  }

  return {
    ok: true,
    activeSessionId: params.sessionId,
  };
}

/**
 * Vérifie que l'appareil est toujours le titulaire légitime et remonte toute demande
 * d'autorisation envoyée par un nouvel appareil.
 */
export async function verifySingleDeviceSession(params: {
  userId: string;
  deviceFingerprint: string;
  sessionId: string;
}): Promise<VerifySessionResult> {
  const { lock: existing, handover } = await readActiveLockAndHandover(params.userId);
  if (!existing) {
    return { active: true, pendingHandover: null };
  }

  if (
    existing.deviceFingerprint !== params.deviceFingerprint ||
    existing.sessionId !== params.sessionId
  ) {
    return {
      active: false,
      code: 'HANDOVER_APPROVED_BY_OWNER',
      newDeviceLabel: existing.deviceLabel,
    };
  }

  // Rafraîchit l'horodatage de vivacité
  const nowIso = new Date().toISOString();
  await persistActiveLock({ ...existing, updatedAtIso: nowIso }, params.userId);

  const pendingForOwner =
    handover &&
    handover.status === 'PENDING' &&
    handover.requestingDeviceFingerprint !== params.deviceFingerprint &&
    isHandoverFresh(handover.requestedAtIso)
      ? {
          requestId: handover.requestId,
          requestingDeviceLabel: handover.requestingDeviceLabel,
          requestedAtIso: handover.requestedAtIso,
          expiresAtIso: handover.expiresAtIso,
        }
      : null;

  return { active: true, pendingHandover: pendingForOwner };
}

/**
 * Décision EXPRESSE prise UNIQUEMENT par l'appareil DÉJÀ connecté (détenteur du verrou).
 */
export async function decideSessionHandoverByOwner(params: {
  userId: string;
  ownerDeviceFingerprint: string;
  ownerSessionId: string;
  requestId: string;
  decision: 'APPROVE' | 'DENY';
}): Promise<DecideHandoverResult> {
  const { lock: existing, handover } = await readActiveLockAndHandover(params.userId);

  if (
    !existing ||
    existing.deviceFingerprint !== params.ownerDeviceFingerprint ||
    existing.sessionId !== params.ownerSessionId
  ) {
    return {
      ok: false,
      code: 'NOT_ACTIVE_OWNER',
      error: 'Seul l’appareil actuellement connecté peut autoriser ou refuser le transfert.',
    };
  }

  if (!handover || handover.requestId !== params.requestId || handover.status !== 'PENDING') {
    return {
      ok: false,
      code: 'HANDOVER_NOT_FOUND',
      error: 'Demande de connexion introuvable ou déjà traitée.',
    };
  }

  if (!isHandoverFresh(handover.requestedAtIso)) {
    await persistPendingHandover(null, params.userId);
    return {
      ok: false,
      code: 'HANDOVER_EXPIRED',
      error: 'Cette demande de connexion a expiré.',
    };
  }

  if (params.decision === 'DENY') {
    await persistPendingHandover({ ...handover, status: 'DENIED' }, params.userId);
    return {
      ok: true,
      decision: 'DENY',
      requestId: handover.requestId,
      newDeviceLabel: handover.requestingDeviceLabel,
      requestingDeviceFingerprint: handover.requestingDeviceFingerprint,
      requestingSessionId: handover.requestingSessionId,
    };
  }

  // APPROVE : l'utilisateur déjà connecté vient de valider expressément le transfert !
  const nowIso = new Date().toISOString();
  await persistActiveLock(
    {
      userId: params.userId,
      deviceFingerprint: handover.requestingDeviceFingerprint,
      deviceLabel: handover.requestingDeviceLabel,
      sessionId: handover.requestingSessionId,
      updatedAtIso: nowIso,
    },
    params.userId
  );
  await persistPendingHandover({ ...handover, status: 'APPROVED' }, params.userId);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('user_devices')
        .update({ status: 'REVOKED' })
        .eq('user_id', params.userId)
        .eq('device_fingerprint', params.ownerDeviceFingerprint);
    } catch {
      // Non bloquant
    }
  }

  return {
    ok: true,
    decision: 'APPROVE',
    requestId: handover.requestId,
    newDeviceLabel: handover.requestingDeviceLabel,
    requestingDeviceFingerprint: handover.requestingDeviceFingerprint,
    requestingSessionId: handover.requestingSessionId,
  };
}

/**
 * Statut consulté par le nouvel appareil en attente de validation.
 */
export async function getHandoverStatusForRequester(params: {
  userId: string;
  requestId: string;
  deviceFingerprint: string;
  sessionId: string;
}): Promise<HandoverStatusResult> {
  const { lock: existing, handover } = await readActiveLockAndHandover(params.userId);
  const activeDeviceLabel = existing?.deviceLabel || 'Appareil connecté';

  // Si le verrou appartient déjà au demandeur -> APPROVED
  if (
    existing &&
    existing.deviceFingerprint === params.deviceFingerprint &&
    existing.sessionId === params.sessionId
  ) {
    return { status: 'APPROVED', activeDeviceLabel };
  }

  if (!handover || handover.requestId !== params.requestId) {
    return { status: 'EXPIRED', activeDeviceLabel };
  }

  if (handover.status === 'APPROVED') {
    return { status: 'APPROVED', activeDeviceLabel };
  }
  if (handover.status === 'DENIED') {
    return { status: 'DENIED', activeDeviceLabel };
  }
  if (!isHandoverFresh(handover.requestedAtIso)) {
    return { status: 'EXPIRED', activeDeviceLabel };
  }
  return { status: 'PENDING', activeDeviceLabel };
}

/**
 * Annule proprement la demande en attente si le nouvel appareil abandonne.
 */
export async function cancelPendingHandoverByRequester(params: {
  userId: string;
  requestId: string;
  deviceFingerprint: string;
}): Promise<void> {
  const { handover } = await readActiveLockAndHandover(params.userId);
  if (
    handover &&
    handover.requestId === params.requestId &&
    handover.requestingDeviceFingerprint === params.deviceFingerprint &&
    handover.status === 'PENDING'
  ) {
    await persistPendingHandover(null, params.userId);
  }
}

export async function releaseSingleDeviceSession(
  userId: string,
  deviceFingerprint?: string
): Promise<void> {
  const { lock: existing } = await readActiveLockAndHandover(userId);
  if (!existing) return;
  if (deviceFingerprint && existing.deviceFingerprint !== deviceFingerprint) {
    return;
  }
  await persistActiveLock(null, userId);
  await persistPendingHandover(null, userId);
}
