import type { CommunityRecommendationItem } from '../../../utils/rankingEngine';
import type { SocialFeedPost, UserStatusStory } from '../types/social-feed.types';
import {
  normalizePost,
  type LegacySocialFeedPost,
} from './social-feed-normalize.service';

export const STATUS_MAX_LIFESPAN_MS = 4 * 3_600_000;
export const MAX_ACTIVE_ITEMS_PER_PROFILE = 10;

export function toUserHandle(name: string): string {
  const clean = name.replace(/\s*\(\+241\)/gi, '').replace(/\+241/g, '').trim();
  const slug = clean
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .replace(/241$/, '')
    .slice(0, 16);
  return `@${slug || 'auditeur'}`;
}

/**
 * Politique DROP : zéro faux compte, zéro faux compteur.
 * Seules les vraies recommandations existantes transmises en entrée sont converties (à 0 compteur factice).
 */
export function buildSeedSocialPosts(legacyRecos: CommunityRecommendationItem[]): SocialFeedPost[] {
  if (!legacyRecos || legacyRecos.length === 0) return [];
  const nowIso = new Date().toISOString();

  return legacyRecos
    .map((r, idx): LegacySocialFeedPost => ({
      id: `post-legacy-${r.id}`,
      archetype: r.isLyricExcerpt ? 'LYRIC_EXCERPT' : 'TRACK_VINYL',
      authorId: r.userId || `u-leg-${idx}`,
      authorName: r.userName,
      authorHandle: toUserHandle(r.userName),
      authorAvatar: r.userAvatar || 'DR',
      caption: (r.commentOrLyricExcerpt || 'Recommandé sur DROP').replace(/\s*[-•]?\s*-?14(?:\.0)?\s*LUFS\s*!?/gi, ''),
      createdAtIso: nowIso,
      createdAtLabel: r.createdAt.replace(/^il y a\s+/i, ''),
      lastBoostedAtIso: nowIso,
      target: {
        kind: 'TRACK',
        trackId: r.trackId,
        entityName: r.trackArtist.split(' feat.')[0].trim(),
        title: r.trackTitle,
        subtitle: r.trackArtist,
        genre: r.trackCategory,
        cover: r.cover,
        artworkType: r.artworkType,
        lyricistName: r.lyricistName,
      },
      likedByUserIds: [],
      dislikedByUserIds: [],
      reDroppedByUserIds: [],
      reDropRelays: [],
      comments: [],
      discoveriesCount: 0,
      discovererUserIds: [],
      discovererInitials: [],
      totalPointsGenerated: 0,
    }))
    .map(normalizePost);
}

/** Zéro faux statut communautaire : seuls les vrais statuts publiés (4h) apparaissent. */
export function buildSeedUserStatuses(): UserStatusStory[] {
  return [];
}
