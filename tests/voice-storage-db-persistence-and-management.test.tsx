// @vitest-environment jsdom
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import { resetAuthStoreForTests } from '../server/services/authStore.service';
import {
  resetAuthRevocationsForTests,
  signServerSessionToken,
} from '../server/middleware/auth';
import { resetSocialFeedServerForTests } from '../server/services/socialFeedServer.service';
import { resetAdminModerationEngineForTests } from '../server/services/adminModerationEngine.service';
import { encodeMonoFloat32ToWavBuffer } from '../src/shared/utils/universalVoiceEncoder';
import { ReportContentModal } from '../src/features/social-feed/components/ReportContentModal';

describe('Notes vocales multi-appareils (WAV + Range 206), Persistance BDD, Gestion Séries & Signalement expliqué', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    resetSocialFeedServerForTests();
    resetAdminModerationEngineForTests();
  });

  it('encode une note vocale en WAV 16kHz universel, l’héberge sur /api/feed/voice-notes/:key et la lit chez un autre utilisateur (Range 206 iOS Safari)', async () => {
    const app = createDropApiApp();
    const userAToken = signServerSessionToken({
      id: 'usr-voice-a',
      email: 'usera@drop.ga',
      displayName: 'User A',
      role: 'LISTENER',
    });

    const samples = new Float32Array(3200);
    for (let i = 0; i < samples.length; i += 1) {
      samples[i] = Math.sin((2 * Math.PI * 440 * i) / 16000) * 0.4;
    }
    const wavBuf = Buffer.from(encodeMonoFloat32ToWavBuffer(samples, 16000));
    expect(wavBuf.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(wavBuf.subarray(8, 12).toString('ascii')).toBe('WAVE');

    // User A upload sa note vocale via JSON/base64 ou multipart
    const uploadRes = await request(app)
      .post('/api/feed/voice-notes/upload')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        mimeType: 'audio/wav',
        base64: wavBuf.toString('base64'),
      });
    expect(uploadRes.status).toBe(201);
    const hostedUrl = uploadRes.body.url as string;
    expect(hostedUrl).toMatch(/^\/api\/feed\/voice-notes\/vn_/);

    // User B lit la note vocale SANS header Authorization (comme un <audio src="..."> sur un autre iPhone)
    const fullPlayRes = await request(app).get(hostedUrl);
    expect(fullPlayRes.status).toBe(200);
    expect(fullPlayRes.headers['content-type']).toContain('audio/wav');
    expect(fullPlayRes.headers['accept-ranges']).toBe('bytes');

    // Requête HTTP Range 206 (exigée par iOS Safari pour lire un <audio>)
    const rangeRes = await request(app).get(hostedUrl).set('Range', 'bytes=0-127');
    expect(rangeRes.status).toBe(206);
    expect(rangeRes.headers['content-range']).toMatch(/^bytes 0-127\//);
  });

  it('gère le Voucher Quotidien 100 % côté serveur/BDD (GET status + POST claim idempotent)', async () => {
    const app = createDropApiApp();
    const userToken = signServerSessionToken({
      id: `usr-daily-${Date.now()}`,
      email: 'daily@drop.ga',
      displayName: 'Daily Tester',
      role: 'LISTENER',
    });

    const beforeRes = await request(app)
      .get('/api/tokens/daily-claim/status')
      .set('Authorization', `Bearer ${userToken}`);
    expect(beforeRes.status).toBe(200);
    expect(beforeRes.body.canClaimToday).toBe(true);
    expect(beforeRes.body.effectiveDay).toBe(1);

    const claimRes = await request(app)
      .post('/api/tokens/daily-claim')
      .set('Authorization', `Bearer ${userToken}`)
      .send({});
    expect(claimRes.status).toBe(200);
    expect(claimRes.body.rewardTokens).toBeGreaterThanOrEqual(10);

    const afterRes = await request(app)
      .get('/api/tokens/daily-claim/status')
      .set('Authorization', `Bearer ${userToken}`);
    expect(afterRes.status).toBe(200);
    expect(afterRes.body.canClaimToday).toBe(false);
    expect(afterRes.body.availableBalanceTokens).toBeGreaterThanOrEqual(10);
  });

  it('persiste les préférences de série, l’édition/renommage/suppression de série et les signalements expliqués', async () => {
    const app = createDropApiApp();
    const creatorToken = signServerSessionToken({
      id: 'usr-creator-db',
      email: 'creator@drop.ga',
      displayName: 'Creator DB',
      role: 'LISTENER',
    });
    const reporterToken = signServerSessionToken({
      id: 'usr-reporter-db',
      email: 'reporter@drop.ga',
      displayName: 'Reporter DB',
      role: 'LISTENER',
    });
    const adminToken = signServerSessionToken({
      id: 'usr-admin-db',
      email: 'admin@drop.ga',
      displayName: 'Admin DB',
      role: 'ADMIN',
    });

    // 1. Création d'un épisode de série
    const createRes = await request(app)
      .post('/api/feed/posts')
      .set('Authorization', `Bearer ${creatorToken}`)
      .send({
        post: {
          archetype: 'VIDEO_OPINION',
          caption: 'Épisode 1 initial',
          target: { kind: 'TRACK', trackId: 't-1', entityName: 'ChoRéA', title: 'AKALEZE' },
          series: {
            seriesId: 'ser-db-01',
            seriesTitle: 'Série Originale',
            episodeNumber: 1,
            plannedTotalEpisodes: 3,
            episodeTitle: 'Intro',
          },
        },
      });
    expect(createRes.status).toBe(201);
    const postId = createRes.body.post.id as string;

    // 2. Suivi & marquage vu persistés côté serveur
    const followRes = await request(app)
      .post('/api/feed/series/ser-db-01/follow')
      .set('Authorization', `Bearer ${reporterToken}`)
      .send({});
    expect(followRes.status).toBe(200);
    expect(followRes.body.isFollowed).toBe(true);

    const watchRes = await request(app)
      .post('/api/feed/series/watched')
      .set('Authorization', `Bearer ${reporterToken}`)
      .send({ postId });
    expect(watchRes.status).toBe(200);
    expect(watchRes.body.watchedEpisodePostIds).toContain(postId);

    // 3. Édition de la publication + renommage de la série
    const editRes = await request(app)
      .patch(`/api/feed/posts/${postId}`)
      .set('Authorization', `Bearer ${creatorToken}`)
      .send({ caption: 'Légende mise à jour', episodeTitle: 'Nouvelle Intro' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.post.caption).toBe('Légende mise à jour');
    expect(editRes.body.post.series.episodeTitle).toBe('Nouvelle Intro');

    const renameRes = await request(app)
      .patch('/api/feed/series/ser-db-01')
      .set('Authorization', `Bearer ${creatorToken}`)
      .send({ seriesTitle: 'Série Renommée', plannedTotalEpisodes: 4 });
    expect(renameRes.status).toBe(200);
    expect(renameRes.body.updatedCount).toBe(1);

    // 4. Signalement avancé avec explication + portée SERIES
    const repRes = await request(app)
      .post(`/api/feed/posts/${postId}/report`)
      .set('Authorization', `Bearer ${reporterToken}`)
      .send({
        reasonId: 'HARASSMENT',
        reporterExplanation: 'Propos diffamatoires répétés à la seconde 18.',
        reportScope: 'SERIES',
        seriesId: 'ser-db-01',
      });
    expect(repRes.status).toBe(201);
    expect(repRes.body.report.reporterExplanation).toBe(
      'Propos diffamatoires répétés à la seconde 18.'
    );
    expect(repRes.body.report.reportScope).toBe('SERIES');

    // Le signaleur retrouve son dossier dans /api/feed/reports/mine
    const mineRes = await request(app)
      .get('/api/feed/reports/mine')
      .set('Authorization', `Bearer ${reporterToken}`);
    expect(mineRes.status).toBe(200);
    expect(mineRes.body.postReports).toHaveLength(1);
    expect(mineRes.body.postReports[0].reporterExplanation).toContain('seconde 18');

    // L'Admin voit la publication dans /api/admin/feed/posts et peut supprimer la série entière
    const adminPostsRes = await request(app)
      .get('/api/admin/feed/posts')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminPostsRes.status).toBe(200);
    expect(adminPostsRes.body.posts.some((p: { id: string }) => p.id === postId)).toBe(true);

    const delSeriesRes = await request(app)
      .delete('/api/feed/series/ser-db-01')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delSeriesRes.status).toBe(200);
    expect(delSeriesRes.body.deletedCount).toBe(1);
  });

  it('permet au signaleur d’expliquer son signalement et de cibler toute la série dans ReportContentModal', () => {
    const onConfirm = vi.fn();
    render(
      <ReportContentModal
        isOpen={true}
        postId="post-ser-1"
        authorName="Auteur Test"
        seriesMeta={{
          seriesId: 'ser-1',
          seriesTitle: 'Ma Série',
          episodeNumber: 2,
          plannedTotalEpisodes: 3,
        }}
        onConfirmReport={onConfirm}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('report-scope-series-btn'));
    fireEvent.change(screen.getByTestId('report-explanation-textarea'), {
      target: { value: 'Contenu plagié sans autorisation.' },
    });
    fireEvent.click(screen.getByTestId('report-submit-btn'));

    expect(onConfirm).toHaveBeenCalledWith('post-ser-1', 'INAPPROPRIATE', {
      reporterExplanation: 'Contenu plagié sans autorisation.',
      reportScope: 'SERIES',
      seriesId: 'ser-1',
    });
  });
});
