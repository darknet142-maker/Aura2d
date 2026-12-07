// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import {
  resetAuthRevocationsForTests,
} from '../server/middleware/auth';
import {
  resetAuthStoreForTests,
  seedPrivilegedAdminForServerOrTest,
} from '../server/services/authStore.service';
import {
  resetTokenEconomyForTests,
} from '../server/services/acidTokenEconomy.service';
import {
  computePaymentWebhookSignature,
  resetPaymentsForTests,
} from '../server/services/paymentGateway.service';
import {
  issuePlaybackSession,
  resetProofOfListenForTests,
  validatePlaybackSession,
} from '../server/services/proofOfListen.service';
import { resetDownloadTicketsForTests } from '../server/services/qrDownloadServer.service';
import { computeExactIntegerRoyaltyPeriod } from '../server/services/royaltyLedgerServer.service';
import {
  sanitizeCsvCell,
  validateSafeExternalUrl,
} from '../src/shared/utils/securitySanitizers';
import {
  detectVerifiedMediaSignature,
  parseHttpByteRange,
  resolveSafeMediaPath,
} from '../server/security/fileValidation';

describe('DROP Zero-Trust Security, Auth, ACID Finance & Anti-Fraud Gate', () => {
  beforeEach(() => {
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    resetTokenEconomyForTests();
    resetPaymentsForTests();
    resetProofOfListenForTests();
    resetDownloadTicketsForTests();
  });

  it('S01.6: blocks Path Traversal (../, encoded, non-UUID) & malicious SVG/HTML uploads', async () => {
    const app = createDropApiApp();

    // Direct & encoded traversal attempts
    const r1 = await request(app).get('/api/media/..%2F..%2F.env');
    expect(r1.status).toBe(400);

    const r2 = await request(app).get('/api/media/server.ts');
    expect(r2.status).toBe(400);

    expect(resolveSafeMediaPath('/tmp/drop', '../../etc/passwd').valid).toBe(false);
    expect(resolveSafeMediaPath('/tmp/drop', 'evil.svg').valid).toBe(false);

    // SVG XSS disguised as PNG upload rejected by Magic Bytes
    const admin = seedPrivilegedAdminForServerOrTest({
      email: 'admin@drop.ga',
      password: 'AdminPassword123',
      displayName: 'Admin',
    });
    const svgPayload = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>');
    const r3 = await request(app)
      .post('/api/media/upload')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .field('kind', 'cover')
      .attach('file', svgPayload, { filename: 'cover.png', contentType: 'image/png' });
    expect(r3.status).toBe(400);
    expect(r3.body.code).toBe('UNSUPPORTED_OR_MALICIOUS_FILE');

    // Genuine PNG magic bytes accepted and assigned UUID filename
    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);
    expect(detectVerifiedMediaSignature(validPng, 'cover')?.ext).toBe('.png');
  });

  it('S01.7: parses HTTP Byte Ranges strictly (RFC 9110) and returns 416 on malformed bounds', () => {
    expect(parseHttpByteRange('bytes=0-99', 1000)).toEqual({ valid: true, start: 0, end: 99 });
    expect(parseHttpByteRange('bytes=-100', 1000)).toEqual({ valid: true, start: 900, end: 999 });
    expect(parseHttpByteRange('bytes=500-100', 1000).valid).toBe(false);
    expect(parseHttpByteRange('bytes=2000-3000', 1000).valid).toBe(false);
    expect(parseHttpByteRange('bytes=abc-def', 1000).valid).toBe(false);
  });

  it('S01.11 + S02.1-S02.7: blocks Mass Assignment (role: ADMIN), enforces RBAC & instant revocation on suspend', async () => {
    const app = createDropApiApp();

    // Mass Assignment attempt: extra "role": "ADMIN" must be rejected by Zod .strict()
    const badReg = await request(app).post('/api/auth/register').send({
      email: 'hacker@drop.ga',
      password: 'Password1234',
      displayName: 'Hacker',
      role: 'ADMIN',
    });
    expect(badReg.status).toBe(400);

    // Prototype Pollution attempt
    const protoAttack = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":"a@b.ga","password":"x","__proto__":{"isAdmin":true}}');
    expect(protoAttack.status).toBe(400);

    // Legitimate listener registration gets LISTENER role
    const reg = await request(app).post('/api/auth/register').send({
      email: 'listener@drop.ga',
      password: 'Password1234',
      displayName: 'Auditeur Libreville',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.user.role).toBe('LISTENER');
    const listenerToken = reg.body.accessToken as string;
    const listenerId = reg.body.user.id as string;

    // Listener CANNOT call admin endpoints
    const delTrack = await request(app)
      .delete('/api/admin/catalogue/track/t-1793630114895')
      .set('Authorization', `Bearer ${listenerToken}`);
    expect(delTrack.status).toBe(403);

    const telemetry = await request(app)
      .get('/api/admin/telemetry')
      .set('Authorization', `Bearer ${listenerToken}`);
    expect(telemetry.status).toBe(403);

    // Unauthenticated call returns 401
    const unauth = await request(app).get('/api/tokens/wallet');
    expect(unauth.status).toBe(401);

    // Admin suspends listener -> immediate 403 even with unexpired JWT
    const admin = seedPrivilegedAdminForServerOrTest({
      email: 'boss@drop.ga',
      password: 'SuperAdminPassword99',
      displayName: 'Studio Director',
    });
    const susp = await request(app)
      .post(`/api/admin/users/${listenerId}/suspend`)
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(susp.status).toBe(200);

    const afterSuspend = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${listenerToken}`);
    expect(afterSuspend.status).toBe(403);
  });

  it('S01.12: blocks SSRF (private/loopback/metadata/javascript URLs) and CSV Formula Injection', () => {
    expect(validateSafeExternalUrl('https://drop-music.ga/promo').valid).toBe(true);
    expect(validateSafeExternalUrl('javascript:alert(1)').valid).toBe(false);
    expect(validateSafeExternalUrl('http://127.0.0.1:3000/api/health').valid).toBe(false);
    expect(validateSafeExternalUrl('https://169.254.169.254/latest/meta-data/').valid).toBe(false);
    expect(validateSafeExternalUrl('https://192.168.1.1/admin').valid).toBe(false);
    expect(validateSafeExternalUrl('https://[::1]/secret').valid).toBe(false);

    expect(sanitizeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(sanitizeCsvCell('+HYPERLINK("http://evil")')).toBe(`"'+HYPERLINK(""http://evil"")"`);
    expect(sanitizeCsvCell('-1+1')).toBe("'-1+1");
    expect(sanitizeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
  });

  it('S06.3: blocks 25 concurrent Race-Condition Double-Spend requests on Daily Claim & Pass Redemption', async () => {
    const app = createDropApiApp();
    const reg = await request(app).post('/api/auth/register').send({
      email: 'racer@drop.ga',
      password: 'Password1234',
      displayName: 'Racer',
    });
    const token = reg.body.accessToken as string;

    // 25 parallel daily-claim requests -> EXACTLY ONE succeeds
    const dailyResults = await Promise.all(
      Array.from({ length: 25 }, () =>
        request(app)
          .post('/api/tokens/daily-claim')
          .set('Authorization', `Bearer ${token}`)
      )
    );
    expect(dailyResults.filter((r) => r.status === 200).length).toBe(1);
    expect(dailyResults.filter((r) => r.status === 409 || r.status === 429).length).toBe(24);

    // Wallet has 10 tokens (not 250!) -> cannot buy 50 JTN pass (Anti-Free-Pass fix!)
    const failRedeem = await request(app)
      .post('/api/subscriptions/redeem-tokens')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: 'PASS_24H', idempotencyKey: 'redeem-fail-001' });
    expect(failRedeem.status).toBe(400);
  });

  it('S06.2: validates HMAC-SHA256 Payment Webhooks and blocks forged/replayed webhooks', async () => {
    const app = createDropApiApp();
    const reg = await request(app).post('/api/auth/register').send({
      email: 'payer@drop.ga',
      password: 'Password1234',
      displayName: 'Payer',
    });
    const token = reg.body.accessToken as string;

    const init = await request(app)
      .post('/api/payments/initiate')
      .set('Authorization', `Bearer ${token}`)
      .send({
        planId: 'PASS_7J',
        operator: 'AIRTEL_MONEY',
        phone: '+241 74 12 34 56',
        idempotencyKey: 'pay-idem-001',
      });
    expect(init.status).toBe(201);
    const ref = init.body.transaction.providerTxnRef as string;

    // Forged signature rejected
    const forged = await request(app)
      .post('/api/payments/webhook/airtel')
      .set('x-drop-timestamp', String(Math.floor(Date.now() / 1000)))
      .set('x-drop-signature', 'deadbeef')
      .send({ providerTxnRef: ref, status: 'CONFIRMED' });
    expect(forged.status).toBe(401);

    // Valid HMAC webhook activates subscription
    const payloadStr = JSON.stringify({ providerTxnRef: ref, status: 'CONFIRMED' });
    const ts = Math.floor(Date.now() / 1000);
    const sig = computePaymentWebhookSignature(ts, payloadStr);

    const ok = await request(app)
      .post('/api/payments/webhook/airtel')
      .set('Content-Type', 'application/json')
      .set('x-drop-timestamp', String(ts))
      .set('x-drop-signature', sig)
      .send(payloadStr);
    expect(ok.status).toBe(200);
    expect(ok.body.subscription.planId).toBe('PASS_7J');

    // Replay of exact same webhook blocked (409)
    const replay = await request(app)
      .post('/api/payments/webhook/airtel')
      .set('Content-Type', 'application/json')
      .set('x-drop-timestamp', String(ts))
      .set('x-drop-signature', sig)
      .send(payloadStr);
    expect(replay.status).toBe(409);
  });

  it('S06.4 + S06.5: enforces Proof-of-Listen server clock, BUGADA exclusion of sponsored streams & exact integer centimes', () => {
    const startMs = 1_790_000_000_000;
    const session = issuePlaybackSession({
      userId: 'usr-1',
      trackId: 't-1',
      trackDurationSec: 200,
      planId: 'PREMIUM_MENSUEL',
      streamCategory: 'ORGANIC_STREAM',
      nowMs: startMs,
    });

    // Instant stream farming (1s elapsed, claims 120s) -> REJECTED!
    const cheat = validatePlaybackSession({
      sessionId: session.sessionId,
      sessionToken: session.sessionToken,
      userId: 'usr-1',
      reportedSeconds: 120,
      volumePct: 80,
      nowMs: startMs + 1000,
    });
    expect(cheat.valid).toBe(false);
    expect(cheat.rejectionReason).toBe('SERVER_ELAPSED_TIME_INSUFFICIENT');

    // Legitimate 31s elapsed -> ACCEPTED!
    const legit = validatePlaybackSession({
      sessionId: session.sessionId,
      sessionToken: session.sessionToken,
      userId: 'usr-1',
      reportedSeconds: 31,
      volumePct: 80,
      nowMs: startMs + 31_000,
    });
    expect(legit.valid).toBe(true);
    expect(legit.countedForBugadaAndCharts).toBe(true);
    expect(legit.ecgEarned).toBe(1.0);

    // Replay of same session -> REJECTED!
    const replay = validatePlaybackSession({
      sessionId: session.sessionId,
      sessionToken: session.sessionToken,
      userId: 'usr-1',
      reportedSeconds: 35,
      volumePct: 80,
      nowMs: startMs + 35_000,
    });
    expect(replay.valid).toBe(false);

    // Sponsored stream -> valid for mission, ZERO BUGADA/ECG!
    const spon = issuePlaybackSession({
      userId: 'usr-1',
      trackId: 't-1',
      trackDurationSec: 200,
      planId: 'PREMIUM_MENSUEL',
      campaignId: 'camp-khavap-01',
      nowMs: startMs + 40_000,
    });
    const sponVal = validatePlaybackSession({
      sessionId: spon.sessionId,
      sessionToken: spon.sessionToken,
      userId: 'usr-1',
      reportedSeconds: 32,
      volumePct: 70,
      nowMs: startMs + 72_000,
    });
    expect(sponVal.valid).toBe(true);
    expect(sponVal.countedForBugadaAndCharts).toBe(false);
    expect(sponVal.ecgEarned).toBe(0);

    // Integer centimes exact reconciliation (Largest Remainder — 100_001 centimes split across 3 equal tracks)
    const period = computeExactIntegerRoyaltyPeriod({
      periodCode: '2026-12',
      rightsPoolCentimes: 100_001,
      previousEscrowCarryOverCentimes: 0,
      organicTracks: [
        { trackId: 'a', title: 'A', artist: 'X', organicValidStreams: 10, sponsoredStreamsExcluded: 500 },
        { trackId: 'b', title: 'B', artist: 'Y', organicValidStreams: 10, sponsoredStreamsExcluded: 0 },
        { trackId: 'c', title: 'C', artist: 'Z', organicValidStreams: 10, sponsoredStreamsExcluded: 0 },
      ],
    });
    expect(period.allocatedTotalCentimes).toBe(100_001);
    expect(period.masterTotalCentimes + period.bugadaTotalCentimes).toBe(100_001);
    expect(period.escrowCarryOverCentimes).toBe(0);
  });
});
