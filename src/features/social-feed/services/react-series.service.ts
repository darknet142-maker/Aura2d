import type {
  ReactSeriesMetadata,
  SocialFeedPost,
  SocialTargetSubject,
} from '../types/social-feed.types';

const WATCHED_EPISODES_LS_KEY = 'drop_react_series_watched_v1';
const FOLLOWED_SERIES_LS_KEY = 'drop_react_series_followed_v1';

/** Limite officielle des React en série : 5 épisodes successifs de 30 secondes maximum. */
export const MAX_REACT_SERIES_EPISODES = 5;

export interface ReactSeriesBundle {
  seriesId: string;
  seriesTitle: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  target: SocialTargetSubject;
  /** Épisodes triés strictement par numéro d'épisode croissant (1, 2, 3…). */
  episodes: SocialFeedPost[];
  totalPublished: number;
  plannedTotal: number | null;
  nextEpisodeNumber: number;
  watchedCount: number;
  /** Index de l'épisode conseillé pour reprendre la série (1er non vu, ou 0 si tout vu). */
  resumeEpisodeIndex: number;
  isComplete: boolean;
  isFollowed: boolean;
  totalLikes: number;
  totalComments: number;
  latestCreatedAtIso: string;
}

export interface CreatorSeriesSummary {
  seriesId: string;
  seriesTitle: string;
  publishedCount: number;
  nextEpisodeNumber: number;
  plannedTotalEpisodes: number | null;
  target: SocialTargetSubject;
}

