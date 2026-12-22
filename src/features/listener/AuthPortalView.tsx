import React, { useEffect, useState } from 'react';
import {
  ChevronRight,
  Download,
  Loader2,
  LogOut,
  MessageCircle,
  PauseCircle,
  Play,
  PlayCircle,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useShallow } from 'zustand/react/shallow';
import { DropOfficialLogo } from '../../components/CoverArtwork';
import type { AlbumNode } from '../../shared/types/domain.types';
import { DropAvatar } from '../../shared/ui/DropAvatar';
import { AuthPortalSkeleton } from '../../shared/ui/DropSkeleton';
import { SPRING_SNAPPY, SUBTLE_ENTRANCE_VARIANTS } from '../../shared/ui/springMotion';
import { OnboardingWizard } from '../auth/components/OnboardingWizard';
import {
  useAuthStore,
  type CompleteOnboardingPayload,
} from '../auth/stores/useAuthStore';
import { DropEntitySignature } from '../../shared/ui/DropEntitySignature';
import { LegalDocumentModal } from '../legal/LegalDocumentModal';
import {
  DROP_WHATSAPP_SUPPORT_URL,
  type LegalDocumentId,
} from '../legal/legalDocuments.data';

export interface AuthPortalViewProps {
  authMode: 'LOGIN' | 'REGISTER';
  setAuthMode: React.Dispatch<React.SetStateAction<'LOGIN' | 'REGISTER'>>;
  authName: string;
  setAuthName: React.Dispatch<React.SetStateAction<string>>;
  authEmail: string;
  setAuthEmail: React.Dispatch<React.SetStateAction<string>>;
  setUserPlan: React.Dispatch<React.SetStateAction<'BASIC' | 'PRO'>>;
  catalogue?: AlbumNode[];
  onOnboardingCompleted?: (payload: CompleteOnboardingPayload) => void;
  onQuickEnter: (targetView: 'PLAYER' | 'ADMIN', role: 'USER' | 'ADMIN') => void;
}

const AUTH_EQ_BARS = [16, 26, 38, 22, 46, 34, 58, 42, 68, 52] as const;

const GoogleBrandIcon: React.FC = () => (
  <svg
    className="w-5 h-5 shrink-0"
    viewBox="0 0 24 24"
    aria-hidden="true"
    focusable="false"
  >
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.4v3.09A12 12 0 0 0 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.39 14.33a7.21 7.21 0 0 1 0-4.66V6.58H1.4a12 12 0 0 0 0 10.84l3.99-3.09Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.4 6.58l3.99 3.09A7.16 7.16 0 0 1 12 4.75Z"
    />
  </svg>
);

/**
 * Arrière-plan rayonnant plein écran (dame au casque DROP, halo ambre & violet).
 * Préserve intégralement la composition photographique sur Desktop et Mobile.
 */
const RadiantAuthBackdrop: React.FC = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#090412]"
  >
    <picture className="w-full h-full block">
      <source srcSet="/auth-hero-drop.webp" type="image/webp" />
      <img
        src="/auth-hero-drop.jpg"
        alt=""
        loading="eager"
        decoding="async"
        fetchPriority="high"
        draggable={false}
        className="w-full h-full object-cover object-[34%_18%] md:object-[32%_center] lg:object-center select-none"
      />
    </picture>
    {/* Voile léger uniquement sur le bas mobile et le bord droit desktop pour la lisibilité de la carte */}
    <div className="absolute inset-0 bg-gradient-to-t from-[#080410]/85 via-[#080410]/20 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-[#090412]/10 lg:to-[#0A0515]/55" />
  </div>
);

/**
 * Enveloppe sculptée haute joaillerie (liseré champagne-or + reflets violet/ambre fidèles au visuel DROP).
 */
