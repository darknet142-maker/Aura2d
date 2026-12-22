import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getServerEnv } from '../config/env.js';
import { getServerSupabaseAdmin } from '../../src/services/cloud/serverSupabaseBridge.js';
import { recordSecurityAudit } from '../security/auditLog.js';
import {
  checkDistributedIpBanned,
  getDistributedUserRevokedBeforeSec,
  persistDistributedIpBan,
  persistDistributedUserRevocation,
  resetDistributedStateForTests,
} from '../services/distributedState.service.js';
import { enqueueCriticalServerlessWrite } from '../services/serverlessWriteDrain.service.js';

export type ServerUserRole = 'LISTENER' | 'ARTIST' | 'ADMIN';

export const SUPER_ADMIN_GOD_EMAIL = 'enjoymegabon@gmail.com';

export interface UserOnboardingPreferences {
  preferredGenres: string[];
  favoriteArtists: string[];
  acousticEnergy: 'CALM' | 'BALANCED' | 'EXPLOSIVE';
  preferredAudioQuality:
    | 'FLAC_LOSSLESS'
    | 'OPUS_192'
    | 'OPUS_128'
    | 'OPUS_64'
    | 'DATA_SAVER_64K'
    | 'STANDARD_128K'
    | 'HIRES_256K';
  discoveryMode: 'LOCAL_SCENE' | 'BALANCED' | 'BLIND_DISCOVERY';
}

export const USERNAME_COOLDOWN_DAYS = 180;
const USERNAME_COOLDOWN_MS = USERNAME_COOLDOWN_DAYS * 86_400_000;

export function computeUsernameCooldown(
  usernameUpdatedAtIso: string | null | undefined,
  nowMs = Date.now()
): {
  canChangeUsername: boolean;
  nextUsernameChangeAtIso: string | null;
  daysRemaining: number;
} {
  if (!usernameUpdatedAtIso) {
    return { canChangeUsername: true, nextUsernameChangeAtIso: null, daysRemaining: 0 };
  }
  const updatedMs = Date.parse(usernameUpdatedAtIso);
  if (Number.isNaN(updatedMs)) {
    return { canChangeUsername: true, nextUsernameChangeAtIso: null, daysRemaining: 0 };
  }
  const unlockMs = updatedMs + USERNAME_COOLDOWN_MS;
  if (nowMs >= unlockMs) {
    return {
      canChangeUsername: true,
      nextUsernameChangeAtIso: new Date(unlockMs).toISOString(),
      daysRemaining: 0,
    };
  }
  const daysRemaining = Math.max(1, Math.ceil((unlockMs - nowMs) / 86_400_000));
  return {
    canChangeUsername: false,
    nextUsernameChangeAtIso: new Date(unlockMs).toISOString(),
    daysRemaining,
  };
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  displayName: string;
  username?: string | null;
  avatarUrl?: string | null;
  onboardingCompleted?: boolean;
  preferences?: UserOnboardingPreferences;
  role: ServerUserRole;
  isSuperAdminGod?: boolean;
  accountStatus: 'ACTIVE' | 'DEACTIVATED' | 'RESTRICTED' | 'SUSPENDED';
  usernameUpdatedAtIso?: string | null;
  nextUsernameChangeAtIso?: string | null;
  canChangeUsername?: boolean;
  deactivatedAtIso?: string | null;
  tokenIssuedAtSec: number;
}

declare module 'express-serve-static-core' {
  interface Request {
    authUser?: AuthenticatedUser;
  }
}

// Registre serveur de révocation / suspension immédiate / désactivation temporaire
const suspendedUserIds = new Set<string>();
const revokedBeforeSecByUser = new Map<string, number>();
const deactivatedAtByUser = new Map<string, string>();
const deletedUserIds = new Set<string>();
const bannedIpsUntilMs = new Map<string, number>();

