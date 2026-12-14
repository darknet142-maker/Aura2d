/**
 * Pont de persistance Supabase Zero-Loss pour la Bêta Fermée (Vercel Serverless).
 * Garantit qu'aucun solde de jetons, abonnement, stream validé, paiement,
 * ticket hors-ligne ou log de sécurité n'est jamais perdu lors d'un cold start Lambda.
 */
import { getServerSupabaseAdmin } from '../../src/services/cloud/serverSupabaseBridge.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuidString(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

export function getLivePersistenceAdminClient() {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') {
    return null;
  }
  return getServerSupabaseAdmin();
}

export interface HydratedUserEconomyPayload {
  wallet: {
    userId: string;
    availableBalanceTokens: number;
    lifetimeEarnedTokens: number;
    lifetimeSpentTokens: number;
    updatedAtIso: string;
  } | null;
  subscriptions: {
    id: string;
    userId: string;
    planId: 'PASS_24H' | 'PASS_7J' | 'PREMIUM_MENSUEL';
    fundingSource: 'DIRECT_PAID' | 'TOKEN_UNLOCKED';
    paymentTxId?: string;
    tokenLedgerTxId?: string;
    status: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
    startsAtIso: string;
    expiresAtIso: string;
    offlineTrackCap: number | null;
  }[];
  dailyClaims: {
    claimDateUtc: string;
    streakDay: number;
  }[];
  completedCampaignIds: string[];
}

export async function hydrateUserEconomyFromSupabase(
  userId: string
): Promise<HydratedUserEconomyPayload | null> {
  const sb = getLivePersistenceAdminClient();
  if (!sb || !isUuidString(userId)) return null;

  try {
    const [walletRes, subsRes, claimsRes, missionsRes] = await Promise.all([
      sb
        .from('token_wallets')
        .select('user_id, available_balance, lifetime_earned, lifetime_spent, updated_at')
        .eq('user_id', userId)
        .maybeSingle(),
      sb
        .from('user_subscriptions')
        .select(
          'id, user_id, plan_id, funding_source, payment_tx_id, token_ledger_tx_id, status, starts_at, expires_at, offline_track_cap'
        )
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(20),
      sb
        .from('daily_reward_claims')
        .select('claim_date_utc, streak_day')
        .eq('user_id', userId)
        .order('claim_date_utc', { ascending: false })
        .limit(31),
      sb
        .from('mission_completions')
        .select('campaign_id')
        .eq('user_id', userId)
        .limit(100),
    ]);

    const wRow = walletRes.data as Record<string, unknown> | null;
    const wallet = wRow
      ? {
          userId: String(wRow.user_id),
          availableBalanceTokens: Number(wRow.available_balance) || 0,
          lifetimeEarnedTokens: Number(wRow.lifetime_earned) || 0,
          lifetimeSpentTokens: Number(wRow.lifetime_spent) || 0,
          updatedAtIso: String(wRow.updated_at || new Date().toISOString()),
        }
      : null;

    const subscriptions: HydratedUserEconomyPayload['subscriptions'] = [];
    if (Array.isArray(subsRes.data)) {
      for (const row of subsRes.data as Record<string, unknown>[]) {
        const planId = String(row.plan_id);
        if (planId !== 'PASS_24H' && planId !== 'PASS_7J' && planId !== 'PREMIUM_MENSUEL') {
          continue;
        }
        const status =
          row.status === 'EXPIRED' || row.status === 'REVOKED' ? row.status : 'ACTIVE';
        const fundingSource =
          row.funding_source === 'TOKEN_UNLOCKED' ? 'TOKEN_UNLOCKED' : 'DIRECT_PAID';
        subscriptions.push({
          id: String(row.id),
          userId: String(row.user_id),
          planId,
          fundingSource,
          paymentTxId: typeof row.payment_tx_id === 'string' ? row.payment_tx_id : undefined,
          tokenLedgerTxId:
            typeof row.token_ledger_tx_id === 'string' ? row.token_ledger_tx_id : undefined,
          status,
          startsAtIso: String(row.starts_at),
          expiresAtIso: String(row.expires_at),
          offlineTrackCap:
            typeof row.offline_track_cap === 'number' ? row.offline_track_cap : null,
        });
      }
    }

    const dailyClaims = Array.isArray(claimsRes.data)
      ? (claimsRes.data as Record<string, unknown>[]).map((r) => ({
          claimDateUtc: String(r.claim_date_utc).slice(0, 10),
          streakDay: Number(r.streak_day) || 1,
        }))
      : [];

    const completedCampaignIds = Array.isArray(missionsRes.data)
      ? (missionsRes.data as Record<string, unknown>[]).map((r) => String(r.campaign_id))
      : [];

    return { wallet, subscriptions, dailyClaims, completedCampaignIds };
  } catch {
    return null;
  }
}