const LuxuryAuthCardShell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div data-dark-surface="true" className="relative w-full max-w-[404px] pt-5 sm:pt-6">
    {/* Halo externe discret (aucune saturation excessive) */}
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -inset-3 rounded-[36px] opacity-40 blur-2xl"
      style={{
        background:
          'linear-gradient(145deg, rgba(147,51,234,0.35) 0%, rgba(217,155,46,0.28) 55%, rgba(242,196,90,0.38) 100%)',
      }}
    />

    {/* Cadre bordure or champagne sculpté */}
    <div
      className="relative rounded-[28px] p-[1.5px] shadow-[0_28px_72px_-16px_rgba(0,0,0,0.95)]"
      style={{
        background:
          'linear-gradient(155deg, rgba(168,85,247,0.55) 0%, rgba(255,235,179,0.92) 28%, rgba(180,122,32,0.58) 58%, rgba(147,51,234,0.62) 82%, rgba(255,222,143,0.92) 100%)',
      }}
    >
      <div className="relative rounded-[26.5px] bg-[#0B0912] overflow-visible">
        {/* Décorations internes clippées dans la carte (rubans or/violet + égaliseur droit) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[26.5px] overflow-hidden"
        >
          {/* Éclairage supérieur doré discret */}
          <div
            className="absolute -top-12 right-4 w-48 h-48 rounded-full opacity-25 blur-2xl"
            style={{ background: 'radial-gradient(circle, #EAB34B 0%, transparent 70%)' }}
          />
          {/* Reflet violet coin inférieur gauche */}
          <div
            className="absolute -bottom-14 -left-10 w-44 h-44 rounded-full opacity-40 blur-2xl"
            style={{ background: 'radial-gradient(circle, #9333EA 0%, transparent 70%)' }}
          />
          {/* Reflet or coin inférieur droit */}
          <div
            className="absolute -bottom-16 -right-10 w-48 h-48 rounded-full opacity-35 blur-2xl"
            style={{ background: 'radial-gradient(circle, #E5A93B 0%, transparent 70%)' }}
          />

          {/* Courbes ruban or & violet subtiles dans la moitié basse */}
          <svg
            viewBox="0 0 400 220"
            fill="none"
            preserveAspectRatio="none"
            className="absolute bottom-0 inset-x-0 w-full h-[52%] opacity-75"
          >
            <defs>
              <linearGradient id="dropAuthGoldRibbon" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#F8D986" stopOpacity="0.06" />
                <stop offset="55%" stopColor="#E4A93C" stopOpacity="0.48" />
                <stop offset="100%" stopColor="#FFE6A3" stopOpacity="0.72" />
              </linearGradient>
              <linearGradient id="dropAuthVioletRibbon" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#9333EA" stopOpacity="0.52" />
                <stop offset="60%" stopColor="#4C1D95" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#F5C763" stopOpacity="0.08" />
              </linearGradient>
            </defs>
            <path
              d="M -10 155 C 120 72, 265 42, 412 115 L 412 162 C 265 92, 120 125, -10 205 Z"
              fill="url(#dropAuthVioletRibbon)"
            />
            <path
              d="M -10 112 C 138 35, 295 16, 412 108"
              stroke="url(#dropAuthGoldRibbon)"
              strokeWidth="1.6"
            />
            <path
              d="M 190 220 C 280 185, 352 142, 412 96"
              stroke="url(#dropAuthGoldRibbon)"
              strokeWidth="2.2"
            />
          </svg>

          {/* Barres d'égaliseur violet sur le flanc droit (fidèle au visuel) */}
          <div className="absolute right-2.5 top-[34%] flex items-end gap-[3px] opacity-65">
            {AUTH_EQ_BARS.map((heightPx, idx) => (
              <span
                key={idx}
                className="w-[3px] rounded-t-full"
                style={{
                  height: `${heightPx}px`,
                  background:
                    'linear-gradient(to top, rgba(126,34,206,0.18), rgba(192,132,252,0.92))',
                }}
              />
            ))}
          </div>
        </div>

        <div className="relative z-10">{children}</div>
      </div>
    </div>
  </div>
);

