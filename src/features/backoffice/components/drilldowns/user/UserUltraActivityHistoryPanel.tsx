import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Calendar,
  Clock,
  Coins,
  Compass,
  Download,
  FileJson,
  Headphones,
  LogIn,
  LogOut,
  Monitor,
  RefreshCw,
  Search,
  Shield,
  Smartphone,
  Tablet,
  Video,
} from 'lucide-react';
import { useAuthStore } from '../../../../../features/auth/stores/useAuthStore';
import type {
  ActivityEventCategory,
  AdminUserFullHistoryDossier,
  UserActivityEventRecord,
} from '../../../../../../server/services/userActivityHistory.service';
import type { ServerUserSessionLog } from '../../../../../../server/services/sessionAudit24x7.service';
import { PresenceIndicatorLed } from '../../../../../shared/ui/PresenceIndicatorLed';

export interface UserUltraActivityHistoryPanelProps {
  userId: string;
  userName: string;
  isOnlineNow: boolean;
  /** Optionnel : dossier préchargé (utile pour les tests et l'hydratation instantanée). */
  initialDossier?: AdminUserFullHistoryDossier | null;
}

const CATEGORY_META: Record<
  ActivityEventCategory,
  { label: string; badgeCls: string; icon: React.ReactNode }
> = {
  AUTH: {
    label: 'Connexions',
    badgeCls: 'bg-[#ECFAFE] border-[#35CCF0]/55 text-[#0369A1]',
    icon: <LogIn className="w-3.5 h-3.5" />,
  },
  AUDIO: {
    label: 'Écoutes Audio',
    badgeCls: 'bg-[#E9FBF7] border-[#0D9488]/30 text-[#0F766E]',
    icon: <Headphones className="w-3.5 h-3.5" />,
  },
  REACT: {
    label: 'React.',
    badgeCls: 'bg-[#FEF6E4] border-[#F59E0B]/40 text-[#B45309]',
    icon: <Video className="w-3.5 h-3.5" />,
  },
  NAVIGATION: {
    label: 'Navigation',
    badgeCls: 'bg-[#EEF0F8] border-[#D5DAEE] text-[#2E2A68]',
    icon: <Compass className="w-3.5 h-3.5" />,
  },
  ECONOMY: {
    label: 'Missions & Jetons',
    badgeCls: 'bg-[#EEECFD] border-[#5448EE]/30 text-[#5448EE]',
    icon: <Coins className="w-3.5 h-3.5" />,
  },
  SECURITY: {
    label: 'Sécurité',
    badgeCls: 'bg-[#FFF0F4] border-[#FF4775]/40 text-[#BE1847]',
    icon: <Shield className="w-3.5 h-3.5" />,
  },
};

const WEEKDAY_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

