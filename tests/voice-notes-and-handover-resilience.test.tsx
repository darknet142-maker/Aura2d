// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import { resetAuthStoreForTests } from '../server/services/authStore.service';
import {
  resetAuthRevocationsForTests,
  signServerSessionToken,
} from '../server/middleware/auth';
import {
  claimSingleDeviceSession,
  resetSingleDeviceSessionsForTests,
  verifySingleDeviceSession,
} from '../server/services/singleDeviceSession.service';
import { resetAdminModerationEngineForTests } from '../server/services/adminModerationEngine.service';
import {
  HANDOVER_RESEND_COOLDOWN_SEC,
  SessionTakeoverModal,
} from '../src/features/auth/components/SessionTakeoverModal';
import { RecoCommentsDrawer } from '../src/features/social-feed/components/RecoCommentsDrawer';
import type { SocialFeedPost } from '../src/features/social-feed/types/social-feed.types';

const SAMPLE_VOICE_DATA_URL =
  'data:audio/webm;codecs=opus;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwH/////////FUmpZpkq17GDD0JATYCGQ2hyb21lV0GGQ2hyb21lFlSua7+uvdeBAXPFh7o5nyc1kHqDgQKGhkFfT1BVU2Oik09wdXNIZWFkAQE4AYC7AAAAAABTw==';

function buildTestPost(): SocialFeedPost {
  const nowIso = new Date().toISOString();
  return {
    id: 'post-voice-test-1',
    archetype: 'TRACK_VINYL',
    authorId: 'u-owner',
    authorName: 'Ghislain',
    authorHandle: '@ghislain',
    authorAvatar: 'GH',
    caption: 'Nouveau son lourd !',
    createdAtIso: nowIso,
    createdAtLabel: 'À l’instant',
    lastBoostedAtIso: nowIso,
    target: {
      kind: 'TRACK',
      trackId: 't-akaleze',
      entityName: 'ChoRéA',
      title: 'AKALEZE',
      subtitle: 'Trad/moderne',
      genre: 'Afro',
      cover: '/cover.webp',
    },
    likedByUserIds: [],
    dislikedByUserIds: [],
    reDroppedByUserIds: [],
    reDropRelays: [],
    comments: [
      {
        id: 'cmt-voice-1',
        authorId: 'u-other',
        authorName: 'Marc',
        authorHandle: '@marc',
        authorAvatar: 'MA',
        body: 'Écoutez mon retour vocal',
        voiceNoteUrl: SAMPLE_VOICE_DATA_URL,
        voiceDurationSec: 9,
        voiceWaveformPeaks: [0.3, 0.7, 0.5, 0.9, 0.4, 0.8, 0.5, 0.6],
        createdAtLabel: 'il y a 2 min',
        createdAtIso: nowIso,
        parentId: null,
        likedByUserIds: [],
        awardedPoint: true,
      },
    ],
    discoveriesCount: 0,
    discovererUserIds: [],
    discovererInitials: [],
    totalPointsGenerated: 0,
  };
}

