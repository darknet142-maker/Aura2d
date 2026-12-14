/**
 * Moteur Audio Broadcast Radio pour le Studio Réact 1080×1080 de DROP.
 *
 * Capacités :
 * 1. Mixage temps réel Voix (micro) + Musique (Drop du titre) dans une seule piste masterisée.
 * 2. Contrôle total en direct pendant l'enregistrement : Lancer la musique, Couper la musique,
 *    Relancer le Drop au repère exact, ou parler librement par-dessus.
 * 3. Traitement vocal Broadcast (filtre passe-haut 85 Hz, chaleur 180 Hz, clarté voix 3,2 kHz,
 *    compresseur vocal radio + limiteur master anti-saturation).
 * 4. Auto-Ducking Sidechain strictement piloté par la VOIX (filtre passe-bande formants vocaux
 *    300 Hz–3,4 kHz + plancher de bruit adaptatif) :
 *    - La musique ne réagit JAMAIS à elle-même, uniquement à la voix de l'utilisateur.
 *    - Attaque ultra-rapide (~32 ms) dès la première syllabe + creusement spectral 2,8 kHz (-3,5 dB).
 *    - Maintien court (~170 ms) puis remontée très rapide (~125 ms) dès que la voix s'arrête.
 * 5. Zéro larsen : le micro alimente uniquement le bus d'enregistrement (jamais les haut-parleurs locaux).
 */

import { getPersistentAudioBlobUrl } from '../../../services/musicService';

export type DuckPresetId = 'SOFT' | 'RADIO' | 'STRONG' | 'OFF';

export interface DuckPresetConfig {
  id: DuckPresetId;
  label: string;
  shortLabel: string;
  floorGain: number;
  reductionDb: number;
  pocketCutDb: number;
}

export const DUCK_PRESETS: Record<DuckPresetId, DuckPresetConfig> = {
  SOFT: {
    id: 'SOFT',
    label: 'Doux (-10 dB)',
    shortLabel: '-10 dB',
    floorGain: 0.316,
    reductionDb: -10,
    pocketCutDb: -2.0,
  },
  RADIO: {
    id: 'RADIO',
    label: 'Radio (-16 dB)',
    shortLabel: '-16 dB',
    floorGain: 0.158,
    reductionDb: -16,
    pocketCutDb: -3.5,
  },
  STRONG: {
    id: 'STRONG',
    label: 'Fort (-22 dB)',
    shortLabel: '-22 dB',
    floorGain: 0.08,
    reductionDb: -22,
    pocketCutDb: -4.5,
  },
  OFF: {
    id: 'OFF',
    label: 'Manuel',
    shortLabel: 'OFF',
    floorGain: 1.0,
    reductionDb: 0,
    pocketCutDb: 0,
  },
};

export interface VoiceDuckingStepResult {
  voiceDb: number;
  voiceLevel01: number;
  isVoiceActive: boolean;
  targetMusicGain: number;
  targetPocketEqDb: number;
  effectiveReductionDb: number;
}

/**
 * Enveloppe Sidechain pure (sans dépendance DOM) pilotée exclusivement par l'énergie
 * de la bande vocale (300 Hz – 3,4 kHz). Déterministe et testable unitairement.
 */
export class VoiceDuckingEnvelopeEngine {
  private ambientFloorDb = -54;
  private isSpeaking = false;
  private lastVoiceDetectedAtMs = -10_000;
  private currentGain = 1.0;
  private preset: DuckPresetId;

  /** Maintien court entre deux mots pour éviter un pompage désagréable (ms). */
  private readonly holdMs = 170;
  /** Constante de temps d'attaque ultra-rapide (s) quand l'utilisateur commence à parler. */
  private readonly attackTauSec = 0.032;
  /** Constante de temps de relâchement rapide (s) dès que la voix s'arrête. */
  private readonly releaseTauSec = 0.125;

  constructor(initialPreset: DuckPresetId = 'RADIO') {
    this.preset = initialPreset;
  }

  setPreset(preset: DuckPresetId): void {
    this.preset = preset;
  }

  getPreset(): DuckPresetId {
    return this.preset;
  }

