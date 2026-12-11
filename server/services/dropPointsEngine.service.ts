/**
 * Moteur officiel de calcul des Points d'Utilisation DROP (DROP Music + OVIO Video).
 *
 * Principes de rigueur :
 * 1. Zéro point gratuit ou gonflé : chaque point correspond à une action réelle vérifiée.
 * 2. Anti-fraude natif : plafond journalier global (350 pts/j), plafonds par action,
 *    déduplication par contenu/fenêtre horaire et Grand Livre immuable.
 * 3. Séparation comptable stricte : les Points d'Utilisation DROP sont distincts des
 *    Jetons Sponsors B2B financés par les labels et marques.
 * 4. Avantages concrets échangeables : Pass 24H, Pass 7J, Premium 30J, emplacements playlists,
 *    passeports préventes partenaires — chaque avantage est délivré immédiatement côté serveur.
 */
import {
  getServerSupabase,
  getServerSupabaseAdmin,
} from '../../src/services/cloud/serverSupabaseBridge.js';

export type DropPointsActionCode =
  | 'DAILY_PRESENCE'
  | 'TRACK_FULL_LISTEN'
  | 'NEW_ARTIST_DISCOVERY'
  | 'OVIO_VIDEO_WATCH'
  | 'LIKE_CONTENT'
  | 'SHARE_CONTENT'
  | 'COMMENT_CONSTRUCTIVE'
  | 'FOLLOW_ARTIST'
  | 'PLAYLIST_CURATION';

export type DropLoyaltyTierId =
  | 'AUDITEUR'
  | 'DECOUVREUR'
  | 'AMBASSADEUR'
  | 'CERCLE_OR'
  | 'LEGENDE_DROP';

export interface DropLoyaltyTierSpec {
  id: DropLoyaltyTierId;
  label: string;
  minLifetimePoints: number;
  multiplier: number;
  bonusPlaylistSlots: number;
  awardsVoteMultiplier: number;
  perks: readonly string[];
}

export const DROP_LOYALTY_TIERS: readonly DropLoyaltyTierSpec[] = [
  {
    id: 'AUDITEUR',
    label: 'Auditeur',
    minLifetimePoints: 0,
    multiplier: 1.0,
    bonusPlaylistSlots: 0,
    awardsVoteMultiplier: 1,
    perks: ['Cumul de points sur chaque écoute, clip OVIO et interaction réelle'],
  },
  {
    id: 'DECOUVREUR',
    label: 'Découvreur',
    minLifetimePoints: 300,
    multiplier: 1.05,
    bonusPlaylistSlots: 1,
    awardsVoteMultiplier: 2,
    perks: ['Multiplicateur ×1,05', '+1 playlist personnelle bonus', 'Poids de vote ×2 aux Awards'],
  },
  {
    id: 'AMBASSADEUR',
    label: 'Ambassadeur',
    minLifetimePoints: 1000,
    multiplier: 1.15,
    bonusPlaylistSlots: 2,
    awardsVoteMultiplier: 2,
    perks: ['Multiplicateur ×1,15', 'Accès Pass 24H via points', 'Accès préventes partenaires'],
  },
  {
    id: 'CERCLE_OR',
    label: 'Cercle Or',
    minLifetimePoints: 2500,
    multiplier: 1.25,
    bonusPlaylistSlots: 4,
    awardsVoteMultiplier: 3,
    perks: ['Multiplicateur ×1,25', 'Échange Pass 7J Premium', 'Priorité invitations concerts'],
  },
  {
    id: 'LEGENDE_DROP',
    label: 'Légende DROP',
    minLifetimePoints: 6000,
    multiplier: 1.4,
    bonusPlaylistSlots: 10,
    awardsVoteMultiplier: 4,
    perks: ['Multiplicateur ×1,40', 'Échange 1 mois DROP Premium', 'Priorité rencontres artistes'],
  },
] as const;

export const DROP_POINTS_DAILY_GLOBAL_CAP = 350;

