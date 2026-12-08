import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface LoudnessMeasurement {
  integratedLufs: number;
  truePeakDbtp: number;
  replayGainDb: number;
  measuredWithFfmpeg: boolean;
}

export interface HlsTranscodeResult {
  transcoded: boolean;
  masterPlaylistRelativeUrl?: string;
  profiles: ('DATA_SAVER_64K' | 'STANDARD_128K' | 'HIRES_256K')[];
  loudness: LoudnessMeasurement;
  acousticFingerprintSha256: string;
  reason?: string;
}

let ffmpegAvailableCache: boolean | null = null;

export async function isFfmpegAvailable(): Promise<boolean> {
  if (ffmpegAvailableCache !== null) return ffmpegAvailableCache;
  try {
    await execFileAsync('ffmpeg', ['-version'], { timeout: 3000 });
    ffmpegAvailableCache = true;
  } catch {
    ffmpegAvailableCache = false;
  }
  return ffmpegAvailableCache;
}

/**
 * Mesure réelle ITU-R BS.1770-4 via filtre `loudnorm` FFmpeg (pass 1).
 */
export async function measureTrueLoudnessBs1770(
  inputFilePath: string
): Promise<LoudnessMeasurement> {
  const hasFfmpeg = await isFfmpegAvailable();
  if (!hasFfmpeg) {
    return {
      integratedLufs: -14.0,
      truePeakDbtp: -1.0,
      replayGainDb: 0,
      measuredWithFfmpeg: false,
    };
  }

  try {
    const { stderr } = await execFileAsync(
      'ffmpeg',
      [
        '-hide_banner',
        '-i',
        inputFilePath,
        '-af',
        'loudnorm=I=-14:TP=-1.0:LRA=11:print_format=json',
        '-f',
        'null',
        '-',
      ],
      { timeout: 60_000, maxBuffer: 4 * 1024 * 1024 }
    );

    const jsonMatch = stderr.match(/\{[\s\S]*"input_i"[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as {
        input_i?: string;
        input_tp?: string;
      };
      const integratedLufs = Number.parseFloat(parsed.input_i ?? '-14.0');
      const truePeakDbtp = Number.parseFloat(parsed.input_tp ?? '-1.0');
      if (Number.isFinite(integratedLufs) && Number.isFinite(truePeakDbtp)) {
        const replayGainDb = Number((-14.0 - integratedLufs).toFixed(2));
        return {
          integratedLufs: Number(integratedLufs.toFixed(1)),
          truePeakDbtp: Number(truePeakDbtp.toFixed(1)),
          replayGainDb,
          measuredWithFfmpeg: true,
        };
      }
    }
  } catch {
    // Fallback transparent si fichier court ou erreur de mesure
  }

  return {
    integratedLufs: -14.0,
    truePeakDbtp: -1.0,
    replayGainDb: 0,
    measuredWithFfmpeg: false,
  };
}

/**
 * Empreinte serveur déterministe basée sur le binaire audio réel (et non sur le titre texte).
 */
export async function computeAudioBinaryFingerprint(filePath: string): Promise<string> {
  const buf = await fs.readFile(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

/**
 * Pipeline d'ingestion multi-débits HLS/CMAF (64k / 128k / 256k AAC) via FFmpeg.
 * Si FFmpeg n'est pas installé sur la machine hôte, retourne explicitement `transcoded: false`
 * (zéro mensonge sur le codec !).
 */
export async function transcodeToAdaptiveHls(params: {
  inputFilePath: string;
  outputDir: string;
  trackUuid: string;
}): Promise<HlsTranscodeResult> {
  const fingerprint = await computeAudioBinaryFingerprint(params.inputFilePath);
  const loudness = await measureTrueLoudnessBs1770(params.inputFilePath);
  const hasFfmpeg = await isFfmpegAvailable();

  if (!hasFfmpeg) {
    return {
      transcoded: false,
      profiles: [],
      loudness,
      acousticFingerprintSha256: fingerprint,
      reason: 'FFmpeg non présent sur l’hôte — fichier conservé avec son codec réel sans faux ré-étiquetage Opus.',
    };
  }

  const hlsRoot = path.join(params.outputDir, 'hls', params.trackUuid);
  await fs.mkdir(hlsRoot, { recursive: true });

  const variants: { id: 'DATA_SAVER_64K' | 'STANDARD_128K' | 'HIRES_256K'; bitrate: string; bw: number }[] = [
    { id: 'DATA_SAVER_64K', bitrate: '64k', bw: 64000 },
    { id: 'STANDARD_128K', bitrate: '128k', bw: 128000 },
    { id: 'HIRES_256K', bitrate: '256k', bw: 256000 },
  ];

  const masterLines = ['#EXTM3U', '#EXT-X-VERSION:6'];

  for (const v of variants) {
    const playlistName = `${v.bitrate}.m3u8`;
    const segPattern = path.join(hlsRoot, `${v.bitrate}_%03d.m4s`);
    await execFileAsync(
      'ffmpeg',
      [
        '-hide_banner',
        '-y',
        '-i',
        params.inputFilePath,
        '-vn',
        '-c:a',
        'aac',
        '-b:a',
        v.bitrate,
        '-ar',
        '48000',
        '-hls_time',
        '6',
        '-hls_playlist_type',
        'vod',
        '-hls_segment_type',
        'fmp4',
        '-hls_fmp4_init_filename',
        `${v.bitrate}_init.mp4`,
        '-hls_segment_filename',
        segPattern,
        path.join(hlsRoot, playlistName),
      ],
      { timeout: 120_000 }
    );
    masterLines.push(`#EXT-X-STREAM-INF:BANDWIDTH=${v.bw},CODECS="mp4a.40.2"`);
    masterLines.push(playlistName);
  }

  await fs.writeFile(path.join(hlsRoot, 'master.m3u8'), `${masterLines.join('\n')}\n`, 'utf8');

  return {
    transcoded: true,
    masterPlaylistRelativeUrl: `/api/media/hls/${params.trackUuid}/master.m3u8`,
    profiles: ['DATA_SAVER_64K', 'STANDARD_128K', 'HIRES_256K'],
    loudness,
    acousticFingerprintSha256: fingerprint,
  };
}

export interface DropOpusVariantOutput {
  tier: 'opus192' | 'opus128' | 'opus64';
  bitrateKbps: 192 | 128 | 64;
  filePath: string;
  sizeBytes: number;
}

export interface DropMultiBitrateTranscodeResult {
  transcoded: boolean;
  sourceSizeBytes: number;
  variants: Partial<Record<'opus192' | 'opus128' | 'opus64', DropOpusVariantOutput>>;
  loudness: LoudnessMeasurement;
  acousticFingerprintSha256: string;
  reason?: string;
}

/**
 * Pipeline d'encodage réel multi-débits DROP via FFmpeg libopus (.ogg) :
 * - OPUS 192 kbps (Très haute qualité — Premium)
 * - OPUS 128 kbps (Haute qualité — Standard)
 * - OPUS 64 kbps  (Économie de données — Réduction réelle du poids)
 */
export async function transcodeMasterToDropOpusVariants(params: {
  inputFilePath: string;
  outputDir: string;
  trackKey: string;
}): Promise<DropMultiBitrateTranscodeResult> {
  const sourceStat = await fs.stat(params.inputFilePath);
  const fingerprint = await computeAudioBinaryFingerprint(params.inputFilePath);
  const loudness = await measureTrueLoudnessBs1770(params.inputFilePath);
  const hasFfmpeg = await isFfmpegAvailable();

  if (!hasFfmpeg) {
    return {
      transcoded: false,
      sourceSizeBytes: sourceStat.size,
      variants: {},
      loudness,
      acousticFingerprintSha256: fingerprint,
      reason: 'FFmpeg non présent sur l’hôte serveur (transcodage navigateur WebCodecs utilisé à l’upload).',
    };
  }

  const safeKey = params.trackKey.replace(/[^a-zA-Z0-9_-]/g, '_');
  const outFolder = path.join(params.outputDir, 'variants', safeKey);
  await fs.mkdir(outFolder, { recursive: true });

  const specs: { tier: 'opus192' | 'opus128' | 'opus64'; bitrateKbps: 192 | 128 | 64; fileName: string }[] = [
    { tier: 'opus192', bitrateKbps: 192, fileName: 'opus-192.ogg' },
    { tier: 'opus128', bitrateKbps: 128, fileName: 'opus-128.ogg' },
    { tier: 'opus64', bitrateKbps: 64, fileName: 'opus-64.ogg' },
  ];

  const variants: DropMultiBitrateTranscodeResult['variants'] = {};

  for (const spec of specs) {
    const outPath = path.join(outFolder, spec.fileName);
    await execFileAsync(
      'ffmpeg',
      [
        '-hide_banner',
        '-y',
        '-i',
        params.inputFilePath,
        '-vn',
        '-map_metadata',
        '-1',
        '-c:a',
        'libopus',
        '-b:a',
        `${spec.bitrateKbps}k`,
        '-vbr',
        'on',
        '-compression_level',
        '10',
        '-ar',
        '48000',
        '-ac',
        '2',
        outPath,
      ],
      { timeout: 120_000 }
    );
    const st = await fs.stat(outPath);
    variants[spec.tier] = {
      tier: spec.tier,
      bitrateKbps: spec.bitrateKbps,
      filePath: outPath,
      sizeBytes: st.size,
    };
  }

  return {
    transcoded: true,
    sourceSizeBytes: sourceStat.size,
    variants,
    loudness,
    acousticFingerprintSha256: fingerprint,
  };
}
