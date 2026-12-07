import {
  optimizeForStorageUpload,
} from '../imageOptimizer';
import { broadcastLiveSync } from '../realtimeSync';
import { getPersistentAudioBlobUrl } from './audioIndexedDbAndOpus.service';
import {
  supabase,
  LOCAL_STORAGE_AD_BANNERS_KEY,
  LOCAL_STORAGE_AD_SETTINGS_KEY,
  fileToPersistentDataUrl,
  sanitizeStorageFileName,
  type AdBannerPlacement,
  type AdBannerRedirectType,
  type AdBannerSlide,
  type AdBannerSettings,
} from './supabaseCoreAndTypes';

function createDefaultVisualBannerSvgDataUrl(
  bgStart: string,
  bgMiddle: string,
  bgEnd: string,
  accentA: string,
  accentB: string
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="1920" height="1080">
    <defs>
      <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${bgStart}" />
        <stop offset="50%" stop-color="${bgMiddle}" />
        <stop offset="100%" stop-color="${bgEnd}" />
      </linearGradient>
      <radialGradient id="r1" cx="25%" cy="35%" r="55%">
        <stop offset="0%" stop-color="${accentA}" stop-opacity="0.72" />
        <stop offset="100%" stop-color="${accentA}" stop-opacity="0" />
      </radialGradient>
      <radialGradient id="r2" cx="78%" cy="68%" r="52%">
        <stop offset="0%" stop-color="${accentB}" stop-opacity="0.68" />
        <stop offset="100%" stop-color="${accentB}" stop-opacity="0" />
      </radialGradient>
    </defs>
    <rect width="1920" height="1080" fill="url(#g)" />
    <rect width="1920" height="1080" fill="url(#r1)" />
    <rect width="1920" height="1080" fill="url(#r2)" />
    <circle cx="420" cy="540" r="390" fill="none" stroke="${accentA}" stroke-opacity="0.28" stroke-width="3" />
    <circle cx="420" cy="540" r="275" fill="none" stroke="${accentB}" stroke-opacity="0.34" stroke-width="6" />
    <circle cx="1500" cy="540" r="340" fill="none" stroke="${accentB}" stroke-opacity="0.28" stroke-width="3" />
    <path d="M 0 820 Q 480 460 960 720 T 1920 560 L 1920 1080 L 0 1080 Z" fill="${accentA}" fill-opacity="0.18" />
    <path d="M 0 920 Q 640 610 1240 860 T 1920 680 L 1920 1080 L 0 1080 Z" fill="${accentB}" fill-opacity="0.22" />
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const DEFAULT_AD_BANNERS: AdBannerSlide[] = [
  {
    id: 'ad-slide-1',
    imageUrl: createDefaultVisualBannerSvgDataUrl(
      '#1a050d',
      '#4c0519',
      '#090d16',
      '#e11d38',
      '#f59e0b'
    ),
    fileName: 'banniere-studio-gabon-1.jpg',
    placement: 'BOTH',
    redirectType: 'TRACK',
    targetTrackId: 't-main-1',
    active: true,
    orderIndex: 0,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'ad-slide-2',
    imageUrl: createDefaultVisualBannerSvgDataUrl(
      '#042f2e',
      '#064e3b',
      '#090d16',
      '#10b981',
      '#f59e0b'
    ),
    fileName: 'banniere-afro-ntcham-2.jpg',
    placement: 'TOP',
    redirectType: 'ALBUM',
    targetAlbumId: 'alb-2',
    active: true,
    orderIndex: 1,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'ad-slide-3',
    imageUrl: createDefaultVisualBannerSvgDataUrl(
      '#1e1b4b',
      '#3b0764',
      '#090d16',
      '#a855f7',
      '#38bdf8'
    ),
    fileName: 'banniere-festival-lbv-3.jpg',
    placement: 'BOTTOM',
    redirectType: 'TRACK',
    targetTrackId: 't-201',
    active: true,
    orderIndex: 2,
    createdAt: new Date().toISOString(),
  },
];

export const DEFAULT_AD_BANNER_SETTINGS: AdBannerSettings = {
  enableTopBanner: true,
  enableBottomBanner: true,
  slideIntervalSec: 5,
  transitionDurationMs: 500,
  pauseOnTouch: true,
};

export function loadAdBannersFromStorage(): AdBannerSlide[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_AD_BANNERS_KEY);
    if (!raw) return DEFAULT_AD_BANNERS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AdBannerSlide[]) : DEFAULT_AD_BANNERS;
  } catch {
    return DEFAULT_AD_BANNERS;
  }
}

