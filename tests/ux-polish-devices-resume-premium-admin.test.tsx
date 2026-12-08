// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act, renderHook } from '@testing-library/react';
import { getUserEffectivePlanId } from '../server/services/acidTokenEconomy.service';
import {
  recordUserDeviceHeartbeat,
  listRealUserDevices,
  resetDeviceTelemetryForTests,
} from '../server/services/deviceTelemetryServer.service';
import {
  enforceAudioQualityForPlan,
  isAudioQualityAllowedForPlan,
  loadAudioQualityPrefs,
  resolveTrackAudioUrlForQuality,
  saveAudioQualityPrefs,
} from '../src/shared/constants/audioQuality.config';
import { AudioQualitySettingsPanel } from '../src/features/listener/components/AudioQualitySettingsPanel';
import {
  NotificationSystem,
  formatNotificationTimestamp,
} from '../src/shared/ui/NotificationSystem';
import {
  clearResumeState,
  loadResumeState,
  patchResumeState,
} from '../src/shared/services/resumeState.service';
import { useLiveAppAutoUpdater } from '../src/shared/hooks/useLiveAppAutoUpdater';
import { useAuthStore } from '../src/features/auth/stores/useAuthStore';
import type { AppNotification } from '../src/shared/types/domain.types';

describe('Polish UX, Appareils Réels, Qualité Premium, Admin=Premium, Reprise F5 & Pilule MAJ', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    useAuthStore.setState({
      status: 'guest',
      user: null,
      accessToken: null,
      effectivePlanId: 'FREE',
    });
  });

  it('1. Un compte ADMIN est Premium par défaut (serveur et client)', () => {
    expect(getUserEffectivePlanId('admin-user-999', Date.now(), 'ADMIN')).toBe('PREMIUM_MENSUEL');
    expect(getUserEffectivePlanId('free-listener-999', Date.now(), 'LISTENER')).toBe('FREE');
  });

  it('2. Les hautes qualités (FLAC Lossless & OPUS 192) sont verrouillées aux non-Premium et appliquées réellement aux Premium/Admin', () => {
    expect(isAudioQualityAllowedForPlan('FLAC_LOSSLESS', false)).toBe(false);
    expect(isAudioQualityAllowedForPlan('OPUS_192', false)).toBe(false);
    expect(isAudioQualityAllowedForPlan('OPUS_128', false)).toBe(true);
    expect(isAudioQualityAllowedForPlan('OPUS_64', false)).toBe(true);

    expect(isAudioQualityAllowedForPlan('FLAC_LOSSLESS', true)).toBe(true);
    expect(isAudioQualityAllowedForPlan('OPUS_192', true)).toBe(true);

    expect(enforceAudioQualityForPlan('FLAC_LOSSLESS', false)).toBe('OPUS_128');
    expect(enforceAudioQualityForPlan('OPUS_192', false)).toBe('OPUS_128');
    expect(enforceAudioQualityForPlan('FLAC_LOSSLESS', true)).toBe('FLAC_LOSSLESS');

    const apiTrack = { audioUrl: '/api/media/track-42' };
    expect(resolveTrackAudioUrlForQuality(apiTrack, 'FLAC_LOSSLESS', false)).toBe(
      '/api/media/track-42?quality=OPUS_128'
    );
    expect(resolveTrackAudioUrlForQuality(apiTrack, 'FLAC_LOSSLESS', true)).toBe(
      '/api/media/track-42?quality=FLAC_LOSSLESS'
    );
    expect(resolveTrackAudioUrlForQuality(apiTrack, 'OPUS_64', false)).toBe(
      '/api/media/track-42?quality=OPUS_64'
    );

    // UI gratuit : cliquer sur Sans perte (FLAC) bloque et notifie Premium requis
    saveAudioQualityPrefs({ streamingQuality: 'OPUS_128', downloadQuality: 'OPUS_128' });
    const onRequirePremium = vi.fn();
    const { unmount } = render(
      <AudioQualitySettingsPanel
        isPremiumOverride={false}
        onRequirePremium={onRequirePremium}
      />
    );
    fireEvent.click(screen.getByRole('radio', { name: /Sans perte/i }));
    expect(onRequirePremium).toHaveBeenCalledWith('Sans perte');
    expect(loadAudioQualityPrefs().streamingQuality).toBe('OPUS_128');

    // OPUS 64 reste librement accessible aux comptes gratuits
    fireEvent.click(screen.getByRole('radio', { name: /Économie de données/i }));
    expect(loadAudioQualityPrefs().streamingQuality).toBe('OPUS_64');
    unmount();
  });

  it('3. Remonte tous les appareils réels (par compte et vue globale multi-comptes) sans jamais tomber à 0', async () => {
    resetDeviceTelemetryForTests();
    await recordUserDeviceHeartbeat({
      userId: 'uid-admin-1',
      userEmail: 'admin@drop.ga',
      input: {
        deviceFingerprint: 'fp-hp-victus-1',
        deviceLabel: 'PC Portable Windows 11 • NVIDIA RTX 4060',
        deviceType: 'DESKTOP',
        osName: 'Windows',
        osVersion: '11',
        browserName: 'Brave',
        browserVersion: '131',
      },
      rawIp: '127.0.0.1',
    });
    await recordUserDeviceHeartbeat({
      userId: 'uid-chloe-2',
      userEmail: 'chloe@drop.ga',
      input: {
        deviceFingerprint: 'fp-iphone-13-2',
        deviceLabel: 'iPhone 13 (Safari)',
        deviceType: 'MOBILE',
        osName: 'iOS',
        osVersion: '18',
        browserName: 'Safari',
        browserVersion: '18',
      },
      rawIp: '127.0.0.2',
    });

    const onlyAdmin = await listRealUserDevices({ userId: 'uid-admin-1' });
    expect(onlyAdmin.some((d) => d.deviceFingerprint === 'fp-hp-victus-1')).toBe(true);

    const allDevices = await listRealUserDevices({});
    expect(allDevices.length).toBeGreaterThanOrEqual(2);
    expect(allDevices.some((d) => d.deviceFingerprint === 'fp-iphone-13-2')).toBe(true);
  });

  it('4. Organise et horodate chaque notification (Aujourd’hui / Hier / Plus ancien + pilule exacte non lus)', () => {
    const now = new Date('2026-12-08T15:30:00Z').getTime();
    const todayFmt = formatNotificationTimestamp('2026-12-08T14:15:00Z', '14:15', now);
    const yesterdayFmt = formatNotificationTimestamp('2026-12-07T18:05:00Z', '18:05', now);
    const olderFmt = formatNotificationTimestamp('2026-12-02T09:10:00Z', '09:10', now);

    expect(todayFmt.group).toBe('TODAY');
    expect(todayFmt.shortLabel).toContain('Aujourd’hui');
    expect(yesterdayFmt.group).toBe('YESTERDAY');
    expect(yesterdayFmt.shortLabel).toContain('Hier');
    expect(olderFmt.group).toBe('OLDER');

    const nowIso = new Date().toISOString();
    const yesterdayIso = new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString();
    const items: AppNotification[] = [
      {
        id: 'n-today-1',
        title: 'Synchronisation hors-ligne',
        message: '3 écoutes vérifiées.',
        type: 'DOWNLOAD',
        audience: 'USER',
        createdAt: '11:20',
        timestampIso: nowIso,
        read: false,
      },
      {
        id: 'n-yest-2',
        title: 'Alerte sécurité',
        message: 'Connexion confirmée.',
        type: 'SECURITY',
        audience: 'USER',
        createdAt: '19:45',
        timestampIso: yesterdayIso,
        read: false,
      },
    ];

    render(
      <NotificationSystem
        activeToast={null}
        onDismissToast={vi.fn()}
        showNotificationsModal={true}
        onCloseNotificationsModal={vi.fn()}
        notifications={items}
        onClearAllNotifications={vi.fn()}
        onSelectTrackFromNotification={vi.fn()}
      />
    );

    expect(screen.getByTestId('notif-unread-summary-pill').textContent).toContain('2 non lus');
    expect(screen.getByText('Aujourd’hui')).toBeTruthy();
    expect(screen.getByText('Hier')).toBeTruthy();
  });

  it('5. Persiste et fusionne l’état exact de reprise après actualisation (F5) puis le nettoie à la déconnexion', () => {
    patchResumeState({
      trackId: 'trk-007',
      albumId: 'alb-02',
      currentTimeSec: 84.5,
      isDropMode: false,
      wasPlaying: true,
    });
    patchResumeState({
      activeModal: 'MINI',
      hubTab: 'PROFIL',
      profileTab: 'COMPTE',
    });

    const loaded = loadResumeState();
    expect(loaded).not.toBeNull();
    expect(loaded?.trackId).toBe('trk-007');
    expect(loaded?.currentTimeSec).toBe(84.5);
    expect(loaded?.isDropMode).toBe(false);
    expect(loaded?.activeModal).toBe('MINI');
    expect(loaded?.hubTab).toBe('PROFIL');
    expect(loaded?.profileTab).toBe('COMPTE');

    clearResumeState();
    expect(loadResumeState()).toBeNull();
  });

  it('6. Affiche la pilule d’invitation de mise à jour sans jamais arrêter ou recharger brutalement l’app', () => {
    const { result } = renderHook(() =>
      useLiveAppAutoUpdater({ isPlaying: true })
    );

    expect(result.current.showUpdatePill).toBe(false);

    // Simulation d'un module lazy périmé après déploiement (vite:preloadError)
    act(() => {
      const ev = new Event('vite:preloadError', { cancelable: true });
      window.dispatchEvent(ev);
    });

    expect(result.current.showUpdatePill).toBe(true);
    expect(result.current.staleChunkDetected).toBe(true);

    // L'utilisateur peut reporter à plus tard sans couper la lecture
    act(() => {
      result.current.dismissForNow();
    });
    expect(result.current.showUpdatePill).toBe(false);
  });
});
