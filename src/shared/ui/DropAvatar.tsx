import React, { useId } from 'react';
import {
  getAvatarPresetById,
  type AvatarPresetDefinition,
} from '../constants/avatarPresets';

export type DropAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface DropAvatarProps {
  avatarId?: string | null;
  displayName?: string;
  size?: DropAvatarSize;
  className?: string;
}

const SIZE_CLASSES: Record<DropAvatarSize, string> = {
  xs: 'w-7 h-7 text-[10px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

function getInitials(name?: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'DR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function renderMotifGlyph(preset: AvatarPresetDefinition): React.ReactNode {
  const { motif, accent, secondary } = preset;

  switch (motif) {
    case 'vinyl':
      return (
        <g>
          <circle cx="32" cy="32" r="20" fill="#080A0F" fillOpacity="0.65" stroke={accent} strokeWidth="2" />
          <circle cx="32" cy="32" r="14" fill="none" stroke={secondary} strokeOpacity="0.35" strokeWidth="1.2" strokeDasharray="4 3" />
          <circle cx="32" cy="32" r="6.5" fill={accent} />
          <circle cx="32" cy="32" r="2.2" fill="#080A0F" />
        </g>
      );
    case 'wave':
      return (
        <g fill="none" strokeLinecap="round">
          <path d="M12 34 C18 20, 24 20, 32 32 C40 44, 46 44, 52 30" stroke={accent} strokeWidth="3.2" />
          <path d="M14 26 C20 38, 26 38, 32 28 C38 18, 44 18, 50 32" stroke={secondary} strokeWidth="2" strokeOpacity="0.85" />
        </g>
      );
    case 'eq':
      return (
        <g fill={accent}>
          <rect x="15" y="28" width="4.5" height="18" rx="2.25" />
          <rect x="23" y="18" width="4.5" height="28" rx="2.25" fill={secondary} />
          <rect x="31" y="23" width="4.5" height="23" rx="2.25" />
          <rect x="39" y="15" width="4.5" height="31" rx="2.25" fill={secondary} />
          <rect x="47" y="26" width="4.5" height="20" rx="2.25" />
        </g>
      );
    case 'pulse':
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="32" cy="32" r="20" stroke={accent} strokeOpacity="0.28" strokeWidth="1.5" />
          <path d="M13 33 L21 33 L26 20 L31 44 L37 24 L42 33 L51 33" stroke={accent} strokeWidth="3" />
          <circle cx="37" cy="24" r="2.2" fill={secondary} stroke="none" />
        </g>
      );
    case 'crown':
      return (
        <g strokeLinejoin="round">
          <path
            d="M16 42 L18 23 L26 31 L32 19 L38 31 L46 23 L48 42 Z"
            fill={accent}
            fillOpacity="0.22"
            stroke={accent}
            strokeWidth="2.5"
          />
          <rect x="17" y="44" width="30" height="3.5" rx="1.75" fill={secondary} />
          <circle cx="32" cy="18" r="2.2" fill={secondary} />
        </g>
      );
    case 'disc':
      return (
        <g>
          <circle cx="30" cy="32" r="18" fill="none" stroke={accent} strokeWidth="2.6" />
          <circle cx="30" cy="32" r="9" fill="none" stroke={secondary} strokeWidth="1.6" strokeOpacity="0.7" />
          <circle cx="30" cy="32" r="3" fill={secondary} />
          <path d="M47 16 L47 34 L39 40" fill="none" stroke={secondary} strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );
    case 'headphones':
      return (
        <g fill="none" strokeLinecap="round">
          <path d="M17 34 V30 A15 15 0 0 1 47 30 V34" stroke={secondary} strokeWidth="2.8" />
          <rect x="13" y="31" width="7" height="14" rx="3.5" fill={accent} stroke="none" />
          <rect x="44" y="31" width="7" height="14" rx="3.5" fill={accent} stroke="none" />
        </g>
      );
    case 'mic':
      return (
        <g fill="none" strokeLinecap="round">
          <rect x="26" y="15" width="12" height="20" rx="6" fill={accent} fillOpacity="0.2" stroke={accent} strokeWidth="2.4" />
          <path d="M21 31 A11 11 0 0 0 43 31" stroke={secondary} strokeWidth="2.4" />
          <line x1="32" y1="42" x2="32" y2="49" stroke={secondary} strokeWidth="2.4" />
          <line x1="25" y1="49" x2="39" y2="49" stroke={secondary} strokeWidth="2.4" />
        </g>
      );
    case 'speaker':
      return (
        <g>
          <rect x="19" y="13" width="26" height="38" rx="6" fill="#080A0F" fillOpacity="0.55" stroke={accent} strokeWidth="2.2" />
          <circle cx="32" cy="23" r="3.5" fill={secondary} />
          <circle cx="32" cy="38" r="7.5" fill="none" stroke={accent} strokeWidth="2.5" />
          <circle cx="32" cy="38" r="2.8" fill={secondary} />
        </g>
      );
    case 'star':
      return (
        <polygon
          points="32,14 37,25.5 49.5,27 40,35.5 42.5,48 32,41.5 21.5,48 24,35.5 14.5,27 27,25.5"
          fill={accent}
          fillOpacity="0.24"
          stroke={accent}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      );
    case 'drum':
      return (
        <g>
          <path d="M20 20 H44 L40 44 H24 Z" fill={accent} fillOpacity="0.2" stroke={accent} strokeWidth="2.4" strokeLinejoin="round" />
          <ellipse cx="32" cy="20" rx="12" ry="4" fill={secondary} fillOpacity="0.25" stroke={secondary} strokeWidth="1.8" />
          <path d="M24 23 L32 42 L40 23" fill="none" stroke={secondary} strokeWidth="1.6" strokeOpacity="0.85" />
        </g>
      );
    case 'prism':
    default:
      return (
        <g strokeLinejoin="round">
          <polygon points="32,14 49,44 15,44" fill={accent} fillOpacity="0.18" stroke={accent} strokeWidth="2.5" />
          <polygon points="32,23 41,40 23,40" fill="none" stroke={secondary} strokeWidth="1.8" strokeOpacity="0.85" />
        </g>
      );
  }
}

export const DropAvatar: React.FC<DropAvatarProps> = ({
  avatarId,
  displayName,
  size = 'md',
  className = '',
}) => {
  const gradId = useId().replace(/:/g, '');
  const preset = getAvatarPresetById(avatarId);
  const sizeClass = SIZE_CLASSES[size];

  if (preset) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 ring-1 ring-white/[0.14] select-none ${sizeClass} ${className}`}
        aria-label={displayName ? `Avatar de ${displayName} (${preset.label})` : preset.label}
      >
        <svg
          viewBox="0 0 64 64"
          width="64"
          height="64"
          className="w-full h-full block"
          role="img"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={preset.bgFrom} />
              <stop offset="100%" stopColor={preset.bgTo} />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="32" fill={`url(#${gradId})`} />
          {renderMotifGlyph(preset)}
        </svg>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full bg-[#131824] border border-[#DE1B34]/45 text-[#F5F2EB] font-bold shrink-0 select-none ${sizeClass} ${className}`}
      aria-label={displayName ? `Avatar de ${displayName}` : 'Avatar auditeur DROP'}
    >
      {getInitials(displayName)}
    </span>
  );
};
