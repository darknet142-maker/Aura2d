/**
 * Service serveur de la plateforme vidéo OVIO (Clips musicaux & contenus vidéo rattachés à DROP)
 * Conçu de façon totalement découplée pour permettre une séparation autonome DROP / OVIO ultérieure.
 * Inclut la gestion complète des droits d'auteur (ISRC, ayants droit, répartitions, DMCA / BUGADA).
 */
import {
  getServerSupabase,
  getServerSupabaseAdmin,
} from '../../src/services/cloud/serverSupabaseBridge.js';

export type OvioVideoCategory =
  | 'CLIPS_OFFICIELS'
  | 'SESSIONS_LIVE'
  | 'FREESTYLES'
  | 'MAKING_OF'
  | 'INTERVIEWS'
  | 'SHORTS';

export type OvioCopyrightStatus =
  | 'VERIFIED'
  | 'PENDING_REVIEW'
  | 'DISPUTED'
  | 'DEMONETIZED'
  | 'TAKEDOWN';

export type OvioLicenseType =
  | 'EXCLUSIVE_DROP_OVIO'
  | 'STANDARD_ARTIST'
  | 'LABEL_DISTRIBUTION'
  | 'CREATIVE_COMMONS';

export type OvioVideoStatus = 'PUBLISHED' | 'PENDING' | 'SUSPENDED' | 'ARCHIVED';

export interface OvioRightsSplits {
  artistPct: number;
  directorPct: number;
  labelPct: number;
  bugadaPct: number;
}

export interface ServerOvioVideo {
  id: string;
  contentId: string;
  title: string;
  artistName: string;
  featuringArtists: string[];
  category: OvioVideoCategory;
  description: string;
  videoUrl: string;
  videoUrlHd: string | null;
  videoUrl4k: string | null;
  thumbnailUrl: string;
  durationSeconds: number;
  aspectRatio: '16:9' | '9:16';
  linkedTrackId: string | null;
  releaseYear: number;
  tags: string[];
  isPremiumOnly: boolean;
  copyrightStatus: OvioCopyrightStatus;
  copyrightHolder: string;
  directorName: string;
  producerName: string;
  labelName: string;
  isrcCode: string;
  licenseType: OvioLicenseType;
  territory: string;
  rightsSplits: OvioRightsSplits;
  monetizationEnabled: boolean;
  realViews: number;
  realLikes: number;
  realShares: number;
  watchSecondsTotal: number;
  status: OvioVideoStatus;
  submittedByUserId: string | null;
  submittedByPartnerId: string | null;
  publishedAtIso: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type OvioClaimReason =
  | 'UNLICENSED_AUDIO'
  | 'UNAUTHORIZED_VIDEO_COPY'
  | 'DIRECTOR_PRODUCER_RIGHTS'
  | 'IMPERSONATION'
  | 'OTHER';

export type OvioClaimStatus =
  | 'OPEN'
  | 'UNDER_REVIEW'
  | 'UPHELD_TAKEDOWN'
  | 'UPHELD_DEMONETIZED'
  | 'REJECTED';

export interface ServerOvioCopyrightClaim {
  id: string;
  videoId: string;
  claimantName: string;
  claimantContact: string;
  claimantRole: 'RIGHTS_HOLDER' | 'ARTIST' | 'LABEL' | 'DIRECTOR' | 'BUGADA' | 'LISTENER';
  reason: OvioClaimReason;
  timestampRef: string | null;
  evidenceDetails: string;
  status: OvioClaimStatus;
  adminResolutionNote: string | null;
  resolvedBy: string | null;
  createdAtIso: string;
  resolvedAtIso: string | null;
}

export interface ServerOvioComment {
  id: string;
  videoId: string;
  userId: string;
  authorName: string;
  authorIsVerified: boolean;
  body: string;
  createdAtIso: string;
}

const memoryVideos = new Map<string, ServerOvioVideo>();
const memoryClaims = new Map<string, ServerOvioCopyrightClaim>();
const memoryComments = new Map<string, ServerOvioComment[]>();
const memoryLikedByUser = new Map<string, Set<string>>();
const recentViewDedupe = new Map<string, number>();

export function resetOvioPlatformForTests(): void {
  memoryVideos.clear();
  memoryClaims.clear();
  memoryComments.clear();
  memoryLikedByUser.clear();
  recentViewDedupe.clear();
}

function getLiveSupabase() {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') return null;
  return getServerSupabaseAdmin() ?? getServerSupabase();
}

export function generateOvioContentId(artistName: string, year: number = 2026): string {
  const clean = artistName
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4)
    .padEnd(4, 'X');
  const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `OVIO-GA-${year}-${clean}-${suffix}`;
}

