import React from 'react';
import { Bell, ChevronDown, Compass, Ellipsis, ListMusic } from 'lucide-react';
import { motion } from 'motion/react';
import { DropOfficialLogo } from '../CoverArtwork';
import { SPRING_SNAPPY } from '../../shared/ui/springMotion';

export interface PlayerHeaderProps {
  onOpenCentral: () => void;
  onOpenQueue: () => void;
  onOpenOptions: () => void;
  onOpenNotifications?: () => void;
  unreadNotificationsCount?: number;
  availableMissionsCount?: number;
  albumIdx?: number;
  albumsTotal?: number;
  trackIdx?: number;
  tracksTotal?: number;
  lufsLevel?: number;
}

export const PlayerHeader: React.FC<PlayerHeaderProps> = ({
  onOpenCentral,
  onOpenQueue,
  onOpenOptions,
  onOpenNotifications,
  unreadNotificationsCount = 0,
  availableMissionsCount = 0,
}) => {
  return (
    <header className="relative z-20 w-full px-3 sm:px-5 pt-[max(0.625rem,env(safe-area-inset-top))] pb-1 shrink-0 flex flex-col gap-1.5">
      <div className="relative w-full flex items-center justify-between gap-2">
        {/* 1. Bloc gauche : Accès Central + File d'attente dédiée */}
        <div className="flex items-center justify-start gap-1.5 z-10">
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.94 }}
            transition={SPRING_SNAPPY}
            onClick={onOpenCentral}
            className="min-h-[44px] px-3 rounded-full bg-[#0D1017]/90 hover:bg-[#131824] border border-white/[0.1] flex items-center gap-1.5 text-[#F5F2EB] shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
            aria-label="Ouvrir l'accueil et l'explorateur Central"
            title="Accueil Central (Explorer, Recherche, Bibliothèque & Classements)"
          >
            <Compass className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span className="text-xs font-bold tracking-tight">Central</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#A3A9BA] shrink-0 lg:hidden" aria-hidden="true" />
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.94 }}
            transition={SPRING_SNAPPY}
            onClick={onOpenQueue}
            className="min-w-[44px] min-h-[44px] rounded-full bg-[#0D1017]/90 hover:bg-[#131824] border border-white/[0.1] flex items-center justify-center text-[#F5F2EB]"
            aria-label="Ouvrir la file d'attente"
            title="File d'attente"
          >
            <ListMusic className="w-4 h-4" aria-hidden="true" />
          </motion.button>
        </div>

        {/* 2. Bloc central : Logo DROP renvoie naturellement vers Accueil / Explorer */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.95 }}
            transition={SPRING_SNAPPY}
            onClick={onOpenCentral}
            className="pointer-events-auto min-h-[44px] flex items-center justify-center px-3 rounded-full hover:bg-white/[0.06]"
            aria-label="DROP — Retour à l'accueil"
            title="DROP — Accueil"
          >
            <DropOfficialLogo className="h-[19px] sm:h-[21px] w-auto max-w-[116px]" />
          </motion.button>
        </div>

        {/* 3. Bloc droit : Notifications + Options */}
        <div className="flex items-center justify-end gap-1.5 z-10">
          {onOpenNotifications && (
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.92 }}
              transition={SPRING_SNAPPY}
              onClick={onOpenNotifications}
              className="relative min-w-[44px] min-h-[44px] rounded-full bg-[#0D1017]/90 hover:bg-[#131824] border border-white/[0.1] flex items-center justify-center text-[#F5F2EB]"
              aria-label={`Notifications (${unreadNotificationsCount} non lues)`}
              title="Notifications"
            >
              <Bell className="w-4 h-4 stroke-[2]" aria-hidden="true" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#DE1B34] text-[#F5F2EB] text-[10px] font-mono font-bold flex items-center justify-center shadow">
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
            className="relative min-w-[44px] min-h-[44px] rounded-full bg-[#0D1017]/90 hover:bg-[#131824] border border-white/[0.1] flex items-center justify-center text-[#F5F2EB]"
            aria-label="Options audio et compte"
            title={
              availableMissionsCount > 0
                ? `Options et Compte (${availableMissionsCount} mission${availableMissionsCount > 1 ? 's' : ''})`
                : 'Options et Compte'
            }
          >
            <Ellipsis className="w-4 h-4" aria-hidden="true" />
            {availableMissionsCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-400 border border-[#0D1017]" />
            )}
          </motion.button>
        </div>
      </div>
    </header>
  );
};
