import crypto from 'node:crypto';
import { getServerSupabaseAdmin } from '../../src/services/cloud/serverSupabaseBridge.js';
import {
  sanitizeAndCensorContent,
  type DetectedContentViolation,
} from '../../src/shared/security/contentSanitizerAndCensor.js';
import {
  createSocialCommentReport,
  getAuthorStrikeCount,
  getModerationRules,
  recordModerationDecision,
} from './adminModerationEngine.service.js';

export interface ServerSocialFeedComment {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  body: string;
  voiceNoteUrl?: string;
  voiceDurationSec?: number;
  voiceWaveformPeaks?: number[];
  createdAtLabel: string;
  createdAtIso: string;
  parentId: string | null;
  likedByUserIds: string[];
  awardedPoint: boolean;
  censorApprovedByAdmin?: boolean;
}

const MAX_VOICE_NOTE_DATA_URL_BYTES = 1_400_000;
const SAFE_VOICE_DATA_URL_RE =
  /^data:audio\/(webm|ogg|mp4|mpeg|aac|wav|x-wav|x-m4a|mp3)(?:;\s*codecs=[a-zA-Z0-9._,-]+)?;base64,[A-Za-z0-9+/=]+$/;

const INLINE_VOICE_MIME_TO_EXT: Record<string, string> = {
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/mp4': 'mp4',
  'audio/x-m4a': 'mp4',
  'audio/aac': 'mp4',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
};

async function externalizeInlineVoiceNoteIfPossible(safeVoiceUrl: string): Promise<string> {
  if (!safeVoiceUrl.startsWith('data:audio/')) return safeVoiceUrl;
  const sb = getLiveSb();
  if (!sb) return safeVoiceUrl;
  const commaIdx = safeVoiceUrl.indexOf(',');
  if (commaIdx <= 5) return safeVoiceUrl;
  const header = safeVoiceUrl.slice(5, commaIdx);
  const rawMime = header.split(';')[0].trim().toLowerCase();
  const ext = INLINE_VOICE_MIME_TO_EXT[rawMime];
  if (!ext) return safeVoiceUrl;
  try {
    const buffer = Buffer.from(safeVoiceUrl.slice(commaIdx + 1), 'base64');
    if (buffer.length === 0 || buffer.length > 2_500_000) return safeVoiceUrl;
    const key = `vn_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const storagePath = `voice-notes/${key}.${ext}`;
    const { error } = await sb.storage.from('status_videos').upload(storagePath, buffer, {
      contentType: rawMime,
      upsert: true,
    });
    if (!error) {
      return `/api/feed/voice-notes/${encodeURIComponent(key)}`;
    }
  } catch {
    // Repli transparent sur la Data-URL validée si Storage est indisponible
  }
  return safeVoiceUrl;
}

export function sanitizeVoiceNoteAudioUrl(raw?: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > MAX_VOICE_NOTE_DATA_URL_BYTES) return null;
  if (SAFE_VOICE_DATA_URL_RE.test(trimmed)) return trimmed;
  if (
    (trimmed.startsWith('/api/media/') || trimmed.startsWith('/api/feed/voice-notes/')) &&
    !trimmed.includes('..') &&
    !/[\s<>"'`]/.test(trimmed)
  ) {
    return trimmed;
  }
  return null;
}

function sanitizeVoicePeaks(raw?: unknown): number[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const clean = raw
    .slice(0, 40)
    .map((v) => Number(v))
    .filter((n) => Number.isFinite(n))
    .map((n) => Math.max(0.08, Math.min(1, Number(n.toFixed(2)))));
  return clean.length >= 4 ? clean : undefined;
}

export interface ServerReDropRelay {
  userId: string;
  userName: string;
  userAvatar: string;
  quote?: string;
  relayedAtIso: string;
}

export interface ServerReactSeriesMeta {
  seriesId: string;
  seriesTitle: string;
  episodeNumber: number;
  plannedTotalEpisodes?: number | null;
  episodeTitle?: string;
  contributionType?: 'AUTHOR_EPISODE' | 'COMMUNITY_REPLY';
  rootPostId?: string;
  replyToAuthorName?: string;
}

export interface ServerSocialFeedPost {
  id: string;
  archetype: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  caption: string;
  createdAtIso: string;
  createdAtLabel: string;
  lastBoostedAtIso: string;
  target: Record<string, unknown>;
  captureMode?: string;
  videoIdbKey?: string;
  videoDurationSec?: number;
  series?: ServerReactSeriesMeta;
  likedByUserIds: string[];
  dislikedByUserIds: string[];
  reDroppedByUserIds: string[];
  reDropRelays: ServerReDropRelay[];
  comments: ServerSocialFeedComment[];
  discoveriesCount: number;
  discovererUserIds: string[];
  discovererInitials: string[];
  totalPointsGenerated: number;
  hiddenByModeration?: boolean;
  censorApprovedByAdmin?: boolean;
}

function sanitizeServerSeriesMeta(raw: unknown): ServerReactSeriesMeta | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const seriesId = typeof obj.seriesId === 'string' ? obj.seriesId.trim().slice(0, 64) : '';
  const rawTitle = typeof obj.seriesTitle === 'string' ? obj.seriesTitle.trim().slice(0, 80) : '';
  if (!seriesId || !rawTitle) return undefined;
  const seriesTitle = sanitizeAndCensorContent(rawTitle).publicSafeText;
  const episodeNumber = Math.max(1, Math.min(99, Math.round(Number(obj.episodeNumber) || 1)));
  const plannedTotalEpisodes =
    typeof obj.plannedTotalEpisodes === 'number' && Number.isFinite(obj.plannedTotalEpisodes)
      ? Math.max(episodeNumber, Math.min(99, Math.round(obj.plannedTotalEpisodes)))
      : null;
  const rawEpTitle =
    typeof obj.episodeTitle === 'string' && obj.episodeTitle.trim()
      ? sanitizeAndCensorContent(obj.episodeTitle.trim().slice(0, 72)).publicSafeText
      : undefined;
  const contributionType =
    obj.contributionType === 'COMMUNITY_REPLY'
      ? 'COMMUNITY_REPLY'
      : obj.contributionType === 'AUTHOR_EPISODE'
        ? 'AUTHOR_EPISODE'
        : undefined;
  const rootPostId =
    typeof obj.rootPostId === 'string' && obj.rootPostId.trim()
      ? obj.rootPostId.trim().slice(0, 80)
      : undefined;
  const replyToAuthorName =
    typeof obj.replyToAuthorName === 'string' && obj.replyToAuthorName.trim()
      ? sanitizeAndCensorContent(obj.replyToAuthorName.trim().slice(0, 60)).publicSafeText
      : undefined;
  return {
    seriesId,
    seriesTitle,
    episodeNumber,
    plannedTotalEpisodes,
    ...(rawEpTitle ? { episodeTitle: rawEpTitle } : {}),
    ...(contributionType ? { contributionType } : {}),
    ...(rootPostId ? { rootPostId } : {}),
    ...(replyToAuthorName ? { replyToAuthorName } : {}),
  };
}

export interface ServerUserStatusStory {
  id: string;
  userId: string;
  userName: string;
  userHandle: string;
  userAvatar: string;
  captureMode: string;
  videoIdbKey?: string;
  caption: string;
  durationSec: number;
  target: Record<string, unknown>;
  createdAtIso: string;
  expiresAtIso: string;
  seenByUserIds: string[];
  likedByUserIds: string[];
  dislikedByUserIds: string[];
  reDroppedByUserIds: string[];
}

export type SocialPostReportStatus =
  | 'OPEN'
  | 'DISMISSED'
  | 'POST_REMOVED'
  | 'APPROVED_RESTORED'
  | 'KEEP_CENSORED';

