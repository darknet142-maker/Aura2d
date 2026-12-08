import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Clock,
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
type NotificationDateGroup = 'TODAY' | 'YESTERDAY' | 'OLDER';

export interface FormattedNotificationTime {
  shortLabel: string;
  fullTitle: string;
  iso: string;
  group: NotificationDateGroup;
}

export function formatNotificationTimestamp(
  timestampIso?: string,
  fallbackCreatedAt?: string,
  nowMs: number = Date.now()
): FormattedNotificationTime {
  const parsedMs = timestampIso ? Date.parse(timestampIso) : Number.NaN;
  if (!Number.isFinite(parsedMs)) {
    return {
      shortLabel: fallbackCreatedAt ? `Aujourd’hui · ${fallbackCreatedAt}` : 'À l’instant',
      fullTitle: fallbackCreatedAt || 'Horodatage non disponible',
      iso: new Date(nowMs).toISOString(),
      group: 'TODAY',
    };
  }

  const date = new Date(parsedMs);
  const now = new Date(nowMs);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;

  const hhmm = new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);

  const fullTitle = new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'full',
    timeStyle: 'medium',
  }).format(date);

  if (parsedMs >= startOfToday) {
    return {
      shortLabel: `Aujourd’hui · ${hhmm}`,
      fullTitle,
      iso: date.toISOString(),
      group: 'TODAY',
    };
  }
  if (parsedMs >= startOfYesterday) {
    return {
      shortLabel: `Hier · ${hhmm}`,
      fullTitle,
      iso: date.toISOString(),
      group: 'YESTERDAY',
    };
  }

  const dayMonth = new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
  }).format(date);
  return {
    shortLabel: `${dayMonth} · ${hhmm}`,
    fullTitle,
    iso: date.toISOString(),
    group: 'OLDER',
  };
}

