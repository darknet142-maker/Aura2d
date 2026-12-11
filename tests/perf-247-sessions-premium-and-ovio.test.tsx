import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import {
  resetAuthRevocationsForTests,
  signServerSessionToken,
} from '../server/middleware/auth';
import { resetAuthStoreForTests } from '../server/services/authStore.service';
import { resetSessionAudit24x7ForTests } from '../server/services/sessionAudit24x7.service';
import { resetOvioPlatformForTests } from '../server/services/ovioPlatform.service';
import {
  awardDropPointsForAction,
  resetDropPointsEngineForTests,
} from '../server/services/dropPointsEngine.service';
import { classifyOvioVideoSource } from '../src/features/ovio/utils/videoSource';
import {
  FREE_MAX_PLAYLISTS,
  evaluatePlaylistCreationQuota,
  evaluatePremiumEntitlement,
  resolveIsPremiumAccount,
} from '../src/shared/config/premiumEntitlements';
import { AppScreenSkeleton, OvioFeedSkeleton } from '../src/shared/ui/DropSkeleton';
import { OvioHubScreen } from '../src/features/ovio/components/OvioHubScreen';

const TEST_LISTENER_EMAIL = 'auditeur.247@drop.ga';
const TEST_LISTENER_PASS = 'AuditeurDrop2026#Ok!';