export interface SocialPostReportRecord {
  id: string;
  postId: string;
  reporterUserId: string;
  reporterName: string;
  reasonId: string;
  /** Explication détaillée saisie par le signaleur. */
  reporterExplanation?: string | null;
  /** Portée du signalement : un seul post ou la série entière. */
  reportScope?: 'POST' | 'SERIES';
  seriesId?: string | null;
  status: SocialPostReportStatus;
  adminNote: string | null;
  createdAtIso: string;
  reviewedAtIso: string | null;
  autoHiddenTriggered?: boolean;
  distinctReportersCount?: number;
  authorStrikesCount?: number;
  postSnapshot?: {
    authorId: string;
    authorName: string;
    authorHandle: string;
    caption: string;
    /** Texte brut non censuré réservé exclusivement à l'inspection Admin (jamais exécutable). */
    rawUncensoredCaption?: string | null;
    detectedViolations?: DetectedContentViolation[];
    censorStatus?: 'CENSORED_PENDING_ADMIN' | 'APPROVED_BY_ADMIN' | 'LOCKED_CENSORED' | null;
    archetype: string;
    createdAtIso: string;
    likesCount: number;
    dislikesCount: number;
    commentsCount: number;
    reDropsCount: number;
    recentComments: Array<{
      id: string;
      authorName: string;
      body: string;
      createdAtIso: string;
    }>;
    videoIdbKey?: string;
    videoDurationSec?: number;
    targetTitle: string;
    targetArtist: string;
    hiddenByModeration: boolean;
    allReportsSummary: Array<{
      id: string;
      reporterName: string;
      reasonId: string;
      status: SocialPostReportStatus;
      createdAtIso: string;
    }>;
  } | null;
}

interface CensoredVaultEntry {
  rawText: string;
  censoredText: string;
  detectedItems: DetectedContentViolation[];
  censorStatus: 'CENSORED_PENDING_ADMIN' | 'APPROVED_BY_ADMIN' | 'LOCKED_CENSORED';
}

const hiddenPostIds = new Set<string>();
const censoredRawContentVault = new Map<string, CensoredVaultEntry>();

const memoryPosts = new Map<string, ServerSocialFeedPost>();
const memoryStatuses = new Map<string, ServerUserStatusStory>();
const memoryReports = new Map<string, SocialPostReportRecord>();

function getLiveSb() {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') return null;
  return getServerSupabaseAdmin();
}

function asStringArray(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
}

function mapDbPostRow(row: Record<string, unknown>): ServerSocialFeedPost {
  const createdAtIso = String(row.created_at || new Date().toISOString());
  const rawTarget: Record<string, unknown> =
    row.target && typeof row.target === 'object'
      ? { ...(row.target as Record<string, unknown>) }
      : { kind: 'TRACK', trackId: row.track_id || '', entityName: 'Artiste', title: 'Titre', subtitle: '', genre: '', cover: '' };
  const unpackedSeries = sanitizeServerSeriesMeta(row.series ?? rawTarget.__series);
  if ('__series' in rawTarget) {
    delete rawTarget.__series;
  }
  return {
    id: String(row.id),
    archetype: String(row.archetype || row.post_type || 'TRACK_VINYL'),
    authorId: String(row.author_id || ''),
    authorName: String(row.author_name || 'Auditeur'),
    authorHandle: String(row.author_handle || '@auditeur'),
    authorAvatar: String(row.author_avatar || 'DR'),
    caption: String(row.content || ''),
    createdAtIso,
    createdAtLabel: 'Récemment',
    lastBoostedAtIso: String(row.last_boosted_at || createdAtIso),
    target: rawTarget,
    captureMode: typeof row.capture_mode === 'string' ? row.capture_mode : undefined,
    videoIdbKey: typeof row.video_idb_key === 'string' ? row.video_idb_key : undefined,
    videoDurationSec:
      typeof row.video_duration_sec === 'number' ? row.video_duration_sec : undefined,
    ...(unpackedSeries ? { series: unpackedSeries } : {}),
    likedByUserIds: asStringArray(row.liked_by_user_ids),
    dislikedByUserIds: asStringArray(row.disliked_by_user_ids),
    reDroppedByUserIds: asStringArray(row.re_dropped_by_user_ids),
    reDropRelays: Array.isArray(row.re_drop_relays)
      ? (row.re_drop_relays as ServerReDropRelay[])
      : [],
    comments: Array.isArray(row.comments) ? (row.comments as ServerSocialFeedComment[]) : [],
    discoveriesCount: Math.max(0, Number(row.discoveries_count) || 0),
    discovererUserIds: asStringArray(row.discoverer_user_ids),
    discovererInitials: asStringArray(row.discoverer_initials),
    totalPointsGenerated: Math.max(0, Number(row.total_points_generated) || 0),
  };
}

function mapDbStatusRow(row: Record<string, unknown>): ServerUserStatusStory {
  const nowIso = new Date().toISOString();
  const createdAtIso = String(row.created_at || nowIso);
  return {
    id: String(row.id),
    userId: String(row.user_id || ''),
    userName: String(row.user_name || 'Auditeur'),
    userHandle: String(row.user_handle || '@auditeur'),
    userAvatar: String(row.user_avatar || 'DR'),
    captureMode: String(row.capture_mode || 'DROP_MUSIC_30S'),
    videoIdbKey:
      typeof row.video_idb_key === 'string' && row.video_idb_key
        ? row.video_idb_key
        : typeof row.media_url === 'string' && row.media_url
          ? row.media_url
          : undefined,
    caption: String(row.caption || ''),
    durationSec: Math.max(5, Math.min(30, Number(row.duration_sec) || 30)),
    target:
      row.target && typeof row.target === 'object'
        ? (row.target as Record<string, unknown>)
        : { kind: 'TRACK', trackId: row.track_id || '', entityName: 'Artiste', title: 'Titre', subtitle: '', genre: '', cover: '' },
    createdAtIso,
    expiresAtIso: String(row.expires_at || new Date(Date.now() + 4 * 3_600_000).toISOString()),
    seenByUserIds: asStringArray(row.seen_by_user_ids),
    likedByUserIds: asStringArray(row.liked_by_user_ids),
    dislikedByUserIds: asStringArray(row.disliked_by_user_ids),
    reDroppedByUserIds: asStringArray(row.re_dropped_by_user_ids),
  };
}

export interface PaginatedSocialPostsResult {
  posts: ServerSocialFeedPost[];
  nextCursor: string | null;
  hasMore: boolean;
}

function parseFeedCursor(raw?: string | null): { tsMs: number; iso: string; id: string } | null {
  if (!raw || typeof raw !== 'string') return null;
  const idx = raw.indexOf('|');
  if (idx <= 0) return null;
  const iso = raw.slice(0, idx).trim();
  const id = raw.slice(idx + 1).trim();
  const tsMs = Date.parse(iso);
  if (!Number.isFinite(tsMs) || !id) return null;
  return { tsMs, iso, id };
}

function encodeFeedCursor(post: ServerSocialFeedPost): string {
  return `${post.lastBoostedAtIso}|${post.id}`;
}

