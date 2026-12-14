import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Coins } from 'lucide-react';
import { RoyaltyStackedChartCard } from './RoyaltyStackedChartCard';
import { StoresBreakdownCard } from './StoresBreakdownCard';
import { EntityFinancialExplorer } from './EntityFinancialExplorer';
import { AdminSubscriptionsManager } from './AdminSubscriptionsManager';
import { BugadaRoyaltiesAdminPanel } from '../../../../royalties/BugadaRoyaltiesAdminPanel';
import { useAuthStore } from '../../../../auth/stores/useAuthStore';
import type { ReturnTypeUseDropPlatformController } from '../../../../listener/hooks/useDropPlatformController';
import type { StatsBaseline } from '../../../../royalties/royaltyLedgerStore';

interface ServerTokenLedgerEntry {
  id: string;
  timestampIso: string;
  actorId?: string;
  reason: string;
  amountTokens: number;
  referenceNote?: string;
  idempotencyKey?: string;
}

export interface AdminFinanceWorkspaceProps {
  ctrl: ReturnTypeUseDropPlatformController;
  onSelectTrack?: (trackId: string) => void;
}

export const AdminFinanceWorkspace: React.FC<AdminFinanceWorkspaceProps> = ({ ctrl, onSelectTrack }) => {
  const [activeTab, setActiveTab] = useState<
    'ANALYTICS' | 'INDIVIDUAL' | 'SUBSCRIPTIONS' | 'BUGADA_PANEL' | 'LEDGER'
  >('ANALYTICS');
  const [serverLedger, setServerLedger] = useState<ServerTokenLedgerEntry[]>([]);
  const [loadingLedger, setLoadingLedger] = useState(false);

  const fetchServerLedger = useCallback(async () => {
    setLoadingLedger(true);
    try {
      const token = useAuthStore.getState().accessToken;
      const res = await fetch('/api/admin/tokens/ledger?limit=80', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (res.ok) {
        const data = (await res.json()) as { ledger?: ServerTokenLedgerEntry[] };
        setServerLedger(Array.isArray(data.ledger) ? data.ledger : []);
      }
    } catch {
      // Silencieux hors-ligne
    } finally {
      setLoadingLedger(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'LEDGER') {
      void fetchServerLedger();
    }
  }, [activeTab, fetchServerLedger]);

  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-white border border-[#E2E5F1] text-xs flex-wrap font-mono">
          <button
            type="button"
            onClick={() => setActiveTab('ANALYTICS')}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition ${
              activeTab === 'ANALYTICS' ? 'bg-[#EEF0F8] text-[#08051B] border border-[#D5DAEE] shadow-sm' : 'text-[#5E6582] hover:text-[#08051B]'
            }`}
          >
            Vue d&apos;Ensemble &amp; Canaux
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('INDIVIDUAL')}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition ${
              activeTab === 'INDIVIDUAL' ? 'bg-[#EEF0F8] text-[#08051B] border border-[#D5DAEE] shadow-sm' : 'text-[#5E6582] hover:text-[#08051B]'
            }`}
          >
            Suivi Individuel (Artiste/Label/Projet)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('SUBSCRIPTIONS')}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition ${
              activeTab === 'SUBSCRIPTIONS' ? 'bg-[#EEF0F8] text-[#08051B] border border-[#D5DAEE] shadow-sm' : 'text-[#5E6582] hover:text-[#08051B]'
            }`}
          >
            Gestion des Abonnements
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('BUGADA_PANEL')}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition ${
              activeTab === 'BUGADA_PANEL' ? 'bg-[#EEF0F8] text-[#08051B] border border-[#D5DAEE] shadow-sm' : 'text-[#5E6582] hover:text-[#08051B]'
            }`}
          >
            Clôture BUGADA 12% &amp; Fisc DGI
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('LEDGER')}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition flex items-center gap-1.5 ${
              activeTab === 'LEDGER' ? 'bg-[#FEF6E4] text-[#B45309] border border-[#F59E0B]/45 shadow-sm' : 'text-[#5E6582] hover:text-[#08051B]'
            }`}
          >
            <Coins className="w-3.5 h-3.5" />
            <span>Grand Livre Serveur (JTN)</span>
          </button>
        </div>
      </div>

      {activeTab === 'ANALYTICS' && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7">
              <RoyaltyStackedChartCard />
            </div>
            <div className="lg:col-span-5">
              <StoresBreakdownCard />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 p-3 rounded-2xl bg-white border border-[#E2E5F1] shadow-[0_8px_24px_-10px_rgba(8,5,27,0.10)] font-mono">
            <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1]">
              <span className="text-[10px] uppercase text-[#5E6582] block">Total Généré</span>
              <span className="text-sm font-extrabold text-[#08051B] tabular-nums">
                {Math.round(ctrl.royaltyLedger.total.grossTtc).toLocaleString('fr-FR')} F
              </span>
              <span className="text-[9.5px] text-[#0D9488] block mt-0.5">En direct</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1]">
              <span className="text-[10px] uppercase text-[#5E6582] block">Airtel Money</span>
              <span className="text-sm font-extrabold text-[#08051B] tabular-nums">
                {Math.round(ctrl.royaltyLedger.subscriptions.grossTtc * 0.7).toLocaleString('fr-FR')} F
              </span>
              <span className="text-[9.5px] text-[#0D9488] block mt-0.5">Pass Airtel</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1]">
              <span className="text-[10px] uppercase text-[#5E6582] block">Moov Money</span>
              <span className="text-sm font-extrabold text-[#08051B] tabular-nums">
                {Math.round(ctrl.royaltyLedger.subscriptions.grossTtc * 0.3).toLocaleString('fr-FR')} F
              </span>
              <span className="text-[9.5px] text-[#0D9488] block mt-0.5">Pass Moov</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1]">
              <span className="text-[10px] uppercase text-[#5E6582] block">Sponsors JTN</span>
              <span className="text-sm font-extrabold text-[#08051B] tabular-nums">
                {Math.round(ctrl.royaltyLedger.ads.grossTtc).toLocaleString('fr-FR')} F
              </span>
              <span className="text-[9.5px] text-[#D97706] block mt-0.5">100% Sponsorisé</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1]">
              <span className="text-[10px] uppercase text-[#5E6582] block">BUGADA 12%</span>
              <span className="text-sm font-extrabold text-[#08051B] tabular-nums">
                {Math.round(ctrl.royaltyLedger.bugada.totalAuthorship).toLocaleString('fr-FR')} F
              </span>
              <span className="text-[9.5px] text-[#5E6582] block mt-0.5">Reversé DGI</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1]">
              <span className="text-[10px] uppercase text-[#5E6582] block">Master 48%</span>
              <span className="text-sm font-extrabold text-[#08051B] tabular-nums">
                {Math.round(ctrl.royaltyLedger.statements.reduce((sum, st) => sum + st.periodGross, 0)).toLocaleString('fr-FR')} F
              </span>
              <span className="text-[9.5px] text-[#0D9488] block mt-0.5">Ayants-droit</span>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'INDIVIDUAL' && (
        <EntityFinancialExplorer
          tracks={ctrl.allTracksFlat}
          onSelectTrack={(tid: string) => {
            if (onSelectTrack) onSelectTrack(tid);
            else ctrl.setSelectedTrackId(tid);
          }}
          onToast={(msg) => ctrl.pushNotification('Royalties & Finance', msg, 'DATABASE')}
        />
      )}

      {activeTab === 'SUBSCRIPTIONS' && (
        <AdminSubscriptionsManager
          users={ctrl.users}
          onToast={(msg) => ctrl.pushNotification('Gestion Abonnements', msg, 'DATABASE')}
        />
      )}

      {activeTab === 'BUGADA_PANEL' && (
        <BugadaRoyaltiesAdminPanel
          ledger={ctrl.royaltyLedger}
          settings={ctrl.royaltyLedgerState.settings}
          closedPeriods={ctrl.royaltyLedgerState.closedPeriods}
          onUpdateSettings={ctrl.updateRoyaltySettings}
          onResetSettings={ctrl.resetRoyaltySettings}
          onChangeHolderTaxStatus={ctrl.setHolderTaxStatus}
          onSaveAndSyncAll={ctrl.handleSaveAndSyncAllAdmin}
          tracks={ctrl.allTracksFlat}
          onCloseAccountingPeriod={(period: string) => {
            const currentStats: StatsBaseline = {};
            ctrl.users.forEach((u) => {
              currentStats[u.id] = {};
              Object.values(u.trackStats || {}).forEach((st) => {
                currentStats[u.id][st.trackId] = { plays: st.playsCount, seconds: st.listenSeconds };
              });
            });
            ctrl.closeRoyaltyPeriod({ period, statements: ctrl.royaltyLedger.statements, bugadaTotal: ctrl.royaltyLedger.bugada.totalAuthorship, currentStats });
            ctrl.pushNotification(`Clôture BUGADA & Paie (${period})`, 'Bordereau BUGADA 12% validé et paiements directs Master 48% ordonnancés.', 'CERTIFICATION');
          }}
        />
      )}

      {activeTab === 'LEDGER' && (
        <section className="p-4 rounded-2xl bg-white border border-[#E2E5F1] space-y-3 font-mono">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E5F1] pb-2.5">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#2E2A68]">
                Grand Livre Serveur Immuable des Jetons (Escrow &amp; Missions)
              </h3>
              <p className="text-[11px] text-[#3F445C]">
                Données directes de <code>GET /api/admin/tokens/ledger</code> — séparation comptable stricte.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void fetchServerLedger()}
              className="px-3 py-1.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] text-xs font-bold text-[#2E2A68] hover:text-[#08051B] flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingLedger ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>

          {loadingLedger && serverLedger.length === 0 ? (
            <div className="p-5 text-center text-xs text-[#5E6582]">Chargement du grand livre serveur...</div>
          ) : serverLedger.length === 0 ? (
            <div className="p-5 text-center text-xs text-[#5E6582]">
              Aucune écriture de jetons enregistrée sur le serveur pour le moment.
            </div>
          ) : (
            <div className="space-y-1.5 max-h-96 overflow-y-auto pr-0.5">
              {serverLedger.map((entry, idx) => (
                <div
                  key={entry.id || entry.idempotencyKey || idx}
                  className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[#08051B] truncate">
                      {entry.reason} ·{' '}
                      <span className="text-[#B45309] tabular-nums">
                        {entry.amountTokens >= 0 ? '+' : ''}
                        {entry.amountTokens.toLocaleString('fr-FR')} JTN
                      </span>
                    </div>
                    {entry.referenceNote && (
                      <div className="text-[10px] text-[#5E6582] truncate">{entry.referenceNote}</div>
                    )}
                  </div>
                  <div className="text-[10px] text-[#64748B] shrink-0">
                    {entry.timestampIso
                      ? new Date(entry.timestampIso).toLocaleString('fr-FR', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '—'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
