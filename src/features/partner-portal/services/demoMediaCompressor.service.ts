/**
 * Moteur de Compression & Découpage Haute Efficacité pour Démos Professionnelles DROP (30s MAX) :
 * - Audio : découpe exacte <= 30s (avec fondu de sortie 200ms) + encodage WebCodecs Ogg Opus 96 kbps
 *   (~360 Ko pour 30s : transparence musicale quasi-studio, -90 % à -97 % vs WAV/MP3) + 36 pics waveform.
 * - Image : conversion adaptative WebP HD (max 1280px, Q=84 %, cible <= 200 Ko) via `optimizeImageAuto`.
 * - Vidéo : découpe exacte <= 30s + redimensionnement max 720p (1280x720) + ré-encodage VP9/VP8/MP4
 *   ~900 kbps vidéo + 96 kbps audio (~2,5 à 3,4 Mo pour 30s) + vignette poster WebP instantanée (<= 45 Ko).
 */
import { encodeBufferToOpusOggAtBitrate } from '../../../services/cloud/audioMultiBitrateTranscoder.service';
import { optimizeImageAuto } from '../../../services/imageOptimizer';

export const PRO_DEMO_MAX_DURATION_SECONDS = 30;
export const PRO_DEMO_MAX_VIDEO_WIDTH = 1280;
export const PRO_DEMO_MAX_VIDEO_HEIGHT = 720;

export type ProDemoMediaKind = 'AUDIO' | 'VIDEO' | 'IMAGE';

export interface CompressedProDemoResult {
  mediaKind: ProDemoMediaKind;
  file: File;
  posterFile?: File | null;
  posterDataUrl?: string | null;
  durationSeconds: number;
  originalSizeBytes: number;
  compressedSizeBytes: number;
  savedPercent: number;
  compressionCodec: string;
  waveformPeaks: number[];
}

export interface MediaProbeInfo {
  mediaKind: ProDemoMediaKind;
  durationSeconds: number;
  width?: number;
  height?: number;
}

export function detectDemoMediaKind(file: File): ProDemoMediaKind | null {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  if (mime.startsWith('audio/') || /\.(mp3|wav|flac|ogg|opus|m4a|aac)$/.test(name)) {
    return 'AUDIO';
  }
  if (mime.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/.test(name)) {
    return 'VIDEO';
  }
  if (mime.startsWith('image/') || /\.(jpg|jpeg|png|webp|avif)$/.test(name)) {
    return 'IMAGE';
  }
  return null;
}

export function extractWaveformPeaksFromBuffer(buffer: AudioBuffer, bars = 36): number[] {
  const ch0 = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(ch0.length / bars));
  const raw: number[] = [];
  let maxVal = 0.001;
  for (let i = 0; i < bars; i++) {
    const start = i * blockSize;
    const end = Math.min(ch0.length, start + blockSize);
    let peak = 0;
    const step = Math.max(1, Math.floor((end - start) / 128));
    for (let j = start; j < end; j += step) {
      const v = Math.abs(ch0[j]);
      if (v > peak) peak = v;
    }
    raw.push(peak);
    if (peak > maxVal) maxVal = peak;
  }
  return raw.map((v) => Number(Math.max(0.12, Math.min(1, v / maxVal)).toFixed(3)));
}

export async function probeDemoMediaFile(file: File): Promise<MediaProbeInfo> {
  const kind = detectDemoMediaKind(file);
  if (!kind) {
    throw new Error('Format non supporté. Utilisez un fichier Audio, Vidéo (MP4/WebM) ou Image.');
  }
  if (kind === 'IMAGE') {
    return { mediaKind: 'IMAGE', durationSeconds: 0 };
  }

  return new Promise<MediaProbeInfo>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement(kind === 'VIDEO' ? 'video' : 'audio');
    el.preload = 'metadata';
    el.muted = true;
    const cleanup = () => {
      el.onloadedmetadata = null;
      el.onerror = null;
      URL.revokeObjectURL(url);
    };
    el.onloadedmetadata = () => {
      const dur = Number.isFinite(el.duration) ? Math.max(0, el.duration) : 0;
      const width = kind === 'VIDEO' ? (el as HTMLVideoElement).videoWidth : undefined;
      const height = kind === 'VIDEO' ? (el as HTMLVideoElement).videoHeight : undefined;
      cleanup();
      resolve({
        mediaKind: kind,
        durationSeconds: Math.round(dur),
        width,
        height,
      });
    };
    el.onerror = () => {
      cleanup();
      reject(new Error('Impossible de lire les métadonnées de ce fichier média.'));
    };
    el.src = url;
  });
}