export async function listSharedSocialPostsPaginated(
  limit = 40,
  cursor?: string | null
): Promise<PaginatedSocialPostsResult> {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit || 40)));
  const parsed = parseFeedCursor(cursor);
  const sb = getLiveSb();

  if (sb) {
    try {
      let query = sb
        .from('social_posts')
        .select('*')
        .order('last_boosted_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(safeLimit + 1);

      if (parsed) {
        query = query.or(
          `last_boosted_at.lt.${parsed.iso},and(last_boosted_at.eq.${parsed.iso},id.lt.${parsed.id})`
        );
      }

      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        const mapped = (data as Record<string, unknown>[])
          .map(mapDbPostRow)
          .filter((p) => !hiddenPostIds.has(p.id) && !p.hiddenByModeration);
        for (const p of mapped) memoryPosts.set(p.id, p);
        const hasMore = mapped.length > safeLimit;
        const page = hasMore ? mapped.slice(0, safeLimit) : mapped;
        return {
          posts: page,
          hasMore,
          nextCursor: hasMore && page.length > 0 ? encodeFeedCursor(page[page.length - 1]) : null,
        };
      }
    } catch {
      // Fallback mémoire
    }
  }

  const sorted = Array.from(memoryPosts.values())
    .filter((p) => !hiddenPostIds.has(p.id) && !p.hiddenByModeration)
    .sort((a, b) => {
      const diff = Date.parse(b.lastBoostedAtIso) - Date.parse(a.lastBoostedAtIso);
      if (diff !== 0) return diff;
      return b.id.localeCompare(a.id);
    });

  const filtered = parsed
    ? sorted.filter((p) => {
        const ms = Date.parse(p.lastBoostedAtIso);
        return ms < parsed.tsMs || (ms === parsed.tsMs && p.id.localeCompare(parsed.id) < 0);
      })
    : sorted;

  const hasMore = filtered.length > safeLimit;
  const page = hasMore ? filtered.slice(0, safeLimit) : filtered;
  return {
    posts: page,
    hasMore,
    nextCursor: hasMore && page.length > 0 ? encodeFeedCursor(page[page.length - 1]) : null,
  };
}

export async function listSharedSocialPosts(limit = 60): Promise<ServerSocialFeedPost[]> {
  const res = await listSharedSocialPostsPaginated(limit, null);
  return res.posts;
}

export function getSocialPostByIdForAdmin(postId: string): ServerSocialFeedPost | null {
  return memoryPosts.get(postId) ?? null;
}

export async function removeSocialCommentByAdmin(
  postId: string,
  commentId: string
): Promise<boolean> {
  const existing = memoryPosts.get(postId);
  if (!existing) return false;
  const nextComments = existing.comments.filter(
    (c) => c.id !== commentId && c.parentId !== commentId
  );
  if (nextComments.length === existing.comments.length) return false;
  const updated: ServerSocialFeedPost = {
    ...existing,
    comments: nextComments,
  };
  memoryPosts.set(postId, updated);
  const sb = getLiveSb();
  if (sb) {
    try {
      await sb.from('social_posts').update({ comments: nextComments }).eq('id', postId);
    } catch {
      // Non bloquant
    }
  }
  return true;
}

export async function updateSocialCommentCensorByAdmin(
  postId: string,
  commentId: string,
  decision: 'APPROVED_RESTORED' | 'KEEP_CENSORED'
): Promise<boolean> {
  const existing = memoryPosts.get(postId);
  if (!existing) return false;
  const vaultKey = `comment:${postId}:${commentId}`;
  const vaultEntry = censoredRawContentVault.get(vaultKey);
  let found = false;

  const nextComments = existing.comments.map((c) => {
    if (c.id !== commentId) return c;
    found = true;
    if (decision === 'APPROVED_RESTORED' && vaultEntry) {
      vaultEntry.censorStatus = 'APPROVED_BY_ADMIN';
      return {
        ...c,
        body: vaultEntry.rawText,
        censorApprovedByAdmin: true,
      };
    }
    if (vaultEntry) {
      vaultEntry.censorStatus = 'LOCKED_CENSORED';
      return {
        ...c,
        body: vaultEntry.censoredText,
        censorApprovedByAdmin: false,
      };
    }
    return c;
  });

  if (!found) return false;
  memoryPosts.set(postId, { ...existing, comments: nextComments });
  const sb = getLiveSb();
  if (sb) {
    try {
      await sb.from('social_posts').update({ comments: nextComments }).eq('id', postId);
    } catch {
      // Non bloquant
    }
  }
  return true;
}

export async function createSharedSocialPost(params: {
  rawPost: Partial<ServerSocialFeedPost>;
  authUser: { id: string; displayName: string; username?: string | null };
}): Promise<ServerSocialFeedPost> {
  const nowIso = new Date().toISOString();
  const id =
    typeof params.rawPost.id === 'string' && params.rawPost.id.trim().length >= 4
      ? params.rawPost.id.trim().slice(0, 80)
      : `post-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;

  const cleanName = params.authUser.displayName.trim() || 'Auditeur DROP';
  const cleanHandle = params.authUser.username
    ? `@${params.authUser.username.replace(/^@+/, '')}`
    : typeof params.rawPost.authorHandle === 'string' && params.rawPost.authorHandle.startsWith('@')
      ? params.rawPost.authorHandle.slice(0, 32)
      : '@auditeur';

  const rawCaption = String(params.rawPost.caption || '').trim().slice(0, 600);
  const sanitized = sanitizeAndCensorContent(rawCaption);

  const safeSeries = sanitizeServerSeriesMeta(params.rawPost.series);

  const post: ServerSocialFeedPost = {
    id,
    archetype: String(params.rawPost.archetype || 'TRACK_VINYL').slice(0, 32),
    authorId: params.authUser.id,
    authorName: cleanName,
    authorHandle: cleanHandle,
    authorAvatar: String(params.rawPost.authorAvatar || cleanName.slice(0, 2).toUpperCase()).slice(0, 8),
    caption: sanitized.publicSafeText,
    createdAtIso: nowIso,
    createdAtLabel: 'À l’instant',
    lastBoostedAtIso: nowIso,
    target:
      params.rawPost.target && typeof params.rawPost.target === 'object'
        ? params.rawPost.target
        : {},
    captureMode:
      typeof params.rawPost.captureMode === 'string' ? params.rawPost.captureMode : undefined,
    videoIdbKey:
      typeof params.rawPost.videoIdbKey === 'string' ? params.rawPost.videoIdbKey : undefined,
    videoDurationSec:
      typeof params.rawPost.videoDurationSec === 'number'
        ? Math.max(1, Math.min(30, Math.round(params.rawPost.videoDurationSec)))
        : undefined,
    ...(safeSeries ? { series: safeSeries } : {}),
    likedByUserIds: [],
    dislikedByUserIds: [],
    reDroppedByUserIds: [],
    reDropRelays: [],
    comments: [],
    discoveriesCount: 0,
    discovererUserIds: [],
    discovererInitials: [],
    totalPointsGenerated: 0,
  };

  memoryPosts.set(post.id, post);

  // Protocole de sécurité DROP : si un lien ou script a été détecté, on conserve l'original
  // dans le coffre Admin uniquement, le public ne voit que la version chiffrée/floutée,
  // et un signalement automatique est ouvert auprès des Administrateurs.
  if (sanitized.hasViolation) {
    censoredRawContentVault.set(`post:${post.id}`, {
      rawText: sanitized.rawPreservedForAdmin,
      censoredText: sanitized.publicSafeText,
      detectedItems: sanitized.detectedItems,
      censorStatus: 'CENSORED_PENDING_ADMIN',
    });
    const reasonId = sanitized.hasScripts ? 'SCRIPT_DETECTED' : 'LINK_DETECTED';
    await reportSharedSocialPost({
      postId: post.id,
      reporterUserId: 'system-drop-guard',
      reporterName: 'Protocole Sécurité DROP (Auto)',
      reasonId,
    });
    recordModerationDecision({
      actorName: 'Protocole Sécurité DROP',
      automated: true,
      targetType: 'FEED_POST',
      targetId: post.id,
      action: reasonId,
      summary: `${sanitized.detectedItems.length} ${sanitized.hasScripts ? 'script(s)' : 'lien(s)'} neutralisé(s) & chiffré(s) sur publication de ${cleanName} — en attente d'examen Admin.`,
    });
  }

  const sb = getLiveSb();
  if (sb) {
    try {
      await sb.from('social_posts').upsert(
        {
          id: post.id,
          author_id: post.authorId,
          author_name: post.authorName,
          author_handle: post.authorHandle,
          author_avatar: post.authorAvatar,
          post_type: post.archetype,
          archetype: post.archetype,
          track_id: typeof post.target.trackId === 'string' ? post.target.trackId : null,
          content: post.caption,
          media_url: post.videoIdbKey ?? null,
          target: post.series ? { ...post.target, __series: post.series } : post.target,
          capture_mode: post.captureMode ?? null,
          video_idb_key: post.videoIdbKey ?? null,
          video_duration_sec: post.videoDurationSec ?? null,
          likes_count: 0,
          liked_by_user_ids: post.likedByUserIds,
          disliked_by_user_ids: post.dislikedByUserIds,
          re_dropped_by_user_ids: post.reDroppedByUserIds,
          re_drop_relays: post.reDropRelays,
          comments: post.comments,
          discoveries_count: 0,
          discoverer_user_ids: [],
          discoverer_initials: [],
          total_points_generated: 0,
          created_at: post.createdAtIso,
          last_boosted_at: post.lastBoostedAtIso,
        },
        { onConflict: 'id' }
      );
    } catch {
      // Fallback mémoire
    }
  }

  return post;
}

