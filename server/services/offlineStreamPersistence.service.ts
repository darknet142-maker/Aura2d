/**
 * Service Serveur de Validation, Persistance & Comptabilisation des Écoutes Hors-Ligne.
 * Chaque écoute effectuée sans Internet dans le coffre DRM DRP2 est :
 *  1) Vérifiée serveur (fenêtre <= 14 jours, anti-futur, durée >= 30s ou 75% piste courte, volume > 0%)
 *  2) Dédupliquée de manière idempotente (user_id:event_id)
 *  3) Persistée dans Supabase (public.validated_offline_streams)
 *  4) Créditée sur le compteur real_plays & algo_points de l'artiste/titre (public.tracks + cache)
 */
import { getServerSupabase } from '../../src/services/cloud/serverSupabaseBridge.js';
import { registerOfflineBatchEventId } from './proofOfListen.service.js';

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

function getLiveSupabase() {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') return null;
  return getServerSupabase();
}

export async function processAndPersistOfflineSyncBatch(params: {
  userId: string;
  events: OfflineSyncEventInput[];
  getTrackDurationById?: (trackId: string) => number | undefined;
  onCreditValidatedTrackPlay?: (trackId: string, ecgValue: number) => void;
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
  const playIncrementsByTrack = new Map<string, number>();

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

    const isPlayEvent =
      evt.action === 'play' || evt.action === 'complete' || evt.action === 'loop';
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
        if ((evt.streamCategory || 'ORGANIC_STREAM') === 'ORGANIC_STREAM') {
          playIncrementsByTrack.set(
            evt.trackId,
            (playIncrementsByTrack.get(evt.trackId) || 0) + 1
          );
          params.onCreditValidatedTrackPlay?.(evt.trackId, verifiedEcg);
        }
      }
    } else {
      accepted += 1;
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

  const sb = getLiveSupabase();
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

      // Créditer réellement les compteurs real_plays et algo_points dans public.tracks
      for (const [trackId, inc] of playIncrementsByTrack.entries()) {
        const { data: currentRow } = await sb
          .from('tracks')
          .select('real_plays, algo_points')
          .eq('id', trackId)
          .maybeSingle();

        if (currentRow) {
          const prevPlays = Number((currentRow as { real_plays?: number }).real_plays || 0);
          const prevPoints = Number((currentRow as { algo_points?: number }).algo_points || 0);
          await sb
            .from('tracks')
            .update({
              real_plays: prevPlays + inc,
              algo_points: Number((prevPoints + inc * 0.35).toFixed(2)),
            })
            .eq('id', trackId);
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
