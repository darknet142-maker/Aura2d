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

export async function fetchSharedFeedPosts(): Promise<SocialFeedPost[]> {
  try {
    const res = await fetch(`/api/feed/posts?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = (await res.json()) as { posts?: SocialFeedPost[] };
    return Array.isArray(data.posts) ? data.posts : [];
  } catch {
    return [];
  }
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

export async function reportSharedFeedPostRemote(
  postId: string,
  reasonId: string
): Promise<boolean> {
  try {
    const res = await fetch(`/api/feed/posts/${encodeURIComponent(postId)}/report`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({ reasonId }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function reportSharedFeedCommentRemote(params: {
  postId: string;
  commentId: string;
  reasonId: string;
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
