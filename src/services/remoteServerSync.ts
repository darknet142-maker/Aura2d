import type { SocialFeedPost, UserStatusStory } from '../features/social-feed/types/social-feed.types';
import type { SponsorCampaign } from '../features/tokens/types/token-economy.types';

export interface RemoteSyncEvent {
  type:
    | 'POST_CREATED'
    | 'POST_UPDATED'
    | 'STATUS_CREATED'
    | 'CAMPAIGN_CREATED'
    | 'CATALOGUE_UPDATED'
    | 'TRACK_SAVED'
    | 'PING'
    | 'CONNECTED';
  payload?: unknown;
}

function getAuthHeaders(includeJson = true): Record<string, string> {
  const headers: Record<string, string> = includeJson
    ? { 'Content-Type': 'application/json' }
    : {};
  try {
    const token =
      typeof window !== 'undefined' ? window.sessionStorage.getItem('drop_session_token_v1') : null;
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {
    // Ignore storage unavailability
  }
  return headers;
}

export async function fetchSharedFeedPostsWithMeta(): Promise<{
  reachable: boolean;
  posts: SocialFeedPost[];
}> {
  try {
    const res = await fetch(`/api/feed/posts?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return { reachable: false, posts: [] };
    const data = (await res.json()) as { posts?: SocialFeedPost[] };
    return { reachable: true, posts: Array.isArray(data.posts) ? data.posts : [] };
  } catch {
    return { reachable: false, posts: [] };
  }
}

export async function fetchSharedFeedPosts(): Promise<SocialFeedPost[]> {
  const { posts } = await fetchSharedFeedPostsWithMeta();
  return posts;
}

export async function publishSharedFeedPost(post: SocialFeedPost): Promise<boolean> {
  try {
    const res = await fetch('/api/feed/posts', {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({ post }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function reactSharedFeedPost(
  postId: string,
  payload: {
    action: 'LIKE' | 'DISLIKE' | 'REDROP' | 'COMMENT' | 'COMMENT_LIKE';
    body?: string;
    voiceNoteUrl?: string;
    voiceDurationSec?: number;
    voiceWaveformPeaks?: number[];
    parentId?: string | null;
    commentId?: string;
    quote?: string;
  }
): Promise<boolean> {
  try {
    const res = await fetch(`/api/feed/posts/${encodeURIComponent(postId)}/react`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteSharedFeedPostRemote(postId: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/feed/posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
      headers: getAuthHeaders(false),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function editSharedFeedPostRemote(
  postId: string,
  patch: { caption?: string; episodeTitle?: string | null }
): Promise<SocialFeedPost | null> {
  try {
    const res = await fetch(`/api/feed/posts/${encodeURIComponent(postId)}`, {
      method: 'PATCH',
      headers: getAuthHeaders(true),
      body: JSON.stringify(patch),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { post?: SocialFeedPost };
    return data.post ?? null;
  } catch {
    return null;
  }
}

export async function updateSharedSeriesRemote(
  seriesId: string,
  patch: { seriesTitle?: string; plannedTotalEpisodes?: number | null }
): Promise<boolean> {
  try {
    const res = await fetch(`/api/feed/series/${encodeURIComponent(seriesId)}`, {
      method: 'PATCH',
      headers: getAuthHeaders(true),
      body: JSON.stringify(patch),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteSharedSeriesRemote(seriesId: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/feed/series/${encodeURIComponent(seriesId)}`, {
      method: 'DELETE',
      headers: getAuthHeaders(false),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchUserSeriesPreferencesRemote(): Promise<{
  followedSeriesIds: string[];
  watchedEpisodePostIds: string[];
} | null> {
  const headers = getAuthHeaders(false);
  if (!headers.Authorization) return null;
  try {
    const res = await fetch(`/api/feed/series/state?_t=${Date.now()}`, {
      headers,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      followedSeriesIds?: string[];
      watchedEpisodePostIds?: string[];
    };
    return {
      followedSeriesIds: Array.isArray(data.followedSeriesIds) ? data.followedSeriesIds : [],
      watchedEpisodePostIds: Array.isArray(data.watchedEpisodePostIds)
        ? data.watchedEpisodePostIds
        : [],
    };
  } catch {
    return null;
  }
}

export async function toggleUserSeriesFollowRemote(
  seriesId: string
): Promise<{ isFollowed: boolean; followedSeriesIds: string[] } | null> {
  const headers = getAuthHeaders(true);
  if (!headers.Authorization) return null;
  try {
    const res = await fetch(`/api/feed/series/${encodeURIComponent(seriesId)}/follow`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      isFollowed?: boolean;
      followedSeriesIds?: string[];
    };
    return {
      isFollowed: Boolean(data.isFollowed),
      followedSeriesIds: Array.isArray(data.followedSeriesIds) ? data.followedSeriesIds : [],
    };
  } catch {
    return null;
  }
}

export async function markSeriesEpisodeWatchedRemote(postId: string): Promise<boolean> {
  const headers = getAuthHeaders(true);
  if (!headers.Authorization) return false;
  try {
    const res = await fetch('/api/feed/series/watched', {
      method: 'POST',
      headers,
      body: JSON.stringify({ postId }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export interface UserSubmittedReportSummary {
  id: string;
  kind: 'POST' | 'COMMENT';
  targetId: string;
  reasonId: string;
  reporterExplanation?: string | null;
  status: string;
  adminNote?: string | null;
  createdAtIso: string;
  label: string;
}

export async function fetchMySubmittedReportsRemote(): Promise<UserSubmittedReportSummary[]> {
  const headers = getAuthHeaders(false);
  if (!headers.Authorization) return [];
  try {
    const res = await fetch(`/api/feed/reports/mine?_t=${Date.now()}`, {
      headers,
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      postReports?: Array<{
        id: string;
        postId: string;
        reasonId: string;
        reporterExplanation?: string | null;
        reportScope?: string;
        status: string;
        adminNote?: string | null;
        createdAtIso: string;
        postSnapshot?: { targetTitle?: string } | null;
      }>;
      commentReports?: Array<{
        id: string;
        commentId: string;
        reasonId: string;
        reporterExplanation?: string | null;
        status: string;
        adminNote?: string | null;
        createdAtIso: string;
        postTitle?: string;
      }>;
    };
    const posts: UserSubmittedReportSummary[] = (data.postReports ?? []).map((r) => ({
      id: r.id,
      kind: 'POST',
      targetId: r.postId,
      reasonId: r.reasonId,
      reporterExplanation: r.reporterExplanation,
      status: r.status,
      adminNote: r.adminNote,
      createdAtIso: r.createdAtIso,
      label:
        r.reportScope === 'SERIES'
          ? `Série · ${r.postSnapshot?.targetTitle || 'Publication Fil'}`
          : r.postSnapshot?.targetTitle || 'Publication Fil',
    }));
    const comments: UserSubmittedReportSummary[] = (data.commentReports ?? []).map((r) => ({
      id: r.id,
      kind: 'COMMENT',
      targetId: r.commentId,
      reasonId: r.reasonId,
      reporterExplanation: r.reporterExplanation,
      status: r.status,
      adminNote: r.adminNote,
      createdAtIso: r.createdAtIso,
      label: `Commentaire · ${r.postTitle || 'Fil DROP'}`,
    }));
    return [...posts, ...comments].sort(
      (a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso)
    );
  } catch {
    return [];
  }
}

export async function reportSharedFeedPostRemote(
  postId: string,
  reasonId: string,
  options?: {
    reporterExplanation?: string;
    reportScope?: 'POST' | 'SERIES';
    seriesId?: string;
  }
): Promise<{ ok: boolean; reportId?: string }> {
  try {
    const res = await fetch(`/api/feed/posts/${encodeURIComponent(postId)}/report`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({
        reasonId,
        reporterExplanation: options?.reporterExplanation,
        reportScope: options?.reportScope ?? 'POST',
        seriesId: options?.seriesId,
      }),
    });
    if (!res.ok) return { ok: false };
    const data = (await res.json().catch(() => ({}))) as { report?: { id?: string } };
    return { ok: true, reportId: data.report?.id };
  } catch {
    return { ok: false };
  }
}

export async function reportSharedFeedCommentRemote(params: {
  postId: string;
  commentId: string;
  reasonId: string;
  reporterExplanation?: string;
  commentAuthorId?: string;
  commentAuthorName?: string;
  commentBody?: string;
  voiceNoteUrl?: string;
  voiceDurationSec?: number;
  postTitle?: string;
}): Promise<boolean> {
  try {
    const res = await fetch(
      `/api/feed/posts/${encodeURIComponent(params.postId)}/comments/${encodeURIComponent(params.commentId)}/report`,
      {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          reasonId: params.reasonId,
          reporterExplanation: params.reporterExplanation,
          commentAuthorId: params.commentAuthorId,
          commentAuthorName: params.commentAuthorName,
          commentBody: params.commentBody,
          voiceNoteUrl: params.voiceNoteUrl,
          voiceDurationSec: params.voiceDurationSec,
          postTitle: params.postTitle,
        }),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export interface ServerDailyVoucherStatusDto {
  canClaimToday: boolean;
  effectiveDay: number;
  currentStreakDay: number;
  rewardTokens: number;
  lastClaimDateUtc: string;
  msUntilNextUtcReset: number;
  availableBalanceTokens: number;
}

export async function fetchServerDailyRewardStatusRemote(): Promise<ServerDailyVoucherStatusDto | null> {
  const headers = getAuthHeaders(false);
  if (!headers.Authorization) return null;
  try {
    const res = await fetch(`/api/tokens/daily-claim/status?_t=${Date.now()}`, {
      headers,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as ServerDailyVoucherStatusDto;
  } catch {
    return null;
  }
}

export async function claimServerDailyRewardRemote(): Promise<{
  ok: boolean;
  alreadyClaimed?: boolean;
  streakDay?: number;
  rewardTokens?: number;
  availableBalanceTokens?: number;
  error?: string;
}> {
  const headers = getAuthHeaders(true);
  if (!headers.Authorization) return { ok: false, error: 'Non connecté.' };
  try {
    const res = await fetch('/api/tokens/daily-claim', {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
    const data = (await res.json().catch(() => ({}))) as {
      streakDay?: number;
      rewardTokens?: number;
      wallet?: { availableBalanceTokens?: number };
      message?: string;
    };
    if (!res.ok) {
      return {
        ok: false,
        alreadyClaimed: res.status === 409,
        error: data.message || 'Impossible de réclamer le voucher.',
      };
    }
    return {
      ok: true,
      streakDay: data.streakDay,
      rewardTokens: data.rewardTokens,
      availableBalanceTokens: data.wallet?.availableBalanceTokens,
    };
  } catch {
    return { ok: false, error: 'Connexion serveur indisponible.' };
  }
}

export async function fetchSharedStatuses(): Promise<UserStatusStory[]> {
  try {
    const res = await fetch(`/api/feed/statuses?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = (await res.json()) as { statuses?: UserStatusStory[] };
    return Array.isArray(data.statuses) ? data.statuses : [];
  } catch {
    return [];
  }
}

export async function publishSharedStatus(status: UserStatusStory): Promise<boolean> {
  try {
    const res = await fetch('/api/feed/statuses', {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({ status }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function reactSharedStatusRemote(
  statusId: string,
  action: 'SEEN' | 'LIKE' | 'DISLIKE' | 'REDROP'
): Promise<boolean> {
  try {
    const res = await fetch(`/api/feed/statuses/${encodeURIComponent(statusId)}/react`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({ action }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteSharedStatusRemote(statusId: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/feed/statuses/${encodeURIComponent(statusId)}`, {
      method: 'DELETE',
      headers: getAuthHeaders(false),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function uploadVoiceNoteAudioRemote(
  blob: Blob,
  extension: 'mp4' | 'wav' | 'mp3' | 'webm' = 'wav'
): Promise<string | null> {
  try {
    const form = new FormData();
    form.append('file', blob, `voice-note.${extension}`);
    const headers = getAuthHeaders(false);
    const res = await fetch('/api/feed/voice-notes/upload', {
      method: 'POST',
      headers,
      body: form,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { url?: string };
    return typeof data.url === 'string' && data.url ? data.url : null;
  } catch {
    return null;
  }
}

export async function uploadSharedMediaBlob(key: string, blob: Blob): Promise<string | null> {
  const mimeType = blob.type === 'video/mp4' ? 'video/mp4' : 'video/webm';
  try {
    // 1. Signed Upload URL directe vers Supabase Storage (contourne la limite 4,5 Mo Vercel)
    const signRes = await fetch('/api/feed/signed-video-upload', {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({ key, mimeType }),
    });
    if (signRes.ok) {
      const signData = (await signRes.json()) as { signedUrl?: string };
      if (signData.signedUrl) {
        const putRes = await fetch(signData.signedUrl, {
          method: 'PUT',
          headers: { 'Content-Type': mimeType },
          body: blob,
        });
        if (putRes.ok) {
          return `/api/feed/media/${encodeURIComponent(key)}`;
        }
      }
    }

    // 2. Fallback direct si <= 3,5 Mo
    if (blob.size > 3_500_000) return null;
    const buffer = await blob.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.byteLength; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    const base64 = window.btoa(binary);
    const res = await fetch('/api/feed/media-upload', {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({ key, base64, mimeType }),
    });
    if (!res.ok) return null;
    return `/api/feed/media/${encodeURIComponent(key)}`;
  } catch {
    return null;
  }
}

export async function fetchActiveCampaigns(): Promise<SponsorCampaign[]> {
  try {
    const res = await fetch(`/api/campaigns?status=ACTIVE&_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = (await res.json()) as { campaigns?: SponsorCampaign[] };
    return Array.isArray(data.campaigns) ? data.campaigns : [];
  } catch {
    return [];
  }
}

export function subscribeToRemoteLiveEvents(onEvent: (event: RemoteSyncEvent) => void): () => void {
  if (typeof window === 'undefined' || !('EventSource' in window)) {
    return () => {};
  }

  let es: EventSource | null = null;
  let retryTimer: number | null = null;

  function connect() {
    try {
      es = new EventSource('/api/live-events');
      es.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(msg.data) as RemoteSyncEvent;
          onEvent(parsed);
        } catch {
          // Ignore malformed event
        }
      };
      es.onerror = () => {
        es?.close();
        retryTimer = window.setTimeout(connect, 10_000);
      };
    } catch {
      retryTimer = window.setTimeout(connect, 10_000);
    }
  }

  connect();

  return () => {
    if (retryTimer) clearTimeout(retryTimer);
    es?.close();
  };
}
