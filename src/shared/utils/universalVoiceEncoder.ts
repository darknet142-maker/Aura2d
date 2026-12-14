/**
 * Encodeur audio universel pour les notes vocales DROP :
 * - Chrome/Android/Desktop enregistrent souvent en audio/webm (Opus) que Safari iOS
 *   refuse de décoder (`MEDIA_ERR_SRC_NOT_SUPPORTED`).
 * - Safari iOS enregistre en audio/mp4 (AAC) qui se lit nativement PARTOUT (iOS, Android, Chrome, Firefox, Edge).
 * - Cet utilitaire conserve audio/mp4 & audio/mpeg tels quels et convertit automatiquement
 *   audio/webm ou audio/ogg en WAV PCM 16 kHz Mono (100 % natif sur tous les appareils du marché).
 */

const TARGET_SAMPLE_RATE = 16_000;

function writeAscii(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i += 1) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

export function encodeMonoFloat32ToWavBuffer(
  samples: Float32Array,
  sampleRate = TARGET_SAMPLE_RATE
): ArrayBuffer {
  const numSamples = samples.length;
  const dataByteLength = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // 16-bit
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return buffer;
}

function downsampleToMono(audioBuffer: AudioBuffer, targetRate: number): Float32Array {
  const channelCount = Math.max(1, audioBuffer.numberOfChannels);
  const srcRate = audioBuffer.sampleRate || 48_000;
  const srcLength = audioBuffer.length;

  // Mixage mono
  const mono = new Float32Array(srcLength);
  for (let ch = 0; ch < channelCount; ch += 1) {
    const chData = audioBuffer.getChannelData(ch);
    for (let i = 0; i < srcLength; i += 1) {
      mono[i] += chData[i] / channelCount;
    }
  }

  if (srcRate <= targetRate) {
    return mono;
  }

  const ratio = srcRate / targetRate;
  const outLength = Math.max(1, Math.floor(srcLength / ratio));
  const out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(srcLength, Math.floor((i + 1) * ratio));
    let sum = 0;
    const count = Math.max(1, end - start);
    for (let j = start; j < end; j += 1) {
      sum += mono[j];
    }
    out[i] = sum / count;
  }
  return out;
}

export async function encodeBlobToUniversalVoiceAudio(blob: Blob): Promise<{
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'wav' | 'mp3' | 'webm';
}> {
  const rawType = (blob.type || '').toLowerCase();

  // Déjà universel (Safari/Chrome/Firefox/Android/iOS)
  if (rawType.startsWith('audio/mp4') || rawType.startsWith('audio/x-m4a')) {
    return { blob, mimeType: 'audio/mp4', extension: 'mp4' };
  }
  if (rawType.startsWith('audio/mpeg') || rawType.startsWith('audio/mp3')) {
    return { blob, mimeType: 'audio/mpeg', extension: 'mp3' };
  }
  if (rawType.startsWith('audio/wav') || rawType.startsWith('audio/x-wav')) {
    return { blob, mimeType: 'audio/wav', extension: 'wav' };
  }

  // WebM / Ogg (Chrome/Android/Firefox) -> transcodage immédiat en WAV 16 kHz Mono universel (iOS Safari compatible 100 %)
  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;

  if (AudioCtx) {
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioCtx();
      const rawBuf = await blob.arrayBuffer();
      const decoded = await ctx.decodeAudioData(rawBuf.slice(0));
      const monoSamples = downsampleToMono(decoded, TARGET_SAMPLE_RATE);
      const wavBuf = encodeMonoFloat32ToWavBuffer(monoSamples, TARGET_SAMPLE_RATE);
      const wavBlob = new Blob([wavBuf], { type: 'audio/wav' });
      return { blob: wavBlob, mimeType: 'audio/wav', extension: 'wav' };
    } catch {
      // Fallback sécurisé si decodeAudioData échoue
    } finally {
      if (ctx) {
        void ctx.close().catch(() => {});
      }
    }
  }

  return { blob, mimeType: rawType || 'audio/webm', extension: 'webm' };
}
