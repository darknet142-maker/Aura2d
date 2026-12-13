import crypto from 'node:crypto';
import { getServerSupabaseAdmin } from '../../src/services/cloud/serverSupabaseBridge.js';
import {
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
  createdAtLabel: string;
  createdAtIso: string;
  parentId: string | null;
  likedByUserIds: string[];
  awardedPoint: boolean;
}

export interface ServerReDropRelay {
  userId: string;
  userName: string;
  userAvatar: string;
  quote?: string;
  relayedAtIso: string;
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

export interface SocialPostReportRecord {
  id: string;
  postId: string;
  reporterUserId: string;
  reporterName: string;
  reasonId: string;
  status: 'OPEN' | 'DISMISSED' | 'POST_REMOVED';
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
    archetype: string;
    videoIdbKey?: string;
    videoDurationSec?: number;
    targetTitle: string;
    targetArtist: string;
    hiddenByModeration: boolean;
  } | null;
}

const hiddenPostIds = new Set<string>();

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
    target:
      row.target && typeof row.target === 'object'
        ? (row.target as Record<string, unknown>)
        : { kind: 'TRACK', trackId: row.track_id || '', entityName: 'Artiste', title: 'Titre', subtitle: '', genre: '', cover: '' },
    captureMode: typeof row.capture_mode === 'string' ? row.capture_mode : undefined,
    videoIdbKey: typeof row.video_idb_key === 'string' ? row.video_idb_key : undefined,
    videoDurationSec:
      typeof row.video_duration_sec === 'number' ? row.video_duration_sec : undefined,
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

export async function listSharedSocialPosts(limit = 60): Promise<ServerSocialFeedPost[]> {
  const safeLimit = Math.max(1, Math.min(120, limit));
  const sb = getLiveSb();
  if (sb) {
    try {
      const { data, error } = await sb
        .from('social_posts')
        .select('*')
        .order('last_boosted_at', { ascending: false })
        .limit(safeLimit);
      if (!error && Array.isArray(data)) {
        const mapped = (data as Record<string, unknown>[]).map(mapDbPostRow);
        for (const p of mapped) memoryPosts.set(p.id, p);
        return mapped.filter((p) => !hiddenPostIds.has(p.id) && !p.hiddenByModeration);
      }
    } catch {
      // Fallback mémoire
    }
  }
  return Array.from(memoryPosts.values())
    .filter((p) => !hiddenPostIds.has(p.id) && !p.hiddenByModeration)
    .sort((a, b) => Date.parse(b.lastBoostedAtIso) - Date.parse(a.lastBoostedAtIso))
    .slice(0, safeLimit);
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

  const post: ServerSocialFeedPost = {
    id,
    archetype: String(params.rawPost.archetype || 'TRACK_VINYL').slice(0, 32),
    authorId: params.authUser.id,
    authorName: cleanName,
    authorHandle: cleanHandle,
    authorAvatar: String(params.rawPost.authorAvatar || cleanName.slice(0, 2).toUpperCase()).slice(0, 8),
    caption: String(params.rawPost.caption || '').trim().slice(0, 600),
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
          target: post.target,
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
      next.reDroppedByUserIds.push(params.actor.id);
      next.reDropRelays.push({
        userId: params.actor.id,
        userName: params.actor.name,
        userAvatar: params.actor.avatar,
        quote: params.quote?.trim() ? params.quote.trim().slice(0, 180) : undefined,
        relayedAtIso: nowIso,
      });
      next.lastBoostedAtIso = nowIso;
    }
  } else if (params.action === 'COMMENT') {
    const cleanBody = (params.body || '').trim().slice(0, 400);
    if (!cleanBody) return { ok: false, error: 'Commentaire vide.' };
    let resolvedParentId: string | null = null;
    if (params.parentId) {
      const target = next.comments.find((c) => c.id === params.parentId);
      if (target) resolvedParentId = target.parentId ?? target.id;
    }
    next.comments.push({
      id: `c-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      authorId: params.actor.id,
      authorName: params.actor.name,
      authorHandle: params.actor.handle,
      authorAvatar: params.actor.avatar,
      body: cleanBody,
      createdAtLabel: 'À l’instant',
      createdAtIso: nowIso,
      parentId: resolvedParentId,
      likedByUserIds: [],
      awardedPoint: params.actor.id !== next.authorId,
    });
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
}): Promise<SocialPostReportRecord> {
  const nowIso = new Date().toISOString();
  const report: SocialPostReportRecord = {
    id: `frep-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    postId: params.postId,
    reporterUserId: params.reporterUserId,
    reporterName: params.reporterName.trim() || 'Auditeur',
    reasonId: params.reasonId.trim().slice(0, 48) || 'OTHER',
    status: 'OPEN',
    adminNote: null,
    createdAtIso: nowIso,
    reviewedAtIso: null,
  };
  memoryReports.set(report.id, report);

  // Automatismes DROP : compte les signalements distincts et masque préventivement dès le seuil configuré
  const distinctReporters = new Set<string>();
  for (const r of memoryReports.values()) {
    if (r.postId === params.postId && r.status === 'OPEN') {
      distinctReporters.add(r.reporterUserId);
    }
  }
  const rules = getModerationRules();
  const effectiveThreshold = rules.zeroToleranceMode ? 1 : rules.autoHideReportThreshold;
  let autoHiddenTriggered = false;
  if (distinctReporters.size >= effectiveThreshold && !hiddenPostIds.has(params.postId)) {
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
      await sb.from('social_post_reports').insert({
        id: report.id,
        post_id: report.postId,
        reporter_user_id: report.reporterUserId,
        reporter_name: report.reporterName,
        reason_id: report.reasonId,
        status: report.status,
        created_at: report.createdAtIso,
      });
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
  for (const r of allReports) {
    if (r.postId === report.postId && r.status === 'OPEN') {
      distinct.add(r.reporterUserId);
    }
  }
  const targetObj = post?.target && typeof post.target === 'object' ? post.target : {};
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
          archetype: post.archetype,
          videoIdbKey: post.videoIdbKey,
          videoDurationSec: post.videoDurationSec,
          targetTitle: String(targetObj.title || 'Titre DROP'),
          targetArtist: String(targetObj.entityName || 'Artiste'),
          hiddenByModeration: Boolean(hiddenPostIds.has(post.id) || post.hiddenByModeration),
        }
      : null,
  };
}

