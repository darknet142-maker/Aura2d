/**
 * Validateur & parseur strict des sources vidéo OVIO.
 * Règle produit stricte : OVIO n'accepte QUE :
 * 1. Un lien YouTube officiel (youtube.com/watch?v=..., youtu.be/..., youtube.com/shorts/...)
 * 2. Une vidéo téléchargée directement depuis l'appareil sur DROP (/api/media/ovio/... ou Supabase Storage)
 * Aucune URL tierce ou lien arbitraire n'est accepté.
 */

export type ClassifiedOvioVideoSource =
  | {
      kind: 'YOUTUBE';
      youtubeId: string;
      canonicalUrl: string;
      embedUrl: string;
      thumbnailUrl: string;
      isShort: boolean;
    }
  | {
      kind: 'UPLOADED_FILE';
      url: string;
    }
  | {
      kind: 'INVALID';
      reason: string;
    };

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

export function extractYouTubeVideoId(rawUrl: string): {
  youtubeId: string;
  isShort: boolean;
} | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0] || '';
    if (YOUTUBE_ID_REGEX.test(id)) {
      return { youtubeId: id, isShort: false };
    }
    return null;
  }

  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
    if (parsed.pathname === '/watch') {
      const id = parsed.searchParams.get('v') || '';
      if (YOUTUBE_ID_REGEX.test(id)) {
        return { youtubeId: id, isShort: false };
      }
      return null;
    }

    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length >= 2 && (segments[0] === 'shorts' || segments[0] === 'embed' || segments[0] === 'live')) {
      const id = segments[1];
      if (YOUTUBE_ID_REGEX.test(id)) {
        return { youtubeId: id, isShort: segments[0] === 'shorts' };
      }
    }
  }

  return null;
}

export function isDirectUploadedOvioVideoUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;

  // Fichier servi directement par l'API DROP suite à un upload vidéo
  if (trimmed.startsWith('/api/media/')) {
    return /^\/api\/media\/(?:ovio\/)?[A-Za-z0-9._-]+\.(mp4|webm|mov)$/i.test(trimmed);
  }

  // Fichier hébergé directement dans notre Supabase Storage (upload direct)
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    const isSupabaseBucket =
      host.endsWith('.supabase.co') &&
      parsed.pathname.includes('/storage/v1/object/public/') &&
      (parsed.pathname.includes('/ovio_videos/') || parsed.pathname.includes('/audio_files/'));
    if (isSupabaseBucket) {
      return /\.(mp4|webm|mov)$/i.test(parsed.pathname);
    }
  } catch {
    return false;
  }

  return false;
}

export function classifyOvioVideoSource(rawUrl: string): ClassifiedOvioVideoSource {
  const yt = extractYouTubeVideoId(rawUrl);
  if (yt) {
    return {
      kind: 'YOUTUBE',
      youtubeId: yt.youtubeId,
      canonicalUrl: yt.isShort
        ? `https://www.youtube.com/shorts/${yt.youtubeId}`
        : `https://www.youtube.com/watch?v=${yt.youtubeId}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${yt.youtubeId}?rel=0&modestbranding=1&playsinline=1`,
      thumbnailUrl: `https://i.ytimg.com/vi/${yt.youtubeId}/hqdefault.jpg`,
      isShort: yt.isShort,
    };
  }

  if (isDirectUploadedOvioVideoUrl(rawUrl)) {
    return {
      kind: 'UPLOADED_FILE',
      url: rawUrl.trim(),
    };
  }

  return {
    kind: 'INVALID',
    reason:
      'Source vidéo refusée : OVIO accepte uniquement un lien YouTube officiel ou une vidéo importée directement depuis votre appareil (MP4 / WebM / MOV).',
  };
}