  /**
   * Calcule la nouvelle cible de gain musique à partir du niveau RMS voix (0..1) et du temps courant.
   */
  step(voiceRms01: number, nowMs: number, dtSec = 0.02): VoiceDuckingStepResult {
    const safeRms = Math.max(0, Math.min(1, Number.isFinite(voiceRms01) ? voiceRms01 : 0));
    const voiceDb = safeRms > 1e-5 ? 20 * Math.log10(safeRms) : -96;
    const voiceLevel01 = Math.max(0, Math.min(1, (voiceDb + 54) / 44));

    const cfg = DUCK_PRESETS[this.preset];

    // Détection vocale avec seuil absolu (-35 dBFS) + marge adaptative (+8 dB au-dessus du bruit ambiant)
    const triggerThresholdDb = Math.max(-35, this.ambientFloorDb + 8);
    const releaseThresholdDb = triggerThresholdDb - 3;

    const aboveTrigger = voiceDb >= triggerThresholdDb;
    const aboveRelease = voiceDb >= releaseThresholdDb;

    if (aboveTrigger || (this.isSpeaking && aboveRelease)) {
      this.isSpeaking = true;
      this.lastVoiceDetectedAtMs = nowMs;
    } else {
      // Hors parole : adaptation lente du bruit de fond ambiant (jamais au-dessus de -40 dBFS)
      if (!this.isSpeaking && voiceDb > -80) {
        const targetFloor = Math.max(-64, Math.min(-40, voiceDb));
        this.ambientFloorDb = this.ambientFloorDb * 0.96 + targetFloor * 0.04;
      }
      if (this.isSpeaking && nowMs - this.lastVoiceDetectedAtMs >= this.holdMs) {
        this.isSpeaking = false;
      }
    }

    const duckActive = this.isSpeaking && this.preset !== 'OFF';
    const desiredGain = duckActive ? cfg.floorGain : 1.0;

    // Lissage exponentiel asymétrique (attaque 32ms / relâchement 125ms)
    const tau = desiredGain < this.currentGain ? this.attackTauSec : this.releaseTauSec;
    const coeff = 1 - Math.exp(-Math.max(0.004, dtSec) / tau);
    this.currentGain += (desiredGain - this.currentGain) * coeff;

    const clampedGain = Math.max(0.05, Math.min(1, this.currentGain));
    const effectiveReductionDb =
      clampedGain < 0.99 ? Math.round(20 * Math.log10(clampedGain)) : 0;

    return {
      voiceDb,
      voiceLevel01,
      isVoiceActive: duckActive,
      targetMusicGain: clampedGain,
      targetPocketEqDb: duckActive ? cfg.pocketCutDb : 0,
      effectiveReductionDb,
    };
  }
}

export interface BroadcastMixerTelemetry {
  voiceLevel01: number;
  musicLevel01: number;
  isVoiceDucking: boolean;
  musicReductionDb: number;
  isMusicPlaying: boolean;
  isMicMuted: boolean;
  micAvailable: boolean;
  musicAvailable: boolean;
  musicPositionSec: number;
  duckPreset: DuckPresetId;
  manualVoiceGainPct?: number;
  manualMusicGainPct?: number;
  /** 20 barres temps réel (0..1) combinant énergie voix + musique pour la forme d'onde React. */
  spectrumBins?: number[];
}

export interface StudioBroadcastAudioMixer {
  audioTrack: MediaStreamTrack | null;
  playMusic: () => Promise<void>;
  pauseMusic: () => void;
  toggleMusic: () => Promise<void>;
  cueToDrop: () => Promise<void>;
  setDuckPreset: (preset: DuckPresetId) => void;
  setManualMixLevels: (levels: { voiceGainPct?: number; musicGainPct?: number }) => void;
  setMicMuted: (muted: boolean) => void;
  getTelemetry: () => BroadcastMixerTelemetry;
  stop: () => void;
}

export interface CreateStudioBroadcastAudioMixerParams {
  trackId: string;
  audioUrl?: string;
  dropStartSec: number;
  dropEndSec: number;
  /** Si false, l'enregistrement démarre musique coupée (idéal pour intro parlée puis lancement du Drop). */
  startWithMusicPlaying: boolean;
  duckPreset: DuckPresetId;
  /** Niveaux initiaux pour le mode Manuel (Voix 0-150%, Musique 0-100%). */
  manualVoiceGainPct?: number;
  manualMusicGainPct?: number;
  /** Si true, le micro n'est pas activé (mode musique pure si jamais demandé). */
  disableMicrophone?: boolean;
  onTelemetry?: (telemetry: BroadcastMixerTelemetry) => void;
}

