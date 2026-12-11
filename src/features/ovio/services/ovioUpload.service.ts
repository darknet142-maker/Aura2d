/**
 * Service d'import direct de fichiers vidéo & miniatures WebP pour OVIO.
 * Aucune URL technique externe : le créateur ou l'admin importe directement son fichier
 * MP4 / WebM / MOV depuis son appareil (vers Supabase Storage ou /api/media/upload).
 */
import { supabase, isSupabaseConfigured } from '../../../services/cloud/supabaseCoreAndTypes';
import { uploadCoverFile } from '../../../services/musicService';
import { optimizeForStorageUpload } from '../../../services/imageOptimizer';

const ALLOWED_VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'mov']);

export function readLocalVideoDurationSeconds(file: File): Promise<number> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || typeof URL === 'undefined') {
      resolve(0);
      return;
    }
    const objUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    const done = (secs: number) => {
      URL.revokeObjectURL(objUrl);
      resolve(Number.isFinite(secs) && secs > 0 ? Math.round(secs) : 0);
    };
    video.onloadedmetadata = () => done(video.duration);
    video.onerror = () => done(0);
    video.src = objUrl;
  });
}

export async function uploadOvioVideoFile(
  file: File,
  accessToken: string
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!ALLOWED_VIDEO_EXTENSIONS.has(ext) && !file.type.startsWith('video/')) {
    return {
      ok: false,
      error: 'Format non supporté. Importez un fichier vidéo MP4, WebM ou MOV.',
    };
  }

  const safeExt = ALLOWED_VIDEO_EXTENSIONS.has(ext) ? ext : 'mp4';
  const filePath = `ovio/clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${safeExt}`;

  // 1. Upload direct vers Supabase Storage (supporte les clips lourds sans limite serverless)
  if (isSupabaseConfigured() && supabase) {
    for (const bucket of ['ovio_videos', 'audio_files'] as const) {
      try {
        const { error } = await supabase.storage.from(bucket).upload(filePath, file, {
          contentType: file.type || `video/${safeExt === 'mov' ? 'quicktime' : safeExt}`,
          upsert: true,
        });
        if (!error) {
          const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);
          if (data?.publicUrl) {
            return { ok: true, url: data.publicUrl };
          }
        }
      } catch {
        // Essaie le bucket suivant ou le serveur local
      }
    }
  }

  // 2. Repli serveur DROP (/api/media/upload avec validation binaire magic bytes)
  try {
    const form = new FormData();
    form.append('kind', 'video');
    form.append('file', file);
    const res = await fetch('/api/media/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    });
    const data = (await res.json().catch(() => ({}))) as { url?: string; message?: string };
    if (res.ok && data.url) {
      return { ok: true, url: data.url };
    }
    return {
      ok: false,
      error: data.message || 'Échec de l’import vidéo. Vérifiez le format MP4/WebM/MOV.',
    };
  } catch {
    return { ok: false, error: 'Erreur réseau pendant l’envoi du fichier vidéo.' };
  }
}

export async function uploadOvioThumbnailFile(
  file: File,
  accessToken: string
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  try {
    const optimized = await optimizeForStorageUpload(file, 720, 405);
    const uploaded = await uploadCoverFile(optimized.fileToUpload, 720);
    if (uploaded?.coverUrl) {
      return { ok: true, url: uploaded.coverUrl };
    }

    const form = new FormData();
    form.append('kind', 'cover');
    form.append('file', optimized.fileToUpload);
    const res = await fetch('/api/media/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    });
    const data = (await res.json().catch(() => ({}))) as { url?: string; message?: string };
    if (res.ok && data.url) {
      return { ok: true, url: data.url };
    }
    return { ok: false, error: data.message || 'Impossible d’importer la miniature.' };
  } catch {
    return { ok: false, error: 'Erreur lors de l’optimisation de la miniature.' };
  }
}
