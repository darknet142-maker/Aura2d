/**
 * Service serveur de supervision 24/7 des connexions / déconnexions utilisateurs
 * et de calcul des métriques de fidélité & éligibilité aux récompenses DROP.
 * Persiste dans Supabase (public.user_session_logs) avec repli mémoire.
 */
import {
  getServerSupabase,
  getServerSupabaseAdmin,
} from '../../src/services/cloud/serverSupabaseBridge.js';
import { maskIpAddress } from './deviceTelemetryServer.service.js';

export type SessionDisconnectReason =
  | 'ACTIVE'
  | 'LOGOUT'
  | 'TAB_CLOSED'
  | 'HANDOVER'
  | 'TIMEOUT'
  | 'REVOKED';

export interface ServerUserSessionLog {
  id: string;
  userId: string;
  userEmail: string | null;
  userName: string | null;
  deviceId: string;
  deviceLabel: string;
  deviceType: 'MOBILE' | 'TABLET' | 'DESKTOP';
  osName: string;
  browserName: string;
  networkType: string | null;
  ipMasked: string;
  geoLabel: string;
  appVersion: string | null;
  connectedAtIso: string;
  lastHeartbeatAtIso: string;
  disconnectedAtIso: string | null;
  disconnectReason: SessionDisconnectReason;
  durationSeconds: number;
  tracksPlayedCount: number;
  videosWatchedCount: number;
  offlineSyncCount: number;
  isOnlineNow: boolean;
}

export interface UserRewardActivitySummary {
  userId: string;
  userEmail: string | null;
  userName: string;
  isOnlineNow: boolean;
  lastConnectedAtIso: string | null;
  lastDisconnectedAtIso: string | null;
  lastDisconnectReason: SessionDisconnectReason;
  lastDeviceLabel: string;
  totalSessionsCount: number;
  sessionsLast7Days: number;
  totalActiveSecondsAllTime: number;
  totalActiveSecondsLast7Days: number;
  totalActiveSecondsToday: number;
  avgSessionDurationSeconds: number;
  currentStreakDays: number;
  bestStreakDays: number;
  activeDaysLast30: number;
  favoriteTimeSlot: 'MATIN' | 'APRES_MIDI' | 'SOIREE' | 'NUIT';
  favoriteTimeSlotLabel: string;
  tracksPlayedTotal: number;
  videosWatchedTotal: number;
  offlineSyncTotal: number;
  loyaltyScore: number; // 0-100 basé sur signaux réels
  rewardEligibilityTier: 'ELIGIBLE_DIAMANT' | 'ELIGIBLE_OR' | 'ELIGIBLE_ARGENT' | 'EN_PROGRESSION';
  recommendedRewardNote: string;
}

export interface AdminSessionAudit24x7Overview {
  generatedAtIso: string;
  onlineUsersCount: number;
  activeSessionsCount: number;
  totalSessionsLogged: number;
  sessionsTodayCount: number;
  avgSessionDurationSeconds: number;
  rewardEligibleUsersCount: number;
  userSummaries: UserRewardActivitySummary[];
  recentSessions: ServerUserSessionLog[];
}

const ONLINE_HEARTBEAT_WINDOW_MS = 135 * 1000; // 135s = présence fiable avec heartbeat 60s (présence instantanée via Supabase Realtime)
const memorySessions = new Map<string, ServerUserSessionLog>();

export function resetSessionAudit24x7ForTests(): void {
  memorySessions.clear();
}

function getLiveSupabase() {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') return null;
  return getServerSupabaseAdmin() ?? getServerSupabase();
}

function computeIsOnline(
  disconnectedAtIso: string | null,
  lastHeartbeatAtIso: string,
  nowMs: number = Date.now()
): boolean {
  if (disconnectedAtIso) return false;
  const hbMs = Date.parse(lastHeartbeatAtIso);
  if (!Number.isFinite(hbMs)) return false;
  return nowMs - hbMs <= ONLINE_HEARTBEAT_WINDOW_MS;
}