export function banIpAddress(ip: string | undefined, durationMs = 24 * 3600_000): void {
  if (!ip) return;
  bannedIpsUntilMs.set(ip, Date.now() + durationMs);
  enqueueCriticalServerlessWrite(
    'auth.ban_ip',
    persistDistributedIpBan(ip, durationMs, 'ADMIN_OR_SECURITY_BAN')
  );
}

export function isIpBanned(ip: string | undefined): boolean {
  if (!ip) return false;
  const until = bannedIpsUntilMs.get(ip);
  if (!until) return false;
  if (Date.now() >= until) {
    bannedIpsUntilMs.delete(ip);
    return false;
  }
  return true;
}

export function isSuperAdminGodUser(user?: AuthenticatedUser | null): boolean {
  if (!user || user.accountStatus !== 'ACTIVE') return false;
  return (
    user.role === 'ADMIN' &&
    (user.isSuperAdminGod === true ||
      user.email.trim().toLowerCase() === SUPER_ADMIN_GOD_EMAIL)
  );
}

export function suspendUserAccount(userId: string): void {
  const cutoff = Math.floor(Date.now() / 1000);
  suspendedUserIds.add(userId);
  revokedBeforeSecByUser.set(userId, cutoff);
  enqueueCriticalServerlessWrite(
    'auth.suspend_user',
    persistDistributedUserRevocation(userId, cutoff, 'SUSPENDED')
  );
}

export function reactivateUserAccount(userId: string): void {
  suspendedUserIds.delete(userId);
  deactivatedAtByUser.delete(userId);
}

export function setLocalAccountDeactivated(userId: string, deactivatedAtIso: string | null): void {
  if (deactivatedAtIso) {
    deactivatedAtByUser.set(userId, deactivatedAtIso);
  } else {
    deactivatedAtByUser.delete(userId);
  }
}

export function getLocalDeactivatedAt(userId: string): string | null {
  return deactivatedAtByUser.get(userId) ?? null;
}

export function markUserDeletedLocally(userId: string): void {
  deletedUserIds.add(userId);
  deactivatedAtByUser.delete(userId);
  revokedBeforeSecByUser.set(userId, Math.floor(Date.now() / 1000) + 1);
}

export function isUserDeletedLocally(userId: string): boolean {
  return deletedUserIds.has(userId);
}

export function revokeUserSessionsNow(userId: string): void {
  const cutoff = Math.floor(Date.now() / 1000) + 1;
  revokedBeforeSecByUser.set(userId, cutoff);
  enqueueCriticalServerlessWrite(
    'auth.revoke_session',
    persistDistributedUserRevocation(userId, cutoff, 'SESSION_REVOKED')
  );
}

export function isUserSuspended(userId: string): boolean {
  return suspendedUserIds.has(userId);
}

export function resetAuthRevocationsForTests(): void {
  suspendedUserIds.clear();
  revokedBeforeSecByUser.clear();
  deactivatedAtByUser.clear();
  deletedUserIds.clear();
  bannedIpsUntilMs.clear();
  resetDistributedStateForTests();
}

/**
 * Émet un jeton d'accès signé HMAC-SHA256 (format compact `v1.<payloadB64Url>.<sigB64Url>`)
 * pour les sessions authentifiées côté serveur (fallback propre lorsque Supabase Auth n'est pas joignable
 * en dev/test, et vérifié avec timingSafeEqual).
 */
export function signServerSessionToken(params: {
  id: string;
  email: string;
  displayName: string;
  role: ServerUserRole;
  ttlSeconds?: number;
}): string {
  const env = getServerEnv();
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    sub: params.id,
    email: params.email,
    name: params.displayName,
    role: params.role,
    iat: nowSec,
    exp: nowSec + (params.ttlSeconds ?? 3600),
    alg: 'HS256',
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', env.hmacPlaybackSecret)
    .update(`v1.${payloadB64}`)
    .digest('base64url');
  return `v1.${payloadB64}.${sig}`;
}

