import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Users,
  ShieldCheck,
  Coins,
  Award,
  CreditCard,
  BadgeCheck,
  CheckCircle2,
  XCircle,
  RefreshCw,
} from 'lucide-react';
import { AdminUsersDirectory } from '../../AdminUsersDirectory';
import { AdminSubscriptionsManager } from '../finance/AdminSubscriptionsManager';
import { AdminSessionAudit24x7Panel } from './AdminSessionAudit24x7Panel';
import { useAdminRealtimePresence } from '../../../hooks/useAdminRealtimePresence';
import { triggerAdminInboxRefresh } from '../../../hooks/useAdminInboxCounts';
import { PresenceIndicatorLed } from '../../../../../shared/ui/PresenceIndicatorLed';
import { useAuthStore } from '../../../../auth/stores/useAuthStore';
import type { ReturnTypeUseDropPlatformController } from '../../../../listener/hooks/useDropPlatformController';

export interface AdminListenersWorkspaceProps {
  ctrl: ReturnTypeUseDropPlatformController;
  onSelectUser?: (userId: string) => void;
}

interface PendingBlueBadgeRequest {
  userId: string;
  requestedAtIso: string;
  displayName: string;
  email: string;
  username: string | null;
  role: string;
}

export const AdminListenersWorkspace: React.FC<AdminListenersWorkspaceProps> = ({
  ctrl,
  onSelectUser,
}) => {
  const [subTab, setSubTab] = useState<'DIRECTORY' | 'SESSIONS_247' | 'SUBSCRIPTIONS' | 'BLUE_BADGES'>(
    'DIRECTORY'
  );
  const [badgeRequests, setBadgeRequests] = useState<PendingBlueBadgeRequest[]>([]);
  const [loadingBadges, setLoadingBadges] = useState(false);
  const [processingUserId, setProcessingUserId] = useState<string | null>(null);
  const livePresence = useAdminRealtimePresence();

  const fetchBadgeRequests = useCallback(async () => {
    setLoadingBadges(true);
    try {
      const token = useAuthStore.getState().accessToken;
      const res = await fetch('/api/admin/blue-badge/requests', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (res.ok) {
        const data = (await res.json()) as { requests?: PendingBlueBadgeRequest[] };
        setBadgeRequests(Array.isArray(data.requests) ? data.requests : []);
      }
    } catch {
      // Silencieux hors-ligne
    } finally {
      setLoadingBadges(false);
    }
  }, []);

  useEffect(() => {
    void fetchBadgeRequests();
  }, [fetchBadgeRequests]);

  const handleReviewBadge = async (userId: string, verified: boolean) => {
    setProcessingUserId(userId);
    try {
      const token = useAuthStore.getState().accessToken;
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/blue-badge`, {
        method: 'PATCH',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ verified }),
      });
      if (res.ok) {
        setBadgeRequests((prev) => prev.filter((r) => r.userId !== userId));
        triggerAdminInboxRefresh();
        ctrl.pushNotification(
          'Certification Badge Bleu',
          verified ? 'Badge Bleu approuvé et activé.' : 'Demande de Badge Bleu refusée.',
          'CERTIFICATION'
        );
      }
    } finally {
      setProcessingUserId(null);
    }
  };

  const usersCount = Math.max(ctrl.users.length, livePresence.overview?.userSummaries.length ?? 0);
  const onlineNowCount = livePresence.onlineCount;
  const totalPlays = ctrl.users.reduce((acc, u) => {
    const userPlays = Object.values(u.trackStats || {}).reduce(
      (sum, st) => sum + (st.playsCount || 0),
      0
    );
    return acc + userPlays;
  }, 0);

  return (
    <div className="flex flex-col gap-4 w-full font-mono text-xs">
      {/* 1. Métriques Broadcast Auditeurs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-2xl bg-white border border-[#E6DFFF] shadow-[0_8px_24px_-10px_rgba(8,5,27,0.10)]">
        <div className="p-3 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF]">
          <div className="flex items-center justify-between gap-1.5 text-[#5E6582] text-[10px] uppercase">
            <span className="flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#0D9488]" />
              <span>Connectés en direct</span>
            </span>
            <PresenceIndicatorLed isOnline={onlineNowCount > 0} size="sm" />
          </div>
          <span className="text-xl font-extrabold text-[#120A2E] block mt-1 tabular-nums">
            {onlineNowCount}{' '}
            <span className="text-xs font-normal text-[#5E6582]">/ {usersCount} inscrits</span>
          </span>
          <span
            className={`text-[9.5px] ${onlineNowCount > 0 ? 'text-[#0D9488]' : 'text-[#5E6582]'}`}
          >
            {livePresence.realtimeConnected ? 'WebSocket Live actif' : 'Sync serveur 5s'}
          </span>
        </div>

        <div className="p-3 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF]">
          <div className="flex items-center gap-1.5 text-[#5E6582] text-[10px] uppercase">
            <Coins className="w-3.5 h-3.5 text-[#D97706]" />
            <span>Pass Débloqués</span>
          </div>
          <span className="text-xl font-extrabold text-[#120A2E] block mt-1">Modèle A</span>
          <span className="text-[9.5px] text-[#D97706]">100% Jetons Sponsors</span>
        </div>

        <div className="p-3 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF]">
          <div className="flex items-center gap-1.5 text-[#5E6582] text-[10px] uppercase">
            <Award className="w-3.5 h-3.5 text-[#0D9488]" />
            <span>Écoutes Cumulées</span>
          </div>
          <span className="text-xl font-extrabold text-[#120A2E] block mt-1 tabular-nums">
            {totalPlays}
          </span>
          <span className="text-[9.5px] text-[#5E6582]">Streams validés</span>
        </div>

        <div className="p-3 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF]">
          <div className="flex items-center gap-1.5 text-[#5E6582] text-[10px] uppercase">
            <ShieldCheck className="w-3.5 h-3.5 text-[#681BFF]" />
            <span>Protection ECG</span>
          </div>
          <span className="text-xl font-extrabold text-[#120A2E] block mt-1 tabular-nums">
            Actif
          </span>
          <span className="text-[9.5px] text-[#0D9488]">Contrôle 30s &amp; volume</span>
        </div>
      </div>

      {/* 2. Sous-Navigation Calme */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] w-fit">
        <button
          type="button"
          onClick={() => setSubTab('DIRECTORY')}
          className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition ${
            subTab === 'DIRECTORY' ? 'bg-[#F2EEFF] text-[#120A2E] shadow-sm' : 'text-[#5E6582] hover:text-[#120A2E]'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Annuaire &amp; Profils 360°</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('SESSIONS_247')}
          className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition ${
            subTab === 'SESSIONS_247'
              ? 'bg-[#F2EEFF] text-[#120A2E] shadow-sm'
              : 'text-[#5E6582] hover:text-[#120A2E]'
          }`}
        >
          <PresenceIndicatorLed isOnline={onlineNowCount > 0} size="sm" />
          <Activity className="w-3.5 h-3.5 text-[#0D9488]" />
          <span>Connexions 24/7 &amp; Récompenses ({onlineNowCount})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('BLUE_BADGES')}
          className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition ${
            subTab === 'BLUE_BADGES'
              ? 'bg-[#ECFAFE] text-[#0369A1] border border-[#35CCF0]/55 shadow-sm'
              : 'text-[#5E6582] hover:text-[#120A2E]'
          }`}
        >
          <BadgeCheck className="w-3.5 h-3.5 text-[#0284C7]" />
          <span>Demandes Badge Bleu</span>
          {badgeRequests.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-amber-500 text-[#080A0F] tabular-nums">
              {badgeRequests.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubTab('SUBSCRIPTIONS')}
          className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition ${
            subTab === 'SUBSCRIPTIONS'
              ? 'bg-[#F2EEFF] text-[#120A2E] shadow-sm'
              : 'text-[#5E6582] hover:text-[#120A2E]'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          <span>Abonnements &amp; Pass</span>
        </button>
      </div>

      {/* 3. Contenu Selon l'Onglet */}
      {subTab === 'DIRECTORY' ? (
        <AdminUsersDirectory
          users={ctrl.users}
          livePresence={livePresence}
          onSelectUser={(uid: string) => {
            if (onSelectUser) onSelectUser(uid);
            else ctrl.setSelectedConsumerUserId(uid);
          }}
          onSaveAndSyncAll={ctrl.handleSaveAndSyncAllAdmin}
        />
      ) : subTab === 'SESSIONS_247' ? (
        <AdminSessionAudit24x7Panel
          livePresence={livePresence}
          onSelectUser={(uid: string) => {
            if (onSelectUser) onSelectUser(uid);
            else ctrl.setSelectedConsumerUserId(uid);
          }}
        />
      ) : subTab === 'BLUE_BADGES' ? (
        <section className="p-4 rounded-2xl bg-white border border-[#E6DFFF] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6DFFF] pb-2.5">
            <div className="flex items-center gap-2">
              <BadgeCheck className="w-4 h-4 text-[#0284C7]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#4C22B8]">
                Demandes de Certification Badge Bleu ({badgeRequests.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => void fetchBadgeRequests()}
              className="px-3 py-1.5 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] text-xs font-bold text-[#4C22B8] hover:text-[#120A2E] flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingBadges ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>

          {badgeRequests.length === 0 ? (
            <div className="p-6 text-center text-[#5E6582]">
              Aucune demande de Badge Bleu en attente de validation.
            </div>
          ) : (
            <div className="space-y-2">
              {badgeRequests.map((reqItem) => {
                const busy = processingUserId === reqItem.userId;
                return (
                  <div
                    key={reqItem.userId}
                    className="p-3 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#120A2E]">{reqItem.displayName}</span>
                        {reqItem.username && (
                          <span className="text-[10px] text-[#5E6582]">@{reqItem.username}</span>
                        )}
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#F7F4FF] text-[#4C22B8] border border-[#E6DFFF]">
                          {reqItem.role}
                        </span>
                      </div>
                      <p className="text-[10px] text-[#64748B] mt-0.5">
                        {reqItem.email || reqItem.userId} · Demandé le{' '}
                        {new Date(reqItem.requestedAtIso).toLocaleString('fr-FR')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleReviewBadge(reqItem.userId, true)}
                        className="px-3 py-1.5 rounded-lg bg-[#ECFAFE] border border-[#35CCF0]/55 text-[#0369A1] hover:bg-[#D5F3FC] font-bold flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approuver</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleReviewBadge(reqItem.userId, false)}
                        className="px-3 py-1.5 rounded-lg bg-[#FFF0F4] border border-[#FF4775]/40 text-[#BE1847] hover:bg-[#FFE0E9] font-bold flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Refuser</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <AdminSubscriptionsManager
          users={ctrl.users}
          onToast={(msg) => ctrl.pushNotification('Abonnements', msg, 'COMMUNITY')}
        />
      )}
    </div>
  );
};
