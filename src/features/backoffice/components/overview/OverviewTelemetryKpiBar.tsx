import React from 'react';
import { Users, Activity, Coins, DollarSign, ArrowUpRight, TrendingUp } from 'lucide-react';
import { motion } from 'motion/react';
import { SPRING_SNAPPY } from '../../../../shared/ui/springMotion';
import { PresenceIndicatorLed } from '../../../../shared/ui/PresenceIndicatorLed';
import type { AdminSpaceId } from '../../types/admin-spaces.types';

export interface OverviewTelemetryKpiBarProps {
  onNavigateToSpace: (spaceId: AdminSpaceId) => void;
  activeListenersCount?: number;
  registeredListenersCount?: number;
  todayStreamsCount?: number;
  distributedTokensCount?: number;
}

export const OverviewTelemetryKpiBar: React.FC<OverviewTelemetryKpiBarProps> = ({
  onNavigateToSpace,
  activeListenersCount = 0,
  registeredListenersCount = 0,
  todayStreamsCount = 0,
  distributedTokensCount = 0,
}) => {
  const organicStreams = Math.round(todayStreamsCount * 0.88);
  const sponsoredStreams = todayStreamsCount - organicStreams;

  const kpis = [
    {
      id: 'listeners',
      spaceId: '03_LISTENERS' as AdminSpaceId,
      label: 'Connectés en direct',
      value: activeListenersCount.toLocaleString('fr-FR'),
      delta: activeListenersCount > 0 ? 'Temps réel' : 'Hors ligne',
      deltaColor: activeListenersCount > 0 ? 'text-emerald-400' : 'text-[#A3A9BA]',
      footerLabel: `${Math.max(registeredListenersCount, activeListenersCount).toLocaleString('fr-FR')} comptes inscrits`,
      footerHighlight: activeListenersCount > 0 ? 'Témoin allumé' : 'Aucun connecté',
      icon: (
        <span className="inline-flex items-center gap-1.5">
          <PresenceIndicatorLed isOnline={activeListenersCount > 0} size="sm" />
          <Users className="w-4 h-4 text-[#5E6582]" />
        </span>
      ),
    },
    {
      id: 'streams',
      spaceId: '01_CATALOGUE' as AdminSpaceId,
      label: 'Streams du Jour',
      value: todayStreamsCount.toLocaleString('fr-FR'),
      delta: todayStreamsCount > 0 ? 'Actif' : '0 stream',
      deltaColor: todayStreamsCount > 0 ? 'text-emerald-400' : 'text-[#A3A9BA]',
      footerLabel: `${organicStreams.toLocaleString('fr-FR')} Org.`,
      footerHighlight: `${sponsoredStreams.toLocaleString('fr-FR')} Spon.`,
      icon: <Activity className="w-4 h-4 text-[#5E6582]" />,
    },
    {
      id: 'tokens',
      spaceId: '04_PARTNERS' as AdminSpaceId,
      label: 'Jetons Distribués',
      value: distributedTokensCount.toLocaleString('fr-FR'),
      delta: distributedTokensCount > 0 ? 'Ce mois-ci' : 'Solde 0',
      deltaColor: distributedTokensCount > 0 ? 'text-amber-400' : 'text-[#A3A9BA]',
      footerLabel: 'Budget Partenaires',
      footerHighlight: '100% Sponsorisé',
      icon: <Coins className="w-4 h-4 text-[#D97706]" />,
    },
    {
      id: 'finance',
      spaceId: '05_FINANCE' as AdminSpaceId,
      label: 'Pool BUGADA & DGI',
      value: `${(Math.round(organicStreams * 1.5)).toLocaleString('fr-FR')} FCFA`,
      delta: '9.5% Retenue',
      deltaColor: 'text-[#A3A9BA]',
      footerLabel: 'Streams Sponsorisés',
      footerHighlight: 'Exclus Droits Auteur',
      icon: <DollarSign className="w-4 h-4 text-[#5E6582]" />,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
      {kpis.map((kpi) => (
        <motion.div
          key={kpi.id}
          whileHover={{ y: -2 }}
          transition={SPRING_SNAPPY}
          onClick={() => onNavigateToSpace(kpi.spaceId)}
          className="p-4 rounded-2xl bg-white border border-[#E2E5F1] hover:border-[#5448EE]/45 shadow-[0_8px_24px_-10px_rgba(8,5,27,0.10)] flex flex-col justify-between cursor-pointer group transition-colors"
          title={`Accéder à l'espace : ${kpi.spaceId}`}
        >
          <div className="flex items-center justify-between text-[#5E6582]">
            <span className="text-[11px] font-mono uppercase tracking-wider">{kpi.label}</span>
            <div className="p-1.5 rounded-lg border border-[#E2E5F1] bg-[#F4F5FA]">
              {kpi.icon}
            </div>
          </div>
          <div className="my-2.5 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-mono font-black text-[#08051B] tabular-nums">
              {kpi.value}
            </span>
            <span className={`text-[11px] font-mono font-bold flex items-center tabular-nums ${kpi.deltaColor}`}>
              <TrendingUp className="w-3 h-3 mr-0.5" />
              {kpi.delta}
            </span>
          </div>
          <div className="pt-2 border-t border-[#E2E5F1] flex items-center justify-between text-[10.5px] font-mono">
            <span className="text-[#5E6582] truncate">{kpi.footerLabel}</span>
            <div className="flex items-center gap-1">
              <span className="text-[#08051B]/80 font-semibold truncate">{kpi.footerHighlight}</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#5E6582] group-hover:text-[#08051B] shrink-0" />
            </div>
          </div>
        </motion.div>
      ))}
    </div>
  );
};

