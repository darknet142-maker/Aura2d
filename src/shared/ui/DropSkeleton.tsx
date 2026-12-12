import React, { useEffect, useState } from 'react';

export interface SkeletonBlockProps {
  className?: string;
}

/**
 * Bloc squelette ultra-léger DROP :
 * - Réserve l'espace exact de la vraie interface (CLS = 0)
 * - Shimmer GPU composite-only (respecte prefers-reduced-motion)
 */
export const DropSkeletonBlock: React.FC<SkeletonBlockProps> = ({ className = '' }) => (
  <div
    aria-hidden="true"
    className={`drop-skeleton-shimmer rounded-xl bg-white/[0.06] border border-white/[0.04] ${className}`}
  />
);

/**
 * Évite tout flash visuel de squelette si le chunk/donnée arrive en < 100ms (cache mémoire/SW).
 */
export const DelayedSkeletonFallback: React.FC<{
  delayMs?: number;
  children: React.ReactNode;
}> = ({ delayMs = 90, children }) => {
  const [visible, setVisible] = useState(delayMs <= 0);

  useEffect(() => {
    if (delayMs <= 0) return;
    const timer = window.setTimeout(() => setVisible(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs]);

  if (!visible) return null;
  return <>{children}</>;
};

/**
 * 1. Squelette structurel fidèle du Lecteur Immersif DROP (mobile plein écran + Split-Deck desktop).
 */
export const AppScreenSkeleton: React.FC<{ label?: string }> = ({
  label = 'Chargement de DROP...',
}) => (
  <div
    role="status"
    aria-live="polite"
    aria-label={label}
    className="flex-1 w-full h-full min-h-[100dvh] bg-[#080A0F] flex items-center justify-center overflow-hidden"
  >
    <div className="w-full h-full lg:max-w-[1460px] lg:h-[94dvh] lg:px-6 flex items-center justify-center lg:gap-5">
      {/* DECK GAUCHE — Structure exacte du Lecteur 3D */}
      <div className="w-full max-w-[450px] lg:w-[440px] lg:shrink-0 h-full flex flex-col justify-between px-4 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] lg:rounded-[28px] lg:bg-[#0B0E16]/90 lg:border lg:border-white/[0.08]">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <DropSkeletonBlock className="w-11 sm:w-24 h-11 rounded-full" />
            <DropSkeletonBlock className="w-11 h-11 rounded-full" />
          </div>
          <DropSkeletonBlock className="w-20 h-6 rounded-full" />
          <div className="flex items-center justify-end gap-1.5">
            <DropSkeletonBlock className="w-11 h-11 rounded-full" />
            <DropSkeletonBlock className="w-11 h-11 rounded-full" />
            <DropSkeletonBlock className="w-11 h-11 rounded-full" />
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center py-4 min-h-[240px]">
          <div className="relative w-full flex items-center justify-center gap-3 overflow-hidden px-2">
            <DropSkeletonBlock className="w-28 h-28 sm:w-32 sm:h-32 rounded-[20px] opacity-40 shrink-0 -ml-10" />
            <DropSkeletonBlock className="w-56 h-56 sm:w-64 sm:h-64 rounded-[26px] shrink-0" />
            <DropSkeletonBlock className="w-28 h-28 sm:w-32 sm:h-32 rounded-[20px] opacity-40 shrink-0 -mr-10" />
          </div>
        </div>

        <div className="space-y-4 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-2 flex-1 min-w-0">
              <DropSkeletonBlock className="h-5 w-3/4 rounded-lg" />
              <div className="flex items-center gap-2">
                <DropSkeletonBlock className="h-3.5 w-28 rounded-md" />
                <DropSkeletonBlock className="h-4 w-14 rounded-full" />
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <DropSkeletonBlock className="w-10 h-10 rounded-full" />
              <DropSkeletonBlock className="w-10 h-10 rounded-full" />
              <DropSkeletonBlock className="w-10 h-10 rounded-full" />
            </div>
          </div>

          <div className="space-y-1.5">
            <DropSkeletonBlock className="w-full h-2 rounded-full" />
            <div className="flex items-center justify-between">
              <DropSkeletonBlock className="w-10 h-3 rounded" />
              <DropSkeletonBlock className="w-16 h-4 rounded-full" />
              <DropSkeletonBlock className="w-10 h-3 rounded" />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 px-1 pt-1">
            <DropSkeletonBlock className="w-11 h-11 rounded-full" />
            <DropSkeletonBlock className="w-12 h-12 rounded-full" />
            <DropSkeletonBlock className="w-16 h-16 rounded-full" />
            <DropSkeletonBlock className="w-12 h-12 rounded-full" />
            <DropSkeletonBlock className="w-11 h-11 rounded-full" />
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <DropSkeletonBlock className="h-8 w-28 rounded-full" />
            <DropSkeletonBlock className="h-8 w-24 rounded-full" />
            <DropSkeletonBlock className="h-8 w-24 rounded-full" />
          </div>
        </div>
      </div>

      {/* DECK DROIT DESKTOP — Console Central */}
      <div className="hidden lg:flex flex-1 h-full rounded-[28px] bg-[#080A0F]/85 border border-white/[0.08] p-5 flex-col justify-between gap-4 overflow-hidden">
        <div className="flex items-center justify-between pb-3 border-b border-white/[0.07]">
          <div className="flex items-center gap-2.5">
            <DropSkeletonBlock className="w-20 h-6 rounded-full" />
            <DropSkeletonBlock className="w-16 h-5 rounded-md" />
          </div>
          <div className="flex items-center gap-2">
            <DropSkeletonBlock className="w-10 h-10 rounded-full" />
            <DropSkeletonBlock className="w-20 h-10 rounded-full" />
            <DropSkeletonBlock className="w-20 h-10 rounded-full" />
          </div>
        </div>

        <DropSkeletonBlock className="w-full h-11 rounded-2xl shrink-0" />

        <div className="flex items-center gap-2 shrink-0">
          {Array.from({ length: 5 }).map((_, i) => (
            <DropSkeletonBlock key={i} className="h-9 flex-1 rounded-xl" />
          ))}
        </div>

        <div className="flex-1 overflow-hidden">
          <CentralTabSkeleton nested />
        </div>
      </div>
    </div>
    <span className="sr-only">{label}</span>
  </div>
);

/**
 * 2. Squelette structurel fidèle de la nouvelle carte luxe d'Authentification DROP.
 * Reproduit : Portrait buste haut-gauche + Logo/Titre haut-droite + Pilule Google + 3 avantages + Pied.
 */
export const AuthPortalSkeleton: React.FC<{ label?: string }> = ({
  label = 'Chargement du portail sécurisé...',
}) => (
  <div
    role="status"
    aria-live="polite"
    aria-label={label}
    className="flex-1 w-full min-h-[100dvh] bg-[#090412] flex flex-col justify-end lg:justify-center lg:items-end px-4 pb-6 pt-20 sm:px-8 sm:pb-10 lg:py-10 lg:px-14 xl:px-24"
  >
    <div className="w-full max-w-[404px] mx-auto lg:mx-0 rounded-[28px] bg-[#0E0C14]/90 border border-amber-400/20 p-5 sm:p-6 space-y-5">
      {/* Haut : portrait buste gauche + marque/titre droite */}
      <div className="grid grid-cols-[120px_1fr] items-center gap-4 pt-2">
        <DropSkeletonBlock className="w-[120px] h-[132px] rounded-2xl" />
        <div className="space-y-2.5">
          <DropSkeletonBlock className="w-24 h-6 rounded-full" />
          <DropSkeletonBlock className="w-full h-5 rounded-lg" />
          <DropSkeletonBlock className="w-4/5 h-5 rounded-lg" />
        </div>
      </div>

      {/* Pilule principale Continuer avec Google */}
      <DropSkeletonBlock className="w-full h-[54px] rounded-full" />

      {/* Séparateur D R O P */}
      <div className="flex items-center gap-3">
        <DropSkeletonBlock className="h-px flex-1 rounded-full" />
        <DropSkeletonBlock className="w-14 h-3 rounded" />
        <DropSkeletonBlock className="h-px flex-1 rounded-full" />
      </div>

      {/* 3 colonnes d'avantages */}
      <div className="grid grid-cols-3 gap-2 py-1">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="flex flex-col items-center gap-2">
            <DropSkeletonBlock className="w-6 h-6 rounded-full" />
            <DropSkeletonBlock className="w-16 h-2.5 rounded" />
          </div>
        ))}
      </div>

      {/* Lien inscription + Signature entité */}
      <div className="space-y-3 pt-2 border-t border-white/[0.06] flex flex-col items-center">
        <DropSkeletonBlock className="w-56 h-3.5 rounded" />
        <DropSkeletonBlock className="w-44 h-3 rounded" />
      </div>
    </div>
    <span className="sr-only">{label}</span>
  </div>
);

