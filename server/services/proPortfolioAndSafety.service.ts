/**
 * Service Serveur :
 * 1. Profils professionnels consultables avec Catalogue de Démos 30 secondes max (Audio / Vidéo / Visuel)
 *    + métriques de confiance réelles (collaborations terminées, écoutes/vues réelles des démos)
 * 2. Système de Signalement d'Abus, Fraude, Usurpation & Vol d'Œuvre + File de Modération Admin
 *
 * Confidentialité stricte : zéro exposition de comptes/noms d'auditeurs.
 */
import crypto from 'node:crypto';
import { getServerSupabaseAdmin } from '../../src/services/cloud/serverSupabaseBridge.js';
import {
  findPartnerPortalById,
  findPartnerPortalBySlug,
  isCreativeServiceProType,
  isPartnerProActive,
  toPublicPartnerPortal,
  updatePartnerPortalByAdmin,
  type PartnerEntityType,
  type PublicPartnerPortal,
} from './partnerPortal.service.js';
import {
  listPortalCollaborations,
  PRO_PROFESSION_LABELS,
} from './proCollaborationNetwork.service.js';
import { publishPartnerLiveEvent } from './partnerRealtimeBus.service.js';
import {
  buildYoutubeEmbedUrl,
  buildYoutubeThumbnailUrl,
  extractYoutubeVideoId,
  PRO_REVIEW_TAG_META,
  type ProReviewReliabilityTag,
} from '../../src/shared/constants/proCommercialAndLegal.config.js';

export type ProDemoMediaKind = 'AUDIO' | 'VIDEO' | 'IMAGE' | 'YOUTUBE';

export type ProAbuseReportTargetKind = 'PROFILE' | 'DEMO' | 'COLLABORATION_CHAT' | 'REVIEW';

export type ProAbuseReportCategory =
  | 'ARNAQUE_PAIEMENT'
  | 'USURPATION_IDENTITE'
  | 'VOL_OEUVRE_DROITS'
  | 'HARCELEMENT_PROPOS'
  | 'CONTENU_INAPPROPRIE'
  | 'SPAM_DEMARCHAGE';

export type ProAbuseReportStatus =
  | 'OPEN'
  | 'UNDER_REVIEW'
  | 'RESOLVED_WARNED'
  | 'RESOLVED_SUSPENDED'
  | 'DISMISSED';

export const PRO_DEMO_MAX_DURATION_SEC = 30;
export const FREE_PORTAL_MAX_DEMOS = 3;
export const PRO_PORTAL_MAX_DEMOS = 12;
export const AUTO_WATCHLIST_OPEN_REPORTS_THRESHOLD = 3;

