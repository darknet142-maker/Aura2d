import crypto from 'node:crypto';
import {
  signServerSessionToken,
  suspendUserAccount,
  reactivateUserAccount,
  revokeUserSessionsNow,
  isUserSuspended,
  type ServerUserRole,
  type UserOnboardingPreferences,
} from '../middleware/auth.js';
import { getServerSupabaseAdmin } from '../../src/services/cloud/serverSupabaseBridge.js';

interface StoredLocalUser {
  id: string;
  email: string;
  displayName: string;
  passwordSalt: string;
  passwordHashHex: string;
  role: ServerUserRole;
  createdAtIso: string;
}

const localUsersByEmail = new Map<string, StoredLocalUser>();
const localUsersById = new Map<string, StoredLocalUser>();

function hashPassword(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString('hex');
}

function verifyPassword(password: string, saltHex: string, expectedHex: string): boolean {
  const actual = Buffer.from(hashPassword(password, saltHex), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

/**
 * Inscription sécurisée :
 * - Force TOUJOURS role = 'LISTENER' (immunisé contre Mass Assignment "role": "ADMIN")
 * - Hache le mot de passe via scrypt + sel aléatoire 16 octets (ou Supabase Auth si configuré)
 */
export async function registerUserAccount(params: {
  email: string;
  password: string;
  displayName: string;
}): Promise<
  | {
      success: true;
      user: { id: string; email: string; displayName: string; role: ServerUserRole };
      accessToken: string;
    }
  | { success: false; statusCode: number; error: string }
> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const cleanName = params.displayName.trim();

  if (localUsersByEmail.has(normalizedEmail)) {
    return {
      success: false,
      statusCode: 409,
      error: 'Un compte existe déjà avec cette adresse e-mail.',
    };
  }

  const sbAdmin = getServerSupabaseAdmin();
  if (sbAdmin) {
    try {
      const { data, error } = await sbAdmin.auth.admin.createUser({
        email: normalizedEmail,
        password: params.password,
        email_confirm: true,
        user_metadata: { display_name: cleanName },
        app_metadata: { role: 'listener' },
      });
      if (!error && data?.user) {
        const token = signServerSessionToken({
          id: data.user.id,
          email: normalizedEmail,
          displayName: cleanName,
          role: 'LISTENER',
        });
        return {
          success: true,
          user: { id: data.user.id, email: normalizedEmail, displayName: cleanName, role: 'LISTENER' },
          accessToken: token,
        };
      }
    } catch {
      // Fallback propre sur le store serveur scrypt en environnement dev/test
    }
  }

  const id = crypto.randomUUID();
  const salt = crypto.randomBytes(16).toString('hex');
  const record: StoredLocalUser = {
    id,
    email: normalizedEmail,
    displayName: cleanName,
    passwordSalt: salt,
    passwordHashHex: hashPassword(params.password, salt),
    role: 'LISTENER',
    createdAtIso: new Date().toISOString(),
  };

  localUsersByEmail.set(normalizedEmail, record);
  localUsersById.set(id, record);

  const accessToken = signServerSessionToken({
    id: record.id,
    email: record.email,
    displayName: record.displayName,
    role: record.role,
  });

  return {
    success: true,
    user: {
      id: record.id,
      email: record.email,
      displayName: record.displayName,
      role: record.role,
    },
    accessToken,
  };
}

/**
 * Connexion sécurisée avec message d'erreur générique anti-énumération de comptes.
 */
export async function authenticateUserAccount(params: {
  email: string;
  password: string;
}): Promise<
  | {
      success: true;
      user: { id: string; email: string; displayName: string; role: ServerUserRole };
      accessToken: string;
    }
  | { success: false; statusCode: number; error: string }
> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const genericError = 'Identifiants invalides.';

  const local = localUsersByEmail.get(normalizedEmail);
  if (!local) {
    // Travail constant anti-timing-attack (empêche d'énumérer l'existence d'un email par latence)
    crypto.scryptSync(params.password, '0000000000000000', 64);
    return { success: false, statusCode: 401, error: genericError };
  }

  if (!verifyPassword(params.password, local.passwordSalt, local.passwordHashHex)) {
    return { success: false, statusCode: 401, error: genericError };
  }

  if (isUserSuspended(local.id)) {
    return {
      success: false,
      statusCode: 403,
      error: 'Ce compte a été suspendu par l’administration.',
    };
  }

  const accessToken = signServerSessionToken({
    id: local.id,
    email: local.email,
    displayName: local.displayName,
    role: local.role,
  });

  return {
    success: true,
    user: {
      id: local.id,
      email: local.email,
      displayName: local.displayName,
      role: local.role,
    },
    accessToken,
  };
}