function fmtExact(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function fmtDayHeading(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Date inconnue';
  return d.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(r).padStart(2, '0')}s`;
  return `${r}s`;
}

function fmtDisconnectReason(reason: ServerUserSessionLog['disconnectReason']): string {
  switch (reason) {
    case 'ACTIVE':
      return 'En ligne';
    case 'LOGOUT':
      return 'Déconnexion manuelle';
    case 'TAB_CLOSED':
      return 'Fermeture onglet/app';
    case 'HANDOVER':
      return 'Transfert d’appareil';
    case 'REVOKED':
      return 'Révoquée Admin';
    default:
      return 'Expiration / Inactivité';
  }
}

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Dossier Historique & Usage Ultra-Avancé (Admin 360°) :
 * - Journal complet des connexions & déconnexions (heure exacte, durée, motif, appareil, géo, IP masquée)
 * - Chronologie détaillée de chaque action dans DROP (Audio, React., Navigation, Missions, Sécurité)
 * - Vue groupée par jour ou chronologie linéaire + filtres combinés + Heatmap 24h & 7j + Top écrans
 * - Export CSV et JSON du dossier complet de l'utilisateur
 */
export const UserUltraActivityHistoryPanel: React.FC<UserUltraActivityHistoryPanelProps> = ({
  userId,
  userName,
  isOnlineNow,
  initialDossier = null,
}) => {
  const [dossier, setDossier] = useState<AdminUserFullHistoryDossier | null>(initialDossier);
  const [loading, setLoading] = useState(!initialDossier);
  const [refreshing, setRefreshing] = useState(false);
  const [activeSubView, setActiveSubView] = useState<
    'TIMELINE' | 'TRACKS_AND_COUNTS' | 'SESSIONS' | 'BEHAVIOR'
  >('TIMELINE');
  const [groupByDay, setGroupByDay] = useState<boolean>(true);
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ActivityEventCategory>('ALL');
  const [periodFilter, setPeriodFilter] = useState<'24H' | '7D' | '30D' | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchDossier = useCallback(async () => {
    const accessToken = useAuthStore.getState().accessToken;
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setRefreshing(true);
    try {
      const res = await fetch(
        `/api/admin/users/${encodeURIComponent(userId)}/activity-history?limit=500`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (res.ok) {
        const body = (await res.json()) as { dossier?: AdminUserFullHistoryDossier };
        if (body.dossier) setDossier(body.dossier);
      }
    } catch {
      // Dégradation gracieuse
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!initialDossier) {
      void fetchDossier();
    }
  }, [fetchDossier, initialDossier]);

  const filteredEvents = useMemo(() => {
    if (!dossier) return [];
    const now = Date.now();
    const minTs =
      periodFilter === '24H'
        ? now - 86_400_000
        : periodFilter === '7D'
          ? now - 7 * 86_400_000
          : periodFilter === '30D'
            ? now - 30 * 86_400_000
            : 0;
    const q = searchQuery.trim().toLowerCase();

    return dossier.events.filter((ev) => {
      if (categoryFilter !== 'ALL' && ev.category !== categoryFilter) return false;
      if (minTs > 0 && Date.parse(ev.createdAtIso) < minTs) return false;
      if (!q) return true;
      const hay = `${ev.label} ${ev.eventType} ${ev.screenName || ''} ${ev.targetLabel || ''} ${ev.deviceLabel || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [dossier, categoryFilter, periodFilter, searchQuery]);

  const eventsGroupedByDay = useMemo(() => {
    const groups = new Map<string, UserActivityEventRecord[]>();
    for (const ev of filteredEvents) {
      const dayKey = ev.createdAtIso.slice(0, 10);
      const list = groups.get(dayKey) ?? [];
      list.push(ev);
      groups.set(dayKey, list);
    }
    return Array.from(groups.entries()).map(([dayKey, items]) => ({
      dayKey,
      heading: fmtDayHeading(items[0].createdAtIso),
      items,
    }));
  }, [filteredEvents]);

  const handleExportCsv = () => {
    if (!dossier) return;
    const headers = [
      'Horodatage',
      'Catégorie',
      'Type',
      'Action / Détail',
      'Écran',
      'Cible',
      'Appareil',
      'Session ID',
    ];
    const rows = filteredEvents.map((ev) => [
      fmtExact(ev.createdAtIso),
      ev.category,
      ev.eventType,
      ev.label,
      ev.screenName || '',
      ev.targetLabel || '',
      ev.deviceLabel || '',
      ev.sessionId || '',
    ]);
    const csv = [headers, ...rows].map((r) => r.map(escapeCsvCell).join(';')).join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `drop-historique-${userId}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    if (!dossier) return;
    const blob = new Blob([JSON.stringify(dossier, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `drop-dossier-activite-${userId}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !dossier) {
    return (
      <div className="rounded-2xl bg-white border border-[#E2E5F1] p-8 text-center text-xs text-[#5E6582]">
        Chargement du dossier comportemental et des connexions 24/7…
      </div>
    );
  }

  const analytics = dossier?.analytics;
  const sessionSummary = dossier?.sessionSummary;
  const sessions = dossier?.sessions ?? [];
  const maxHour = Math.max(1, ...(analytics?.hourlyDistribution24h ?? [1]));
  const maxDay = Math.max(1, ...(analytics?.weekdayDistribution7d ?? [1]));

  return (
    <div data-testid="admin-user-ultra-history-panel" className="space-y-4 font-mono text-xs">
      {/* En-tête dossier */}
      <div className="rounded-2xl bg-white border border-[#E2E5F1] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <PresenceIndicatorLed isOnline={isOnlineNow} size="sm" />
            <h3 className="text-sm font-extrabold text-[#2E2A68] truncate">
              Dossier Comportemental &amp; Historique Complet — {userName}
            </h3>
            {analytics && (
              <span className="px-2 py-0.5 rounded-full bg-[#FEF6E4] border border-[#F59E0B]/40 text-[10px] font-bold text-[#B45309]">
                {analytics.primaryUsageProfile}
              </span>
            )}
            <span className="px-2 py-0.5 rounded-full bg-[#E9FBF7] border border-[#0D9488]/30 text-[10px] font-bold text-[#0F766E]">
              Archive permanente · zéro perte
            </span>
          </div>
          <p className="text-[11px] text-[#3F445C]">
            Traçabilité horodatée permanente (conservée même après déconnexion) : connexions/déconnexions, chansons écoutées (×N), actions détaillées, créations React. et sécurité.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => void fetchDossier()}
            disabled={refreshing}
            className="min-h-[36px] px-3 rounded-xl bg-[#EEF0F8] hover:bg-[#E4E7F4] border border-[#E2E5F1] text-[#08051B] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
          <button
            type="button"
            data-testid="admin-history-export-csv-btn"
            onClick={handleExportCsv}
            disabled={!dossier || filteredEvents.length === 0}
            className="min-h-[36px] px-3 rounded-xl bg-[#E9FBF7] hover:bg-[#D2F7EE] border border-[#0D9488]/30 text-[#0F766E] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            data-testid="admin-history-export-json-btn"
            onClick={handleExportJson}
            disabled={!dossier}
            className="min-h-[36px] px-3 rounded-xl bg-[#FEF6E4] hover:bg-[#FDEBC2] border border-[#F59E0B]/40 text-[#B45309] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* KPI Synthèse Connexions & Usage */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
        <div className="rounded-xl bg-white border border-[#E2E5F1] p-3">
          <span className="text-[10px] text-[#5E6582] uppercase block">Dernière connexion</span>
          <strong className="text-xs font-black text-[#08051B] block mt-1">
            {fmtExact(sessionSummary?.lastConnectedAtIso ?? sessions[0]?.connectedAtIso ?? null)}
          </strong>
          <span className="text-[10px] text-[#0F766E] block mt-0.5 truncate">
            {sessionSummary?.lastDeviceLabel || sessions[0]?.deviceLabel || 'Aucun appareil'}
          </span>
        </div>

        <div className="rounded-xl bg-white border border-[#E2E5F1] p-3">
          <span className="text-[10px] text-[#5E6582] uppercase block">Dernière déconnexion</span>
          <strong className="text-xs font-black text-[#08051B] block mt-1">
            {isOnlineNow
              ? 'Actuellement connecté'
              : fmtExact(sessionSummary?.lastDisconnectedAtIso ?? sessions[0]?.disconnectedAtIso ?? null)}
          </strong>
          <span className="text-[10px] text-[#5E6582] block mt-0.5 truncate">
            {isOnlineNow
              ? 'Session active'
              : fmtDisconnectReason(sessionSummary?.lastDisconnectReason ?? 'TIMEOUT')}
          </span>
        </div>

        <div className="rounded-xl bg-white border border-[#E2E5F1] p-3">
          <span className="text-[10px] text-[#5E6582] uppercase block">Sessions &amp; Temps total</span>
          <strong className="text-sm font-black text-[#08051B] block mt-1 tabular-nums">
            {sessions.length} sess. · {fmtDuration(sessionSummary?.totalActiveSecondsAllTime ?? 0)}
          </strong>
          <span className="text-[10px] text-[#5E6582] block mt-0.5">
            Moy. {fmtDuration(sessionSummary?.avgSessionDurationSeconds ?? 0)} / session
          </span>
        </div>

        <div className="rounded-xl bg-white border border-[#E2E5F1] p-3">
          <span className="text-[10px] text-[#5E6582] uppercase block">Événements tracés</span>
          <strong className="text-sm font-black text-[#08051B] block mt-1 tabular-nums">
            {analytics?.totalEventsCount ?? 0} actions
          </strong>
          <span className="text-[10px] text-[#0369A1] block mt-0.5 tabular-nums">
            {analytics?.eventsLast24hCount ?? 0} (24h) · {analytics?.eventsLast7dCount ?? 0} (7j)
          </span>
        </div>

        <div className="rounded-xl bg-white border border-[#E2E5F1] p-3">
          <span className="text-[10px] text-[#5E6582] uppercase block">Habitudes pic</span>
          <strong className="text-sm font-black text-[#B45309] block mt-1">
            {analytics?.peakHourLabel || '—'}
          </strong>
          <span className="text-[10px] text-[#5E6582] block mt-0.5">
            Jour favori : {analytics?.mostActiveDayLabel || '—'}
          </span>
        </div>
      </div>

      {/* Sous-navigation claire : Chronologie unifiée | Connexions/Déconnexions | Analyse Comportementale */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-1 rounded-xl bg-white border border-[#E2E5F1]">
        <div className="flex items-center gap-1 flex-wrap">
          {([
            { id: 'TIMELINE', label: `Chronologie complète (${filteredEvents.length})` },
            {
              id: 'TRACKS_AND_COUNTS',
              label: `Titres & Compteurs (${analytics?.topTracksPlayed?.length ?? 0} titres)`,
            },
            { id: 'SESSIONS', label: `Connexions / Déconnexions (${sessions.length})` },
            { id: 'BEHAVIOR', label: 'Analyse d’usage & Heatmaps' },
          ] as const).map((sub) => (
            <button
              key={sub.id}
              type="button"
              data-testid={`admin-history-subtab-${sub.id.toLowerCase()}`}
              onClick={() => setActiveSubView(sub.id)}
              className={`min-h-[34px] px-3 rounded-lg font-bold transition cursor-pointer ${
                activeSubView === sub.id
                  ? 'bg-white text-[#080A0F]'
                  : 'text-[#5E6582] hover:text-[#08051B]'
              }`}
            >
              {sub.label}
            </button>
          ))}
        </div>

        {activeSubView === 'TIMELINE' && (
          <button
            type="button"
            onClick={() => setGroupByDay((v) => !v)}
            className="min-h-[32px] px-2.5 rounded-lg bg-[#EEF0F8] hover:bg-[#E4E7F4] border border-[#E2E5F1] text-[11px] font-bold text-[#2E2A68] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5 text-[#B45309]" />
            <span>{groupByDay ? 'Groupé par jour' : 'Liste linéaire'}</span>
          </button>
        )}
      </div>

      {/* VUE 1 : CHRONOLOGIE UNIFIÉE ULTRA-DÉTAILLÉE */}
      {activeSubView === 'TIMELINE' && (
        <div className="space-y-3">
          {/* Barre de filtres avancés */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#5E6582] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrer par action, écran, morceau, appareil…"
                aria-label="Filtrer la chronologie utilisateur"
                data-testid="admin-history-search-input"
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-[#E2E5F1] text-xs text-[#08051B] placeholder-[#7A829E] focus:outline-none focus:border-[#5448EE]"
              />
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              {(['ALL', 'AUTH', 'AUDIO', 'REACT', 'NAVIGATION', 'ECONOMY', 'SECURITY'] as const).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    data-testid={`admin-history-cat-${cat.toLowerCase()}`}
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-2.5 py-1.5 rounded-lg text-[10.5px] font-bold border transition cursor-pointer ${
                      categoryFilter === cat
                        ? 'bg-amber-400 border-amber-400 text-[#080A0F]'
                        : 'bg-white border-[#E2E5F1] text-[#5E6582] hover:text-[#08051B]'
                    }`}
                  >
                    {cat === 'ALL' ? 'Tout' : CATEGORY_META[cat].label}
                  </button>
                )
              )}
            </div>

            <div className="flex items-center gap-1">
              {(['24H', '7D', '30D', 'ALL'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriodFilter(p)}
                  className={`px-2 py-1.5 rounded-lg text-[10.5px] font-bold border cursor-pointer ${
                    periodFilter === p
                      ? 'bg-white text-[#080A0F] border-white'
                      : 'bg-white border-[#E2E5F1] text-[#5E6582] hover:text-[#08051B]'
                  }`}
                >
                  {p === 'ALL' ? 'Tout' : p}
                </button>
              ))}
            </div>
          </div>

          {filteredEvents.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#E2E5F1] p-8 text-center text-[#5E6582]">
              Aucun événement enregistré pour ces filtres.
            </div>
          ) : groupByDay ? (
            <div className="space-y-4">
              {eventsGroupedByDay.map((group) => (
                <section
                  key={group.dayKey}
                  className="rounded-2xl bg-white border border-[#E2E5F1] overflow-hidden"
                >
                  <div className="px-4 py-2.5 bg-[#F4F5FA] border-b border-[#E2E5F1] flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-[#B45309] capitalize">
                      {group.heading}
                    </span>
                    <span className="text-[10px] text-[#5E6582] tabular-nums">
                      {group.items.length} action(s)
                    </span>
                  </div>
                  <ul className="divide-y divide-[#E8EBF5]">
                    {group.items.map((ev) => {
                      const meta = CATEGORY_META[ev.category];
                      return (
                        <li
                          key={ev.id}
                          className="px-4 py-2.5 flex flex-wrap items-start justify-between gap-2 hover:bg-[#F4F5FA]"
                        >
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <span
                              className={`mt-0.5 px-2 py-0.5 rounded-md border text-[10px] font-bold inline-flex items-center gap-1 shrink-0 ${meta.badgeCls}`}
                            >
                              {meta.icon}
                              <span>{meta.label}</span>
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-[#3F445C] leading-snug">{ev.label}</p>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-[#5E6582] mt-0.5">
                                {ev.screenName && <span>Écran : {ev.screenName}</span>}
                                {ev.targetLabel && <span>Cible : {ev.targetLabel}</span>}
                                {ev.deviceLabel && <span>Appareil : {ev.deviceLabel}</span>}
                              </div>
                            </div>
                          </div>
                          <span className="text-[10.5px] text-[#5E6582] tabular-nums shrink-0">
                            {new Date(ev.createdAtIso).toLocaleTimeString('fr-FR', {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            })}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-[#E2E5F1] overflow-hidden">
              <ul className="divide-y divide-[#E8EBF5]">
                {filteredEvents.map((ev) => {
                  const meta = CATEGORY_META[ev.category];
                  return (
                    <li key={ev.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold inline-flex items-center gap-1 shrink-0 ${meta.badgeCls}`}
                        >
                          {meta.icon}
                          <span>{meta.label}</span>
                        </span>
                        <span className="text-xs font-bold text-[#08051B] truncate">{ev.label}</span>
                        {ev.screenName && (
                          <span className="text-[10px] text-[#5E6582] shrink-0">[{ev.screenName}]</span>
                        )}
                      </div>
                      <span className="text-[10px] text-[#5E6582] tabular-nums shrink-0">
                        {fmtExact(ev.createdAtIso)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* VUE 2 : TABLEAU COMPLET CONNEXIONS & DÉCONNEXIONS */}
      {activeSubView === 'SESSIONS' && (
        <div className="rounded-2xl bg-white border border-[#E2E5F1] overflow-x-auto">
          {sessions.length === 0 ? (
            <div className="p-8 text-center text-[#5E6582]">
              Aucune session enregistrée pour cet utilisateur.
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-[#E2E5F1] text-[10px] uppercase text-[#5E6582] bg-[#F4F5FA]">
                  <th className="py-2.5 px-3">Statut</th>
                  <th className="py-2.5 px-3">Connexion</th>
                  <th className="py-2.5 px-3">Déconnexion</th>
                  <th className="py-2.5 px-3">Durée</th>
                  <th className="py-2.5 px-3">Motif sortie</th>
                  <th className="py-2.5 px-3">Appareil &amp; OS</th>
                  <th className="py-2.5 px-3">Zone / IP</th>
                  <th className="py-2.5 px-3 text-right">Titres</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EBF5]">
                {sessions.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F4F5FA]">
                    <td className="py-2.5 px-3">
                      <PresenceIndicatorLed isOnline={s.isOnlineNow} showLabel size="sm" />
                    </td>
                    <td className="py-2.5 px-3 tabular-nums text-[#08051B] font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <LogIn className="w-3 h-3 text-[#0D9488]" />
                        {fmtExact(s.connectedAtIso)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 tabular-nums text-[#2E2A68]">
                      {s.isOnlineNow ? (
                        <span className="text-[#0F766E] font-bold">En cours</span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <LogOut className="w-3 h-3 text-[#E0285A]" />
                          {fmtExact(s.disconnectedAtIso)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums font-bold text-[#B45309]">
                      {fmtDuration(s.durationSeconds)}
                    </td>
                    <td className="py-2.5 px-3 text-[#2E2A68]">
                      {fmtDisconnectReason(s.disconnectReason)}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="inline-flex items-center gap-1.5 text-[#08051B] font-semibold">
                        {s.deviceType === 'MOBILE' ? (
                          <Smartphone className="w-3.5 h-3.5 text-[#0284C7]" />
                        ) : s.deviceType === 'TABLET' ? (
                          <Tablet className="w-3.5 h-3.5 text-[#0284C7]" />
                        ) : (
                          <Monitor className="w-3.5 h-3.5 text-[#0284C7]" />
                        )}
                        <span>{s.deviceLabel}</span>
                      </div>
                      <span className="block text-[10px] text-[#5E6582]">
                        {s.osName} · {s.browserName}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-[#5E6582]">
                      <span className="block text-[#08051B]">{s.geoLabel}</span>
                      <span className="text-[10px]">{s.ipMasked}</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-[#08051B] tabular-nums">
                      {s.tracksPlayedCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* VUE 2B : TITRES ÉCOUTÉS (×N) & RÉCAPITULATIF EXHAUSTIF DES ACTIONS */}
      {activeSubView === 'TRACKS_AND_COUNTS' && analytics && (
        <div data-testid="admin-history-tracks-counts-view" className="space-y-4">
          {/* Tableau 1 : Chansons écoutées par cet utilisateur (titre, artiste, nombre d'écoutes, première & dernière écoute) */}
          <div className="rounded-2xl bg-white border border-[#E2E5F1] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E5F1] flex flex-wrap items-center justify-between gap-2 bg-[#F4F5FA]">
              <h4 className="text-xs font-extrabold text-[#2E2A68] inline-flex items-center gap-1.5">
                <Headphones className="w-3.5 h-3.5 text-[#0D9488]" />
                <span>Chansons écoutées par {userName}</span>
              </h4>
              <span className="text-[10.5px] text-[#0F766E] font-bold tabular-nums">
                {analytics.totalTracksListenedCount ?? 0} écoute(s) · {analytics.uniqueTracksListenedCount ?? 0} titre(s) distinct(s)
              </span>
            </div>
            {(analytics.topTracksPlayed?.length ?? 0) === 0 ? (
              <div className="p-6 text-center text-xs text-[#5E6582]">
                Aucune écoute audio détaillée encore enregistrée pour cet utilisateur.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-[#E2E5F1] text-[10px] uppercase text-[#5E6582] bg-white/[0.015]">
                      <th className="py-2.5 px-3">Chanson &amp; Artiste</th>
                      <th className="py-2.5 px-3 text-right">Nb d&apos;écoutes</th>
                      <th className="py-2.5 px-3 text-right">Validées (30s+)</th>
                      <th className="py-2.5 px-3 text-right">Temps cumulé</th>
                      <th className="py-2.5 px-3">Première écoute</th>
                      <th className="py-2.5 px-3">Dernière écoute</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EBF5]">
                    {analytics.topTracksPlayed.map((tr) => (
                      <tr key={tr.trackId} className="hover:bg-[#F4F5FA]">
                        <td className="py-2.5 px-3">
                          <span className="block text-[#08051B] font-bold">{tr.trackTitle}</span>
                          <span className="block text-[10px] text-[#5E6582]">{tr.artistName}</span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-black text-[#B45309] tabular-nums">
                          ×{tr.playCount}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-[#0F766E] tabular-nums">
                          {tr.validatedStreamsCount}
                        </td>
                        <td className="py-2.5 px-3 text-right text-[#2E2A68] tabular-nums">
                          {tr.totalListenedSeconds > 0 ? fmtDuration(tr.totalListenedSeconds) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-[#5E6582] tabular-nums">
                          {fmtExact(tr.firstPlayedAtIso)}
                        </td>
                        <td className="py-2.5 px-3 text-[#08051B] font-semibold tabular-nums">
                          {fmtExact(tr.lastPlayedAtIso)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Tableau 2 : Toutes les actions effectuées ("a fait Z chose, tant de fois, à telle heure") */}
          <div className="rounded-2xl bg-white border border-[#E2E5F1] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E5F1] flex flex-wrap items-center justify-between gap-2 bg-[#F4F5FA]">
              <h4 className="text-xs font-extrabold text-[#2E2A68] inline-flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#B45309]" />
                <span>Compteur complet de toutes les actions réalisées</span>
              </h4>
              <span className="text-[10.5px] text-[#B45309] font-bold tabular-nums">
                {analytics.actionCountsTable?.length ?? 0} type(s) d&apos;action
              </span>
            </div>
            {(analytics.actionCountsTable?.length ?? 0) === 0 ? (
              <div className="p-6 text-center text-xs text-[#5E6582]">
                Aucune action cumulée pour le moment.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-[#E2E5F1] text-[10px] uppercase text-[#5E6582] bg-white/[0.015]">
                      <th className="py-2.5 px-3">Catégorie</th>
                      <th className="py-2.5 px-3">Action / Type</th>
                      <th className="py-2.5 px-3 text-right">Occurrences</th>
                      <th className="py-2.5 px-3">Première fois</th>
                      <th className="py-2.5 px-3">Dernière fois</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EBF5]">
                    {analytics.actionCountsTable.map((act) => (
                      <tr key={act.eventType} className="hover:bg-[#F4F5FA]">
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${CATEGORY_META[act.category].badgeCls}`}
                          >
                            {CATEGORY_META[act.category].icon}
                            <span>{CATEGORY_META[act.category].label}</span>
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="block text-[#08051B] font-semibold">{act.label}</span>
                          <span className="block text-[10px] text-[#5E6582]">{act.eventType}</span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-black text-[#B45309] tabular-nums">
                          ×{act.count}
                        </td>
                        <td className="py-2.5 px-3 text-[#5E6582] tabular-nums">
                          {fmtExact(act.firstAtIso)}
                        </td>
                        <td className="py-2.5 px-3 text-[#08051B] font-semibold tabular-nums">
                          {fmtExact(act.lastAtIso)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VUE 3 : ANALYSE D'USAGE, HEATMAP 24H, JOURS & TOP ÉCRANS */}
      {activeSubView === 'BEHAVIOR' && analytics && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Répartition par catégorie */}
          <div className="rounded-2xl bg-white border border-[#E2E5F1] p-4 space-y-3">
            <h4 className="text-xs font-extrabold text-[#2E2A68] flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-[#B45309]" />
              <span>Comment cet utilisateur utilise DROP</span>
            </h4>
            <div className="space-y-2">
              {(Object.keys(CATEGORY_META) as ActivityEventCategory[]).map((cat) => {
                const count = analytics.categoryCounts[cat] || 0;
                const pct =
                  analytics.totalEventsCount > 0
                    ? Math.round((count / analytics.totalEventsCount) * 100)
                    : 0;
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[#2E2A68] inline-flex items-center gap-1.5">
                        {CATEGORY_META[cat].icon}
                        <span>{CATEGORY_META[cat].label}</span>
                      </span>
                      <span className="text-[#5E6582] tabular-nums">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#EEF0F8] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-400"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Heatmap 24 heures + Jours de la semaine */}
          <div className="rounded-2xl bg-white border border-[#E2E5F1] p-4 space-y-4">
            <div className="space-y-2">
              <h4 className="text-xs font-extrabold text-[#2E2A68] flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>Activité par heure (00h – 23h)</span>
                </span>
                <span className="text-[10.5px] text-[#B45309]">Pic : {analytics.peakHourLabel}</span>
              </h4>
              <div className="grid grid-cols-24 gap-1 items-end h-20 pt-2">
                {analytics.hourlyDistribution24h.map((val, hour) => (
                  <div key={hour} className="flex flex-col items-center gap-1 h-full justify-end">
                    <div
                      title={`${String(hour).padStart(2, '0')}h : ${val} action(s)`}
                      className={`w-full rounded-t ${val > 0 ? 'bg-emerald-400' : 'bg-[#EEF0F8]'}`}
                      style={{ height: `${Math.max(8, Math.round((val / maxHour) * 100))}%` }}
                    />
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between text-[9.5px] text-[#5E6582]">
                <span>00h</span>
                <span>06h</span>
                <span>12h</span>
                <span>18h</span>
                <span>23h</span>
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-[#E2E5F1]">
              <span className="text-[10.5px] font-bold text-[#5E6582]">
                Répartition par jour de la semaine
              </span>
              <div className="grid grid-cols-7 gap-1.5">
                {analytics.weekdayDistribution7d.map((val, idx) => (
                  <div
                    key={WEEKDAY_SHORT[idx]}
                    className="rounded-lg bg-[#F4F5FA] border border-[#E2E5F1] p-1.5 text-center"
                  >
                    <span className="block text-[9.5px] text-[#5E6582]">{WEEKDAY_SHORT[idx]}</span>
                    <strong className="block text-xs font-black text-[#08051B] tabular-nums mt-0.5">
                      {val}
                    </strong>
                    <div className="h-1 rounded-full bg-[#EEF0F8] mt-1 overflow-hidden">
                      <div
                        className="h-full bg-sky-400"
                        style={{ width: `${Math.round((val / maxDay) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Top Écrans & Top Actions */}
          <div className="rounded-2xl bg-white border border-[#E2E5F1] p-4 space-y-2.5 lg:col-span-2">
            <h4 className="text-xs font-extrabold text-[#2E2A68]">
              Écrans &amp; fonctionnalités les plus utilisés
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="text-[10.5px] font-bold text-[#5E6582]">Top Écrans</span>
                {analytics.topScreens.length === 0 ? (
                  <p className="text-[11px] text-[#5E6582]">Aucune donnée d&apos;écran encore enregistrée.</p>
                ) : (
                  analytics.topScreens.map((sc) => (
                    <div
                      key={sc.screenName}
                      className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#F4F5FA] border border-[#E2E5F1]"
                    >
                      <span className="font-bold text-[#08051B] truncate">{sc.screenName}</span>
                      <span className="text-[#0F766E] font-bold tabular-nums">{sc.visits} visites</span>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-1.5">
                <span className="text-[10.5px] font-bold text-[#5E6582]">Actions dominantes</span>
                {analytics.topFeatures.length === 0 ? (
                  <p className="text-[11px] text-[#5E6582]">Aucune action granulaire enregistrée.</p>
                ) : (
                  analytics.topFeatures.map((ft) => (
                    <div
                      key={ft.eventType}
                      className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#F4F5FA] border border-[#E2E5F1]"
                    >
                      <span className="font-bold text-[#08051B] truncate pr-2">{ft.label}</span>
                      <span className="text-[#B45309] font-bold tabular-nums shrink-0">×{ft.count}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
