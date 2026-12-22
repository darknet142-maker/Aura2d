import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Check,
  CheckCircle2,
  Compass,
  Disc3,
  Flame,
  Gauge,
  Headphones,
  Heart,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Mic,
  Music,
  Radio,
  User,
  Volume2,
  Waves,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useShallow } from 'zustand/react/shallow';
import { DropOfficialLogo } from '../../../components/CoverArtwork';
import {
  AVATAR_PRESETS,
  DEFAULT_AVATAR_PRESET_ID,
  isValidAvatarPresetId,
} from '../../../shared/constants/avatarPresets';
import { DropAvatar } from '../../../shared/ui/DropAvatar';
import type { AlbumNode } from '../../../shared/types/domain.types';
import { SPRING_SNAPPY } from '../../../shared/ui/springMotion';
import {
  useAuthStore,
  type AcousticEnergyChoice,
  type AudioQualityChoice,
  type AuthSessionUser,
  type CompleteOnboardingPayload,
  type DiscoveryModeChoice,
} from '../stores/useAuthStore';

export interface OnboardingWizardProps {
  user: AuthSessionUser;
  catalogue: AlbumNode[];
  onCompleted: (payload: CompleteOnboardingPayload) => void;
  onSwitchAccount: () => Promise<void>;
}

interface GenreOption {
  id: string;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

const GENRE_OPTIONS: GenreOption[] = [
  { id: 'NTCHAM', label: 'Ntcham', subtitle: 'Scène urbaine & grooves', icon: Flame },
  { id: 'TRADIMODERNE', label: 'Tradimoderne', subtitle: 'Racines & grooves modernes', icon: Radio },
  { id: 'AFROBEATS', label: 'Afrobeats', subtitle: 'Afro-Pop & hits panafricains', icon: Music },
  { id: 'AMAPIANO', label: 'Amapiano', subtitle: 'Log drum & deep groove', icon: Layers },
  { id: 'COUPE_DECALE', label: 'Coupé-Décalé', subtitle: 'Club & Ndombolo', icon: Zap },
  { id: 'RAP_DRILL', label: 'Rap & Trap', subtitle: 'Urbain, Drill & flows', icon: Mic },
  { id: 'RNB', label: 'R&B & Soul', subtitle: 'Voix chaudes & acoustique', icon: Heart },
  { id: 'FOLKLORE', label: 'Folklore', subtitle: 'Patrimoine & percussions', icon: Waves },
  { id: 'BEATS', label: 'Instrumentales', subtitle: 'Prods studio & type beats', icon: Disc3 },
];

const ENERGY_OPTIONS: {
  id: AcousticEnergyChoice;
  label: string;
  desc: string;
}[] = [
  { id: 'CALM', label: 'Calme', desc: 'Écoute douce & nocturne' },
  { id: 'BALANCED', label: 'Équilibré', desc: 'Mastering studio -14 LUFS' },
  { id: 'EXPLOSIVE', label: 'Club / Drop', desc: 'Basses & refrains percutants' },
];

const QUALITY_OPTIONS: {
  id: AudioQualityChoice;
  label: string;
  desc: string;
  requiresPremium: boolean;
}[] = [
  { id: 'FLAC_LOSSLESS', label: 'Sans perte (FLAC · Lossless)', desc: 'Premium audio · Fidélité intégrale', requiresPremium: true },
  { id: 'OPUS_192', label: 'Très haute qualité (OPUS 192)', desc: 'Premium · Qualité très élevée', requiresPremium: true },
  { id: 'OPUS_128', label: 'Haute qualité (OPUS 128)', desc: 'Excellent compromis qualité/data', requiresPremium: false },
  { id: 'OPUS_64', label: 'Économie de données (OPUS 64)', desc: 'Consommation réduite (~28,8 Mo/h)', requiresPremium: false },
];

const DISCOVERY_OPTIONS: {
  id: DiscoveryModeChoice;
  label: string;
  desc: string;
}[] = [
  { id: 'LOCAL_SCENE', label: 'Scène locale', desc: 'Priorité aux sorties locales & CEMAC' },
  { id: 'BALANCED', label: 'Mix équilibré', desc: 'Vos favoris + nouvelles pépites' },
  { id: 'BLIND_DISCOVERY', label: 'Découverte pure', desc: 'Nouveaux talents sans biais' },
];

function slugifyUsername(input: string): string {
  const ascii = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_.]+/g, '_')
    .replace(/^[_ .]+|[_ .]+$/g, '')
    .replace(/_{2,}/g, '_');
  if (ascii.length >= 3) return ascii.slice(0, 20);
  return `auditeur_${Math.floor(100 + Math.random() * 899)}`;
}

