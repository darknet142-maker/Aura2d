import React, { useState } from 'react';
import {
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  Server,
  Music,
  Building2,
  BadgeCheck,
  ArrowRight,
} from 'lucide-react';
import type { AdminSpaceId } from '../../types/admin-spaces.types';
import type { AdminInboxCountsState } from '../../hooks/useAdminInboxCounts';

export interface OverviewAlertsIncidentCenterProps {
  onNavigateToSpace: (spaceId: AdminSpaceId) => void;
  pendingSyncCount?: number;
  tracksCount?: number;
  usersCount?: number;
  inbox?: AdminInboxCountsState;
  apiReachable?: boolean;
  latencyMs?: number | null;
}

interface LivePlatformAlert {
  id: string;
  label: string;
  status: string;
  type: 'warning' | 'success';
  actionLabel: string;
  details: string;
  space: AdminSpaceId;
  icon: React.ReactNode;
}

export const OverviewAlertsIncidentCenter: React.FC<OverviewAlertsIncidentCenterProps> = ({
  onNavigateToSpace,
  pendingSyncCount = 0,
  tracksCount = 0,
  usersCount = 0,
  inbox,
  apiReachable = true,
  latencyMs = null,
}) => {
  const [filter, setFilter] = useState<'ALL' | 'WARNING' | 'SUCCESS'>('ALL');

  const moderationTotal = inbox ? inbox.bySpace['01_MODERATION'] : 0;
  const partnersTotal = inbox ? inbox.bySpace['04_PARTNERS'] : 0;
  const blueBadgesTotal = inbox ? inbox.bySpace['03_LISTENERS'] : 0;
  const securityTotal = inbox ? inbox.bySpace['08_SECURITY'] : 0;
  const incompleteTracks = inbox ? inbox.bySpace['01_CATALOGUE'] : 0;

  const alerts: LivePlatformAlert[] = [
    {
      id: 'moderation-queue',
      label: 'Modération React, Vidéos, Commentaires & Litiges',
      status: moderationTotal > 0 ? `${moderationTotal} à traiter` : 'À jour',
      type: moderationTotal > 0 ? 'warning' : 'success',
      actionLabel: 'Modérer',
      details:
        moderationTotal > 0
          ? inbox?.tooltipsBySpace['01_MODERATION'] ||
            `${moderationTotal} signalement(s) ou réclamation(s) en attente`
          : 'Aucun signalement ou litige ouvert sur React, Pros ou Crédits',
      space: '01_MODERATION',
      icon: (
        <ShieldAlert
          className={`w-3.5 h-3.5 ${moderationTotal > 0 ? 'text-rose-400' : 'text-emerald-400'}`}
        />
      ),
    },
    {
      id: 'partners-inbox',
      label: 'Portails Artistes / Labels & Réinitialisations',
      status: partnersTotal > 0 ? `${partnersTotal} en attente` : 'À jour',
      type: partnersTotal > 0 ? 'warning' : 'success',
      actionLabel: 'Traiter',
      details:
        partnersTotal > 0
          ? inbox?.tooltipsBySpace['04_PARTNERS'] ||
            `${partnersTotal} soumission(s) ou demande(s) partenaire en attente`
          : 'Aucune soumission de titre ni réinitialisation en attente',
      space: '04_PARTNERS',
      icon: (
        <Building2
          className={`w-3.5 h-3.5 ${partnersTotal > 0 ? 'text-amber-400' : 'text-emerald-400'}`}
        />
      ),
    },
    {
      id: 'blue-badges',
      label: 'Certifications Badge Bleu & Auditeurs',
      status: blueBadgesTotal > 0 ? `${blueBadgesTotal} demande(s)` : 'Opérationnel',
      type: blueBadgesTotal > 0 ? 'warning' : 'success',
      actionLabel: 'Examiner',
      details:
        blueBadgesTotal > 0
          ? `${blueBadgesTotal} demande(s) de Badge Bleu en attente • ${usersCount} profil(s) enregistrés`
          : `${usersCount} profil(s) enregistrés • Aucune demande Badge Bleu en attente`,
      space: '03_LISTENERS',
      icon: (
        <BadgeCheck
          className={`w-3.5 h-3.5 ${blueBadgesTotal > 0 ? 'text-amber-400' : 'text-emerald-400'}`}
        />
      ),
    },
    {
      id: 'sec-incidents',
      label: 'Sécurité, Portails Suspendus & Audit',
      status: securityTotal > 0 ? `${securityTotal} alerte(s)` : 'Opérationnel',
      type: securityTotal > 0 ? 'warning' : 'success',
      actionLabel: 'Auditer',
      details:
        securityTotal > 0
          ? inbox?.tooltipsBySpace['08_SECURITY'] ||
            `${securityTotal} alerte(s) sécurité récente(s) à examiner`
          : 'Aucun événement bloquant récent détecté sur le journal serveur',
      space: '08_SECURITY',
      icon: (
        <ShieldCheck
          className={`w-3.5 h-3.5 ${securityTotal > 0 ? 'text-rose-400' : 'text-emerald-400'}`}
        />
      ),
    },
    {
      id: 'catalogue-quality',
      label: 'Qualité Catalogue & Complétude Pistes',
      status: incompleteTracks > 0 ? `${incompleteTracks} incomplet(s)` : 'Conforme',
      type: incompleteTracks > 0 ? 'warning' : 'success',
      actionLabel: 'Vérifier',
      details:
        incompleteTracks > 0
          ? `${incompleteTracks} piste(s) sans métadonnées complètes ou pochette sur ${tracksCount} titre(s)`
          : `${tracksCount} titre(s) au catalogue avec métadonnées complètes`,
      space: '01_CATALOGUE',
      icon: (
        <Music
          className={`w-3.5 h-3.5 ${incompleteTracks > 0 ? 'text-amber-400' : 'text-emerald-400'}`}
        />
      ),
    },
    {
      id: 'sync-ops',
      label: 'File de Synchronisation Hors-Ligne',
      status: pendingSyncCount > 0 ? `${pendingSyncCount} en attente` : 'Opérationnel',
      type: pendingSyncCount > 0 ? 'warning' : 'success',
      actionLabel: 'Inspecter',
      details:
        pendingSyncCount > 0
          ? `${pendingSyncCount} opération(s) store-and-forward en attente de synchronisation`
          : 'File de synchronisation vide • Données consolidées',
      space: '07_INFRASTRUCTURE',
      icon: (
        <RefreshCw
          className={`w-3.5 h-3.5 ${pendingSyncCount > 0 ? 'text-amber-400' : 'text-emerald-400'}`}
        />
      ),
    },
    {
      id: 'main-api',
      label: 'API Principale & Latence Mesurée',
      status: apiReachable
        ? latencyMs !== null
          ? `En ligne (${latencyMs} ms)`
          : 'En ligne'
        : 'Hors-ligne',
      type: apiReachable ? 'success' : 'warning',
      actionLabel: 'Télémétrie',
      details: apiReachable
        ? latencyMs !== null
          ? `Sonde /api/health confirmée en ${latencyMs} ms`
          : 'Sonde /api/health opérationnelle'
        : 'Impossible de joindre /api/health — vérifier la connexion serveur',
      space: '07_INFRASTRUCTURE',
      icon: (
        <Server
          className={`w-3.5 h-3.5 ${apiReachable ? 'text-emerald-400' : 'text-rose-400'}`}
        />
      ),
    },
  ];

  const warningCount = alerts.filter((a) => a.type === 'warning').length;
  const successCount = alerts.filter((a) => a.type === 'success').length;
  const filtered =
    filter === 'ALL'
      ? alerts
      : alerts.filter((a) => (filter === 'WARNING' ? a.type === 'warning' : a.type === 'success'));

  return (
    <div className="p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08] shadow-[0_14px_34px_-12px_rgba(6,8,14,0.88)] space-y-3 font-mono">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2.5">
        <div className="flex items-center gap-2">
          <AlertTriangle
            className={`w-4 h-4 ${warningCount > 0 ? 'text-amber-400' : 'text-emerald-400'}`}
          />
          <h3 className="text-xs font-bold tracking-wider uppercase text-[#F8FAFC]">
            Centre d&apos;Alertes Plateforme
          </h3>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border tabular-nums ${
              warningCount > 0
                ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
            }`}
          >
            {warningCount > 0 ? `${warningCount} à traiter` : 'Tout est à jour'}
          </span>
        </div>

        <div className="flex items-center gap-1 bg-[#07090E] p-1 rounded-xl border border-white/10 text-[10px]">
          {(['ALL', 'WARNING', 'SUCCESS'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setFilter(mode)}
              className={`px-2 py-0.5 rounded-lg cursor-pointer transition tabular-nums ${
                filter === mode
                  ? 'bg-white/15 text-white font-bold'
                  : 'text-[#A3A9BA] hover:text-white'
              }`}
            >
              {mode === 'ALL'
                ? `Toutes (${alerts.length})`
                : mode === 'WARNING'
                  ? `À traiter (${warningCount})`
                  : `Opérationnel (${successCount})`}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2 max-h-[300px] overflow-y-auto pr-0.5">
        {filtered.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#07090E] border border-white/[0.05] text-center text-[11px] text-[#94A3B8]">
            Aucune alerte dans cette catégorie.
          </div>
        ) : (
          filtered.map((alt) => (
            <button
              key={alt.id}
              type="button"
              onClick={() => onNavigateToSpace(alt.space)}
              className="w-full p-2.5 rounded-xl bg-[#07090E] border border-white/[0.05] hover:border-white/20 flex items-center justify-between gap-3 cursor-pointer group transition text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
              title={`Ouvrir l'espace dédié : ${alt.space}`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-lg bg-white/[0.04] shrink-0 border border-white/[0.06]">
                  {alt.icon}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-[#F8FAFC] truncate">{alt.label}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded text-[9px] font-bold shrink-0 border ${
                        alt.type === 'warning'
                          ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                          : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                      }`}
                    >
                      {alt.status}
                    </span>
                  </div>
                  <p className="text-[10px] text-[#A3A9BA] truncate mt-0.5">{alt.details}</p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0 text-[#A3A9BA] group-hover:text-emerald-400 transition-colors">
                <span className="text-[10px] hidden sm:inline">{alt.actionLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
};
