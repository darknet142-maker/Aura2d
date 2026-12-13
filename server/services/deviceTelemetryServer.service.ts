/**
 * Service serveur de télémétrie matérielle réelle (appareils connectés)
 * et de Briefing d'Acteur DROP (classement, points d'influence, jours d'absence).
 * Persiste dans Supabase (public.user_devices & public.user_profiles) avec repli mémoire.
 */
import { getServerSupabase, getServerSupabaseAdmin } from '../../src/services/cloud/serverSupabaseBridge.js';

export interface ServerUserDeviceRecord {
  id: string;
  userId: string;
  userEmail: string | null;
  deviceFingerprint: string;
  deviceLabel: string;
  deviceType: 'MOBILE' | 'TABLET' | 'DESKTOP';
  deviceBrand: string | null;
  deviceModel: string | null;
  osName: string;
  osVersion: string | null;
  browserName: string;
  browserVersion: string | null;
  gpuRenderer: string | null;
  cpuCores: number | null;
  memoryGb: number | null;
  screenResolution: string | null;
  architecture: string | null;
  isPwa: boolean;
  timezone: string | null;
  language: string | null;
  connectionType: string | null;
  ipMasked: string;
  geoLabel: string;
  status: 'AUTHORIZED' | 'REVOKED';
  firstSeenAtIso: string;
  lastSeenAtIso: string;
}

export interface DeviceHeartbeatInput {
  deviceFingerprint: string;
  deviceLabel: string;
  deviceType: 'MOBILE' | 'TABLET' | 'DESKTOP';
  deviceBrand?: string | null;
  deviceModel?: string | null;
  osName: string;
  osVersion?: string | null;
  browserName: string;
  browserVersion?: string | null;
  gpuRenderer?: string | null;
  cpuCores?: number | null;
  memoryGb?: number | null;
  screenResolution?: string | null;
  architecture?: string | null;
  isPwa?: boolean;
  timezone?: string | null;
  language?: string | null;
  connectionType?: string | null;
}

export interface WelcomeBriefingServerSnapshot {
  userId: string;
  previousLastActiveAtIso: string | null;
  daysSinceLastVisit: number;
  inactivityPenaltyPoints: number;
  currentInfluencePoints: number;
  previousRank: number;
  currentRank: number;
  totalRankedMembers: number;
  tierLabel: string;
  nextTierLabel: string;
  pointsToNextTier: number;
  isFirstVisit: boolean;
}

interface LocalActivityState {
  lastActiveAtIso: string | null;
  influencePoints: number;
  lastRankPosition: number | null;
  totalInteractions: number;
}

const memoryDevices = new Map<string, ServerUserDeviceRecord>();
const memoryActivityByUserId = new Map<string, LocalActivityState>();

export function resetDeviceTelemetryForTests(): void {
  memoryDevices.clear();
  memoryActivityByUserId.clear();
}

