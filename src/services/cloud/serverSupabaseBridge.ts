import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Track } from '../../shared/types/domain.types.js';
import { isSafeEntityId } from '../../shared/utils/securitySanitizers.js';
import { getServerEnv } from '../../../server/config/env.js';

let cachedAdminClient: SupabaseClient | null = null;
let cachedPublicClient: SupabaseClient | null = null;

/**
 * Client Supabase côté serveur privilégié (service_role exclusivement depuis l'environnement).
 * Retourne null si les variables d'environnement ne sont pas configurées.
 */
export function getServerSupabaseAdmin(): SupabaseClient | null {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') {
    return null;
  }
  if (cachedAdminClient) return cachedAdminClient;
  const env = getServerEnv();
  if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
    return null;
  }
  cachedAdminClient = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: globalThis.fetch },
  });
  return cachedAdminClient;
}

/**
 * Client Supabase côté serveur en lecture (anon ou service_role selon configuration env).
 * Zéro clé hardcodée dans le code source.
 */
export function getServerSupabase(): SupabaseClient | null {
  const admin = getServerSupabaseAdmin();
  if (admin) return admin;
  if (cachedPublicClient) return cachedPublicClient;
  const env = getServerEnv();
  if (!env.supabaseUrl || !env.supabaseAnonKey) {
    return null;
  }
  cachedPublicClient = createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: globalThis.fetch },
  });
  return cachedPublicClient;
}

export function mapSupabaseRowToTrack(r: Record<string, unknown>): Track {
  const trackId = String(r.app_track_id || r.id);
  const dur = Number(r.duration || 180);
  const dStart = Number(r.drop_start ?? 30);
  const dDuration = Number(r.drop_duration ?? 22);

  return {
    id: trackId,
    title: String(r.title || 'Titre inconnu'),
    artist: String(r.artist || 'Artiste inconnu'),
    featuringArtists:
      Array.isArray(r.featuring_artists) && r.featuring_artists.length > 0
        ? (r.featuring_artists as string[])
        : undefined,
    featuringSplitMode: (r.featuring_split_mode as '70_30' | '50_50') || '70_30',
    album: String(r.album || 'Single'),
    category: String(r.category || 'Ntcham'),
    labelName: String(r.label_name || 'Indépendant'),
    copyrightText: String(r.copyright_text || `© 2026 ${String(r.label_name || 'DROP')}`),
    beatmakerName: String(r.beatmaker_name || r.artist || 'Beatmaker'),
    soundEngineerName: String(r.sound_engineer_name || 'Ingénieur Studio'),
    recordingEngineerName: r.recording_engineer_name ? String(r.recording_engineer_name) : undefined,
    mixingEngineerName: r.mixing_engineer_name
      ? String(r.mixing_engineer_name)
      : r.sound_engineer_name
        ? String(r.sound_engineer_name)
        : undefined,
    masteringEngineerName: r.mastering_engineer_name ? String(r.mastering_engineer_name) : undefined,
    lyricistName: String(r.lyricist_name || r.artist || 'Parolier'),
    isExternalLyricist: Boolean(r.is_external_lyricist),
    isInstrumental: Boolean(r.is_instrumental),
    audioCodec: (r.audio_codec as 'FLAC' | 'OPUS' | 'AAC' | 'WAV') || 'OPUS',
    lufsMasterLevel: Number(r.lufs_master_level ?? -14.0),
    cover: String(r.cover_url || ''),
    artworkType: 'creative_yellow',
    ambientPrimary: String(r.ambient_primary || '#f59e0b'),
    ambientSecondary: String(r.ambient_secondary || '#ef4444'),
    duration: dur,
    dropStart: Math.min(dStart, Math.max(0, dur - 10)),
    dropDuration: Math.min(dDuration, Math.max(5, dur - dStart)),
    baseFreq: 120,
    bpm: r.bpm != null ? Number(r.bpm) : 100,
    trackAnalysis: (r.track_analysis as Track['trackAnalysis']) ?? undefined,
    audioUrl: r.stream_url ? String(r.stream_url) : undefined,
    masterAudioUrl: r.master_audio_url ? String(r.master_audio_url) : undefined,
    audioVariants:
      r.audio_variants && typeof r.audio_variants === 'object'
        ? (r.audio_variants as Track['audioVariants'])
        : undefined,
    realPlays: Number(r.real_plays ?? 0),
    lastActivityAgo: 'Synchronisé Cloud',
    totalListenSeconds: Number(r.total_listen_seconds ?? 0),
    listenSessions: Number(r.listen_sessions ?? 0),
    avgRetentionPct: Number(r.avg_retention_pct ?? 0),
    retention30sPct: 0,
    algoPoints: 0,
    likesCount: Number(r.likes_count ?? 0),
    loopPlaysCount: Number(r.loop_plays_count ?? 0),
    recommendationsCount: Number(r.shares_count ?? 0),
    lyricsOpensCount: 0,
    lyricsSharesCount: 0,
    longevityDays: 1,
    consecutiveLoops: 0,
    baselineRank: 0,
    waveformPeaks: Array.isArray(r.waveform_peaks) ? (r.waveform_peaks as number[]) : [],
    dropContentId: `DROP-CID-${trackId}`,
    isBeatDownloadable: Boolean(r.is_instrumental),
    lyrics: Array.isArray(r.lyrics) ? (r.lyrics as Track['lyrics']) : [],
    releaseStatus: (r.release_status as Track['releaseStatus']) || 'PUBLISHED',
  };
}

