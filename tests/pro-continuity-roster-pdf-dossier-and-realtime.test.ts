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
import { resetProDocumentsAndRosterForTests } from '../server/services/proDocumentsAndRoster.service';
import { resetPortalAuditDossierForTests } from '../server/services/portalAuditDossier.service';
import {
  subscribePartnerLiveEvents,
  type PartnerLiveEventPayload,
} from '../server/services/partnerRealtimeBus.service';
import { scanPdfBufferForScripts } from '../server/security/pdfSecurityScanner';

const CLEAN_MINIMAL_PDF = Buffer.from(
  '%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n',
  'latin1'
);

const MALICIOUS_JS_PDF = Buffer.from(
  '%PDF-1.7\n1 0 obj\n<< /Type /Catalog /OpenAction << /S /#4Aava#53cript /JS (app.alert("pwn")) >> >>\nendobj\n%%EOF\n',
  'latin1'
);

describe('Continuité/Reprise, Roster Multi-Artistes, Contrats PDF Anti-Scripts, Dossier Dormant, Live SSE & Verrou Pro→Gratuit', () => {
  beforeEach(() => {
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    resetPartnerPortalsForTests();
    resetProCollaborationNetworkForTests();
    resetProDocumentsAndRosterForTests();
    resetPortalAuditDossierForTests();
  });

  it('1. Rejette les PDF contenant des scripts (même obfusqués hex), suspend automatiquement au 3e avertissement, et réserve la consultation aux Pros habilités', async () => {
    expect(scanPdfBufferForScripts(CLEAN_MINIMAL_PDF).safe).toBe(true);
    const badScan = scanPdfBufferForScripts(MALICIOUS_JS_PDF);
    expect(badScan.safe).toBe(false);
    expect(badScan.detectedThreats).toContain('PDF_JAVASCRIPT_ACTION');
    expect(badScan.detectedThreats).toContain('PDF_OPEN_ACTION_AUTOEXEC');

    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-sec-1',
      email: 'admin@drop.ga',
      displayName: 'Admin DROP',
      role: 'ADMIN',
    });

    const proOwner = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: 'Xreal Studio',
        entityType: 'DIRECTOR',
        proPlanTier: 'PRO_MONTHLY',
        password: 'XrealPdfPass2026!',
      });
    const proViewer = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: 'Artiste Pro Lecteur',
        entityType: 'ARTIST',
        proPlanTier: 'PRO_ANNUAL',
        password: 'ProViewerPass2026!',
      });
    const freeViewer = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: 'Artiste Gratuit',
        entityType: 'ARTIST',
        password: 'FreeViewerPass2026!',
      });

    const ownerToken = (
      await request(app)
        .post(`/api/partner/portal/${proOwner.body.portal.slug}/login`)
        .send({ password: 'XrealPdfPass2026!' })
    ).body.token as string;
    const proViewerToken = (
      await request(app)
        .post(`/api/partner/portal/${proViewer.body.portal.slug}/login`)
        .send({ password: 'ProViewerPass2026!' })
    ).body.token as string;
    const freeViewerToken = (
      await request(app)
        .post(`/api/partner/portal/${freeViewer.body.portal.slug}/login`)
        .send({ password: 'FreeViewerPass2026!' })
    ).body.token as string;

    // 1.1 Upload d'un vrai PDF sain -> accepté (201)
    const cleanUpload = await request(app)
      .post('/api/partner/me/documents/upload')
      .set('Authorization', `Bearer ${ownerToken}`)
      .field('title', 'Contrat Exploitation Clip 2026')
      .field('documentKind', 'CONTRAT_EXPLOITATION')
      .attach('file', CLEAN_MINIMAL_PDF, { filename: 'contrat.pdf', contentType: 'application/pdf' });
    expect(cleanUpload.status).toBe(201);
    const docId = cleanUpload.body.document.id as string;

    // 1.2 Un compte Gratuit NE PEUT PAS ouvrir le PDF (403 PRO_SUBSCRIPTION_REQUIRED + downloadUrl null)
    const freeList = await request(app)
      .get(`/api/partner/network/profiles/${encodeURIComponent(proOwner.body.portal.id)}/documents`)
      .set('Authorization', `Bearer ${freeViewerToken}`);
    expect(freeList.status).toBe(200);
    expect(freeList.body.documents[0].canConsultPdf).toBe(false);
    expect(freeList.body.documents[0].downloadUrl).toBeNull();

    const freeDownload = await request(app)
      .get(`/api/partner/network/documents/${encodeURIComponent(docId)}/download`)
      .set('Authorization', `Bearer ${freeViewerToken}`);
    expect(freeDownload.status).toBe(403);
    expect(freeDownload.body.code).toBe('PRO_SUBSCRIPTION_REQUIRED');

    // 1.3 Un abonné Pro habilité PEUT consulter le PDF en sandbox strict
    const proDownload = await request(app)
      .get(`/api/partner/network/documents/${encodeURIComponent(docId)}/download`)
      .set('Authorization', `Bearer ${proViewerToken}`);
    expect(proDownload.status).toBe(200);
    expect(proDownload.headers['content-type']).toContain('application/pdf');
    expect(proDownload.headers['content-security-policy']).toBe('sandbox');

    // 1.4 3 tentatives d'upload de PDF avec scripts -> 2 avertissements (422) puis AUTO-SUSPENSION enquête (403)
    const s1 = await request(app)
      .post('/api/partner/me/documents/upload')
      .set('Authorization', `Bearer ${ownerToken}`)
      .field('title', 'Faux Contrat Piégé 1')
      .attach('file', MALICIOUS_JS_PDF, { filename: 'evil1.pdf', contentType: 'application/pdf' });
    expect(s1.status).toBe(422);
    expect(s1.body.strikesCount).toBe(1);

    const s2 = await request(app)
      .post('/api/partner/me/documents/upload')
      .set('Authorization', `Bearer ${ownerToken}`)
      .field('title', 'Faux Contrat Piégé 2')
      .attach('file', MALICIOUS_JS_PDF, { filename: 'evil2.pdf', contentType: 'application/pdf' });
    expect(s2.status).toBe(422);
    expect(s2.body.strikesCount).toBe(2);

    const s3 = await request(app)
      .post('/api/partner/me/documents/upload')
      .set('Authorization', `Bearer ${ownerToken}`)
      .field('title', 'Faux Contrat Piégé 3')
      .attach('file', MALICIOUS_JS_PDF, { filename: 'evil3.pdf', contentType: 'application/pdf' });
    expect(s3.status).toBe(403);
    expect(s3.body.code).toBe('PORTAL_SUSPENDED_FOR_INVESTIGATION');
    expect(s3.body.suspendedForInvestigation).toBe(true);

    // Le portail suspendu ne peut plus se connecter tant que l'enquête Admin n'est pas levée
    const loginAfterSuspend = await request(app)
      .post(`/api/partner/portal/${proOwner.body.portal.slug}/login`)
      .send({ password: 'XrealPdfPass2026!' });
    expect(loginAfterSuspend.status).toBe(403);
  });

  it('2. Verrouille côté serveur les messages Pro→Gratuit (impossible à déchiffrer), pousse en temps réel SSE, gère la négo rapide et l’horodatage', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-sec-2',
      email: 'admin@drop.ga',
      displayName: 'Admin DROP',
      role: 'ADMIN',
    });

    const proSender = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: 'Xreal Pro',
        entityType: 'DIRECTOR',
        proPlanTier: 'PRO_MONTHLY',
        password: 'XrealProPass2026!',
      });
    const freeRecipient = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: 'Artiste Gratuit Cible',
        entityType: 'ARTIST',
        password: 'FreeTargetPass2026!',
      });

    const proToken = (
      await request(app)
        .post(`/api/partner/portal/${proSender.body.portal.slug}/login`)
        .send({ password: 'XrealProPass2026!' })
    ).body.token as string;
    const freeToken = (
      await request(app)
        .post(`/api/partner/portal/${freeRecipient.body.portal.slug}/login`)
        .send({ password: 'FreeTargetPass2026!' })
    ).body.token as string;

    // Abonnement temps réel SSE côté destinataire (zéro rechargement)
    const receivedLiveEvents: PartnerLiveEventPayload[] = [];
    const unsubscribe = subscribePartnerLiveEvents(freeRecipient.body.portal.id, (ev) => {
      receivedLiveEvents.push(ev);
    });

    const SECRET_PRO_MSG = 'OFFRE_CONFIDENTIELLE_CLIP_550K_NE_DOIT_JAMAIS_FUITER';
    const propRes = await request(app)
      .post('/api/partner/network/collaborations')
      .set('Authorization', `Bearer ${proToken}`)
      .send({
        targetPortalId: freeRecipient.body.portal.id,
        serviceType: 'Réalisation de clip officiel',
        proposedBudgetFcfa: 550000,
        deadlineLabel: 'Sous 14 jours',
        conditionsText: 'Acompte 40 %',
        initialMessage: SECRET_PRO_MSG,
      });
    expect(propRes.status).toBe(201);
    const collabId = propRes.body.collaboration.id as string;
    unsubscribe();

    // 2.1 Notification live reçue instantanément SANS exposer le texte secret !
    expect(receivedLiveEvents.length).toBeGreaterThanOrEqual(1);
    expect(receivedLiveEvents[0].lockedForFree).toBe(true);
    expect(JSON.stringify(receivedLiveEvents)).not.toContain(SECRET_PRO_MSG);

    // 2.2 Le compte Gratuit lit ses collaborations -> message FLOUTÉ côté serveur (body === null, zéro texte transmis !)
    const freeView = await request(app)
      .get('/api/partner/network/collaborations')
      .set('Authorization', `Bearer ${freeToken}`);
    expect(freeView.status).toBe(200);
    expect(freeView.body.collaborations[0].hasLockedProMessages).toBe(true);
    expect(freeView.body.collaborations[0].messages[0].isLockedForFreeRecipient).toBe(true);
    expect(freeView.body.collaborations[0].messages[0].body).toBeNull();
    expect(freeView.body.collaborations[0].messages[0].createdAtIso).toBeTruthy();
    expect(JSON.stringify(freeView.body)).not.toContain(SECRET_PRO_MSG);
    expect(JSON.stringify(freeView.body)).not.toContain('550000');

    // 2.3 Dès que l'utilisateur passe DROP Pro -> message déverrouillé instantanément + négo rapide (+15 %)
    await request(app)
      .post('/api/partner/me/subscription')
      .set('Authorization', `Bearer ${freeToken}`)
      .send({ tier: 'PRO_MONTHLY' });

    const unlockedView = await request(app)
      .get('/api/partner/network/collaborations')
      .set('Authorization', `Bearer ${freeToken}`);
    expect(unlockedView.body.collaborations[0].messages[0].isLockedForFreeRecipient).toBe(false);
    expect(unlockedView.body.collaborations[0].messages[0].body).toBe(SECRET_PRO_MSG);

    const counterRes = await request(app)
      .post(`/api/partner/network/collaborations/${encodeURIComponent(collabId)}/messages`)
      .set('Authorization', `Bearer ${freeToken}`)
      .send({
        body: 'Je propose 630 000 FCFA avec drone inclus.',
        offerAmountFcfa: 630000,
        actionType: 'REQUEST_MORE',
      });
    expect(counterRes.status).toBe(201);
    expect(counterRes.body.message.actionType).toBe('REQUEST_MORE');
    expect(counterRes.body.message.createdAtIso).toBeTruthy();
  });

  it('3. Gestion Multi-Artistes (Labels uniquement) + Dossier Chronologique Dormant SHA-256 + Snapshot & Migration complète vers portail recréé', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-sec-3',
      email: 'admin@drop.ga',
      displayName: 'Admin DROP',
      role: 'ADMIN',
    });

    const labelOld = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: 'Direct Prod Label',
        entityType: 'LABEL',
        password: 'LabelOldPass2026!',
      });
    const labelRecreated = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: 'Direct Prod Label (Nouveau)',
        entityType: 'LABEL',
        password: 'LabelNewPass2026!',
      });
    const soloArtist = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: 'Artiste Solo',
        entityType: 'ARTIST',
        password: 'SoloPass2026!',
      });

    const labelOldToken = (
      await request(app)
        .post(`/api/partner/portal/${labelOld.body.portal.slug}/login`)
        .send({ password: 'LabelOldPass2026!' })
    ).body.token as string;
    const labelNewToken = (
      await request(app)
        .post(`/api/partner/portal/${labelRecreated.body.portal.slug}/login`)
        .send({ password: 'LabelNewPass2026!' })
    ).body.token as string;
    const soloToken = (
      await request(app)
        .post(`/api/partner/portal/${soloArtist.body.portal.slug}/login`)
        .send({ password: 'SoloPass2026!' })
    ).body.token as string;

    // 3.1 Un compte Artiste ne peut PAS créer de roster multi-artistes (400)
    const soloBlocked = await request(app)
      .post('/api/partner/me/roster')
      .set('Authorization', `Bearer ${soloToken}`)
      .send({ artistName: 'Autre Artiste', royaltySplitPct: 50 });
    expect(soloBlocked.status).toBe(400);

    // 3.2 Le Label ajoute 2 artistes à son roster + 1 contrat PDF sain
    const r1 = await request(app)
      .post('/api/partner/me/roster')
      .set('Authorization', `Bearer ${labelOldToken}`)
      .send({ artistName: 'Eboloko', royaltySplitPct: 60, contractStatus: 'ACTIVE' });
    const r2 = await request(app)
      .post('/api/partner/me/roster')
      .set('Authorization', `Bearer ${labelOldToken}`)
      .send({ artistName: 'Mina 241', royaltySplitPct: 50, contractStatus: 'DEVELOPMENT' });
    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);

    await request(app)
      .post('/api/partner/me/documents/upload')
      .set('Authorization', `Bearer ${labelOldToken}`)
      .field('title', 'Contrat Distribution Label')
      .attach('file', CLEAN_MINIMAL_PDF, { filename: 'dist.pdf', contentType: 'application/pdf' });

    // 3.3 L'Admin consulte le dossier dormant SHA-256 de l'ancien portail + génère un snapshot signé
    const dossierRes = await request(app)
      .get(`/api/admin/partner-portals/${encodeURIComponent(labelOld.body.portal.id)}/dossier`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dossierRes.status).toBe(200);
    expect(dossierRes.body.dossier.chainVerified).toBe(true);
    expect(dossierRes.body.dossier.totalEvents).toBeGreaterThanOrEqual(3);

    const snapRes = await request(app)
      .post(`/api/admin/partner-portals/${encodeURIComponent(labelOld.body.portal.id)}/snapshot`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(snapRes.status).toBe(201);
    expect(snapRes.body.snapshot.snapshotSha256).toHaveLength(64);

    // 3.4 Migration complète des données & de l'historique vers le nouveau portail recréé !
    const migRes = await request(app)
      .post(`/api/admin/partner-portals/${encodeURIComponent(labelOld.body.portal.id)}/migrate-data`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ targetPortalId: labelRecreated.body.portal.id });
    expect(migRes.status).toBe(200);
    expect(migRes.body.migratedRosterCount).toBe(2);
    expect(migRes.body.migratedDocumentsCount).toBe(1);
    expect(migRes.body.migratedDossierEventsCount).toBeGreaterThanOrEqual(4);

    // Le nouveau portail retrouve immédiatement ses 2 artistes, son contrat PDF et son dossier !
    const newRoster = await request(app)
      .get('/api/partner/me/roster')
      .set('Authorization', `Bearer ${labelNewToken}`);
    expect(newRoster.body.artists).toHaveLength(2);

    const newDocs = await request(app)
      .get('/api/partner/me/documents')
      .set('Authorization', `Bearer ${labelNewToken}`);
    expect(newDocs.body.documents).toHaveLength(1);
  });
});
