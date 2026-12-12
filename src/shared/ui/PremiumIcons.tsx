import React, { useId } from 'react';

export interface PremiumIconProps {
  className?: string;
  active?: boolean;
}

/**
 * Suite d'icônes SVG haut de gamme DROP (duotone sculpté, dégradés métalliques
 * & accents studio Rubis/Or/Platine, zéro icône filaire générique sur les surfaces clés).
 */

export const DropPlayIcon: React.FC<PremiumIconProps> = ({ className = 'w-7 h-7' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`play-${uid}`} x1="6" y1="4" x2="24" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="65%" stopColor="#F5F2EB" />
          <stop offset="100%" stopColor="#FDE68A" />
        </linearGradient>
      </defs>
      <path
        d="M8.8 5.2C7.4 4.35 5.6 5.36 5.6 7V21C5.6 22.64 7.4 23.65 8.8 22.8L21.6 15.8C23.08 14.99 23.08 13.01 21.6 12.2L8.8 5.2Z"
        fill={`url(#play-${uid})`}
      />
      <path
        d="M8.8 6.4L19.4 12.2"
        stroke="#FFFFFF"
        strokeOpacity="0.65"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
};

export const DropPauseIcon: React.FC<PremiumIconProps> = ({ className = 'w-7 h-7' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`pause-${uid}`} x1="6" y1="5" x2="22" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#FDE68A" />
        </linearGradient>
      </defs>
      <rect x="6.5" y="5.5" width="5.5" height="17" rx="2.75" fill={`url(#pause-${uid})`} />
      <rect x="16" y="5.5" width="5.5" height="17" rx="2.75" fill={`url(#pause-${uid})`} />
    </svg>
  );
};

export const DropSkipBackIcon: React.FC<PremiumIconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="4" y="5.5" width="2.6" height="13" rx="1.3" fill="currentColor" fillOpacity="0.92" />
    <path
      d="M19.2 6.2C19.2 5.25 18.14 4.69 17.35 5.22L8.95 10.92C8.26 11.39 8.26 12.41 8.95 12.88L17.35 18.58C18.14 19.11 19.2 18.55 19.2 17.6V6.2Z"
      fill="currentColor"
      fillOpacity="0.88"
    />
    <path d="M17.2 7.5L11.2 11.6" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1" strokeLinecap="round" />
  </svg>
);

export const DropSkipForwardIcon: React.FC<PremiumIconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="17.4" y="5.5" width="2.6" height="13" rx="1.3" fill="currentColor" fillOpacity="0.92" />
    <path
      d="M4.8 6.2C4.8 5.25 5.86 4.69 6.65 5.22L15.05 10.92C15.74 11.39 15.74 12.41 15.05 12.88L6.65 18.58C5.86 19.11 4.8 18.55 4.8 17.6V6.2Z"
      fill="currentColor"
      fillOpacity="0.88"
    />
    <path d="M6.8 7.5L12.8 11.6" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1" strokeLinecap="round" />
  </svg>
);

export const DropShuffleIcon: React.FC<PremiumIconProps> = ({ className = 'w-5 h-5', active = false }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M3.5 7.5H7.2C9.2 7.5 10.6 8.8 12.1 11.1L12.9 12.4C14.4 14.7 15.8 16.5 18.1 16.5H20.2"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
    <path
      d="M3.5 16.5H7.2C8.7 16.5 9.8 15.8 10.8 14.5M14.2 9.5C15.2 8.2 16.4 7.5 18.1 7.5H20.2"
      stroke="currentColor"
      strokeOpacity={active ? '1' : '0.78'}
      strokeWidth="1.9"
      strokeLinecap="round"
    />
    <path d="M17.8 4.8L20.8 7.5L17.8 10.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M17.8 13.8L20.8 16.5L17.8 19.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const DropRepeatIcon: React.FC<PremiumIconProps & { mode?: number }> = ({
  className = 'w-5 h-5',
  mode = 0,
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M17.5 4.5L20.5 7.3L17.5 10.1"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M4.5 11.2V9.8C4.5 8.42 5.62 7.3 7 7.3H20"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
    <path
      d="M6.5 19.5L3.5 16.7L6.5 13.9"
      stroke="currentColor"
      strokeOpacity={mode > 0 ? '1' : '0.8'}
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M19.5 12.8V14.2C19.5 15.58 18.38 16.7 17 16.7H4"
      stroke="currentColor"
      strokeOpacity={mode > 0 ? '1' : '0.8'}
      strokeWidth="1.9"
      strokeLinecap="round"
    />
    {mode === 2 && (
      <g>
        <circle cx="12" cy="12" r="4.2" fill="#F59E0B" />
        <path d="M11.8 10.2H12.5V13.9H11.5V11.2H10.9V10.5L11.8 10.2Z" fill="#080A0F" />
      </g>
    )}
  </svg>
);