export const AuthPortalView: React.FC<AuthPortalViewProps> = ({
  setAuthName,
  setAuthEmail,
  setUserPlan,
  catalogue = [],
  onOnboardingCompleted,
  onQuickEnter,
}) => {
  const {
    status,
    user,
    effectivePlanId,
    isSubmitting,
    errorMessage,
    signInWithGoogle,
    reactivateAccount,
    logout,
    clearError,
  } = useAuthStore(
    useShallow((s) => ({
      status: s.status,
      user: s.user,
      effectivePlanId: s.effectivePlanId,
      isSubmitting: s.isSubmitting,
      errorMessage: s.errorMessage,
      signInWithGoogle: s.signInWithGoogle,
      reactivateAccount: s.reactivateAccount,
      logout: s.logout,
      clearError: s.clearError,
    }))
  );
  const [legalModalDocId, setLegalModalDocId] = useState<LegalDocumentId | null>(null);

  // Si l'utilisateur est déjà connecté, actif et a terminé son onboarding → entrée directe
  useEffect(() => {
    if (
      status === 'authenticated' &&
      user &&
      user.onboardingCompleted &&
      user.accountStatus !== 'DEACTIVATED'
    ) {
      setAuthName(user.displayName);
      setAuthEmail(user.email);
      const isPro = effectivePlanId !== 'FREE';
      const isAdmin = user.role === 'ADMIN';
      setUserPlan(isPro || isAdmin ? 'PRO' : 'BASIC');
      onQuickEnter(isAdmin ? 'ADMIN' : 'PLAYER', isAdmin ? 'ADMIN' : 'USER');
    }
  }, [status, user, effectivePlanId, setAuthName, setAuthEmail, setUserPlan, onQuickEnter]);

  const handleGoogleAuth = () => {
    clearError();
    void signInWithGoogle();
  };

  // 1. État de chargement (retour OAuth Google en cours de vérification) → Vrai skeleton miroir
  if (status === 'loading') {
    return <AuthPortalSkeleton label="Vérification de votre session Google..." />;
  }

  // 2. Compte temporairement désactivé → Écran de réactivation en 1 clic dans le même écrin luxe
  if (status === 'authenticated' && user && user.accountStatus === 'DEACTIVATED') {
    const formattedPausedDate = user.deactivatedAtIso
      ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(
          new Date(user.deactivatedAtIso)
        )
      : null;

    return (
      <main className="relative z-10 flex-1 w-full min-h-[100dvh] flex items-end lg:items-center justify-center lg:justify-end px-4 py-8 sm:px-8 lg:px-14 xl:px-24 overflow-y-auto">
        <RadiantAuthBackdrop />
        <header data-dark-surface="true" className="hidden lg:block fixed top-8 left-10 z-30 pointer-events-none">
          <DropOfficialLogo className="h-[28px] w-auto max-w-[148px]" />
        </header>

        <motion.div
          variants={SUBTLE_ENTRANCE_VARIANTS}
          initial="hidden"
          animate="visible"
          className="relative z-10 w-full flex justify-center lg:justify-end"
        >
          <LuxuryAuthCardShell>
            <div className="px-6 py-7 flex flex-col gap-5 text-center">
              <div className="flex flex-col items-center gap-3">
                <DropOfficialLogo className="h-[22px] w-auto max-w-[110px]" />
                <DropAvatar
                  avatarId={user.avatarUrl}
                  displayName={user.displayName}
                  size="xl"
                />
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-xs font-semibold text-amber-200">
                  <PauseCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  Compte en pause
                </span>
                <h1 className="text-xl font-extrabold tracking-tight text-white">
                  Votre compte DROP est en pause
                </h1>
                <p className="text-xs sm:text-sm text-[#D6CEE6] leading-relaxed">
                  {user.username ? `@${user.username} • ` : ''}
                  {formattedPausedDate ? `Désactivé le ${formattedPausedDate}. ` : ''}
                  Vos playlists, favoris et préférences vous attendent intacts.
                </p>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="p-3 rounded-2xl bg-[#DE1B34]/20 border border-[#DE1B34]/50 text-xs text-white font-medium"
                >
                  {errorMessage}
                </div>
              )}

              <div className="flex flex-col gap-2.5 pt-1">
                <motion.button
                  type="button"
                  disabled={isSubmitting}
                  whileTap={{ scale: 0.98 }}
                  transition={SPRING_SNAPPY}
                  onClick={async () => {
                    clearError();
                    const res = await reactivateAccount();
                    if (res.ok) {
                      onQuickEnter(
                        user.role === 'ADMIN' ? 'ADMIN' : 'PLAYER',
                        user.role === 'ADMIN' ? 'ADMIN' : 'USER'
                      );
                    }
                  }}
                  className="w-full min-h-[50px] px-5 rounded-full bg-white hover:bg-[#F7F5F2] disabled:opacity-60 text-sm font-extrabold text-[#0B0D14] flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Réactivation en cours...</span>
                    </>
                  ) : (
                    <>
                      <PlayCircle className="w-4 h-4" aria-hidden="true" />
                      <span>Réactiver mon compte</span>
                    </>
                  )}
                </motion.button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void logout()}
                  className="w-full min-h-[44px] px-4 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/20 text-xs font-semibold text-white/90 flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  <span>Se déconnecter</span>
                </button>
              </div>
            </div>
          </LuxuryAuthCardShell>
        </motion.div>
      </main>
    );
  }

  // 3. Compte Google connecté mais finalisation du profil (@pseudo + préférences) requise
  if (status === 'authenticated' && user && !user.onboardingCompleted) {
    return (
      <OnboardingWizard
        user={user}
        catalogue={catalogue}
        onCompleted={(payload) => {
          setAuthName(payload.displayName);
          setAuthEmail(user.email);
          onOnboardingCompleted?.(payload);
          const isPro = effectivePlanId !== 'FREE';
          const isAdmin = user.role === 'ADMIN';
          setUserPlan(isPro || isAdmin ? 'PRO' : 'BASIC');
          onQuickEnter(isAdmin ? 'ADMIN' : 'PLAYER', isAdmin ? 'ADMIN' : 'USER');
        }}
        onSwitchAccount={logout}
      />
    );
  }

  // 4. Page d'arrière-plan rayonnante + Nouvelle carte d'authentification luxe excentrée à droite sur desktop
  return (
    <main className="relative z-10 flex-1 w-full min-h-[100dvh] flex flex-col justify-end lg:justify-center lg:items-end px-4 pb-6 pt-20 sm:px-8 sm:pb-10 lg:py-10 lg:px-14 xl:px-24 overflow-y-auto">
      <RadiantAuthBackdrop />

      {/* Logo DROP flottant en haut à gauche sur Desktop uniquement (jamais masqué derrière la carte mobile) */}
      <header data-dark-surface="true" className="hidden lg:block fixed top-8 left-10 z-30 pointer-events-none">
        <DropOfficialLogo className="h-[30px] w-auto max-w-[155px]" />
      </header>

      <motion.section
        aria-label="Connexion à DROP"
        variants={SUBTLE_ENTRANCE_VARIANTS}
        initial="hidden"
        animate="visible"
        className="relative z-10 w-full flex justify-center lg:justify-end"
      >
        <LuxuryAuthCardShell>
          {/* Portrait héroïque PNG transparent de la même égérie DROP (pose campagne publicitaire) */}
          <img
            src="/auth-hero-portrait.png"
            alt=""
            aria-hidden="true"
            width={343}
            height={473}
            loading="eager"
            decoding="async"
            fetchPriority="high"
            draggable={false}
            className="pointer-events-none select-none absolute -top-9 -left-1 sm:-top-10 sm:-left-1.5 w-[150px] sm:w-[166px] h-auto object-contain z-20"
            style={{
              WebkitMaskImage: 'linear-gradient(to bottom, #000 74%, transparent 98%)',
              maskImage: 'linear-gradient(to bottom, #000 74%, transparent 98%)',
            }}
          />

          <div className="relative z-30 px-5 sm:px-6 pt-5 pb-5 flex flex-col">
            {/* 1. Bloc supérieur droit : Couronne or + Logo officiel DROP + Accroche */}
            <div className="min-h-[154px] sm:min-h-[168px] pl-[152px] sm:pl-[168px] flex flex-col justify-center items-start">
              {/* Petite couronne dorée au-dessus du logo officiel */}
              <svg
                viewBox="0 0 36 20"
                fill="none"
                aria-hidden="true"
                className="w-7 h-4 ml-7 mb-1 text-[#F4C862]"
              >
                <path
                  d="M3 16 L6 5 L14 12 L18 3 L23 12 L31 4 L33 15"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M5 18.5 C 13 17, 23 16.5, 32 17"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>

              {/* Logo officiel DROP (jamais redessiné) */}
              <DropOfficialLogo className="h-[26px] sm:h-[29px] w-auto max-w-[144px]" />

              {/* Trait courbe doré sous le logo */}
              <svg
                viewBox="0 0 120 10"
                fill="none"
                aria-hidden="true"
                className="w-24 h-2.5 mt-1 mb-2.5 text-[#F2C45A]"
              >
                <path
                  d="M4 7.5 C 38 2, 78 2, 116 4.5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>

              <h1 className="text-[19px] sm:text-[21px] font-extrabold leading-[1.15] tracking-tight text-white">
                <span className="block">Connectez-vous</span>
                <span className="block mt-0.5">
                  à votre{' '}
                  <span className="relative inline-block text-[#F2C45A]">
                    univers
                    <svg
                      viewBox="0 0 96 10"
                      fill="none"
                      aria-hidden="true"
                      className="w-full h-2 -mt-0.5 text-[#F2C45A]"
                    >
                      <path
                        d="M2 7 C 30 2, 66 2, 94 4.5"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                </span>
              </h1>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="mt-3 p-3 rounded-2xl bg-[#DE1B34]/20 border border-[#DE1B34]/55 text-xs text-white font-medium leading-relaxed text-center"
              >
                {errorMessage}
              </div>
            )}

            {/* 2. Bouton pilule blanc perlé cerclé d'or — Connexion exclusive Google */}
            <div className="mt-3.5">
              <div
                className="rounded-full p-[1.5px] shadow-[0_12px_28px_-8px_rgba(242,196,90,0.42)]"
                style={{
                  background:
                    'linear-gradient(180deg, #FFF4CC 0%, #E5B24C 50%, #9E6818 100%)',
                }}
              >
                <motion.button
                  type="button"
                  disabled={isSubmitting}
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.985 }}
                  transition={SPRING_SNAPPY}
                  onClick={handleGoogleAuth}
                  className="group w-full min-h-[52px] px-5 py-2.5 rounded-full bg-gradient-to-b from-white via-[#F9F7F3] to-[#ECE8E0] hover:brightness-[1.02] disabled:opacity-65 text-[#11131A] text-sm sm:text-[15px] font-extrabold flex items-center justify-between gap-3 transition cursor-pointer"
                >
                  <span className="flex items-center gap-3 shrink-0">
                    {isSubmitting ? (
                      <Loader2 className="w-5 h-5 animate-spin text-[#11131A]" aria-hidden="true" />
                    ) : (
                      <GoogleBrandIcon />
                    )}
                    <span className="h-5 w-px bg-[#11131A]/20" aria-hidden="true" />
                  </span>
                  <span className="flex-1 text-center tracking-tight">
                    {isSubmitting ? 'Redirection vers Google...' : 'Continuer avec Google'}
                  </span>
                  <ChevronRight
                    className="w-4 h-4 text-[#11131A]/80 group-hover:translate-x-0.5 transition-transform shrink-0"
                    aria-hidden="true"
                  />
                </motion.button>
              </div>
            </div>

            {/* 3. Séparateur fin doré D R O P */}
            <div className="mt-5 mb-3.5 flex items-center gap-3" aria-hidden="true">
              <span className="h-px flex-1 bg-gradient-to-r from-transparent via-[#E5B857]/45 to-[#E5B857]/60" />
              <span className="text-[11px] font-bold uppercase tracking-[0.42em] text-[#F1D596]/90 pl-[0.42em]">
                DROP
              </span>
              <span className="h-px flex-1 bg-gradient-to-l from-transparent via-[#E5B857]/45 to-[#E5B857]/60" />
            </div>

            {/* 4. 3 Avantages clés (icônes dorées propres sans halo superflu) */}
            <ul className="grid grid-cols-3 divide-x divide-white/[0.1] py-1 text-center">
              <li className="px-1.5 flex flex-col items-center gap-1.5">
                <Zap className="w-5 h-5 text-[#F2C45A]" strokeWidth={2} aria-hidden="true" />
                <span className="text-[11px] font-semibold text-[#F5F2EB]/92 leading-tight">
                  Accès instantané
                </span>
              </li>
              <li className="px-1.5 flex flex-col items-center gap-1.5">
                <Play className="w-5 h-5 text-[#F2C45A]" strokeWidth={2} aria-hidden="true" />
                <span className="text-[11px] font-semibold text-[#F5F2EB]/92 leading-tight">
                  Playlists illimitées
                </span>
              </li>
              <li className="px-1.5 flex flex-col items-center gap-1.5">
                <Download className="w-5 h-5 text-[#F2C45A]" strokeWidth={2} aria-hidden="true" />
                <span className="text-[11px] font-semibold text-[#F5F2EB]/92 leading-tight">
                  Mode hors-ligne
                </span>
              </li>
            </ul>

            {/* 5. Lien secondaire d'inscription via Google */}
            <p className="mt-4 pt-3 border-t border-white/[0.08] text-xs text-[#D6CEE6] text-center">
              Pas encore de compte ?{' '}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleGoogleAuth}
                className="font-bold text-[#F2C45A] hover:text-[#FFE099] disabled:opacity-60 inline-flex items-center gap-0.5 transition cursor-pointer"
              >
                <span>S&apos;inscrire avec Google</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </p>

            {/* 6. Signature officielle DROP + Liens légaux internes & WhatsApp */}
            <div className="mt-3.5 pt-2.5 border-t border-white/[0.07] space-y-2 text-center">
              <div className="flex justify-center">
                <DropEntitySignature
                  className="text-[9.5px] text-[#D8D2E4]/80"
                  logoClassName="h-[8.5px] w-auto"
                />
              </div>
              <nav
                aria-label="Documents légaux Drop"
                className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[10.5px] text-[#A9A2B8]"
              >
                <button
                  type="button"
                  onClick={() => setLegalModalDocId('CGU')}
                  className="hover:text-white underline-offset-2 hover:underline transition cursor-pointer"
                >
                  CGU
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setLegalModalDocId('CONFIDENTIALITE')}
                  className="hover:text-white underline-offset-2 hover:underline transition cursor-pointer"
                >
                  Confidentialité
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setLegalModalDocId('MENTIONS_LEGALES')}
                  className="hover:text-white underline-offset-2 hover:underline transition cursor-pointer"
                >
                  Mentions légales
                </button>
                <span aria-hidden="true">·</span>
                <a
                  href={DROP_WHATSAPP_SUPPORT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-300 hover:text-emerald-200 inline-flex items-center gap-1 font-semibold transition"
                >
                  <MessageCircle className="w-3 h-3" aria-hidden="true" />
                  <span>Support WhatsApp</span>
                </a>
              </nav>
            </div>
          </div>
        </LuxuryAuthCardShell>
      </motion.section>

      <LegalDocumentModal
        isOpen={legalModalDocId !== null}
        initialDocId={legalModalDocId ?? 'CGU'}
        onClose={() => setLegalModalDocId(null)}
      />
    </main>
  );
};
