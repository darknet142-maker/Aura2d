/**
 * Service de présence temps réel multi-appareils DROP.
 * Combine :
 * 1. Supabase Realtime Presence + Broadcast (< 1s à la connexion et à la déconnexion)
 * 2. Supabase Postgres Changes sur public.user_session_logs
 * 3. BroadcastChannel local inter-onglets (réactivité instantanée dans le même navigateur)
 * 4. API serveur /api/admin/sessions/audit (source de vérité Postgres persistée)
 */
import { isSupabaseConfigured, supabase } from '../../services/musicService';
import {
  fetchAdminSessionAudit24x7,
  type AdminSessionAudit24x7Overview,
  type UserRewardActivitySummary,
} from './sessionAuditClient.service';

export interface LivePresenceRecord {
  userId: string;
  userEmail: string | null;
  userName: string | null;
  deviceLabel: string;
  sessionId: string;
  isOnline: boolean;
  lastSeenAtIso: string;
  source: 'REALTIME_PRESENCE' | 'SERVER_AUDIT' | 'LOCAL_OFFLINE';
}

export interface PresenceBroadcastEvent {
  userId: string;
  userEmail?: string | null;
  userName?: string | null;
  deviceLabel?: string;
  sessionId?: string;
  status: 'ONLINE' | 'OFFLINE';
  timestampIso: string;
}

const PRESENCE_CHANNEL_NAME = 'drop-presence-live-v1';
const LOCAL_PRESENCE_BC_NAME = 'drop_presence_live_bc_v1';

interface TrackedClientPayload {
  userId: string;
  userEmail: string | null;
  userName: string | null;
  deviceLabel: string;
  sessionId: string;
  onlineAtIso: string;
}

interface AdminListenerCallbacks {
  onPresenceState: (usersMap: Map<string, LivePresenceRecord>) => void;
  onBroadcastEvent: (ev: PresenceBroadcastEvent) => void;
  onPostgresChange: () => void;
  onRealtimeStatus: (connected: boolean) => void;
}

let sharedChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
let sharedSubscribed = false;
let currentTrackedPayload: TrackedClientPayload | null = null;
const adminListeners = new Set<AdminListenerCallbacks>();
let localBroadcast: BroadcastChannel | null = null;

function getLocalPresenceChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return null;
  if (!localBroadcast) {
    localBroadcast = new BroadcastChannel(LOCAL_PRESENCE_BC_NAME);
  }
  return localBroadcast;
}

function postLocalPresence(event: PresenceBroadcastEvent): void {
  try {
    getLocalPresenceChannel()?.postMessage(event);
  } catch {
    // Ignore local channel restrictions
  }
}

function readSharedPresenceUsers(): Map<string, LivePresenceRecord> {
  const map = new Map<string, LivePresenceRecord>();
  if (!sharedChannel) return map;
  try {
    const state = sharedChannel.presenceState<{
      userId?: string;
      userEmail?: string | null;
      userName?: string | null;
      deviceLabel?: string;
      sessionId?: string;
      onlineAtIso?: string;
    }>();
    for (const [key, presences] of Object.entries(state)) {
      const first = Array.isArray(presences) ? presences[0] : undefined;
      const uid = first?.userId || key;
      if (!uid || uid === 'anonymous-observer') continue;
      map.set(uid, {
        userId: uid,
        userEmail: first?.userEmail ?? null,
        userName: first?.userName ?? null,
        deviceLabel: first?.deviceLabel || 'Appareil web',
        sessionId: first?.sessionId || '',
        isOnline: true,
        lastSeenAtIso: first?.onlineAtIso || new Date().toISOString(),
        source: 'REALTIME_PRESENCE',
      });
    }
  } catch {
    // Ignore read error before subscription
  }
  return map;
}