export const DropFlameIcon: React.FC<PremiumIconProps> = ({ className = 'w-5 h-5' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`flame-${uid}`} x1="12" y1="2" x2="12" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#DE1B34" />
        </linearGradient>
      </defs>
      <path
        d="M12.6 2.5C13.9 5.6 17.8 7.5 18.4 12.1C18.9 16.1 16.1 20.5 12 21.2C7.8 20.5 5.1 16.4 5.7 12.1C6.1 9.1 8 7.3 8.9 5.6C9.5 7.4 10.8 8.2 11.4 8.2C11.1 5.9 11.7 4 12.6 2.5Z"
        fill={`url(#flame-${uid})`}
      />
      <path
        d="M12 12.2C13.5 13.7 14.3 15.2 14.1 16.9C13.9 18.4 13 19.3 12 19.6C10.9 19.3 10.1 18.4 9.9 16.9C9.7 15.2 10.6 13.7 12 12.2Z"
        fill="#FFFBEB"
        fillOpacity="0.82"
      />
    </svg>
  );
};

export const DropCrownIcon: React.FC<PremiumIconProps> = ({ className = 'w-5 h-5' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`crown-${uid}`} x1="3" y1="5" x2="21" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>
      <path
        d="M3.5 16.8L2.2 7.6L7.9 11.5L12 4.8L16.1 11.5L21.8 7.6L20.5 16.8H3.5Z"
        fill={`url(#crown-${uid})`}
        stroke="#FEF9C3"
        strokeOpacity="0.6"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <rect x="4" y="18.2" width="16" height="2.4" rx="1.2" fill={`url(#crown-${uid})`} />
      <circle cx="12" cy="12.5" r="1.4" fill="#DE1B34" />
    </svg>
  );
};

export const DropEqualizerIcon: React.FC<PremiumIconProps> = ({ className = 'w-5 h-5', active = false }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`eq-${uid}`} x1="4" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={active ? '#FEF08A' : '#E2E8F0'} />
          <stop offset="100%" stopColor={active ? '#F59E0B' : '#94A3B8'} />
        </linearGradient>
      </defs>
      <path d="M5.5 4.5V19.5M12 4.5V19.5M18.5 4.5V19.5" stroke="currentColor" strokeOpacity="0.32" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="5.5" cy="9.5" r="2.4" fill={`url(#eq-${uid})`} />
      <circle cx="12" cy="14.5" r="2.4" fill={`url(#eq-${uid})`} />
      <circle cx="18.5" cy="8.2" r="2.4" fill={`url(#eq-${uid})`} />
    </svg>
  );
};

export const DropVideoStudioIcon: React.FC<PremiumIconProps> = ({ className = 'w-5 h-5' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`cam-${uid}`} x1="3" y1="6" x2="21" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#FDE68A" />
        </linearGradient>
      </defs>
      <rect x="2.8" y="6.2" width="13.2" height="11.6" rx="3.2" fill={`url(#cam-${uid})`} fillOpacity="0.92" />
      <path d="M16.2 10.2L20.4 7.7C21.1 7.3 22 7.8 22 8.6V15.4C22 16.2 21.1 16.7 20.4 16.3L16.2 13.8V10.2Z" fill={`url(#cam-${uid})`} fillOpacity="0.78" />
      <circle cx="7.4" cy="10.2" r="1.4" fill="#DE1B34" />
    </svg>
  );
};