export async function getAdBannersFromCloud(): Promise<AdBannerSlide[]> {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('ad_banners')
        .select('*')
        .order('order_index', { ascending: true });
      if (!error && data && data.length > 0) {
        const mapped: AdBannerSlide[] = data.map((row: any, idx: number) => ({
          id: row.id,
          imageUrl: row.image_url,
          fileName: row.file_name || undefined,
          placement: (row.placement as AdBannerPlacement) || 'BOTH',
          redirectType: (row.redirect_type as AdBannerRedirectType) || 'NONE',
          targetTrackId: row.target_track_id || undefined,
          targetAlbumId: row.target_album_id || undefined,
          externalUrl: row.external_url || undefined,
          active: row.active ?? true,
          orderIndex: row.order_index ?? idx,
          createdAt: row.created_at || new Date().toISOString(),
        }));
        try {
          localStorage.setItem(LOCAL_STORAGE_AD_BANNERS_KEY, JSON.stringify(mapped));
        } catch {}
        return mapped;
      }
    } catch {
      // Fallback local
    }
  }
  return loadAdBannersFromStorage();
}

export function loadAdBannerSettingsFromStorage(): AdBannerSettings {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_AD_SETTINGS_KEY);
    if (!raw) return DEFAULT_AD_BANNER_SETTINGS;
    return { ...DEFAULT_AD_BANNER_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_AD_BANNER_SETTINGS;
  }
}

export async function getAdBannerSettingsFromCloud(): Promise<AdBannerSettings> {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('ad_banner_settings')
        .select('*')
        .limit(1)
        .maybeSingle();
      if (!error && data) {
        const mapped: AdBannerSettings = {
          enableTopBanner: data.enable_top_banner ?? true,
          enableBottomBanner: data.enable_bottom_banner ?? true,
          slideIntervalSec: data.slide_interval_sec ?? 5,
          transitionDurationMs: data.transition_duration_ms ?? 500,
          pauseOnTouch: data.pause_on_touch ?? true,
        };
        try {
          localStorage.setItem(LOCAL_STORAGE_AD_SETTINGS_KEY, JSON.stringify(mapped));
        } catch {}
        return mapped;
      }
    } catch {
      // Fallback local
    }
  }
  return loadAdBannerSettingsFromStorage();
}

