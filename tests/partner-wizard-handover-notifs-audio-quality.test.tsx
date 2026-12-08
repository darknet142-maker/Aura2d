import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import { detectVerifiedMediaSignature } from '../server/security/fileValidation';
import { resetAuthRevocationsForTests } from '../server/middleware/auth';
import { resetAuthStoreForTests } from '../server/services/authStore.service';
import { resetSingleDeviceSessionsForTests } from '../server/services/singleDeviceSession.service';
import { PartnerAssistedUploadWorkspace } from '../src/features/partner-portal/PartnerAssistedUploadWorkspace';
import { NotificationSystem } from '../src/shared/ui/NotificationSystem';
import { AudioQualitySettingsPanel } from '../src/features/listener/components/AudioQualitySettingsPanel';
import { QrDownloadModal } from '../src/features/downloads/components/QrDownloadModal';
import {
  DROP_AUDIO_QUALITY_TIERS,
  estimateAudioDownloadMb,
  loadAudioQualityPrefs,
  resolveTrackAudioUrlForQuality,
  saveAudioQualityPrefs,
} from '../src/shared/constants/audioQuality.config';
import type { AppNotification, Track } from '../src/shared/types/domain.types';

describe('Suite complète : Réutilisation Assistant Upload Admin, Refus/Validation Propriétaire, Notifications Réelles & Qualité Audio Contrôlée', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    resetSingleDeviceSessionsForTests();
  });

  it('1. Réutilise textuellement le module assisté AdminUploadWizard sur /studio/:slug (sans formulaire dupliqué) et accepte les masters FLAC / WAV', () => {
    // Vérifie que l'ancien formulaire dupliqué a bien été supprimé
    const legacyFormPath = path.resolve(
      process.cwd(),
      'src/features/partner-portal/PartnerSubmitTrackForm.tsx'
    );
    expect(fs.existsSync(legacyFormPath)).toBe(false);

    // Vérifie la signature Magic Bytes Master Lossless FLAC ("fLaC") et WAV ("RIFF...WAVE")
    const flacBuf = Buffer.from([0x66, 0x4c, 0x61, 0x43, 0x00, 0x00, 0x00, 0x22, 0x10, 0x00, 0x10, 0x00]);
    const flacVerified = detectVerifiedMediaSignature(flacBuf, 'audio');
    expect(flacVerified?.ext).toBe('.flac');
    expect(flacVerified?.mimeType).toBe('audio/flac');

    const wavBuf = Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt ', 'latin1');
    const wavVerified = detectVerifiedMediaSignature(wavBuf, 'audio');
    expect(wavVerified?.ext).toBe('.wav');

    // Monte l'espace upload partenaire -> affiche exactement les 4 étapes de l'Assistant Upload Admin + console EBU R128
    render(
      <PartnerAssistedUploadWorkspace
        partnerToken="prt1.demo.sig"
        entityName="Direct Prod"
        entityType="LABEL"
        existingTracks={[]}
        onSubmitted={vi.fn()}
      />
    );

    expect(screen.getByText(/Loudness & Niveaux — EBU R128/i)).toBeTruthy();
    expect(screen.getByText(/1\. Master Audio & Cover/i)).toBeTruthy();
    expect(screen.getByText(/2\. Artiste & Infos/i)).toBeTruthy();
    expect(screen.getByText(/3\. Crédits & Équipe/i)).toBeTruthy();
    expect(screen.getByText(/4\. Aperçu Drop & Soumission/i)).toBeTruthy();
  });

  it('2. Permet à l’appareil déjà connecté de REFUSER une tentative tierce et de rester connecté sans aucune coupure', async () => {
    const app = createDropApiApp();
    const reg = await request(app).post('/api/auth/register').send({
      displayName: 'Propriétaire Connecté',
      email: 'owner-deny@drop.ga',
      password: 'Password241!',
    });
    const token = reg.body.accessToken as string;

    // Appareil A (PC) détient la session
    const claimA = await request(app)
      .post('/api/auth/session/claim')
      .set('Authorization', `Bearer ${token}`)
      .send({
        deviceFingerprint: 'fp-pc-owner',
        deviceLabel: 'HP Victus Windows 11',
        sessionId: 'sess-pc-1',
      });
    expect(claimA.status).toBe(200);

    // Appareil B (Mobile) demande l'accès -> 409 en attente
    const claimB = await request(app)
      .post('/api/auth/session/claim')
      .set('Authorization', `Bearer ${token}`)
      .send({
        deviceFingerprint: 'fp-mobile-new',
        deviceLabel: 'iPhone 13',
        sessionId: 'sess-mob-2',
      });
    expect(claimB.status).toBe(409);
    const requestId = claimB.body.requestId as string;

    // Appareil A REFUSE expressément
    const denyRes = await request(app)
      .post('/api/auth/session/handover-decide')
      .set('Authorization', `Bearer ${token}`)
      .send({
        requestId,
        deviceFingerprint: 'fp-pc-owner',
        sessionId: 'sess-pc-1',
        decision: 'DENY',
      });
    expect(denyRes.status).toBe(200);
    expect(denyRes.body.decision).toBe('DENY');

    // Appareil A reste 100 % connecté sans interruption
    const verifyA = await request(app)
      .get('/api/auth/session/verify?deviceFingerprint=fp-pc-owner&sessionId=sess-pc-1')
      .set('Authorization', `Bearer ${token}`);
    expect(verifyA.status).toBe(200);
    expect(verifyA.body.active).toBe(true);
    expect(verifyA.body.pendingHandover).toBeNull();

    // Appareil B reçoit DENIED
    const statusB = await request(app)
      .get(
        `/api/auth/session/handover-status?requestId=${encodeURIComponent(
          requestId
        )}&deviceFingerprint=fp-mobile-new&sessionId=sess-mob-2`
      )
      .set('Authorization', `Bearer ${token}`);
    expect(statusB.status).toBe(200);
    expect(statusB.body.status).toBe('DENIED');
  });

  it('3. Offre un vrai Centre de Notifications filtrable avec actions lu/non-lu, suppression unitaire et suppression groupée', () => {
    const sampleNotifs: AppNotification[] = [
      {
        id: 'n-sec-1',
        title: 'Connexion refusée',
        message: 'Accès refusé à iPhone 13. Votre PC reste connecté.',
        type: 'SECURITY',
        audience: 'USER',
        createdAt: '10:02',
        read: false,
      },
      {
        id: 'n-dl-2',
        title: 'Téléchargement Hors-Ligne',
        message: 'Titre scellé en FLAC · Lossless dans votre coffre DRP2.',
        type: 'DOWNLOAD',
        audience: 'USER',
        createdAt: '09:50',
        read: true,
        trackId: 't-101',
      },
    ];

    const onToggleRead = vi.fn();
    const onDeleteNotification = vi.fn();
    const onMarkAllRead = vi.fn();
    const onClearRead = vi.fn();
    const onClearAll = vi.fn();

    render(
      <NotificationSystem
        activeToast={null}
        onDismissToast={vi.fn()}
        showNotificationsModal={true}
        onCloseNotificationsModal={vi.fn()}
        notifications={sampleNotifs}
        onMarkAllRead={onMarkAllRead}
        onToggleRead={onToggleRead}
        onDeleteNotification={onDeleteNotification}
        onClearReadNotifications={onClearRead}
        onClearAllNotifications={onClearAll}
        onSelectTrackFromNotification={vi.fn()}
      />
    );

    // Filtre Non lues -> ne montre que n-sec-1
    fireEvent.click(screen.getByRole('tab', { name: /Non lues/i }));
    expect(screen.getByText('Connexion refusée')).toBeTruthy();
    expect(screen.queryByText('Téléchargement Hors-Ligne')).toBeNull();

    // Retour Toutes -> marquer lu, supprimer unitaire, supprimer lues, tout effacer
    fireEvent.click(screen.getByRole('tab', { name: /Toutes/i }));
    fireEvent.click(screen.getByRole('button', { name: /Supprimer la notification Connexion refusée/i }));
    expect(onDeleteNotification).toHaveBeenCalledWith('n-sec-1');

    fireEvent.click(screen.getByRole('button', { name: /Tout marquer lu/i }));
    expect(onMarkAllRead).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Supprimer les lues/i }));
    expect(onClearRead).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Tout effacer/i }));
    expect(onClearAll).toHaveBeenCalledTimes(1);
  });

  it('4. Laisse l’utilisateur choisir séparément Streaming (ex: OPUS 64) et Téléchargement (ex: FLAC Lossless) avec estimation Mo avant chaque téléchargement', () => {
    expect(DROP_AUDIO_QUALITY_TIERS.map((t) => t.codecLabel)).toEqual([
      'FLAC · Lossless',
      'OPUS · 192 kbps',
      'OPUS · 128 kbps',
      'OPUS · 64 kbps',
    ]);

    // Estimation cohérente pour un titre de 210s (3 min 30)
    const mbFlac = estimateAudioDownloadMb(210, 'FLAC_LOSSLESS');
    const mb192 = estimateAudioDownloadMb(210, 'OPUS_192');
    const mb128 = estimateAudioDownloadMb(210, 'OPUS_128');
    const mb64 = estimateAudioDownloadMb(210, 'OPUS_64');
    expect(mbFlac).toBeGreaterThan(mb192);
    expect(mb192).toBeGreaterThan(mb128);
    expect(mb128).toBeGreaterThan(mb64);

    // Résolution d'URL depuis Master + variantes générées
    const multiVariantTrack = {
      audioUrl: 'https://cdn.drop.ga/default.opus',
      masterAudioUrl: 'https://cdn.drop.ga/master.flac',
      audioVariants: {
        lossless: 'https://cdn.drop.ga/master.flac',
        opus192: 'https://cdn.drop.ga/192.opus',
        opus128: 'https://cdn.drop.ga/128.opus',
        opus64: 'https://cdn.drop.ga/64.opus',
      },
    };
    expect(resolveTrackAudioUrlForQuality(multiVariantTrack, 'FLAC_LOSSLESS')).toBe(
      'https://cdn.drop.ga/master.flac'
    );
    expect(resolveTrackAudioUrlForQuality(multiVariantTrack, 'OPUS_64')).toBe(
      'https://cdn.drop.ga/64.opus'
    );

    // UI AudioQualitySettingsPanel (compte Premium / Admin) : choisir OPUS 64 en streaming et FLAC Lossless en téléchargement
    const { unmount } = render(<AudioQualitySettingsPanel isPremiumOverride={true} />);
    fireEvent.click(screen.getByRole('radio', { name: /Économie de données/i }));
    fireEvent.click(screen.getByRole('tab', { name: /Téléchargements/i }));
    fireEvent.click(screen.getByRole('radio', { name: /Sans perte/i }));

    const saved = loadAudioQualityPrefs();
    expect(saved.streamingQuality).toBe('OPUS_64');
    expect(saved.downloadQuality).toBe('FLAC_LOSSLESS');
    unmount();

    // QrDownloadModal affiche l'estimation de consommation AVANT le téléchargement (Premium / Admin)
    saveAudioQualityPrefs({ streamingQuality: 'OPUS_64', downloadQuality: 'FLAC_LOSSLESS' });
    const sampleTrack: Track = {
      id: 't-lossless-1',
      title: 'Nuit Studio 241',
      artist: 'Eboloko',
      album: 'Master Vol.1',
      category: 'Ntcham',
      labelName: 'Direct Prod',
      beatmakerName: 'ISAMKB',
      soundEngineerName: 'Master GA',
      lyricistName: 'Eboloko',
      cover: '',
      duration: 210,
      dropStart: 40,
      dropDuration: 30,
      baseFreq: 120,
      bpm: 120,
      audioUrl: 'https://cdn.drop.ga/master.flac',
      realPlays: 0,
      lastActivityAgo: '',
      totalListenSeconds: 0,
      listenSessions: 0,
      avgRetentionPct: 0,
      retention30sPct: 0,
      algoPoints: 0,
      likesCount: 0,
      loopPlaysCount: 0,
      recommendationsCount: 0,
      lyricsOpensCount: 0,
      lyricsSharesCount: 0,
      longevityDays: 0,
      consecutiveLoops: 0,
      baselineRank: 0,
    };

    render(
      <QrDownloadModal
        isOpen={true}
        onClose={vi.fn()}
        track={sampleTrack}
        currentUserId="usr-1"
        onToast={vi.fn()}
      />
    );

    expect(screen.getByText(/Estimation avant téléchargement/i)).toBeTruthy();
    expect(screen.getByText(/Indépendant de votre qualité streaming \(OPUS · 64 kbps\)/i)).toBeTruthy();
  });
});