export interface ProPortfolioDemoRecord {
  id: string;
  portalId: string;
  title: string;
  description: string;
  mediaKind: ProDemoMediaKind;
  mediaUrl: string;
  youtubeVideoId?: string | null;
  posterUrl: string | null;
  mimeType: string;
  durationSeconds: number;
  originalSizeBytes: number;
  compressedSizeBytes: number;
  savedPercent: number;
  compressionCodec: string;
  demoTag: string;
  waveformPeaks: number[];
  playsCount: number;
  isHiddenByAdmin: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ProAbuseReportRecord {
  id: string;
  reporterPortalId: string;
  reporterName: string;
  reportedPortalId: string;
  reportedName: string;
  targetKind: ProAbuseReportTargetKind;
  targetRefId: string | null;
  category: ProAbuseReportCategory;
  details: string;
  status: ProAbuseReportStatus;
  adminResolutionNote: string | null;
  reviewedBy: string | null;
  reviewedAtIso: string | null;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface VerifiedDemoBinary {
  mediaKind: ProDemoMediaKind;
  mimeType: string;
  extension: string;
  safeFilename: string;
}

export interface ProPublicReviewRecord {
  id: string;
  targetPortalId: string;
  reviewerPortalId: string;
  reviewerName: string;
  reviewerEntityType: string;
  rating: number;
  reliabilityTags: ProReviewReliabilityTag[];
  comment: string;
  collaborationId: string | null;
  isVerifiedCollaboration: boolean;
  ownerReply: string | null;
  ownerRepliedAtIso: string | null;
  isHiddenByAdmin: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ProReviewSummary {
  averageRating: number;
  reviewsCount: number;
  verifiedReviewsCount: number;
  topTags: ProReviewReliabilityTag[];
}

const memoryDemos = new Map<string, ProPortfolioDemoRecord>();
const memoryReports = new Map<string, ProAbuseReportRecord>();
const memoryReviews = new Map<string, ProPublicReviewRecord>();

function computeSavedPct(originalSize: number, compressedSize: number): number {
  if (originalSize <= 0 || compressedSize <= 0) return 0;
  return Math.max(0, Math.min(99, Math.round(((originalSize - compressedSize) / originalSize) * 100)));
}

/**
 * Vérification stricte des octets magiques (magic bytes) pour les démos 30s (Audio / Vidéo / Image).
 * Rejette systématiquement SVG, HTML, JS ou fichiers corrompus.
 */
export function verifyDemoBinarySignature(
  buf: Buffer,
  declaredKind?: string
): VerifiedDemoBinary | null {
  if (!buf || buf.length < 12) return null;

  // Bloque explicitement tout début HTML/SVG/XML/script
  const headAscii = buf.subarray(0, 64).toString('utf8').trimStart().toLowerCase();
  if (
    headAscii.startsWith('<svg') ||
    headAscii.startsWith('<!doctype') ||
    headAscii.startsWith('<html') ||
    headAscii.startsWith('<script') ||
    headAscii.startsWith('<?xml')
  ) {
    return null;
  }

  const uuid = crypto.randomUUID();
  const want = (declaredKind || '').toUpperCase();

  // IMAGE : WebP / PNG / JPEG
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return {
      mediaKind: 'IMAGE',
      mimeType: 'image/webp',
      extension: 'webp',
      safeFilename: `${uuid}.webp`,
    };
  }
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return {
      mediaKind: 'IMAGE',
      mimeType: 'image/png',
      extension: 'png',
      safeFilename: `${uuid}.png`,
    };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return {
      mediaKind: 'IMAGE',
      mimeType: 'image/jpeg',
      extension: 'jpg',
      safeFilename: `${uuid}.jpg`,
    };
  }

  // AUDIO : Ogg Opus / FLAC / WAV / MP3
  if (buf.subarray(0, 4).toString('ascii') === 'OggS') {
    return {
      mediaKind: 'AUDIO',
      mimeType: 'audio/ogg',
      extension: 'ogg',
      safeFilename: `${uuid}.ogg`,
    };
  }
  if (buf.subarray(0, 4).toString('ascii') === 'fLaC') {
    return {
      mediaKind: 'AUDIO',
      mimeType: 'audio/flac',
      extension: 'flac',
      safeFilename: `${uuid}.flac`,
    };
  }
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    return {
      mediaKind: 'AUDIO',
      mimeType: 'audio/wav',
      extension: 'wav',
      safeFilename: `${uuid}.wav`,
    };
  }
  if (
    buf.subarray(0, 3).toString('ascii') === 'ID3' ||
    (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
  ) {
    return {
      mediaKind: 'AUDIO',
      mimeType: 'audio/mpeg',
      extension: 'mp3',
      safeFilename: `${uuid}.mp3`,
    };
  }

  // VIDÉO / AUDIO CONTENEUR : WebM (EBML 1A 45 DF A3)
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    const isAudio = want === 'AUDIO';
    return {
      mediaKind: isAudio ? 'AUDIO' : 'VIDEO',
      mimeType: isAudio ? 'audio/webm' : 'video/webm',
      extension: 'webm',
      safeFilename: `${uuid}.webm`,
    };
  }

  // VIDÉO / AUDIO CONTENEUR : ISO BMFF (MP4 / M4A / MOV — 'ftyp' à l'offset 4)
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii');
    const isAudio = want === 'AUDIO' || brand.startsWith('M4A');
    return {
      mediaKind: isAudio ? 'AUDIO' : 'VIDEO',
      mimeType: isAudio ? 'audio/mp4' : 'video/mp4',
      extension: isAudio ? 'm4a' : 'mp4',
      safeFilename: `${uuid}.${isAudio ? 'm4a' : 'mp4'}`,
    };
  }

  return null;
}

function mapDemoRow(row: Record<string, unknown>): ProPortfolioDemoRecord {
  const originalSizeBytes = Math.max(0, Number(row.original_size_bytes || 0));
  const compressedSizeBytes = Math.max(0, Number(row.compressed_size_bytes || 0));
  return {
    id: String(row.id),
    portalId: String(row.portal_id),
    title: String(row.title),
    description: String(row.description || ''),
    mediaKind: String(row.media_kind || 'AUDIO') as ProDemoMediaKind,
    mediaUrl: String(row.media_url),
    youtubeVideoId: row.youtube_video_id ? String(row.youtube_video_id) : null,
    posterUrl: row.poster_url ? String(row.poster_url) : null,
    mimeType: String(row.mime_type || 'audio/ogg'),
    durationSeconds: Math.min(PRO_DEMO_MAX_DURATION_SEC, Math.max(0, Number(row.duration_seconds || 0))),
    originalSizeBytes,
    compressedSizeBytes,
    savedPercent: computeSavedPct(originalSizeBytes, compressedSizeBytes),
    compressionCodec: String(row.compression_codec || 'OPUS_96K'),
    demoTag: String(row.demo_tag || ''),
    waveformPeaks: Array.isArray(row.waveform_peaks)
      ? row.waveform_peaks.map((v) => Number(v)).filter((v) => Number.isFinite(v))
      : [],
    playsCount: Math.max(0, Number(row.plays_count || 0)),
    isHiddenByAdmin: Boolean(row.is_hidden_by_admin),
    createdAtIso: String(row.created_at || new Date().toISOString()),
    updatedAtIso: String(row.updated_at || new Date().toISOString()),
  };
}

