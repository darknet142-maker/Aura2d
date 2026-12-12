/**
 * Service Serveur de Validation, Persistance & Comptabilisation des Écoutes (En ligne & Hors-Ligne)
 * ainsi que des engagements réels (Likes, Partages / Recommandations, Boucles).
 * Chaque écoute effectuée en ligne ou sans Internet (coffre DRM DRP2) est :
 *  1) Vérifiée serveur (fenêtre <= 14 jours, anti-futur, durée >= 30s ou 75% piste courte, volume > 0%)
 *  2) Dédupliquée de manière idempotente (user_id:event_id)
 *  3) Persistée dans Supabase (public.validated_offline_streams)
 *  4) Créditée réellement sur public.tracks (real_plays, organic_plays / sponsored_plays,
 *     likes_count, shares_count, loop_plays_count, total_listen_seconds, listen_sessions) + cache serveur.
 */
import {
  getServerSupabase,
  getServerSupabaseAdmin,
} from '../../src/services/cloud/serverSupabaseBridge.js';
import { registerOfflineBatchEventId } from './proofOfListen.service.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(val: string): boolean {
  return UUID_REGEX.test(val);
}

export interface OfflineSyncEventInput {
  eventId: string;
  action: 'play' | 'like' | 'unlike' | 'loop' | 'complete' | 'skip' | 'recommend';
  trackId: string;
  timestamp: string;
  durationPlayedSeconds?: number;
  masterVolumePct?: number;
  ecgValue?: number;
  deviceFingerprint?: string;
  listenedOffline?: boolean;
  streamCategory?: 'ORGANIC_STREAM' | 'SPONSORED_STREAM';
}

export interface TrackEngagementDelta {
  realPlaysDelta: number;
  organicPlaysDelta: number;
  sponsoredPlaysDelta: number;
  likesDelta: number;
  sharesDelta: number;
  loopsDelta: number;
  listenSecondsDelta: number;
  ecgPointsDelta: number;
}

export interface OfflineSyncBatchSummary {
  processedIds: string[];
  accepted: number;
  validatedPlays: number;
  rejectedExpired: number;
  rejectedInvalid: number;
  creditedTrackIds: string[];
}

interface StoredOfflineStreamRow {
  id: string;
  userId: string;
  trackId: string;
  action: string;
  durationPlayedSeconds: number;
  masterVolumePct: number;
  ecgValue: number;
  streamCategory: string;
  deviceFingerprint: string | null;
  listenedOffline: boolean;
  listenedAtIso: string;
  syncedAtIso: string;
  validationStatus:
    | 'VALIDATED'
    | 'REJECTED_SHORT'
    | 'REJECTED_MUTE'
    | 'REJECTED_EXPIRED'
    | 'REJECTED_DUPLICATE';
}

const memoryValidatedOfflineStreams: StoredOfflineStreamRow[] = [];

export function getMemoryValidatedOfflineStreamsForTests(): StoredOfflineStreamRow[] {
  return [...memoryValidatedOfflineStreams];
}

export function resetOfflineStreamsForTests(): void {
  memoryValidatedOfflineStreams.length = 0;
}

function getLiveSupabaseForWrites() {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') return null;
  return getServerSupabaseAdmin() ?? getServerSupabase();
}

function getOrInitTrackDelta(
  map: Map<string, TrackEngagementDelta>,
  trackId: string
): TrackEngagementDelta {
  const existing = map.get(trackId);
  if (existing) return existing;
  const fresh: TrackEngagementDelta = {
    realPlaysDelta: 0,
    organicPlaysDelta: 0,
    sponsoredPlaysDelta: 0,
    likesDelta: 0,
    sharesDelta: 0,
    loopsDelta: 0,
    listenSecondsDelta: 0,
    ecgPointsDelta: 0,
  };
  map.set(trackId, fresh);
  return fresh;
}

