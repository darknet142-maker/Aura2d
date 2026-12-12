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
import { resetProPortfolioAndSafetyForTests } from '../server/services/proPortfolioAndSafety.service';
import {
  extractYoutubeVideoId,
  generateAssistedProLegalTemplates,
} from '../src/shared/constants/proCommercialAndLegal.config';

describe('Pro Tarifs/Sur-devis, Clauses Assistées, CGU/Mentions Publiques, Avis, YouTube In-App & Chat 1-Clic', () => {
  beforeEach(() => {
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    resetPartnerPortalsForTests();
    resetProCollaborationNetworkForTests();
    resetProCollaborationMatchForTests();
    resetProPortfolioAndSafetyForTests();
  });

  async function createSignedPortal(
    app: ReturnType<typeof createDropApiApp>,
    adminToken: string,
    payload: { entityName: string; entityType: string; password: string; proPlanTier?: string }
  ) {
    const res = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(payload);
    expect(res.status).toBe(201);
    const login = await request(app)
      .post(`/api/partner/portal/${res.body.portal.slug}/login`)
      .send({ password: payload.password });
    expect(login.status).toBe(200);
    return {
      portal: res.body.portal as { id: string; slug: string; entityName: string },
      token: login.body.token as string,
    };
  }

  it('1. Valide strictement les liens YouTube in-app (youtube-nocookie) et rejette toute URL arbitraire ou malveillante', async () => {
    expect(extractYoutubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYoutubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=12')).toBe('dQw4w9WgXcQ');
    expect(extractYoutubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYoutubeVideoId('https://evil.example.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(extractYoutubeVideoId('javascript:alert(1)')).toBeNull();

    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-yt-1',
      email: 'admin@drop.ga',
      displayName: 'Admin DROP',
      role: 'ADMIN',
    });
    const director = await createSignedPortal(app, adminToken, {
      entityName: 'Studio Vision LBV',
      entityType: 'DIRECTOR',
      password: 'Vision2026!',
    });

    const badYt = await request(app)
      .post('/api/partner/me/demos')
      .set('Authorization', `Bearer ${director.token}`)
      .send({
        title: 'Lien piégé',
        mediaKind: 'YOUTUBE',
        mediaUrl: 'https://phishing.site/embed/dQw4w9WgXcQ',
      });
    expect(badYt.status).toBe(400);

    const goodYt = await request(app)
      .post('/api/partner/me/demos')
      .set('Authorization', `Bearer ${director.token}`)
      .send({
        title: 'Showreel Clips 4K Libreville',
        description: 'Réalisation complète + étalonnage',
        mediaKind: 'YOUTUBE',
        mediaUrl: 'https://youtu.be/dQw4w9WgXcQ',
        demoTag: 'Clip 4K',
      });
    expect(goodYt.status).toBe(201);
    expect(goodYt.body.demo.mediaKind).toBe('YOUTUBE');
    expect(goodYt.body.demo.youtubeVideoId).toBe('dQw4w9WgXcQ');
    expect(goodYt.body.demo.mediaUrl).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1'
    );
    expect(goodYt.body.demo.posterUrl).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  });

  it('2. Tarifs multi-prestations (Fixe, Fourchette, Sur devis), Clauses assistées & CGU/Mentions légales consultables publiquement', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-legal-1',
      email: 'admin@drop.ga',
      displayName: 'Admin DROP',
      role: 'ADMIN',
    });
    const director = await createSignedPortal(app, adminToken, {
      entityName: 'Xreal Films',
      entityType: 'DIRECTOR',
      password: 'XrealLegal2026!',
      proPlanTier: 'PRO_MONTHLY',
    });

    const commercialTerms = {
      paymentDelayOptions: ['Acompte 50 % à la commande / Solde 50 % à la livraison'],
      volumeDiscountOptions: ['Tarif dégressif dès 2 prestations (-10 %)'],
      cancellationClauses: ['Annulation gratuite jusqu’à 7 jours avant la date prévue'],
      latePenaltyClauses: ['Suspension de la livraison des masters finaux jusqu’au solde'],
      deliverablesAndRightsClauses: ['2 séries de retouches / révisions incluses'],
      customNegotiationNote: 'Tout se discute librement selon la complexité du tournage.',
    };
    const generatedLegal = generateAssistedProLegalTemplates({
      entityName: 'Xreal Films',
      professionLabel: 'Réalisateur Clip',
      city: 'Libreville, Gabon',
      legalProfile: {
        legalStatus: 'Société (SARL / SAS / SA)',
        companyOrTradeName: 'Xreal Films SARL',
        registrationNumber: 'GA-LBV-2026-B-00991',
        businessAddress: 'Batterie IV, Libreville',
        professionalContact: 'booking@xrealfilms.ga',
      },
      commercialTerms,
    });

    const saveRes = await request(app)
      .patch('/api/partner/me/settings')
      .set('Authorization', `Bearer ${director.token}`)
      .send({
        pricingPackages: [
          {
            id: 'pkg-1',
            title: 'Clip Standard 1 jour',
            pricingMode: 'FIXED',
            priceFcfa: 350000,
            unitLabel: 'par clip',
            deliveryDays: 10,
            negotiable: true,
            details: 'Caméra cinéma 4K + montage + étalonnage.',
          },
          {
            id: 'pkg-2',
            title: 'Production Cinéma + Drone + Figurants',
            pricingMode: 'ON_QUOTE',
            priceFcfa: 600000,
            unitLabel: 'par projet',
            deliveryDays: 21,
            negotiable: true,
            details: 'Tarif modulable sur devis selon le scénario.',
          },
        ],
        commercialTerms,
        legalProfile: {
          legalStatus: 'Société (SARL / SAS / SA)',
          companyOrTradeName: 'Xreal Films SARL',
          registrationNumber: 'GA-LBV-2026-B-00991',
          businessAddress: 'Batterie IV, Libreville',
          professionalContact: 'booking@xrealfilms.ga',
          ...generatedLegal,
        },
      });
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.portal.pricingPackages).toHaveLength(2);
    expect(saveRes.body.portal.pricingPackages[1].pricingMode).toBe('ON_QUOTE');

    // Consultation publique sans authentification des CGU & Mentions légales du pro
    const pubLegal = await request(app).get(`/api/public/pro/${director.portal.slug}/legal`);
    expect(pubLegal.status).toBe(200);
    expect(pubLegal.body.legal.legalProfile.companyOrTradeName).toBe('Xreal Films SARL');
    expect(pubLegal.body.legal.legalProfile.cguText).toContain('Acompte 50 %');
    expect(pubLegal.body.legal.legalProfile.mentionsLegalesText).toContain('GA-LBV-2026-B-00991');
    expect(pubLegal.body.legal.pricingPackages).toHaveLength(2);
  });

  it('3. Contact 1-Clic Direct idempotent + Pastilles globales + Avis Publics (Collaboration vérifiée, droit de réponse, signalement & modération)', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-rev-1',
      email: 'admin@drop.ga',
      displayName: 'Admin DROP',
      role: 'ADMIN',
    });

    const artist = await createSignedPortal(app, adminToken, {
      entityName: 'Koba Star',
      entityType: 'ARTIST',
      password: 'KobaStar2026!',
      proPlanTier: 'PRO_MONTHLY',
    });
    const beatmaker = await createSignedPortal(app, adminToken, {
      entityName: 'Pulse Beats',
      entityType: 'BEATMAKER',
      password: 'PulseBeats2026!',
      proPlanTier: 'PRO_MONTHLY',
    });

    // 3.1 Ouverture chat 1-clic direct (idempotent : un 2e clic renvoie le même fil)
    const open1 = await request(app)
      .post('/api/partner/network/collaborations/instant-open')
      .set('Authorization', `Bearer ${artist.token}`)
      .send({ targetPortalId: beatmaker.portal.id });
    expect(open1.status).toBe(201);
    expect(open1.body.created).toBe(true);
    const collabId = open1.body.collaborationId as string;

    const open2 = await request(app)
      .post('/api/partner/network/collaborations/instant-open')
      .set('Authorization', `Bearer ${artist.token}`)
      .send({ targetPortalId: beatmaker.portal.id });
    expect(open2.status).toBe(200);
    expect(open2.body.created).toBe(false);
    expect(open2.body.collaborationId).toBe(collabId);

    // Envoi direct d'un message -> la pastille globale collabUnreadMessages s'incrémente chez Pulse Beats !
    const send1 = await request(app)
      .post(`/api/partner/network/collaborations/${encodeURIComponent(collabId)}/messages`)
      .set('Authorization', `Bearer ${artist.token}`)
      .send({ body: 'Salut Pulse ! Je veux 2 instrus Ntcham pour mon EP, quel devis ?' });
    expect(send1.status).toBe(201);

    const beatDash = await request(app)
      .get('/api/partner/me/dashboard')
      .set('Authorization', `Bearer ${beatmaker.token}`);
    expect(beatDash.status).toBe(200);
    expect(beatDash.body.notificationCounts.collabUnreadMessages).toBeGreaterThanOrEqual(1);
    expect(beatDash.body.notificationCounts.totalAttention).toBeGreaterThanOrEqual(1);

    // Acceptation de l'accord pour obtenir le badge "Collaboration vérifiée DROP" sur l'avis
    await request(app)
      .patch(`/api/partner/network/collaborations/${encodeURIComponent(collabId)}/status`)
      .set('Authorization', `Bearer ${beatmaker.token}`)
      .send({ status: 'ACCEPTED' });

    // 3.2 Blocage de l'auto-avis
    const selfRev = await request(app)
      .post(`/api/partner/network/profiles/${beatmaker.portal.id}/reviews`)
      .set('Authorization', `Bearer ${beatmaker.token}`)
      .send({
        rating: 5,
        reliabilityTags: ['QUALITE_PRO'],
        comment: 'Je me mets 5 étoiles moi-même !',
      });
    expect(selfRev.status).toBe(400);

    // 3.3 Publication d'un avis public vérifié par l'artiste
    const revRes = await request(app)
      .post(`/api/partner/network/profiles/${beatmaker.portal.id}/reviews`)
      .set('Authorization', `Bearer ${artist.token}`)
      .send({
        rating: 5,
        reliabilityTags: ['PONCTUEL', 'QUALITE_PRO', 'TARIFS_TRANSPARENTS'],
        comment: 'Pro ultra fiable, instrus livrés avant la date prévue et mix propres.',
        collaborationId: collabId,
      });
    expect(revRes.status).toBe(201);
    expect(revRes.body.review.isVerifiedCollaboration).toBe(true);
    expect(revRes.body.summary.averageRating).toBe(5);
    const reviewId = revRes.body.review.id as string;

    // 3.4 Droit de réponse public du professionnel évalué
    const replyRes = await request(app)
      .post(`/api/partner/network/reviews/${encodeURIComponent(reviewId)}/reply`)
      .set('Authorization', `Bearer ${beatmaker.token}`)
      .send({ replyText: 'Merci beaucoup Koba ! Super collaboration fluide sur ton EP.' });
    expect(replyRes.status).toBe(200);
    expect(replyRes.body.review.ownerReply).toContain('Merci beaucoup Koba');

    // 3.5 Profil consultable + Annuaire exposent la note réelle et les avis publics
    const profRes = await request(app)
      .get(`/api/partner/network/profiles/${beatmaker.portal.id}`)
      .set('Authorization', `Bearer ${artist.token}`);
    expect(profRes.status).toBe(200);
    expect(profRes.body.profile.trustStats.averageRating).toBe(5);
    expect(profRes.body.profile.trustStats.reviewsCount).toBe(1);
    expect(profRes.body.reviews[0].ownerReply).toContain('Merci beaucoup Koba');

    // 3.6 Signalement d'un avis + masquage par la modération Admin DROP
    const repRes = await request(app)
      .post('/api/partner/network/reports')
      .set('Authorization', `Bearer ${artist.token}`)
      .send({
        reportedPortalId: beatmaker.portal.id,
        targetKind: 'REVIEW',
        targetRefId: reviewId,
        category: 'CONTENU_INAPPROPRIE',
        details: 'Signalement test pour vérifier la modération d’avis public sur DROP.',
      });
    expect(repRes.status).toBe(201);
    const reportId = repRes.body.report.id as string;

    const modRes = await request(app)
      .patch(`/api/admin/pro-reports/${encodeURIComponent(reportId)}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'RESOLVED_WARNED',
        adminResolutionNote: 'Avis masqué après vérification.',
        hideReportedDemo: true,
      });
    expect(modRes.status).toBe(200);

    const profAfterHide = await request(app)
      .get(`/api/partner/network/profiles/${beatmaker.portal.id}`)
      .set('Authorization', `Bearer ${artist.token}`);
    expect(profAfterHide.body.reviews).toHaveLength(0);
  });
});