function normalizeRightsSplits(input?: Partial<OvioRightsSplits>): OvioRightsSplits {
  const artistPct = Math.max(0, Math.min(100, Math.round(input?.artistPct ?? 45)));
  const directorPct = Math.max(0, Math.min(100, Math.round(input?.directorPct ?? 20)));
  const labelPct = Math.max(0, Math.min(100, Math.round(input?.labelPct ?? 23)));
  const bugadaPct = Math.max(0, Math.min(100, Math.round(input?.bugadaPct ?? 12)));
  const sum = artistPct + directorPct + labelPct + bugadaPct;
  if (sum === 100) {
    return { artistPct, directorPct, labelPct, bugadaPct };
  }
  if (sum <= 0) {
    return { artistPct: 45, directorPct: 20, labelPct: 23, bugadaPct: 12 };
  }
  const scaledArtist = Math.round((artistPct / sum) * 100);
  const scaledDirector = Math.round((directorPct / sum) * 100);
  const scaledBugada = Math.round((bugadaPct / sum) * 100);
  const scaledLabel = Math.max(0, 100 - scaledArtist - scaledDirector - scaledBugada);
  return {
    artistPct: scaledArtist,
    directorPct: scaledDirector,
    labelPct: scaledLabel,
    bugadaPct: scaledBugada,
  };
}

function mapSupabaseVideoRow(row: Record<string, unknown>): ServerOvioVideo {
  const rawSplits =
    row.rights_splits && typeof row.rights_splits === 'object'
      ? (row.rights_splits as Partial<OvioRightsSplits>)
      : undefined;

  return {
    id: String(row.id),
    contentId: String(row.content_id || `OVIO-GA-${String(row.id).slice(-6).toUpperCase()}`),
    title: String(row.title || 'Vidéo sans titre'),
    artistName: String(row.artist_name || 'Artiste'),
    featuringArtists: Array.isArray(row.featuring_artists)
      ? row.featuring_artists.map(String)
      : [],
    category: (row.category as OvioVideoCategory) || 'CLIPS_OFFICIELS',
    description: typeof row.description === 'string' ? row.description : '',
    videoUrl: String(row.video_url || ''),
    videoUrlHd: typeof row.video_url_hd === 'string' ? row.video_url_hd : null,
    videoUrl4k: typeof row.video_url_4k === 'string' ? row.video_url_4k : null,
    thumbnailUrl: typeof row.thumbnail_url === 'string' ? row.thumbnail_url : '',
    durationSeconds: Math.max(0, Math.floor(Number(row.duration_seconds) || 0)),
    aspectRatio: row.aspect_ratio === '9:16' ? '9:16' : '16:9',
    linkedTrackId: typeof row.linked_track_id === 'string' ? row.linked_track_id : null,
    releaseYear: Math.max(1980, Math.min(2100, Number(row.release_year) || 2026)),
    tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
    isPremiumOnly: Boolean(row.is_premium_only),
    copyrightStatus: (row.copyright_status as OvioCopyrightStatus) || 'VERIFIED',
    copyrightHolder: typeof row.copyright_holder === 'string' ? row.copyright_holder : '',
    directorName: typeof row.director_name === 'string' ? row.director_name : '',
    producerName: typeof row.producer_name === 'string' ? row.producer_name : '',
    labelName: typeof row.label_name === 'string' ? row.label_name : '',
    isrcCode: typeof row.isrc_code === 'string' ? row.isrc_code : '',
    licenseType: (row.license_type as OvioLicenseType) || 'EXCLUSIVE_DROP_OVIO',
    territory:
      typeof row.territory === 'string' && row.territory
        ? row.territory
        : 'Monde (Priorité Gabon / CEMAC)',
    rightsSplits: normalizeRightsSplits(rawSplits),
    monetizationEnabled: row.monetization_enabled !== false,
    realViews: Math.max(0, Math.floor(Number(row.real_views) || 0)),
    realLikes: Math.max(0, Math.floor(Number(row.real_likes) || 0)),
    realShares: Math.max(0, Math.floor(Number(row.real_shares) || 0)),
    watchSecondsTotal: Math.max(0, Math.floor(Number(row.watch_seconds_total) || 0)),
    status: (row.status as OvioVideoStatus) || 'PUBLISHED',
    submittedByUserId: typeof row.submitted_by_user_id === 'string' ? row.submitted_by_user_id : null,
    submittedByPartnerId:
      typeof row.submitted_by_partner_id === 'string' ? row.submitted_by_partner_id : null,
    publishedAtIso: String(row.published_at || new Date().toISOString()),
    createdAtIso: String(row.created_at || new Date().toISOString()),
    updatedAtIso: String(row.updated_at || new Date().toISOString()),
  };
}