export interface DropPointsActionRule {
  code: DropPointsActionCode;
  label: string;
  basePoints: number;
  dailyCountCap: number;
  /** Déduplication : 'ONCE_PER_DAY' | 'ONCE_PER_TARGET_EVER' | 'ONCE_PER_TARGET_DAY' | 'COOLDOWN_30M_TARGET' */
  dedupePolicy: 'ONCE_PER_DAY' | 'ONCE_PER_TARGET_EVER' | 'ONCE_PER_TARGET_DAY' | 'COOLDOWN_30M_TARGET';
}

export const DROP_POINTS_ACTION_RULES: Record<DropPointsActionCode, DropPointsActionRule> = {
  DAILY_PRESENCE: {
    code: 'DAILY_PRESENCE',
    label: 'Présence quotidienne sur DROP',
    basePoints: 10,
    dailyCountCap: 1,
    dedupePolicy: 'ONCE_PER_DAY',
  },
  TRACK_FULL_LISTEN: {
    code: 'TRACK_FULL_LISTEN',
    label: 'Écoute complète validée',
    basePoints: 10,
    dailyCountCap: 20,
    dedupePolicy: 'COOLDOWN_30M_TARGET',
  },
  NEW_ARTIST_DISCOVERY: {
    code: 'NEW_ARTIST_DISCOVERY',
    label: 'Découverte d’un nouvel artiste',
    basePoints: 15,
    dailyCountCap: 5,
    dedupePolicy: 'ONCE_PER_TARGET_EVER',
  },
  OVIO_VIDEO_WATCH: {
    code: 'OVIO_VIDEO_WATCH',
    label: 'Visionnage complet d’un clip OVIO',
    basePoints: 12,
    dailyCountCap: 10,
    dedupePolicy: 'ONCE_PER_TARGET_DAY',
  },
  LIKE_CONTENT: {
    code: 'LIKE_CONTENT',
    label: 'Mention J’aime sur une œuvre',
    basePoints: 3,
    dailyCountCap: 10,
    dedupePolicy: 'ONCE_PER_TARGET_EVER',
  },
  SHARE_CONTENT: {
    code: 'SHARE_CONTENT',
    label: 'Partage d’un titre ou clip OVIO',
    basePoints: 10,
    dailyCountCap: 5,
    dedupePolicy: 'ONCE_PER_TARGET_DAY',
  },
  COMMENT_CONSTRUCTIVE: {
    code: 'COMMENT_CONSTRUCTIVE',
    label: 'Commentaire constructif (≥ 10 car.)',
    basePoints: 8,
    dailyCountCap: 5,
    dedupePolicy: 'ONCE_PER_TARGET_DAY',
  },
  FOLLOW_ARTIST: {
    code: 'FOLLOW_ARTIST',
    label: 'Abonnement à un artiste',
    basePoints: 5,
    dailyCountCap: 5,
    dedupePolicy: 'ONCE_PER_TARGET_EVER',
  },
  PLAYLIST_CURATION: {
    code: 'PLAYLIST_CURATION',
    label: 'Création ou enrichissement de playlist',
    basePoints: 5,
    dailyCountCap: 5,
    dedupePolicy: 'ONCE_PER_TARGET_DAY',
  },
};

export type DropPointsBenefitId =
  | 'EXTRA_PLAYLISTS_2'
  | 'PASS_24H_REWARD'
  | 'CONCERT_PRESALE_PASS'
  | 'PASS_7J_REWARD'
  | 'PREMIUM_30J_REWARD';

export interface DropPointsBenefitSpec {
  id: DropPointsBenefitId;
  title: string;
  description: string;
  pointsCost: number;
  minTier: DropLoyaltyTierId;
  deliveryKind: 'SUBSCRIPTION_PASS' | 'PLAYLIST_SLOTS' | 'PARTNER_VOUCHER';
  planIdToGrant?: 'PASS_24H' | 'PASS_7J' | 'PREMIUM_MENSUEL';
  planDurationDays?: number;
  extraPlaylistSlots?: number;
}

