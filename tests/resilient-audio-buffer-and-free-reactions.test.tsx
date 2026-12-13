import { afterEach, describe, expect, it, vi } from 'vitest';
import { PREMIUM_FEATURE_CATALOG } from '../src/shared/config/premiumEntitlements';
import {
  clearRamAudioBuffers,
  detectSpuriousForwardJump,
  getCachedRamBlobUrl,
  getRamAudioBufferStats,
  prefetchTrackToRamBuffer,
} from '../src/shared/services/resilientAudioBuffer.service';

describe('Vidéos réactions 100 % gratuites & Moteur Audio Résilient Anti-Sauts', () => {
  afterEach(() => {
    clearRamAudioBuffers();
    vi.restoreAllMocks();
  });

  it('1. Les vidéos réactions ne figurent plus dans les fonctionnalités verrouillées Premium (100 % gratuites)', () => {
    expect('TREND_STUDIO_HD' in PREMIUM_FEATURE_CATALOG).toBe(false);
  });

  it('2. Détecte et corrige un saut intempestif du curseur (ex. 10s -> 24s) sans perturber les seeks volontaires ni le mode Drop', () => {
    // Saut anormal 10s -> 24s en 300ms pendant lecture normale => bloqué et ramené à ~10.3s
    const anomalous = detectSpuriousForwardJump({
      prevTimeSec: 10,
      nextTimeSec: 24,
      elapsedWallMs: 300,
      isIntentionalSeek: false,
      isDropMode: false,
      durationSec: 210,
    });
    expect(anomalous.jumped).toBe(true);
    expect(anomalous.recoverToSec).toBeGreaterThanOrEqual(10);
    expect(anomalous.recoverToSec).toBeLessThan(11);

    // Progression fluide normale 10.0s -> 10.25s => aucun faux positif
    const normal = detectSpuriousForwardJump({
      prevTimeSec: 10,
      nextTimeSec: 10.25,
      elapsedWallMs: 250,
      isIntentionalSeek: false,
      isDropMode: false,
      durationSec: 210,
    });
    expect(normal.jumped).toBe(false);

    // Seek volontaire utilisateur 10s -> 85s => autorisé immédiatement
    const userSeek = detectSpuriousForwardJump({
      prevTimeSec: 10,
      nextTimeSec: 85,
      elapsedWallMs: 120,
      isIntentionalSeek: true,
      isDropMode: false,
      durationSec: 210,
    });
    expect(userSeek.jumped).toBe(false);
    expect(userSeek.recoverToSec).toBe(85);
  });

  it('3. Met en tampon RAM complet avec reprise automatique sur coupure réseau puis sert instantanément depuis le Blob local', async () => {
    let calls = 0;
    const fakeAudioBytes = new Uint8Array(4096);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      calls += 1;
      if (calls === 1) {
        throw new Error('Network connection reset');
      }
      return new Response(fakeAudioBytes, {
        status: 200,
        headers: { 'Content-Type': 'audio/ogg', 'Content-Length': String(fakeAudioBytes.byteLength) },
      });
    });

    const createUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:https://aura2d.vercel.app/ram-track-1');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const url = 'https://cdn.drop.ga/audio/track-1-opus128.ogg';
    const blobUrl = await prefetchTrackToRamBuffer(url);

    expect(calls).toBe(2); // 1er échec réseau -> reprise automatique réussie
    expect(blobUrl).toBe('blob:https://aura2d.vercel.app/ram-track-1');
    expect(getCachedRamBlobUrl(url)).toBe('blob:https://aura2d.vercel.app/ram-track-1');
    expect(getRamAudioBufferStats().count).toBe(1);

    // 2e appel : lecture instantanée en cache RAM, zéro nouvelle requête réseau !
    const cachedAgain = await prefetchTrackToRamBuffer(url);
    expect(cachedAgain).toBe('blob:https://aura2d.vercel.app/ram-track-1');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(createUrlSpy).toHaveBeenCalledTimes(1);

    clearRamAudioBuffers();
    expect(revokeSpy).toHaveBeenCalledWith('blob:https://aura2d.vercel.app/ram-track-1');
    expect(getRamAudioBufferStats().count).toBe(0);
  });
});
