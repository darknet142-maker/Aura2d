import crypto from 'node:crypto';
import { getServerEnv } from '../config/env.js';
import { UNIFIED_PLANS, type UnifiedPlanId } from '../../src/shared/constants/plans.config.js';
import {
  loadPlaybackSessionFromSupabase,
  persistPlaybackSessionToSupabase,
  persistValidatedStreamToSupabase,
} from './betaCloudPersistence.service.js';
import { enqueueCriticalServerlessWrite } from './serverlessWriteDrain.service.js';

export type StreamCategory = 'ORGANIC_STREAM' | 'SPONSORED_STREAM';

export interface PlaybackSessionRecord {
  sessionId: string;
  sessionToken: string;
  userId: string;
  trackId: string;
  trackDurationSec: number;
  planId: UnifiedPlanId;
  streamCategory: StreamCategory;
  campaignId?: string;
  issuedAtMs: number;
  lastHeartbeatAtMs: number;
  heartbeatCount: number;
  validatedAtMs: number | null;
}

export interface ValidatedStreamMetric {
  trackId: string;
  organicPlays: number;
  sponsoredPlays: number;
  totalListenSeconds: number;
  ecgWeightedSum: number;
}

const MAX_SESSIONS_IN_MEMORY = 10_000;
const MAX_PROCESSED_EVENTS = 25_000;
const ROBOTIC_WINDOW_MS = 4 * 60 * 60 * 1000; // 4h continues sans interaction humaine

const playbackSessions = new Map<string, PlaybackSessionRecord>();
const processedEventIds = new Set<string>();
const dailyPlaysByUserTrack = new Map<string, number>();
const trackMetrics = new Map<string, ValidatedStreamMetric>();
const userContinuousPlaybackStartMs = new Map<string, { startMs: number; lastInteractionMs: number }>();
const pendingValidatedStreamWrites = new Map<string, Promise<void>>();

function signSessionId(sessionId: string, userId: string, trackId: string, issuedAtMs: number): string {
  const env = getServerEnv();
  return crypto
    .createHmac('sha256', env.hmacPlaybackSecret)
    .update(`${sessionId}|${userId}|${trackId}|${issuedAtMs}`)
    .digest('base64url');
}

function getUtcDayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function computeRequiredEcgSeconds(trackDurationSec: number): number {
  const safeDur = Math.max(10, Math.round(trackDurationSec));
  return safeDur < 60 ? Math.max(10, Math.round(safeDur * 0.75)) : 30;
}

function evictOldestIfNeeded<K, V>(map: Map<K, V>, max: number) {
  if (map.size <= max) return;
  const firstKey = map.keys().next().value;
  if (firstKey !== undefined) map.delete(firstKey);
}

/**
 * Recharge une session ECG depuis Supabase lors d'un cache miss inter-lambdas Vercel.
 */
export async function ensurePlaybackSessionHydrated(sessionId: string): Promise<void> {
  if (playbackSessions.has(sessionId)) return;
  const loaded = await loadPlaybackSessionFromSupabase(sessionId);
  if (!loaded) return;
  const planId =
    loaded.planId === 'PASS_24H' ||
    loaded.planId === 'PASS_7J' ||
    loaded.planId === 'PREMIUM_MENSUEL'
      ? loaded.planId
      : 'FREE';
  const sessionToken = signSessionId(
    loaded.sessionId,
    loaded.userId,
    loaded.trackId,
    loaded.issuedAtMs
  );
  playbackSessions.set(loaded.sessionId, {
    ...loaded,
    planId,
    sessionToken,
  });
}

export async function flushPlaybackSessionPersistence(sessionId: string): Promise<void> {
  const session = playbackSessions.get(sessionId);
  const pendingStream = pendingValidatedStreamWrites.get(sessionId);
  if (pendingStream) {
    pendingValidatedStreamWrites.delete(sessionId);
  }
  await Promise.all([
    session ? persistPlaybackSessionToSupabase(session) : Promise.resolve(),
    pendingStream ?? Promise.resolve(),
  ]);
}