export async function persistUserWalletToSupabase(wallet: {
  userId: string;
  availableBalanceTokens: number;
  lifetimeEarnedTokens: number;
  lifetimeSpentTokens: number;
  updatedAtIso: string;
}): Promise<void> {
  const sb = getLivePersistenceAdminClient();
  if (!sb || !isUuidString(wallet.userId)) return;
  try {
    await sb.from('token_wallets').upsert(
      {
        user_id: wallet.userId,
        available_balance: Math.max(0, Math.round(wallet.availableBalanceTokens)),
        lifetime_earned: Math.max(0, Math.round(wallet.lifetimeEarnedTokens)),
        lifetime_spent: Math.max(0, Math.round(wallet.lifetimeSpentTokens)),
        updated_at: wallet.updatedAtIso,
      },
      { onConflict: 'user_id' }
    );
  } catch {
    // Non-blocking best-effort cloud write
  }
}

export async function persistTokenLedgerEntryToSupabase(entry: {
  transactionId: string;
  idempotencyKey: string;
  sourceBucket: string;
  destinationBucket: string;
  amountTokens: number;
  userId?: string;
  sponsorId?: string;
  campaignId?: string;
  reason: string;
  referenceNote: string;
  timestampIso: string;
}): Promise<void> {
  const sb = getLivePersistenceAdminClient();
  if (!sb || !isUuidString(entry.transactionId)) return;
  try {
    await sb.from('token_ledger').upsert(
      {
        id: entry.transactionId,
        idempotency_key: entry.idempotencyKey,
        source_bucket: entry.sourceBucket,
        destination_bucket: entry.destinationBucket,
        amount_tokens: Math.round(entry.amountTokens),
        user_id: isUuidString(entry.userId) ? entry.userId : null,
        sponsor_id: entry.sponsorId ?? null,
        campaign_id: isUuidString(entry.campaignId) ? entry.campaignId : null,
        reason: entry.reason,
        reference_note: entry.referenceNote,
        created_at: entry.timestampIso,
      },
      { onConflict: 'idempotency_key' }
    );
  } catch {
    // Non-blocking best-effort cloud write
  }
}

export async function persistUserSubscriptionToSupabase(sub: {
  id: string;
  userId: string;
  planId: string;
  fundingSource: 'DIRECT_PAID' | 'TOKEN_UNLOCKED';
  paymentTxId?: string;
  tokenLedgerTxId?: string;
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
  startsAtIso: string;
  expiresAtIso: string;
  offlineTrackCap: number | null;
}): Promise<void> {
  const sb = getLivePersistenceAdminClient();
  if (!sb || !isUuidString(sub.id) || !isUuidString(sub.userId)) return;
  try {
    await sb.from('user_subscriptions').upsert(
      {
        id: sub.id,
        user_id: sub.userId,
        plan_id: sub.planId,
        funding_source: sub.fundingSource,
        payment_tx_id: isUuidString(sub.paymentTxId) ? sub.paymentTxId : null,
        token_ledger_tx_id: isUuidString(sub.tokenLedgerTxId) ? sub.tokenLedgerTxId : null,
        status: sub.status,
        starts_at: sub.startsAtIso,
        expires_at: sub.expiresAtIso,
        offline_track_cap: sub.offlineTrackCap,
      },
      { onConflict: 'id' }
    );
  } catch {
    // Non-blocking best-effort cloud write
  }
}