export const DropLyricsIcon: React.FC<PremiumIconProps> = ({ className = 'w-5 h-5', active = false }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect
      x="8.2"
      y="3.2"
      width="7.6"
      height="11.4"
      rx="3.8"
      fill="currentColor"
      fillOpacity={active ? '0.95' : '0.24'}
      stroke="currentColor"
      strokeWidth="1.7"
    />
    <path d="M9.8 7H14.2M9.8 10H14.2" stroke={active ? '#080A0F' : 'currentColor'} strokeOpacity="0.7" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M5.5 11.4A6.5 6.5 0 0 0 18.5 11.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M12 17.9V21M8.8 21H15.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

export const DropPlaylistIcon: React.FC<PremiumIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3.2" y="5.2" width="12.6" height="2.2" rx="1.1" fill="currentColor" fillOpacity="0.92" />
    <rect x="3.2" y="10.2" width="10.6" height="2.2" rx="1.1" fill="currentColor" fillOpacity="0.72" />
    <rect x="3.2" y="15.2" width="7.8" height="2.2" rx="1.1" fill="currentColor" fillOpacity="0.52" />
    <circle cx="17.2" cy="15.8" r="4.2" fill="#DE1B34" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.6" />
    <path d="M17.2 13.8V17.8M15.2 15.8H19.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

export const DropVaultShieldIcon: React.FC<PremiumIconProps> = ({ className = 'w-5 h-5', active = false }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`vault-${uid}`} x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={active ? '#34D399' : '#CBD5E1'} />
          <stop offset="100%" stopColor={active ? '#059669' : '#64748B'} />
        </linearGradient>
      </defs>
      <path
        d="M12 2.8L4.8 5.8V11.6C4.8 16.4 7.8 20.4 12 21.6C16.2 20.4 19.2 16.4 19.2 11.6V5.8L12 2.8Z"
        fill={`url(#vault-${uid})`}
        fillOpacity={active ? '0.28' : '0.14'}
        stroke={`url(#vault-${uid})`}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M12 7.6V13.4M9.4 11.1L12 13.7L14.6 11.1"
        stroke={active ? '#34D399' : 'currentColor'}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M9.2 16.2H14.8" stroke={active ? '#6EE7B7' : 'currentColor'} strokeOpacity="0.7" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
};

export const DropDevicePhoneIcon: React.FC<PremiumIconProps> = ({ className = 'w-5 h-5' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`ph-${uid}`} x1="6" y1="2" x2="18" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#67E8F9" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
      </defs>
      <rect x="6" y="2.2" width="12" height="19.6" rx="3" fill={`url(#ph-${uid})`} fillOpacity="0.16" stroke={`url(#ph-${uid})`} strokeWidth="1.6" />
      <rect x="9.5" y="4.3" width="5" height="1.2" rx="0.6" fill="#67E8F9" fillOpacity="0.85" />
      <rect x="10" y="18.6" width="4" height="1.1" rx="0.55" fill="#E0F2FE" fillOpacity="0.75" />
    </svg>
  );
};

export const DropDeviceLaptopIcon: React.FC<PremiumIconProps> = ({ className = 'w-5 h-5' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`lp-${uid}`} x1="3" y1="4" x2="21" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <rect x="4" y="4.5" width="16" height="11.2" rx="2" fill={`url(#lp-${uid})`} fillOpacity="0.14" stroke={`url(#lp-${uid})`} strokeWidth="1.6" />
      <path d="M2.2 18.2H21.8C21.8 19.2 21 19.8 20 19.8H4C3 19.8 2.2 19.2 2.2 18.2Z" fill={`url(#lp-${uid})`} fillOpacity="0.82" />
    </svg>
  );
};

export const DropTrophyCrestIcon: React.FC<PremiumIconProps> = ({ className = 'w-5 h-5' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`tr-${uid}`} x1="5" y1="3" x2="19" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#DE1B34" />
        </linearGradient>
      </defs>
      <path
        d="M7 4H17V10.5C17 13.5 14.8 15.8 12 15.8C9.2 15.8 7 13.5 7 10.5V4Z"
        fill={`url(#tr-${uid})`}
        stroke="#FEF9C3"
        strokeOpacity="0.55"
        strokeWidth="0.9"
      />
      <path d="M7 6.2H4.3C4.3 9.4 5.3 11.4 7.3 11.8M17 6.2H19.7C19.7 9.4 18.7 11.4 16.7 11.8" stroke="#F59E0B" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M12 15.8V19.2M8.4 20.5H15.6" stroke="#FDE68A" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
};

/**
 * Détermine si un compte affiche le Badge Bleu de Certification DROP :
 * - Super Admin / comptes ADMIN : activé par défaut
 * - Artistes officiels (role === 'ARTIST' ou isArtist === true) : activé par défaut
 * - Tout autre compte (y compris Premium classique) : UNIQUEMENT si l'option Badge Bleu
 *   a été demandée et activée séparément (`blueBadgeVerified === true`).
 */
