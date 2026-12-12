/**
 * Moteur serveur d'analytique temps réel et comportementale 100 % ANONYMISÉ.
 *
 * RÈGLE DE CONFIDENTIALITÉ ABSOLUE :
 * - Ne stocke et n'expose JAMAIS aucun nom d'utilisateur, email, userId ou adresse IP.
 * - Les sessions actives sont indexées uniquement par empreinte SHA-256 jetable pour
 *   dédupliquer les auditeurs simultanés sur un titre donné.
 * - Utilisé exclusivement en mode agrégé par les Portails Professionnels (/studio) et le BUGADA (/bugada).
 */
import crypto from 'node:crypto';
import {
  getServerSupabase,
  getServerSupabaseAdmin,
} from '../../src/services/cloud/serverSupabaseBridge.js';

export type ListeningDeviceType = 'MOBILE' | 'TABLET' | 'DESKTOP';

export interface ActiveListeningPulse {
  sessionHash: string;
  trackId: string;
  trackTitle: string;
  artistName: string;
  audioQuality: string;
  deviceType: ListeningDeviceType;
  cityLabel: string;
  countryCode: string;
  isSponsored: boolean;
  updatedAtMs: number;
}

export interface AnonymizedStreamEventRecord {
  id: string;
  trackId: string;
  artistName: string;
  listenedSeconds: number;
  trackDurationSeconds: number;
  completedFull: boolean;
  isSponsored: boolean;
  isReplay: boolean;
  audioQuality: string;
  deviceType: ListeningDeviceType;
  cityLabel: string;
  countryCode: string;
  recordedAtIso: string;
}

export interface TrackPeakRecord {
  trackId: string;
  artistName: string;
  trackTitle: string;
  peakConcurrentListeners: number;
  peakReachedAtIso: string;
}

export interface TrackRealtimeSummaryItem {
  trackId: string;
  title: string;
  artist: string;
  currentListeners: number;
  shareOfLivePct: number;
  peakConcurrentListeners: number;
  peakReachedAtIso: string | null;
  playsToday: number;
  playsWeek: number;
  playsMonth: number;
  playsYear: number;
  playsAllTime: number;
  organicPlaysAllTime: number;
  sponsoredPlaysAllTime: number;
  completionRatePct: number;
  engagementRatePct: number;
  replayRatePct: number;
  avgListenSeconds: number;
}

export interface AggregatedRealtimeAnalytics {
  generatedAtIso: string;
  anonymizationGuarantee: 'AGGREGATED_ZERO_PII';
  totalCurrentListeners: number;
  activeTracksCount: number;
  periodSummary: {
    today: number;
    week: number;
    month: number;
    year: number;
    allTime: number;
    organicAllTime: number;
    sponsoredAllTime: number;
    bestDayDate: string | null;
    bestDayPlays: number;
  };
  allTimePeak: {
    maxConcurrentListeners: number;
    peakTrackId: string | null;
    peakTrackTitle: string | null;
    peakReachedAtIso: string | null;
    peakHourLocal: number | null;
  };
  behavior: {
    completionRatePct: number;
    engagementRatePct: number;
    replayRatePct: number;
    avgListenSeconds: number;
    deviceBreakdown: { deviceType: ListeningDeviceType; count: number; pct: number }[];
    audioQualityBreakdown: { quality: string; count: number; pct: number }[];
    geoBreakdown: { cityLabel: string; countryCode: string; count: number; pct: number }[];
    hourlyDistribution: { hour: number; plays: number }[];
    last14DaysTrend: { dateKey: string; label: string; plays: number }[];
  };
  byTrack: TrackRealtimeSummaryItem[];
}

export interface AnalyticsTrackDescriptor {
  id: string;
  title: string;
  artist: string;
  duration: number;
  realPlays: number;
  likesCount: number;
  sharesCount?: number;
  commentsCount?: number;
  loopPlaysCount: number;
  recommendationsCount: number;
  totalListenSeconds: number;
  avgRetentionPct: number;
  isSponsored?: boolean;
}

