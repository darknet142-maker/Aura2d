/**
 * Transcodeur Audio Multi-Débits Réel DROP (Navigateur — WebCodecs AudioEncoder + Muxer Ogg Opus RFC 7845).
 * Encode un fichier Master (FLAC / WAV / MP3 / M4A) hors temps réel (~10x–30x plus rapide que MediaRecorder)
 * en 3 vrais fichiers binaires Ogg Opus :
 *   - OPUS 192 kbps (Très haute qualité — Premium)
 *   - OPUS 128 kbps (Haute qualité — Standard)
 *   - OPUS 64 kbps  (Économie de données — Réduction réelle de bande passante)
 */

export interface EncodedOpusVariantFile {
  tier: 'opus192' | 'opus128' | 'opus64';
  bitrateKbps: 192 | 128 | 64;
  file: File;
  sizeBytes: number;
}

export interface BrowserMultiBitrateResult {
  supported: boolean;
  variants: {
    opus192?: EncodedOpusVariantFile;
    opus128?: EncodedOpusVariantFile;
    opus64?: EncodedOpusVariantFile;
  };
  reason?: string;
}

// Table CRC-32 spécifique au conteneur Ogg (RFC 3533 : polynôme 0x04c11db7, MSB-first, sans réflexion)
const OGG_CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let r = i << 24;
    for (let j = 0; j < 8; j++) {
      r = (r & 0x80000000) !== 0 ? ((r << 1) ^ 0x04c11db7) >>> 0 : (r << 1) >>> 0;
    }
    table[i] = r >>> 0;
  }
  return table;
})();

export function computeOggCrc32(bytes: Uint8Array): number {
  let crc = 0;
  for (let i = 0; i < bytes.length; i++) {
    crc = ((crc << 8) ^ OGG_CRC_TABLE[((crc >>> 24) ^ bytes[i]) & 0xff]) >>> 0;
  }
  return crc >>> 0;
}

function writeU32LE(view: DataView, offset: number, value: number): void {
  view.setUint32(offset, value >>> 0, true);
}

function writeU64LE(view: DataView, offset: number, value: bigint): void {
  const low = Number(value & 0xffffffffn);
  const high = Number((value >> 32n) & 0xffffffffn);
  view.setUint32(offset, low >>> 0, true);
  view.setUint32(offset + 4, high >>> 0, true);
}

function buildOggPage(params: {
  headerType: number;
  granulePosition: bigint;
  serialNumber: number;
  pageSequence: number;
  packets: Uint8Array[];
}): Uint8Array {
  const lacingValues: number[] = [];
  let payloadSize = 0;

  for (const pkt of params.packets) {
    payloadSize += pkt.length;
    let remaining = pkt.length;
    while (remaining >= 255) {
      lacingValues.push(255);
      remaining -= 255;
    }
    lacingValues.push(remaining);
  }

  const headerSize = 27 + lacingValues.length;
  const page = new Uint8Array(headerSize + payloadSize);
  const view = new DataView(page.buffer);

  // Capture pattern "OggS"
  page[0] = 0x4f;
  page[1] = 0x67;
  page[2] = 0x67;
  page[3] = 0x53;
  page[4] = 0x00; // version 0
  page[5] = params.headerType & 0xff;
  writeU64LE(view, 6, params.granulePosition);
  writeU32LE(view, 14, params.serialNumber);
  writeU32LE(view, 18, params.pageSequence);
  writeU32LE(view, 22, 0); // CRC placeholder
  page[26] = lacingValues.length & 0xff;

  for (let i = 0; i < lacingValues.length; i++) {
    page[27 + i] = lacingValues[i];
  }

  let cursor = headerSize;
  for (const pkt of params.packets) {
    page.set(pkt, cursor);
    cursor += pkt.length;
  }

  const crc = computeOggCrc32(page);
  writeU32LE(view, 22, crc);
  return page;
}

function buildOpusHeadPacket(channels: number, preSkip = 312, inputSampleRate = 48000): Uint8Array {
  const buf = new Uint8Array(19);
  const view = new DataView(buf.buffer);
  const magic = new TextEncoder().encode('OpusHead');
  buf.set(magic, 0);
  buf[8] = 1; // Opus version 1
  buf[9] = Math.max(1, Math.min(2, channels));
  view.setUint16(10, preSkip, true);
  view.setUint32(12, inputSampleRate, true);
  view.setInt16(16, 0, true); // output gain 0 dB
  buf[18] = 0; // channel mapping family 0 (mono/stereo)
  return buf;
}

