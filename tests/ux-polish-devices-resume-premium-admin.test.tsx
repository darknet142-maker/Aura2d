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
import { MandatoryAppUpdateModal } from '../src/shared/ui/MandatoryAppUpdateModal';
import { SubscriptionCheckoutModal } from '../src/features/payments/components/SubscriptionCheckoutModal';
import { computeAllDecoupledStudioRankings } from '../src/utils/ranking/antiHaloStudioEngine';
import { REAL_CATALOGUE_SEED } from '../src/services/cloud/realCatalogueSeed';
import fs from 'node:fs';
import path from 'node:path';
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
    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    yesterdayDate.setHours(12, 0, 0, 0);
    const yesterdayIso = yesterdayDate.toISOString();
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

  it('6. Affiche la carte de mise à jour obligatoire centrée avec cover Drop, impossible à ignorer et avec animation de chargement', () => {
    const { result } = renderHook(() =>
      useLiveAppAutoUpdater({ isPlaying: true })
    );

    expect(result.current.showUpdateModal).toBe(false);

    // Simulation d'un module lazy périmé après déploiement (vite:preloadError)
    act(() => {
      const ev = new Event('vite:preloadError', { cancelable: true });
      window.dispatchEvent(ev);
    });

    expect(result.current.showUpdateModal).toBe(true);
    expect(result.current.staleChunkDetected).toBe(true);

    // Rendu de la carte obligatoire centrée : impossible à fermer (aucun bouton fermer/Plus tard, Escape & clic extérieur sans effet)
    const onConfirm = vi.fn();
    const { rerender } = render(
      <MandatoryAppUpdateModal
        isOpen={true}
        isApplying={false}
        staleChunkDetected={true}
        onConfirmUpdate={onConfirm}
      />
    );

    expect(screen.getByRole('alertdialog')).toBeTruthy();
    const coverImg = screen.getByAltText(/Nouvelle mise à jour Drop/i);
    expect(coverImg.getAttribute('src')).toBe('/drop-update-headphones.png');
    expect(screen.getByLabelText(/DROP, une entité de Mmedia Universe/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Plus tard|Fermer/i })).toBeNull();

    // Clic sur le backdrop ou Escape ne déclenche aucune fermeture
    fireEvent.click(screen.getByTestId('drop-mandatory-update-backdrop'));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('alertdialog')).toBeTruthy();

    // Validation de la mise à jour -> animation de progression fluide
    fireEvent.click(screen.getByRole('button', { name: /Mettre à jour maintenant/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    rerender(
      <MandatoryAppUpdateModal
        isOpen={true}
        isApplying={true}
        staleChunkDetected={true}
        onConfirmUpdate={onConfirm}
      />
    );
    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.getByText(/Mise à jour en cours/i)).toBeTruthy();
  });

  it('7. Affiche la nouvelle feuille d’abonnement Drop épurée (cartes principales + grille 2×2 + étape paiement)', () => {
    render(
      <SubscriptionCheckoutModal
        isOpen={true}
        onClose={vi.fn()}
        userBalance={120}
        onActivatePass={vi.fn()}
      />
    );

    expect(screen.getByText(/Drop Mensuel \(Sans publicité\)/i)).toBeTruthy();
    expect(screen.getByText(/Pass 7 jours \(Sans publicité\)/i)).toBeTruthy();
    expect(screen.getByText(/500 jetons/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Continuer · 1\s?500 FCFA/i })).toBeTruthy();

    // Passage en mode Jetons via la grille 2×2
    fireEvent.click(screen.getByRole('button', { name: /150 jetons/i }));
    expect(screen.getByRole('button', { name: /Débloquer avec 150 jetons/i })).toBeTruthy();

    // Ouverture de l'étape 2 (formulaire dédié avec retour)
    fireEvent.click(screen.getByRole('button', { name: /Débloquer avec 150 jetons/i }));
    expect(screen.getByRole('button', { name: /Offres/i })).toBeTruthy();
  });

  it('8. Interdit tout rechargement ou skipWaiting automatique et expose les écoutes réelles par artiste (sans 0K ECG)', () => {
    const mainSrc = fs.readFileSync(path.resolve(__dirname, '../src/main.tsx'), 'utf8');
    expect(mainSrc).not.toContain('window.location.reload()');

    const swSrc = fs.readFileSync(path.resolve(__dirname, '../public/sw.js'), 'utf8');
    const installBlock = swSrc
      .slice(swSrc.indexOf("addEventListener('install'"), swSrc.indexOf("addEventListener('activate'"))
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    expect(installBlock).not.toContain('skipWaiting');

    const sampleTracks = REAL_CATALOGUE_SEED.flatMap((a) => a.tracks).map((t, idx) =>
      idx === 0 ? { ...t, realPlays: 1250 } : { ...t, realPlays: 42 }
    );
    const rankings = computeAllDecoupledStudioRankings(sampleTracks, {}, 'MONTHLY_30D');
    const artists = rankings.filter((r) => r.role === 'ARTIST');
    expect(artists.length).toBeGreaterThanOrEqual(2);
    for (const art of artists) {
      expect(art.primaryMetricValue).not.toContain('0K ECG');
      expect(art.primaryMetricValue).toMatch(/écoute/i);
      expect(art.totalPlays).toBeGreaterThan(0);
    }
  });
});