function mapSupabaseSessionRow(row: Record<string, unknown>, nowMs: number): ServerUserSessionLog {
  const connectedAtIso = String(row.connected_at || new Date().toISOString());
  const lastHeartbeatAtIso = String(row.last_heartbeat_at || connectedAtIso);
  const disconnectedAtIso =
    typeof row.disconnected_at === 'string' && row.disconnected_at ? row.disconnected_at : null;
  const rawReason = String(row.disconnect_reason || 'ACTIVE');
  const disconnectReason: SessionDisconnectReason =
    rawReason === 'LOGOUT' ||
    rawReason === 'TAB_CLOSED' ||
    rawReason === 'HANDOVER' ||
    rawReason === 'TIMEOUT' ||
    rawReason === 'REVOKED'
      ? rawReason
      : 'ACTIVE';

  const isOnlineNow = computeIsOnline(disconnectedAtIso, lastHeartbeatAtIso, nowMs);
  const effectiveDisconnectedAtIso =
    disconnectedAtIso ?? (!isOnlineNow && disconnectReason === 'ACTIVE' ? lastHeartbeatAtIso : null);
  const effectiveReason: SessionDisconnectReason =
    !isOnlineNow && disconnectReason === 'ACTIVE' ? 'TIMEOUT' : disconnectReason;

  const parsedDuration = Number(row.duration_seconds);
  const computedDuration =
    Number.isFinite(parsedDuration) && parsedDuration > 0
      ? Math.floor(parsedDuration)
      : Math.max(
          0,
          Math.floor(
            (Date.parse(effectiveDisconnectedAtIso || lastHeartbeatAtIso) -
              Date.parse(connectedAtIso)) /
              1000
          )
        );

  return {
    id: String(row.id),
    userId: String(row.user_id),
    userEmail: typeof row.user_email === 'string' ? row.user_email : null,
    userName: typeof row.user_name === 'string' ? row.user_name : null,
    deviceId: String(row.device_id || 'unknown-device'),
    deviceLabel: String(row.device_label || 'Appareil web'),
    deviceType:
      row.device_type === 'MOBILE' || row.device_type === 'TABLET' ? row.device_type : 'DESKTOP',
    osName: String(row.os_name || 'Inconnu'),
    browserName: String(row.browser_name || 'Navigateur'),
    networkType: typeof row.network_type === 'string' ? row.network_type : null,
    ipMasked: typeof row.ip_masked === 'string' ? row.ip_masked : 'Non exposée',
    geoLabel: typeof row.geo_label === 'string' ? row.geo_label : 'Réseau web',
    appVersion: typeof row.app_version === 'string' ? row.app_version : null,
    connectedAtIso,
    lastHeartbeatAtIso,
    disconnectedAtIso: effectiveDisconnectedAtIso,
    disconnectReason: effectiveReason,
    durationSeconds: computedDuration,
    tracksPlayedCount: Math.max(0, Math.floor(Number(row.tracks_played_count) || 0)),
    videosWatchedCount: Math.max(0, Math.floor(Number(row.videos_watched_count) || 0)),
    offlineSyncCount: Math.max(0, Math.floor(Number(row.offline_sync_count) || 0)),
    isOnlineNow,
  };
}

