import React, { useId } from 'react';
import {
  Building2,
  Camera,
  Check,
  ChevronRight,
  Clapperboard,
  Disc3,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Megaphone,
  Mic2,
  Music,
  Palette,
  Radio,
  ShieldCheck,
  Sliders,
} from 'lucide-react';

export interface PartnerPrivateStudioLoginCardProps {
  slug: string;
  infoLoading: boolean;
  infoError: string | null;
  portalInfo: {
    slug: string;
    entityName: string;
    entityType: string;
    logoUrl?: string | null;
    isActive: boolean;
  } | null;
  entityTypeLabel: string;
  passwordInput: string;
  onChangePassword: (value: string) => void;
  showPassword: boolean;
  onToggleShowPassword: () => void;
  loginLoading: boolean;
  loginError: string | null;
  onSubmitUnlock: (e: React.FormEvent) => void;
  forgotOpen: boolean;
  onToggleForgot: () => void;
  forgotContact: string;
  onChangeForgotContact: (value: string) => void;
  forgotReason: string;
  onChangeForgotReason: (value: string) => void;
  forgotSubmitting: boolean;
  forgotResult: { kind: 'ok' | 'err'; text: string; requestId?: string } | null;
  onSubmitForgot: (e: React.FormEvent) => void;
}

function renderProfessionIcon(entityType: string): React.ReactNode {
  const cls = 'w-9 h-9 text-white stroke-[1.7]';
  switch (entityType) {
    case 'DIRECTOR':
      return <Clapperboard className={cls} aria-hidden="true" />;
    case 'SOUND_ENGINEER':
      return <Sliders className={cls} aria-hidden="true" />;
    case 'RECORDING_STUDIO':
      return <Radio className={cls} aria-hidden="true" />;
    case 'BEATMAKER':
      return <Disc3 className={cls} aria-hidden="true" />;
    case 'COLORIST':
      return <Palette className={cls} aria-hidden="true" />;
    case 'CAMERAMAN':
    case 'PHOTOGRAPHER':
      return <Camera className={cls} aria-hidden="true" />;
    case 'PROMOTER':
      return <Megaphone className={cls} aria-hidden="true" />;
    case 'CHOREOGRAPHER':
      return <Music className={cls} aria-hidden="true" />;
    case 'LABEL':
    case 'RECORD_HOUSE':
      return <Building2 className={cls} aria-hidden="true" />;
    case 'ARTIST':
    default:
      return <Mic2 className={cls} aria-hidden="true" />;
  }
}

/**
 * Logo DROP Private Studio fidèle à la maquette luxe or/obsidienne :
 * D triangulaire arrondi à barre verticale dorée + ROP géométrique blanc.
 */