/**
 * 3. Squelette structurel fidèle de Central Explorer (statuts 4h + filtres + grille pochettes).
 */
export const CentralTabSkeleton: React.FC<{ nested?: boolean }> = ({ nested = false }) => (
  <div
    role={nested ? undefined : 'status'}
    aria-live={nested ? undefined : 'polite'}
    aria-label={nested ? undefined : 'Chargement de la section'}
    aria-hidden={nested || undefined}
    className="space-y-4 py-1"
  >
    <div className="flex items-center gap-3 overflow-hidden pb-1">
      {Array.from({ length: 5 }).map((_, idx) => (
        <div key={idx} className="flex flex-col items-center gap-1.5 shrink-0">
          <DropSkeletonBlock className="w-14 h-14 rounded-full" />
          <DropSkeletonBlock className="w-12 h-2.5 rounded" />
        </div>
      ))}
    </div>

    <div className="flex items-center gap-2 overflow-hidden">
      <DropSkeletonBlock className="h-8 w-20 rounded-full shrink-0" />
      <DropSkeletonBlock className="h-8 w-24 rounded-full shrink-0" />
      <DropSkeletonBlock className="h-8 w-28 rounded-full shrink-0" />
      <DropSkeletonBlock className="h-8 w-20 rounded-full shrink-0" />
    </div>

    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div key={idx} className="rounded-2xl bg-white/[0.02] border border-white/[0.05] p-2 space-y-2">
          <DropSkeletonBlock className="aspect-square w-full rounded-xl" />
          <DropSkeletonBlock className="h-3.5 w-4/5 rounded" />
          <div className="flex items-center justify-between gap-2">
            <DropSkeletonBlock className="h-2.5 w-3/5 rounded" />
            <DropSkeletonBlock className="h-2.5 w-8 rounded" />
          </div>
        </div>
      ))}
    </div>
    <span className="sr-only">Chargement du contenu...</span>
  </div>
);