function mapReportRow(row: Record<string, unknown>): ProAbuseReportRecord {
  return {
    id: String(row.id),
    reporterPortalId: String(row.reporter_portal_id),
    reporterName: String(row.reporter_name),
    reportedPortalId: String(row.reported_portal_id),
    reportedName: String(row.reported_name),
    targetKind: String(row.target_kind || 'PROFILE') as ProAbuseReportTargetKind,
    targetRefId: row.target_ref_id ? String(row.target_ref_id) : null,
    category: String(row.category) as ProAbuseReportCategory,
    details: String(row.details || ''),
    status: String(row.status || 'OPEN') as ProAbuseReportStatus,
    adminResolutionNote: row.admin_resolution_note ? String(row.admin_resolution_note) : null,
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : null,
    reviewedAtIso: row.reviewed_at ? String(row.reviewed_at) : null,
    createdAtIso: String(row.created_at || new Date().toISOString()),
    updatedAtIso: String(row.updated_at || new Date().toISOString()),
  };
}

async function persistDemo(demo: ProPortfolioDemoRecord): Promise<void> {
  memoryDemos.set(demo.id, demo);
  const admin = getServerSupabaseAdmin();
  if (!admin) return;
  await admin
    .from('pro_portfolio_demos')
    .upsert({
      id: demo.id,
      portal_id: demo.portalId,
      title: demo.title,
      description: demo.description,
      media_kind: demo.mediaKind,
      media_url: demo.mediaUrl,
      youtube_video_id: demo.youtubeVideoId ?? null,
      poster_url: demo.posterUrl,
      mime_type: demo.mimeType,
      duration_seconds: demo.durationSeconds,
      original_size_bytes: demo.originalSizeBytes,
      compressed_size_bytes: demo.compressedSizeBytes,
      compression_codec: demo.compressionCodec,
      demo_tag: demo.demoTag,
      waveform_peaks: demo.waveformPeaks,
      plays_count: demo.playsCount,
      is_hidden_by_admin: demo.isHiddenByAdmin,
      created_at: demo.createdAtIso,
      updated_at: demo.updatedAtIso,
    })
    .then(
      () => {},
      () => {}
    );
}

async function persistReport(report: ProAbuseReportRecord): Promise<void> {
  memoryReports.set(report.id, report);
  const admin = getServerSupabaseAdmin();
  if (!admin) return;
  await admin
    .from('pro_abuse_reports')
    .upsert({
      id: report.id,
      reporter_portal_id: report.reporterPortalId,
      reporter_name: report.reporterName,
      reported_portal_id: report.reportedPortalId,
      reported_name: report.reportedName,
      target_kind: report.targetKind,
      target_ref_id: report.targetRefId,
      category: report.category,
      details: report.details,
      status: report.status,
      admin_resolution_note: report.adminResolutionNote,
      reviewed_by: report.reviewedBy,
      reviewed_at: report.reviewedAtIso,
      created_at: report.createdAtIso,
      updated_at: report.updatedAtIso,
    })
    .then(
      () => {},
      () => {}
    );
}

export async function listProDemosForPortal(
  portalId: string,
  options?: { includeHidden?: boolean }
): Promise<ProPortfolioDemoRecord[]> {
  const byId = new Map<string, ProPortfolioDemoRecord>();
  for (const d of memoryDemos.values()) {
    if (d.portalId === portalId) byId.set(d.id, d);
  }

  const admin = getServerSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('pro_portfolio_demos')
        .select('*')
        .eq('portal_id', portalId)
        .order('created_at', { ascending: false })
        .limit(50);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const mapped = mapDemoRow(row as Record<string, unknown>);
          byId.set(mapped.id, mapped);
          memoryDemos.set(mapped.id, mapped);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }

  return Array.from(byId.values())
    .filter((d) => (options?.includeHidden ? true : !d.isHiddenByAdmin))
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
}

export async function createProDemo(params: {
  portalId: string;
  isProActive: boolean;
  title: string;
  description?: string;
  mediaKind: ProDemoMediaKind;
  mediaUrl: string;
  posterUrl?: string | null;
  mimeType: string;
  durationSeconds: number;
  originalSizeBytes: number;
  compressedSizeBytes: number;
  compressionCodec: string;
  demoTag?: string;
  waveformPeaks?: number[];
}): Promise<
  | { ok: true; demo: ProPortfolioDemoRecord }
  | { ok: false; code?: string; error: string }
