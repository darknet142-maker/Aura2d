import { handleSchedule } from '@vercel/schedules';
import {
  getServerSupabase,
  getServerSupabaseAdmin,
} from '../../src/services/cloud/serverSupabaseBridge.js';

/**
 * Fonction privée Vercel Schedule (exécutée toutes les 12h, sans URL publique).
 * Effectue une lecture + un heartbeat léger dans PostgreSQL pour maintenir
 * le projet Supabase DROP en activité continue (anti-mise en veille).
 */
export const POST = handleSchedule(async (metadata) => {
  const startedAt = Date.now();
  const sbAdmin = getServerSupabaseAdmin();
  const sbClient = sbAdmin ?? getServerSupabase();

  if (!sbClient) {
    console.warn(
      `[KeepAlive:${metadata.executionId}] Variables SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY non configurées sur Vercel.`
    );
    return;
  }

  // 1. Lecture légère réelle sur public.tracks
  const { error: readError } = await sbClient.from('tracks').select('id').limit(1);
  if (readError) {
    throw new Error(`[KeepAlive] Échec lecture public.tracks : ${readError.message}`);
  }

  const latencyMs = Math.max(0, Date.now() - startedAt);

  // 2. Heartbeat d'écriture léger (idempotent par execution_id) si service_role présent
  if (sbAdmin) {
    const { data: existing } = await sbAdmin
      .from('system_keepalive_heartbeats')
      .select('execution_id, ping_count')
      .eq('id', 'vercel-schedule')
      .maybeSingle();

    if (existing?.execution_id === metadata.executionId) {
      return;
    }

    const nextCount = Number(existing?.ping_count ?? 0) + 1;
    const { error: upsertError } = await sbAdmin
      .from('system_keepalive_heartbeats')
      .upsert(
        {
          id: 'vercel-schedule',
          source: 'vercel-schedule-12h',
          execution_id: metadata.executionId,
          latency_ms: latencyMs,
          ping_count: nextCount,
          last_ping_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );

    if (upsertError) {
      throw new Error(`[KeepAlive] Échec écriture heartbeat : ${upsertError.message}`);
    }

    // 3. Rétention RGPD/APDPVP automatique : purge des logs d'activité & sessions > 180 jours
    try {
      await sbAdmin.rpc('drop_purge_expired_telemetry', { p_retention_days: 180 });
    } catch {
      // Silencieux tant que la migration 0026 n'est pas encore appliquée
    }
  }

  console.info(
    `[KeepAlive] Supabase actif (execution=${metadata.executionId}, latency=${latencyMs}ms)`
  );
});
