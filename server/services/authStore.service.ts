import crypto from 'node:crypto';
import {
  computeUsernameCooldown,
  getLocalDeactivatedAt,
  isUserSuspended,
  markUserDeletedLocally,
  reactivateUserAccount,
  revokeUserSessionsNow,
  setLocalAccountDeactivated,
  signServerSessionToken,
  SUPER_ADMIN_GOD_EMAIL,
  suspendUserAccount,
  USERNAME_COOLDOWN_DAYS,
  type ServerUserRole,
  type UserOnboardingPreferences,
} from '../middleware/auth.js';
import { getServerSupabaseAdmin } from '../../src/services/cloud/serverSupabaseBridge.js';
import {
  DEFAULT_AVATAR_PRESET_ID,
  isValidAvatarPresetId,
} from '../../src/shared/constants/avatarPresets.js';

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

export async function listAllPlatformUsersForAdmin(): Promise<{
  id: string;
  email: string;
  displayName: string;
  username?: string | null;
  role: ServerUserRole;
  plan: 'PRO' | 'BASIC';
  status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
  createdAtIso: string;
}[]> {
  const byId = new Map<
    string,
    {
      id: string;
      email: string;
      displayName: string;
      username?: string | null;
      role: ServerUserRole;
      plan: 'PRO' | 'BASIC';
      status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
      createdAtIso: string;
    }
  >();

  if (process.env.VITEST !== 'true' && process.env.NODE_ENV !== 'test') {
    const sb = getServerSupabaseAdmin();
    if (sb) {
      try {
        const { data, error } = await sb
          .from('user_profiles')
          .select('id, email, display_name, username, role, account_status, created_at')
          .order('created_at', { ascending: false })
          .limit(200);
        if (!error && Array.isArray(data)) {
          for (const row of data) {
            const roleRaw = String(row.role || 'LISTENER').toUpperCase();
            const role: ServerUserRole =
              roleRaw === 'ADMIN' ? 'ADMIN' : roleRaw === 'ARTIST' ? 'ARTIST' : 'LISTENER';
            const stRaw = String(row.account_status || 'ACTIVE').toUpperCase();
            const status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED' =
              stRaw === 'SUSPENDED'
                ? 'SUSPENDED'
                : stRaw === 'DEACTIVATED'
                  ? 'DEACTIVATED'
                  : 'ACTIVE';
            const id = String(row.id);
            byId.set(id, {
              id,
              email: String(row.email || ''),
              displayName: String(row.display_name || row.email || 'Auditeur DROP'),
              username: typeof row.username === 'string' ? row.username : null,
              role,
              plan: role === 'ADMIN' ? 'PRO' : 'BASIC',
              status: isUserSuspended(id) ? 'SUSPENDED' : status,
              createdAtIso:
                typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
            });
          }
        }
      } catch {
        // Fallback local ci-dessous
      }
    }
  }

  for (const u of listServerUsersSummary()) {
    if (!byId.has(u.id)) {
      byId.set(u.id, {
        ...u,
        plan: u.role === 'ADMIN' ? 'PRO' : 'BASIC',
      });
    }
  }

  return Array.from(byId.values());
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

export interface StoredOnboardingRecord {
  displayName: string;
  username: string;
  avatarUrl: string;
  onboardingCompleted: boolean;
  usernameUpdatedAtIso: string;
  accountStatus: 'ACTIVE' | 'DEACTIVATED';
  deactivatedAtIso: string | null;
  preferences: UserOnboardingPreferences;
}

const localOnboardingByUserId = new Map<string, StoredOnboardingRecord>();
const localUsernameToUserId = new Map<string, string>();

export function getLocalOnboardingProfile(userId: string): StoredOnboardingRecord | null {
  const rec = localOnboardingByUserId.get(userId);
  if (!rec) return null;
  const deactivatedAt = getLocalDeactivatedAt(userId) ?? rec.deactivatedAtIso;
  return {
    ...rec,
    accountStatus: deactivatedAt ? 'DEACTIVATED' : 'ACTIVE',
    deactivatedAtIso: deactivatedAt,
  };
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
        avatarUrl: string;
        onboardingCompleted: true;
        usernameUpdatedAtIso: string;
        nextUsernameChangeAtIso: string | null;
        canChangeUsername: boolean;
        preferences: UserOnboardingPreferences;
      };
    }
  | { success: false; statusCode: number; code: string; error: string }