> {
  if (params.mediaKind !== 'YOUTUBE' && params.durationSeconds > PRO_DEMO_MAX_DURATION_SEC) {
    return {
      ok: false,
      code: 'DEMO_DURATION_EXCEEDED',
      error: `Les démos professionnelles uploadées sont strictement limitées à ${PRO_DEMO_MAX_DURATION_SEC} secondes maximum.`,
    };
  }

  const existing = await listProDemosForPortal(params.portalId, { includeHidden: false });
  const maxAllowed = params.isProActive ? PRO_PORTAL_MAX_DEMOS : FREE_PORTAL_MAX_DEMOS;
  if (existing.length >= maxAllowed) {
    return {
      ok: false,
      code: params.isProActive ? 'DEMO_LIMIT_REACHED' : 'PRO_SUBSCRIPTION_REQUIRED',
      error: params.isProActive
        ? `Vous avez atteint le maximum de ${PRO_PORTAL_MAX_DEMOS} démos actives. Supprimez une ancienne démo pour en publier une nouvelle.`
        : `Le compte gratuit inclut ${FREE_PORTAL_MAX_DEMOS} démos (30s ou YouTube). Passez à DROP Pro pour publier jusqu’à ${PRO_PORTAL_MAX_DEMOS} démos.`,
    };
  }

  let cleanUrl = params.mediaUrl.trim();
  let youtubeVideoId: string | null = null;
  let resolvedPoster = params.posterUrl?.trim() || null;
  let resolvedMime = params.mimeType.trim() || 'audio/ogg';
  let resolvedCodec = params.compressionCodec.trim() || 'OPUS_96K';
  let resolvedDuration = Math.min(PRO_DEMO_MAX_DURATION_SEC, Math.max(0, Math.round(params.durationSeconds)));

  if (params.mediaKind === 'YOUTUBE') {
    const extracted = extractYoutubeVideoId(cleanUrl);
    if (!extracted) {
      return {
        ok: false,
        code: 'INVALID_YOUTUBE_URL',
        error:
          'Lien YouTube invalide. Utilisez un lien officiel youtube.com/watch?v=..., youtu.be/... ou youtube.com/shorts/...',
      };
    }
    youtubeVideoId = extracted;
    cleanUrl = buildYoutubeEmbedUrl(extracted);
    resolvedPoster = resolvedPoster || buildYoutubeThumbnailUrl(extracted);
    resolvedMime = 'text/html';
    resolvedCodec = 'YOUTUBE_EMBED';
    resolvedDuration = 0;
  } else if (
    !cleanUrl.startsWith('https://') &&
    !cleanUrl.startsWith('/api/media/') &&
    !cleanUrl.startsWith('data:image/')
  ) {
    return { ok: false, error: 'URL de média démo non autorisée.' };
  }

  const nowIso = new Date().toISOString();
  const originalSizeBytes = Math.max(0, Math.floor(params.originalSizeBytes));
  const compressedSizeBytes = Math.max(0, Math.floor(params.compressedSizeBytes));
  const demo: ProPortfolioDemoRecord = {
    id: `demo-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    portalId: params.portalId,
    title: params.title.trim(),
    description: (params.description || '').trim(),
    mediaKind: params.mediaKind,
    mediaUrl: cleanUrl,
    youtubeVideoId,
    posterUrl: resolvedPoster,
    mimeType: resolvedMime,
    durationSeconds: resolvedDuration,
    originalSizeBytes,
    compressedSizeBytes,
    savedPercent: computeSavedPct(originalSizeBytes, compressedSizeBytes),
    compressionCodec: resolvedCodec,
    demoTag: (params.demoTag || '').trim(),
    waveformPeaks: Array.isArray(params.waveformPeaks)
      ? params.waveformPeaks.slice(0, 64).map((v) => Number(v)).filter((v) => Number.isFinite(v))
      : [],
    playsCount: 0,
    isHiddenByAdmin: false,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  await persistDemo(demo);
  return { ok: true, demo };
}

export async function deleteProDemo(params: {
  portalId: string;
  demoId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const existing = await listProDemosForPortal(params.portalId, { includeHidden: true });
  const target = existing.find((d) => d.id === params.demoId);
  if (!target) {
    return { ok: false, error: 'Démo introuvable sur ce portail.' };
  }
  memoryDemos.delete(target.id);
  const admin = getServerSupabaseAdmin();
  if (admin) {
    await admin
      .from('pro_portfolio_demos')
      .delete()
      .eq('id', target.id)
      .eq('portal_id', params.portalId)
      .then(
        () => {},
        () => {}
      );
  }
  return { ok: true };
}

export async function recordProDemoPlay(demoId: string): Promise<{ ok: boolean; playsCount: number }> {
  let demo = memoryDemos.get(demoId);
  if (!demo) {
    const admin = getServerSupabaseAdmin();
    if (admin) {
      const { data } = await admin
        .from('pro_portfolio_demos')
        .select('*')
        .eq('id', demoId)
        .maybeSingle();
      if (data) {
        demo = mapDemoRow(data as Record<string, unknown>);
        memoryDemos.set(demo.id, demo);
      }
    }
  }
  if (!demo || demo.isHiddenByAdmin) {
    return { ok: false, playsCount: 0 };
  }

  demo.playsCount += 1;
  demo.updatedAtIso = new Date().toISOString();
  await persistDemo(demo);
  return { ok: true, playsCount: demo.playsCount };
}

function mapReviewRow(row: Record<string, unknown>): ProPublicReviewRecord {
  const validTagKeys = Object.keys(PRO_REVIEW_TAG_META);
  const tags = Array.isArray(row.reliability_tags)
    ? (row.reliability_tags
        .map((x) => String(x))
        .filter((x) => validTagKeys.includes(x)) as ProReviewReliabilityTag[])
    : [];
  return {
    id: String(row.id),
    targetPortalId: String(row.target_portal_id),
    reviewerPortalId: String(row.reviewer_portal_id),
    reviewerName: String(row.reviewer_name || 'Professionnel DROP'),
    reviewerEntityType: String(row.reviewer_entity_type || 'ARTIST'),
    rating: Math.max(1, Math.min(5, Math.round(Number(row.rating || 5)))),
    reliabilityTags: tags,
    comment: String(row.comment || ''),
    collaborationId: row.collaboration_id ? String(row.collaboration_id) : null,
    isVerifiedCollaboration: Boolean(row.is_verified_collaboration),
    ownerReply: row.owner_reply ? String(row.owner_reply) : null,
    ownerRepliedAtIso: row.owner_replied_at ? String(row.owner_replied_at) : null,
    isHiddenByAdmin: Boolean(row.is_hidden_by_admin),
    createdAtIso: String(row.created_at || new Date().toISOString()),
    updatedAtIso: String(row.updated_at || new Date().toISOString()),
  };
}

async function persistReview(review: ProPublicReviewRecord): Promise<void> {
  memoryReviews.set(review.id, review);
  const admin = getServerSupabaseAdmin();
  if (!admin) return;
  await admin
    .from('pro_public_reviews')
    .upsert({
      id: review.id,
      target_portal_id: review.targetPortalId,
      reviewer_portal_id: review.reviewerPortalId,
      reviewer_name: review.reviewerName,
      reviewer_entity_type: review.reviewerEntityType,
      rating: review.rating,
      reliability_tags: review.reliabilityTags,
      comment: review.comment,
      collaboration_id: review.collaborationId,
      is_verified_collaboration: review.isVerifiedCollaboration,
      owner_reply: review.ownerReply,
      owner_replied_at: review.ownerRepliedAtIso,
      is_hidden_by_admin: review.isHiddenByAdmin,
      created_at: review.createdAtIso,
      updated_at: review.updatedAtIso,
    })
    .then(
      () => {},
      () => {}
    );
}

export async function listPublicReviewsForPortal(
  targetPortalId: string,
  options?: { includeHidden?: boolean }
): Promise<ProPublicReviewRecord[]> {
  const byId = new Map<string, ProPublicReviewRecord>();
  for (const r of memoryReviews.values()) {
    if (r.targetPortalId === targetPortalId) byId.set(r.id, r);
  }

  const admin = getServerSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('pro_public_reviews')
        .select('*')
        .eq('target_portal_id', targetPortalId)
        .order('updated_at', { ascending: false })
        .limit(100);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const mapped = mapReviewRow(row as Record<string, unknown>);
          byId.set(mapped.id, mapped);
          memoryReviews.set(mapped.id, mapped);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }

  return Array.from(byId.values())
    .filter((r) => (options?.includeHidden ? true : !r.isHiddenByAdmin))
    .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
}

export function summarizeProReviews(reviews: ProPublicReviewRecord[]): ProReviewSummary {
  if (reviews.length === 0) {
    return { averageRating: 0, reviewsCount: 0, verifiedReviewsCount: 0, topTags: [] };
  }
  const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
  const averageRating = Math.round((sum / reviews.length) * 10) / 10;
  const verifiedReviewsCount = reviews.filter((r) => r.isVerifiedCollaboration).length;
  const tagCounts = new Map<ProReviewReliabilityTag, number>();
  for (const r of reviews) {
    for (const t of r.reliabilityTags) {
      tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
    }
  }
  const topTags = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([tag]) => tag);
  return {
    averageRating,
    reviewsCount: reviews.length,
    verifiedReviewsCount,
    topTags,
  };
}

export async function getProReviewSummaryMap(
  portalIds: string[]
): Promise<Map<string, ProReviewSummary>> {
  const result = new Map<string, ProReviewSummary>();
  if (portalIds.length === 0) return result;
  const byTarget = new Map<string, ProPublicReviewRecord[]>();
  const wanted = new Set(portalIds);

  for (const r of memoryReviews.values()) {
    if (!r.isHiddenByAdmin && wanted.has(r.targetPortalId)) {
      const arr = byTarget.get(r.targetPortalId) || [];
      arr.push(r);
      byTarget.set(r.targetPortalId, arr);
    }
  }

  const admin = getServerSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('pro_public_reviews')
        .select('*')
        .in('target_portal_id', portalIds)
        .eq('is_hidden_by_admin', false)
        .limit(500);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const mapped = mapReviewRow(row as Record<string, unknown>);
          memoryReviews.set(mapped.id, mapped);
          const arr = byTarget.get(mapped.targetPortalId) || [];
          if (!arr.some((x) => x.id === mapped.id)) {
            arr.push(mapped);
            byTarget.set(mapped.targetPortalId, arr);
          }
        }
      }
    } catch {
      // Fallback mémoire
    }
  }

  for (const pid of portalIds) {
    result.set(pid, summarizeProReviews(byTarget.get(pid) || []));
  }
  return result;
}

export async function upsertProPublicReview(params: {
  targetPortalId: string;
  reviewerPortal: PublicPartnerPortal;
  rating: number;
  reliabilityTags?: ProReviewReliabilityTag[];
  comment: string;
  collaborationId?: string | null;
}): Promise<
  | { ok: true; review: ProPublicReviewRecord; summary: ProReviewSummary }
  | { ok: false; error: string }
> {
  if (params.targetPortalId === params.reviewerPortal.id) {
    return { ok: false, error: 'Vous ne pouvez pas publier un avis sur votre propre profil.' };
  }
  const target = await findPartnerPortalById(params.targetPortalId);
  if (!target || !target.isActive) {
    return { ok: false, error: 'Professionnel introuvable ou inactif.' };
  }

  const cleanComment = params.comment.trim();
  if (cleanComment.length < 8) {
    return {
      ok: false,
      error: 'Rédigez un retour concret (au moins 8 caractères) pour aider les autres professionnels.',
    };
  }

  const collabs = await listPortalCollaborations(params.reviewerPortal.id);
  const sharedCollab =
    collabs.find(
      (c) =>
        ((c.initiatorPortalId === params.reviewerPortal.id && c.targetPortalId === target.id) ||
          (c.targetPortalId === params.reviewerPortal.id && c.initiatorPortalId === target.id)) &&
        (!params.collaborationId || c.id === params.collaborationId)
    ) || null;

  const isVerifiedCollaboration = Boolean(
    sharedCollab &&
      (sharedCollab.status === 'ACCEPTED' ||
        sharedCollab.status === 'COMPLETED' ||
        sharedCollab.messages.length >= 2)
  );

  const existingList = await listPublicReviewsForPortal(target.id, { includeHidden: true });
  const existingPair = existingList.find((r) => r.reviewerPortalId === params.reviewerPortal.id);
  const nowIso = new Date().toISOString();
  const validTagKeys = Object.keys(PRO_REVIEW_TAG_META);
  const cleanTags = Array.from(
    new Set((params.reliabilityTags || []).filter((t) => validTagKeys.includes(t)))
  ).slice(0, 4) as ProReviewReliabilityTag[];

  const review: ProPublicReviewRecord = {
    id:
      existingPair?.id ||
      `rev-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    targetPortalId: target.id,
    reviewerPortalId: params.reviewerPortal.id,
    reviewerName: params.reviewerPortal.entityName,
    reviewerEntityType: params.reviewerPortal.entityType,
    rating: Math.max(1, Math.min(5, Math.round(params.rating))),
    reliabilityTags: cleanTags,
    comment: cleanComment.slice(0, 1200),
    collaborationId: sharedCollab?.id ?? null,
    isVerifiedCollaboration,
    ownerReply: existingPair?.ownerReply ?? null,
    ownerRepliedAtIso: existingPair?.ownerRepliedAtIso ?? null,
    isHiddenByAdmin: false,
    createdAtIso: existingPair?.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };

  await persistReview(review);

  publishPartnerLiveEvent(target.id, {
    type: 'COLLAB_STATUS',
    title: `Nouvel avis public (${review.rating}/5 ★) de ${review.reviewerName}`,
    preview: review.comment.slice(0, 90),
    refId: review.id,
  });

  const updatedReviews = await listPublicReviewsForPortal(target.id, { includeHidden: false });
  return { ok: true, review, summary: summarizeProReviews(updatedReviews) };
}