export function maskIpAddress(rawIp: string | undefined): string {
  const clean = (rawIp || '').split(',')[0].trim().replace(/^::ffff:/, '');
  if (!clean) return 'Non exposée';
  if (clean.includes('.')) {
    const parts = clean.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.xx.xx`;
    }
  }
  if (clean.includes(':')) {
    const parts = clean.split(':').filter(Boolean);
    return `${parts.slice(0, 2).join(':')}:xxxx:xxxx`;
  }
  return 'IP masquée';
}

export function computeInfluenceTier(points: number): {
  tierLabel: string;
  nextTierLabel: string;
  pointsToNextTier: number;
} {
  if (points >= 2500) {
    return {
      tierLabel: 'Légende Jury Drop',
      nextTierLabel: 'Légende Jury Drop (Sommet atteint)',
      pointsToNextTier: 0,
    };
  }
  if (points >= 1200) {
    return {
      tierLabel: 'Faiseur de Carrières',
      nextTierLabel: 'Légende Jury Drop',
      pointsToNextTier: 2500 - points,
    };
  }
  if (points >= 500) {
    return {
      tierLabel: 'Prescripteur Officiel',
      nextTierLabel: 'Faiseur de Carrières',
      pointsToNextTier: 1200 - points,
    };
  }
  if (points >= 200) {
    return {
      tierLabel: 'Découvreur Actif',
      nextTierLabel: 'Prescripteur Officiel',
      pointsToNextTier: 500 - points,
    };
  }
  return {
    tierLabel: 'Membre Émergent',
    nextTierLabel: 'Découvreur Actif',
    pointsToNextTier: Math.max(0, 200 - points),
  };
}

function mapSupabaseDeviceRow(row: Record<string, unknown>): ServerUserDeviceRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    userEmail: typeof row.user_email === 'string' ? row.user_email : null,
    deviceFingerprint: String(row.device_fingerprint),
    deviceLabel: String(row.device_label || 'Appareil détecté'),
    deviceType:
      row.device_type === 'MOBILE' || row.device_type === 'TABLET'
        ? row.device_type
        : 'DESKTOP',
    deviceBrand: typeof row.device_brand === 'string' ? row.device_brand : null,
    deviceModel: typeof row.device_model === 'string' ? row.device_model : null,
    osName: String(row.os_name || 'Inconnu'),
    osVersion: typeof row.os_version === 'string' ? row.os_version : null,
    browserName: String(row.browser_name || 'Navigateur'),
    browserVersion: typeof row.browser_version === 'string' ? row.browser_version : null,
    gpuRenderer: typeof row.gpu_renderer === 'string' ? row.gpu_renderer : null,
    cpuCores: typeof row.cpu_cores === 'number' ? row.cpu_cores : null,
    memoryGb: typeof row.memory_gb === 'number' ? row.memory_gb : null,
    screenResolution:
      typeof row.screen_resolution === 'string' ? row.screen_resolution : null,
    architecture: typeof row.architecture === 'string' ? row.architecture : null,
    isPwa: Boolean(row.is_pwa),
    timezone: typeof row.timezone === 'string' ? row.timezone : null,
    language: typeof row.language === 'string' ? row.language : null,
    connectionType: typeof row.connection_type === 'string' ? row.connection_type : null,
    ipMasked: typeof row.ip_masked === 'string' ? row.ip_masked : 'Non exposée',
    geoLabel: typeof row.geo_label === 'string' ? row.geo_label : 'Position non exposée',
    status: row.status === 'REVOKED' ? 'REVOKED' : 'AUTHORIZED',
    firstSeenAtIso: String(row.first_seen_at || new Date().toISOString()),
    lastSeenAtIso: String(row.last_seen_at || new Date().toISOString()),
  };
}

function getLiveSupabase() {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') return null;
  return getServerSupabaseAdmin() ?? getServerSupabase();
}

export async function recordUserDeviceHeartbeat(params: {
  userId: string;
  userEmail: string;
  input: DeviceHeartbeatInput;
  rawIp?: string;
  vercelCity?: string;
  vercelCountry?: string;
}): Promise<ServerUserDeviceRecord> {
  const nowIso = new Date().toISOString();
  const compositeId = `${params.userId}:${params.input.deviceFingerprint}`;
  const existing = memoryDevices.get(compositeId);

  const city = params.vercelCity ? decodeURIComponent(params.vercelCity) : '';
  const country = params.vercelCountry || '';
  const geoLabel =
    city && country
      ? `${city}, ${country}`
      : country || params.input.timezone || 'Réseau web';

  const record: ServerUserDeviceRecord = {
    id: compositeId,
    userId: params.userId,
    userEmail: params.userEmail.toLowerCase(),
    deviceFingerprint: params.input.deviceFingerprint,
    deviceLabel: params.input.deviceLabel,
    deviceType: params.input.deviceType,
    deviceBrand: params.input.deviceBrand ?? null,
    deviceModel: params.input.deviceModel ?? null,
    osName: params.input.osName,
    osVersion: params.input.osVersion ?? null,
    browserName: params.input.browserName,
    browserVersion: params.input.browserVersion ?? null,
    gpuRenderer: params.input.gpuRenderer ?? null,
    cpuCores: params.input.cpuCores ?? null,
    memoryGb: params.input.memoryGb ?? null,
    screenResolution: params.input.screenResolution ?? null,
    architecture: params.input.architecture ?? null,
    isPwa: Boolean(params.input.isPwa),
    timezone: params.input.timezone ?? null,
    language: params.input.language ?? null,
    connectionType: params.input.connectionType ?? null,
    ipMasked: maskIpAddress(params.rawIp),
    geoLabel,
    status: existing?.status === 'REVOKED' ? 'REVOKED' : 'AUTHORIZED',
    firstSeenAtIso: existing?.firstSeenAtIso || nowIso,
    lastSeenAtIso: nowIso,
  };

  memoryDevices.set(compositeId, record);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb.from('user_devices').upsert(
        [
          {
            id: record.id,
            user_id: record.userId,
            user_email: record.userEmail,
            device_fingerprint: record.deviceFingerprint,
            device_label: record.deviceLabel,
            device_type: record.deviceType,
            device_brand: record.deviceBrand,
            device_model: record.deviceModel,
            os_name: record.osName,
            os_version: record.osVersion,
            browser_name: record.browserName,
            browser_version: record.browserVersion,
            gpu_renderer: record.gpuRenderer,
            cpu_cores: record.cpuCores,
            memory_gb: record.memoryGb,
            screen_resolution: record.screenResolution,
            architecture: record.architecture,
            is_pwa: record.isPwa,
            timezone: record.timezone,
            language: record.language,
            connection_type: record.connectionType,
            ip_masked: record.ipMasked,
            geo_label: record.geoLabel,
            status: record.status,
            last_seen_at: nowIso,
          },
        ],
        { onConflict: 'id' }
      );
    } catch {
      // Le cache mémoire reste à jour
    }
  }

  return record;
}

export async function listRealUserDevices(params: {
  userId?: string;
  userEmail?: string;
}): Promise<ServerUserDeviceRecord[]> {
  const byId = new Map<string, ServerUserDeviceRecord>();
  const targetUserId = params.userId?.trim() || undefined;
  const targetEmail = params.userEmail?.trim().toLowerCase() || undefined;

  const sb = getLiveSupabase();
  if (sb) {
    try {
      const ingestRows = (rows: unknown) => {
        if (!Array.isArray(rows)) return;
        for (const row of rows) {
          const rec = row as Record<string, unknown>;
          if (
            typeof rec.device_fingerprint === 'string' &&
            rec.device_fingerprint.startsWith('__drop_handover_v1__:')
          ) {
            continue;
          }
          const mapped = mapSupabaseDeviceRow(rec);
          byId.set(mapped.id, mapped);
        }
      };

      if (!targetUserId && !targetEmail) {
        const { data, error } = await sb
          .from('user_devices')
          .select('*')
          .order('last_seen_at', { ascending: false })
          .limit(100);
        if (!error) ingestRows(data);
      } else {
        // Requêtes séparées exactes (évite tout bug de syntaxe PostgREST .or() sur e-mail/UUID)
        if (targetUserId) {
          const { data, error } = await sb
            .from('user_devices')
            .select('*')
            .eq('user_id', targetUserId)
            .order('last_seen_at', { ascending: false })
            .limit(50);
          if (!error) ingestRows(data);
        }
        if (targetEmail) {
          const { data, error } = await sb
            .from('user_devices')
            .select('*')
            .ilike('user_email', targetEmail)
            .order('last_seen_at', { ascending: false })
            .limit(50);
          if (!error) ingestRows(data);
        }
      }
    } catch {
      // Fallback mémoire ci-dessous
    }
  }

  for (const dev of memoryDevices.values()) {
    const matchesUser =
      (!targetUserId && !targetEmail) ||
      (targetUserId && dev.userId === targetUserId) ||
      (targetEmail && dev.userEmail?.toLowerCase() === targetEmail);
    if (matchesUser && !byId.has(dev.id)) {
      byId.set(dev.id, dev);
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) => Date.parse(b.lastSeenAtIso) - Date.parse(a.lastSeenAtIso)
  );
}

export async function revokeUserDeviceById(
  deviceId: string
): Promise<{ ok: boolean; device?: ServerUserDeviceRecord }> {
  const existing = memoryDevices.get(deviceId);
  if (existing) {
    existing.status = 'REVOKED';
    memoryDevices.set(deviceId, existing);
  }

  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('user_devices')
        .update({ status: 'REVOKED' })
        .eq('id', deviceId)
        .select('*')
        .maybeSingle();
      if (data) {
        const mapped = mapSupabaseDeviceRow(data as Record<string, unknown>);
        memoryDevices.set(mapped.id, mapped);
        return { ok: true, device: mapped };
      }
    } catch {
      // Fall through to memory result
    }
  }

  return existing ? { ok: true, device: existing } : { ok: false };
}

export async function getWelcomeBriefingSnapshot(
  userId: string
): Promise<WelcomeBriefingServerSnapshot> {
  const nowMs = Date.now();
  let lastActiveAtIso: string | null = null;
  let storedPoints = 0;
  let storedRank: number | null = null;
  let totalMembers = 1;

  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data: profile } = await sb
        .from('user_profiles')
        .select('last_active_at, influence_points, last_rank_position, created_at')
        .eq('id', userId)
        .maybeSingle();

      if (profile) {
        lastActiveAtIso =
          typeof profile.last_active_at === 'string'
            ? profile.last_active_at
            : typeof profile.created_at === 'string'
              ? profile.created_at
              : null;
        if (typeof profile.influence_points === 'number') {
          storedPoints = profile.influence_points;
        }
        if (typeof profile.last_rank_position === 'number') {
          storedRank = profile.last_rank_position;
        }
      }

      const { count: higherCount } = await sb
        .from('user_profiles')
        .select('id', { count: 'exact', head: true })
        .gt('influence_points', storedPoints);

      const { count: totalCount } = await sb
        .from('user_profiles')
        .select('id', { count: 'exact', head: true });

      if (typeof totalCount === 'number' && totalCount > 0) {
        totalMembers = Math.max(totalCount, 1);
      }
      if (typeof higherCount === 'number') {
        const computedRank = higherCount + 1;
        if (storedRank === null) storedRank = computedRank;
      }
    } catch {
      // Fallback mémoire
    }
  }

  const localState = memoryActivityByUserId.get(userId);
  if (localState) {
    lastActiveAtIso = localState.lastActiveAtIso || lastActiveAtIso;
    storedPoints = localState.influencePoints;
    storedRank = localState.lastRankPosition ?? storedRank;
  }

  const isFirstVisit = !lastActiveAtIso;
  const daysSinceLastVisit = lastActiveAtIso
    ? Math.max(0, Math.floor((nowMs - Date.parse(lastActiveAtIso)) / 86_400_000))
    : 0;

  // Décroissance transparente en cas d'absence >= 3 jours (-4 pts/jour d'inactivité au-delà de 2 jours)
  const inactivityPenaltyPoints =
    daysSinceLastVisit >= 3
      ? Math.min(Math.max(0, storedPoints - 20), (daysSinceLastVisit - 2) * 4)
      : 0;

  const currentInfluencePoints = Math.max(0, storedPoints - inactivityPenaltyPoints);
  const rankDrop = Math.floor(inactivityPenaltyPoints / 6);
  const baseRank = storedRank ?? Math.max(1, Math.min(totalMembers, Math.round(totalMembers * 0.35)));
  const currentRank = Math.min(totalMembers, Math.max(1, baseRank + rankDrop));
  const tier = computeInfluenceTier(currentInfluencePoints);

  return {
    userId,
    previousLastActiveAtIso: lastActiveAtIso,
    daysSinceLastVisit,
    inactivityPenaltyPoints,
    currentInfluencePoints,
    previousRank: baseRank,
    currentRank,
    totalRankedMembers: totalMembers,
    tierLabel: tier.tierLabel,
    nextTierLabel: tier.nextTierLabel,
    pointsToNextTier: tier.pointsToNextTier,
    isFirstVisit,
  };
}

export async function acknowledgeWelcomeBriefing(
  userId: string,
  appliedPoints?: number,
  currentRank?: number
): Promise<void> {
  const nowIso = new Date().toISOString();
  const prev = memoryActivityByUserId.get(userId);
  const nextPoints =
    typeof appliedPoints === 'number' && Number.isFinite(appliedPoints)
      ? Math.max(0, Math.round(appliedPoints))
      : prev?.influencePoints ?? 180;

  memoryActivityByUserId.set(userId, {
    lastActiveAtIso: nowIso,
    influencePoints: nextPoints,
    lastRankPosition: currentRank ?? prev?.lastRankPosition ?? null,
    totalInteractions: prev?.totalInteractions ?? 0,
  });

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('user_profiles')
        .update({
          last_active_at: nowIso,
          influence_points: nextPoints,
          ...(typeof currentRank === 'number' ? { last_rank_position: currentRank } : {}),
        })
        .eq('id', userId);
    } catch {
      // Non-bloquant
    }
  }
}

const INFLUENCE_POINTS_BY_ACTION: Record<
  'FULL_LISTEN' | 'RECOMMEND' | 'COMMENT' | 'REACTION_VIDEO',
  number
> = {
  FULL_LISTEN: 15,
  RECOMMEND: 25,
  COMMENT: 20,
  REACTION_VIDEO: 50,
};

export async function awardUserInfluencePoints(
  userId: string,
  action: 'FULL_LISTEN' | 'RECOMMEND' | 'COMMENT' | 'REACTION_VIDEO'
): Promise<{ delta: number; totalPoints: number }> {
  const delta = INFLUENCE_POINTS_BY_ACTION[action];
  const prev = memoryActivityByUserId.get(userId);
  let basePoints = prev?.influencePoints ?? 180;
  let baseInteractions = prev?.totalInteractions ?? 0;

  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('user_profiles')
        .select('influence_points, total_interactions')
        .eq('id', userId)
        .maybeSingle();
      if (data && typeof data.influence_points === 'number') {
        basePoints = data.influence_points;
      }
      if (data && typeof data.total_interactions === 'number') {
        baseInteractions = data.total_interactions;
      }
    } catch {
      // Utilise mémoire
    }
  }

  const totalPoints = basePoints + delta;
  const totalInteractions = baseInteractions + 1;
  const nowIso = new Date().toISOString();

  memoryActivityByUserId.set(userId, {
    lastActiveAtIso: nowIso,
    influencePoints: totalPoints,
    lastRankPosition: prev?.lastRankPosition ?? null,
    totalInteractions,
  });

  if (sb) {
    try {
      await sb
        .from('user_profiles')
        .update({
          influence_points: totalPoints,
          total_interactions: totalInteractions,
          last_active_at: nowIso,
        })
        .eq('id', userId);
    } catch {
      // Non-bloquant
    }
  }

  return { delta, totalPoints };
}
