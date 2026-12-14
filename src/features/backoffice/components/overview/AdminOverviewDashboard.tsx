import React from 'react';
import { Radio, RefreshCw } from 'lucide-react';
import { OverviewTelemetryKpiBar } from './OverviewTelemetryKpiBar';
import { OverviewDualStreamsChart } from './OverviewDualStreamsChart';
import { OverviewMicroservicesHealthBar } from './OverviewMicroservicesHealthBar';
import { OverviewAlertsIncidentCenter } from './OverviewAlertsIncidentCenter';
import { OverviewRecentActivityFeed } from './OverviewRecentActivityFeed';
import { OverviewStudioAndCatalogueSpotlight } from './OverviewStudioAndCatalogueSpotlight';
import { getLedgerHistory } from '../../../tokens';
import { useAdminRealtimePresence } from '../../hooks/useAdminRealtimePresence';
import { PresenceIndicatorLed } from '../../../../shared/ui/PresenceIndicatorLed';
import type { AppUser, Track } from '../../../../shared/types/domain.types';
import type { SyncStatusSnapshot } from '../../../../services/offlineStreamTracker';
import type { AdminSpaceId } from '../../types/admin-spaces.types';
import type { AdminInboxCountsState } from '../../hooks/useAdminInboxCounts';

export interface AdminOverviewDashboardProps {
  users: AppUser[];
  tracks: Track[];
  syncSnapshot: SyncStatusSnapshot;
  inbox?: AdminInboxCountsState;
  isRealtimeConnected?: boolean;
  onNavigateToSpace: (spaceId: AdminSpaceId) => void;
  onSelectTrack?: (trackId: string) => void;
}

const QUICK_SPACES: { id: AdminSpaceId; label: string; code: string }[] = [
  { id: '01_MODERATION', label: 'Modération', code: 'M' },
  { id: '01_CATALOGUE', label: 'Catalogue', code: '01' },
  { id: '02_STUDIO', label: 'Studio & Audio', code: '02' },
  { id: '03_LISTENERS', label: 'Auditeurs', code: '03' },
  { id: '04_PARTNERS', label: 'Labels & Partenaires', code: '04' },
  { id: '05_FINANCE', label: 'Royalties & Finance', code: '05' },
  { id: '06_ADS', label: 'Publicité', code: '06' },
  { id: '07_INFRASTRUCTURE', label: 'Infrastructure', code: '07' },
  { id: '08_SECURITY', label: 'Sécurité & DRM', code: '08' },
];