function computeSavedPercent(originalSize: number, compressedSize: number): number {
  if (originalSize <= 0) return 0;
  return Math.max(0, Math.min(99, Math.round(((originalSize - compressedSize) / originalSize) * 100)));
}

function clampDemoWindow(totalSeconds: number, requestedStartSeconds: number): {
  startSec: number;
  clipDurationSec: number;
} {
  const safeTotal = Math.max(0.5, totalSeconds);
  const clipDurationSec = Math.min(PRO_DEMO_MAX_DURATION_SECONDS, safeTotal);
  const maxStart = Math.max(0, safeTotal - clipDurationSec);
  const startSec = Math.max(0, Math.min(maxStart, requestedStartSeconds));
  return { startSec, clipDurationSec };
}

/**
 * Compresse un extrait audio en 30 secondes max au format Ogg Opus 96 kbps (48 kHz stéréo).
 */
export async function compressAudioDemoTo30s(
  file: File,
  startSeconds = 0,
  onProgress?: (pct: number) => void
): Promise<CompressedProDemoResult> {
  onProgress?.(10);
  const arrayBuf = await file.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Votre navigateur ne supporte pas le traitement audio Web Audio.');
  }

  const ctx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
  } finally {
    await ctx.close().catch(() => {});
  }

  onProgress?.(35);
  const { startSec, clipDurationSec } = clampDemoWindow(decoded.duration, startSeconds);
  const targetSampleRate = 48_000;
  const targetChannels = Math.min(2, Math.max(1, decoded.numberOfChannels));
  const targetFrames = Math.max(1, Math.ceil(clipDurationSec * targetSampleRate));

  const offline = new OfflineAudioContext(targetChannels, targetFrames, targetSampleRate);
  const src = offline.createBufferSource();
  src.buffer = decoded;

  // Fondu propre de 200ms en fin d'extrait pour éviter tout clic acoustique
  const gain = offline.createGain();
  const fadeStart = Math.max(0, clipDurationSec - 0.22);
  gain.gain.setValueAtTime(1, 0);
  gain.gain.setValueAtTime(1, fadeStart);
  gain.gain.linearRampToValueAtTime(0.001, clipDurationSec);

  src.connect(gain);
  gain.connect(offline.destination);
  src.start(0, startSec, clipDurationSec);

  const sliced48k = await offline.startRendering();
  const waveformPeaks = extractWaveformPeaksFromBuffer(sliced48k, 36);
  onProgress?.(65);

  const safeBase = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'demo';
  const opusFile = await encodeBufferToOpusOggAtBitrate(sliced48k, 96, `${safeBase}_demo30s.ogg`);
  onProgress?.(95);

  if (opusFile) {
    return {
      mediaKind: 'AUDIO',
      file: opusFile,
      durationSeconds: Math.min(PRO_DEMO_MAX_DURATION_SECONDS, Math.max(1, Math.round(clipDurationSec))),
      originalSizeBytes: file.size,
      compressedSizeBytes: opusFile.size,
      savedPercent: computeSavedPercent(file.size, opusFile.size),
      compressionCodec: 'OPUS_96K',
      waveformPeaks,
    };
  }

  // Fallback si WebCodecs indisponible (ex. ancien Safari) : accepte l'original si déjà <= 30s et léger
  if (decoded.duration <= PRO_DEMO_MAX_DURATION_SECONDS + 0.5 && file.size <= 3_500_000) {
    return {
      mediaKind: 'AUDIO',
      file,
      durationSeconds: Math.min(PRO_DEMO_MAX_DURATION_SECONDS, Math.max(1, Math.round(decoded.duration))),
      originalSizeBytes: file.size,
      compressedSizeBytes: file.size,
      savedPercent: 0,
      compressionCodec: 'ORIGINAL_AUDIO',
      waveformPeaks,
    };
  }

  throw new Error(
    'Votre navigateur ne prend pas en charge l’encodage Opus WebCodecs. Importez un extrait déjà inférieur à 30 secondes (<= 3,5 Mo) ou utilisez Chrome / Edge / Safari récent.'
  );
}

