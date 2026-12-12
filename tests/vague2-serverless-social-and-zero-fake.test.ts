import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import { signServerSessionToken } from '../server/middleware/auth';
import { resetSocialFeedServerForTests } from '../server/services/socialFeedServer.service';
import { getWelcomeBriefingSnapshot } from '../server/services/deviceTelemetryServer.service';
import { DEFAULT_AD_BANNERS } from '../src/services/cloud/adBannersAndContentId.service';
import { getSponsorAccounts } from '../src/features/tokens/services/sponsor-campaign.service';

describe('Vagues 2 & 3 — Fil multi-utilisateurs, Modération Admin, Qualités & Zéro faux chiffre', () => {
  it('1. Cycle complet Fil Social multi-utilisateurs : publication, like/dislike, commentaire/réponse, signalement & modération Admin', async () => {
    resetSocialFeedServerForTests();
    const app = createDropApiApp();

    const userAToken = signServerSessionToken({
      id: 'usr-feed-a',
      email: 'alice@drop.ga',
      displayName: 'Alice Mba',
      role: 'LISTENER',
    });
    const userBToken = signServerSessionToken({
      id: 'usr-feed-b',
      email: 'bruno@drop.ga',
      displayName: 'Bruno Ndong',
      role: 'LISTENER',
    });
    const adminToken = signServerSessionToken({
      id: 'usr-feed-admin',
      email: 'admin@drop.ga',
      displayName: 'Admin DROP',
      role: 'ADMIN',
    });

    // User A publie sur le Fil
    const createRes = await request(app)
      .post('/api/feed/posts')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        post: {
          archetype: 'TRACK_VINYL',
          caption: 'Ce morceau mérite la première place.',
          target: { kind: 'TRACK', trackId: 'tr-1', title: 'Tcham 4', entityName: 'Khavap Mawa' },
        },
      });
    expect(createRes.status).toBe(201);
    const postId = createRes.body.post.id as string;
    expect(createRes.body.post.authorId).toBe('usr-feed-a');

    // User B voit la publication
    const list1 = await request(app).get('/api/feed/posts');
    expect(list1.status).toBe(200);
    expect(list1.body.posts.some((p: { id: string }) => p.id === postId)).toBe(true);

    // User B like puis dislike (mutuellement exclusifs)
    const likeRes = await request(app)
      .post(`/api/feed/posts/${encodeURIComponent(postId)}/react`)
      .set('Authorization', `Bearer ${userBToken}`)
      .send({ action: 'LIKE' });
    expect(likeRes.status).toBe(200);
    expect(likeRes.body.post.likedByUserIds).toContain('usr-feed-b');

    const dislikeRes = await request(app)
      .post(`/api/feed/posts/${encodeURIComponent(postId)}/react`)
      .set('Authorization', `Bearer ${userBToken}`)
      .send({ action: 'DISLIKE' });
    expect(dislikeRes.status).toBe(200);
    expect(dislikeRes.body.post.dislikedByUserIds).toContain('usr-feed-b');
    expect(dislikeRes.body.post.likedByUserIds).not.toContain('usr-feed-b');

    // Commentaire + réponse à 1 niveau
    const commentRes = await request(app)
      .post(`/api/feed/posts/${encodeURIComponent(postId)}/react`)
      .set('Authorization', `Bearer ${userBToken}`)
      .send({ action: 'COMMENT', body: 'Je valide le refrain !' });
    expect(commentRes.status).toBe(200);
    const rootCommentId = commentRes.body.post.comments[0].id as string;

    const replyRes = await request(app)
      .post(`/api/feed/posts/${encodeURIComponent(postId)}/react`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ action: 'COMMENT', body: 'Merci !', parentId: rootCommentId });
    expect(replyRes.status).toBe(200);
    expect(replyRes.body.post.comments[1].parentId).toBe(rootCommentId);

    // User B ne peut PAS supprimer le post de User A (403)
    const forbiddenDelete = await request(app)
      .delete(`/api/feed/posts/${encodeURIComponent(postId)}`)
      .set('Authorization', `Bearer ${userBToken}`);
    expect(forbiddenDelete.status).toBe(403);

    // User B signale le post -> l'Admin reçoit le signalement et supprime le post
    const reportRes = await request(app)
      .post(`/api/feed/posts/${encodeURIComponent(postId)}/report`)
      .set('Authorization', `Bearer ${userBToken}`)
      .send({ reasonId: 'SPAM' });
    expect(reportRes.status).toBe(201);
    const reportId = reportRes.body.report.id as string;

    const adminReports = await request(app)
      .get('/api/admin/feed/reports')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminReports.status).toBe(200);
    expect(adminReports.body.reports.some((r: { id: string }) => r.id === reportId)).toBe(true);

    const resolveRes = await request(app)
      .patch(`/api/admin/feed/reports/${encodeURIComponent(reportId)}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'POST_REMOVED', adminNote: 'Spam confirmé' });
    expect(resolveRes.status).toBe(200);

    const listAfter = await request(app).get('/api/feed/posts');
    expect(listAfter.body.posts.some((p: { id: string }) => p.id === postId)).toBe(false);
  });

  it('2. Cycle complet Statuts éphémères 4 h multi-utilisateurs : création, vues, like/dislike', async () => {
    resetSocialFeedServerForTests();
    const app = createDropApiApp();

    const userAToken = signServerSessionToken({
      id: 'usr-st-a',
      email: 'st-a@drop.ga',
      displayName: 'Alice Statut',
      role: 'LISTENER',
    });
    const userBToken = signServerSessionToken({
      id: 'usr-st-b',
      email: 'st-b@drop.ga',
      displayName: 'Bruno Statut',
      role: 'LISTENER',
    });

    const stRes = await request(app)
      .post('/api/feed/statuses')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        status: {
          captureMode: 'DROP_MUSIC_30S',
          caption: 'Réact live 30 s',
          durationSec: 25,
          target: { kind: 'TRACK', trackId: 'tr-1', title: 'Tcham 4', entityName: 'Khavap Mawa' },
        },
      });
    expect(stRes.status).toBe(201);
    const statusId = stRes.body.statusItem.id as string;

    const seenRes = await request(app)
      .post(`/api/feed/statuses/${encodeURIComponent(statusId)}/react`)
      .set('Authorization', `Bearer ${userBToken}`)
      .send({ action: 'SEEN' });
    expect(seenRes.status).toBe(200);
    expect(seenRes.body.statusItem.seenByUserIds).toContain('usr-st-b');

    const dislikeSt = await request(app)
      .post(`/api/feed/statuses/${encodeURIComponent(statusId)}/react`)
      .set('Authorization', `Bearer ${userBToken}`)
      .send({ action: 'DISLIKE' });
    expect(dislikeSt.status).toBe(200);
    expect(dislikeSt.body.statusItem.dislikedByUserIds).toContain('usr-st-b');
  });

  it('3. Zéro faux chiffre : bannières vides par défaut, sponsors vides par défaut, Briefing à 0 pt (jamais 180 / 1248)', async () => {
    expect(DEFAULT_AD_BANNERS).toEqual([]);
    expect(getSponsorAccounts()).toEqual([]);

    const snap = await getWelcomeBriefingSnapshot('usr-brand-new-zero');
    expect(snap.currentInfluencePoints).toBe(0);
    expect(snap.totalRankedMembers).toBe(1);
  });
});
