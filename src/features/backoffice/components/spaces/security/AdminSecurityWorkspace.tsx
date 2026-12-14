import React, { useCallback, useEffect, useState } from 'react';
import { ShieldAlert, RefreshCw } from 'lucide-react';
import { FortanixKeyInsightCard } from './FortanixKeyInsightCard';
import { AdminDrmOfflinePanel } from '../../AdminDrmOfflinePanel';
import { SuperAdminGodVaultPanel } from './SuperAdminGodVaultPanel';
import { useAuthStore } from '../../../../auth/stores/useAuthStore';
import type { ReturnTypeUseDropPlatformController } from '../../../../listener/hooks/useDropPlatformController';

export interface AdminSecurityWorkspaceProps {
  ctrl: ReturnTypeUseDropPlatformController;
}

interface SecurityAuditLogEntry {
  id: string;
  timestampIso: string;
  actorId?: string | null;
  actorRole?: string | null;
  action: string;
  targetResource?: string | null;
  outcome: 'ALLOW' | 'DENY' | 'ERROR';
  ip?: string | null;
  details?: string | null;
}

export const AdminSecurityWorkspace: React.FC<AdminSecurityWorkspaceProps> = ({ ctrl }) => {
  const [auditLogs, setAuditLogs] = useState<SecurityAuditLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [filterMode, setFilterMode] = useState<'ALL' | 'ALERT'>('ALL');

  const fetchAuditLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const token = useAuthStore.getState().accessToken;
      const res = await fetch('/api/admin/audit-logs?limit=60', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (res.ok) {
        const data = (await res.json()) as { logs?: SecurityAuditLogEntry[] };
        setAuditLogs(Array.isArray(data.logs) ? data.logs : []);
      }
    } catch {
      // Conservation du dernier état connu
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    void fetchAuditLogs();
  }, [fetchAuditLogs]);

  const alertCount = auditLogs.filter((l) => l.outcome === 'DENY' || l.outcome === 'ERROR').length;
  const visibleLogs =
    filterMode === 'ALERT'
      ? auditLogs.filter((l) => l.outcome === 'DENY' || l.outcome === 'ERROR')
      : auditLogs;

  return (
    <div className="flex flex-col gap-4 w-full">
      <SuperAdminGodVaultPanel />

      {/* Journal d'Audit Serveur connecté à GET /api/admin/audit-logs */}
      <section className="p-4 rounded-2xl bg-white border border-[#E2E5F1] space-y-3 font-mono">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E5F1] pb-2.5">
          <div className="flex items-center gap-2">
            <ShieldAlert
              className={`w-4 h-4 ${alertCount > 0 ? 'text-[#E0285A]' : 'text-[#0D9488]'}`}
            />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#2E2A68]">
              Journal d&apos;Audit Sécurité &amp; Intrusions (Serveur)
            </h3>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border tabular-nums ${
                alertCount > 0
                  ? 'bg-[#FFF0F4] text-[#BE1847] border-[#FF4775]/40'
                  : 'bg-[#E9FBF7] text-[#0F766E] border-[#0D9488]/30'
              }`}
            >
              {alertCount} refus/erreur(s)
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilterMode('ALL')}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition ${
                filterMode === 'ALL'
                  ? 'bg-[#E4E7F4] text-[#08051B]'
                  : 'bg-[#EEF0F8] text-[#5E6582] hover:text-[#08051B] border border-[#E2E5F1]'
              }`}
            >
              Tous ({auditLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('ALERT')}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition ${
                filterMode === 'ALERT'
                  ? 'bg-[#FFF0F4] text-[#BE1847] border border-[#FF4775]/40'
                  : 'bg-[#EEF0F8] text-[#5E6582] hover:text-[#08051B] border border-[#E2E5F1]'
              }`}
            >
              Alertes ({alertCount})
            </button>
            <button
              type="button"
              onClick={() => void fetchAuditLogs()}
              className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-[#EEF0F8] border border-[#E2E5F1] text-[#2E2A68] hover:text-[#08051B] flex items-center gap-1"
            >
              <RefreshCw className={`w-3 h-3 ${loadingLogs ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        <div className="max-h-64 overflow-y-auto space-y-1.5 pr-0.5">
          {loadingLogs && auditLogs.length === 0 ? (
            <div className="p-4 text-center text-[11px] text-[#5E6582]">
              Chargement du journal d&apos;audit serveur...
            </div>
          ) : visibleLogs.length === 0 ? (
            <div className="p-4 text-center text-[11px] text-[#5E6582]">
              Aucun événement dans ce filtre.
            </div>
          ) : (
            visibleLogs.slice(0, 40).map((entry) => {
              const isAlert = entry.outcome === 'DENY' || entry.outcome === 'ERROR';
              return (
                <div
                  key={entry.id}
                  className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] flex flex-wrap items-center justify-between gap-2 text-[11px]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-black border shrink-0 ${
                        isAlert
                          ? 'bg-[#FFF0F4] text-[#BE1847] border-[#FF4775]/40'
                          : 'bg-[#E9FBF7] text-[#0F766E] border-[#0D9488]/30'
                      }`}
                    >
                      {entry.outcome}
                    </span>
                    <span className="font-bold text-[#08051B] truncate">{entry.action}</span>
                    {entry.targetResource && (
                      <span className="text-[#5E6582] truncate hidden sm:inline">
                        · {entry.targetResource}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-[#64748B] shrink-0">
                    <span>{entry.actorRole || 'SYSTEM'}</span>
                    <span>
                      {new Date(entry.timestampIso).toLocaleString('fr-FR', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      <FortanixKeyInsightCard
        totalTracks={ctrl.allTracksFlat.length}
        encryptedCount={ctrl.allTracksFlat.length}
      />

      <AdminDrmOfflinePanel
        allTracksFlat={ctrl.allTracksFlat}
        currentTrack={ctrl.currentTrack}
        adminDrmTargetTrackId={ctrl.adminDrmTargetTrackId}
        setAdminDrmTargetTrackId={ctrl.setAdminDrmTargetTrackId}
        adminDrmVault={ctrl.adminDrmVault}
        isEncryptingAdminDrm={ctrl.isEncryptingAdminDrm}
        adminDrmStatusMsg={ctrl.adminDrmStatusMsg}
        onEncryptTrackToSandbox={ctrl.encryptTrackToAdminSandbox}
        onTestRamDecrypt={ctrl.handleAdminTestRamDecrypt}
        onSimulateExfiltrationSelfDestruct={ctrl.handleAdminSimulateExfiltrationSelfDestruct}
        syncSnapshot={ctrl.syncSnapshot}
      />
    </div>
  );
};