const LIVE_PULSE_TTL_MS = 45_000;
const activePulses = new Map<string, ActiveListeningPulse>();
const memoryStreamEvents: AnonymizedStreamEventRecord[] = [];
const memoryPeaks = new Map<string, TrackPeakRecord>();
const artistPeaks = new Map<
  string,
  { maxConcurrent: number; peakTrackId: string; peakTrackTitle: string; peakReachedAtIso: string }
>();

export function resetRealtimeListeningAnalyticsForTests(): void {
  activePulses.clear();
  memoryStreamEvents.length = 0;
  memoryPeaks.clear();
  artistPeaks.clear();
}

function getLiveSupabase() {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') return null;
  return getServerSupabaseAdmin() ?? getServerSupabase();
}

function hashSessionAnonymous(sessionId: string): string {
  return crypto.createHash('sha256').update(`drop-anon-pulse:${sessionId}`).digest('hex').slice(0, 24);
}

function pruneExpiredPulses(nowMs: number = Date.now()): void {
  for (const [key, pulse] of activePulses.entries()) {
    if (nowMs - pulse.updatedAtMs > LIVE_PULSE_TTL_MS) {
      activePulses.delete(key);
    }
  }
}

export async function recordRealtimeListeningPulse(params: {
  sessionId: string;
  trackId?: string | null;
  trackTitle?: string | null;
  artistName?: string | null;
  isPlaying: boolean;
  audioQuality?: string | null;
  deviceType?: ListeningDeviceType;
  cityLabel?: string | null;
  countryCode?: string | null;
  isSponsored?: boolean;
  nowMs?: number;
}): Promise<{ trackCurrentListeners: number; artistCurrentListeners: number }> {
  const nowMs = params.nowMs ?? Date.now();
  pruneExpiredPulses(nowMs);
  const sessionHash = hashSessionAnonymous(params.sessionId);

  if (!params.isPlaying || !params.trackId || !params.artistName) {
    activePulses.delete(sessionHash);
    return { trackCurrentListeners: 0, artistCurrentListeners: 0 };
  }

  const normalizedTrackId = params.trackId.trim();
  const normalizedArtist = params.artistName.trim();
  const normalizedTitle = (params.trackTitle || normalizedTrackId).trim();

  activePulses.set(sessionHash, {
    sessionHash,
    trackId: normalizedTrackId,
    trackTitle: normalizedTitle,
    artistName: normalizedArtist,
    audioQuality: (params.audioQuality || 'OPUS_128').toUpperCase(),
    deviceType: params.deviceType || 'MOBILE',
    cityLabel: (params.cityLabel || 'Libreville').trim() || 'Libreville',
    countryCode: (params.countryCode || 'GA').toUpperCase().slice(0, 4),
    isSponsored: Boolean(params.isSponsored),
    updatedAtMs: nowMs,
  });

  // Calcule instantanément les auditeurs simultanés sur le titre et sur l'artiste
  let trackCount = 0;
  let artistCount = 0;
  const artistLower = normalizedArtist.toLowerCase();
  for (const p of activePulses.values()) {
    if (p.trackId === normalizedTrackId) trackCount += 1;
    if (p.artistName.toLowerCase() === artistLower) artistCount += 1;
  }

  const nowIso = new Date(nowMs).toISOString();
  const sb = getLiveSupabase();
  let prevTrackPeak = memoryPeaks.get(normalizedTrackId);
  if (!prevTrackPeak && sb) {
    // Après un cold start serverless, relire le pic historique en base pour ne JAMAIS l'écraser par un chiffre inférieur
    try {
      const { data: existingPeakRow } = await sb
        .from('track_peak_records')
        .select('track_id, artist_name, track_title, peak_concurrent_listeners, peak_reached_at')
        .eq('track_id', normalizedTrackId)
        .maybeSingle();
      if (existingPeakRow && typeof existingPeakRow.peak_concurrent_listeners === 'number') {
        prevTrackPeak = {
          trackId: String(existingPeakRow.track_id),
          artistName: String(existingPeakRow.artist_name || normalizedArtist),
          trackTitle: String(existingPeakRow.track_title || normalizedTitle),
          peakConcurrentListeners: Number(existingPeakRow.peak_concurrent_listeners),
          peakReachedAtIso: String(existingPeakRow.peak_reached_at || nowIso),
        };
        memoryPeaks.set(normalizedTrackId, prevTrackPeak);
      }
    } catch {
      // Poursuit avec la mémoire locale
    }
  }
  if (!prevTrackPeak || trackCount > prevTrackPeak.peakConcurrentListeners) {
    const nextPeak: TrackPeakRecord = {
      trackId: normalizedTrackId,
      artistName: normalizedArtist,
      trackTitle: normalizedTitle,
      peakConcurrentListeners: trackCount,
      peakReachedAtIso: nowIso,
    };
    memoryPeaks.set(normalizedTrackId, nextPeak);
    if (sb) {
      try {
        await sb.from('track_peak_records').upsert(
          [
            {
              track_id: nextPeak.trackId,
              artist_name: nextPeak.artistName,
              track_title: nextPeak.trackTitle,
              peak_concurrent_listeners: nextPeak.peakConcurrentListeners,
              peak_reached_at: nextPeak.peakReachedAtIso,
              updated_at: nowIso,
            },
          ],
          { onConflict: 'track_id' }
        );
      } catch {
        // Fallback mémoire garanti
      }
    }
  }

  const prevArtistPeak = artistPeaks.get(artistLower);
  if (!prevArtistPeak || artistCount > prevArtistPeak.maxConcurrent) {
    artistPeaks.set(artistLower, {
      maxConcurrent: artistCount,
      peakTrackId: normalizedTrackId,
      peakTrackTitle: normalizedTitle,
      peakReachedAtIso: nowIso,
    });
  }

  return {
    trackCurrentListeners: trackCount,
    artistCurrentListeners: artistCount,
  };
}