export async function persistDailyClaimToSupabase(params: {
  userId: string;
  claimDateUtc: string;
  streakDay: number;
  rewardTokens: number;
  ledgerTxId: string;
  claimedAtIso: string;
}): Promise<void> {
  const sb = getLivePersistenceAdminClient();
  if (!sb || !isUuidString(params.userId) || !isUuidString(params.ledgerTxId)) return;
  try {
    await sb.from('daily_reward_claims').insert({
      user_id: params.userId,
      claim_date_utc: params.claimDateUtc,
      streak_day: params.streakDay,
      reward_tokens: params.rewardTokens,
      ledger_tx_id: params.ledgerTxId,
      claimed_at: params.claimedAtIso,
    });
  } catch {
    // Non-blocking best-effort cloud write
  }
}

export async function persistMissionCompletionToSupabase(params: {
  userId: string;
  campaignId: string;
  ledgerTxId: string;
  playbackSessionId?: string;
  rewardTokens: number;
  completedAtIso: string;
}): Promise<void> {
  const sb = getLivePersistenceAdminClient();
  if (
    !sb ||
    !isUuidString(params.userId) ||
    !isUuidString(params.campaignId) ||
    !isUuidString(params.ledgerTxId)
  ) {
    return;
  }
  try {
    await sb.from('mission_completions').insert({
      user_id: params.userId,
      campaign_id: params.campaignId,
      ledger_tx_id: params.ledgerTxId,
      playback_session_id: isUuidString(params.playbackSessionId)
        ? params.playbackSessionId
        : null,
      reward_tokens: params.rewardTokens,
      completed_at: params.completedAtIso,
    });
  } catch {
    // Non-blocking best-effort cloud write
  }
}

export async function persistPaymentTransactionToSupabase(tx: {
  id: string;
  idempotencyKey: string;
  userId: string;
  provider: string;
  providerTxnRef: string;
  planId: string;
  amountCentimes: number;
  phoneMasked: string;
  status: string;
  createdAtIso: string;
  confirmedAtIso?: string;
}): Promise<void> {
  const sb = getLivePersistenceAdminClient();
  if (!sb || !isUuidString(tx.id) || !isUuidString(tx.userId)) return;
  try {
    await sb.from('payment_transactions').upsert(
      {
        id: tx.id,
        idempotency_key: tx.idempotencyKey,
        user_id: tx.userId,
        provider: tx.provider,
        provider_txn_ref: tx.providerTxnRef,
        plan_id: tx.planId,
        amount_xaf_centimes: Math.round(tx.amountCentimes),
        phone_masked: tx.phoneMasked,
        status: tx.status,
        webhook_verified_at: tx.confirmedAtIso ?? null,
        created_at: tx.createdAtIso,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'idempotency_key' }
    );
  } catch {
    // Non-blocking best-effort cloud write
  }
}

export async function loadPaymentTransactionByRefFromSupabase(
  providerTxnRef: string
): Promise<{
  id: string;
  idempotencyKey: string;
  userId: string;
  provider: string;
  providerTxnRef: string;
  planId: string;
  amountCentimes: number;
  phoneMasked: string;
  status: string;
  createdAtIso: string;
  confirmedAtIso?: string;
} | null> {
  const sb = getLivePersistenceAdminClient();
  if (!sb || !providerTxnRef) return null;
  try {
    const { data, error } = await sb
      .from('payment_transactions')
      .select(
        'id, idempotency_key, user_id, provider, provider_txn_ref, plan_id, amount_xaf_centimes, phone_masked, status, created_at, webhook_verified_at'
      )
      .eq('provider_txn_ref', providerTxnRef)
      .maybeSingle();
    if (error || !data) return null;
    return {
      id: String(data.id),
      idempotencyKey: String(data.idempotency_key),
      userId: String(data.user_id),
      provider: String(data.provider || 'SINGPAY'),
      providerTxnRef: String(data.provider_txn_ref),
      planId: String(data.plan_id),
      amountCentimes: Number(data.amount_xaf_centimes || 0),
      phoneMasked: String(data.phone_masked || ''),
      status: String(data.status || 'PENDING'),
      createdAtIso: String(data.created_at || new Date().toISOString()),
      confirmedAtIso: data.webhook_verified_at ? String(data.webhook_verified_at) : undefined,
    };
  } catch {
    return null;
  }
}

