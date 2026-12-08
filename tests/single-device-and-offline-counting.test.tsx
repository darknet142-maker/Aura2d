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
import { ActiveDeviceHandoverApprovalModal } from '../src/features/auth/components/ActiveDeviceHandoverApprovalModal';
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

    // 2. Appareil B (HP Victus) tente de se connecter -> 409 APPROVAL_REQUIRED_FROM_ACTIVE_DEVICE (JAMAIS d'éjection forcée!)
    const claimBConflict = await request(app)
      .post('/api/auth/session/claim')
      .set('Authorization', `Bearer ${token}`)
      .send({
        deviceFingerprint: 'fp-hp-victus',
        deviceLabel: 'PC Portable Windows 11 • NVIDIA RTX 3050 Laptop',
        sessionId: 'sess-victus-002',
        forceTakeover: true, // Même avec forceTakeover, B ne peut JAMAIS éjecter A
      });
    expect(claimBConflict.status).toBe(409);
    expect(claimBConflict.body.code).toBe('APPROVAL_REQUIRED_FROM_ACTIVE_DEVICE');
    const requestId = claimBConflict.body.requestId as string;
    expect(requestId).toBeTruthy();
    expect(claimBConflict.body.activeDevice.deviceLabel).toBe(
      'iPhone 13 / 12 / 14 (Safari 18)'
    );

    // Appareil A reste actif ET reçoit la demande en attente via /api/auth/session/verify
    const verifyABefore = await request(app)
      .get('/api/auth/session/verify?deviceFingerprint=fp-iphone-13&sessionId=sess-iphone-001')
      .set('Authorization', `Bearer ${token}`);
    expect(verifyABefore.status).toBe(200);
    expect(verifyABefore.body.active).toBe(true);
    expect(verifyABefore.body.pendingHandover?.requestId).toBe(requestId);

    // Appareil B NE PEUT PAS approuver à la place de A -> 403 NOT_ACTIVE_OWNER
    const spoofAttempt = await request(app)
      .post('/api/auth/session/handover-decide')
      .set('Authorization', `Bearer ${token}`)
      .send({
        requestId,
        deviceFingerprint: 'fp-hp-victus',
        sessionId: 'sess-victus-002',
        decision: 'APPROVE',
      });
    expect(spoofAttempt.status).toBe(403);

    // 3. C'est UNIQUEMENT l'appareil A (déjà connecté) qui approuve le transfert -> 200 OK
    const ownerApprove = await request(app)
      .post('/api/auth/session/handover-decide')
      .set('Authorization', `Bearer ${token}`)
      .send({
        requestId,
        deviceFingerprint: 'fp-iphone-13',
        sessionId: 'sess-iphone-001',
        decision: 'APPROVE',
      });
    expect(ownerApprove.status).toBe(200);
    expect(ownerApprove.body.decision).toBe('APPROVE');

    // 4. Appareil B reçoit APPROVED et devient le seul actif
    const statusB = await request(app)
      .get(
        `/api/auth/session/handover-status?requestId=${encodeURIComponent(
          requestId
        )}&deviceFingerprint=fp-hp-victus&sessionId=sess-victus-002`
      )
      .set('Authorization', `Bearer ${token}`);
    expect(statusB.status).toBe(200);
    expect(statusB.body.status).toBe('APPROVED');

    const verifyB = await request(app)
      .get('/api/auth/session/verify?deviceFingerprint=fp-hp-victus&sessionId=sess-victus-002')
      .set('Authorization', `Bearer ${token}`);
    expect(verifyB.status).toBe(200);
    expect(verifyB.body.active).toBe(true);
  });

  it('affiche l’attente de validation propriétaire sur le nouvel appareil et les boutons Refuser/Autoriser sur l’appareil connecté', () => {
    const onRetry = vi.fn();
    const onCancel = vi.fn();

    const { unmount } = render(
      <SessionTakeoverModal
        activeDeviceLabel="iPhone 13 / 12 / 14 (Safari 18)"
        activeDeviceLastSeenIso={new Date().toISOString()}
        currentDeviceLabel="PC Portable Windows 11 • NVIDIA RTX 3050 Laptop"
        handoverStatus="PENDING"
        onRetryRequest={onRetry}
        onCancelLogout={onCancel}
      />
    );

    expect(screen.getByText(/Validation requise sur votre appareil connecté/i)).toBeTruthy();
    expect(screen.getAllByText(/iPhone 13 \/ 12 \/ 14 \(Safari 18\)/i).length).toBeGreaterThan(0);
    // Aucun bouton ne permet d'éjecter de force l'autre appareil
    expect(screen.queryByRole('button', { name: /Déconnecter l’autre appareil/i })).toBeNull();

    fireEvent.click(
      screen.getByRole('button', { name: /Annuler et revenir à la connexion/i })
    );
    expect(onCancel).toHaveBeenCalledTimes(1);
    unmount();

    const onDeny = vi.fn();
    const onApprove = vi.fn();
    render(
      <ActiveDeviceHandoverApprovalModal
        requestingDeviceLabel="iPhone 13 (Safari 18)"
        requestedAtIso={new Date().toISOString()}
        currentDeviceLabel="PC Portable Windows 11"
        isSubmitting={false}
        onDeny={onDeny}
        onApprove={onApprove}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Refuser et rester connecté ici/i }));
    expect(onDeny).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Autoriser et me déconnecter d’ici/i }));
    expect(onApprove).toHaveBeenCalledTimes(1);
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
