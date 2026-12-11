import React from 'react';

export interface OvioLogoProps {
  className?: string;
  showTagline?: boolean;
}

/**
 * Identité visuelle officielle OVIO (plateforme clips & vidéo rattachée à DROP / Mmedia Universe).
 * Esthétique éditoriale sombre, géométrie optique d'objectif cinéma — conçue pour se séparer proprement plus tard.
 */
export const OvioLogo: React.FC<OvioLogoProps> = ({ className = '', showTagline = false }) => {
  return (
    <div className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        viewBox="0 0 36 36"
        className="w-7 h-7 shrink-0"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="1.5"
          y="1.5"
          width="33"
          height="33"
          rx="10"
          fill="#0D1017"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="1.5"
        />
        <circle cx="18" cy="18" r="10.5" stroke="#DE1B34" strokeWidth="2.4" />
        <path d="M15.2 13.6L22.6 18L15.2 22.4V13.6Z" fill="#F5F2EB" />
      </svg>

      <div className="flex flex-col leading-none">
        <span className="text-base sm:text-lg font-black tracking-[0.14em] text-[#F5F2EB]">
          OVIO
        </span>
        {showTagline && (
          <span className="text-[9.5px] font-mono tracking-wide text-[#9AA2B5] mt-0.5">
            Vidéo &amp; Clips · par DROP / Mmedia Universe
          </span>
        )}
      </div>
    </div>
  );
};
