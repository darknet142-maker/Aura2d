/**
 * Couche d'état distribué Serverless-Native (Upstash Redis REST + PostgreSQL fallback).
 * Résout le défaut critique des Maps en RAM sur Vercel Serverless :
 * - Rate-limiting distribué (INCR + EXPIRE atomique via pipeline Upstash REST)
 * - Bannissements IP partagés entre toutes les lambdas (Redis + public.security_ip_bans)
 * - Révocations de sessions utilisateurs partagées (Redis + public.security_token_revocations)
 * - Zéro connexion TCP persistante (compatible Edge / Vercel Functions à 100k+ req/min)
 */
import crypto from 'node:crypto';
import { getServerSupabaseAdmin } from '../../src/services/cloud/serverSupabaseBridge.js';

export interface DistributedRateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAfterSec: number;
  backend: 'upstash-redis' | 'memory-fallback';
}

export interface DistributedInfraStatus {
  redisConfigured: boolean;
  supabaseAdminConfigured: boolean;
  sentryConfigured: boolean;
  r2StorageConfigured: boolean;
  paymentsLiveConfigured: boolean;
}

const memoryBuckets = new Map<string, { count: number; resetAtMs: number }>();
const microCacheIpBan = new Map<string, { bannedUntilMs: number; checkedAtMs: number }>();
const microCacheRevocation = new Map<string, { revokedBeforeSec: number; checkedAtMs: number }>();
const MICRO_CACHE_TTL_MS = 15_000;
const MAX_LOCAL_BUCKETS = 20_000;

function isTestEnv(): boolean {
  return process.env.VITEST === 'true' || process.env.NODE_ENV === 'test';
}

