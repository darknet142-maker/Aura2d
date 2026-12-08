import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { OptionsMenuModal } from '../src/components/player/modals/OptionsMenuModal';
import { EqPlaybackModeSection } from '../src/features/audio-dsp/components/EqPlaybackModeSection';
import { PlayerPlaybackDock } from '../src/components/player/PlayerPlaybackDock';
import { DEFAULT_PLAYBACK_PREFS } from '../src/features/audio-dsp';
import { triggerBeatAudioDownload } from '../src/services/cloud/adBannersAndContentId.service';
import {
  DROP_SEALED_MAGIC,
  encryptBufferToDropSealedContainer,
  decryptDropSealedContainer,
  hasValidDropSealedHeader,
} from '../src/features/downloads/services/offlineAudioVault.service';

describe('Fondamental 1 — Démarrage sur le Drop par défaut & désactivation PRO', () => {
  it('verrouille la désactivation du Drop pour les comptes gratuits et l’autorise pour DROP PRO', () => {
    const onToggleDropStart = vi.fn();
    const onNotifyProRequired = vi.fn();

    const { rerender } = render(
      <OptionsMenuModal
        isOpen={true}
        isPro={false}
        isAuthenticated={true}
        dropStartEnabled={true}
        masterVolume={80}
        currentTrackId="t-1"
        currentArtist="Khavap Mawa"
        currentLyricist="Auteur X"
        onClose={vi.fn()}
        onToggleUserPlan={vi.fn()}
        onToggleDropStart={onToggleDropStart}
        onChangeMasterVolume={vi.fn()}
        onOpenTrackSheet={vi.fn()}
        onOpenArtistProfile={vi.fn()}
        onOpenLyricistProfile={vi.fn()}
        onOpenAdminStudio={vi.fn()}
        onOpenProfile={vi.fn()}
        onNotifyProRequired={onNotifyProRequired}
        onToast={vi.fn()}
      />
    );

    const dropSwitch = screen.getByRole('switch', {
      name: /Basculer le démarrage automatique sur le Drop/i,
    });
    expect(dropSwitch.getAttribute('aria-checked')).toBe('true');

    // Compte gratuit : impossible de désactiver le Drop -> ouvre ProFeatureGate
    fireEvent.click(dropSwitch);
    expect(onToggleDropStart).not.toHaveBeenCalled();
    expect(onNotifyProRequired).toHaveBeenCalledWith(
      'Désactiver le démarrage sur le Drop',
      expect.stringContaining('DROP PRO')
    );

    // Compte PRO : autorisé à désactiver puis réactiver le Drop
    rerender(
      <OptionsMenuModal
        isOpen={true}
        isPro={true}
        isAuthenticated={true}
        dropStartEnabled={true}
        masterVolume={80}
        currentTrackId="t-1"
        currentArtist="Khavap Mawa"
        currentLyricist="Auteur X"
        onClose={vi.fn()}
        onToggleUserPlan={vi.fn()}
        onToggleDropStart={onToggleDropStart}
        onChangeMasterVolume={vi.fn()}
        onOpenTrackSheet={vi.fn()}
        onOpenArtistProfile={vi.fn()}
        onOpenLyricistProfile={vi.fn()}
        onOpenAdminStudio={vi.fn()}
        onOpenProfile={vi.fn()}
        onNotifyProRequired={onNotifyProRequired}
        onToast={vi.fn()}
      />
    );

    fireEvent.click(
      screen.getByRole('switch', { name: /Basculer le démarrage automatique sur le Drop/i })
    );
    expect(onToggleDropStart).toHaveBeenCalledWith(false);
  });

  it('verrouille FULL_NONSTOP dans EqPlaybackModeSection et PlayerPlaybackDock pour les comptes gratuits', () => {
    const onChangePlaybackPrefs = vi.fn();
    const onRequirePro = vi.fn();

    render(
      <EqPlaybackModeSection
        playbackPrefs={DEFAULT_PLAYBACK_PREFS}
        isDropMode={true}
        isPro={false}
        onRequirePro={onRequirePro}
        onChangePlaybackPrefs={onChangePlaybackPrefs}
        onToast={vi.fn()}
      />
    );

    fireEvent.click(screen.getByText(/Lecture dès 0:00 \(Drop OFF\)/i));
    expect(onChangePlaybackPrefs).not.toHaveBeenCalled();
    expect(onRequirePro).toHaveBeenCalledWith(
      'Désactiver le démarrage sur le Drop',
      expect.stringContaining('DROP PRO')
    );

    const onPlayFullTrack = vi.fn();
    const onTogglePlayDock = vi.fn();
    const onNotifyProDock = vi.fn();
    render(
      <PlayerPlaybackDock
        isPlaying={true}
        isDropMode={true}
        isShuffle={false}
        repeatMode={0}
        onPlayFullTrack={onPlayFullTrack}
        onTogglePlay={onTogglePlayDock}
        onNavigateTrack={vi.fn()}
        onToggleShuffle={vi.fn()}
        onCycleRepeat={vi.fn()}
        onToast={vi.fn()}
        isPro={false}
        lyricsOpen={false}
        onToggleLyrics={vi.fn()}
        onOpenPlaylistModal={vi.fn()}
        onOpenTrendStudio={vi.fn()}
        isTrendStudioOpen={false}
        onOpenEqModal={vi.fn()}
        isEqCustomOrActive={false}
        isDownloadedOffline={false}
        onToggleDownload={vi.fn()}
        onNotifyProRequired={onNotifyProDock}
      />
    );

    // En mode aperçu Drop, le bouton inutile "Drop · Aperçu" n'est plus affiché ; seul le bouton Play central lance le titre entier dès 0:00
    expect(screen.queryByText(/Drop · Aperçu/i)).toBeNull();
    expect(screen.queryByText(/Aperçu Drop en boucle • Hors stream/i)).toBeNull();
    expect(screen.queryByText(/Écouter dès 0:00/i)).toBeNull();
    const mainPlayBtn = screen.getByRole('button', {
      name: /Écouter la chanson entière depuis le début/i,
    });
    fireEvent.click(mainPlayBtn);
    expect(onTogglePlayDock).toHaveBeenCalledTimes(1);
    expect(onPlayFullTrack).not.toHaveBeenCalled();
  });
});