function mapSupabaseClaimRow(row: Record<string, unknown>): ServerOvioCopyrightClaim {
  return {
    id: String(row.id),
    videoId: String(row.video_id),
    claimantName: String(row.claimant_name || 'Ayant droit'),
    claimantContact: String(row.claimant_contact || ''),
    claimantRole: (row.claimant_role as ServerOvioCopyrightClaim['claimantRole']) || 'RIGHTS_HOLDER',
    reason: (row.reason as OvioClaimReason) || 'OTHER',
    timestampRef: typeof row.timestamp_ref === 'string' ? row.timestamp_ref : null,
    evidenceDetails: String(row.evidence_details || ''),
    status: (row.status as OvioClaimStatus) || 'OPEN',
    adminResolutionNote:
      typeof row.admin_resolution_note === 'string' ? row.admin_resolution_note : null,
    resolvedBy: typeof row.resolved_by === 'string' ? row.resolved_by : null,
    createdAtIso: String(row.created_at || new Date().toISOString()),
    resolvedAtIso: typeof row.resolved_at === 'string' ? row.resolved_at : null,
  };
}

function mapSupabaseCommentRow(row: Record<string, unknown>): ServerOvioComment {
  return {
    id: String(row.id),
    videoId: String(row.video_id),
    userId: String(row.user_id),
    authorName: String(row.author_name || 'Auditeur'),
    authorIsVerified: Boolean(row.author_is_verified),
    body: String(row.body || ''),
    createdAtIso: String(row.created_at || new Date().toISOString()),
  };
}

