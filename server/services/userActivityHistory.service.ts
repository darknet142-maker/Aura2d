/**
 * Service serveur du Journal Ultra-Avancé d'Activité & d'Usage Utilisateur (Admin 24/7).
 * - Enregistre en base Supabase (public.user_activity_events) + cache mémoire borné
 *   chaque action significative (connexion, déconnexion, écran visité, écoute audio,
 *   publication React., commentaire/vocal, téléchargement hors-ligne, mission/voucher, sécurité).
 * - Fusionne ce journal avec l'historique 24/7 des sessions (user_session_logs) pour
 *   produire un dossier comportemental complet, filtrable et exportable par utilisateur.
 */
import {
  getServerSupabase,
  getServerSupabaseAdmin,
} from '../../src/services/cloud/serverSupabaseBridge.js';
import {
  getAdminSessionAudit24x7Overview,
  type ServerUserSessionLog,
  type UserRewardActivitySummary,
} from './sessionAudit24x7.service.js';

export type ActivityEventCategory =
  | 'AUTH'
  | 'NAVIGATION'
  | 'AUDIO'
  | 'REACT'
  | 'ECONOMY'
  | 'SECURITY';

export interface UserActivityEventRecord {
  id: string;
  userId: string;
  userEmail: string | null;
  userName: string | null;
  sessionId: string | null;
  category: ActivityEventCategory;
  eventType: string;
  label: string;
  screenName: string | null;
  targetId: string | null;
  targetLabel: string | null;
  deviceLabel: string | null;
  metadata: Record<string, unknown>;
  createdAtIso: string;
}

export interface UserPlayedTrackSummary {
  trackId: string;
  trackTitle: string;
  artistName: string;
  playCount: number;
  validatedStreamsCount: number;
  totalListenedSeconds: number;
  firstPlayedAtIso: string;
  lastPlayedAtIso: string;
}

export interface UserActionCountSummary {
  eventType: string;
  category: ActivityEventCategory;
  label: string;
  count: number;
  firstAtIso: string;
  lastAtIso: string;
}

export interface UserUsageBehaviorAnalytics {
  totalEventsCount: number;
  eventsLast24hCount: number;
  eventsLast7dCount: number;
  categoryCounts: Record<ActivityEventCategory, number>;
  hourlyDistribution24h: number[]; // 24 buckets (0..23h)
  weekdayDistribution7d: number[]; // 7 buckets (Lun=0 .. Dim=6)
  topScreens: Array<{ screenName: string; visits: number }>;
  topFeatures: Array<{ eventType: string; label: string; count: number }>;
  topTracksPlayed: UserPlayedTrackSummary[];
  actionCountsTable: UserActionCountSummary[];
  totalTracksListenedCount: number;
  uniqueTracksListenedCount: number;
  totalConnectionsCount: number;
  totalDisconnectionsCount: number;
  peakHourLabel: string;
  mostActiveDayLabel: string;
  primaryUsageProfile: string;
}

export interface AdminUserFullHistoryDossier {
  generatedAtIso: string;
  userId: string;
  sessionSummary: UserRewardActivitySummary | null;
  sessions: ServerUserSessionLog[];
  events: UserActivityEventRecord[];
  analytics: UserUsageBehaviorAnalytics;
}

const VALID_CATEGORIES = new Set<ActivityEventCategory>([
  'AUTH',
  'NAVIGATION',
  'AUDIO',
  'REACT',
  'ECONOMY',
  'SECURITY',
]);

const MAX_MEMORY_EVENTS = 10_000;
const memoryEvents: UserActivityEventRecord[] = [];

export function resetUserActivityHistoryForTests(): void {
  memoryEvents.length = 0;
}

function getLiveSupabase() {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') return null;
  return getServerSupabaseAdmin() ?? getServerSupabase();
}

function sanitizeShortText(raw: unknown, maxLen: number): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : null;
}

function sanitizeMetadata(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, unknown> = {};
  const entries = Object.entries(raw as Record<string, unknown>).slice(0, 12);
  for (const [k, v] of entries) {
    const cleanKey = k.replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 40);
    if (!cleanKey) continue;
    if (typeof v === 'string') out[cleanKey] = v.slice(0, 160);
    else if (typeof v === 'number' && Number.isFinite(v)) out[cleanKey] = v;
    else if (typeof v === 'boolean') out[cleanKey] = v;
  }
  return out;
}