function buildUsernameSuggestions(displayName: string, email: string): string[] {
  const base = slugifyUsername(displayName || email.split('@')[0] || 'drop');
  const trimmed = base.slice(0, 16);
  const candidates = [
    trimmed,
    `${trimmed}_drop`,
    `${trimmed}.music`,
    `${trimmed}_studio`,
  ].filter((c) => /^[a-z0-9_.]{3,24}$/.test(c));
  return Array.from(new Set(candidates)).slice(0, 3);
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'DR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

const EASE_OUT_CURVE = [0.23, 1, 0.32, 1] as const;

const STEP_TRANSITION = {
  duration: 0.22,
  ease: EASE_OUT_CURVE,
};

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  user,
  catalogue,
  onCompleted,
  onSwitchAccount,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isDoneScreen, setIsDoneScreen] = useState(false);

  const [displayName, setDisplayName] = useState<string>(user.displayName || '');
  const [avatarId, setAvatarId] = useState<string>(
    isValidAvatarPresetId(user.avatarUrl) ? user.avatarUrl : DEFAULT_AVATAR_PRESET_ID
  );
  const [username, setUsername] = useState<string>(
    user.username || slugifyUsername(user.displayName || user.email.split('@')[0] || 'auditeur')
  );
  const [usernameState, setUsernameState] = useState<
    | { status: 'idle' }
    | { status: 'checking' }
    | { status: 'available'; normalized: string }
    | { status: 'unavailable'; reason: string }
  >({ status: 'idle' });

  const [selectedGenres, setSelectedGenres] = useState<string[]>(
    user.preferences?.preferredGenres?.length ? user.preferences.preferredGenres : ['NTCHAM', 'AFROBEATS']
  );
  const [favoriteArtists, setFavoriteArtists] = useState<string[]>(
    user.preferences?.favoriteArtists ?? []
  );
  const [acousticEnergy, setAcousticEnergy] = useState<AcousticEnergyChoice>(
    user.preferences?.acousticEnergy ?? 'BALANCED'
  );
  const {
    effectivePlanId,
    checkUsernameAvailability,
    completeOnboarding,
    isSubmitting,
    errorMessage,
    clearError,
  } = useAuthStore(
    useShallow((s) => ({
      effectivePlanId: s.effectivePlanId,
      checkUsernameAvailability: s.checkUsernameAvailability,
      completeOnboarding: s.completeOnboarding,
      isSubmitting: s.isSubmitting,
      errorMessage: s.errorMessage,
      clearError: s.clearError,
    }))
  );
  const isPremiumOrAdmin = user.role === 'ADMIN' || effectivePlanId !== 'FREE';

  const [preferredAudioQuality, setPreferredAudioQuality] = useState<AudioQualityChoice>(() => {
    const raw = user.preferences?.preferredAudioQuality ?? 'OPUS_128';
    if (!isPremiumOrAdmin && (raw === 'FLAC_LOSSLESS' || raw === 'OPUS_192' || raw === 'HIRES_256K')) {
      return 'OPUS_128';
    }
    return raw;
  });
  const [discoveryMode, setDiscoveryMode] = useState<DiscoveryModeChoice>(
    user.preferences?.discoveryMode ?? 'BALANCED'
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const displayNameId = useId();
  const usernameId = useId();
  const checkSeqRef = useRef(0);

  const suggestions = useMemo(
    () => buildUsernameSuggestions(displayName || user.displayName, user.email),
    [displayName, user.displayName, user.email]
  );

  // Liste dédupliquée des vrais artistes du catalogue DROP avec leur pochette
  const catalogArtists = useMemo(() => {
    const map = new Map<string, { name: string; cover: string; category: string }>();
    for (const album of catalogue || []) {
      const firstTrack = album.tracks?.[0];
      const name = (album.artist || firstTrack?.artist || '').trim();
      if (!name || map.has(name.toLowerCase())) continue;
      map.set(name.toLowerCase(), {
        name,
        cover: firstTrack?.cover || '',
        category: album.category || firstTrack?.category || 'Ntcham',
      });
    }
    return Array.from(map.values()).slice(0, 12);
  }, [catalogue]);

  // Vérification temps réel (debounce 280ms) de la disponibilité du @pseudo
  useEffect(() => {
    const clean = username.trim().toLowerCase().replace(/^@+/, '');
    if (!clean) {
      setUsernameState({ status: 'idle' });
      return;
    }
    if (!/^[a-z0-9_.]{3,24}$/.test(clean)) {
      setUsernameState({
        status: 'unavailable',
        reason: '3 à 24 caractères : minuscules, chiffres, points ou _.',
      });
      return;
    }

    const seq = ++checkSeqRef.current;
    setUsernameState({ status: 'checking' });

    const timer = window.setTimeout(async () => {
      const res = await checkUsernameAvailability(clean);
      if (checkSeqRef.current !== seq) return;
      if (res.valid && res.available) {
        setUsernameState({ status: 'available', normalized: res.normalized });
      } else {
        setUsernameState({
          status: 'unavailable',
          reason: res.reason || 'Ce nom d’utilisateur n’est pas disponible.',
        });
      }
    }, 280);

    return () => window.clearTimeout(timer);
  }, [username, checkUsernameAvailability]);

  const toggleGenre = (id: string) => {
    setLocalError(null);
    setSelectedGenres((prev) =>
      prev.includes(id) ? prev.filter((g) => g !== id) : prev.length < 8 ? [...prev, id] : prev
    );
  };

  const toggleArtist = (name: string) => {
    setFavoriteArtists((prev) =>
      prev.includes(name)
        ? prev.filter((a) => a !== name)
        : prev.length < 12
          ? [...prev, name]
          : prev
    );
  };

  const canAdvanceStep1 =
    displayName.trim().length >= 2 &&
    /^[a-z0-9_.]{3,24}$/.test(username.trim().toLowerCase().replace(/^@+/, '')) &&
    usernameState.status !== 'unavailable' &&
    usernameState.status !== 'checking';

  const canAdvanceStep2 = selectedGenres.length >= 2;

  const goNext = () => {
    setLocalError(null);
    clearError();
    if (step === 1) {
      if (displayName.trim().length < 2) {
        setLocalError('Votre nom affiché doit contenir au moins 2 caractères.');
        return;
      }
      if (!canAdvanceStep1) {
        setLocalError('Choisissez un nom d’utilisateur disponible pour continuer.');
        return;
      }
      setDirection(1);
      setStep(2);
      return;
    }
    if (step === 2) {
      if (!canAdvanceStep2) {
        setLocalError('Sélectionnez au moins 2 genres pour calibrer votre studio.');
        return;
      }
      setDirection(1);
      setStep(3);
    }
  };

  const goBack = () => {
    setLocalError(null);
    clearError();
    if (step > 1) {
      setDirection(-1);
      setStep((prev) => (prev === 3 ? 2 : 1));
    }
  };

  const handleFinish = async () => {
    setLocalError(null);
    clearError();
    const payload: CompleteOnboardingPayload = {
      displayName: displayName.trim(),
      username: username.trim().toLowerCase().replace(/^@+/, ''),
      avatarUrl: avatarId,
      preferredGenres: selectedGenres,
      favoriteArtists,
      acousticEnergy,
      preferredAudioQuality,
      discoveryMode,
    };
    const ok = await completeOnboarding(payload);
    if (!ok) return;

    setIsDoneScreen(true);
    window.setTimeout(() => {
      onCompleted(payload);
    }, 950);
  };

  const combinedError = localError || errorMessage;

  if (isDoneScreen) {
    return (
      <main className="relative z-10 flex-1 w-full flex items-center justify-center p-4 overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={SPRING_SNAPPY}
          className="w-full max-w-md rounded-3xl bg-white border border-[#DBD2FA] p-8 text-center flex flex-col items-center gap-4 shadow-[0_24px_64px_rgba(6,8,14,0.92)]"
        >
          <motion.div
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={SPRING_SNAPPY}
            className="w-16 h-16 rounded-2xl bg-[#E9FBF7] border border-[#0D9488]/30 flex items-center justify-center text-[#0D9488]"
          >
            <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
          </motion.div>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#120A2E]">
              Bienvenue, @{username.trim().toLowerCase().replace(/^@+/, '')}
            </h1>
            <p className="text-sm text-[#3F445C]">
              Votre espace Drop est calibré selon vos {selectedGenres.length} univers sonores.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#D97706] font-medium pt-1">
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            <span>Ouverture du lecteur studio...</span>
          </div>
        </motion.div>
      </main>
    );
  }

  return (
    <main className="relative z-10 flex-1 w-full flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-3xl bg-white/95 border border-[#E6DFFF] shadow-[0_24px_70px_rgba(6,8,14,0.94)] backdrop-blur-xl overflow-hidden flex flex-col max-h-[92dvh]">
        {/* En-tête & Barre de progression 3 étapes */}
        <div className="px-5 sm:px-7 pt-5 pb-4 border-b border-[#E6DFFF] space-y-4 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <DropOfficialLogo className="h-[20px] w-auto max-w-[110px] shrink-0" />
              <span className="text-xs font-medium text-[#5E6582] px-2.5 py-1 rounded-full bg-[#F2EEFF] border border-[#E6DFFF] whitespace-nowrap">
                Étape {step} sur 3
              </span>
            </div>
            <button
              type="button"
              onClick={() => void onSwitchAccount()}
              className="min-h-[38px] px-3 rounded-xl text-xs font-medium text-[#5E6582] hover:text-[#120A2E] hover:bg-[#EAE2FF] inline-flex items-center gap-1.5 transition"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Changer de compte</span>
            </button>
          </div>

          <div
            role="progressbar"
            aria-valuenow={step}
            aria-valuemin={1}
            aria-valuemax={3}
            aria-label={`Progression de création de compte : étape ${step} sur 3`}
            className="grid grid-cols-3 gap-2"
          >
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-1.5 rounded-full bg-[#F2EEFF] overflow-hidden"
              >
                <motion.div
                  initial={false}
                  animate={{ scaleX: idx <= step ? 1 : 0 }}
                  transition={{ duration: 0.28, ease: EASE_OUT_CURVE }}
                  style={{ transformOrigin: 'left center' }}
                  className={`h-full w-full rounded-full ${
                    idx < step ? 'bg-[#F59E0B]' : 'bg-[#681BFF]'
                  }`}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Corps animé par étape */}
        <div className="px-5 sm:px-7 py-5 overflow-y-auto flex-1">
          {combinedError && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-xl bg-[#F1ECFF] border border-[#681BFF]/45 text-xs text-[#120A2E] font-medium"
            >
              {combinedError}
            </div>
          )}

          <AnimatePresence mode="wait" initial={false}>
            {step === 1 && (
              <motion.section
                key="step-1"
                aria-label="Votre identité DROP"
                initial={{ opacity: 0, x: direction * 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -20 }}
                transition={STEP_TRANSITION}
                className="space-y-5"
              >
                <div className="space-y-1">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#120A2E]">
                    Finalisez votre profil DROP
                  </h1>
                  <p className="text-sm text-[#3F445C]">
                    Choisissez votre nom d&apos;affichage et votre identifiant unique sur la plateforme.
                  </p>
                </div>

                {/* Carte identité Google vérifiée + Avatar instantané pré-enregistré */}
                <div className="p-3.5 rounded-2xl bg-[#F2EEFF] border border-[#E6DFFF] flex items-center gap-3.5">
                  <DropAvatar
                    avatarId={avatarId}
                    displayName={displayName || user.displayName}
                    size="lg"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#3F445C] truncate">
                      {user.email}
                    </p>
                    <span className="inline-flex items-center gap-1.5 text-xs text-[#0D9488] font-medium mt-0.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Compte Google vérifié • Avatar instantané hors-ligne
                    </span>
                  </div>
                </div>

                {/* Galerie compacte des 12 avatars pré-enregistrés */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#4C22B8]">
                      Choisissez votre avatar DROP
                    </span>
                    <span className="text-[11px] text-[#5E6582]">
                      SVG local • 0 ms
                    </span>
                  </div>
                  <div className="grid grid-cols-6 gap-2" role="radiogroup" aria-label="Avatars pré-enregistrés">
                    {AVATAR_PRESETS.map((preset) => {
                      const selected = avatarId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          aria-label={preset.label}
                          title={preset.label}
                          onClick={() => setAvatarId(preset.id)}
                          className={`min-h-[44px] p-1.5 rounded-xl border flex items-center justify-center transition ${
                            selected
                              ? 'bg-[#F2EEFF] border-[#F59E0B] ring-1 ring-[#F59E0B]/60 scale-[1.03]'
                              : 'bg-[#F2EEFF] border-[#E6DFFF] hover:border-[#681BFF]/45'
                          }`}
                        >
                          <DropAvatar avatarId={preset.id} displayName={preset.label} size="sm" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-4">
                  {/* Nom affiché */}
                  <div>
                    <label
                      htmlFor={displayNameId}
                      className="block text-xs font-semibold text-[#4C22B8] mb-1.5"
                    >
                      Nom affiché
                    </label>
                    <div className="relative">
                      <User
                        className="w-4 h-4 text-[#5E6582] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id={displayNameId}
                        type="text"
                        autoComplete="name"
                        maxLength={80}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Ex. Kévin Mba"
                        className="w-full min-h-[48px] bg-[#F2EEFF] border border-[#DBD2FA] rounded-xl pl-10 pr-4 text-sm text-[#120A2E] placeholder:text-[#5E6582] focus:border-[#F59E0B] transition-colors"
                      />
                    </div>
                  </div>

                  {/* Nom d'utilisateur @handle */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label
                        htmlFor={usernameId}
                        className="text-xs font-semibold text-[#4C22B8]"
                      >
                        Nom d&apos;utilisateur unique
                      </label>
                      {usernameState.status === 'checking' && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#5E6582]">
                          <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                          Vérification...
                        </span>
                      )}
                      {usernameState.status === 'available' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D9488]">
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          @{usernameState.normalized} disponible
                        </span>
                      )}
                      {usernameState.status === 'unavailable' && (
                        <span className="text-[11px] font-medium text-[#F43F5E]">
                          {usernameState.reason}
                        </span>
                      )}
                    </div>

                    <div className="relative">
                      <AtSign
                        className="w-4 h-4 text-[#F59E0B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id={usernameId}
                        type="text"
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        maxLength={24}
                        value={username}
                        onChange={(e) =>
                          setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))
                        }
                        placeholder="votre_pseudo"
                        aria-invalid={usernameState.status === 'unavailable'}
                        className={`w-full min-h-[48px] bg-[#F2EEFF] border rounded-xl pl-10 pr-4 text-sm font-medium text-[#120A2E] placeholder:text-[#5E6582] transition-colors ${
                          usernameState.status === 'available'
                            ? 'border-emerald-500/60 focus:border-emerald-400'
                            : usernameState.status === 'unavailable'
                              ? 'border-[#F43F5E]/70 focus:border-[#F43F5E]'
                              : 'border-[#DBD2FA] focus:border-[#F59E0B]'
                        }`}
                      />
                    </div>

                    {/* Suggestions rapides en 1 clic */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-[#5E6582] mr-1">Suggestions :</span>
                      {suggestions.map((sug) => (
                        <button
                          key={sug}
                          type="button"
                          onClick={() => setUsername(sug)}
                          className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                            username === sug
                              ? 'bg-[#F59E0B]/15 border-[#F59E0B]/60 text-[#FCD34D]'
                              : 'bg-[#F2EEFF] border-[#E6DFFF] text-[#4C22B8] hover:border-[#681BFF]/45'
                          }`}
                        >
                          @{sug}
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-[11px] text-[#5E6582]">
                      Le nom d&apos;utilisateur est ensuite verrouillé pendant 6 mois (modifiable tous les 180 jours).
                    </p>
                  </div>
                </div>
              </motion.section>
            )}

            {step === 2 && (
              <motion.section
                key="step-2"
                aria-label="Vos genres musicaux préférés"
                initial={{ opacity: 0, x: direction * 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -20 }}
                transition={STEP_TRANSITION}
                className="space-y-4"
              >
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div className="space-y-1">
                    <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#120A2E]">
                      Qu&apos;aimez-vous écouter ?
                    </h1>
                    <p className="text-sm text-[#3F445C]">
                      Sélectionnez au moins 2 univers pour personnaliser votre accueil et vos Drops.
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold px-3 py-1 rounded-full border ${
                      canAdvanceStep2
                        ? 'bg-[#E9FBF7] border-[#0D9488]/30 text-[#0F766E]'
                        : 'bg-[#F2EEFF] border-[#DBD2FA] text-[#5E6582]'
                    }`}
                  >
                    {selectedGenres.length} sélectionné{selectedGenres.length > 1 ? 's' : ''}
                    {!canAdvanceStep2 ? ' (min. 2)' : ''}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {GENRE_OPTIONS.map(({ id, label, subtitle, icon: Icon }) => {
                    const active = selectedGenres.includes(id);
                    return (
                      <motion.button
                        key={id}
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        transition={SPRING_SNAPPY}
                        onClick={() => toggleGenre(id)}
                        aria-pressed={active}
                        className={`min-h-[68px] p-3.5 rounded-2xl border text-left flex items-start justify-between gap-2.5 transition-colors ${
                          active
                            ? 'bg-[#F2EEFF] border-[#F59E0B] shadow-[0_0_0_1px_rgba(245,158,11,0.25)]'
                            : 'bg-[#F2EEFF] border-[#E6DFFF] hover:border-[#681BFF]/45'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                              active
                                ? 'bg-[#F59E0B]/20 text-[#FBBF24]'
                                : 'bg-[#F7F4FF] text-[#5E6582]'
                            }`}
                          >
                            <Icon className="w-4 h-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#3F445C] truncate">{label}</p>
                            <p className="text-[11px] text-[#3F445C] leading-snug mt-0.5">
                              {subtitle}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 border transition-colors ${
                            active
                              ? 'bg-[#F59E0B] border-[#F59E0B] text-[#080A0F]'
                              : 'border-[#CFC4F5] bg-transparent'
                          }`}
                        >
                          {active && <Check className="w-3 h-3 stroke-[3]" aria-hidden="true" />}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </motion.section>
            )}

            {step === 3 && (
              <motion.section
                key="step-3"
                aria-label="Artistes coups de cœur et signature audio"
                initial={{ opacity: 0, x: direction * 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -20 }}
                transition={STEP_TRANSITION}
                className="space-y-5"
              >
                <div className="space-y-1">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#120A2E]">
                    Calibrez votre studio
                  </h1>
                  <p className="text-sm text-[#3F445C]">
                    Suivez vos artistes favoris et réglez votre expérience audio (modifiable à tout moment).
                  </p>
                </div>

                {/* Artistes du catalogue réel DROP */}
                {catalogArtists.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#4C22B8] inline-flex items-center gap-1.5">
                        <Headphones className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                        Artistes sur DROP (optionnel)
                      </span>
                      {favoriteArtists.length > 0 && (
                        <span className="text-[11px] font-semibold text-[#FBBF24]">
                          {favoriteArtists.length} suivi{favoriteArtists.length > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                      {catalogArtists.map((art) => {
                        const selected = favoriteArtists.includes(art.name);
                        return (
                          <motion.button
                            key={art.name}
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            transition={SPRING_SNAPPY}
                            onClick={() => toggleArtist(art.name)}
                            aria-pressed={selected}
                            className={`p-2.5 rounded-2xl border flex flex-col items-center text-center gap-2 transition-colors ${
                              selected
                                ? 'bg-[#F2EEFF] border-[#F59E0B]'
                                : 'bg-[#F2EEFF] border-[#E6DFFF] hover:border-[#681BFF]/45'
                            }`}
                          >
                            <div className="relative">
                              {art.cover ? (
                                <img
                                  src={art.cover}
                                  alt={art.name}
                                  loading="lazy"
                                  className={`w-14 h-14 rounded-full object-cover transition ${
                                    selected ? 'ring-2 ring-[#F59E0B] ring-offset-2 ring-offset-[#171D2B]' : ''
                                  }`}
                                />
                              ) : (
                                <div className="w-14 h-14 rounded-full bg-[#EAE2FF] flex items-center justify-center text-xs font-bold text-[#120A2E]">
                                  {getInitials(art.name)}
                                </div>
                              )}
                              {selected && (
                                <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#F59E0B] text-[#080A0F] flex items-center justify-center shadow">
                                  <Check className="w-3 h-3 stroke-[3]" aria-hidden="true" />
                                </span>
                              )}
                            </div>
                            <div className="min-w-0 w-full">
                              <p className="text-xs font-bold text-[#3F445C] truncate">{art.name}</p>
                              <p className="text-[10px] text-[#5E6582] truncate">{art.category}</p>
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Signature Acoustique */}
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-[#4C22B8] inline-flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5 text-[#681BFF]" aria-hidden="true" />
                    Énergie acoustique préférée
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {ENERGY_OPTIONS.map((opt) => {
                      const active = acousticEnergy === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAcousticEnergy(opt.id)}
                          aria-pressed={active}
                          className={`min-h-[56px] p-3 rounded-xl border text-left transition-colors ${
                            active
                              ? 'bg-[#F1ECFF] border-[#681BFF] text-[#120A2E]'
                              : 'bg-[#F2EEFF] border-[#E6DFFF] text-[#5E6582] hover:text-[#120A2E]'
                          }`}
                        >
                          <p className="text-xs font-bold text-[#3F445C]">{opt.label}</p>
                          <p className="text-[11px] text-[#3F445C] mt-0.5">{opt.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Qualité Audio & Mode de découverte */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-[#4C22B8] inline-flex items-center gap-1.5">
                      <Gauge className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                      Qualité streaming par défaut
                    </span>
                    <div className="flex flex-col gap-1.5">
                      {QUALITY_OPTIONS.map((q) => {
                        const locked = q.requiresPremium && !isPremiumOrAdmin;
                        const active = preferredAudioQuality === q.id && !locked;
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => {
                              if (locked) {
                                setLocalError(
                                  'Les hautes qualités (FLAC Lossless et OPUS 192 kbps) sont réservées aux comptes DROP Premium.'
                                );
                                return;
                              }
                              setLocalError(null);
                              setPreferredAudioQuality(q.id);
                            }}
                            aria-pressed={active}
                            aria-disabled={locked}
                            className={`min-h-[44px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors ${
                              active
                                ? 'bg-[#F2EEFF] border-[#F59E0B] text-[#120A2E]'
                                : locked
                                  ? 'bg-[#F7F4FF] border-[#E6DFFF] text-[#5E6582] opacity-80'
                                  : 'bg-[#F2EEFF] border-[#E6DFFF] text-[#5E6582] hover:text-[#120A2E]'
                            }`}
                          >
                            <span className="text-xs font-semibold text-[#120A2E] inline-flex items-center gap-1.5">
                              {q.label}
                              {q.requiresPremium && (
                                <span
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                                    locked
                                      ? 'bg-[#FEF6E4] border border-[#F59E0B]/40 text-[#B45309]'
                                      : 'bg-[#FEF6E4] border border-[#F59E0B]/40 text-[#B45309]'
                                  }`}
                                >
                                  {locked && <Lock className="w-2.5 h-2.5" aria-hidden="true" />}
                                  Premium
                                </span>
                              )}
                            </span>
                            <span className="text-[11px] text-[#5E6582] shrink-0">{q.desc}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-[#4C22B8] inline-flex items-center gap-1.5">
                      <Compass className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
                      Boussole de découverte
                    </span>
                    <div className="flex flex-col gap-1.5">
                      {DISCOVERY_OPTIONS.map((d) => {
                        const active = discoveryMode === d.id;
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => setDiscoveryMode(d.id)}
                            aria-pressed={active}
                            className={`min-h-[44px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors ${
                              active
                                ? 'bg-[#F2EEFF] border-emerald-400/70 text-[#120A2E]'
                                : 'bg-[#F2EEFF] border-[#E6DFFF] text-[#5E6582] hover:text-[#120A2E]'
                            }`}
                          >
                            <span className="text-xs font-semibold text-[#120A2E]">{d.label}</span>
                            <span className="text-[11px] text-[#5E6582] text-right">{d.desc}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </motion.section>
            )}
          </AnimatePresence>
        </div>

        {/* Barre d'actions pied de carte */}
        <div className="px-5 sm:px-7 py-4 border-t border-[#E6DFFF] bg-[#F7F4FF] flex items-center justify-between gap-3 shrink-0">
          {step > 1 ? (
            <button
              type="button"
              onClick={goBack}
              disabled={isSubmitting}
              className="min-h-[46px] px-4 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#DBD2FA] text-sm font-semibold text-[#120A2E] inline-flex items-center gap-2 transition"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Retour</span>
            </button>
          ) : (
            <div className="text-xs text-[#5E6582] hidden sm:block">
              Moins de 20 secondes pour personnaliser DROP
            </div>
          )}

          {step < 3 ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              transition={SPRING_SNAPPY}
              onClick={goNext}
              disabled={step === 1 ? !canAdvanceStep1 : !canAdvanceStep2}
              className="ml-auto min-h-[46px] px-6 rounded-xl bg-[#681BFF] hover:bg-[#5510E0] disabled:opacity-45 disabled:cursor-not-allowed text-sm font-bold text-white inline-flex items-center gap-2 transition"
            >
              <span>Continuer</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </motion.button>
          ) : (
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              transition={SPRING_SNAPPY}
              onClick={() => void handleFinish()}
              disabled={isSubmitting}
              className="ml-auto min-h-[46px] px-6 rounded-xl bg-[#681BFF] hover:bg-[#5510E0] disabled:opacity-60 text-sm font-bold text-white inline-flex items-center gap-2 transition"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Enregistrement...</span>
                </>
              ) : (
                <span>Lancer mon expérience Drop</span>
              )}
            </motion.button>
          )}
        </div>
      </div>
    </main>
  );
};