export async function listSocialPostReportsForAdmin(): Promise<SocialPostReportRecord[]> {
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
          status:
            r.status === 'DISMISSED' || r.status === 'POST_REMOVED' ? r.status : 'OPEN',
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
  decision: 'DISMISSED' | 'POST_REMOVED';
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
    await deleteSharedSocialPost({
      postId: updated.postId,
      actorId: 'admin',
      isAdmin: true,
    });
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

  recordModerationDecision({
    actorName: params.reviewerName || 'Admin DROP',
    automated: false,
    targetType: 'FEED_POST',
    targetId: updated.postId,
    action: params.decision,
    summary:
      params.decision === 'POST_REMOVED'
        ? `Publication/Vidéo retirée (${updated.reasonId})${updated.adminNote ? ` — ${updated.adminNote}` : ''}`
        : `Signalement classé sans suite (${updated.reasonId})`,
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

  const status: ServerUserStatusStory = {
    id,
    userId: params.authUser.id,
    userName: cleanName,
    userHandle: cleanHandle,
    userAvatar: String(params.rawStatus.userAvatar || cleanName.slice(0, 2).toUpperCase()).slice(0, 8),
    captureMode: String(params.rawStatus.captureMode || 'DROP_MUSIC_30S'),
    videoIdbKey:
      typeof params.rawStatus.videoIdbKey === 'string' ? params.rawStatus.videoIdbKey : undefined,
    caption: String(params.rawStatus.caption || '').trim().slice(0, 280),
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

export function resetSocialFeedServerForTests(): void {
  memoryPosts.clear();
  memoryStatuses.clear();
  memoryReports.clear();
  hiddenPostIds.clear();
}