export async function replyToProPublicReview(params: {
  reviewId: string;
  ownerPortalId: string;
  replyText: string;
}): Promise<{ ok: true; review: ProPublicReviewRecord } | { ok: false; error: string }> {
  const cleanReply = params.replyText.trim();
  if (cleanReply.length < 4) {
    return { ok: false, error: 'Votre réponse publique doit contenir au moins 4 caractères.' };
  }

  let target = memoryReviews.get(params.reviewId);
  if (!target) {
    const admin = getServerSupabaseAdmin();
    if (admin) {
      const { data } = await admin
        .from('pro_public_reviews')
        .select('*')
        .eq('id', params.reviewId)
        .maybeSingle();
      if (data) {
        target = mapReviewRow(data as Record<string, unknown>);
        memoryReviews.set(target.id, target);
      }
    }
  }
  if (!target || target.targetPortalId !== params.ownerPortalId) {
    return { ok: false, error: 'Avis introuvable ou non rattaché à votre profil.' };
  }

  const nowIso = new Date().toISOString();
  target.ownerReply = cleanReply.slice(0, 1000);
  target.ownerRepliedAtIso = nowIso;
  target.updatedAtIso = nowIso;
  await persistReview(target);
  return { ok: true, review: target };
}

export async function getPublicProLegalDocumentBySlug(slug: string) {
  const raw = await findPartnerPortalBySlug(slug);
  if (!raw || !raw.isActive) return null;
  const pub = toPublicPartnerPortal(raw);
  const meta = PRO_PROFESSION_LABELS[pub.entityType as PartnerEntityType];
  return {
    portalId: pub.id,
    slug: pub.slug,
    entityName: pub.entityName,
    professionLabel: meta?.label || pub.entityType,
    city: pub.city,
    hasProDBadge: isPartnerProActive(raw),
    hasBlueBadge: pub.entityType === 'ARTIST' || Boolean(pub.blueBadgeVerified),
    pricingPackages: pub.pricingPackages || [],
    commercialTerms: pub.commercialTerms,
    legalProfile: pub.legalProfile,
    termsAndConditions: pub.termsAndConditions || '',
  };
}