export async function recordSessionConnect(params: {
  sessionId?: string;
  userId: string;
  userEmail?: string | null;
  userName?: string | null;
  deviceId: string;
  deviceLabel: string;
  deviceType: 'MOBILE' | 'TABLET' | 'DESKTOP';
  osName: string;
  browserName: string;
  networkType?: string | null;
  appVersion?: string | null;
  rawIp?: string;
  vercelCity?: string;
  vercelCountry?: string;
}): Promise<ServerUserSessionLog> {
  const nowIso = new Date().toISOString();
  const id =
    params.sessionId && params.sessionId.trim().length >= 8
      ? params.sessionId.trim()
      : `slog-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  const city = params.vercelCity ? decodeURIComponent(params.vercelCity) : '';
  const country = params.vercelCountry || '';
  const geoLabel = city && country ? `${city}, ${country}` : country || 'Réseau web';

  // Ferme proprement d'anciennes sessions ouvertes sur ce même appareil/utilisateur si présentes en mémoire
  for (const [key, existing] of memorySessions.entries()) {
    if (
      existing.userId === params.userId &&
      existing.deviceId === params.deviceId &&
      existing.id !== id &&
      !existing.disconnectedAtIso
    ) {
      const closedDuration = Math.max(
        existing.durationSeconds,
        Math.floor((Date.parse(nowIso) - Date.parse(existing.connectedAtIso)) / 1000)
      );
      memorySessions.set(key, {
        ...existing,
        disconnectedAtIso: existing.lastHeartbeatAtIso || nowIso,
        disconnectReason: 'TIMEOUT',
        durationSeconds: Math.max(0, closedDuration),
        isOnlineNow: false,
      });
    }
  }

  const prevSameId = memorySessions.get(id);
  const record: ServerUserSessionLog = {
    id,
    userId: params.userId,
    userEmail: params.userEmail ? params.userEmail.toLowerCase() : prevSameId?.userEmail ?? null,
    userName: params.userName || prevSameId?.userName || null,
    deviceId: params.deviceId,
    deviceLabel: params.deviceLabel,
    deviceType: params.deviceType,
    osName: params.osName,
    browserName: params.browserName,
    networkType: params.networkType ?? null,
    ipMasked: maskIpAddress(params.rawIp),
    geoLabel,
    appVersion: params.appVersion ?? null,
    connectedAtIso: prevSameId?.connectedAtIso || nowIso,
    lastHeartbeatAtIso: nowIso,
    disconnectedAtIso: null,
    disconnectReason: 'ACTIVE',
    durationSeconds: prevSameId?.durationSeconds ?? 0,
    tracksPlayedCount: prevSameId?.tracksPlayedCount ?? 0,
    videosWatchedCount: prevSameId?.videosWatchedCount ?? 0,
    offlineSyncCount: prevSameId?.offlineSyncCount ?? 0,
    isOnlineNow: true,
  };

  memorySessions.set(id, record);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb.from('user_session_logs').upsert(
        [
          {
            id: record.id,
            user_id: record.userId,
            user_email: record.userEmail,
            user_name: record.userName,
            device_id: record.deviceId,
            device_label: record.deviceLabel,
            device_type: record.deviceType,
            os_name: record.osName,
            browser_name: record.browserName,
            network_type: record.networkType,
            ip_masked: record.ipMasked,
            geo_label: record.geoLabel,
            app_version: record.appVersion,
            connected_at: record.connectedAtIso,
            last_heartbeat_at: record.lastHeartbeatAtIso,
            disconnected_at: null,
            disconnect_reason: 'ACTIVE',
            duration_seconds: record.durationSeconds,
            tracks_played_count: record.tracksPlayedCount,
            videos_watched_count: record.videosWatchedCount,
            offline_sync_count: record.offlineSyncCount,
          },
        ],
        { onConflict: 'id' }
      );
    } catch {
      // Fallback mémoire garanti
    }
  }

  return record;
}

export async function recordSessionHeartbeat(params: {
  sessionId: string;
  userId: string;
  tracksPlayedDelta?: number;
  videosWatchedDelta?: number;
  offlineSyncDelta?: number;
  networkType?: string | null;
}): Promise<ServerUserSessionLog | null> {
  const nowIso = new Date().toISOString();
  const existing = memorySessions.get(params.sessionId);
  const nowMs = Date.parse(nowIso);

  const nextTracks =
    (existing?.tracksPlayedCount ?? 0) + Math.max(0, Math.floor(params.tracksPlayedDelta ?? 0));
  const nextVideos =
    (existing?.videosWatchedCount ?? 0) + Math.max(0, Math.floor(params.videosWatchedDelta ?? 0));
  const nextOffline =
    (existing?.offlineSyncCount ?? 0) + Math.max(0, Math.floor(params.offlineSyncDelta ?? 0));

  if (existing && existing.userId === params.userId) {
    const duration = Math.max(
      existing.durationSeconds,
      Math.floor((nowMs - Date.parse(existing.connectedAtIso)) / 1000)
    );
    const updated: ServerUserSessionLog = {
      ...existing,
      lastHeartbeatAtIso: nowIso,
      disconnectedAtIso: null,
      disconnectReason: 'ACTIVE',
      durationSeconds: Math.max(0, duration),
      tracksPlayedCount: nextTracks,
      videosWatchedCount: nextVideos,
      offlineSyncCount: nextOffline,
      networkType: params.networkType ?? existing.networkType,
      isOnlineNow: true,
    };
    memorySessions.set(params.sessionId, updated);

    const sb = getLiveSupabase();
    if (sb) {
      try {
        await sb
          .from('user_session_logs')
          .update({
            last_heartbeat_at: updated.lastHeartbeatAtIso,
            disconnected_at: null,
            disconnect_reason: 'ACTIVE',
            duration_seconds: updated.durationSeconds,
            tracks_played_count: updated.tracksPlayedCount,
            videos_watched_count: updated.videosWatchedCount,
            offline_sync_count: updated.offlineSyncCount,
            network_type: updated.networkType,
          })
          .eq('id', params.sessionId)
          .eq('user_id', params.userId);
      } catch {
        // Ignore DB transient error
      }
    }
    return updated;
  }

  // En environnement serverless cold-start, le sessionId existe dans Supabase mais pas en mémoire locale
  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('user_session_logs')
        .select('*')
        .eq('id', params.sessionId)
        .eq('user_id', params.userId)
        .maybeSingle();

      if (data) {
        const mapped = mapSupabaseSessionRow(data as Record<string, unknown>, nowMs);
        const duration = Math.max(
          mapped.durationSeconds,
          Math.floor((nowMs - Date.parse(mapped.connectedAtIso)) / 1000)
        );
        const updated: ServerUserSessionLog = {
          ...mapped,
          lastHeartbeatAtIso: nowIso,
          disconnectedAtIso: null,
          disconnectReason: 'ACTIVE',
          durationSeconds: Math.max(0, duration),
          tracksPlayedCount:
            mapped.tracksPlayedCount + Math.max(0, Math.floor(params.tracksPlayedDelta ?? 0)),
          videosWatchedCount:
            mapped.videosWatchedCount + Math.max(0, Math.floor(params.videosWatchedDelta ?? 0)),
          offlineSyncCount:
            mapped.offlineSyncCount + Math.max(0, Math.floor(params.offlineSyncDelta ?? 0)),
          networkType: params.networkType ?? mapped.networkType,
          isOnlineNow: true,
        };
        memorySessions.set(params.sessionId, updated);
        await sb
          .from('user_session_logs')
          .update({
            last_heartbeat_at: updated.lastHeartbeatAtIso,
            disconnected_at: null,
            disconnect_reason: 'ACTIVE',
            duration_seconds: updated.durationSeconds,
            tracks_played_count: updated.tracksPlayedCount,
            videos_watched_count: updated.videosWatchedCount,
            offline_sync_count: updated.offlineSyncCount,
            network_type: updated.networkType,
          })
          .eq('id', params.sessionId)
          .eq('user_id', params.userId);
        return updated;
      }
    } catch {
      // Ignore error
    }
  }

  return null;
}

export async function recordSessionDisconnect(params: {
  sessionId: string;
  userId?: string;
  reason?: Exclude<SessionDisconnectReason, 'ACTIVE'>;
}): Promise<ServerUserSessionLog | null> {
  const nowIso = new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  const reason: Exclude<SessionDisconnectReason, 'ACTIVE'> = params.reason || 'LOGOUT';

  const existing = memorySessions.get(params.sessionId);
  if (existing && (!params.userId || existing.userId === params.userId)) {
    const duration = Math.max(
      existing.durationSeconds,
      Math.floor((nowMs - Date.parse(existing.connectedAtIso)) / 1000)
    );
    const updated: ServerUserSessionLog = {
      ...existing,
      lastHeartbeatAtIso: nowIso,
      disconnectedAtIso: nowIso,
      disconnectReason: reason,
      durationSeconds: Math.max(0, duration),
      isOnlineNow: false,
    };
    memorySessions.set(params.sessionId, updated);

    const sb = getLiveSupabase();
    if (sb) {
      try {
        await sb
          .from('user_session_logs')
          .update({
            last_heartbeat_at: nowIso,
            disconnected_at: nowIso,
            disconnect_reason: reason,
            duration_seconds: updated.durationSeconds,
          })
          .eq('id', params.sessionId);
      } catch {
        // Ignore error
      }
    }
    return updated;
  }

  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('user_session_logs')
        .select('*')
        .eq('id', params.sessionId)
        .maybeSingle();

      if (data) {
        const mapped = mapSupabaseSessionRow(data as Record<string, unknown>, nowMs);
        if (params.userId && mapped.userId !== params.userId) return null;
        const duration = Math.max(
          mapped.durationSeconds,
          Math.floor((nowMs - Date.parse(mapped.connectedAtIso)) / 1000)
        );
        const updated: ServerUserSessionLog = {
          ...mapped,
          lastHeartbeatAtIso: nowIso,
          disconnectedAtIso: nowIso,
          disconnectReason: reason,
          durationSeconds: Math.max(0, duration),
          isOnlineNow: false,
        };
        memorySessions.set(params.sessionId, updated);
        await sb
          .from('user_session_logs')
          .update({
            last_heartbeat_at: nowIso,
            disconnected_at: nowIso,
            disconnect_reason: reason,
            duration_seconds: updated.durationSeconds,
          })
          .eq('id', params.sessionId);
        return updated;
      }
    } catch {
      // Ignore error
    }
  }

  return null;
}

function getLocalDayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '1970-01-01';
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function computeStreaks(dayKeysDesc: string[]): { currentStreak: number; bestStreak: number } {
  if (dayKeysDesc.length === 0) return { currentStreak: 0, bestStreak: 0 };
  const uniqueAsc = Array.from(new Set(dayKeysDesc)).sort();
  let bestStreak = 1;
  let run = 1;

  for (let i = 1; i < uniqueAsc.length; i++) {
    const prevMs = Date.parse(`${uniqueAsc[i - 1]}T00:00:00Z`);
    const curMs = Date.parse(`${uniqueAsc[i]}T00:00:00Z`);
    const diffDays = Math.round((curMs - prevMs) / 86_400_000);
    if (diffDays === 1) {
      run += 1;
      if (run > bestStreak) bestStreak = run;
    } else if (diffDays > 1) {
      run = 1;
    }
  }

  // Série courante active si le dernier jour actif est aujourd'hui ou hier
  const todayKey = getLocalDayKey(new Date().toISOString());
  const todayMs = Date.parse(`${todayKey}T00:00:00Z`);
  const lastDayMs = Date.parse(`${uniqueAsc[uniqueAsc.length - 1]}T00:00:00Z`);
  const gapToToday = Math.round((todayMs - lastDayMs) / 86_400_000);
  const currentStreak = gapToToday <= 1 ? run : 0;

  return { currentStreak, bestStreak };
}

function resolveFavoriteTimeSlot(sessions: ServerUserSessionLog[]): {
  slot: 'MATIN' | 'APRES_MIDI' | 'SOIREE' | 'NUIT';
  label: string;
} {
  const counts = { MATIN: 0, APRES_MIDI: 0, SOIREE: 0, NUIT: 0 };
  for (const s of sessions) {
    const d = new Date(s.connectedAtIso);
    const hour = Number.isNaN(d.getTime()) ? 12 : d.getHours();
    if (hour >= 6 && hour < 12) counts.MATIN += 1;
    else if (hour >= 12 && hour < 18) counts.APRES_MIDI += 1;
    else if (hour >= 18 && hour < 22) counts.SOIREE += 1;
    else counts.NUIT += 1;
  }

  const ordered = (Object.entries(counts) as Array<[keyof typeof counts, number]>).sort(
    (a, b) => b[1] - a[1]
  );
  const winner = ordered[0]?.[0] || 'SOIREE';
  const labels: Record<typeof winner, string> = {
    MATIN: 'Matin (06h – 12h)',
    APRES_MIDI: 'Après-midi (12h – 18h)',
    SOIREE: 'Soirée (18h – 22h)',
    NUIT: 'Nuit (22h – 06h)',
  };
  return { slot: winner, label: labels[winner] };
}

function computeLoyaltyRewardProfile(params: {
  currentStreakDays: number;
  activeDaysLast30: number;
  totalActiveSecondsLast7Days: number;
  tracksPlayedTotal: number;
  videosWatchedTotal: number;
}): {
  loyaltyScore: number;
  tier: UserRewardActivitySummary['rewardEligibilityTier'];
  note: string;
} {
  const streakPts = Math.min(30, params.currentStreakDays * 5);
  const regularityPts = Math.min(25, params.activeDaysLast30 * 2);
  const presenceMinutes7d = params.totalActiveSecondsLast7Days / 60;
  const presencePts = Math.min(25, Math.round(presenceMinutes7d / 10));
  const contentPts = Math.min(20, params.tracksPlayedTotal + params.videosWatchedTotal * 2);
  const loyaltyScore = Math.max(0, Math.min(100, streakPts + regularityPts + presencePts + contentPts));

  if (loyaltyScore >= 80) {
    return {
      loyaltyScore,
      tier: 'ELIGIBLE_DIAMANT',
      note: 'Super Ambassadeur : éligible Pass Premium offert + bonus jetons prioritaire',
    };
  }
  if (loyaltyScore >= 55) {
    return {
      loyaltyScore,
      tier: 'ELIGIBLE_OR',
      note: 'Fidélité confirmée : éligible récompense hebdomadaire (jetons / Pass 7j)',
    };
  }
  if (loyaltyScore >= 25) {
    return {
      loyaltyScore,
      tier: 'ELIGIBLE_ARGENT',
      note: 'Membre actif : éligible micro-récompense de régularité',
    };
  }
  return {
    loyaltyScore,
    tier: 'EN_PROGRESSION',
    note: 'Activité en cours de construction',
  };
}

export async function getAdminSessionAudit24x7Overview(filters?: {
  userId?: string;
  limit?: number;
}): Promise<AdminSessionAudit24x7Overview> {
  const nowMs = Date.now();
  const limit = Math.min(500, Math.max(20, filters?.limit ?? 200));
  const merged = new Map<string, ServerUserSessionLog>();

  for (const s of memorySessions.values()) {
    if (filters?.userId && s.userId !== filters.userId) continue;
    const isOnlineNow = computeIsOnline(s.disconnectedAtIso, s.lastHeartbeatAtIso, nowMs);
    merged.set(s.id, {
      ...s,
      isOnlineNow,
      disconnectedAtIso:
        s.disconnectedAtIso ?? (!isOnlineNow && s.disconnectReason === 'ACTIVE' ? s.lastHeartbeatAtIso : null),
      disconnectReason:
        !isOnlineNow && s.disconnectReason === 'ACTIVE' ? 'TIMEOUT' : s.disconnectReason,
    });
  }

  const sb = getLiveSupabase();
  if (sb) {
    try {
      let query = sb
        .from('user_session_logs')
        .select('*')
        .order('connected_at', { ascending: false })
        .limit(limit);
      if (filters?.userId) {
        query = query.eq('user_id', filters.userId);
      }
      const { data } = await query;
      if (Array.isArray(data)) {
        for (const row of data) {
          const mapped = mapSupabaseSessionRow(row as Record<string, unknown>, nowMs);
          merged.set(mapped.id, mapped);
        }
      }
    } catch {
      // Fallback mémoire uniquement
    }
  }

  const allSessions = Array.from(merged.values()).sort(
    (a, b) => Date.parse(b.connectedAtIso) - Date.parse(a.connectedAtIso)
  );

  const todayKey = getLocalDayKey(new Date(nowMs).toISOString());
  const sevenDaysAgoMs = nowMs - 7 * 86_400_000;
  const thirtyDaysAgoMs = nowMs - 30 * 86_400_000;

  const byUser = new Map<string, ServerUserSessionLog[]>();
  for (const sess of allSessions) {
    const arr = byUser.get(sess.userId) || [];
    arr.push(sess);
    byUser.set(sess.userId, arr);
  }

  const userSummaries: UserRewardActivitySummary[] = [];
  for (const [userId, sessions] of byUser.entries()) {
    const sorted = [...sessions].sort(
      (a, b) => Date.parse(b.connectedAtIso) - Date.parse(a.connectedAtIso)
    );
    const latest = sorted[0];
    const lastClosed = sorted.find((s) => Boolean(s.disconnectedAtIso));
    const isOnlineNow = sorted.some((s) => s.isOnlineNow);

    let totalActiveSecondsAllTime = 0;
    let totalActiveSecondsLast7Days = 0;
    let totalActiveSecondsToday = 0;
    let sessionsLast7Days = 0;
    let tracksPlayedTotal = 0;
    let videosWatchedTotal = 0;
    let offlineSyncTotal = 0;
    const dayKeys: string[] = [];
    const activeDays30Set = new Set<string>();

    for (const s of sorted) {
      totalActiveSecondsAllTime += s.durationSeconds;
      tracksPlayedTotal += s.tracksPlayedCount;
      videosWatchedTotal += s.videosWatchedCount;
      offlineSyncTotal += s.offlineSyncCount;

      const connMs = Date.parse(s.connectedAtIso);
      const dayKey = getLocalDayKey(s.connectedAtIso);
      dayKeys.push(dayKey);
      if (connMs >= thirtyDaysAgoMs) {
        activeDays30Set.add(dayKey);
      }
      if (connMs >= sevenDaysAgoMs) {
        sessionsLast7Days += 1;
        totalActiveSecondsLast7Days += s.durationSeconds;
      }
      if (dayKey === todayKey) {
        totalActiveSecondsToday += s.durationSeconds;
      }
    }

    const { currentStreak, bestStreak } = computeStreaks(dayKeys);
    const favSlot = resolveFavoriteTimeSlot(sorted);
    const rewardProfile = computeLoyaltyRewardProfile({
      currentStreakDays: currentStreak,
      activeDaysLast30: activeDays30Set.size,
      totalActiveSecondsLast7Days,
      tracksPlayedTotal,
      videosWatchedTotal,
    });

    userSummaries.push({
      userId,
      userEmail: latest.userEmail,
      userName: latest.userName || latest.userEmail?.split('@')[0] || userId,
      isOnlineNow,
      lastConnectedAtIso: latest.connectedAtIso,
      lastDisconnectedAtIso: lastClosed?.disconnectedAtIso ?? null,
      lastDisconnectReason: isOnlineNow ? 'ACTIVE' : lastClosed?.disconnectReason ?? latest.disconnectReason,
      lastDeviceLabel: latest.deviceLabel,
      totalSessionsCount: sorted.length,
      sessionsLast7Days,
      totalActiveSecondsAllTime,
      totalActiveSecondsLast7Days,
      totalActiveSecondsToday,
      avgSessionDurationSeconds:
        sorted.length > 0 ? Math.round(totalActiveSecondsAllTime / sorted.length) : 0,
      currentStreakDays: currentStreak,
      bestStreakDays: bestStreak,
      activeDaysLast30: activeDays30Set.size,
      favoriteTimeSlot: favSlot.slot,
      favoriteTimeSlotLabel: favSlot.label,
      tracksPlayedTotal,
      videosWatchedTotal,
      offlineSyncTotal,
      loyaltyScore: rewardProfile.loyaltyScore,
      rewardEligibilityTier: rewardProfile.tier,
      recommendedRewardNote: rewardProfile.note,
    });
  }

  userSummaries.sort((a, b) => {
    if (a.isOnlineNow !== b.isOnlineNow) return a.isOnlineNow ? -1 : 1;
    if (b.loyaltyScore !== a.loyaltyScore) return b.loyaltyScore - a.loyaltyScore;
    return (Date.parse(b.lastConnectedAtIso || '') || 0) - (Date.parse(a.lastConnectedAtIso || '') || 0);
  });

  const activeSessionsCount = allSessions.filter((s) => s.isOnlineNow).length;
  const onlineUsersCount = userSummaries.filter((u) => u.isOnlineNow).length;
  const sessionsTodayCount = allSessions.filter((s) => getLocalDayKey(s.connectedAtIso) === todayKey).length;
  const avgSessionDurationSeconds =
    allSessions.length > 0
      ? Math.round(allSessions.reduce((acc, s) => acc + s.durationSeconds, 0) / allSessions.length)
      : 0;
  const rewardEligibleUsersCount = userSummaries.filter(
    (u) => u.rewardEligibilityTier !== 'EN_PROGRESSION'
  ).length;

  return {
    generatedAtIso: new Date(nowMs).toISOString(),
    onlineUsersCount,
    activeSessionsCount,
    totalSessionsLogged: allSessions.length,
    sessionsTodayCount,
    avgSessionDurationSeconds,
    rewardEligibleUsersCount,
    userSummaries,
    recentSessions: allSessions.slice(0, limit),
  };
}
