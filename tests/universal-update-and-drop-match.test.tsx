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

  it('2. Drop Match Pro : refuse les noms manuels hors base, exige un pro officiel inscrit, suit le cycle 4 étapes (Envoyé -> Reçu -> Lu -> Chat) et trace les accusés chat (Envoyé / Reçu / Lu)', async () => {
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

    // 2.2 Création du portail Artiste gratuit + portail Réalisateur officiel "Xreal"
    const artistPortalRes = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: track.artist,
        entityType: 'ARTIST',
        password: 'ArtistMatch2026!',
      });
    expect(artistPortalRes.status).toBe(201);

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
    const xrealPortalId = xrealPortalRes.body.portal.id as string;

    const artistLogin = await request(app)
      .post(`/api/partner/portal/${artistPortalRes.body.portal.slug}/login`)
      .send({ password: 'ArtistMatch2026!' });
    const artistToken = artistLogin.body.token as string;

    const xrealLogin = await request(app)
      .post(`/api/partner/portal/${xrealPortalRes.body.portal.slug}/login`)
      .send({ password: 'XrealDirector2026!' });
    const xrealToken = xrealLogin.body.token as string;

    // 2.3 Règle stricte : saisir un nom libre / non inscrit sans targetPortalId valide est REJETÉ (400)
    const manualRejected = await request(app)
      .post('/api/partner/network/matches')
      .set('Authorization', `Bearer ${artistToken}`)
      .send({
        targetName: 'NomFantomeNonInscrit',
        projectScope: 'FUTURE_PROJECT',
        desiredRole: 'CLIP_DIRECTION',
        visibilityMode: 'NOTIFY_DIRECT',
      });
    expect(manualRejected.status).toBe(400);

    const fakeIdRejected = await request(app)
      .post('/api/partner/network/matches')
      .set('Authorization', `Bearer ${artistToken}`)
      .send({
        targetPortalId: 'portal-inexistant-999',
        targetName: 'NomFantomeNonInscrit',
        projectScope: 'FUTURE_PROJECT',
        desiredRole: 'CLIP_DIRECTION',
        visibilityMode: 'NOTIFY_DIRECT',
      });
    expect(fakeIdRejected.status).toBe(400);
    expect(fakeIdRejected.body.code).toBe('OFFICIAL_PORTAL_REQUIRED');

    // 2.4 L'artiste sélectionne officiellement "Xreal" dans la base DROP -> Étape 1 : SENT (Envoyé)
    const wishRes = await request(app)
      .post('/api/partner/network/matches')
      .set('Authorization', `Bearer ${artistToken}`)
      .send({
        targetPortalId: xrealPortalId,
        targetName: 'Xreal',
        projectScope: 'SPECIFIC_TRACK',
        trackId: track.id,
        trackTitle: track.title,
        desiredRole: 'CLIP_DIRECTION',
        visibilityMode: 'NOTIFY_DIRECT',
        intentNote: 'J’aime beaucoup ton travail, je te vois bien réaliser le clip de ce son.',
      });
    expect(wishRes.status).toBe(201);
    expect(wishRes.body.wishlist.targetIsRegisteredOnDrop).toBe(true);
    expect(wishRes.body.wishlist.trackingStage).toBe('SENT');
    expect(wishRes.body.wishlist.deliveredAtIso).toBeNull();
    expect(wishRes.body.wishlist.viewedAtIso).toBeNull();
    const wishId = wishRes.body.wishlist.id as string;

    // 2.5 Tant que Xreal est GRATUIT : il voit qu'un pro veut travailler avec lui (pastille non lue = 1),
    // mais l'identité exacte est masquée côté serveur (Révélation via abonnement DROP Pro)
    const xrealDash = await request(app)
      .get('/api/partner/me/dashboard')
      .set('Authorization', `Bearer ${xrealToken}`);
    expect(xrealDash.status).toBe(200);
    expect(xrealDash.body.matchUnreadCount).toBe(1);
    expect(xrealDash.body.notificationCounts.matchUnread).toBe(1);

    const xrealMatchesFree = await request(app)
      .get('/api/partner/network/matches')
      .set('Authorization', `Bearer ${xrealToken}`);
    expect(xrealMatchesFree.status).toBe(200);
    expect(xrealMatchesFree.body.anonymizationGuarantee).toBe('PRO_TO_PRO_ZERO_LISTENER_PII');
    expect(xrealMatchesFree.body.incomingSignals).toHaveLength(1);
    expect(xrealMatchesFree.body.incomingSignals[0].isIdentityLockedForFree).toBe(true);
    expect(xrealMatchesFree.body.incomingSignals[0].requesterPortalId).toBe('');
    expect(xrealMatchesFree.body.incomingSignals[0].requesterName).not.toContain(track.artist);
    expect(xrealMatchesFree.body.lockedIncomingCount).toBe(1);

    // En gratuit, tenter d'ouvrir le chat sur ce signal masqué renvoie 403 PRO_SUBSCRIPTION_REQUIRED
    const blockedChatFree = await request(app)
      .post(`/api/partner/network/matches/${encodeURIComponent(wishId)}/start-chat`)
      .set('Authorization', `Bearer ${xrealToken}`)
      .send({});
    expect(blockedChatFree.status).toBe(403);
    expect(blockedChatFree.body.code).toBe('PRO_SUBSCRIPTION_REQUIRED');

    // Xreal active DROP Pro -> Révélation immédiate de l'identité complète !
    await request(app)
      .post('/api/partner/me/subscription')
      .set('Authorization', `Bearer ${xrealToken}`)
      .send({ tier: 'PRO_MONTHLY' });

    const xrealMatches = await request(app)
      .get('/api/partner/network/matches')
      .set('Authorization', `Bearer ${xrealToken}`);
    expect(xrealMatches.status).toBe(200);
    expect(xrealMatches.body.incomingSignals[0].isIdentityLockedForFree).toBe(false);
    expect(xrealMatches.body.incomingSignals[0].requesterName).toBe(track.artist);
    expect(xrealMatches.body.notifications[0].headline).toContain(track.artist);
    expect(xrealMatches.body.notifications[0].headline).toContain('réaliser son clip');
    expect(xrealMatches.body.notifications[0].trackTitle).toBe(track.title);

    // Zéro fuite de données auditeurs
    const serialized = JSON.stringify(xrealMatches.body);
    expect(serialized).not.toContain('AuditeurPriveConfidentiel');
    expect(serialized).not.toContain('auditeur.prive.match@drop.ga');

    const artistSeesDelivered = await request(app)
      .get('/api/partner/network/matches')
      .set('Authorization', `Bearer ${artistToken}`);
    expect(artistSeesDelivered.body.outgoingWishes[0].trackingStage).toBe('DELIVERED');
    expect(artistSeesDelivered.body.outgoingWishes[0].deliveredAtIso).toBeTruthy();
    expect(artistSeesDelivered.body.outgoingWishes[0].viewedAtIso).toBeNull();

    // 2.6 Xreal consulte le signal -> Étape 3 : VIEWED (Lu)
    const viewRes = await request(app)
      .post(`/api/partner/network/matches/${encodeURIComponent(wishId)}/viewed`)
      .set('Authorization', `Bearer ${xrealToken}`)
      .send({});
    expect(viewRes.status).toBe(200);
    expect(viewRes.body.viewedAtIso).toBeTruthy();

    const artistSeesViewed = await request(app)
      .get('/api/partner/network/matches')
      .set('Authorization', `Bearer ${artistToken}`);
    expect(artistSeesViewed.body.outgoingWishes[0].trackingStage).toBe('VIEWED');
    expect(artistSeesViewed.body.outgoingWishes[0].viewedAtIso).toBeTruthy();

    // 2.7 En 1 clic, Xreal lance la discussion interne -> Étape 4 : CONVERSATION_STARTED
    const startChatRes = await request(app)
      .post(`/api/partner/network/matches/${encodeURIComponent(wishId)}/start-chat`)
      .set('Authorization', `Bearer ${xrealToken}`)
      .send({});
    expect(startChatRes.status).toBe(201);
    expect(startChatRes.body.collaborationId).toBeTruthy();
    expect(startChatRes.body.wishlist.status).toBe('CONVERSATION_STARTED');
    expect(startChatRes.body.wishlist.trackingStage).toBe('CONVERSATION_STARTED');
    expect(startChatRes.body.wishlist.respondedAtIso).toBeTruthy();
    const collabId = startChatRes.body.collaborationId as string;

    // L'artiste reçoit la notification d'ouverture du chat et voit le suivi à l'étape finale
    const artistMatchesAfter = await request(app)
      .get('/api/partner/network/matches')
      .set('Authorization', `Bearer ${artistToken}`);
    expect(artistMatchesAfter.body.outgoingWishes[0].trackingStage).toBe('CONVERSATION_STARTED');
    expect(
      artistMatchesAfter.body.notifications.some(
        (n: { kind: string }) => n.kind === 'CHAT_OPENED_FROM_MATCH'
      )
    ).toBe(true);

    // 2.8 Accusés de réception Chat Pro (Envoyé -> Reçu -> Lu)
    // On passe l'artiste en Pro pour tester l'échange déverrouillé complet, puis on teste avec un 2e artiste gratuit
    await request(app)
      .post('/api/partner/me/subscription')
      .set('Authorization', `Bearer ${artistToken}`)
      .send({ tier: 'PRO_MONTHLY' });

    const msgSendRes = await request(app)
      .post(`/api/partner/network/collaborations/${encodeURIComponent(collabId)}/messages`)
      .set('Authorization', `Bearer ${xrealToken}`)
      .send({ body: 'Salut ! Je suis disponible la semaine prochaine pour le repérage du clip.' });
    expect(msgSendRes.status).toBe(201);
    const msgId = msgSendRes.body.message.id as string;

    // Avant ouverture par l'artiste : Xreal voit "SENT"
    const xrealColsBefore = await request(app)
      .get('/api/partner/network/collaborations')
      .set('Authorization', `Bearer ${xrealToken}`);
    const sentMsgBefore = xrealColsBefore.body.collaborations
      .find((c: { id: string }) => c.id === collabId)
      .messages.find((m: { id: string }) => m.id === msgId);
    expect(sentMsgBefore.deliveryStatus).toBe('SENT');
    expect(sentMsgBefore.deliveredAtIso).toBeNull();
    expect(sentMsgBefore.readAtIso).toBeNull();

    // L'artiste charge ses collaborations -> accusé "DELIVERED" (Reçu) + compteur non lus > 0
    const artistCols = await request(app)
      .get('/api/partner/network/collaborations')
      .set('Authorization', `Bearer ${artistToken}`);
    const artistCol = artistCols.body.collaborations.find(
      (c: { id: string }) => c.id === collabId
    );
    expect(artistCol.unreadIncomingCount).toBeGreaterThanOrEqual(1);

    const xrealColsDelivered = await request(app)
      .get('/api/partner/network/collaborations')
      .set('Authorization', `Bearer ${xrealToken}`);
    const sentMsgDelivered = xrealColsDelivered.body.collaborations
      .find((c: { id: string }) => c.id === collabId)
      .messages.find((m: { id: string }) => m.id === msgId);
    expect(sentMsgDelivered.deliveryStatus).toBe('DELIVERED');
    expect(sentMsgDelivered.deliveredAtIso).toBeTruthy();
    expect(sentMsgDelivered.readAtIso).toBeNull();

    // L'artiste ouvre le fil -> POST /read -> accusé "READ" (Lu)
    const readRes = await request(app)
      .post(`/api/partner/network/collaborations/${encodeURIComponent(collabId)}/read`)
      .set('Authorization', `Bearer ${artistToken}`)
      .send({});
    expect(readRes.status).toBe(200);
    expect(readRes.body.markedReadCount).toBeGreaterThanOrEqual(1);

    const xrealColsRead = await request(app)
      .get('/api/partner/network/collaborations')
      .set('Authorization', `Bearer ${xrealToken}`);
    const sentMsgRead = xrealColsRead.body.collaborations
      .find((c: { id: string }) => c.id === collabId)
      .messages.find((m: { id: string }) => m.id === msgId);
    expect(sentMsgRead.deliveryStatus).toBe('READ');
    expect(sentMsgRead.readAtIso).toBeTruthy();

    // 2.9 Sécurité : si Xreal (Pro) écrit à un artiste resté Gratuit, le message flouté passe à DELIVERED mais JAMAIS à READ tant que le destinataire n'est pas Pro
    const freeArtistRes = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ entityName: 'Jeune Artiste Gratuit', entityType: 'ARTIST', password: 'FreeArt2026!' });
    const freeArtistToken = (
      await request(app)
        .post(`/api/partner/portal/${freeArtistRes.body.portal.slug}/login`)
        .send({ password: 'FreeArt2026!' })
    ).body.token as string;

    const directFreeCol = await request(app)
      .post('/api/partner/network/collaborations/instant-open')
      .set('Authorization', `Bearer ${xrealToken}`)
      .send({ targetPortalId: freeArtistRes.body.portal.id });
    const freeCollabId = directFreeCol.body.collaborationId as string;

    const proSecretMsgRes = await request(app)
      .post(`/api/partner/network/collaborations/${encodeURIComponent(freeCollabId)}/messages`)
      .set('Authorization', `Bearer ${xrealToken}`)
      .send({ body: 'Budget Pro confidentiel : 850 000 FCFA avec drone 4K.' });
    expect(proSecretMsgRes.status).toBe(201);
    const proMsgId = proSecretMsgRes.body.message.id as string;

    await request(app)
      .get('/api/partner/network/collaborations')
      .set('Authorization', `Bearer ${freeArtistToken}`);
    const freeReadAttempt = await request(app)
      .post(`/api/partner/network/collaborations/${encodeURIComponent(freeCollabId)}/read`)
      .set('Authorization', `Bearer ${freeArtistToken}`)
      .send({});
    expect(freeReadAttempt.status).toBe(200);
    expect(freeReadAttempt.body.markedReadCount).toBe(0);

    const xrealSeesNotReadYet = await request(app)
      .get('/api/partner/network/collaborations')
      .set('Authorization', `Bearer ${xrealToken}`);
    const proMsgState = xrealSeesNotReadYet.body.collaborations
      .find((c: { id: string }) => c.id === freeCollabId)
      .messages.find((m: { id: string }) => m.id === proMsgId);
    expect(proMsgState.deliveryStatus).toBe('DELIVERED');
    expect(proMsgState.readAtIso).toBeNull();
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

    // 3.3 Quota gratuit : création des 3 pros officiels en base, 2e et 3e souhaits OK, 4e bloqué en 403 PRO_SUBSCRIPTION_REQUIRED, puis débloqué en Pro
    const pStudio = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ entityName: 'Studio Alpha', entityType: 'RECORDING_STUDIO', password: 'StudioAlpha2026!' });
    const pColor = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ entityName: 'Coloriste Beta', entityType: 'COLORIST', password: 'ColorBeta2026!' });
    const pCam = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ entityName: 'Cadreur Gamma', entityType: 'CAMERAMAN', password: 'CamGamma2026!' });

    const w2 = await request(app)
      .post('/api/partner/network/matches')
      .set('Authorization', `Bearer ${artistToken}`)
      .send({
        targetPortalId: pStudio.body.portal.id,
        targetName: 'Studio Alpha',
        projectScope: 'FUTURE_PROJECT',
        desiredRole: 'STUDIO_SESSION',
        visibilityMode: 'NOTIFY_DIRECT',
      });
    const w3 = await request(app)
      .post('/api/partner/network/matches')
      .set('Authorization', `Bearer ${artistToken}`)
      .send({
        targetPortalId: pColor.body.portal.id,
        targetName: 'Coloriste Beta',
        projectScope: 'FUTURE_PROJECT',
        desiredRole: 'COLOR_GRADING',
        visibilityMode: 'NOTIFY_DIRECT',
      });
    expect(w2.status).toBe(201);
    expect(w3.status).toBe(201);

    const w4Blocked = await request(app)
      .post('/api/partner/network/matches')
      .set('Authorization', `Bearer ${artistToken}`)
      .send({
        targetPortalId: pCam.body.portal.id,
        targetName: 'Cadreur Gamma',
        projectScope: 'FUTURE_PROJECT',
        desiredRole: 'CINEMATOGRAPHY',
        visibilityMode: 'NOTIFY_DIRECT',
      });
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
      .send({
        targetPortalId: pCam.body.portal.id,
        targetName: 'Cadreur Gamma',
        projectScope: 'FUTURE_PROJECT',
        desiredRole: 'CINEMATOGRAPHY',
        visibilityMode: 'NOTIFY_DIRECT',
      });
    expect(w4Allowed.status).toBe(201);
  });
});