export async function getConsultableProProfile(targetPortalId: string) {
  const raw = await findPartnerPortalById(targetPortalId);
  if (!raw || !raw.isActive) return null;

  const pub = toPublicPartnerPortal(raw);
  const [demos, collabs, reviews, reports] = await Promise.all([
    listProDemosForPortal(pub.id, { includeHidden: false }),
    listPortalCollaborations(pub.id, { skipDeliveryAck: true }),
    listPublicReviewsForPortal(pub.id, { includeHidden: false }),
    loadAllAbuseReports(),
  ]);
  const completedCollaborationsCount = collabs.filter(
    (c) => c.status === 'COMPLETED' || c.status === 'ACCEPTED'
  ).length;
  const totalDemoPlays = demos.reduce((acc, d) => acc + d.playsCount, 0);
  const reviewSummary = summarizeProReviews(reviews);

  const openReportsCount = reports.filter(
    (r) =>
      r.reportedPortalId === pub.id &&
      (r.status === 'OPEN' || r.status === 'UNDER_REVIEW')
  ).length;

  const hasCompleteLegal = Boolean(
    pub.legalProfile?.cguText?.trim() || pub.legalProfile?.mentionsLegalesText?.trim()
  );
  const hasOnQuotePricing = (pub.pricingPackages || []).some((p) => p.pricingMode === 'ON_QUOTE');

  const meta = PRO_PROFESSION_LABELS[pub.entityType as PartnerEntityType];
  return {
    anonymizationGuarantee: 'PRO_PROFILE_ZERO_LISTENER_PII' as const,
    profile: {
      id: pub.id,
      slug: pub.slug,
      entityName: pub.entityName,
      entityType: pub.entityType,
      logoUrl: pub.logoUrl,
      professionLabel: meta?.label || pub.entityType,
      professionCategory: meta?.category || 'CREATOR',
      isCreativePro: isCreativeServiceProType(pub.entityType),
      hasProDBadge: isPartnerProActive(raw),
      hasBlueBadge: pub.entityType === 'ARTIST' || Boolean(pub.blueBadgeVerified),
      city: pub.city || 'Libreville, Gabon',
      bio: pub.bio,
      professionSpecialty: pub.professionSpecialty || meta?.label || '',
      availabilityStatus: pub.availabilityStatus || 'AVAILABLE',
      minRateFcfa: pub.minRateFcfa || 0,
      maxRateFcfa: pub.maxRateFcfa || 0,
      pricingPackages: pub.pricingPackages || [],
      hasOnQuotePricing,
      commercialTerms: pub.commercialTerms,
      legalProfile: pub.legalProfile,
      hasCompleteLegal,
      termsAndConditions: pub.termsAndConditions || '',
      equipmentAndSkills: pub.equipmentAndSkills || [],
      createdAtIso: pub.createdAtIso,
      trustStats: {
        completedCollaborationsCount,
        demosCount: demos.length,
        totalDemoPlays,
        averageRating: reviewSummary.averageRating,
        reviewsCount: reviewSummary.reviewsCount,
        verifiedReviewsCount: reviewSummary.verifiedReviewsCount,
        topReliabilityTags: reviewSummary.topTags,
        hasCompleteLegal,
        underSafetyWatch: openReportsCount >= AUTO_WATCHLIST_OPEN_REPORTS_THRESHOLD,
      },
    },
    demos,
    reviews,
    reviewSummary,
  };
}

