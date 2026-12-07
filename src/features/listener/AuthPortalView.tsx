import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Flame,
  Headphones,
  Loader2,
  LogOut,
  PauseCircle,
  Play,
  PlayCircle,
  ShieldCheck,
  SlidersHorizontal,
  WifiOff,
} from 'lucide-react';
import { motion } from 'motion/react';
import { CoverArtwork, DropOfficialLogo } from '../../components/CoverArtwork';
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

  // Vraies pochettes du catalogue pour la scène 3D éditoriale (desktop + aperçu mobile)
  const showcaseTracks = useMemo(() => {
    const items: {
      id: string;
      cover?: string;
      artworkType?: AlbumNode['tracks'][number]['artworkType'];
      title: string;
      artist: string;
      category?: string;
      dropStart: number;
    }[] = [];
    for (const album of catalogue) {
      for (const track of album.tracks || []) {
        items.push({
          id: track.id,
          cover: track.cover,
          artworkType: track.artworkType,
          title: track.title,
          artist: track.artist,
          category: track.category || album.category,
          dropStart: track.dropStart || 45,
        });
        if (items.length >= 3) break;
      }
      if (items.length >= 3) break;
    }
    return items;
  }, [catalogue]);

  const [featuredIdx, setFeaturedIdx] = useState(0);
  const featuredTrack = showcaseTracks[featuredIdx % Math.max(1, showcaseTracks.length)];

  const formatSec = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = Math.floor(sec % 60);
    return `${mins}:${rem.toString().padStart(2, '0')}`;
  };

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

  // 4. Porte d'entrée exclusive Google — Scène studio moderne & attrayante
  return (
    <main className="relative z-10 flex-1 w-full flex items-center justify-center p-4 sm:p-6 lg:p-10 overflow-y-auto bg-[#07090F]">
      {/* Éclairage studio discret (Obsidian + Ruby + Broadcast Gold) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div
          className="absolute -top-32 -left-24 w-[460px] h-[460px] rounded-full opacity-25 blur-[120px]"
          style={{ background: 'radial-gradient(circle, #DE1B34 0%, transparent 70%)' }}
        />
        <div
          className="absolute -bottom-36 -right-24 w-[460px] h-[460px] rounded-full opacity-20 blur-[130px]"
          style={{ background: 'radial-gradient(circle, #F59E0B 0%, transparent 70%)' }}
        />
      </div>

      <motion.div
        variants={SUBTLE_ENTRANCE_VARIANTS}
        initial="hidden"
        animate="visible"
        className="relative w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-[28px] bg-[#0C1018]/92 border border-white/[0.1] shadow-[0_32px_90px_rgba(3,5,10,0.92)] backdrop-blur-2xl overflow-hidden"
      >
        {/* Panneau éditorial gauche (Desktop) */}
        <section
          aria-label="Présentation DROP"
          className="hidden lg:flex lg:col-span-7 p-9 xl:p-10 bg-gradient-to-br from-[#101521] via-[#0B0E16] to-[#080A10] border-r border-white/[0.08] flex-col justify-between gap-8"
        >
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <DropOfficialLogo className="h-[26px] w-auto max-w-[140px]" />
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#DE1B34]/14 border border-[#DE1B34]/35 text-[11px] font-bold tracking-wide text-[#FF8A9A]">
                <Flame className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                <span>Démarrage instantané sur le Drop</span>
              </span>
            </div>

            <div className="space-y-3 max-w-lg">
              <h2 className="text-3xl xl:text-[34px] font-black tracking-tight text-[#F5F2EB] leading-[1.12]">
                Ressentez le <span className="text-[#F59E0B]">Drop</span> dès la première seconde.
              </h2>
              <p className="text-sm text-[#A3A9BA] leading-relaxed">
                Chaque titre se lance directement sur son moment fort. Explorez le meilleur de la scène +241 dans un lecteur 3D pensé pour le son pur.
              </p>
            </div>
          </div>

          {/* Vitrine 3D interactive des titres en rotation */}
          {featuredTrack && (
            <div className="space-y-4">
              <div className="relative rounded-2xl bg-[#070A10]/90 border border-white/[0.09] p-4 flex items-center gap-4 shadow-[0_18px_40px_rgba(0,0,0,0.55)]">
                <div className="relative w-24 h-24 rounded-2xl overflow-hidden border border-white/15 shrink-0 shadow-[0_10px_24px_rgba(222,27,52,0.28)]">
                  <CoverArtwork
                    coverUrl={featuredTrack.cover}
                    artworkType={featuredTrack.artworkType}
                    title={featuredTrack.title}
                    artist={featuredTrack.artist}
                    className="w-full h-full"
                  />
                  <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md bg-[#080A0F]/85 border border-[#F59E0B]/40 text-[10px] font-bold text-[#FCD34D]">
                    DROP {formatSec(featuredTrack.dropStart)}
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-end gap-0.5 h-3" aria-hidden="true">
                      <span className="w-0.5 h-2 bg-[#DE1B34] rounded-full motion-safe:animate-pulse" />
                      <span className="w-0.5 h-3 bg-[#F59E0B] rounded-full motion-safe:animate-pulse" />
                      <span className="w-0.5 h-1.5 bg-[#DE1B34] rounded-full motion-safe:animate-pulse" />
                      <span className="w-0.5 h-2.5 bg-[#F59E0B] rounded-full motion-safe:animate-pulse" />
                    </span>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#F59E0B]">
                      {featuredTrack.category || 'En rotation studio'}
                    </span>
                  </div>
                  <p className="text-base font-bold text-[#F5F2EB] truncate">
                    {featuredTrack.title}
                  </p>
                  <p className="text-xs text-[#A3A9BA] truncate">{featuredTrack.artist}</p>
                  <div className="pt-1 flex items-center gap-2">
                    <div className="h-1.5 flex-1 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-[#DE1B34] to-[#F59E0B]" />
                    </div>
                    <span className="text-[10px] font-semibold text-[#CBD5E1] tabular-nums">
                      -14 LUFS
                    </span>
                  </div>
                </div>
              </div>

              {showcaseTracks.length > 1 && (
                <div className="grid grid-cols-3 gap-2.5">
                  {showcaseTracks.map((item, idx) => {
                    const active = idx === featuredIdx % showcaseTracks.length;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setFeaturedIdx(idx)}
                        className={`p-2 rounded-xl border text-left flex items-center gap-2.5 transition ${
                          active
                            ? 'bg-[#151B29] border-[#F59E0B]/50'
                            : 'bg-[#0A0D14]/80 border-white/[0.06] hover:border-white/[0.14]'
                        }`}
                      >
                        <CoverArtwork
                          coverUrl={item.cover}
                          artworkType={item.artworkType}
                          title={item.title}
                          artist={item.artist}
                          className="w-9 h-9 rounded-lg shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold text-[#F5F2EB] truncate">
                            {item.title}
                          </p>
                          <p className="text-[10px] text-[#A3A9BA] truncate">
                            {item.artist}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <ul className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-white/[0.07]">
            <li className="rounded-xl bg-[#0B0F17] border border-white/[0.06] p-3 space-y-1">
              <Headphones className="w-4 h-4 text-[#DE1B34]" aria-hidden="true" />
              <p className="text-xs font-bold text-[#F5F2EB]">Lecteur 3D Apple</p>
              <p className="text-[11px] text-[#A3A9BA] leading-snug">
                Navigation tactile fluide &amp; Drop instantané
              </p>
            </li>
            <li className="rounded-xl bg-[#0B0F17] border border-white/[0.06] p-3 space-y-1">
              <SlidersHorizontal className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
              <p className="text-xs font-bold text-[#F5F2EB]">Son Studio DSP</p>
              <p className="text-[11px] text-[#A3A9BA] leading-snug">
                Égaliseur 5 bandes &amp; master -14 LUFS
              </p>
            </li>
            <li className="rounded-xl bg-[#0B0F17] border border-white/[0.06] p-3 space-y-1">
              <WifiOff className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              <p className="text-xs font-bold text-[#F5F2EB]">Coffre Hors-Ligne</p>
              <p className="text-[11px] text-[#A3A9BA] leading-snug">
                Écoute protégée DRM AES-256 intégrée
              </p>
            </li>
          </ul>
        </section>

        {/* Panneau d'accès Google droite (Mobile + Desktop) */}
        <section
          aria-label="Connexion Google DROP"
          className="lg:col-span-5 p-6 sm:p-8 xl:p-9 flex flex-col justify-center gap-6 bg-[#0C1018]"
        >
          {/* En-tête mobile compact avec aperçu visuel */}
          <div className="lg:hidden space-y-4">
            <div className="flex items-center justify-between gap-2">
              <DropOfficialLogo className="h-[22px] w-auto max-w-[125px]" />
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#DE1B34]/15 border border-[#DE1B34]/35 text-[10px] font-bold text-[#FF8A9A]">
                <Flame className="w-3 h-3 text-[#F59E0B]" aria-hidden="true" />
                <span>Drop Instantané</span>
              </span>
            </div>
            {featuredTrack && (
              <div className="rounded-2xl bg-[#101521] border border-white/[0.08] p-3 flex items-center gap-3">
                <CoverArtwork
                  coverUrl={featuredTrack.cover}
                  artworkType={featuredTrack.artworkType}
                  title={featuredTrack.title}
                  artist={featuredTrack.artist}
                  className="w-12 h-12 rounded-xl shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#F59E0B]">
                    En écoute dès l’ouverture
                  </p>
                  <p className="text-xs font-bold text-[#F5F2EB] truncate">
                    {featuredTrack.title}
                  </p>
                  <p className="text-[11px] text-[#A3A9BA] truncate">
                    {featuredTrack.artist}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-400/25 text-[11px] font-semibold text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Accès rapide &amp; sécurisé sans mot de passe
            </span>
            <h1 className="text-2xl sm:text-[28px] font-black tracking-tight text-[#F5F2EB] leading-tight">
              Bienvenue sur DROP
            </h1>
            <p className="text-sm text-[#A3A9BA] leading-relaxed">
              Connectez-vous en un clic avec Google pour débloquer vos playlists synchronisées, vos favoris et votre{' '}
              <span className="text-[#F5F2EB] font-semibold">@pseudo</span> unique.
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

          {/* Actions principales */}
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
              className="group w-full min-h-[56px] px-5 py-3.5 rounded-2xl bg-white hover:bg-[#F5F2EB] disabled:opacity-65 text-[#080A0F] text-sm font-extrabold flex items-center justify-between gap-3 shadow-[0_14px_34px_-10px_rgba(245,242,235,0.35)] transition-colors"
            >
              <span className="flex items-center gap-3">
                {isSubmitting ? (
                  <Loader2 className="w-5 h-5 animate-spin text-[#080A0F]" aria-hidden="true" />
                ) : (
                  <GoogleBrandIcon />
                )}
                <span>
                  {isSubmitting
                    ? 'Redirection sécurisée vers Google...'
                    : 'Continuer avec Google'}
                </span>
              </span>
              {!isSubmitting && (
                <ArrowRight
                  className="w-4 h-4 text-[#080A0F]/70 group-hover:translate-x-0.5 transition-transform"
                  aria-hidden="true"
                />
              )}
            </motion.button>

            {/* Bouton attractif pour tester immédiatement le lecteur */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.985 }}
              transition={SPRING_SNAPPY}
              onClick={() => {
                setUserPlan('BASIC');
                onQuickEnter('PLAYER', 'USER');
              }}
              className="w-full min-h-[52px] px-4 py-3 rounded-2xl bg-[#DE1B34]/12 hover:bg-[#DE1B34]/22 border border-[#DE1B34]/40 text-left flex items-center justify-between gap-3 transition-colors"
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#DE1B34] text-white flex items-center justify-center shrink-0 shadow-[0_6px_16px_rgba(222,27,52,0.45)]">
                  <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-[#F5F2EB]">
                    Tester le lecteur immédiatement
                  </span>
                  <span className="block text-[11px] text-[#CBD5E1]/85 truncate">
                    Écoute directe sur le Drop sans inscription
                  </span>
                </span>
              </span>
              <ArrowRight className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
            </motion.button>
          </div>

          {/* Parcours rassurant en 2 étapes */}
          <div className="p-3.5 rounded-2xl bg-[#101521] border border-white/[0.07] space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#8A93A8]">
              Votre mise en route en 20 secondes
            </p>
            <div className="flex items-center gap-2.5 text-xs text-[#CBD5E1]">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>
                <strong className="text-[#F5F2EB]">1. Google OAuth 2.0</strong> — connexion instantanée chiffrée
              </span>
            </div>
            <div className="flex items-center gap-2.5 text-xs text-[#CBD5E1]">
              <CheckCircle2 className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
              <span>
                <strong className="text-[#F5F2EB]">2. Studio sur-mesure</strong> — @pseudo, avatar hors-ligne et genres
              </span>
            </div>
          </div>

          <p className="text-[11px] text-center text-[#8A93A8]">
            Gratuit • Synchronisé sur tous vos écrans • Contrôle total sur votre compte
          </p>
        </section>
      </motion.div>
    </main>
  );
};