const GROUP_LABELS: Record<NotificationDateGroup, string> = {
  TODAY: 'Aujourd’hui',
  YESTERDAY: 'Hier',
  OLDER: 'Plus ancien',
};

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
        borderClass: 'border-sky-500/30',
      };
    case 'DOWNLOAD':
      return {
        label: 'Hors-ligne',
        icon: Download,
        pillClass: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300',
        borderClass: 'border-emerald-500/30',
      };
    case 'CERTIFICATION':
      return {
        label: 'Pass & Certif.',
        icon: Award,
        pillClass: 'bg-amber-400/15 border-amber-400/35 text-amber-300',
        borderClass: 'border-amber-400/30',
      };
    case 'COMMUNITY':
      return {
        label: 'Communauté',
        icon: Users,
        pillClass: 'bg-rose-500/15 border-rose-400/35 text-rose-200',
        borderClass: 'border-rose-500/25',
      };
    case 'DATABASE':
      return {
        label: 'Système',
        icon: Database,
        pillClass: 'bg-amber-500/15 border-amber-500/35 text-amber-300',
        borderClass: 'border-amber-500/30',
      };
    default:
      return {
        label: 'Musique',
        icon: Music2,
        pillClass: 'bg-[#DE1B34]/15 border-[#DE1B34]/35 text-rose-200',
        borderClass: 'border-white/[0.12]',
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

  const counts = useMemo(() => {
    let unread = 0;
    let security = 0;
    let musicSocial = 0;
    let downloads = 0;
    for (const n of notifications) {
      if (!n.read) unread += 1;
      if (n.type === 'SECURITY' || n.type === 'DATABASE') security += 1;
      else if (n.type === 'DOWNLOAD') downloads += 1;
      else musicSocial += 1;
    }
    return {
      all: notifications.length,
      unread,
      read: notifications.length - unread,
      security,
      musicSocial,
      downloads,
    };
  }, [notifications]);

  const filteredNotifications = useMemo(() => {
    const list = notifications.filter((n) => {
      if (activeFilter === 'UNREAD') return !n.read;
      if (activeFilter === 'SECURITY') return n.type === 'SECURITY' || n.type === 'DATABASE';
      if (activeFilter === 'DOWNLOADS') return n.type === 'DOWNLOAD';
      if (activeFilter === 'MUSIC_SOCIAL') {
        return n.type === 'PUBLISH' || n.type === 'COMMUNITY' || n.type === 'CERTIFICATION';
      }
      return true;
    });
    return [...list].sort((a, b) => {
      const aMs = a.timestampIso ? Date.parse(a.timestampIso) : 0;
      const bMs = b.timestampIso ? Date.parse(b.timestampIso) : 0;
      return bMs - aMs;
    });
  }, [notifications, activeFilter]);

  const groupedNotifications = useMemo(() => {
    const groups: Record<
      NotificationDateGroup,
      { item: AppNotification; formatted: FormattedNotificationTime }[]
    > = {
      TODAY: [],
      YESTERDAY: [],
      OLDER: [],
    };
    const nowMs = Date.now();
    for (const n of filteredNotifications) {
      const formatted = formatNotificationTimestamp(n.timestampIso, n.createdAt, nowMs);
      groups[formatted.group].push({ item: n, formatted });
    }
    return (['TODAY', 'YESTERDAY', 'OLDER'] as const)
      .filter((key) => groups[key].length > 0)
      .map((key) => ({
        groupKey: key,
        label: GROUP_LABELS[key],
        entries: groups[key],
      }));
  }, [filteredNotifications]);

  const activeToastTime = activeToast
    ? formatNotificationTimestamp(activeToast.timestampIso, activeToast.createdAt)
    : null;

  return (
    <>
      {activeToast && !notificationPrefs.dndMutePopups && (
        <motion.div
          role="status"
          aria-live="polite"
          variants={SUBTLE_ENTRANCE_VARIANTS}
          initial="hidden"
          animate="visible"
          className="fixed top-14 right-4 z-[95] max-w-sm w-[calc(100%-2rem)] bg-[#0D1017]/96 backdrop-blur-xl border border-white/[0.14] rounded-2xl p-3.5 shadow-[0_14px_34px_-10px_rgba(6,8,14,0.88)] flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center text-amber-300 shrink-0 mt-0.5">
              <Bell className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <div className="text-xs font-bold text-[#F8FAFC] truncate">{activeToast.title}</div>
                {activeToastTime && (
                  <time
                    dateTime={activeToastTime.iso}
                    className="text-[10px] font-mono text-[#8A93A8] shrink-0 tabular-nums"
                  >
                    {activeToast.createdAt}
                  </time>
                )}
              </div>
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
            <X className="w-3.5 h-3.5" aria-hidden="true" />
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
        {/* En-tête avec compteur exact non lus */}
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
          <div className="flex items-center gap-2 min-w-0">
            {notificationPrefs.dndMutePopups ? (
              <BellOff className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            ) : (
              <Bell className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            )}
            <h3 className="text-sm font-extrabold text-[#F8FAFC] truncate">
              Centre de notifications
            </h3>
            <span
              data-testid="notif-unread-summary-pill"
              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums shrink-0 ${
                counts.unread > 0
                  ? 'bg-[#DE1B34] text-white'
                  : 'bg-white/[0.06] border border-white/10 text-[#A3A9BA]'
              }`}
            >
              {counts.unread > 0
                ? `${counts.unread} non lu${counts.unread > 1 ? 's' : ''}`
                : 'Tout lu'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowPrefs((p) => !p)}
              aria-label="Préférences de notifications"
              title="Préférences"
              className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition ${
                showPrefs
                  ? 'bg-amber-400/20 border-amber-400/50 text-amber-300'
                  : 'bg-white/[0.05] border-white/10 text-[#A3A9BA] hover:text-[#F8FAFC]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Préférences</span>
            </button>
            <button
              type="button"
              onClick={onCloseNotificationsModal}
              aria-label="Fermer le centre de notifications"
              className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center text-[#F8FAFC] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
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

        {/* Pilules de filtres organisées avec compteurs exacts */}
        <div
          role="tablist"
          aria-label="Filtrer les notifications"
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
        >
          {(
            [
              { id: 'ALL', label: 'Toutes', count: counts.all },
              { id: 'UNREAD', label: 'Non lues', count: counts.unread },
              { id: 'SECURITY', label: 'Sécurité', count: counts.security },
              { id: 'MUSIC_SOCIAL', label: 'Musique & Social', count: counts.musicSocial },
              { id: 'DOWNLOADS', label: 'Hors-ligne', count: counts.downloads },
            ] as const
          ).map((tab) => {
            const active = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveFilter(tab.id)}
                className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap border inline-flex items-center gap-1.5 transition cursor-pointer ${
                  active
                    ? 'bg-[#171D2B] border-sky-400/60 text-white'
                    : 'bg-white/[0.03] border-white/[0.08] text-[#A3A9BA] hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-mono tabular-nums leading-none ${
                    tab.id === 'UNREAD' && tab.count > 0
                      ? 'bg-[#DE1B34] text-white'
                      : active
                        ? 'bg-sky-500/25 text-sky-200'
                        : 'bg-white/[0.07] text-[#A3A9BA]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Barre d'actions groupées */}
        {notifications.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2">
              {counts.unread > 0 && onMarkAllRead && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 font-bold cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tout marquer lu</span>
                </button>
              )}
              {counts.read > 0 && onClearReadNotifications && (
                <button
                  type="button"
                  onClick={onClearReadNotifications}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[#CBD5E1] font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                  <span>Supprimer les lues ({counts.read})</span>
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClearAllNotifications}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 font-semibold cursor-pointer"
            >
              <Trash2 className="w-3 h-3" aria-hidden="true" />
              <span>Tout effacer</span>
            </button>
          </div>
        )}

        {/* Liste chronologique groupée par date (Aujourd'hui / Hier / Plus ancien) */}
        <div className="flex-1 overflow-y-auto flex flex-col gap-3 pr-0.5">
          {groupedNotifications.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-2 rounded-2xl bg-[#080A0F] border border-dashed border-white/10">
              <Bell className="w-6 h-6 text-[#687086] mx-auto" aria-hidden="true" />
              <p className="text-xs font-bold text-[#F8FAFC]">
                {activeFilter === 'UNREAD'
                  ? 'Vous êtes à jour — aucune notification non lue.'
                  : 'Aucune notification dans cette catégorie.'}
              </p>
              <p className="text-[11px] text-[#8A93A8] leading-relaxed">
                Vous recevrez ici uniquement des alertes utiles et horodatées : demandes de connexion d’un autre appareil, synchronisation des écoutes hors-ligne, téléchargements chiffrés et nouvelles sorties.
              </p>
            </div>
          ) : (
            groupedNotifications.map((group) => (
              <section key={group.groupKey} aria-label={group.label} className="space-y-2">
                <div className="sticky top-0 z-10 flex items-center justify-between px-1 py-1 bg-[#0D1017]/95 backdrop-blur-sm">
                  <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#8A93A8]">
                    {group.label}
                  </span>
                  <span className="text-[10px] font-mono text-[#687086] tabular-nums">
                    {group.entries.length} message{group.entries.length > 1 ? 's' : ''}
                  </span>
                </div>

                {group.entries.map(({ item: n, formatted }) => {
                  const meta = getCategoryMeta(n.type);
                  const CatIcon = meta.icon;
                  return (
                    <article
                      key={n.id}
                      className={`p-3 rounded-2xl border transition ${
                        !n.read
                          ? `bg-[#121725] ${meta.borderClass}`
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
                        <time
                          dateTime={formatted.iso}
                          title={formatted.fullTitle}
                          className="inline-flex items-center gap-1 text-[10px] font-mono text-[#8A93A8] shrink-0 tabular-nums"
                        >
                          <Clock className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                          <span>{formatted.shortLabel}</span>
                        </time>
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
                                  <MailOpen className="w-3 h-3" aria-hidden="true" />
                                  <span className="hidden sm:inline">Non lue</span>
                                </>
                              ) : (
                                <>
                                  <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                                  <span className="hidden sm:inline">Marquer lue</span>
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
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                              <span className="hidden sm:inline">Supprimer</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </section>
            ))
          )}
        </div>
      </AccessibleModal>
    </>
  );
};
