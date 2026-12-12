/**
 * Compresseur & Convertisseur Logo Entreprise 1:1 (512×512) — Format WebP (ou AVIF si supporté).
 * - Recadre automatiquement en carré parfait 1:1 (center-crop haute qualité)
 * - Redimensionne exactement en 512×512 px avec `imageSmoothingQuality = 'high'`
 * - Compresse en WebP sans perte visible de qualité (qualité 0.88 adaptative -> léger & net)
 * - Zéro dépendance externe lourde (Canvas natif navigateur)
 */

export const PARTNER_LOGO_TARGET_SIZE = 512;
export const PARTNER_LOGO_MAX_BYTES = 160 * 1024; // 160 Ko max en binaire (~213 Ko base64, sous la limite sécurité 256 Ko)

export interface CompressedSquareLogoResult {
  blob: Blob;
  dataUrl: string;
  mimeType: 'image/webp' | 'image/avif';
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
  savedRatioPct: number;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Impossible de lire cette image. Utilisez PNG, JPG, WebP ou AVIF.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mime, quality);
    } catch {
      resolve(null);
    }
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Erreur de lecture du logo compressé.'));
    reader.readAsDataURL(blob);
  });
}

export async function compressSquareLogoToWebp(file: File): Promise<CompressedSquareLogoResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Veuillez sélectionner un fichier image valide (PNG, JPG, WebP ou AVIF).');
  }
  if (file.type === 'image/svg+xml') {
    throw new Error('Les fichiers SVG sont refusés par sécurité. Utilisez PNG, JPG ou WebP.');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Image source trop volumineuse (12 Mo maximum).');
  }

  const img = await loadImageElement(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (srcW < 32 || srcH < 32) {
    throw new Error('Image trop petite (minimum 32×32 px).');
  }

  // Recadrage carré 1:1 centré
  const side = Math.min(srcW, srcH);
  const sx = Math.floor((srcW - side) / 2);
  const sy = Math.floor((srcH - side) / 2);

  const canvas = document.createElement('canvas');
  canvas.width = PARTNER_LOGO_TARGET_SIZE;
  canvas.height = PARTNER_LOGO_TARGET_SIZE;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D indisponible pour la conversion WebP.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, PARTNER_LOGO_TARGET_SIZE, PARTNER_LOGO_TARGET_SIZE);
  ctx.drawImage(img, sx, sy, side, side, 0, 0, PARTNER_LOGO_TARGET_SIZE, PARTNER_LOGO_TARGET_SIZE);

  // Essaie AVIF en priorité s'il est réellement encodé par le navigateur, sinon WebP haute fidélité
  let bestBlob: Blob | null = null;
  let mimeType: 'image/webp' | 'image/avif' = 'image/webp';

  const avifProbe = await canvasToBlob(canvas, 'image/avif', 0.86);
  if (avifProbe && avifProbe.type === 'image/avif' && avifProbe.size > 0 && avifProbe.size <= PARTNER_LOGO_MAX_BYTES) {
    bestBlob = avifProbe;
    mimeType = 'image/avif';
  }

  if (!bestBlob) {
    const qualities = [0.9, 0.84, 0.78, 0.72, 0.64];
    for (const q of qualities) {
      const candidate = await canvasToBlob(canvas, 'image/webp', q);
      if (candidate && candidate.type === 'image/webp' && candidate.size > 0) {
        bestBlob = candidate;
        mimeType = 'image/webp';
        if (candidate.size <= PARTNER_LOGO_MAX_BYTES) break;
      }
    }
  }

  if (!bestBlob || bestBlob.size === 0) {
    throw new Error('La conversion automatique en WebP a échoué sur ce navigateur.');
  }

  const dataUrl = await blobToDataUrl(bestBlob);
  const savedRatioPct =
    file.size > 0
      ? Math.max(0, Math.round(((file.size - bestBlob.size) / file.size) * 100))
      : 0;

  return {
    blob: bestBlob,
    dataUrl,
    mimeType,
    width: PARTNER_LOGO_TARGET_SIZE,
    height: PARTNER_LOGO_TARGET_SIZE,
    originalBytes: file.size,
    compressedBytes: bestBlob.size,
    savedRatioPct,
  };
}