async function loadPostById(postId: string): Promise<ServerSocialFeedPost | null> {
  const sb = getLiveSb();
  if (sb) {
    try {
      const { data } = await sb.from('social_posts').select('*').eq('id', postId).maybeSingle();
      if (data) {
        const mapped = mapDbPostRow(data as Record<string, unknown>);
        memoryPosts.set(mapped.id, mapped);
        return mapped;
      }
    } catch {
      // Fallback mémoire
    }
  }
  return memoryPosts.get(postId) ?? null;
}

export async function reactToSharedSocialPost(params: {
  postId: string;
  actor: { id: string; name: string; handle: string; avatar: string };
  action: 'LIKE' | 'DISLIKE' | 'REDROP' | 'COMMENT' | 'COMMENT_LIKE';
  body?: string;
  voiceNoteUrl?: string;
  voiceDurationSec?: number;
  voiceWaveformPeaks?: number[];
  parentId?: string | null;
  commentId?: string;
  quote?: string;
}): Promise<{ ok: true; post: ServerSocialFeedPost } | { ok: false; error: string }> {
  const existing = await loadPostById(params.postId);
  if (!existing) return { ok: false, error: 'Publication introuvable.' };

  const nowIso = new Date().toISOString();
  const next: ServerSocialFeedPost = {
    ...existing,
    likedByUserIds: [...existing.likedByUserIds],
    dislikedByUserIds: [...existing.dislikedByUserIds],
    reDroppedByUserIds: [...existing.reDroppedByUserIds],
    reDropRelays: [...existing.reDropRelays],
    comments: existing.comments.map((c) => ({ ...c, likedByUserIds: [...c.likedByUserIds] })),
  };

  if (params.action === 'LIKE') {
    const already = next.likedByUserIds.includes(params.actor.id);
    next.likedByUserIds = already
      ? next.likedByUserIds.filter((id) => id !== params.actor.id)
      : [...next.likedByUserIds, params.actor.id];
    if (!already) {
      next.dislikedByUserIds = next.dislikedByUserIds.filter((id) => id !== params.actor.id);
    }
  } else if (params.action === 'DISLIKE') {
    const already = next.dislikedByUserIds.includes(params.actor.id);
    next.dislikedByUserIds = already
      ? next.dislikedByUserIds.filter((id) => id !== params.actor.id)
      : [...next.dislikedByUserIds, params.actor.id];
    if (!already) {
      next.likedByUserIds = next.likedByUserIds.filter((id) => id !== params.actor.id);
    }
  } else if (params.action === 'REDROP') {
    const already = next.reDroppedByUserIds.includes(params.actor.id);
    if (already) {
      next.reDroppedByUserIds = next.reDroppedByUserIds.filter((id) => id !== params.actor.id);
      next.reDropRelays = next.reDropRelays.filter((r) => r.userId !== params.actor.id);
    } else {
      const sanitizedQuote = params.quote?.trim()
        ? sanitizeAndCensorContent(params.quote.trim().slice(0, 180)).publicSafeText
        : undefined;
      next.reDroppedByUserIds.push(params.actor.id);
      next.reDropRelays.push({
        userId: params.actor.id,
        userName: params.actor.name,
        userAvatar: params.actor.avatar,
        quote: sanitizedQuote,
        relayedAtIso: nowIso,
      });
      next.lastBoostedAtIso = nowIso;
    }
  } else if (params.action === 'COMMENT') {
    const rawBody = (params.body || '').trim().slice(0, 400);
    const hasRawVoiceInput = typeof params.voiceNoteUrl === 'string' && params.voiceNoteUrl.trim().length > 0;
    const validatedVoiceInput = hasRawVoiceInput ? sanitizeVoiceNoteAudioUrl(params.voiceNoteUrl) : null;
    if (hasRawVoiceInput && !validatedVoiceInput) {
      return {
        ok: false,
        error: 'Format de note vocale non autorisé ou trop volumineux (audio 30s max).',
      };
    }
    const safeVoiceNoteUrl = validatedVoiceInput
      ? await externalizeInlineVoiceNoteIfPossible(validatedVoiceInput)
      : null;
    if (!rawBody && !safeVoiceNoteUrl) return { ok: false, error: 'Commentaire vide.' };
    const sanitizedComment = rawBody
      ? sanitizeAndCensorContent(rawBody)
      : {
          publicSafeText: '',
          rawPreservedForAdmin: '',
          hasViolation: false,
          hasLinks: false,
          hasScripts: false,
          detectedItems: [],
        };
    let resolvedParentId: string | null = null;
    if (params.parentId) {
      const target = next.comments.find((c) => c.id === params.parentId);
      if (target) resolvedParentId = target.parentId ?? target.id;
    }
    const safeVoiceDurationSec =
      safeVoiceNoteUrl
        ? Math.max(1, Math.min(30, Math.round(Number(params.voiceDurationSec) || 5)))
        : undefined;
    const safeVoicePeaks = safeVoiceNoteUrl ? sanitizeVoicePeaks(params.voiceWaveformPeaks) : undefined;
    const commentId = `c-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
    next.comments.push({
      id: commentId,
      authorId: params.actor.id,
      authorName: params.actor.name,
      authorHandle: params.actor.handle,
      authorAvatar: params.actor.avatar,
      body: sanitizedComment.publicSafeText,
      ...(safeVoiceNoteUrl
        ? {
            voiceNoteUrl: safeVoiceNoteUrl,
            voiceDurationSec: safeVoiceDurationSec,
            ...(safeVoicePeaks ? { voiceWaveformPeaks: safeVoicePeaks } : {}),
          }
        : {}),
      createdAtLabel: 'À l’instant',
      createdAtIso: nowIso,
      parentId: resolvedParentId,
      likedByUserIds: [],
      awardedPoint: params.actor.id !== next.authorId,
    });
    if (sanitizedComment.hasViolation) {
      censoredRawContentVault.set(`comment:${next.id}:${commentId}`, {
        rawText: sanitizedComment.rawPreservedForAdmin,
        censoredText: sanitizedComment.publicSafeText,
        detectedItems: sanitizedComment.detectedItems,
        censorStatus: 'CENSORED_PENDING_ADMIN',
      });
      const reasonId = sanitizedComment.hasScripts ? 'SCRIPT_DETECTED' : 'LINK_DETECTED';
      const targetObj = next.target && typeof next.target === 'object' ? next.target : {};
      createSocialCommentReport({
        postId: next.id,
        commentId,
        commentAuthorId: params.actor.id,
        commentAuthorName: params.actor.name,
        commentBody: sanitizedComment.publicSafeText,
        rawUncensoredBody: sanitizedComment.rawPreservedForAdmin,
        detectedViolations: sanitizedComment.detectedItems,
        postTitle: String(targetObj.title || 'Fil DROP'),
        reporterUserId: 'system-drop-guard',
        reporterName: 'Protocole Sécurité DROP (Auto)',
        reasonId,
      });
      recordModerationDecision({
        actorName: 'Protocole Sécurité DROP',
        automated: true,
        targetType: 'FEED_COMMENT',
        targetId: commentId,
        action: reasonId,
        summary: `${sanitizedComment.detectedItems.length} ${sanitizedComment.hasScripts ? 'script(s)' : 'lien(s)'} chiffré(s) sur commentaire de ${params.actor.name} — signalé aux Admins.`,
      });
    }
  } else if (params.action === 'COMMENT_LIKE' && params.commentId) {
    next.comments = next.comments.map((c) => {
      if (c.id !== params.commentId) return c;
      const already = c.likedByUserIds.includes(params.actor.id);
      return {
        ...c,
        likedByUserIds: already
          ? c.likedByUserIds.filter((id) => id !== params.actor.id)
          : [...c.likedByUserIds, params.actor.id],
      };
    });
  }

  memoryPosts.set(next.id, next);

  const sb = getLiveSb();
  if (sb) {
    try {
      await sb
        .from('social_posts')
        .update({
          likes_count: next.likedByUserIds.length,
          liked_by_user_ids: next.likedByUserIds,
          disliked_by_user_ids: next.dislikedByUserIds,
          re_dropped_by_user_ids: next.reDroppedByUserIds,
          re_drop_relays: next.reDropRelays,
          comments: next.comments,
          last_boosted_at: next.lastBoostedAtIso,
        })
        .eq('id', next.id);
    } catch {
      // Fallback mémoire
    }
  }

  return { ok: true, post: next };
}

export async function deleteSharedSocialPost(params: {
  postId: string;
  actorId: string;
  isAdmin: boolean;
}): Promise<{ ok: true } | { ok: false; statusCode: number; error: string }> {
  const existing = await loadPostById(params.postId);
  if (!existing) return { ok: false, statusCode: 404, error: 'Publication introuvable.' };
  if (!params.isAdmin && existing.authorId !== params.actorId) {
    return { ok: false, statusCode: 403, error: 'Seul l’auteur ou un administrateur peut supprimer cette publication.' };
  }
  memoryPosts.delete(existing.id);
  const sb = getLiveSb();
  if (sb) {
    try {
      await sb.from('social_posts').delete().eq('id', existing.id);
    } catch {
      // Non bloquant
    }
  }
  return { ok: true };
}

export async function reportSharedSocialPost(params: {
  postId: string;
  reporterUserId: string;
  reporterName: string;
  reasonId: string;
  reporterExplanation?: string | null;
  reportScope?: 'POST' | 'SERIES';
  seriesId?: string | null;
}): Promise<SocialPostReportRecord> {
  const nowIso = new Date().toISOString();
  const report: SocialPostReportRecord = {
    id: `frep-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    postId: params.postId,
    reporterUserId: params.reporterUserId,
    reporterName: params.reporterName.trim() || 'Auditeur',
    reasonId: params.reasonId.trim().slice(0, 48) || 'OTHER',
    reporterExplanation: params.reporterExplanation?.trim().slice(0, 500) || null,
    reportScope: params.reportScope === 'SERIES' ? 'SERIES' : 'POST',
    seriesId: params.seriesId?.trim().slice(0, 64) || null,
    status: 'OPEN',
    adminNote: null,
    createdAtIso: nowIso,
    reviewedAtIso: null,
  };
  memoryReports.set(report.id, report);

  // Automatismes DROP : compte les signalements d'utilisateurs distincts (hors garde auto-censure)
  // et masque préventivement dès le seuil configuré
  const distinctReporters = new Set<string>();
  for (const r of memoryReports.values()) {
    if (
      r.postId === params.postId &&
      r.status === 'OPEN' &&
      r.reporterUserId !== 'system-drop-guard'
    ) {
      distinctReporters.add(r.reporterUserId);
    }
  }
  const rules = getModerationRules();
  const effectiveThreshold = rules.zeroToleranceMode ? 1 : rules.autoHideReportThreshold;
  let autoHiddenTriggered = false;
  if (
    params.reporterUserId !== 'system-drop-guard' &&
    distinctReporters.size >= effectiveThreshold &&
    !hiddenPostIds.has(params.postId)
  ) {
    hiddenPostIds.add(params.postId);
    const existingPost = memoryPosts.get(params.postId);
    if (existingPost) {
      memoryPosts.set(params.postId, { ...existingPost, hiddenByModeration: true });
    }
    autoHiddenTriggered = true;
    recordModerationDecision({
      actorName: 'Auto-Modération DROP',
      automated: true,
      targetType: 'FEED_POST',
      targetId: params.postId,
      action: 'AUTO_HIDDEN',
      summary: `Masquage préventif automatique (${distinctReporters.size} signalement(s) distinct(s) >= seuil ${effectiveThreshold})`,
    });
  }
  report.autoHiddenTriggered = autoHiddenTriggered;
  report.distinctReportersCount = distinctReporters.size;

  const sb = getLiveSb();
  if (sb) {
    try {
      const { error } = await sb.from('social_post_reports').insert({
        id: report.id,
        post_id: report.postId,
        reporter_user_id: report.reporterUserId,
        reporter_name: report.reporterName,
        reason_id: report.reasonId,
        reporter_explanation: report.reporterExplanation ?? null,
        report_scope: report.reportScope ?? 'POST',
        series_id: report.seriesId ?? null,
        status: report.status,
        created_at: report.createdAtIso,
      });
      if (error) {
        // Fallback colonnes 0022 si 0024 pas encore appliquée
        await sb.from('social_post_reports').insert({
          id: report.id,
          post_id: report.postId,
          reporter_user_id: report.reporterUserId,
          reporter_name: report.reporterName,
          reason_id: report.reasonId,
          status: report.status,
          created_at: report.createdAtIso,
        });
      }
    } catch {
      // Fallback mémoire
    }
  }
  return report;
}