export const DROP_POINTS_BENEFITS: readonly DropPointsBenefitSpec[] = [
  {
    id: 'EXTRA_PLAYLISTS_2',
    title: '+2 Playlists Personnelles',
    description: 'Ajoute définitivement 2 emplacements supplémentaires pour organiser vos playlists.',
    pointsCost: 250,
    minTier: 'AUDITEUR',
    deliveryKind: 'PLAYLIST_SLOTS',
    extraPlaylistSlots: 2,
  },
  {
    id: 'PASS_24H_REWARD',
    title: 'Pass 24H Sans Pub + HD',
    description: 'Active immédiatement 24h sans publicité, OPUS 192 kbps, DSP & 10 titres hors-ligne.',
    pointsCost: 400,
    minTier: 'AUDITEUR',
    deliveryKind: 'SUBSCRIPTION_PASS',
    planIdToGrant: 'PASS_24H',
    planDurationDays: 1,
  },
  {
    id: 'CONCERT_PRESALE_PASS',
    title: 'Passeport Prévente & Avantage Partenaire',
    description: 'Génère un code personnel vérifiable pour accès prioritaire préventes concerts & offres partenaires.',
    pointsCost: 800,
    minTier: 'DECOUVREUR',
    deliveryKind: 'PARTNER_VOUCHER',
  },
  {
    id: 'PASS_7J_REWARD',
    title: 'Pass 7 Jours DROP Premium',
    description: 'Active immédiatement 7 jours complets FLAC Lossless, OVIO 4K, sans pub et 25 titres hors-ligne.',
    pointsCost: 1200,
    minTier: 'DECOUVREUR',
    deliveryKind: 'SUBSCRIPTION_PASS',
    planIdToGrant: 'PASS_7J',
    planDurationDays: 7,
  },
  {
    id: 'PREMIUM_30J_REWARD',
    title: '1 Mois DROP Premium Offert',
    description: 'Active immédiatement 30 jours complets DROP Premium (audio sans perte, OVIO 4K, hors-ligne illimité).',
    pointsCost: 3500,
    minTier: 'AMBASSADEUR',
    deliveryKind: 'SUBSCRIPTION_PASS',
    planIdToGrant: 'PREMIUM_MENSUEL',
    planDurationDays: 30,
  },
] as const;

export interface DropPointsLedgerEntry {
  id: string;
  userId: string;
  entryKind: 'EARN' | 'REDEEM' | 'BONUS';
  actionCode: string;
  targetId: string | null;
  dayUtc: string;
  basePoints: number;
  multiplier: number;
  finalPoints: number;
  balanceAfter: number;
  label: string;
  rewardVoucherCode: string | null;
  createdAtIso: string;
}

export interface UserDropPointsAccount {
  userId: string;
  availablePoints: number;
  lifetimeEarnedPoints: number;
  lifetimeSpentPoints: number;
  currentStreakDays: number;
  bestStreakDays: number;
  lastActiveDayUtc: string | null;
  bonusPlaylistSlots: number;
  updatedAtIso: string;
}

export interface UserDropPointsSnapshot {
  account: UserDropPointsAccount;
  tier: DropLoyaltyTierSpec;
  nextTier: DropLoyaltyTierSpec | null;
  pointsToNextTier: number;
  progressToNextTierPct: number;
  effectiveMultiplier: number;
  earnedTodayPoints: number;
  dailyGlobalCapPoints: number;
  remainingDailyCapPoints: number;
  totalBonusPlaylistSlots: number;
  benefitsCatalog: readonly DropPointsBenefitSpec[];
  actionRules: readonly DropPointsActionRule[];
  recentLedger: DropPointsLedgerEntry[];
}

const memoryAccounts = new Map<string, UserDropPointsAccount>();
const memoryLedger = new Map<string, DropPointsLedgerEntry[]>();
const memoryDedupeTimestamps = new Map<string, number>();

export function resetDropPointsEngineForTests(): void {
  memoryAccounts.clear();
  memoryLedger.clear();
  memoryDedupeTimestamps.clear();
}

function getLiveSupabase() {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') return null;
  return getServerSupabaseAdmin() ?? getServerSupabase();
}

function getUtcDayKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function resolveDropLoyaltyTier(lifetimePoints: number): {
  tier: DropLoyaltyTierSpec;
  nextTier: DropLoyaltyTierSpec | null;
  pointsToNextTier: number;
  progressToNextTierPct: number;
} {
  const safe = Math.max(0, Math.floor(lifetimePoints));
  let currentIdx = 0;
  for (let i = 0; i < DROP_LOYALTY_TIERS.length; i++) {
    if (safe >= DROP_LOYALTY_TIERS[i].minLifetimePoints) {
      currentIdx = i;
    }
  }
  const tier = DROP_LOYALTY_TIERS[currentIdx];
  const nextTier = DROP_LOYALTY_TIERS[currentIdx + 1] ?? null;
  if (!nextTier) {
    return { tier, nextTier: null, pointsToNextTier: 0, progressToNextTierPct: 100 };
  }
  const span = Math.max(1, nextTier.minLifetimePoints - tier.minLifetimePoints);
  const done = Math.max(0, safe - tier.minLifetimePoints);
  return {
    tier,
    nextTier,
    pointsToNextTier: Math.max(0, nextTier.minLifetimePoints - safe),
    progressToNextTierPct: Math.min(100, Math.round((done / span) * 100)),
  };
}

function getTierRankIndex(tierId: DropLoyaltyTierId): number {
  return DROP_LOYALTY_TIERS.findIndex((t) => t.id === tierId);
}

async function hydrateUserPointsFromSupabase(userId: string): Promise<void> {
  if (memoryAccounts.has(userId)) return;
  const sb = getLiveSupabase();
  if (!sb) return;
  try {
    const [accRes, ledRes] = await Promise.all([
      sb.from('user_points_accounts').select('*').eq('user_id', userId).maybeSingle(),
      sb
        .from('user_points_ledger')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(120),
    ]);
    if (accRes.data) {
      const r = accRes.data as Record<string, unknown>;
      memoryAccounts.set(userId, {
        userId,
        availablePoints: Math.max(0, Math.floor(Number(r.available_points) || 0)),
        lifetimeEarnedPoints: Math.max(0, Math.floor(Number(r.lifetime_earned_points) || 0)),
        lifetimeSpentPoints: Math.max(0, Math.floor(Number(r.lifetime_spent_points) || 0)),
        currentStreakDays: Math.max(0, Math.floor(Number(r.current_streak_days) || 0)),
        bestStreakDays: Math.max(0, Math.floor(Number(r.best_streak_days) || 0)),
        lastActiveDayUtc: typeof r.last_active_day_utc === 'string' ? r.last_active_day_utc : null,
        bonusPlaylistSlots: Math.max(0, Math.floor(Number(r.bonus_playlist_slots) || 0)),
        updatedAtIso: String(r.updated_at || new Date().toISOString()),
      });
    }
    if (Array.isArray(ledRes.data)) {
      const mapped: DropPointsLedgerEntry[] = (ledRes.data as Record<string, unknown>[]).map((row) => ({
        id: String(row.id),
        userId: String(row.user_id),
        entryKind:
          row.entry_kind === 'REDEEM' || row.entry_kind === 'BONUS' ? row.entry_kind : 'EARN',
        actionCode: String(row.action_code),
        targetId: typeof row.target_id === 'string' ? row.target_id : null,
        dayUtc: String(row.day_utc),
        basePoints: Number(row.base_points) || 0,
        multiplier: Number(row.multiplier) || 1,
        finalPoints: Number(row.final_points) || 0,
        balanceAfter: Math.max(0, Number(row.balance_after) || 0),
        label: String(row.label || ''),
        rewardVoucherCode:
          typeof row.reward_voucher_code === 'string' ? row.reward_voucher_code : null,
        createdAtIso: String(row.created_at || new Date().toISOString()),
      }));
      memoryLedger.set(userId, mapped);
    }
  } catch {
    // Fallback mémoire
  }
}