export async function listOvioVideos(options?: {
  includeAllForAdmin?: boolean;
  category?: OvioVideoCategory | 'ALL';
}): Promise<ServerOvioVideo[]> {
  const merged = new Map<string, ServerOvioVideo>();
  for (const v of memoryVideos.values()) {
    merged.set(v.id, v);
  }

  const sb = getLiveSupabase();
  if (sb) {
    try {
      let query = sb.from('ovio_videos').select('*').order('published_at', { ascending: false }).limit(200);
      if (!options?.includeAllForAdmin) {
        query = query.eq('status', 'PUBLISHED').neq('copyright_status', 'TAKEDOWN');
      }
      const { data } = await query;
      if (Array.isArray(data)) {
        for (const row of data) {
          const mapped = mapSupabaseVideoRow(row as Record<string, unknown>);
          merged.set(mapped.id, mapped);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }

  return Array.from(merged.values())
    .filter((v) => {
      if (!options?.includeAllForAdmin && (v.status !== 'PUBLISHED' || v.copyrightStatus === 'TAKEDOWN')) {
        return false;
      }
      if (options?.category && options.category !== 'ALL' && v.category !== options.category) {
        return false;
      }
      return true;
    })
    .sort((a, b) => Date.parse(b.publishedAtIso) - Date.parse(a.publishedAtIso));
}

export interface CreateOvioVideoInput {
  title: string;
  artistName: string;
  featuringArtists?: string[];
  category: OvioVideoCategory;
  description?: string;
  videoUrl: string;
  videoUrlHd?: string | null;
  videoUrl4k?: string | null;
  thumbnailUrl?: string;
  durationSeconds?: number;
  aspectRatio?: '16:9' | '9:16';
  linkedTrackId?: string | null;
  releaseYear?: number;
  tags?: string[];
  isPremiumOnly?: boolean;
  copyrightHolder: string;
  directorName?: string;
  producerName?: string;
  labelName?: string;
  isrcCode?: string;
  licenseType?: OvioLicenseType;
  territory?: string;
  rightsSplits?: Partial<OvioRightsSplits>;
  status?: OvioVideoStatus;
  submittedByUserId?: string | null;
  submittedByPartnerId?: string | null;
}

export async function createOvioVideo(input: CreateOvioVideoInput): Promise<ServerOvioVideo> {
  const nowIso = new Date().toISOString();
  const id = `ovio-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const releaseYear = input.releaseYear ?? new Date().getFullYear();
  const splits = normalizeRightsSplits(input.rightsSplits);

  const video: ServerOvioVideo = {
    id,
    contentId: generateOvioContentId(input.artistName, releaseYear),
    title: input.title.trim(),
    artistName: input.artistName.trim(),
    featuringArtists: (input.featuringArtists || []).map((s) => s.trim()).filter(Boolean),
    category: input.category,
    description: (input.description || '').trim(),
    videoUrl: input.videoUrl.trim(),
    videoUrlHd: input.videoUrlHd?.trim() || null,
    videoUrl4k: input.videoUrl4k?.trim() || null,
    thumbnailUrl: (input.thumbnailUrl || '').trim(),
    durationSeconds: Math.max(0, Math.floor(input.durationSeconds ?? 0)),
    aspectRatio: input.aspectRatio === '9:16' ? '9:16' : '16:9',
    linkedTrackId: input.linkedTrackId?.trim() || null,
    releaseYear,
    tags: (input.tags || []).map((t) => t.trim()).filter(Boolean),
    isPremiumOnly: Boolean(input.isPremiumOnly),
    copyrightStatus: input.status === 'PENDING' ? 'PENDING_REVIEW' : 'VERIFIED',
    copyrightHolder: input.copyrightHolder.trim() || input.artistName.trim(),
    directorName: (input.directorName || '').trim(),
    producerName: (input.producerName || '').trim(),
    labelName: (input.labelName || '').trim(),
    isrcCode: (input.isrcCode || '').trim().toUpperCase(),
    licenseType: input.licenseType || 'EXCLUSIVE_DROP_OVIO',
    territory: (input.territory || '').trim() || 'Monde (Priorité Gabon / CEMAC)',
    rightsSplits: splits,
    monetizationEnabled: true,
    // Règle stricte : TOUS les compteurs démarrent à 0 (zéro fausse donnée)
    realViews: 0,
    realLikes: 0,
    realShares: 0,
    watchSecondsTotal: 0,
    status: input.status || 'PUBLISHED',
    submittedByUserId: input.submittedByUserId ?? null,
    submittedByPartnerId: input.submittedByPartnerId ?? null,
    publishedAtIso: nowIso,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  memoryVideos.set(video.id, video);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb.from('ovio_videos').insert([
        {
          id: video.id,
          content_id: video.contentId,
          title: video.title,
          artist_name: video.artistName,
          featuring_artists: video.featuringArtists,
          category: video.category,
          description: video.description,
          video_url: video.videoUrl,
          video_url_hd: video.videoUrlHd,
          video_url_4k: video.videoUrl4k,
          thumbnail_url: video.thumbnailUrl,
          duration_seconds: video.durationSeconds,
          aspect_ratio: video.aspectRatio,
          linked_track_id: video.linkedTrackId,
          release_year: video.releaseYear,
          tags: video.tags,
          is_premium_only: video.isPremiumOnly,
          copyright_status: video.copyrightStatus,
          copyright_holder: video.copyrightHolder,
          director_name: video.directorName,
          producer_name: video.producerName,
          label_name: video.labelName,
          isrc_code: video.isrcCode,
          license_type: video.licenseType,
          territory: video.territory,
          rights_splits: video.rightsSplits,
          monetization_enabled: video.monetizationEnabled,
          real_views: 0,
          real_likes: 0,
          real_shares: 0,
          watch_seconds_total: 0,
          status: video.status,
          submitted_by_user_id: video.submittedByUserId,
          submitted_by_partner_id: video.submittedByPartnerId,
          published_at: video.publishedAtIso,
          created_at: video.createdAtIso,
          updated_at: video.updatedAtIso,
        },
      ]);
    } catch {
      // Fallback mémoire
    }
  }

  return video;
}

export async function updateOvioVideoByAdmin(
  videoId: string,
  patch: Partial<{
    status: OvioVideoStatus;
    copyrightStatus: OvioCopyrightStatus;
    monetizationEnabled: boolean;
    isPremiumOnly: boolean;
    title: string;
    copyrightHolder: string;
    licenseType: OvioLicenseType;
  }>
): Promise<ServerOvioVideo | null> {
  const all = await listOvioVideos({ includeAllForAdmin: true });
  const target = all.find((v) => v.id === videoId);
  if (!target) return null;

  const nowIso = new Date().toISOString();
  const updated: ServerOvioVideo = {
    ...target,
    ...patch,
    updatedAtIso: nowIso,
  };
  memoryVideos.set(videoId, updated);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('ovio_videos')
        .update({
          status: updated.status,
          copyright_status: updated.copyrightStatus,
          monetization_enabled: updated.monetizationEnabled,
          is_premium_only: updated.isPremiumOnly,
          title: updated.title,
          copyright_holder: updated.copyrightHolder,
          license_type: updated.licenseType,
          updated_at: nowIso,
        })
        .eq('id', videoId);
    } catch {
      // Ignore transient error
    }
  }

  return updated;
}

export async function recordOvioValidatedView(params: {
  videoId: string;
  userId: string;
  watchedSeconds: number;
}): Promise<{ counted: boolean; video: ServerOvioVideo | null }> {
  const all = await listOvioVideos({ includeAllForAdmin: true });
  const target = all.find((v) => v.id === params.videoId);
  if (!target) return { counted: false, video: null };

  const watched = Math.max(0, Math.floor(params.watchedSeconds));
  const minThreshold =
    target.durationSeconds > 0 ? Math.min(30, Math.max(10, Math.floor(target.durationSeconds * 0.4))) : 15;
  if (watched < minThreshold) {
    return { counted: false, video: target };
  }

  const dedupeKey = `${params.userId}:${params.videoId}`;
  const lastMs = recentViewDedupe.get(dedupeKey) ?? 0;
  const nowMs = Date.now();
  if (nowMs - lastMs < 60_000) {
    return { counted: false, video: target };
  }
  recentViewDedupe.set(dedupeKey, nowMs);

  const updated: ServerOvioVideo = {
    ...target,
    realViews: target.realViews + 1,
    watchSecondsTotal: target.watchSecondsTotal + watched,
    updatedAtIso: new Date(nowMs).toISOString(),
  };
  memoryVideos.set(target.id, updated);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('ovio_videos')
        .update({
          real_views: updated.realViews,
          watch_seconds_total: updated.watchSecondsTotal,
          updated_at: updated.updatedAtIso,
        })
        .eq('id', target.id);
    } catch {
      // Ignore error
    }
  }

  return { counted: true, video: updated };
}

export async function toggleOvioVideoLike(params: {
  videoId: string;
  userId: string;
}): Promise<{ liked: boolean; realLikes: number } | null> {
  const all = await listOvioVideos({ includeAllForAdmin: true });
  const target = all.find((v) => v.id === params.videoId);
  if (!target) return null;

  const userSet = memoryLikedByUser.get(params.userId) ?? new Set<string>();
  const alreadyLiked = userSet.has(params.videoId);
  if (alreadyLiked) {
    userSet.delete(params.videoId);
  } else {
    userSet.add(params.videoId);
  }
  memoryLikedByUser.set(params.userId, userSet);

  const nextLikes = Math.max(0, target.realLikes + (alreadyLiked ? -1 : 1));
  const updated: ServerOvioVideo = {
    ...target,
    realLikes: nextLikes,
    updatedAtIso: new Date().toISOString(),
  };
  memoryVideos.set(target.id, updated);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('ovio_videos')
        .update({ real_likes: nextLikes, updated_at: updated.updatedAtIso })
        .eq('id', target.id);
    } catch {
      // Ignore error
    }
  }

  return { liked: !alreadyLiked, realLikes: nextLikes };
}

export async function recordOvioVideoShare(videoId: string): Promise<{ realShares: number } | null> {
  const all = await listOvioVideos({ includeAllForAdmin: true });
  const target = all.find((v) => v.id === videoId);
  if (!target) return null;

  const nextShares = target.realShares + 1;
  const updated: ServerOvioVideo = {
    ...target,
    realShares: nextShares,
    updatedAtIso: new Date().toISOString(),
  };
  memoryVideos.set(target.id, updated);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('ovio_videos')
        .update({ real_shares: nextShares, updated_at: updated.updatedAtIso })
        .eq('id', target.id);
    } catch {
      // Ignore error
    }
  }

  return { realShares: nextShares };
}

export async function listOvioComments(videoId: string): Promise<ServerOvioComment[]> {
  const merged = new Map<string, ServerOvioComment>();
  for (const c of memoryComments.get(videoId) || []) {
    merged.set(c.id, c);
  }
  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('ovio_video_comments')
        .select('*')
        .eq('video_id', videoId)
        .order('created_at', { ascending: false })
        .limit(100);
      if (Array.isArray(data)) {
        for (const row of data) {
          const mapped = mapSupabaseCommentRow(row as Record<string, unknown>);
          merged.set(mapped.id, mapped);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }
  return Array.from(merged.values()).sort(
    (a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso)
  );
}

export async function addOvioComment(params: {
  videoId: string;
  userId: string;
  authorName: string;
  authorIsVerified: boolean;
  body: string;
}): Promise<ServerOvioComment> {
  const nowIso = new Date().toISOString();
  const comment: ServerOvioComment = {
    id: `ocmt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    videoId: params.videoId,
    userId: params.userId,
    authorName: params.authorName.trim() || 'Auditeur',
    authorIsVerified: params.authorIsVerified,
    body: params.body.trim(),
    createdAtIso: nowIso,
  };

  const existing = memoryComments.get(params.videoId) || [];
  memoryComments.set(params.videoId, [comment, ...existing]);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb.from('ovio_video_comments').insert([
        {
          id: comment.id,
          video_id: comment.videoId,
          user_id: comment.userId,
          author_name: comment.authorName,
          author_is_verified: comment.authorIsVerified,
          body: comment.body,
          created_at: comment.createdAtIso,
        },
      ]);
    } catch {
      // Fallback mémoire
    }
  }

  return comment;
}