function enrichReportWithPostContext(
  report: SocialPostReportRecord,
  allReports: SocialPostReportRecord[]
): SocialPostReportRecord {
  const post = memoryPosts.get(report.postId) ?? null;
  const distinct = new Set<string>();
  const relatedReports: Array<{
    id: string;
    reporterName: string;
    reasonId: string;
    status: SocialPostReportStatus;
    createdAtIso: string;
  }> = [];
  for (const r of allReports) {
    if (r.postId === report.postId) {
      relatedReports.push({
        id: r.id,
        reporterName: r.reporterName,
        reasonId: r.reasonId,
        status: r.status,
        createdAtIso: r.createdAtIso,
      });
      if (r.status === 'OPEN') {
        distinct.add(r.reporterUserId);
      }
    }
  }
  const targetObj = post?.target && typeof post.target === 'object' ? post.target : {};
  const vaultEntry = post ? censoredRawContentVault.get(`post:${post.id}`) : undefined;
  return {
    ...report,
    distinctReportersCount: distinct.size,
    authorStrikesCount: post ? getAuthorStrikeCount(post.authorId) : 0,
    postSnapshot: post
      ? {
          authorId: post.authorId,
          authorName: post.authorName,
          authorHandle: post.authorHandle,
          caption: post.caption,
          rawUncensoredCaption: vaultEntry ? vaultEntry.rawText : null,
          detectedViolations: vaultEntry?.detectedItems,
          censorStatus: vaultEntry?.censorStatus ?? null,
          archetype: post.archetype,
          createdAtIso: post.createdAtIso,
          likesCount: post.likedByUserIds.length,
          dislikesCount: post.dislikedByUserIds.length,
          commentsCount: post.comments.length,
          reDropsCount: post.reDroppedByUserIds.length,
          recentComments: post.comments.slice(-10).map((c) => ({
            id: c.id,
            authorName: c.authorName,
            body: c.body,
            createdAtIso: c.createdAtIso,
          })),
          videoIdbKey: post.videoIdbKey,
          videoDurationSec: post.videoDurationSec,
          targetTitle: String(targetObj.title || 'Titre DROP'),
          targetArtist: String(targetObj.entityName || 'Artiste'),
          hiddenByModeration: Boolean(hiddenPostIds.has(post.id) || post.hiddenByModeration),
          allReportsSummary: relatedReports,
        }
      : null,
  };
}

