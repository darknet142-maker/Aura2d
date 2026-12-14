import React from 'react';

export interface ReactBrandLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  showByDrop?: boolean;
}

/**
 * Emblème vectoriel officiel « React. » — Triangle Play arrondi vert électrique
 * intégrant 5 barres d'onde audio blanches. Zéro halo flou, géométrie nette,
 * réutilisable en standalone ou intégré dans DROP.
 */
export const ReactBrandMark: React.FC<{ className?: string }> = ({
  className = 'w-7 h-7',
}) => (
  <svg
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="reactBrandMarkGrad" x1="4" y1="6" x2="36" y2="34" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#19D63A" />
        <stop offset="60%" stopColor="#22E545" />
        <stop offset="100%" stopColor="#7CF52A" />
      </linearGradient>
    </defs>
    {/* Triangle Play arrondi */}
    <path
      d="M7.5 8.6C7.5 5.65 10.68 3.8 13.24 5.26L33.9 16.96C36.5 18.43 36.5 22.17 33.9 23.64L13.24 35.34C10.68 36.8 7.5 34.95 7.5 32V8.6Z"
      fill="url(#reactBrandMarkGrad)"
    />
    {/* 5 barres d'onde vocale blanches centrées */}
    <rect x="11.5" y="16.5" width="2.4" height="7" rx="1.2" fill="#FFFFFF" />
    <rect x="15.4" y="13" width="2.4" height="14" rx="1.2" fill="#FFFFFF" />
    <rect x="19.3" y="10.5" width="2.4" height="19" rx="1.2" fill="#FFFFFF" />
    <rect x="23.2" y="14.5" width="2.4" height="11" rx="1.2" fill="#FFFFFF" />
    <rect x="27.1" y="17.5" width="2.4" height="5" rx="1.2" fill="#FFFFFF" />
  </svg>
);

/**
 * Logo complet « React. » (police Plus Jakarta Sans conservée, jamais modifiée).
 */
export const ReactBrandLogo: React.FC<ReactBrandLogoProps> = ({
  className = '',
  size = 'md',
  showTagline = false,
  showByDrop = false,
}) => {
  const markSize =
    size === 'lg' ? 'w-9 h-9' : size === 'sm' ? 'w-5 h-5' : 'w-7 h-7';
  const textSize =
    size === 'lg'
      ? 'text-2xl sm:text-[26px]'
      : size === 'sm'
        ? 'text-base'
        : 'text-xl';

  return (
    <div className={`inline-flex items-center gap-2 select-none ${className}`}>
      <ReactBrandMark className={`${markSize} shrink-0`} />
      <div className="flex flex-col leading-none">
        <div className="inline-flex items-baseline gap-1.5">
          <span
            className={`${textSize} font-black tracking-tight text-white`}
          >
            React<span className="text-[#22E545]">.</span>
          </span>
          {showByDrop && (
            <span className="px-1.5 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-[9px] font-bold uppercase tracking-wider text-[#9CA3B8]">
              DROP
            </span>
          )}
        </div>
        {showTagline && (
          <span className="text-[11px] font-semibold text-[#9CA3B8] mt-1">
            Réagis. Enregistre. <span className="text-[#22E545] font-bold">Partage.</span>
          </span>
        )}
      </div>
    </div>
  );
};
