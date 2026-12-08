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

/**
 * Médaillons vectoriels de collection (viewBox 96×96, 100 % SVG inline hors-ligne, 0 ms).
 * Chaque motif combine éclairage studio radial, biseautage métallique, relief spéculaire
 * et micro-détails d'ingénierie musicale haut de gamme.
 */
function renderCollectorArtwork(
  preset: AvatarPresetDefinition,
  idPrefix: string
): React.ReactNode {
  const { motif, accent, secondary } = preset;
  const gMain = `${idPrefix}-m`;
  const gSec = `${idPrefix}-s`;

  switch (motif) {
    case 'vinyl':
      return (
        <g>
          <defs>
            <linearGradient id={gMain} x1="18" y1="16" x2="78" y2="80" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3B0D18" />
              <stop offset="50%" stopColor="#0C0D12" />
              <stop offset="100%" stopColor="#260A12" />
            </linearGradient>
            <linearGradient id={gSec} x1="28" y1="22" x2="68" y2="74" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="48%" stopColor={accent} />
              <stop offset="100%" stopColor="#7F1D1D" />
            </linearGradient>
          </defs>
          {/* Disque vinyle 33T micro-sillonné */}
          <circle cx="48" cy="48" r="34" fill={`url(#${gMain})`} stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.2" />
          <circle cx="48" cy="48" r="30" fill="none" stroke="#FFFFFF" strokeOpacity="0.09" strokeWidth="0.8" />
          <circle cx="48" cy="48" r="26" fill="none" stroke={accent} strokeOpacity="0.28" strokeWidth="0.9" />
          <circle cx="48" cy="48" r="22" fill="none" stroke="#FFFFFF" strokeOpacity="0.1" strokeWidth="0.8" />
          <circle cx="48" cy="48" r="18" fill="none" stroke={secondary} strokeOpacity="0.32" strokeWidth="0.9" strokeDasharray="7 4" />
          {/* Reflet lumière anamorphique du vinyle */}
          <path d="M48 48 L22 26 A34 34 0 0 1 44 14 Z" fill="#FFFFFF" fillOpacity="0.11" />
          <path d="M48 48 L74 70 A34 34 0 0 1 52 82 Z" fill={secondary} fillOpacity="0.13" />
          {/* Macaron central Rubis & Or */}
          <circle cx="48" cy="48" r="13.5" fill={`url(#${gSec})`} stroke="#FEF3C7" strokeOpacity="0.7" strokeWidth="1.2" />
          <circle cx="48" cy="48" r="8.5" fill="none" stroke="#080A0F" strokeOpacity="0.35" strokeWidth="0.9" />
          <circle cx="48" cy="48" r="3.4" fill="#090B10" stroke="#FDE68A" strokeWidth="1.2" />
        </g>
      );

    case 'wave':
      return (
        <g>
          <defs>
            <linearGradient id={gMain} x1="14" y1="30" x2="82" y2="66" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="50%" stopColor={accent} />
              <stop offset="100%" stopColor="#EA580C" />
            </linearGradient>
          </defs>
          {/* Couronne harmonique de mastering */}
          <circle cx="48" cy="48" r="33" fill="#0B0D14" fillOpacity="0.55" stroke={accent} strokeOpacity="0.35" strokeWidth="1.2" />
          <circle cx="48" cy="48" r="26" fill="none" stroke="#FEF08A" strokeOpacity="0.16" strokeWidth="1" strokeDasharray="3 3" />
          {/* Halo onde */}
          <path
            d="M16 50 C25 22, 34 22, 48 48 C62 74, 71 74, 80 46"
            fill="none"
            stroke={accent}
            strokeOpacity="0.28"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d="M16 50 C25 22, 34 22, 48 48 C62 74, 71 74, 80 46"
            fill="none"
            stroke={`url(#${gMain})`}
            strokeWidth="3.6"
            strokeLinecap="round"
          />
          <path
            d="M20 40 C29 60, 38 60, 48 44 C58 28, 67 28, 76 52"
            fill="none"
            stroke={secondary}
            strokeOpacity="0.88"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="48" cy="48" r="3.6" fill="#FEF9C3" />
        </g>
      );

    case 'eq':
      return (
        <g>
          <defs>
            <linearGradient id={gMain} x1="48" y1="20" x2="48" y2="74" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#A7F3D0" />
              <stop offset="50%" stopColor={accent} />
              <stop offset="100%" stopColor="#065F46" />
            </linearGradient>
          </defs>
          {/* Losange acoustique cristallin */}
          <polygon
            points="48,14 82,48 48,82 14,48"
            fill="#071A14"
            fillOpacity="0.65"
            stroke={accent}
            strokeOpacity="0.45"
            strokeWidth="1.4"
          />
          <polygon
            points="48,20 76,48 48,76 20,48"
            fill="none"
            stroke="#A7F3D0"
            strokeOpacity="0.22"
            strokeWidth="0.9"
          />
          {/* 5 bandes égaliseur studio lumineuses */}
          <rect x="27" y="42" width="5.5" height="22" rx="2.75" fill={`url(#${gMain})`} />
          <rect x="36.2" y="30" width="5.5" height="34" rx="2.75" fill="#F5F2EB" />
          <rect x="45.3" y="23" width="5.5" height="41" rx="2.75" fill={`url(#${gMain})`} />
          <rect x="54.4" y="33" width="5.5" height="31" rx="2.75" fill="#F5F2EB" />
          <rect x="63.5" y="40" width="5.5" height="24" rx="2.75" fill={`url(#${gMain})`} />
          {/* LEDs crête */}
          <circle cx="48" cy="18.5" r="2.2" fill="#A7F3D0" />
        </g>
      );

    case 'pulse':
      return (
        <g>
          <defs>
            <linearGradient id={gMain} x1="16" y1="48" x2="80" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#7DD3FC" />
              <stop offset="50%" stopColor={accent} />
              <stop offset="100%" stopColor="#38BDF8" />
            </linearGradient>
          </defs>
          <circle cx="48" cy="48" r="32" fill="#071521" fillOpacity="0.6" stroke="#38BDF8" strokeOpacity="0.38" strokeWidth="1.4" />
          <circle cx="48" cy="48" r="24" fill="none" stroke="#7DD3FC" strokeOpacity="0.2" strokeWidth="1" />
          <path
            d="M16 49 H30 L37 28 L44 68 L53 33 L60 49 H80"
            fill="none"
            stroke={accent}
            strokeOpacity="0.32"
            strokeWidth="7.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M16 49 H30 L37 28 L44 68 L53 33 L60 49 H80"
            fill="none"
            stroke={`url(#${gMain})`}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="53" cy="33" r="3.4" fill="#FFFFFF" stroke={accent} strokeWidth="1.4" />
        </g>
      );

    case 'crown':
      return (
        <g>
          <defs>
            <linearGradient id={gMain} x1="24" y1="24" x2="72" y2="70" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="48%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#92400E" />
            </linearGradient>
            <radialGradient id={gSec} cx="50%" cy="45%" r="48%">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#080A0F" stopOpacity="0" />
            </radialGradient>
          </defs>
          {/* Rayons royaux discrets */}
          <circle cx="48" cy="48" r="35" fill={`url(#${gSec})`} />
          <circle cx="48" cy="48" r="32" fill="none" stroke="#FDE68A" strokeOpacity="0.28" strokeWidth="1" strokeDasharray="2 5" />
          {/* Couronne sculptée facettée */}
          <path
            d="M22 61 L25 32 L38 45 L48 25 L58 45 L71 32 L74 61 Z"
            fill={`url(#${gMain})`}
            stroke="#FEF9C3"
            strokeOpacity="0.85"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Facette d'ombre royale */}
          <path d="M48 25 L58 45 L71 32 L74 61 H48 Z" fill="#78350F" fillOpacity="0.28" />
          {/* Base sertie */}
          <rect x="23" y="64" width="50" height="6.5" rx="3.25" fill={`url(#${gMain})`} stroke="#FEF3C7" strokeWidth="1" />
          {/* Joyaux rubis & perles */}
          <circle cx="48" cy="23.5" r="3.2" fill="#FEF08A" />
          <circle cx="24.5" cy="30.5" r="2.6" fill="#FEF08A" />
          <circle cx="71.5" cy="30.5" r="2.6" fill="#FEF08A" />
          <polygon points="48,43 52,49 48,55 44,49" fill={secondary} stroke="#FEF08A" strokeWidth="1" />
        </g>
      );

    case 'disc':
      return (
        <g>
          <defs>
            <linearGradient id={gMain} x1="16" y1="16" x2="74" y2="74" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FED7AA" />
              <stop offset="48%" stopColor={accent} />
              <stop offset="100%" stopColor="#7C2D12" />
            </linearGradient>
          </defs>
          {/* Platine DJ cuivre & platine */}
          <circle cx="44" cy="50" r="29" fill="#0B0D14" stroke={`url(#${gMain})`} strokeWidth="2.8" />
          <circle cx="44" cy="50" r="23" fill="none" stroke="#FDBA74" strokeOpacity="0.35" strokeWidth="1.2" strokeDasharray="2 3.5" />
          <circle cx="44" cy="50" r="14" fill="none" stroke={secondary} strokeOpacity="0.55" strokeWidth="1.4" />
          <circle cx="44" cy="50" r="6" fill={`url(#${gMain})`} />
          <circle cx="44" cy="50" r="2.2" fill="#080A0F" />
          {/* Bras de lecture en S + cellule */}
          <circle cx="73" cy="26" r="6.5" fill="#1E2433" stroke="#FDBA74" strokeWidth="1.5" />
          <circle cx="73" cy="26" r="2.2" fill="#F59E0B" />
          <path d="M73 32.5 C73 46, 68 54, 58 61" fill="none" stroke="#F5F2EB" strokeWidth="2.6" strokeLinecap="round" />
          <rect x="52.5" y="59" width="7.5" height="4.2" rx="1.4" transform="rotate(-34 56 61)" fill={secondary} />
        </g>
      );

    case 'headphones':
      return (
        <g>
          <defs>
            <linearGradient id={gMain} x1="22" y1="20" x2="74" y2="74" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FDA4AF" />
              <stop offset="45%" stopColor={accent} />
              <stop offset="100%" stopColor="#881337" />
            </linearGradient>
          </defs>
          {/* Onde d'ambiance studio derrière le casque */}
          <circle cx="48" cy="50" r="31" fill="none" stroke={accent} strokeOpacity="0.25" strokeWidth="1.2" />
          {/* Arceau rembourré */}
          <path
            d="M23 52 V45 A25 25 0 0 1 73 45 V52"
            fill="none"
            stroke="#F5F2EB"
            strokeWidth="4.8"
            strokeLinecap="round"
          />
          <path
            d="M28 44 A20 20 0 0 1 68 44"
            fill="none"
            stroke={accent}
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Oreillette gauche & droite avec coussinet & liseré métallique */}
          <rect x="16" y="46" width="13.5" height="24" rx="6.75" fill={`url(#${gMain})`} stroke="#FFE4E6" strokeOpacity="0.7" strokeWidth="1.3" />
          <rect x="27" y="49" width="4.5" height="18" rx="2.2" fill="#0B0D14" />
          <rect x="66.5" y="46" width="13.5" height="24" rx="6.75" fill={`url(#${gMain})`} stroke="#FFE4E6" strokeOpacity="0.7" strokeWidth="1.3" />
          <rect x="64.5" y="49" width="4.5" height="18" rx="2.2" fill="#0B0D14" />
          {/* Symbole acoustique central */}
          <path d="M43 52 L53 57 L43 62 Z" fill="#FDE68A" />
        </g>
      );

    case 'mic':
      return (
        <g>
          <defs>
            <linearGradient id={gMain} x1="36" y1="18" x2="60" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="55%" stopColor="#CBD5E1" />
              <stop offset="100%" stopColor="#64748B" />
            </linearGradient>
          </defs>
          {/* Halo studio */}
          <circle cx="48" cy="36" r="22" fill={secondary} fillOpacity="0.16" />
          {/* Capsule micro broadcast à grille tressée */}
          <rect x="37" y="18" width="22" height="34" rx="11" fill={`url(#${gMain})`} stroke="#FFFFFF" strokeWidth="1.4" />
          <path d="M40 27 H56 M40 33 H56 M40 39 H56" stroke="#0F172A" strokeOpacity="0.45" strokeWidth="1.6" strokeLinecap="round" />
          <rect x="37" y="42" width="22" height="4" fill={secondary} />
          {/* Berceau suspension or */}
          <path d="M29 45 A19 19 0 0 0 67 45" fill="none" stroke={secondary} strokeWidth="3.2" strokeLinecap="round" />
          <line x1="48" y1="64" x2="48" y2="75" stroke={secondary} strokeWidth="3.2" strokeLinecap="round" />
          <rect x="35" y="73" width="26" height="4.2" rx="2.1" fill={`url(#${gMain})`} />
        </g>
      );

    case 'speaker':
      return (
        <g>
          <defs>
            <radialGradient id={gMain} cx="42%" cy="38%" r="60%">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="55%" stopColor="#0C4A6E" />
              <stop offset="100%" stopColor="#080A0F" />
            </radialGradient>
          </defs>
          {/* Enceinte monitoring studio */}
          <rect x="24" y="15" width="48" height="66" rx="11" fill="#0B101A" stroke="#38BDF8" strokeOpacity="0.55" strokeWidth="1.8" />
          <rect x="28" y="19" width="40" height="58" rx="8" fill="none" stroke="#FFFFFF" strokeOpacity="0.1" strokeWidth="1" />
          {/* Tweeter dôme */}
          <circle cx="48" cy="32" r="7.5" fill="#131B2B" stroke="#10B981" strokeWidth="1.6" />
          <circle cx="48" cy="32" r="3" fill="#6EE7B7" />
          {/* Woofer membrane Kevlar */}
          <circle cx="48" cy="57" r="14.5" fill={`url(#${gMain})`} stroke="#7DD3FC" strokeWidth="1.8" />
          <circle cx="48" cy="57" r="9" fill="none" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1" />
          <circle cx="48" cy="57" r="4.6" fill="#080A0F" stroke="#10B981" strokeWidth="1.5" />
          <circle cx="46.5" cy="55.5" r="1.3" fill="#FFFFFF" fillOpacity="0.8" />
        </g>
      );

    case 'star':
      return (
        <g>
          <defs>
            <linearGradient id={gMain} x1="22" y1="18" x2="74" y2="78" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="50%" stopColor={accent} />
              <stop offset="100%" stopColor={secondary} />
            </linearGradient>
          </defs>
          {/* Anneau orbital gravé */}
          <circle cx="48" cy="48" r="33" fill="none" stroke="#FDE68A" strokeOpacity="0.3" strokeWidth="1.2" />
          <circle cx="48" cy="48" r="27" fill="none" stroke={secondary} strokeOpacity="0.28" strokeWidth="0.9" strokeDasharray="4 4" />
          {/* Étoile boussole facettée à 8 pointes */}
          <polygon
            points="48,14 54.5,38 78,48 54.5,58 48,82 41.5,58 18,48 41.5,38"
            fill={`url(#${gMain})`}
            stroke="#FEF9C3"
            strokeOpacity="0.8"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <polygon points="48,26 52,44 70,48 52,52 48,70 44,52 26,48 44,44" fill="#FFFBEB" fillOpacity="0.35" />
          <circle cx="48" cy="48" r="4.5" fill="#090B12" stroke="#FEF08A" strokeWidth="1.5" />
        </g>
      );

    case 'drum':
      return (
        <g>
          <defs>
            <linearGradient id={gMain} x1="26" y1="24" x2="70" y2="74" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FDBA74" />
              <stop offset="50%" stopColor={accent} />
              <stop offset="100%" stopColor="#7C2D12" />
            </linearGradient>
          </defs>
          {/* Tambour royal sculpté + cordages géométriques */}
          <path
            d="M27 28 H69 L60 72 H36 Z"
            fill={`url(#${gMain})`}
            stroke="#FED7AA"
            strokeOpacity="0.8"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <ellipse cx="48" cy="28" rx="21" ry="6.8" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.8" />
          <ellipse cx="48" cy="28" rx="14" ry="3.8" fill="none" stroke="#9A3412" strokeOpacity="0.4" strokeWidth="1.1" />
          {/* Cordages croisés */}
          <path
            d="M31 33 L40 69 L48 34 L56 69 L65 33"
            fill="none"
            stroke="#FEF3C7"
            strokeOpacity="0.88"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M35 52 H61" stroke="#F59E0B" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );

    case 'prism':
    default:
      return (
        <g>
          <defs>
            <linearGradient id={gMain} x1="22" y1="20" x2="74" y2="74" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#E9D5FF" />
              <stop offset="50%" stopColor={accent} />
              <stop offset="100%" stopColor="#4C1D95" />
            </linearGradient>
            <linearGradient id={gSec} x1="48" y1="26" x2="76" y2="72" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          {/* Faisceaux lumineux réfractés */}
          <path d="M12 52 L42 46" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="2" strokeLinecap="round" />
          <path d="M56 44 L84 36" stroke="#FDE68A" strokeOpacity="0.75" strokeWidth="2" strokeLinecap="round" />
          <path d="M58 49 L84 49" stroke="#C084FC" strokeOpacity="0.8" strokeWidth="2" strokeLinecap="round" />
          <path d="M56 54 L84 62" stroke="#FB7185" strokeOpacity="0.75" strokeWidth="2" strokeLinecap="round" />
          {/* Prisme 3D cristallin */}
          <polygon
            points="48,17 75,69 21,69"
            fill={`url(#${gMain})`}
            fillOpacity="0.45"
            stroke="#E9D5FF"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <polygon points="48,17 75,69 48,60" fill={`url(#${gSec})`} fillOpacity="0.35" />
          <polygon points="48,32 61,60 35,60" fill="none" stroke="#FEF08A" strokeOpacity="0.85" strokeWidth="1.4" />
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
  const uid = useId().replace(/:/g, '');
  const preset = getAvatarPresetById(avatarId);
  const sizeClass = SIZE_CLASSES[size];

  if (preset) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 ring-1 ring-white/20 shadow-[0_6px_18px_rgba(4,6,12,0.55)] select-none ${sizeClass} ${className}`}
        aria-label={displayName ? `Avatar de ${displayName} (${preset.label})` : preset.label}
      >
        <svg
          viewBox="0 0 96 96"
          width="96"
          height="96"
          className="w-full h-full block"
          role="img"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id={`bg-${uid}`} cx="32%" cy="24%" r="82%">
              <stop offset="0%" stopColor={preset.accent} stopOpacity="0.38" />
              <stop offset="45%" stopColor={preset.bgFrom} />
              <stop offset="100%" stopColor={preset.bgTo} />
            </radialGradient>
            <linearGradient id={`rim-${uid}`} x1="8" y1="6" x2="88" y2="90" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.48" />
              <stop offset="45%" stopColor={preset.accent} stopOpacity="0.65" />
              <stop offset="100%" stopColor={preset.secondary} stopOpacity="0.55" />
            </linearGradient>
            <linearGradient id={`gloss-${uid}`} x1="0" y1="0" x2="0" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
            <clipPath id={`clip-${uid}`}>
              <circle cx="48" cy="48" r="46" />
            </clipPath>
          </defs>

          <g clipPath={`url(#clip-${uid})`}>
            <rect width="96" height="96" fill={`url(#bg-${uid})`} />
            {renderCollectorArtwork(preset, uid)}
            {/* Reflet verre bombé supérieur (effet bijou / médaillon Apple) */}
            <ellipse cx="48" cy="14" rx="44" ry="26" fill={`url(#gloss-${uid})`} />
          </g>

          {/* Liseré biseauté métallique */}
          <circle cx="48" cy="48" r="46.2" fill="none" stroke={`url(#rim-${uid})`} strokeWidth="2.2" />
          <circle cx="48" cy="48" r="43.5" fill="none" stroke="#05070C" strokeOpacity="0.5" strokeWidth="1" />
        </svg>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full bg-gradient-to-br from-[#231424] to-[#0B0E17] border border-[#DE1B34]/50 text-[#F5F2EB] font-bold shadow-[0_6px_16px_rgba(4,6,12,0.5)] shrink-0 select-none ${sizeClass} ${className}`}
      aria-label={displayName ? `Avatar de ${displayName}` : 'Avatar auditeur DROP'}
    >
      {getInitials(displayName)}
    </span>
  );
};