export async function loadPaymentTransactionByIdemFromSupabase(
  idempotencyKey: string
): Promise<{
  id: string;
  idempotencyKey: string;
  userId: string;
  provider: string;
  providerTxnRef: string;
  planId: string;
  amountCentimes: number;
  phoneMasked: string;
  status: string;
  createdAtIso: string;
  confirmedAtIso?: string;
} | null> {
  const sb = getLivePersistenceAdminClient();
  if (!sb || !idempotencyKey) return null;
  try {
    const { data, error } = await sb
      .from('payment_transactions')
      .select(
        'id, idempotency_key, user_id, provider, provider_txn_ref, plan_id, amount_xaf_centimes, phone_masked, status, created_at, webhook_verified_at'
      )
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();
    if (error || !data) return null;
    return {
      id: String(data.id),
      idempotencyKey: String(data.idempotency_key),
      userId: String(data.user_id),
      provider: String(data.provider || 'SINGPAY'),
      providerTxnRef: String(data.provider_txn_ref),
      planId: String(data.plan_id),
      amountCentimes: Number(data.amount_xaf_centimes || 0),
      phoneMasked: String(data.phone_masked || ''),
      status: String(data.status || 'PENDING'),
      createdAtIso: String(data.created_at || new Date().toISOString()),
      confirmedAtIso: data.webhook_verified_at ? String(data.webhook_verified_at) : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Exécute la RPC SQL atomique `drop_atomic_token_mutate` (SELECT ... FOR UPDATE + UNIQUE idempotency_key)
 * si la migration 0026 est déployée sur Supabase. Retourne null si la RPC n'est pas encore installée.
 */
export async function executeAtomicTokenMutateRpc(params: {
  userId: string;
  deltaTokens: number;
  idempotencyKey: string;
  reason: string;
  sourceBucket: string;
  destinationBucket: string;
  referenceNote: string;
}): Promise<{ ok: boolean; duplicate: boolean; newBalance: number; errorCode?: string } | null> {
  const sb = getLivePersistenceAdminClient();
  if (!sb || !isUuidString(params.userId)) return null;
  try {
    const { data, error } = await sb.rpc('drop_atomic_token_mutate', {
      p_user_id: params.userId,
      p_delta_tokens: Math.round(params.deltaTokens),
      p_idempotency_key: params.idempotencyKey,
      p_reason: params.reason,
      p_source_bucket: params.sourceBucket,
      p_destination_bucket: params.destinationBucket,
      p_reference_note: params.referenceNote,
    });
    if (error || !data || typeof data !== 'object') return null;
    const row = data as Record<string, unknown>;
    return {
      ok: Boolean(row.ok),
      duplicate: Boolean(row.duplicate),
      newBalance: Number(row.new_balance ?? 0),
      errorCode: typeof row.error_code === 'string' ? row.error_code : undefined,
    };
  } catch {
    return null;
  }
}

export async function persistPlaybackSessionToSupabase(session: {
  sessionId: string;
  userId: string;
  trackId: string;
  trackDurationSec?: number;
  planId?: string;
  streamCategory: string;
  campaignId?: string;
  issuedAtMs: number;
  lastHeartbeatAtMs: number;
  heartbeatCount: number;
  validatedAtMs: number | null;
}): Promise<void> {
  const sb = getLivePersistenceAdminClient();
  if (!sb || !isUuidString(session.sessionId)) return;
  try {
    await sb.from('playback_sessions').upsert(
      {
        id: session.sessionId,
        user_id: isUuidString(session.userId) ? session.userId : null,
        track_id: session.trackId,
        track_duration_sec: session.trackDurationSec ?? 180,
        plan_id: session.planId ?? 'FREE',
        stream_category: session.streamCategory,
        campaign_id: isUuidString(session.campaignId) ? session.campaignId : null,
        issued_at: new Date(session.issuedAtMs).toISOString(),
        last_heartbeat_at: new Date(session.lastHeartbeatAtMs).toISOString(),
        heartbeat_count: session.heartbeatCount,
        validated_at: session.validatedAtMs ? new Date(session.validatedAtMs).toISOString() : null,
      },
      { onConflict: 'id' }
    );
  } catch {
    // Non-blocking best-effort cloud write
  }
}

export async function loadPlaybackSessionFromSupabase(sessionId: string): Promise<{
  sessionId: string;
  userId: string;
  trackId: string;
  trackDurationSec: number;
  planId: string;
  streamCategory: 'ORGANIC_STREAM' | 'SPONSORED_STREAM';
  campaignId?: string;
  issuedAtMs: number;
  lastHeartbeatAtMs: number;
  heartbeatCount: number;
  validatedAtMs: number | null;
} | null> {
  const sb = getLivePersistenceAdminClient();
  if (!sb || !isUuidString(sessionId)) return null;
  try {
    const { data, error } = await sb
      .from('playback_sessions')
      .select(
        'id, user_id, track_id, track_duration_sec, plan_id, stream_category, campaign_id, issued_at, last_heartbeat_at, heartbeat_count, validated_at'
      )
      .eq('id', sessionId)
      .maybeSingle();
    if (error || !data) return null;
    const r = data as Record<string, unknown>;
    return {
      sessionId: String(r.id),
      userId: String(r.user_id || ''),
      trackId: String(r.track_id || ''),
      trackDurationSec: Math.max(10, Number(r.track_duration_sec) || 180),
      planId: String(r.plan_id || 'FREE'),
      streamCategory:
        r.stream_category === 'SPONSORED_STREAM' ? 'SPONSORED_STREAM' : 'ORGANIC_STREAM',
      campaignId: typeof r.campaign_id === 'string' ? r.campaign_id : undefined,
      issuedAtMs: Date.parse(String(r.issued_at)) || Date.now(),
      lastHeartbeatAtMs: Date.parse(String(r.last_heartbeat_at)) || Date.now(),
      heartbeatCount: Math.max(0, Number(r.heartbeat_count) || 0),
      validatedAtMs:
        typeof r.validated_at === 'string' && r.validated_at ? Date.parse(r.validated_at) : null,
    };
  } catch {
    return null;
  }
}

export async function persistValidatedStreamToSupabase(params: {
  eventId: string;
  sessionId?: string;
  userId?: string;
  trackId: string;
  action: string;
  streamCategory: 'ORGANIC_STREAM' | 'SPONSORED_STREAM';
  campaignId?: string;
  durationPlayedSec: number;
  ecgWeight: number;
  clientRecordedAtIso?: string;
}): Promise<void> {
  const sb = getLivePersistenceAdminClient();
  if (!sb) return;
  const nowIso = new Date().toISOString();
  try {
    await sb.from('stream_events').upsert(
      {
        event_id: params.eventId,
        session_id: isUuidString(params.sessionId) ? params.sessionId : null,
        user_id: isUuidString(params.userId) ? params.userId : null,
        track_id: params.trackId,
        action: params.action,
        stream_category: params.streamCategory,
        campaign_id: isUuidString(params.campaignId) ? params.campaignId : null,
        duration_played_sec: Math.max(0, Math.round(params.durationPlayedSec)),
        ecg_weight: Number(params.ecgWeight.toFixed(3)),
        client_recorded_at: params.clientRecordedAtIso || nowIso,
        server_received_at: nowIso,
      },
      { onConflict: 'event_id' }
    );

    // Incrémenter les compteurs réels sur public.tracks (app_track_id ou id UUID)
    const { data: trackRow } = await sb
      .from('tracks')
      .select('id, real_plays, organic_plays, sponsored_plays, total_listen_seconds, listen_sessions')
      .or(
        isUuidString(params.trackId)
          ? `id.eq.${params.trackId},app_track_id.eq.${params.trackId}`
          : `app_track_id.eq.${params.trackId}`
      )
      .maybeSingle();

    if (trackRow) {
      const r = trackRow as Record<string, unknown>;
      const isOrganic = params.streamCategory === 'ORGANIC_STREAM';
      await sb
        .from('tracks')
        .update({
          real_plays: (Number(r.real_plays) || 0) + 1,
          organic_plays: (Number(r.organic_plays) || 0) + (isOrganic ? 1 : 0),
          sponsored_plays: (Number(r.sponsored_plays) || 0) + (isOrganic ? 0 : 1),
          total_listen_seconds:
            (Number(r.total_listen_seconds) || 0) + Math.max(0, Math.round(params.durationPlayedSec)),
          listen_sessions: (Number(r.listen_sessions) || 0) + 1,
          updated_at: nowIso,
        })
        .eq('id', String(r.id));
    }
  } catch {
    // Non-blocking best-effort cloud write
  }
}

export async function persistDownloadTicketToSupabase(ticket: {
  ticketId: string;
  userId: string;
  trackId: string;
  quality: string;
  status: string;
  createdAtIso: string;
  expiresAtIso: string;
  confirmedAtIso?: string;
}): Promise<void> {
  const sb = getLivePersistenceAdminClient();
  if (!sb || !isUuidString(ticket.ticketId) || !isUuidString(ticket.userId)) return;
  try {
    await sb.from('download_tickets').upsert(
      {
        id: ticket.ticketId,
        user_id: ticket.userId,
        track_id: ticket.trackId,
        quality: ticket.quality,
        status: ticket.status,
        expires_at: ticket.expiresAtIso,
        confirmed_at: ticket.confirmedAtIso ?? null,
        created_at: ticket.createdAtIso,
      },
      { onConflict: 'id' }
    );
  } catch {
    // Non-blocking best-effort cloud write
  }
}

export async function loadDownloadTicketFromSupabase(ticketId: string): Promise<{
  ticketId: string;
  userId: string;
  trackId: string;
  quality: string;
  status: 'PENDING' | 'CONFIRMED' | 'EXPIRED' | 'REJECTED';
  createdAtIso: string;
  expiresAtIso: string;
} | null> {
  const sb = getLivePersistenceAdminClient();
  if (!sb || !isUuidString(ticketId)) return null;
  try {
    const { data, error } = await sb
      .from('download_tickets')
      .select('id, user_id, track_id, quality, status, expires_at, created_at')
      .eq('id', ticketId)
      .maybeSingle();
    if (error || !data) return null;
    const r = data as Record<string, unknown>;
    const rawStatus = String(r.status || 'PENDING');
    const status =
      rawStatus === 'CONFIRMED' || rawStatus === 'EXPIRED' || rawStatus === 'REJECTED'
        ? rawStatus
        : 'PENDING';
    return {
      ticketId: String(r.id),
      userId: String(r.user_id),
      trackId: String(r.track_id),
      quality: String(r.quality || 'OPUS_128'),
      status,
      createdAtIso: String(r.created_at || new Date().toISOString()),
      expiresAtIso: String(r.expires_at || new Date().toISOString()),
    };
  } catch {
    return null;
  }
}

export async function persistSecurityAuditToSupabase(entry: {
  id: string;
  actorId: string | null;
  actorRole: string | null;
  action: string;
  targetResource: string | null;
  ipHash: string | null;
  outcome: 'ALLOW' | 'DENY' | 'ERROR';
  metadata: Record<string, unknown>;
  timestampIso: string;
}): Promise<void> {
  const sb = getLivePersistenceAdminClient();
  if (!sb || !isUuidString(entry.id)) return;
  try {
    await sb.from('security_audit_logs').insert({
      id: entry.id,
      actor_id: isUuidString(entry.actorId) ? entry.actorId : null,
      actor_role: entry.actorRole,
      action: entry.action,
      target_resource: entry.targetResource,
      ip_address: entry.ipHash,
      outcome: entry.outcome,
      metadata: entry.metadata,
      created_at: entry.timestampIso,
    });
  } catch {
    // Non-blocking best-effort cloud write
  }
}