function getUpstashConfig(): { url: string; token: string } | null {
  if (isTestEnv()) return null;
  const url = (process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (!url || !token) return null;
  return { url, token };
}

export function hashIpForStorage(rawIp: string): string {
  return crypto
    .createHash('sha256')
    .update(`drop-ip-v1:${rawIp.trim()}`)
    .digest('hex')
    .slice(0, 32);
}

export function getDistributedInfraStatus(): DistributedInfraStatus {
  return {
    redisConfigured: Boolean(
      (process.env.UPSTASH_REDIS_REST_URL || '').trim() &&
        (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim()
    ),
    supabaseAdminConfigured: Boolean(getServerSupabaseAdmin()),
    sentryConfigured: Boolean((process.env.SENTRY_DSN || '').trim()),
    r2StorageConfigured: Boolean(
      (process.env.R2_BUCKET_NAME || '').trim() &&
        (process.env.R2_ACCESS_KEY_ID || '').trim()
    ),
    paymentsLiveConfigured: Boolean(
      (process.env.SINGPAY_CLIENT_ID || '').trim() ||
        (process.env.STRIPE_SECRET_KEY || '').trim()
    ),
  };
}

async function runUpstashPipeline(
  commands: Array<Array<string | number>>
): Promise<Array<{ result?: unknown; error?: string }> | null> {
  const cfg = getUpstashConfig();
  if (!cfg) return null;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1800);
    const res = await fetch(`${cfg.url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(commands),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const json = (await res.json()) as unknown;
    return Array.isArray(json) ? (json as Array<{ result?: unknown; error?: string }>) : null;
  } catch {
    return null;
  }
}

/**
 * Rate-limiter distribué (fenêtre fixe atomique Redis `INCR` + `EXPIRE`).
 * Repli borné en mémoire locale si Upstash n'est pas encore configuré ou en test.
 */
export async function checkDistributedRateLimit(params: {
  namespace: string;
  key: string;
  windowSec: number;
  maxRequests: number;
  localInstanceScope?: string;
}): Promise<DistributedRateLimitResult> {
  const safeWindowSec = Math.max(1, Math.floor(params.windowSec));
  const safeMax = Math.max(1, Math.floor(params.maxRequests));
  const bucketSlot = Math.floor(Date.now() / (safeWindowSec * 1000));
  const fullKey = `drop:rl:${params.namespace}:${params.key}:${bucketSlot}`;
  const localMemoryKey = params.localInstanceScope
    ? `${params.localInstanceScope}:${fullKey}`
    : fullKey;

  const redisRes = await runUpstashPipeline([
    ['INCR', fullKey],
    ['EXPIRE', fullKey, safeWindowSec + 2],
  ]);

  if (redisRes && typeof redisRes[0]?.result === 'number') {
    const count = redisRes[0].result;
    const remaining = Math.max(0, safeMax - count);
    const resetAfterSec = Math.max(
      1,
      (bucketSlot + 1) * safeWindowSec - Math.floor(Date.now() / 1000)
    );
    return {
      allowed: count <= safeMax,
      remaining,
      resetAfterSec,
      backend: 'upstash-redis',
    };
  }

  // Repli local borné (dev/test ou avant provisioning Upstash)
  const nowMs = Date.now();
  if (memoryBuckets.size > MAX_LOCAL_BUCKETS) {
    for (const [k, v] of memoryBuckets.entries()) {
      if (v.resetAtMs <= nowMs) memoryBuckets.delete(k);
      if (memoryBuckets.size <= MAX_LOCAL_BUCKETS * 0.75) break;
    }
  }

  const prev = memoryBuckets.get(localMemoryKey);
  if (!prev || prev.resetAtMs <= nowMs) {
    const resetAtMs = nowMs + safeWindowSec * 1000;
    memoryBuckets.set(localMemoryKey, { count: 1, resetAtMs });
    return {
      allowed: true,
      remaining: Math.max(0, safeMax - 1),
      resetAfterSec: safeWindowSec,
      backend: 'memory-fallback',
    };
  }

  prev.count += 1;
  return {
    allowed: prev.count <= safeMax,
    remaining: Math.max(0, safeMax - prev.count),
    resetAfterSec: Math.max(1, Math.ceil((prev.resetAtMs - nowMs) / 1000)),
    backend: 'memory-fallback',
  };
}

/**
 * Persiste un bannissement IP à travers toutes les instances (Redis + Postgres `security_ip_bans`).
 */
export async function persistDistributedIpBan(
  rawIp: string,
  durationMs: number,
  reason = 'ABUSE'
): Promise<void> {
  if (!rawIp) return;
  const ipHash = hashIpForStorage(rawIp);
  const bannedUntilMs = Date.now() + durationMs;
  microCacheIpBan.set(ipHash, { bannedUntilMs, checkedAtMs: Date.now() });

  const ttlSec = Math.max(60, Math.ceil(durationMs / 1000));
  const tasks: Promise<unknown>[] = [];

  if (getUpstashConfig()) {
    tasks.push(runUpstashPipeline([['SET', `drop:ban:ip:${ipHash}`, String(bannedUntilMs), 'EX', ttlSec]]));
  }

  const sb = isTestEnv() ? null : getServerSupabaseAdmin();
  if (sb) {
    tasks.push(
      Promise.resolve(
        sb.from('security_ip_bans').upsert(
          {
            ip_hash: ipHash,
            banned_until: new Date(bannedUntilMs).toISOString(),
            reason: reason.slice(0, 64),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'ip_hash' }
        )
      ).catch(() => {})
    );
  }

  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }
}

export async function checkDistributedIpBanned(rawIp: string | undefined): Promise<boolean> {
  if (!rawIp) return false;
  const ipHash = hashIpForStorage(rawIp);
  const nowMs = Date.now();
  const cached = microCacheIpBan.get(ipHash);
  if (cached && nowMs - cached.checkedAtMs < MICRO_CACHE_TTL_MS) {
    return cached.bannedUntilMs > nowMs;
  }

  const redisRes = await runUpstashPipeline([['GET', `drop:ban:ip:${ipHash}`]]);
  if (redisRes) {
    const val = Number(redisRes[0]?.result || 0);
    microCacheIpBan.set(ipHash, { bannedUntilMs: Number.isFinite(val) ? val : 0, checkedAtMs: nowMs });
    return Number.isFinite(val) && val > nowMs;
  }

  const sb = isTestEnv() ? null : getServerSupabaseAdmin();
  if (sb) {
    try {
      const { data } = await sb
        .from('security_ip_bans')
        .select('banned_until')
        .eq('ip_hash', ipHash)
        .maybeSingle();
      const untilMs = data?.banned_until ? Date.parse(String(data.banned_until)) : 0;
      microCacheIpBan.set(ipHash, { bannedUntilMs: Number.isFinite(untilMs) ? untilMs : 0, checkedAtMs: nowMs });
      return Number.isFinite(untilMs) && untilMs > nowMs;
    } catch {
      return false;
    }
  }

  return false;
}

/**
 * Persiste une révocation de session utilisateur inter-lambdas (Redis + Postgres `security_token_revocations`).
 */
export async function persistDistributedUserRevocation(
  userId: string,
  revokedBeforeSec: number,
  reason = 'REVOKED'
): Promise<void> {
  if (!userId) return;
  microCacheRevocation.set(userId, { revokedBeforeSec, checkedAtMs: Date.now() });

  const tasks: Promise<unknown>[] = [];
  if (getUpstashConfig()) {
    tasks.push(
      runUpstashPipeline([['SET', `drop:rev:usr:${userId}`, String(revokedBeforeSec), 'EX', 86400 * 7]])
    );
  }

  const sb = isTestEnv() ? null : getServerSupabaseAdmin();
  if (sb) {
    tasks.push(
      Promise.resolve(
        sb.from('security_token_revocations').upsert(
          {
            user_id: userId,
            revoked_before_sec: revokedBeforeSec,
            reason: reason.slice(0, 64),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        )
      ).catch(() => {})
    );
  }

  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }
}

export async function getDistributedUserRevokedBeforeSec(userId: string): Promise<number> {
  if (!userId) return 0;
  const nowMs = Date.now();
  const cached = microCacheRevocation.get(userId);
  if (cached && nowMs - cached.checkedAtMs < MICRO_CACHE_TTL_MS) {
    return cached.revokedBeforeSec;
  }

  const redisRes = await runUpstashPipeline([['GET', `drop:rev:usr:${userId}`]]);
  if (redisRes) {
    const sec = Number(redisRes[0]?.result || 0);
    const safeSec = Number.isFinite(sec) ? sec : 0;
    microCacheRevocation.set(userId, { revokedBeforeSec: safeSec, checkedAtMs: nowMs });
    return safeSec;
  }

  const sb = isTestEnv() ? null : getServerSupabaseAdmin();
  if (sb) {
    try {
      const { data } = await sb
        .from('security_token_revocations')
        .select('revoked_before_sec')
        .eq('user_id', userId)
        .maybeSingle();
      const sec = Number(data?.revoked_before_sec || 0);
      const safeSec = Number.isFinite(sec) ? sec : 0;
      microCacheRevocation.set(userId, { revokedBeforeSec: safeSec, checkedAtMs: nowMs });
      return safeSec;
    } catch {
      return 0;
    }
  }

  return 0;
}

export function resetDistributedStateForTests(): void {
  memoryBuckets.clear();
  microCacheIpBan.clear();
  microCacheRevocation.clear();
}

/**
 * Verrou distribué atomique inter-lambdas via Upstash Redis (`SET key token NX PX ttlMs`
 * + libération atomique `EVAL` vérifiant le propriétaire du jeton).
 * Retourne `null` lorsque Upstash n'est pas configuré afin que le mutex local prenne le relais.
 */
export async function tryAcquireDistributedRedisLock(
  lockKey: string,
  ttlMs = 8000,
  maxWaitMs = 2500
): Promise<(() => Promise<void>) | null> {
  if (!getUpstashConfig()) return null;
  const redisKey = `drop:lock:${lockKey}`;
  const ownerToken = crypto.randomUUID();
  const safeTtlMs = Math.max(500, Math.floor(ttlMs));
  const deadlineMs = Date.now() + Math.max(100, maxWaitMs);

  while (Date.now() < deadlineMs) {
    const res = await runUpstashPipeline([
      ['SET', redisKey, ownerToken, 'NX', 'PX', safeTtlMs],
    ]);
    if (!res) {
      // Upstash momentanément injoignable : repli immédiat sur verrou local + RPC SQL ACID
      return null;
    }
    if (res[0]?.result === 'OK') {
      return async () => {
        await runUpstashPipeline([
          [
            'EVAL',
            "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
            1,
            redisKey,
            ownerToken,
          ],
        ]);
      };
    }
    await new Promise<void>((r) => setTimeout(r, 35));
  }

  throw new Error(`Délai d’acquisition du verrou distribué dépassé (${lockKey}).`);
}
