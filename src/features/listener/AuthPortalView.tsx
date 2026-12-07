import React, { useEffect, useMemo } from 'react';
import {
  CheckCircle2,
  Headphones,
  Loader2,
  LogOut,
  Music,
  PauseCircle,
  PlayCircle,
  ShieldCheck,
  SlidersHorizontal,
  WifiOff,
} from 'lucide-react';
import { motion } from 'motion/react';
import { DropOfficialLogo } from '../../components/CoverArtwork';
import type { AlbumNode } from '../../shared/types/domain.types';
import { DropAvatar } from '../../shared/ui/DropAvatar';
import { SPRING_SNAPPY, SUBTLE_ENTRANCE_VARIANTS } from '../../shared/ui/springMotion';
import { OnboardingWizard } from '../auth/components/OnboardingWizard';
import {
  useAuthStore,
  type CompleteOnboardingPayload,
} from '../auth/stores/useAuthStore';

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
  } = useAuthStore();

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

  // 4 vraies pochettes du catalogue pour la scène éditoriale gauche (desktop)
  const showcaseCovers = useMemo(() => {
    const items: { id: string; cover: string; title: string; artist: string }[] = [];
    for (const album of catalogue) {
      const track = album.tracks?.[0];
      if (track?.cover) {
        items.push({
          id: track.id,
          cover: track.cover,
          title: track.title,
          artist: track.artist,
        });
      }
      if (items.length >= 4) break;
    }
    return items;
  }, [catalogue]);

  // 1. État de chargement (retour OAuth Google en cours de vérification)
  if (status === 'loading') {
    return (
      <main className="relative z-10 flex-1 w-full flex items-center justify-center p-4">
        <div
          role="status"
          aria-live="polite"
          className="w-full max-w-sm rounded-3xl bg-[#0D1017] border border-white/[0.08] p-8 flex flex-col items-center gap-4 text-center shadow-[0_20px_54px_rgba(6,8,14,0.9)]"
        >
          <div className="w-11 h-11 rounded-full border-2 border-[#DE1B34] border-t-transparent animate-spin" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-[#F5F2EB]">
              Vérification de votre session Google...
            </p>
            <p className="text-xs text-[#A3A9BA]">
              Synchronisation sécurisée de votre profil DROP
            </p>
          </div>
        </div>
      </main>
    );
  }

  // 2. Compte temporairement désactivé → Écran de réactivation en 1 clic
  if (status === 'authenticated' && user && user.accountStatus === 'DEACTIVATED') {
    const formattedPausedDate = user.deactivatedAtIso
      ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(
          new Date(user.deactivatedAtIso)
        )
      : null;

    return (
      <main className="relative z-10 flex-1 w-full flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
        <motion.div
          variants={SUBTLE_ENTRANCE_VARIANTS}
          initial="hidden"
          animate="visible"
          className="w-full max-w-md rounded-3xl bg-[#0D1017]/95 border border-white/[0.1] p-6 sm:p-8 flex flex-col gap-5 text-center shadow-[0_24px_70px_rgba(6,8,14,0.94)]"
        >
          <div className="flex flex-col items-center gap-3">
            <DropAvatar
              avatarId={user.avatarUrl}
              displayName={user.displayName}
              size="xl"
            />
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-xs font-semibold text-amber-300">
              <PauseCircle className="w-3.5 h-3.5" aria-hidden="true" />
              Compte en pause
            </span>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F5F2EB]">
              Votre compte DROP est en pause
            </h1>
            <p className="text-sm text-[#A3A9BA] leading-relaxed">
              {user.username ? `@${user.username} • ` : ''}
              {formattedPausedDate
                ? `Désactivé le ${formattedPausedDate}. `
                : ''}
              Vos playlists, favoris et préférences vous attendent intacts.
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#DE1B34]/15 border border-[#DE1B34]/45 text-xs text-[#F5F2EB] font-medium"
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
                  onQuickEnter(user.role === 'ADMIN' ? 'ADMIN' : 'PLAYER', user.role === 'ADMIN' ? 'ADMIN' : 'USER');
                }
              }}
              className="w-full min-h-[50px] px-5 rounded-2xl bg-[#DE1B34] hover:bg-[#c5172e] disabled:opacity-60 text-sm font-bold text-[#F5F2EB] flex items-center justify-center gap-2 transition"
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
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#131824] hover:bg-[#1B202E] border border-white/[0.1] text-xs font-semibold text-[#CBD5E1] flex items-center justify-center gap-2 transition"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Se déconnecter</span>
            </button>
          </div>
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

  // 3. Porte d'entrée exclusive Google
  return (
    <main className="relative z-10 flex-1 w-full flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <motion.div
        variants={SUBTLE_ENTRANCE_VARIANTS}
        initial="hidden"
        animate="visible"
        className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 rounded-3xl bg-[#0D1017]/95 border border-white/[0.09] shadow-[0_24px_70px_rgba(6,8,14,0.94)] backdrop-blur-xl overflow-hidden"
      >
        {/* Panneau éditorial gauche (Desktop) */}
        <div className="hidden md:flex md:col-span-6 p-8 bg-[#0A0D14] border-r border-white/[0.07] flex-col justify-between gap-6">
          <div className="space-y-4">
            <DropOfficialLogo className="h-[24px] w-auto max-w-[132px]" />
            <div className="space-y-2">
              <h2 className="text-2xl font-bold tracking-tight text-[#F5F2EB] leading-tight">
                Votre studio musical, calibré à votre image.
              </h2>
              <p className="text-sm text-[#A3A9BA] leading-relaxed">
                Retrouvez vos titres, vos Drops favoris et vos préférences acoustiques synchronisés sur tous vos appareils.
              </p>
            </div>
          </div>

          {showcaseCovers.length > 0 && (
            <div className="grid grid-cols-2 gap-3" aria-hidden="true">
              {showcaseCovers.map((item) => (
                <div
                  key={item.id}
                  className="group relative aspect-square rounded-2xl overflow-hidden border border-white/[0.08] bg-[#131824]"
                >
                  <img
                    src={item.cover}
                    alt=""
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-[#080A0F]/95 via-[#080A0F]/65 to-transparent">
                    <p className="text-xs font-bold text-[#F5F2EB] truncate">{item.title}</p>
                    <p className="text-[11px] text-[#CBD5E1] truncate">{item.artist}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <ul className="space-y-2.5 text-xs text-[#CBD5E1]">
            <li className="flex items-center gap-2.5">
              <SlidersHorizontal className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
              <span>Égaliseur paramétrique studio &amp; normalisation -14 LUFS</span>
            </li>
            <li className="flex items-center gap-2.5">
              <WifiOff className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
              <span>Coffre-fort hors-ligne chiffré AES-256-GCM</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Headphones className="w-4 h-4 text-[#DE1B34] shrink-0" aria-hidden="true" />
              <span>Découverte instantanée par Drop &amp; scène +241</span>
            </li>
          </ul>
        </div>

        {/* Panneau d'accès Google droite */}
        <div className="md:col-span-6 p-6 sm:p-8 flex flex-col justify-center gap-6">
          <div className="space-y-2">
            <div className="md:hidden mb-3">
              <DropOfficialLogo className="h-[22px] w-auto max-w-[125px]" />
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#131824] border border-white/[0.09] text-[11px] font-medium text-[#CBD5E1]">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              Accès instantané sans mot de passe
            </span>
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#F5F2EB]">
              Bienvenue sur DROP
            </h1>
            <p className="text-sm text-[#A3A9BA] leading-relaxed">
              Connectez-vous ou créez votre compte exclusivement avec Google, puis choisissez votre <span className="text-[#F5F2EB] font-medium">@pseudo</span> et vos genres favoris.
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[#DE1B34]/15 border border-[#DE1B34]/45 text-xs text-[#F5F2EB] font-medium leading-relaxed"
            >
              {errorMessage}
            </div>
          )}

          {/* Bouton unique d'authentification Google */}
          <div className="space-y-3">
            <motion.button
              type="button"
              disabled={isSubmitting}
              whileTap={{ scale: 0.98 }}
              transition={SPRING_SNAPPY}
              onClick={() => {
                clearError();
                void signInWithGoogle();
              }}
              className="w-full min-h-[54px] px-5 py-3 rounded-2xl bg-[#F5F2EB] hover:bg-white disabled:opacity-65 text-[#080A0F] text-sm font-bold flex items-center justify-center gap-3 shadow-[0_12px_30px_-10px_rgba(245,242,235,0.28)] transition-colors"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin text-[#080A0F]" aria-hidden="true" />
                  <span>Redirection sécurisée vers Google...</span>
                </>
              ) : (
                <>
                  <GoogleBrandIcon />
                  <span>Continuer avec Google</span>
                </>
              )}
            </motion.button>

            {/* Repères rassurants du parcours en 2 étapes */}
            <div className="p-3.5 rounded-2xl bg-[#111520] border border-white/[0.07] space-y-2">
              <div className="flex items-center gap-2.5 text-xs text-[#CBD5E1]">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>
                  <strong className="text-[#F5F2EB]">1. Connexion Google</strong> — identité protégée OAuth 2.0
                </span>
              </div>
              <div className="flex items-center gap-2.5 text-xs text-[#CBD5E1]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
                <span>
                  <strong className="text-[#F5F2EB]">2. Profil &amp; préférences</strong> — @pseudo, genres et artistes (20 s)
                </span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-white/[0.08] space-y-2.5">
            <button
              type="button"
              onClick={() => {
                setUserPlan('BASIC');
                onQuickEnter('PLAYER', 'USER');
              }}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#07090E] hover:bg-[#131824] border border-white/[0.1] text-xs font-semibold text-[#CBD5E1] hover:text-[#F5F2EB] flex items-center justify-center gap-2 transition-colors"
            >
              <Music className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
              <span>Continuer en découverte sans compte</span>
            </button>
          </div>
        </div>
      </motion.div>
    </main>
  );
};