export function generateNewSeriesId(authorId: string): string {
  const prefix = (authorId || 'u').replace(/[^a-z0-9]/gi, '').slice(0, 6) || 'u';
  return `ser-${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
}

export function loadWatchedSeriesEpisodeIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(WATCHED_EPISODES_LS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function persistWatchedSeriesEpisodeId(postId: string, current: string[]): string[] {
  if (!postId || current.includes(postId)) return current;
  const next = [...current.slice(-240), postId];
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(WATCHED_EPISODES_LS_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota
  }
  return next;
}

export function loadFollowedSeriesIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FOLLOWED_SERIES_LS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function toggleFollowedSeriesId(
  seriesId: string,
  current: string[]
): { next: string[]; isNowFollowed: boolean } {
  const exists = current.includes(seriesId);
  const next = exists ? current.filter((id) => id !== seriesId) : [...current, seriesId];
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(FOLLOWED_SERIES_LS_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota
  }
  return { next, isNowFollowed: !exists };
}

export function sanitizeReactSeriesMeta(
  raw: Partial<ReactSeriesMetadata> | null | undefined
): ReactSeriesMetadata | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const seriesId = typeof raw.seriesId === 'string' ? raw.seriesId.trim().slice(0, 64) : '';
  const seriesTitle =
    typeof raw.seriesTitle === 'string' ? raw.seriesTitle.trim().slice(0, 80) : '';
  if (!seriesId || !seriesTitle) return undefined;
  const epNum = Math.max(1, Math.min(99, Math.round(Number(raw.episodeNumber) || 1)));
  const plannedRaw =
    typeof raw.plannedTotalEpisodes === 'number' && Number.isFinite(raw.plannedTotalEpisodes)
      ? Math.max(epNum, Math.min(99, Math.round(raw.plannedTotalEpisodes)))
      : null;
  const epTitle =
    typeof raw.episodeTitle === 'string' && raw.episodeTitle.trim()
      ? raw.episodeTitle.trim().slice(0, 72)
      : undefined;
  return {
    seriesId,
    seriesTitle,
    episodeNumber: epNum,
    plannedTotalEpisodes: plannedRaw,
    ...(epTitle ? { episodeTitle: epTitle } : {}),
  };
}

/**
 * Regroupe tous les posts dotés d'une métadonnée `series` en bundles structurés,
 * triés épisode par épisode (Ép. 1, Ép. 2, Ép. 3…) avec calcul de reprise automatique.
 */
export function buildReactSeriesCatalog(
  posts: SocialFeedPost[],
  watchedEpisodePostIds: string[] = [],
  followedSeriesIds: string[] = []
): ReactSeriesBundle[] {
  const watchedSet = new Set(watchedEpisodePostIds);
  const followedSet = new Set(followedSeriesIds);
  const grouped = new Map<string, SocialFeedPost[]>();

  for (const post of posts) {
    if (!post.series?.seriesId) continue;
    const list = grouped.get(post.series.seriesId) ?? [];
    list.push(post);
    grouped.set(post.series.seriesId, list);
  }

  const bundles: ReactSeriesBundle[] = [];
  grouped.forEach((rawEpisodes, seriesId) => {
    const episodes = [...rawEpisodes].sort((a, b) => {
      const numDiff = (a.series?.episodeNumber ?? 1) - (b.series?.episodeNumber ?? 1);
      if (numDiff !== 0) return numDiff;
      return Date.parse(a.createdAtIso) - Date.parse(b.createdAtIso);
    });

    const first = episodes[0];
    const latest = [...episodes].sort(
      (a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso)
    )[0];

    const maxEpNum = episodes.reduce(
      (max, ep) => Math.max(max, ep.series?.episodeNumber ?? 1),
      1
    );
    const plannedValues = episodes
      .map((ep) => ep.series?.plannedTotalEpisodes ?? null)
      .filter((n): n is number => typeof n === 'number' && n > 0);
    const plannedTotal = plannedValues.length > 0 ? Math.max(...plannedValues, maxEpNum) : null;

    const watchedCount = episodes.filter((ep) => watchedSet.has(ep.id)).length;
    const firstUnwatchedIdx = episodes.findIndex((ep) => !watchedSet.has(ep.id));
    const resumeEpisodeIndex = firstUnwatchedIdx >= 0 ? firstUnwatchedIdx : 0;

    const totalLikes = episodes.reduce((sum, ep) => sum + ep.likedByUserIds.length, 0);
    const totalComments = episodes.reduce((sum, ep) => sum + ep.comments.length, 0);

    bundles.push({
      seriesId,
      seriesTitle: latest.series?.seriesTitle || first.series?.seriesTitle || 'Série Réact',
      authorId: first.authorId,
      authorName: first.authorName,
      authorHandle: first.authorHandle,
      authorAvatar: first.authorAvatar,
      target: first.target,
      episodes,
      totalPublished: episodes.length,
      plannedTotal,
      nextEpisodeNumber: maxEpNum + 1,
      watchedCount,
      resumeEpisodeIndex,
      isComplete: plannedTotal !== null && episodes.length >= plannedTotal,
      isFollowed: followedSet.has(seriesId),
      totalLikes,
      totalComments,
      latestCreatedAtIso: latest.createdAtIso,
    });
  });

  return bundles.sort(
    (a, b) =>
      Number(b.isFollowed) - Number(a.isFollowed) ||
      Date.parse(b.latestCreatedAtIso) - Date.parse(a.latestCreatedAtIso)
  );
}

export function listCreatorOwnSeries(
  posts: SocialFeedPost[],
  authorId: string
): CreatorSeriesSummary[] {
  if (!authorId) return [];
  return buildReactSeriesCatalog(posts)
    .filter((b) => b.authorId === authorId)
    .map((b) => ({
      seriesId: b.seriesId,
      seriesTitle: b.seriesTitle,
      publishedCount: b.totalPublished,
      nextEpisodeNumber: b.nextEpisodeNumber,
      plannedTotalEpisodes: b.plannedTotal,
      target: b.target,
    }));
}

export function formatEpisodeBadge(meta: ReactSeriesMetadata, publishedCount?: number): string {
  if (meta.plannedTotalEpisodes && meta.plannedTotalEpisodes > 0) {
    return `Ép. ${meta.episodeNumber} / ${meta.plannedTotalEpisodes}`;
  }
  if (publishedCount && publishedCount > 1) {
    return `Ép. ${meta.episodeNumber} · ${publishedCount} ép.`;
  }
  return `Ép. ${meta.episodeNumber}`;
}
