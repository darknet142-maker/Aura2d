import React, { useId, useState } from 'react';
import { Eye, EyeOff, Loader2, Lock, Mail, Music, User } from 'lucide-react';
import { motion } from 'motion/react';
import { DropOfficialLogo } from '../../components/CoverArtwork';
import { SPRING_SNAPPY, SUBTLE_ENTRANCE_VARIANTS } from '../../shared/ui/springMotion';
import { useAuthStore } from '../auth/stores/useAuthStore';

export interface AuthPortalViewProps {
  authMode: 'LOGIN' | 'REGISTER';
  setAuthMode: React.Dispatch<React.SetStateAction<'LOGIN' | 'REGISTER'>>;
  authName: string;
  setAuthName: React.Dispatch<React.SetStateAction<string>>;
  authEmail: string;
  setAuthEmail: React.Dispatch<React.SetStateAction<string>>;
  setUserPlan: React.Dispatch<React.SetStateAction<'BASIC' | 'PRO'>>;
  onQuickEnter: (targetView: 'PLAYER' | 'ADMIN', role: 'USER' | 'ADMIN') => void;
}

export const AuthPortalView: React.FC<AuthPortalViewProps> = ({
  authMode,
  setAuthMode,
  authName,
  setAuthName,
  authEmail,
  setAuthEmail,
  setUserPlan,
  onQuickEnter,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const { login, register, isSubmitting, errorMessage, clearError } = useAuthStore();

  const nameId = useId();
  const emailId = useId();
  const passwordId = useId();

  const combinedError = localError || errorMessage;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLocalError(null);
    clearError();

    const cleanEmail = authEmail.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLocalError('Veuillez saisir une adresse e-mail valide.');
      return;
    }

    if (authMode === 'REGISTER') {
      if (authName.trim().length < 2) {
        setLocalError('Votre nom doit contenir au moins 2 caractères.');
        return;
      }
      if (password.length < 10 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
        setLocalError(
          'Mot de passe requis : 10 caractères minimum avec 1 majuscule, 1 minuscule et 1 chiffre.'
        );
        return;
      }
      const ok = await register(authName.trim(), cleanEmail, password);
      if (ok) {
        setUserPlan('BASIC');
        onQuickEnter('PLAYER', 'USER');
      }
      return;
    }

    if (!password) {
      setLocalError('Veuillez saisir votre mot de passe.');
      return;
    }

    const ok = await login(cleanEmail, password);
    if (ok) {
      const state = useAuthStore.getState();
      const isPro = state.effectivePlanId !== 'FREE';
      const isAdmin = state.user?.role === 'ADMIN';
      setUserPlan(isPro || isAdmin ? 'PRO' : 'BASIC');
      onQuickEnter(isAdmin ? 'ADMIN' : 'PLAYER', isAdmin ? 'ADMIN' : 'USER');
    }
  };

  return (
    <main className="relative z-10 flex-1 w-full flex items-center justify-center p-4 overflow-y-auto">
      <motion.div
        variants={SUBTLE_ENTRANCE_VARIANTS}
        initial="hidden"
        animate="visible"
        className="w-full max-w-md bg-[#0D1017] border border-white/[0.08] rounded-2xl p-6 flex flex-col gap-5 shadow-[0_18px_44px_-12px_rgba(6,8,14,0.9)]"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <DropOfficialLogo className="h-[22px] w-auto max-w-[125px] mb-2" />
            <h1 className="text-xl font-bold tracking-tight text-[#F5F2EB] truncate">
              {authMode === 'LOGIN' ? 'Connexion à DROP' : 'Créer un compte DROP'}
            </h1>
            <p className="text-xs text-[#A3A9BA] mt-0.5">
              Session chiffrée • Accès streaming haute fidélité
            </p>
          </div>
          <div
            role="tablist"
            aria-label="Mode d’authentification"
            className="flex bg-[#07090E] p-1 rounded-xl border border-white/[0.08] text-xs shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'LOGIN'}
              onClick={() => {
                setAuthMode('LOGIN');
                setLocalError(null);
                clearError();
              }}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg font-semibold transition ${
                authMode === 'LOGIN'
                  ? 'bg-[#DE1B34] text-[#F5F2EB]'
                  : 'text-[#A3A9BA] hover:text-[#F5F2EB]'
              }`}
            >
              Connexion
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'REGISTER'}
              onClick={() => {
                setAuthMode('REGISTER');
                setLocalError(null);
                clearError();
              }}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg font-semibold transition ${
                authMode === 'REGISTER'
                  ? 'bg-[#DE1B34] text-[#F5F2EB]'
                  : 'text-[#A3A9BA] hover:text-[#F5F2EB]'
              }`}
            >
              Inscription
            </button>
          </div>
        </div>

        {combinedError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-[#DE1B34]/15 border border-[#DE1B34]/45 text-xs text-[#F5F2EB] font-medium"
          >
            {combinedError}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          {authMode === 'REGISTER' && (
            <div>
              <label
                htmlFor={nameId}
                className="block text-xs font-semibold text-[#A3A9BA] mb-1.5"
              >
                Nom d’auditeur ou d’artiste
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-[#A3A9BA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id={nameId}
                  type="text"
                  autoComplete="name"
                  required
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  placeholder="Ex. Kévin Mba"
                  className="w-full min-h-[44px] bg-[#07090E] border border-white/[0.12] rounded-xl pl-9 pr-3 py-2 text-sm text-[#F5F2EB] placeholder:text-[#A3A9BA]/70 focus:border-[#DE1B34]"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor={emailId}
              className="block text-xs font-semibold text-[#A3A9BA] mb-1.5"
            >
              Adresse e-mail
            </label>
            <div className="relative">
              <Mail
                className="w-4 h-4 text-[#A3A9BA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id={emailId}
                type="email"
                autoComplete="email"
                required
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="nom@domaine.ga"
                className="w-full min-h-[44px] bg-[#07090E] border border-white/[0.12] rounded-xl pl-9 pr-3 py-2 text-sm text-[#F5F2EB] placeholder:text-[#A3A9BA]/70 focus:border-[#DE1B34]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={passwordId}
              className="block text-xs font-semibold text-[#A3A9BA] mb-1.5"
            >
              Mot de passe
            </label>
            <div className="relative">
              <Lock
                className="w-4 h-4 text-[#A3A9BA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id={passwordId}
                type={showPassword ? 'text' : 'password'}
                autoComplete={authMode === 'LOGIN' ? 'current-password' : 'new-password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={authMode === 'REGISTER' ? '10+ car., 1 Maj, 1 min, 1 chiffre' : '••••••••••'}
                className="w-full min-h-[44px] bg-[#07090E] border border-white/[0.12] rounded-xl pl-9 pr-11 py-2 text-sm text-[#F5F2EB] placeholder:text-[#A3A9BA]/70 focus:border-[#DE1B34]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-[#A3A9BA] hover:text-[#F5F2EB] rounded-lg"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <motion.button
            type="submit"
            disabled={isSubmitting}
            whileTap={{ scale: 0.98 }}
            transition={SPRING_SNAPPY}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] disabled:opacity-60 text-[#F5F2EB] text-sm font-bold flex items-center justify-center gap-2 transition"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Vérification en cours...</span>
              </>
            ) : (
              <span>{authMode === 'LOGIN' ? 'Se connecter' : 'Créer mon compte gratuit'}</span>
            )}
          </motion.button>
        </form>

        <div className="pt-3 border-t border-white/[0.08] flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              setUserPlan('BASIC');
              onQuickEnter('PLAYER', 'USER');
            }}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#07090E] hover:bg-[#131824] border border-white/[0.12] text-xs font-semibold text-[#F5F2EB] flex items-center justify-center gap-2 transition"
          >
            <Music className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <span>Continuer en découverte (Accès Gratuit limité)</span>
          </button>
        </div>
      </motion.div>
    </main>
  );
};
