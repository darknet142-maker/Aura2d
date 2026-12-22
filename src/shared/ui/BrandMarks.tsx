import React, { useId } from 'react';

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
        className={`${className} shrink-0`}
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
        className={`${className} shrink-0`}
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
        className={`${className} shrink-0`}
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