describe('Single-Device Handover Resilience + Resend Countdown + Voice Notes & Universal Reporting', () => {
  beforeEach(() => {
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    resetSingleDeviceSessionsForTests();
    resetAdminModerationEngineForTests();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('génère un nouvel ID de demande lors d’un forceResend et notifie le PC actif sans l’éjecter', async () => {
    const userId = 'u-handover-resend-1';
    const pcClaim = await claimSingleDeviceSession({
      userId,
      deviceFingerprint: 'dev-pc-chrome',
      deviceLabel: 'PC Windows · Chrome',
      sessionId: 'sess-pc-1',
    });
    expect(pcClaim.ok).toBe(true);

    // L'iPhone demande la bascule -> PC reste maître et reçoit pendingHandover
    const firstReq = await claimSingleDeviceSession({
      userId,
      deviceFingerprint: 'dev-iphone-safari',
      deviceLabel: 'iPhone · Safari',
      sessionId: 'sess-iphone-1',
    });
    expect(firstReq.ok).toBe(false);
    const firstId = !firstReq.ok ? firstReq.requestId : '';
    expect(firstId).toBeTruthy();

    // L'utilisateur relance la demande après le compte à rebours (forceResend: true)
    const resentReq = await claimSingleDeviceSession({
      userId,
      deviceFingerprint: 'dev-iphone-safari',
      deviceLabel: 'iPhone · Safari',
      sessionId: 'sess-iphone-1',
      forceResend: true,
    });
    expect(resentReq.ok).toBe(false);
    const secondId = !resentReq.ok ? resentReq.requestId : '';
    expect(secondId).toBeTruthy();
    expect(secondId).not.toBe(firstId);

    // Le PC vérifie sa session : il est toujours actif ET reçoit la nouvelle demande à approuver
    const pcVerify = await verifySingleDeviceSession({
      userId,
      deviceFingerprint: 'dev-pc-chrome',
      sessionId: 'sess-pc-1',
    });
    expect(pcVerify.active).toBe(true);
    if (pcVerify.active) {
      expect(pcVerify.pendingHandover?.requestId).toBe(secondId);
      expect(pcVerify.pendingHandover?.requestingDeviceLabel).toBe('iPhone · Safari');
    }
  });

  it('affiche la carte luxe DROP Session unique avec compte à rebours de 30s avant relance', () => {
    vi.useFakeTimers();
    const now = Date.now();
    const onRetry = vi.fn();
    const onCancel = vi.fn();

    render(
      <SessionTakeoverModal
        activeDeviceLabel="PC Windows (Chrome)"
        activeDeviceLastSeenIso={new Date(now - 120_000).toISOString()}
        currentDeviceLabel="iPhone 14 (Safari)"
        handoverStatus="PENDING"
        lastSentAtMs={now}
        onRetryRequest={onRetry}
        onCancelLogout={onCancel}
      />
    );

    expect(screen.getByText(/Session unique/i)).toBeTruthy();
    expect(screen.getByText(/PC Windows \(Chrome\)/i)).toBeTruthy();

    const resendBtn = screen.getByTestId('handover-resend-btn') as HTMLButtonElement;
    expect(resendBtn.disabled).toBe(true);
    expect(resendBtn.textContent).toMatch(/30 s|29 s/);

    // Après écoulement des 30 secondes, le bouton se déverrouille et permet de relancer
    act(() => {
      vi.advanceTimersByTime((HANDOVER_RESEND_COOLDOWN_SEC + 1) * 1000);
    });

    expect(resendBtn.disabled).toBe(false);
    fireEvent.click(resendBtn);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('accepte les notes vocales dans les commentaires/réponses, bloque les URLs dangereuses et transmet l’audio aux signalements Admin', async () => {
    const app = createDropApiApp();

    // 1. Inscrire un auditeur et un admin
    const regUser = await request(app).post('/api/auth/register').send({
      email: 'voice-tester@drop.test',
      password: 'Password123!',
      displayName: 'Voice Tester',
    });
    expect(regUser.status).toBe(201);
    const userToken = regUser.body.accessToken as string;

    const adminToken = signServerSessionToken({
      id: 'usr-voice-admin',
      email: 'admin@drop.ga',
      displayName: 'Super Admin',
      role: 'ADMIN',
    });

    // 2. Créer une publication sur le Fil
    const createPost = await request(app)
      .post('/api/feed/posts')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        post: {
          archetype: 'TRACK_VINYL',
          caption: 'Test note vocale',
          target: {
            kind: 'TRACK',
            trackId: 't-1',
            entityName: 'ChoRéA',
            title: 'AKALEZE',
            subtitle: '',
            genre: 'Afro',
            cover: '',
          },
        },
      });
    expect(createPost.status).toBe(201);
    const postId = createPost.body.post.id as string;

    // 3. Rejeter un payload vocal malveillant (XSS / javascript:)
    const maliciousRes = await request(app)
      .post(`/api/feed/posts/${postId}/react`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        action: 'COMMENT',
        body: '',
        voiceNoteUrl: 'javascript:alert(1)',
        voiceDurationSec: 5,
      });
    expect(maliciousRes.status).toBe(404);

    // 4. Publier une note vocale valide sans texte obligatoire
    const voiceCommentRes = await request(app)
      .post(`/api/feed/posts/${postId}/react`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        action: 'COMMENT',
        body: '',
        voiceNoteUrl: SAMPLE_VOICE_DATA_URL,
        voiceDurationSec: 12,
        voiceWaveformPeaks: [0.2, 0.6, 0.9, 0.5, 0.4, 0.8],
      });
    expect(voiceCommentRes.status).toBe(200);
    const createdComment = voiceCommentRes.body.post.comments[0];
    expect(createdComment.voiceNoteUrl).toBe(SAMPLE_VOICE_DATA_URL);
    expect(createdComment.voiceDurationSec).toBe(12);

    // 5. Répondre à ce commentaire par une seconde note vocale
    const voiceReplyRes = await request(app)
      .post(`/api/feed/posts/${postId}/react`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        action: 'COMMENT',
        body: 'Réponse vocale !',
        parentId: createdComment.id,
        voiceNoteUrl: SAMPLE_VOICE_DATA_URL,
        voiceDurationSec: 6,
      });
    expect(voiceReplyRes.status).toBe(200);
    expect(voiceReplyRes.body.post.comments).toHaveLength(2);
    expect(voiceReplyRes.body.post.comments[1].parentId).toBe(createdComment.id);
    expect(voiceReplyRes.body.post.comments[1].voiceDurationSec).toBe(6);

    // 6. Signaler la note vocale -> doit remonter avec voiceNoteUrl dans la file Admin
    const reportRes = await request(app)
      .post(`/api/feed/posts/${postId}/comments/${createdComment.id}/report`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ reasonId: 'INAPPROPRIATE_AUDIO' });
    expect(reportRes.status).toBe(201);
    expect(reportRes.body.report.voiceNoteUrl).toBe(SAMPLE_VOICE_DATA_URL);
    expect(reportRes.body.report.voiceDurationSec).toBe(12);

    if (adminToken) {
      const adminList = await request(app)
        .get('/api/admin/feed/comment-reports')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminList.status).toBe(200);
      const found = (
        adminList.body.reports as Array<{ commentId: string; voiceNoteUrl?: string }>
      ).find((r) => r.commentId === createdComment.id);
      expect(found?.voiceNoteUrl).toBe(SAMPLE_VOICE_DATA_URL);
    }
  });

  it('rend le lecteur de note vocale, le bouton micro gratuit et le sélecteur de motif de signalement dans RecoCommentsDrawer', () => {
    const post = buildTestPost();
    render(
      <RecoCommentsDrawer
        post={post}
        currentUserId="u-viewer"
        onClose={vi.fn()}
        onSubmitComment={vi.fn()}
        onToggleCommentLike={vi.fn()}
        onOpenUserProfile={vi.fn()}
      />
    );

    // Lecteur vocal affiché sur le commentaire existant
    expect(screen.getByTestId('voice-note-player')).toBeTruthy();
    // Bouton micro disponible pour tous gratuitement
    expect(screen.getByTestId('voice-note-record-btn')).toBeTruthy();

    // Cliquer sur Signaler ouvre le sélecteur de motifs (avec Note vocale inappropriée)
    const flagBtn = screen.getByRole('button', { name: /Signaler le commentaire de Marc/i });
    fireEvent.click(flagBtn);
    expect(screen.getByTestId('comment-report-picker-cmt-voice-1')).toBeTruthy();
    expect(screen.getByText(/Note vocale inappropriée/i)).toBeTruthy();
  });
});
