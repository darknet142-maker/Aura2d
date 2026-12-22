import crypto from 'node:crypto';
import {
  UNIFIED_PLANS,
  isValidPaidPlanId,
  type UnifiedPlanId,
} from '../../src/shared/constants/plans.config.js';
import { getValidatedSessionForMission } from './proofOfListen.service.js';
import {
  executeAtomicTokenMutateRpc,
  hydrateUserEconomyFromSupabase,
  persistDailyClaimToSupabase,
  persistMissionCompletionToSupabase,
  persistTokenLedgerEntryToSupabase,
  persistUserSubscriptionToSupabase,
  persistUserWalletToSupabase,
} from './betaCloudPersistence.service.js';
import { tryAcquireDistributedRedisLock } from './distributedState.service.js';
import { enqueueCriticalServerlessWrite } from './serverlessWriteDrain.service.js';

export interface ServerUserWallet {
  userId: string;
  availableBalanceTokens: number;
  lifetimeEarnedTokens: number;
  lifetimeSpentTokens: number;
  updatedAtIso: string;
}

export interface ServerSponsorWallet {
  sponsorId: string;
  name: string;
  isVerified: boolean;
  fundedBalanceTokens: number;
  reservedCampaignTokens: number;
  remainingAvailableTokens: number;
  updatedAtIso: string;
}

export interface ServerSponsorCampaign {
  id: string;
  sponsorId: string;
  title: string;
  targetTrackId?: string;
  targetArtistName?: string;
  missionType: 'LISTEN_1_TRACK' | 'DISCOVER_ARTIST' | 'IN_APP_OPINION';
  totalBudgetTokens: number;
  distributedTokens: number;
  rewardPerMission: number;
  status: 'ACTIVE' | 'PAUSED' | 'COMPLETED';
  startsAtIso: string;
  endsAtIso: string;
}

export interface ImmutableLedgerEntry {
  readonly transactionId: string;
  readonly idempotencyKey: string;
  readonly payloadFingerprint: string;
  readonly sourceBucket: 'SYSTEM_PLATFORM' | 'SPONSOR_FUNDING' | 'CAMPAIGN_BUDGET' | 'USER_WALLET';
  readonly destinationBucket: 'SPONSOR_FUNDING' | 'CAMPAIGN_BUDGET' | 'USER_WALLET' | 'PLATFORM_REDEMPTION';
  readonly amountTokens: number;
  readonly userId?: string;
  readonly sponsorId?: string;
  readonly campaignId?: string;
  readonly reason:
    | 'FUNDING'
    | 'CAMPAIGN_RESERVE'
    | 'MISSION_REWARD'
    | 'DAILY_STREAK'
    | 'PASS_REDEMPTION'
    | 'REFUND';
  readonly referenceNote: string;
  readonly timestampIso: string;
}

export interface ServerSubscription {
  id: string;
  userId: string;
  planId: Exclude<UnifiedPlanId, 'FREE'>;
  fundingSource: 'DIRECT_PAID' | 'TOKEN_UNLOCKED';
  paymentTxId?: string;
  tokenLedgerTxId?: string;
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
  startsAtIso: string;
  expiresAtIso: string;
  offlineTrackCap: number | null;
}

// Mutex par ressource pour neutraliser TOCTOU / Race Conditions (ex: 50 requêtes concurrentes)
const activeLocks = new Map<string, Promise<void>>();

export async function withExclusiveLock<T>(lockKey: string, task: () => Promise<T> | T): Promise<T> {
  while (activeLocks.has(lockKey)) {
    await activeLocks.get(lockKey);
  }
  let releaseLocal!: () => void;
  const gate = new Promise<void>((resolve) => {
    releaseLocal = resolve;
  });
  activeLocks.set(lockKey, gate);
  let releaseDistributed: (() => Promise<void>) | null = null;
  try {
    releaseDistributed = await tryAcquireDistributedRedisLock(lockKey);
    return await task();
  } finally {
    if (releaseDistributed) {
      await releaseDistributed().catch(() => {});
    }
    activeLocks.delete(lockKey);
    releaseLocal();
  }
}

const DAILY_STREAK_SCHEDULE = [10, 15, 20, 25, 30, 40, 60] as const;

