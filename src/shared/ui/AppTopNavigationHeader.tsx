import React from 'react';
import { Bell, LogIn, LogOut, Music, Shield, Volume2, Wifi, WifiOff } from 'lucide-react';
import { motion } from 'motion/react';
import { DropOfficialLogo } from '../../components/CoverArtwork';
import type { SyncStatusSnapshot } from '../../services/offlineStreamTracker';
import type { Track } from '../types/domain.types';
import { SPRING_SNAPPY, SUBTLE_ENTRANCE_VARIANTS } from './springMotion';

interface AppTopNavigationHeaderProps {
  appView: 'AUTH' | 'PLAYER' | 'ADMIN';
  setAppView: React.Dispatch<React.SetStateAction<'AUTH' | 'PLAYER' | 'ADMIN'>>;
  isPlaying: boolean;
  currentTrack: Track;
  unreadNotificationsCount: number;
  onOpenNotifications: () => void;
  syncSnapshot: SyncStatusSnapshot;
  isRealtimeConnected: boolean;
  isAdmin?: boolean;
  isAuthenticated?: boolean;
  onLogout?: () => void;
}

export const AppTopNavigationHeader: React.FC<AppTopNavigationHeaderProps> = ({
  appView,
  setAppView,
  isPlaying,
  currentTrack,
  unreadNotificationsCount,
  onOpenNotifications,
  syncSnapshot,
  isRealtimeConnected,
  isAdmin = false,
  isAuthenticated = false,
  onLogout,
}) => {
  return (
    <motion.header
      variants={SUBTLE_ENTRANCE_VARIANTS}
      initial="hidden"
      animate="visible"
      className="relative z-30 w-full flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] border-b border-white/[0.08] bg-[#080A0F]/95 backdrop-blur-lg shrink-0"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <motion.button
          type="button"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.96 }}
          transition={SPRING_SNAPPY}
          onClick={() => setAppView('PLAYER')}
          className="min-h-[44px] px-1 flex items-center gap-2 shrink-0"
          aria-label="Retour au lecteur DROP"
        >
          <DropOfficialLogo className="h-[20px] w-auto max-w-[110px]" />
        </motion.button>

        {isPlaying && (
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            transition={SPRING_SNAPPY}
            onClick={() => setAppView('PLAYER')}
            aria-label={`En lecture : ${currentTrack.title}. Revenir au lecteur`}
            className="min-h-[36px] flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#DE1B34]/15 border border-[#DE1B34]/35 text-xs text-[#FF6B7E] min-w-0 max-w-[160px] sm:max-w-[240px]"
          >
            <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate font-medium">{currentTrack.title}</span>
          </motion.button>
        )}
      </div>

      <nav aria-label="Navigation principale" className="flex flex-wrap items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label={`Centre de notifications (${unreadNotificationsCount} non lues)`}
          className="relative min-h-[44px] min-w-[44px] px-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 border bg-[#0D1017] hover:bg-[#131824] border-white/[0.1] text-[#F5F2EB]"
        >
          <Bell className="w-4 h-4 text-amber-300" aria-hidden="true" />
          {unreadNotificationsCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-[#DE1B34] text-[#F5F2EB] text-[11px] font-bold">
              {unreadNotificationsCount}
            </span>
          )}
        </button>

        <div
          role="status"
          aria-label={syncSnapshot.isOnline ? 'En ligne' : 'Mode hors-ligne'}
          className={`min-h-[36px] px-2.5 rounded-xl text-xs flex items-center gap-1.5 border ${
            syncSnapshot.isOnline
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/35'
              : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
          }`}
        >
          {syncSnapshot.isOnline ? (
            <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          {syncSnapshot.queue.length > 0 && (
            <span className="font-bold">{syncSnapshot.queue.length}</span>
          )}
        </div>

        <div
          className={`hidden md:flex min-h-[36px] px-2.5 rounded-xl text-xs items-center gap-1.5 border ${
            isRealtimeConnected
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/35'
              : 'bg-[#0D1017] text-[#A3A9BA] border-white/[0.1]'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              isRealtimeConnected ? 'bg-emerald-400' : 'bg-amber-400'
            }`}
            aria-hidden="true"
          />
          <span>{isRealtimeConnected ? 'Temps Réel' : 'Local'}</span>
        </div>

        <div className="flex items-center gap-1 bg-[#0D1017] p-1 rounded-xl border border-white/[0.08]">
          <button
            type="button"
            onClick={() => setAppView('PLAYER')}
            aria-label="Lecteur audio"
            title="Lecteur"
            className="min-h-[36px] min-w-[36px] px-2 sm:px-3 rounded-lg text-xs font-medium text-[#A3A9BA] hover:text-[#F5F2EB] flex items-center justify-center gap-1.5"
          >
            <Music className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Lecteur</span>
          </button>

          {/* Accès Admin affiché UNIQUEMENT si la session serveur confirme role === ADMIN */}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setAppView('ADMIN')}
              aria-label="Studio Admin"
              title="Studio Admin"
              className={`min-h-[36px] min-w-[36px] px-2 sm:px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 ${
                appView === 'ADMIN'
                  ? 'bg-emerald-500 text-[#080A0F] font-semibold'
                  : 'text-[#A3A9BA] hover:text-[#F5F2EB]'
              }`}
            >
              <Shield className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Admin</span>
            </button>
          )}

          {isAuthenticated && onLogout ? (
            <button
              type="button"
              onClick={onLogout}
              aria-label="Se déconnecter"
              className="min-h-[36px] min-w-[36px] px-2 rounded-lg text-xs font-medium flex items-center justify-center text-[#A3A9BA] hover:text-[#F5F2EB]"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setAppView('AUTH')}
              aria-label="Connexion ou inscription"
              className={`min-h-[36px] min-w-[36px] px-2.5 rounded-lg text-xs font-medium flex items-center gap-1 ${
                appView === 'AUTH'
                  ? 'bg-white/15 text-[#F5F2EB]'
                  : 'text-[#A3A9BA] hover:text-[#F5F2EB]'
              }`}
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Connexion</span>
            </button>
          )}
        </div>
      </nav>
    </motion.header>
  );
};