describe('Fondamental 2 — Protection des auteurs & Coffre DRM Auto-Destructeur DRP2', () => {
  it('interdit tout téléchargement de fichier audio vers le disque (zéro <a download>)', async () => {
    const createElSpy = vi.spyOn(document, 'createElement');
    const result = await triggerBeatAudioDownload({
      title: 'Tcham 4 rhythm',
      artist: 'Khavap Mawa',
      bpm: 124,
    });
    expect(result.blocked).toBe(true);
    expect(result.reason).toContain('DRP2');
    const anchorCalls = createElSpy.mock.calls.filter(([tag]) => tag === 'a');
    expect(anchorCalls.length).toBe(0);
    createElSpy.mockRestore();
  });

  it('scelle en conteneur propriétaire DRP2 (clé non-extractible) et s’auto-détruit en cas d’altération, mauvais compte ou expiration', async () => {
    const sampleAudio = new TextEncoder().encode('RIFF-FAKE-MASTER-AUDIO-BYTES-PROTECTED-BY-DROP');
    const now = Date.now();
    const sealed = await encryptBufferToDropSealedContainer({
      plainBytes: sampleAudio,
      trackId: 'trk-protected-1',
      boundUserId: 'usr-owner-1',
      origin: 'https://aura2d.vercel.app',
      expiresAtMs: now + 60_000,
    });

    // Clé non-extractible + en-tête DRP2 (jamais RIFF / ID3 / OggS)
    expect(sealed.key.extractable).toBe(false);
    expect(hasValidDropSealedHeader(sealed.sealedContainer)).toBe(true);
    const header = new Uint8Array(sealed.sealedContainer, 0, 4);
    expect(Array.from(header)).toEqual(Array.from(DROP_SEALED_MAGIC));

    // Déchiffrement valide dans l'app pour le même utilisateur et la même origine
    const okRes = await decryptDropSealedContainer({
      sealedContainer: sealed.sealedContainer.slice(0),
      key: sealed.key,
      trackId: 'trk-protected-1',
      boundUserId: 'usr-owner-1',
      expectedUserId: 'usr-owner-1',
      origin: 'https://aura2d.vercel.app',
      expectedOrigin: 'https://aura2d.vercel.app',
      expiresAtMs: sealed.expiresAtMs,
      nowMs: now + 1000,
    });
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(new TextDecoder().decode(okRes.plainBuffer)).toBe(
        'RIFF-FAKE-MASTER-AUDIO-BYTES-PROTECTED-BY-DROP'
      );
    }

    // Scénario d'attaque 1 : altération d'un seul octet -> auto-destruction mémoire à zéro
    const tamperedCopy = sealed.sealedContainer.slice(0);
    const tamperedView = new Uint8Array(tamperedCopy);
    tamperedView[tamperedView.length - 1] ^= 0xff;
    const tamperRes = await decryptDropSealedContainer({
      sealedContainer: tamperedCopy,
      key: sealed.key,
      trackId: 'trk-protected-1',
      boundUserId: 'usr-owner-1',
      expectedUserId: 'usr-owner-1',
      origin: 'https://aura2d.vercel.app',
      expectedOrigin: 'https://aura2d.vercel.app',
      expiresAtMs: sealed.expiresAtMs,
      nowMs: now + 1000,
    });
    expect(tamperRes).toEqual({ ok: false, destroyed: true, reason: 'TAMPERED_OR_INVALID' });
    expect(new Uint8Array(tamperedCopy).every((b) => b === 0)).toBe(true);

    // Scénario d'attaque 2 : tentative de lecture par un autre compte -> auto-destruction
    const wrongUserCopy = sealed.sealedContainer.slice(0);
    const wrongUserRes = await decryptDropSealedContainer({
      sealedContainer: wrongUserCopy,
      key: sealed.key,
      trackId: 'trk-protected-1',
      boundUserId: 'usr-owner-1',
      expectedUserId: 'usr-attacker-2',
      origin: 'https://aura2d.vercel.app',
      expectedOrigin: 'https://aura2d.vercel.app',
      expiresAtMs: sealed.expiresAtMs,
      nowMs: now + 1000,
    });
    expect(wrongUserRes).toEqual({ ok: false, destroyed: true, reason: 'USER_MISMATCH' });
    expect(new Uint8Array(wrongUserCopy).every((b) => b === 0)).toBe(true);

    // Scénario d'attaque 3 : expiration TTL -> auto-destruction
    const expiredCopy = sealed.sealedContainer.slice(0);
    const expiredRes = await decryptDropSealedContainer({
      sealedContainer: expiredCopy,
      key: sealed.key,
      trackId: 'trk-protected-1',
      boundUserId: 'usr-owner-1',
      expectedUserId: 'usr-owner-1',
      origin: 'https://aura2d.vercel.app',
      expectedOrigin: 'https://aura2d.vercel.app',
      expiresAtMs: sealed.expiresAtMs,
      nowMs: sealed.expiresAtMs + 5000,
    });
    expect(expiredRes).toEqual({ ok: false, destroyed: true, reason: 'EXPIRED' });
    expect(new Uint8Array(expiredCopy).every((b) => b === 0)).toBe(true);
  });
});

