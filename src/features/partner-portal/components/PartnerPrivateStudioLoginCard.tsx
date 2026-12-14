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
import { DropOfficialLogo } from '../../../components/CoverArtwork';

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
  const cls = 'w-7 h-7 text-white stroke-[1.7]';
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
    <main className="font-sans relative min-h-[100dvh] w-full bg-[#F4F0FF] text-white flex items-center justify-center px-3.5 py-4 sm:py-6 overflow-y-auto">
      {/* Toile soyeuse violet électrique DROP */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_15%_15%,rgba(104,27,255,0.34)_0%,transparent_55%),radial-gradient(ellipse_at_88%_85%,rgba(139,61,255,0.30)_0%,transparent_55%)]"
      />

      {/* Ensemble compact proportionné (tient intégralement dans le viewport sans scroll) */}
      <div
        data-dark-surface="true"
        className="relative z-10 w-full max-w-[392px] pt-[58px] sm:pt-[68px]"
      >
        {/* MICRO STUDIO CONDENSATEUR PNG À FOND 100 % TRANSPARENT (ENTRE COQUE ARRIÈRE ET VAGUE AVANT) */}
        <img
          src="/studio-mic-gold.png"
          alt=""
          aria-hidden="true"
          width={300}
          height={578}
          loading="eager"
          decoding="async"
          fetchPriority="high"
          className="pointer-events-none select-none absolute top-[-4px] right-[10px] sm:right-[14px] w-[124px] sm:w-[138px] h-auto z-20"
        />

        {/* DOUBLE COQUE SCULPTÉE OR CHAMPAGNE */}
        <div className="relative w-full">
          {/* COUCHE 1 (z-10) : COQUE ARRIÈRE SCULPTÉE */}
          <svg
            aria-hidden="true"
            viewBox="0 0 400 540"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full z-10 overflow-visible"
          >
            <defs>
              <linearGradient id={`back-fill-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#261359" />
                <stop offset="40%" stopColor="#160B38" />
                <stop offset="100%" stopColor="#0E0724" />
              </linearGradient>
              <linearGradient id={`back-rim-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFE6A8" />
                <stop offset="28%" stopColor="#8B3DFF" />
                <stop offset="56%" stopColor="#681BFF" />
                <stop offset="82%" stopColor="#FFD36E" />
                <stop offset="100%" stopColor="#FFE6A8" />
              </linearGradient>
              <radialGradient id={`back-amber-edge-${uid}`} cx="0%" cy="22%" r="48%">
                <stop offset="0%" stopColor="#F5B93A" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#F5B93A" stopOpacity="0" />
              </radialGradient>
              <pattern
                id={`grille-dots-${uid}`}
                x="0"
                y="0"
                width="7"
                height="7"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="2" cy="2" r="0.95" fill="#FFFFFF" fillOpacity="0.06" />
              </pattern>
              <linearGradient id={`dots-mask-grad-${uid}`} x1="55%" y1="0%" x2="100%" y2="30%">
                <stop offset="0%" stopColor="black" />
                <stop offset="100%" stopColor="white" />
              </linearGradient>
              <mask id={`dots-mask-${uid}`}>
                <rect width="400" height="540" fill={`url(#dots-mask-grad-${uid})`} />
              </mask>
              <filter id={`gold-glow-${uid}`} x="-8%" y="-6%" width="116%" height="112%">
                <feDropShadow
                  dx="0"
                  dy="0"
                  stdDeviation="4"
                  floodColor="#EBB742"
                  floodOpacity="0.3"
                />
              </filter>
            </defs>

            <path
              d="M 40 5 C 145 5 245 18 332 52 C 376 70 396 86 396 118 L 396 502 C 396 522 380 536 358 536 L 42 536 C 20 536 4 522 4 502 L 4 42 C 4 20 18 5 40 5 Z"
              fill={`url(#back-fill-${uid})`}
              stroke={`url(#back-rim-${uid})`}
              strokeWidth="1.9"
              filter={`url(#gold-glow-${uid})`}
            />
            <path
              d="M 40 5 C 145 5 245 18 332 52 C 376 70 396 86 396 118 L 396 502 C 396 522 380 536 358 536 L 42 536 C 20 536 4 522 4 502 L 4 42 C 4 20 18 5 40 5 Z"
              fill={`url(#back-amber-edge-${uid})`}
            />
            <path
              d="M 40 5 C 145 5 245 18 332 52 C 376 70 396 86 396 118 L 396 502 C 396 522 380 536 358 536 L 42 536 C 20 536 4 522 4 502 L 4 42 C 4 20 18 5 40 5 Z"
              fill={`url(#grille-dots-${uid})`}
              mask={`url(#dots-mask-${uid})`}
            />
          </svg>

          {/* EN-TÊTE HAUT-GAUCHE AU PREMIER PLAN (z-40) : LOGO OFFICIEL DROP + « BUSINESS » TOUJOURS 100 % VISIBLES */}
          <header className="relative z-40 px-6 pt-5 pb-5 pr-[136px] sm:pr-[152px]">
            <div className="inline-flex flex-col items-center">
              <DropOfficialLogo className="h-[25px] sm:h-[28px] w-auto" />
              <div className="mt-2 flex items-center gap-2 w-full min-w-[148px]">
                <span
                  aria-hidden="true"
                  className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-[#E5B84B]/80 to-[#E5B84B]"
                />
                <span className="text-[9px] font-semibold tracking-[0.26em] text-[#ECE6D8] uppercase whitespace-nowrap">
                  BUSINESS
                </span>
                <span
                  aria-hidden="true"
                  className="h-[1px] flex-1 bg-gradient-to-l from-transparent via-[#E5B84B]/80 to-[#E5B84B]"
                />
              </div>
            </div>
          </header>

          {/* COUCHE 3 (z-30) : COQUE AVANT À VAGUE ASYMÉTRIQUE */}
          <section className="relative z-30 mx-[4px] mb-[4px]">
            <svg
              aria-hidden="true"
              viewBox="0 0 392 435"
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
                  <stop offset="0%" stopColor="#F5CA5C" stopOpacity="0.13" />
                  <stop offset="100%" stopColor="#F5CA5C" stopOpacity="0" />
                </radialGradient>
                <pattern
                  id={`front-dots-${uid}`}
                  x="0"
                  y="0"
                  width="6"
                  height="6"
                  patternUnits="userSpaceOnUse"
                >
                  <circle cx="2" cy="2" r="0.85" fill="#FFFFFF" fillOpacity="0.05" />
                </pattern>
                <linearGradient id={`front-dots-fade-${uid}`} x1="65%" y1="15%" x2="100%" y2="55%">
                  <stop offset="0%" stopColor="black" />
                  <stop offset="100%" stopColor="white" />
                </linearGradient>
                <mask id={`front-dots-mask-${uid}`}>
                  <rect width="392" height="435" fill={`url(#front-dots-fade-${uid})`} />
                </mask>
              </defs>

              <path
                d="M 34 3 C 160 3 274 13 356 42 C 380 51 389 64 389 88 L 389 401 C 389 419 374 432 356 432 L 36 432 C 18 432 3 419 3 401 L 3 38 C 3 18 16 3 34 3 Z"
                fill={`url(#front-fill-${uid})`}
                stroke={`url(#front-rim-${uid})`}
                strokeWidth="1.65"
              />
              <path
                d="M 34 3 C 160 3 274 13 356 42 C 380 51 389 64 389 88 L 389 401 C 389 419 374 432 356 432 L 36 432 C 18 432 3 419 3 401 L 3 38 C 3 18 16 3 34 3 Z"
                fill={`url(#front-top-sheen-${uid})`}
              />
              <path
                d="M 34 3 C 160 3 274 13 356 42 C 380 51 389 64 389 88 L 389 401 C 389 419 374 432 356 432 L 36 432 C 18 432 3 419 3 401 L 3 38 C 3 18 16 3 34 3 Z"
                fill={`url(#front-dots-${uid})`}
                mask={`url(#front-dots-mask-${uid})`}
              />
            </svg>

            {/* CONTENU DU FORMULAIRE */}
            <div className="relative z-10 px-5 sm:px-6 pt-5 sm:pt-6 pb-5 space-y-4">
              {infoLoading ? (
                <div className="py-10 flex flex-col items-center gap-2.5 text-center">
                  <Loader2 className="w-6 h-6 animate-spin text-[#F2C349]" aria-hidden="true" />
                  <p className="text-xs text-[#B6BCC9]">Vérification de votre accès Drop Business...</p>
                </div>
              ) : infoError || !portalInfo ? (
                <div
                  role="alert"
                  className="my-4 p-4 rounded-2xl bg-[#F1ECFF] border border-[#681BFF]/45 text-xs text-[#120A2E] text-center space-y-1.5"
                >
                  <p className="font-extrabold">Portail Drop Business introuvable</p>
                  <p className="text-[#3F445C]">{infoError}</p>
                </div>
              ) : (
                <>
                  <form onSubmit={onSubmitUnlock} className="space-y-4">
                    {/* RANGÉE IDENTITÉ : MÉDAILLON | FILET OR | BON RETOUR + NOM + BADGE MÉTIER */}
                    <div className="flex items-center gap-3.5">
                      <div className="relative shrink-0">
                        <div className="w-[62px] h-[62px] sm:w-[68px] sm:h-[68px] rounded-full bg-[#F7F4FF] border-[1.5px] border-[#E8BA4A] flex items-center justify-center overflow-hidden">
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
                          aria-label="Portail officiel vérifié Drop Business"
                          className="absolute -bottom-0.5 -right-0.5 w-[22px] h-[22px] rounded-full bg-gradient-to-br from-[#FFE48E] via-[#F4C244] to-[#D9981E] border-2 border-[#0B0C10] text-[#090A0F] flex items-center justify-center shadow"
                        >
                          <Check className="w-3 h-3 stroke-[3]" aria-hidden="true" />
                        </span>
                      </div>

                      <span
                        aria-hidden="true"
                        className="w-[1px] h-[62px] bg-gradient-to-b from-[#F5D276]/90 via-[#C8942E]/70 to-transparent shrink-0"
                      />

                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-[9.5px] font-semibold tracking-[0.14em] uppercase text-[#A8AEBC]">
                          BON RETOUR SUR DROP BUSINESS
                        </p>
                        <h1 className="text-[21px] sm:text-[24px] font-extrabold tracking-tight text-[#120A2E] leading-[1.08] truncate">
                          {portalInfo.entityName}
                        </h1>
                        <div className="pt-0.5">
                          <span className="inline-flex items-center px-3 py-0.5 rounded-full border border-[#E5B84B] bg-[#E5B84B]/[0.06] text-[9.5px] sm:text-[10px] font-bold tracking-[0.08em] uppercase text-[#F5D276]">
                            {entityTypeLabel}
                          </span>
                        </div>
                      </div>
                    </div>

                    <p className="text-[12px] sm:text-[12.5px] leading-[1.5] text-[#C0C6D4]">
                      Accédez à votre espace privé pour gérer vos projets, suivre vos statistiques et bien plus encore.
                    </p>

                    {loginError && (
                      <div
                        role="alert"
                        className="px-3.5 py-2.5 rounded-xl bg-[#F1ECFF] border border-[#681BFF]/50 text-[11.5px] text-[#BE1847] font-semibold"
                      >
                        {loginError}
                      </div>
                    )}

                    {/* CHAMP MOT DE PASSE EN PILULE */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="partner-pwd"
                          className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-[0.06em] uppercase text-[#120A2E]"
                        >
                          <Lock className="w-3.5 h-3.5 text-[#F4C348]" aria-hidden="true" />
                          <span>MOT DE PASSE</span>
                        </label>
                        <button
                          type="button"
                          onClick={onToggleForgot}
                          className="text-[11.5px] font-medium text-[#EAB94B] hover:text-[#FFE394] underline underline-offset-4 cursor-pointer transition"
                        >
                          {forgotOpen ? 'Fermer l’aide' : 'Mot de passe oublié ?'}
                        </button>
                      </div>

                      <div className="min-h-[46px] rounded-full bg-[#F2EEFF]/95 border border-white/35 focus-within:border-[#F2C75C] focus-within:ring-2 focus-within:ring-[#F2C75C]/25 flex items-center pl-3.5 pr-1 transition">
                        <Lock
                          className="w-4 h-4 text-[#5E6582] shrink-0"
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
                          className="flex-1 min-w-0 bg-transparent px-2.5 text-[13px] text-[#120A2E] placeholder:text-[#8E95A5] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={onToggleShowPassword}
                          aria-label={
                            showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
                          }
                          className="w-11 h-11 rounded-full text-[#CBD2DF] hover:text-[#120A2E] flex items-center justify-center cursor-pointer shrink-0 transition"
                        >
                          {showPassword ? (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* BOUTON OR MÉTALLISÉ EN PILULE */}
                    <div className="p-[2.5px] rounded-full bg-gradient-to-b from-[#FFE69A]/50 via-[#C88E24]/30 to-[#7A510E]/45 shadow-[0_8px_24px_rgba(232,174,48,0.22)]">
                      <button
                        type="submit"
                        disabled={loginLoading || !passwordInput}
                        className="w-full min-h-[46px] rounded-full bg-[linear-gradient(180deg,#FFF0B4_0%,#F6CA54_32%,#DCA028_82%,#B87C14_100%)] hover:brightness-105 active:scale-[0.99] disabled:opacity-55 text-[#0B0C10] text-[13.5px] sm:text-[14px] font-extrabold tracking-tight shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.78),inset_0_-2px_4px_rgba(116,71,8,0.45)] flex items-center justify-between px-4 sm:px-5 cursor-pointer transition"
                      >
                        <span className="w-4 shrink-0" aria-hidden="true" />
                        <span className="inline-flex items-center gap-2.5">
                          {loginLoading ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                              <span>Vérification...</span>
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="w-[18px] h-[18px] stroke-[2.2]" aria-hidden="true" />
                              <span
                                aria-hidden="true"
                                className="w-[1px] h-4 bg-white/35"
                              />
                              <span>Déverrouiller Drop Business</span>
                            </>
                          )}
                        </span>
                        <ChevronRight
                          className="w-4 h-4 stroke-[2.4] shrink-0"
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </form>

                  {/* PANNEAU INTÉGRÉ « MOT DE PASSE OUBLIÉ ? » */}
                  {forgotOpen && (
                    <form
                      onSubmit={onSubmitForgot}
                      className="p-3.5 rounded-2xl bg-[#F7F4FF] border border-[#E5B84B]/35 space-y-2.5"
                    >
                      <div className="space-y-0.5">
                        <h2 className="text-[11.5px] font-bold text-[#F5D276]">
                          Demander une réinitialisation de mot de passe
                        </h2>
                        <p className="text-[10.5px] text-[#A8AEBC]">
                          Votre demande est transmise aux administrateurs Drop Business pour générer un nouvel accès sécurisé.
                        </p>
                      </div>
                      <input
                        type="text"
                        required
                        value={forgotContact}
                        onChange={(e) => onChangeForgotContact(e.target.value)}
                        placeholder="Votre numéro WhatsApp ou e-mail officiel"
                        className="w-full min-h-[40px] px-3.5 rounded-full bg-[#F2EEFF] border border-[#CFC4F5] focus:border-[#E8BA4A] text-xs text-[#120A2E] placeholder:text-[#7D8597] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={forgotReason}
                        onChange={(e) => onChangeForgotReason(e.target.value)}
                        placeholder="Précision utile (optionnel : nom du responsable)"
                        className="w-full min-h-[40px] px-3.5 rounded-full bg-[#F2EEFF] border border-[#CFC4F5] focus:border-[#E8BA4A] text-xs text-[#120A2E] placeholder:text-[#7D8597] focus:outline-none"
                      />
                      {forgotResult && (
                        <div
                          role={forgotResult.kind === 'err' ? 'alert' : 'status'}
                          className={`p-2.5 rounded-xl text-[11px] font-semibold border ${
                            forgotResult.kind === 'ok'
                              ? 'bg-[#E9FBF7] border-[#0D9488]/30 text-[#0F766E]'
                              : 'bg-[#FFF0F4] border-[#FF4775]/40 text-[#BE1847]'
                          }`}
                        >
                          <p>{forgotResult.text}</p>
                          {forgotResult.requestId && (
                            <p className="mt-1 font-mono text-[10px] text-[#0F766E]">
                              Réf. demande : {forgotResult.requestId}
                            </p>
                          )}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={forgotSubmitting || !forgotContact.trim()}
                          className="flex-1 min-h-[40px] px-3.5 rounded-full bg-gradient-to-b from-[#FFE69A] to-[#D99B26] hover:brightness-105 disabled:opacity-50 text-[#090A0F] text-xs font-extrabold cursor-pointer transition"
                        >
                          {forgotSubmitting ? 'Envoi...' : 'Envoyer la demande'}
                        </button>
                        <a
                          href={`https://wa.me/24174747013?text=${encodeURIComponent(
                            `Bonjour Support Drop Business, j'ai oublié le mot de passe de mon portail privé /studio/${portalInfo.slug} (${portalInfo.entityName}).${
                              forgotResult?.requestId ? ` Réf: ${forgotResult.requestId}` : ''
                            }`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] px-3.5 rounded-full bg-[#E9FBF7] hover:bg-[#D2F7EE] border border-[#0D9488]/30 text-[#0F766E] text-xs font-bold inline-flex items-center justify-center transition"
                        >
                          WhatsApp Support
                        </a>
                      </div>
                    </form>
                  )}

                  {/* PIED DE CARTE : DROP BUSINESS + NOTICE */}
                  <footer className="pt-1 space-y-2 text-center">
                    <div className="flex items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-[#E5B84B]/55 to-[#E5B84B]/80"
                      />
                      <span className="text-[10px] font-bold tracking-[0.24em] uppercase">
                        <span className="text-[#120A2E]">DROP</span>{' '}
                        <span className="text-[#EAB94B]">BUSINESS</span>
                      </span>
                      <span
                        aria-hidden="true"
                        className="h-[1px] flex-1 bg-gradient-to-l from-transparent via-[#E5B84B]/55 to-[#E5B84B]/80"
                      />
                    </div>
                    <p className="text-[10.5px] text-[#A2A8B6] inline-flex items-center justify-center gap-1.5">
                      <Lock className="w-3 h-3 text-[#9EA4B2] shrink-0" aria-hidden="true" />
                      <span>Un espace privé, exclusivement réservé aux professionnels Drop Business.</span>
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
