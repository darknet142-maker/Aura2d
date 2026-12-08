import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Database,
  Download,
  MailOpen,
  Music2,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { AppNotification } from '../types/domain.types';
import {
  DEFAULT_NOTIFICATION_PREFS,
  type NotificationPrefs,
} from '../../features/notifications/notificationGovernance';
import { NotificationPrefsPanel } from '../../features/notifications/NotificationPrefsPanel';
import { AccessibleModal } from './AccessibleModal';
import { SUBTLE_ENTRANCE_VARIANTS } from './springMotion';

type NotificationFilter = 'ALL' | 'UNREAD' | 'SECURITY' | 'MUSIC_SOCIAL' | 'DOWNLOADS';

export interface NotificationSystemProps {
  activeToast: AppNotification | null;
  onDismissToast: () => void;
  showNotificationsModal: boolean;
  onCloseNotificationsModal: () => void;
  notifications: AppNotification[];
  onMarkAllRead?: () => void;
  onToggleRead?: (id: string) => void;
  onDeleteNotification?: (id: string) => void;
  onClearReadNotifications?: () => void;
  onClearAllNotifications: () => void;
  onSelectTrackFromNotification: (trackId: string) => void;
  isAdminViewer?: boolean;
  notificationPrefs?: NotificationPrefs;
  onChangeNotificationPrefs?: (next: NotificationPrefs) => void;
}

function getCategoryMeta(type: AppNotification['type']) {
  switch (type) {
    case 'SECURITY':
      return {
        label: 'Sécurité',
        icon: ShieldCheck,
        pillClass: 'bg-sky-500/15 border-sky-400/35 text-sky-300',
        borderClass: 'border-sky-500/25',
      };
    case 'DOWNLOAD':
      return {
        label: 'Hors-ligne',
        icon: Download,
        pillClass: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300',
        borderClass: 'border-emerald-500/25',
      };
    case 'CERTIFICATION':
      return {
        label: 'Pass & Certif.',
        icon: Award,
        pillClass: 'bg-amber-400/15 border-amber-400/35 text-amber-300',
        borderClass: 'border-amber-400/25',
      };
    case 'COMMUNITY':
      return {
        label: 'Communauté',
        icon: Users,
        pillClass: 'bg-rose-500/15 border-rose-400/35 text-rose-200',
        borderClass: 'border-rose-500/20',
      };
    case 'DATABASE':
      return {
        label: 'Système',
        icon: Database,
        pillClass: 'bg-amber-500/15 border-amber-500/35 text-amber-300',
        borderClass: 'border-amber-500/25',
      };
    default:
      return {
        label: 'Musique',
        icon: Music2,
        pillClass: 'bg-[#DE1B34]/15 border-[#DE1B34]/35 text-rose-200',
        borderClass: 'border-white/[0.1]',
      };
  }
}

