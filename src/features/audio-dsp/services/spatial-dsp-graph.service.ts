import type { SpatialAudioConfig } from '../types/audio-dsp.types';

export interface SpatialDspNodes {
  input: GainNode;
  output: GainNode;
  dryGain: GainNode;
  wetGain: GainNode;
  subLowpass1: BiquadFilterNode;
  subLowpass2: BiquadFilterNode;
  subMonoGainL: GainNode;
  subMonoGainR: GainNode;
  highpass1: BiquadFilterNode;
  highpass2: BiquadFilterNode;
  llGain: GainNode;
  rlGain: GainNode;
  lrGain: GainNode;
  rrGain: GainNode;
  haasGainL: GainNode;
  haasGainR: GainNode;
  roomWetGain: GainNode;
}

/**
 * Étage Web Audio Studio Pro corrigé :
 * - Vrai bypass sec bit-transparent (`dryGain`/`wetGain` sans aucun filtrage quand bypass ou spatial OFF).
 * - Crossover Linkwitz-Riley 4e ordre (LR4 = 2x Butterworth 2e ordre Q=0.7071 en cascade à 180 Hz) :
 *   sommation parfaitement plate à 0 dB (ÉLIMINE l'encoche d'annulation de phase à 180 Hz !).
 * - Vraie ancre Sub-Grave 100 % Mono < 180 Hz : somme réelle (L + R) * 0.5 envoyée sur L et R.
 * - Matrice Mid/Side > 180 Hz (0 % Mono -> 100 % Stéréo -> 180 % Large).
 */
export function createSpatialDspGraph(
  ctx: AudioContext,
  initial: SpatialAudioConfig
): SpatialDspNodes {
  const input = ctx.createGain();
  const output = ctx.createGain();

  // 0. Chemin Bypass Sec 100 % bit-transparent
  const dryGain = ctx.createGain();
  const wetGain = ctx.createGain();
  input.connect(dryGain);
  dryGain.connect(output);

  // 1. Ancre Sub-Basse (< 180 Hz) Linkwitz-Riley 4e ordre + VRAIE sommation Mono (L+R)*0.5
  const subLowpass1 = ctx.createBiquadFilter();
  subLowpass1.type = 'lowpass';
  subLowpass1.frequency.value = 180;
  subLowpass1.Q.value = Math.SQRT1_2;

  const subLowpass2 = ctx.createBiquadFilter();
  subLowpass2.type = 'lowpass';
  subLowpass2.frequency.value = 180;
  subLowpass2.Q.value = Math.SQRT1_2;

  const subSplitter = ctx.createChannelSplitter(2);
  const subMonoSum = ctx.createGain();
  subMonoSum.gain.value = 0.5;
  const subMonoGainL = ctx.createGain();
  const subMonoGainR = ctx.createGain();
  const subMerger = ctx.createChannelMerger(2);

  input.connect(subLowpass1);
  subLowpass1.connect(subLowpass2);
  subLowpass2.connect(subSplitter);
  subSplitter.connect(subMonoSum, 0);
  subSplitter.connect(subMonoSum, 1);
  subMonoSum.connect(subMonoGainL);
  subMonoSum.connect(subMonoGainR);
  subMonoGainL.connect(subMerger, 0, 0);
  subMonoGainR.connect(subMerger, 0, 1);
  subMerger.connect(wetGain);

  // 2. Bande Stéréo Spatialisée (> 180 Hz) Linkwitz-Riley 4e ordre (en phase avec LR4 LP !)
  const highpass1 = ctx.createBiquadFilter();
  highpass1.type = 'highpass';
  highpass1.frequency.value = 180;
  highpass1.Q.value = Math.SQRT1_2;

  const highpass2 = ctx.createBiquadFilter();
  highpass2.type = 'highpass';
  highpass2.frequency.value = 180;
  highpass2.Q.value = Math.SQRT1_2;

  input.connect(highpass1);
  highpass1.connect(highpass2);

  const splitter = ctx.createChannelSplitter(2);
  const merger = ctx.createChannelMerger(2);
  highpass2.connect(splitter);

  const llGain = ctx.createGain();
  const rlGain = ctx.createGain();
  const lrGain = ctx.createGain();
  const rrGain = ctx.createGain();

  splitter.connect(llGain, 0);
  splitter.connect(rlGain, 1);
  splitter.connect(lrGain, 0);
  splitter.connect(rrGain, 1);

  llGain.connect(merger, 0, 0);
  rlGain.connect(merger, 0, 0);
  lrGain.connect(merger, 0, 1);
  rrGain.connect(merger, 0, 1);

  // 3. Micro-décorrélation douce (> 360 Hz) uniquement si élargissement > 100 %
  const haasHp = ctx.createBiquadFilter();
  haasHp.type = 'highpass';
  haasHp.frequency.value = 360;
  highpass2.connect(haasHp);

  const delayL = ctx.createDelay(0.05);
  delayL.delayTime.value = 0.0065;
  const delayR = ctx.createDelay(0.05);
  delayR.delayTime.value = 0.0105;
  const haasGainL = ctx.createGain();
  const haasGainR = ctx.createGain();

  haasHp.connect(delayL);
  haasHp.connect(delayR);
  delayL.connect(haasGainL);
  delayR.connect(haasGainR);
  haasGainL.connect(merger, 0, 0);
  haasGainR.connect(merger, 0, 1);

  merger.connect(wetGain);

  // 4. Réflexions Précoces amorties (3.2 kHz)
  const roomLp = ctx.createBiquadFilter();
  roomLp.type = 'lowpass';
  roomLp.frequency.value = 3200;
  highpass2.connect(roomLp);

  const erDelayA = ctx.createDelay(0.1);
  erDelayA.delayTime.value = 0.022;
  const erDelayB = ctx.createDelay(0.1);
  erDelayB.delayTime.value = 0.035;
  const roomMerger = ctx.createChannelMerger(2);
  const roomWetGain = ctx.createGain();

  roomLp.connect(erDelayA);
  roomLp.connect(erDelayB);
  erDelayA.connect(roomMerger, 0, 1);
  erDelayB.connect(roomMerger, 0, 0);
  roomMerger.connect(roomWetGain);
  roomWetGain.connect(wetGain);

  wetGain.connect(output);

  const nodes: SpatialDspNodes = {
    input,
    output,
    dryGain,
    wetGain,
    subLowpass1,
    subLowpass2,
    subMonoGainL,
    subMonoGainR,
    highpass1,
    highpass2,
    llGain,
    rlGain,
    lrGain,
    rrGain,
    haasGainL,
    haasGainR,
    roomWetGain,
  };
  applySpatialDspParams(ctx, nodes, initial, false);
  return nodes;
}

