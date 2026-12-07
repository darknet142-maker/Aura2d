import { describe, expect, it } from 'vitest';
import {
  formatLyricsToRawText,
  parseRawLyricsInput,
} from '../src/features/backoffice/services/lyrics-parser.service';
import { detectMusicalKeyAndCamelot } from '../src/features/music-intelligence/services/key-detection.service';
import { extractRepresentativeMonoSegments } from '../src/features/music-intelligence/utils/audio-validation';

function synthesizeChordPcm(freqs: number[], sampleRate: number, durationSec: number): Float32Array {
  const len = Math.floor(sampleRate * durationSec);
  const pcm = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    let v = 0;
    for (const f of freqs) {
      v += Math.sin(2 * Math.PI * f * t);
    }
    pcm[i] = v / freqs.length;
  }
  return pcm;
}

describe('S04.11 & S05.1–S05.2: LRC Parser, Key Detection & Anti-Aliasing DSP', () => {
  it('preserves milliseconds, handles metadata headers without wiping timestamps, and expands multi-timestamps', () => {
    const raw = [
      '[ti:Akaleze]',
      '[ar:ChansA]',
      '[offset:500]',
      '[00:10.25] Premier vers',
      '[00:20.50][01:05.75] Refrain iconique',
      'Section libre sans timestamp',
    ].join('\n');

    const parsed = parseRawLyricsInput(raw, 180);
    expect(parsed).toHaveLength(3);
    expect(parsed[0]).toEqual({ time: 10.75, text: 'Premier vers' });
    expect(parsed[1]).toEqual({ time: 21, text: 'Refrain iconique' });
    expect(parsed[2]).toEqual({ time: 66.25, text: 'Refrain iconique' });

    const formatted = formatLyricsToRawText([{ time: 65.42, text: 'Test' }]);
    expect(formatted).toBe('[01:05.42] Test');
  });

  it('detects C Major and A Minor accurately without octave shift or Minor bias', () => {
    const sr = 11025;
    // C Major triad + scale reinforcement (C4, E4, G4, C5, D4, F4, A4, B4)
    const cMaj = synthesizeChordPcm([261.63, 329.63, 392.0, 523.25, 293.66, 349.23, 440.0, 493.88], sr, 3);
    const resMaj = detectMusicalKeyAndCamelot(cMaj, sr);
    expect(resMaj.detectedKey).toBe('C major');
    expect(resMaj.camelotKey).toBe('8B');

    // A Minor triad + reinforcement (A3, C4, E4, A4, B3, D4, F4, G4)
    const aMin = synthesizeChordPcm([220.0, 261.63, 329.63, 440.0, 220.0, 329.63], sr, 3);
    const resMin = detectMusicalKeyAndCamelot(aMin, sr);
    expect(resMin.detectedKey).toBe('A minor');
    expect(resMin.camelotKey).toBe('8A');
  });

  it('attenuates above-Nyquist 15 kHz tone before downsampling 44.1 kHz -> 11.025 kHz (anti-aliasing)', () => {
    const srcRate = 44100;
    const len = srcRate * 12;
    const highFreqTone = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      highFreqTone[i] = Math.sin((2 * Math.PI * 15000 * i) / srcRate);
    }

    const fakeBuffer = {
      sampleRate: srcRate,
      numberOfChannels: 1,
      duration: 12,
      length: len,
      getChannelData: () => highFreqTone,
    } as unknown as AudioBuffer;

    const { segments } = extractRepresentativeMonoSegments(fakeBuffer, 11025, 4);
    const seg = segments[0];
    let sumSq = 0;
    for (let i = 64; i < seg.length; i++) sumSq += seg[i] * seg[i];
    const rms = Math.sqrt(sumSq / (seg.length - 64));
    // Sans filtre anti-repliement, rms vaudrait ~0.707 ; avec Butterworth 2e ordre < 5 kHz, fortement atténué (< 0.15)
    expect(rms).toBeLessThan(0.15);
  });
});