export async function listSocialPostReportsForAdmin(): Promise<SocialPostReportRecord[]> {
  if (memoryPosts.size === 0) {
    await listSharedSocialPosts(120);
  }
  let rawReports: SocialPostReportRecord[] = [];
  const sb = getLiveSb();
  if (sb) {
    try {
      const { data, error } = await sb
        .from('social_post_reports')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(120);
      if (!error && Array.isArray(data)) {
        rawReports = (data as Record<string, unknown>[]).map((r) => ({
          id: String(r.id),
          postId: String(r.post_id),
          reporterUserId: String(r.reporter_user_id),
          reporterName: String(r.reporter_name || 'Auditeur'),
          reasonId: String(r.reason_id || 'OTHER'),
          reporterExplanation:
            typeof r.reporter_explanation === 'string' ? r.reporter_explanation : null,
          reportScope: r.report_scope === 'SERIES' ? 'SERIES' : 'POST',
          seriesId: typeof r.series_id === 'string' ? r.series_id : null,
          status:
            r.status === 'DISMISSED' ||
            r.status === 'POST_REMOVED' ||
            r.status === 'APPROVED_RESTORED' ||
            r.status === 'KEEP_CENSORED'
              ? r.status
              : 'OPEN',
          adminNote: typeof r.admin_note === 'string' ? r.admin_note : null,
          createdAtIso: String(r.created_at || new Date().toISOString()),
          reviewedAtIso: typeof r.reviewed_at === 'string' ? r.reviewed_at : null,
        }));
      }
    } catch {
      // Fallback mémoire
    }
  }
  if (rawReports.length === 0) {
    rawReports = Array.from(memoryReports.values()).sort(
      (a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso)
    );
  }
  return rawReports.map((r) => enrichReportWithPostContext(r, rawReports));
}

export async function resolveSocialPostReportByAdmin(params: {
  reportId: string;
  decision: Exclude<SocialPostReportStatus, 'OPEN'>;
  adminNote?: string;
  reviewerName?: string;
}): Promise<{ ok: true; report: SocialPostReportRecord } | { ok: false; error: string }> {
  const all = await listSocialPostReportsForAdmin();
  const target = all.find((r) => r.id === params.reportId);
  if (!target) return { ok: false, error: 'Signalement introuvable.' };

  const nowIso = new Date().toISOString();
  const updated: SocialPostReportRecord = {
    ...target,
    status: params.decision,
    adminNote: params.adminNote?.trim() || null,
    reviewedAtIso: nowIso,
  };
  memoryReports.set(updated.id, updated);

  if (params.decision === 'POST_REMOVED') {
    hiddenPostIds.delete(updated.postId);
    censoredRawContentVault.delete(`post:${updated.postId}`);
    await deleteSharedSocialPost({
      postId: updated.postId,
      actorId: 'admin',
      isAdmin: true,
    });
  } else if (params.decision === 'APPROVED_RESTORED') {
    // L'Admin a examiné le lien/contenu et autorise son affichage en texte clair
    const vaultEntry = censoredRawContentVault.get(`post:${updated.postId}`);
    const existingPost = memoryPosts.get(updated.postId);
    if (existingPost) {
      const restoredCaption = vaultEntry ? vaultEntry.rawText : existingPost.caption;
      if (vaultEntry) vaultEntry.censorStatus = 'APPROVED_BY_ADMIN';
      hiddenPostIds.delete(updated.postId);
      const nextPost: ServerSocialFeedPost = {
        ...existingPost,
        caption: restoredCaption,
        hiddenByModeration: false,
        censorApprovedByAdmin: true,
      };
      memoryPosts.set(updated.postId, nextPost);
      const sb = getLiveSb();
      if (sb) {
        try {
          await sb.from('social_posts').update({ content: restoredCaption }).eq('id', updated.postId);
        } catch {
          // Non bloquant
        }
      }
    }
  } else if (params.decision === 'KEEP_CENSORED') {
    // L'Admin maintient définitivement la censure chiffrée tout en conservant la publication
    const vaultEntry = censoredRawContentVault.get(`post:${updated.postId}`);
    const existingPost = memoryPosts.get(updated.postId);
    if (vaultEntry && existingPost) {
      vaultEntry.censorStatus = 'LOCKED_CENSORED';
      memoryPosts.set(updated.postId, {
        ...existingPost,
        caption: vaultEntry.censoredText,
        censorApprovedByAdmin: false,
      });
    }
  } else if (params.decision === 'DISMISSED') {
    // Si aucun autre signalement OPEN ne subsiste sur cette publication, lever un éventuel masquage préventif
    const otherOpen = all.some(
      (r) => r.id !== updated.id && r.postId === updated.postId && r.status === 'OPEN'
    );
    if (!otherOpen) {
      hiddenPostIds.delete(updated.postId);
      const existingPost = memoryPosts.get(updated.postId);
      if (existingPost && existingPost.hiddenByModeration) {
        memoryPosts.set(updated.postId, { ...existingPost, hiddenByModeration: false });
      }
    }
  }

  const summary =
    params.decision === 'POST_REMOVED'
      ? `Publication/Vidéo retirée (${updated.reasonId})${updated.adminNote ? ` — ${updated.adminNote}` : ''}`
      : params.decision === 'APPROVED_RESTORED'
        ? `Contenu censuré examiné et affiché sur décision Admin (${updated.reasonId})`
        : params.decision === 'KEEP_CENSORED'
          ? `Lien/script laissé masqué & chiffré sur décision Admin (${updated.reasonId})`
          : `Signalement classé sans suite (${updated.reasonId})`;

  recordModerationDecision({
    actorName: params.reviewerName || 'Admin DROP',
    automated: false,
    targetType: 'FEED_POST',
    targetId: updated.postId,
    action: params.decision,
    summary,
  });

  const sb = getLiveSb();
  if (sb) {
    try {
      await sb
        .from('social_post_reports')
        .update({
          status: updated.status,
          admin_note: updated.adminNote,
          reviewed_at: updated.reviewedAtIso,
        })
        .eq('id', updated.id);
    } catch {
      // Fallback mémoire
    }
  }

  return { ok: true, report: updated };
}

export async function listActiveSharedStatuses(): Promise<ServerUserStatusStory[]> {
  const nowMs = Date.now();
  const sb = getLiveSb();
  if (sb) {
    try {
      const { data, error } = await sb
        .from('user_statuses')
        .select('*')
        .gt('expires_at', new Date(nowMs).toISOString())
        .order('created_at', { ascending: false })
        .limit(60);
      if (!error && Array.isArray(data)) {
        const mapped = (data as Record<string, unknown>[]).map(mapDbStatusRow);
        for (const s of mapped) memoryStatuses.set(s.id, s);
        return mapped;
      }
    } catch {
      // Fallback mémoire
    }
  }
  return Array.from(memoryStatuses.values())
    .filter((s) => Date.parse(s.expiresAtIso) > nowMs)
    .sort((a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso));
}