/**
 * 4. Squelette structurel fidèle de Central Classements (podium + lignes classées).
 */
export const CentralRankingsSkeleton: React.FC = () => (
  <div role="status" aria-live="polite" aria-label="Chargement des classements" className="space-y-4 py-1">
    <div className="flex items-center gap-2 overflow-hidden">
      <DropSkeletonBlock className="h-9 w-28 rounded-xl shrink-0" />
      <DropSkeletonBlock className="h-9 w-28 rounded-xl shrink-0" />
      <DropSkeletonBlock className="h-9 w-24 rounded-xl shrink-0" />
    </div>
    <div className="grid grid-cols-3 gap-2.5">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-3 flex flex-col items-center gap-2">
          <DropSkeletonBlock className="w-7 h-5 rounded-full" />
          <DropSkeletonBlock className="w-16 h-16 rounded-2xl" />
          <DropSkeletonBlock className="w-4/5 h-3 rounded" />
          <DropSkeletonBlock className="w-3/5 h-2.5 rounded" />
        </div>
      ))}
    </div>
    <div className="space-y-2">
      {Array.from({ length: 5 }).map((_, idx) => (
        <div key={idx} className="rounded-2xl bg-white/[0.02] border border-white/[0.05] p-2.5 flex items-center gap-3">
          <DropSkeletonBlock className="w-7 h-7 rounded-lg shrink-0" />
          <DropSkeletonBlock className="w-11 h-11 rounded-xl shrink-0" />
          <div className="flex-1 space-y-1.5 min-w-0">
            <DropSkeletonBlock className="h-3.5 w-3/5 rounded" />
            <DropSkeletonBlock className="h-2.5 w-2/5 rounded" />
          </div>
          <DropSkeletonBlock className="w-14 h-6 rounded-full shrink-0" />
        </div>
      ))}
    </div>
    <span className="sr-only">Chargement des classements...</span>
  </div>
);

/**
 * 5. Squelette structurel fidèle de Central Awards (bannière cérémonie + catégories).
 */
export const CentralAwardsSkeleton: React.FC = () => (
  <div role="status" aria-live="polite" aria-label="Chargement des Awards" className="space-y-4 py-1">
    <div className="rounded-2xl bg-white/[0.03] border border-amber-400/15 p-4 space-y-2.5">
      <DropSkeletonBlock className="w-28 h-4 rounded-full" />
      <DropSkeletonBlock className="w-3/4 h-6 rounded-lg" />
      <DropSkeletonBlock className="w-full h-3.5 rounded" />
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <DropSkeletonBlock className="w-32 h-4 rounded" />
            <DropSkeletonBlock className="w-8 h-8 rounded-full" />
          </div>
          <div className="flex items-center gap-2.5">
            <DropSkeletonBlock className="w-12 h-12 rounded-xl shrink-0" />
            <div className="flex-1 space-y-1.5">
              <DropSkeletonBlock className="w-3/4 h-3.5 rounded" />
              <DropSkeletonBlock className="w-1/2 h-2.5 rounded" />
            </div>
          </div>
        </div>
      ))}
    </div>
    <span className="sr-only">Chargement des Awards DROP...</span>
  </div>
);

/**
 * 6. Squelette structurel fidèle du Fil Social DROP (statuts 4h + composeur + posts).
 */
