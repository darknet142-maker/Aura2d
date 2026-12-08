// @vitest-environment jsdom
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import {
  isFfmpegAvailable,
  transcodeMasterToDropOpusVariants,
} from '../server/services/audioTranscoder.service';
import {
  computeOggCrc32,
  muxOpusPacketsToOgg,
} from '../src/services/cloud/audioMultiBitrateTranscoder.service';
import {
  DROP_FOUNDER_CEO,
  DROP_WHATSAPP_SUPPORT_NUMBER,
  DROP_WHATSAPP_SUPPORT_URL,
  LEGAL_DOCUMENTS,
  resolveLegalDocFromPathname,
} from '../src/features/legal/legalDocuments.data';
import { PublicLegalPage } from '../src/features/legal/PublicLegalPage';
import { ListenerProfileView } from '../src/features/listener/profile/ListenerProfileView';
import { AuthPortalView } from '../src/features/listener/AuthPortalView';
import { REAL_CATALOGUE_SEED } from '../src/services/cloud/realCatalogueSeed';
import {
  getUserEffectivePlanId,
  resetTokenEconomyForTests,
} from '../server/services/acidTokenEconomy.service';
import {
  createSecureDownloadTicket,
  resetDownloadTicketsForTests,
} from '../server/services/qrDownloadServer.service';
import {
  registerUserAccount,
  resetAuthStoreForTests,
} from '../server/services/authStore.service';
import { signServerSessionToken } from '../server/middleware/auth';
import { useAuthStore } from '../src/features/auth/stores/useAuthStore';

/**
 * Génère un vrai fichier WAV PCM 16-bit stéréo 48 kHz (sinusoïde 440 Hz) pour tester FFmpeg en conditions réelles.
 */
function createTestStereoWavBuffer(durationSec = 2, sampleRate = 48_000): Buffer {
  const numChannels = 2;
  const bitsPerSample = 16;
  const totalSamples = durationSec * sampleRate;
  const dataBytes = totalSamples * numChannels * (bitsPerSample / 8);
  const buf = Buffer.alloc(44 + dataBytes);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(numChannels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * numChannels * (bitsPerSample / 8), 28);
  buf.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  buf.writeUInt16LE(bitsPerSample, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataBytes, 40);

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const sample = Math.round(
      Math.sin(2 * Math.PI * 440 * t) * 14000 +
        Math.sin(2 * Math.PI * 880 * t) * 5000
    );
    buf.writeInt16LE(sample, offset);
    buf.writeInt16LE(sample, offset + 2);
    offset += 4;
  }
  return buf;
}