export async function createSharedStatus(params: {
  rawStatus: Partial<ServerUserStatusStory>;
  authUser: { id: string; displayName: string; username?: string | null };
}): Promise<ServerUserStatusStory> {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAtIso = new Date(nowMs + 4 * 3_600_000).toISOString();
  const id =
    typeof params.rawStatus.id === 'string' && params.rawStatus.id.trim().length >= 4
      ? params.rawStatus.id.trim().slice(0, 80)
      : `st-${nowMs.toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const cleanName = params.authUser.displayName.trim() || 'Auditeur DROP';
  const cleanHandle = params.authUser.username
    ? `@${params.authUser.username.replace(/^@+/, '')}`
    : '@auditeur';

  const sanitizedStatus = sanitizeAndCensorContent(
    String(params.rawStatus.caption || '').trim().slice(0, 280)
  );

  const status: ServerUserStatusStory = {
    id,
    userId: params.authUser.id,
    userName: cleanName,
    userHandle: cleanHandle,
    userAvatar: String(params.rawStatus.userAvatar || cleanName.slice(0, 2).toUpperCase()).slice(0, 8),
    captureMode: String(params.rawStatus.captureMode || 'DROP_MUSIC_30S'),
    videoIdbKey:
      typeof params.rawStatus.videoIdbKey === 'string' ? params.rawStatus.videoIdbKey : undefined,
    caption: sanitizedStatus.publicSafeText,
    durationSec: Math.max(5, Math.min(30, Math.round(Number(params.rawStatus.durationSec) || 30))),
    target:
      params.rawStatus.target && typeof params.rawStatus.target === 'object'
        ? params.rawStatus.target
        : {},
    createdAtIso: nowIso,
    expiresAtIso,
    seenByUserIds: [params.authUser.id],
    likedByUserIds: [],
    dislikedByUserIds: [],
    reDroppedByUserIds: [],
  };

  memoryStatuses.set(status.id, status);

  const sb = getLiveSb();
  if (sb) {
    try {
      await sb.from('user_statuses').upsert(
        {
          id: status.id,
          user_id: status.userId,
          user_name: status.userName,
          user_handle: status.userHandle,
          user_avatar: status.userAvatar,
          capture_mode: status.captureMode,
          video_idb_key: status.videoIdbKey ?? null,
          media_url: status.videoIdbKey ?? '',
          caption: status.caption,
          duration_sec: status.durationSec,
          track_id: typeof status.target.trackId === 'string' ? status.target.trackId : null,
          target: status.target,
          seen_by_user_ids: status.seenByUserIds,
          liked_by_user_ids: status.likedByUserIds,
          disliked_by_user_ids: status.dislikedByUserIds,
          re_dropped_by_user_ids: status.reDroppedByUserIds,
          created_at: status.createdAtIso,
          expires_at: status.expiresAtIso,
        },
        { onConflict: 'id' }
      );
    } catch {
      // Fallback mémoire
    }
  }
  return status;
}

export async function reactToSharedStatus(params: {
  statusId: string;
  actorId: string;
  action: 'SEEN' | 'LIKE' | 'DISLIKE' | 'REDROP';
}): Promise<{ ok: true; status: ServerUserStatusStory } | { ok: false; error: string }> {
  const active = await listActiveSharedStatuses();
  const existing = active.find((s) => s.id === params.statusId) ?? memoryStatuses.get(params.statusId);
  if (!existing) return { ok: false, error: 'Statut introuvable ou expiré.' };

  const next: ServerUserStatusStory = {
    ...existing,
    seenByUserIds: [...existing.seenByUserIds],
    likedByUserIds: [...existing.likedByUserIds],
    dislikedByUserIds: [...existing.dislikedByUserIds],
    reDroppedByUserIds: [...existing.reDroppedByUserIds],
  };

  if (params.action === 'SEEN') {
    if (!next.seenByUserIds.includes(params.actorId)) next.seenByUserIds.push(params.actorId);
  } else if (params.action === 'LIKE') {
    const already = next.likedByUserIds.includes(params.actorId);
    next.likedByUserIds = already
      ? next.likedByUserIds.filter((id) => id !== params.actorId)
      : [...next.likedByUserIds, params.actorId];
    if (!already) next.dislikedByUserIds = next.dislikedByUserIds.filter((id) => id !== params.actorId);
  } else if (params.action === 'DISLIKE') {
    const already = next.dislikedByUserIds.includes(params.actorId);
    next.dislikedByUserIds = already
      ? next.dislikedByUserIds.filter((id) => id !== params.actorId)
      : [...next.dislikedByUserIds, params.actorId];
    if (!already) next.likedByUserIds = next.likedByUserIds.filter((id) => id !== params.actorId);
  } else if (params.action === 'REDROP') {
    const already = next.reDroppedByUserIds.includes(params.actorId);
    next.reDroppedByUserIds = already
      ? next.reDroppedByUserIds.filter((id) => id !== params.actorId)
      : [...next.reDroppedByUserIds, params.actorId];
  }

  memoryStatuses.set(next.id, next);
  const sb = getLiveSb();
  if (sb) {
    try {
      await sb
        .from('user_statuses')
        .update({
          seen_by_user_ids: next.seenByUserIds,
          liked_by_user_ids: next.likedByUserIds,
          disliked_by_user_ids: next.dislikedByUserIds,
          re_dropped_by_user_ids: next.reDroppedByUserIds,
        })
        .eq('id', next.id);
    } catch {
      // Fallback mémoire
    }
  }
  return { ok: true, status: next };
}

export async function deleteSharedStatus(params: {
  statusId: string;
  actorId: string;
  isAdmin: boolean;
}): Promise<{ ok: true } | { ok: false; statusCode: number; error: string }> {
  const active = await listActiveSharedStatuses();
  const existing = active.find((s) => s.id === params.statusId) ?? memoryStatuses.get(params.statusId);
  if (!existing) return { ok: false, statusCode: 404, error: 'Statut introuvable.' };
  if (!params.isAdmin && existing.userId !== params.actorId) {
    return { ok: false, statusCode: 403, error: 'Suppression refusée.' };
  }
  memoryStatuses.delete(existing.id);
  const sb = getLiveSb();
  if (sb) {
    try {
      await sb.from('user_statuses').delete().eq('id', existing.id);
    } catch {
      // Non bloquant
    }
  }
  return { ok: true };
}

export interface UserSeriesPreferencesRecord {
  followedSeriesIds: string[];
  watchedEpisodePostIds: string[];
  updatedAtIso: string;
}

const memorySeriesPrefs = new Map<string, UserSeriesPreferencesRecord>();

export async function getUserSeriesPreferences(
  userId: string
): Promise<UserSeriesPreferencesRecord> {
  const sb = getLiveSb();
  if (sb) {
    try {
      const { data, error } = await sb
        .from('user_series_preferences')
        .select('followed_series_ids, watched_episode_post_ids, updated_at')
        .eq('user_id', userId)
        .maybeSingle();
      if (!error && data) {
        const rec: UserSeriesPreferencesRecord = {
          followedSeriesIds: asStringArray(data.followed_series_ids),
          watchedEpisodePostIds: asStringArray(data.watched_episode_post_ids),
          updatedAtIso: String(data.updated_at || new Date().toISOString()),
        };
        memorySeriesPrefs.set(userId, rec);
        return rec;
      }
    } catch {
      // Fallback mémoire
    }
  }
  return (
    memorySeriesPrefs.get(userId) ?? {
      followedSeriesIds: [],
      watchedEpisodePostIds: [],
      updatedAtIso: new Date().toISOString(),
    }
  );
}

async function persistUserSeriesPreferences(
  userId: string,
  prefs: UserSeriesPreferencesRecord
): Promise<UserSeriesPreferencesRecord> {
  memorySeriesPrefs.set(userId, prefs);
  const sb = getLiveSb();
  if (sb) {
    try {
      await sb.from('user_series_preferences').upsert(
        {
          user_id: userId,
          followed_series_ids: prefs.followedSeriesIds,
          watched_episode_post_ids: prefs.watchedEpisodePostIds,
          updated_at: prefs.updatedAtIso,
        },
        { onConflict: 'user_id' }
      );
    } catch {
      // Non bloquant
    }
  }
  return prefs;
}

export async function toggleUserSeriesFollowInDb(
  userId: string,
  seriesId: string
): Promise<{ isFollowed: boolean; prefs: UserSeriesPreferencesRecord }> {
  const cleanId = seriesId.trim().slice(0, 64);
  const current = await getUserSeriesPreferences(userId);
  const exists = current.followedSeriesIds.includes(cleanId);
  const nextFollowed = exists
    ? current.followedSeriesIds.filter((id) => id !== cleanId)
    : [...current.followedSeriesIds.slice(-120), cleanId];
  const saved = await persistUserSeriesPreferences(userId, {
    ...current,
    followedSeriesIds: nextFollowed,
    updatedAtIso: new Date().toISOString(),
  });
  return { isFollowed: !exists, prefs: saved };
}

export async function markUserSeriesEpisodeWatchedInDb(
  userId: string,
  postId: string
): Promise<UserSeriesPreferencesRecord> {
  const cleanPostId = postId.trim().slice(0, 80);
  const current = await getUserSeriesPreferences(userId);
  if (!cleanPostId || current.watchedEpisodePostIds.includes(cleanPostId)) {
    return current;
  }
  return persistUserSeriesPreferences(userId, {
    ...current,
    watchedEpisodePostIds: [...current.watchedEpisodePostIds.slice(-240), cleanPostId],
    updatedAtIso: new Date().toISOString(),
  });
}

export async function editSharedSocialPost(params: {
  postId: string;
  actorId: string;
  isAdmin: boolean;
  caption?: string;
  episodeTitle?: string | null;
}): Promise<
  { ok: true; post: ServerSocialFeedPost } | { ok: false; statusCode: number; error: string }
> {
  const existing = await loadPostById(params.postId);
  if (!existing) return { ok: false, statusCode: 404, error: 'Publication introuvable.' };
  if (!params.isAdmin && existing.authorId !== params.actorId) {
    return {
      ok: false,
      statusCode: 403,
      error: 'Seul l’auteur ou un administrateur peut modifier cette publication.',
    };
  }
  const nextCaption =
    typeof params.caption === 'string'
      ? sanitizeAndCensorContent(params.caption.trim().slice(0, 600)).publicSafeText
      : existing.caption;
  let nextSeries = existing.series;
  if (nextSeries && params.episodeTitle !== undefined) {
    const cleanEpTitle = params.episodeTitle
      ? sanitizeAndCensorContent(params.episodeTitle.trim().slice(0, 72)).publicSafeText
      : undefined;
    nextSeries = { ...nextSeries, episodeTitle: cleanEpTitle };
  }
  const updated: ServerSocialFeedPost = {
    ...existing,
    caption: nextCaption,
    ...(nextSeries ? { series: nextSeries } : {}),
  };
  memoryPosts.set(updated.id, updated);
  const sb = getLiveSb();
  if (sb) {
    try {
      await sb
        .from('social_posts')
        .update({
          content: updated.caption,
          target: updated.series ? { ...updated.target, __series: updated.series } : updated.target,
        })
        .eq('id', updated.id);
    } catch {
      // Non bloquant
    }
  }
  return { ok: true, post: updated };
}

export async function updateSharedSeriesMetadata(params: {
  seriesId: string;
  actorId: string;
  isAdmin: boolean;
  seriesTitle?: string;
  plannedTotalEpisodes?: number | null;
}): Promise<{ ok: true; updatedCount: number } | { ok: false; statusCode: number; error: string }> {
  const allPosts = await listSharedSocialPosts(120);
  const episodes = allPosts.filter((p) => p.series?.seriesId === params.seriesId);
  if (episodes.length === 0) {
    return { ok: false, statusCode: 404, error: 'Série introuvable.' };
  }
  if (!params.isAdmin && episodes.some((p) => p.authorId !== params.actorId)) {
    return { ok: false, statusCode: 403, error: 'Modification de cette série refusée.' };
  }
  const cleanTitle = params.seriesTitle?.trim()
    ? sanitizeAndCensorContent(params.seriesTitle.trim().slice(0, 80)).publicSafeText
    : undefined;
  const sb = getLiveSb();
  for (const ep of episodes) {
    if (!ep.series) continue;
    const nextSeries: ServerReactSeriesMeta = {
      ...ep.series,
      ...(cleanTitle ? { seriesTitle: cleanTitle } : {}),
      ...(params.plannedTotalEpisodes !== undefined
        ? {
            plannedTotalEpisodes:
              params.plannedTotalEpisodes === null
                ? null
                : Math.max(ep.series.episodeNumber, Math.min(99, Math.round(params.plannedTotalEpisodes))),
          }
        : {}),
    };
    const nextEp: ServerSocialFeedPost = { ...ep, series: nextSeries };
    memoryPosts.set(nextEp.id, nextEp);
    if (sb) {
      try {
        await sb
          .from('social_posts')
          .update({ target: { ...nextEp.target, __series: nextSeries } })
          .eq('id', nextEp.id);
      } catch {
        // Non bloquant
      }
    }
  }
  return { ok: true, updatedCount: episodes.length };
}

export async function deleteSharedSeries(params: {
  seriesId: string;
  actorId: string;
  isAdmin: boolean;
}): Promise<{ ok: true; deletedCount: number } | { ok: false; statusCode: number; error: string }> {
  const allPosts = await listSharedSocialPosts(120);
  const episodes = allPosts.filter((p) => p.series?.seriesId === params.seriesId);
  if (episodes.length === 0) {
    return { ok: false, statusCode: 404, error: 'Série introuvable.' };
  }
  if (!params.isAdmin && episodes.some((p) => p.authorId !== params.actorId)) {
    return { ok: false, statusCode: 403, error: 'Suppression de cette série refusée.' };
  }
  const sb = getLiveSb();
  for (const ep of episodes) {
    memoryPosts.delete(ep.id);
    if (sb) {
      try {
        await sb.from('social_posts').delete().eq('id', ep.id);
      } catch {
        // Non bloquant
      }
    }
  }
  return { ok: true, deletedCount: episodes.length };
}

export async function listAllSocialPostsForAdmin(limit = 120): Promise<ServerSocialFeedPost[]> {
  const sb = getLiveSb();
  if (sb) {
    try {
      const { data, error } = await sb
        .from('social_posts')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(Math.max(1, Math.min(200, limit)));
      if (!error && Array.isArray(data)) {
        const mapped = (data as Record<string, unknown>[]).map((row) => {
          const post = mapDbPostRow(row);
          if (hiddenPostIds.has(post.id)) post.hiddenByModeration = true;
          memoryPosts.set(post.id, post);
          return post;
        });
        return mapped;
      }
    } catch {
      // Fallback mémoire
    }
  }
  return Array.from(memoryPosts.values())
    .map((p) => (hiddenPostIds.has(p.id) ? { ...p, hiddenByModeration: true } : p))
    .sort((a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso))
    .slice(0, limit);
}

export async function togglePostModerationVisibilityByAdmin(
  postId: string,
  hidden: boolean
): Promise<boolean> {
  const post = await loadPostById(postId);
  if (!post) return false;
  if (hidden) hiddenPostIds.add(postId);
  else hiddenPostIds.delete(postId);
  memoryPosts.set(postId, { ...post, hiddenByModeration: hidden });
  return true;
}

export async function listUserSubmittedPostReports(
  userId: string
): Promise<SocialPostReportRecord[]> {
  const all = await listSocialPostReportsForAdmin();
  return all.filter((r) => r.reporterUserId === userId);
}

export function resetSocialFeedServerForTests(): void {
  memoryPosts.clear();
  memoryStatuses.clear();
  memoryReports.clear();
  memorySeriesPrefs.clear();
  hiddenPostIds.clear();
  censoredRawContentVault.clear();
}