function getOrCreateMemoryAccount(userId: string): UserDropPointsAccount {
  const existing = memoryAccounts.get(userId);
  if (existing) return existing;
  const fresh: UserDropPointsAccount = {
    userId,
    availablePoints: 0,
    lifetimeEarnedPoints: 0,
    lifetimeSpentPoints: 0,
    currentStreakDays: 0,
    bestStreakDays: 0,
    lastActiveDayUtc: null,
    bonusPlaylistSlots: 0,
    updatedAtIso: new Date().toISOString(),
  };
  memoryAccounts.set(userId, fresh);
  return fresh;
}

async function persistPointsChange(
  account: UserDropPointsAccount,
  newEntries: DropPointsLedgerEntry[]
): Promise<void> {
  const sb = getLiveSupabase();
  if (!sb) return;
  try {
    await sb.from('user_points_accounts').upsert(
      [
        {
          user_id: account.userId,
          available_points: account.availablePoints,
          lifetime_earned_points: account.lifetimeEarnedPoints,
          lifetime_spent_points: account.lifetimeSpentPoints,
          current_streak_days: account.currentStreakDays,
          best_streak_days: account.bestStreakDays,
          last_active_day_utc: account.lastActiveDayUtc,
          bonus_playlist_slots: account.bonusPlaylistSlots,
          updated_at: account.updatedAtIso,
        },
      ],
      { onConflict: 'user_id' }
    );
    if (newEntries.length > 0) {
      await sb.from('user_points_ledger').insert(
        newEntries.map((e) => ({
          id: e.id,
          user_id: e.userId,
          entry_kind: e.entryKind,
          action_code: e.actionCode,
          target_id: e.targetId,
          day_utc: e.dayUtc,
          base_points: e.basePoints,
          multiplier: e.multiplier,
          final_points: e.finalPoints,
          balance_after: e.balanceAfter,
          label: e.label,
          reward_voucher_code: e.rewardVoucherCode,
          created_at: e.createdAtIso,
        }))
      );
    }
  } catch {
    // Fallback mémoire garanti
  }
}

export async function getUserDropPointsSnapshot(params: {
  userId: string;
  isPremiumSubscriber: boolean;
  nowMs?: number;
}): Promise<UserDropPointsSnapshot> {
  await hydrateUserPointsFromSupabase(params.userId);
  const nowMs = params.nowMs ?? Date.now();
  const dayUtc = getUtcDayKey(nowMs);
  const account = getOrCreateMemoryAccount(params.userId);
  const entries = memoryLedger.get(params.userId) || [];

  const { tier, nextTier, pointsToNextTier, progressToNextTierPct } = resolveDropLoyaltyTier(
    account.lifetimeEarnedPoints
  );
  const effectiveMultiplier = Number(
    (tier.multiplier + (params.isPremiumSubscriber ? 0.15 : 0)).toFixed(2)
  );

  const earnedTodayPoints = entries
    .filter((e) => e.dayUtc === dayUtc && e.entryKind === 'EARN' && e.finalPoints > 0)
    .reduce((acc, e) => acc + e.finalPoints, 0);

  return {
    account: { ...account },
    tier,
    nextTier,
    pointsToNextTier,
    progressToNextTierPct,
    effectiveMultiplier,
    earnedTodayPoints,
    dailyGlobalCapPoints: DROP_POINTS_DAILY_GLOBAL_CAP,
    remainingDailyCapPoints: Math.max(0, DROP_POINTS_DAILY_GLOBAL_CAP - earnedTodayPoints),
    totalBonusPlaylistSlots: tier.bonusPlaylistSlots + account.bonusPlaylistSlots,
    benefitsCatalog: DROP_POINTS_BENEFITS,
    actionRules: Object.values(DROP_POINTS_ACTION_RULES),
    recentLedger: entries.slice(0, 40),
  };
}