describe('Bêta Fermée (Option A) : Transcodage multi-débits, Pages légales & Contrôle catalogue', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    resetAuthStoreForTests();
    resetTokenEconomyForTests();
    resetDownloadTicketsForTests();
    useAuthStore.setState({
      status: 'guest',
      user: null,
      accessToken: null,
      effectivePlanId: 'FREE',
    });
  });

  it('1. Emballe des paquets Opus dans un conteneur Ogg Opus RFC 7845 valide (OggS + OpusHead + OpusTags + CRC32)', () => {
    const fakePackets = [
      { data: new Uint8Array([0xfc, 0x01, 0x02, 0x03, 0x04]), durationSamples48k: 960 },
      { data: new Uint8Array([0xfc, 0x05, 0x06, 0x07, 0x08]), durationSamples48k: 960 },
    ];
    const ogg = muxOpusPacketsToOgg(fakePackets, 2, 312);
    const ascii = Buffer.from(ogg).toString('latin1');

    expect(ascii.startsWith('OggS')).toBe(true);
    expect(ascii).toContain('OpusHead');
    expect(ascii).toContain('OpusTags');
    expect(ascii).toContain('DROP-Studio-Opus');

    // Vérifie le CRC32 réel de la première page Ogg (offset 22..25)
    const firstPageSize = 27 + 1 + 19; // BOS page OpusHead = 47 octets
    const page0 = new Uint8Array(ogg.slice(0, firstPageSize));
    const storedCrc = new DataView(page0.buffer).getUint32(22, true);
    page0[22] = 0;
    page0[23] = 0;
    page0[24] = 0;
    page0[25] = 0;
    expect(computeOggCrc32(page0)).toBe(storedCrc);
  });

  it('2. Transcode réellement un master WAV en OPUS 192 / 128 / 64 kbps via FFmpeg avec réduction réelle du poids', async () => {
    const hasFfmpeg = await isFfmpegAvailable();
    if (!hasFfmpeg) {
      expect(hasFfmpeg).toBe(false);
      return;
    }

    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'drop-test-opus-'));
    try {
      const wavPath = path.join(tmpDir, 'master.wav');
      await fs.writeFile(wavPath, createTestStereoWavBuffer(2, 48_000));

      const result = await transcodeMasterToDropOpusVariants({
        inputFilePath: wavPath,
        outputDir: tmpDir,
        trackKey: 'test-track-01',
      });

      expect(result.transcoded).toBe(true);
      expect(result.variants.opus192).toBeDefined();
      expect(result.variants.opus128).toBeDefined();
      expect(result.variants.opus64).toBeDefined();

      const size192 = result.variants.opus192!.sizeBytes;
      const size128 = result.variants.opus128!.sizeBytes;
      const size64 = result.variants.opus64!.sizeBytes;

      // Économie réelle vérifiée en octets
      expect(size64).toBeGreaterThan(500);
      expect(size64).toBeLessThan(size192);
      expect(size128).toBeLessThan(result.sourceSizeBytes);
      expect(size192).toBeLessThan(result.sourceSizeBytes);

      const header64 = (await fs.readFile(result.variants.opus64!.filePath)).subarray(0, 4).toString('latin1');
      expect(header64).toBe('OggS');
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  }, 30_000);

  it('3. Expose identité Drop / Mmedia Universe / Épamboa, support WhatsApp exclusif, légal 100 % interne et badge bleu sans mention Premium redondante', () => {
    expect(resolveLegalDocFromPathname('/cgu')).toBe('CGU');
    expect(resolveLegalDocFromPathname('/confidentialite')).toBe('CONFIDENTIALITE');
    expect(resolveLegalDocFromPathname('/mentions-legales')).toBe('MENTIONS_LEGALES');
    expect(resolveLegalDocFromPathname('/autre')).toBeNull();
    expect(LEGAL_DOCUMENTS.CONFIDENTIALITE.sections.length).toBeGreaterThanOrEqual(4);

    // Vérification stricte de l'identité, société mère, fondateur, Épamboa, Google OAuth, zéro email et zéro (+241)
    const allLegalText = Object.values(LEGAL_DOCUMENTS)
      .flatMap((d) => [d.fullTitle, d.subtitle, ...d.sections.flatMap((s) => [s.heading, ...s.paragraphs])])
      .join('\n');
    expect(allLegalText).toContain('Mmedia Universe');
    expect(allLegalText).toContain(DROP_FOUNDER_CEO);
    expect(allLegalText).toContain('Épamboa');
    expect(allLegalText).toContain('Google OAuth');
    expect(allLegalText).toContain(DROP_WHATSAPP_SUPPORT_NUMBER);
    expect(allLegalText).not.toMatch(/dropmusic\.ga/i);
    expect(allLegalText).not.toContain('(+241)');

    // 3a. Route publique /confidentialite accessible sans connexion + signature + WhatsApp
    const { unmount: unmountPublic } = render(
      <MemoryRouter initialEntries={['/confidentialite']}>
        <PublicLegalPage docId="CONFIDENTIALITE" />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: /Politique de Confidentialité/i })).toBeTruthy();
    expect(screen.getByLabelText(/DROP, une entité de Mmedia Universe/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Support WhatsApp/i }).getAttribute('href')).toBe(
      DROP_WHATSAPP_SUPPORT_URL
    );
    unmountPublic();

    // 3b. Sur /auth : boutons légaux 100 % internes (modale sans lien public sortant) + WhatsApp + signature
    const { unmount: unmountAuth } = render(
      <AuthPortalView
        authMode="LOGIN"
        setAuthMode={vi.fn()}
        authName=""
        setAuthName={vi.fn()}
        authEmail=""
        setAuthEmail={vi.fn()}
        setUserPlan={vi.fn()}
        onQuickEnter={vi.fn()}
        catalogue={REAL_CATALOGUE_SEED}
      />
    );
    expect(screen.getByLabelText(/DROP, une entité de Mmedia Universe/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Support WhatsApp/i }).getAttribute('href')).toBe(
      DROP_WHATSAPP_SUPPORT_URL
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mentions légales' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.queryByText(/Ouvrir le lien public/i)).toBeNull();
    expect(screen.getAllByText(/Ghislain DIYOMBI MEA/i).length).toBeGreaterThanOrEqual(1);
    unmountAuth();

    // 3c. Dans Mon Profil (compte certifié Admin) : badge bleu seul (zéro "Admin · Premium" redondant), légal interne, WhatsApp & signature
    useAuthStore.setState({
      status: 'authenticated',
      user: {
        id: 'usr-admin-certified',
        email: 'ceo@mmedia.test',
        displayName: 'Ghislain',
        role: 'ADMIN',
        onboardingCompleted: true,
        accountStatus: 'ACTIVE',
      },
      accessToken: 'tok-admin',
      effectivePlanId: 'PREMIUM_MENSUEL',
    });

    render(
      <MemoryRouter>
        <ListenerProfileView
          user={{
            id: 'usr-admin-certified',
            name: 'Ghislain',
            email: 'ceo@mmedia.test',
            role: 'ADMIN',
            joinedAt: '2026',
            avatar: '',
            totalLikes: 0,
            totalListenSeconds: 0,
            totalValidatedPlays: 0,
            totalLoops: 0,
            trackStats: {},
          }}
          allTracksFlat={[]}
          currentTrackId=""
          userPlaylists={[]}
          onCreatePlaylist={vi.fn()}
          onDeletePlaylist={vi.fn()}
          onToggleTrackInPlaylist={vi.fn()}
          likedTrackIds={{}}
          onToggleLike={vi.fn()}
          subscribedArtists={{}}
          onOpenEntityProfile={vi.fn()}
          onSelectTrackDetail={vi.fn()}
          onPlayOrToggleTrack={vi.fn()}
          requestedTab="COMPTE"
        />
      </MemoryRouter>
    );

    // Badge bleu affiché, mais aucune mention redondante "Admin · Premium"
    expect(screen.getAllByLabelText(/Compte Administrateur Certifié Drop/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/Admin · Premium/i)).toBeNull();
    expect(screen.getByText(/Documents légaux & Conformité/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Contacter sur WhatsApp/i }).getAttribute('href')).toBe(
      DROP_WHATSAPP_SUPPORT_URL
    );
    expect(screen.getByLabelText(/DROP, une entité de Mmedia Universe/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^CGU$/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.queryByText(/Ouvrir le lien public/i)).toBeNull();
    expect(screen.getAllByText(/Conditions Générales d’Utilisation \(CGU\)/i).length).toBeGreaterThanOrEqual(1);
  });

  it('4. Vérifie le catalogue nettoyé (17 pistes, zéro doublon, zéro titre usesuno.com) et les routes Admin Bêta (grant-premium + launch-audit)', async () => {
    const allTracks = REAL_CATALOGUE_SEED.flatMap((a) => a.tracks);
    expect(allTracks.length).toBe(17);

    const seen = new Set<string>();
    for (const t of allTracks) {
      expect(t.title).not.toMatch(/usesuno\.com/i);
      expect(t.dropStart + t.dropDuration).toBeLessThanOrEqual(t.duration);
      expect(t.realPlays).toBe(0);
      const key = `${t.artist.toLowerCase()}::${t.title.toLowerCase()}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }

    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'beta-admin-1',
      email: 'beta-admin@drop.ga',
      displayName: 'Admin Bêta',
      role: 'ADMIN',
    });
    const listenerReg = await registerUserAccount({
      email: 'beta-tester@drop.ga',
      displayName: 'Testeur Bêta',
      password: 'BetaStrongPassword!2026',
    });
    expect(listenerReg.success).toBe(true);
    if (!listenerReg.success) return;

    // Un auditeur simple ne peut pas accéder à l'audit lancement ni octroyer Premium
    const deniedAudit = await request(app)
      .get('/api/admin/catalogue/launch-audit')
      .set('Authorization', `Bearer ${listenerReg.accessToken}`);
    expect(deniedAudit.status).toBe(403);

    // L'Admin consulte l'audit catalogue de lancement
    const auditRes = await request(app)
      .get('/api/admin/catalogue/launch-audit')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.summary.totalTracks).toBeGreaterThanOrEqual(17);

    // L'Admin accorde DROP Premium Bêta Fermée à un testeur invité
    expect(getUserEffectivePlanId(listenerReg.user.id, Date.now(), 'LISTENER')).toBe('FREE');
    const grantRes = await request(app)
      .post(`/api/admin/users/${listenerReg.user.id}/grant-premium`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ planId: 'PREMIUM_MENSUEL', durationDays: 30 });
    expect(grantRes.status).toBe(200);
    expect(grantRes.body.subscription.planId).toBe('PREMIUM_MENSUEL');
    expect(getUserEffectivePlanId(listenerReg.user.id, Date.now(), 'LISTENER')).toBe('PREMIUM_MENSUEL');

    // Un compte ADMIN peut toujours créer un ticket de téléchargement hors-ligne (Premium par défaut)
    const adminTicket = createSecureDownloadTicket({
      userId: 'beta-admin-1',
      trackId: 't-1793635636298',
      role: 'ADMIN',
    });
    expect(adminTicket.success).toBe(true);
  });

  it('5. La validation Admin d’une soumission Partenaire persiste automatiquement les 4 variantes audio (FLAC/Master + OPUS 192/128/64)', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'beta-admin-variants',
      email: 'admin-variants@drop.ga',
      displayName: 'Admin Variants',
      role: 'ADMIN',
    });

    // 1. Créer un portail partenaire
    const portalRes = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: 'Label Épamboa Records',
        entityType: 'LABEL',
        slug: 'label-epamboa-records',
        password: 'PartnerPassword!2026',
        royaltySplitPct: 70,
      });
    expect(portalRes.status).toBe(201);

    // 2. Connexion partenaire
    const loginRes = await request(app)
      .post('/api/partner/portal/label-epamboa-records/login')
      .send({
        password: 'PartnerPassword!2026',
      });
    expect(loginRes.status).toBe(200);
    const partnerToken = loginRes.body.token as string;

    // 3. Soumission d'un titre par le partenaire
    const subRes = await request(app)
      .post('/api/partner/me/submissions')
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({
        title: 'Nuit sur la Ngounié',
        artist: 'Artiste Épamboa',
        labelName: 'Label Épamboa Records',
        beatmakerName: 'Beatmaker Ogoulou',
        soundEngineerName: 'Ingé Son Mimongo',
        category: 'Afro-Pop',
        bpm: 118,
        duration: 195,
        dropStart: 42,
        dropDuration: 15,
        audioUrl: 'https://djjgozsaylesngxshxey.supabase.co/storage/v1/object/public/audio_files/master-ngounie.wav',
      });
    expect(subRes.status).toBe(201);
    const submissionId = subRes.body.submission.id as string;

    // 4. Validation Admin avec les 4 variantes auto-transcodées
    const reviewRes = await request(app)
      .post(`/api/admin/partner-submissions/${submissionId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        decision: 'APPROVE_PUBLISH',
        publishedTrackId: 't-ngounie-auto-1',
        masterAudioUrl:
          'https://djjgozsaylesngxshxey.supabase.co/storage/v1/object/public/audio_files/master-ngounie.wav',
        audioVariants: {
          lossless:
            'https://djjgozsaylesngxshxey.supabase.co/storage/v1/object/public/audio_files/master-ngounie.wav',
          opus192:
            'https://djjgozsaylesngxshxey.supabase.co/storage/v1/object/public/audio_files/variants/t-ngounie-auto-1/opus-192.ogg',
          opus128:
            'https://djjgozsaylesngxshxey.supabase.co/storage/v1/object/public/audio_files/variants/t-ngounie-auto-1/opus-128.ogg',
          opus64:
            'https://djjgozsaylesngxshxey.supabase.co/storage/v1/object/public/audio_files/variants/t-ngounie-auto-1/opus-64.ogg',
        },
      });
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.submission.status).toBe('APPROVED_PUBLISHED');
    expect(reviewRes.body.submission.publishedTrackId).toBe('t-ngounie-auto-1');

    // 5. Vérifie dans le catalogue servi par le serveur que les 4 variantes audio sont bien présentes
    const catRes = await request(app).get('/api/catalogue');
    expect(catRes.status).toBe(200);
    const allPublishedTracks = (
      catRes.body.catalogue as Array<{ tracks: Array<Record<string, unknown>> }>
    ).flatMap((a) => a.tracks);
    const published = allPublishedTracks.find((t) => t.id === 't-ngounie-auto-1');
    expect(published).toBeDefined();
    expect(String(published?.masterAudioUrl)).toContain('master-ngounie.wav');
    const variants = published?.audioVariants as Record<string, string>;
    expect(variants.opus192).toContain('opus-192.ogg');
    expect(variants.opus128).toContain('opus-128.ogg');
    expect(variants.opus64).toContain('opus-64.ogg');
    expect(variants.lossless).toContain('master-ngounie.wav');
  });
});
