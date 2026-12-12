import React, { useEffect, useState, useCallback } from 'react';
import { RefreshCw, Server, Trash2 } from 'lucide-react';
import { useAuthStore } from '../../../../auth/stores/useAuthStore';

export interface SquaredUpObservabilityCardProps {
  supabaseHealthMsg: string;
  queueLength: number;
  onForceClearCache?: () => void;
}

interface LiveServerTelemetry {
  uptimeSeconds: number;
  memoryRssMb: number;
  ffmpegAvailable: boolean;
  auditEventsCount: number;
  activeTokensIssued: number;
  catalogueAlbumsCount: number;
  measuredLatencyMs: number;
}

export const SquaredUpObservabilityCard: React.FC<SquaredUpObservabilityCardProps> = ({
  supabaseHealthMsg,
  queueLength,
  onForceClearCache,
}) => {
  const [clearing, setClearing] = useState(false);
  const [telemetry, setTelemetry] = useState<LiveServerTelemetry | null>(null);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const accessToken = useAuthStore((s) => s.accessToken);

  const fetchLiveTelemetry = useCallback(async () => {
    if (!accessToken) {
      setTelemetry(null);
      setTelemetryError('Session Admin requise pour lire /api/admin/telemetry.');
      return;
    }
    setLoading(true);
    setTelemetryError(null);
    const startMs = performance.now();
    try {
      const res = await fetch('/api/admin/telemetry', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const latency = Math.round(performance.now() - startMs);
      if (!res.ok) {
        setTelemetry(null);
        setTelemetryError(`Erreur API télémétrie (HTTP ${res.status}).`);
        return;
      }
      const data = (await res.json()) as {
        uptimeSeconds?: number;
        memoryRssMb?: number;
        ffmpegAvailable?: boolean;
        catalogAlbumsCount?: number;
        securityAudit?: { totalRecorded?: number };
        process?: { uptimeSeconds?: number; memoryRssMb?: number };
        transcoder?: { ffmpegAvailable?: boolean };
        security?: { recentAuditEvents?: number };
        catalogue?: { albumsCount?: number };
      };
      setTelemetry({
        uptimeSeconds: Math.round(data.uptimeSeconds ?? data.process?.uptimeSeconds ?? 0),
        memoryRssMb: Math.round(data.memoryRssMb ?? data.process?.memoryRssMb ?? 0),
        ffmpegAvailable: Boolean(data.ffmpegAvailable ?? data.transcoder?.ffmpegAvailable),
        auditEventsCount: data.securityAudit?.totalRecorded ?? data.security?.recentAuditEvents ?? 0,
        activeTokensIssued: 0,
        catalogueAlbumsCount: data.catalogAlbumsCount ?? data.catalogue?.albumsCount ?? 0,
        measuredLatencyMs: latency,
      });
    } catch {
      setTelemetry(null);
      setTelemetryError('Backend API injoignable — aucune métrique factice affichée.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void fetchLiveTelemetry();
  }, [fetchLiveTelemetry]);

  const handleClearCache = () => {
    setClearing(true);
    try {
      const keysToPurge = [
        'drop_full_catalogue_snapshot_v3',
        'drop_full_catalogue_snapshot_v2',
        'drop_supabase_tracks_v2',
        'drop_admin_global_config_v1',
      ];
      keysToPurge.forEach((k) => {
        try {
          window.localStorage.removeItem(k);
        } catch {
          // Ignore
        }
      });
      onForceClearCache?.();
    } finally {
      window.setTimeout(() => setClearing(false), 500);
    }
  };

  const services = [
    {
      name: 'API Backend Express',
      status: telemetry ? 'ONLINE' : 'OFFLINE',
      latency: telemetry ? `${telemetry.measuredLatencyMs} ms` : '—',
      ok: Boolean(telemetry),
    },
    {
      name: 'Mémoire Process Node',
      status: telemetry ? 'MESURÉ' : 'INDISPONIBLE',
      latency: telemetry ? `${telemetry.memoryRssMb} Mo` : '—',
      ok: Boolean(telemetry),
    },
    {
      name: 'Transcodeur FFmpeg HLS',
      status: telemetry ? (telemetry.ffmpegAvailable ? 'PRÊT' : 'NON INSTALLÉ') : '—',
      latency: telemetry ? (telemetry.ffmpegAvailable ? 'BS.1770-4' : 'Mode direct') : '—',
      ok: Boolean(telemetry?.ffmpegAvailable),
    },
    {
      name: 'File Sync Hors-Ligne',
      status: queueLength > 0 ? 'EN ATTENTE' : 'À JOUR',
      latency: `${queueLength} ops`,
      ok: true,
    },
    {
      name: 'Journal Audit Sécurité',
      status: telemetry ? 'ACTIF' : '—',
      latency: telemetry ? `${telemetry.auditEventsCount} évts` : '—',
      ok: Boolean(telemetry),
    },
    {
      name: 'Catalogue Serveur',
      status: telemetry ? 'SYNCHRONISÉ' : '—',
      latency: telemetry ? `${telemetry.catalogueAlbumsCount} projets` : '—',
      ok: Boolean(telemetry),
    },
  ];

  return (
    <div className="flex flex-col gap-3 p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08] font-mono">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2">
        <div className="flex items-center gap-2">
          <Server className="w-4 h-4 text-emerald-400" aria-hidden="true" />
          <span className="text-xs font-bold tracking-wider uppercase text-[#F5F2EB]">
            Télémétrie Serveur Réelle (/api/admin/telemetry)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchLiveTelemetry()}
            disabled={loading}
            className="min-h-[36px] flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[#F5F2EB] text-xs font-bold cursor-pointer transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Actualiser</span>
          </button>

          <button
            type="button"
            onClick={handleClearCache}
            disabled={clearing}
            className="min-h-[36px] flex items-center gap-1.5 px-3 py-1 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-bold cursor-pointer transition disabled:opacity-50"
            title="Purger les clés réelles du cache localStorage (v3/v2)"
          >
            {clearing ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{clearing ? 'Purge...' : 'Purger Cache & Resync'}</span>
          </button>
        </div>
      </div>

      {telemetryError && (
        <div
          role="alert"
          className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs"
        >
          {telemetryError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        <div className="md:col-span-4 p-4 rounded-xl bg-[#080A0F] border border-white/[0.06] flex flex-col items-center justify-center text-center">
          <span className="text-xs text-[#A3A9BA] uppercase tracking-wider">Uptime Process API</span>
          <span className="text-2xl font-black text-emerald-400 my-1 tracking-tight tabular-nums">
            {telemetry ? `${Math.floor(telemetry.uptimeSeconds / 60)}m ${telemetry.uptimeSeconds % 60}s` : 'Hors-ligne'}
          </span>
          <span className="text-xs text-[#A3A9BA]">
            {telemetry ? `Latence mesurée : ${telemetry.measuredLatencyMs} ms` : 'En attente de connexion'}
          </span>
        </div>

        <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-2">
          {services.map((srv) => (
            <div
              key={srv.name}
              className="p-2.5 rounded-xl bg-[#080A0F] border border-white/[0.06] flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-extrabold text-[#F5F2EB] truncate" title={srv.name}>
                  {srv.name}
                </span>
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${srv.ok ? 'bg-emerald-400' : 'bg-amber-400'}`}
                  aria-hidden="true"
                />
              </div>
              <div className="flex items-center justify-between text-xs text-[#A3A9BA] mt-2">
                <span>{srv.status}</span>
                <span className="text-emerald-300 font-bold tabular-nums">{srv.latency}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="p-2.5 rounded-xl bg-[#080A0F] border border-white/[0.06] flex items-center justify-between text-xs">
        <span className="text-[#A3A9BA] truncate">Base Cloud : {supabaseHealthMsg}</span>
      </div>
    </div>
  );
};
