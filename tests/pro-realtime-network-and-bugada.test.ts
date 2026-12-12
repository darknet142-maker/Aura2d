import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import {
  resetAuthRevocationsForTests,
  signServerSessionToken,
} from '../server/middleware/auth';
import { resetAuthStoreForTests } from '../server/services/authStore.service';
import { resetSessionAudit24x7ForTests } from '../server/services/sessionAudit24x7.service';
import { resetPartnerPortalsForTests } from '../server/services/partnerPortal.service';
import {
  recordAnonymizedStreamEvent,
  resetRealtimeListeningAnalyticsForTests,
} from '../server/services/realtimeListeningAnalytics.service';
import { resetProCollaborationNetworkForTests } from '../server/services/proCollaborationNetwork.service';
import { resetBugadaPortalForTests } from '../server/services/bugadaPortal.service';
import { resetBlueBadgeRegistryForTests } from '../server/services/blueBadgeRegistry.service';

const SECRET_LISTENER_NAME = 'AuditeurConfidentielSecret99';
const SECRET_LISTENER_EMAIL = 'confidentiel.secret99@drop.ga';

describe('Temps Réel Pro Anonymisé, Réseau Collaboratif Métiers & Portail Exclusif BUGADA', () => {
  beforeEach(() => {
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    resetSessionAudit24x7ForTests();
    resetPartnerPortalsForTests();
    resetRealtimeListeningAnalyticsForTests();
    resetProCollaborationNetworkForTests();
    resetBugadaPortalForTests();
    resetBlueBadgeRegistryForTests();
  });

  it('1. Calcule les écoutes temps réel par titre, pics simultanés et périodes pour un artiste SANS JAMAIS exposer les noms/comptes auditeurs', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-pro-test',
      email: 'admin@drop.ga',
      displayName: 'Admin DROP',
      role: 'ADMIN',
    });

    // Récupère un vrai titre du catalogue seed
    const catRes = await request(app).get('/api/catalogue');
    expect(catRes.status).toBe(200);
    const firstAlbum = catRes.body.catalogue[0];
    const targetTrack = firstAlbum.tracks[0];
    const artistName = targetTrack.artist as string;

    // 1. Crée un portail Artiste Pro pour cet artiste
    const portalRes = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: artistName,
        entityType: 'ARTIST',
        proPlanTier: 'PRO_MONTHLY',
        password: 'ArtistPortal2026#Safe',
      });
    expect(portalRes.status).toBe(201);
    const slug = portalRes.body.portal.slug as string;

    const loginRes = await request(app)
      .post(`/api/partner/portal/${slug}/login`)
      .send({ password: 'ArtistPortal2026#Safe' });
    expect(loginRes.status).toBe(200);
    const artistToken = loginRes.body.token as string;

    // 2. Deux auditeurs réels (avec noms confidentiels) lancent la lecture de cette chanson
    const reg1 = await request(app).post('/api/auth/register').send({
      email: SECRET_LISTENER_EMAIL,
      password: 'ListenerPass2026#Ok!',
      displayName: SECRET_LISTENER_NAME,
    });
    const reg2 = await request(app).post('/api/auth/register').send({
      email: 'deuxieme.confidentiel@drop.ga',
      password: 'ListenerPass2026#Ok!',
      displayName: 'DeuxiemeAuditeurSecret',
    });

    await request(app)
      .post('/api/sessions/heartbeat')
      .set('Authorization', `Bearer ${reg1.body.accessToken}`)
      .send({
        sessionId: 'sess-live-0001',
        currentTrackId: targetTrack.id,
        currentTrackTitle: targetTrack.title,
        currentArtistName: artistName,
        isPlaying: true,
        audioQuality: 'FLAC',
        deviceType: 'MOBILE',
      });

    await request(app)
      .post('/api/sessions/heartbeat')
      .set('Authorization', `Bearer ${reg2.body.accessToken}`)
      .send({
        sessionId: 'sess-live-0002',
        currentTrackId: targetTrack.id,
        currentTrackTitle: targetTrack.title,
        currentArtistName: artistName,
        isPlaying: true,
        audioQuality: 'OPUS_128',
        deviceType: 'DESKTOP',
      });

    await recordAnonymizedStreamEvent({
      trackId: targetTrack.id,
      artistName,
      listenedSeconds: 170,
      trackDurationSeconds: targetTrack.duration || 180,
      audioQuality: 'FLAC',
      deviceType: 'MOBILE',
      cityLabel: 'Libreville',
      countryCode: 'GA',
    });

    // 3. L'artiste consulte son temps réel -> 2 auditeurs actifs, pic >= 2, ZÉRO PII auditeur
    const rtRes = await request(app)
      .get('/api/partner/me/realtime')
      .set('Authorization', `Bearer ${artistToken}`);
    expect(rtRes.status).toBe(200);
    expect(rtRes.body.realtimeAnalytics.anonymizationGuarantee).toBe('AGGREGATED_ZERO_PII');
    expect(rtRes.body.realtimeAnalytics.totalCurrentListeners).toBe(2);
    expect(rtRes.body.realtimeAnalytics.allTimePeak.maxConcurrentListeners).toBeGreaterThanOrEqual(2);
    expect(rtRes.body.realtimeAnalytics.allTimePeak.peakTrackTitle).toBe(targetTrack.title);
    expect(rtRes.body.realtimeAnalytics.periodSummary.today).toBeGreaterThanOrEqual(1);

    const serialized = JSON.stringify(rtRes.body);
    expect(serialized).not.toContain(SECRET_LISTENER_NAME);
    expect(serialized).not.toContain(SECRET_LISTENER_EMAIL);
    expect(serialized).not.toContain('DeuxiemeAuditeurSecret');
    expect(serialized).not.toContain(reg1.body.user.id);

    // 4. L'auditeur 1 se déconnecte -> le compteur temps réel redescend immédiatement à 1
    await request(app).post('/api/sessions/disconnect').send({
      sessionId: 'sess-live-0001',
      reason: 'LOGOUT',
    });
    const rtAfter = await request(app)
      .get('/api/partner/me/realtime')
      .set('Authorization', `Bearer ${artistToken}`);
    expect(rtAfter.body.realtimeAnalytics.totalCurrentListeners).toBe(1);
    // Le pic historique reste conservé à 2
    expect(rtAfter.body.realtimeAnalytics.allTimePeak.maxConcurrentListeners).toBe(2);
  });

  it('2. Réseau Pro Collaboratif : Réalisateur crée une campagne pub Pro, repère une chanson sans clip, négocie en chat interne et conclut un accord avec l’artiste', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-collab-test',
      email: 'admin@drop.ga',
      displayName: 'Admin DROP',
      role: 'ADMIN',
    });

    const catRes = await request(app).get('/api/catalogue');
    const track = catRes.body.catalogue[0].tracks[0];

    const artistPortalRes = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: track.artist,
        entityType: 'ARTIST',
        proPlanTier: 'PRO_MONTHLY',
        password: 'ArtistCollab2026!',
      });
    const directorPortalRes = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: 'Studio Vision Libreville',
        entityType: 'DIRECTOR',
        proPlanTier: 'PRO_MONTHLY',
        professionSpecialty: 'Clips Cinéma 4K & Étalonnage',
        city: 'Libreville, Gabon',
        minRateFcfa: 450000,
        maxRateFcfa: 1500000,
        password: 'DirectorCollab2026!',
      });
    expect(directorPortalRes.status).toBe(201);

    const artistLogin = await request(app)
      .post(`/api/partner/portal/${artistPortalRes.body.portal.slug}/login`)
      .send({ password: 'ArtistCollab2026!' });
    const directorLogin = await request(app)
      .post(`/api/partner/portal/${directorPortalRes.body.portal.slug}/login`)
      .send({ password: 'DirectorCollab2026!' });

    const artistToken = artistLogin.body.token as string;
    const directorToken = directorLogin.body.token as string;

    // 1. Le réalisateur injecte une campagne publicitaire interne destinée aux artistes
    const adRes = await request(app)
      .post('/api/partner/network/ad-campaigns')
      .set('Authorization', `Bearer ${directorToken}`)
      .send({
        headline: 'Clip Cinéma 4K Clé en Main — 2 créneaux dispo',
        pitchDescription: 'Tournage RED 6K, drone, montage et étalonnage inclus à Libreville.',
        featuredRateFcfa: 600000,
        availabilityNote: 'Disponible semaine prochaine',
        conditionsSummary: 'Acompte 40 %, livraison en 12 jours.',
        budgetFcfa: 75000,
      });
    expect(adRes.status).toBe(201);
    const campaignId = adRes.body.campaign.id as string;

    // 2. L'artiste marque sa chanson comme "Sans clip" et voit le réalisateur recommandé
    const prodRes = await request(app)
      .patch(`/api/partner/me/tracks/${encodeURIComponent(track.id)}/production-status`)
      .set('Authorization', `Bearer ${artistToken}`)
      .send({ videoStatus: 'NO_VIDEO', openForVideoPitch: true });
    expect(prodRes.status).toBe(200);
    expect(prodRes.body.productionStatus.hasMusicVideo).toBe(false);

    const dirForArtist = await request(app)
      .get('/api/partner/network/directory')
      .set('Authorization', `Bearer ${artistToken}`);
    expect(dirForArtist.status).toBe(200);
    expect(dirForArtist.body.spotlightCampaigns.some((c: { id: string }) => c.id === campaignId)).toBe(true);

    // 3. Le réalisateur consulte le Radar Catalogue DROP -> voit que la chanson n'a pas de clip
    const radarRes = await request(app)
      .get('/api/partner/network/catalog-radar')
      .set('Authorization', `Bearer ${directorToken}`);
    expect(radarRes.status).toBe(200);
    expect(radarRes.body.radar.anonymizationGuarantee).toBe('AGGREGATED_ZERO_PII');
    const radarTrack = radarRes.body.radar.tracks.find((t: { trackId: string }) => t.trackId === track.id);
    expect(radarTrack.videoStatus).toBe('NO_VIDEO');
    expect(radarTrack.ownerPortalId).toBe(artistPortalRes.body.portal.id);

    // 4. Proposition de clip -> chat interne -> contre-offre -> accord ACCEPTED
    const collabRes = await request(app)
      .post('/api/partner/network/collaborations')
      .set('Authorization', `Bearer ${directorToken}`)
      .send({
        targetPortalId: artistPortalRes.body.portal.id,
        trackId: track.id,
        trackTitle: track.title,
        serviceType: 'Réalisation du clip officiel',
        proposedBudgetFcfa: 600000,
        deadlineLabel: 'Sous 2 semaines',
        conditionsText: '40 % au tournage, 60 % au master 4K',
        initialMessage: 'Bonjour, j’adore votre titre ! Je peux réaliser son clip officiel.',
        sourceCampaignId: campaignId,
      });
    expect(collabRes.status).toBe(201);
    const collabId = collabRes.body.collaboration.id as string;

    const replyRes = await request(app)
      .post(`/api/partner/network/collaborations/${collabId}/messages`)
      .set('Authorization', `Bearer ${artistToken}`)
      .send({
        body: 'Super proposition ! On peut partir sur 550 000 FCFA ?',
        offerAmountFcfa: 550000,
      });
    expect(replyRes.status).toBe(201);

    const acceptRes = await request(app)
      .patch(`/api/partner/network/collaborations/${collabId}/status`)
      .set('Authorization', `Bearer ${directorToken}`)
      .send({ status: 'ACCEPTED', note: 'Marché conclu à 550 000 FCFA !' });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.collaboration.status).toBe('ACCEPTED');
  });

  it('3. Portail Exclusif BUGADA : accès isolé, membres, audit œuvres, bordereau SHA-256, liaison DROP et ZÉRO exposition des comptes auditeurs', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-bugada-test',
      email: 'admin@drop.ga',
      displayName: 'Admin DROP',
      role: 'ADMIN',
    });

    // Un appel sans token BUGADA est strictement refusé (401)
    const unauth = await request(app).get('/api/bugada/me/dashboard');
    expect(unauth.status).toBe(401);

    // Enregistre un auditeur confidentiel actif
    const reg = await request(app).post('/api/auth/register').send({
      email: SECRET_LISTENER_EMAIL,
      password: 'ListenerPass2026#Ok!',
      displayName: SECRET_LISTENER_NAME,
    });
    const catRes = await request(app).get('/api/catalogue');
    const track = catRes.body.catalogue[0].tracks[0];
    await request(app)
      .post('/api/sessions/heartbeat')
      .set('Authorization', `Bearer ${reg.body.accessToken}`)
      .send({
        sessionId: 'sess-bugada-001',
        currentTrackId: track.id,
        currentTrackTitle: track.title,
        currentArtistName: track.artist,
        isPlaying: true,
      });

    // 1. L'Admin crée un compte officiel BUGADA
    const createAcc = await request(app)
      .post('/api/admin/bugada/accounts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        accessCode: 'BUGADA-DIR-01',
        officerName: 'Inspecteur Répartition BUGADA',
        officerRole: 'Direction Générale BUGADA',
        password: 'BugadaSecret2026#!',
      });
    expect(createAcc.status).toBe(201);

    // 2. Connexion BUGADA -> tableau de bord complet sans aucune donnée d'auditeur
    const login = await request(app)
      .post('/api/bugada/login')
      .send({ accessCode: 'BUGADA-DIR-01', password: 'BugadaSecret2026#!' });
    expect(login.status).toBe(200);
    const bugadaToken = login.body.token as string;

    const dash = await request(app)
      .get('/api/bugada/me/dashboard')
      .set('Authorization', `Bearer ${bugadaToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.dashboard.anonymizationGuarantee).toBe('AGGREGATED_ZERO_PII');
    expect(dash.body.dashboard.executiveKpis.currentLiveListenersTotal).toBe(1);
    expect(dash.body.dashboard.worksAudit.length).toBeGreaterThan(0);

    const rawJson = JSON.stringify(dash.body);
    expect(rawJson).not.toContain(SECRET_LISTENER_NAME);
    expect(rawJson).not.toContain(SECRET_LISTENER_EMAIL);
    expect(rawJson).not.toContain(reg.body.user.id);

    // 3. Immatriculation d'un membre BUGADA + génération & certification SHA-256 d'un bordereau + liaison DROP
    const memberRes = await request(app)
      .post('/api/bugada/me/members')
      .set('Authorization', `Bearer ${bugadaToken}`)
      .send({
        memberName: track.artist,
        affiliationNumber: 'BGD-GA-2026-0042',
        ipiCode: '00894122310',
        memberRoles: ['AUTEUR', 'INTERPRETE'],
      });
    expect(memberRes.status).toBe(201);

    const stRes = await request(app)
      .post('/api/bugada/me/statements')
      .set('Authorization', `Bearer ${bugadaToken}`)
      .send({ periodLabel: 'Décembre 2026' });
    expect(stRes.status).toBe(201);
    expect(stRes.body.statement.integritySha256).toHaveLength(64);

    const certRes = await request(app)
      .post(`/api/bugada/me/statements/${stRes.body.statement.id}/certify`)
      .set('Authorization', `Bearer ${bugadaToken}`);
    expect(certRes.status).toBe(200);
    expect(certRes.body.statement.status).toBe('CERTIFIE_BUGADA');

    const msgRes = await request(app)
      .post('/api/bugada/me/liaison')
      .set('Authorization', `Bearer ${bugadaToken}`)
      .send({
        subject: 'Bordereau Décembre 2026 certifié',
        body: 'Le bordereau a été vérifié et validé par la Direction BUGADA.',
      });
    expect(msgRes.status).toBe(201);
  });

  it('4. Verrouille les options Pro (file prioritaire, temps réel, Réseau Pro, pub Pro), active le Badge D sur abonnement Pro et sépare le Badge Bleu côté auditeur', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-pro-gates',
      email: 'admin@drop.ga',
      displayName: 'Super Admin DROP',
      role: 'ADMIN',
    });

    // 4.1 Portail Artiste gratuit par défaut
    const freeArtistRes = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: 'Artiste Indé Libreville',
        entityType: 'ARTIST',
        password: 'FreeArtist2026!',
      });
    expect(freeArtistRes.status).toBe(201);
    const freeArtistLogin = await request(app)
      .post(`/api/partner/portal/${freeArtistRes.body.portal.slug}/login`)
      .send({ password: 'FreeArtist2026!' });
    const freeArtistToken = freeArtistLogin.body.token as string;

    // Peut soumettre un titre mais SANS priorité, et temps réel + Réseau Pro sont verrouillés (403)
    const freeSubRes = await request(app)
      .post('/api/partner/me/submissions')
      .set('Authorization', `Bearer ${freeArtistToken}`)
      .send({
        title: 'Titre File Normale',
        artist: 'Artiste Indé Libreville',
        album: 'Single 2026',
        category: 'Afropop',
        labelName: 'Indé Libreville',
        beatmakerName: 'Beat GA',
        soundEngineerName: 'Mix GA',
        lyricistName: 'Artiste Indé Libreville',
        audioUrl: 'https://djjgozsaylesngxshxey.supabase.co/storage/v1/object/public/audio_files/tracks/normal.flac',
        coverUrl: 'https://djjgozsaylesngxshxey.supabase.co/storage/v1/object/public/cover_files/covers/normal.jpg',
        audioCodec: 'FLAC',
        lufsMasterLevel: -14,
        duration: 185,
        dropStart: 30,
        dropDuration: 30,
        bpm: 112,
        musicalKey: 'Cm',
      });
    expect(freeSubRes.status).toBe(201);
    expect(freeSubRes.body.submission.isPriorityQueue).toBe(false);

    const blockedRt = await request(app)
      .get('/api/partner/me/realtime')
      .set('Authorization', `Bearer ${freeArtistToken}`);
    expect(blockedRt.status).toBe(403);
    expect(blockedRt.body.code).toBe('PRO_SUBSCRIPTION_REQUIRED');

    const blockedNet = await request(app)
      .get('/api/partner/network/directory')
      .set('Authorization', `Bearer ${freeArtistToken}`);
    expect(blockedNet.status).toBe(403);
    expect(blockedNet.body.code).toBe('PRO_SUBSCRIPTION_REQUIRED');

    // 4.2 Activation Pro Annuel -> badge D actif, temps réel & Réseau débloqués, soumission prioritaire en tête de file Admin
    const subUpgrade = await request(app)
      .post('/api/partner/me/subscription')
      .set('Authorization', `Bearer ${freeArtistToken}`)
      .send({ tier: 'PRO_ANNUAL' });
    expect(subUpgrade.status).toBe(200);
    expect(subUpgrade.body.portal.proPlanTier).toBe('PRO_ANNUAL');

    const proSubRes = await request(app)
      .post('/api/partner/me/submissions')
      .set('Authorization', `Bearer ${freeArtistToken}`)
      .send({
        title: 'Titre File Prioritaire Pro',
        artist: 'Artiste Indé Libreville',
        album: 'Single Pro 2026',
        category: 'Ntcham',
        labelName: 'Indé Libreville',
        beatmakerName: 'Beat GA',
        soundEngineerName: 'Mix GA',
        lyricistName: 'Artiste Indé Libreville',
        audioUrl: 'https://djjgozsaylesngxshxey.supabase.co/storage/v1/object/public/audio_files/tracks/prio.flac',
        coverUrl: 'https://djjgozsaylesngxshxey.supabase.co/storage/v1/object/public/cover_files/covers/prio.jpg',
        audioCodec: 'FLAC',
        lufsMasterLevel: -14,
        duration: 200,
        dropStart: 40,
        dropDuration: 30,
        bpm: 120,
        musicalKey: 'Gm',
      });
    expect(proSubRes.status).toBe(201);
    expect(proSubRes.body.submission.isPriorityQueue).toBe(true);

    const adminQueue = await request(app)
      .get('/api/admin/partner-submissions')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminQueue.status).toBe(200);
    expect(adminQueue.body.submissions[0].title).toBe('Titre File Prioritaire Pro');

    const unlockedRt = await request(app)
      .get('/api/partner/me/realtime')
      .set('Authorization', `Bearer ${freeArtistToken}`);
    expect(unlockedRt.status).toBe(200);

    // 4.3 Pro créatif gratuit : aperçu radar limité à 3 titres + campagne pub bloquée (403)
    const freeDirRes = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: 'Beatmaker Découverte',
        entityType: 'BEATMAKER',
        password: 'FreeBeat2026!',
      });
    const freeDirLogin = await request(app)
      .post(`/api/partner/portal/${freeDirRes.body.portal.slug}/login`)
      .send({ password: 'FreeBeat2026!' });
    const freeDirToken = freeDirLogin.body.token as string;

    const limitedRadar = await request(app)
      .get('/api/partner/network/catalog-radar')
      .set('Authorization', `Bearer ${freeDirToken}`);
    expect(limitedRadar.status).toBe(200);
    expect(limitedRadar.body.radar.isLimitedPreview).toBe(true);
    expect(limitedRadar.body.radar.tracks.length).toBeLessThanOrEqual(3);

    const blockedAd = await request(app)
      .post('/api/partner/network/ad-campaigns')
      .set('Authorization', `Bearer ${freeDirToken}`)
      .send({
        headline: 'Prod Trap Afro',
        pitchDescription: 'Instrus sur mesure mixées en studio à Libreville.',
        featuredRateFcfa: 150000,
        availabilityNote: 'Dispo cette semaine',
        conditionsSummary: '50 % acompte',
        budgetFcfa: 25000,
      });
    expect(blockedAd.status).toBe(403);
    expect(blockedAd.body.code).toBe('PRO_SUBSCRIPTION_REQUIRED');

    // 4.4 Badge Bleu séparé côté auditeur : inactif par défaut -> activable séparément + contrôlable par Admin
    const listenerReg = await request(app).post('/api/auth/register').send({
      email: 'auditeur.badge@drop.ga',
      password: 'ListenerBadge2026#!',
      displayName: 'Auditeur Badge Test',
    });
    expect(listenerReg.status).toBe(201);
    const listenerToken = listenerReg.body.accessToken as string;
    const listenerId = listenerReg.body.user.id as string;

    const meBefore = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${listenerToken}`);
    expect(meBefore.status).toBe(200);
    expect(meBefore.body.user.blueBadgeVerified).toBe(false);

    const reqBadge = await request(app)
      .post('/api/auth/blue-badge/request')
      .set('Authorization', `Bearer ${listenerToken}`)
      .send({ activateImmediately: true });
    expect(reqBadge.status).toBe(200);
    expect(reqBadge.body.blueBadgeVerified).toBe(true);

    const meAfter = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${listenerToken}`);
    expect(meAfter.body.user.blueBadgeVerified).toBe(true);

    const adminRevoke = await request(app)
      .patch(`/api/admin/users/${encodeURIComponent(listenerId)}/blue-badge`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ verified: false });
    expect(adminRevoke.status).toBe(200);
    expect(adminRevoke.body.blueBadgeVerified).toBe(false);
  });
});
