import crypto from 'node:crypto';
import { getServerEnv } from '../config/env.js';
import { getServerSupabaseAdmin } from '../../src/services/cloud/serverSupabaseBridge.js';
import { recordSecurityAudit } from '../security/auditLog.js';
import {
  SUPER_ADMIN_GOD_EMAIL,
  banIpAddress,
  revokeUserSessionsNow,
  suspendUserAccount,
  type AuthenticatedUser,
} from '../middleware/auth.js';

export const SUPER_ADMIN_KEY_LENGTH = 32;
export const SUPER_ADMIN_SHARD_COUNT = 4;
export const SUPER_ADMIN_SHARD_LENGTH = 8;
export const MAX_KEY_ATTEMPTS_PER_STAGE = 3;

/**
 * Escalade stricte des blocages après 3 tentatives ratées :
 * Palier 1 : 1 heure
 * Palier 2 : 6 heures
 * Palier 3 : 24 heures
 * Palier 4 : 1 semaine (7 jours)
 * Palier 5+ : 1 mois (30 jours)
 */
export const LOCKOUT_DURATIONS_MS = [
  1 * 3_600_000,
  6 * 3_600_000,
  24 * 3_600_000,
  7 * 86_400_000,
  30 * 86_400_000,
] as const;

export const LOCKOUT_STAGE_LABELS = [
  '1 heure',
  '6 heures',
  '24 heures',
  '1 semaine',
  '1 mois',
] as const;

const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export interface GuardianShardRecord {
  slotIndex: number; // 1..4
  guardianEmail: string;
  guardianUserId: string | null;
  guardianLabel: string | null;
  orderPosition: number; // 1..4 (ordre secret permuté à chaque rotation)
  shardValue: string; // 8 caractères
  keyVersion: number;
  deliveredAtIso: string;
}

export interface SuperAdminIncidentRecord {
  id: string;
  attackerUserId: string | null;
  attackerEmail: string | null;
  attackerIp: string | null;
  userAgent: string | null;
  trapCode: string;
  routePath: string;
  autoBanned: boolean;
  details: Record<string, unknown>;
  createdAtIso: string;
}

interface LocalVaultState {
  keyHash: string | null;
  keyVersion: number;
  shardOrder: number[];
  totpSecret: string | null;
  totpEnabled: boolean;
  failedAttempts: number;
  lockoutStage: number;
  lockedUntilMs: number | null;
  lastRotatedAtIso: string | null;
}

interface ActiveTwoFactorChallenge {
  challengeId: string;
  targetEmail: string;
  code: string;
  expiresAtMs: number;
  consumed: boolean;
}

const localVault: LocalVaultState = {
  keyHash: null,
  keyVersion: 0,
  shardOrder: [1, 2, 3, 4],
  totpSecret: null,
  totpEnabled: false,
  failedAttempts: 0,
  lockoutStage: 0,
  lockedUntilMs: null,
  lastRotatedAtIso: null,
};

const localShards = new Map<number, GuardianShardRecord>();
const localIncidents: SuperAdminIncidentRecord[] = [];
const activeChallenges = new Map<string, ActiveTwoFactorChallenge>();
const promotedAdminsMemory = new Set<string>();

export function resetSuperAdminVaultForTests(): void {
  localVault.keyHash = null;
  localVault.keyVersion = 0;
  localVault.shardOrder = [1, 2, 3, 4];
  localVault.totpSecret = null;
  localVault.totpEnabled = false;
  localVault.failedAttempts = 0;
  localVault.lockoutStage = 0;
  localVault.lockedUntilMs = null;
  localVault.lastRotatedAtIso = null;
  localShards.clear();
  localIncidents.length = 0;
  activeChallenges.clear();
  promotedAdminsMemory.clear();
}

export function normalizeMasterKey32(raw: string): string {
  return raw.replace(/[\s-]+/g, '').toUpperCase();
}

function hashMasterKey32(normalizedKey32: string): string {
  const env = getServerEnv();
  return crypto
    .createHmac('sha256', env.hmacPlaybackSecret)
    .update(`DROP_GOD_KEY_V1:${normalizedKey32}`)
    .digest('hex');
}

