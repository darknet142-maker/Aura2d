import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import { signServerSessionToken } from '../server/middleware/auth';
import { OfflineStreamTracker } from '../src/services/offlineStreamTracker';
import {
  buildBugadaDashboardPayload,
  upsertBugadaMember,
  listBugadaMembers,
  resetBugadaPortalForTests,
} from '../server/services/bugadaPortal.service';
import {
  appendPortalDossierEvent,
  readPortalDossierOnDemand,
} from '../server/services/portalAuditDossier.service';
import { updatePartnerPortalByAdmin } from '../server/services/partnerPortal.service';

describe('Vague 1 — Rigueur Production (Sécurité, Comptage exact, Handover, Pro & BUGADA)', () => {
  it('1. Anti-double comptage : play (30s) + complete (fin) compte EXACTEMENT 1 écoute (jamais +2)', async () => {
    const app = createDropApiApp();
    const reg = await request(app).post('/api/auth/register').send({
      displayName: 'Auditeur Exact',
      email: `exact-${Date.now()}@drop.ga`,
      password: 'Password241!',
    });
    expect(reg.status).toBe(201);
    const token = reg.body.accessToken as string;
    const nowIso = new Date().toISOString();
    const trackId = 't-1793635636298';

    const beforeCat = await request(app).get('/api/catalogue');
    const beforeTrack = (beforeCat.body.catalogue as Array<{ tracks: Array<Record<string, unknown>> }>)
      .flatMap((a) => a.tracks)
      .find((t) => t.id === trackId);
    const initialPlays = Number(beforeTrack?.realPlays || 0);

    const syncRes = await request(app)
      .post('/api/sync-metrics')
      .set('Authorization', `Bearer ${token}`)
      .send({
        events: [
          {
            eventId: `evt-play-${Date.now()}`,
            action: 'play',
            trackId,
            timestamp: nowIso,
            durationPlayedSeconds: 32,
            masterVolumePct: 85,
            streamCategory: 'ORGANIC_STREAM',
          },
          {
            eventId: `evt-complete-${Date.now()}`,
            action: 'complete',
            trackId,
            timestamp: nowIso,
            durationPlayedSeconds: 195,
            masterVolumePct: 85,
            streamCategory: 'ORGANIC_STREAM',
          },
        ],
      });

    expect(syncRes.status).toBe(200);
    expect(syncRes.body.validatedPlays).toBe(1);
    expect(syncRes.body.accepted).toBe(2);

    const afterCat = await request(app).get('/api/catalogue');
    const afterTrack = (afterCat.body.catalogue as Array<{ tracks: Array<Record<string, unknown>> }>)
      .flatMap((a) => a.tracks)
      .find((t) => t.id === trackId);
    expect(Number(afterTrack?.realPlays || 0)).toBe(initialPlays + 1);
  });

  it('2. Déblocage deadlock hors-ligne : la sonde retry (allowOfflineProbe) récupère après une coupure réseau', async () => {
    if (typeof localStorage !== 'undefined') localStorage.clear();
    const tracker = new OfflineStreamTracker('/api/sync-metrics-test');

    const failingFetch = vi.fn().mockRejectedValueOnce(new Error('Network down'));
    vi.stubGlobal('fetch', failingFetch);

    tracker.trackAction('play', 't-probe-1', { durationPlayedSeconds: 45, masterVolumePct: 80 });
    await new Promise((r) => setTimeout(r, 20));
    expect(tracker.isEffectivelyOnline()).toBe(false);
    expect(tracker.getQueue().length).toBe(1);

    const okFetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({
        processedIds: [tracker.getQueue()[0].eventId],
        validatedPlays: 1,
      }),
    });
    vi.stubGlobal('fetch', okFetch);

    const recovered = await tracker.sync({ allowOfflineProbe: true });
    expect(recovered).toBe(true);
    expect(tracker.isEffectivelyOnline()).toBe(true);
    expect(tracker.getQueue().length).toBe(0);

    vi.unstubAllGlobals();
  });

  it('3. Handover mono-appareil : logout localOnly ne révoque PAS la session de l’autre appareil', async () => {
    const app = createDropApiApp();
    const reg = await request(app).post('/api/auth/register').send({
      displayName: 'Handover Safe',
      email: `handover-${Date.now()}@drop.ga`,
      password: 'Password241!',
    });
    const token = reg.body.accessToken as string;

    const localOut = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .send({ deviceFingerprint: 'dev-a', localOnly: true });
    expect(localOut.status).toBe(200);

    const stillValid = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(stillValid.status).toBe(200);

    const globalOut = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .send({ deviceFingerprint: 'dev-a' });
    expect(globalOut.status).toBe(200);

    const revoked = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect([401, 403]).toContain(revoked.status);
  });

  it('4. Sécurité Portail Pro : blocage portail suspendu, paywall instant-open, anti-IDOR production-status & route Admin subscription', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-v1-sec',
      email: 'admin-v1@drop.ga',
      displayName: 'Admin DROP',
      role: 'ADMIN',
    });

    const freePortalRes = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: `Artiste Libre ${Date.now()}`,
        entityType: 'ARTIST',
        password: 'FreePass2026!',
      });
    const proPortalRes = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: `Realisateur Pro ${Date.now()}`,
        entityType: 'DIRECTOR',
        proPlanTier: 'PRO_MONTHLY',
        password: 'ProPass2026!',
      });

    const freeToken = (
      await request(app)
        .post(`/api/partner/portal/${freePortalRes.body.portal.slug}/login`)
        .send({ password: 'FreePass2026!' })
    ).body.token as string;
    const proToken = (
      await request(app)
        .post(`/api/partner/portal/${proPortalRes.body.portal.slug}/login`)
        .send({ password: 'ProPass2026!' })
    ).body.token as string;

    // 4.1 Un compte Gratuit NE PEUT PAS contourner le paywall via /instant-open
    const bypass = await request(app)
      .post('/api/partner/network/collaborations/instant-open')
      .set('Authorization', `Bearer ${freeToken}`)
      .send({ targetPortalId: proPortalRes.body.portal.id });
    expect(bypass.status).toBe(403);
    expect(bypass.body.code).toBe('PRO_SUBSCRIPTION_REQUIRED');

    // 4.2 Anti-IDOR : un Pro ne peut pas modifier le statut clip d'une chanson qui ne lui appartient pas
    const idor = await request(app)
      .patch('/api/partner/me/tracks/t-1793635636298/production-status')
      .set('Authorization', `Bearer ${proToken}`)
      .send({ videoStatus: 'RELEASED', openForVideoPitch: false });
    expect(idor.status).toBe(403);
    expect(idor.body.code).toBe('TRACK_OWNERSHIP_REQUIRED');

    // 4.3 Un compte Pro qui envoie une proposition à un Gratuit -> le Gratuit NE PEUT PAS répondre ni accepter
    const openByPro = await request(app)
      .post('/api/partner/network/collaborations/instant-open')
      .set('Authorization', `Bearer ${proToken}`)
      .send({ targetPortalId: freePortalRes.body.portal.id });
    expect(openByPro.status).toBe(201);
    const collabId = openByPro.body.collaborationId as string;

    await request(app)
      .post(`/api/partner/network/collaborations/${encodeURIComponent(collabId)}/messages`)
      .set('Authorization', `Bearer ${proToken}`)
      .send({ body: 'Proposition de clip exclusive à 500 000 FCFA.' });

    const freeReply = await request(app)
      .post(`/api/partner/network/collaborations/${encodeURIComponent(collabId)}/messages`)
      .set('Authorization', `Bearer ${freeToken}`)
      .send({ body: 'Je tente de répondre sans abonnement Pro' });
    expect(freeReply.status).toBe(400);

    // 4.4 L'Admin peut activer DROP Pro sur un portail via route dédiée
    const adminUpgrade = await request(app)
      .patch(`/api/admin/partner-portals/${encodeURIComponent(freePortalRes.body.portal.id)}/subscription`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ tier: 'PRO_MONTHLY' });
    expect(adminUpgrade.status).toBe(200);
    expect(adminUpgrade.body.portal.proPlanTier).toBe('PRO_MONTHLY');

    // 4.5 Un portail suspendu est bloqué immédiatement par requirePartnerAuth (même avec un JWT non expiré)
    await updatePartnerPortalByAdmin(proPortalRes.body.portal.id, { isActive: false });
    const suspendedCall = await request(app)
      .get('/api/partner/network/collaborations')
      .set('Authorization', `Bearer ${proToken}`);
    expect(suspendedCall.status).toBe(403);
    expect(suspendedCall.body.code).toBe('PORTAL_SUSPENDED');
  });

  it('5. BUGADA : répartition strictement normalisée à 100 % (jamais 125 %), featurings crédités & vrai upsert membre', async () => {
    resetBugadaPortalForTests();

    const m1 = await upsertBugadaMember({
      memberName: 'Artiste Test',
      affiliationNumber: 'BGD-2026-0099',
      memberRoles: ['AUTEUR', 'INTERPRETE'],
    });
    const m2 = await upsertBugadaMember({
      memberName: 'Artiste Test Mis à Jour',
      affiliationNumber: 'BGD-2026-0099',
      memberRoles: ['AUTEUR', 'INTERPRETE', 'COMPOSITEUR'],
    });
    expect(m2.id).toBe(m1.id);
    const members = await listBugadaMembers();
    expect(members.filter((m) => m.affiliationNumber === 'BGD-2026-0099').length).toBe(1);

    const payload = await buildBugadaDashboardPayload(
      [
        {
          id: 'alb-bugada-1',
          albumTitle: 'EP Vérité',
          artist: 'Artiste Principal',
          category: 'Ntcham',
          year: '2026',
          tracks: [
            {
              id: 'tr-bugada-100pct',
              title: 'Hymne Gabon',
              artist: 'Artiste Principal',
              featuringArtists: ['Invité Spécial'],
              lyricistName: 'Parolier Externe',
              beatmakerName: 'Beatmaker Studio',
              soundEngineerName: 'Ingé Son',
              labelName: 'Label Officiel',
              album: 'EP Vérité',
              category: 'Ntcham',
              cover: '',
              duration: 210,
              dropStart: 30,
              dropDuration: 30,
              baseFreq: 440,
              bpm: 120,
              realPlays: 1000,
              lastActivityAgo: 'maintenant',
              totalListenSeconds: 180000,
              listenSessions: 1000,
              avgRetentionPct: 90,
              retention30sPct: 95,
              algoPoints: 100,
              likesCount: 50,
              loopPlaysCount: 10,
              recommendationsCount: 15,
              lyricsOpensCount: 0,
              lyricsSharesCount: 0,
              longevityDays: 10,
              consecutiveLoops: 0,
              baselineRank: 1,
            },
          ],
        },
      ],
      {
        officerName: 'Inspecteur BUGADA',
        officerRole: 'Direction de la Répartition',
        accessCode: 'BGD-TEST',
      }
    );

    const work = payload.worksAudit[0];
    expect(work.bugadaDueFcfa).toBeGreaterThan(0);
    const totalDistributed = payload.membersDirectory
      .filter((m) =>
        ['Artiste Principal', 'Invité Spécial', 'Parolier Externe', 'Beatmaker Studio', 'Label Officiel'].includes(
          m.memberName
        )
      )
      .reduce((sum, m) => sum + m.estimatedBugadaRightsFcfa, 0);

    // Somme strictement égale à 100 % de bugadaDueFcfa (tolérance d'arrondi ±3 FCFA sur 5 ayants droit)
    expect(Math.abs(totalDistributed - work.bugadaDueFcfa)).toBeLessThanOrEqual(3);
    expect(
      payload.membersDirectory.some(
        (m) => m.memberName === 'Invité Spécial' && m.estimatedBugadaRightsFcfa > 0
      )
    ).toBe(true);
  });

  it('6. Dossier Chronologique SHA-256 : vérifie le chaînage continu prevHash[i] === eventHash[i-1]', async () => {
    const pid = `prt-chain-${Date.now()}`;
    const e1 = await appendPortalDossierEvent({
      portalId: pid,
      portalName: 'Studio Chain',
      actionCode: 'PORTAL_CREATED',
      summary: 'Ouverture du portail',
    });
    const e2 = await appendPortalDossierEvent({
      portalId: pid,
      portalName: 'Studio Chain',
      actionCode: 'DOC_UPLOADED',
      summary: 'Contrat déposé',
    });
    expect(e2.prevHash).toBe(e1.eventHash);

    const read = await readPortalDossierOnDemand({ portalId: pid });
    expect(read.chainVerified).toBe(true);
    expect(read.totalEvents).toBe(2);
  });
});