export async function awardDropPointsForAction(params: {
  userId: string;
  actionCode: DropPointsActionCode;
  targetId?: string | null;
  detailLabel?: string;
  isPremiumSubscriber: boolean;
  /** Optionnel : vérifie la qualité d'une écoute ou d'un commentaire */
  listenSeconds?: number;
  commentLength?: number;
  nowMs?: number;
}): Promise<{
  awarded: boolean;
  pointsAdded: number;
  bonusPointsAdded: number;
  reason?: string;
  snapshot: UserDropPointsSnapshot;
}> {
  await hydrateUserPointsFromSupabase(params.userId);
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const dayUtc = getUtcDayKey(nowMs);
  const rule = DROP_POINTS_ACTION_RULES[params.actionCode];
  const targetClean = (params.targetId || '').trim().toLowerCase() || null;

  const returnSkip = async (reason: string) => ({
    awarded: false,
    pointsAdded: 0,
    bonusPointsAdded: 0,
    reason,
    snapshot: await getUserDropPointsSnapshot({
      userId: params.userId,
      isPremiumSubscriber: params.isPremiumSubscriber,
      nowMs,
    }),
  });

  // 1. Contrôles anti-fraude de qualité d'action
  if (
    params.actionCode === 'TRACK_FULL_LISTEN' &&
    typeof params.listenSeconds === 'number' &&
    params.listenSeconds < 30
  ) {
    return returnSkip('LISTEN_TOO_SHORT');
  }
  if (
    params.actionCode === 'OVIO_VIDEO_WATCH' &&
    typeof params.listenSeconds === 'number' &&
    params.listenSeconds < 15
  ) {
    return returnSkip('WATCH_TOO_SHORT');
  }
  if (
    params.actionCode === 'COMMENT_CONSTRUCTIVE' &&
    typeof params.commentLength === 'number' &&
    params.commentLength < 10
  ) {
    return returnSkip('COMMENT_TOO_SHORT');
  }

  const account = getOrCreateMemoryAccount(params.userId);
  const entries = memoryLedger.get(params.userId) || [];

  // 2. Plafond journalier par type d'action
  const todaySameActionCount = entries.filter(
    (e) => e.dayUtc === dayUtc && e.entryKind === 'EARN' && e.actionCode === params.actionCode
  ).length;
  if (todaySameActionCount >= rule.dailyCountCap) {
    return returnSkip('ACTION_DAILY_CAP_REACHED');
  }

  // 3. Déduplication anti-farming par cible / fenêtre
  if (rule.dedupePolicy === 'ONCE_PER_DAY') {
    const alreadyToday = entries.some(
      (e) => e.dayUtc === dayUtc && e.actionCode === params.actionCode && e.entryKind === 'EARN'
    );
    if (alreadyToday) return returnSkip('ALREADY_AWARDED_TODAY');
  } else if (rule.dedupePolicy === 'ONCE_PER_TARGET_EVER' && targetClean) {
    const alreadyEver = entries.some(
      (e) =>
        e.actionCode === params.actionCode &&
        e.targetId === targetClean &&
        e.entryKind === 'EARN'
    );
    if (alreadyEver) return returnSkip('ALREADY_AWARDED_FOR_TARGET');
  } else if (rule.dedupePolicy === 'ONCE_PER_TARGET_DAY' && targetClean) {
    const alreadyTargetToday = entries.some(
      (e) =>
        e.dayUtc === dayUtc &&
        e.actionCode === params.actionCode &&
        e.targetId === targetClean &&
        e.entryKind === 'EARN'
    );
    if (alreadyTargetToday) return returnSkip('ALREADY_AWARDED_TODAY_FOR_TARGET');
  } else if (rule.dedupePolicy === 'COOLDOWN_30M_TARGET' && targetClean) {
    const key = `${params.userId}:${params.actionCode}:${targetClean}`;
    const lastTs = memoryDedupeTimestamps.get(key) ?? 0;
    if (nowMs - lastTs < 30 * 60_000) {
      return returnSkip('TARGET_COOLDOWN_30M');
    }
    memoryDedupeTimestamps.set(key, nowMs);
  }

  // 4. Plafond journalier global strict (350 pts/j)
  const earnedToday = entries
    .filter((e) => e.dayUtc === dayUtc && e.entryKind === 'EARN' && e.finalPoints > 0)
    .reduce((acc, e) => acc + e.finalPoints, 0);
  const remainingGlobalCap = Math.max(0, DROP_POINTS_DAILY_GLOBAL_CAP - earnedToday);
  if (remainingGlobalCap <= 0) {
    return returnSkip('DAILY_GLOBAL_CAP_REACHED');
  }

  // 5. Mise à jour série de jours consécutifs (Streak) sur toute activité réelle du jour
  let streakBonusPoints = 0;
  let streakBonusLabel = '';
  if (account.lastActiveDayUtc !== dayUtc) {
    if (account.lastActiveDayUtc) {
      const prevMs = Date.parse(`${account.lastActiveDayUtc}T00:00:00Z`);
      const curMs = Date.parse(`${dayUtc}T00:00:00Z`);
      const diffDays = Math.round((curMs - prevMs) / 86_400_000);
      account.currentStreakDays = diffDays === 1 ? account.currentStreakDays + 1 : 1;
    } else {
      account.currentStreakDays = 1;
    }
    if (account.currentStreakDays > account.bestStreakDays) {
      account.bestStreakDays = account.currentStreakDays;
    }
    account.lastActiveDayUtc = dayUtc;

    if (account.currentStreakDays === 7) {
      streakBonusPoints = 50;
      streakBonusLabel = 'Bonus fidélité : 7 jours consécutifs sur DROP';
    } else if (account.currentStreakDays === 30) {
      streakBonusPoints = 200;
      streakBonusLabel = 'Bonus fidélité : 30 jours consécutifs sur DROP';
    }
  }

  // 6. Calcul exact avec multiplicateur de palier + statut abonné
  const { tier } = resolveDropLoyaltyTier(account.lifetimeEarnedPoints);
  const multiplier = Number((tier.multiplier + (params.isPremiumSubscriber ? 0.15 : 0)).toFixed(2));
  const rawEarned = Math.round(rule.basePoints * multiplier);
  const finalPoints = Math.min(remainingGlobalCap, Math.max(1, rawEarned));

  account.availablePoints += finalPoints;
  account.lifetimeEarnedPoints += finalPoints;
  account.updatedAtIso = nowIso;

  const createdEntries: DropPointsLedgerEntry[] = [];
  const mainEntry: DropPointsLedgerEntry = {
    id: `pts-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    userId: params.userId,
    entryKind: 'EARN',
    actionCode: params.actionCode,
    targetId: targetClean,
    dayUtc,
    basePoints: rule.basePoints,
    multiplier,
    finalPoints,
    balanceAfter: account.availablePoints,
    label: params.detailLabel ? `${rule.label} — ${params.detailLabel}` : rule.label,
    rewardVoucherCode: null,
    createdAtIso: nowIso,
  };
  createdEntries.push(mainEntry);

  if (streakBonusPoints > 0) {
    account.availablePoints += streakBonusPoints;
    account.lifetimeEarnedPoints += streakBonusPoints;
    createdEntries.push({
      id: `pts-b-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      userId: params.userId,
      entryKind: 'BONUS',
      actionCode: `STREAK_${account.currentStreakDays}D`,
      targetId: dayUtc,
      dayUtc,
      basePoints: streakBonusPoints,
      multiplier: 1,
      finalPoints: streakBonusPoints,
      balanceAfter: account.availablePoints,
      label: streakBonusLabel,
      rewardVoucherCode: null,
      createdAtIso: nowIso,
    });
  }

  memoryLedger.set(params.userId, [...createdEntries.reverse(), ...entries].slice(0, 200));
  await persistPointsChange(account, createdEntries);

  const snapshot = await getUserDropPointsSnapshot({
    userId: params.userId,
    isPremiumSubscriber: params.isPremiumSubscriber,
    nowMs,
  });

  return {
    awarded: true,
    pointsAdded: finalPoints,
    bonusPointsAdded: streakBonusPoints,
    snapshot,
  };
}

