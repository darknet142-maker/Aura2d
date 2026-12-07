import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { useQueueStore, usePlaybackClockStore } from '../src/features/player/stores/usePlaybackStores';
import { streamTracker } from '../src/services/offlineStreamTracker';
import { computeAllDecoupledStudioRankings } from '../src/utils/ranking/antiHaloStudioEngine';
import { AuthPortalView } from '../src/features/listener/AuthPortalView';
import { REAL_CATALOGUE_SEED } from '../src/services/cloud/realCatalogueSeed';

describe('Moteur Queue, Shuffle Fisher-Yates & Repeat 3 états', () => {
  const sampleIds = ['t1', 't2', 't3', 't4', 't5'];

  beforeEach(() => {
    useQueueStore.setState({
      contextId: 'catalogue',
      contextTrackIds: [],
      playOrderIds: [],
      currentIndex: -1,
      userQueueIds: [],
      historyIds: [],
      activeTrackId: null,
      isShuffle: false,
      repeatMode: 'OFF',
    });
    usePlaybackClockStore.getState().resetClock();
  });

  it('respecte les 3 modes Repeat (OFF, ALL, ONE) et la priorité Up Next', () => {
    useQueueStore.getState().setContextAndPlay('album-1', sampleIds, 't5');

    // Repeat OFF en fin de liste -> s'arrête (null)
    expect(useQueueStore.getState().nextTrack(true)).toBeNull();

    // Repeat ALL en fin de liste -> revient à t1
    useQueueStore.setState({ repeatMode: 'ALL' });
    expect(useQueueStore.getState().nextTrack(true)).toBe('t1');

    // Repeat ONE (auto-end) -> boucle sur t1 (sans avancer)
    useQueueStore.setState({ repeatMode: 'ONE' });
    expect(useQueueStore.getState().nextTrack(true)).toBe('t1');

    // File prioritaire utilisateur ("Lire ensuite") passe toujours avant le contexte
    useQueueStore.setState({ repeatMode: 'OFF' });
    useQueueStore.getState().playNext('t-priority');
    expect(useQueueStore.getState().nextTrack(false)).toBe('t-priority');
  });

  it('applique la règle Spotify > 3s sur Précédent et conserve la piste courante en tête du Shuffle', () => {
    useQueueStore.getState().setContextAndPlay('album-1', sampleIds, 't3');
    expect(useQueueStore.getState().previousTrack(8.5)).toEqual({
      action: 'RESTART',
      trackId: 't3',
    });
    expect(useQueueStore.getState().previousTrack(1.2)).toEqual({
      action: 'SWITCH',
      trackId: 't2',
    });

    useQueueStore.getState().toggleShuffle();
    const afterShuffle = useQueueStore.getState();
    expect(afterShuffle.isShuffle).toBe(true);
    expect(afterShuffle.playOrderIds[0]).toBe('t2');
    expect(afterShuffle.playOrderIds.length).toBe(sampleIds.length);
  });
});

describe('Résilience Offline Stream Tracker (anti-perte de file)', () => {
  it('ne vide JAMAIS la file hors-ligne en cas de coupure réseau ou de réponse HTML SPA', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('<!doctype html><html><body>SPA Fallback</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      })
    );

    streamTracker.setSimulatedOffline(true);
    streamTracker.trackAction('play', 't-offline-check', {
      userId: 'usr-test',
      durationPlayedSeconds: 45,
      ecgValue: 1,
    });
    const beforeCount = streamTracker.getQueue().length;
    expect(beforeCount).toBeGreaterThan(0);

    streamTracker.setSimulatedOffline(false);
    await streamTracker.sync();
    // La réponse HTML ne doit PAS vider la file !
    expect(streamTracker.getQueue().length).toBe(beforeCount);

    fetchSpy.mockRejectedValueOnce(new Error('Network unreachable'));
    await streamTracker.sync();
    // Une erreur réseau ne doit JAMAIS vider la file !
    expect(streamTracker.getQueue().length).toBe(beforeCount);

    fetchSpy.mockRestore();
  });
});

describe('Intégrité Catalogue & Pondération Temporelle Classements', () => {
  it('ne contient aucun ID d’album dupliqué ni référence usesuno.com dans la semence', () => {
    const albumIds = REAL_CATALOGUE_SEED.map((a) => a.id);
    expect(new Set(albumIds).size).toBe(albumIds.length);
    for (const alb of REAL_CATALOGUE_SEED) {
      for (const t of alb.tracks) {
        expect(t.title.toLowerCase()).not.toContain('usesuno');
      }
    }
  });

  it('applique réellement les fenêtres 7J / 30J / 365J dans computeAllDecoupledStudioRankings', () => {
    const tracks = [
      {
        id: 'trk-fresh',
        title: 'Fresh Hit',
        artist: 'Artiste A',
        album: 'EP A',
        category: 'Ntcham',
        labelName: 'Label A',
        cover: '',
        realPlays: 60000,
        avgRetentionPct: 90,
        longevityDays: 5,
        algoPoints: 180,
        likesCount: 4000,
        loopPlaysCount: 900,
      },
      {
        id: 'trk-classic',
        title: 'Classic Anthem',
        artist: 'Artiste B',
        album: 'Album B',
        category: 'Afropop',
        labelName: 'Label B',
        cover: '',
        realPlays: 60000,
        avgRetentionPct: 90,
        longevityDays: 240,
        algoPoints: 80,
        likesCount: 4000,
        loopPlaysCount: 900,
      },
    ];

    const weekly = computeAllDecoupledStudioRankings(tracks, {}, 'WEEKLY_7D').filter(
      (r) => r.role === 'ARTIST'
    );
    const annual = computeAllDecoupledStudioRankings(tracks, {}, 'ANNUAL_365D').filter(
      (r) => r.role === 'ARTIST'
    );

    const freshWeekly = weekly.find((r) => r.name === 'Artiste A')!;
    const freshAnnual = annual.find((r) => r.name === 'Artiste A')!;
    const classicAnnual = annual.find((r) => r.name === 'Artiste B')!;

    expect(freshWeekly.decoupledScore).not.toBe(freshAnnual.decoupledScore);
    expect(classicAnnual.decoupledScore).toBeGreaterThan(freshAnnual.decoupledScore);
  });
});

describe('Portail d’Authentification Sécurisé (Zero Bypass PRO/Admin)', () => {
  it('affiche un vrai formulaire email/mot de passe et AUCUN bouton bypass Admin ou PRO', () => {
    const view = render(
      <AuthPortalView
        authMode="REGISTER"
        setAuthMode={() => {}}
        authName="Auditeur Test"
        setAuthName={() => {}}
        authEmail="auditeur@drop.ga"
        setAuthEmail={() => {}}
        setUserPlan={() => {}}
        onQuickEnter={() => {}}
      />
    );

    expect(view.getByLabelText(/^adresse e-mail$/i)).toBeTruthy();
    const pwdInput = view.getByLabelText(/^mot de passe$/i) as HTMLInputElement;
    expect(pwdInput).toBeTruthy();
    expect(view.queryByText(/studio admin/i)).toBeNull();
    expect(view.queryByText(/drop pro/i)).toBeNull();

    const form = pwdInput.closest('form')!;
    expect(form).toBeTruthy();

    // Soumission avec mot de passe trop court -> alerte accessible (React 19 controlled input setter)
    const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    act(() => {
      nativeSetter?.call(pwdInput, '12345');
      pwdInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(view.getByRole('alert').textContent).toMatch(/10 caractères/i);
  });
});
