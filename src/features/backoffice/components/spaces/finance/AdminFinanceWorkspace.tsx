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
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#0D1017] border border-white/10 text-xs flex-wrap font-mono">
          <button
            type="button"
            onClick={() => setActiveTab('ANALYTICS')}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition ${
              activeTab === 'ANALYTICS' ? 'bg-white/10 text-white border border-white/15 shadow-sm' : 'text-[#A3A9BA] hover:text-white'
            }`}
          >
            Vue d&apos;Ensemble &amp; Canaux
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('INDIVIDUAL')}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition ${
              activeTab === 'INDIVIDUAL' ? 'bg-white/10 text-white border border-white/15 shadow-sm' : 'text-[#A3A9BA] hover:text-white'
            }`}
          >
            Suivi Individuel (Artiste/Label/Projet)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('SUBSCRIPTIONS')}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition ${
              activeTab === 'SUBSCRIPTIONS' ? 'bg-white/10 text-white border border-white/15 shadow-sm' : 'text-[#A3A9BA] hover:text-white'
            }`}
          >
            Gestion des Abonnements
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('BUGADA_PANEL')}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition ${
              activeTab === 'BUGADA_PANEL' ? 'bg-white/10 text-white border border-white/15 shadow-sm' : 'text-[#A3A9BA] hover:text-white'
            }`}
          >
            Clôture BUGADA 12% &amp; Fisc DGI
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('LEDGER')}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition flex items-center gap-1.5 ${
              activeTab === 'LEDGER' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm' : 'text-[#A3A9BA] hover:text-white'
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

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 p-3 rounded-2xl bg-[#0D1017] border border-white/[0.08] shadow-[0_14px_34px_-12px_rgba(6,8,14,0.88)] font-mono">
            <div className="p-2.5 rounded-xl bg-[#07090E] border border-white/[0.06]">
              <span className="text-[10px] uppercase text-[#A3A9BA] block">Total Généré</span>
              <span className="text-sm font-extrabold text-[#F8FAFC] tabular-nums">
                {Math.round(ctrl.royaltyLedger.total.grossTtc).toLocaleString('fr-FR')} F
              </span>
              <span className="text-[9.5px] text-emerald-400 block mt-0.5">En direct</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#07090E] border border-white/[0.06]">
              <span className="text-[10px] uppercase text-[#A3A9BA] block">Airtel Money</span>
              <span className="text-sm font-extrabold text-[#F8FAFC] tabular-nums">
                {Math.round(ctrl.royaltyLedger.subscriptions.grossTtc * 0.7).toLocaleString('fr-FR')} F
              </span>
              <span className="text-[9.5px] text-emerald-400 block mt-0.5">Pass Airtel</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#07090E] border border-white/[0.06]">
              <span className="text-[10px] uppercase text-[#A3A9BA] block">Moov Money</span>
              <span className="text-sm font-extrabold text-[#F8FAFC] tabular-nums">
                {Math.round(ctrl.royaltyLedger.subscriptions.grossTtc * 0.3).toLocaleString('fr-FR')} F
              </span>
              <span className="text-[9.5px] text-emerald-400 block mt-0.5">Pass Moov</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#07090E] border border-white/[0.06]">
              <span className="text-[10px] uppercase text-[#A3A9BA] block">Sponsors JTN</span>
              <span className="text-sm font-extrabold text-[#F8FAFC] tabular-nums">
                {Math.round(ctrl.royaltyLedger.ads.grossTtc).toLocaleString('fr-FR')} F
              </span>
              <span className="text-[9.5px] text-amber-400 block mt-0.5">100% Sponsorisé</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#07090E] border border-white/[0.06]">
              <span className="text-[10px] uppercase text-[#A3A9BA] block">BUGADA 12%</span>
              <span className="text-sm font-extrabold text-[#F8FAFC] tabular-nums">
                {Math.round(ctrl.royaltyLedger.bugada.totalAuthorship).toLocaleString('fr-FR')} F
              </span>
              <span className="text-[9.5px] text-[#A3A9BA] block mt-0.5">Reversé DGI</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#07090E] border border-white/[0.06]">
              <span className="text-[10px] uppercase text-[#A3A9BA] block">Master 48%</span>
              <span className="text-sm font-extrabold text-[#F8FAFC] tabular-nums">
                {Math.round(ctrl.royaltyLedger.statements.reduce((sum, st) => sum + st.periodGross, 0)).toLocaleString('fr-FR')} F
              </span>
              <span className="text-[9.5px] text-emerald-400 block mt-0.5">Ayants-droit</span>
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
        <section className="p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08] space-y-3 font-mono">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2.5">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Grand Livre Serveur Immuable des Jetons (Escrow &amp; Missions)
              </h3>
              <p className="text-[11px] text-[#94A3B8]">
                Données directes de <code>GET /api/admin/tokens/ledger</code> — séparation comptable stricte.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void fetchServerLedger()}
              className="px-3 py-1.5 rounded-xl bg-[#07090E] border border-white/10 text-xs font-bold text-[#CBD5E1] hover:text-white flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingLedger ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>

          {loadingLedger && serverLedger.length === 0 ? (
            <div className="p-5 text-center text-xs text-[#94A3B8]">Chargement du grand livre serveur...</div>
          ) : serverLedger.length === 0 ? (
            <div className="p-5 text-center text-xs text-[#94A3B8]">
              Aucune écriture de jetons enregistrée sur le serveur pour le moment.
            </div>
          ) : (
            <div className="space-y-1.5 max-h-96 overflow-y-auto pr-0.5">
              {serverLedger.map((entry, idx) => (
                <div
                  key={entry.id || entry.idempotencyKey || idx}
                  className="p-2.5 rounded-xl bg-[#07090E] border border-white/[0.05] flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">
                      {entry.reason} ·{' '}
                      <span className="text-amber-300 tabular-nums">
                        {entry.amountTokens >= 0 ? '+' : ''}
                        {entry.amountTokens.toLocaleString('fr-FR')} JTN
                      </span>
                    </div>
                    {entry.referenceNote && (
                      <div className="text-[10px] text-[#94A3B8] truncate">{entry.referenceNote}</div>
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
