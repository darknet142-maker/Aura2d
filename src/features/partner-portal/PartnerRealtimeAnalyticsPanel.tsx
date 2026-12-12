import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Clock,
  Film,
  Globe,
  Headphones,
  Monitor,
  RefreshCw,
  Repeat,
  ShieldCheck,
  Smartphone,
  Tablet,
  TrendingUp,
} from 'lucide-react';
import { PresenceIndicatorLed } from '../../shared/ui/PresenceIndicatorLed';

export interface PartnerRealtimeTrackItem {
  trackId: string;
  title: string;
  artist: string;
  currentListeners: number;
  shareOfLivePct: number;
  peakConcurrentListeners: number;
  peakReachedAtIso: string | null;
  playsToday: number;
  playsWeek: number;
  playsMonth: number;
  playsYear: number;
  playsAllTime: number;
  organicPlaysAllTime: number;
  sponsoredPlaysAllTime: number;
  completionRatePct: number;
  engagementRatePct: number;
  replayRatePct: number;
  avgListenSeconds: number;
}

export interface PartnerRealtimeAnalyticsData {
  generatedAtIso: string;
  anonymizationGuarantee: 'AGGREGATED_ZERO_PII';
  totalCurrentListeners: number;
  activeTracksCount: number;
  periodSummary: {
    today: number;
    week: number;
    month: number;
    year: number;
    allTime: number;
    organicAllTime: number;
    sponsoredAllTime: number;
    bestDayDate: string | null;
    bestDayPlays: number;
  };
  allTimePeak: {
    maxConcurrentListeners: number;
    peakTrackId: string | null;
    peakTrackTitle: string | null;
    peakReachedAtIso: string | null;
    peakHourLocal: number | null;
  };
  behavior: {
    completionRatePct: number;
    engagementRatePct: number;
    replayRatePct: number;
    avgListenSeconds: number;
    deviceBreakdown: { deviceType: 'MOBILE' | 'TABLET' | 'DESKTOP'; count: number; pct: number }[];
    audioQualityBreakdown: { quality: string; count: number; pct: number }[];
    geoBreakdown: { cityLabel: string; countryCode: string; count: number; pct: number }[];
    hourlyDistribution: { hour: number; plays: number }[];
    last14DaysTrend: { dateKey: string; label: string; plays: number }[];
  };
  byTrack: PartnerRealtimeTrackItem[];
}

export interface TrackProdStatusItem {
  trackId: string;
  hasMusicVideo: boolean;
  videoStatus: 'NO_VIDEO' | 'IN_PRODUCTION' | 'RELEASED';
  openForVideoPitch: boolean;
  openForMixOrMaster: boolean;
  productionNotes: string;
}

export interface PartnerRealtimeAnalyticsPanelProps {
  token: string;
  initialAnalytics?: PartnerRealtimeAnalyticsData | null;
  entityName: string;
  onStatusNotice?: (msg: string) => void;
}