export async function processAndPersistOfflineSyncBatch(params: {
  userId: string;
  events: OfflineSyncEventInput[];
  getTrackDurationById?: (trackId: string) => number | undefined;
  onCreditValidatedTrackPlay?: (trackId: string, ecgValue: number) => void;
  onCreditTrackEngagement?: (trackId: string, delta: TrackEngagementDelta) => void;
}): Promise<OfflineSyncBatchSummary> {
  const processedIds: string[] = [];
  const creditedTrackIds: string[] = [];
  let accepted = 0;
  let validatedPlays = 0;
  let rejectedExpired = 0;
  let rejectedInvalid = 0;

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const maxWindowMs = 14 * 86_400_000;
  const rowsToPersist: StoredOfflineStreamRow[] = [];
  const deltasByTrack = new Map<string, TrackEngagementDelta>();

  for (const evt of params.events) {
    const tsMs = Date.parse(evt.timestamp);
    const dedupeKey = `${params.userId}:${evt.eventId}`;

    if (!Number.isFinite(tsMs) || nowMs - tsMs > maxWindowMs || tsMs - nowMs > 300_000) {
      rejectedExpired += 1;
      rowsToPersist.push({
        id: dedupeKey,
        userId: params.userId,
        trackId: evt.trackId,
        action: evt.action,
        durationPlayedSeconds: Math.max(0, Math.round(evt.durationPlayedSeconds ?? 0)),
        masterVolumePct: Math.max(0, Math.min(100, Math.round(evt.masterVolumePct ?? 100))),
        ecgValue: 0,
        streamCategory: evt.streamCategory || 'ORGANIC_STREAM',
        deviceFingerprint: evt.deviceFingerprint || null,
        listenedOffline: evt.listenedOffline ?? true,
        listenedAtIso: Number.isFinite(tsMs) ? new Date(tsMs).toISOString() : nowIso,
        syncedAtIso: nowIso,
        validationStatus: 'REJECTED_EXPIRED',
      });
      continue;
    }

    const isFreshEvent = registerOfflineBatchEventId(dedupeKey);
    if (!isFreshEvent) {
      processedIds.push(evt.eventId);
      continue;
    }

    // Règle anti-double comptage : 'play' (30s ECG) et 'loop' (boucle complète) comptent +1 écoute ;
    // 'complete' enregistre la rétention et les secondes complémentaires SANS ré-incrémenter real_plays (+2 interdit).
    const isPlayEvent = evt.action === 'play' || evt.action === 'loop';
    const isCompleteEvent = evt.action === 'complete';
    const durationPlayed = Math.max(0, Math.round(evt.durationPlayedSeconds ?? 0));
    const volumePct = Math.max(0, Math.min(100, Math.round(evt.masterVolumePct ?? 85)));
    const knownTrackDur = params.getTrackDurationById?.(evt.trackId);
    const requiredMinSec =
      typeof knownTrackDur === 'number' && knownTrackDur > 0 && knownTrackDur < 60
        ? Math.max(10, Math.round(knownTrackDur * 0.75))
        : 30;

    let validationStatus: StoredOfflineStreamRow['validationStatus'] = 'VALIDATED';
    let verifiedEcg = 0;

    if (isPlayEvent) {
      if (volumePct <= 0) {
        validationStatus = 'REJECTED_MUTE';
        rejectedInvalid += 1;
      } else if (
        typeof evt.durationPlayedSeconds === 'number' &&
        durationPlayed < requiredMinSec
      ) {
        validationStatus = 'REJECTED_SHORT';
        rejectedInvalid += 1;
      } else {
        validationStatus = 'VALIDATED';
        verifiedEcg =
          typeof evt.ecgValue === 'number' && evt.ecgValue > 0 && evt.ecgValue <= 2.5
            ? Number(evt.ecgValue.toFixed(3))
            : 1.0;
        accepted += 1;
        validatedPlays += 1;
        creditedTrackIds.push(evt.trackId);

        const delta = getOrInitTrackDelta(deltasByTrack, evt.trackId);
        const isOrganic = (evt.streamCategory || 'ORGANIC_STREAM') === 'ORGANIC_STREAM';
        delta.realPlaysDelta += 1;
        if (isOrganic) {
          delta.organicPlaysDelta += 1;
          delta.ecgPointsDelta += verifiedEcg * 0.35;
        } else {
          delta.sponsoredPlaysDelta += 1;
        }
        if (evt.action === 'loop') {
          delta.loopsDelta += 1;
        }
        delta.listenSecondsDelta += Math.max(requiredMinSec, durationPlayed);

        if (isOrganic) {
          params.onCreditValidatedTrackPlay?.(evt.trackId, verifiedEcg);
        }
      }
    } else if (isCompleteEvent) {
      if (volumePct <= 0) {
        validationStatus = 'REJECTED_MUTE';
        rejectedInvalid += 1;
      } else {
        validationStatus = 'VALIDATED';
        accepted += 1;
        const delta = getOrInitTrackDelta(deltasByTrack, evt.trackId);
        const isOrganic = (evt.streamCategory || 'ORGANIC_STREAM') === 'ORGANIC_STREAM';
        const remainingSeconds = Math.max(0, durationPlayed - requiredMinSec);
        if (remainingSeconds > 0) {
          delta.listenSecondsDelta += remainingSeconds;
        }
        if (isOrganic) {
          delta.ecgPointsDelta += 0.25;
        }
      }
    } else {
      accepted += 1;
      if (evt.action === 'like') {
        const delta = getOrInitTrackDelta(deltasByTrack, evt.trackId);
        delta.likesDelta += 1;
        delta.ecgPointsDelta += 0.25;
      } else if (evt.action === 'unlike') {
        const delta = getOrInitTrackDelta(deltasByTrack, evt.trackId);
        delta.likesDelta -= 1;
      } else if (evt.action === 'recommend') {
        const delta = getOrInitTrackDelta(deltasByTrack, evt.trackId);
        delta.sharesDelta += 1;
        delta.ecgPointsDelta += 0.35;
      }
    }

    processedIds.push(evt.eventId);
    rowsToPersist.push({
      id: dedupeKey,
      userId: params.userId,
      trackId: evt.trackId,
      action: evt.action,
      durationPlayedSeconds: durationPlayed,
      masterVolumePct: volumePct,
      ecgValue: verifiedEcg,
      streamCategory: evt.streamCategory || 'ORGANIC_STREAM',
      deviceFingerprint: evt.deviceFingerprint || null,
      listenedOffline: evt.listenedOffline ?? true,
      listenedAtIso: new Date(tsMs).toISOString(),
      syncedAtIso: nowIso,
      validationStatus,
    });
  }

  for (const row of rowsToPersist) {
    memoryValidatedOfflineStreams.push(row);
  }

  // Notifie le cache serveur en mémoire pour tous les compteurs (écoutes, likes, partages, boucles)
  for (const [trackId, delta] of deltasByTrack.entries()) {
    params.onCreditTrackEngagement?.(trackId, delta);
  }

  const sb = getLiveSupabaseForWrites();
  if (sb && rowsToPersist.length > 0) {
    try {
      await sb.from('validated_offline_streams').upsert(
        rowsToPersist.map((r) => ({
          id: r.id,
          user_id: r.userId,
          track_id: r.trackId,
          action: r.action,
          duration_played_seconds: r.durationPlayedSeconds,
          master_volume_pct: r.masterVolumePct,
          ecg_value: r.ecgValue,
          stream_category: r.streamCategory,
          device_fingerprint: r.deviceFingerprint,
          listened_offline: r.listenedOffline,
          listened_at: r.listenedAtIso,
          synced_at: r.syncedAtIso,
          validation_status: r.validationStatus,
        })),
        { onConflict: 'id', ignoreDuplicates: true }
      );

      // Créditer réellement TOUS les compteurs persistants dans public.tracks (résolution par app_track_id ou id UUID)
      for (const [trackId, delta] of deltasByTrack.entries()) {
        const hasChange =
          delta.realPlaysDelta !== 0 ||
          delta.likesDelta !== 0 ||
          delta.sharesDelta !== 0 ||
          delta.loopsDelta !== 0 ||
          delta.listenSecondsDelta !== 0;
        if (!hasChange) continue;

        const filterExpr = isUuid(trackId)
          ? `id.eq.${trackId},app_track_id.eq.${trackId}`
          : `app_track_id.eq.${trackId}`;

        const { data: currentRow } = await sb
          .from('tracks')
          .select(
            'id, real_plays, organic_plays, sponsored_plays, likes_count, shares_count, loop_plays_count, total_listen_seconds, listen_sessions'
          )
          .or(filterExpr)
          .maybeSingle();

        if (currentRow) {
          const r = currentRow as Record<string, unknown>;
          await sb
            .from('tracks')
            .update({
              real_plays: Math.max(0, (Number(r.real_plays) || 0) + delta.realPlaysDelta),
              organic_plays: Math.max(0, (Number(r.organic_plays) || 0) + delta.organicPlaysDelta),
              sponsored_plays: Math.max(
                0,
                (Number(r.sponsored_plays) || 0) + delta.sponsoredPlaysDelta
              ),
              likes_count: Math.max(0, (Number(r.likes_count) || 0) + delta.likesDelta),
              shares_count: Math.max(0, (Number(r.shares_count) || 0) + delta.sharesDelta),
              loop_plays_count: Math.max(
                0,
                (Number(r.loop_plays_count) || 0) + delta.loopsDelta
              ),
              total_listen_seconds: Math.max(
                0,
                (Number(r.total_listen_seconds) || 0) + delta.listenSecondsDelta
              ),
              listen_sessions: Math.max(
                0,
                (Number(r.listen_sessions) || 0) + delta.realPlaysDelta
              ),
              updated_at: nowIso,
            })
            .eq('id', String(r.id));
        }
      }
    } catch {
      // Les résultats mémoire et la réponse client restent intacts
    }
  }

  return {
    processedIds,
    accepted,
    validatedPlays,
    rejectedExpired,
    rejectedInvalid,
    creditedTrackIds,
  };
}