/**
 * Émet un jeton de session d'écoute signé HMAC-SHA256.
 * Lie cryptographiquement (sessionId, userId, trackId, issuedAt) pour empêcher le stream-farming instantané.
 */
export function issuePlaybackSession(params: {
  userId: string;
  trackId: string;
  trackDurationSec: number;
  planId: UnifiedPlanId;
  streamCategory?: StreamCategory;
  campaignId?: string;
  nowMs?: number;
}): PlaybackSessionRecord {
  const nowMs = params.nowMs ?? Date.now();
  const sessionId = crypto.randomUUID();
  const sessionToken = signSessionId(sessionId, params.userId, params.trackId, nowMs);

  const record: PlaybackSessionRecord = {
    sessionId,
    sessionToken,
    userId: params.userId,
    trackId: params.trackId,
    trackDurationSec: Math.max(10, Math.min(7200, Math.round(params.trackDurationSec || 180))),
    planId: params.planId,
    streamCategory: params.campaignId ? 'SPONSORED_STREAM' : params.streamCategory ?? 'ORGANIC_STREAM',
    campaignId: params.campaignId,
    issuedAtMs: nowMs,
    lastHeartbeatAtMs: nowMs,
    heartbeatCount: 0,
    validatedAtMs: null,
  };

  playbackSessions.set(sessionId, record);
  evictOldestIfNeeded(playbackSessions, MAX_SESSIONS_IN_MEMORY);
  enqueueCriticalServerlessWrite(
    'proofOfListen.issue_session',
    persistPlaybackSessionToSupabase(record)
  );

  // Met à jour la fenêtre d'activité continue (cumulée sans reset à chaque boucle)
  const activity = userContinuousPlaybackStartMs.get(params.userId);
  if (!activity || nowMs - activity.lastInteractionMs > 30 * 60_000) {
    userContinuousPlaybackStartMs.set(params.userId, { startMs: nowMs, lastInteractionMs: nowMs });
  }

  return record;
}

export function recordHumanInteraction(userId: string, nowMs = Date.now()): void {
  userContinuousPlaybackStartMs.set(userId, { startMs: nowMs, lastInteractionMs: nowMs });
}

export function recordSessionHeartbeat(params: {
  sessionId: string;
  sessionToken: string;
  userId: string;
  nowMs?: number;
}): { ok: boolean; heartbeatCount?: number; error?: string } {
  const session = playbackSessions.get(params.sessionId);
  if (!session || session.userId !== params.userId) {
    return { ok: false, error: 'Session d’écoute introuvable.' };
  }
  const expected = signSessionId(session.sessionId, session.userId, session.trackId, session.issuedAtMs);
  const a = Buffer.from(params.sessionToken || '', 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'Signature HMAC de session invalide.' };
  }
  const nowMs = params.nowMs ?? Date.now();
  session.lastHeartbeatAtMs = nowMs;
  session.heartbeatCount += 1;
  enqueueCriticalServerlessWrite(
    'proofOfListen.heartbeat',
    persistPlaybackSessionToSupabase(session)
  );
  return { ok: true, heartbeatCount: session.heartbeatCount };
}

/**
 * Valide une écoute ECG côté serveur :
 * 1. Signature HMAC-SHA256 valide + propriétaire identique (anti-IDOR)
 * 2. Usage unique (anti-replay)
 * 3. Temps réel écoulé côté serveur >= seuil requis (bloque la triche instantanée 300s en 1s !)
 * 4. Volume non muté, anti-boucle robotique 4h, plafond quotidien en base
 * 5. Séparation hermétique ORGANIC_STREAM vs SPONSORED_STREAM
 */