describe('Perf Skeletons, Audit 24/7, Verrouillage Premium & Plateforme Vidéo OVIO', () => {
  beforeEach(() => {
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    resetSessionAudit24x7ForTests();
    resetOvioPlatformForTests();
    resetDropPointsEngineForTests();
  });

  it('1. Rend les skeleton screens accessibles (zéro spinner bloquant) pour DROP et OVIO', () => {
    const { unmount } = render(<AppScreenSkeleton label="Chargement lecteur DROP" />);
    expect(screen.getByRole('status', { name: 'Chargement lecteur DROP' })).toBeTruthy();
    unmount();

    render(<OvioFeedSkeleton />);
    expect(screen.getByRole('status', { name: 'Chargement des clips OVIO' })).toBeTruthy();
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
      'OVIO_4K_HDR',
      'OVIO_PIP_BACKGROUND',
      'OVIO_EXCLUSIVE_CLIPS',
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
      id: 'admin-ovio-247',
      email: 'admin.ovio.247@drop.ga',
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

  it('4. Cycle complet OVIO : publication à 0 vue, compteurs réels, commentaire, réclamation Copyright & Takedown Admin', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-ovio-247',
      email: 'admin.ovio.247@drop.ga',
      displayName: 'Admin DROP',
      role: 'ADMIN',
    });

    const reg = await request(app).post('/api/auth/register').send({
      email: 'fan.ovio@drop.ga',
      password: TEST_LISTENER_PASS,
      displayName: 'Fan OVIO',
    });
    const userToken = reg.body.accessToken as string;

    // 0. Un lien externe arbitraire ("lien bizarre") est STRICTEMENT REFUSÉ (400)
    const rejectedWeird = await request(app)
      .post('/api/admin/ovio/videos')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Lien arbitraire interdit',
        artistName: 'Test',
        category: 'CLIPS_OFFICIELS',
        videoUrl: 'https://cdn.example.com/clips/bizarre.mp4',
        copyrightHolder: 'Mmedia Universe',
      });
    expect(rejectedWeird.status).toBe(400);

    // 1. Publication Admin d'un vrai lien YouTube (miniature HD auto-détectée)
    const created = await request(app)
      .post('/api/admin/ovio/videos')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Nuit à Épamboa — Clip Officiel',
        artistName: 'Eboloko',
        category: 'CLIPS_OFFICIELS',
        videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
        durationSeconds: 180,
        copyrightHolder: 'Mmedia Universe',
        directorName: 'Studio Libreville',
        labelName: 'Mmedia Universe',
        isrcCode: 'GA-MMU-26-00001',
        licenseType: 'EXCLUSIVE_DROP_OVIO',
        rightsSplits: { artistPct: 45, directorPct: 20, labelPct: 23, bugadaPct: 12 },
      });
    expect(created.status).toBe(201);
    expect(created.body.video.thumbnailUrl).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');

    // Vérifie aussi qu'une vidéo téléchargée directement (/api/media/*.mp4) est acceptée
    const uploadedSource = classifyOvioVideoSource('/api/media/clip-local-01.mp4');
    expect(uploadedSource.kind).toBe('UPLOADED_FILE');
    const videoId = created.body.video.id as string;
    expect(created.body.video.realViews).toBe(0);
    expect(created.body.video.realLikes).toBe(0);
    expect(created.body.video.realShares).toBe(0);
    expect(created.body.video.contentId).toMatch(/^OVIO-GA-/);

    // 2. Vue trop courte (< 30s sur 180s) NON comptabilisée, puis vue validée (>= 30s) comptabilisée 1 fois
    const shortView = await request(app)
      .post(`/api/ovio/videos/${videoId}/view`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ watchedSeconds: 5 });
    expect(shortView.status).toBe(200);
    expect(shortView.body.counted).toBe(false);
    expect(shortView.body.realViews).toBe(0);

    const validView = await request(app)
      .post(`/api/ovio/videos/${videoId}/view`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ watchedSeconds: 35 });
    expect(validView.status).toBe(200);
    expect(validView.body.counted).toBe(true);
    expect(validView.body.realViews).toBe(1);

    // 3. Like, partage et commentaire réels
    const likeRes = await request(app)
      .post(`/api/ovio/videos/${videoId}/like`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(likeRes.status).toBe(200);
    expect(likeRes.body.realLikes).toBe(1);

    const shareRes = await request(app).post(`/api/ovio/videos/${videoId}/share`);
    expect(shareRes.status).toBe(200);
    expect(shareRes.body.realShares).toBe(1);

    const cmtRes = await request(app)
      .post(`/api/ovio/videos/${videoId}/comments`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ body: 'Direction artistique incroyable !' });
    expect(cmtRes.status).toBe(201);

    // 4. Dépôt d'une réclamation droits d'auteur -> statut DISPUTED puis Takedown Admin
    const claimRes = await request(app)
      .post(`/api/ovio/videos/${videoId}/copyright-claim`)
      .send({
        claimantName: 'Label Ayant Droit',
        claimantContact: '+24174747013',
        claimantRole: 'LABEL',
        reason: 'UNAUTHORIZED_VIDEO_COPY',
        timestampRef: '00:45 - 01:10',
        evidenceDetails: 'Extrait visuel protégé par contrat de production enregistré.',
      });
    expect(claimRes.status).toBe(201);
    const claimId = claimRes.body.claim.id as string;

    const resolveRes = await request(app)
      .post(`/api/admin/ovio/copyright-claims/${claimId}/resolve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        decision: 'UPHELD_TAKEDOWN',
        adminResolutionNote: 'Retrait confirmé suite vérification des pièces justificatives.',
      });
    expect(resolveRes.status).toBe(200);

    // Après Takedown, le flux public OVIO ne renvoie plus la vidéo
    const publicList = await request(app).get('/api/ovio/videos');
    expect(publicList.status).toBe(200);
    expect(publicList.body.videos.some((v: { id: string }) => v.id === videoId)).toBe(false);
  });

  it('5. Affiche OvioHubScreen et déclenche le verrou Premium sur un clip exclusif pour un compte gratuit', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: 'ok',
          videos: [
            {
              id: 'ovio-excl-1',
              contentId: 'OVIO-GA-2026-EXCL-001',
              title: 'Session Privée Studio 4K',
              artistName: 'Eboloko',
              featuringArtists: [],
              category: 'SESSIONS_LIVE',
              description: 'Captation exclusive',
              videoUrl: 'https://cdn.example.com/private.mp4',
              videoUrlHd: null,
              videoUrl4k: 'https://cdn.example.com/private-4k.mp4',
              thumbnailUrl: '',
              durationSeconds: 240,
              aspectRatio: '16:9',
              linkedTrackId: null,
              releaseYear: 2026,
              tags: [],
              isPremiumOnly: true,
              copyrightStatus: 'VERIFIED',
              copyrightHolder: 'Mmedia Universe',
              directorName: 'Réal Drop',
              producerName: '',
              labelName: 'Mmedia Universe',
              isrcCode: 'GA-MMU-26-00099',
              licenseType: 'EXCLUSIVE_DROP_OVIO',
              territory: 'Monde',
              rightsSplits: { artistPct: 45, directorPct: 20, labelPct: 23, bugadaPct: 12 },
              monetizationEnabled: true,
              realViews: 0,
              realLikes: 0,
              realShares: 0,
              watchSecondsTotal: 0,
              status: 'PUBLISHED',
              publishedAtIso: new Date().toISOString(),
              createdAtIso: new Date().toISOString(),
              updatedAtIso: new Date().toISOString(),
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const requestPremiumMock = vi.fn(() => false);
    render(
      <OvioHubScreen
        isPremium={false}
        isAdmin={false}
        onRequestPremium={requestPremiumMock}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Session Privée Studio 4K')).toBeTruthy();
    });

    expect(screen.getByText(/0 vues/i)).toBeTruthy();
    fireEvent.click(screen.getByText('Session Privée Studio 4K'));
    expect(requestPremiumMock).toHaveBeenCalledWith('OVIO_EXCLUSIVE_CLIPS');

    fetchSpy.mockRestore();
  });

  it('6. Calcule rigoureusement les Points DROP (anti-fraude, cooldown, plafond journalier) et délivre des avantages concrets', async () => {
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
