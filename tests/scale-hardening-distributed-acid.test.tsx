import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import { resetAuthStoreForTests } from '../server/services/authStore.service';
import {
  banIpAddress,
  resetAuthRevocationsForTests,
  revokeUserSessionsNow,
} from '../server/middleware/auth';
import {
  checkDistributedRateLimit,
  hashIpForStorage,
  resetDistributedStateForTests,
} from '../server/services/distributedState.service';
import { redactSensitiveFields } from '../server/observability/structuredLogger';
import {
  claimServerDailyReward,
  resetTokenEconomyForTests,
} from '../server/services/acidTokenEconomy.service';
import {
  initiateServerMobileMoneyPayment,
  resetPaymentsForTests,
} from '../server/services/paymentGateway.service';
import { resetSocialFeedServerForTests } from '../server/services/socialFeedServer.service';

describe('Phase 1 Production-Scale Hardening (Distributed State, ACID, Observability, Cursor Pagination)', () => {
  beforeEach(() => {
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    resetDistributedStateForTests();
    resetTokenEconomyForTests();
    resetPaymentsForTests();
    resetSocialFeedServerForTests();
  });

  it('attaches x-request-id on every response and exposes infra readiness on /api/health', async () => {
    const app = createDropApiApp();
    const res = await request(app).get('/api/health').set('x-request-id', 'trace-scale-001');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBe('trace-scale-001');
    expect(res.body.status).toBe('ok');
    expect(res.body.infra).toEqual(
      expect.objectContaining({
        redisConfigured: expect.any(Boolean),
        supabaseAdminConfigured: expect.any(Boolean),
        sentryConfigured: expect.any(Boolean),
        r2StorageConfigured: expect.any(Boolean),
        paymentsLiveConfigured: expect.any(Boolean),
      })
    );
  });

  it('redacts sensitive fields in structured logs and accepts client crash telemetry on /api/telemetry/client-error', async () => {
    const redacted = redactSensitiveFields({
      password: 'secret-password',
      accessToken: 'eyJ.fake.jwt',
      email: 'user@drop.ga',
      phoneNumber: '+24174000000',
      route: '/react',
      retryCount: 2,
    });
    expect(redacted).toEqual({
      password: '[REDACTED]',
      accessToken: '[REDACTED]',
      email: '[REDACTED]',
      phoneNumber: '[REDACTED]',
      route: '/react',
      retryCount: 2,
    });

    const app = createDropApiApp();
    const res = await request(app).post('/api/telemetry/client-error').send({
      scope: 'ReactStudio',
      message: 'AudioContext failed to resume',
      stack: 'Error: AudioContext\n at Studio.tsx:42',
      route: '/react',
    });

    expect(res.status).toBe(202);
    expect(res.body.status).toBe('accepted');
    expect(typeof res.body.requestId).toBe('string');
  });

  it('enforces distributed rate limiting deterministically and hashes IPs without exposing raw addresses', async () => {
    const params = { namespace: 'test', key: 'rl-bucket', maxRequests: 3, windowSec: 60 };
    const r1 = await checkDistributedRateLimit(params);
    const r2 = await checkDistributedRateLimit(params);
    const r3 = await checkDistributedRateLimit(params);
    const r4 = await checkDistributedRateLimit(params);

    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(2);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(true);
    expect(r3.remaining).toBe(0);
    expect(r4.allowed).toBe(false);
    expect(r4.resetAfterSec).toBeGreaterThan(0);

    const ipHash = hashIpForStorage('41.158.12.99');
    expect(ipHash).toHaveLength(32);
    expect(ipHash).not.toContain('41.158');
  });

  it('revokes user sessions and blocks banned IPs across protected endpoints', async () => {
    const app = createDropApiApp();
    const reg = await request(app).post('/api/auth/register').send({
      email: 'scale.sec@drop.test',
      password: 'Password123!',
      displayName: 'Scale Sec',
    });
    expect(reg.status).toBe(201);
    const token = reg.body.accessToken as string;
    const userId = reg.body.user.id as string;

    const okBefore = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(okBefore.status).toBe(200);

    revokeUserSessionsNow(userId);
    const blockedAfterRevoke = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(blockedAfterRevoke.status).toBe(403);

    banIpAddress('127.0.0.1', 3600_000);
    const blockedIp = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect([401, 403]).toContain(blockedIp.status);
  });

  it('paginates /api/feed/posts deterministically via cursor without duplicates or gaps', async () => {
    const app = createDropApiApp();
    const reg = await request(app).post('/api/auth/register').send({
      email: 'cursor.author@drop.test',
      password: 'Password123!',
      displayName: 'Cursor Author',
    });
    expect(reg.status).toBe(201);
    const token = reg.body.accessToken as string;

    for (let i = 1; i <= 5; i += 1) {
      const created = await request(app)
        .post('/api/feed/posts')
        .set('Authorization', `Bearer ${token}`)
        .send({
          post: {
            id: `post-cursor-00${i}`,
            authorName: 'Cursor Author',
            caption: `Publication de test curseur #${i}`,
            trackId: `trk-${i}`,
            trackTitle: `Morceau ${i}`,
            artistName: 'Artiste Test',
          },
        });
      expect(created.status).toBe(201);
      await new Promise((r) => setTimeout(r, 8));
    }

    const page1 = await request(app).get('/api/feed/posts?limit=2');
    expect(page1.status).toBe(200);
    expect(page1.body.posts).toHaveLength(2);
    expect(page1.body.hasMore).toBe(true);
    expect(typeof page1.body.nextCursor).toBe('string');

    const page2 = await request(app).get(
      `/api/feed/posts?limit=2&cursor=${encodeURIComponent(page1.body.nextCursor as string)}`
    );
    expect(page2.status).toBe(200);
    expect(page2.body.posts).toHaveLength(2);
    expect(page2.body.hasMore).toBe(true);

    const page3 = await request(app).get(
      `/api/feed/posts?limit=2&cursor=${encodeURIComponent(page2.body.nextCursor as string)}`
    );
    expect(page3.status).toBe(200);
    expect(page3.body.posts).toHaveLength(1);
    expect(page3.body.hasMore).toBe(false);
    expect(page3.body.nextCursor).toBeNull();

    const allIds = [
      ...page1.body.posts.map((p: { id: string }) => p.id),
      ...page2.body.posts.map((p: { id: string }) => p.id),
      ...page3.body.posts.map((p: { id: string }) => p.id),
    ];
    expect(new Set(allIds).size).toBe(5);
  });

  it('prevents double daily reward claims and enforces payment initiation idempotency asynchronously', async () => {
    const first = await claimServerDailyReward('usr-acid-001');
    expect(first.success).toBe(true);
    if (first.success) {
      expect(first.rewardTokens).toBeGreaterThan(0);
    }

    const duplicate = await claimServerDailyReward('usr-acid-001');
    expect(duplicate.success).toBe(false);
    if (!duplicate.success) {
      expect(duplicate.alreadyClaimed).toBe(true);
    }

    const p1 = await initiateServerMobileMoneyPayment({
      userId: 'usr-acid-001',
      planId: 'PREMIUM_MENSUEL',
      operator: 'AIRTEL_MONEY',
      phone: '+24174000001',
      idempotencyKey: 'idem-scale-001',
    });
    const p2 = await initiateServerMobileMoneyPayment({
      userId: 'usr-acid-001',
      planId: 'PREMIUM_MENSUEL',
      operator: 'AIRTEL_MONEY',
      phone: '+24174000001',
      idempotencyKey: 'idem-scale-001',
    });
    expect(p1.success).toBe(true);
    expect(p2.success).toBe(true);
    if (p1.success && p2.success) {
      expect(p1.duplicate).toBe(false);
      expect(p2.duplicate).toBe(true);
      expect(p1.transaction.id).toBe(p2.transaction.id);
      expect(p1.transaction.providerTxnRef).toBe(p2.transaction.providerTxnRef);
    }
  });
});