export const CentralFilSkeleton: React.FC = () => (
  <div
    role="status"
    aria-live="polite"
    aria-label="Chargement du Fil"
    className="w-full max-w-[1060px] mx-auto grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_272px] xl:grid-cols-[minmax(0,1fr)_316px] gap-4 py-1 items-start"
  >
    <div className="space-y-4">
      <div className="flex items-center gap-3 overflow-hidden">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex flex-col items-center gap-1.5 shrink-0">
            <DropSkeletonBlock className="w-14 h-14 rounded-full" />
            <DropSkeletonBlock className="w-12 h-2.5 rounded" />
          </div>
        ))}
      </div>
      <div className="rounded-[22px] bg-[#0B0C12] border border-[#E5B857]/25 p-3 flex items-center gap-3">
        <DropSkeletonBlock className="w-10 h-10 rounded-full shrink-0" />
        <DropSkeletonBlock className="h-10 flex-1 rounded-full" />
        <DropSkeletonBlock className="w-24 h-10 rounded-full shrink-0" />
      </div>
      {Array.from({ length: 2 }).map((_, idx) => (
        <div key={idx} className="rounded-[24px] bg-[#0B0C12] border border-[#E5B857]/25 p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1">
              <DropSkeletonBlock className="w-11 h-11 rounded-full shrink-0" />
              <div className="space-y-1.5 flex-1">
                <DropSkeletonBlock className="w-36 h-3.5 rounded" />
                <DropSkeletonBlock className="w-24 h-2.5 rounded" />
              </div>
            </div>
            <DropSkeletonBlock className="w-8 h-8 rounded-xl shrink-0" />
          </div>
          <DropSkeletonBlock className="w-4/5 h-4 rounded" />
          <DropSkeletonBlock className="w-full max-w-[420px] mx-auto aspect-square rounded-[20px]" />
          <div className="rounded-[18px] bg-[#10121A] border border-white/[0.06] p-3.5 space-y-3">
            <div className="flex items-center gap-3">
              <DropSkeletonBlock className="w-14 h-14 rounded-xl shrink-0" />
              <div className="space-y-1.5 flex-1">
                <DropSkeletonBlock className="w-16 h-2.5 rounded" />
                <DropSkeletonBlock className="w-32 h-4 rounded" />
                <DropSkeletonBlock className="w-28 h-3 rounded" />
              </div>
              <DropSkeletonBlock className="w-11 h-11 rounded-full shrink-0" />
            </div>
            <DropSkeletonBlock className="w-full h-5 rounded-full" />
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <DropSkeletonBlock className="w-12 h-8 rounded-xl" />
              <DropSkeletonBlock className="w-12 h-8 rounded-xl" />
              <DropSkeletonBlock className="w-12 h-8 rounded-xl" />
            </div>
            <DropSkeletonBlock className="w-24 h-9 rounded-full" />
          </div>
        </div>
      ))}
    </div>

    {/* Squelette de la 2e colonne (Sidebar Découverte & Studio 1080×1080) */}
    <div className="hidden md:block space-y-3.5">
      <div className="rounded-[22px] bg-[#0B0C12] border border-[#E5B857]/25 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <DropSkeletonBlock className="w-24 h-3.5 rounded" />
          <DropSkeletonBlock className="w-16 h-5 rounded-full" />
        </div>
        <div className="flex items-center gap-3">
          <DropSkeletonBlock className="w-12 h-12 rounded-xl shrink-0" />
          <div className="space-y-1.5 flex-1">
            <DropSkeletonBlock className="w-3/4 h-3.5 rounded" />
            <DropSkeletonBlock className="w-1/2 h-2.5 rounded" />
          </div>
        </div>
        <DropSkeletonBlock className="w-full h-10 rounded-full" />
      </div>
      <div className="rounded-[22px] bg-[#0B0C12] border border-white/[0.08] p-4 space-y-2.5">
        <DropSkeletonBlock className="w-28 h-3.5 rounded" />
        <div className="flex flex-wrap gap-1.5">
          <DropSkeletonBlock className="w-20 h-7 rounded-xl" />
          <DropSkeletonBlock className="w-24 h-7 rounded-xl" />
          <DropSkeletonBlock className="w-16 h-7 rounded-xl" />
        </div>
      </div>
      <div className="rounded-[22px] bg-[#0B0C12] border border-white/[0.08] p-4 space-y-2.5">
        <DropSkeletonBlock className="w-28 h-3.5 rounded" />
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex items-center gap-2.5">
            <DropSkeletonBlock className="w-10 h-10 rounded-lg shrink-0" />
            <div className="space-y-1.5 flex-1">
              <DropSkeletonBlock className="w-3/4 h-3 rounded" />
              <DropSkeletonBlock className="w-1/2 h-2.5 rounded" />
            </div>
          </div>
        ))}
      </div>
    </div>
    <span className="sr-only">Chargement du Fil DROP...</span>
  </div>
);

/**
 * 7. Squelette structurel fidèle de Central Missions & Récompenses.
 */
export const CentralMissionsSkeleton: React.FC = () => (
  <div role="status" aria-live="polite" aria-label="Chargement des missions" className="space-y-4 py-1">
    <div className="rounded-2xl bg-white/[0.03] border border-amber-400/15 p-4 flex items-center justify-between gap-3">
      <div className="space-y-2 flex-1">
        <DropSkeletonBlock className="w-28 h-3 rounded" />
        <DropSkeletonBlock className="w-40 h-6 rounded-lg" />
      </div>
      <DropSkeletonBlock className="w-28 h-10 rounded-xl shrink-0" />
    </div>
    <div className="space-y-3">
      {Array.from({ length: 3 }).map((_, idx) => (
        <div key={idx} className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 flex-1">
              <DropSkeletonBlock className="w-12 h-12 rounded-xl shrink-0" />
              <div className="space-y-1.5 flex-1">
                <DropSkeletonBlock className="w-3/4 h-4 rounded" />
                <DropSkeletonBlock className="w-1/2 h-3 rounded" />
              </div>
            </div>
            <DropSkeletonBlock className="w-20 h-7 rounded-full shrink-0" />
          </div>
          <DropSkeletonBlock className="w-full h-2 rounded-full" />
        </div>
      ))}
    </div>
    <span className="sr-only">Chargement des missions...</span>
  </div>
);