export function validatePlaybackSession(params: {
  sessionId: string;
  sessionToken: string;
  userId: string;
  reportedSeconds: number;
  volumePct: number;
  isHumanInteraction?: boolean;
  nowMs?: number;
}): {
  valid: boolean;
  countedForBugadaAndCharts: boolean;
  ecgEarned: number;
  trackId?: string;
  streamCategory?: StreamCategory;
  rejectionReason?: string;
} {
  const nowMs = params.nowMs ?? Date.now();
  const session = playbackSessions.get(params.sessionId);
  if (!session || session.userId !== params.userId) {
    return { valid: false, countedForBugadaAndCharts: false, ecgEarned: 0, rejectionReason: 'SESSION_NOT_FOUND' };
  }

  const expected = signSessionId(session.sessionId, session.userId, session.trackId, session.issuedAtMs);
  const a = Buffer.from(params.sessionToken || '', 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, countedForBugadaAndCharts: false, ecgEarned: 0, rejectionReason: 'INVALID_SESSION_SIGNATURE' };
  }

  if (session.validatedAtMs !== null) {
    return { valid: false, countedForBugadaAndCharts: false, ecgEarned: 0, rejectionReason: 'SESSION_ALREADY_VALIDATED_REPLAY' };
  }

  if (params.isHumanInteraction) {
    recordHumanInteraction(params.userId, nowMs);
  }

  const requiredSec = computeRequiredEcgSeconds(session.trackDurationSec);
  const serverElapsedSec = (nowMs - session.issuedAtMs) / 1000;

  // Vérification horloge SERVEUR (tolérance réseau 2s max) : impossible d'envoyer 300s après 1s !
  if (serverElapsedSec < requiredSec - 2 || params.reportedSeconds < requiredSec) {
    return {
      valid: false,
      countedForBugadaAndCharts: false,
      ecgEarned: 0,
      rejectionReason: 'SERVER_ELAPSED_TIME_INSUFFICIENT',
    };
  }

  if (!Number.isFinite(params.volumePct) || params.volumePct <= 0) {
    session.validatedAtMs = nowMs;
    return {
      valid: false,
      countedForBugadaAndCharts: false,
      ecgEarned: 0,
      rejectionReason: 'MUTE_STREAMING_REJECTED',
    };
  }

  // Détection boucle robotique > 4h continues sans interaction humaine
  const activity = userContinuousPlaybackStartMs.get(params.userId);
  if (activity && nowMs - activity.lastInteractionMs > ROBOTIC_WINDOW_MS) {
    session.validatedAtMs = nowMs;
    return {
      valid: false,
      countedForBugadaAndCharts: false,
      ecgEarned: 0,
      rejectionReason: 'ROBOTIC_LOOP_EXCEEDED_4H',
    };
  }

  const planSpec = UNIFIED_PLANS[session.planId] ?? UNIFIED_PLANS.FREE;
  const dayKey = `${session.userId}:${session.trackId}:${getUtcDayKey(nowMs)}`;
  const playsToday = dailyPlaysByUserTrack.get(dayKey) ?? 0;

  if (playsToday >= planSpec.dailyEcgCapPerTrack) {
    session.validatedAtMs = nowMs;
    return {
      valid: false,
      countedForBugadaAndCharts: false,
      ecgEarned: 0,
      rejectionReason: 'DAILY_USER_CAP_REACHED',
    };
  }

  session.validatedAtMs = nowMs;
  dailyPlaysByUserTrack.set(dayKey, playsToday + 1);

  const metric = trackMetrics.get(session.trackId) ?? {
    trackId: session.trackId,
    organicPlays: 0,
    sponsoredPlays: 0,
    totalListenSeconds: 0,
    ecgWeightedSum: 0,
  };

  const safeDuration = Math.min(
    Math.round(serverElapsedSec) + 2,
    Math.max(requiredSec, Math.round(params.reportedSeconds)),
    session.trackDurationSec
  );
  metric.totalListenSeconds += safeDuration;

  // RÈGLE D'OR BUGADA : seuls les ORGANIC_STREAM entrent dans les droits BUGADA & charts organiques
  if (session.streamCategory === 'SPONSORED_STREAM') {
    metric.sponsoredPlays += 1;
    trackMetrics.set(session.trackId, metric);
    enqueueCriticalServerlessWrite(
      'proofOfListen.validate_sponsored_session',
      persistPlaybackSessionToSupabase(session)
    );
    const p = persistValidatedStreamToSupabase({
      eventId: `stream:${session.sessionId}`,
      sessionId: session.sessionId,
      userId: session.userId,
      trackId: session.trackId,
      action: 'play',
      streamCategory: 'SPONSORED_STREAM',
      campaignId: session.campaignId,
      durationPlayedSec: safeDuration,
      ecgWeight: 0,
    });
    enqueueCriticalServerlessWrite('proofOfListen.validate_sponsored_stream', p);
    pendingValidatedStreamWrites.set(session.sessionId, p);
    return {
      valid: true,
      countedForBugadaAndCharts: false,
      ecgEarned: 0,
      trackId: session.trackId,
      streamCategory: 'SPONSORED_STREAM',
    };
  }

  metric.organicPlays += 1;
  metric.ecgWeightedSum = Math.round((metric.ecgWeightedSum + planSpec.ecgWeight) * 100) / 100;
  trackMetrics.set(session.trackId, metric);

  enqueueCriticalServerlessWrite(
    'proofOfListen.validate_organic_session',
    persistPlaybackSessionToSupabase(session)
  );
  const p = persistValidatedStreamToSupabase({
    eventId: `stream:${session.sessionId}`,
    sessionId: session.sessionId,
    userId: session.userId,
    trackId: session.trackId,
    action: 'play',
    streamCategory: 'ORGANIC_STREAM',
    durationPlayedSec: safeDuration,
    ecgWeight: planSpec.ecgWeight,
  });
  enqueueCriticalServerlessWrite('proofOfListen.validate_organic_stream', p);
  pendingValidatedStreamWrites.set(session.sessionId, p);

  return {
    valid: true,
    countedForBugadaAndCharts: true,
    ecgEarned: planSpec.ecgWeight,
    trackId: session.trackId,
    streamCategory: 'ORGANIC_STREAM',
  };
}

