import React, { useState, useMemo } from 'react';
import {
  Users,
  Search,
  CheckCircle2,
  ChevronRight,
  LayoutGrid,
  List,
  SlidersHorizontal,
  Plus,
} from 'lucide-react';
import { motion } from 'motion/react';
import { SPRING_SNAPPY } from '../../../shared/ui/springMotion';
import type { AppUser } from '../../../shared/types/domain.types';
import { formatLongDuration } from '../../../shared/utils/mediaFormatters';
import { RankBadge } from '../../../shared/ui/RankBadge';
import {
  DropVerifiedBlueBadge,
  hasDropBlueBadge,
} from '../../../shared/ui/PremiumIcons';
import { PresenceIndicatorLed } from '../../../shared/ui/PresenceIndicatorLed';
import {
  resolveUserOnlinePresence,
  type AdminPresenceSnapshot,
} from '../../../shared/services/realtimePresence.service';

export interface AdminUsersDirectoryProps {
  users: AppUser[];
  livePresence?: AdminPresenceSnapshot;
  onSelectUser: (userId: string) => void;
  onSaveAndSyncAll: (sectionLabel?: string) => void;
}

type UserDirectoryFilter = 'ALL' | 'ONLINE_NOW' | 'ACTIVE_PASS' | 'FREEMIUM' | 'TOP_LISTENERS';
type UserSortKey = 'ONLINE_FIRST' | 'LISTEN_TIME' | 'NAME' | 'PLAYS';
type UserViewMode = 'GRID' | 'TABLE';