function readRmsFromAnalyser(
  analyser: AnalyserNode | null,
  buffer: Uint8Array<ArrayBuffer> | null
): number {
  if (!analyser || !buffer) return 0;
  analyser.getByteTimeDomainData(buffer);
  let sumSq = 0;
  for (let i = 0; i < buffer.length; i += 1) {
    const centered = (buffer[i] - 128) / 128;
    sumSq += centered * centered;
  }
  return Math.sqrt(sumSq / buffer.length);
}

export async function createStudioBroadcastAudioMixer(
  params: CreateStudioBroadcastAudioMixerParams
): Promise<StudioBroadcastAudioMixer> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  if (!AudioCtx) {
    const fallbackTelemetry: BroadcastMixerTelemetry = {
      voiceLevel01: 0,
      musicLevel01: 0,
      isVoiceDucking: false,
      musicReductionDb: 0,
      isMusicPlaying: false,
      isMicMuted: false,
      micAvailable: false,
      musicAvailable: false,
      musicPositionSec: params.dropStartSec,
      duckPreset: params.duckPreset,
    };
    return {
      audioTrack: null,
      playMusic: async () => {},
      pauseMusic: () => {},
      toggleMusic: async () => {},
      cueToDrop: async () => {},
      setDuckPreset: () => {},
      setManualMixLevels: () => {},
      setMicMuted: () => {},
      getTelemetry: () => fallbackTelemetry,
      stop: () => {},
    };
  }

  const ctx = new AudioCtx();
  if (ctx.state === 'suspended') {
    await ctx.resume().catch(() => {});
  }

  const streamDest = ctx.createMediaStreamDestination();

  // Bus Master + Limiteur anti-saturation Broadcast (-1.5 dBFS)
  const masterMixBus = ctx.createGain();
  masterMixBus.gain.value = 0.96;

  const masterLimiter = ctx.createDynamicsCompressor();
  masterLimiter.threshold.value = -1.5;
  masterLimiter.knee.value = 4;
  masterLimiter.ratio.value = 12;
  masterLimiter.attack.value = 0.002;
  masterLimiter.release.value = 0.08;

  masterMixBus.connect(masterLimiter);
  masterLimiter.connect(streamDest);

  // =========================================================================
  // 1. CHAÎNE VOCALE BROADCAST + BRANCHE SIDECHAIN VOIX PURE
  // =========================================================================
  let micStream: MediaStream | null = null;
  let micAvailable = false;
  let isMicMuted = false;
  let voiceSidechainAnalyser: AnalyserNode | null = null;
  let voiceSidechainBuf: Uint8Array<ArrayBuffer> | null = null;
  let voiceMakeupGainRef: GainNode | null = null;
  let voiceUserMuteGain: GainNode | null = null;
  let manualVoiceGainPct = Math.max(
    0,
    Math.min(150, Math.round(params.manualVoiceGainPct ?? 100))
  );
  let manualMusicGainPct = Math.max(
    0,
    Math.min(100, Math.round(params.manualMusicGainPct ?? 85))
  );

  if (
    !params.disableMicrophone &&
    typeof navigator !== 'undefined' &&
    navigator.mediaDevices?.getUserMedia
  ) {
    try {
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
        },
        video: false,
      });
    } catch {
      try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      } catch {
        micStream = null;
      }
    }
  }

  if (micStream && micStream.getAudioTracks().length > 0) {
    micAvailable = true;
    const micSource = ctx.createMediaStreamSource(micStream);

    // Filtre passe-haut 85 Hz (supprime les bruits sourds, souffles et manipulations)
    const voiceHighpass = ctx.createBiquadFilter();
    voiceHighpass.type = 'highpass';
    voiceHighpass.frequency.value = 85;
    voiceHighpass.Q.value = 0.7;

    // Chaleur radio légère (180 Hz +1.5 dB)
    const voiceWarmth = ctx.createBiquadFilter();
    voiceWarmth.type = 'lowshelf';
    voiceWarmth.frequency.value = 180;
    voiceWarmth.gain.value = 1.5;

    // Clarté & intelligibilité consonnes (3.2 kHz +3.5 dB)
    const voicePresence = ctx.createBiquadFilter();
    voicePresence.type = 'peaking';
    voicePresence.frequency.value = 3200;
    voicePresence.Q.value = 1.1;
    voicePresence.gain.value = 3.5;

    // Compresseur vocal Broadcast (voix constante et présente devant la musique)
    const voiceCompressor = ctx.createDynamicsCompressor();
    voiceCompressor.threshold.value = -20;
    voiceCompressor.knee.value = 12;
    voiceCompressor.ratio.value = 4.5;
    voiceCompressor.attack.value = 0.004;
    voiceCompressor.release.value = 0.14;

    const voiceMakeupGain = ctx.createGain();
    voiceMakeupGain.gain.value = 1.32 * (manualVoiceGainPct / 100);
    voiceMakeupGainRef = voiceMakeupGain;

    voiceUserMuteGain = ctx.createGain();
    voiceUserMuteGain.gain.value = 1.0;

    // Chaîne audio voix -> uniquement vers le master enregistré (JAMAIS vers ctx.destination -> 0 larsen)
    micSource.connect(voiceHighpass);
    voiceHighpass.connect(voiceWarmth);
    voiceWarmth.connect(voicePresence);
    voicePresence.connect(voiceCompressor);
    voiceCompressor.connect(voiceMakeupGain);
    voiceMakeupGain.connect(voiceUserMuteGain);
    voiceUserMuteGain.connect(masterMixBus);

    // Branche Sidechain dédiée aux formants vocaux humains (300 Hz – 3,4 kHz)
    const speechBandpass = ctx.createBiquadFilter();
    speechBandpass.type = 'bandpass';
    speechBandpass.frequency.value = 1200;
    speechBandpass.Q.value = 0.75;

    voiceSidechainAnalyser = ctx.createAnalyser();
    voiceSidechainAnalyser.fftSize = 512;
    voiceSidechainAnalyser.smoothingTimeConstant = 0.35;
    voiceSidechainBuf = new Uint8Array(new ArrayBuffer(voiceSidechainAnalyser.fftSize));

    voiceHighpass.connect(speechBandpass);
    speechBandpass.connect(voiceSidechainAnalyser);
  }

  // =========================================================================
  // 2. PLATINE MUSIQUE LIVE (PLAY / CUT / RE-CUE DROP + AUTO-DUCK RADIO)
  // =========================================================================
  let htmlAudio: HTMLAudioElement | null = null;
  let musicAvailable = false;
  let isMusicPlaying = false;
  let hasStartedMusicOnce = false;

  // Creusement spectral 2.8 kHz activé dynamiquement uniquement quand la voix parle
  const musicPocketEq = ctx.createBiquadFilter();
  musicPocketEq.type = 'peaking';
  musicPocketEq.frequency.value = 2800;
  musicPocketEq.Q.value = 1.0;
  musicPocketEq.gain.value = 0;

  // Porte Play / Couper instantanée sans clic audio (fade 18 ms)
  const musicUserGateGain = ctx.createGain();
  musicUserGateGain.gain.value = params.startWithMusicPlaying
    ? 0.9 * (manualMusicGainPct / 100)
    : 0.0;

  // Gain piloté dynamiquement par l'enveloppe sidechain radio (Auto-Duck)
  const musicDuckGain = ctx.createGain();
  musicDuckGain.gain.value = 1.0;

  // Analyseur VU-mètre musique (après ducking pour reflet visuel exact)
  const musicAnalyser = ctx.createAnalyser();
  musicAnalyser.fftSize = 256;
  musicAnalyser.smoothingTimeConstant = 0.65;
  const musicBuf = new Uint8Array(new ArrayBuffer(musicAnalyser.fftSize));

  // Retour monitoring local pour que l'utilisateur entende le Drop pendant son React
  const localMonitorGain = ctx.createGain();
  localMonitorGain.gain.value = 0.72;

  musicPocketEq.connect(musicUserGateGain);
  musicUserGateGain.connect(musicDuckGain);
  musicDuckGain.connect(musicAnalyser);
  musicDuckGain.connect(masterMixBus);
  musicDuckGain.connect(localMonitorGain);
  localMonitorGain.connect(ctx.destination);

  let resolvedUrl = params.audioUrl || '';
  try {
    const persistedBlobUrl = await getPersistentAudioBlobUrl(params.trackId);
    if (persistedBlobUrl) resolvedUrl = persistedBlobUrl;
  } catch {
    // Repli URL réseau
  }

  const safeDropStart = Math.max(0, params.dropStartSec);
  const safeDropEnd = Math.max(safeDropStart + 5, params.dropEndSec);

  if (resolvedUrl) {
    try {
      const audioEl = new Audio();
      if (/^https?:\/\//i.test(resolvedUrl)) {
        audioEl.crossOrigin = 'anonymous';
      }
      audioEl.preload = 'auto';
      audioEl.src = resolvedUrl;

      await new Promise<void>((resolve) => {
        if (audioEl.readyState >= 1) {
          resolve();
          return;
        }
        const timer = window.setTimeout(() => resolve(), 1400);
        audioEl.addEventListener(
          'loadedmetadata',
          () => {
            window.clearTimeout(timer);
            resolve();
          },
          { once: true }
        );
        audioEl.addEventListener(
          'error',
          () => {
            window.clearTimeout(timer);
            resolve();
          },
          { once: true }
        );
      });

      try {
        audioEl.currentTime = safeDropStart;
      } catch {
        // Repli si seek pré-lecture indisponible
      }

      const mediaSource = ctx.createMediaElementSource(audioEl);
      mediaSource.connect(musicPocketEq);

      audioEl.ontimeupdate = () => {
        if (!isMusicPlaying) return;
        if (audioEl.currentTime >= safeDropEnd || audioEl.currentTime < safeDropStart - 0.5) {
          audioEl.currentTime = safeDropStart;
        }
      };

      htmlAudio = audioEl;
      musicAvailable = true;
    } catch {
      htmlAudio = null;
      musicAvailable = false;
    }
  }

  const playMusic = async (): Promise<void> => {
    if (!htmlAudio) return;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    if (!hasStartedMusicOnce) {
      try {
        htmlAudio.currentTime = safeDropStart;
      } catch {
        // Ignore
      }
      hasStartedMusicOnce = true;
    }
    try {
      await htmlAudio.play();
      isMusicPlaying = true;
      const t = ctx.currentTime;
      musicUserGateGain.gain.cancelScheduledValues(t);
      musicUserGateGain.gain.setTargetAtTime(0.9 * (manualMusicGainPct / 100), t, 0.018);
    } catch {
      isMusicPlaying = false;
    }
  };

  const pauseMusic = (): void => {
    isMusicPlaying = false;
    const t = ctx.currentTime;
    musicUserGateGain.gain.cancelScheduledValues(t);
    musicUserGateGain.gain.setTargetAtTime(0.0, t, 0.015);
    if (htmlAudio) {
      window.setTimeout(() => {
        if (!isMusicPlaying && htmlAudio) {
          try {
            htmlAudio.pause();
          } catch {
            // Ignore
          }
        }
      }, 45);
    }
  };

  const toggleMusic = async (): Promise<void> => {
    if (isMusicPlaying) {
      pauseMusic();
    } else {
      await playMusic();
    }
  };

  const cueToDrop = async (): Promise<void> => {
    if (!htmlAudio) return;
    try {
      htmlAudio.currentTime = safeDropStart;
      hasStartedMusicOnce = true;
    } catch {
      // Ignore
    }
    await playMusic();
  };

  // =========================================================================
  // 3. BOUCLE DSP SIDECHAIN TEMPS RÉEL (50 Hz — 20 ms)
  // =========================================================================
  const envelope = new VoiceDuckingEnvelopeEngine(params.duckPreset);
  let lastStepMs = performance.now();
  let stopped = false;

  let latestTelemetry: BroadcastMixerTelemetry = {
    voiceLevel01: 0,
    musicLevel01: 0,
    isVoiceDucking: false,
    musicReductionDb: 0,
    isMusicPlaying: false,
    isMicMuted: false,
    micAvailable,
    musicAvailable,
    musicPositionSec: safeDropStart,
    duckPreset: params.duckPreset,
    manualVoiceGainPct,
    manualMusicGainPct,
    spectrumBins: Array.from({ length: 20 }, () => 0.12),
  };

  let telemetryTick = 0;
  const dspIntervalId = window.setInterval(() => {
    if (stopped) return;
    const nowMs = performance.now();
    const dtSec = Math.max(0.008, Math.min(0.1, (nowMs - lastStepMs) / 1000));
    lastStepMs = nowMs;

    const voiceRms =
      micAvailable && !isMicMuted
        ? readRmsFromAnalyser(voiceSidechainAnalyser, voiceSidechainBuf)
        : 0;
    const musicRms = isMusicPlaying ? readRmsFromAnalyser(musicAnalyser, musicBuf) : 0;

    const duckRes = envelope.step(voiceRms, nowMs, dtSec);

    const t = ctx.currentTime;
    // Application ultra-fluide sur les nœuds Web Audio (zéro clic, attaque/retour radio)
    musicDuckGain.gain.setTargetAtTime(
      duckRes.targetMusicGain,
      t,
      duckRes.isVoiceActive ? 0.025 : 0.09
    );
    musicPocketEq.gain.setTargetAtTime(
      duckRes.targetPocketEqDb,
      t,
      duckRes.isVoiceActive ? 0.03 : 0.1
    );

    const musicNorm = Math.min(1, musicRms * 3.4);
    const phase = nowMs * 0.009;
    const spectrumBins: number[] = [];
    for (let i = 0; i < 20; i += 1) {
      const centerWeight = 1 - Math.abs(i - 9.5) / 11;
      const harmonic = 0.55 + 0.45 * Math.sin(phase + i * 0.72);
      const voicePart = duckRes.voiceLevel01 * (i < 13 ? 1 : 0.45);
      const musicPart = (isMusicPlaying ? musicNorm : 0) * (i >= 7 ? 1 : 0.5);
      const energy = Math.max(voicePart, musicPart) * centerWeight * harmonic;
      spectrumBins.push(Math.max(0.08, Math.min(1, Number(energy.toFixed(3)))));
    }

    latestTelemetry = {
      voiceLevel01: duckRes.voiceLevel01,
      musicLevel01: musicNorm,
      isVoiceDucking: duckRes.isVoiceActive && isMusicPlaying,
      musicReductionDb: isMusicPlaying ? duckRes.effectiveReductionDb : 0,
      isMusicPlaying,
      isMicMuted,
      micAvailable,
      musicAvailable,
      musicPositionSec: htmlAudio ? htmlAudio.currentTime : safeDropStart,
      duckPreset: envelope.getPreset(),
      manualVoiceGainPct,
      manualMusicGainPct,
      spectrumBins,
    };

    telemetryTick += 1;
    // Émission vers React à ~16 Hz (fluide sans surcharger les rendus)
    if (telemetryTick % 3 === 0) {
      params.onTelemetry?.(latestTelemetry);
    }
  }, 20);

  // Démarrage initial si l'utilisateur a choisi « Démarrer avec le Drop »
  if (params.startWithMusicPlaying && musicAvailable) {
    await playMusic();
  }

  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    window.clearInterval(dspIntervalId);
    isMusicPlaying = false;
    if (htmlAudio) {
      try {
        htmlAudio.pause();
        htmlAudio.src = '';
      } catch {
        // Ignore
      }
      htmlAudio = null;
    }
    if (micStream) {
      micStream.getTracks().forEach((tr) => tr.stop());
      micStream = null;
    }
    try {
      void ctx.close();
    } catch {
      // Ignore
    }
  };

  const outTracks = streamDest.stream.getAudioTracks();
  return {
    audioTrack: outTracks.length > 0 ? outTracks[0] : null,
    playMusic,
    pauseMusic,
    toggleMusic,
    cueToDrop,
    setDuckPreset: (preset) => {
      envelope.setPreset(preset);
    },
    setManualMixLevels: ({ voiceGainPct, musicGainPct }) => {
      const t = ctx.currentTime;
      if (typeof voiceGainPct === 'number' && Number.isFinite(voiceGainPct)) {
        manualVoiceGainPct = Math.max(0, Math.min(150, Math.round(voiceGainPct)));
        if (voiceMakeupGainRef) {
          voiceMakeupGainRef.gain.setTargetAtTime(1.32 * (manualVoiceGainPct / 100), t, 0.02);
        }
      }
      if (typeof musicGainPct === 'number' && Number.isFinite(musicGainPct)) {
        manualMusicGainPct = Math.max(0, Math.min(100, Math.round(musicGainPct)));
        if (isMusicPlaying) {
          musicUserGateGain.gain.setTargetAtTime(0.9 * (manualMusicGainPct / 100), t, 0.02);
        }
      }
    },
    setMicMuted: (muted) => {
      isMicMuted = muted;
      if (voiceUserMuteGain) {
        voiceUserMuteGain.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.015);
      }
    },
    getTelemetry: () => latestTelemetry,
    stop,
  };
}