/**
 * 8. Squelette structurel fidèle de Mon Profil (en-tête avatar + 3 onglets + cartes compte).
 */
export const CentralProfileSkeleton: React.FC = () => (
  <div role="status" aria-live="polite" aria-label="Chargement du profil" className="space-y-4 py-1">
    <div className="rounded-2xl bg-white/[0.03] border border-white/[0.07] p-4 flex items-center gap-3.5">
      <DropSkeletonBlock className="w-14 h-14 rounded-2xl shrink-0" />
      <div className="space-y-2 flex-1">
        <DropSkeletonBlock className="w-36 h-4 rounded" />
        <DropSkeletonBlock className="w-24 h-3 rounded" />
      </div>
      <DropSkeletonBlock className="w-20 h-8 rounded-xl shrink-0" />
    </div>
    <div className="grid grid-cols-3 gap-2">
      <DropSkeletonBlock className="h-10 rounded-xl" />
      <DropSkeletonBlock className="h-10 rounded-xl" />
      <DropSkeletonBlock className="h-10 rounded-xl" />
    </div>
    <div className="space-y-2.5">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-3.5 flex items-center justify-between gap-3">
          <div className="space-y-1.5 flex-1">
            <DropSkeletonBlock className="w-36 h-3.5 rounded" />
            <DropSkeletonBlock className="w-48 max-w-full h-3 rounded" />
          </div>
          <DropSkeletonBlock className="w-24 h-9 rounded-xl shrink-0" />
        </div>
      ))}
    </div>
    <span className="sr-only">Chargement de votre profil...</span>
  </div>
);

/**
 * 9. Squelette structurel fidèle de l'annuaire Artistes / Studios.
 */
export const CentralArtistsSkeleton: React.FC = () => (
  <div role="status" aria-live="polite" aria-label="Chargement des artistes" className="space-y-4 py-1">
    <div className="flex items-center gap-2 overflow-hidden">
      {Array.from({ length: 4 }).map((_, i) => (
        <DropSkeletonBlock key={i} className="h-8 w-24 rounded-full shrink-0" />
      ))}
    </div>
    <div className="space-y-2.5">
      {Array.from({ length: 5 }).map((_, idx) => (
        <div key={idx} className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <DropSkeletonBlock className="w-11 h-11 rounded-full shrink-0" />
            <div className="space-y-1.5 flex-1">
              <DropSkeletonBlock className="w-36 h-3.5 rounded" />
              <DropSkeletonBlock className="w-24 h-2.5 rounded" />
            </div>
          </div>
          <DropSkeletonBlock className="w-16 h-6 rounded-lg shrink-0" />
        </div>
      ))}
    </div>
    <span className="sr-only">Chargement des artistes...</span>
  </div>
);

/**
 * 10. Squelette structurel fidèle de l'Espace Drop Business (/studio/:slug) et Portail BUGADA.
 */
export const StudioPortalSkeleton: React.FC<{ label?: string }> = ({
  label = 'Chargement de votre espace Drop Business...',
}) => (
  <div
    role="status"
    aria-live="polite"
    aria-label={label}
    className="min-h-[100dvh] w-full bg-[#080A0F] flex flex-col"
  >
    <div className="border-b border-white/[0.08] bg-[#0B0E16] px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <DropSkeletonBlock className="w-10 h-10 rounded-xl shrink-0" />
        <div className="space-y-1.5">
          <DropSkeletonBlock className="w-36 h-4 rounded" />
          <DropSkeletonBlock className="w-24 h-3 rounded" />
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <DropSkeletonBlock className="w-16 h-9 rounded-full" />
        <DropSkeletonBlock className="w-10 sm:w-24 h-10 rounded-xl" />
        <DropSkeletonBlock className="w-10 sm:w-24 h-10 rounded-xl" />
      </div>
    </div>

    <div className="border-b border-white/[0.07] bg-[#0A0D15] px-4 sm:px-6 py-2 flex items-center gap-2 overflow-hidden">
      {Array.from({ length: 6 }).map((_, i) => (
        <DropSkeletonBlock key={i} className="h-10 w-28 rounded-xl shrink-0" />
      ))}
    </div>

    <div className="flex-1 px-4 sm:px-6 lg:px-8 py-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2 flex-1 min-w-[200px]">
            <DropSkeletonBlock className="w-32 h-3 rounded-full" />
            <DropSkeletonBlock className="w-64 h-6 rounded-lg" />
            <DropSkeletonBlock className="w-80 max-w-full h-3.5 rounded" />
          </div>
          <DropSkeletonBlock className="w-40 h-11 rounded-xl shrink-0" />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-2xl bg-[#0D1018] border border-white/[0.07] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <DropSkeletonBlock className="w-20 h-3 rounded" />
                <DropSkeletonBlock className="w-7 h-7 rounded-lg" />
              </div>
              <DropSkeletonBlock className="w-24 h-7 rounded-md" />
              <DropSkeletonBlock className="w-28 h-2.5 rounded" />
            </div>
          ))}
        </div>

        <div className="rounded-2xl bg-[#0D1018] border border-white/[0.07] p-4 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
            <DropSkeletonBlock className="w-40 h-4 rounded" />
            <DropSkeletonBlock className="w-24 h-8 rounded-xl" />
          </div>
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between gap-3 py-2">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <DropSkeletonBlock className="w-12 h-12 rounded-xl shrink-0" />
                <div className="space-y-1.5 flex-1 max-w-xs">
                  <DropSkeletonBlock className="w-3/4 h-3.5 rounded" />
                  <DropSkeletonBlock className="w-1/2 h-3 rounded" />
                </div>
              </div>
              <div className="hidden sm:flex items-center gap-3 shrink-0">
                <DropSkeletonBlock className="w-16 h-6 rounded-full" />
                <DropSkeletonBlock className="w-20 h-8 rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
    <span className="sr-only">{label}</span>
  </div>
);