function buildOpusTagsPacket(vendor = 'DROP-Studio-Opus'): Uint8Array {
  const encoder = new TextEncoder();
  const magic = encoder.encode('OpusTags');
  const vendorBytes = encoder.encode(vendor);
  const buf = new Uint8Array(8 + 4 + vendorBytes.length + 4);
  const view = new DataView(buf.buffer);
  buf.set(magic, 0);
  view.setUint32(8, vendorBytes.length, true);
  buf.set(vendorBytes, 12);
  view.setUint32(12 + vendorBytes.length, 0, true); // 0 user comments
  return buf;
}

/**
 * Emballe une liste de paquets Opus bruts (48 kHz) dans un fichier conteneur Ogg Opus (.ogg) conforme RFC 7845.
 */
export function muxOpusPacketsToOgg(
  packets: { data: Uint8Array; durationSamples48k: number }[],
  channels = 2,
  preSkip = 312
): Uint8Array {
  const serialNumber = 0x44524f50; // "DROP"
  const pages: Uint8Array[] = [];
  let pageSeq = 0;

  // Page 0 : BOS + OpusHead
  pages.push(
    buildOggPage({
      headerType: 0x02,
      granulePosition: 0n,
      serialNumber,
      pageSequence: pageSeq++,
      packets: [buildOpusHeadPacket(channels, preSkip, 48000)],
    })
  );

  // Page 1 : OpusTags
  pages.push(
    buildOggPage({
      headerType: 0x00,
      granulePosition: 0n,
      serialNumber,
      pageSequence: pageSeq++,
      packets: [buildOpusTagsPacket()],
    })
  );

  // Pages de données (regroupées par lots de 25 paquets ≈ 500ms par page Ogg pour un seek rapide)
  const MAX_PACKETS_PER_PAGE = 25;
  let granule = BigInt(preSkip);
  let idx = 0;

  while (idx < packets.length) {
    const batch: Uint8Array[] = [];
    let segmentCount = 0;

    while (idx < packets.length && batch.length < MAX_PACKETS_PER_PAGE) {
      const p = packets[idx];
      const neededSegments = Math.floor(p.data.length / 255) + 1;
      if (batch.length > 0 && segmentCount + neededSegments > 255) {
        break;
      }
      batch.push(p.data);
      segmentCount += neededSegments;
      granule += BigInt(Math.max(120, Math.round(p.durationSamples48k || 960)));
      idx += 1;
    }

    const isLastPage = idx >= packets.length;
    pages.push(
      buildOggPage({
        headerType: isLastPage ? 0x04 : 0x00,
        granulePosition: granule,
        serialNumber,
        pageSequence: pageSeq++,
        packets: batch,
      })
    );
  }

  let totalBytes = 0;
  for (const p of pages) totalBytes += p.length;
  const output = new Uint8Array(totalBytes);
  let offset = 0;
  for (const p of pages) {
    output.set(p, offset);
    offset += p.length;
  }
  return output;
}

