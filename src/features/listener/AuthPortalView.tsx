import React, { useEffect, useState } from 'react';
import {
  ChevronRight,
  Flame,
  Loader2,
  LogOut,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  ShieldCheck,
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
    {/* Voile léger uniquement sur le bas mobile et le bord droit desktop pour la lisibilité de la carte verre givré */}
    <div className="absolute inset-0 bg-gradient-to-t from-[#080410]/85 via-[#080410]/20 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-[#090412]/10 lg:to-[#0A0515]/55" />
  </div>
);

/**
 * Cadre en verre givré translucide avec liseré lumineux violet → ambre fidèle à la maquette DROP.
 */
const RadiantGlassCard: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    className="w-full max-w-[408px] rounded-[30px] p-[1.5px] shadow-[0_28px_80px_rgba(4,2,12,0.82),0_0_52px_rgba(147,51,234,0.22),0_0_40px_rgba(249,115,22,0.18)]"
    style={{
      background:
        'linear-gradient(135deg, rgba(168,85,247,0.85) 0%, rgba(255,255,255,0.22) 38%, rgba(251,146,60,0.88) 100%)',
    }}
  >
    <div className="relative rounded-[28.5px] bg-[#120A20]/70 backdrop-blur-2xl px-6 py-8 sm:px-8 sm:py-10 overflow-hidden">
      {/* Reflet lumineux interne discret (angle supérieur droit ambre + coin inférieur gauche violet) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-20 w-52 h-52 rounded-full opacity-25 blur-3xl"
        style={{ background: 'radial-gradient(circle, #FB923C 0%, transparent 70%)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-20 w-52 h-52 rounded-full opacity-25 blur-3xl"
        style={{ background: 'radial-gradient(circle, #9333EA 0%, transparent 70%)' }}
      />
      <div className="relative z-10">{children}</div>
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
  } = useAuthStore();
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

  // 1. État de chargement (retour OAuth Google en cours de vérification)
  if (status === 'loading') {
    return (
      <main className="relative z-10 flex-1 w-full min-h-[100dvh] flex items-center justify-center p-4 sm:p-6">
        <RadiantAuthBackdrop />
        <div className="relative z-10">
          <RadiantGlassCard>
            <div
              role="status"
              aria-live="polite"
              className="flex flex-col items-center gap-4 text-center py-4"
            >
              <div className="w-11 h-11 rounded-full border-2 border-[#FB923C] border-t-transparent animate-spin" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#F5F2EB]">
                  Vérification de votre session Google...
                </p>
                <p className="text-xs text-[#D1C9E0]">
                  Synchronisation sécurisée de votre profil DROP
                </p>
              </div>
            </div>
          </RadiantGlassCard>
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
      <main className="relative z-10 flex-1 w-full min-h-[100dvh] flex items-end lg:items-center justify-center lg:justify-end px-4 py-8 sm:px-8 lg:px-14 xl:px-24 overflow-y-auto">
        <RadiantAuthBackdrop />
        <header className="fixed top-5 left-5 sm:top-8 sm:left-10 z-20 pointer-events-none">
          <DropOfficialLogo className="h-[24px] sm:h-[28px] w-auto max-w-[148px] drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)]" />
        </header>

        <motion.div
          variants={SUBTLE_ENTRANCE_VARIANTS}
          initial="hidden"
          animate="visible"
          className="relative z-10 w-full flex justify-center lg:justify-end"
        >
          <RadiantGlassCard>
            <div className="flex flex-col gap-5 text-center">
              <div className="flex flex-col items-center gap-3">
                <DropAvatar
                  avatarId={user.avatarUrl}
                  displayName={user.displayName}
                  size="xl"
                />
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-xs font-semibold text-amber-200">
                  <PauseCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  Compte en pause
                </span>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                  Votre compte DROP est en pause
                </h1>
                <p className="text-sm text-[#D6CEE6] leading-relaxed">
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
                  className="w-full min-h-[52px] px-5 rounded-full bg-white hover:bg-[#F7F5F2] disabled:opacity-60 text-sm font-bold text-[#0B0D14] flex items-center justify-center gap-2 transition"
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
                  className="w-full min-h-[46px] px-4 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/20 text-xs font-semibold text-white/90 flex items-center justify-center gap-2 transition"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  <span>Se déconnecter</span>
                </button>
              </div>
            </div>
          </RadiantGlassCard>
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

  // 4. Porte d'entrée rayonnante exclusive Google (fidèle à la maquette dame au casque)
  return (
    <main className="relative z-10 flex-1 w-full min-h-[100dvh] flex flex-col justify-end lg:justify-center lg:items-end px-4 pb-6 pt-20 sm:px-8 sm:pb-10 lg:py-10 lg:px-14 xl:px-24 overflow-y-auto">
      <RadiantAuthBackdrop />

      {/* Logo DROP flottant en haut à gauche (fidèle à la composition de la maquette) */}
      <header className="fixed top-5 left-5 sm:top-8 sm:left-10 z-20 pointer-events-none">
        <DropOfficialLogo className="h-[24px] sm:h-[30px] w-auto max-w-[155px] drop-shadow-[0_6px_22px_rgba(0,0,0,0.72)]" />
      </header>

      {/* Carte d'authentification translucide en verre givré sur la droite */}
      <motion.section
        aria-label="Connexion à DROP"
        variants={SUBTLE_ENTRANCE_VARIANTS}
        initial="hidden"
        animate="visible"
        className="relative z-10 w-full flex justify-center lg:justify-end"
      >
        <RadiantGlassCard>
          <div className="flex flex-col items-center gap-6">
            {/* Marque DROP centrée en tête de carte */}
            <div className="flex flex-col items-center gap-2 text-center">
              <DropOfficialLogo className="h-[34px] sm:h-[38px] w-auto max-w-[175px] drop-shadow-[0_6px_24px_rgba(251,146,60,0.28)]" />
              <h1 className="sr-only">Connexion à DROP</h1>
              <p className="text-xs sm:text-[13px] text-[#DED6EC] font-medium">
                Ressentez chaque Drop dès la première seconde
              </p>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="w-full p-3.5 rounded-2xl bg-[#DE1B34]/20 border border-[#DE1B34]/55 text-xs text-white font-medium leading-relaxed text-center"
              >
                {errorMessage}
              </div>
            )}

            {/* Bouton pilule blanc lumineux — Connexion exclusive Google */}
            <motion.button
              type="button"
              disabled={isSubmitting}
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.985 }}
              transition={SPRING_SNAPPY}
              onClick={handleGoogleAuth}
              className="group w-full min-h-[54px] px-5 py-3 rounded-full bg-white hover:bg-[#F7F5F2] disabled:opacity-65 text-[#0B0D14] text-sm font-bold flex items-center justify-between gap-3 shadow-[0_14px_34px_rgba(0,0,0,0.42)] transition-colors cursor-pointer"
            >
              <span className="flex items-center justify-center w-6 h-6 shrink-0">
                {isSubmitting ? (
                  <Loader2 className="w-5 h-5 animate-spin text-[#0B0D14]" aria-hidden="true" />
                ) : (
                  <GoogleBrandIcon />
                )}
              </span>
              <span className="flex-1 text-center tracking-tight">
                {isSubmitting ? 'Redirection vers Google...' : 'Continuer avec Google'}
              </span>
              <ChevronRight
                className="w-4 h-4 text-[#0B0D14]/70 group-hover:translate-x-0.5 transition-transform shrink-0"
                aria-hidden="true"
              />
            </motion.button>

            {/* Séparateur fin fidèle à la maquette */}
            <div className="w-full flex items-center gap-3" aria-hidden="true">
              <span className="h-px flex-1 bg-white/15" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60">
                Drop
              </span>
              <span className="h-px flex-1 bg-white/15" />
            </div>

            {/* Deux pilules verre givré (silhouettes fidèles, informatives et honnêtes — zéro faux bouton) */}
            <ul className="w-full space-y-2.5">
              <li className="w-full min-h-[46px] px-4 py-2.5 rounded-full bg-white/[0.04] border border-white/[0.16] flex items-center gap-3 text-xs font-medium text-white/90">
                <Flame className="w-4 h-4 text-[#FB923C] shrink-0" aria-hidden="true" />
                <span>Aperçu Drop instantané &amp; lecteur 3D immersif</span>
              </li>
              <li className="w-full min-h-[46px] px-4 py-2.5 rounded-full bg-white/[0.04] border border-white/[0.16] flex items-center gap-3 text-xs font-medium text-white/90">
                <ShieldCheck className="w-4 h-4 text-[#C084FC] shrink-0" aria-hidden="true" />
                <span>Accès exclusif Google • Playlists &amp; hors-ligne protégés</span>
              </li>
            </ul>

            {/* Pied de carte fidèle à la maquette : création automatique via Google */}
            <p className="pt-1 text-xs text-[#CFC7DE] text-center">
              Pas encore de compte ?{' '}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleGoogleAuth}
                className="font-semibold text-[#FB923C] hover:text-[#FDBA74] disabled:opacity-60 inline-flex items-center gap-0.5 transition cursor-pointer"
              >
                <span>S&apos;inscrire avec Google</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </p>

            {/* Documents légaux 100 % internes + Support WhatsApp + Signature officielle */}
            <div className="w-full pt-2 border-t border-white/[0.1] space-y-2 text-center">
              <nav
                aria-label="Documents légaux Drop"
                className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-[#CFC7DE]/85"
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
              <div className="flex justify-center pt-0.5">
                <DropEntitySignature
                  className="text-[10.5px] text-[#CFC7DE]/75"
                  logoClassName="h-[10px] w-auto"
                />
              </div>
            </div>
          </div>
        </RadiantGlassCard>
      </motion.section>

      <LegalDocumentModal
        isOpen={legalModalDocId !== null}
        initialDocId={legalModalDocId ?? 'CGU'}
        onClose={() => setLegalModalDocId(null)}
      />
    </main>
  );
};
