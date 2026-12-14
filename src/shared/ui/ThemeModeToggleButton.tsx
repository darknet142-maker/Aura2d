import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { motion } from 'motion/react';
import { useThemeStore } from '../stores/useThemeStore';
import { SPRING_SNAPPY } from './springMotion';

export interface ThemeModeToggleButtonProps {
  /** 'icon' = bouton circulaire compact (barres d'en-tête), 'pill' = bouton libellé (paramètres / profil). */
  variant?: 'icon' | 'pill';
  className?: string;
}

export const ThemeModeToggleButton: React.FC<ThemeModeToggleButtonProps> = ({
  variant = 'icon',
  className = '',
}) => {
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const isDark = theme === 'dark';

  if (variant === 'pill') {
    return (
      <motion.button
        type="button"
        data-testid="theme-mode-toggle-pill"
        whileHover={{ y: -1 }}
        whileTap={{ scale: 0.96 }}
        transition={SPRING_SNAPPY}
        onClick={toggleTheme}
        aria-pressed={isDark}
        aria-label={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
        title={isDark ? 'Activer le mode clair' : 'Activer le mode sombre'}
        className={`min-h-[42px] px-3.5 py-2 rounded-full border text-xs font-extrabold inline-flex items-center gap-2 transition cursor-pointer ${
          isDark
            ? 'bg-[#23194B] hover:bg-[#2F2164] border-[#4A3890] text-[#FFE09E]'
            : 'bg-[#F2EEFF] hover:bg-[#EAE2FF] border-[#DBD2FA] text-[#4C22B8]'
        } ${className}`}
      >
        {isDark ? (
          <>
            <Sun className="w-4 h-4 text-[#FFD36E] shrink-0" aria-hidden="true" />
            <span>Mode clair</span>
          </>
        ) : (
          <>
            <Moon className="w-4 h-4 text-[#681BFF] shrink-0" aria-hidden="true" />
            <span>Mode sombre</span>
          </>
        )}
      </motion.button>
    );
  }

  return (
    <motion.button
      type="button"
      data-testid="theme-mode-toggle-btn"
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.92 }}
      transition={SPRING_SNAPPY}
      onClick={toggleTheme}
      aria-pressed={isDark}
      aria-label={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
      title={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
      className={`min-w-[42px] min-h-[42px] w-10 h-10 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center shrink-0 transition shadow-sm cursor-pointer ${
        isDark
          ? 'bg-[#23194B] hover:bg-[#312369] border-[#4B3994] text-[#FFD36E]'
          : 'bg-white/95 hover:bg-[#F2EEFF] border-[#DBD2FA] text-[#681BFF]'
      } ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
      ) : (
        <Moon className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
      )}
    </motion.button>
  );
};
