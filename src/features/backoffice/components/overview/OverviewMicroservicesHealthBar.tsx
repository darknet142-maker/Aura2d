import React from 'react';
import { CheckCircle2, AlertTriangle, Cpu } from 'lucide-react';
import type { AdminSpaceId } from '../../types/admin-spaces.types';

export interface OverviewMicroservicesHealthBarProps {
  onNavigateToSpace: (spaceId: AdminSpaceId) => void;
  apiReachable?: boolean;
  latencyMs?: number | null;
  isRealtimeConnected?: boolean;
  pendingSyncCount?: number;
  securityAlertsCount?: number;
}

export const OverviewMicroservicesHealthBar: React.FC<OverviewMicroservicesHealthBarProps> = ({
  onNavigateToSpace,
  apiReachable = true,
  latencyMs = null,
  isRealtimeConnected = false,
  pendingSyncCount = 0,
  securityAlertsCount = 0,
}) => {
  const services: Array<{
    id: string;
    name: string;
    status: string;
    meta: string;
    tone: 'ok' | 'warn' | 'error';
    space: AdminSpaceId;
  }> = [
    {
      id: 'edge',
      name: 'API Serveur DROP',
      status: apiReachable ? 'En ligne' : 'Hors-ligne',
      meta: latencyMs !== null ? `${latencyMs} ms` : apiReachable ? 'OK' : 'Erreur',
      tone: apiReachable ? 'ok' : 'error',
      space: '07_INFRASTRUCTURE',
    },
    {
      id: 'sync',
      name: 'File Sync Hors-Ligne',
      status: pendingSyncCount === 0 ? 'À jour' : `${pendingSyncCount} en file`,
      meta: pendingSyncCount === 0 ? '0 attente' : 'À vider',
      tone: pendingSyncCount === 0 ? 'ok' : 'warn',
      space: '07_INFRASTRUCTURE',
    },
    {
      id: 'drm',
      name: 'Sécurité & Audit',
      status: securityAlertsCount === 0 ? 'Nominal' : `${securityAlertsCount} alerte(s)`,
      meta: securityAlertsCount === 0 ? 'AES-256' : 'À auditer',
      tone: securityAlertsCount === 0 ? 'ok' : 'warn',
      space: '08_SECURITY',
    },
    {
      id: 'sse',
      name: 'Flux Temps Réel',
      status: isRealtimeConnected ? 'Connecté' : 'Reconnexion',
      meta: isRealtimeConnected ? 'Live' : 'Polling',
      tone: isRealtimeConnected ? 'ok' : 'warn',
      space: '07_INFRASTRUCTURE',
    },
    {
      id: 'mobile',
      name: 'Paiement Mobile Money',
      status: 'En attente',
      meta: 'Agrégateur',
      tone: 'warn',
      space: '05_FINANCE',
    },
  ];

  const operationalCount = services.filter((s) => s.tone === 'ok').length;
  const allCriticalOk = apiReachable && securityAlertsCount === 0;

  return (
    <div className="p-3.5 rounded-2xl bg-[#0D1017] border border-white/[0.08] shadow-[0_14px_34px_-12px_rgba(6,8,14,0.88)] flex flex-col md:flex-row items-center justify-between gap-4 font-mono">
      <button
        type="button"
        onClick={() => onNavigateToSpace('07_INFRASTRUCTURE')}
        className="flex items-center gap-3 cursor-pointer group shrink-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] rounded-xl p-1"
        title="Ouvrir la télémétrie infrastructure"
      >
        <div
          className={`w-12 h-12 rounded-xl border flex flex-col items-center justify-center group-hover:scale-105 transition-transform ${
            allCriticalOk
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
          }`}
        >
          <Cpu className="w-5 h-5" />
          <span className="text-[9px] font-black leading-none mt-0.5">LIVE</span>
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <span
              className={`text-lg font-black tracking-tight tabular-nums ${
                allCriticalOk ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {operationalCount}/{services.length} actifs
            </span>
            {allCriticalOk ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 fill-emerald-400/20" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-400" />
            )}
          </div>
          <span className="text-[10px] text-[#A3A9BA]">État réel des services plateforme</span>
        </div>
      </button>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 w-full md:w-auto flex-1">
        {services.map((s) => {
          const dotColor =
            s.tone === 'ok'
              ? 'bg-emerald-400'
              : s.tone === 'warn'
                ? 'bg-amber-400'
                : 'bg-rose-500';
          const metaColor =
            s.tone === 'ok'
              ? 'text-emerald-400'
              : s.tone === 'warn'
                ? 'text-amber-300'
                : 'text-rose-400';

          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onNavigateToSpace(s.space)}
              className="p-2 rounded-xl bg-[#07090E] border border-white/[0.06] hover:border-white/20 cursor-pointer transition flex flex-col justify-between text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
              title={`Inspecter ${s.name}`}
            >
              <div className="flex items-center justify-between gap-1 w-full">
                <span className="text-[9.5px] text-[#A3A9BA] truncate">{s.name}</span>
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-1 w-full">
                <span className="text-[11px] font-extrabold text-[#F8FAFC] truncate">{s.status}</span>
                <span className={`text-[9px] font-bold shrink-0 ${metaColor}`}>{s.meta}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
