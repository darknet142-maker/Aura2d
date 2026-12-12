import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import {
  resetAuthRevocationsForTests,
  signServerSessionToken,
} from '../server/middleware/auth';
import { resetAuthStoreForTests } from '../server/services/authStore.service';
import { resetSessionAudit24x7ForTests } from '../server/services/sessionAudit24x7.service';
import {
  awardDropPointsForAction,
  resetDropPointsEngineForTests,
} from '../server/services/dropPointsEngine.service';
import {
  FREE_MAX_PLAYLISTS,
  evaluatePlaylistCreationQuota,
  evaluatePremiumEntitlement,
  resolveIsPremiumAccount,
} from '../src/shared/config/premiumEntitlements';
import { AppScreenSkeleton } from '../src/shared/ui/DropSkeleton';

const TEST_LISTENER_EMAIL = 'auditeur.247@drop.ga';
const TEST_LISTENER_PASS = 'AuditeurDrop2026#Ok!';

describe('Perf Skeletons, Audit 24/7, Verrouillage Premium & Points DROP (100 % Audio)', () => {
  beforeEach(() => {
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    resetSessionAudit24x7ForTests();
    resetDropPointsEngineForTests();
  });

  it('1. Rend les skeleton screens accessibles (zéro spinner bloquant) pour DROP', () => {
    render(<AppScreenSkeleton label="Chargement lecteur DROP" />);
    expect(screen.getByRole('status', { name: 'Chargement lecteur DROP' })).toBeTruthy();
  });

  it('2. Verrouille stratégiquement toutes les fonctions Premium pour les gratuits et débloque 100 % pour Premium & Admin', () => {
    expect(
      resolveIsPremiumAccount({ userPlan: 'BASIC', effectivePlanId: 'FREE', role: 'USER' })
    ).toBe(false);
    expect(
      resolveIsPremiumAccount({ userPlan: 'BASIC', effectivePlanId: 'FREE', role: 'ADMIN' })
    ).toBe(true);
    expect(
      resolveIsPremiumAccount({ userPlan: 'PRO', effectivePlanId: 'FREE', role: 'USER' })
    ).toBe(true);

    const lockedForFree = [
      'AUDIO_LOSSLESS_FLAC',
      'AUDIO_OPUS_192',
      'OFFLINE_DOWNLOAD_DRP2',
      'DSP_EQUALIZER_STUDIO',
      'FULLSCREEN_LYRICS_KARAOKE',
      'AD_FREE_EXPERIENCE',
      'TREND_STUDIO_HD',
    ] as const;

    for (const feat of lockedForFree) {
      expect(evaluatePremiumEntitlement(feat, false).allowed).toBe(false);
      expect(evaluatePremiumEntitlement(feat, true).allowed).toBe(true);
    }

    // Quota playlists : 3 gratuites autorisées, 4e verrouillée pour Free, illimitée pour Premium/Admin
    expect(evaluatePlaylistCreationQuota(0, false).allowed).toBe(true);
    expect(evaluatePlaylistCreationQuota(FREE_MAX_PLAYLISTS - 1, false).allowed).toBe(true);
    expect(evaluatePlaylistCreationQuota(FREE_MAX_PLAYLISTS, false).allowed).toBe(false);
    expect(evaluatePlaylistCreationQuota(FREE_MAX_PLAYLISTS + 5, true).allowed).toBe(true);
  });

  it('3. Trace 24/7 connexion, heartbeat et déconnexion exacte avec calcul de fidélité & récompenses côté Admin', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-drop-247',
      email: 'admin.drop.247@drop.ga',
      displayName: 'Admin DROP',
      role: 'ADMIN',
    });

    const reg = await request(app).post('/api/auth/register').send({
      email: TEST_LISTENER_EMAIL,
      password: TEST_LISTENER_PASS,
      displayName: 'Bérénice Nzeng',
    });
    expect(reg.status).toBe(201);
    const userToken = reg.body.accessToken as string;
    const userId = reg.body.user.id as string;

    // 1. Un non-admin ne peut pas lire l'audit 24/7
    const forbidden = await request(app)
      .get('/api/admin/sessions/audit')
      .set('Authorization', `Bearer ${userToken}`);
    expect(forbidden.status).toBe(403);

    // 2. Connexion utilisateur enregistrée à la seconde
    const sessId = 'sess-audit-247-001';
    const conn = await request(app)
      .post('/api/sessions/connect')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        sessionId: sessId,
        deviceId: 'dev-iphone-15',
        deviceLabel: 'iPhone 15 · Safari Mobile',
        deviceType: 'MOBILE',
        osName: 'iOS',
        browserName: 'Safari',
        networkType: '4g',
        appVersion: 'c580c06',
      });
    expect(conn.status).toBe(200);
    expect(conn.body.session.isOnlineNow).toBe(true);

    // 3. Heartbeat avec activité réelle
    const hb = await request(app)
      .post('/api/sessions/heartbeat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        sessionId: sessId,
        tracksPlayedDelta: 5,
        videosWatchedDelta: 2,
      });
    expect(hb.status).toBe(200);
    expect(hb.body.session.tracksPlayedCount).toBe(5);
    expect(hb.body.session.videosWatchedCount).toBe(2);

    // 4. Vérification Admin en direct : utilisateur EN LIGNE
    const auditLive = await request(app)
      .get('/api/admin/sessions/audit')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditLive.status).toBe(200);
    expect(auditLive.body.overview.onlineUsersCount).toBeGreaterThanOrEqual(1);
    const liveSummary = auditLive.body.overview.userSummaries.find(
      (u: { userId: string }) => u.userId === userId
    );
    expect(liveSummary.isOnlineNow).toBe(true);
    expect(liveSummary.currentStreakDays).toBeGreaterThanOrEqual(1);
    expect(liveSummary.loyaltyScore).toBeGreaterThan(0);

    // 5. Déconnexion par fermeture onglet (sendBeacon sans header Authorization)
    const disc = await request(app).post('/api/sessions/disconnect').send({
      sessionId: sessId,
      userId,
      reason: 'TAB_CLOSED',
    });
    expect(disc.status).toBe(200);

    // 6. Vérification Admin : heure exacte de déconnexion & motif TAB_CLOSED
    const auditAfter = await request(app)
      .get(`/api/admin/sessions/audit?userId=${encodeURIComponent(userId)}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditAfter.status).toBe(200);
    const closedSession = auditAfter.body.overview.recentSessions.find(
      (s: { id: string }) => s.id === sessId
    );
    expect(closedSession.isOnlineNow).toBe(false);
    expect(closedSession.disconnectReason).toBe('TAB_CLOSED');
    expect(typeof closedSession.disconnectedAtIso).toBe('string');
  });

  it('4. Calcule rigoureusement les Points DROP (anti-fraude, cooldown, plafond journalier) et délivre des avantages concrets', async () => {
    const app = createDropApiApp();
    const reg = await request(app).post('/api/auth/register').send({
      email: 'points.fidelite@drop.ga',
      password: TEST_LISTENER_PASS,
      displayName: 'Léo Fidèle',
    });
    expect(reg.status).toBe(201);
    const userToken = reg.body.accessToken as string;
    const userId = reg.body.user.id as string;

    // 1. Écoute trop courte (< 30s) -> 0 pt
    const shortRes = await request(app)
      .post('/api/points/earn')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ actionCode: 'TRACK_FULL_LISTEN', targetId: 'trk-1', listenSeconds: 8 });
    expect(shortRes.status).toBe(200);
    expect(shortRes.body.awarded).toBe(false);
    expect(shortRes.body.reason).toBe('LISTEN_TOO_SHORT');

    // 2. Écoute réelle validée (>= 30s) -> +10 pts
    const validRes = await request(app)
      .post('/api/points/earn')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        actionCode: 'TRACK_FULL_LISTEN',
        targetId: 'trk-1',
        detailLabel: 'Kaba',
        listenSeconds: 45,
      });
    expect(validRes.status).toBe(200);
    expect(validRes.body.awarded).toBe(true);
    expect(validRes.body.pointsAdded).toBe(10);

    // 3. Rejeu immédiat de la même piste dans les 30 min -> bloqué anti-farming
    const spamRes = await request(app)
      .post('/api/points/earn')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ actionCode: 'TRACK_FULL_LISTEN', targetId: 'trk-1', listenSeconds: 50 });
    expect(spamRes.body.awarded).toBe(false);
    expect(spamRes.body.reason).toBe('TARGET_COOLDOWN_30M');

    // 4. Découverte artiste (+15) + Like (+3) + doublon Like refusé
    const discRes = await request(app)
      .post('/api/points/earn')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ actionCode: 'NEW_ARTIST_DISCOVERY', targetId: 'Eboloko' });
    expect(discRes.body.pointsAdded).toBe(15);

    const like1 = await request(app)
      .post('/api/points/earn')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ actionCode: 'LIKE_CONTENT', targetId: 'trk-1' });
    expect(like1.body.pointsAdded).toBe(3);

    const likeDup = await request(app)
      .post('/api/points/earn')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ actionCode: 'LIKE_CONTENT', targetId: 'trk-1' });
    expect(likeDup.body.awarded).toBe(false);

    // 5. Cumul multi-jours pour atteindre >= 400 pts (respect du plafond journalier 350 pts/j)
    const baseDay = Date.parse('2026-12-01T12:00:00Z');
    for (let dayOffset = 1; dayOffset <= 4; dayOffset++) {
      const ts = baseDay + dayOffset * 86_400_000;
      for (let i = 0; i < 12; i++) {
        await awardDropPointsForAction({
          userId,
          actionCode: 'TRACK_FULL_LISTEN',
          targetId: `trk-d${dayOffset}-${i}`,
          listenSeconds: 40,
          isPremiumSubscriber: false,
          nowMs: ts + i * 1000,
        });
      }
    }

    // 6. Échange réel de 400 pts contre Pass 24H Sans Pub + HD -> débit exact & activation Pass
    const redeemRes = await request(app)
      .post('/api/points/redeem')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ benefitId: 'PASS_24H_REWARD' });
    expect(redeemRes.status).toBe(200);
    expect(redeemRes.body.benefit.id).toBe('PASS_24H_REWARD');
    expect(redeemRes.body.snapshot.account.lifetimeSpentPoints).toBe(400);
    expect(redeemRes.body.snapshot.recentLedger[0].entryKind).toBe('REDEEM');
  });
});
