import Hls from 'hls.js';

export type EnginePlaybackStatus =
  | 'idle'
  | 'loading'
  | 'buffering'
  | 'playing'
  | 'paused'
  | 'error';

export interface DualDeckTrackSource {
  id: string;
  title: string;
  artist: string;
  album: string;
  cover?: string;
  audioUrl: string;
  durationSec?: number;
}

export interface DualDeckCallbacks {
  onClockTick: (currentTime: number, duration: number, bufferedEnd: number) => void;
  onStatusChange: (status: EnginePlaybackStatus, errorMessage?: string) => void;
  onTrackEnded: () => void;
  onRequestPreloadNext?: () => DualDeckTrackSource | null;
  onMediaSessionAction?: (action: 'play' | 'pause' | 'prev' | 'next' | 'seek', seekTime?: number) => void;
}

/**
 * Moteur Audio Dual-Deck de niveau Spotify / Deezer (hors React, zéro re-render global) :
 * - Deux decks HTMLAudioElement (A/B) pour un vrai Gapless (0 ms) et un vrai Crossfade à puissance constante (cos/sin)
 * - Streaming adaptatif HLS/CMAF via `hls.js` (et natif Safari) + fallback progressif propre
 * - ZÉRO fallback bips synthé 8-bit, ZÉRO iframe YouTube cachée
 * - Retry exponentiel réseau, seek différé post-`loadedmetadata`, Media Session API complet
 */
export class DualDeckAudioEngine {
  private decks: [HTMLAudioElement, HTMLAudioElement];
  private hlsInstances: [Hls | null, Hls | null] = [null, null];
  private activeIdx: 0 | 1 = 0;
  private preloadedTrackId: string | null = null;
  private currentTrack: DualDeckTrackSource | null = null;
  private pendingSeekSec: number | null = null;
  private volume = 0.85;
  private muted = false;
  private crossfadeSec = 0;
  private retryCount = 0;
  private retryTimer: number | null = null;
  private rafId: number | null = null;
  private crossfadeRafId: number | null = null;
  private callbacks: DualDeckCallbacks;

  constructor(callbacks: DualDeckCallbacks) {
    this.callbacks = callbacks;
    this.decks = [this.createDeckElement(0), this.createDeckElement(1)];
    this.setupMediaSessionHandlers();
  }

  private createDeckElement(idx: 0 | 1): HTMLAudioElement {
    const el = document.createElement('audio');
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';

    el.addEventListener('loadedmetadata', () => {
      if (this.activeIdx !== idx) return;
      if (this.pendingSeekSec !== null && Number.isFinite(el.duration) && el.duration > 0) {
        el.currentTime = Math.max(0, Math.min(this.pendingSeekSec, el.duration - 0.5));
        this.pendingSeekSec = null;
      }
      this.emitClock(el);
      this.updateMediaSessionPosition(el);
    });

    el.addEventListener('waiting', () => {
      if (this.activeIdx === idx) this.callbacks.onStatusChange('buffering');
    });

    el.addEventListener('playing', () => {
      if (this.activeIdx !== idx) return;
      this.retryCount = 0;
      this.callbacks.onStatusChange('playing');
      this.setMediaSessionPlaybackState('playing');
      this.startClockLoop();
    });

    el.addEventListener('pause', () => {
      if (this.activeIdx !== idx) return;
      if (!el.ended) {
        this.callbacks.onStatusChange('paused');
        this.setMediaSessionPlaybackState('paused');
      }
      this.stopClockLoop();
    });

    el.addEventListener('timeupdate', () => {
      if (this.activeIdx !== idx) return;
      this.emitClock(el);
      this.checkPreloadWindow(el);
    });

    el.addEventListener('ended', () => {
      if (this.activeIdx !== idx) return;
      this.stopClockLoop();
      this.callbacks.onTrackEnded();
    });

    el.addEventListener('error', () => {
      if (this.activeIdx !== idx || !this.currentTrack) return;
      if (this.retryCount < 2) {
        this.retryCount += 1;
        const delayMs = 1200 * Math.pow(2, this.retryCount - 1);
        this.callbacks.onStatusChange('buffering', `Reconnexion audio (${this.retryCount}/2)...`);
        this.retryTimer = window.setTimeout(() => {
          if (this.currentTrack) {
            void this.loadAndPlay(this.currentTrack, { startAtSec: el.currentTime || 0, autoPlay: true });
          }
        }, delayMs);
      } else {
        this.callbacks.onStatusChange(
          'error',
          'Impossible de charger le flux audio. Vérifiez votre connexion et réessayez.'
        );
      }
    });

    return el;
  }