/**
 * Création d'un compte administrateur UNIQUEMENT via appel serveur interne / test
 * (JAMAIS exposée sur un endpoint HTTP public).
 */
export function seedPrivilegedAdminForServerOrTest(params: {
  email: string;
  password: string;
  displayName: string;
}): { id: string; email: string; accessToken: string } {
  const normalizedEmail = params.email.trim().toLowerCase();
  const existing = localUsersByEmail.get(normalizedEmail);
  if (existing) {
    return {
      id: existing.id,
      email: existing.email,
      accessToken: signServerSessionToken({
        id: existing.id,
        email: existing.email,
        displayName: existing.displayName,
        role: 'ADMIN',
      }),
    };
  }
  const id = crypto.randomUUID();
  const salt = crypto.randomBytes(16).toString('hex');
  const record: StoredLocalUser = {
    id,
    email: normalizedEmail,
    displayName: params.displayName,
    passwordSalt: salt,
    passwordHashHex: hashPassword(params.password, salt),
    role: 'ADMIN',
    createdAtIso: new Date().toISOString(),
  };
  localUsersByEmail.set(normalizedEmail, record);
  localUsersById.set(id, record);
  return {
    id,
    email: normalizedEmail,
    accessToken: signServerSessionToken({
      id,
      email: normalizedEmail,
      displayName: params.displayName,
      role: 'ADMIN',
    }),
  };
}

export function adminSuspendUser(userId: string): boolean {
  suspendUserAccount(userId);
  return true;
}

export function adminReactivateUser(userId: string): boolean {
  reactivateUserAccount(userId);
  return true;
}

export function logoutUserGlobally(userId: string): void {
  revokeUserSessionsNow(userId);
}

export function listServerUsersSummary(): {
  id: string;
  email: string;
  displayName: string;
  role: ServerUserRole;
  status: 'ACTIVE' | 'SUSPENDED';
  createdAtIso: string;
}[] {
  return Array.from(localUsersById.values()).map((u) => ({
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    role: u.role,
    status: isUserSuspended(u.id) ? 'SUSPENDED' : 'ACTIVE',
    createdAtIso: u.createdAtIso,
  }));
}

const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'drop',
  'dropmusic',
  'support',
  'help',
  'system',
  'root',
  'staff',
  'moderator',
  'official',
  'security',
  'billing',
  'api',
  'auth',
]);

export const USERNAME_REGEX = /^[a-z0-9_.]{3,24}$/;

interface StoredOnboardingRecord {
  displayName: string;
  username: string;
  onboardingCompleted: boolean;
  preferences: UserOnboardingPreferences;
}

const localOnboardingByUserId = new Map<string, StoredOnboardingRecord>();
const localUsernameToUserId = new Map<string, string>();

export function getLocalOnboardingProfile(userId: string): StoredOnboardingRecord | null {
  return localOnboardingByUserId.get(userId) ?? null;
}