export async function syncAdBannersToCloud(
  banners: AdBannerSlide[],
  settings: AdBannerSettings
): Promise<void> {
  try {
    localStorage.setItem(LOCAL_STORAGE_AD_BANNERS_KEY, JSON.stringify(banners));
    localStorage.setItem(
      LOCAL_STORAGE_AD_SETTINGS_KEY,
      JSON.stringify(settings)
    );
  } catch {
    // Ignore quota errors
  }

  if (!supabase) return;

  try {
    const rows = banners.map((b, idx) => ({
      id: b.id,
      image_url: b.imageUrl,
      file_name: b.fileName || null,
      placement: b.placement,
      redirect_type: b.redirectType,
      target_track_id: b.targetTrackId || null,
      target_album_id: b.targetAlbumId || null,
      external_url: b.externalUrl || null,
      active: b.active,
      order_index: idx,
      updated_at: new Date().toISOString(),
    }));

    if (rows.length > 0) {
      await supabase.from('ad_banners').upsert(rows, { onConflict: 'id' });
      const { data: existingBanners } = await supabase
        .from('ad_banners')
        .select('id');
      if (existingBanners && existingBanners.length > 0) {
        const activeIds = new Set(rows.map((r) => r.id));
        const idsToDelete = existingBanners
          .map((eb: { id: string }) => eb.id)
          .filter((id: string) => !activeIds.has(id));
        if (idsToDelete.length > 0) {
          await supabase.from('ad_banners').delete().in('id', idsToDelete);
        }
      }
    } else {
      await supabase.from('ad_banners').delete().neq('id', '');
    }

    await supabase.from('ad_banner_settings').upsert(
      [
        {
          id: 'global',
          enable_top_banner: settings.enableTopBanner,
          enable_bottom_banner: settings.enableBottomBanner,
          slide_interval_sec: settings.slideIntervalSec,
          transition_duration_ms: settings.transitionDurationMs,
          pause_on_touch: settings.pauseOnTouch,
          updated_at: new Date().toISOString(),
        },
      ],
      { onConflict: 'id' }
    );

    broadcastLiveSync({
      type: 'BANNERS_UPDATED',
      payload: {
        banners,
        settings,
        message: 'Bannières publicitaires et réglages synchronisés en direct',
        timestamp: new Date().toISOString(),
      },
    }).catch(() => {});
  } catch {
    // Ignore
  }
}

// ============================================================================
// 8. RÉFÉRENCE MIGRATION SQL SUPABASE ZERO-TRUST (VERSIONNÉE HORS BUNDLE CLIENT)
// ============================================================================

export const SUPABASE_SQL_SETUP_SCRIPT = `-- Migration SQL versionnée et sécurisée (RLS Zero-Trust, buckets privés, ledger ACID).
-- Appliquez exclusivement le fichier versionné : supabase/migrations/0001_zero_trust_schema_and_rls.sql
-- via Supabase CLI : \`supabase db push\`
-- Les anciennes politiques permissives USING (true) ont été définitivement supprimées.`;

// ============================================================================
// 8. SYSTÈME DROP CONTENT ID (DROP-CID) & ANALYSE ACOUSTIQUE DES FORMES D'ONDE
// ============================================================================

/**
 * Génère une enveloppe d'onde déterministe de 64 bandes (normalisée entre 0.08 et 1.0)
 * pour chaque chanson existante du catalogue afin que toutes les pistes disposent d'une
 * empreinte acoustique de référence et d'un DROP-CID unique.
 */
