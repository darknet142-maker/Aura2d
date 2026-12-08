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
import { formatCompactPlays } from '../src/components/player/playerEngineHelpers';
import { PlayerMetadataBar } from '../src/components/player/PlayerMetadataBar';
import { getSponsorCampaigns } from '../src/features/tokens/services/sponsor-campaign.service';
import { getTrackCertification } from '../src/utils/rankingEngine';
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

  it('formate les compteurs réels en K/M, crédite écoutes + likes + partages en base/catalogue et limite Mission 30s aux contenus sponsorisés', async () => {
    // 1. Format compact K/M sans jamais masquer derrière un preset statique
    expect(formatCompactPlays(0, '75K')).toBe('0');
    expect(formatCompactPlays(42, '75K')).toBe('42');
    expect(formatCompactPlays(999)).toBe('999');
    expect(formatCompactPlays(1000)).toBe('1 K');
    expect(formatCompactPlays(1250)).toBe('1,2 K');
    expect(formatCompactPlays(14500)).toBe('14,5 K');
    expect(formatCompactPlays(125400)).toBe('125 K');
    expect(formatCompactPlays(1_450_000)).toBe('1,4 M');

    // 2. Zéro fausse campagne sponsorisée pré-active par défaut
    expect(getSponsorCampaigns('ACTIVE')).toHaveLength(0);

    // 3. PlayerMetadataBar : Mission 30s masquée si non sponsorisé ou en aperçu Drop, affichée UNIQUEMENT si sponsorisé en écoute réelle
    const baseTrack = {
      id: 't-1793635636298',
      title: 'AKALEZE',
      artist: "Chans'A",
      album: 'Single',
      category: 'Afro-Pop',
      labelName: 'Indépendant',
      copyrightText: '© Drop — Mmedia Universe',
      beatmakerName: 'Prod',
      soundEngineerName: 'Ingé',
      lyricistName: "Chans'A",
      audioCodec: 'OPUS' as const,
      lufsMasterLevel: -14,
      cover: '',
      artworkType: 'creative_yellow' as const,
      ambientPrimary: '#f59e0b',
      ambientSecondary: '#ef4444',
      duration: 200,
      dropStart: 35,
      dropDuration: 15,
      baseFreq: 120,
      bpm: 118,
      realPlays: 1250,
      likesCount: 2400,
      recommendationsCount: 1500,
      loopPlaysCount: 0,
      totalListenSeconds: 0,
      listenSessions: 0,
      avgRetentionPct: 0,
      retention30sPct: 0,
      algoPoints: 0,
      lyricsOpensCount: 0,
      lyricsSharesCount: 0,
      longevityDays: 1,
      consecutiveLoops: 0,
      baselineRank: 1,
      waveformPeaks: [],
      dropContentId: 'DROP-CID-1',
      isBeatDownloadable: false,
      lyrics: [],
      lastActivityAgo: 'à l’instant',
    };
    const baseCert = getTrackCertification(1250, 90, 't-1793635636298');

    const { rerender } = render(
      <PlayerMetadataBar
        currentTrack={baseTrack}
        currentTrackCert={baseCert}
        isPro={true}
        currentArtistSubscribed={false}
        currentArtistSubscribersCount={0}
        isCurrentRecommended={false}
        currentRecsCount={1500}
        onOpenRecommendModal={vi.fn()}
        isCurrentLiked={true}
        onToggleLike={vi.fn()}
        onOpenTrackSheet={vi.fn()}
        onOpenArtistProfile={vi.fn()}
        safeRankInfo={{ rank: 1, delta: 0 }}
        isDropMode={false}
        currentTime={12}
        onSeek={vi.fn()}
        formatTime={(s) => `0:${String(Math.floor(s)).padStart(2, '0')}`}
        formatCompactPlays={formatCompactPlays}
        onToast={vi.fn()}
        activeMission={null}
      />
    );
    expect(screen.queryByText(/Mission 30s/i)).toBeNull();
    expect(screen.getByText('1,2 K')).toBeTruthy(); // écoutes
    expect(screen.getByText('1,5 K')).toBeTruthy(); // partages
    expect(screen.getByText('2,4 K')).toBeTruthy(); // likes

    // Avec un contenu sponsorisé en écoute réelle -> Mission 30s visible
    rerender(
      <PlayerMetadataBar
        currentTrack={baseTrack}
        currentTrackCert={baseCert}
        isPro={true}
        currentArtistSubscribed={false}
        currentArtistSubscribersCount={0}
        isCurrentRecommended={false}
        currentRecsCount={1500}
        onOpenRecommendModal={vi.fn()}
        isCurrentLiked={true}
        onToggleLike={vi.fn()}
        onOpenTrackSheet={vi.fn()}
        onOpenArtistProfile={vi.fn()}
        safeRankInfo={{ rank: 1, delta: 0 }}
        isDropMode={false}
        currentTime={12}
        onSeek={vi.fn()}
        formatTime={(s) => `0:${String(Math.floor(s)).padStart(2, '0')}`}
        formatCompactPlays={formatCompactPlays}
        onToast={vi.fn()}
        activeMission={{ rewardPerMission: 50, isCompleted: false }}
      />
    );
    expect(screen.getByText(/Mission 30s \(12s\/30s\)/i)).toBeTruthy();

    // 4. Persistance serveur complète (/api/sync-metrics -> /api/catalogue) pour écoutes hors-ligne, likes et partages
    const app = createDropApiApp();
    const reg = await request(app).post('/api/auth/register').send({
      displayName: 'Auditeur Compteurs',
      email: 'counters-e2e@drop.ga',
      password: 'Password241!',
    });
    const token = reg.body.accessToken as string;
    const nowIso = new Date().toISOString();

    const syncRes = await request(app)
      .post('/api/sync-metrics')
      .set('Authorization', `Bearer ${token}`)
      .send({
        events: [
          {
            eventId: 'evt-real-play-1',
            action: 'play',
            trackId: 't-1793635636298',
            timestamp: nowIso,
            durationPlayedSeconds: 42,
            masterVolumePct: 90,
            listenedOffline: true,
            streamCategory: 'ORGANIC_STREAM',
          },
          {
            eventId: 'evt-real-like-1',
            action: 'like',
            trackId: 't-1793635636298',
            timestamp: nowIso,
          },
          {
            eventId: 'evt-real-share-1',
            action: 'recommend',
            trackId: 't-1793635636298',
            timestamp: nowIso,
          },
        ],
      });
    expect(syncRes.status).toBe(200);
    expect(syncRes.body.validatedPlays).toBe(1);
    expect(syncRes.body.accepted).toBe(3);

    const catRes = await request(app).get('/api/catalogue');
    expect(catRes.status).toBe(200);
    const allTracks = (
      catRes.body.catalogue as Array<{ tracks: Array<Record<string, unknown>> }>
    ).flatMap((a) => a.tracks);
    const updatedTrack = allTracks.find((t) => t.id === 't-1793635636298');
    expect(Number(updatedTrack?.realPlays)).toBeGreaterThanOrEqual(1);
    expect(Number(updatedTrack?.likesCount)).toBeGreaterThanOrEqual(1);
    expect(Number(updatedTrack?.recommendationsCount)).toBeGreaterThanOrEqual(1);
  });
});
