import crypto from 'node:crypto';
import { getServerEnv } from '../config/env.js';
import {
  UNIFIED_PLANS,
  isValidPaidPlanId,
  type UnifiedPlanId,
} from '../../src/shared/constants/plans.config.js';
import { validateGabonMobileMoneyPhone } from '../../src/features/payments/services/payment-gateway.service.js';
import {
  flushUserSubscriptionPersistence,
  grantPaidSubscriptionAtomic,
  withExclusiveLock,
  type ServerSubscription,
} from './acidTokenEconomy.service.js';
import {
  loadPaymentTransactionByIdemFromSupabase,
  loadPaymentTransactionByRefFromSupabase,
  persistPaymentTransactionToSupabase,
} from './betaCloudPersistence.service.js';

export type PaymentProviderKind = 'AIRTEL_MONEY' | 'MOOV_MONEY' | 'SINGPAY' | 'CARD' | 'SANDBOX';

export interface ServerPaymentTransaction {
  id: string;
  idempotencyKey: string;
  userId: string;
  planId: Exclude<UnifiedPlanId, 'FREE'>;
  provider: PaymentProviderKind;
  providerTxnRef: string;
  amountCentimes: number;
  amountFcfa: number;
  phoneMasked: string;
  status: 'PENDING' | 'CONFIRMED' | 'FAILED' | 'EXPIRED';
  isSandboxMode: boolean;
  createdAtIso: string;
  confirmedAtIso?: string;
}

const transactionsById = new Map<string, ServerPaymentTransaction>();
const transactionsByIdem = new Map<string, ServerPaymentTransaction>();
const transactionsByRef = new Map<string, ServerPaymentTransaction>();
const processedWebhookNonces = new Set<string>();

function maskPhoneNumber(normalized: string): string {
  if (normalized.length < 6) return '***';
  return `${normalized.slice(0, 8)} ** ** ${normalized.slice(-2)}`;
}

/**
 * Initie une transaction Mobile Money côté serveur (statut PENDING jusqu'à webhook signé HMAC).
 * En mode SANDBOX (strictement interdit en production par env.ts), renvoie explicitement isSandboxMode: true.
 */
export async function initiateServerMobileMoneyPayment(params: {
  userId: string;
  planId: string;
  operator: 'AIRTEL_MONEY' | 'MOOV_MONEY' | 'CARD';
  phone?: string;
  idempotencyKey: string;
  tokensAmount?: number;
}): Promise<
  | { success: true; duplicate: boolean; transaction: ServerPaymentTransaction }
  | { success: false; error: string }
