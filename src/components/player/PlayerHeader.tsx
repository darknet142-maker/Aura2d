import React from 'react';
import { Bell, Compass, Crown, Ellipsis, ListMusic } from 'lucide-react';
import { motion } from 'motion/react';
import { DropOfficialLogo } from '../CoverArtwork';
import { SPRING_SNAPPY } from '../../shared/ui/springMotion';
import { ThemeModeToggleButton } from '../../shared/ui/ThemeModeToggleButton';

export interface PlayerHeaderProps {
  onOpenCentral: () => void;
  onOpenQueue: () => void;
  onOpenOptions: () => void;
  onOpenNotifications?: () => void;
  onOpenSubscriptionCheckout?: () => void;
  unreadNotificationsCount?: number;
  availableMissionsCount?: number;
  albumIdx?: number;
  albumsTotal?: number;
  trackIdx?: number;
  tracksTotal?: number;
  lufsLevel?: number;
}

export const PlayerHeader: React.FC<PlayerHeaderProps> = React.memo(({
  onOpenCentral,
  onOpenQueue,
  onOpenOptions,
  onOpenNotifications,
  onOpenSubscriptionCheckout,
  unreadNotificationsCount = 0,
  availableMissionsCount = 0,
}) => {
  return (
    <header className="relative z-30 w-full px-3.5 sm:px-5 pt-[max(0.5rem,env(safe-area-inset-top))] pb-1 shrink-0 flex flex-col gap-1.5">
      <div className="relative w-full grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
        {/* 1. Bloc gauche : Accès Central + File d'attente dédiée */}
        <div className="flex items-center justify-start gap-1.5 min-w-0">
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.94 }}
            transition={SPRING_SNAPPY}
            onClick={onOpenCentral}
            className="min-w-[44px] min-h-[44px] px-0 sm:px-3 rounded-full bg-white/90 hover:bg-[#F2EEFF] border border-[#DBD2FA] flex items-center justify-center gap-1.5 text-[#120A2E] shrink-0"
            aria-label="Ouvrir l'accueil et l'explorateur Central"
            title="Accueil Central (Explorer, Recherche, Bibliothèque & Classements)"
          >
            <Compass className="w-4 h-4 text-[#681BFF] shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline text-xs font-bold tracking-tight">Central</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.94 }}
            transition={SPRING_SNAPPY}
            onClick={onOpenQueue}
            className="min-w-[44px] min-h-[44px] rounded-full bg-white/90 hover:bg-[#F2EEFF] border border-[#DBD2FA] flex items-center justify-center text-[#120A2E] shrink-0"
            aria-label="Ouvrir la file d'attente"
            title="File d'attente"
          >
            <ListMusic className="w-4 h-4" aria-hidden="true" />
          </motion.button>
        </div>

        {/* 2. Bloc central : Logo DROP renvoie naturellement vers Accueil / Explorer */}
        <div className="flex items-center justify-center">
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.95 }}
            transition={SPRING_SNAPPY}
            onClick={onOpenCentral}
            className="min-h-[44px] flex items-center justify-center px-2.5 rounded-full hover:bg-[#EAE2FF]"
            aria-label="DROP — Retour à l'accueil"
            title="DROP — Accueil"
          >
            <DropOfficialLogo className="h-[18px] sm:h-[20px] w-auto max-w-[104px]" />
          </motion.button>
        </div>

        {/* 3. Bloc droit : Thème + Abonnements + Notifications + Options */}
        <div className="flex items-center justify-end gap-1.5 min-w-0">
          <ThemeModeToggleButton variant="icon" />
          {onOpenSubscriptionCheckout && (
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.92 }}
              transition={SPRING_SNAPPY}
              onClick={onOpenSubscriptionCheckout}
              className="min-w-[44px] min-h-[44px] rounded-full bg-[linear-gradient(135deg,#FFE6A8_0%,#FFC15E_100%)] hover:brightness-105 border border-[#F59E0B]/55 flex items-center justify-center text-[#6B3400] shadow-sm cursor-pointer shrink-0"
              aria-label="Ouvrir les offres et abonnements DROP"
              title="Offres & Abonnements DROP"
            >
              <Crown className="w-4 h-4 stroke-[2]" aria-hidden="true" />
            </motion.button>
          )}
          {onOpenNotifications && (
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.92 }}
              transition={SPRING_SNAPPY}
              onClick={onOpenNotifications}
              className="relative min-w-[44px] min-h-[44px] rounded-full bg-white/90 hover:bg-[#F2EEFF] border border-[#DBD2FA] flex items-center justify-center text-[#120A2E]"
              aria-label={`Notifications (${unreadNotificationsCount} non lues)`}
              title="Notifications"
            >
              <Bell className="w-4 h-4 stroke-[2]" aria-hidden="true" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#681BFF] text-white text-[10px] font-mono font-extrabold flex items-center justify-center shadow">
                  {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                </span>
              )}
            </motion.button>
          )}
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.92 }}
            transition={SPRING_SNAPPY}
            onClick={onOpenOptions}
            className="relative min-w-[44px] min-h-[44px] rounded-full bg-white/90 hover:bg-[#F2EEFF] border border-[#DBD2FA] flex items-center justify-center text-[#120A2E]"
            aria-label="Options audio et compte"
            title={
              availableMissionsCount > 0
                ? `Options et Compte (${availableMissionsCount} mission${availableMissionsCount > 1 ? 's' : ''})`
                : 'Options et Compte'
            }
          >
            <Ellipsis className="w-4 h-4" aria-hidden="true" />
            {availableMissionsCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#FF4775] border border-white" />
            )}
          </motion.button>
        </div>
      </div>
    </header>
  );
});
PlayerHeader.displayName = 'PlayerHeader';
