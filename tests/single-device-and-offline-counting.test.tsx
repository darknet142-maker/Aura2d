import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import { resetAuthStoreForTests } from '../server/services/authStore.service';
import { resetAuthRevocationsForTests } from '../server/middleware/auth';
import { resetSingleDeviceSessionsForTests } from '../server/services/singleDeviceSession.service';
import {
  getMemoryValidatedOfflineStreamsForTests,
  resetOfflineStreamsForTests,
} from '../server/services/offlineStreamPersistence.service';
import { resetProofOfListenForTests } from '../server/services/proofOfListen.service';
import { SessionTakeoverModal } from '../src/features/auth/components/SessionTakeoverModal';
import { OfflineStreamTracker } from '../src/services/offlineStreamTracker';
import fs from 'node:fs';
import path from 'node:path';

describe('Exclusivité mono-appareil, comptage hors-ligne à la seconde & suppression Station Studio 2D', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    resetSingleDeviceSessionsForTests();
    resetOfflineStreamsForTests();
    resetProofOfListenForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('empêche 2 appareils simultanés : renvoie 409 avec avertissement puis déconnecte rigoureusement le 1er appareil après validation', async () => {
    const app = createDropApiApp();

    const reg = await request(app).post('/api/auth/register').send({
      displayName: 'Chloe Nze',
      email: 'single-device@drop.ga',
      password: 'Password241!',
    });
    expect(reg.status).toBe(201);
    const token = reg.body.accessToken as string;

    // 1. Appareil A (iPhone 13) prend la session exclusive
    const claimA = await request(app)
      .post('/api/auth/session/claim')
      .set('Authorization', `Bearer ${token}`)
      .send({
        deviceFingerprint: 'fp-iphone-13',
        deviceLabel: 'iPhone 13 / 12 / 14 (Safari 18)',
        sessionId: 'sess-iphone-001',
        forceTakeover: false,
      });
    expect(claimA.status).toBe(200);
    expect(claimA.body.activeSessionId).toBe('sess-iphone-001');

    // 2. Appareil B (HP Victus) tente de se connecter sans forceTakeover -> 409 CONFLICT
    const claimBConflict = await request(app)
      .post('/api/auth/session/claim')
      .set('Authorization', `Bearer ${token}`)
      .send({
        deviceFingerprint: 'fp-hp-victus',
        deviceLabel: 'PC Portable Windows 11 • NVIDIA RTX 3050 Laptop',
        sessionId: 'sess-victus-002',
        forceTakeover: false,
      });
    expect(claimBConflict.status).toBe(409);
    expect(claimBConflict.body.code).toBe('SESSION_ACTIVE_ON_OTHER_DEVICE');
    expect(claimBConflict.body.activeDevice.deviceLabel).toBe(
      'iPhone 13 / 12 / 14 (Safari 18)'
    );

    // Tant que B n'a pas confirmé, A reste actif
    const verifyABefore = await request(app)
      .get('/api/auth/session/verify?deviceFingerprint=fp-iphone-13&sessionId=sess-iphone-001')
      .set('Authorization', `Bearer ${token}`);
    expect(verifyABefore.status).toBe(200);
    expect(verifyABefore.body.active).toBe(true);

    // 3. Appareil B valide le transfert (forceTakeover = true) -> 200 OK
    const claimBTakeover = await request(app)
      .post('/api/auth/session/claim')
      .set('Authorization', `Bearer ${token}`)
      .send({
        deviceFingerprint: 'fp-hp-victus',
        deviceLabel: 'PC Portable Windows 11 • NVIDIA RTX 3050 Laptop',
        sessionId: 'sess-victus-002',
        forceTakeover: true,
      });
    expect(claimBTakeover.status).toBe(200);
    expect(claimBTakeover.body.displacedDeviceLabel).toBe(
      'iPhone 13 / 12 / 14 (Safari 18)'
    );

    // 4. Appareil A est immédiatement détecté comme déplacé (409 DISPLACED_BY_OTHER_DEVICE)
    const verifyAAfter = await request(app)
      .get('/api/auth/session/verify?deviceFingerprint=fp-iphone-13&sessionId=sess-iphone-001')
      .set('Authorization', `Bearer ${token}`);
    expect(verifyAAfter.status).toBe(409);
    expect(verifyAAfter.body.code).toBe('DISPLACED_BY_OTHER_DEVICE');
    expect(verifyAAfter.body.newDeviceLabel).toBe(
      'PC Portable Windows 11 • NVIDIA RTX 3050 Laptop'
    );

    // Appareil B est bien le seul actif
    const verifyB = await request(app)
      .get('/api/auth/session/verify?deviceFingerprint=fp-hp-victus&sessionId=sess-victus-002')
      .set('Authorization', `Bearer ${token}`);
    expect(verifyB.status).toBe(200);
    expect(verifyB.body.active).toBe(true);
  });

  it('affiche clairement l’avertissement de déconnexion de l’autre appareil dans SessionTakeoverModal', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <SessionTakeoverModal
        activeDeviceLabel="iPhone 13 / 12 / 14 (Safari 18)"
        activeDeviceLastSeenIso={new Date().toISOString()}
        currentDeviceLabel="PC Portable Windows 11 • NVIDIA RTX 3050 Laptop"
        isSubmitting={false}
        onConfirmTakeover={onConfirm}
        onCancelLogout={onCancel}
      />
    );

    expect(screen.getByText(/Compte déjà connecté sur un autre appareil/i)).toBeTruthy();
    expect(screen.getByText(/iPhone 13 \/ 12 \/ 14 \(Safari 18\)/i)).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: /Déconnecter l’autre appareil et continuer ici/i })
    );
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.click(
      screen.getByRole('button', { name: /Annuler et rester sur l’autre appareil/i })
    );
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('détecte immédiatement le passage hors-ligne, enregistre les écoutes et les vérifie puis crédite en base au retour réseau', async () => {
    const app = createDropApiApp();
    const reg = await request(app).post('/api/auth/register').send({
      displayName: 'Auditeur Offline',
      email: 'offline-sync@drop.ga',
      password: 'Password241!',
    });
    const token = reg.body.accessToken as string;

    // 1. Tracker client : passage hors-ligne active instantanément offlineCountingActive
    const tracker = new OfflineStreamTracker('/api/sync-metrics');
    tracker.setSimulatedOffline(true);
    expect(tracker.getSnapshot().offlineCountingActive).toBe(true);
    expect(tracker.getSnapshot().offlineSinceIso).toBeTruthy();

    const offlineEvt = tracker.trackAction('play', 'trk-real-01', {
      durationPlayedSeconds: 45,
      masterVolumePct: 80,
      ecgValue: 1.0,
      deviceFingerprint: 'fp-iphone-13',
    });
    expect(offlineEvt.listenedOffline).toBe(true);
    expect(tracker.getQueue()).toHaveLength(1);
    tracker.destroy();

    // 2. Serveur /api/sync-metrics : valide l'écoute légitime (45s, 80%), rejette mute (0%) et trop courte (5s), et déduplique
    const nowIso = new Date().toISOString();
    const syncRes = await request(app)
      .post('/api/sync-metrics')
      .set('Authorization', `Bearer ${token}`)
      .send({
        events: [
          {
            eventId: 'evt-valid-offline-1',
            action: 'play',
            trackId: 'trk-real-01',
            timestamp: nowIso,
            durationPlayedSeconds: 45,
            masterVolumePct: 80,
            ecgValue: 1.0,
            deviceFingerprint: 'fp-iphone-13',
            listenedOffline: true,
            streamCategory: 'ORGANIC_STREAM',
          },
          {
            eventId: 'evt-mute-offline-2',
            action: 'play',
            trackId: 'trk-real-01',
            timestamp: nowIso,
            durationPlayedSeconds: 45,
            masterVolumePct: 0,
            listenedOffline: true,
          },
          {
            eventId: 'evt-short-offline-3',
            action: 'play',
            trackId: 'trk-real-01',
            timestamp: nowIso,
            durationPlayedSeconds: 5,
            masterVolumePct: 75,
            listenedOffline: true,
          },
        ],
      });

    expect(syncRes.status).toBe(200);
    expect(syncRes.body.validatedPlays).toBe(1);
    expect(syncRes.body.rejectedInvalid).toBe(2);
    expect(syncRes.body.processedIds).toHaveLength(3);

    const stored = getMemoryValidatedOfflineStreamsForTests();
    expect(stored.find((r) => r.id.endsWith('evt-valid-offline-1'))?.validationStatus).toBe(
      'VALIDATED'
    );
    expect(stored.find((r) => r.id.endsWith('evt-mute-offline-2'))?.validationStatus).toBe(
      'REJECTED_MUTE'
    );
    expect(stored.find((r) => r.id.endsWith('evt-short-offline-3'))?.validationStatus).toBe(
      'REJECTED_SHORT'
    );

    // Rejeu du même événement -> dédupliqué (0 doublon crédité)
    const replayRes = await request(app)
      .post('/api/sync-metrics')
      .set('Authorization', `Bearer ${token}`)
      .send({
        events: [
          {
            eventId: 'evt-valid-offline-1',
            action: 'play',
            trackId: 'trk-real-01',
            timestamp: nowIso,
            durationPlayedSeconds: 45,
            masterVolumePct: 80,
            listenedOffline: true,
          },
        ],
      });
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.validatedPlays).toBe(0);
  });

  it('ne contient plus le bouton de test responsive Station Studio 2D dans Immersive3DPlayer', () => {
    const playerSource = fs.readFileSync(
      path.resolve(__dirname, '../src/components/Immersive3DPlayer.tsx'),
      'utf8'
    );
    expect(playerSource).not.toContain('Station Studio 2D');
    expect(playerSource).not.toContain('Activer Station Studio 2D');
  });
});