> {
  if (params.tokensAmount && params.tokensAmount > 0) {
    return {
      success: false,
      error: 'Règle Anti-Hybride : impossible de mélanger Mobile Money et Jetons.',
    };
  }
  if (!isValidPaidPlanId(params.planId)) {
    return { success: false, error: 'Offre d’abonnement invalide.' };
  }
  const validatedPlanId = params.planId;
  if (!params.idempotencyKey || params.idempotencyKey.trim().length < 6) {
    return { success: false, error: 'Clé d’idempotence obligatoire.' };
  }

  let maskedPhone = 'CARTE-BANCAIRE';
  if (params.operator === 'AIRTEL_MONEY' || params.operator === 'MOOV_MONEY') {
    const check = validateGabonMobileMoneyPhone(
      params.phone || '',
      params.operator === 'AIRTEL_MONEY' ? 'AIRTEL' : 'MOOV'
    );
    if (!check.isValid) {
      return { success: false, error: check.error || 'Numéro Mobile Money gabonais invalide.' };
    }
    maskedPhone = maskPhoneNumber(check.normalizedPhone);
  }

  return withExclusiveLock(`pay-init:${params.userId}:${params.idempotencyKey}`, async () => {
    let existing = transactionsByIdem.get(params.idempotencyKey);
    if (!existing) {
      const loaded = await loadPaymentTransactionByIdemFromSupabase(params.idempotencyKey);
      if (loaded) {
        existing = {
          id: loaded.id,
          idempotencyKey: loaded.idempotencyKey,
          userId: loaded.userId,
          planId: loaded.planId as Exclude<UnifiedPlanId, 'FREE'>,
          provider: loaded.provider as PaymentProviderKind,
          providerTxnRef: loaded.providerTxnRef,
          amountCentimes: loaded.amountCentimes,
          amountFcfa: Math.round(loaded.amountCentimes / 100),
          phoneMasked: loaded.phoneMasked,
          status: loaded.status as ServerPaymentTransaction['status'],
          isSandboxMode: loaded.provider === 'SANDBOX',
          createdAtIso: loaded.createdAtIso,
          confirmedAtIso: loaded.confirmedAtIso,
        };
        transactionsById.set(existing.id, existing);
        transactionsByIdem.set(existing.idempotencyKey, existing);
        transactionsByRef.set(existing.providerTxnRef, existing);
      }
    }
    if (existing) {
      if (existing.userId !== params.userId) {
        return { success: false, error: 'Clé d’idempotence déjà utilisée.' };
      }
      return { success: true, duplicate: true, transaction: { ...existing } };
    }

    const env = getServerEnv();
    const isTestRun = process.env.VITEST === 'true' || process.env.NODE_ENV === 'test';
    if (
      !isTestRun &&
      env.isProduction &&
      env.paymentProvider === 'SINGPAY' &&
      !process.env.SINGPAY_CLIENT_ID
    ) {
      return {
        success: false,
        error:
          'DROP est actuellement en Bêta Fermée : les paiements Mobile Money SingPay seront activés à l’ouverture commerciale. Utilisez vos Jetons DROP ou demandez un accès Premium Bêta à l’équipe.',
      };
    }

    const spec = UNIFIED_PLANS[validatedPlanId];
    const isSandboxMode = env.paymentProvider === 'SANDBOX' && !env.isProduction;

    const tx: ServerPaymentTransaction = {
      id: crypto.randomUUID(),
      idempotencyKey: params.idempotencyKey,
      userId: params.userId,
      planId: validatedPlanId,
      provider: isSandboxMode ? 'SANDBOX' : params.operator,
      providerTxnRef: `DROP-${params.operator.slice(0, 3)}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      amountCentimes: spec.priceCentimes,
      amountFcfa: spec.priceFcfa,
      phoneMasked: maskedPhone,
      status: 'PENDING',
      isSandboxMode,
      createdAtIso: new Date().toISOString(),
    };

    transactionsById.set(tx.id, tx);
    transactionsByIdem.set(tx.idempotencyKey, tx);
    transactionsByRef.set(tx.providerTxnRef, tx);
    await persistPaymentTransactionToSupabase(tx);

    return { success: true, duplicate: false, transaction: { ...tx } };
  });
}

/**
 * Calcule la signature HMAC-SHA256 attendue pour un webhook opérateur (format `timestamp.rawBody`).
 */
export function computePaymentWebhookSignature(timestampSec: number, rawBody: string): string {
  const env = getServerEnv();
  return crypto
    .createHmac('sha256', env.paymentWebhookSecret)
    .update(`${timestampSec}.${rawBody}`)
    .digest('hex');
}

/**
 * Traite un webhook de confirmation paiement avec :
 * 1. Vérification fenêtre temporelle ±300s (anti-replay)
 * 2. Vérification signature HMAC-SHA256 à temps constant (`crypto.timingSafeEqual`)
 * 3. Activation idempotente et atomique de l'abonnement
 */
export async function processVerifiedPaymentWebhook(params: {
  timestampHeader: string;
  signatureHeader: string;
  rawBody: string;
  providerTxnRef: string;
  status: 'CONFIRMED' | 'FAILED';
  nowMs?: number;
}): Promise<
  | { success: true; alreadyProcessed: boolean; transaction: ServerPaymentTransaction; subscription?: ServerSubscription }
  | { success: false; statusCode: number; error: string }
> {
  const nowSec = Math.floor((params.nowMs ?? Date.now()) / 1000);
  const ts = Number.parseInt(params.timestampHeader, 10);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > 300) {
    return {
      success: false,
      statusCode: 401,
      error: 'Horodatage webhook expiré ou invalide (protection anti-replay 300s).',
    };
  }

  const expectedSig = computePaymentWebhookSignature(ts, params.rawBody);
  const providedBuf = Buffer.from((params.signatureHeader || '').trim(), 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return {
      success: false,
      statusCode: 401,
      error: 'Signature HMAC-SHA256 du webhook invalide.',
    };
  }

  const nonceKey = `${ts}:${expectedSig}`;
  if (processedWebhookNonces.has(nonceKey)) {
    return {
      success: false,
      statusCode: 409,
      error: 'Webhook déjà traité (replay bloqué).',
    };
  }

  return withExclusiveLock(`webhook:${params.providerTxnRef}`, async () => {
    let tx = transactionsByRef.get(params.providerTxnRef);
    if (!tx) {
      const loaded = await loadPaymentTransactionByRefFromSupabase(params.providerTxnRef);
      if (loaded) {
        tx = {
          id: loaded.id,
          idempotencyKey: loaded.idempotencyKey,
          userId: loaded.userId,
          planId: loaded.planId as Exclude<UnifiedPlanId, 'FREE'>,
          provider: loaded.provider as PaymentProviderKind,
          providerTxnRef: loaded.providerTxnRef,
          amountCentimes: loaded.amountCentimes,
          amountFcfa: Math.round(loaded.amountCentimes / 100),
          phoneMasked: loaded.phoneMasked,
          status: loaded.status as ServerPaymentTransaction['status'],
          isSandboxMode: loaded.provider === 'SANDBOX',
          createdAtIso: loaded.createdAtIso,
          confirmedAtIso: loaded.confirmedAtIso,
        };
        transactionsById.set(tx.id, tx);
        transactionsByIdem.set(tx.idempotencyKey, tx);
        transactionsByRef.set(tx.providerTxnRef, tx);
      }
    }
    if (!tx) {
      return { success: false, statusCode: 404, error: 'Transaction introuvable.' };
    }

    processedWebhookNonces.add(nonceKey);

    if (tx.status === 'CONFIRMED') {
      return { success: true, alreadyProcessed: true, transaction: { ...tx } };
    }

    if (params.status === 'FAILED') {
      tx.status = 'FAILED';
      await persistPaymentTransactionToSupabase(tx);
      return { success: true, alreadyProcessed: false, transaction: { ...tx } };
    }

    tx.status = 'CONFIRMED';
    tx.confirmedAtIso = new Date(params.nowMs ?? Date.now()).toISOString();
    await persistPaymentTransactionToSupabase(tx);

    const sub = grantPaidSubscriptionAtomic({
      userId: tx.userId,
      planId: tx.planId,
      paymentTxId: tx.id,
      nowMs: params.nowMs,
    });
    await flushUserSubscriptionPersistence(sub);

    return {
      success: true,
      alreadyProcessed: false,
      transaction: { ...tx },
      subscription: sub,
    };
  });
}

export function getUserPaymentTransactions(userId: string): ServerPaymentTransaction[] {
  return Array.from(transactionsById.values())
    .filter((t) => t.userId === userId)
    .sort((a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso))
    .map((t) => ({ ...t }));
}

export function resetPaymentsForTests(): void {
  transactionsById.clear();
  transactionsByIdem.clear();
  transactionsByRef.clear();
  processedWebhookNonces.clear();
}