async function resampleBufferTo48kStereo(decoded: AudioBuffer): Promise<AudioBuffer> {
  const targetSampleRate = 48_000;
  const targetChannels = Math.min(2, Math.max(1, decoded.numberOfChannels));
  if (decoded.sampleRate === targetSampleRate && decoded.numberOfChannels === targetChannels) {
    return decoded;
  }
  const targetLength = Math.max(1, Math.ceil(decoded.duration * targetSampleRate));
  const offline = new OfflineAudioContext(targetChannels, targetLength, targetSampleRate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start(0);
  return offline.startRendering();
}

export async function encodeBufferToOpusOggAtBitrate(
  buffer48k: AudioBuffer,
  bitrateKbps: 192 | 128 | 96 | 64,
  fileName: string
): Promise<File | null> {
  const globalAny = globalThis as unknown as {
    AudioEncoder?: {
      isConfigSupported: (cfg: Record<string, unknown>) => Promise<{ supported?: boolean }>;
      new (init: {
        output: (chunk: {
          byteLength: number;
          duration?: number | null;
          copyTo: (dest: Uint8Array) => void;
        }) => void;
        error: (err: unknown) => void;
      }): {
        configure: (cfg: Record<string, unknown>) => void;
        encode: (data: unknown) => void;
        flush: () => Promise<void>;
        close: () => void;
      };
    };
    AudioData?: new (init: {
      format: 'f32-planar';
      sampleRate: number;
      numberOfFrames: number;
      numberOfChannels: number;
      timestamp: number;
      data: Float32Array;
    }) => { close: () => void };
  };

  if (!globalAny.AudioEncoder || !globalAny.AudioData) {
    return null;
  }

  const channels = Math.min(2, Math.max(1, buffer48k.numberOfChannels));
  const config = {
    codec: 'opus',
    sampleRate: 48_000,
    numberOfChannels: channels,
    bitrate: bitrateKbps * 1000,
  };

  try {
    const support = await globalAny.AudioEncoder.isConfigSupported(config);
    if (!support?.supported) return null;
  } catch {
    return null;
  }

  const packets: { data: Uint8Array; durationSamples48k: number }[] = [];
  let encodeError: unknown = null;

  const encoder = new globalAny.AudioEncoder({
    output: (chunk) => {
      const bytes = new Uint8Array(chunk.byteLength);
      chunk.copyTo(bytes);
      const durUs = typeof chunk.duration === 'number' && chunk.duration > 0 ? chunk.duration : 20_000;
      const samples48k = Math.max(120, Math.round((durUs * 48) / 1000));
      packets.push({ data: bytes, durationSamples48k: samples48k });
    },
    error: (err) => {
      encodeError = err;
    },
  });

  encoder.configure(config);

  const totalFrames = buffer48k.length;
  const chunkFrames = 48_000; // 1 seconde par tranche AudioData
  const chData: Float32Array[] = [];
  for (let c = 0; c < channels; c++) {
    chData.push(buffer48k.getChannelData(c));
  }

  try {
    for (let offset = 0; offset < totalFrames; offset += chunkFrames) {
      if (encodeError) break;
      const frames = Math.min(chunkFrames, totalFrames - offset);
      const planar = new Float32Array(frames * channels);
      for (let c = 0; c < channels; c++) {
        planar.set(chData[c].subarray(offset, offset + frames), c * frames);
      }
      const timestampUs = Math.round((offset / 48_000) * 1_000_000);
      const audioData = new globalAny.AudioData({
        format: 'f32-planar',
        sampleRate: 48_000,
        numberOfFrames: frames,
        numberOfChannels: channels,
        timestamp: timestampUs,
        data: planar,
      });
      encoder.encode(audioData);
      audioData.close();
    }

    await encoder.flush();
  } finally {
    try {
      encoder.close();
    } catch {
      // Ignore close errors
    }
  }

  if (encodeError || packets.length === 0) return null;

  const oggBytes = muxOpusPacketsToOgg(packets, channels, 312);
  const arrayBufferCopy = oggBytes.buffer.slice(
    oggBytes.byteOffset,
    oggBytes.byteOffset + oggBytes.byteLength
  ) as ArrayBuffer;
  return new File([arrayBufferCopy], fileName, { type: 'audio/ogg' });
}

/**
 * Transcode réellement un fichier audio master dans le navigateur en 3 paliers OPUS (.ogg) :
 * 192 kbps, 128 kbps et 64 kbps.
 */
export async function transcodeAudioFileToDropVariants(
  audioFile: File,
  trackKey: string
): Promise<BrowserMultiBitrateResult> {
  if (
    typeof window === 'undefined' ||
    typeof OfflineAudioContext === 'undefined' ||
    !('AudioEncoder' in globalThis)
  ) {
    return {
      supported: false,
      variants: {},
      reason: 'WebCodecs AudioEncoder non disponible sur ce navigateur.',
    };
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return { supported: false, variants: {}, reason: 'AudioContext indisponible.' };
  }

  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioCtx();
    const rawBuf = await audioFile.arrayBuffer();
    const decoded = await ctx.decodeAudioData(rawBuf.slice(0));
    const buffer48k = await resampleBufferTo48kStereo(decoded);

    const safeKey = trackKey.replace(/[^a-zA-Z0-9_-]/g, '_');
    const [f192, f128, f64] = await Promise.all([
      encodeBufferToOpusOggAtBitrate(buffer48k, 192, `${safeKey}_opus192.ogg`),
      encodeBufferToOpusOggAtBitrate(buffer48k, 128, `${safeKey}_opus128.ogg`),
      encodeBufferToOpusOggAtBitrate(buffer48k, 64, `${safeKey}_opus64.ogg`),
    ]);

    const variants: BrowserMultiBitrateResult['variants'] = {};
    if (f192) variants.opus192 = { tier: 'opus192', bitrateKbps: 192, file: f192, sizeBytes: f192.size };
    if (f128) variants.opus128 = { tier: 'opus128', bitrateKbps: 128, file: f128, sizeBytes: f128.size };
    if (f64) variants.opus64 = { tier: 'opus64', bitrateKbps: 64, file: f64, sizeBytes: f64.size };

    return {
      supported: Boolean(f192 || f128 || f64),
      variants,
    };
  } catch (err) {
    return {
      supported: false,
      variants: {},
      reason: err instanceof Error ? err.message : 'Erreur de transcodage navigateur',
    };
  } finally {
    if (ctx) {
      await ctx.close().catch(() => {});
    }
  }
}