export function getValidatedSessionForMission(
  sessionId: string,
  userId: string
): PlaybackSessionRecord | null {
  const s = playbackSessions.get(sessionId);
  if (!s || s.userId !== userId || s.validatedAtMs === null) return null;
  return s;
}

export function registerOfflineBatchEventId(eventId: string): boolean {
  if (processedEventIds.has(eventId)) return false;
  if (processedEventIds.size >= MAX_PROCESSED_EVENTS) {
    const oldest = processedEventIds.values().next().value;
    if (oldest) processedEventIds.delete(oldest);
  }
  processedEventIds.add(eventId);
  return true;
}

/**
 * Signature SHA-256 réelle d'un certificat d'œuvre/artiste (remplace Math.imul).
 */
export function signOfficialCertificateSha256(snapshot: {
  certificateId: string;
  entityName: string;
  level: string;
  thresholdEcg: number;
  issuedAtIso: string;
}): string {
  const env = getServerEnv();
  const payload = `${snapshot.certificateId}|${snapshot.entityName}|${snapshot.level}|${snapshot.thresholdEcg}|${snapshot.issuedAtIso}`;
  return crypto.createHmac('sha256', env.hmacPlaybackSecret).update(payload).digest('hex');
}

export function getServerStreamMetricsSnapshot(): ValidatedStreamMetric[] {
  return Array.from(trackMetrics.values());
}

export function resetProofOfListenForTests(): void {
  playbackSessions.clear();
  processedEventIds.clear();
  dailyPlaysByUserTrack.clear();
  trackMetrics.clear();
  userContinuousPlaybackStartMs.clear();
}
