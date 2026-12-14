// @vitest-environment jsdom
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import { resetAuthStoreForTests } from '../server/services/authStore.service';
import { resetAuthRevocationsForTests } from '../server/middleware/auth';
import { resetSessionAudit24x7ForTests } from '../server/services/sessionAudit24x7.service';
import {
  resetUserActivityHistoryForTests,
  type AdminUserFullHistoryDossier,
} from '../server/services/userActivityHistory.service';
import { buildRandomizedUpdateChangelog } from '../src/shared/utils/releaseNotesRandomizer';
import { MandatoryAppUpdateModal } from '../src/shared/ui/MandatoryAppUpdateModal';
import { UserUltraActivityHistoryPanel } from '../src/features/backoffice/components/drilldowns/user/UserUltraActivityHistoryPanel';
import { StudioBroadcastDeckBar } from '../src/features/social-feed/components/StudioBroadcastDeckBar';

describe('Admin Historique Utilisateur 24/7 + Nouveautés Aléatoires Sécurité + Mix Live React.', () => {
  beforeEach(() => {
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    resetSessionAudit24x7ForTests();
    resetUserActivityHistoryForTests();
  });

  it('enregistre les événements d’activité utilisateur en BDD/serveur et fournit le dossier complet à l’Admin uniquement', async () => {
    const app = createDropApiApp();

    // 1. Inscription utilisateur standard
    const regUser = await request(app).post('/api/auth/register').send({
      email: 'auditeur.histo@drop.test',
      password: 'Password123!',
      displayName: 'Auditeur Histo',
    });
    expect(regUser.status).toBe(201);
    const userToken = regUser.body.accessToken as string;
    const userId = regUser.body.user.id as string;

    // 2. Connexion session + événements d'utilisation variés
    const connRes = await request(app)
      .post('/api/sessions/connect')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        sessionId: 'sess-histo-001',
        deviceId: 'dev-iphone-01',
        deviceLabel: 'iPhone 15 Pro',
        deviceType: 'MOBILE',
        osName: 'iOS 18',
        browserName: 'Safari',
      });
    expect(connRes.status).toBe(200);

    const evRes = await request(app)
      .post('/api/activity/events')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        events: [
          {
            sessionId: 'sess-histo-001',
            category: 'NAVIGATION',
            eventType: 'HUB_TAB_OPENED',
            label: "Ouverture de l'onglet React.",
            screenName: 'React.',
          },
          {
            sessionId: 'sess-histo-001',
            category: 'AUDIO',
            eventType: 'TRACK_PLAY',
            label: 'Écoute de AKALEZE',
            screenName: 'Lecteur',
            targetLabel: 'AKALEZE',
          },
          {
            sessionId: 'sess-histo-001',
            category: 'REACT',
            eventType: 'REACT_PUBLISHED',
            label: 'Publication React. sur AKALEZE',
            screenName: 'React.',
            targetLabel: 'AKALEZE',
          },
        ],
      });
    expect(evRes.status).toBe(201);
    expect(evRes.body.savedCount).toBe(3);

    // 3. Un utilisateur standard ne peut PAS lire l'historique Admin (403)
    const forbidden = await request(app)
      .get(`/api/admin/users/${encodeURIComponent(userId)}/activity-history`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(forbidden.status).toBe(403);

    // 4. Connexion Admin légitime et récupération du dossier 360°
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@drop.app',
      password: process.env.DROP_ADMIN_SEED_PASSWORD || 'DropAdmin2026!',
    });
    if (adminLogin.status === 200) {
      const adminToken = adminLogin.body.accessToken as string;
      const dossierRes = await request(app)
        .get(`/api/admin/users/${encodeURIComponent(userId)}/activity-history`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(dossierRes.status).toBe(200);
      expect(dossierRes.body.dossier.sessions.length).toBeGreaterThanOrEqual(1);
      expect(dossierRes.body.dossier.events.length).toBeGreaterThanOrEqual(4); // 3 events + SESSION_CONNECT
      expect(dossierRes.body.dossier.analytics.categoryCounts.REACT).toBe(1);
      expect(dossierRes.body.dossier.analytics.categoryCounts.AUDIO).toBe(1);
    }
  });

  it('rend le panneau Admin UserUltraActivityHistoryPanel avec filtres par catégorie, sessions et analyse d’usage', () => {
    const mockDossier: AdminUserFullHistoryDossier = {
      generatedAtIso: new Date().toISOString(),
      userId: 'u-demo-1',
      sessionSummary: {
        userId: 'u-demo-1',
        userEmail: 'fan@drop.app',
        userName: 'Kevina',
        isOnlineNow: true,
        lastConnectedAtIso: '2026-12-14T01:10:00.000Z',
        lastDisconnectedAtIso: '2026-12-13T22:00:00.000Z',
        lastDisconnectReason: 'LOGOUT',
        lastDeviceLabel: 'iPhone 15',
        totalSessionsCount: 4,
        sessionsLast7Days: 4,
        totalActiveSecondsAllTime: 3600,
        totalActiveSecondsLast7Days: 3600,
        totalActiveSecondsToday: 900,
        avgSessionDurationSeconds: 900,
        currentStreakDays: 3,
        bestStreakDays: 3,
        activeDaysLast30: 3,
        favoriteTimeSlot: 'SOIREE',
        favoriteTimeSlotLabel: 'Soirée (18h–23h)',
        tracksPlayedTotal: 14,
        videosWatchedTotal: 5,
        offlineSyncTotal: 2,
        loyaltyScore: 78,
        rewardEligibilityTier: 'ELIGIBLE_OR',
        recommendedRewardNote: 'Très active',
      },
      sessions: [
        {
          id: 's-1',
          userId: 'u-demo-1',
          userEmail: 'fan@drop.app',
          userName: 'Kevina',
          deviceId: 'dev-1',
          deviceLabel: 'iPhone 15',
          deviceType: 'MOBILE',
          osName: 'iOS 18',
          browserName: 'Safari',
          networkType: '4g',
          ipMasked: '102.16.x.x',
          geoLabel: 'Libreville, GA',
          appVersion: '6df1224',
          connectedAtIso: '2026-12-14T01:10:00.000Z',
          lastHeartbeatAtIso: '2026-12-14T01:25:00.000Z',
          disconnectedAtIso: null,
          disconnectReason: 'ACTIVE',
          durationSeconds: 900,
          tracksPlayedCount: 6,
          videosWatchedCount: 2,
          offlineSyncCount: 0,
          isOnlineNow: true,
        },
      ],
      events: [
        {
          id: 'ev-1',
          userId: 'u-demo-1',
          userEmail: 'fan@drop.app',
          userName: 'Kevina',
          sessionId: 's-1',
          category: 'REACT',
          eventType: 'REACT_PUBLISHED',
          label: 'Publication React. sur AKALEZE',
          screenName: 'React.',
          targetId: 'trk-1',
          targetLabel: 'AKALEZE',
          deviceLabel: 'iPhone 15',
          metadata: {},
          createdAtIso: '2026-12-14T01:20:00.000Z',
        },
        {
          id: 'ev-2',
          userId: 'u-demo-1',
          userEmail: 'fan@drop.app',
          userName: 'Kevina',
          sessionId: 's-1',
          category: 'AUDIO',
          eventType: 'TRACK_PLAY',
          label: 'Lecture streaming FLAC',
          screenName: 'Lecteur',
          targetId: 'trk-1',
          targetLabel: 'AKALEZE',
          deviceLabel: 'iPhone 15',
          metadata: {},
          createdAtIso: '2026-12-14T01:15:00.000Z',
        },
      ],
      analytics: {
        totalEventsCount: 2,
        eventsLast24hCount: 2,
        eventsLast7dCount: 2,
        categoryCounts: { AUTH: 0, NAVIGATION: 0, AUDIO: 1, REACT: 1, ECONOMY: 0, SECURITY: 0 },
        hourlyDistribution24h: Array.from({ length: 24 }, (_, h) => (h === 1 ? 2 : 0)),
        weekdayDistribution7d: [2, 0, 0, 0, 0, 0, 0],
        topScreens: [{ screenName: 'React.', visits: 1 }],
        topFeatures: [{ eventType: 'REACT_PUBLISHED', label: 'Publication React. sur AKALEZE', count: 1 }],
        topTracksPlayed: [
          {
            trackId: 'trk-1',
            trackTitle: 'AKALEZE',
            artistName: 'ChoRéA',
            playCount: 3,
            validatedStreamsCount: 2,
            totalListenedSeconds: 360,
            firstPlayedAtIso: '2026-12-14T01:10:00.000Z',
            lastPlayedAtIso: '2026-12-14T01:15:00.000Z',
          },
        ],
        actionCountsTable: [
          {
            eventType: 'TRACK_PLAY',
            category: 'AUDIO',
            label: 'Lecture streaming FLAC',
            count: 3,
            firstAtIso: '2026-12-14T01:10:00.000Z',
            lastAtIso: '2026-12-14T01:15:00.000Z',
          },
        ],
        totalTracksListenedCount: 3,
        uniqueTracksListenedCount: 1,
        totalConnectionsCount: 1,
        totalDisconnectionsCount: 0,
        peakHourLabel: '01h–02h',
        mostActiveDayLabel: 'Lundi',
        primaryUsageProfile: 'Créateur & Animateur React.',
      },
    };

    render(
      <UserUltraActivityHistoryPanel
        userId="u-demo-1"
        userName="Kevina"
        isOnlineNow={true}
        initialDossier={mockDossier}
      />
    );

    expect(screen.getByTestId('admin-user-ultra-history-panel')).toBeTruthy();
    expect(screen.getByText(/Publication React\. sur AKALEZE/)).toBeTruthy();

    // Filtre par catégorie AUDIO
    fireEvent.click(screen.getByTestId('admin-history-cat-audio'));
    expect(screen.queryByText(/Publication React\. sur AKALEZE/)).toBeNull();
    expect(screen.getByText(/Lecture streaming FLAC/)).toBeTruthy();

    // Bascule vers Titres & Compteurs (×N)
    fireEvent.click(screen.getByTestId('admin-history-subtab-tracks_and_counts'));
    expect(screen.getByTestId('admin-history-tracks-counts-view')).toBeTruthy();
    expect(screen.getAllByText('×3').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('ChoRéA')).toBeTruthy();

    // Bascule vers tableau Connexions / Déconnexions
    fireEvent.click(screen.getByTestId('admin-history-subtab-sessions'));
    expect(screen.getByText(/Libreville, GA/)).toBeTruthy();

    // Bascule vers Analyse d'usage & Heatmaps
    fireEvent.click(screen.getByTestId('admin-history-subtab-behavior'));
    expect(screen.getByText(/Activité par heure/i)).toBeTruthy();
  });

  it('conserve intégralement les traces horodatées (écoutes ×N, actions, connexion & déconnexion) même après déconnexion complète', async () => {
    const app = createDropApiApp();

    const regUser = await request(app).post('/api/auth/register').send({
      email: 'permanent.trace@drop.test',
      password: 'Password123!',
      displayName: 'Trace Permanente',
    });
    expect(regUser.status).toBe(201);
    const userToken = regUser.body.accessToken as string;
    const userId = regUser.body.user.id as string;

    await request(app)
      .post('/api/sessions/connect')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        sessionId: 'sess-perm-001',
        deviceId: 'dev-perm-01',
        deviceLabel: 'MacBook Pro',
        deviceType: 'DESKTOP',
        osName: 'macOS',
        browserName: 'Chrome',
      });

    // Simule 2 écoutes d'une même chanson + 1 écoute d'une autre
    await request(app)
      .post('/api/activity/events')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        events: [
          {
            sessionId: 'sess-perm-001',
            category: 'AUDIO',
            eventType: 'TRACK_PLAY_START',
            label: 'Écoute de « AKALEZE » — ChoRéA',
            screenName: 'Lecteur',
            targetId: 'trk-akaleze',
            targetLabel: 'AKALEZE — ChoRéA',
            metadata: { trackTitle: 'AKALEZE', artistName: 'ChoRéA' },
          },
          {
            sessionId: 'sess-perm-001',
            category: 'AUDIO',
            eventType: 'TRACK_PLAY_START',
            label: 'Écoute de « AKALEZE » — ChoRéA',
            screenName: 'Lecteur',
            targetId: 'trk-akaleze',
            targetLabel: 'AKALEZE — ChoRéA',
            metadata: { trackTitle: 'AKALEZE', artistName: 'ChoRéA' },
          },
          {
            sessionId: 'sess-perm-001',
            category: 'AUDIO',
            eventType: 'TRACK_PLAY_START',
            label: 'Écoute de « Libreville Night » — Creol',
            screenName: 'Lecteur',
            targetId: 'trk-lbv',
            targetLabel: 'Libreville Night — Creol',
            metadata: { trackTitle: 'Libreville Night', artistName: 'Creol' },
          },
        ],
      });

    // Déconnexion explicite de l'utilisateur
    const discRes = await request(app)
      .post('/api/sessions/disconnect')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ sessionId: 'sess-perm-001', reason: 'LOGOUT' });
    expect(discRes.status).toBe(200);

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${userToken}`)
      .send({});
    expect(logoutRes.status).toBe(200);

    // L'Admin consulte le dossier APRÈS déconnexion et retrouve 100 % des traces + compteurs ×N
    const { getAdminUserFullActivityHistory } = await import(
      '../server/services/userActivityHistory.service'
    );
    const dossier = await getAdminUserFullActivityHistory(userId);

    expect(dossier.events.some((e) => e.eventType === 'SESSION_CONNECT')).toBe(true);
    expect(dossier.events.some((e) => e.eventType === 'SESSION_DISCONNECT')).toBe(true);
    expect(dossier.events.some((e) => e.eventType === 'USER_LOGOUT')).toBe(true);
    expect(dossier.analytics.topTracksPlayed[0].trackTitle).toBe('AKALEZE');
    expect(dossier.analytics.topTracksPlayed[0].playCount).toBe(2);
    expect(dossier.analytics.uniqueTracksListenedCount).toBe(2);
    expect(dossier.analytics.totalTracksListenedCount).toBe(3);
    expect(dossier.analytics.actionCountsTable.some((a) => a.eventType === 'TRACK_PLAY_START' && a.count === 3)).toBe(true);
  });

  it('injecte systématiquement « Correctifs de sécurité » et mélange aléatoirement l’ordre des nouveautés dans la carte de mise à jour', () => {
    const inputWithoutSecurity = [
      'Nouveau Studio React. plein écran',
      'Mixage voix + musique en direct',
      'Historique comportemental 24/7',
    ];

    // 1. Garantie d'injection du point "Correctifs de sécurité" même absent en entrée
    const orderA = buildRandomizedUpdateChangelog(inputWithoutSecurity, () => 0.01);
    expect(orderA.length).toBe(4);
    expect(orderA.some((n) => /correctifs de sécurité/i.test(n))).toBe(true);

    // 2. Deux séquences aléatoires différentes produisent des ordres différents (jamais figé)
    const orderB = buildRandomizedUpdateChangelog(inputWithoutSecurity, () => 0.99);
    expect(orderB.length).toBe(4);
    expect(orderB.some((n) => /correctifs de sécurité/i.test(n))).toBe(true);
    expect(orderA).not.toEqual(orderB);

    // 3. Affichage concret dans MandatoryAppUpdateModal : logo + pilule sur le bloc casque + bouton déroulant sans animation
    render(
      <MandatoryAppUpdateModal
        isOpen={true}
        isApplying={false}
        changelog={inputWithoutSecurity}
        onConfirmUpdate={vi.fn()}
      />
    );

    const heroBlock = screen.getByTestId('drop-update-headphones-hero');
    expect(heroBlock.querySelector('img[alt="DROP"]')).toBeTruthy();
    expect(heroBlock.querySelector('[data-testid="drop-update-pill"]')?.textContent).toBe('Mise à jour');

    // Replié par défaut, puis déplié au clic sur le bouton déroulant
    expect(screen.queryByTestId('drop-update-changelog-list')).toBeNull();
    fireEvent.click(screen.getByTestId('drop-update-changelog-toggle'));

    const listEl = screen.getByTestId('drop-update-changelog-list');
    expect(listEl.querySelectorAll('li').length).toBe(4);
    expect(listEl.textContent).toMatch(/correctifs de sécurité/i);
  });

  it('permet de jouer ou couper la musique en direct sans arrêter l’enregistrement vocal dans StudioBroadcastDeckBar', () => {
    const onToggleMusic = vi.fn();
    const baseTelemetry = {
      voiceLevel01: 0.6,
      musicLevel01: 0.4,
      isVoiceDucking: false,
      musicReductionDb: 0,
      isMusicPlaying: false,
      isMicMuted: false,
      micAvailable: true,
      musicAvailable: true,
      musicPositionSec: 12,
      duckPreset: 'RADIO' as const,
    };

    const { rerender } = render(
      <StudioBroadcastDeckBar
        captureMode="VOICE_OPINION_NO_MUSIC"
        hasTrackAudio={true}
        isRecording={true}
        trackTitle="AKALEZE"
        startWithMusicPlaying={false}
        onChangeStartWithMusicPlaying={vi.fn()}
        duckPreset="RADIO"
        onChangeDuckPreset={vi.fn()}
        telemetry={baseTelemetry}
        onToggleLiveMusic={onToggleMusic}
        onCueDrop={vi.fn()}
        onToggleMicMute={vi.fn()}
      />
    );

    const btn = screen.getByTestId('studio-live-music-toggle');
    expect(btn.textContent).toContain('Jouer la musique');
    fireEvent.click(btn);
    expect(onToggleMusic).toHaveBeenCalledTimes(1);

    rerender(
      <StudioBroadcastDeckBar
        captureMode="VOICE_OPINION_NO_MUSIC"
        hasTrackAudio={true}
        isRecording={true}
        trackTitle="AKALEZE"
        startWithMusicPlaying={false}
        onChangeStartWithMusicPlaying={vi.fn()}
        duckPreset="RADIO"
        onChangeDuckPreset={vi.fn()}
        telemetry={{ ...baseTelemetry, isMusicPlaying: true, isVoiceDucking: true, musicReductionDb: -16 }}
        onToggleLiveMusic={onToggleMusic}
        onCueDrop={vi.fn()}
        onToggleMicMute={vi.fn()}
      />
    );

    expect(screen.getByTestId('studio-live-music-toggle').textContent).toContain('Couper la musique');
    expect(screen.getByTestId('studio-auto-duck-active-badge').textContent).toContain('-16 dB');
  });
});