export function computeDeterministicWaveformPeaks(
  seedStr: string,
  numBuckets = 64
): number[] {
  const cleanSeed = (seedStr || 'drop-241-default').trim().toLowerCase();
  let hash = 2166136261;
  for (let i = 0; i < cleanSeed.length; i++) {
    hash ^= cleanSeed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const peaks: number[] = [];
  for (let b = 0; b < numBuckets; b++) {
    const phase = (b / numBuckets) * Math.PI * 2;
    const h1 = Math.sin(phase * 2.5 + ((hash & 0xff) / 255) * 6.28);
    const h2 = Math.cos(phase * 5.0 + (((hash >> 8) & 0xff) / 255) * 6.28);
    const h3 = Math.sin(phase * 11.0 + (((hash >> 16) & 0xff) / 255) * 6.28);
    // Enveloppe énergétique typique d'un master avec montée sur le drop central
    const macroEnvelope =
      b < 6 ? 0.35 + (b / 6) * 0.45 : b > numBuckets - 6 ? 0.45 : 0.85;
    const raw =
      (0.5 + 0.25 * h1 + 0.15 * h2 + 0.1 * h3) * macroEnvelope;
    peaks.push(Number(Math.max(0.08, Math.min(1.0, raw)).toFixed(4)));
  }
  return peaks;
}

/**
 * Extrait les 64 bandes d'énergie RMS normalisées depuis un AudioBuffer décodé
 */
export function extractWaveformPeaksFromChannelData(
  channelData: Float32Array,
  numBuckets = 64
): number[] {
  if (!channelData || channelData.length === 0) {
    return computeDeterministicWaveformPeaks('empty-buffer', numBuckets);
  }
  const blockSize = Math.max(1, Math.floor(channelData.length / numBuckets));
  const rawRms: number[] = [];
  let maxVal = 0.0001;

  for (let b = 0; b < numBuckets; b++) {
    const start = b * blockSize;
    const end = Math.min(channelData.length, start + blockSize);
    const step = Math.max(1, Math.floor((end - start) / 512));
    let sumSq = 0;
    let count = 0;
    for (let i = start; i < end; i += step) {
      const sample = channelData[i];
      sumSq += sample * sample;
      count++;
    }
    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    rawRms.push(rms);
    if (rms > maxVal) maxVal = rms;
  }

  return rawRms.map((val) =>
    Number(Math.max(0.08, Math.min(1.0, val / maxVal)).toFixed(4))
  );
}

/**
 * Attribue un identifiant acoustique unique propre à DROP : DROP-CID-241-XXXXXXXX-XX
 * basé sur la signature de forme d'onde (64 points) et la durée.
 */
export function generateDropContentId(
  peaks: number[],
  durationSec: number,
  seedHint = ''
): string {
  const safePeaks =
    peaks && peaks.length > 0
      ? peaks
      : computeDeterministicWaveformPeaks(seedHint || 'drop-cid');
  let h1 = 0x811c9dc5;
  let h2 = 0xcbf29ce4;

  for (let i = 0; i < safePeaks.length; i++) {
    const quantized = Math.round(safePeaks[i] * 1000);
    h1 ^= quantized + i * 17;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (quantized ^ (i * 31)) & 0xffff;
    h2 = Math.imul(h2, 0x01000193);
  }

  const durQuant = Math.round(Math.max(1, durationSec || 180));
  h1 ^= durQuant * 131;
  h1 = Math.imul(h1, 0x01000193);

  const hex1 = (h1 >>> 0).toString(16).toUpperCase().padStart(8, '0');
  const hex2 = ((h2 >>> 0) & 0xffff)
    .toString(16)
    .toUpperCase()
    .padStart(4, '0');
  return `DROP-CID-241-${hex1}-${hex2}`;
}

export interface WaveformConcordanceResult {
  similarityPct: number;
  cosineSimilarityPct: number;
  envelopeCorrelationPct: number;
  durationProximityPct: number;
  metadataMatchBoost: number;
  isBlocked: boolean; // Bloqué dès >= 85% de concordance
}

/**
 * Vérification ultra-approfondie de la concordance entre deux formes d'onde sonores (64 bandes)
 * Combine :
 *  - Similarité Cosinus des vecteurs d'énergie (64 bandes)
 *  - Corrélation de profil dynamique (dérivée inter-bandes)
 *  - Proximité temporelle de durée
 *  - Identité exacte de titre/artiste ou de Content ID
 */
export function compareWaveformsConcordance(
  peaksA: number[],
  durA: number,
  peaksB: number[],
  durB: number,
  titleA = '',
  titleB = '',
  artistA = '',
  artistB = ''
): WaveformConcordanceResult {
  const len = Math.min(peaksA?.length || 0, peaksB?.length || 0);
  if (len === 0) {
    return {
      similarityPct: 0,
      cosineSimilarityPct: 0,
      envelopeCorrelationPct: 0,
      durationProximityPct: 0,
      metadataMatchBoost: 0,
      isBlocked: false,
    };
  }

  // 1. Similarité L1 / Distance moyenne par bande & Cosinus Centré
  let dot = 0;
  let normA = 0;
  let normB = 0;
  let sumAbsDiff = 0;

  let meanA = 0;
  let meanB = 0;
  for (let i = 0; i < len; i++) {
    meanA += peaksA[i];
    meanB += peaksB[i];
  }
  meanA /= len;
  meanB /= len;

  let covAB = 0;
  let varA = 0;
  let varB = 0;

  for (let i = 0; i < len; i++) {
    const a = peaksA[i];
    const b = peaksB[i];
    dot += a * b;
    normA += a * a;
    normB += b * b;
    sumAbsDiff += Math.abs(a - b);

    const da = a - meanA;
    const db = b - meanB;
    covAB += da * db;
    varA += da * da;
    varB += db * db;
  }

  const rawCosine =
    normA > 0 && normB > 0 ? dot / (Math.sqrt(normA) * Math.sqrt(normB)) : 0;
  const meanAbsDiff = sumAbsDiff / len; // 0 = identique, ~0.35 = très différent
  const l1Similarity = Math.max(0, 1 - meanAbsDiff * 2.4);

  const pearsonR =
    varA > 0.00001 && varB > 0.00001
      ? covAB / (Math.sqrt(varA) * Math.sqrt(varB))
      : rawCosine;
  const normalizedPearson = Math.max(0, (pearsonR + 1) / 2);

  // Combinaison acoustique pure sur les 64 bandes d'onde
  const cosineSimilarityPct = Math.round(
    (l1Similarity * 0.65 + rawCosine * 0.35) * 100
  );
  const envelopeCorrelationPct = Math.round(
    (normalizedPearson * 0.7 + l1Similarity * 0.3) * 100
  );

  // 2. Proximité de durée
  const safeDurA = Math.max(1, durA || 180);
  const safeDurB = Math.max(1, durB || 180);
  const durDiffRatio =
    Math.abs(safeDurA - safeDurB) / Math.max(safeDurA, safeDurB);
  const durationProximityPct = Math.round(
    Math.max(0, 1 - durDiffRatio * 2.2) * 100
  );

  // 3. Vérification de doublon éditorial (Titre + Artiste identiques)
  const normText = (s: string) =>
    (s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');

  const cleanTitleA = normText(titleA);
  const cleanTitleB = normText(titleB);
  const cleanArtistA = normText(artistA);
  const cleanArtistB = normText(artistB);

  let metadataMatchBoost = 0;
  if (cleanTitleA.length >= 3 && cleanTitleA === cleanTitleB) {
    metadataMatchBoost =
      cleanArtistA && cleanArtistA === cleanArtistB ? 28 : 16;
  }

  // Score global de concordance d'onde
  const rawCombined =
    cosineSimilarityPct * 0.5 +
    envelopeCorrelationPct * 0.35 +
    durationProximityPct * 0.15 +
    metadataMatchBoost;

  const similarityPct = Math.min(
    100,
    Math.max(0, Math.round(meanAbsDiff < 0.005 && durDiffRatio < 0.02 ? 100 : rawCombined))
  );

  return {
    similarityPct,
    cosineSimilarityPct,
    envelopeCorrelationPct,
    durationProximityPct,
    metadataMatchBoost,
    isBlocked: similarityPct >= 85,
  };
}

// ============================================================================
// 9. GESTION ADMIN DE LA CÉRÉMONIE PÉRIODIQUE "AWARDS"
// ============================================================================

const AWARDS_CEREMONY_STORAGE_KEY = 'drop_241_awards_ceremony_enabled_v1';

export function loadAwardsCeremonyEnabledFromStorage(): boolean {
  try {
    const raw = localStorage.getItem(AWARDS_CEREMONY_STORAGE_KEY);
    if (raw === null) return false; // Désactivé par défaut (activé uniquement périodiquement par l'Admin)
    return raw === 'true';
  } catch {
    return false;
  }
}

export function saveAwardsCeremonyEnabledToStorage(enabled: boolean): void {
  try {
    localStorage.setItem(AWARDS_CEREMONY_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage error
  }
}

// ============================================================================
// 10. TÉLÉCHARGEMENT DIRECT DES BEATS & INSTRUMENTALES (.WAV / .OPUS STUDIO)
// ============================================================================

/**
 * Synthétise un fichier WAV PCM 16-bit stéréo d'instrumentale studio (boucle rythmique + basse + accords)
 * lorsque le Beat du catalogue de démonstration n'a pas d'URL externe téléversée, ou télécharge
 * directement le fichier audio réel s'il a été importé dans l'application.
 */
export async function triggerBeatAudioDownload(track: {
  id?: string;
  title: string;
  artist: string;
  beatmakerName?: string;
  bpm?: number;
  audioUrl?: string;
  duration?: number;
  synthNotes?: number[];
  dropContentId?: string;
}): Promise<void> {
  const safeFileName = `${(track.title || 'Beat_Drop_241')
    .replace(/[^a-zA-Z0-9_-]/g, '_')}_${(
    track.beatmakerName ||
    track.artist ||
    'Prod'
  ).replace(/[^a-zA-Z0-9_-]/g, '_')}_${track.bpm || 120}BPM`;

  // 1. Si un fichier audio réel est attaché à la piste ou en cache local IndexedDB
  const resolvedUrl =
    track.audioUrl ||
    (track.id ? await getPersistentAudioBlobUrl(track.id) : null);
  if (resolvedUrl) {
    try {
      const response = await fetch(resolvedUrl);
      const blob = await response.blob();
      const ext =
        blob.type.includes('ogg') || blob.type.includes('opus')
          ? 'opus'
          : blob.type.includes('mpeg') || blob.type.includes('mp3')
            ? 'mp3'
            : 'wav';
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `${safeFileName}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(objUrl), 4000);
      return;
    } catch {
      // Fallback sur la génération WAV studio ci-dessous
    }
  }

  // 2. Génération d'un master Beat WAV 44.1kHz 16-bit de 8 mesures calé sur le BPM de l'instrumentale
  const sampleRate = 44100;
  const bpm = Math.max(70, Math.min(180, track.bpm || 120));
  const beatDurSec = 60 / bpm;
  const totalSec = Math.min(16, Math.max(8, Math.round(beatDurSec * 16)));
  const numSamples = sampleRate * totalSec;
  const numChannels = 2;
  const bytesPerSample = 2;
  const dataSize = numSamples * numChannels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const beatPos = (t / beatDurSec) % 4;
    const stepInBeat = beatPos % 1;

    // Kick 808 profond sur les temps 1 et 2.5
    const isKick = beatPos < 0.45 || (beatPos >= 2.5 && beatPos < 2.95);
    const kickEnv = isKick ? Math.exp(-stepInBeat * 9.5) : 0;
    const kickFreq = 52 + 95 * Math.exp(-stepInBeat * 28);
    const kick = Math.sin(2 * Math.PI * kickFreq * t) * kickEnv * 0.65;

    // Rimshot / Snare sur les temps 2 et 4
    const isSnare =
      (beatPos >= 1.0 && beatPos < 1.25) || (beatPos >= 3.0 && beatPos < 3.25);
    const snareEnv = isSnare ? Math.exp(-((beatPos % 1) * 18)) : 0;
    const noise = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const snare =
      (noise * 0.6 + Math.sin(2 * Math.PI * 210 * t) * 0.4) * snareEnv * 0.35;

    // Nappe mélodique Ntcham / Afro-Urbain
    const rootFreq = beatPos < 2 ? 110 : 98; // A2 -> G2
    const padL =
      (Math.sin(2 * Math.PI * rootFreq * t) +
        0.5 * Math.sin(2 * Math.PI * (rootFreq * 1.5) * t)) *
      0.18;
    const padR =
      (Math.sin(2 * Math.PI * (rootFreq * 1.003) * t) +
        0.5 * Math.sin(2 * Math.PI * (rootFreq * 1.25) * t)) *
      0.18;

    const sampleL = Math.max(-0.98, Math.min(0.98, kick + snare + padL));
    const sampleR = Math.max(-0.98, Math.min(0.98, kick + snare + padR));

    view.setInt16(offset, Math.round(sampleL * 32767), true);
    view.setInt16(offset + 2, Math.round(sampleR * 32767), true);
    offset += 4;
  }

  const wavBlob = new Blob([buffer], { type: 'audio/wav' });
  const url = URL.createObjectURL(wavBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeFileName}.wav`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