function ensureSharedPresenceChannel(presenceKey?: string): void {
  if (typeof window === 'undefined' || !isSupabaseConfigured() || !supabase) return;
  if (sharedChannel) return;

  try {
    sharedChannel = supabase.channel(PRESENCE_CHANNEL_NAME, {
      config: { presence: { key: presenceKey || 'anonymous-observer' } },
    });

    const emitPresenceSync = () => {
      const usersMap = readSharedPresenceUsers();
      for (const listener of adminListeners) {
        listener.onPresenceState(new Map(usersMap));
      }
    };

    sharedChannel
      .on('presence', { event: 'sync' }, emitPresenceSync)
      .on('presence', { event: 'join' }, emitPresenceSync)
      .on('presence', { event: 'leave' }, emitPresenceSync)
      .on('broadcast', { event: 'USER_PRESENCE_CHANGED' }, ({ payload }) => {
        const ev = payload as PresenceBroadcastEvent;
        for (const listener of adminListeners) {
          listener.onBroadcastEvent(ev);
        }
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_session_logs' },
        () => {
          for (const listener of adminListeners) {
            listener.onPostgresChange();
          }
        }
      )
      .subscribe((status) => {
        sharedSubscribed = status === 'SUBSCRIBED';
        for (const listener of adminListeners) {
          listener.onRealtimeStatus(sharedSubscribed);
        }
        if (sharedSubscribed && sharedChannel && currentTrackedPayload) {
          void sharedChannel.track(currentTrackedPayload);
          void sharedChannel.send({
            type: 'broadcast',
            event: 'USER_PRESENCE_CHANGED',
            payload: {
              ...currentTrackedPayload,
              status: 'ONLINE',
              timestampIso: new Date().toISOString(),
            } satisfies PresenceBroadcastEvent,
          });
        }
      });
  } catch {
    sharedChannel = null;
    sharedSubscribed = false;
  }
}

function teardownSharedChannelIfUnused(): void {
  if (!sharedChannel || !supabase) return;
  if (currentTrackedPayload !== null || adminListeners.size > 0) return;
  const ch = sharedChannel;
  sharedChannel = null;
  sharedSubscribed = false;
  try {
    void supabase.removeChannel(ch);
  } catch {
    // Ignore cleanup error
  }
}

export function startLivePresenceClient(params: {
  userId: string;
  userEmail?: string | null;
  userName?: string | null;
  deviceLabel: string;
  sessionId: string;
}): () => void {
  if (typeof window === 'undefined' || !params.userId) return () => {};
  const nowIso = new Date().toISOString();
  const payload: TrackedClientPayload = {
    userId: params.userId,
    userEmail: params.userEmail ?? null,
    userName: params.userName ?? null,
    deviceLabel: params.deviceLabel,
    sessionId: params.sessionId,
    onlineAtIso: nowIso,
  };

  currentTrackedPayload = payload;

  postLocalPresence({
    ...payload,
    status: 'ONLINE',
    timestampIso: nowIso,
  });

  // Recrée le canal si le précédent utilisait la clé anonyme afin d'attacher presence.key = userId
  if (sharedChannel && supabase) {
    const prevKey = (sharedChannel as unknown as { params?: { config?: { presence?: { key?: string } } } })?.params?.config?.presence?.key;
    if (prevKey && prevKey !== params.userId && adminListeners.size === 0) {
      const old = sharedChannel;
      sharedChannel = null;
      sharedSubscribed = false;
      void supabase.removeChannel(old);
    }
  }

  ensureSharedPresenceChannel(params.userId);

  if (sharedChannel && sharedSubscribed) {
    void sharedChannel.track(payload);
    void sharedChannel.send({
      type: 'broadcast',
      event: 'USER_PRESENCE_CHANGED',
      payload: {
        ...payload,
        status: 'ONLINE',
        timestampIso: nowIso,
      } satisfies PresenceBroadcastEvent,
    });
  }

  return () => {
    stopLivePresenceClient({
      userId: params.userId,
      userEmail: params.userEmail,
      userName: params.userName,
      deviceLabel: params.deviceLabel,
      sessionId: params.sessionId,
    });
  };
}

export function stopLivePresenceClient(params: {
  userId?: string | null;
  userEmail?: string | null;
  userName?: string | null;
  deviceLabel?: string;
  sessionId?: string;
}): void {
  if (typeof window === 'undefined' || !params.userId) return;
  const nowIso = new Date().toISOString();
  const offEvent: PresenceBroadcastEvent = {
    userId: params.userId,
    userEmail: params.userEmail ?? null,
    userName: params.userName ?? null,
    deviceLabel: params.deviceLabel,
    sessionId: params.sessionId,
    status: 'OFFLINE',
    timestampIso: nowIso,
  };

  currentTrackedPayload = null;
  postLocalPresence(offEvent);

  if (sharedChannel) {
    try {
      void sharedChannel
        .send({
          type: 'broadcast',
          event: 'USER_PRESENCE_CHANGED',
          payload: offEvent,
        })
        .catch(() => {});
      void sharedChannel.untrack().catch(() => {});
    } catch {
      // Ignore cleanup error
    }
    window.setTimeout(() => {
      teardownSharedChannelIfUnused();
    }, 150);
  }
}

export interface AdminPresenceSnapshot {
  overview: AdminSessionAudit24x7Overview | null;
  onlineUserIds: Set<string>;
  onlineEmailsLower: Set<string>;
  byUserId: Map<string, LivePresenceRecord>;
  byEmailLower: Map<string, LivePresenceRecord>;
  onlineCount: number;
  realtimeConnected: boolean;
  lastUpdatedIso: string | null;
  refreshNow: () => Promise<void>;
}

/**
 * Fusionne les états WebSocket Supabase Presence, Broadcast et Audit Serveur 24/7.
 */
export function buildMergedPresenceMaps(params: {
  overview: AdminSessionAudit24x7Overview | null;
  wsOnlineUsers: Map<string, LivePresenceRecord>;
  explicitOfflineAtMs: Map<string, number>;
}): {
  onlineUserIds: Set<string>;
  onlineEmailsLower: Set<string>;
  byUserId: Map<string, LivePresenceRecord>;
  byEmailLower: Map<string, LivePresenceRecord>;
  onlineCount: number;
} {
  const byUserId = new Map<string, LivePresenceRecord>();
  const byEmailLower = new Map<string, LivePresenceRecord>();
  const onlineUserIds = new Set<string>();
  const onlineEmailsLower = new Set<string>();

  const registerRecord = (rec: LivePresenceRecord) => {
    byUserId.set(rec.userId, rec);
    if (rec.userEmail) {
      byEmailLower.set(rec.userEmail.toLowerCase(), rec);
    }
    if (rec.isOnline) {
      onlineUserIds.add(rec.userId);
      if (rec.userEmail) onlineEmailsLower.add(rec.userEmail.toLowerCase());
    }
  };

  if (params.overview) {
    for (const sum of params.overview.userSummaries) {
      const explicitOffMs = params.explicitOfflineAtMs.get(sum.userId) ?? 0;
      const lastServerBeatMs = Date.parse(sum.lastConnectedAtIso || '') || 0;
      const wsOnline = params.wsOnlineUsers.get(sum.userId);
      const isOnline =
        Boolean(wsOnline?.isOnline) ||
        (sum.isOnlineNow && explicitOffMs <= lastServerBeatMs);

      registerRecord({
        userId: sum.userId,
        userEmail: sum.userEmail,
        userName: sum.userName,
        deviceLabel: wsOnline?.deviceLabel || sum.lastDeviceLabel,
        sessionId: wsOnline?.sessionId || '',
        isOnline,
        lastSeenAtIso: wsOnline?.lastSeenAtIso || sum.lastConnectedAtIso || sum.lastDisconnectedAtIso || '',
        source: wsOnline?.isOnline ? 'REALTIME_PRESENCE' : 'SERVER_AUDIT',
      });
    }
  }

  for (const [uid, wsRec] of params.wsOnlineUsers.entries()) {
    if (!byUserId.has(uid) && wsRec.isOnline) {
      registerRecord(wsRec);
    }
  }

  return {
    onlineUserIds,
    onlineEmailsLower,
    byUserId,
    byEmailLower,
    onlineCount: onlineUserIds.size,
  };
}

export function resolveUserOnlinePresence(
  user: { id: string; email?: string | null },
  snapshot: Pick<AdminPresenceSnapshot, 'byUserId' | 'byEmailLower'> | null | undefined
): LivePresenceRecord | null {
  if (!snapshot) return null;
  const byId = snapshot.byUserId.get(user.id);
  if (byId) return byId;
  if (user.email) {
    const byEmail = snapshot.byEmailLower.get(user.email.toLowerCase());
    if (byEmail) return byEmail;
  }
  return null;
}

export function subscribeAdminLivePresence(params: {
  accessToken: string | null;
  filterUserId?: string;
  onUpdate: (state: Omit<AdminPresenceSnapshot, 'refreshNow'>) => void;
}): { refreshNow: () => Promise<void>; cleanup: () => void } {
  const wsOnlineUsers = new Map<string, LivePresenceRecord>(readSharedPresenceUsers());
  const explicitOfflineAtMs = new Map<string, number>();
  let currentOverview: AdminSessionAudit24x7Overview | null = null;
  let realtimeConnected = sharedSubscribed;
  let disposed = false;

  const emit = () => {
    if (disposed) return;
    const merged = buildMergedPresenceMaps({
      overview: currentOverview,
      wsOnlineUsers,
      explicitOfflineAtMs,
    });
    params.onUpdate({
      overview: currentOverview,
      ...merged,
      realtimeConnected,
      lastUpdatedIso: new Date().toISOString(),
    });
  };

  const applyEvent = (ev: PresenceBroadcastEvent) => {
    if (!ev || !ev.userId) return;
    if (params.filterUserId && ev.userId !== params.filterUserId) return;
    const tsMs = Date.parse(ev.timestampIso) || Date.now();
    if (ev.status === 'ONLINE') {
      explicitOfflineAtMs.delete(ev.userId);
      wsOnlineUsers.set(ev.userId, {
        userId: ev.userId,
        userEmail: ev.userEmail ?? null,
        userName: ev.userName ?? null,
        deviceLabel: ev.deviceLabel || 'Appareil web',
        sessionId: ev.sessionId || '',
        isOnline: true,
        lastSeenAtIso: ev.timestampIso,
        source: 'REALTIME_PRESENCE',
      });
    } else {
      explicitOfflineAtMs.set(ev.userId, tsMs);
      wsOnlineUsers.delete(ev.userId);
      if (currentOverview) {
        currentOverview = {
          ...currentOverview,
          userSummaries: currentOverview.userSummaries.map((s: UserRewardActivitySummary) =>
            s.userId === ev.userId
              ? {
                  ...s,
                  isOnlineNow: false,
                  lastDisconnectedAtIso: ev.timestampIso,
                  lastDisconnectReason: 'LOGOUT',
                }
              : s
          ),
        };
      }
    }
    emit();
  };

  const refreshNow = async () => {
    if (disposed || !params.accessToken) return;
    const data = await fetchAdminSessionAudit24x7(params.accessToken, params.filterUserId);
    if (data && !disposed) {
      currentOverview = data;
      emit();
    }
  };

  // 1. Chargement initial + polling 5s tant que l'onglet Admin est visible
  void refreshNow();
  const pollTimer =
    typeof window !== 'undefined'
      ? window.setInterval(() => {
          if (typeof document === 'undefined' || document.visibilityState === 'visible') {
            void refreshNow();
          }
        }, 5_000)
      : null;

  // 2. BroadcastChannel local (réaction < 50 ms entre onglets du même poste)
  const localBc = getLocalPresenceChannel();
  const onLocalMessage = (event: MessageEvent<PresenceBroadcastEvent>) => {
    if (event.data) {
      applyEvent(event.data);
      void refreshNow();
    }
  };
  localBc?.addEventListener('message', onLocalMessage);

  // 3. Abonnement au canal Supabase Realtime partagé
  const listenerEntry: AdminListenerCallbacks = {
    onPresenceState: (usersMap) => {
      wsOnlineUsers.clear();
      for (const [uid, rec] of usersMap.entries()) {
        if (params.filterUserId && uid !== params.filterUserId) continue;
        explicitOfflineAtMs.delete(uid);
        wsOnlineUsers.set(uid, rec);
      }
      emit();
    },
    onBroadcastEvent: (ev) => {
      applyEvent(ev);
      void refreshNow();
    },
    onPostgresChange: () => {
      void refreshNow();
    },
    onRealtimeStatus: (connected) => {
      realtimeConnected = connected;
      emit();
    },
  };

  adminListeners.add(listenerEntry);
  ensureSharedPresenceChannel(currentTrackedPayload?.userId);
  emit();

  return {
    refreshNow,
    cleanup: () => {
      disposed = true;
      if (pollTimer !== null && typeof window !== 'undefined') {
        window.clearInterval(pollTimer);
      }
      localBc?.removeEventListener('message', onLocalMessage);
      adminListeners.delete(listenerEntry);
      teardownSharedChannelIfUnused();
    },
  };
}