> {
  if (params.avatarUrl !== undefined && params.avatarUrl !== null && !isValidAvatarPresetId(params.avatarUrl)) {
    return {
      success: false,
      statusCode: 400,
      code: 'INVALID_AVATAR_PRESET',
      error: 'Veuillez sélectionner un avatar pré-enregistré valide.',
    };
  }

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
  const resolvedAvatarUrl =
    params.avatarUrl && isValidAvatarPresetId(params.avatarUrl)
      ? params.avatarUrl
      : DEFAULT_AVATAR_PRESET_ID;
  const nowIso = new Date().toISOString();

  const sbAdmin = getServerSupabaseAdmin();
  if (sbAdmin) {
    const { error } = await sbAdmin.from('user_profiles').upsert(
      {
        id: params.userId,
        email: params.email,
        display_name: cleanDisplayName,
        username: normalizedUsername,
        username_updated_at: nowIso,
        avatar_url: resolvedAvatarUrl,
        onboarding_completed: true,
        account_status: 'ACTIVE',
        preferred_genres: params.preferences.preferredGenres,
        favorite_artists: params.preferences.favoriteArtists,
        acoustic_energy: params.preferences.acousticEnergy,
        preferred_audio_quality: params.preferences.preferredAudioQuality,
        discovery_mode: params.preferences.discoveryMode,
        updated_at: nowIso,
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
  setLocalAccountDeactivated(params.userId, null);
  localOnboardingByUserId.set(params.userId, {
    displayName: cleanDisplayName,
    username: normalizedUsername,
    avatarUrl: resolvedAvatarUrl,
    onboardingCompleted: true,
    usernameUpdatedAtIso: nowIso,
    accountStatus: 'ACTIVE',
    deactivatedAtIso: null,
    preferences: params.preferences,
  });

  const localUser = localUsersById.get(params.userId);
  if (localUser) {
    localUser.displayName = cleanDisplayName;
  }

  const cooldown = computeUsernameCooldown(nowIso);

  return {
    success: true,
    profile: {
      displayName: cleanDisplayName,
      username: normalizedUsername,
      avatarUrl: resolvedAvatarUrl,
      onboardingCompleted: true,
      usernameUpdatedAtIso: nowIso,
      nextUsernameChangeAtIso: cooldown.nextUsernameChangeAtIso,
      canChangeUsername: cooldown.canChangeUsername,
      preferences: params.preferences,
    },
  };
}

export async function updateUserProfileSecure(params: {
  userId: string;
  email: string;
  currentDisplayName: string;
  currentUsername: string | null;
  currentAvatarUrl: string | null;
  currentUsernameUpdatedAtIso: string | null;
  currentPreferences: UserOnboardingPreferences;
  displayName?: string;
  username?: string;
  avatarUrl?: string;
  preferences?: Partial<UserOnboardingPreferences>;
  nowMs?: number;
}): Promise<
  | {
      success: true;
      profile: {
        displayName: string;
        username: string | null;
        avatarUrl: string;
        onboardingCompleted: true;
        usernameUpdatedAtIso: string | null;
        nextUsernameChangeAtIso: string | null;
        canChangeUsername: boolean;
        preferences: UserOnboardingPreferences;
      };
    }
  | {
      success: false;
      statusCode: number;
      code: string;
      error: string;
      nextUsernameChangeAtIso?: string | null;
      daysRemaining?: number;
    }
> {
  if (params.avatarUrl !== undefined && !isValidAvatarPresetId(params.avatarUrl)) {
    return {
      success: false,
      statusCode: 400,
      code: 'INVALID_AVATAR_PRESET',
      error: 'Veuillez choisir un avatar pré-enregistré valide.',
    };
  }

  const localExisting = localOnboardingByUserId.get(params.userId);
  const existingUsername = localExisting?.username ?? params.currentUsername;
  const existingUsernameUpdatedAt =
    localExisting?.usernameUpdatedAtIso ?? params.currentUsernameUpdatedAtIso;
  const existingDisplayName = localExisting?.displayName ?? params.currentDisplayName;
  const existingAvatarUrl =
    localExisting?.avatarUrl ??
    (params.currentAvatarUrl && isValidAvatarPresetId(params.currentAvatarUrl)
      ? params.currentAvatarUrl
      : DEFAULT_AVATAR_PRESET_ID);
  const basePrefs = localExisting?.preferences ?? params.currentPreferences;

  const nextDisplayName =
    params.displayName !== undefined ? params.displayName.trim() : existingDisplayName;
  const nextAvatarUrl =
    params.avatarUrl !== undefined ? params.avatarUrl : existingAvatarUrl;
  const nextPreferences: UserOnboardingPreferences = {
    preferredGenres: params.preferences?.preferredGenres ?? basePrefs.preferredGenres,
    favoriteArtists: params.preferences?.favoriteArtists ?? basePrefs.favoriteArtists,
    acousticEnergy: params.preferences?.acousticEnergy ?? basePrefs.acousticEnergy,
    preferredAudioQuality:
      params.preferences?.preferredAudioQuality ?? basePrefs.preferredAudioQuality,
    discoveryMode: params.preferences?.discoveryMode ?? basePrefs.discoveryMode,
  };

  let nextUsername = existingUsername;
  let nextUsernameUpdatedAtIso = existingUsernameUpdatedAt;
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (params.username !== undefined) {
    const requested = params.username.trim().toLowerCase().replace(/^@+/, '');
    if (requested !== (existingUsername ?? '').toLowerCase()) {
      const cooldown = computeUsernameCooldown(existingUsernameUpdatedAt, nowMs);
      if (existingUsername && !cooldown.canChangeUsername) {
        return {
          success: false,
          statusCode: 429,
          code: 'USERNAME_COOLDOWN_ACTIVE',
          error: `Le nom d’utilisateur est verrouillé pendant ${USERNAME_COOLDOWN_DAYS} jours (6 mois). Prochaine modification possible dans ${cooldown.daysRemaining} jour${cooldown.daysRemaining > 1 ? 's' : ''}.`,
          nextUsernameChangeAtIso: cooldown.nextUsernameChangeAtIso,
          daysRemaining: cooldown.daysRemaining,
        };
      }

      const availability = await checkUsernameAvailability(requested, params.userId);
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
          error: 'Ce nom d’utilisateur est déjà pris.',
        };
      }
      nextUsername = availability.normalized;
      nextUsernameUpdatedAtIso = nowIso;
    }
  }

  const sbAdmin = getServerSupabaseAdmin();
  if (sbAdmin) {
    const { error } = await sbAdmin.from('user_profiles').upsert(
      {
        id: params.userId,
        email: params.email,
        display_name: nextDisplayName,
        username: nextUsername,
        username_updated_at: nextUsernameUpdatedAtIso,
        avatar_url: nextAvatarUrl,
        onboarding_completed: true,
        preferred_genres: nextPreferences.preferredGenres,
        favorite_artists: nextPreferences.favoriteArtists,
        acoustic_energy: nextPreferences.acousticEnergy,
        preferred_audio_quality: nextPreferences.preferredAudioQuality,
        discovery_mode: nextPreferences.discoveryMode,
        updated_at: nowIso,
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
        code: 'PROFILE_UPDATE_FAILED',
        error: 'Impossible de mettre à jour votre profil pour le moment.',
      };
    }
  }

  if (existingUsername && nextUsername && existingUsername !== nextUsername) {
    localUsernameToUserId.delete(existingUsername);
  }
  if (nextUsername) {
    localUsernameToUserId.set(nextUsername, params.userId);
  }
  localOnboardingByUserId.set(params.userId, {
    displayName: nextDisplayName,
    username: nextUsername || '',
    avatarUrl: nextAvatarUrl,
    onboardingCompleted: true,
    usernameUpdatedAtIso: nextUsernameUpdatedAtIso || nowIso,
    accountStatus: getLocalDeactivatedAt(params.userId) ? 'DEACTIVATED' : 'ACTIVE',
    deactivatedAtIso: getLocalDeactivatedAt(params.userId),
    preferences: nextPreferences,
  });

  const localUser = localUsersById.get(params.userId);
  if (localUser) {
    localUser.displayName = nextDisplayName;
  }

  const nextCooldown = computeUsernameCooldown(nextUsernameUpdatedAtIso, nowMs);
  return {
    success: true,
    profile: {
      displayName: nextDisplayName,
      username: nextUsername,
      avatarUrl: nextAvatarUrl,
      onboardingCompleted: true,
      usernameUpdatedAtIso: nextUsernameUpdatedAtIso,
      nextUsernameChangeAtIso: nextCooldown.nextUsernameChangeAtIso,
      canChangeUsername: nextCooldown.canChangeUsername,
      preferences: nextPreferences,
    },
  };
}

export async function deactivateOwnAccount(params: {
  userId: string;
  email: string;
  displayName: string;
}): Promise<
  | { success: true; deactivatedAtIso: string }
  | { success: false; statusCode: number; code: string; error: string }
> {
  if (isUserSuspended(params.userId)) {
    return {
      success: false,
      statusCode: 403,
      code: 'FORBIDDEN_SUSPENDED',
      error: 'Ce compte est suspendu par l’administration.',
    };
  }

  const nowIso = new Date().toISOString();
  const sbAdmin = getServerSupabaseAdmin();
  if (sbAdmin) {
    const { error } = await sbAdmin.from('user_profiles').upsert(
      {
        id: params.userId,
        email: params.email,
        display_name: params.displayName || 'Auditeur DROP',
        account_status: 'DEACTIVATED',
        deactivated_at: nowIso,
        updated_at: nowIso,
      },
      { onConflict: 'id' }
    );
    if (error) {
      return {
        success: false,
        statusCode: 500,
        code: 'DEACTIVATE_FAILED',
        error: 'Impossible de désactiver le compte pour le moment.',
      };
    }
  }

  setLocalAccountDeactivated(params.userId, nowIso);
  const existing = localOnboardingByUserId.get(params.userId);
  if (existing) {
    existing.accountStatus = 'DEACTIVATED';
    existing.deactivatedAtIso = nowIso;
  }

  return { success: true, deactivatedAtIso: nowIso };
}

export async function reactivateOwnAccount(params: {
  userId: string;
}): Promise<
  | { success: true }
  | { success: false; statusCode: number; code: string; error: string }
> {
  if (isUserSuspended(params.userId)) {
    return {
      success: false,
      statusCode: 403,
      code: 'FORBIDDEN_ADMIN_SUSPENSION',
      error: 'Une suspension administrative ne peut pas être levée par l’utilisateur.',
    };
  }

  const sbAdmin = getServerSupabaseAdmin();
  if (sbAdmin) {
    const { data: current } = await sbAdmin
      .from('user_profiles')
      .select('account_status')
      .eq('id', params.userId)
      .maybeSingle();

    if (current?.account_status === 'SUSPENDED' || current?.account_status === 'RESTRICTED') {
      return {
        success: false,
        statusCode: 403,
        code: 'FORBIDDEN_ADMIN_SUSPENSION',
        error: 'Une restriction administrative est active sur ce compte.',
      };
    }

    const { error } = await sbAdmin
      .from('user_profiles')
      .update({
        account_status: 'ACTIVE',
        deactivated_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.userId);

    if (error) {
      return {
        success: false,
        statusCode: 500,
        code: 'REACTIVATE_FAILED',
        error: 'Impossible de réactiver le compte pour le moment.',
      };
    }
  }

  setLocalAccountDeactivated(params.userId, null);
  const existing = localOnboardingByUserId.get(params.userId);
  if (existing) {
    existing.accountStatus = 'ACTIVE';
    existing.deactivatedAtIso = null;
  }

  return { success: true };
}

export async function deleteOwnAccountPermanently(params: {
  userId: string;
}): Promise<
  | { success: true }
  | { success: false; statusCode: number; code: string; error: string }
> {
  const sbAdmin = getServerSupabaseAdmin();
  if (sbAdmin) {
    // Nettoyer d'abord les données personnelles de l'utilisateur
    await sbAdmin.from('user_playlists').delete().eq('user_id', params.userId);
    await sbAdmin.from('user_library_state').delete().eq('user_id', params.userId);
    await sbAdmin.from('user_statuses').delete().eq('user_id', params.userId);
    await sbAdmin.from('download_tickets').delete().eq('user_id', params.userId);
    await sbAdmin.from('user_profiles').delete().eq('id', params.userId);

    const { error } = await sbAdmin.auth.admin.deleteUser(params.userId);
    if (error) {
      return {
        success: false,
        statusCode: 500,
        code: 'DELETE_ACCOUNT_FAILED',
        error: 'Impossible de supprimer définitivement le compte côté authentification.',
      };
    }
  }

  const localUser = localUsersById.get(params.userId);
  if (localUser) {
    localUsersByEmail.delete(localUser.email);
    localUsersById.delete(params.userId);
  }
  const onboarding = localOnboardingByUserId.get(params.userId);
  if (onboarding?.username) {
    localUsernameToUserId.delete(onboarding.username);
  }
  localOnboardingByUserId.delete(params.userId);

  revokeUserSessionsNow(params.userId);
  markUserDeletedLocally(params.userId);

  return { success: true };
}

/**
 * Suppression définitive d'un compte utilisateur réservée EXCLUSIVEMENT au Super Administrateur.
 * Révoque immédiatement toutes les sessions actives et supprime les données personnelles/auth
 * tout en conservant les traces d'audit permanentes (user_activity_events / user_session_logs).
 */
export async function superAdminDeleteUserPermanently(params: {
  userId: string;
}): Promise<
  | { success: true; deletedUserId: string }
  | { success: false; statusCode: number; code: string; error: string }
> {
  const localUser = localUsersById.get(params.userId);
  if (localUser && localUser.email.toLowerCase() === SUPER_ADMIN_GOD_EMAIL) {
    return {
      success: false,
      statusCode: 403,
      code: 'CANNOT_DELETE_SUPER_ADMIN',
      error: 'Impossible de supprimer le compte Super Administrateur.',
    };
  }

  const sbAdmin = getServerSupabaseAdmin();
  if (sbAdmin) {
    const { data: profileRow } = await sbAdmin
      .from('user_profiles')
      .select('email')
      .eq('id', params.userId)
      .maybeSingle();
    if (
      typeof profileRow?.email === 'string' &&
      profileRow.email.toLowerCase() === SUPER_ADMIN_GOD_EMAIL
    ) {
      return {
        success: false,
        statusCode: 403,
        code: 'CANNOT_DELETE_SUPER_ADMIN',
        error: 'Impossible de supprimer le compte Super Administrateur.',
      };
    }

    await sbAdmin.from('single_device_sessions').delete().eq('user_id', params.userId);
    await sbAdmin.from('user_playlists').delete().eq('user_id', params.userId);
    await sbAdmin.from('user_library_state').delete().eq('user_id', params.userId);
    await sbAdmin.from('user_statuses').delete().eq('user_id', params.userId);
    await sbAdmin.from('download_tickets').delete().eq('user_id', params.userId);
    await sbAdmin.from('user_profiles').delete().eq('id', params.userId);

    // Supprime côté Supabase Auth (tolère "User not found" si compte purement local/profil)
    const { error } = await sbAdmin.auth.admin.deleteUser(params.userId);
    if (error && !/not found/i.test(error.message || '')) {
      return {
        success: false,
        statusCode: 500,
        code: 'SUPER_ADMIN_DELETE_FAILED',
        error: 'Impossible de supprimer le compte côté authentification Supabase.',
      };
    }
  }

  if (localUser) {
    localUsersByEmail.delete(localUser.email);
    localUsersById.delete(params.userId);
  }
  const onboarding = localOnboardingByUserId.get(params.userId);
  if (onboarding?.username) {
    localUsernameToUserId.delete(onboarding.username);
  }
  localOnboardingByUserId.delete(params.userId);

  revokeUserSessionsNow(params.userId);
  markUserDeletedLocally(params.userId);

  return { success: true, deletedUserId: params.userId };
}

export function resetAuthStoreForTests(): void {
  localUsersByEmail.clear();
  localUsersById.clear();
  localOnboardingByUserId.clear();
  localUsernameToUserId.clear();
}