export const NotificationSystem: React.FC<NotificationSystemProps> = ({
  activeToast,
  onDismissToast,
  showNotificationsModal,
  onCloseNotificationsModal,
  notifications,
  onMarkAllRead,
  onToggleRead,
  onDeleteNotification,
  onClearReadNotifications,
  onClearAllNotifications,
  onSelectTrackFromNotification,
  isAdminViewer = false,
  notificationPrefs = DEFAULT_NOTIFICATION_PREFS,
  onChangeNotificationPrefs,
}) => {
  const [showPrefs, setShowPrefs] = useState(false);
  const [activeFilter, setActiveFilter] = useState<NotificationFilter>('ALL');

  useEffect(() => {
    if (!showNotificationsModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseNotificationsModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showNotificationsModal, onCloseNotificationsModal]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );
  const readCount = notifications.length - unreadCount;

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (activeFilter === 'UNREAD') return !n.read;
      if (activeFilter === 'SECURITY') return n.type === 'SECURITY' || n.type === 'DATABASE';
      if (activeFilter === 'DOWNLOADS') return n.type === 'DOWNLOAD';
      if (activeFilter === 'MUSIC_SOCIAL') {
        return n.type === 'PUBLISH' || n.type === 'COMMUNITY' || n.type === 'CERTIFICATION';
      }
      return true;
    });
  }, [notifications, activeFilter]);

  return (
    <>
      {activeToast && !notificationPrefs.dndMutePopups && (
        <motion.div
          role="status"
          aria-live="polite"
          variants={SUBTLE_ENTRANCE_VARIANTS}
          initial="hidden"
          animate="visible"
          className="fixed top-14 right-4 z-[95] max-w-sm w-[calc(100%-2rem)] bg-[#0D1017]/96 backdrop-blur-2xl border border-emerald-500/40 rounded-2xl p-3.5 shadow-[0_16px_40px_-10px_rgba(6,8,14,0.92)] flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0 mt-0.5">
              <Bell className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#F8FAFC] truncate">{activeToast.title}</div>
              <div className="text-[11px] text-[#A3A9BA] leading-snug mt-0.5 line-clamp-2 break-words">
                {activeToast.message}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismissToast}
            aria-label="Fermer l'alerte"
            className="p-1 text-[#A3A9BA] hover:text-[#F8FAFC] shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </motion.div>
      )}

      <AccessibleModal
        isOpen={showNotificationsModal}
        onClose={onCloseNotificationsModal}
        title="Centre de notifications DROP"
        overlayClassName="fixed inset-0 z-[150] bg-[#07090E]/82 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
        contentClassName="w-full max-w-lg bg-[#0D1017] border border-white/[0.12] rounded-3xl p-4 sm:p-5 flex flex-col gap-3 max-h-[86dvh] overflow-hidden shadow-[0_24px_64px_-12px_rgba(6,8,14,0.95)] focus:outline-none"
      >
            {/* En-tête */}
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2 min-w-0">
                {notificationPrefs.dndMutePopups ? (
                  <BellOff className="w-4 h-4 text-amber-300 shrink-0" />
                ) : (
                  <Bell className="w-4 h-4 text-amber-300 shrink-0" />
                )}
                <h3 className="text-sm font-extrabold text-[#F8FAFC] truncate">
                  Centre de notifications
                </h3>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#DE1B34] text-white text-[10px] font-extrabold shrink-0">
                    {unreadCount} non lue{unreadCount > 1 ? 's' : ''}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowPrefs((p) => !p)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition ${
                    showPrefs
                      ? 'bg-amber-400/20 border-amber-400/50 text-amber-300'
                      : 'bg-white/[0.05] border-white/10 text-[#A3A9BA] hover:text-[#F8FAFC]'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>Préférences</span>
                </button>
                <button
                  type="button"
                  onClick={onCloseNotificationsModal}
                  aria-label="Fermer le centre de notifications"
                  className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center text-[#F8FAFC] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {showPrefs && onChangeNotificationPrefs && (
              <NotificationPrefsPanel
                prefs={notificationPrefs}
                isAdminViewer={isAdminViewer}
                onChangePrefs={onChangeNotificationPrefs}
              />
            )}

            {/* Filtres utiles */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'ALL', label: `Toutes (${notifications.length})` },
                  { id: 'UNREAD', label: `Non lues (${unreadCount})` },
                  { id: 'SECURITY', label: 'Sécurité' },
                  { id: 'MUSIC_SOCIAL', label: 'Musique & Social' },
                  { id: 'DOWNLOADS', label: 'Hors-ligne' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveFilter(tab.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap border transition cursor-pointer ${
                    activeFilter === tab.id
                      ? 'bg-sky-500/20 border-sky-400/50 text-white'
                      : 'bg-white/[0.03] border-white/[0.08] text-[#A3A9BA] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Barre d'actions groupées */}
            {notifications.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && onMarkAllRead && (
                    <button
                      type="button"
                      onClick={onMarkAllRead}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 font-bold cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Tout marquer lu</span>
                    </button>
                  )}
                  {readCount > 0 && onClearReadNotifications && (
                    <button
                      type="button"
                      onClick={onClearReadNotifications}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[#CBD5E1] font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Supprimer les lues ({readCount})</span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onClearAllNotifications}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Tout effacer</span>
                </button>
              </div>
            )}

            {/* Liste réelle et gérable */}
            <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-0.5">
              {filteredNotifications.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-2 rounded-2xl bg-[#080A0F] border border-dashed border-white/10">
                  <Bell className="w-6 h-6 text-[#687086] mx-auto" />
                  <p className="text-xs font-bold text-[#F8FAFC]">
                    {activeFilter === 'UNREAD'
                      ? 'Vous êtes à jour — aucune notification non lue.'
                      : 'Aucune notification dans cette catégorie.'}
                  </p>
                  <p className="text-[11px] text-[#8A93A8] leading-relaxed">
                    Vous recevrez ici uniquement des alertes utiles : demandes de connexion d’un autre appareil, synchronisation de vos écoutes hors-ligne, téléchargements chiffrés et nouvelles sorties.
                  </p>
                </div>
              ) : (
                filteredNotifications.map((n) => {
                  const meta = getCategoryMeta(n.type);
                  const CatIcon = meta.icon;
                  return (
                    <article
                      key={n.id}
                      className={`p-3 rounded-2xl border transition ${
                        !n.read
                          ? `bg-[#121725] ${meta.borderClass} shadow-sm`
                          : 'bg-[#080A0F] border-white/[0.07] opacity-85'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                          {!n.read && (
                            <span
                              className="w-2 h-2 rounded-full bg-sky-400 shrink-0"
                              aria-label="Non lue"
                            />
                          )}
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[9.5px] font-bold ${meta.pillClass}`}
                          >
                            <CatIcon className="w-2.5 h-2.5" aria-hidden="true" />
                            <span>{meta.label}</span>
                          </span>
                          <span className="text-xs font-bold text-[#F8FAFC] truncate">
                            {n.title}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-[#8A93A8] shrink-0">
                          {n.createdAt}
                        </span>
                      </div>

                      <p className="text-[11px] text-[#CBD5E1] leading-relaxed break-words">
                        {n.message}
                      </p>

                      <div className="flex items-center justify-between gap-2 mt-2.5 pt-2 border-t border-white/[0.06]">
                        <div>
                          {n.trackId && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!n.read) onToggleRead?.(n.id);
                                onSelectTrackFromNotification(n.trackId!);
                                onCloseNotificationsModal();
                              }}
                              className="text-[11px] font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
                            >
                              {n.actionLabel || 'Ouvrir le titre →'}
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {onToggleRead && (
                            <button
                              type="button"
                              onClick={() => onToggleRead(n.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-[10.5px] font-semibold text-[#CBD5E1] cursor-pointer"
                              aria-label={n.read ? 'Marquer comme non lue' : 'Marquer comme lue'}
                            >
                              {n.read ? (
                                <>
                                  <MailOpen className="w-3 h-3" />
                                  <span>Non lue</span>
                                </>
                              ) : (
                                <>
                                  <Check className="w-3 h-3 text-emerald-400" />
                                  <span>Marquer lue</span>
                                </>
                              )}
                            </button>
                          )}
                          {onDeleteNotification && (
                            <button
                              type="button"
                              onClick={() => onDeleteNotification(n.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-[10.5px] font-semibold text-rose-300 cursor-pointer"
                              aria-label={`Supprimer la notification ${n.title}`}
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Supprimer</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
      </AccessibleModal>
    </>
  );
};
