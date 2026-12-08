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

  it('3. Expose les pages légales obligatoires (CGU, Confidentialité, Mentions légales) dans Mon Profil, sur /auth et en routes publiques', () => {
    expect(resolveLegalDocFromPathname('/cgu')).toBe('CGU');
    expect(resolveLegalDocFromPathname('/confidentialite')).toBe('CONFIDENTIALITE');
    expect(resolveLegalDocFromPathname('/mentions-legales')).toBe('MENTIONS_LEGALES');
    expect(resolveLegalDocFromPathname('/autre')).toBeNull();
    expect(LEGAL_DOCUMENTS.CONFIDENTIALITE.sections.length).toBeGreaterThanOrEqual(4);

    // 3a. Route publique /confidentialite accessible sans connexion
    const { unmount: unmountPublic } = render(
      <MemoryRouter initialEntries={['/confidentialite']}>
        <PublicLegalPage docId="CONFIDENTIALITE" />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: /Politique de Confidentialité/i })).toBeTruthy();
    unmountPublic();

    // 3b. Liens légaux visibles sur la page /auth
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
    expect(screen.getByRole('link', { name: 'CGU' }).getAttribute('href')).toBe('/cgu');
    expect(screen.getByRole('link', { name: 'Confidentialité' }).getAttribute('href')).toBe('/confidentialite');
    expect(screen.getByRole('link', { name: 'Mentions légales' }).getAttribute('href')).toBe('/mentions-legales');
    unmountAuth();

    // 3c. Accès direct depuis Mon Profil -> onglet Compte -> ouverture modale CGU
    render(
      <MemoryRouter>
        <ListenerProfileView
          user={{
            id: 'usr-legal-1',
            name: 'Auditeur Test',
            email: 'test@drop.ga',
            role: 'USER',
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

    expect(screen.getByText(/Documents légaux & Conformité/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^CGU$/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();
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
});