export async function submitOvioCopyrightClaim(params: {
  videoId: string;
  claimantName: string;
  claimantContact: string;
  claimantRole: ServerOvioCopyrightClaim['claimantRole'];
  reason: OvioClaimReason;
  timestampRef?: string | null;
  evidenceDetails: string;
}): Promise<ServerOvioCopyrightClaim> {
  const nowIso = new Date().toISOString();
  const claim: ServerOvioCopyrightClaim = {
    id: `claim-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    videoId: params.videoId,
    claimantName: params.claimantName.trim(),
    claimantContact: params.claimantContact.trim(),
    claimantRole: params.claimantRole,
    reason: params.reason,
    timestampRef: params.timestampRef?.trim() || null,
    evidenceDetails: params.evidenceDetails.trim(),
    status: 'OPEN',
    adminResolutionNote: null,
    resolvedBy: null,
    createdAtIso: nowIso,
    resolvedAtIso: null,
  };

  memoryClaims.set(claim.id, claim);

  // Place automatiquement la vidéo en état DISPUTED (en revue) jusqu'à décision Admin
  await updateOvioVideoByAdmin(params.videoId, { copyrightStatus: 'DISPUTED' });

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb.from('ovio_copyright_claims').insert([
        {
          id: claim.id,
          video_id: claim.videoId,
          claimant_name: claim.claimantName,
          claimant_contact: claim.claimantContact,
          claimant_role: claim.claimantRole,
          reason: claim.reason,
          timestamp_ref: claim.timestampRef,
          evidence_details: claim.evidenceDetails,
          status: 'OPEN',
          created_at: claim.createdAtIso,
        },
      ]);
    } catch {
      // Fallback mémoire
    }
  }

  return claim;
}

export async function listOvioCopyrightClaimsForAdmin(): Promise<ServerOvioCopyrightClaim[]> {
  const merged = new Map<string, ServerOvioCopyrightClaim>();
  for (const c of memoryClaims.values()) {
    merged.set(c.id, c);
  }
  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('ovio_copyright_claims')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);
      if (Array.isArray(data)) {
        for (const row of data) {
          const mapped = mapSupabaseClaimRow(row as Record<string, unknown>);
          merged.set(mapped.id, mapped);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }
  return Array.from(merged.values()).sort(
    (a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso)
  );
}

export async function resolveOvioCopyrightClaimByAdmin(params: {
  claimId: string;
  decision: 'UPHELD_TAKEDOWN' | 'UPHELD_DEMONETIZED' | 'REJECTED';
  adminResolutionNote: string;
  resolvedBy: string;
}): Promise<ServerOvioCopyrightClaim | null> {
  const all = await listOvioCopyrightClaimsForAdmin();
  const target = all.find((c) => c.id === params.claimId);
  if (!target) return null;

  const nowIso = new Date().toISOString();
  const resolved: ServerOvioCopyrightClaim = {
    ...target,
    status: params.decision,
    adminResolutionNote: params.adminResolutionNote.trim(),
    resolvedBy: params.resolvedBy,
    resolvedAtIso: nowIso,
  };
  memoryClaims.set(resolved.id, resolved);

  if (params.decision === 'UPHELD_TAKEDOWN') {
    await updateOvioVideoByAdmin(target.videoId, {
      copyrightStatus: 'TAKEDOWN',
      status: 'SUSPENDED',
      monetizationEnabled: false,
    });
  } else if (params.decision === 'UPHELD_DEMONETIZED') {
    await updateOvioVideoByAdmin(target.videoId, {
      copyrightStatus: 'DEMONETIZED',
      monetizationEnabled: false,
    });
  } else {
    await updateOvioVideoByAdmin(target.videoId, {
      copyrightStatus: 'VERIFIED',
      monetizationEnabled: true,
    });
  }

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('ovio_copyright_claims')
        .update({
          status: resolved.status,
          admin_resolution_note: resolved.adminResolutionNote,
          resolved_by: resolved.resolvedBy,
          resolved_at: resolved.resolvedAtIso,
        })
        .eq('id', resolved.id);
    } catch {
      // Ignore error
    }
  }

  return resolved;
}
