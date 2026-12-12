import type { AlbumNode, Track } from '../../shared/types/domain.types';

function getAdminAuthHeaders(includeJson = true): Record<string, string> {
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

export async function fetchServerCatalogue(): Promise<{
  hasData: boolean;
  catalogue: AlbumNode[];
}> {
  try {
    const res = await fetch(`/api/catalogue?_t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Pragma: 'no-cache' },
    });
    if (!res.ok) return { hasData: false, catalogue: [] };
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { hasData: false, catalogue: [] };
    }
    const data = (await res.json()) as { hasData?: boolean; catalogue?: AlbumNode[] };
    if (data && data.hasData && Array.isArray(data.catalogue)) {
      return { hasData: true, catalogue: data.catalogue };
    }
    return { hasData: false, catalogue: [] };
  } catch {
    return { hasData: false, catalogue: [] };
  }
}

/**
 * Synchronise chaque titre publié vers `/api/admin/catalogue/track` (route Zero-Trust authentifiée).
 */
export async function syncCatalogueToServer(
  catalogue: AlbumNode[],
  _immediate = false
): Promise<boolean> {
  void _immediate;
  const headers = getAdminAuthHeaders(true);
  if (!headers.Authorization) return false;
  const allTracks = catalogue.flatMap((alb) => alb.tracks || []);
  if (allTracks.length === 0) return true;
  const results = await Promise.all(allTracks.map((t) => syncTrackToServer(t)));
  return results.every(Boolean);
}

export async function syncTrackToServer(track: Track): Promise<boolean> {
  const headers = getAdminAuthHeaders(true);
  if (!headers.Authorization) return false;
  try {
    const res = await fetch('/api/admin/catalogue/track', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: track.id,
        title: track.title,
        artist: track.artist,
        album: track.album || 'Single',
        category: track.category || 'Ntcham',
        duration: Math.max(10, Math.round(track.duration || 180)),
        dropStart: Math.max(0, Math.round(track.dropStart || 0)),
        dropDuration: Math.max(10, Math.min(60, Math.round(track.dropDuration || 22))),
        audioUrl: track.audioUrl,
        cover: track.cover,
        releaseStatus: track.releaseStatus || 'PUBLISHED',
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteTrackOnServer(trackId: string): Promise<boolean> {
  const headers = getAdminAuthHeaders(false);
  if (!headers.Authorization) return false;
  try {
    const res = await fetch(`/api/admin/catalogue/track/${encodeURIComponent(trackId)}`, {
      method: 'DELETE',
      headers,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function uploadMediaFileToServer(
  file: File,
  type: 'audio' | 'cover'
): Promise<string> {
  const headers = getAdminAuthHeaders(false);
  const form = new FormData();
  form.append('file', file);
  form.append('kind', type);

  const res = await fetch('/api/media/upload', {
    method: 'POST',
    headers,
    body: form,
  });

  if (!res.ok) {
    throw new Error('Échec du téléversement du média sur le serveur');
  }

  const data = (await res.json()) as { url?: string };
  if (!data.url) throw new Error('URL média manquante dans la réponse serveur');
  return data.url;
}