/**
 * Compresse un visuel portfolio (photographe, cover, coloriste avant/après) en WebP HD léger.
 */
export async function compressImageDemo(
  file: File,
  onProgress?: (pct: number) => void
): Promise<CompressedProDemoResult> {
  onProgress?.(25);
  const opt = await optimizeImageAuto(file, {
    maxWidth: 1280,
    maxHeight: 1280,
    quality: 0.84,
    targetMaxKBytes: 220,
    preferredFormat: 'image/webp',
  });
  onProgress?.(100);
  return {
    mediaKind: 'IMAGE',
    file: opt.file,
    posterDataUrl: opt.dataUrl,
    durationSeconds: 0,
    originalSizeBytes: opt.originalSize,
    compressedSizeBytes: opt.compressedSize,
    savedPercent: opt.savedPercent,
    compressionCodec: opt.format === 'image/webp' ? 'WEBP_HD' : 'JPEG_HD',
    waveformPeaks: [],
  };
}

function pickBestVideoRecorderMime(): { mimeType: string; ext: string; codecLabel: string } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm', codecLabel: 'VP9_720P_OPUS' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm', codecLabel: 'VP8_720P_OPUS' },
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4', codecLabel: 'H264_720P_AAC' },
    { mimeType: 'video/webm', ext: 'webm', codecLabel: 'WEBM_720P' },
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
    } catch {
      // Ignore
    }
  }
  return null;
}

async function captureVideoPosterWebp(
  video: HTMLVideoElement,
  targetWidth: number,
  targetHeight: number
): Promise<string | null> {
  try {
    const posterCanvas = document.createElement('canvas');
    const scale = Math.min(1, 640 / Math.max(1, targetWidth));
    posterCanvas.width = Math.max(160, Math.round(targetWidth * scale));
    posterCanvas.height = Math.max(90, Math.round(targetHeight * scale));
    const pCtx = posterCanvas.getContext('2d');
    if (!pCtx) return null;
    pCtx.drawImage(video, 0, 0, posterCanvas.width, posterCanvas.height);
    const webp = posterCanvas.toDataURL('image/webp', 0.78);
    if (webp.startsWith('data:image/webp')) return webp;
    return posterCanvas.toDataURL('image/jpeg', 0.78);
  } catch {
    return null;
  }
}

/**
 * Compresse un extrait vidéo de 30 secondes max en 720p (1280×720, ~900 kbps vidéo + 96 kbps audio)
 * avec génération automatique d'un poster WebP ultra-léger pour affichage instantané.
 */