const DropPrivateStudioWordmark: React.FC<{ uid: string }> = ({ uid }) => (
  <svg
    viewBox="0 0 218 46"
    className="h-[34px] sm:h-[40px] w-auto block select-none"
    role="img"
    aria-label="DROP Private Studio"
  >
    <defs>
      <linearGradient id={`drop-d-gold-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#FFE17D" />
        <stop offset="52%" stopColor="#F2B934" />
        <stop offset="100%" stopColor="#D38E16" />
      </linearGradient>
    </defs>
    {/* Barre verticale dorée à gauche du D */}
    <path d="M2 5.5 L15 11.2 L15 34.8 L2 40.5 Z" fill={`url(#drop-d-gold-${uid})`} />
    {/* Corps blanc arrondi du D (forme Play / Drop) */}
    <path
      d="M11 3.5 C24 3.5 52 13.5 52 23 C52 32.5 24 42.5 11 42.5 L18 35.5 C26.5 34 38.5 27.6 38.5 23 C38.5 18.4 26.5 12 18 10.5 Z"
      fill="#FFFFFF"
    />
    {/* R */}
    <path
      d="M62 8 H90 C99.5 8 104 12.6 104 19.3 C104 24.4 100.8 28.2 95.4 29.6 L105.5 39 H92.5 L83.8 30.2 H73 V39 H62 V8 Z M73 16.5 V22.4 H87.5 C90.8 22.4 92.6 21.1 92.6 19.4 C92.6 17.7 90.8 16.5 87.5 16.5 H73 Z"
      fill="#FFFFFF"
    />
    {/* O */}
    <path
      d="M135 7.5 C151.8 7.5 162.5 13.6 162.5 23.5 C162.5 33.4 151.8 39.5 135 39.5 C118.2 39.5 107.5 33.4 107.5 23.5 C107.5 13.6 118.2 7.5 135 7.5 Z M135 16.3 C124.8 16.3 119.2 19 119.2 23.5 C119.2 28 124.8 30.7 135 30.7 C145.2 30.7 150.8 28 150.8 23.5 C150.8 19 145.2 16.3 135 16.3 Z"
      fill="#FFFFFF"
    />
    {/* P */}
    <path
      d="M170 8 H198.5 C208 8 213.5 12.8 213.5 20.1 C213.5 27.4 208 32.1 198.5 32.1 H181 V39 H170 V8 Z M181 16.5 V23.8 H196.4 C199.9 23.8 201.9 22.4 201.9 20.1 C201.9 17.8 199.9 16.5 196.4 16.5 H181 Z"
      fill="#FFFFFF"
    />
  </svg>
);

export const PartnerPrivateStudioLoginCard: React.FC<PartnerPrivateStudioLoginCardProps> = ({
  infoLoading,
  infoError,
  portalInfo,
  entityTypeLabel,
  passwordInput,
  onChangePassword,
  showPassword,
  onToggleShowPassword,
  loginLoading,
  loginError,
  onSubmitUnlock,
  forgotOpen,
  onToggleForgot,
  forgotContact,
  onChangeForgotContact,
  forgotReason,
  onChangeForgotReason,
  forgotSubmitting,
  forgotResult,
  onSubmitForgot,
}) => {
  const uid = useId().replace(/:/g, '');

  return (
    <main className="relative min-h-[100dvh] w-full bg-[#000000] text-[#F5F2EB] flex items-center justify-center px-3.5 py-6 sm:p-8 overflow-y-auto">
      {/* Lueur studio obsidienne très subtile centrée sous la carte */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_50%_46%,rgba(232,176,52,0.08)_0%,rgba(0,0,0,0)_64%)]"
      />

      {/* Ensemble complet : Micro 3D en relief + Double coque sculptée or champagne */}
      <div className="relative z-10 w-full max-w-[492px] pt-[84px] sm:pt-[112px]">
        {/* COUCHE 2 (ENTRE COQUE ARRIÈRE ET VAGUE AVANT) : MICRO STUDIO CONDENSATEUR NOIR & OR */}
        <img
          src="/studio-mic-gold.webp"
          alt=""
          aria-hidden="true"
          width={540}
          height={856}
          loading="eager"
          decoding="async"
          fetchPriority="high"
          className="pointer-events-none select-none absolute top-[-10px] sm:top-[-14px] right-[4px] sm:right-[6px] w-[166px] sm:w-[208px] h-auto z-20 mix-blend-screen drop-shadow-[0_0_24px_rgba(240,185,56,0.22)]"
        />

        {/* CONTENEUR DE LA DOUBLE COQUE SCULPTÉE */}
        <div className="relative w-full">
          {/* COUCHE 1 (z-10) : COQUE ARRIÈRE SCULPTÉE (EN-TÊTE DROP PRIVATE STUDIO + CADRE OR EXTÉRIEUR) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 480 680"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full z-10 overflow-visible"
          >
            <defs>
              <linearGradient id={`back-fill-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#161519" />
                <stop offset="32%" stopColor="#0C0D12" />
                <stop offset="100%" stopColor="#07080B" />
              </linearGradient>
              <linearGradient id={`back-rim-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFF5C2" />
                <stop offset="22%" stopColor="#EBB948" />
                <stop offset="48%" stopColor="#8A5E14" />
                <stop offset="76%" stopColor="#E6B240" />
                <stop offset="100%" stopColor="#FFF0B2" />
              </linearGradient>
              <radialGradient id={`back-amber-edge-${uid}`} cx="0%" cy="22%" r="48%">
                <stop offset="0%" stopColor="#F5B93A" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#F5B93A" stopOpacity="0" />
              </radialGradient>
              <pattern
                id={`grille-dots-${uid}`}
                x="0"
                y="0"
                width="8"
                height="8"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="2" cy="2" r="1.05" fill="#FFFFFF" fillOpacity="0.065" />
              </pattern>
              <linearGradient id={`dots-mask-grad-${uid}`} x1="55%" y1="0%" x2="100%" y2="30%">
                <stop offset="0%" stopColor="black" />
                <stop offset="100%" stopColor="white" />
              </linearGradient>
              <mask id={`dots-mask-${uid}`}>
                <rect width="480" height="680" fill={`url(#dots-mask-grad-${uid})`} />
              </mask>
              <filter id={`gold-glow-${uid}`} x="-8%" y="-6%" width="116%" height="112%">
                <feDropShadow
                  dx="0"
                  dy="0"
                  stdDeviation="5"
                  floodColor="#EBB742"
                  floodOpacity="0.34"
                />
              </filter>
            </defs>

            {/* Silhouette sculptée de la coque arrière : courbe douce plongeant sous le micro à droite */}
            <path
              d="M 48 6 C 170 6 290 22 396 64 C 450 86 476 106 476 146 L 476 632 C 476 658 456 676 430 676 L 50 676 C 24 676 4 658 4 632 L 4 50 C 4 24 22 6 48 6 Z"
              fill={`url(#back-fill-${uid})`}
              stroke={`url(#back-rim-${uid})`}
              strokeWidth="2.2"
              filter={`url(#gold-glow-${uid})`}
            />
            <path
              d="M 48 6 C 170 6 290 22 396 64 C 450 86 476 106 476 146 L 476 632 C 476 658 456 676 430 676 L 50 676 C 24 676 4 658 4 632 L 4 50 C 4 24 22 6 48 6 Z"
              fill={`url(#back-amber-edge-${uid})`}
            />
            <path
              d="M 48 6 C 170 6 290 22 396 64 C 450 86 476 106 476 146 L 476 632 C 476 658 456 676 430 676 L 50 676 C 24 676 4 658 4 632 L 4 50 C 4 24 22 6 48 6 Z"
              fill={`url(#grille-dots-${uid})`}
              mask={`url(#dots-mask-${uid})`}
            />
          </svg>

          {/* EN-TÊTE HAUT-GAUCHE (DANS LA COQUE ARRIÈRE, À GAUCHE DU MICRO) */}
          <header className="relative z-10 px-6 sm:px-9 pt-6 sm:pt-7 pb-5 sm:pb-6 pr-[140px] sm:pr-[185px]">
            <div className="inline-flex flex-col items-center">
              <DropPrivateStudioWordmark uid={uid} />
              <div className="mt-2.5 flex items-center gap-2.5 w-full">
                <span
                  aria-hidden="true"
                  className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-[#E5B84B]/80 to-[#E5B84B]"
                />
                <span className="text-[9.5px] sm:text-[10.5px] font-semibold tracking-[0.28em] text-[#ECE6D8] uppercase whitespace-nowrap">
                  PRIVATE STUDIO
                </span>
                <span
                  aria-hidden="true"
                  className="h-[1px] flex-1 bg-gradient-to-l from-transparent via-[#E5B84B]/80 to-[#E5B84B]"
                />
              </div>
            </div>
          </header>

          {/* COUCHE 3 (z-30) : COQUE AVANT À VAGUE ASYMÉTRIQUE (PASSANT DEVANT LA BASE DU MICRO) */}
          <section className="relative z-30 mx-[5px] mb-[5px]">
            <svg
              aria-hidden="true"
              viewBox="0 0 470 540"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
            >
              <defs>
                <linearGradient id={`front-fill-${uid}`} x1="12%" y1="0%" x2="88%" y2="100%">
                  <stop offset="0%" stopColor="#14151C" />
                  <stop offset="45%" stopColor="#0C0D12" />
                  <stop offset="100%" stopColor="#08090D" />
                </linearGradient>
                <linearGradient id={`front-rim-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FFF7CC" />
                  <stop offset="28%" stopColor="#EBB946" />
                  <stop offset="56%" stopColor="#9A6D1B" />
                  <stop offset="82%" stopColor="#E6B444" />
                  <stop offset="100%" stopColor="#FFF0B2" />
                </linearGradient>
                <radialGradient id={`front-top-sheen-${uid}`} cx="18%" cy="6%" r="52%">
                  <stop offset="0%" stopColor="#F5CA5C" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#F5CA5C" stopOpacity="0" />
                </radialGradient>
                <pattern
                  id={`front-dots-${uid}`}
                  x="0"
                  y="0"
                  width="7"
                  height="7"
                  patternUnits="userSpaceOnUse"
                >
                  <circle cx="2" cy="2" r="0.95" fill="#FFFFFF" fillOpacity="0.055" />
                </pattern>
                <linearGradient id={`front-dots-fade-${uid}`} x1="65%" y1="15%" x2="100%" y2="55%">
                  <stop offset="0%" stopColor="black" />
                  <stop offset="100%" stopColor="white" />
                </linearGradient>
                <mask id={`front-dots-mask-${uid}`}>
                  <rect width="470" height="540" fill={`url(#front-dots-fade-${uid})`} />
                </mask>
              </defs>

              {/* Vague fluide caractéristique : haute à gauche (y=4), plongeant avec grâce à droite (y=72) */}
              <path
                d="M 42 4 C 190 4 328 16 426 52 C 455 63 466 78 466 108 L 466 498 C 466 520 448 536 426 536 L 44 536 C 22 536 4 520 4 498 L 4 46 C 4 22 20 4 42 4 Z"
                fill={`url(#front-fill-${uid})`}
                stroke={`url(#front-rim-${uid})`}
                strokeWidth="1.9"
              />
              <path
                d="M 42 4 C 190 4 328 16 426 52 C 455 63 466 78 466 108 L 466 498 C 466 520 448 536 426 536 L 44 536 C 22 536 4 520 4 498 L 4 46 C 4 22 20 4 42 4 Z"
                fill={`url(#front-top-sheen-${uid})`}
              />
              <path
                d="M 42 4 C 190 4 328 16 426 52 C 455 63 466 78 466 108 L 466 498 C 466 520 448 536 426 536 L 44 536 C 22 536 4 520 4 498 L 4 46 C 4 22 20 4 42 4 Z"
                fill={`url(#front-dots-${uid})`}
                mask={`url(#front-dots-mask-${uid})`}
              />
            </svg>

            {/* CONTENU RÉEL DU FORMULAIRE D'ACCÈS */}
            <div className="relative z-10 px-5 sm:px-8 pt-7 sm:pt-8 pb-6 sm:pb-7 space-y-5">
              {infoLoading ? (
                <div className="py-12 flex flex-col items-center gap-3 text-center">
                  <Loader2 className="w-7 h-7 animate-spin text-[#F2C349]" aria-hidden="true" />
                  <p className="text-xs text-[#B6BCC9]">Vérification du portail Studio...</p>
                </div>
              ) : infoError || !portalInfo ? (
                <div
                  role="alert"
                  className="my-6 p-5 rounded-2xl bg-[#DE1B34]/15 border border-[#DE1B34]/45 text-sm text-white text-center space-y-2"
                >
                  <p className="font-extrabold">Portail introuvable</p>
                  <p className="text-xs text-[#CBD5E1]">{infoError}</p>
                </div>
              ) : (
                <>
                  <form onSubmit={onSubmitUnlock} className="space-y-5">
                    {/* RANGÉE IDENTITÉ : MÉDAILLON CIRCULAIRE OR | FILET OR | BON RETOUR + NOM + BADGE MÉTIER */}
                    <div className="flex items-center gap-4 sm:gap-5 pr-2">
                      {/* Médaillon circulaire à bordure or champagne + pastille de validation dorée */}
                      <div className="relative shrink-0">
                        <div className="w-[74px] h-[74px] sm:w-[86px] sm:h-[86px] rounded-full bg-[#090A0F] border-[1.75px] border-[#E8BA4A] shadow-[0_0_24px_rgba(232,186,74,0.2)] flex items-center justify-center overflow-hidden">
                          {portalInfo.logoUrl ? (
                            <img
                              src={portalInfo.logoUrl}
                              alt={`Logo ${portalInfo.entityName}`}
                              width={512}
                              height={512}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            renderProfessionIcon(portalInfo.entityType)
                          )}
                        </div>
                        <span
                          aria-label="Portail officiel vérifié DROP"
                          className="absolute -bottom-0.5 -right-0.5 w-[26px] h-[26px] sm:w-[28px] sm:h-[28px] rounded-full bg-gradient-to-br from-[#FFE48E] via-[#F4C244] to-[#D9981E] border-2 border-[#0B0C10] text-[#090A0F] flex items-center justify-center shadow-md"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
                        </span>
                      </div>

                      {/* Filet vertical champagne-or */}
                      <span
                        aria-hidden="true"
                        className="w-[1px] h-[74px] sm:h-[84px] bg-gradient-to-b from-[#F5D276]/90 via-[#C8942E]/75 to-transparent shrink-0"
                      />

                      {/* Bloc texte identité */}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="text-[10.5px] sm:text-[11px] font-semibold tracking-[0.14em] uppercase text-[#A8AEBC]">
                          BON RETOUR SUR DROP
                        </p>
                        <h1 className="text-[24px] sm:text-[31px] font-black tracking-tight text-white leading-[1.06] truncate">
                          {portalInfo.entityName}
                        </h1>
                        <div className="pt-0.5">
                          <span className="inline-flex items-center px-3.5 py-1 rounded-full border border-[#E5B84B] bg-[#E5B84B]/[0.06] text-[10px] sm:text-[11px] font-extrabold tracking-[0.09em] uppercase text-[#F5D276]">
                            {entityTypeLabel}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* TEXTE D'ACCUEIL */}
                    <p className="text-[13px] sm:text-[14px] leading-[1.55] text-[#C0C6D4]">
                      Accédez à votre espace privé pour gérer vos projets, suivre vos statistiques et bien plus encore.
                    </p>

                    {loginError && (
                      <div
                        role="alert"
                        className="px-4 py-3 rounded-2xl bg-[#DE1B34]/15 border border-[#DE1B34]/50 text-xs text-rose-200 font-semibold"
                      >
                        {loginError}
                      </div>
                    )}

                    {/* CHAMP MOT DE PASSE EN PILULE */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="partner-pwd"
                          className="inline-flex items-center gap-2 text-[11.5px] sm:text-[12px] font-extrabold tracking-[0.07em] uppercase text-white"
                        >
                          <Lock className="w-4 h-4 text-[#F4C348]" aria-hidden="true" />
                          <span>MOT DE PASSE</span>
                        </label>
                        <button
                          type="button"
                          onClick={onToggleForgot}
                          className="text-[12px] sm:text-[12.5px] font-medium text-[#EAB94B] hover:text-[#FFE394] underline underline-offset-4 cursor-pointer transition"
                        >
                          {forgotOpen ? 'Fermer l’aide' : 'Mot de passe oublié ?'}
                        </button>
                      </div>

                      <div className="min-h-[54px] rounded-full bg-[#0F1117]/95 border border-white/35 focus-within:border-[#F2C75C] focus-within:ring-2 focus-within:ring-[#F2C75C]/25 flex items-center pl-4 pr-1.5 transition">
                        <Lock
                          className="w-[18px] h-[18px] text-[#C5CBD8] shrink-0"
                          aria-hidden="true"
                        />
                        <input
                          id="partner-pwd"
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={passwordInput}
                          onChange={(e) => onChangePassword(e.target.value)}
                          placeholder="Entrez votre mot de passe"
                          className="flex-1 min-w-0 bg-transparent px-3 text-[14px] text-white placeholder:text-[#8E95A5] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={onToggleShowPassword}
                          aria-label={
                            showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
                          }
                          className="w-11 h-11 rounded-full text-[#CBD2DF] hover:text-white flex items-center justify-center cursor-pointer shrink-0 transition"
                        >
                          {showPassword ? (
                            <Eye className="w-[19px] h-[19px]" aria-hidden="true" />
                          ) : (
                            <EyeOff className="w-[19px] h-[19px]" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* BOUTON OR MÉTALLISÉ EN PILULE « DÉVERROUILLER MON STUDIO » */}
                    <div className="p-[3px] rounded-full bg-gradient-to-b from-[#FFE69A]/50 via-[#C88E24]/30 to-[#7A510E]/45 shadow-[0_10px_30px_rgba(232,174,48,0.26)]">
                      <button
                        type="submit"
                        disabled={loginLoading || !passwordInput}
                        className="w-full min-h-[54px] rounded-full bg-[linear-gradient(180deg,#FFF0B4_0%,#F6CA54_32%,#DCA028_82%,#B87C14_100%)] hover:brightness-105 active:scale-[0.99] disabled:opacity-55 text-[#0B0C10] text-[15px] sm:text-[16px] font-extrabold tracking-tight shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.78),inset_0_-2px_4px_rgba(116,71,8,0.45)] flex items-center justify-between px-5 sm:px-6 cursor-pointer transition"
                      >
                        <span className="w-5 shrink-0" aria-hidden="true" />
                        <span className="inline-flex items-center gap-3">
                          {loginLoading ? (
                            <>
                              <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                              <span>Vérification...</span>
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="w-5 h-5 stroke-[2.2]" aria-hidden="true" />
                              <span
                                aria-hidden="true"
                                className="w-[1px] h-5 bg-[#0B0C10]/35"
                              />
                              <span>Déverrouiller mon Studio</span>
                            </>
                          )}
                        </span>
                        <ChevronRight
                          className="w-5 h-5 stroke-[2.4] shrink-0"
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </form>

                  {/* PANNEAU INTÉGRÉ « MOT DE PASSE OUBLIÉ ? » — MÊME DA OBSIDIENNE & OR */}
                  {forgotOpen && (
                    <form
                      onSubmit={onSubmitForgot}
                      className="p-4 rounded-2xl bg-[#07080C] border border-[#E5B84B]/35 space-y-3"
                    >
                      <div className="space-y-0.5">
                        <h2 className="text-xs font-extrabold text-[#F5D276]">
                          Demander une réinitialisation de mot de passe
                        </h2>
                        <p className="text-[11px] text-[#A8AEBC]">
                          Votre demande est transmise directement aux administrateurs DROP afin de vous générer un nouvel accès sécurisé.
                        </p>
                      </div>
                      <input
                        type="text"
                        required
                        value={forgotContact}
                        onChange={(e) => onChangeForgotContact(e.target.value)}
                        placeholder="Votre numéro WhatsApp ou e-mail officiel"
                        className="w-full min-h-[44px] px-4 rounded-full bg-[#0F1117] border border-white/20 focus:border-[#E8BA4A] text-xs text-white placeholder:text-[#7D8597] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={forgotReason}
                        onChange={(e) => onChangeForgotReason(e.target.value)}
                        placeholder="Précision utile (optionnel : nom du responsable)"
                        className="w-full min-h-[44px] px-4 rounded-full bg-[#0F1117] border border-white/20 focus:border-[#E8BA4A] text-xs text-white placeholder:text-[#7D8597] focus:outline-none"
                      />
                      {forgotResult && (
                        <div
                          role={forgotResult.kind === 'err' ? 'alert' : 'status'}
                          className={`p-3 rounded-xl text-[11px] font-semibold border ${
                            forgotResult.kind === 'ok'
                              ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                              : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                          }`}
                        >
                          <p>{forgotResult.text}</p>
                          {forgotResult.requestId && (
                            <p className="mt-1 font-mono text-[10px] text-emerald-300">
                              Réf. demande : {forgotResult.requestId}
                            </p>
                          )}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={forgotSubmitting || !forgotContact.trim()}
                          className="flex-1 min-h-[44px] px-4 rounded-full bg-gradient-to-b from-[#FFE69A] to-[#D99B26] hover:brightness-105 disabled:opacity-50 text-[#090A0F] text-xs font-extrabold cursor-pointer transition"
                        >
                          {forgotSubmitting ? 'Envoi...' : 'Envoyer la demande'}
                        </button>
                        <a
                          href={`https://wa.me/24174747013?text=${encodeURIComponent(
                            `Bonjour Support DROP, j'ai oublié le mot de passe de mon portail privé /studio/${portalInfo.slug} (${portalInfo.entityName}).${
                              forgotResult?.requestId ? ` Réf: ${forgotResult.requestId}` : ''
                            }`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[44px] px-4 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-xs font-bold inline-flex items-center justify-center transition"
                        >
                          WhatsApp Support
                        </a>
                      </div>
                    </form>
                  )}

                  {/* PIED DE CARTE : FILET OR — DROP STUDIO — FILET OR + NOTICE CONFIDENTIELLE */}
                  <footer className="pt-2 space-y-2.5 text-center">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-[#E5B84B]/55 to-[#E5B84B]/80"
                      />
                      <span className="text-[11px] sm:text-[11.5px] font-bold tracking-[0.26em] uppercase">
                        <span className="text-white">DROP</span>{' '}
                        <span className="text-[#EAB94B]">STUDIO</span>
                      </span>
                      <span
                        aria-hidden="true"
                        className="h-[1px] flex-1 bg-gradient-to-l from-transparent via-[#E5B84B]/55 to-[#E5B84B]/80"
                      />
                    </div>
                    <p className="text-[11px] sm:text-[11.5px] text-[#A2A8B6] inline-flex items-center justify-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-[#9EA4B2] shrink-0" aria-hidden="true" />
                      <span>Un espace privé, exclusivement réservé aux professionnels DROP.</span>
                    </p>
                  </footer>
                </>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
};
