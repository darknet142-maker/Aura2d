import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import {
  resetAuthRevocationsForTests,
  signServerSessionToken,
} from '../server/middleware/auth';
import { resetAuthStoreForTests } from '../server/services/authStore.service';
import { resetPartnerPortalsForTests } from '../server/services/partnerPortal.service';
import {
  DropProDBadge,
  DropVerifiedBlueBadge,
  hasDropBlueBadge,
  hasDropProDBadge,
} from '../src/shared/ui/PremiumIcons';
import { REAL_CATALOGUE_SEED } from '../src/services/cloud/realCatalogueSeed';
import { normalizeToAnalyticsTrack } from '../src/components/player/playerEngineHelpers';
import { computeAllDecoupledStudioRankings } from '../src/utils/ranking/antiHaloStudioEngine';
import { computeDropAwardsCategories } from '../src/utils/ranking/dropAwardsEngine';
import { PartnerStudioPortalScreen } from '../src/features/partner-portal/PartnerStudioPortalScreen';

describe('Badge bleu certification, Zéro faux compteurs & Portails Artistes/Labels (/studio/:slug)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    resetPartnerPortalsForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('1. Applique strictement le badge bleu (Admin/Artiste par défaut ou option séparée activée) et le badge D vectorisé pour les abonnements Pro', () => {
    expect(hasDropBlueBadge({ role: 'ADMIN', plan: 'BASIC', effectivePlanId: 'FREE' })).toBe(true);
    expect(hasDropBlueBadge({ role: 'ARTIST', plan: 'FREE', effectivePlanId: 'FREE' })).toBe(true);
    expect(hasDropBlueBadge({ role: 'LISTENER', isArtist: true })).toBe(true);
    // Un abonnement Premium classique seul n'active PLUS le badge bleu automatiquement
    expect(hasDropBlueBadge({ role: 'LISTENER', plan: 'PRO', effectivePlanId: 'PREMIUM_MENSUEL' })).toBe(false);
    expect(hasDropBlueBadge({ role: 'LISTENER', plan: 'PREMIUM', effectivePlanId: 'PASS_7J' })).toBe(false);
    expect(hasDropBlueBadge({ role: 'LISTENER', plan: 'BASIC', effectivePlanId: 'FREE' })).toBe(false);
    // Option Badge Bleu séparée activée explicitement
    expect(
      hasDropBlueBadge({
        role: 'LISTENER',
        plan: 'PRO',
        effectivePlanId: 'PREMIUM_MENSUEL',
        blueBadgeVerified: true,
      })
    ).toBe(true);

    // Badge D vectorisé réservé aux abonnements Pro actifs
    expect(hasDropProDBadge({ proPlanTier: 'FREE' })).toBe(false);
    expect(hasDropProDBadge({ proPlanTier: 'PRO_MONTHLY' })).toBe(true);
    expect(hasDropProDBadge({ proPlanTier: 'PRO_ANNUAL' })).toBe(true);

    render(
      <>
        <DropVerifiedBlueBadge size={18} />
        <DropProDBadge size={18} />
      </>
    );
    expect(screen.getByRole('img', { name: /Certifié DROP/i })).toBeTruthy();
    expect(screen.getByRole('img', { name: /Abonné DROP Pro/i })).toBeTruthy();
  });

  it('2. Garantit zéro compteur gonflé : catalogue initial, analytics, classements et votes publics tous à 0', () => {
    const allSeedTracks = REAL_CATALOGUE_SEED.flatMap((album) => album.tracks);
    expect(allSeedTracks.length).toBeGreaterThan(0);

    for (const track of allSeedTracks) {
      expect(track.realPlays).toBe(0);
      expect(track.likesCount || 0).toBe(0);
      expect(track.loopPlaysCount || 0).toBe(0);
      expect(track.recommendationsCount || 0).toBe(0);
      expect(track.totalListenSeconds || 0).toBe(0);
      expect(track.listenSessions || 0).toBe(0);
      expect(track.algoPoints || 0).toBe(0);
      expect(track.avgRetentionPct || 0).toBe(0);
    }

    const normalized = normalizeToAnalyticsTrack(allSeedTracks[0]);
    expect(normalized.realPlays).toBe(0);
    expect(normalized.likesCount).toBe(0);
    expect(normalized.loopPlaysCount).toBe(0);
    expect(normalized.recommendationsCount).toBe(0);
    expect(normalized.totalListenSeconds).toBe(0);
    expect(normalized.listenSessions).toBe(0);
    expect(normalized.avgRetentionPct).toBe(0);

    const rankings = computeAllDecoupledStudioRankings(allSeedTracks, {});
    for (const entityRow of rankings) {
      expect(entityRow.subscribersCount || 0).toBe(0);
      expect(entityRow.totalPlays || 0).toBe(0);
    }

    const awardCategories = computeDropAwardsCategories(allSeedTracks, rankings);
    for (const cat of awardCategories) {
      for (const nom of cat.nominees) {
        expect(nom.publicVotesCount || 0).toBe(0);
      }
    }
  });

  it('3. Cycle complet Portail Artiste/Label protégé : création Admin -> login mot de passe -> soumission œuvre -> chat bidirectionnel -> validation & publication sur DROP -> rotation mot de passe', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-god-1',
      email: 'admin@drop.ga',
      displayName: 'Super Admin DROP',
      role: 'ADMIN',
    });

    // 3.1 Accès non authentifié refusé
    const unauthDash = await request(app).get('/api/partner/me/dashboard');
    expect(unauthDash.status).toBe(401);

    // 3.2 Admin crée le portail privé /studio/direct-prod
    const createRes = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: 'Direct Prod',
        entityType: 'LABEL',
        slug: 'direct-prod',
        password: 'StudioPassword241!',
        contactEmail: 'direction@directprod.ga',
        royaltySplitPct: 65,
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.portal.slug).toBe('direct-prod');
    const portalId = createRes.body.portal.id as string;

    // 3.3 Infos publiques du portail (ne fuite JAMAIS le mot de passe)
    const infoRes = await request(app).get('/api/partner/portal/direct-prod/info');
    expect(infoRes.status).toBe(200);
    expect(infoRes.body.portal.entityName).toBe('Direct Prod');
    expect(infoRes.body.portal.passwordHash).toBeUndefined();

    // 3.4 Mauvais mot de passe -> 401
    const badLogin = await request(app)
      .post('/api/partner/portal/direct-prod/login')
      .send({ password: 'WrongPassword!' });
    expect(badLogin.status).toBe(401);

    // 3.5 Bon mot de passe -> JWT Partner scopé
    const goodLogin = await request(app)
      .post('/api/partner/portal/direct-prod/login')
      .send({ password: 'StudioPassword241!' });
    expect(goodLogin.status).toBe(200);
    const partnerToken = goodLogin.body.token as string;
    expect(partnerToken.startsWith('prt1.')).toBe(true);

    // 3.6 Tableau de bord initial 100 % réel (0 streams, 0 FCFA)
    const dashBefore = await request(app)
      .get('/api/partner/me/dashboard')
      .set('Authorization', `Bearer ${partnerToken}`);
    expect(dashBefore.status).toBe(200);
    expect(dashBefore.body.kpis.totalValidatedStreams).toBe(0);
    expect(dashBefore.body.kpis.estimatedGrossRevenueFcfa).toBe(0);
    expect(dashBefore.body.kpis.estimatedNetRoyaltiesFcfa).toBe(0);

    // 3.7 Le label soumet une nouvelle œuvre via le moteur DROP exact
    const submitRes = await request(app)
      .post('/api/partner/me/submissions')
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({
        title: 'Libreville En Feu',
        artist: 'Direct Prod',
        featuringArtists: ['Eboloko'],
        featuringSplitMode: '70_30',
        album: 'Studio 241 Vol. 1',
        category: 'Ntcham',
        labelName: 'Direct Prod',
        copyrightText: '© 2026 Direct Prod',
        beatmakerName: 'DJ Master 241',
        soundEngineerName: 'Ingé Kev',
        recordingEngineerName: 'Ingé Kev',
        mixingEngineerName: 'Mix Pro',
        masteringEngineerName: 'Master Pro',
        lyricistName: 'Direct Prod',
        isExternalLyricist: false,
        isInstrumental: false,
        audioUrl: 'https://djjgozsaylesngxshxey.supabase.co/storage/v1/object/public/audio_files/tracks/test.mp3',
        coverUrl: 'https://djjgozsaylesngxshxey.supabase.co/storage/v1/object/public/cover_files/covers/test.jpg',
        audioCodec: 'OPUS',
        lufsMasterLevel: -14,
        duration: 198,
        dropStart: 42,
        dropDuration: 30,
        bpm: 118,
        musicalKey: 'Am',
        lyrics: [{ time: 10, text: 'Libreville répond présent' }],
        artistNotes: 'Merci de publier pour vendredi soir.',
      });
    expect(submitRes.status).toBe(201);
    expect(submitRes.body.submission.status).toBe('PENDING_REVIEW');
    const submissionId = submitRes.body.submission.id as string;

    // 3.8 Chat direct Partenaire -> Admin puis réponse Admin -> Partenaire
    const partnerMsg = await request(app)
      .post('/api/partner/me/messages')
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({
        category: 'SUBMISSION',
        messageText: 'Bonjour DROP, nous venons de soumettre Libreville En Feu !',
      });
    expect(partnerMsg.status).toBe(201);

    const adminReply = await request(app)
      .post(`/api/admin/partner-portals/${portalId}/messages`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        category: 'SUBMISSION',
        messageText: 'Bien reçu ! Validation et publication en cours.',
      });
    expect(adminReply.status).toBe(201);

    const threadRes = await request(app)
      .get('/api/partner/me/messages')
      .set('Authorization', `Bearer ${partnerToken}`);
    expect(threadRes.status).toBe(200);
    expect(threadRes.body.messages.length).toBe(2);
    expect(threadRes.body.messages[0].senderRole).toBe('PARTNER');
    expect(threadRes.body.messages[1].senderRole).toBe('ADMIN');

    // 3.9 Admin valide et publie l'œuvre en 1 clic sur DROP
    const reviewRes = await request(app)
      .post(`/api/admin/partner-submissions/${submissionId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        decision: 'APPROVE_PUBLISH',
        reviewNote: 'Master -14 LUFS conforme, publié sur DROP.',
      });
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.submission.status).toBe('APPROVED_PUBLISHED');
    const publishedTrackId = reviewRes.body.submission.publishedTrackId as string;
    expect(publishedTrackId).toBeTruthy();

    // 3.10 L'œuvre publiée apparaît dans /api/catalogue et sur le tableau de bord du label avec 0 stream
    const catRes = await request(app).get('/api/catalogue');
    expect(catRes.status).toBe(200);
    const allPublishedTracks = (catRes.body.catalogue as { tracks: { id: string; realPlays: number }[] }[]).flatMap(
      (a) => a.tracks
    );
    const liveTrack = allPublishedTracks.find((t) => t.id === publishedTrackId);
    expect(liveTrack).toBeTruthy();
    expect(liveTrack?.realPlays).toBe(0);

    const dashAfter = await request(app)
      .get('/api/partner/me/dashboard')
      .set('Authorization', `Bearer ${partnerToken}`);
    expect(dashAfter.status).toBe(200);
    expect(dashAfter.body.tracks.some((t: { id: string }) => t.id === publishedTrackId)).toBe(true);

    // 3.11 Changement de mot de passe par le partenaire
    const pwdRes = await request(app)
      .patch('/api/partner/me/settings')
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({
        currentPassword: 'StudioPassword241!',
        newPassword: 'NouveauSecret241!',
      });
    expect(pwdRes.status).toBe(200);

    const oldPwdFail = await request(app)
      .post('/api/partner/portal/direct-prod/login')
      .send({ password: 'StudioPassword241!' });
    expect(oldPwdFail.status).toBe(401);

    const newPwdOk = await request(app)
      .post('/api/partner/portal/direct-prod/login')
      .send({ password: 'NouveauSecret241!' });
    expect(newPwdOk.status).toBe(200);
  });

  it('4. Rend le sas protégé par mot de passe du Portail /studio/:slug sans rediriger vers /auth', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: 'ok',
          portal: {
            slug: 'famous-records',
            entityName: 'Famous Records',
            entityType: 'RECORD_HOUSE',
            isActive: true,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    render(
      <MemoryRouter initialEntries={['/studio/famous-records']}>
        <PartnerStudioPortalScreen slugOverride="famous-records" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Famous Records')).toBeTruthy();
    });
    expect(screen.getByLabelText(/Mot de passe d’accès privé/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Déverrouiller mon Studio/i })).toBeTruthy();
  });
});