  private get activeDeck(): HTMLAudioElement {
    return this.decks[this.activeIdx];
  }

  private get inactiveIdx(): 0 | 1 {
    return this.activeIdx === 0 ? 1 : 0;
  }

  private attachSourceToDeck(idx: 0 | 1, url: string): void {
    const deck = this.decks[idx];
    const existingHls = this.hlsInstances[idx];
    if (existingHls) {
      existingHls.destroy();
      this.hlsInstances[idx] = null;
    }

    const isHls = url.includes('.m3u8');
    if (isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        maxBufferLength: 30,
      });
      hls.loadSource(url);
      hls.attachMedia(deck);
      this.hlsInstances[idx] = hls;
      return;
    }

    const canonicalNext = new URL(url, window.location.origin).href;
    if (deck.src !== canonicalNext) {
      deck.src = canonicalNext;
      deck.load();
    }
  }

  public async loadAndPlay(
    source: DualDeckTrackSource,
    options: { startAtSec?: number; autoPlay?: boolean; useCrossfade?: boolean } = {}
  ): Promise<void> {
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }

    const useFade = Boolean(options.useCrossfade && this.crossfadeSec > 0 && !this.activeDeck.paused);
    const targetIdx: 0 | 1 = useFade || this.preloadedTrackId === source.id ? this.inactiveIdx : this.activeIdx;
    const prevDeck = this.activeDeck;
    const nextDeck = this.decks[targetIdx];

    this.currentTrack = source;
    this.pendingSeekSec = options.startAtSec ?? 0;

    if (this.preloadedTrackId !== source.id) {
      this.callbacks.onStatusChange('loading');
      this.attachSourceToDeck(targetIdx, source.audioUrl);
    }
    this.preloadedTrackId = null;

    if (targetIdx !== this.activeIdx) {
      this.activeIdx = targetIdx;
    }

    this.applyVolumeToDeck(nextDeck, useFade ? 0 : this.effectiveVolume);
    this.updateMediaSessionMetadata(source);

    if (options.autoPlay !== false) {
      try {
        await nextDeck.play();
        if (useFade && prevDeck !== nextDeck) {
          this.runEqualPowerCrossfade(prevDeck, nextDeck, this.crossfadeSec);
        } else if (prevDeck !== nextDeck) {
          prevDeck.pause();
        }
      } catch {
        this.callbacks.onStatusChange('paused');
      }
    }
  }

  private runEqualPowerCrossfade(fromDeck: HTMLAudioElement, toDeck: HTMLAudioElement, sec: number): void {
    if (this.crossfadeRafId !== null) cancelAnimationFrame(this.crossfadeRafId);
    const startMs = performance.now();
    const durationMs = Math.max(500, sec * 1000);
    const targetVol = this.effectiveVolume;

    const step = (now: number) => {
      const p = Math.min(1, (now - startMs) / durationMs);
      // Courbes à puissance constante (equal-power cos/sin -> zéro creux de volume au milieu du fondu)
      fromDeck.volume = Math.max(0, Math.min(1, Math.cos(p * Math.PI * 0.5) * targetVol));
      toDeck.volume = Math.max(0, Math.min(1, Math.sin(p * Math.PI * 0.5) * targetVol));
      if (p < 1) {
        this.crossfadeRafId = requestAnimationFrame(step);
      } else {
        fromDeck.pause();
        fromDeck.currentTime = 0;
        this.crossfadeRafId = null;
      }
    };
    this.crossfadeRafId = requestAnimationFrame(step);
  }

  private checkPreloadWindow(el: HTMLAudioElement): void {
    if (!Number.isFinite(el.duration) || el.duration <= 20) return;
    if (el.duration - el.currentTime <= 15 && !this.preloadedTrackId) {
      const next = this.callbacks.onRequestPreloadNext?.();
      if (next && next.audioUrl && next.id !== this.currentTrack?.id) {
        this.preloadedTrackId = next.id;
        this.attachSourceToDeck(this.inactiveIdx, next.audioUrl);
      }
    }
  }

  public async play(): Promise<void> {
    await this.activeDeck.play();
  }

  public pause(): void {
    this.activeDeck.pause();
  }

  public seek(seconds: number): void {
    const el = this.activeDeck;
    if (Number.isFinite(el.duration) && el.duration > 0) {
      el.currentTime = Math.max(0, Math.min(seconds, el.duration));
      this.emitClock(el);
      this.updateMediaSessionPosition(el);
    } else {
      this.pendingSeekSec = seconds;
    }
  }

  public setVolume(vol01: number): void {
    this.volume = Math.max(0, Math.min(1, vol01));
    this.applyVolumeToDeck(this.activeDeck, this.effectiveVolume);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolumeToDeck(this.activeDeck, this.effectiveVolume);
  }

  public setCrossfadeSeconds(sec: number): void {
    this.crossfadeSec = Math.max(0, Math.min(8, sec));
  }

  private get effectiveVolume(): number {
    return this.muted ? 0 : this.volume;
  }

  private applyVolumeToDeck(deck: HTMLAudioElement, vol: number): void {
    deck.volume = Math.max(0, Math.min(1, vol));
  }

  private emitClock(el: HTMLAudioElement): void {
    const bufferedEnd =
      el.buffered.length > 0 ? el.buffered.end(el.buffered.length - 1) : 0;
    this.callbacks.onClockTick(
      el.currentTime || 0,
      Number.isFinite(el.duration) ? el.duration : this.currentTrack?.durationSec ?? 0,
      bufferedEnd
    );
  }

  private startClockLoop(): void {
    this.stopClockLoop();
    const tick = () => {
      if (!document.hidden && !this.activeDeck.paused) {
        this.emitClock(this.activeDeck);
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopClockLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private setupMediaSessionHandlers(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const safeSet = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Certains navigateurs ne supportent pas toutes les actions MediaSession
      }
    };

    safeSet('play', () => this.callbacks.onMediaSessionAction?.('play'));
    safeSet('pause', () => this.callbacks.onMediaSessionAction?.('pause'));
    safeSet('previoustrack', () => this.callbacks.onMediaSessionAction?.('prev'));
    safeSet('nexttrack', () => this.callbacks.onMediaSessionAction?.('next'));
    safeSet('seekbackward', (d) =>
      this.callbacks.onMediaSessionAction?.('seek', Math.max(0, this.activeDeck.currentTime - (d.seekOffset ?? 10)))
    );
    safeSet('seekforward', (d) =>
      this.callbacks.onMediaSessionAction?.('seek', this.activeDeck.currentTime + (d.seekOffset ?? 10))
    );
    safeSet('seekto', (d) => {
      if (typeof d.seekTime === 'number') this.callbacks.onMediaSessionAction?.('seek', d.seekTime);
    });
    safeSet('stop', () => this.pause());
  }

  private updateMediaSessionMetadata(source: DualDeckTrackSource): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const inferMime = (url: string) =>
      url.endsWith('.png') ? 'image/png' : url.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: source.title,
        artist: source.artist,
        album: source.album,
        artwork: source.cover
          ? [{ src: source.cover, sizes: '512x512', type: inferMime(source.cover) }]
          : [],
      });
    } catch {
      // Non bloquant
    }
  }

  private setMediaSessionPlaybackState(state: MediaSessionPlaybackState): void {
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      navigator.mediaSession.playbackState = state;
    }
  }

  private updateMediaSessionPosition(el: HTMLAudioElement): void {
    if (
      typeof navigator === 'undefined' ||
      !('mediaSession' in navigator) ||
      typeof navigator.mediaSession.setPositionState !== 'function'
    ) {
      return;
    }
    if (!Number.isFinite(el.duration) || el.duration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: el.duration,
        playbackRate: el.playbackRate || 1,
        position: Math.min(el.currentTime, el.duration),
      });
    } catch {
      // Ignore si navigateur refuse une position transitoire
    }
  }

  public destroy(): void {
    this.stopClockLoop();
    if (this.crossfadeRafId !== null) cancelAnimationFrame(this.crossfadeRafId);
    if (this.retryTimer !== null) window.clearTimeout(this.retryTimer);
    this.hlsInstances.forEach((h) => h?.destroy());
    this.decks.forEach((d) => {
      d.pause();
      d.removeAttribute('src');
      d.load();
    });
  }
}
