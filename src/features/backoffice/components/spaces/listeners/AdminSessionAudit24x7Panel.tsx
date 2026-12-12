import React, { useCallback, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Clock,
  Download,
  Flame,
  LogIn,
  LogOut,
  Monitor,
  RefreshCw,
  Search,
  Smartphone,
  Tablet,
} from 'lucide-react';
import { useAdminRealtimePresence } from '../../../hooks/useAdminRealtimePresence';
import {
  resolveUserOnlinePresence,
  type AdminPresenceSnapshot,
} from '../../../../../shared/services/realtimePresence.service';
import type { SessionDisconnectReason } from '../../../../../shared/services/sessionAuditClient.service';
import { AdminPanelSkeleton } from '../../../../../shared/ui/DropSkeleton';
import { PresenceIndicatorLed } from '../../../../../shared/ui/PresenceIndicatorLed';

export interface AdminSessionAudit24x7PanelProps {
  /** Si défini, restreint le journal et les métriques à un seul utilisateur (Fiche 360°). */
  filterUserId?: string;
  livePresence?: AdminPresenceSnapshot & { loading?: boolean };
  onSelectUser?: (userId: string) => void;
}

function formatExactDateTimeFr(iso: string | null): string {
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

function formatDurationCompact(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

function formatDisconnectReasonFr(reason: SessionDisconnectReason): string {
  switch (reason) {
    case 'ACTIVE':
      return 'Session active';
    case 'LOGOUT':
      return 'Déconnexion manuelle';
    case 'TAB_CLOSED':
      return 'Fermeture onglet / app';
    case 'HANDOVER':
      return 'Relais d’appareil';
    case 'REVOKED':
      return 'Révoquée Admin';
    case 'TIMEOUT':
    default:
      return 'Fin d’activité (timeout)';
  }
}

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? '');
  const guarded = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${guarded.replace(/"/g, '""')}"`;
}

const TIER_STYLES: Record<
  'ELIGIBLE_DIAMANT' | 'ELIGIBLE_OR' | 'ELIGIBLE_ARGENT' | 'EN_PROGRESSION',
  { label: string; cls: string }
> = {
  ELIGIBLE_DIAMANT: {
    label: 'Éligible Diamant',
    cls: 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200',
  },
  ELIGIBLE_OR: {
    label: 'Éligible Or',
    cls: 'bg-amber-500/15 border-amber-400/40 text-amber-200',
  },
  ELIGIBLE_ARGENT: {
    label: 'Éligible Argent',
    cls: 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200',
  },
  EN_PROGRESSION: {
    label: 'En progression',
    cls: 'bg-white/[0.05] border-white/15 text-[#A3A9BA]',
  },
};

export const AdminSessionAudit24x7Panel: React.FC<AdminSessionAudit24x7PanelProps> = ({
  filterUserId,
  livePresence: externalLivePresence,
  onSelectUser,
}) => {
  const internalLivePresence = useAdminRealtimePresence(externalLivePresence ? undefined : filterUserId);
  const livePresence = externalLivePresence || internalLivePresence;
  const overview = livePresence.overview;
  const loading = Boolean(externalLivePresence ? false : internalLivePresence.loading) && !overview;
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ONLINE' | 'REWARD_ELIGIBLE'>('ALL');
  const [selectedLogUserId, setSelectedLogUserId] = useState<string>(filterUserId || 'ALL');

  const loadData = useCallback(async () => {
    setRefreshing(true);
    try {
      await livePresence.refreshNow();
    } finally {
      setRefreshing(false);
    }
  }, [livePresence]);

  const enrichedSummaries = useMemo(() => {
    if (!overview) return [];
    return overview.userSummaries.map((u) => {
      const liveRec = resolveUserOnlinePresence(
        { id: u.userId, email: u.userEmail },
        livePresence
      );
      const isOnlineNow = liveRec ? liveRec.isOnline : u.isOnlineNow;
      return { ...u, isOnlineNow };
    });
  }, [overview, livePresence]);

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedSummaries.filter((u) => {
      if (filterUserId && u.userId !== filterUserId) return false;
      if (statusFilter === 'ONLINE' && !u.isOnlineNow) return false;
      if (statusFilter === 'REWARD_ELIGIBLE' && u.rewardEligibilityTier === 'EN_PROGRESSION') {
        return false;
      }
      if (!q) return true;
      return (
        u.userName.toLowerCase().includes(q) ||
        (u.userEmail || '').toLowerCase().includes(q) ||
        u.userId.toLowerCase().includes(q) ||
        u.lastDeviceLabel.toLowerCase().includes(q)
      );
    });
  }, [enrichedSummaries, filterUserId, searchQuery, statusFilter]);

  const filteredSessions = useMemo(() => {
    if (!overview) return [];
    const targetUid = filterUserId || (selectedLogUserId !== 'ALL' ? selectedLogUserId : null);
    const q = searchQuery.trim().toLowerCase();
    return overview.recentSessions.filter((s) => {
      if (targetUid && s.userId !== targetUid) return false;
      const liveRec = resolveUserOnlinePresence(
        { id: s.userId, email: s.userEmail },
        livePresence
      );
      const effectiveOnline = s.isOnlineNow && (liveRec ? liveRec.isOnline : true);
      if (statusFilter === 'ONLINE' && !effectiveOnline) return false;
      if (!q) return true;
      return (
        (s.userName || '').toLowerCase().includes(q) ||
        (s.userEmail || '').toLowerCase().includes(q) ||
        s.deviceLabel.toLowerCase().includes(q) ||
        s.geoLabel.toLowerCase().includes(q)
      );
    });
  }, [overview, livePresence, filterUserId, selectedLogUserId, statusFilter, searchQuery]);

  const handleExportCsv = () => {
    if (!overview) return;
    const headers = [
      'Session ID',
      'Utilisateur',
      'Email',
      'Statut',
      'Heure Connexion',
      'Heure Deconnexion',
      'Duree (s)',
      'Motif Fin',
      'Appareil',
      'OS',
      'Navigateur',
      'Zone',
      'Titres Ecoutes',
    ];
    const rows = filteredSessions.map((s) => [
      s.id,
      s.userName || s.userId,
      s.userEmail || '',
      s.isOnlineNow ? 'EN_LIGNE' : 'DECONNECTE',
      formatExactDateTimeFr(s.connectedAtIso),
      s.isOnlineNow ? 'En cours' : formatExactDateTimeFr(s.disconnectedAtIso),
      s.durationSeconds,
      formatDisconnectReasonFr(s.disconnectReason),
      s.deviceLabel,
      s.osName,
      s.browserName,
      s.geoLabel,
      s.tracksPlayedCount,
    ]);
    const csv = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(';')).join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `drop-audit-connexions-24x7-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !overview) {
    return <AdminPanelSkeleton />;
  }

  return (
    <div className="space-y-4 font-mono text-xs">
      {/* En-tête + Contrôles 24/7 */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#0D1017] border border-white/[0.08]">
        <div>
          <div className="flex items-center gap-2">
            <PresenceIndicatorLed isOnline={livePresence.onlineCount > 0} size="sm" />
            <h3 className="text-sm font-extrabold text-[#F8FAFC]">
              Supervision 24/7 — Connexions, Déconnexions &amp; Programme Récompenses
            </h3>
          </div>
          <p className="text-[11px] text-[#A3A9BA] mt-0.5">
            Témoin lumineux temps réel (WebSocket + Postgres), horodatage exact à la seconde (login, heartbeat 15s, fermeture onglet/logout).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={refreshing}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-white font-bold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!overview || filteredSessions.length === 0}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-amber-200 font-bold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Temps Réel 24/7 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-[#0D1017] border border-emerald-500/25">
          <span className="text-[10px] uppercase text-emerald-300 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5" />
            En ligne maintenant
          </span>
          <strong className="text-2xl font-black text-white block mt-1 tabular-nums">
            {Math.max(livePresence.onlineCount, overview?.onlineUsersCount ?? 0)}
          </strong>
          <span className="text-[10px] text-[#A3A9BA]">
            {livePresence.realtimeConnected ? 'Temps réel Supabase actif' : `${overview?.activeSessionsCount ?? 0} session(s) active(s) (≤ 45s)`}
          </span>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#0D1017] border border-white/[0.08]">
          <span className="text-[10px] uppercase text-[#A3A9BA] flex items-center gap-1.5">
            <LogIn className="w-3.5 h-3.5 text-sky-400" />
            Connexions aujourd’hui
          </span>
          <strong className="text-2xl font-black text-white block mt-1 tabular-nums">
            {overview?.sessionsTodayCount ?? 0}
          </strong>
          <span className="text-[10px] text-[#A3A9BA]">
            {overview?.totalSessionsLogged ?? 0} au total dans le journal
          </span>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#0D1017] border border-white/[0.08]">
          <span className="text-[10px] uppercase text-[#A3A9BA] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            Durée moy. / session
          </span>
          <strong className="text-2xl font-black text-white block mt-1 tabular-nums">
            {formatDurationCompact(overview?.avgSessionDurationSeconds ?? 0)}
          </strong>
          <span className="text-[10px] text-[#A3A9BA]">Présence mesurée réelle</span>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#0D1017] border border-amber-400/25">
          <span className="text-[10px] uppercase text-amber-300 flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5" />
            Éligibles récompenses
          </span>
          <strong className="text-2xl font-black text-amber-300 block mt-1 tabular-nums">
            {overview?.rewardEligibleUsersCount ?? 0}
          </strong>
          <span className="text-[10px] text-[#A3A9BA]">Argent / Or / Diamant</span>
        </div>
      </div>

      {/* Filtres */}
      {!filterUserId && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-[#A3A9BA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un utilisateur, email, appareil ou ville..."
              aria-label="Rechercher dans le journal 24/7"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-white placeholder-[#A3A9BA]/70 focus:outline-none focus:border-amber-400"
            />
          </div>
          {(
            [
              { id: 'ALL', label: 'Tous' },
              { id: 'ONLINE', label: 'En ligne 24/7' },
              { id: 'REWARD_ELIGIBLE', label: 'Éligibles Récompenses' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-2 rounded-xl font-bold border cursor-pointer transition ${
                statusFilter === f.id
                  ? 'bg-[#DE1B34] border-[#DE1B34] text-white'
                  : 'bg-[#07090E] border-white/10 text-[#A3A9BA] hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {/* Tableau Synthèse Utilisateurs & Données Récompenses */}
      <div className="rounded-2xl bg-[#0D1017] border border-white/[0.08] overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2">
          <h4 className="font-extrabold text-white">
            Profils d’assiduité &amp; Éligibilité Récompenses ({filteredSummaries.length})
          </h4>
          {selectedLogUserId !== 'ALL' && !filterUserId && (
            <button
              type="button"
              onClick={() => setSelectedLogUserId('ALL')}
              className="text-[11px] text-amber-300 hover:underline cursor-pointer"
            >
              Afficher le journal de tous les utilisateurs
            </button>
          )}
        </div>

        {filteredSummaries.length === 0 ? (
          <div className="p-6 text-center text-[#A3A9BA]">
            Aucune session enregistrée pour ce filtre. Les connexions s’affichent en direct dès qu’un membre ouvre DROP.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-[10px] uppercase text-[#A3A9BA] bg-[#07090E]/70">
                  <th className="py-2.5 px-3">Membre &amp; Statut</th>
                  <th className="py-2.5 px-3">Dernière Connexion</th>
                  <th className="py-2.5 px-3">Dernière Déconnexion</th>
                  <th className="py-2.5 px-3">Présence (7j / Total)</th>
                  <th className="py-2.5 px-3">Série &amp; Créneau</th>
                  <th className="py-2.5 px-3">Score Fidélité</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filteredSummaries.map((u) => {
                  const tier = TIER_STYLES[u.rewardEligibilityTier];
                  return (
                    <tr
                      key={u.userId}
                      className="cv-auto-row hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <PresenceIndicatorLed
                            isOnline={u.isOnlineNow}
                            size="sm"
                            title={u.isOnlineNow ? 'Connecté en direct' : 'Déconnecté'}
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-white truncate max-w-[170px]">
                              {u.userName}
                            </p>
                            <p className="text-[10px] text-[#A3A9BA] truncate max-w-[170px]">
                              {u.userEmail || u.userId}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 tabular-nums text-emerald-300">
                        {formatExactDateTimeFr(u.lastConnectedAtIso)}
                      </td>
                      <td className="py-2.5 px-3 tabular-nums">
                        {u.isOnlineNow ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[10px] font-bold">
                            Connecté en direct
                          </span>
                        ) : (
                          <div>
                            <span className="text-zinc-200 block">
                              {formatExactDateTimeFr(u.lastDisconnectedAtIso)}
                            </span>
                            <span className="text-[10px] text-[#A3A9BA]">
                              {formatDisconnectReasonFr(u.lastDisconnectReason)}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 tabular-nums">
                        <span className="text-white font-bold block">
                          {formatDurationCompact(u.totalActiveSecondsLast7Days)} (7j)
                        </span>
                        <span className="text-[10px] text-[#A3A9BA]">
                          Total : {formatDurationCompact(u.totalActiveSecondsAllTime)} · {u.totalSessionsCount} sess.
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                          <Flame className="w-3.5 h-3.5" />
                          {u.currentStreakDays}j (rec. {u.bestStreakDays}j)
                        </span>
                        <span className="text-[10px] text-[#A3A9BA] block">
                          {u.favoriteTimeSlotLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-black text-white tabular-nums">
                            {u.loyaltyScore}/100
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${tier.cls}`}
                          >
                            {tier.label}
                          </span>
                        </div>
                        <span className="text-[10px] text-[#A3A9BA] block mt-0.5 max-w-[210px] truncate">
                          {u.recommendedRewardNote}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {!filterUserId && (
                            <button
                              type="button"
                              onClick={() => setSelectedLogUserId(u.userId)}
                              className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white text-[10.5px] font-bold cursor-pointer transition"
                            >
                              Historique
                            </button>
                          )}
                          {onSelectUser && (
                            <button
                              type="button"
                              onClick={() => onSelectUser(u.userId)}
                              className="px-2.5 py-1 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/30 text-amber-200 text-[10.5px] font-bold cursor-pointer transition"
                            >
                              Fiche 360°
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Journal Chronologique Détaillé 24/7 */}
      <div className="rounded-2xl bg-[#0D1017] border border-white/[0.08] overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2">
          <h4 className="font-extrabold text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-400" />
            <span>
              Journal horodaté des connexions &amp; déconnexions ({filteredSessions.length})
            </span>
          </h4>
        </div>

        {filteredSessions.length === 0 ? (
          <div className="p-6 text-center text-[#A3A9BA]">
            Aucun événement de session dans cet historique.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06] max-h-[420px] overflow-y-auto">
            {filteredSessions.map((s) => {
              const DeviceIcon =
                s.deviceType === 'MOBILE'
                  ? Smartphone
                  : s.deviceType === 'TABLET'
                    ? Tablet
                    : Monitor;
              return (
                <div
                  key={s.id}
                  className="cv-auto-row p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-white/[0.02]"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0 text-[#CBD5E1]">
                      <DeviceIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <PresenceIndicatorLed
                          isOnline={
                            s.isOnlineNow &&
                            (resolveUserOnlinePresence(
                              { id: s.userId, email: s.userEmail },
                              livePresence
                            )?.isOnline ?? true)
                          }
                          size="sm"
                        />
                        <span className="font-bold text-white truncate">
                          {s.userName || s.userEmail || s.userId}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold border ${
                            s.isOnlineNow &&
                            (resolveUserOnlinePresence(
                              { id: s.userId, email: s.userEmail },
                              livePresence
                            )?.isOnline ?? true)
                              ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                              : 'bg-white/[0.05] border-white/10 text-[#A3A9BA]'
                          }`}
                        >
                          {s.isOnlineNow &&
                          (resolveUserOnlinePresence(
                            { id: s.userId, email: s.userEmail },
                            livePresence
                          )?.isOnline ?? true)
                            ? 'EN LIGNE'
                            : formatDisconnectReasonFr(s.disconnectReason)}
                        </span>
                      </div>
                      <p className="text-[10.5px] text-[#A3A9BA] truncate mt-0.5">
                        {s.deviceLabel} • {s.osName} / {s.browserName} • {s.geoLabel}
                        {s.networkType ? ` • ${s.networkType.toUpperCase()}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] tabular-nums shrink-0">
                    <div className="flex items-center gap-1 text-emerald-300">
                      <LogIn className="w-3.5 h-3.5" />
                      <span>{formatExactDateTimeFr(s.connectedAtIso)}</span>
                    </div>
                    <div className="flex items-center gap-1 text-rose-300">
                      <LogOut className="w-3.5 h-3.5" />
                      <span>
                        {s.isOnlineNow ? 'En cours' : formatExactDateTimeFr(s.disconnectedAtIso)}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded-lg bg-white/[0.06] text-amber-200 font-bold">
                      {formatDurationCompact(s.durationSeconds)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
