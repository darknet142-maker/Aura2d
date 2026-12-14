import React from 'react';
import {
  Save,
  Radio,
  ArrowLeft,
  Menu,
  CheckCircle2,
  ChevronLeft,
  Search,
} from 'lucide-react';
import { motion } from 'motion/react';
import { SPRING_SNAPPY } from '../../../../shared/ui/springMotion';
import { ThemeModeToggleButton } from '../../../../shared/ui/ThemeModeToggleButton';
import { AdminBreadcrumb } from './AdminBreadcrumb';
import type { AdminSpaceDef } from '../../types/admin-spaces.types';

export interface AdminHeaderProps {
  currentSpace: AdminSpaceDef;
  subSection?: string;
  isRealtimeConnected: boolean;
  lastAdminSavedAt: string | null;
  isSavingAdmin: boolean;
  onSaveAndSyncAll: (label?: string) => void;
  onExitToPlayer: () => void;
  onToggleMobileSidebar?: () => void;
  onOpenCommandPalette?: () => void;
  totalPending?: number;
  canGoBack?: boolean;
  previousLabel?: string;
  onGoBack?: () => void;
}

export const AdminHeader: React.FC<AdminHeaderProps> = ({
  currentSpace,
  subSection,
  isRealtimeConnected,
  lastAdminSavedAt,
  isSavingAdmin,
  onSaveAndSyncAll,
  onExitToPlayer,
  onToggleMobileSidebar,
  onOpenCommandPalette,
  totalPending = 0,
  canGoBack = false,
  previousLabel = 'Précédent',
  onGoBack,
}) => {
  // Navigation clavier intelligente : Alt+Flèche Gauche pour revenir sur ses pas
  React.useEffect(() => {
    if (!canGoBack || !onGoBack) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        onGoBack();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canGoBack, onGoBack]);

  return (
    <header className="h-14 px-3 sm:px-4 bg-white border-b border-[#E6DFFF] flex items-center justify-between gap-2 sm:gap-3 shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        {onToggleMobileSidebar && (
          <button
            type="button"
            onClick={onToggleMobileSidebar}
            aria-label={
              totalPending > 0
                ? `Ouvrir le menu latéral (${totalPending} éléments en attente)`
                : 'Ouvrir le menu latéral'
            }
            className="relative w-10 h-10 rounded-xl bg-[#F7F4FF] hover:bg-[#EAE2FF] text-[#120A2E] flex items-center justify-center md:hidden cursor-pointer shrink-0"
          >
            <Menu className="w-4 h-4" />
            {totalPending > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#681BFF] text-white text-[9px] font-mono font-extrabold tabular-nums flex items-center justify-center border border-white">
                {totalPending > 9 ? '9+' : totalPending}
              </span>
            )}
          </button>
        )}

        {canGoBack && onGoBack && (
          <motion.button
            type="button"
            whileHover={{ x: -2 }}
            whileTap={{ scale: 0.96 }}
            transition={SPRING_SNAPPY}
            onClick={onGoBack}
            className="px-2.5 py-1.5 rounded-xl bg-[#F7F4FF] hover:bg-[#EAE2FF] border border-[#E6DFFF] text-[#4C22B8] hover:text-[#120A2E] text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition"
            title={`Revenir sur vos pas : ${previousLabel} (Raccourci: Alt + ←)`}
          >
            <ChevronLeft className="w-4 h-4 text-[#5E6582]" />
            <span className="hidden sm:inline truncate max-w-[160px]">← {previousLabel}</span>
          </motion.button>
        )}

        <AdminBreadcrumb currentSpace={currentSpace} subSection={subSection} />
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <ThemeModeToggleButton variant="icon" />
        {onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Recherche globale Admin (Ctrl+K)"
            title="Recherche rapide Admin (Ctrl+K)"
            className="min-h-[36px] px-2.5 py-1 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#E6DFFF] text-xs text-[#5E6582] hover:text-[#120A2E] flex items-center gap-2 cursor-pointer transition"
          >
            <Search className="w-3.5 h-3.5 text-[#B45309]" />
            <span className="hidden lg:inline">Rechercher…</span>
            <kbd className="hidden md:inline px-1.5 py-0.5 rounded bg-[#F2EEFF] border border-[#E6DFFF] text-[9.5px] font-mono text-[#4C22B8]">
              Ctrl K
            </kbd>
          </button>
        )}

        <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F2EEFF] border border-[#E6DFFF] text-[10px] font-mono">
          <Radio
            className={`w-3 h-3 ${isRealtimeConnected ? 'text-[#0D9488]' : 'text-[#D97706]'}`}
          />
          <span className="text-[#5E6582]">Sync :</span>
          <span className={isRealtimeConnected ? 'text-[#0F766E] font-bold' : 'text-[#B45309]'}>
            {isRealtimeConnected ? 'Live' : 'Serveur'}
          </span>
          {lastAdminSavedAt && (
            <span className="text-[#5E6582] ml-1">
              ({/^\d{2}:\d{2}/.test(lastAdminSavedAt)
                ? lastAdminSavedAt
                : Number.isNaN(new Date(lastAdminSavedAt).getTime())
                  ? lastAdminSavedAt
                  : new Date(lastAdminSavedAt).toLocaleTimeString('fr-FR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })})
            </span>
          )}
        </div>

        <motion.button
          type="button"
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.96 }}
          transition={SPRING_SNAPPY}
          onClick={() => onSaveAndSyncAll(currentSpace.name)}
          disabled={isSavingAdmin}
          className="px-3 py-1.5 rounded-xl bg-[#681BFF] hover:bg-[#FF4D64] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm transition"
        >
          {isSavingAdmin ? (
            <CheckCircle2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Save className="w-3.5 h-3.5" />
          )}
          <span className="hidden sm:inline">
            {isSavingAdmin ? 'Synchronisation...' : 'Sauvegarder & Sync'}
          </span>
        </motion.button>

        <motion.button
          type="button"
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.96 }}
          transition={SPRING_SNAPPY}
          onClick={onExitToPlayer}
          className="px-2.5 py-1.5 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#E6DFFF] text-xs text-[#4C22B8] hover:text-[#120A2E] flex items-center gap-1.5 cursor-pointer transition"
          title="Retourner au lecteur audio"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Lecteur</span>
        </motion.button>
      </div>
    </header>
  );
};