async function loadAllAbuseReports(): Promise<ProAbuseReportRecord[]> {
  const byId = new Map<string, ProAbuseReportRecord>();
  for (const r of memoryReports.values()) byId.set(r.id, r);

  const admin = getServerSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('pro_abuse_reports')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(300);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const mapped = mapReportRow(row as Record<string, unknown>);
          byId.set(mapped.id, mapped);
          memoryReports.set(mapped.id, mapped);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    const aOpen = a.status === 'OPEN' || a.status === 'UNDER_REVIEW' ? 0 : 1;
    const bOpen = b.status === 'OPEN' || b.status === 'UNDER_REVIEW' ? 0 : 1;
    if (aOpen !== bOpen) return aOpen - bOpen;
    return b.createdAtIso.localeCompare(a.createdAtIso);
  });
}

export async function submitProAbuseReport(params: {
  reporterPortalId: string;
  reporterName: string;
  reportedPortalId: string;
  targetKind: ProAbuseReportTargetKind;
  targetRefId?: string | null;
  category: ProAbuseReportCategory;
  details: string;
}): Promise<
  | { ok: true; report: ProAbuseReportRecord; autoWatchlistTriggered: boolean }
  | { ok: false; error: string }
> {
  if (params.reporterPortalId === params.reportedPortalId) {
    return { ok: false, error: 'Vous ne pouvez pas signaler votre propre profil.' };
  }

  const reported = await findPartnerPortalById(params.reportedPortalId);
  if (!reported) {
    return { ok: false, error: 'Profil professionnel signalé introuvable.' };
  }

  const existing = await loadAllAbuseReports();
  const duplicateOpen = existing.find(
    (r) =>
      r.reporterPortalId === params.reporterPortalId &&
      r.reportedPortalId === params.reportedPortalId &&
      r.category === params.category &&
      (r.status === 'OPEN' || r.status === 'UNDER_REVIEW')
  );
  if (duplicateOpen) {
    return {
      ok: false,
      error: 'Un signalement identique est déjà en cours d’examen par la modération DROP.',
    };
  }

  const nowIso = new Date().toISOString();
  const report: ProAbuseReportRecord = {
    id: `rep-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    reporterPortalId: params.reporterPortalId,
    reporterName: params.reporterName,
    reportedPortalId: reported.id,
    reportedName: reported.entityName,
    targetKind: params.targetKind,
    targetRefId: params.targetRefId?.trim() || null,
    category: params.category,
    details: params.details.trim(),
    status: 'OPEN',
    adminResolutionNote: null,
    reviewedBy: null,
    reviewedAtIso: null,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
  await persistReport(report);

  const distinctReportersOpen = new Set(
    [...existing, report]
      .filter(
        (r) =>
          r.reportedPortalId === reported.id &&
          (r.status === 'OPEN' || r.status === 'UNDER_REVIEW')
      )
      .map((r) => r.reporterPortalId)
  ).size;

  return {
    ok: true,
    report,
    autoWatchlistTriggered: distinctReportersOpen >= AUTO_WATCHLIST_OPEN_REPORTS_THRESHOLD,
  };
}

export async function listProAbuseReportsForAdmin(): Promise<ProAbuseReportRecord[]> {
  return loadAllAbuseReports();
}

export async function resolveProAbuseReportByAdmin(params: {
  reportId: string;
  status: ProAbuseReportStatus;
  adminResolutionNote?: string;
  reviewerName: string;
  suspendReportedPortal?: boolean;
  hideReportedDemo?: boolean;
}): Promise<{ ok: true; report: ProAbuseReportRecord } | { ok: false; error: string }> {
  const all = await loadAllAbuseReports();
  const target = all.find((r) => r.id === params.reportId);
  if (!target) {
    return { ok: false, error: 'Signalement introuvable.' };
  }

  const nowIso = new Date().toISOString();
  target.status = params.status;
  target.adminResolutionNote = params.adminResolutionNote?.trim() || null;
  target.reviewedBy = params.reviewerName;
  target.reviewedAtIso = nowIso;
  target.updatedAtIso = nowIso;
  await persistReport(target);

  if (params.hideReportedDemo && target.targetKind === 'DEMO' && target.targetRefId) {
    const demos = await listProDemosForPortal(target.reportedPortalId, { includeHidden: true });
    const offendingDemo = demos.find((d) => d.id === target.targetRefId);
    if (offendingDemo) {
      offendingDemo.isHiddenByAdmin = true;
      offendingDemo.updatedAtIso = nowIso;
      await persistDemo(offendingDemo);
    }
  }

  if (params.hideReportedDemo && target.targetKind === 'REVIEW' && target.targetRefId) {
    const revList = await listPublicReviewsForPortal(target.reportedPortalId, { includeHidden: true });
    const offendingRev = revList.find((r) => r.id === target.targetRefId);
    if (offendingRev) {
      offendingRev.isHiddenByAdmin = true;
      offendingRev.updatedAtIso = nowIso;
      await persistReview(offendingRev);
    }
  }

  if (params.suspendReportedPortal || params.status === 'RESOLVED_SUSPENDED') {
    await updatePartnerPortalByAdmin(target.reportedPortalId, { isActive: false });
  }

  return { ok: true, report: target };
}

export function resetProPortfolioAndSafetyForTests(): void {
  memoryDemos.clear();
  memoryReports.clear();
  memoryReviews.clear();
}