export function clearRealtimeListeningPulse(sessionId: string): void {
  if (!sessionId) return;
  activePulses.delete(hashSessionAnonymous(sessionId));
}

export async function recordAnonymizedStreamEvent(params: {
  trackId: string;
  artistName: string;
  listenedSeconds: number;
  trackDurationSeconds?: number;
  isSponsored?: boolean;
  isReplay?: boolean;
  audioQuality?: string;
  deviceType?: ListeningDeviceType;
  cityLabel?: string;
  countryCode?: string;
  recordedAtIso?: string;
}): Promise<AnonymizedStreamEventRecord> {
  const duration = Math.max(1, Math.floor(params.trackDurationSeconds ?? 180));
  const listened = Math.max(0, Math.floor(params.listenedSeconds));
  const completedFull = listened >= Math.max(30, Math.floor(duration * 0.75));
  const recordedAtIso = params.recordedAtIso || new Date().toISOString();

  const ev: AnonymizedStreamEventRecord = {
    id: `anon-ev-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    trackId: params.trackId.trim(),
    artistName: params.artistName.trim(),
    listenedSeconds: listened,
    trackDurationSeconds: duration,
    completedFull,
    isSponsored: Boolean(params.isSponsored),
    isReplay: Boolean(params.isReplay),
    audioQuality: (params.audioQuality || 'OPUS_128').toUpperCase(),
    deviceType: params.deviceType || 'MOBILE',
    cityLabel: (params.cityLabel || 'Libreville').trim() || 'Libreville',
    countryCode: (params.countryCode || 'GA').toUpperCase().slice(0, 4),
    recordedAtIso,
  };

  memoryStreamEvents.push(ev);
  if (memoryStreamEvents.length > 10_000) {
    memoryStreamEvents.splice(0, memoryStreamEvents.length - 10_000);
  }

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb.from('track_listening_events_anon').insert([
        {
          id: ev.id,
          track_id: ev.trackId,
          artist_name: ev.artistName,
          listened_seconds: ev.listenedSeconds,
          track_duration_seconds: ev.trackDurationSeconds,
          completed_full: ev.completedFull,
          is_sponsored: ev.isSponsored,
          is_replay: ev.isReplay,
          audio_quality: ev.audioQuality,
          device_type: ev.deviceType,
          city_label: ev.cityLabel,
          country_code: ev.countryCode,
          recorded_at: ev.recordedAtIso,
        },
      ]);
    } catch {
      // Fallback mémoire garanti
    }
  }

  return ev;
}

function toDayKeyUtc(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

async function loadPersistedEventsAndPeaks(trackIds: string[]): Promise<{
  events: AnonymizedStreamEventRecord[];
  peaksByTrack: Map<string, TrackPeakRecord>;
}> {
  const idSet = new Set(trackIds);
  const eventsById = new Map<string, AnonymizedStreamEventRecord>();
  const peaksByTrack = new Map<string, TrackPeakRecord>();

  for (const ev of memoryStreamEvents) {
    if (idSet.has(ev.trackId)) {
      eventsById.set(ev.id, ev);
    }
  }
  for (const [tid, pk] of memoryPeaks.entries()) {
    if (idSet.has(tid)) {
      peaksByTrack.set(tid, pk);
    }
  }

  const sb = getLiveSupabase();
  if (sb && trackIds.length > 0) {
    try {
      const [evRes, pkRes] = await Promise.all([
        sb
          .from('track_listening_events_anon')
          .select(
            'id,track_id,artist_name,listened_seconds,track_duration_seconds,completed_full,is_sponsored,is_replay,audio_quality,device_type,city_label,country_code,recorded_at'
          )
          .in('track_id', trackIds)
          .order('recorded_at', { ascending: false })
          .limit(3000),
        sb
          .from('track_peak_records')
          .select('track_id,artist_name,track_title,peak_concurrent_listeners,peak_reached_at')
          .in('track_id', trackIds),
      ]);

      if (Array.isArray(evRes.data)) {
        for (const r of evRes.data) {
          const row = r as Record<string, unknown>;
          const id = String(row.id);
          if (!eventsById.has(id)) {
            eventsById.set(id, {
              id,
              trackId: String(row.track_id),
              artistName: String(row.artist_name || ''),
              listenedSeconds: Math.max(0, Number(row.listened_seconds || 0)),
              trackDurationSeconds: Math.max(1, Number(row.track_duration_seconds || 180)),
              completedFull: Boolean(row.completed_full),
              isSponsored: Boolean(row.is_sponsored),
              isReplay: Boolean(row.is_replay),
              audioQuality: String(row.audio_quality || 'OPUS_128'),
              deviceType:
                row.device_type === 'TABLET' || row.device_type === 'DESKTOP'
                  ? row.device_type
                  : 'MOBILE',
              cityLabel: String(row.city_label || 'Libreville'),
              countryCode: String(row.country_code || 'GA'),
              recordedAtIso: String(row.recorded_at || new Date().toISOString()),
            });
          }
        }
      }

      if (Array.isArray(pkRes.data)) {
        for (const r of pkRes.data) {
          const row = r as Record<string, unknown>;
          const tid = String(row.track_id);
          const dbPeak = Math.max(0, Number(row.peak_concurrent_listeners || 0));
          const existing = peaksByTrack.get(tid);
          if (!existing || dbPeak > existing.peakConcurrentListeners) {
            peaksByTrack.set(tid, {
              trackId: tid,
              artistName: String(row.artist_name || ''),
              trackTitle: String(row.track_title || tid),
              peakConcurrentListeners: dbPeak,
              peakReachedAtIso: String(row.peak_reached_at || new Date().toISOString()),
            });
          }
        }
      }
    } catch {
      // Fallback mémoire garanti
    }
  }

  return {
    events: Array.from(eventsById.values()),
    peaksByTrack,
  };
}

export async function computeAggregatedRealtimeAnalytics(
  tracks: AnalyticsTrackDescriptor[],
  nowMs: number = Date.now()
): Promise<AggregatedRealtimeAnalytics> {
  pruneExpiredPulses(nowMs);
  const trackIds = tracks.map((t) => t.id);
  const trackIdSet = new Set(trackIds);
  const { events, peaksByTrack } = await loadPersistedEventsAndPeaks(trackIds);

  // Auditeurs simultanés en direct par titre (zéro donnée personnelle)
  const liveCountByTrack = new Map<string, number>();
  const liveSessionSet = new Set<string>();
  const liveDeviceCounts = new Map<ListeningDeviceType, number>();
  const liveQualityCounts = new Map<string, number>();
  const liveGeoCounts = new Map<string, { cityLabel: string; countryCode: string; count: number }>();

  for (const pulse of activePulses.values()) {
    if (!trackIdSet.has(pulse.trackId)) continue;
    liveSessionSet.add(pulse.sessionHash);
    liveCountByTrack.set(pulse.trackId, (liveCountByTrack.get(pulse.trackId) || 0) + 1);
    liveDeviceCounts.set(pulse.deviceType, (liveDeviceCounts.get(pulse.deviceType) || 0) + 1);
    liveQualityCounts.set(pulse.audioQuality, (liveQualityCounts.get(pulse.audioQuality) || 0) + 1);
    const gKey = `${pulse.cityLabel}|${pulse.countryCode}`;
    const prevG = liveGeoCounts.get(gKey);
    liveGeoCounts.set(gKey, {
      cityLabel: pulse.cityLabel,
      countryCode: pulse.countryCode,
      count: (prevG?.count || 0) + 1,
    });
  }

  const totalCurrentListeners = liveSessionSet.size;
  const nowDate = new Date(nowMs);
  const startOfTodayMs = Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate());
  const startOfWeekMs = nowMs - 7 * 86_400_000;
  const startOfMonthMs = nowMs - 30 * 86_400_000;
  const startOfYearMs = Date.UTC(nowDate.getUTCFullYear(), 0, 1);

  const eventsByTrack = new Map<string, AnonymizedStreamEventRecord[]>();
  const dayCounts = new Map<string, number>();
  const hourCounts = Array.from({ length: 24 }, () => 0);
  const deviceCounts = new Map<ListeningDeviceType, number>();
  const qualityCounts = new Map<string, number>();
  const geoCounts = new Map<string, { cityLabel: string; countryCode: string; count: number }>();

  for (const ev of events) {
    const list = eventsByTrack.get(ev.trackId) || [];
    list.push(ev);
    eventsByTrack.set(ev.trackId, list);

    const ts = Date.parse(ev.recordedAtIso);
    if (Number.isFinite(ts)) {
      const dk = toDayKeyUtc(ts);
      dayCounts.set(dk, (dayCounts.get(dk) || 0) + 1);
      const hr = new Date(ts).getUTCHours();
      hourCounts[hr] = (hourCounts[hr] || 0) + 1;
    }

    deviceCounts.set(ev.deviceType, (deviceCounts.get(ev.deviceType) || 0) + 1);
    qualityCounts.set(ev.audioQuality, (qualityCounts.get(ev.audioQuality) || 0) + 1);
    const gKey = `${ev.cityLabel}|${ev.countryCode}`;
    const prevG = geoCounts.get(gKey);
    geoCounts.set(gKey, {
      cityLabel: ev.cityLabel,
      countryCode: ev.countryCode,
      count: (prevG?.count || 0) + 1,
    });
  }

  // Si aucun événement historique n'est enregistré mais des écoutes en direct sont actives, reflète leur répartition
  if (events.length === 0 && totalCurrentListeners > 0) {
    for (const [k, v] of liveDeviceCounts) deviceCounts.set(k, v);
    for (const [k, v] of liveQualityCounts) qualityCounts.set(k, v);
    for (const [k, v] of liveGeoCounts) geoCounts.set(k, v);
  }

  let totalToday = 0;
  let totalWeek = 0;
  let totalMonth = 0;
  let totalYear = 0;
  let totalAllTime = 0;
  let totalOrganicAllTime = 0;
  let totalSponsoredAllTime = 0;
  let bestPeakConcurrent = 0;
  let bestPeakTrackId: string | null = null;
  let bestPeakTrackTitle: string | null = null;
  let bestPeakReachedAtIso: string | null = null;

  const byTrack: TrackRealtimeSummaryItem[] = tracks.map((t) => {
    const evs = eventsByTrack.get(t.id) || [];
    let pToday = 0;
    let pWeek = 0;
    let pMonth = 0;
    let pYear = 0;
    let evSponsored = 0;
    let evCompleted = 0;
    let evReplays = 0;
    let evSecondsSum = 0;

    for (const ev of evs) {
      const ts = Date.parse(ev.recordedAtIso);
      if (Number.isFinite(ts)) {
        if (ts >= startOfTodayMs) pToday += 1;
        if (ts >= startOfWeekMs) pWeek += 1;
        if (ts >= startOfMonthMs) pMonth += 1;
        if (ts >= startOfYearMs) pYear += 1;
      }
      if (ev.isSponsored) evSponsored += 1;
      if (ev.completedFull) evCompleted += 1;
      if (ev.isReplay) evReplays += 1;
      evSecondsSum += ev.listenedSeconds;
    }

    const playsAllTime = Math.max(Math.max(0, Math.floor(t.realPlays || 0)), evs.length);
    const sponsoredAllTime = t.isSponsored ? playsAllTime : evSponsored;
    const organicAllTime = Math.max(0, playsAllTime - sponsoredAllTime);

    const currentListeners = liveCountByTrack.get(t.id) || 0;
    const peakRec = peaksByTrack.get(t.id);
    const peakConcurrent = Math.max(currentListeners, peakRec?.peakConcurrentListeners || 0);
    const peakIso =
      peakConcurrent > 0
        ? peakRec?.peakReachedAtIso || new Date(nowMs).toISOString()
        : null;

    if (peakConcurrent > bestPeakConcurrent) {
      bestPeakConcurrent = peakConcurrent;
      bestPeakTrackId = t.id;
      bestPeakTrackTitle = t.title;
      bestPeakReachedAtIso = peakIso;
    }

    totalToday += pToday;
    totalWeek += pWeek;
    totalMonth += pMonth;
    totalYear += pYear;
    totalAllTime += playsAllTime;
    totalOrganicAllTime += organicAllTime;
    totalSponsoredAllTime += sponsoredAllTime;

    const completionRatePct =
      evs.length > 0
        ? Math.round((evCompleted / evs.length) * 100)
        : Math.max(0, Math.min(100, Math.round(t.avgRetentionPct || 0)));

    const interactions =
      (t.likesCount || 0) +
      (t.sharesCount || 0) +
      (t.commentsCount || 0) +
      (t.recommendationsCount || 0);
    const engagementRatePct =
      playsAllTime > 0 ? Math.min(100, Math.round((interactions / playsAllTime) * 1000) / 10) : 0;

    const replayRatePct =
      evs.length > 0
        ? Math.round((evReplays / evs.length) * 1000) / 10
        : playsAllTime > 0
          ? Math.min(100, Math.round(((t.loopPlaysCount || 0) / playsAllTime) * 1000) / 10)
          : 0;

    const avgListenSeconds =
      evs.length > 0
        ? Math.round(evSecondsSum / evs.length)
        : playsAllTime > 0 && t.totalListenSeconds > 0
          ? Math.round(t.totalListenSeconds / playsAllTime)
          : 0;

    return {
      trackId: t.id,
      title: t.title,
      artist: t.artist,
      currentListeners,
      shareOfLivePct:
        totalCurrentListeners > 0
          ? Math.round((currentListeners / totalCurrentListeners) * 1000) / 10
          : 0,
      peakConcurrentListeners: peakConcurrent,
      peakReachedAtIso: peakIso,
      playsToday: pToday,
      playsWeek: pWeek,
      playsMonth: pMonth,
      playsYear: pYear,
      playsAllTime,
      organicPlaysAllTime: organicAllTime,
      sponsoredPlaysAllTime: sponsoredAllTime,
      completionRatePct,
      engagementRatePct,
      replayRatePct,
      avgListenSeconds,
    };
  });

  byTrack.sort((a, b) => {
    if (b.currentListeners !== a.currentListeners) return b.currentListeners - a.currentListeners;
    return b.playsAllTime - a.playsAllTime;
  });

  // Vérifie si un pic global artiste (multi-titres simultanés) dépasse le pic d'un seul titre
  if (totalCurrentListeners > bestPeakConcurrent) {
    bestPeakConcurrent = totalCurrentListeners;
    bestPeakTrackId = byTrack[0]?.trackId ?? bestPeakTrackId;
    bestPeakTrackTitle = byTrack[0]?.title ?? bestPeakTrackTitle;
    bestPeakReachedAtIso = new Date(nowMs).toISOString();
  }

  let bestDayDate: string | null = null;
  let bestDayPlays = 0;
  for (const [dk, cnt] of dayCounts.entries()) {
    if (cnt > bestDayPlays) {
      bestDayPlays = cnt;
      bestDayDate = dk;
    }
  }

  let peakHourLocal: number | null = null;
  let peakHourPlays = 0;
  hourCounts.forEach((cnt, hr) => {
    if (cnt > peakHourPlays) {
      peakHourPlays = cnt;
      peakHourLocal = hr;
    }
  });

  const last14DaysTrend: { dateKey: string; label: string; plays: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const dayMs = startOfTodayMs - i * 86_400_000;
    const dk = toDayKeyUtc(dayMs);
    const d = new Date(dayMs);
    last14DaysTrend.push({
      dateKey: dk,
      label: `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
      plays: dayCounts.get(dk) || 0,
    });
  }

  const totalDev = Array.from(deviceCounts.values()).reduce((s, n) => s + n, 0);
  const deviceBreakdown = (['MOBILE', 'DESKTOP', 'TABLET'] as const).map((dt) => {
    const count = deviceCounts.get(dt) || 0;
    return {
      deviceType: dt,
      count,
      pct: totalDev > 0 ? Math.round((count / totalDev) * 1000) / 10 : 0,
    };
  });

  const totalQual = Array.from(qualityCounts.values()).reduce((s, n) => s + n, 0);
  const audioQualityBreakdown = Array.from(qualityCounts.entries())
    .map(([quality, count]) => ({
      quality,
      count,
      pct: totalQual > 0 ? Math.round((count / totalQual) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const totalGeo = Array.from(geoCounts.values()).reduce((s, x) => s + x.count, 0);
  const geoBreakdown = Array.from(geoCounts.values())
    .map((g) => ({
      ...g,
      pct: totalGeo > 0 ? Math.round((g.count / totalGeo) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  const activeTracksCount = byTrack.filter((t) => t.currentListeners > 0).length;
  const avgCompletion =
    byTrack.length > 0
      ? Math.round(byTrack.reduce((s, t) => s + t.completionRatePct, 0) / byTrack.length)
      : 0;
  const avgEngagement =
    byTrack.length > 0
      ? Math.round((byTrack.reduce((s, t) => s + t.engagementRatePct, 0) / byTrack.length) * 10) / 10
      : 0;
  const avgReplay =
    byTrack.length > 0
      ? Math.round((byTrack.reduce((s, t) => s + t.replayRatePct, 0) / byTrack.length) * 10) / 10
      : 0;
  const avgListenSec =
    byTrack.length > 0
      ? Math.round(byTrack.reduce((s, t) => s + t.avgListenSeconds, 0) / byTrack.length)
      : 0;

  return {
    generatedAtIso: new Date(nowMs).toISOString(),
    anonymizationGuarantee: 'AGGREGATED_ZERO_PII',
    totalCurrentListeners,
    activeTracksCount,
    periodSummary: {
      today: totalToday,
      week: totalWeek,
      month: totalMonth,
      year: totalYear,
      allTime: totalAllTime,
      organicAllTime: totalOrganicAllTime,
      sponsoredAllTime: totalSponsoredAllTime,
      bestDayDate,
      bestDayPlays,
    },
    allTimePeak: {
      maxConcurrentListeners: bestPeakConcurrent,
      peakTrackId: bestPeakTrackId,
      peakTrackTitle: bestPeakTrackTitle,
      peakReachedAtIso: bestPeakReachedAtIso,
      peakHourLocal,
    },
    behavior: {
      completionRatePct: avgCompletion,
      engagementRatePct: avgEngagement,
      replayRatePct: avgReplay,
      avgListenSeconds: avgListenSec,
      deviceBreakdown,
      audioQualityBreakdown,
      geoBreakdown,
      hourlyDistribution: hourCounts.map((plays, hour) => ({ hour, plays })),
      last14DaysTrend,
    },
    byTrack,
  };
}
