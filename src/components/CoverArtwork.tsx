import React, { useEffect, useId, useState } from 'react';

export type ArtworkType =
  | 'creative_yellow'
  | 'crimson_bloom'
  | 'pastel_heart'
  | 'emerald_matrix'
  | 'violet_odyssey';

interface CoverArtworkProps {
  artworkType?: ArtworkType;
  coverUrl?: string;
  title: string;
  artist?: string;
  className?: string;
  variant?: 'default' | 'hero';
  isPlaying?: boolean;
}

export const ARTWORK_PALETTES: Record<
  ArtworkType,
  { primary: string; secondary: string; ring: string }
> = {
  creative_yellow: { primary: '#F59E0B', secondary: '#DE1B34', ring: '#FBBF24' },
  crimson_bloom: { primary: '#DE1B34', secondary: '#9F1239', ring: '#FB7185' },
  pastel_heart: { primary: '#38BDF8', secondary: '#0284C7', ring: '#7DD3FC' },
  emerald_matrix: { primary: '#10B981', secondary: '#047857', ring: '#34D399' },
  violet_odyssey: { primary: '#38BDF8', secondary: '#0C4A6E', ring: '#F59E0B' },
};

export const CoverArtwork: React.FC<CoverArtworkProps> = ({
  artworkType,
  coverUrl,
  title,
  artist,
  className = 'w-full h-full object-cover',
  variant = 'default',
  isPlaying = false,
}) => {
  const [imgError, setImgError] = useState(false);
  const uid = useId();
  const sheenId = `vinyl-sheen-${uid}`;

  useEffect(() => {
    setImgError(false);
  }, [coverUrl]);

  const palette =
    (artworkType && ARTWORK_PALETTES[artworkType]) || ARTWORK_PALETTES.creative_yellow;

  const monogram =
    (title || artist || 'DR')
      .replace(/[^a-zA-Z0-9À-ÿ]/g, '')
      .slice(0, 2)
      .toUpperCase() || 'DR';

  if (coverUrl && coverUrl.trim().length > 0 && !imgError) {
    if (variant === 'hero') {
      return (
        <div
          className={`relative w-full h-full overflow-hidden bg-[#0A0D14] select-none ${className}`}
          style={{ transformStyle: 'preserve-3d' }}
        >
          {/* Couche arrière-plan Depth Map stéréoscopique */}
          <img
            src={coverUrl}
            alt=""
            aria-hidden="true"
            draggable={false}
            referrerPolicy="no-referrer"
            loading="eager"
            decoding="async"
            className="cover-depth-bg w-full h-full object-cover opacity-55 blur-md saturate-150 pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#080A0F]/65 via-transparent to-black/20 pointer-events-none"
          />
          {/* Plan focal principal */}
          <div className="cover-depth-mid">
            <img
              src={coverUrl}
              alt={title}
              draggable={false}
              referrerPolicy="no-referrer"
              loading="eager"
              decoding="async"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
              style={{
                WebkitMaskImage:
                  'radial-gradient(96% 96% at 50% 48%, #000 72%, rgba(0,0,0,0.86) 100%)',
                maskImage:
                  'radial-gradient(96% 96% at 50% 48%, #000 72%, rgba(0,0,0,0.86) 100%)',
              }}
            />
          </div>
        </div>
      );
    }

    return (
      <img
        src={coverUrl}
        alt={title}
        draggable={false}
        referrerPolicy="no-referrer"
        loading="lazy"
        decoding="async"
        onError={() => setImgError(true)}
        className={className}
      />
    );
  }

  if (variant === 'hero') {
    return (
      <div
        className={`relative w-full h-full overflow-hidden flex items-center justify-center bg-[#090B11] text-[#F5F2EB] select-none ${className}`}
        style={{ transformStyle: 'preserve-3d' }}
        role="img"
        aria-label={`Pochette Studio : ${title}${artist ? ` — ${artist}` : ''}`}
      >
        {/* Plan 1 (Arrière-plan Depth Map) : halo chromatique & micro-sillons */}
        <div className="cover-depth-bg flex items-center justify-center pointer-events-none">
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(circle at 50% 46%, ${palette.primary}38 0%, ${palette.secondary}22 44%, #080A0F 86%)`,
            }}
          />
          <svg
            viewBox="0 0 240 240"
            className="w-[92%] h-[92%] opacity-65"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id={sheenId} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={palette.primary} stopOpacity="0.48" />
                <stop offset="55%" stopColor={palette.secondary} stopOpacity="0.18" />
                <stop offset="100%" stopColor="#080A0F" stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle cx="120" cy="120" r="110" fill={`url(#${sheenId})`} />
            <circle cx="120" cy="120" r="102" fill="none" stroke="#F5F2EB" strokeOpacity="0.09" strokeWidth="1" />
            <circle cx="120" cy="120" r="88" fill="none" stroke="#F5F2EB" strokeOpacity="0.06" strokeWidth="1" />
            <circle cx="120" cy="120" r="74" fill="none" stroke={palette.ring} strokeOpacity="0.18" strokeWidth="1" strokeDasharray="8 5" />
          </svg>
        </div>

        {/* Plan 2 (Plan focal intermédiaire) : anneaux harmoniques & disque */}
        <div className="cover-depth-mid flex items-center justify-center pointer-events-none">
          <svg
            viewBox="0 0 240 240"
            className={`w-[78%] h-[78%] ${isPlaying ? 'vinyl-spin-slow' : ''}`}
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <circle cx="120" cy="120" r="88" fill="rgba(10,13,20,0.45)" stroke="rgba(255,255,255,0.08)" strokeWidth="1.2" />
            <circle cx="120" cy="120" r="68" fill="none" stroke={palette.primary} strokeOpacity="0.34" strokeWidth="1.5" />
            <circle cx="120" cy="120" r="52" fill="none" stroke={palette.ring} strokeOpacity="0.28" strokeWidth="1.2" strokeDasharray="16 6" />
          </svg>
        </div>

        {/* Plan 3 (Avant-plan Depth Map) : médaillon central flottant sans texte parasite */}
        <div className="cover-depth-fg absolute inset-0 flex items-center justify-center pointer-events-none">
          <div
            className="w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-full bg-[#090C13]/95 flex items-center justify-center shadow-[0_18px_36px_rgba(0,0,0,0.85)]"
            style={{
              border: `1.5px solid ${palette.ring}77`,
              boxShadow: `0 16px 34px rgba(0,0,0,0.82), 0 0 28px -4px ${palette.primary}55, inset 0 1px 0 rgba(255,255,255,0.22)`,
            }}
          >
            <span
              className="text-base font-black tracking-tight"
              style={{ color: palette.ring }}
            >
              {monogram}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden flex flex-col items-center justify-between p-2.5 bg-gradient-to-br from-[#131824] via-[#0D1017] to-[#080A0F] text-[#F5F2EB] select-none ${className}`}
      role="img"
      aria-label={`Pochette Studio : ${title}${artist ? ` — ${artist}` : ''}`}
    >
      <svg
        viewBox="0 0 200 200"
        className="absolute inset-0 w-full h-full opacity-45 pointer-events-none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={sheenId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={palette.primary} stopOpacity="0.42" />
            <stop offset="55%" stopColor={palette.secondary} stopOpacity="0.16" />
            <stop offset="100%" stopColor="#080A0F" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="100" cy="100" r="92" fill={`url(#${sheenId})`} />
        <circle cx="100" cy="100" r="84" fill="none" stroke="#F5F2EB" strokeOpacity="0.09" strokeWidth="1" />
        <circle cx="100" cy="100" r="68" fill="none" stroke="#F5F2EB" strokeOpacity="0.07" strokeWidth="1" strokeDasharray="6 4" />
        <circle cx="100" cy="100" r="52" fill="none" stroke={palette.ring} strokeOpacity="0.22" strokeWidth="1.2" />
        <circle cx="100" cy="100" r="38" fill="none" stroke={palette.primary} strokeOpacity="0.32" strokeWidth="1.5" />
        <circle cx="100" cy="100" r="22" fill="#0D1017" stroke={palette.ring} strokeOpacity="0.45" strokeWidth="1.5" />
        <circle cx="100" cy="100" r="4.5" fill={palette.ring} />
      </svg>

      <div className="relative z-10 w-full flex items-center justify-between gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#A3A9BA]">
        <span className="truncate px-1.5 py-0.5 rounded bg-[#07090E]/85 border border-white/10 text-amber-300 font-bold">
          MASTER BROADCAST
        </span>
        <span className="shrink-0 text-[#A3A9BA]">HD</span>
      </div>

      <div className="relative z-10 my-auto flex flex-col items-center justify-center">
        <div className="w-10 h-10 rounded-full bg-[#07090E]/90 border border-amber-500/40 flex items-center justify-center shadow-[0_4px_14px_rgba(222,27,52,0.28)]">
          <span className="text-xs font-black tracking-tight text-amber-300">
            {monogram}
          </span>
        </div>
      </div>

      <div className="relative z-10 w-full min-w-0 bg-[#07090E]/85 border border-white/10 rounded-lg px-2 py-1 text-center">
        <p className="text-xs font-bold text-[#F5F2EB] truncate leading-tight">
          {title || 'Piste Studio Sans Titre'}
        </p>
        {artist && (
          <p className="text-[11px] uppercase tracking-wider text-[#A3A9BA] truncate leading-tight mt-0.5">
            {artist}
          </p>
        )}
      </div>
    </div>
  );
};

export const DropOfficialLogo: React.FC<{ className?: string }> = ({
  className = 'h-[20px] w-auto',
}) => {
  return (
    <picture className="inline-flex items-center">
      <source srcSet="/drop-logo.webp" type="image/webp" />
      <img
        src="/drop-logo.png"
        alt="DROP"
        draggable={false}
        decoding="async"
        className={`${className} object-contain select-none`}
      />
    </picture>
  );
};

export const RankMedalSvg: React.FC<{ rank: number; className?: string }> = ({
  rank,
  className = 'w-3.5 h-3.5',
}) => {
  const uid = useId();

  if (rank === 1) {
    const gradId = `gold-crown-${uid}`;
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${className} shrink-0 drop-shadow-[0_0_6px_rgba(251,191,36,0.55)]`}
        role="img"
        aria-label="Rang 1 Or"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
        </defs>
        <path
          d="M3 18.5H21V20.5H3V18.5ZM3.5 16L2 7L8 11.2L12 4.5L16 11.2L22 7L20.5 16H3.5Z"
          fill={`url(#${gradId})`}
          stroke="#FEF9C3"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (rank === 2) {
    const gradId = `silver-crest-${uid}`;
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${className} shrink-0 drop-shadow-[0_0_5px_rgba(226,232,240,0.45)]`}
        role="img"
        aria-label="Rang 2 Argent"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="55%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor="#64748B" />
          </linearGradient>
        </defs>
        <polygon
          points="12,2.5 14.9,8.4 21.4,9.3 16.7,13.9 17.8,20.4 12,17.3 6.2,20.4 7.3,13.9 2.6,9.3 9.1,8.4"
          fill={`url(#${gradId})`}
          stroke="#F1F5F9"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (rank === 3) {
    const gradId = `bronze-crest-${uid}`;
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${className} shrink-0 drop-shadow-[0_0_5px_rgba(251,146,60,0.45)]`}
        role="img"
        aria-label="Rang 3 Bronze"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FDBA74" />
            <stop offset="55%" stopColor="#EA580C" />
            <stop offset="100%" stopColor="#7C2D12" />
          </linearGradient>
        </defs>
        <polygon
          points="12,2.5 14.9,8.4 21.4,9.3 16.7,13.9 17.8,20.4 12,17.3 6.2,20.4 7.3,13.9 2.6,9.3 9.1,8.4"
          fill={`url(#${gradId})`}
          stroke="#FFEDD5"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return null;
};