function generateCryptoKey32(): string {
  const bytes = crypto.randomBytes(SUPER_ADMIN_KEY_LENGTH);
  let out = '';
  for (let i = 0; i < SUPER_ADMIN_KEY_LENGTH; i++) {
    out += KEY_ALPHABET[bytes[i] % KEY_ALPHABET.length];
  }
  return out;
}

function generateRandomPermutation4(): number[] {
  const arr = [1, 2, 3, 4];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

// ============================================================================
// RFC 6238 TOTP (Google Authenticator / Authy) — Node Crypto natif
// ============================================================================

export function generateBase32TotpSecret(numBytes = 20): string {
  const bytes = crypto.randomBytes(numBytes);
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(base32: string): Buffer {
  const clean = base32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function computeTotpCode(
  base32Secret: string,
  stepOffset = 0,
  nowMs = Date.now()
): string {
  const key = decodeBase32(base32Secret);
  const counter = Math.floor(nowMs / 1000 / 30) + stepOffset;
  const msg = Buffer.alloc(8);
  msg.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  msg.writeUInt32BE(counter >>> 0, 4);

  const hmac = crypto.createHmac('sha1', key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binCode =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binCode % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(base32Secret: string, inputCode: string, nowMs = Date.now()): boolean {
  const clean = inputCode.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return false;
  for (const offset of [-1, 0, 1]) {
    const expected = computeTotpCode(base32Secret, offset, nowMs);
    if (
      crypto.timingSafeEqual(Buffer.from(clean, 'utf8'), Buffer.from(expected, 'utf8'))
    ) {
      return true;
    }
  }
  return false;
}

export function buildTotpOtpAuthUri(email: string, secret: string): string {
  const issuer = encodeURIComponent('DROP SuperAdmin God');
  const label = encodeURIComponent(`DROP SuperAdmin God:${email}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}

// ============================================================================
// PERSISTANCE SUPABASE <-> CACHE MÉMOIRE
// ============================================================================

async function hydrateVaultFromDb(): Promise<LocalVaultState> {
  const sb = getServerSupabaseAdmin();
  if (!sb) return localVault;

  try {
    const { data } = await sb
      .from('super_admin_vault_state')
      .select(
        'key_hash, key_version, shard_order, totp_secret, totp_enabled, failed_attempts, lockout_stage, locked_until, last_rotated_at'
      )
      .eq('id', 'primary')
      .maybeSingle();

    if (data) {
      localVault.keyHash = typeof data.key_hash === 'string' ? data.key_hash : localVault.keyHash;
      localVault.keyVersion =
        typeof data.key_version === 'number' ? data.key_version : localVault.keyVersion;
      if (Array.isArray(data.shard_order) && data.shard_order.length === 4) {
        localVault.shardOrder = data.shard_order as number[];
      }
      localVault.totpSecret =
        typeof data.totp_secret === 'string' ? data.totp_secret : localVault.totpSecret;
      localVault.totpEnabled = Boolean(data.totp_enabled);
      localVault.failedAttempts =
        typeof data.failed_attempts === 'number' ? data.failed_attempts : localVault.failedAttempts;
      localVault.lockoutStage =
        typeof data.lockout_stage === 'number' ? data.lockout_stage : localVault.lockoutStage;
      localVault.lockedUntilMs =
        typeof data.locked_until === 'string' ? Date.parse(data.locked_until) : null;
      localVault.lastRotatedAtIso =
        typeof data.last_rotated_at === 'string' ? data.last_rotated_at : localVault.lastRotatedAtIso;
    }
  } catch {
    // Fallback localVault
  }
  return localVault;
}

async function persistVaultToDb(): Promise<void> {
  const sb = getServerSupabaseAdmin();
  if (!sb) return;
  try {
    await sb.from('super_admin_vault_state').upsert(
      {
        id: 'primary',
        god_email: SUPER_ADMIN_GOD_EMAIL,
        key_hash: localVault.keyHash,
        key_version: localVault.keyVersion,
        shard_order: localVault.shardOrder,
        totp_secret: localVault.totpSecret,
        totp_enabled: localVault.totpEnabled,
        failed_attempts: localVault.failedAttempts,
        lockout_stage: localVault.lockoutStage,
        locked_until: localVault.lockedUntilMs
          ? new Date(localVault.lockedUntilMs).toISOString()
          : null,
        last_rotated_at: localVault.lastRotatedAtIso,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
  } catch {
    // Non-blocking fallback
  }
}

// ============================================================================
// PIÈGES ANTI-DÉTOURNEMENT (HONEYPOT & AUTO-BAN IMMÉDIAT)
// ============================================================================

export async function triggerGodTrapAndAutoBan(params: {
  attackerUser?: AuthenticatedUser | null;
  ip?: string;
  userAgent?: string;
  trapCode: string;
  routePath: string;
  details?: Record<string, unknown>;
}): Promise<SuperAdminIncidentRecord> {
  const nowIso = new Date().toISOString();
  const attackerId = params.attackerUser?.id ?? null;
  const attackerEmail = params.attackerUser?.email?.trim().toLowerCase() ?? null;
  const isActuallyGod =
    attackerEmail === SUPER_ADMIN_GOD_EMAIL && params.attackerUser?.isSuperAdminGod === true;

  let autoBanned = false;

  // Ne jamais auto-bannir le compte Super Admin God lui-même
  if (!isActuallyGod) {
    if (attackerId) {
      suspendUserAccount(attackerId);
      revokeUserSessionsNow(attackerId);
      autoBanned = true;

      const sb = getServerSupabaseAdmin();
      if (sb) {
        try {
          await sb
            .from('user_profiles')
            .update({ account_status: 'SUSPENDED', updated_at: nowIso })
            .eq('id', attackerId)
            .neq('is_super_admin_god', true);
        } catch {
          // Best-effort DB ban
        }
      }
    }
    if (params.ip) {
      banIpAddress(params.ip, 24 * 3_600_000);
      autoBanned = true;
    }
  }

  const incident: SuperAdminIncidentRecord = {
    id: crypto.randomUUID(),
    attackerUserId: attackerId,
    attackerEmail,
    attackerIp: params.ip ?? null,
    userAgent: params.userAgent ?? null,
    trapCode: params.trapCode,
    routePath: params.routePath,
    autoBanned,
    details: params.details ?? {},
    createdAtIso: nowIso,
  };

  localIncidents.unshift(incident);
  if (localIncidents.length > 100) {
    localIncidents.pop();
  }

  recordSecurityAudit({
    action: `SUPER_ADMIN_TRAP:${params.trapCode}`,
    actorId: attackerId ?? undefined,
    targetResource: params.routePath,
    ip: params.ip,
    outcome: 'DENY',
    metadata: {
      attackerEmail,
      autoBanned,
      ...(params.details ?? {}),
    },
  });

  const sb = getServerSupabaseAdmin();
  if (sb) {
    try {
      await sb.from('super_admin_security_incidents').insert({
        id: incident.id,
        attacker_user_id: attackerId,
        attacker_email: attackerEmail,
        attacker_ip: incident.attackerIp,
        user_agent: incident.userAgent,
        trap_code: incident.trapCode,
        route_path: incident.routePath,
        auto_banned: incident.autoBanned,
        details: incident.details,
        created_at: nowIso,
      });
    } catch {
      // Non-blocking audit insert
    }
  }

  return incident;
}

// ============================================================================
// CONFIGURATION DES 4 SOUS-COMPTES GARDIENS & ROTATION CLÉ 32 CARACTÈRES
// ============================================================================

export async function configureGuardiansAndRotateKey(params: {
  guardians: { email: string; label?: string }[];
}): Promise<
  | {
      ok: true;
      keyVersion: number;
      rotatedAtIso: string;
      guardiansConfigured: number;
      deliveryStatus: 'DISTRIBUTED_TO_4_GUARDIANS';
    }
  | { ok: false; code: string; message: string }
> {
  if (!Array.isArray(params.guardians) || params.guardians.length !== SUPER_ADMIN_SHARD_COUNT) {
    return {
      ok: false,
      code: 'FOUR_GUARDIANS_REQUIRED',
      message: 'Exactement 4 sous-comptes gardiens distincts sont requis pour fragmenter la clé de 32 caractères.',
    };
  }

  const normalizedGuardians = params.guardians.map((g) => ({
    email: g.email.trim().toLowerCase(),
    label: g.label?.trim().slice(0, 48) || null,
  }));

  const uniqueEmails = new Set(normalizedGuardians.map((g) => g.email));
  if (uniqueEmails.size !== SUPER_ADMIN_SHARD_COUNT) {
    return {
      ok: false,
      code: 'DUPLICATE_GUARDIAN_EMAILS',
      message: 'Les 4 sous-comptes gardiens doivent avoir des adresses email strictement différentes.',
    };
  }

  if (uniqueEmails.has(SUPER_ADMIN_GOD_EMAIL)) {
    return {
      ok: false,
      code: 'GOD_CANNOT_BE_GUARDIAN',
      message:
        'Le compte Super Admin God ne peut pas détenir lui-même un fragment : choisissez 4 sous-comptes séparés.',
    };
  }

  await hydrateVaultFromDb();

  // Génération de la clé 32 caractères + permutation secrète de l'ordre [1..4]
  const masterKey32 = generateCryptoKey32();
  const orderPermutation = generateRandomPermutation4();
  const nextVersion = localVault.keyVersion + 1;
  const nowIso = new Date().toISOString();

  localVault.keyHash = hashMasterKey32(masterKey32);
  localVault.keyVersion = nextVersion;
  localVault.shardOrder = orderPermutation;
  localVault.lastRotatedAtIso = nowIso;

  const sb = getServerSupabaseAdmin();
  const emailToUserId = new Map<string, string>();
  if (sb) {
    try {
      const { data: profiles } = await sb
        .from('user_profiles')
        .select('id, email')
        .in('email', Array.from(uniqueEmails));
      if (Array.isArray(profiles)) {
        for (const row of profiles) {
          if (row.id && row.email) {
            emailToUserId.set(String(row.email).trim().toLowerCase(), String(row.id));
          }
        }
      }
    } catch {
      // Fallback without pre-resolved user IDs
    }
  }

  localShards.clear();
  const dbRows: {
    slot_index: number;
    guardian_user_id: string | null;
    guardian_email: string;
    guardian_label: string | null;
    order_position: number;
    shard_value: string;
    key_version: number;
    delivered_at: string;
    updated_at: string;
  }[] = [];

  for (let i = 0; i < SUPER_ADMIN_SHARD_COUNT; i++) {
    const slotIndex = i + 1;
    const orderPosition = orderPermutation[i]; // 1..4
    const sliceStart = (orderPosition - 1) * SUPER_ADMIN_SHARD_LENGTH;
    const shardValue = masterKey32.slice(sliceStart, sliceStart + SUPER_ADMIN_SHARD_LENGTH);
    const guardian = normalizedGuardians[i];
    const guardianUserId = emailToUserId.get(guardian.email) ?? null;

    localShards.set(slotIndex, {
      slotIndex,
      guardianEmail: guardian.email,
      guardianUserId,
      guardianLabel: guardian.label,
      orderPosition,
      shardValue,
      keyVersion: nextVersion,
      deliveredAtIso: nowIso,
    });

    dbRows.push({
      slot_index: slotIndex,
      guardian_user_id: guardianUserId,
      guardian_email: guardian.email,
      guardian_label: guardian.label,
      order_position: orderPosition,
      shard_value: shardValue,
      key_version: nextVersion,
      delivered_at: nowIso,
      updated_at: nowIso,
    });
  }

  await persistVaultToDb();
  if (sb) {
    try {
      await sb.from('super_admin_key_shards').upsert(dbRows, { onConflict: 'slot_index' });
    } catch {
      // Fallback localShards
    }
  }

  // IMPORTANT : la clé assemblée et les fragments ne sont JAMAIS retournés au Super Admin God ici.
  return {
    ok: true,
    keyVersion: nextVersion,
    rotatedAtIso: nowIso,
    guardiansConfigured: SUPER_ADMIN_SHARD_COUNT,
    deliveryStatus: 'DISTRIBUTED_TO_4_GUARDIANS',
  };
}

/**
 * Un sous-compte gardien connecté récupère UNIQUEMENT son propre fragment (8 chars) et sa position.
 * Il ne voit jamais les autres gardiens ni les autres fragments.
 */
export async function getMyGuardianShard(user: {
  id: string;
  email: string;
}): Promise<
  | {
      isGuardian: true;
      orderPosition: number;
      totalShards: number;
      shardValue: string;
      keyVersion: number;
      deliveredAtIso: string;
    }
  | { isGuardian: false }
> {
  const normalizedEmail = user.email.trim().toLowerCase();

  const sb = getServerSupabaseAdmin();
  if (sb) {
    try {
      const { data } = await sb
        .from('super_admin_key_shards')
        .select('order_position, shard_value, key_version, delivered_at, guardian_user_id')
        .or(`guardian_user_id.eq.${user.id},guardian_email.ilike.${normalizedEmail}`)
        .maybeSingle();

      if (data && typeof data.shard_value === 'string') {
        if (!data.guardian_user_id && user.id) {
          await sb
            .from('super_admin_key_shards')
            .update({ guardian_user_id: user.id })
            .ilike('guardian_email', normalizedEmail);
        }
        return {
          isGuardian: true,
          orderPosition: Number(data.order_position),
          totalShards: SUPER_ADMIN_SHARD_COUNT,
          shardValue: data.shard_value,
          keyVersion: Number(data.key_version),
          deliveredAtIso: String(data.delivered_at),
        };
      }
    } catch {
      // Fallback localShards
    }
  }

  for (const shard of localShards.values()) {
    if (
      shard.guardianEmail === normalizedEmail ||
      (shard.guardianUserId && shard.guardianUserId === user.id)
    ) {
      return {
        isGuardian: true,
        orderPosition: shard.orderPosition,
        totalShards: SUPER_ADMIN_SHARD_COUNT,
        shardValue: shard.shardValue,
        keyVersion: shard.keyVersion,
        deliveredAtIso: shard.deliveredAtIso,
      };
    }
  }

  return { isGuardian: false };
}

// ============================================================================
// 2FA TOTP & DÉFI DE PROMOTION ADMIN + VERROUILLAGE PROGRESSIF (1h -> 1 mois)
// ============================================================================

export async function enrollTotpForGod(): Promise<{
  secret: string;
  otpAuthUri: string;
  alreadyEnabled: boolean;
}> {
  await hydrateVaultFromDb();
  const secret = localVault.totpSecret || generateBase32TotpSecret();
  localVault.totpSecret = secret;
  await persistVaultToDb();
  return {
    secret,
    otpAuthUri: buildTotpOtpAuthUri(SUPER_ADMIN_GOD_EMAIL, secret),
    alreadyEnabled: localVault.totpEnabled,
  };
}

export async function confirmTotpForGod(code: string): Promise<{ ok: boolean; message: string }> {
  await hydrateVaultFromDb();
  if (!localVault.totpSecret) {
    return { ok: false, message: 'Initialisez d’abord la clé TOTP.' };
  }
  if (!verifyTotpCode(localVault.totpSecret, code)) {
    return { ok: false, message: 'Code 2FA TOTP à 6 chiffres invalide.' };
  }
  localVault.totpEnabled = true;
  await persistVaultToDb();
  return { ok: true, message: 'Double authentification TOTP activée sur le compte Super Admin God.' };
}

export async function createAdminPromotionChallenge(targetEmail: string): Promise<
  | {
      ok: true;
      challengeId: string;
      expiresAtIso: string;
      requiresTotp: boolean;
      ephemeral2faCode?: string;
    }
  | {
      ok: false;
      status: number;
      code: string;
      message: string;
      lockedUntilIso?: string;
      lockoutStage?: number;
      remainingSeconds?: number;
    }
> {
  await hydrateVaultFromDb();
  const nowMs = Date.now();
  if (localVault.lockedUntilMs && nowMs < localVault.lockedUntilMs) {
    const remainingSeconds = Math.max(1, Math.ceil((localVault.lockedUntilMs - nowMs) / 1000));
    return {
      ok: false,
      status: 423,
      code: 'VAULT_LOCKED',
      message: `Coffre verrouillé (palier ${localVault.lockoutStage}/5). Réessayez après expiration du délai.`,
      lockedUntilIso: new Date(localVault.lockedUntilMs).toISOString(),
      lockoutStage: localVault.lockoutStage,
      remainingSeconds,
    };
  }

  if (!localVault.keyHash) {
    return {
      ok: false,
      status: 400,
      code: 'SHARDS_NOT_CONFIGURED',
      message: 'Configurez d’abord les 4 sous-comptes gardiens pour générer la clé de 32 caractères.',
    };
  }

  const normalizedTarget = targetEmail.trim().toLowerCase();
  const challengeId = crypto.randomUUID();
  const code = String(crypto.randomInt(100_000, 999_999));
  const expiresAtMs = nowMs + 5 * 60_000;

  activeChallenges.set(challengeId, {
    challengeId,
    targetEmail: normalizedTarget,
    code,
    expiresAtMs,
    consumed: false,
  });

  return {
    ok: true,
    challengeId,
    expiresAtIso: new Date(expiresAtMs).toISOString(),
    requiresTotp: localVault.totpEnabled,
    // Si TOTP n'est pas encore enrôlé, émet le code de défi de session 2FA (usage unique 5 min)
    ephemeral2faCode: localVault.totpEnabled ? undefined : code,
  };
}

export async function verifyAndPromoteNewAdmin(params: {
  targetEmail: string;
  challengeId?: string;
  twoFactorCode: string;
  masterKey32: string;
  nowMs?: number;
}): Promise<
  | {
      ok: true;
      promotedEmail: string;
      promotedUserId: string | null;
      message: string;
    }
  | {
      ok: false;
      status: number;
      code: string;
      message: string;
      attemptsRemaining?: number;
      lockoutStage?: number;
      lockoutLabel?: string;
      lockedUntilIso?: string;
      remainingSeconds?: number;
    }
> {
  await hydrateVaultFromDb();
  const nowMs = params.nowMs ?? Date.now();

  // 1. Vérification stricte du verrouillage en cours
  if (localVault.lockedUntilMs && nowMs < localVault.lockedUntilMs) {
    const remainingSeconds = Math.max(1, Math.ceil((localVault.lockedUntilMs - nowMs) / 1000));
    const stageIdx = Math.max(0, Math.min(LOCKOUT_STAGE_LABELS.length - 1, localVault.lockoutStage - 1));
    return {
      ok: false,
      status: 423,
      code: 'VAULT_LOCKED',
      message: `Accès bloqué (${LOCKOUT_STAGE_LABELS[stageIdx]}). Impossible de réessayer avant le déverrouillage.`,
      lockoutStage: localVault.lockoutStage,
      lockoutLabel: LOCKOUT_STAGE_LABELS[stageIdx],
      lockedUntilIso: new Date(localVault.lockedUntilMs).toISOString(),
      remainingSeconds,
    };
  }

  // Si un verrouillage précédent vient d'expirer, on ouvre une nouvelle fenêtre de 3 essais (en gardant lockoutStage pour l'escalade !)
  if (localVault.lockedUntilMs && nowMs >= localVault.lockedUntilMs) {
    localVault.lockedUntilMs = null;
    localVault.failedAttempts = 0;
  }

  if (!localVault.keyHash) {
    return {
      ok: false,
      status: 400,
      code: 'SHARDS_NOT_CONFIGURED',
      message: 'Aucune clé de 32 caractères active. Configurez d’abord les 4 sous-comptes gardiens.',
    };
  }

  const normalizedTarget = params.targetEmail.trim().toLowerCase();
  const normalizedKey = normalizeMasterKey32(params.masterKey32);

  // 2. Vérification 2FA (TOTP RFC 6238 si activé, sinon défi éphémère de session)
  let twoFactorValid = false;
  if (localVault.totpEnabled && localVault.totpSecret) {
    twoFactorValid = verifyTotpCode(localVault.totpSecret, params.twoFactorCode, nowMs);
  } else if (params.challengeId) {
    const ch = activeChallenges.get(params.challengeId);
    if (
      ch &&
      !ch.consumed &&
      nowMs <= ch.expiresAtMs &&
      ch.targetEmail === normalizedTarget &&
      ch.code.length === params.twoFactorCode.trim().length &&
      crypto.timingSafeEqual(
        Buffer.from(ch.code, 'utf8'),
        Buffer.from(params.twoFactorCode.trim(), 'utf8')
      )
    ) {
      twoFactorValid = true;
    }
  }

  // 3. Vérification en temps constant de la clé 32 caractères recomposée
  let keyValid = false;
  if (normalizedKey.length === SUPER_ADMIN_KEY_LENGTH) {
    const candidateHash = hashMasterKey32(normalizedKey);
    const a = Buffer.from(candidateHash, 'hex');
    const b = Buffer.from(localVault.keyHash, 'hex');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      keyValid = true;
    }
  }

  if (!twoFactorValid || !keyValid) {
    localVault.failedAttempts += 1;

    if (localVault.failedAttempts >= MAX_KEY_ATTEMPTS_PER_STAGE) {
      localVault.lockoutStage = Math.min(LOCKOUT_DURATIONS_MS.length, localVault.lockoutStage + 1);
      const stageIdx = localVault.lockoutStage - 1;
      const durationMs = LOCKOUT_DURATIONS_MS[stageIdx];
      localVault.lockedUntilMs = nowMs + durationMs;
      localVault.failedAttempts = 0;
      await persistVaultToDb();

      recordSecurityAudit({
        action: 'SUPER_ADMIN_KEY_LOCKOUT',
        targetResource: normalizedTarget,
        outcome: 'DENY',
        metadata: {
          lockoutStage: localVault.lockoutStage,
          lockoutLabel: LOCKOUT_STAGE_LABELS[stageIdx],
          lockedUntilIso: new Date(localVault.lockedUntilMs).toISOString(),
        },
      });

      return {
        ok: false,
        status: 423,
        code: 'VAULT_LOCKED',
        message: `3 tentatives échouées : verrouillage automatique de ${LOCKOUT_STAGE_LABELS[stageIdx]}.`,
        attemptsRemaining: 0,
        lockoutStage: localVault.lockoutStage,
        lockoutLabel: LOCKOUT_STAGE_LABELS[stageIdx],
        lockedUntilIso: new Date(localVault.lockedUntilMs).toISOString(),
        remainingSeconds: Math.ceil(durationMs / 1000),
      };
    }

    await persistVaultToDb();
    const remaining = MAX_KEY_ATTEMPTS_PER_STAGE - localVault.failedAttempts;
    return {
      ok: false,
      status: 403,
      code: !twoFactorValid ? 'INVALID_2FA_CODE' : 'INVALID_MASTER_KEY_32',
      message: !twoFactorValid
        ? `Code double authentification invalide (${remaining} tentative${remaining > 1 ? 's' : ''} restante${remaining > 1 ? 's' : ''}).`
        : `Clé de 32 caractères incorrecte ou mauvais ordre des 4 fragments (${remaining} tentative${remaining > 1 ? 's' : ''} restante${remaining > 1 ? 's' : ''}).`,
      attemptsRemaining: remaining,
      lockoutStage: localVault.lockoutStage,
    };
  }

  // 4. Succès : consomme le défi, réinitialise le lockout et promeut le nouvel Admin
  if (params.challengeId) {
    const ch = activeChallenges.get(params.challengeId);
    if (ch) ch.consumed = true;
  }

  localVault.failedAttempts = 0;
  localVault.lockoutStage = 0;
  localVault.lockedUntilMs = null;
  await persistVaultToDb();

  let promotedUserId: string | null = null;
  const sb = getServerSupabaseAdmin();
  if (sb) {
    try {
      const { data: targetRow } = await sb
        .from('user_profiles')
        .select('id, email')
        .ilike('email', normalizedTarget)
        .maybeSingle();

      if (!targetRow) {
        return {
          ok: false,
          status: 404,
          code: 'TARGET_USER_NOT_FOUND',
          message: `Aucun compte DROP inscrit avec l’adresse ${normalizedTarget}.`,
        };
      }

      promotedUserId = String(targetRow.id);
      await sb
        .from('user_profiles')
        .update({ role: 'ADMIN', updated_at: new Date(nowMs).toISOString() })
        .eq('id', promotedUserId);
    } catch {
      return {
        ok: false,
        status: 500,
        code: 'PROMOTION_FAILED',
        message: 'Erreur lors de la mise à jour du rôle administrateur dans Supabase.',
      };
    }
  } else {
    promotedAdminsMemory.add(normalizedTarget);
  }

  recordSecurityAudit({
    action: 'SUPER_ADMIN_PROMOTED_ADMIN',
    targetResource: normalizedTarget,
    outcome: 'ALLOW',
    metadata: { promotedUserId, keyVersion: localVault.keyVersion },
  });

  return {
    ok: true,
    promotedEmail: normalizedTarget,
    promotedUserId,
    message: `${normalizedTarget} a été promu Administrateur après validation 2FA + clé 32 caractères.`,
  };
}

export async function getSuperAdminVaultOverview(): Promise<{
  godEmail: string;
  keyConfigured: boolean;
  keyVersion: number;
  lastRotatedAtIso: string | null;
  totpEnabled: boolean;
  failedAttempts: number;
  maxAttempts: number;
  lockoutStage: number;
  lockedUntilIso: string | null;
  lockoutScheduleLabels: readonly string[];
  guardians: {
    slotIndex: number;
    guardianEmail: string;
    guardianLabel: string | null;
    hasLinkedAccount: boolean;
    deliveredAtIso: string;
  }[];
  recentIncidents: SuperAdminIncidentRecord[];
}> {
  await hydrateVaultFromDb();

  let guardiansList: {
    slotIndex: number;
    guardianEmail: string;
    guardianLabel: string | null;
    hasLinkedAccount: boolean;
    deliveredAtIso: string;
  }[] = [];

  const sb = getServerSupabaseAdmin();
  if (sb) {
    try {
      const { data } = await sb
        .from('super_admin_key_shards')
        .select('slot_index, guardian_email, guardian_label, guardian_user_id, delivered_at')
        .order('slot_index', { ascending: true });
      if (Array.isArray(data) && data.length > 0) {
        guardiansList = data.map((r) => ({
          slotIndex: Number(r.slot_index),
          guardianEmail: String(r.guardian_email),
          guardianLabel: typeof r.guardian_label === 'string' ? r.guardian_label : null,
          hasLinkedAccount: Boolean(r.guardian_user_id),
          deliveredAtIso: String(r.delivered_at),
        }));
      }
    } catch {
      // Fallback below
    }
  }

  if (guardiansList.length === 0 && localShards.size > 0) {
    guardiansList = Array.from(localShards.values())
      .sort((a, b) => a.slotIndex - b.slotIndex)
      .map((s) => ({
        slotIndex: s.slotIndex,
        guardianEmail: s.guardianEmail,
        guardianLabel: s.guardianLabel,
        hasLinkedAccount: Boolean(s.guardianUserId),
        deliveredAtIso: s.deliveredAtIso,
      }));
  }

  let incidents = [...localIncidents];
  if (sb) {
    try {
      const { data } = await sb
        .from('super_admin_security_incidents')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(20);
      if (Array.isArray(data) && data.length > 0) {
        incidents = data.map((row) => ({
          id: String(row.id),
          attackerUserId: row.attacker_user_id ? String(row.attacker_user_id) : null,
          attackerEmail: row.attacker_email ? String(row.attacker_email) : null,
          attackerIp: row.attacker_ip ? String(row.attacker_ip) : null,
          userAgent: row.user_agent ? String(row.user_agent) : null,
          trapCode: String(row.trap_code),
          routePath: String(row.route_path),
          autoBanned: Boolean(row.auto_banned),
          details: (row.details as Record<string, unknown>) || {},
          createdAtIso: String(row.created_at),
        }));
      }
    } catch {
      // Fallback localIncidents
    }
  }

  const nowMs = Date.now();
  const activeLockedUntil =
    localVault.lockedUntilMs && nowMs < localVault.lockedUntilMs
      ? new Date(localVault.lockedUntilMs).toISOString()
      : null;

  return {
    godEmail: SUPER_ADMIN_GOD_EMAIL,
    keyConfigured: Boolean(localVault.keyHash),
    keyVersion: localVault.keyVersion,
    lastRotatedAtIso: localVault.lastRotatedAtIso,
    totpEnabled: localVault.totpEnabled,
    failedAttempts: localVault.failedAttempts,
    maxAttempts: MAX_KEY_ATTEMPTS_PER_STAGE,
    lockoutStage: localVault.lockoutStage,
    lockedUntilIso: activeLockedUntil,
    lockoutScheduleLabels: LOCKOUT_STAGE_LABELS,
    guardians: guardiansList,
    recentIncidents: incidents,
  };
}

export function isPromotedAdminInMemory(email: string): boolean {
  return promotedAdminsMemory.has(email.trim().toLowerCase());
}