export function applySpatialDspParams(
  ctx: AudioContext,
  nodes: SpatialDspNodes,
  config: SpatialAudioConfig,
  bypassed: boolean
): void {
  const now = ctx.currentTime;
  const active = config.enabled && !bypassed;

  // Crossfade sec/traité sans clic (15 ms) -> 100 % transparent quand OFF/Bypass
  nodes.dryGain.gain.setTargetAtTime(active ? 0 : 1, now, 0.015);
  nodes.wetGain.gain.setTargetAtTime(active ? 1 : 0, now, 0.015);

  const w = active ? Math.max(0, Math.min(1.8, config.stereoWidthPct / 100)) : 1.0;
  const sameCh = 0.5 * (1 + w);
  const crossCh = 0.5 * (1 - w);
  const haasAmt = active && w > 1.05 ? (w - 1.0) * 0.14 : 0;
  const roomAmt = active
    ? (Math.max(0, Math.min(100, config.roomAmbiencePct)) / 100) * 0.22
    : 0;

  nodes.llGain.gain.setTargetAtTime(sameCh, now, 0.018);
  nodes.rrGain.gain.setTargetAtTime(sameCh, now, 0.018);
  nodes.rlGain.gain.setTargetAtTime(crossCh, now, 0.018);
  nodes.lrGain.gain.setTargetAtTime(crossCh, now, 0.018);
  nodes.haasGainL.gain.setTargetAtTime(haasAmt, now, 0.02);
  nodes.haasGainR.gain.setTargetAtTime(haasAmt * 0.85, now, 0.02);
  nodes.roomWetGain.gain.setTargetAtTime(roomAmt, now, 0.025);
}