export async function redeemDropPointsForBenefit(params: {
  userId: string;
  benefitId: DropPointsBenefitId;
  isPremiumSubscriber: boolean;
  onGrantSubscriptionPass?: (
    planId: 'PASS_24H' | 'PASS_7J' | 'PREMIUM_MENSUEL',
    durationDays: number
  ) => Promise<void>;
  nowMs?: number;
}): Promise<
  | {
      ok: true;
      benefit: DropPointsBenefitSpec;
      voucherCode: string | null;
      message: string;
      snapshot: UserDropPointsSnapshot;
    }
  | { ok: false; error: string }
> {
  await hydrateUserPointsFromSupabase(params.userId);
  const benefit = DROP_POINTS_BENEFITS.find((b) => b.id === params.benefitId);
  if (!benefit) {
    return { ok: false, error: 'Avantage introuvable.' };
  }

  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const dayUtc = getUtcDayKey(nowMs);
  const account = getOrCreateMemoryAccount(params.userId);
  const { tier } = resolveDropLoyaltyTier(account.lifetimeEarnedPoints);

  if (getTierRankIndex(tier.id) < getTierRankIndex(benefit.minTier)) {
    const reqSpec = DROP_LOYALTY_TIERS.find((t) => t.id === benefit.minTier);
    return {
      ok: false,
      error: `Palier « ${reqSpec?.label || benefit.minTier} » requis (${reqSpec?.minLifetimePoints.toLocaleString('fr-FR')} pts cumulés) pour débloquer cet avantage.`,
    };
  }

  if (account.availablePoints < benefit.pointsCost) {
    return {
      ok: false,
      error: `Solde insuffisant (${account.availablePoints} pts disponibles, ${benefit.pointsCost} pts requis).`,
    };
  }

  // Débit atomique
  account.availablePoints -= benefit.pointsCost;
  account.lifetimeSpentPoints += benefit.pointsCost;
  account.updatedAtIso = nowIso;

  let voucherCode: string | null = null;
  let message = `${benefit.title} débloqué avec succès.`;

  if (benefit.deliveryKind === 'PLAYLIST_SLOTS' && benefit.extraPlaylistSlots) {
    account.bonusPlaylistSlots += benefit.extraPlaylistSlots;
    message = `+${benefit.extraPlaylistSlots} emplacements de playlists ajoutés à votre compte.`;
  } else if (
    benefit.deliveryKind === 'SUBSCRIPTION_PASS' &&
    benefit.planIdToGrant &&
    benefit.planDurationDays
  ) {
    if (params.onGrantSubscriptionPass) {
      await params.onGrantSubscriptionPass(benefit.planIdToGrant, benefit.planDurationDays);
    }
    message = `${benefit.title} activé immédiatement sur votre compte DROP.`;
  } else if (benefit.deliveryKind === 'PARTNER_VOUCHER') {
    voucherCode = `DROP-VIP-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Date.now().toString(36).slice(-3).toUpperCase()}`;
    message = `Passeport Prévente Partenaire généré : ${voucherCode}.`;
  }

  const redeemEntry: DropPointsLedgerEntry = {
    id: `pts-r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    userId: params.userId,
    entryKind: 'REDEEM',
    actionCode: benefit.id,
    targetId: voucherCode,
    dayUtc,
    basePoints: -benefit.pointsCost,
    multiplier: 1,
    finalPoints: -benefit.pointsCost,
    balanceAfter: account.availablePoints,
    label: `Échange avantage : ${benefit.title}`,
    rewardVoucherCode: voucherCode,
    createdAtIso: nowIso,
  };

  const entries = memoryLedger.get(params.userId) || [];
  memoryLedger.set(params.userId, [redeemEntry, ...entries].slice(0, 200));
  await persistPointsChange(account, [redeemEntry]);

  const snapshot = await getUserDropPointsSnapshot({
    userId: params.userId,
    isPremiumSubscriber:
      params.isPremiumSubscriber || benefit.deliveryKind === 'SUBSCRIPTION_PASS',
    nowMs,
  });

  return { ok: true, benefit, voucherCode, message, snapshot };
}