export function verifyServerSessionToken(token: string): AuthenticatedUser | null {
  if (!token || !token.startsWith('v1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return null;

  const env = getServerEnv();
  const expectedSig = crypto
    .createHmac('sha256', env.hmacPlaybackSecret)
    .update(`v1.${payloadB64}`)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sub?: string;
      email?: string;
      name?: string;
      role?: string;
      iat?: number;
      exp?: number;
      alg?: string;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      parsed.alg !== 'HS256' ||
      !parsed.sub ||
      !parsed.email ||
      !parsed.exp ||
      parsed.exp <= nowSec
    ) {
      return null;
    }
    const role: ServerUserRole =
      parsed.role === 'ADMIN' || parsed.role === 'ARTIST' ? parsed.role : 'LISTENER';
    const isSuperAdminGod =
      role === 'ADMIN' && parsed.email.trim().toLowerCase() === SUPER_ADMIN_GOD_EMAIL;

    const localDeactivatedAt = deactivatedAtByUser.get(parsed.sub) ?? null;
    const accountStatus: AuthenticatedUser['accountStatus'] = suspendedUserIds.has(parsed.sub)
      ? 'SUSPENDED'
      : localDeactivatedAt
        ? 'DEACTIVATED'
        : 'ACTIVE';

    return {
      id: parsed.sub,
      email: parsed.email,
      displayName: parsed.name || parsed.email.split('@')[0] || 'Auditeur',
      role,
      isSuperAdminGod,
      accountStatus,
      deactivatedAtIso: localDeactivatedAt,
      tokenIssuedAtSec: parsed.iat ?? nowSec,
    };
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 && token.length <= 4096 ? token : null;
}

async function resolveAuthenticatedUser(token: string): Promise<AuthenticatedUser | null> {
  // 1. Jeton signé serveur HMAC v1
  if (token.startsWith('v1.')) {
    const parsed = verifyServerSessionToken(token);
    if (!parsed || deletedUserIds.has(parsed.id)) {
      return null;
    }
    const isGod =
      parsed.role === 'ADMIN' &&
      parsed.email.trim().toLowerCase() === SUPER_ADMIN_GOD_EMAIL;
    return {
      ...parsed,
      isSuperAdminGod: isGod,
    };
  }

  // 2. JWT Supabase Auth vérifié cryptographiquement côté serveur (jamais de decode non vérifié !)
  const sbAdmin = getServerSupabaseAdmin();
  if (!sbAdmin) return null;

  try {
    const { data, error } = await sbAdmin.auth.getUser(token);
    if (error || !data?.user || deletedUserIds.has(data.user.id)) return null;
    const u = data.user;
    const normalizedEmail = (u.email || '').trim().toLowerCase();
    // Lit EXCLUSIVEMENT app_metadata (signé serveur) et la table protégée user_profiles (jamais user_metadata !)
    const rawMetaRole = String(u.app_metadata?.role || 'LISTENER').toUpperCase();
    let role: ServerUserRole =
      rawMetaRole === 'ADMIN' || rawMetaRole === 'ARTIST' ? (rawMetaRole as ServerUserRole) : 'LISTENER';

    let accountStatus: AuthenticatedUser['accountStatus'] = suspendedUserIds.has(u.id)
      ? 'SUSPENDED'
      : 'ACTIVE';
    const { data: profile } = await sbAdmin
      .from('user_profiles')
      .select(
        'display_name, username, avatar_url, role, is_super_admin_god, account_status, onboarding_completed, preferred_genres, favorite_artists, acoustic_energy, preferred_audio_quality, discovery_mode, username_updated_at, deactivated_at'
      )
      .eq('id', u.id)
      .maybeSingle();

    const isSuperAdminGod =
      Boolean(profile?.is_super_admin_god) || normalizedEmail === SUPER_ADMIN_GOD_EMAIL;
    const rawProfileRole = String(profile?.role || '').toUpperCase();
    if (isSuperAdminGod || rawProfileRole === 'ADMIN') {
      role = 'ADMIN';
    } else if (rawProfileRole === 'ARTIST' && role === 'LISTENER') {
      role = 'ARTIST';
    }

    if (!isSuperAdminGod) {
      if (profile?.account_status === 'SUSPENDED') {
        accountStatus = 'SUSPENDED';
      } else if (profile?.account_status === 'RESTRICTED') {
        accountStatus = 'RESTRICTED';
      } else if (profile?.account_status === 'DEACTIVATED') {
        accountStatus = 'DEACTIVATED';
      }
    } else {
      accountStatus = 'ACTIVE';
    }

    const avatarUrl =
      typeof profile?.avatar_url === 'string' && profile.avatar_url.startsWith('preset:')
        ? profile.avatar_url
        : null;

    const usernameUpdatedAtIso =
      typeof profile?.username_updated_at === 'string' ? profile.username_updated_at : null;
    const cooldown = computeUsernameCooldown(usernameUpdatedAtIso);

    return {
      id: u.id,
      email: u.email || '',
      displayName: String(
        profile?.display_name ||
          u.user_metadata?.full_name ||
          u.user_metadata?.display_name ||
          u.user_metadata?.name ||
          u.email?.split('@')[0] ||
          'Auditeur'
      ),
      username: typeof profile?.username === 'string' ? profile.username : null,
      avatarUrl,
      onboardingCompleted: Boolean(profile?.onboarding_completed),
      preferences: {
        preferredGenres: Array.isArray(profile?.preferred_genres)
          ? (profile.preferred_genres as string[])
          : [],
        favoriteArtists: Array.isArray(profile?.favorite_artists)
          ? (profile.favorite_artists as string[])
          : [],
        acousticEnergy:
          profile?.acoustic_energy === 'CALM' || profile?.acoustic_energy === 'EXPLOSIVE'
            ? profile.acoustic_energy
            : 'BALANCED',
        preferredAudioQuality:
          profile?.preferred_audio_quality === 'FLAC_LOSSLESS' ||
          profile?.preferred_audio_quality === 'OPUS_192' ||
          profile?.preferred_audio_quality === 'OPUS_128' ||
          profile?.preferred_audio_quality === 'OPUS_64' ||
          profile?.preferred_audio_quality === 'DATA_SAVER_64K' ||
          profile?.preferred_audio_quality === 'STANDARD_128K' ||
          profile?.preferred_audio_quality === 'HIRES_256K'
            ? profile.preferred_audio_quality
            : 'OPUS_128',
        discoveryMode:
          profile?.discovery_mode === 'LOCAL_SCENE' ||
          profile?.discovery_mode === 'BLIND_DISCOVERY'
            ? profile.discovery_mode
            : 'BALANCED',
      },
      role,
      isSuperAdminGod,
      accountStatus,
      usernameUpdatedAtIso,
      nextUsernameChangeAtIso: cooldown.nextUsernameChangeAtIso,
      canChangeUsername: cooldown.canChangeUsername,
      deactivatedAtIso:
        typeof profile?.deactivated_at === 'string' ? profile.deactivated_at : null,
      tokenIssuedAtSec: Math.floor(Date.now() / 1000),
    };
  } catch {
    return null;
  }
}

function isTokenRevokedOrSuspended(user: AuthenticatedUser): boolean {
  if (
    user.accountStatus === 'SUSPENDED' ||
    suspendedUserIds.has(user.id) ||
    deletedUserIds.has(user.id)
  ) {
    return true;
  }
  const revokedBefore = revokedBeforeSecByUser.get(user.id);
  if (revokedBefore !== undefined && user.tokenIssuedAtSec < revokedBefore) {
    return true;
  }
  return false;
}

const DEACTIVATED_ALLOWED_PATHS = new Set([
  '/api/auth/me',
  '/api/auth/logout',
  '/api/auth/account/reactivate',
  '/api/auth/account',
]);

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    next();
    return;
  }
  const user = await resolveAuthenticatedUser(token);
  if (user && !isTokenRevokedOrSuspended(user) && user.accountStatus !== 'DEACTIVATED') {
    req.authUser = user;
  }
  next();
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (isIpBanned(req.ip) || (await checkDistributedIpBanned(req.ip))) {
    recordSecurityAudit({
      action: 'AUTH_IP_BANNED',
      targetResource: `${req.method} ${req.path}`,
      ip: req.ip,
      outcome: 'DENY',
    });
    res.status(403).json({
      status: 'error',
      code: 'IP_BANNED',
      message: 'Accès temporairement bloqué par la protection anti-abus.',
    });
    return;
  }

  const token = extractBearerToken(req);
  if (!token) {
    recordSecurityAudit({
      action: 'AUTH_MISSING_TOKEN',
      targetResource: `${req.method} ${req.path}`,
      ip: req.ip,
      outcome: 'DENY',
    });
    res.status(401).json({
      status: 'error',
      code: 'UNAUTHORIZED',
      message: 'Authentification requise.',
    });
    return;
  }

  const user = await resolveAuthenticatedUser(token);
  if (!user) {
    recordSecurityAudit({
      action: 'AUTH_INVALID_TOKEN',
      targetResource: `${req.method} ${req.path}`,
      ip: req.ip,
      outcome: 'DENY',
    });
    res.status(401).json({
      status: 'error',
      code: 'INVALID_TOKEN',
      message: 'Session invalide ou expirée.',
    });
    return;
  }

  const distributedRevokedBefore = await getDistributedUserRevokedBeforeSec(user.id);
  const isDistributedRevoked =
    distributedRevokedBefore > 0 &&
    typeof user.tokenIssuedAtSec === 'number' &&
    user.tokenIssuedAtSec < distributedRevokedBefore;

  if (isTokenRevokedOrSuspended(user) || isDistributedRevoked) {
    recordSecurityAudit({
      actorId: user.id,
      actorRole: user.role,
      action: 'AUTH_REVOKED_OR_SUSPENDED',
      targetResource: `${req.method} ${req.path}`,
      ip: req.ip,
      outcome: 'DENY',
    });
    res.status(403).json({
      status: 'error',
      code: 'ACCOUNT_SUSPENDED_OR_REVOKED',
      message: 'Votre session a été révoquée ou votre compte est suspendu.',
    });
    return;
  }

  const normalizedPath = (req.originalUrl || req.path).split('?')[0];
  if (
    user.accountStatus === 'DEACTIVATED' &&
    !DEACTIVATED_ALLOWED_PATHS.has(normalizedPath) &&
    !DEACTIVATED_ALLOWED_PATHS.has(req.path)
  ) {
    recordSecurityAudit({
      actorId: user.id,
      actorRole: user.role,
      action: 'AUTH_ACCOUNT_DEACTIVATED_BLOCKED',
      targetResource: `${req.method} ${req.path}`,
      ip: req.ip,
      outcome: 'DENY',
    });
    res.status(403).json({
      status: 'error',
      code: 'ACCOUNT_DEACTIVATED',
      message: 'Votre compte est temporairement désactivé. Réactivez-le pour continuer.',
    });
    return;
  }

  req.authUser = user;
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.authUser) {
    res.status(401).json({
      status: 'error',
      code: 'UNAUTHORIZED',
      message: 'Authentification requise.',
    });
    return;
  }

  if (req.authUser.role !== 'ADMIN') {
    recordSecurityAudit({
      actorId: req.authUser.id,
      actorRole: req.authUser.role,
      action: 'RBAC_ADMIN_DENIED',
      targetResource: `${req.method} ${req.path}`,
      ip: req.ip,
      outcome: 'DENY',
    });
    res.status(403).json({
      status: 'error',
      code: 'FORBIDDEN_ADMIN_ONLY',
      message: 'Accès strictement réservé aux administrateurs vérifiés.',
    });
    return;
  }

  next();
}