export async function fetchSupabaseTracks(includeUnpublished = false): Promise<Track[]> {
  try {
    const sb = getServerSupabase();
    if (!sb) return [];
    let query = sb.from('tracks').select('*').order('created_at', { ascending: false }).limit(500);
    if (!includeUnpublished) {
      query = query.eq('release_status', 'PUBLISHED');
    }
    const { data, error } = await query;
    return !error && Array.isArray(data)
      ? data.map((row) => mapSupabaseRowToTrack(row as Record<string, unknown>))
      : [];
  } catch {
    return [];
  }
}

export async function upsertTrackToSupabase(track: Track): Promise<boolean> {
  try {
    if (!isSafeEntityId(track.id)) return false;
    const sb = getServerSupabaseAdmin();
    if (!sb) return false;
    const payload = {
      app_track_id: track.id,
      title: track.title,
      artist: track.artist,
      featuring_artists: track.featuringArtists || [],
      featuring_split_mode: track.featuringSplitMode || '70_30',
      album: track.album || 'Single',
      category: track.category || 'Ntcham',
      label_name: track.labelName || 'Indépendant',
      copyright_text: track.copyrightText || `© 2026 ${track.labelName || 'DROP'}`,
      beatmaker_name: track.beatmakerName || track.artist,
      sound_engineer_name: track.soundEngineerName || 'Ingénieur Studio',
      recording_engineer_name: track.recordingEngineerName || null,
      mixing_engineer_name: track.mixingEngineerName || null,
      mastering_engineer_name: track.masteringEngineerName || null,
      lyricist_name: track.lyricistName || track.artist,
      is_external_lyricist: Boolean(track.isExternalLyricist),
      is_instrumental: Boolean(track.isInstrumental),
      source_type: 'file',
      stream_url: track.audioUrl || '',
      master_audio_url: track.masterAudioUrl || track.audioUrl || null,
      audio_variants: track.audioVariants || {},
      cover_url: track.cover || null,
      duration: track.duration,
      drop_start: track.dropStart,
      drop_duration: track.dropDuration,
      bpm: track.bpm ?? null,
      waveform_peaks: track.waveformPeaks || [],
      lyrics: track.lyrics || [],
      release_status: track.releaseStatus || 'PUBLISHED',
    };
    const { error } = await sb.from('tracks').upsert(payload, { onConflict: 'app_track_id' });
    return !error;
  } catch {
    return false;
  }
}

/**
 * Suppression paramétrée sécurisée — zéro interpolation dans .or() (immunité PostgREST Injection).
 */
export async function deleteTrackFromSupabase(trackId: string): Promise<boolean> {
  try {
    if (!isSafeEntityId(trackId)) return false;
    const sb = getServerSupabaseAdmin();
    if (!sb) return false;
    const { error } = await sb.from('tracks').delete().eq('app_track_id', trackId);
    return !error;
  } catch {
    return false;
  }
}