function mapSupabaseRow(row: Record<string, unknown>): UserActivityEventRecord {
  const rawCat = String(row.category || 'NAVIGATION').toUpperCase() as ActivityEventCategory;
  const category: ActivityEventCategory = VALID_CATEGORIES.has(rawCat) ? rawCat : 'NAVIGATION';
  return {
    id: String(row.id),
    userId: String(row.user_id),
    userEmail: typeof row.user_email === 'string' ? row.user_email : null,
    userName: typeof row.user_name === 'string' ? row.user_name : null,
    sessionId: typeof row.session_id === 'string' ? row.session_id : null,
    category,
    eventType: String(row.event_type || 'APP_EVENT'),
    label: String(row.label || 'Activité'),
    screenName: typeof row.screen_name === 'string' ? row.screen_name : null,
    targetId: typeof row.target_id === 'string' ? row.target_id : null,
    targetLabel: typeof row.target_label === 'string' ? row.target_label : null,
    deviceLabel: typeof row.device_label === 'string' ? row.device_label : null,
    metadata: sanitizeMetadata(row.metadata),
    createdAtIso: String(row.created_at || new Date().toISOString()),
  };
}

export async function recordUserActivityEvents(params: {
  userId: string;
  userEmail?: string | null;
  userName?: string | null;
  events: Array<{
    sessionId?: string | null;
    category: ActivityEventCategory;
    eventType: string;
    label: string;
    screenName?: string | null;
    targetId?: string | null;
    targetLabel?: string | null;
    deviceLabel?: string | null;
    metadata?: Record<string, unknown>;
    createdAtIso?: string;
  }>;
}): Promise<UserActivityEventRecord[]> {
  const nowMs = Date.now();
  const records: UserActivityEventRecord[] = [];

  for (const item of params.events.slice(0, 30)) {
    const rawCat = String(item.category || 'NAVIGATION').toUpperCase() as ActivityEventCategory;
    const category: ActivityEventCategory = VALID_CATEGORIES.has(rawCat) ? rawCat : 'NAVIGATION';
    const eventType = sanitizeShortText(item.eventType, 64) || 'APP_EVENT';
    const label = sanitizeShortText(item.label, 160) || eventType;
    const parsedTs = item.createdAtIso ? Date.parse(item.createdAtIso) : NaN;
    const createdAtIso =
      Number.isFinite(parsedTs) && Math.abs(nowMs - parsedTs) < 86_400_000
        ? new Date(parsedTs).toISOString()
        : new Date().toISOString();

    const rec: UserActivityEventRecord = {
      id: `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      userId: params.userId,
      userEmail: params.userEmail ? params.userEmail.toLowerCase() : null,
      userName: sanitizeShortText(params.userName, 80),
      sessionId: sanitizeShortText(item.sessionId, 80),
      category,
      eventType,
      label,
      screenName: sanitizeShortText(item.screenName, 64),
      targetId: sanitizeShortText(item.targetId, 80),
      targetLabel: sanitizeShortText(item.targetLabel, 120),
      deviceLabel: sanitizeShortText(item.deviceLabel, 96),
      metadata: sanitizeMetadata(item.metadata),
      createdAtIso,
    };

    records.push(rec);
    memoryEvents.unshift(rec);
  }

  if (memoryEvents.length > MAX_MEMORY_EVENTS) {
    memoryEvents.length = MAX_MEMORY_EVENTS;
  }

  const sb = getLiveSupabase();
  if (sb && records.length > 0) {
    try {
      await sb.from('user_activity_events').insert(
        records.map((r) => ({
          id: r.id,
          user_id: r.userId,
          user_email: r.userEmail,
          user_name: r.userName,
          session_id: r.sessionId,
          category: r.category,
          event_type: r.eventType,
          label: r.label,
          screen_name: r.screenName,
          target_id: r.targetId,
          target_label: r.targetLabel,
          device_label: r.deviceLabel,
          metadata: r.metadata,
          created_at: r.createdAtIso,
        }))
      );
    } catch {
      // Dégradation silencieuse en mémoire si la migration SQL n'est pas encore appliquée
    }
  }

  return records;
}

const WEEKDAY_LABELS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

function buildUsageAnalytics(
  events: UserActivityEventRecord[],
  sessions: ServerUserSessionLog[]
): UserUsageBehaviorAnalytics {
  const nowMs = Date.now();
  const dayAgo = nowMs - 86_400_000;
  const weekAgo = nowMs - 7 * 86_400_000;

  const categoryCounts: Record<ActivityEventCategory, number> = {
    AUTH: 0,
    NAVIGATION: 0,
    AUDIO: 0,
    REACT: 0,
    ECONOMY: 0,
    SECURITY: 0,
  };
  const hourlyDistribution24h = Array.from({ length: 24 }, () => 0);
  const weekdayDistribution7d = Array.from({ length: 7 }, () => 0);
  const screenCounts = new Map<string, number>();
  const featureCounts = new Map<string, { label: string; count: number }>();
  const actionSummaryMap = new Map<string, UserActionCountSummary>();
  const trackSummaryMap = new Map<string, UserPlayedTrackSummary>();

  let eventsLast24hCount = 0;
  let eventsLast7dCount = 0;
  let totalTracksListenedCount = 0;
  let totalConnectionsCount = 0;
  let totalDisconnectionsCount = 0;

  for (const ev of events) {
    categoryCounts[ev.category] += 1;
    const ms = Date.parse(ev.createdAtIso);
    if (Number.isFinite(ms)) {
      if (ms >= dayAgo) eventsLast24hCount += 1;
      if (ms >= weekAgo) eventsLast7dCount += 1;
      const d = new Date(ms);
      hourlyDistribution24h[d.getHours()] += 1;
      const monIdx = (d.getDay() + 6) % 7; // 0 = Lundi .. 6 = Dimanche
      weekdayDistribution7d[monIdx] += 1;
    }
    if (ev.screenName) {
      screenCounts.set(ev.screenName, (screenCounts.get(ev.screenName) || 0) + 1);
    }
    const prevFeat = featureCounts.get(ev.eventType);
    featureCounts.set(ev.eventType, {
      label: prevFeat?.label || ev.label,
      count: (prevFeat?.count || 0) + 1,
    });

    // Compteur détaillé par type d'action ("a fait Z chose, tant de fois, première/dernière fois")
    const prevAct = actionSummaryMap.get(ev.eventType);
    if (!prevAct) {
      actionSummaryMap.set(ev.eventType, {
        eventType: ev.eventType,
        category: ev.category,
        label: ev.label,
        count: 1,
        firstAtIso: ev.createdAtIso,
        lastAtIso: ev.createdAtIso,
      });
    } else {
      prevAct.count += 1;
      if (ev.createdAtIso < prevAct.firstAtIso) prevAct.firstAtIso = ev.createdAtIso;
      if (ev.createdAtIso > prevAct.lastAtIso) prevAct.lastAtIso = ev.createdAtIso;
    }

    if (ev.eventType === 'SESSION_CONNECT') totalConnectionsCount += 1;
    if (ev.eventType === 'SESSION_DISCONNECT' || ev.eventType === 'USER_LOGOUT') {
      totalDisconnectionsCount += 1;
    }

    // Compteur détaillé par chanson écoutée ("a écouté X ou Y chanson, à telle heure, tant de fois")
    const isTrackListenEvent =
      ev.category === 'AUDIO' &&
      (ev.eventType === 'TRACK_PLAY_START' ||
        ev.eventType === 'TRACK_STREAM_VALIDATED' ||
        ev.eventType === 'TRACK_REPLAY' ||
        ev.eventType === 'TRACK_PLAY');
    if (isTrackListenEvent) {
      const metaTitle = typeof ev.metadata.trackTitle === 'string' ? ev.metadata.trackTitle : null;
      const metaArtist = typeof ev.metadata.artistName === 'string' ? ev.metadata.artistName : null;
      const fallbackParts = (ev.targetLabel || ev.label).split('—').map((s) => s.trim());
      const trackTitle = metaTitle || fallbackParts[0] || ev.targetId || 'Titre inconnu';
      const artistName = metaArtist || fallbackParts[1] || 'Artiste DROP';
      const trackKey = ev.targetId || `${trackTitle.toLowerCase()}::${artistName.toLowerCase()}`;
      const listenedSec =
        typeof ev.metadata.listenedSeconds === 'number' && Number.isFinite(ev.metadata.listenedSeconds)
          ? Math.max(0, Math.round(ev.metadata.listenedSeconds))
          : 0;
      const isValidated =
        ev.eventType === 'TRACK_STREAM_VALIDATED' || ev.eventType === 'TRACK_REPLAY';
      const isPlayIncrement = ev.eventType !== 'TRACK_STREAM_VALIDATED';

      const prevTrack = trackSummaryMap.get(trackKey);
      if (!prevTrack) {
        trackSummaryMap.set(trackKey, {
          trackId: trackKey,
          trackTitle,
          artistName,
          playCount: isPlayIncrement ? 1 : 1,
          validatedStreamsCount: isValidated ? 1 : 0,
          totalListenedSeconds: listenedSec,
          firstPlayedAtIso: ev.createdAtIso,
          lastPlayedAtIso: ev.createdAtIso,
        });
        totalTracksListenedCount += 1;
      } else {
        if (isPlayIncrement) {
          prevTrack.playCount += 1;
          totalTracksListenedCount += 1;
        }
        if (isValidated) {
          prevTrack.validatedStreamsCount += 1;
          if (prevTrack.validatedStreamsCount > prevTrack.playCount) {
            prevTrack.playCount = prevTrack.validatedStreamsCount;
          }
        }
        prevTrack.totalListenedSeconds += listenedSec;
        if (ev.createdAtIso < prevTrack.firstPlayedAtIso) prevTrack.firstPlayedAtIso = ev.createdAtIso;
        if (ev.createdAtIso > prevTrack.lastPlayedAtIso) prevTrack.lastPlayedAtIso = ev.createdAtIso;
      }
    }
  }

  // Complète la heatmap horaire avec les heures de connexion si peu d'événements granulaires
  if (events.length === 0) {
    for (const s of sessions) {
      const ms = Date.parse(s.connectedAtIso);
      if (Number.isFinite(ms)) {
        const d = new Date(ms);
        hourlyDistribution24h[d.getHours()] += 1;
        weekdayDistribution7d[(d.getDay() + 6) % 7] += 1;
      }
    }
  }

  let peakHour = 20;
  let peakHourMax = -1;
  hourlyDistribution24h.forEach((v, h) => {
    if (v > peakHourMax) {
      peakHourMax = v;
      peakHour = h;
    }
  });

  let peakDayIdx = 0;
  let peakDayMax = -1;
  weekdayDistribution7d.forEach((v, idx) => {
    if (v > peakDayMax) {
      peakDayMax = v;
      peakDayIdx = idx;
    }
  });

  const topScreens = Array.from(screenCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([screenName, visits]) => ({ screenName, visits }));

  const topFeatures = Array.from(featureCounts.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 6)
    .map(([eventType, info]) => ({ eventType, label: info.label, count: info.count }));

  const topTracksPlayed = Array.from(trackSummaryMap.values())
    .sort((a, b) => b.playCount - a.playCount || Date.parse(b.lastPlayedAtIso) - Date.parse(a.lastPlayedAtIso))
    .slice(0, 40);

  const actionCountsTable = Array.from(actionSummaryMap.values())
    .sort((a, b) => b.count - a.count || Date.parse(b.lastAtIso) - Date.parse(a.lastAtIso))
    .slice(0, 40);

  let primaryUsageProfile = 'Explorateur DROP';
  if (categoryCounts.REACT >= categoryCounts.AUDIO && categoryCounts.REACT >= 3) {
    primaryUsageProfile = 'Créateur & Animateur React.';
  } else if (categoryCounts.AUDIO >= 5) {
    primaryUsageProfile = 'Auditeur Intensif Streaming';
  } else if (categoryCounts.ECONOMY >= 3) {
    primaryUsageProfile = 'Chasseur de Missions & Récompenses';
  } else if (sessions.length >= 5) {
    primaryUsageProfile = 'Utilisateur Régulier Fidèle';
  }

  return {
    totalEventsCount: events.length,
    eventsLast24hCount,
    eventsLast7dCount,
    categoryCounts,
    hourlyDistribution24h,
    weekdayDistribution7d,
    topScreens,
    topFeatures,
    topTracksPlayed,
    actionCountsTable,
    totalTracksListenedCount,
    uniqueTracksListenedCount: trackSummaryMap.size,
    totalConnectionsCount: Math.max(totalConnectionsCount, sessions.length),
    totalDisconnectionsCount: Math.max(
      totalDisconnectionsCount,
      sessions.filter((s) => Boolean(s.disconnectedAtIso && !s.isOnlineNow)).length
    ),
    peakHourLabel: peakHourMax > 0 ? `${String(peakHour).padStart(2, '0')}h–${String((peakHour + 1) % 24).padStart(2, '0')}h` : '—',
    mostActiveDayLabel: peakDayMax > 0 ? WEEKDAY_LABELS[peakDayIdx] : '—',
    primaryUsageProfile,
  };
}

export async function getAdminUserFullActivityHistory(
  userId: string,
  options?: { limit?: number }
): Promise<AdminUserFullHistoryDossier> {
  const limit = Math.min(2000, Math.max(20, options?.limit ?? 500));
  const auditOverview = await getAdminSessionAudit24x7Overview({ userId, limit });
  const sessions = auditOverview.recentSessions.filter((s) => s.userId === userId);
  const sessionSummary =
    auditOverview.userSummaries.find((u) => u.userId === userId) ?? null;

  const byId = new Map<string, UserActivityEventRecord>();
  for (const ev of memoryEvents) {
    if (ev.userId === userId) {
      byId.set(ev.id, ev);
    }
  }

  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('user_activity_events')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (Array.isArray(data)) {
        for (const row of data) {
          const mapped = mapSupabaseRow(row as Record<string, unknown>);
          byId.set(mapped.id, mapped);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }

  // Synthèse automatique des connexions/déconnexions manquantes dans la chronologie unifiée (zéro doublon)
  const existingConnectSessions = new Set<string>();
  const existingDisconnectSessions = new Set<string>();
  for (const ev of byId.values()) {
    if (ev.sessionId && ev.eventType === 'SESSION_CONNECT') existingConnectSessions.add(ev.sessionId);
    if (ev.sessionId && ev.eventType === 'SESSION_DISCONNECT') existingDisconnectSessions.add(ev.sessionId);
  }
  for (const s of sessions) {
    const loginEvId = `sess-in-${s.id}`;
    if (!byId.has(loginEvId) && !existingConnectSessions.has(s.id)) {
      byId.set(loginEvId, {
        id: loginEvId,
        userId: s.userId,
        userEmail: s.userEmail,
        userName: s.userName,
        sessionId: s.id,
        category: 'AUTH',
        eventType: 'SESSION_CONNECT',
        label: `Connexion sur ${s.deviceLabel} (${s.browserName})`,
        screenName: 'Session',
        targetId: s.deviceId,
        targetLabel: s.geoLabel,
        deviceLabel: s.deviceLabel,
        metadata: {
          os: s.osName,
          network: s.networkType || 'web',
          ipMasked: s.ipMasked,
          tracksPlayed: s.tracksPlayedCount,
        },
        createdAtIso: s.connectedAtIso,
      });
    }
    if (s.disconnectedAtIso && !s.isOnlineNow) {
      const logoutEvId = `sess-out-${s.id}`;
      if (!byId.has(logoutEvId) && !existingDisconnectSessions.has(s.id)) {
        byId.set(logoutEvId, {
          id: logoutEvId,
          userId: s.userId,
          userEmail: s.userEmail,
          userName: s.userName,
          sessionId: s.id,
          category: 'AUTH',
          eventType: 'SESSION_DISCONNECT',
          label: `Déconnexion (${s.disconnectReason}) · durée ${Math.max(1, Math.round(s.durationSeconds / 60))} min`,
          screenName: 'Session',
          targetId: s.deviceId,
          targetLabel: s.deviceLabel,
          deviceLabel: s.deviceLabel,
          metadata: {
            reason: s.disconnectReason,
            durationSeconds: s.durationSeconds,
            tracksPlayed: s.tracksPlayedCount,
          },
          createdAtIso: s.disconnectedAtIso,
        });
      }
    }
  }

  const events = Array.from(byId.values())
    .sort((a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso))
    .slice(0, limit);

  return {
    generatedAtIso: new Date().toISOString(),
    userId,
    sessionSummary,
    sessions,
    events,
    analytics: buildUsageAnalytics(events, sessions),
  };
}
