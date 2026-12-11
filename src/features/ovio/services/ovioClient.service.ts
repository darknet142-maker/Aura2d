import type {
  OvioClaimReason,
  OvioCopyrightClaim,
  OvioCopyrightStatus,
  OvioLicenseType,
  OvioRightsSplits,
  OvioVideoCategory,
  OvioVideoComment,
  OvioVideoItem,
  OvioVideoStatus,
} from '../types';

export async function fetchOvioVideos(
  category: 'ALL' | OvioVideoCategory = 'ALL'
): Promise<OvioVideoItem[]> {
  try {
    const qs = category !== 'ALL' ? `?category=${encodeURIComponent(category)}` : '';
    const res = await fetch(`/api/ovio/videos${qs}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { status?: string; videos?: OvioVideoItem[] };
    return Array.isArray(data.videos) ? data.videos : [];
  } catch {
    return [];
  }
}

export async function recordOvioView(params: {
  videoId: string;
  watchedSeconds: number;
  accessToken?: string | null;
}): Promise<{ counted: boolean; realViews?: number }> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.accessToken) headers.Authorization = `Bearer ${params.accessToken}`;
    const res = await fetch(`/api/ovio/videos/${encodeURIComponent(params.videoId)}/view`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ watchedSeconds: Math.max(1, Math.floor(params.watchedSeconds)) }),
    });
    if (!res.ok) return { counted: false };
    const data = (await res.json()) as { counted?: boolean; realViews?: number };
    return { counted: Boolean(data.counted), realViews: data.realViews };
  } catch {
    return { counted: false };
  }
}

export async function toggleOvioLike(params: {
  videoId: string;
  accessToken: string;
}): Promise<{ liked: boolean; realLikes: number } | null> {
  try {
    const res = await fetch(`/api/ovio/videos/${encodeURIComponent(params.videoId)}/like`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${params.accessToken}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { liked?: boolean; realLikes?: number };
    if (typeof data.liked !== 'boolean' || typeof data.realLikes !== 'number') return null;
    return { liked: data.liked, realLikes: data.realLikes };
  } catch {
    return null;
  }
}

export async function recordOvioShare(videoId: string): Promise<number | null> {
  try {
    const res = await fetch(`/api/ovio/videos/${encodeURIComponent(videoId)}/share`, {
      method: 'POST',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { realShares?: number };
    return typeof data.realShares === 'number' ? data.realShares : null;
  } catch {
    return null;
  }
}

export async function fetchOvioComments(videoId: string): Promise<OvioVideoComment[]> {
  try {
    const res = await fetch(`/api/ovio/videos/${encodeURIComponent(videoId)}/comments`);
    if (!res.ok) return [];
    const data = (await res.json()) as { comments?: OvioVideoComment[] };
    return Array.isArray(data.comments) ? data.comments : [];
  } catch {
    return [];
  }
}

export async function postOvioComment(params: {
  videoId: string;
  body: string;
  accessToken: string;
}): Promise<OvioVideoComment | null> {
  try {
    const res = await fetch(`/api/ovio/videos/${encodeURIComponent(params.videoId)}/comments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.accessToken}`,
      },
      body: JSON.stringify({ body: params.body.trim() }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { comment?: OvioVideoComment };
    return data.comment ?? null;
  } catch {
    return null;
  }
}

export async function submitOvioCopyrightClaimClient(params: {
  videoId: string;
  claimantName: string;
  claimantContact: string;
  claimantRole: OvioCopyrightClaim['claimantRole'];
  reason: OvioClaimReason;
  timestampRef?: string;
  evidenceDetails: string;
  accessToken?: string | null;
}): Promise<{ ok: boolean; claim?: OvioCopyrightClaim; error?: string }> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.accessToken) headers.Authorization = `Bearer ${params.accessToken}`;
    const res = await fetch(
      `/api/ovio/videos/${encodeURIComponent(params.videoId)}/copyright-claim`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          claimantName: params.claimantName,
          claimantContact: params.claimantContact,
          claimantRole: params.claimantRole,
          reason: params.reason,
          timestampRef: params.timestampRef || null,
          evidenceDetails: params.evidenceDetails,
        }),
      }
    );
    const data = (await res.json().catch(() => ({}))) as {
      claim?: OvioCopyrightClaim;
      message?: string;
    };
    if (!res.ok) {
      return { ok: false, error: data.message || 'Impossible de soumettre la réclamation.' };
    }
    return { ok: true, claim: data.claim };
  } catch {
    return { ok: false, error: 'Erreur réseau lors de la soumission.' };
  }
}

export async function fetchAdminOvioVideos(accessToken: string): Promise<OvioVideoItem[]> {
  try {
    const res = await fetch('/api/admin/ovio/videos', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { videos?: OvioVideoItem[] };
    return Array.isArray(data.videos) ? data.videos : [];
  } catch {
    return [];
  }
}

export async function createAdminOvioVideo(
  accessToken: string,
  payload: {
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
    rightsSplits?: OvioRightsSplits;
  }
): Promise<{ ok: boolean; video?: OvioVideoItem; error?: string }> {
  try {
    const res = await fetch('/api/admin/ovio/videos', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as {
      video?: OvioVideoItem;
      message?: string;
    };
    if (!res.ok) {
      return { ok: false, error: data.message || 'Échec de publication OVIO.' };
    }
    return { ok: true, video: data.video };
  } catch {
    return { ok: false, error: 'Erreur réseau.' };
  }
}

export async function patchAdminOvioVideo(
  accessToken: string,
  videoId: string,
  patch: Partial<{
    status: OvioVideoStatus;
    copyrightStatus: OvioCopyrightStatus;
    monetizationEnabled: boolean;
    isPremiumOnly: boolean;
  }>
): Promise<OvioVideoItem | null> {
  try {
    const res = await fetch(`/api/admin/ovio/videos/${encodeURIComponent(videoId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(patch),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { video?: OvioVideoItem };
    return data.video ?? null;
  } catch {
    return null;
  }
}

export async function fetchAdminOvioClaims(accessToken: string): Promise<OvioCopyrightClaim[]> {
  try {
    const res = await fetch('/api/admin/ovio/copyright-claims', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { claims?: OvioCopyrightClaim[] };
    return Array.isArray(data.claims) ? data.claims : [];
  } catch {
    return [];
  }
}

export async function resolveAdminOvioClaim(params: {
  accessToken: string;
  claimId: string;
  decision: 'UPHELD_TAKEDOWN' | 'UPHELD_DEMONETIZED' | 'REJECTED';
  adminResolutionNote: string;
}): Promise<OvioCopyrightClaim | null> {
  try {
    const res = await fetch(
      `/api/admin/ovio/copyright-claims/${encodeURIComponent(params.claimId)}/resolve`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.accessToken}`,
        },
        body: JSON.stringify({
          decision: params.decision,
          adminResolutionNote: params.adminResolutionNote,
        }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { claim?: OvioCopyrightClaim };
    return data.claim ?? null;
  } catch {
    return null;
  }
}