export function formatCompactCount(n: number): string {
  const safe = Math.max(0, Math.floor(n));
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, '')} M`;
  if (safe >= 1_000) return `${(safe / 1_000).toFixed(1).replace(/\.0$/, '')} K`;
  return safe.toLocaleString('fr-FR');
}

function formatDateTimeFr(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const PartnerRealtimeAnalyticsPanel: React.FC<PartnerRealtimeAnalyticsPanelProps> = ({
  token,
  initialAnalytics = null,
  entityName,
  onStatusNotice,
}) => {
  const [analytics, setAnalytics] = useState<PartnerRealtimeAnalyticsData | null>(initialAnalytics);
  const [prodStatuses, setProdStatuses] = useState<Record<string, TrackProdStatusItem>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [updatingTrackId, setUpdatingTrackId] = useState<string | null>(null);

  const fetchRealtime = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (!silent) setRefreshing(true);
      try {
        const res = await fetch('/api/partner/me/realtime', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = (await res.json()) as {
            realtimeAnalytics?: PartnerRealtimeAnalyticsData;
            productionStatusByTrack?: Record<string, TrackProdStatusItem>;
          };
          if (data.realtimeAnalytics) setAnalytics(data.realtimeAnalytics);
          if (data.productionStatusByTrack) setProdStatuses(data.productionStatusByTrack);
        }
      } finally {
        setRefreshing(false);
      }
    },
    [token]
  );

  useEffect(() => {
    void fetchRealtime(false);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchRealtime(true);
      }
    }, 5_000);
    return () => window.clearInterval(timer);
  }, [fetchRealtime]);

  const handleVideoStatusChange = async (
    trackId: string,
    videoStatus: 'NO_VIDEO' | 'IN_PRODUCTION' | 'RELEASED'
  ) => {
    setUpdatingTrackId(trackId);
    try {
      const res = await fetch(`/api/partner/me/tracks/${encodeURIComponent(trackId)}/production-status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          videoStatus,
          openForVideoPitch: videoStatus === 'NO_VIDEO',
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { productionStatus?: TrackProdStatusItem };
        if (data.productionStatus) {
          setProdStatuses((prev) => ({ ...prev, [trackId]: data.productionStatus! }));
          onStatusNotice?.('Statut du clip officiel mis à jour pour les réalisateurs sur DROP.');
        }
      }
    } finally {
      setUpdatingTrackId(null);
    }
  };

  if (!analytics) {
    return (
      <div className="p-6 rounded-2xl bg-[#0D1017] border border-white/[0.08] text-xs text-[#A3A9BA]">
        Chargement de la télémétrie temps réel...
      </div>
    );
  }

  const max14d = Math.max(1, ...analytics.behavior.last14DaysTrend.map((d) => d.plays));
  const maxHour = Math.max(1, ...analytics.behavior.hourlyDistribution.map((h) => h.plays));

  return (
    <div className="space-y-5">
      {/* 1. Bandeau Héro Temps Réel */}
      <section className="p-5 sm:p-6 rounded-3xl bg-[#0D1017] border border-emerald-500/25 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <PresenceIndicatorLed isOnline={analytics.totalCurrentListeners > 0} showLabel />
            <span className="px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[10.5px] font-semibold text-[#CBD5E1] inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              100 % Anonymisé · Aucun compte auditeur exposé
            </span>
          </div>
          <div className="flex items-baseline gap-3 flex-wrap">
            <strong className="text-3xl sm:text-5xl font-black text-white tabular-nums tracking-tight">
              {formatCompactCount(analytics.totalCurrentListeners)}
            </strong>
            <span className="text-sm sm:text-base font-bold text-emerald-300">
              {analytics.totalCurrentListeners > 1
                ? 'auditeurs écoutent vos chansons actuellement'
                : 'auditeur écoute vos chansons actuellement'}
            </span>
          </div>
          <p className="text-xs text-[#A3A9BA]">
            Catalogue {entityName} · {analytics.activeTracksCount} titre
            {analytics.activeTracksCount > 1 ? 's' : ''} en écoute simultanée · Actualisation automatique toutes les 5 s
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void fetchRealtime(false)}
            disabled={refreshing}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-xs font-bold text-white inline-flex items-center gap-2 cursor-pointer transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Actualiser le direct</span>
          </button>
          <span className="text-[10.5px] font-mono text-[#8C93A6]">
            Dernière mesure : {formatDateTimeFr(analytics.generatedAtIso)}
          </span>
        </div>
      </section>

      {/* 2. Résumé Global Multi-Périodes (Jour / Semaine / Mois / Année / Tous les temps) */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: 'Aujourd’hui (Jour)', value: analytics.periodSummary.today, accent: 'text-emerald-300' },
          { label: '7 derniers jours (Semaine)', value: analytics.periodSummary.week, accent: 'text-sky-300' },
          { label: '30 derniers jours (Mois)', value: analytics.periodSummary.month, accent: 'text-amber-300' },
          { label: 'Année en cours', value: analytics.periodSummary.year, accent: 'text-white' },
          { label: 'Tous les temps', value: analytics.periodSummary.allTime, accent: 'text-[#FF5A70]' },
        ].map((item) => (
          <div
            key={item.label}
            className="p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08] space-y-1"
          >
            <span className="text-[10.5px] uppercase tracking-wider text-[#9AA2B5] block">
              {item.label}
            </span>
            <strong className={`text-2xl font-black tabular-nums block ${item.accent}`}>
              {formatCompactCount(item.value)}
            </strong>
            <span className="text-[10px] font-mono text-[#7C8498] tabular-nums">
              {item.value.toLocaleString('fr-FR')} écoutes réelles
            </span>
          </div>
        ))}
      </section>

      {/* 3. Records, Meilleur Pic Simultané & Indicateurs de Comportement */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 p-5 rounded-2xl bg-[#0D1017] border border-amber-400/25 space-y-3">
          <div className="flex items-center gap-2 text-amber-300">
            <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-extrabold">Records &amp; Meilleur Pic d’Audience</h3>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-[#07090E] border border-white/[0.06]">
              <span className="text-[10px] uppercase text-[#9AA2B5] block">Pic simultané record</span>
              <strong className="text-2xl font-black text-amber-300 tabular-nums block mt-0.5">
                {formatCompactCount(analytics.allTimePeak.maxConcurrentListeners)}
              </strong>
              <span className="text-[10px] text-[#8C93A6] block truncate">
                {analytics.allTimePeak.peakTrackTitle
                  ? `Titre : ${analytics.allTimePeak.peakTrackTitle}`
                  : 'En attente de premier pic'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#07090E] border border-white/[0.06]">
              <span className="text-[10px] uppercase text-[#9AA2B5] block">Meilleure journée</span>
              <strong className="text-2xl font-black text-white tabular-nums block mt-0.5">
                {formatCompactCount(analytics.periodSummary.bestDayPlays)}
              </strong>
              <span className="text-[10px] text-[#8C93A6] block">
                {analytics.periodSummary.bestDayDate || 'Aucune journée pic'}
              </span>
            </div>
          </div>
          <div className="text-[11px] text-[#A3A9BA] space-y-1 pt-1 border-t border-white/[0.06]">
            <p>
              Date du pic simultané :{' '}
              <strong className="text-white">
                {formatDateTimeFr(analytics.allTimePeak.peakReachedAtIso)}
              </strong>
            </p>
            <p>
              Heure de pointe des auditeurs :{' '}
              <strong className="text-white">
                {analytics.allTimePeak.peakHourLocal !== null
                  ? `${String(analytics.allTimePeak.peakHourLocal).padStart(2, '0')}h00 – ${String(
                      (analytics.allTimePeak.peakHourLocal + 1) % 24
                    ).padStart(2, '0')}h00`
                  : 'En cours de collecte'}
              </strong>
            </p>
            <p>
              Répartition redevances :{' '}
              <strong className="text-emerald-300">
                {analytics.periodSummary.organicAllTime.toLocaleString('fr-FR')} organiques
              </strong>{' '}
              ·{' '}
              <span className="text-[#9AA2B5]">
                {analytics.periodSummary.sponsoredAllTime.toLocaleString('fr-FR')} sponsorisées
              </span>
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 p-5 rounded-2xl bg-[#0D1017] border border-white/[0.08] space-y-3">
          <div className="flex items-center gap-2 text-white">
            <TrendingUp className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-extrabold">Comportement d’Écoute &amp; Rétention</h3>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-[#07090E] border border-white/[0.06]">
              <span className="text-[10px] uppercase text-[#9AA2B5] block">Complétion</span>
              <strong className="text-xl font-black text-emerald-300 tabular-nums">
                {analytics.behavior.completionRatePct}%
              </strong>
              <span className="text-[10px] text-[#7C8498] block">Écoutes jusqu’au bout</span>
            </div>
            <div className="p-3 rounded-xl bg-[#07090E] border border-white/[0.06]">
              <span className="text-[10px] uppercase text-[#9AA2B5] block">Engagement</span>
              <strong className="text-xl font-black text-amber-300 tabular-nums">
                {analytics.behavior.engagementRatePct}%
              </strong>
              <span className="text-[10px] text-[#7C8498] block">Likes, partages, recos</span>
            </div>
            <div className="p-3 rounded-xl bg-[#07090E] border border-white/[0.06]">
              <span className="text-[10px] uppercase text-[#9AA2B5] flex items-center gap-1">
                <Repeat className="w-3 h-3" /> Réécoute
              </span>
              <strong className="text-xl font-black text-sky-300 tabular-nums">
                {analytics.behavior.replayRatePct}%
              </strong>
              <span className="text-[10px] text-[#7C8498] block">Titres rejoués</span>
            </div>
            <div className="p-3 rounded-xl bg-[#07090E] border border-white/[0.06]">
              <span className="text-[10px] uppercase text-[#9AA2B5] flex items-center gap-1">
                <Clock className="w-3 h-3" /> Durée moy.
              </span>
              <strong className="text-xl font-black text-white tabular-nums">
                {Math.floor(analytics.behavior.avgListenSeconds / 60)}:
                {String(analytics.behavior.avgListenSeconds % 60).padStart(2, '0')}
              </strong>
              <span className="text-[10px] text-[#7C8498] block">Par session validée</span>
            </div>
          </div>

          {/* Courbe 14 jours */}
          <div className="pt-2">
            <div className="flex items-center justify-between text-[10.5px] text-[#9AA2B5] mb-2">
              <span className="font-bold text-white">Vélocité quotidienne (14 derniers jours)</span>
              <span>Écoutes validées / jour</span>
            </div>
            <div className="grid grid-cols-14 gap-1 items-end h-20 px-1 pt-2 rounded-xl bg-[#07090E] border border-white/[0.06]">
              {analytics.behavior.last14DaysTrend.map((d) => {
                const hPct = Math.max(6, Math.round((d.plays / max14d) * 100));
                return (
                  <div
                    key={d.dateKey}
                    className="flex flex-col items-center justify-end h-full gap-1"
                    title={`${d.label} : ${d.plays} écoutes`}
                  >
                    <div
                      className={`w-full rounded-t ${
                        d.plays > 0 ? 'bg-emerald-400/80' : 'bg-white/10'
                      }`}
                      style={{ height: `${hPct}%` }}
                    />
                    <span className="text-[8.5px] text-[#7C8498] hidden sm:block">{d.label.slice(0, 2)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Détail Temps Réel & Historique Par Titre + Statut Clip Officiel */}
      <section className="rounded-2xl bg-[#0D1017] border border-white/[0.08] overflow-hidden">
        <div className="px-4 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#DE1B34]" aria-hidden="true" />
              Détail Temps Réel, Pics &amp; Statut Clip par Chanson ({analytics.byTrack.length})
            </h3>
            <p className="text-[11px] text-[#9AA2B5]">
              Indiquez si une chanson n’a pas encore de clip pour recevoir des propositions de réalisateurs sur DROP.
            </p>
          </div>
        </div>

        {analytics.byTrack.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#9AA2B5]">
            Aucun titre publié sur votre catalogue pour le moment.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] text-[10px] uppercase text-[#9AA2B5] bg-[#07090E]/80">
                  <th className="py-2.5 px-3">Chanson</th>
                  <th className="py-2.5 px-3">En direct</th>
                  <th className="py-2.5 px-3">Pic simultané</th>
                  <th className="py-2.5 px-3">Jour / Sem. / Mois</th>
                  <th className="py-2.5 px-3">Année / Total</th>
                  <th className="py-2.5 px-3">Comportement</th>
                  <th className="py-2.5 px-3">Statut Clip Officiel</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {analytics.byTrack.map((tr) => {
                  const prod = prodStatuses[tr.trackId];
                  const videoStatus = prod?.videoStatus || 'NO_VIDEO';
                  return (
                    <tr key={tr.trackId} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-3">
                        <p className="font-bold text-white truncate max-w-[200px]">{tr.title}</p>
                        <span className="text-[10.5px] text-[#9AA2B5]">{tr.artist}</span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <PresenceIndicatorLed isOnline={tr.currentListeners > 0} size="sm" />
                          <strong
                            className={`tabular-nums ${
                              tr.currentListeners > 0 ? 'text-emerald-300' : 'text-[#8C93A6]'
                            }`}
                          >
                            {formatCompactCount(tr.currentListeners)}
                          </strong>
                          {tr.shareOfLivePct > 0 && (
                            <span className="text-[10px] text-[#9AA2B5]">({tr.shareOfLivePct}%)</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 tabular-nums">
                        <strong className="text-amber-300 block">
                          {formatCompactCount(tr.peakConcurrentListeners)}
                        </strong>
                        <span className="text-[10px] text-[#7C8498]">
                          {tr.peakReachedAtIso ? formatDateTimeFr(tr.peakReachedAtIso) : '—'}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-[11px]">
                        <span className="text-emerald-300">{formatCompactCount(tr.playsToday)}</span>
                        {' / '}
                        <span className="text-sky-300">{formatCompactCount(tr.playsWeek)}</span>
                        {' / '}
                        <span className="text-amber-200">{formatCompactCount(tr.playsMonth)}</span>
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-[11px]">
                        <span className="text-white">{formatCompactCount(tr.playsYear)}</span>
                        {' / '}
                        <strong className="text-white">{formatCompactCount(tr.playsAllTime)}</strong>
                      </td>
                      <td className="py-3 px-3 text-[11px] tabular-nums">
                        <span className="text-emerald-300 font-semibold">{tr.completionRatePct}% compl.</span>
                        <span className="text-[#8C93A6] block">
                          {tr.engagementRatePct}% eng. · {tr.replayRatePct}% rééc.
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          <Film className="w-3.5 h-3.5 text-[#9AA2B5] shrink-0" aria-hidden="true" />
                          <select
                            value={videoStatus}
                            disabled={updatingTrackId === tr.trackId}
                            aria-label={`Statut du clip officiel pour ${tr.title}`}
                            onChange={(e) =>
                              void handleVideoStatusChange(
                                tr.trackId,
                                e.target.value as 'NO_VIDEO' | 'IN_PRODUCTION' | 'RELEASED'
                              )
                            }
                            className="px-2 py-1 rounded-lg bg-[#07090E] border border-white/15 text-[11px] font-semibold text-white outline-none focus:border-amber-400 cursor-pointer"
                          >
                            <option value="NO_VIDEO">Sans clip (Ouvert réalisateurs)</option>
                            <option value="IN_PRODUCTION">Clip en production</option>
                            <option value="RELEASED">Clip déjà sorti</option>
                          </select>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 5. Répartitions Anonymisées : Territoires, Appareils, Qualité Audio & Profil Horaire */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08] space-y-2.5">
          <h4 className="text-xs font-extrabold text-white flex items-center gap-1.5">
            <Globe className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            Territoires d’écoute (agrégés)
          </h4>
          {analytics.behavior.geoBreakdown.length === 0 ? (
            <p className="text-[11px] text-[#8C93A6]">
              Les zones géographiques agrégées apparaîtront dès les prochaines écoutes validées.
            </p>
          ) : (
            <div className="space-y-2">
              {analytics.behavior.geoBreakdown.slice(0, 6).map((g) => (
                <div key={`${g.cityLabel}-${g.countryCode}`} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-white font-semibold">
                      {g.cityLabel} ({g.countryCode})
                    </span>
                    <span className="font-mono text-[#A3A9BA] tabular-nums">
                      {g.pct}% ({g.count})
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                    <div className="h-full bg-emerald-400 rounded-full" style={{ width: `${g.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08] space-y-2.5">
          <h4 className="text-xs font-extrabold text-white flex items-center gap-1.5">
            <Headphones className="w-4 h-4 text-amber-400" aria-hidden="true" />
            Appareils &amp; Qualité Audio
          </h4>
          <div className="space-y-1.5">
            {analytics.behavior.deviceBreakdown.map((d) => {
              const Icon =
                d.deviceType === 'MOBILE' ? Smartphone : d.deviceType === 'TABLET' ? Tablet : Monitor;
              return (
                <div key={d.deviceType} className="flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1.5 text-[#CBD5E1]">
                    <Icon className="w-3.5 h-3.5 text-[#9AA2B5]" />
                    {d.deviceType}
                  </span>
                  <span className="font-mono text-white font-bold tabular-nums">{d.pct}%</span>
                </div>
              );
            })}
          </div>
          <div className="pt-2 border-t border-white/[0.06] space-y-1">
            <span className="text-[10px] uppercase text-[#9AA2B5] block">Qualités consommées</span>
            {analytics.behavior.audioQualityBreakdown.length === 0 ? (
              <span className="text-[11px] text-[#8C93A6]">OPUS / FLAC en attente d’écoutes</span>
            ) : (
              analytics.behavior.audioQualityBreakdown.map((q) => (
                <div key={q.quality} className="flex items-center justify-between text-[11px]">
                  <span className="text-amber-200 font-mono">{q.quality}</span>
                  <span className="font-mono text-[#A3A9BA] tabular-nums">{q.pct}%</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08] space-y-2.5">
          <h4 className="text-xs font-extrabold text-white flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-sky-400" aria-hidden="true" />
            Profil Horaire (00h – 23h UTC)
          </h4>
          <div className="grid grid-cols-12 gap-1 items-end h-24 pt-2 px-1 rounded-xl bg-[#07090E] border border-white/[0.06]">
            {analytics.behavior.hourlyDistribution
              .filter((_, i) => i % 2 === 0)
              .map((h) => {
                const pairPlays =
                  h.plays + (analytics.behavior.hourlyDistribution[h.hour + 1]?.plays || 0);
                const pct = Math.max(8, Math.round((pairPlays / (maxHour * 2)) * 100));
                return (
                  <div
                    key={h.hour}
                    className="flex flex-col items-center justify-end h-full gap-1"
                    title={`${h.hour}h-${h.hour + 2}h : ${pairPlays} écoutes`}
                  >
                    <div
                      className={`w-full rounded-t ${pairPlays > 0 ? 'bg-sky-400/80' : 'bg-white/10'}`}
                      style={{ height: `${pct}%` }}
                    />
                    <span className="text-[8px] text-[#7C8498]">{h.hour}h</span>
                  </div>
                );
              })}
          </div>
          <p className="text-[10.5px] text-[#8C93A6]">
            Idéal pour programmer l’heure de sortie de votre prochain single ou annonce DROP.
          </p>
        </div>
      </section>
    </div>
  );
};