export const AdminOverviewDashboard: React.FC<AdminOverviewDashboardProps> = ({
  users,
  tracks,
  syncSnapshot,
  inbox,
  isRealtimeConnected = false,
  onNavigateToSpace,
  onSelectTrack,
}) => {
  const [measuredPingMs, setMeasuredPingMs] = React.useState<number | null>(null);
  const [apiReachable, setApiReachable] = React.useState<boolean>(true);
  const livePresence = useAdminRealtimePresence();

  React.useEffect(() => {
    let active = true;
    const t0 = performance.now();
    fetch('/api/health')
      .then((res) => {
        if (!active) return;
        setApiReachable(res.ok);
        setMeasuredPingMs(Math.round(performance.now() - t0));
      })
      .catch(() => {
        if (!active) return;
        setApiReachable(false);
        setMeasuredPingMs(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const ledgerEntries = getLedgerHistory(100);
  const totalDistributedTokens = ledgerEntries
    .filter((e) => e.reason === 'MISSION_REWARD')
    .reduce((sum, e) => sum + e.amountTokens, 0);

  const totalRegisteredListeners = Math.max(users.length, livePresence.overview?.userSummaries.length ?? 0);
  const onlineNowCount = livePresence.onlineCount;
  const totalStreams = tracks.reduce((s, t) => s + (t.realPlays || 0), 0);
  const pendingSyncOps = syncSnapshot.queue.length;

  return (
    <div className="flex-1 w-full overflow-y-auto space-y-4 pr-0.5 text-xs text-[#120A2E] font-mono">
      {/* 1. Entête de supervision temps réel */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-white border border-[#E6DFFF] shadow-[0_8px_24px_-10px_rgba(8,5,27,0.10)]">
        <div>
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-[#0D9488]" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#120A2E]">
              Vue d&apos;Ensemble — Tour de Contrôle Broadcast
            </h2>
          </div>
          <p className="text-[10.5px] text-[#3F445C]">
            Télémétrie en direct • Données réelles consolidées plateforme DROP
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateToSpace('03_LISTENERS')}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] hover:border-[#0D9488]/30 text-xs font-bold cursor-pointer transition"
            title="Voir les utilisateurs connectés en direct et les témoins lumineux"
          >
            <PresenceIndicatorLed isOnline={onlineNowCount > 0} size="sm" />
            <span className={onlineNowCount > 0 ? 'text-[#0F766E]' : 'text-[#5E6582]'}>
              {onlineNowCount} connecté{onlineNowCount > 1 ? 's' : ''} en direct
            </span>
          </button>
          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F7F4FF] border text-xs font-bold ${
              apiReachable
                ? 'border-[#0D9488]/30 text-[#0D9488]'
                : 'border-[#F59E0B]/40 text-[#B45309]'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${apiReachable ? 'bg-emerald-400' : 'bg-amber-400'}`}
              aria-hidden="true"
            />
            <span>
              {apiReachable
                ? measuredPingMs !== null
                  ? `API en ligne (${measuredPingMs} ms)`
                  : 'API en ligne'
                : 'API hors-ligne'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateToSpace('07_INFRASTRUCTURE')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F7F4FF] hover:bg-[#EAE2FF] text-[#120A2E] text-[10.5px] border border-[#E6DFFF] cursor-pointer transition"
            title="Vérifier la télémétrie réseau"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Télémétrie</span>
          </button>
        </div>
      </div>

      {/* 2. Raccourcis Rapides vers les Espaces de Travail avec compteurs réels */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {QUICK_SPACES.map((sp) => {
          const badge = inbox?.bySpace[sp.id] || 0;
          const isUrgent = sp.id === '01_MODERATION' || sp.id === '08_SECURITY';
          return (
            <button
              key={sp.id}
              type="button"
              onClick={() => onNavigateToSpace(sp.id)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#EAE2FF] border border-[#E6DFFF] hover:border-[#681BFF]/45 text-[11px] text-[#5E6582] hover:text-[#120A2E] shrink-0 cursor-pointer transition group"
            >
              <span className="px-1.5 py-0.5 rounded text-[9.5px] bg-[#F2EEFF] text-[#120A2E]/80 font-bold border border-[#E6DFFF]">
                {sp.code}
              </span>
              <span>{sp.label}</span>
              {badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-black tabular-nums ${
                    isUrgent ? 'bg-rose-500 text-white' : 'bg-amber-500 text-[#080A0F]'
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 3. Cartes KPI Supérieures (Raccourcis cliquables) */}
      <OverviewTelemetryKpiBar
        onNavigateToSpace={onNavigateToSpace}
        activeListenersCount={onlineNowCount}
        registeredListenersCount={totalRegisteredListeners}
        todayStreamsCount={totalStreams}
        distributedTokensCount={totalDistributedTokens}
      />

      {/* 4. Activité de la Plateforme — Courbes interactives avec séparation étanche */}
      <OverviewDualStreamsChart
        tracks={tracks}
        onNavigateToSpace={onNavigateToSpace}
      />

      {/* 5. Console DSP Studio & Top Titres Diffusés */}
      <OverviewStudioAndCatalogueSpotlight
        tracks={tracks}
        onNavigateToSpace={onNavigateToSpace}
        onSelectTrack={onSelectTrack}
      />

      {/* 6. Barre de Santé des Microservices (mesures réelles, zéro chiffre fictif) */}
      <OverviewMicroservicesHealthBar
        onNavigateToSpace={onNavigateToSpace}
        apiReachable={apiReachable}
        latencyMs={measuredPingMs}
        isRealtimeConnected={isRealtimeConnected}
        pendingSyncCount={pendingSyncOps}
        securityAlertsCount={inbox ? inbox.bySpace['08_SECURITY'] : 0}
      />

      {/* 7. Centre d'Alertes & Activité Récente */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <div className="lg:col-span-6">
          <OverviewAlertsIncidentCenter
            onNavigateToSpace={onNavigateToSpace}
            pendingSyncCount={pendingSyncOps}
            tracksCount={tracks.length}
            usersCount={users.length}
            inbox={inbox}
            apiReachable={apiReachable}
            latencyMs={measuredPingMs}
          />
        </div>
        <div className="lg:col-span-6">
          <OverviewRecentActivityFeed
            tracks={tracks}
            onNavigateToSpace={onNavigateToSpace}
          />
        </div>
      </div>
    </div>
  );
};