describe('Fondamental 3 — Options & Compte (AccessibleModal visible et tous les boutons actifs)', () => {
  it('affiche la modale Options & Compte dans un overlay fixe z-140 et déclenche toutes ses actions', () => {
    const onClose = vi.fn();
    const onOpenSubscriptionCheckout = vi.fn();
    const onOpenTrackSheet = vi.fn();
    const onOpenArtistProfile = vi.fn();
    const onOpenLyricistProfile = vi.fn();
    const onOpenMissions = vi.fn();
    const onOpenProfile = vi.fn();
    const onOpenAdminStudio = vi.fn();

    render(
      <OptionsMenuModal
        isOpen={true}
        isPro={false}
        isAdmin={true}
        isAuthenticated={true}
        dropStartEnabled={true}
        masterVolume={75}
        currentTrackId="trk-42"
        currentArtist="Khavap Mawa"
        currentLyricist="Parolier Gabon"
        onClose={onClose}
        onToggleUserPlan={vi.fn()}
        onToggleDropStart={vi.fn()}
        onChangeMasterVolume={vi.fn()}
        onOpenTrackSheet={onOpenTrackSheet}
        onOpenArtistProfile={onOpenArtistProfile}
        onOpenLyricistProfile={onOpenLyricistProfile}
        onOpenAdminStudio={onOpenAdminStudio}
        onOpenProfile={onOpenProfile}
        onNotifyProRequired={vi.fn()}
        onToast={vi.fn()}
        onOpenMissions={onOpenMissions}
        availableMissionsCount={2}
        onOpenSubscriptionCheckout={onOpenSubscriptionCheckout}
      />
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.parentElement?.style.zIndex).toBe('140');

    fireEvent.click(screen.getByText("S'abonner"));
    expect(onOpenSubscriptionCheckout).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Fiche Titre'));
    expect(onOpenTrackSheet).toHaveBeenCalledWith('trk-42');

    fireEvent.click(screen.getByText('Profil Artiste'));
    expect(onOpenArtistProfile).toHaveBeenCalledWith('Khavap Mawa');

    fireEvent.click(screen.getByText('Parolier'));
    expect(onOpenLyricistProfile).toHaveBeenCalledWith('Parolier Gabon');

    fireEvent.click(screen.getByText('Missions Sponsorisées'));
    expect(onOpenMissions).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Mon Profil & Gestion du Compte'));
    expect(onOpenProfile).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText(/Studio Admin/i));
    expect(onOpenAdminStudio).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByLabelText('Fermer le menu options'));
    expect(onClose).toHaveBeenCalled();
  });
});