export async function compressVideoDemoTo30s(
  file: File,
  startSeconds = 0,
  onProgress?: (pct: number) => void
): Promise<CompressedProDemoResult> {
  onProgress?.(8);
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = false;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  video.src = objectUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Impossible de décoder cette vidéo.'));
    });

    const totalDur = Number.isFinite(video.duration) ? video.duration : 0;
    const { startSec, clipDurationSec } = clampDemoWindow(totalDur, startSeconds);
    const srcW = video.videoWidth || 1280;
    const srcH = video.videoHeight || 720;
    const scale = Math.min(
      1,
      PRO_DEMO_MAX_VIDEO_WIDTH / Math.max(1, srcW),
      PRO_DEMO_MAX_VIDEO_HEIGHT / Math.max(1, srcH)
    );
    const outW = Math.max(320, Math.round((srcW * scale) / 2) * 2);
    const outH = Math.max(180, Math.round((srcH * scale) / 2) * 2);

    // Positionnement sur la frame d'entrée pour extraire le poster instantané
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
      video.currentTime = Math.min(totalDur, startSec + Math.min(1, clipDurationSec * 0.15));
    });
    const posterDataUrl = await captureVideoPosterWebp(video, outW, outH);
    onProgress?.(18);

    // Si la vidéo est DÉJÀ <= 30s et déjà optimisée (<= 2,6 Mo), ne pas la dégrader par un double encodage !
    if (totalDur <= PRO_DEMO_MAX_DURATION_SECONDS + 0.4 && file.size <= 2_600_000) {
      onProgress?.(100);
      return {
        mediaKind: 'VIDEO',
        file,
        posterDataUrl,
        durationSeconds: Math.min(PRO_DEMO_MAX_DURATION_SECONDS, Math.max(1, Math.round(totalDur))),
        originalSizeBytes: file.size,
        compressedSizeBytes: file.size,
        savedPercent: 0,
        compressionCodec: 'OPTIMIZED_PASSTHROUGH_720P',
        waveformPeaks: [],
      };
    }

    const recorderSpec = pickBestVideoRecorderMime();
    if (!recorderSpec || typeof HTMLCanvasElement === 'undefined') {
      throw new Error(
        'Votre navigateur ne supporte pas la compression vidéo locale. Exportez un extrait <= 30 secondes (<= 2,6 Mo) en MP4 720p.'
      );
    }

    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
      video.currentTime = startSec;
    });

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Contexte vidéo 2D indisponible.');

    const canvasStream = canvas.captureStream(24);
    const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    // Capture audio propre de la vidéo via AudioContext (sans diffuser dans les haut-parleurs)
    let audioCtx: AudioContext | null = null;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        audioCtx = new AudioCtx();
        const sourceNode = audioCtx.createMediaElementSource(video);
        const destNode = audioCtx.createMediaStreamDestination();
        sourceNode.connect(destNode);
        destNode.stream.getAudioTracks().forEach((t) => combinedTracks.push(t));
      }
    } catch {
      // Fallback vidéo silencieuse si la piste audio ne peut être routée
    }

    const combinedStream = new MediaStream(combinedTracks);
    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(combinedStream, {
      mimeType: recorderSpec.mimeType,
      videoBitsPerSecond: 900_000, // ~900 kbps 720p = 3,3 Mo max pour 30s avec très belle netteté
      audioBitsPerSecond: 96_000,
    });
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: recorderSpec.mimeType.split(';')[0] }));
      recorder.onerror = () => reject(new Error('Échec de la compression vidéo 720p.'));
    });

    let rafId = 0;
    const stopAtSec = startSec + clipDurationSec;
    const drawFrame = () => {
      if (video.paused || video.ended || video.currentTime >= stopAtSec) {
        if (recorder.state === 'recording') recorder.stop();
        video.pause();
        return;
      }
      ctx.drawImage(video, 0, 0, outW, outH);
      const elapsed = Math.max(0, video.currentTime - startSec);
      onProgress?.(Math.min(96, Math.round(20 + (elapsed / Math.max(1, clipDurationSec)) * 75)));
      rafId = window.requestAnimationFrame(drawFrame);
    };

    recorder.start(250);
    await video.play();
    drawFrame();

    const safetyTimeout = window.setTimeout(() => {
      if (recorder.state === 'recording') {
        video.pause();
        recorder.stop();
      }
    }, Math.ceil((clipDurationSec + 1.5) * 1000));

    const blob = await donePromise;
    window.clearTimeout(safetyTimeout);
    window.cancelAnimationFrame(rafId);
    if (audioCtx) {
      await audioCtx.close().catch(() => {});
    }

    const safeBase = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'demo';
    const outFile = new File([blob], `${safeBase}_demo30s.${recorderSpec.ext}`, {
      type: recorderSpec.mimeType.split(';')[0],
    });
    onProgress?.(100);

    return {
      mediaKind: 'VIDEO',
      file: outFile,
      posterDataUrl,
      durationSeconds: Math.min(PRO_DEMO_MAX_DURATION_SECONDS, Math.max(1, Math.round(clipDurationSec))),
      originalSizeBytes: file.size,
      compressedSizeBytes: outFile.size,
      savedPercent: computeSavedPercent(file.size, outFile.size),
      compressionCodec: recorderSpec.codecLabel,
      waveformPeaks: [],
    };
  } finally {
    video.pause();
    video.src = '';
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressProDemoAuto(
  file: File,
  startSeconds = 0,
  onProgress?: (pct: number) => void
): Promise<CompressedProDemoResult> {
  const kind = detectDemoMediaKind(file);
  if (kind === 'AUDIO') return compressAudioDemoTo30s(file, startSeconds, onProgress);
  if (kind === 'IMAGE') return compressImageDemo(file, onProgress);
  if (kind === 'VIDEO') return compressVideoDemoTo30s(file, startSeconds, onProgress);
  throw new Error('Type de média non pris en charge (Audio, Vidéo ou Image requis).');
}