export function hasDropBlueBadge(params: {
  role?: string | null;
  isArtist?: boolean | null;
  blueBadgeVerified?: boolean | null;
  /** Conservé uniquement pour rétro-compatibilité de signature ; ne suffit plus seul. */
  plan?: string | null;
  effectivePlanId?: string | null;
}): boolean {
  if (params.role === 'ADMIN') return true;
  if (params.role === 'ARTIST' || params.isArtist === true) return true;
  if (params.blueBadgeVerified === true) return true;
  return false;
}

export function hasDropProDBadge(params: {
  proPlanTier?: string | null;
  isProActive?: boolean | null;
}): boolean {
  if (params.isProActive === true) return true;
  return params.proPlanTier === 'PRO_MONTHLY' || params.proPlanTier === 'PRO_ANNUAL';
}

export interface DropProDBadgeProps {
  className?: string;
  size?: number;
  label?: string;
}

/**
 * Badge Officiel DROP Pro (« D » vectorisé issu du logo officiel DROP avec triangle play intégré).
 * Attribué à tout abonnement Pro actif (Artiste Pro, Label Pro, Réseau Pro Métiers).
 */
export const DropProDBadge: React.FC<DropProDBadgeProps> = ({
  className = 'w-4 h-4',
  size,
  label = 'Abonné DROP Pro',
}) => {
  const uid = useId().replace(/:/g, '');
  const sizeStyle = size ? { width: size, height: size } : undefined;
  return (
    <span
      className="inline-flex items-center justify-center shrink-0 align-middle"
      title={label}
      aria-label={label}
      role="img"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        style={sizeStyle}
        className={size ? '' : className}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`dpd-bg-${uid}`} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1B1F2E" />
            <stop offset="100%" stopColor="#090B12" />
          </linearGradient>
          <linearGradient id={`dpd-d-${uid}`} x1="5" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="50%" stopColor="#F5B942" />
            <stop offset="100%" stopColor="#DE1B34" />
          </linearGradient>
        </defs>
        <rect
          x="1.25"
          y="1.25"
          width="21.5"
          height="21.5"
          rx="6"
          fill={`url(#dpd-bg-${uid})`}
          stroke={`url(#dpd-d-${uid})`}
          strokeWidth="1.25"
        />
        {/* Lettre D officielle DROP vectorisée : contour D arrondi + encoche diagonale + triangle Play */}
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M5.6 5.2H12.3C16.65 5.2 19.3 8.05 19.3 12C19.3 15.95 16.65 18.8 12.3 18.8H5.6V15.55L9.1 12.95V15.75H11.9C14.55 15.75 16.15 14.3 16.15 12C16.15 9.7 14.55 8.25 11.9 8.25H8.85L5.6 10.95V5.2ZM9.45 9.15V14.85L14.4 12L9.45 9.15Z"
          fill={`url(#dpd-d-${uid})`}
        />
      </svg>
    </span>
  );
};

export interface DropVerifiedBlueBadgeProps {
  className?: string;
  size?: number;
  label?: string;
}

/**
 * Badge Bleu Officiel de Certification DROP (sceau étoilé saphir multi-facettes + coche blanche).
 */
export const DropVerifiedBlueBadge: React.FC<DropVerifiedBlueBadgeProps> = ({
  className = 'w-4 h-4',
  size,
  label = 'Compte Certifié DROP',
}) => {
  const uid = useId().replace(/:/g, '');
  const sizeStyle = size ? { width: size, height: size } : undefined;
  return (
    <span
      className="inline-flex items-center justify-center shrink-0 align-middle"
      title={label}
      aria-label={label}
      role="img"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        style={sizeStyle}
        className={size ? '' : className}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`vb-${uid}`} x1="3" y1="2" x2="21" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="50%" stopColor="#0EA5E9" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>
        </defs>
        <path
          d="M12 1.8L14.65 3.65L17.85 3.45L19.15 6.35L21.9 8.05L21.2 11.2L22.5 14.1L20.1 16.25L19.6 19.45L16.45 20.05L14.2 22.35L11.2 21.15L8.2 22.35L5.95 20.05L2.8 19.45L2.3 16.25L0.9 14.1L2.2 11.2L1.5 8.05L4.25 6.35L5.55 3.45L8.75 3.65L12 1.8Z"
          fill={`url(#vb-${uid})`}
          stroke="#BAE6FD"
          strokeOpacity="0.65"
          strokeWidth="0.7"
          strokeLinejoin="round"
        />
        <path
          d="M7.6 12.2L10.55 15.1L16.55 9.1"
          stroke="#FFFFFF"
          strokeWidth="2.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
};
