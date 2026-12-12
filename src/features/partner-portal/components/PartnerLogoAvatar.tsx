import React, { useId, useState } from 'react';
import { ImagePlus, Loader2, Trash2, CheckCircle2 } from 'lucide-react';
import {
  compressSquareLogoToWebp,
  type CompressedSquareLogoResult,
} from '../../../shared/utils/logoImageCompressor';

export interface PartnerLogoAvatarProps {
  logoUrl?: string | null;
  entityName: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP: Record<NonNullable<PartnerLogoAvatarProps['size']>, string> = {
  xs: 'w-7 h-7 rounded-lg text-[10px]',
  sm: 'w-9 h-9 rounded-xl text-xs',
  md: 'w-11 h-11 rounded-xl text-sm',
  lg: 'w-14 h-14 rounded-2xl text-base',
  xl: 'w-20 h-20 rounded-2xl text-xl',
};

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'DR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const PartnerLogoAvatar: React.FC<PartnerLogoAvatarProps> = ({
  logoUrl,
  entityName,
  size = 'md',
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);
  const sz = SIZE_MAP[size];

  if (logoUrl && !imgError) {
    return (
      <span
        className={`inline-flex items-center justify-center overflow-hidden shrink-0 bg-[#0B0E17] border border-white/15 aspect-square select-none ${sz} ${className}`}
      >
        <img
          src={logoUrl}
          alt={`Logo ${entityName}`}
          width={512}
          height={512}
          loading="lazy"
          decoding="async"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      </span>
    );
  }

  return (
    <span
      aria-label={`Logo ${entityName}`}
      className={`inline-flex items-center justify-center shrink-0 bg-[#141926] border border-white/15 text-[#F5F2EB] font-black aspect-square select-none ${sz} ${className}`}
    >
      {getInitials(entityName)}
    </span>
  );
};

export interface PartnerLogoUploaderProps {
  currentLogoUrl?: string | null;
  entityName: string;
  /** Mode immédiat : envoie le logo compressé via callback async (ex. depuis le portail ou l'édition Admin) */
  onCompressedLogoReady: (result: CompressedSquareLogoResult | null) => Promise<void> | void;
  disabled?: boolean;
  compact?: boolean;
}

export const PartnerLogoUploader: React.FC<PartnerLogoUploaderProps> = ({
  currentLogoUrl,
  entityName,
  onCompressedLogoReady,
  disabled = false,
  compact = false,
}) => {
  const inputId = useId();
  const [previewUrl, setPreviewUrl] = useState<string | null>(currentLogoUrl || null);
  const [processing, setProcessing] = useState(false);
  const [metaText, setMetaText] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  React.useEffect(() => {
    if (currentLogoUrl !== undefined) {
      setPreviewUrl(currentLogoUrl || null);
    }
  }, [currentLogoUrl]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setProcessing(true);
    try {
      const compressed = await compressSquareLogoToWebp(file);
      setPreviewUrl(compressed.dataUrl);
      const kb = Math.max(1, Math.round(compressed.compressedBytes / 1024));
      const fmt = compressed.mimeType === 'image/avif' ? 'AVIF' : 'WebP';
      setMetaText(
        `512×512 ${fmt} • ${kb} Ko${compressed.savedRatioPct > 0 ? ` (-${compressed.savedRatioPct} %)` : ''}`
      );
      await onCompressedLogoReady(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur de conversion du logo.');
    } finally {
      setProcessing(false);
    }
  };

  const handleRemove = async () => {
    setErrorMsg(null);
    setProcessing(true);
    try {
      setPreviewUrl(null);
      setMetaText(null);
      await onCompressedLogoReady(null);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div
      className={`rounded-2xl bg-[#080B12] border border-white/10 ${
        compact ? 'p-3' : 'p-4'
      } flex flex-wrap items-center gap-3.5`}
    >
      <PartnerLogoAvatar
        logoUrl={previewUrl}
        entityName={entityName || 'Entreprise'}
        size={compact ? 'md' : 'lg'}
      />

      <div className="flex-1 min-w-[180px] space-y-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-extrabold text-white">
            Logo de l’entreprise (1:1 · 512×512)
          </span>
          {metaText && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[10px] font-bold text-emerald-300">
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              {metaText}
            </span>
          )}
        </div>
        <p className="text-[11px] text-[#9AA2B5]">
          Recadrage carré 1:1 et compression automatique WebP/AVIF sans dégradation visible.
        </p>
        {errorMsg && (
          <p role="alert" className="text-[11px] text-rose-300 font-semibold">
            {errorMsg}
          </p>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <label
          htmlFor={inputId}
          className={`min-h-[40px] px-3.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 transition ${
            disabled || processing ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
          }`}
        >
          {processing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <ImagePlus className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
          )}
          <span>{previewUrl ? 'Changer le logo' : 'Ajouter un logo'}</span>
        </label>
        <input
          id={inputId}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/avif"
          onChange={(e) => void handleFileChange(e)}
          disabled={disabled || processing}
          className="sr-only"
        />

        {previewUrl && (
          <button
            type="button"
            onClick={() => void handleRemove()}
            disabled={disabled || processing}
            aria-label="Retirer le logo"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-300 inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
};