export async function checkUsernameAvailability(
  rawUsername: string,
  excludeUserId?: string
): Promise<{ valid: boolean; available: boolean; normalized: string; reason?: string }> {
  const normalized = rawUsername.trim().toLowerCase().replace(/^@+/, '');
  if (!USERNAME_REGEX.test(normalized)) {
    return {
      valid: false,
      available: false,
      normalized,
      reason: '3 à 24 caractères : lettres minuscules, chiffres, points ou underscores.',
    };
  }
  if (RESERVED_USERNAMES.has(normalized)) {
    return {
      valid: false,
      available: false,
      normalized,
      reason: 'Ce nom d’utilisateur est réservé par DROP.',
    };
  }

  const localOwner = localUsernameToUserId.get(normalized);
  if (localOwner && localOwner !== excludeUserId) {
    return { valid: true, available: false, normalized, reason: 'Ce pseudo est déjà pris.' };
  }

  const sbAdmin = getServerSupabaseAdmin();
  if (sbAdmin) {
    const { data, error } = await sbAdmin
      .from('user_profiles')
      .select('id')
      .ilike('username', normalized)
      .maybeSingle();

    if (!error && data && data.id !== excludeUserId) {
      return { valid: true, available: false, normalized, reason: 'Ce pseudo est déjà pris.' };
    }
  }

  return { valid: true, available: true, normalized };
}

export async function saveUserOnboardingProfile(params: {
  userId: string;
  email: string;
  avatarUrl?: string | null;
  displayName: string;
  username: string;
  preferences: UserOnboardingPreferences;
}): Promise<
  | {
      success: true;
      profile: {
        displayName: string;
        username: string;
        onboardingCompleted: true;
        preferences: UserOnboardingPreferences;
      };
    }
  | { success: false; statusCode: number; code: string; error: string }
> {
  const availability = await checkUsernameAvailability(params.username, params.userId);
  if (!availability.valid) {
    return {
      success: false,
      statusCode: 400,
      code: 'INVALID_USERNAME',
      error: availability.reason || 'Nom d’utilisateur invalide.',
    };
  }
  if (!availability.available) {
    return {
      success: false,
      statusCode: 409,
      code: 'USERNAME_TAKEN',
      error: 'Ce nom d’utilisateur est déjà pris. Essayez une autre variante.',
    };
  }

  const cleanDisplayName = params.displayName.trim();
  const normalizedUsername = availability.normalized;

  const sbAdmin = getServerSupabaseAdmin();
  if (sbAdmin) {
    const { error } = await sbAdmin.from('user_profiles').upsert(
      {
        id: params.userId,
        email: params.email,
        display_name: cleanDisplayName,
        username: normalizedUsername,
        avatar_url: params.avatarUrl ?? null,
        onboarding_completed: true,
        preferred_genres: params.preferences.preferredGenres,
        favorite_artists: params.preferences.favoriteArtists,
        acoustic_energy: params.preferences.acousticEnergy,
        preferred_audio_quality: params.preferences.preferredAudioQuality,
        discovery_mode: params.preferences.discoveryMode,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

    if (error) {
      if (error.code === '23505') {
        return {
          success: false,
          statusCode: 409,
          code: 'USERNAME_TAKEN',
          error: 'Ce nom d’utilisateur est déjà utilisé.',
        };
      }
      return {
        success: false,
        statusCode: 500,
        code: 'PROFILE_SAVE_FAILED',
        error: 'Impossible d’enregistrer votre profil pour le moment.',
      };
    }
  }

  const previous = localOnboardingByUserId.get(params.userId);
  if (previous && previous.username !== normalizedUsername) {
    localUsernameToUserId.delete(previous.username);
  }
  localUsernameToUserId.set(normalizedUsername, params.userId);
  localOnboardingByUserId.set(params.userId, {
    displayName: cleanDisplayName,
    username: normalizedUsername,
    onboardingCompleted: true,
    preferences: params.preferences,
  });

  const localUser = localUsersById.get(params.userId);
  if (localUser) {
    localUser.displayName = cleanDisplayName;
  }

  return {
    success: true,
    profile: {
      displayName: cleanDisplayName,
      username: normalizedUsername,
      onboardingCompleted: true,
      preferences: params.preferences,
    },
  };
}

export function resetAuthStoreForTests(): void {
  localUsersByEmail.clear();
  localUsersById.clear();
  localOnboardingByUserId.clear();
  localUsernameToUserId.clear();
}
