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
import {
  resetProPortfolioAndSafetyForTests,
  verifyDemoBinarySignature,
} from '../server/services/proPortfolioAndSafety.service';
import { buildContextualProposalDefaults } from '../src/shared/constants/proProfessionMessaging.config';

describe('Profils Pro Consultables, Démos 30s Compressées, Messages Métier & Signalements Abus', () => {
  beforeEach(() => {
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    resetPartnerPortalsForTests();
    resetProCollaborationNetworkForTests();
    resetProPortfolioAndSafetyForTests();
  });

  it('1. Adapte strictement les messages préremplis, services et conditions à chaque métier cliqué', () => {
    const forDirector = buildContextualProposalDefaults({
      senderEntityType: 'ARTIST',
      targetEntityType: 'DIRECTOR',
      targetName: 'Xreal',
      demoTitle: 'Clip Afropop Nuit',
    });
    expect(forDirector.serviceType).toMatch(/clip/i);
    expect(forDirector.openingMessage).toContain('Xreal');
    expect(forDirector.openingMessage).toContain('Clip Afropop Nuit');
    expect(forDirector.openingMessage).not.toMatch(/beat|mixage|mastering/i);

    const forBeatmaker = buildContextualProposalDefaults({
      senderEntityType: 'ARTIST',
      targetEntityType: 'BEATMAKER',
      targetName: 'Nova Beats',
    });
    expect(forBeatmaker.serviceType).toMatch(/beats|instrumentale/i);
    expect(forBeatmaker.openingMessage).toMatch(/beatmaker|instrumentales|prods/i);
    expect(forBeatmaker.openingMessage).not.toMatch(/clip vidéo|tournage/i);

    const forEngineer = buildContextualProposalDefaults({
      senderEntityType: 'ARTIST',
      targetEntityType: 'SOUND_ENGINEER',
      targetName: 'Ingé Kev',
    });
    expect(forEngineer.serviceType).toMatch(/Mixage|Mastering/i);
    expect(forEngineer.conditionsText).toContain('-14 LUFS');
    expect(forEngineer.openingMessage).toMatch(/ingénieur son|mixage/i);

    // Sens inverse : un Réalisateur qui écrit à un Artiste propose bien de la réalisation de clip
    const directorToArtist = buildContextualProposalDefaults({
      senderEntityType: 'DIRECTOR',
      targetEntityType: 'ARTIST',
      targetName: 'Koba GA',
      trackTitle: 'Libreville Nuit',
    });
    expect(directorToArtist.serviceType).toMatch(/clip/i);
    expect(directorToArtist.openingMessage).toContain('Koba GA');
    expect(directorToArtist.openingMessage).toContain('Libreville Nuit');
    expect(directorToArtist.openingMessage).toMatch(/réalisation de clip/i);
  });

  it('2. Vérifie les signatures binaires démos (Ogg/WebM/MP4/WebP acceptés, SVG/HTML bloqués) et applique la limite stricte 30s + quota Gratuit/Pro', async () => {
    // Signatures binaires réelles
    expect(verifyDemoBinarySignature(Buffer.from('OggS\x00\x02\x00\x00\x00\x00\x00\x00\x00\x00'))?.mediaKind).toBe('AUDIO');
    expect(verifyDemoBinarySignature(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x00, 0x00, 0x00]))?.mediaKind).toBe('VIDEO');
    expect(verifyDemoBinarySignature(Buffer.from('RIFF\x24\x00\x00\x00WEBP\x56\x50\x38\x20'))?.mediaKind).toBe('IMAGE');
    expect(verifyDemoBinarySignature(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toBeNull();
    expect(verifyDemoBinarySignature(Buffer.from('<!doctype html><script>evil()</script>'))).toBeNull();

    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-demo-1',
      email: 'admin@drop.ga',
      displayName: 'Admin DROP',
      role: 'ADMIN',
    });

    const proRes = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: 'Xreal Films',
        entityType: 'DIRECTOR',
        city: 'Libreville, Gabon',
        minRateFcfa: 400000,
        maxRateFcfa: 1200000,
        password: 'XrealPassword2026!',
      });
    const artistRes = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: 'Artiste Visiteur',
        entityType: 'ARTIST',
        password: 'ArtistPassword2026!',
      });

    const xrealToken = (
      await request(app)
        .post(`/api/partner/portal/${proRes.body.portal.slug}/login`)
        .send({ password: 'XrealPassword2026!' })
    ).body.token as string;
    const artistToken = (
      await request(app)
        .post(`/api/partner/portal/${artistRes.body.portal.slug}/login`)
        .send({ password: 'ArtistPassword2026!' })
    ).body.token as string;

    // 2.1 Démo > 30s strictement refusée (400)
    const tooLong = await request(app)
      .post('/api/partner/me/demos')
      .set('Authorization', `Bearer ${xrealToken}`)
      .send({
        title: 'Clip Trop Long',
        mediaKind: 'VIDEO',
        mediaUrl: 'https://djjgozsaylesngxshxey.supabase.co/storage/v1/object/public/audio_files/pro_demos/long.webm',
        mimeType: 'video/webm',
        durationSeconds: 45,
        originalSizeBytes: 15_000_000,
        compressedSizeBytes: 2_200_000,
        compressionCodec: 'VP9_720P_OPUS',
      });
    expect(tooLong.status).toBe(400);

    // 2.2 Publication de 3 démos 30s compressées (gratuit) -> la 4e est bloquée en 403
    let firstDemoId = '';
    for (let i = 1; i <= 3; i++) {
      const okDemo = await request(app)
        .post('/api/partner/me/demos')
        .set('Authorization', `Bearer ${xrealToken}`)
        .send({
          title: `Showreel Clip #${i}`,
          description: 'Tourné en 4K, étalonné DaVinci',
          mediaKind: 'VIDEO',
          mediaUrl: `https://djjgozsaylesngxshxey.supabase.co/storage/v1/object/public/audio_files/pro_demos/demo${i}.webm`,
          mimeType: 'video/webm',
          durationSeconds: 30,
          originalSizeBytes: 38_000_000,
          compressedSizeBytes: 2_100_000,
          compressionCodec: 'VP9_720P_OPUS',
          demoTag: 'Clip 4K',
        });
      expect(okDemo.status).toBe(201);
      expect(okDemo.body.demo.savedPercent).toBeGreaterThanOrEqual(90);
      if (i === 1) firstDemoId = okDemo.body.demo.id as string;
    }

    const fourthBlocked = await request(app)
      .post('/api/partner/me/demos')
      .set('Authorization', `Bearer ${xrealToken}`)
      .send({
        title: 'Showreel #4',
        mediaKind: 'VIDEO',
        mediaUrl: 'https://djjgozsaylesngxshxey.supabase.co/storage/v1/object/public/audio_files/pro_demos/demo4.webm',
        mimeType: 'video/webm',
        durationSeconds: 28,
        originalSizeBytes: 20_000_000,
        compressedSizeBytes: 1_900_000,
        compressionCodec: 'VP9_720P_OPUS',
      });
    expect(fourthBlocked.status).toBe(403);
    expect(fourthBlocked.body.code).toBe('PRO_SUBSCRIPTION_REQUIRED');

    // 2.3 Consultation du profil public de Xreal par l'Artiste + compteur de lecture réel
    const profileRes = await request(app)
      .get(`/api/partner/network/profiles/${encodeURIComponent(proRes.body.portal.id)}`)
      .set('Authorization', `Bearer ${artistToken}`);
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.profile.entityName).toBe('Xreal Films');
    expect(profileRes.body.demos).toHaveLength(3);
    expect(profileRes.body.demos[0].playsCount).toBe(0);

    const playRes = await request(app)
      .post(`/api/partner/network/demos/${encodeURIComponent(firstDemoId)}/play`)
      .set('Authorization', `Bearer ${artistToken}`);
    expect(playRes.status).toBe(200);
    expect(playRes.body.playsCount).toBe(1);

    // 2.4 Signalement d'abus sur la démo -> modération Admin retire la démo du profil consultable !
    const repRes = await request(app)
      .post('/api/partner/network/reports')
      .set('Authorization', `Bearer ${artistToken}`)
      .send({
        reportedPortalId: proRes.body.portal.id,
        targetKind: 'DEMO',
        targetRefId: firstDemoId,
        category: 'VOL_OEUVRE_DROITS',
        details: 'Cet extrait vidéo appartient à un autre réalisateur et a été mis en ligne sans autorisation.',
      });
    expect(repRes.status).toBe(201);
    const reportId = repRes.body.report.id as string;

    const adminList = await request(app)
      .get('/api/admin/pro-reports')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.reports).toHaveLength(1);

    const resolveRes = await request(app)
      .patch(`/api/admin/pro-reports/${encodeURIComponent(reportId)}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'RESOLVED_WARNED',
        hideReportedDemo: true,
        adminResolutionNote: 'Démo retirée après vérification des droits.',
      });
    expect(resolveRes.status).toBe(200);

    const profileAfter = await request(app)
      .get(`/api/partner/network/profiles/${encodeURIComponent(proRes.body.portal.id)}`)
      .set('Authorization', `Bearer ${artistToken}`);
    expect(profileAfter.body.demos).toHaveLength(2);
    expect(profileAfter.body.demos.some((d: { id: string }) => d.id === firstDemoId)).toBe(false);
  });
});
