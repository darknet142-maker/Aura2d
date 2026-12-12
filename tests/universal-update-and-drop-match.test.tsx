import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import {
  resetAuthRevocationsForTests,
  signServerSessionToken,
} from '../server/middleware/auth';
import { resetAuthStoreForTests } from '../server/services/authStore.service';
import { resetPartnerPortalsForTests } from '../server/services/partnerPortal.service';
import { resetProCollaborationNetworkForTests } from '../server/services/proCollaborationNetwork.service';
import { resetProCollaborationMatchForTests } from '../server/services/proCollaborationMatch.service';
import {
  isAudienceTargetedByUpdate,
  resolveCurrentUpdateAudience,
} from '../src/shared/hooks/useLiveAppAutoUpdater';

describe('Mise à jour obligatoire universelle & Drop Match Pro (Souhaits de collaboration)', () => {
  beforeEach(() => {
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    resetPartnerPortalsForTests();
    resetProCollaborationNetworkForTests();
    resetProCollaborationMatchForTests();
  });

  it('1. Déclenche la mise à jour obligatoire sur TOUTES les routes (Lecteur, /studio, /bugada, Admin, Légal) et supporte le ciblage audience', () => {
    expect(resolveCurrentUpdateAudience('/', false)).toBe('LISTENER');
    expect(resolveCurrentUpdateAudience('/auth', false)).toBe('LISTENER');
    expect(resolveCurrentUpdateAudience('/studio/xreal', false)).toBe('PARTNER');
    expect(resolveCurrentUpdateAudience('/bugada', false)).toBe('BUGADA');
    expect(resolveCurrentUpdateAudience('/admin', true)).toBe('ADMIN');
    expect(resolveCurrentUpdateAudience('/', true)).toBe('ADMIN');

    // Par défaut (ALL ou absent), tout le monde est ciblé sans exception
    for (const aud of ['LISTENER', 'PARTNER', 'ADMIN', 'BUGADA'] as const) {
      expect(isAudienceTargetedByUpdate(['ALL'], aud)).toBe(true);
      expect(isAudienceTargetedByUpdate(undefined, aud)).toBe(true);
    }

    // Ciblage fin si une release ne concerne qu'une audience précise
    expect(isAudienceTargetedByUpdate(['PARTNER', 'ADMIN'], 'PARTNER')).toBe(true);
    expect(isAudienceTargetedByUpdate(['PARTNER', 'ADMIN'], 'LISTENER')).toBe(false);
    expect(isAudienceTargetedByUpdate(['BUGADA'], 'BUGADA')).toBe(true);

    // Vérification structurelle : App.tsx monte mandatoryUpdateOverlay dans CHAQUE branche de rendu (y compris /studio, /bugada et légal)
    const appSource = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    const occurrences = appSource.match(/\{mandatoryUpdateOverlay\}/g) || [];
    expect(occurrences.length).toBeGreaterThanOrEqual(4);
  });

  it('2. Drop Match Pro : un artiste cite "Xreal" avant même son inscription -> Xreal s’inscrit, reçoit la notification exacte et ouvre le chat en 1 clic', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-match-1',
      email: 'admin@drop.ga',
      displayName: 'Super Admin DROP',
      role: 'ADMIN',
    });

    const catRes = await request(app).get('/api/catalogue');
    const track = catRes.body.catalogue[0].tracks[0];

    // 2.1 Un auditeur normal existe mais ne doit JAMAIS apparaître dans Drop Match
    await request(app).post('/api/auth/register').send({
      email: 'auditeur.prive.match@drop.ga',
      password: 'SecretListener2026#!',
      displayName: 'AuditeurPriveConfidentiel',
    });

    // 2.2 Création du portail Artiste gratuit
    const artistPortalRes = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: track.artist,
        entityType: 'ARTIST',
        password: 'ArtistMatch2026!',
      });
    expect(artistPortalRes.status).toBe(201);

    const artistLogin = await request(app)
      .post(`/api/partner/portal/${artistPortalRes.body.portal.slug}/login`)
      .send({ password: 'ArtistMatch2026!' });
    const artistToken = artistLogin.body.token as string;

    // 2.3 L'artiste déclare vouloir travailler avec "Xreal" (qui n'a pas encore son portail DROP !)
    const wishRes = await request(app)
      .post('/api/partner/network/matches')
      .set('Authorization', `Bearer ${artistToken}`)
      .send({
        targetName: 'Xreal',
        projectScope: 'SPECIFIC_TRACK',
        trackId: track.id,
        trackTitle: track.title,
        desiredRole: 'CLIP_DIRECTION',
        visibilityMode: 'NOTIFY_DIRECT',
        intentNote: 'J’aime beaucoup ton travail, je te vois bien réaliser le clip de ce son.',
      });
    expect(wishRes.status).toBe(201);
    expect(wishRes.body.wishlist.targetIsRegisteredOnDrop).toBe(false);
    const wishId = wishRes.body.wishlist.id as string;

    // 2.4 Plus tard, "Xreal" ouvre son portail Réalisateur sur DROP
    const xrealPortalRes = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: 'Xreal',
        entityType: 'DIRECTOR',
        professionSpecialty: 'Réalisateur Clips 4K',
        password: 'XrealDirector2026!',
      });
    expect(xrealPortalRes.status).toBe(201);

    const xrealLogin = await request(app)
      .post(`/api/partner/portal/${xrealPortalRes.body.portal.slug}/login`)
      .send({ password: 'XrealDirector2026!' });
    const xrealToken = xrealLogin.body.token as string;

    // 2.5 Dès que Xreal charge son dashboard / espace Match -> raccordement automatique + notification non lue !
    const xrealDash = await request(app)
      .get('/api/partner/me/dashboard')
      .set('Authorization', `Bearer ${xrealToken}`);
    expect(xrealDash.status).toBe(200);
    expect(xrealDash.body.matchUnreadCount).toBe(1);

    const xrealMatches = await request(app)
      .get('/api/partner/network/matches')
      .set('Authorization', `Bearer ${xrealToken}`);
    expect(xrealMatches.status).toBe(200);
    expect(xrealMatches.body.anonymizationGuarantee).toBe('PRO_TO_PRO_ZERO_LISTENER_PII');
    expect(xrealMatches.body.incomingSignals).toHaveLength(1);
    expect(xrealMatches.body.notifications[0].headline).toContain(track.artist);
    expect(xrealMatches.body.notifications[0].headline).toContain('réaliser son clip');
    expect(xrealMatches.body.notifications[0].trackTitle).toBe(track.title);

    // Zéro fuite de données auditeurs
    const serialized = JSON.stringify(xrealMatches.body);
    expect(serialized).not.toContain('AuditeurPriveConfidentiel');
    expect(serialized).not.toContain('auditeur.prive.match@drop.ga');

    // 2.6 En 1 clic, Xreal lance la discussion interne avec l'artiste
    const startChatRes = await request(app)
      .post(`/api/partner/network/matches/${encodeURIComponent(wishId)}/start-chat`)
      .set('Authorization', `Bearer ${xrealToken}`)
      .send({});
    expect(startChatRes.status).toBe(201);
    expect(startChatRes.body.collaborationId).toBeTruthy();
    expect(startChatRes.body.wishlist.status).toBe('CONVERSATION_STARTED');

    // L'artiste reçoit bien la notification d'ouverture du chat et voit la conversation active
    const artistMatchesAfter = await request(app)
      .get('/api/partner/network/matches')
      .set('Authorization', `Bearer ${artistToken}`);
    expect(
      artistMatchesAfter.body.notifications.some(
        (n: { kind: string }) => n.kind === 'CHAT_OPENED_FROM_MATCH'
      )
    ).toBe(true);
  });

  it('3. Mode Discret (Match Mutuel uniquement) + Quota 3 gratuits vs Illimité Pro', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-match-2',
      email: 'admin@drop.ga',
      displayName: 'Super Admin DROP',
      role: 'ADMIN',
    });

    const pArtist = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ entityName: 'Koba Libreville', entityType: 'ARTIST', password: 'KobaPass2026!' });
    const pBeat = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ entityName: 'Nova Beats', entityType: 'BEATMAKER', password: 'NovaPass2026!' });

    const artistToken = (
      await request(app)
        .post(`/api/partner/portal/${pArtist.body.portal.slug}/login`)
        .send({ password: 'KobaPass2026!' })
    ).body.token as string;
    const beatToken = (
      await request(app)
        .post(`/api/partner/portal/${pBeat.body.portal.slug}/login`)
        .send({ password: 'NovaPass2026!' })
    ).body.token as string;

    // 3.1 L'artiste cite Nova Beats en mode DISCRET -> Nova Beats ne voit RIEN tant qu'il ne cite pas l'artiste
    const discreetWish = await request(app)
      .post('/api/partner/network/matches')
      .set('Authorization', `Bearer ${artistToken}`)
      .send({
        targetPortalId: pBeat.body.portal.id,
        targetName: 'Nova Beats',
        projectScope: 'FUTURE_PROJECT',
        desiredRole: 'BEATMAKING',
        visibilityMode: 'DISCREET_MUTUAL_ONLY',
      });
    expect(discreetWish.status).toBe(201);
    expect(discreetWish.body.isMutualMatch).toBe(false);
    expect(discreetWish.body.notifiedTarget).toBe(false);

    const beatBefore = await request(app)
      .get('/api/partner/network/matches')
      .set('Authorization', `Bearer ${beatToken}`);
    expect(beatBefore.body.incomingSignals).toHaveLength(0);
    expect(beatBefore.body.unreadNotificationsCount).toBe(0);

    // 3.2 Nova Beats cite Koba Libreville à son tour -> MATCH MUTUEL INSTANTANÉ des 2 côtés !
    const mutualWish = await request(app)
      .post('/api/partner/network/matches')
      .set('Authorization', `Bearer ${beatToken}`)
      .send({
        targetPortalId: pArtist.body.portal.id,
        targetName: 'Koba Libreville',
        projectScope: 'FUTURE_PROJECT',
        desiredRole: 'BEATMAKING',
        visibilityMode: 'DISCREET_MUTUAL_ONLY',
      });
    expect(mutualWish.status).toBe(201);
    expect(mutualWish.body.isMutualMatch).toBe(true);
    expect(mutualWish.body.wishlist.status).toBe('MATCHED');

    const artistNotifs = await request(app)
      .get('/api/partner/network/matches')
      .set('Authorization', `Bearer ${artistToken}`);
    expect(artistNotifs.body.mutualMatches.length).toBeGreaterThanOrEqual(1);
    expect(
      artistNotifs.body.notifications.some((n: { kind: string }) => n.kind === 'MUTUAL_MATCH')
    ).toBe(true);

    // 3.3 Quota gratuit : 2e et 3e souhaits OK, 4e bloqué en 403 PRO_SUBSCRIPTION_REQUIRED, puis débloqué en Pro
    const w2 = await request(app)
      .post('/api/partner/network/matches')
      .set('Authorization', `Bearer ${artistToken}`)
      .send({ targetName: 'Studio Alpha', projectScope: 'FUTURE_PROJECT', desiredRole: 'STUDIO_SESSION', visibilityMode: 'NOTIFY_DIRECT' });
    const w3 = await request(app)
      .post('/api/partner/network/matches')
      .set('Authorization', `Bearer ${artistToken}`)
      .send({ targetName: 'Coloriste Beta', projectScope: 'FUTURE_PROJECT', desiredRole: 'COLOR_GRADING', visibilityMode: 'NOTIFY_DIRECT' });
    expect(w2.status).toBe(201);
    expect(w3.status).toBe(201);

    const w4Blocked = await request(app)
      .post('/api/partner/network/matches')
      .set('Authorization', `Bearer ${artistToken}`)
      .send({ targetName: 'Cadreur Gamma', projectScope: 'FUTURE_PROJECT', desiredRole: 'CINEMATOGRAPHY', visibilityMode: 'NOTIFY_DIRECT' });
    expect(w4Blocked.status).toBe(403);
    expect(w4Blocked.body.code).toBe('PRO_SUBSCRIPTION_REQUIRED');

    // Passage en Pro -> le 4e souhait passe immédiatement
    await request(app)
      .post('/api/partner/me/subscription')
      .set('Authorization', `Bearer ${artistToken}`)
      .send({ tier: 'PRO_MONTHLY' });

    const w4Allowed = await request(app)
      .post('/api/partner/network/matches')
      .set('Authorization', `Bearer ${artistToken}`)
      .send({ targetName: 'Cadreur Gamma', projectScope: 'FUTURE_PROJECT', desiredRole: 'CINEMATOGRAPHY', visibilityMode: 'NOTIFY_DIRECT' });
    expect(w4Allowed.status).toBe(201);
  });
});