const immutableLedger: ImmutableLedgerEntry[] = [];
const idempotencyMap = new Map<string, ImmutableLedgerEntry>();
const userWallets = new Map<string, ServerUserWallet>();
const sponsorWallets = new Map<string, ServerSponsorWallet>();
const campaigns = new Map<string, ServerSponsorCampaign>();
const missionCompletions = new Set<string>(); // `${userId}:${campaignId}`
const dailyClaimsByUser = new Map<
  string,
  { lastClaimDateUtc: string; currentStreakDay: number; claimedDates: Set<string> }
>();
const userSubscriptions = new Map<string, ServerSubscription[]>();
const hydratedEconomyUserIds = new Set<string>();

/**
 * Hydrate portefeuille, abonnements, série quotidienne et missions d'un utilisateur
 * depuis Supabase lors d'un démarrage à froid Serverless (Vercel).
 */
export async function ensureUserEconomyHydrated(userId: string): Promise<void> {
  if (!userId || hydratedEconomyUserIds.has(userId)) return;
  hydratedEconomyUserIds.add(userId);
  const remote = await hydrateUserEconomyFromSupabase(userId);
  if (!remote) return;

  if (remote.wallet && !userWallets.has(userId)) {
    userWallets.set(userId, remote.wallet);
  }
  if (remote.subscriptions.length > 0 && !userSubscriptions.has(userId)) {
    userSubscriptions.set(userId, remote.subscriptions);
  }
  if (remote.dailyClaims.length > 0 && !dailyClaimsByUser.has(userId)) {
    const sorted = [...remote.dailyClaims].sort((a, b) =>
      b.claimDateUtc.localeCompare(a.claimDateUtc)
    );
    dailyClaimsByUser.set(userId, {
      lastClaimDateUtc: sorted[0].claimDateUtc,
      currentStreakDay: sorted[0].streakDay,
      claimedDates: new Set(sorted.map((c) => c.claimDateUtc)),
    });
  }
  for (const campId of remote.completedCampaignIds) {
    missionCompletions.add(`${userId}:${campId}`);
  }
}

function seedInitialSponsorsAndCampaigns() {
  if (sponsorWallets.size > 0) return;
  const nowIso = new Date().toISOString();
  const sponsors: ServerSponsorWallet[] = [
    {
      sponsorId: 'sp-sony-bugada',
      name: 'Sony Music Afrique / BUGADA',
      isVerified: true,
      fundedBalanceTokens: 250_000,
      reservedCampaignTokens: 100_000,
      remainingAvailableTokens: 150_000,
      updatedAtIso: nowIso,
    },
    {
      sponsorId: 'sp-khavap-records',
      name: 'Khavap Mawa Records',
      isVerified: true,
      fundedBalanceTokens: 150_000,
      reservedCampaignTokens: 50_000,
      remainingAvailableTokens: 100_000,
      updatedAtIso: nowIso,
    },
  ];
  for (const s of sponsors) sponsorWallets.set(s.sponsorId, s);

  const initialCampaigns: ServerSponsorCampaign[] = [
    {
      id: 'camp-khavap-01',
      sponsorId: 'sp-khavap-records',
      title: 'Découverte Studio — Session Ntcham',
      targetTrackId: 't-1793630114895',
      targetArtistName: 'Khavap Mawa',
      missionType: 'LISTEN_1_TRACK',
      totalBudgetTokens: 50_000,
      distributedTokens: 0,
      rewardPerMission: 50,
      status: 'ACTIVE',
      startsAtIso: '2026-01-01T00:00:00.000Z',
      endsAtIso: '2027-12-31T23:59:59.000Z',
    },
    {
      id: 'camp-chansa-02',
      sponsorId: 'sp-sony-bugada',
      title: "Découverte Tradimoderne — AKALEZE (Chans'A)",
      targetTrackId: 't-1793635636298',
      targetArtistName: "Chans'A",
      missionType: 'DISCOVER_ARTIST',
      totalBudgetTokens: 100_000,
      distributedTokens: 0,
      rewardPerMission: 75,
      status: 'ACTIVE',
      startsAtIso: '2026-01-01T00:00:00.000Z',
      endsAtIso: '2027-12-31T23:59:59.000Z',
    },
  ];
  for (const c of initialCampaigns) campaigns.set(c.id, c);
}

seedInitialSponsorsAndCampaigns();

