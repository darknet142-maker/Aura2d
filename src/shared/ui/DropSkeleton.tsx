import React, { useEffect, useState } from 'react';

export interface SkeletonBlockProps {
  className?: string;
}

/**
 * Bloc squelette ultra-léger DROP/OVIO :
 * - Réserve l'espace exact (CLS = 0)
 * - Shimmer GPU composite-only (respecte prefers-reduced-motion)
 */
export const DropSkeletonBlock: React.FC<SkeletonBlockProps> = ({ className = '' }) => (
  <div
    aria-hidden="true"
    className={`drop-skeleton-shimmer rounded-xl bg-white/[0.06] border border-white/[0.04] ${className}`}
  />
);

/**
 * Évite tout flash visuel de squelette si le chunk/donnée arrive en < 120ms (cache mémoire/SW).
 */
export const DelayedSkeletonFallback: React.FC<{
  delayMs?: number;
  children: React.ReactNode;
}> = ({ delayMs = 120, children }) => {
  const [visible, setVisible] = useState(delayMs <= 0);

  useEffect(() => {
    if (delayMs <= 0) return;
    const timer = window.setTimeout(() => setVisible(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs]);

  if (!visible) return null;
  return <>{children}</>;
};

export const AppScreenSkeleton: React.FC<{ label?: string }> = ({ label = 'Chargement de DROP...' }) => (
  <div
    role="status"
    aria-live="polite"
    aria-label={label}
    className="flex-1 w-full h-full min-h-[320px] flex flex-col justify-between bg-[#080A0F] p-5 sm:p-6 gap-5"
  >
    <div className="flex items-center justify-between gap-3">
      <DropSkeletonBlock className="w-24 h-8 rounded-full" />
      <DropSkeletonBlock className="w-20 h-7 rounded-full" />
      <div className="flex items-center gap-2">
        <DropSkeletonBlock className="w-10 h-10 rounded-full" />
        <DropSkeletonBlock className="w-10 h-10 rounded-full" />
      </div>
    </div>

    <div className="flex-1 flex flex-col items-center justify-center gap-4 max-w-md w-full mx-auto">
      <DropSkeletonBlock className="w-56 h-56 sm:w-64 sm:h-64 rounded-[28px]" />
      <div className="w-full space-y-2">
        <DropSkeletonBlock className="w-3/5 h-5 mx-auto" />
        <DropSkeletonBlock className="w-2/5 h-3.5 mx-auto" />
      </div>
      <DropSkeletonBlock className="w-full h-2 rounded-full mt-2" />
      <div className="w-full grid grid-cols-5 gap-2 pt-2">
        <DropSkeletonBlock className="h-11 rounded-full" />
        <DropSkeletonBlock className="h-11 rounded-full" />
        <DropSkeletonBlock className="h-12 rounded-full" />
        <DropSkeletonBlock className="h-11 rounded-full" />
        <DropSkeletonBlock className="h-11 rounded-full" />
      </div>
    </div>

    <span className="sr-only">{label}</span>
  </div>
);

export const CentralTabSkeleton: React.FC = () => (
  <div role="status" aria-live="polite" aria-label="Chargement de la section" className="space-y-4 py-1">
    <div className="flex items-center gap-2 overflow-hidden">
      <DropSkeletonBlock className="h-8 w-24 rounded-full shrink-0" />
      <DropSkeletonBlock className="h-8 w-28 rounded-full shrink-0" />
      <DropSkeletonBlock className="h-8 w-24 rounded-full shrink-0" />
    </div>
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div key={idx} className="space-y-2">
          <DropSkeletonBlock className="aspect-square w-full rounded-2xl" />
          <DropSkeletonBlock className="h-3.5 w-4/5" />
          <DropSkeletonBlock className="h-3 w-3/5" />
        </div>
      ))}
    </div>
    <span className="sr-only">Chargement du contenu...</span>
  </div>
);

export const OvioFeedSkeleton: React.FC = () => (
  <div role="status" aria-live="polite" aria-label="Chargement des clips OVIO" className="space-y-4 py-1">
    <div className="flex items-center justify-between gap-2">
      <DropSkeletonBlock className="h-7 w-32 rounded-lg" />
      <DropSkeletonBlock className="h-8 w-36 rounded-full" />
    </div>
    <div className="flex items-center gap-2 overflow-hidden">
      {Array.from({ length: 5 }).map((_, i) => (
        <DropSkeletonBlock key={i} className="h-8 w-24 rounded-full shrink-0" />
      ))}
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx} className="space-y-2.5 p-2.5 rounded-2xl bg-[#0D1017]/80 border border-white/[0.06]">
          <DropSkeletonBlock className="aspect-video w-full rounded-xl" />
          <div className="flex items-start gap-2.5">
            <DropSkeletonBlock className="w-9 h-9 rounded-full shrink-0" />
            <div className="flex-1 space-y-1.5">
              <DropSkeletonBlock className="h-3.5 w-4/5" />
              <DropSkeletonBlock className="h-3 w-3/5" />
            </div>
          </div>
        </div>
      ))}
    </div>
    <span className="sr-only">Chargement des clips vidéo OVIO...</span>
  </div>
);

export const AdminPanelSkeleton: React.FC = () => (
  <div role="status" aria-live="polite" aria-label="Chargement du module Admin" className="space-y-4 w-full">
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <DropSkeletonBlock key={i} className="h-24 rounded-2xl" />
      ))}
    </div>
    <DropSkeletonBlock className="h-64 rounded-2xl" />
    <span className="sr-only">Chargement des données temps réel...</span>
  </div>
);
