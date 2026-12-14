import React from 'react';

export interface ReactBrandLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  showByDrop?: boolean;
}

/**
 * Emblème architectural officiel « React. » (D.A. DROP Noir × TikTok × X) :
 * - Forme Play sculptée blanc pur + onde vocale découpée + point focal carmin/or DROP
 * - Zéro halo flou IA, lisibilité instantanée de 18px à 64px, prêt pour usage standalone.
 */
export const ReactBrandMark: React.FC<{ className?: string }> = ({
  className = 'w-6 h-6',
}) => (
  <svg
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="reactEditorialGrad" x1="6" y1="6" x2="34" y2="34" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="100%" stopColor="#D7DCE6" />
      </linearGradient>
    </defs>
    {/* Triangle Play net blanc éditorial */}
    <path
      d="M7.5 8.8C7.5 5.95 10.6 4.18 13.08 5.6L32.8 16.8C35.3 18.22 35.3 21.78 32.8 23.2L13.08 34.4C10.6 35.82 7.5 34.05 7.5 31.2V8.8Z"
      fill="url(#reactEditorialGrad)"
    />
    {/* 3 barres d'onde vocale découpées en obsidienne */}
    <rect x="13" y="15.5" width="2.5" height="9" rx="1.25" fill="#080A0F" />
    <rect x="17.5" y="11.5" width="2.5" height="17" rx="1.25" fill="#080A0F" />
    <rect x="22" y="15" width="2.5" height="10" rx="1.25" fill="#080A0F" />
    {/* Point signature « . » carmin live DROP */}
    <circle cx="33.5" cy="31.5" r="4.2" fill="#EF233C" />
  </svg>
);

/**
 * Mot-symbole officiel « React. » (toujours avec son point final, police Plus Jakarta Sans conservée).
 */
export const ReactBrandLogo: React.FC<ReactBrandLogoProps> = ({
  className = '',
  size = 'md',
  showTagline = false,
  showByDrop = false,
}) => {
  const markSize =
    size === 'lg' ? 'w-8 h-8' : size === 'sm' ? 'w-5 h-5' : 'w-6 h-6';
  const textSize =
    size === 'lg'
      ? 'text-[26px] sm:text-[28px]'
      : size === 'sm'
        ? 'text-[16px]'
        : 'text-[21px]';

  return (
    <div className={`inline-flex items-center gap-2 select-none ${className}`}>
      <ReactBrandMark className={`${markSize} shrink-0`} />
      <div className="flex flex-col leading-none">
        <div className="inline-flex items-baseline gap-1.5">
          <span className={`${textSize} font-black tracking-[-0.03em] text-[#08051B]`}>
            React<span className="text-[#EF233C]">.</span>
          </span>
          {showByDrop && (
            <span className="text-[10px] font-bold tracking-wider uppercase text-[#5E6582]">
              par <span className="text-[#B45309]">DROP</span>
            </span>
          )}
        </div>
        {showTagline && (
          <span className="text-[11px] font-medium text-[#5E6582] mt-1">
            Réagis en direct sur le son. <span className="text-[#E5E8F0]">Enregistre. Partage.</span>
          </span>
        )}
      </div>
    </div>
  );
};
