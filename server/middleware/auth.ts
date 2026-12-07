import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getServerEnv } from '../config/env.js';
import { getServerSupabaseAdmin } from '../../src/services/cloud/serverSupabaseBridge.js';
import { recordSecurityAudit } from '../security/auditLog.js';

export type ServerUserRole = 'LISTENER' | 'ARTIST' | 'ADMIN';

export interface UserOnboardingPreferences {
  preferredGenres: string[];
  favoriteArtists: string[];
  acousticEnergy: 'CALM' | 'BALANCED' | 'EXPLOSIVE';
  preferredAudioQuality: 'DATA_SAVER_64K' | 'STANDARD_128K' | 'HIRES_256K';
  discoveryMode: 'LOCAL_SCENE' | 'BALANCED' | 'BLIND_DISCOVERY';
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
  accountStatus: 'ACTIVE' | 'RESTRICTED' | 'SUSPENDED';
  tokenIssuedAtSec: number;
}

declare module 'express-serve-static-core' {
  interface Request {
    authUser?: AuthenticatedUser;
  }
}

// Registre serveur de révocation / suspension immédiate (invalide même les JWT non expirés)
const suspendedUserIds = new Set<string>();
const revokedBeforeSecByUser = new Map<string, number>();

export function suspendUserAccount(userId: string): void {
  suspendedUserIds.add(userId);
  revokedBeforeSecByUser.set(userId, Math.floor(Date.now() / 1000));
}

export function reactivateUserAccount(userId: string): void {
  suspendedUserIds.delete(userId);
}

export function revokeUserSessionsNow(userId: string): void {
  revokedBeforeSecByUser.set(userId, Math.floor(Date.now() / 1000) + 1);
}

export function isUserSuspended(userId: string): boolean {
  return suspendedUserIds.has(userId);
}

export function resetAuthRevocationsForTests(): void {
  suspendedUserIds.clear();
  revokedBeforeSecByUser.clear();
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

    return {
      id: parsed.sub,
      email: parsed.email,
      displayName: parsed.name || parsed.email.split('@')[0] || 'Auditeur',
      role,
      accountStatus: suspendedUserIds.has(parsed.sub) ? 'SUSPENDED' : 'ACTIVE',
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
    return verifyServerSessionToken(token);
  }

  // 2. JWT Supabase Auth vérifié cryptographiquement côté serveur (jamais de decode non vérifié !)
  const sbAdmin = getServerSupabaseAdmin();
  if (!sbAdmin) return null;

  try {
    const { data, error } = await sbAdmin.auth.getUser(token);
    if (error || !data?.user) return null;
    const u = data.user;
    // Lit EXCLUSIVEMENT app_metadata (signé serveur), JAMAIS user_metadata !
    const rawRole = String(u.app_metadata?.role || 'LISTENER').toUpperCase();
    const role: ServerUserRole =
      rawRole === 'ADMIN' || rawRole === 'ARTIST' ? (rawRole as ServerUserRole) : 'LISTENER';

    let accountStatus: 'ACTIVE' | 'RESTRICTED' | 'SUSPENDED' = suspendedUserIds.has(u.id)
      ? 'SUSPENDED'
      : 'ACTIVE';
    const { data: profile } = await sbAdmin
      .from('user_profiles')
      .select(
        'display_name, username, avatar_url, account_status, onboarding_completed, preferred_genres, favorite_artists, acoustic_energy, preferred_audio_quality, discovery_mode'
      )
      .eq('id', u.id)
      .maybeSingle();

    if (profile?.account_status === 'SUSPENDED') {
      accountStatus = 'SUSPENDED';
    } else if (profile?.account_status === 'RESTRICTED') {
      accountStatus = 'RESTRICTED';
    }

    const avatarUrl =
      profile?.avatar_url ||
      (typeof u.user_metadata?.avatar_url === 'string' ? u.user_metadata.avatar_url : null) ||
      (typeof u.user_metadata?.picture === 'string' ? u.user_metadata.picture : null);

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
          profile?.preferred_audio_quality === 'DATA_SAVER_64K' ||
          profile?.preferred_audio_quality === 'HIRES_256K'
            ? profile.preferred_audio_quality
            : 'STANDARD_128K',
        discoveryMode:
          profile?.discovery_mode === 'LOCAL_SCENE' ||
          profile?.discovery_mode === 'BLIND_DISCOVERY'
            ? profile.discovery_mode
            : 'BALANCED',
      },
      role,
      accountStatus,
      tokenIssuedAtSec: Math.floor(Date.now() / 1000),
    };
  } catch {
    return null;
  }
}

function isTokenRevokedOrSuspended(user: AuthenticatedUser): boolean {
  if (user.accountStatus === 'SUSPENDED' || suspendedUserIds.has(user.id)) {
    return true;
  }
  const revokedBefore = revokedBeforeSecByUser.get(user.id);
  if (revokedBefore !== undefined && user.tokenIssuedAtSec < revokedBefore) {
    return true;
  }
  return false;
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    next();
    return;
  }
  const user = await resolveAuthenticatedUser(token);
  if (user && !isTokenRevokedOrSuspended(user)) {
    req.authUser = user;
  }
  next();
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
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

  if (isTokenRevokedOrSuspended(user)) {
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