export const AdminUsersDirectory: React.FC<AdminUsersDirectoryProps> = ({
  users,
  livePresence,
  onSelectUser,
  onSaveAndSyncAll,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<UserDirectoryFilter>('ALL');
  const [sortKey, setSortKey] = useState<UserSortKey>('ONLINE_FIRST');
  const [viewMode, setViewMode] = useState<UserViewMode>('GRID');

  // Fusionne les utilisateurs locaux avec ceux détectés en direct sur Supabase / Audit 24/7
  const mergedUsers = useMemo(() => {
    const byId = new Map<string, AppUser>();
    const knownEmails = new Set<string>();

    for (const u of users) {
      byId.set(u.id, u);
      if (u.email) knownEmails.add(u.email.toLowerCase());
    }

    if (livePresence?.overview) {
      for (const sum of livePresence.overview.userSummaries) {
        const emailLower = sum.userEmail?.toLowerCase();
        if (byId.has(sum.userId) || (emailLower && knownEmails.has(emailLower))) continue;
        byId.set(sum.userId, {
          id: sum.userId,
          name: sum.userName || sum.userEmail?.split('@')[0] || 'Auditeur',
          email: sum.userEmail || '',
          role: 'USER',
          plan: 'FREE',
          joinedAt: sum.lastConnectedAtIso || new Date().toISOString(),
          avatar: '',
          totalLikes: 0,
          totalListenSeconds: sum.totalActiveSecondsAllTime,
          totalValidatedPlays: sum.tracksPlayedTotal,
          totalLoops: 0,
          trackStats: {},
        });
        if (emailLower) knownEmails.add(emailLower);
      }
    }

    for (const [uid, rec] of livePresence?.byUserId.entries() || []) {
      const emailLower = rec.userEmail?.toLowerCase();
      if (byId.has(uid) || (emailLower && knownEmails.has(emailLower))) continue;
      byId.set(uid, {
        id: uid,
        name: rec.userName || rec.userEmail?.split('@')[0] || 'Auditeur connecté',
        email: rec.userEmail || '',
        role: 'USER',
        plan: 'FREE',
        joinedAt: rec.lastSeenAtIso || new Date().toISOString(),
        avatar: '',
        totalLikes: 0,
        totalListenSeconds: 0,
        totalValidatedPlays: 0,
        totalLoops: 0,
        trackStats: {},
      });
    }

    return Array.from(byId.values());
  }, [users, livePresence]);

  const isUserOnline = (u: AppUser): boolean => {
    return Boolean(resolveUserOnlinePresence(u, livePresence)?.isOnline);
  };

  const formatLastSeenHint = (u: AppUser): string => {
    const rec = resolveUserOnlinePresence(u, livePresence);
    if (!rec) return 'Hors ligne';
    if (rec.isOnline) {
      return rec.deviceLabel ? `En ligne · ${rec.deviceLabel}` : 'Connecté en direct';
    }
    if (rec.lastSeenAtIso) {
      const d = new Date(rec.lastSeenAtIso);
      if (!Number.isNaN(d.getTime())) {
        return `Déconnecté · ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
      }
    }
    return 'Hors ligne';
  };

  const filterCounts = useMemo(() => {
    return {
      ALL: mergedUsers.length,
      ONLINE_NOW: mergedUsers.filter((u) => Boolean(resolveUserOnlinePresence(u, livePresence)?.isOnline)).length,
      ACTIVE_PASS: mergedUsers.filter((u) => u.plan === 'PRO' || u.activeSubscriptionPass).length,
      FREEMIUM: mergedUsers.filter((u) => u.plan !== 'PRO' && !u.activeSubscriptionPass).length,
      TOP_LISTENERS: mergedUsers.filter((u) => u.totalListenSeconds > 300).length,
    };
  }, [mergedUsers, livePresence]);

  const filteredUsers = useMemo(() => {
    let list = [...mergedUsers];

    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.id.toLowerCase().includes(q)
      );
    }

    if (filter === 'ONLINE_NOW') {
      list = list.filter((u) => Boolean(resolveUserOnlinePresence(u, livePresence)?.isOnline));
    } else if (filter === 'ACTIVE_PASS') {
      list = list.filter((u) => u.plan === 'PRO' || u.activeSubscriptionPass);
    } else if (filter === 'FREEMIUM') {
      list = list.filter((u) => u.plan !== 'PRO' && !u.activeSubscriptionPass);
    } else if (filter === 'TOP_LISTENERS') {
      list = list.filter((u) => u.totalListenSeconds > 300);
    }

    if (sortKey === 'ONLINE_FIRST') {
      list.sort((a, b) => {
        const aOn = resolveUserOnlinePresence(a, livePresence)?.isOnline ? 1 : 0;
        const bOn = resolveUserOnlinePresence(b, livePresence)?.isOnline ? 1 : 0;
        if (bOn !== aOn) return bOn - aOn;
        return b.totalListenSeconds - a.totalListenSeconds;
      });
    } else if (sortKey === 'LISTEN_TIME') {
      list.sort((a, b) => b.totalListenSeconds - a.totalListenSeconds);
    } else if (sortKey === 'NAME') {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortKey === 'PLAYS') {
      list.sort((a, b) => b.totalValidatedPlays - a.totalValidatedPlays);
    }

    return list;
  }, [mergedUsers, livePresence, search, filter, sortKey]);

  return (
    <div className="flex-1 w-full bg-[#0D1017] border border-white/[0.08] rounded-2xl p-4 overflow-y-auto flex flex-col gap-3 font-mono">
      {/* 1. Header & Témoin Temps Réel */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/[0.08]">
        <div>
          <h3 className="text-sm font-black text-[#F8FAFC] flex items-center gap-2 flex-wrap">
            <Users className="w-4 h-4 text-[#DE1B34]" />
            <span>Classement &amp; Télémétrie des Auditeurs ({mergedUsers.length})</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#07090E] border border-white/10 text-[10.5px] font-bold">
              <PresenceIndicatorLed isOnline={filterCounts.ONLINE_NOW > 0} size="sm" />
              <span className={filterCounts.ONLINE_NOW > 0 ? 'text-emerald-300' : 'text-[#A3A9BA]'}>
                {filterCounts.ONLINE_NOW} connecté{filterCounts.ONLINE_NOW > 1 ? 's' : ''} en direct
              </span>
            </span>
          </h3>
          <p className="text-xs text-[#A3A9BA]">
            Le témoin lumineux à côté de chaque nom s’allume en vert lorsqu’il est connecté et s’éteint dès la déconnexion.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSaveAndSyncAll('Profils & Statistiques Auditeurs')}
          className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs flex items-center gap-1.5 border border-white/15 transition cursor-pointer shrink-0"
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          <span>Sauvegarder &amp; Sync Auditeurs</span>
        </button>
      </div>

      {/* 2. Barre Universelle de Recherche, Tri et Vues */}
      <div className="flex flex-col gap-3 w-full bg-[#07090E] p-3 rounded-2xl border border-white/[0.08]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-md bg-[#0D1017] border border-white/10 rounded-xl px-3 py-2 text-sm text-[#F8FAFC] focus-within:border-[#DE1B34] transition">
            <Search className="w-4 h-4 text-[#A3A9BA] shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher par nom d'auditeur, email, ID..."
              className="w-full bg-transparent outline-none text-xs text-[#F8FAFC] placeholder:text-[#A3A9BA]/60"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center bg-[#0D1017] p-1 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => setViewMode('GRID')}
                className={`p-1.5 rounded-lg cursor-pointer transition ${viewMode === 'GRID' ? 'bg-white/15 text-white' : 'text-[#A3A9BA] hover:text-white'}`}
                title="Vue Grille"
                aria-label="Vue Grille"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('TABLE')}
                className={`p-1.5 rounded-lg cursor-pointer transition ${viewMode === 'TABLE' ? 'bg-white/15 text-white' : 'text-[#A3A9BA] hover:text-white'}`}
                title="Vue Tableau dense"
                aria-label="Vue Tableau dense"
              >
                <List className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 bg-[#0D1017] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-[#A3A9BA]">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <select
                value={sortKey}
                onChange={(e) => setSortKey(e.target.value as UserSortKey)}
                aria-label="Trier les auditeurs"
                className="bg-transparent text-[#F8FAFC] outline-none text-xs cursor-pointer font-medium"
              >
                <option value="ONLINE_FIRST" className="bg-[#0D1017] text-white">Connectés d&apos;abord</option>
                <option value="LISTEN_TIME" className="bg-[#0D1017] text-white">Temps d&apos;Écoute</option>
                <option value="NAME" className="bg-[#0D1017] text-white">Nom (A-Z)</option>
                <option value="PLAYS" className="bg-[#0D1017] text-white">Streams Validés</option>
              </select>
            </div>

            <motion.button
              type="button"
              whileHover={{ y: -1.5 }}
              whileTap={{ scale: 0.97 }}
              transition={SPRING_SNAPPY}
              onClick={() => onSelectUser(mergedUsers[0]?.id || 'usr-beta-1')}
              className="px-3.5 py-2 rounded-xl bg-[#DE1B34] hover:bg-[#FF4D64] text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-[#DE1B34]/30 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="truncate">Fiche Auditeur</span>
            </motion.button>
          </div>
        </div>

        {/* Pilules de Filtrage avec Compteurs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/[0.05]">
          {(
            [
              { id: 'ALL', label: 'Tous', count: filterCounts.ALL },
              { id: 'ONLINE_NOW', label: 'En ligne maintenant', count: filterCounts.ONLINE_NOW, onlineFilter: true },
              { id: 'ACTIVE_PASS', label: 'Abonnés Actifs', count: filterCounts.ACTIVE_PASS },
              { id: 'FREEMIUM', label: 'Freemium', count: filterCounts.FREEMIUM },
              { id: 'TOP_LISTENERS', label: 'Top Écoutes', count: filterCounts.TOP_LISTENERS },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition flex items-center gap-1.5 ${
                filter === pill.id
                  ? 'bg-[#DE1B34]/20 text-[#F8FAFC] border border-[#DE1B34]/40 shadow-sm'
                  : 'bg-[#0D1017] text-[#A3A9BA] hover:text-white border border-white/[0.06]'
              }`}
            >
              {'onlineFilter' in pill && (
                <PresenceIndicatorLed isOnline={pill.count > 0} size="sm" />
              )}
              <span>{pill.label}</span>
              <span
                className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                  filter === pill.id
                    ? 'bg-[#DE1B34] text-white'
                    : 'onlineFilter' in pill && pill.count > 0
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-white/10 text-[#A3A9BA]'
                }`}
              >
                {pill.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* 3. Vue Selon le Mode Sélectionné (Grille ou Tableau) */}
      {filteredUsers.length === 0 ? (
        <div className="p-8 rounded-2xl bg-[#07090E] border border-white/[0.06] text-center text-[#A3A9BA]">
          {filter === 'ONLINE_NOW'
            ? 'Aucun utilisateur connecté en ce moment. Les témoins lumineux s’allumeront instantanément dès qu’un membre ouvrira DROP.'
            : 'Aucun utilisateur ne correspond à cette recherche.'}
        </div>
      ) : viewMode === 'GRID' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {filteredUsers.map((u, idx) => {
            const online = isUserOnline(u);
            const seenHint = formatLastSeenHint(u);
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => onSelectUser(u.id)}
                className={`w-full text-left flex items-center justify-between gap-2.5 p-3 rounded-xl bg-[#07090E] border cursor-pointer transition group ${
                  online
                    ? 'border-emerald-500/30 hover:border-emerald-400/50'
                    : 'border-white/[0.06] hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/[0.08] flex items-center justify-center font-bold text-base shrink-0 group-hover:scale-105 transition-transform">
                    {u.avatar || '🎧'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <PresenceIndicatorLed isOnline={online} size="sm" title={seenHint} />
                      <span className="text-xs font-bold text-[#F8FAFC] truncate">{u.name}</span>
                      {hasDropBlueBadge({
                        role: u.role,
                        blueBadgeVerified: u.blueBadgeVerified,
                      }) && (
                        <DropVerifiedBlueBadge
                          className="w-3.5 h-3.5"
                          label={u.role === 'ADMIN' ? 'Compte Admin Certifié Drop' : 'Compte Certifié Drop'}
                        />
                      )}
                      <span className="px-1.5 py-0.2 rounded text-[8.5px] bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-bold shrink-0">
                        GA
                      </span>
                    </div>
                    <div className="text-[10.5px] text-[#A3A9BA] truncate mt-0.5 flex items-center gap-1.5">
                      <span className={online ? 'text-emerald-300 font-semibold' : 'text-[#8C93A6]'}>
                        {online ? 'En ligne' : 'Hors ligne'}
                      </span>
                      <span>•</span>
                      <span>
                        {formatLongDuration(u.totalListenSeconds)} • {u.totalValidatedPlays} streams
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <RankBadge rank={idx + 1} delta={0} />
                  <ChevronRight className="w-4 h-4 text-[#A3A9BA] group-hover:text-white transition-colors" />
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="w-full overflow-x-auto rounded-xl border border-white/[0.06] bg-[#07090E]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[10.5px] text-[#A3A9BA] uppercase tracking-wider">
                <th className="py-2.5 px-3">#</th>
                <th className="py-2.5 px-3">Auditeur &amp; Témoin Live</th>
                <th className="py-2.5 px-3">Statut en direct</th>
                <th className="py-2.5 px-3">Formule / Pass</th>
                <th className="py-2.5 px-3">Temps d&apos;Écoute</th>
                <th className="py-2.5 px-3">Streams Validés</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {filteredUsers.map((u, idx) => {
                const online = isUserOnline(u);
                const seenHint = formatLastSeenHint(u);
                return (
                  <tr
                    key={u.id}
                    onClick={() => onSelectUser(u.id)}
                    className="hover:bg-white/[0.03] cursor-pointer transition"
                  >
                    <td className="py-2.5 px-3 font-mono text-[#A3A9BA]">{idx + 1}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <PresenceIndicatorLed isOnline={online} size="sm" title={seenHint} />
                        <span className="text-sm">{u.avatar || '🎧'}</span>
                        <span className="font-bold text-[#F8FAFC]">{u.name}</span>
                        {hasDropBlueBadge({
                          role: u.role,
                          blueBadgeVerified: u.blueBadgeVerified,
                        }) && (
                          <DropVerifiedBlueBadge
                            className="w-3.5 h-3.5"
                            label={u.role === 'ADMIN' ? 'Compte Admin Certifié Drop' : 'Compte Certifié Drop'}
                          />
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[11px]">
                      <span className={online ? 'text-emerald-300 font-bold' : 'text-[#8C93A6]'}>
                        {seenHint}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/10 text-white">
                        {u.role === 'ADMIN'
                          ? 'Admin'
                          : u.plan === 'PRO' || u.activeSubscriptionPass
                            ? 'Premium'
                            : 'Gratuit'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-emerald-400 font-bold">
                      {formatLongDuration(u.totalListenSeconds)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#F8FAFC]">
                      {u.totalValidatedPlays}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectUser(u.id);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-[#DE1B34] text-white text-[11px] font-bold transition"
                      >
                        Inspecter
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
