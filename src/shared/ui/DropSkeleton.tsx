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

/**
 * Squelette structurel fidèle du Lecteur Immersif DROP (mobile plein écran + Split-Deck desktop).
 * Reproduit la géométrie réelle : Header 3 colonnes, CoverFlow 3 pochettes, Métadonnées + Actions,
 * Scrubber + Timestamps, Transport 5 boutons avec grand bouton Play central, et Console Central desktop.
 */
export const AppScreenSkeleton: React.FC<{ label?: string }> = ({ label = 'Chargement de DROP...' }) => (
  <div
    role="status"
    aria-live="polite"
    aria-label={label}
    className="flex-1 w-full h-full min-h-[100dvh] bg-[#080A0F] flex items-center justify-center overflow-hidden"
  >
    <div className="w-full h-full lg:max-w-[1460px] lg:h-[94dvh] lg:px-6 flex items-center justify-center lg:gap-5">
      {/* DECK GAUCHE — Structure exacte du Lecteur 3D */}
      <div className="w-full max-w-[450px] lg:w-[440px] lg:shrink-0 h-full flex flex-col justify-between px-4 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] lg:rounded-[28px] lg:bg-[#0B0E16]/90 lg:border lg:border-white/[0.08]">
        {/* 1. Header 3 colonnes (Central + File | Logo DROP | Offres + Cloche + Options) */}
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

        {/* 2. Carrousel CoverFlow 3D (pochette gauche + pochette centrale + pochette droite) */}
        <div className="flex-1 flex items-center justify-center py-4 min-h-[240px]">
          <div className="relative w-full flex items-center justify-center gap-3 overflow-hidden px-2">
            <DropSkeletonBlock className="w-28 h-28 sm:w-32 sm:h-32 rounded-[20px] opacity-40 shrink-0 -ml-10" />
            <DropSkeletonBlock className="w-56 h-56 sm:w-64 sm:h-64 rounded-[26px] shrink-0" />
            <DropSkeletonBlock className="w-28 h-28 sm:w-32 sm:h-32 rounded-[20px] opacity-40 shrink-0 -mr-10" />
          </div>
        </div>

        {/* 3. Bloc Métadonnées + Actions + Scrubber + Transport */}
        <div className="space-y-4 shrink-0">
          {/* Titre / Artiste + Boutons Cœur / Partage / Paroles */}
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

          {/* Barre de progression + Timestamps */}
          <div className="space-y-1.5">
            <DropSkeletonBlock className="w-full h-2 rounded-full" />
            <div className="flex items-center justify-between">
              <DropSkeletonBlock className="w-10 h-3 rounded" />
              <DropSkeletonBlock className="w-16 h-4 rounded-full" />
              <DropSkeletonBlock className="w-10 h-3 rounded" />
            </div>
          </div>

          {/* 5 boutons de transport avec grand bouton Play central */}
          <div className="flex items-center justify-between gap-2 px-1 pt-1">
            <DropSkeletonBlock className="w-11 h-11 rounded-full" />
            <DropSkeletonBlock className="w-12 h-12 rounded-full" />
            <DropSkeletonBlock className="w-16 h-16 rounded-full" />
            <DropSkeletonBlock className="w-12 h-12 rounded-full" />
            <DropSkeletonBlock className="w-11 h-11 rounded-full" />
          </div>

          {/* Barre inférieure compacte (Qualité + Mode) */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <DropSkeletonBlock className="h-8 w-28 rounded-full" />
            <DropSkeletonBlock className="h-8 w-24 rounded-full" />
            <DropSkeletonBlock className="h-8 w-24 rounded-full" />
          </div>
        </div>
      </div>

      {/* DECK DROIT DESKTOP — Structure exacte de la Console Central */}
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
          <CentralTabSkeleton />
        </div>
      </div>
    </div>
    <span className="sr-only">{label}</span>
  </div>
);

/**
 * Squelette structurel fidèle du Portail d'Authentification DROP.
 */
export const AuthPortalSkeleton: React.FC<{ label?: string }> = ({
  label = 'Chargement du portail sécurisé...',
}) => (
  <div
    role="status"
    aria-live="polite"
    aria-label={label}
    className="flex-1 w-full min-h-[100dvh] bg-[#080A0F] flex items-center justify-center p-5"
  >
    <div className="w-full max-w-[400px] rounded-[28px] bg-[#0D1017] border border-white/[0.08] p-6 sm:p-7 space-y-6">
      <div className="flex flex-col items-center gap-3">
        <DropSkeletonBlock className="w-28 h-8 rounded-full" />
        <DropSkeletonBlock className="w-4/5 h-6 rounded-lg" />
        <DropSkeletonBlock className="w-3/5 h-3.5 rounded-md" />
      </div>
      <div className="space-y-3 pt-2">
        <DropSkeletonBlock className="w-full h-13 rounded-2xl" />
        <DropSkeletonBlock className="w-2/3 h-3 mx-auto rounded" />
      </div>
      <div className="pt-4 border-t border-white/[0.06] flex justify-center">
        <DropSkeletonBlock className="w-48 h-3.5 rounded" />
      </div>
    </div>
    <span className="sr-only">{label}</span>
  </div>
);

/**
 * Squelette structurel fidèle de Central (Explorer / Fil / Classements / Profil) :
 * Rail statuts 4h + puces filtres + grille de pochettes 2/3 colonnes.
 */
export const CentralTabSkeleton: React.FC = () => (
  <div role="status" aria-live="polite" aria-label="Chargement de la section" className="space-y-4 py-1">
    {/* Rail horizontal des Statuts 4h */}
    <div className="flex items-center gap-3 overflow-hidden pb-1">
      {Array.from({ length: 5 }).map((_, idx) => (
        <div key={idx} className="flex flex-col items-center gap-1.5 shrink-0">
          <DropSkeletonBlock className="w-14 h-14 rounded-full" />
          <DropSkeletonBlock className="w-12 h-2.5 rounded" />
        </div>
      ))}
    </div>

    {/* Filtres par catégorie */}
    <div className="flex items-center gap-2 overflow-hidden">
      <DropSkeletonBlock className="h-8 w-20 rounded-full shrink-0" />
      <DropSkeletonBlock className="h-8 w-24 rounded-full shrink-0" />
      <DropSkeletonBlock className="h-8 w-28 rounded-full shrink-0" />
      <DropSkeletonBlock className="h-8 w-20 rounded-full shrink-0" />
    </div>

    {/* Grille des sorties & pochettes */}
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
 * Squelette structurel fidèle de l'Espace Drop Business (/studio/:slug) et Portail BUGADA.
 * Reproduit : Header partenaire + barre d'onglets + 4 KPIs + liste d'œuvres/projets.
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
    {/* Header Drop Business */}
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

    {/* Barre d'onglets horizontale */}
    <div className="border-b border-white/[0.07] bg-[#0A0D15] px-4 sm:px-6 py-2 flex items-center gap-2 overflow-hidden">
      {Array.from({ length: 6 }).map((_, i) => (
        <DropSkeletonBlock key={i} className="h-10 w-28 rounded-xl shrink-0" />
      ))}
    </div>

    {/* Corps du tableau de bord */}
    <div className="flex-1 px-4 sm:px-6 lg:px-8 py-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Bandeau temps réel / synthèse */}
        <div className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2 flex-1 min-w-[200px]">
            <DropSkeletonBlock className="w-32 h-3 rounded-full" />
            <DropSkeletonBlock className="w-64 h-6 rounded-lg" />
            <DropSkeletonBlock className="w-80 max-w-full h-3.5 rounded" />
          </div>
          <DropSkeletonBlock className="w-40 h-11 rounded-xl shrink-0" />
        </div>

        {/* 4 KPIs */}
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

        {/* Liste structurée des œuvres / soumissions */}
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
 * Squelette structurel fidèle du Studio Backoffice Admin (/admin) :
 * Grille 4 KPIs + barre d'outils recherche/filtres + tableau de données structuré.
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
    {/* Barre onglets Admin */}
    <div className="flex items-center gap-2 overflow-hidden">
      {Array.from({ length: 6 }).map((_, i) => (
        <DropSkeletonBlock key={i} className="h-9 w-28 rounded-xl shrink-0" />
      ))}
    </div>

    {/* 4 Cartes KPI */}
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="rounded-2xl bg-[#0D1018] border border-white/[0.07] p-4 space-y-2.5">
          <DropSkeletonBlock className="w-24 h-3 rounded" />
          <DropSkeletonBlock className="w-20 h-7 rounded-md" />
          <DropSkeletonBlock className="w-28 h-2.5 rounded" />
        </div>
      ))}
    </div>

    {/* Barre de recherche & filtres + tableau */}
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
