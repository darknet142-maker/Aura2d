// @vitest-environment jsdom
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  DUCK_PRESETS,
  VoiceDuckingEnvelopeEngine,
} from '../src/features/social-feed/services/studioBroadcastAudioMixer.service';
import { StudioBroadcastDeckBar } from '../src/features/social-feed/components/StudioBroadcastDeckBar';
import { RecurringRewardModal } from '../src/features/tokens/components/RecurringRewardModal';

describe('Broadcast React Studio Audio Engine (Auto-Duck Radio) + Carte Luxe Voucher Quotidien', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('abaisse dynamiquement la musique uniquement à la voix (attaque radio rapide) puis la remonte dès la fin de parole', () => {
    const engine = new VoiceDuckingEnvelopeEngine('RADIO');

    // 1. Silence / léger bruit de pièce (-48 dBFS => ~0.004 RMS) : la musique reste à 100 %
    let now = 0;
    let res = engine.step(0.004, now, 0.02);
    for (let i = 0; i < 15; i += 1) {
      now += 20;
      res = engine.step(0.004, now, 0.02);
    }
    expect(res.isVoiceActive).toBe(false);
    expect(res.targetMusicGain).toBeGreaterThan(0.98);
    expect(res.targetPocketEqDb).toBe(0);

    // 2. L'utilisateur parle par-dessus la musique (~ -14 dBFS => 0.20 RMS) : attaque rapide ~80ms
    for (let i = 0; i < 6; i += 1) {
      now += 20;
      res = engine.step(0.2, now, 0.02);
    }
    expect(res.isVoiceActive).toBe(true);
    expect(res.targetMusicGain).toBeLessThan(0.28);
    expect(res.targetPocketEqDb).toBe(DUCK_PRESETS.RADIO.pocketCutDb);
    expect(res.effectiveReductionDb).toBeLessThanOrEqual(-11);

    // 3. Micro-pause de 100 ms entre deux mots : reste baissée (pas de pompage désagréable)
    for (let i = 0; i < 5; i += 1) {
      now += 20;
      res = engine.step(0.002, now, 0.02);
    }
    expect(res.isVoiceActive).toBe(true);
    expect(res.targetMusicGain).toBeLessThan(0.25);

    // 4. L'utilisateur arrête de parler : après le hold (170 ms) + release rapide (~400 ms), la musique remonte vite
    for (let i = 0; i < 28; i += 1) {
      now += 20;
      res = engine.step(0.002, now, 0.02);
    }
    expect(res.isVoiceActive).toBe(false);
    expect(res.targetMusicGain).toBeGreaterThan(0.85);
    expect(res.targetPocketEqDb).toBe(0);

    // 5. Mode Manuel (OFF) : aucun ducking automatique même si l'utilisateur parle fort
    engine.setPreset('OFF');
    for (let i = 0; i < 10; i += 1) {
      now += 20;
      res = engine.step(0.25, now, 0.02);
    }
    expect(res.isVoiceActive).toBe(false);
    expect(res.targetMusicGain).toBeGreaterThan(0.95);
  });

  it('donne le contrôle total avant et pendant le Réact dans StudioBroadcastDeckBar', () => {
    const onChangeStart = vi.fn();
    const onChangeDuck = vi.fn();
    const onToggleMusic = vi.fn();
    const onCueDrop = vi.fn();
    const onToggleMic = vi.fn();

    const baseTelemetry = {
      voiceLevel01: 0.72,
      musicLevel01: 0.45,
      isVoiceDucking: true,
      musicReductionDb: -16,
      isMusicPlaying: false,
      isMicMuted: false,
      micAvailable: true,
      musicAvailable: true,
      musicPositionSec: 35,
      duckPreset: 'RADIO' as const,
    };

    const { rerender } = render(
      <StudioBroadcastDeckBar
        captureMode="DROP_MUSIC_30S"
        isRecording={false}
        trackTitle="AKALEZE"
        startWithMusicPlaying={false}
        onChangeStartWithMusicPlaying={onChangeStart}
        duckPreset="RADIO"
        onChangeDuckPreset={onChangeDuck}
        telemetry={baseTelemetry}
        onToggleLiveMusic={onToggleMusic}
        onCueDrop={onCueDrop}
        onToggleMicMute={onToggleMic}
      />
    );

    expect(screen.getByTestId('studio-broadcast-pre-deck')).toBeTruthy();
    fireEvent.click(screen.getByTestId('studio-start-music-now-btn'));
    expect(onChangeStart).toHaveBeenCalledWith(true);

    // Pendant l'enregistrement : musique coupée -> bouton "Lancer le Drop" + relance Drop + mute micro
    rerender(
      <StudioBroadcastDeckBar
        captureMode="DROP_MUSIC_30S"
        isRecording={true}
        trackTitle="AKALEZE"
        startWithMusicPlaying={false}
        onChangeStartWithMusicPlaying={onChangeStart}
        duckPreset="RADIO"
        onChangeDuckPreset={onChangeDuck}
        telemetry={baseTelemetry}
        onToggleLiveMusic={onToggleMusic}
        onCueDrop={onCueDrop}
        onToggleMicMute={onToggleMic}
      />
    );

    expect(screen.getByTestId('studio-broadcast-live-deck')).toBeTruthy();
    expect(screen.getByTestId('studio-auto-duck-active-badge').textContent).toContain('-16 dB');

    fireEvent.click(screen.getByTestId('studio-live-music-toggle'));
    expect(onToggleMusic).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('studio-live-cue-drop'));
    expect(onCueDrop).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('studio-live-mic-mute'));
    expect(onToggleMic).toHaveBeenCalledTimes(1);
  });

  it('affiche la nouvelle carte luxe Voucher Quotidien, crédite les jetons au clic et bascule sur le bandeau vert de confirmation', async () => {
    const onToast = vi.fn();
    const onClose = vi.fn();

    render(
      <RecurringRewardModal
        isOpen={true}
        onClose={onClose}
        userId="usr-voucher-test-1"
        onToast={onToast}
      />
    );

    expect(screen.getByTestId('daily-voucher-luxury-card')).toBeTruthy();
    expect(screen.getByText(/Série 7 jours/i)).toBeTruthy();
    expect(screen.getAllByText(/Voucher quotidien/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/JETONS/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('share-daily-voucher-btn')).toBeTruthy();
    expect(screen.getByTestId('download-daily-voucher-btn')).toBeTruthy();

    // Réclamation du voucher quotidien (async car connecté au backend BDD)
    const claimBtn = screen.getByTestId('claim-daily-voucher-btn');
    fireEvent.click(claimBtn);

    expect(await screen.findByTestId('daily-voucher-claimed-banner')).toBeTruthy();
    expect(screen.getByText(/Récompense récupérée avec succès !/i)).toBeTruthy();
    expect(onToast).toHaveBeenCalledWith(
      expect.stringContaining('Voucher validé'),
      'bg-emerald-400'
    );
  });
});