/**
 * 11. Squelette structurel fidèle du Studio Backoffice Admin (/admin).
 */
export const AdminPanelSkeleton: React.FC<{ label?: string }> = ({
  label = 'Chargement du module Admin...',
}) => (
  <div
    role="status"
    aria-live="polite"
    aria-label={label}
    className="flex-1 w-full bg-[#080A0F] p-4 sm:p-6 space-y-5 overflow-hidden"
  >
    <div className="flex items-center gap-2 overflow-hidden">
      {Array.from({ length: 6 }).map((_, i) => (
        <DropSkeletonBlock key={i} className="h-9 w-28 rounded-xl shrink-0" />
      ))}
    </div>

    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="rounded-2xl bg-[#0D1018] border border-white/[0.07] p-4 space-y-2.5">
          <DropSkeletonBlock className="w-24 h-3 rounded" />
          <DropSkeletonBlock className="w-20 h-7 rounded-md" />
          <DropSkeletonBlock className="w-28 h-2.5 rounded" />
        </div>
      ))}
    </div>

    <div className="rounded-2xl bg-[#0D1018] border border-white/[0.07] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-white/[0.06]">
        <DropSkeletonBlock className="h-10 w-64 max-w-full rounded-xl" />
        <div className="flex items-center gap-2">
          <DropSkeletonBlock className="h-9 w-24 rounded-xl" />
          <DropSkeletonBlock className="h-9 w-28 rounded-xl" />
        </div>
      </div>
      {Array.from({ length: 5 }).map((_, idx) => (
        <div
          key={idx}
          className="flex items-center justify-between gap-3 py-2 border-b border-white/[0.04] last:border-b-0"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <DropSkeletonBlock className="w-9 h-9 rounded-full shrink-0" />
            <div className="space-y-1.5 flex-1 max-w-sm">
              <DropSkeletonBlock className="w-2/3 h-3.5 rounded" />
              <DropSkeletonBlock className="w-2/5 h-2.5 rounded" />
            </div>
          </div>
          <DropSkeletonBlock className="hidden sm:block w-20 h-6 rounded-full shrink-0" />
          <DropSkeletonBlock className="w-20 h-8 rounded-xl shrink-0" />
        </div>
      ))}
    </div>
    <span className="sr-only">{label}</span>
  </div>
);

/**
 * 12. Squelette structurel fidèle des pages légales (/mentions-legales, /cgu, /confidentialite).
 */
export const LegalDocumentSkeleton: React.FC<{ label?: string }> = ({
  label = 'Chargement du document légal...',
}) => (
  <div
    role="status"
    aria-live="polite"
    aria-label={label}
    className="min-h-[100dvh] w-full bg-[#080A0F] px-4 sm:px-6 py-8"
  >
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
        <DropSkeletonBlock className="w-24 h-6 rounded-full" />
        <DropSkeletonBlock className="w-28 h-9 rounded-xl" />
      </div>
      <div className="space-y-2.5">
        <DropSkeletonBlock className="w-3/4 h-7 rounded-lg" />
        <DropSkeletonBlock className="w-44 h-3.5 rounded" />
      </div>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="rounded-2xl bg-[#0D1018] border border-white/[0.07] p-5 space-y-2.5">
          <DropSkeletonBlock className="w-48 h-4 rounded" />
          <DropSkeletonBlock className="w-full h-3 rounded" />
          <DropSkeletonBlock className="w-11/12 h-3 rounded" />
          <DropSkeletonBlock className="w-4/5 h-3 rounded" />
        </div>
      ))}
    </div>
    <span className="sr-only">{label}</span>
  </div>
);