function assertSafePositiveIntegerTokens(amount: number): void {
  if (
    typeof amount !== 'number' ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    amount > 10_000_000
  ) {
    throw new Error('Montant de jetons invalide (entier strictement positif requis).');
  }
}

function hashPayloadFingerprint(parts: unknown[]): string {
  return crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

export function getOrCreateServerUserWallet(userId: string): ServerUserWallet {
  const existing = userWallets.get(userId);
  if (existing) return { ...existing };
  const fresh: ServerUserWallet = {
    userId,
    availableBalanceTokens: 0,
    lifetimeEarnedTokens: 0,
    lifetimeSpentTokens: 0,
    updatedAtIso: new Date().toISOString(),
  };
  userWallets.set(userId, fresh);
  return { ...fresh };
}

export function getUserActiveSubscription(
  userId: string,
  nowMs = Date.now()
): ServerSubscription | null {
  const subs = userSubscriptions.get(userId) ?? [];
  for (const sub of subs) {
    if (sub.status === 'ACTIVE' && Date.parse(sub.expiresAtIso) > nowMs) {
      return { ...sub };
    }
  }
  return null;
}

export function getUserEffectivePlanId(
  userId: string,
  nowMs = Date.now(),
  role?: string
): UnifiedPlanId {
  if (role === 'ADMIN') return 'PREMIUM_MENSUEL';
  const active = getUserActiveSubscription(userId, nowMs);
  return active ? active.planId : 'FREE';
}

export function grantPaidSubscriptionAtomic(params: {
  userId: string;
  planId: Exclude<UnifiedPlanId, 'FREE'>;
  paymentTxId: string;
  nowMs?: number;
}): ServerSubscription {
  const nowMs = params.nowMs ?? Date.now();
  const spec = UNIFIED_PLANS[params.planId];
  const sub: ServerSubscription = {
    id: crypto.randomUUID(),
    userId: params.userId,
    planId: params.planId,
    fundingSource: 'DIRECT_PAID',
    paymentTxId: params.paymentTxId,
    status: 'ACTIVE',
    startsAtIso: new Date(nowMs).toISOString(),
    expiresAtIso: new Date(nowMs + spec.durationDays * 86_400_000).toISOString(),
    offlineTrackCap: spec.offlineTrackCap,
  };
  const list = userSubscriptions.get(params.userId) ?? [];
  list.unshift(sub);
  userSubscriptions.set(params.userId, list);
  enqueueCriticalServerlessWrite(
    'economy.grant_paid_subscription',
    persistUserSubscriptionToSupabase(sub)
  );
  return { ...sub };
}

export async function flushUserSubscriptionPersistence(sub: ServerSubscription): Promise<void> {
  await persistUserSubscriptionToSupabase(sub);
}

/**
 * Attribution manuelle Bêta Fermée d'un accès DROP Premium / Pass par un Admin,
 * persistée dans Supabase `public.user_subscriptions`.
 */
export async function adminGrantBetaSubscriptionAtomic(params: {
  userId: string;
  planId: Exclude<UnifiedPlanId, 'FREE'>;
  durationDays?: number;
  nowMs?: number;
}): Promise<ServerSubscription> {
  await ensureUserEconomyHydrated(params.userId);
  const nowMs = params.nowMs ?? Date.now();
  const spec = UNIFIED_PLANS[params.planId];
  const days = Math.max(1, Math.min(365, Math.round(params.durationDays ?? spec.durationDays)));
  const sub: ServerSubscription = {
    id: crypto.randomUUID(),
    userId: params.userId,
    planId: params.planId,
    fundingSource: 'DIRECT_PAID',
    status: 'ACTIVE',
    startsAtIso: new Date(nowMs).toISOString(),
    expiresAtIso: new Date(nowMs + days * 86_400_000).toISOString(),
    offlineTrackCap: spec.offlineTrackCap,
  };
  const list = userSubscriptions.get(params.userId) ?? [];
  list.unshift(sub);
  userSubscriptions.set(params.userId, list);
  await persistUserSubscriptionToSupabase(sub);
  return { ...sub };
}

function appendImmutableLedger(params: {
  idempotencyKey: string;
  sourceBucket: ImmutableLedgerEntry['sourceBucket'];
  destinationBucket: ImmutableLedgerEntry['destinationBucket'];
  amountTokens: number;
  userId?: string;
  sponsorId?: string;
  campaignId?: string;
  reason: ImmutableLedgerEntry['reason'];
  referenceNote: string;
}): { duplicate: boolean; entry: ImmutableLedgerEntry } {
  assertSafePositiveIntegerTokens(params.amountTokens);
  const fingerprint = hashPayloadFingerprint([
    params.sourceBucket,
    params.destinationBucket,
    params.amountTokens,
    params.userId ?? null,
    params.sponsorId ?? null,
    params.campaignId ?? null,
    params.reason,
  ]);

  const existing = idempotencyMap.get(params.idempotencyKey);
  if (existing) {
    if (existing.payloadFingerprint !== fingerprint) {
      throw new Error(
        'Conflit clé d’idempotence : cette clé a déjà été utilisée avec un payload différent.'
      );
    }
    return { duplicate: true, entry: existing };
  }

  const entry: ImmutableLedgerEntry = Object.freeze({
    transactionId: crypto.randomUUID(),
    idempotencyKey: params.idempotencyKey,
    payloadFingerprint: fingerprint,
    sourceBucket: params.sourceBucket,
    destinationBucket: params.destinationBucket,
    amountTokens: params.amountTokens,
    userId: params.userId,
    sponsorId: params.sponsorId,
    campaignId: params.campaignId,
    reason: params.reason,
    referenceNote: params.referenceNote,
    timestampIso: new Date().toISOString(),
  });

  immutableLedger.push(entry);
  idempotencyMap.set(params.idempotencyKey, entry);
  enqueueCriticalServerlessWrite(
    'economy.append_token_ledger',
    persistTokenLedgerEntryToSupabase(entry)
  );
  return { duplicate: false, entry };
}

export interface ServerDailyRewardStatus {
  userId: string;
  canClaimToday: boolean;
  effectiveDay: number;
  currentStreakDay: number;
  rewardTokens: number;
  lastClaimDateUtc: string;
  msUntilNextUtcReset: number;
  availableBalanceTokens: number;
}

/**
 * État serveur autoritaire (hydraté depuis Supabase) du Voucher Quotidien & Série 7 jours.
 */
export async function getServerDailyRewardStatus(
  userId: string,
  nowMs = Date.now()
): Promise<ServerDailyRewardStatus> {
  await ensureUserEconomyHydrated(userId);
  const todayUtc = new Date(nowMs).toISOString().slice(0, 10);
  const yesterdayUtc = new Date(nowMs - 86_400_000).toISOString().slice(0, 10);
  const record = dailyClaimsByUser.get(userId) ?? {
    lastClaimDateUtc: '',
    currentStreakDay: 0,
    claimedDates: new Set<string>(),
  };

  const alreadyClaimedToday = record.claimedDates.has(todayUtc) || record.lastClaimDateUtc === todayUtc;
  let effectiveDay = 1;
  if (alreadyClaimedToday) {
    effectiveDay = Math.max(1, Math.min(7, record.currentStreakDay || 1));
  } else if (record.lastClaimDateUtc === yesterdayUtc) {
    effectiveDay = (record.currentStreakDay % 7) + 1;
  } else {
    effectiveDay = 1;
  }

  const rewardTokens = DAILY_STREAK_SCHEDULE[effectiveDay - 1] ?? 10;
  const nextMidnightUtc = Date.UTC(
    new Date(nowMs).getUTCFullYear(),
    new Date(nowMs).getUTCMonth(),
    new Date(nowMs).getUTCDate() + 1,
    0,
    0,
    0,
    0
  );
  const wallet = getOrCreateServerUserWallet(userId);

  return {
    userId,
    canClaimToday: !alreadyClaimedToday,
    effectiveDay,
    currentStreakDay: record.currentStreakDay,
    rewardTokens,
    lastClaimDateUtc: record.lastClaimDateUtc,
    msUntilNextUtcReset: Math.max(0, nextMidnightUtc - nowMs),
    availableBalanceTokens: wallet.availableBalanceTokens,
  };
}

/**
 * Réclamation quotidienne UTC serveur (immunisée contre la triche horloge client / localStorage / concurrence).
 */
export async function claimServerDailyReward(
  userId: string,
  nowMs = Date.now()
): Promise<
  | { success: true; streakDay: number; rewardTokens: number; wallet: ServerUserWallet; entry: ImmutableLedgerEntry }
  | { success: false; error: string; alreadyClaimed?: boolean }
> {
  await ensureUserEconomyHydrated(userId);
  return withExclusiveLock(`daily:${userId}`, async () => {
    const todayUtc = new Date(nowMs).toISOString().slice(0, 10);
    const yesterdayUtc = new Date(nowMs - 86_400_000).toISOString().slice(0, 10);

    const record = dailyClaimsByUser.get(userId) ?? {
      lastClaimDateUtc: '',
      currentStreakDay: 0,
      claimedDates: new Set<string>(),
    };

    if (record.claimedDates.has(todayUtc)) {
      return {
        success: false,
        alreadyClaimed: true,
        error: 'Récompense quotidienne déjà réclamée aujourd’hui (UTC serveur).',
      };
    }

    const nextStreakDay =
      record.lastClaimDateUtc === yesterdayUtc
        ? (record.currentStreakDay % 7) + 1
        : 1;
    const rewardTokens = DAILY_STREAK_SCHEDULE[nextStreakDay - 1] ?? 10;

    // Verrou ACID distribué Postgres (empêche toute double réclamation inter-lambdas)
    const rpcRes = await executeAtomicTokenMutateRpc({
      userId,
      deltaTokens: rewardTokens,
      idempotencyKey: `daily-utc:${userId}:${todayUtc}`,
      reason: 'DAILY_STREAK',
      sourceBucket: 'SYSTEM_PLATFORM',
      destinationBucket: 'USER_WALLET',
      referenceNote: `Récompense quotidienne J${nextStreakDay} (${todayUtc} UTC)`,
    });
    if (rpcRes && rpcRes.duplicate) {
      record.claimedDates.add(todayUtc);
      dailyClaimsByUser.set(userId, record);
      return {
        success: false,
        alreadyClaimed: true,
        error: 'Récompense quotidienne déjà réclamée aujourd’hui (UTC serveur).',
      };
    }

    const { entry } = appendImmutableLedger({
      idempotencyKey: `daily-utc:${userId}:${todayUtc}`,
      sourceBucket: 'SYSTEM_PLATFORM',
      destinationBucket: 'USER_WALLET',
      amountTokens: rewardTokens,
      userId,
      reason: 'DAILY_STREAK',
      referenceNote: `Récompense quotidienne J${nextStreakDay} (${todayUtc} UTC)`,
    });

    const wallet = userWallets.get(userId) ?? {
      userId,
      availableBalanceTokens: 0,
      lifetimeEarnedTokens: 0,
      lifetimeSpentTokens: 0,
      updatedAtIso: entry.timestampIso,
    };
    wallet.availableBalanceTokens =
      rpcRes && rpcRes.ok ? rpcRes.newBalance : wallet.availableBalanceTokens + rewardTokens;
    wallet.lifetimeEarnedTokens += rewardTokens;
    wallet.updatedAtIso = entry.timestampIso;
    userWallets.set(userId, wallet);

    record.lastClaimDateUtc = todayUtc;
    record.currentStreakDay = nextStreakDay;
    record.claimedDates.add(todayUtc);
    dailyClaimsByUser.set(userId, record);

    await Promise.all([
      persistTokenLedgerEntryToSupabase(entry),
      persistUserWalletToSupabase(wallet),
      persistDailyClaimToSupabase({
        userId,
        claimDateUtc: todayUtc,
        streakDay: nextStreakDay,
        rewardTokens,
        ledgerTxId: entry.transactionId,
        claimedAtIso: entry.timestampIso,
      }),
    ]);

    return { success: true, streakDay: nextStreakDay, rewardTokens, wallet: { ...wallet }, entry };
  });
}

/**
 * Validation atomique de mission sponsorisée :
 * - Exige un Proof-of-Listen validé côté serveur pour LISTEN_1_TRACK / DISCOVER_ARTIST
 * - Protégé par verrou exclusif contre les 50 requêtes parallèles (zero double-credit)
 */
export async function completeServerSponsoredMission(params: {
  userId: string;
  campaignId: string;
  playbackSessionId?: string;
  opinionText?: string;
}): Promise<
  | { success: true; rewardTokens: number; wallet: ServerUserWallet; entry: ImmutableLedgerEntry }
  | { success: false; error: string; alreadyRewarded?: boolean }
> {
  return withExclusiveLock(`mission:${params.campaignId}`, () =>
    withExclusiveLock(`wallet:${params.userId}`, async () => {
      const compKey = `${params.userId}:${params.campaignId}`;
      if (missionCompletions.has(compKey)) {
        return {
          success: false,
          alreadyRewarded: true,
          error: 'Mission déjà accomplie et récompensée pour cet utilisateur.',
        };
      }

      const camp = campaigns.get(params.campaignId);
      if (!camp) {
        return { success: false, error: 'Campagne sponsorisée introuvable.' };
      }
      if (camp.status !== 'ACTIVE') {
        return { success: false, error: 'Cette campagne n’est plus active.' };
      }
      if (camp.totalBudgetTokens - camp.distributedTokens < camp.rewardPerMission) {
        camp.status = 'COMPLETED';
        return { success: false, error: 'Budget de campagne épuisé.' };
      }

      if (camp.missionType === 'LISTEN_1_TRACK' || camp.missionType === 'DISCOVER_ARTIST') {
        if (!params.playbackSessionId) {
          return {
            success: false,
            error: 'Preuve d’écoute serveur (playbackSessionId) obligatoire.',
          };
        }
        const validated = getValidatedSessionForMission(params.playbackSessionId, params.userId);
        if (!validated) {
          return {
            success: false,
            error: 'Session d’écoute non validée côté serveur (< 30s réelles ou invalide).',
          };
        }
        if (camp.targetTrackId && validated.trackId !== camp.targetTrackId) {
          return {
            success: false,
            error: 'La session d’écoute ne correspond pas au titre ciblé par la campagne.',
          };
        }
      } else if (camp.missionType === 'IN_APP_OPINION') {
        if (!params.opinionText || params.opinionText.trim().length < 10) {
          return { success: false, error: 'Avis d’au moins 10 caractères requis.' };
        }
      }

      const missionIdemKey = `mission-reward:${params.campaignId}:${params.userId}`;
      const rpcRes = await executeAtomicTokenMutateRpc({
        userId: params.userId,
        deltaTokens: camp.rewardPerMission,
        idempotencyKey: missionIdemKey,
        reason: 'MISSION_REWARD',
        sourceBucket: 'CAMPAIGN_BUDGET',
        destinationBucket: 'USER_WALLET',
        referenceNote: `Mission « ${camp.title} »`,
      });
      if (rpcRes && rpcRes.duplicate) {
        missionCompletions.add(compKey);
        return {
          success: false,
          alreadyRewarded: true,
          error: 'Mission déjà accomplie et récompensée pour cet utilisateur.',
        };
      }

      const { duplicate, entry } = appendImmutableLedger({
        idempotencyKey: missionIdemKey,
        sourceBucket: 'CAMPAIGN_BUDGET',
        destinationBucket: 'USER_WALLET',
        amountTokens: camp.rewardPerMission,
        userId: params.userId,
        sponsorId: camp.sponsorId,
        campaignId: camp.id,
        reason: 'MISSION_REWARD',
        referenceNote: `Mission « ${camp.title} »`,
      });

      if (duplicate) {
        return {
          success: false,
          alreadyRewarded: true,
          error: 'Mission déjà récompensée.',
        };
      }

      camp.distributedTokens += camp.rewardPerMission;
      if (camp.distributedTokens >= camp.totalBudgetTokens) {
        camp.status = 'COMPLETED';
      }
      missionCompletions.add(compKey);

      const wallet = userWallets.get(params.userId) ?? {
        userId: params.userId,
        availableBalanceTokens: 0,
        lifetimeEarnedTokens: 0,
        lifetimeSpentTokens: 0,
        updatedAtIso: entry.timestampIso,
      };
      wallet.availableBalanceTokens =
        rpcRes && rpcRes.ok ? rpcRes.newBalance : wallet.availableBalanceTokens + camp.rewardPerMission;
      wallet.lifetimeEarnedTokens += camp.rewardPerMission;
      wallet.updatedAtIso = entry.timestampIso;
      userWallets.set(params.userId, wallet);

      await Promise.all([
        persistTokenLedgerEntryToSupabase(entry),
        persistUserWalletToSupabase(wallet),
        persistMissionCompletionToSupabase({
          userId: params.userId,
          campaignId: camp.id,
          ledgerTxId: entry.transactionId,
          playbackSessionId: params.playbackSessionId,
          rewardTokens: camp.rewardPerMission,
          completedAtIso: entry.timestampIso,
        }),
      ]);

      return {
        success: true,
        rewardTokens: camp.rewardPerMission,
        wallet: { ...wallet },
        entry,
      };
    })
  );
}

/**
 * Déblocage ATOMIQUE d'un abonnement 100 % Jetons (corrige la faille Pass Gratuit + anti-double-dépense 50 req).
 */
export async function redeemPassWithTokensAtomic(params: {
  userId: string;
  planId: string;
  idempotencyKey: string;
  directAmountFcfa?: number;
  nowMs?: number;
}): Promise<
  | {
      success: true;
      duplicate: boolean;
      subscription: ServerSubscription;
      wallet: ServerUserWallet;
      entry: ImmutableLedgerEntry;
    }
  | { success: false; error: string }
> {
  // Règle Anti-Hybride absolue côté serveur
  if (params.directAmountFcfa && params.directAmountFcfa > 0) {
    return {
      success: false,
      error: 'Règle Anti-Hybride : le cumul monnaie réelle + jetons est strictement interdit.',
    };
  }
  if (!isValidPaidPlanId(params.planId)) {
    return { success: false, error: 'Offre d’abonnement invalide.' };
  }
  const validatedPlanId = params.planId;
  if (!params.idempotencyKey || params.idempotencyKey.trim().length < 6) {
    return { success: false, error: 'Clé d’idempotence valide requise.' };
  }

  await ensureUserEconomyHydrated(params.userId);
  return withExclusiveLock(`wallet:${params.userId}`, async () => {
    const spec = UNIFIED_PLANS[validatedPlanId];
    const tokenCost = spec.tokenCost;
    if (!tokenCost || tokenCost <= 0) {
      return { success: false, error: 'Cette offre ne peut pas être débloquée en jetons.' };
    }

    const wallet = userWallets.get(params.userId) ?? {
      userId: params.userId,
      availableBalanceTokens: 0,
      lifetimeEarnedTokens: 0,
      lifetimeSpentTokens: 0,
      updatedAtIso: new Date().toISOString(),
    };

    const existing = idempotencyMap.get(params.idempotencyKey);
    if (existing) {
      const fingerprint = hashPayloadFingerprint([
        'USER_WALLET',
        'PLATFORM_REDEMPTION',
        tokenCost,
        params.userId,
        null,
        null,
        'PASS_REDEMPTION',
      ]);
      if (existing.payloadFingerprint !== fingerprint) {
        return {
          success: false,
          error: 'Conflit clé d’idempotence : payload différent détecté.',
        };
      }
      const existingSub = (userSubscriptions.get(params.userId) ?? []).find(
        (s) => s.tokenLedgerTxId === existing.transactionId
      );
      if (existingSub) {
        return {
          success: true,
          duplicate: true,
          subscription: { ...existingSub },
          wallet: { ...wallet },
          entry: existing,
        };
      }
    }

    // Débit atomique distribué côté PostgreSQL (verrou ligne FOR UPDATE + anti-double-dépense inter-lambdas)
    const rpcDebit = await executeAtomicTokenMutateRpc({
      userId: params.userId,
      deltaTokens: -tokenCost,
      idempotencyKey: params.idempotencyKey,
      reason: 'PASS_REDEMPTION',
      sourceBucket: 'USER_WALLET',
      destinationBucket: 'PLATFORM_REDEMPTION',
      referenceNote: `Activation 100 % Jetons : ${spec.label}`,
    });
    if (rpcDebit && !rpcDebit.ok) {
      return {
        success: false,
        error: `Solde insuffisant (${rpcDebit.newBalance} JTN disponibles, ${tokenCost} JTN requis).`,
      };
    }

    if (!rpcDebit && wallet.availableBalanceTokens < tokenCost) {
      return {
        success: false,
        error: `Solde insuffisant (${wallet.availableBalanceTokens} JTN disponibles, ${tokenCost} JTN requis).`,
      };
    }

    const { entry } = appendImmutableLedger({
      idempotencyKey: params.idempotencyKey,
      sourceBucket: 'USER_WALLET',
      destinationBucket: 'PLATFORM_REDEMPTION',
      amountTokens: tokenCost,
      userId: params.userId,
      reason: 'PASS_REDEMPTION',
      referenceNote: `Activation 100 % Jetons : ${spec.label}`,
    });

    wallet.availableBalanceTokens =
      rpcDebit && rpcDebit.ok ? rpcDebit.newBalance : wallet.availableBalanceTokens - tokenCost;
    wallet.lifetimeSpentTokens += tokenCost;
    wallet.updatedAtIso = entry.timestampIso;
    userWallets.set(params.userId, wallet);

    const nowMs = params.nowMs ?? Date.now();
    const sub: ServerSubscription = {
      id: crypto.randomUUID(),
      userId: params.userId,
      planId: validatedPlanId,
      fundingSource: 'TOKEN_UNLOCKED',
      tokenLedgerTxId: entry.transactionId,
      status: 'ACTIVE',
      startsAtIso: new Date(nowMs).toISOString(),
      expiresAtIso: new Date(nowMs + spec.durationDays * 86_400_000).toISOString(),
      offlineTrackCap: spec.offlineTrackCap,
    };

    const list = userSubscriptions.get(params.userId) ?? [];
    list.unshift(sub);
    userSubscriptions.set(params.userId, list);

    await Promise.all([
      persistTokenLedgerEntryToSupabase(entry),
      persistUserWalletToSupabase(wallet),
      persistUserSubscriptionToSupabase(sub),
    ]);

    return {
      success: true,
      duplicate: false,
      subscription: { ...sub },
      wallet: { ...wallet },
      entry,
    };
  });
}

export async function adminFundSponsorAtomic(params: {
  sponsorId: string;
  amountTokens: number;
  idempotencyKey: string;
  note?: string;
}): Promise<{ success: true; sponsor: ServerSponsorWallet; entry: ImmutableLedgerEntry } | { success: false; error: string }> {
  return withExclusiveLock(`sponsor:${params.sponsorId}`, () => {
    const sp = sponsorWallets.get(params.sponsorId);
    if (!sp) return { success: false, error: 'Sponsor introuvable.' };
    try {
      const { duplicate, entry } = appendImmutableLedger({
        idempotencyKey: params.idempotencyKey,
        sourceBucket: 'SYSTEM_PLATFORM',
        destinationBucket: 'SPONSOR_FUNDING',
        amountTokens: params.amountTokens,
        sponsorId: params.sponsorId,
        reason: 'FUNDING',
        referenceNote: params.note || `Financement vérifié ${sp.name}`,
      });
      if (!duplicate) {
        sp.fundedBalanceTokens += params.amountTokens;
        sp.remainingAvailableTokens += params.amountTokens;
        sp.updatedAtIso = entry.timestampIso;
      }
      return { success: true, sponsor: { ...sp }, entry };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Erreur financement' };
    }
  });
}

export function listActiveCampaigns(status?: ServerSponsorCampaign['status']): ServerSponsorCampaign[] {
  const all = Array.from(campaigns.values());
  return status ? all.filter((c) => c.status === status) : all;
}

export function getUserLedgerEntries(userId: string, limit = 50): ImmutableLedgerEntry[] {
  return immutableLedger
    .filter((e) => e.userId === userId)
    .slice(-Math.min(200, Math.max(1, limit)))
    .reverse();
}

export function getAdminLedgerEntries(limit = 100): ImmutableLedgerEntry[] {
  return immutableLedger.slice(-Math.min(200, Math.max(1, limit))).reverse();
}

export function getUserSubscriptionsList(userId: string): ServerSubscription[] {
  return (userSubscriptions.get(userId) ?? []).map((s) => ({ ...s }));
}

export function resetTokenEconomyForTests(): void {
  immutableLedger.length = 0;
  idempotencyMap.clear();
  userWallets.clear();
  sponsorWallets.clear();
  campaigns.clear();
  missionCompletions.clear();
  dailyClaimsByUser.clear();
  userSubscriptions.clear();
  hydratedEconomyUserIds.clear();
  seedInitialSponsorsAndCampaigns();
}
