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

    // 1. Publication Admin d'un clip officiel avec droits d'auteur complets
    const created = await request(app)
      .post('/api/admin/ovio/videos')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Nuit à Épamboa — Clip Officiel',
        artistName: 'Eboloko',
        category: 'CLIPS_OFFICIELS',
        videoUrl: 'https://cdn.example.com/clips/epamboa-1080p.mp4',
        thumbnailUrl: 'https://cdn.example.com/clips/epamboa.webp',
        durationSeconds: 180,
        copyrightHolder: 'Mmedia Universe',
        directorName: 'Studio Libreville',
        labelName: 'Mmedia Universe',
        isrcCode: 'GA-MMU-26-00001',
        licenseType: 'EXCLUSIVE_DROP_OVIO',
        rightsSplits: { artistPct: 45, directorPct: 20, labelPct: 23, bugadaPct: 12 },
      });
    expect(created.status).toBe(201);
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
});