/**
 * 13. Squelette structurel fidèle pour les modales et tiroirs (Options, File, EQ, Playlists, Portefeuille, QR).
 */
export const ModalSheetSkeleton: React.FC<{ label?: string; rows?: number }> = ({
  label = 'Ouverture de la fenêtre...',
  rows = 4,
}) => (
  <div
    role="status"
    aria-live="polite"
    aria-label={label}
    className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
  >
    <div className="w-full max-w-md rounded-[26px] bg-[#0D1018] border border-white/[0.09] p-5 space-y-4">
      <div className="flex items-center justify-between pb-2 border-b border-white/[0.07]">
        <div className="space-y-1.5">
          <DropSkeletonBlock className="w-36 h-4 rounded" />
          <DropSkeletonBlock className="w-24 h-2.5 rounded" />
        </div>
        <DropSkeletonBlock className="w-9 h-9 rounded-full" />
      </div>
      <div className="space-y-2.5">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="rounded-2xl bg-white/[0.03] border border-white/[0.05] p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1">
              <DropSkeletonBlock className="w-10 h-10 rounded-xl shrink-0" />
              <div className="space-y-1.5 flex-1">
                <DropSkeletonBlock className="w-3/4 h-3.5 rounded" />
                <DropSkeletonBlock className="w-1/2 h-2.5 rounded" />
              </div>
            </div>
            <DropSkeletonBlock className="w-16 h-8 rounded-xl shrink-0" />
          </div>
        ))}
      </div>
      <DropSkeletonBlock className="w-full h-11 rounded-2xl" />
    </div>
    <span className="sr-only">{label}</span>
  </div>
);

/**
 * 14. Squelette structurel fidèle de la carte luxe Abonnements & Jetons DROP.
 */
export const SubscriptionCardSkeleton: React.FC<{ label?: string }> = ({
  label = 'Chargement des offres DROP...',
}) => (
  <div
    role="status"
    aria-live="polite"
    aria-label={label}
    className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
  >
    <div className="w-full max-w-[430px] rounded-[28px] bg-[#0D0D13] border border-amber-400/20 p-5 space-y-3.5">
      <div className="flex items-center justify-between">
        <DropSkeletonBlock className="w-28 h-6 rounded-full" />
        <DropSkeletonBlock className="w-9 h-9 rounded-full" />
      </div>
      <DropSkeletonBlock className="w-full h-[118px] rounded-2xl" />
      <DropSkeletonBlock className="w-full h-[112px] rounded-2xl" />
      <div className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <DropSkeletonBlock className="w-28 h-4 rounded" />
          <DropSkeletonBlock className="w-24 h-5 rounded-full" />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <DropSkeletonBlock className="h-16 rounded-xl" />
          <DropSkeletonBlock className="h-16 rounded-xl" />
          <DropSkeletonBlock className="h-16 rounded-xl" />
          <DropSkeletonBlock className="h-16 rounded-xl" />
        </div>
      </div>
    </div>
    <span className="sr-only">{label}</span>
  </div>
);

/**
 * 15. Squelette structurel fidèle des Paroles Plein Écran.
 */
export const FullscreenLyricsSkeleton: React.FC<{ label?: string }> = ({
  label = 'Chargement des paroles...',
}) => (
  <div
    role="status"
    aria-live="polite"
    aria-label={label}
    className="fixed inset-0 z-[125] bg-[#080A0F] flex flex-col"
  >
    <div className="px-4 sm:px-6 py-3 flex items-center justify-between border-b border-white/10">
      <div className="flex items-center gap-3">
        <DropSkeletonBlock className="w-10 h-10 rounded-xl" />
        <div className="space-y-1.5">
          <DropSkeletonBlock className="w-36 h-4 rounded" />
          <DropSkeletonBlock className="w-24 h-3 rounded" />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <DropSkeletonBlock className="w-11 h-11 rounded-full" />
        <DropSkeletonBlock className="w-11 h-11 rounded-full" />
      </div>
    </div>
    <div className="flex-1 max-w-2xl w-full mx-auto px-6 py-10 space-y-5">
      {Array.from({ length: 6 }).map((_, i) => (
        <DropSkeletonBlock
          key={i}
          className={`h-7 rounded-xl ${i % 2 === 0 ? 'w-5/6' : 'w-2/3'}`}
        />
      ))}
    </div>
    <span className="sr-only">{label}</span>
  </div>
);

/**
 * 16. Squelette structurel réutilisable pour listes asynchrones (portails, coffre PDF, appareils, dossiers).
 */
export const ListRowsSkeleton: React.FC<{ rows?: number; label?: string; nested?: boolean }> = ({
  rows = 4,
  label = 'Chargement des éléments...',
  nested = false,
}) => (
  <div
    role={nested ? undefined : 'status'}
    aria-live={nested ? undefined : 'polite'}
    aria-label={nested ? undefined : label}
    aria-hidden={nested || undefined}
    className="space-y-2.5 w-full"
  >
    {Array.from({ length: rows }).map((_, i) => (
      <div
        key={i}
        className="rounded-2xl bg-[#0D1018] border border-white/[0.06] p-3.5 flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <DropSkeletonBlock className="w-10 h-10 rounded-xl shrink-0" />
          <div className="space-y-1.5 flex-1 max-w-md">
            <DropSkeletonBlock className="w-2/3 h-3.5 rounded" />
            <DropSkeletonBlock className="w-2/5 h-2.5 rounded" />
          </div>
        </div>
        <DropSkeletonBlock className="w-20 h-7 rounded-full shrink-0" />
      </div>
    ))}
    <span className="sr-only">{label}</span>
  </div>
);

/**
 * 17. Squelette structurel réutilisable pour grilles de cartes (démos Pro, roster multi-artistes).
 */
export const CardsGridSkeleton: React.FC<{ count?: number; label?: string; nested?: boolean }> = ({
  count = 4,
  label = 'Chargement de la grille...',
  nested = false,
}) => (
  <div
    role={nested ? undefined : 'status'}
    aria-live={nested ? undefined : 'polite'}
    aria-label={nested ? undefined : label}
    aria-hidden={nested || undefined}
    className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full"
  >
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="rounded-2xl bg-[#0D1018] border border-white/[0.06] p-4 space-y-3"
      >
        <div className="flex items-center gap-3">
          <DropSkeletonBlock className="w-12 h-12 rounded-xl shrink-0" />
          <div className="space-y-1.5 flex-1">
            <DropSkeletonBlock className="w-3/4 h-4 rounded" />
            <DropSkeletonBlock className="w-1/2 h-3 rounded" />
          </div>
        </div>
        <DropSkeletonBlock className="w-full h-10 rounded-xl" />
      </div>
    ))}
    <span className="sr-only">{label}</span>
  </div>
);

/**
 * 18. Squelette structurel réutilisable pour conversations Chat (Support & Chat Pro).
 */
export const ChatThreadSkeleton: React.FC<{ label?: string }> = ({
  label = 'Chargement de la conversation...',
}) => (
  <div role="status" aria-live="polite" aria-label={label} className="space-y-3 py-3 w-full">
    <div className="flex justify-start">
      <DropSkeletonBlock className="w-3/4 max-w-xs h-14 rounded-2xl rounded-tl-sm" />
    </div>
    <div className="flex justify-end">
      <DropSkeletonBlock className="w-2/3 max-w-xs h-12 rounded-2xl rounded-tr-sm" />
    </div>
    <div className="flex justify-start">
      <DropSkeletonBlock className="w-4/5 max-w-sm h-16 rounded-2xl rounded-tl-sm" />
    </div>
    <span className="sr-only">{label}</span>
  </div>
);

/**
 * 19. Squelette structurel fidèle des Statistiques Temps Réel Drop Business.
 */
export const RealtimeAnalyticsSkeleton: React.FC<{ label?: string }> = ({
  label = 'Chargement de la télémétrie temps réel...',
}) => (
  <div role="status" aria-live="polite" aria-label={label} className="space-y-4 w-full">
    <div className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-5 flex flex-wrap items-center justify-between gap-4">
      <div className="space-y-2">
        <DropSkeletonBlock className="w-36 h-3.5 rounded-full" />
        <DropSkeletonBlock className="w-44 h-9 rounded-lg" />
        <DropSkeletonBlock className="w-56 h-3 rounded" />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <DropSkeletonBlock className="w-28 h-16 rounded-xl" />
        <DropSkeletonBlock className="w-28 h-16 rounded-xl" />
      </div>
    </div>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="rounded-2xl bg-[#0D1018] border border-white/[0.07] p-3.5 space-y-2">
          <DropSkeletonBlock className="w-20 h-3 rounded" />
          <DropSkeletonBlock className="w-16 h-6 rounded" />
        </div>
      ))}
    </div>
    <ListRowsSkeleton rows={3} nested />
    <span className="sr-only">{label}</span>
  </div>
);

/**
 * 20. Squelette structurel fidèle du Profil Public Pro & Catalogue Démos.
 */
export const ProProfileModalSkeleton: React.FC<{ label?: string }> = ({
  label = 'Chargement du profil professionnel...',
}) => (
  <div role="status" aria-live="polite" aria-label={label} className="space-y-4 py-2 w-full">
    <div className="flex items-center gap-3.5">
      <DropSkeletonBlock className="w-16 h-16 rounded-2xl shrink-0" />
      <div className="space-y-2 flex-1">
        <DropSkeletonBlock className="w-44 h-5 rounded" />
        <DropSkeletonBlock className="w-32 h-3.5 rounded" />
      </div>
    </div>
    <div className="flex items-center gap-2">
      <DropSkeletonBlock className="w-24 h-7 rounded-full" />
      <DropSkeletonBlock className="w-28 h-7 rounded-full" />
      <DropSkeletonBlock className="w-20 h-7 rounded-full" />
    </div>
    <CardsGridSkeleton count={2} nested />
    <span className="sr-only">{label}</span>
  </div>
);
