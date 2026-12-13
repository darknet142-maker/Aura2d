import React from 'react';
import {
  Home,
  Music,
  Sliders,
  Users,
  Building2,
  Coins,
  Layers,
  Cpu,
  ShieldCheck,
  ShieldAlert,
  Clapperboard,
  PanelLeftClose,
  PanelLeft,
  Radio,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { SPRING_SNAPPY } from '../../../../shared/ui/springMotion';
import {
  ADMIN_SPACES_REGISTRY,
  type AdminSpaceId,
  type AdminSpaceDef,
} from '../../types/admin-spaces.types';

const SPACE_ICONS: Record<string, React.FC<{ className?: string }>> = {
  Home,
  Music,
  Sliders,
  Users,
  Building2,
  Coins,
  Layers,
  Cpu,
  ShieldCheck,
  ShieldAlert,
  Clapperboard,
};

export interface AdminSidebarProps {
  currentSpaceId: AdminSpaceId;
  onSelectSpace: (spaceId: AdminSpaceId) => void;
  isRealtimeConnected: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onCloseMobileDrawer?: () => void;
  inboxCountsBySpace?: Partial<Record<AdminSpaceId, number>>;
  inboxTooltipsBySpace?: Partial<Record<AdminSpaceId, string>>;
  totalPending?: number;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  currentSpaceId,
  onSelectSpace,
  isRealtimeConnected,
  isCollapsed = false,
  onToggleCollapse,
  onCloseMobileDrawer,
  inboxCountsBySpace = {},
  inboxTooltipsBySpace = {},
  totalPending = 0,
}) => {
  return (
    <aside
      aria-label="Menu latéral Tour de Contrôle Admin"
      className={`h-full flex flex-col justify-between bg-[#0D1017] border-r border-white/10 transition-all duration-200 shrink-0 ${
        isCollapsed ? 'w-16' : 'w-64 lg:w-72'
      }`}
    >
      <div className="p-3.5 space-y-3 overflow-y-auto flex-1">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
          {!isCollapsed && (
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/10 text-white border border-white/15">
                  DROP
                </span>
                <span className="text-xs font-extrabold text-[#F8FAFC] truncate">
                  Tour de Contrôle
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                <span
                  data-testid="admin-sidebar-total-pending"
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-mono font-bold tabular-nums ${
                    totalPending > 0
                      ? 'bg-[#DE1B34]/20 text-rose-200 border border-[#DE1B34]/45'
                      : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  }`}
                >
                  {totalPending > 0 ? `${totalPending} à traiter` : '0 en attente'}
                </span>
              </div>
            </div>
          )}

          {onCloseMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobileDrawer}
              aria-label="Fermer le menu latéral"
              className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/10 text-[#CBD5E1] hover:text-white flex items-center justify-center cursor-pointer transition shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label={isCollapsed ? 'Déplier la barre' : 'Replier la barre'}
                className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/10 text-[#A3A9BA] hover:text-[#F8FAFC] flex items-center justify-center cursor-pointer transition mx-auto shrink-0"
              >
                {isCollapsed ? (
                  <PanelLeft className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>
            )
          )}
        </div>

        <nav aria-label="Espaces de travail Admin Studio" className="space-y-1">
          {ADMIN_SPACES_REGISTRY.map((space: AdminSpaceDef) => {
            const isActive = currentSpaceId === space.id;
            const Icon = SPACE_ICONS[space.iconName] || Home;
            const pendingCount = Math.max(0, Number(inboxCountsBySpace[space.id] || 0));
            const detailTooltip = inboxTooltipsBySpace[space.id];
            const isUrgent = space.badgeTone === 'URGENT';
            const displayCount = pendingCount > 99 ? '99+' : String(pendingCount);

            return (
              <motion.button
                key={space.id}
                type="button"
                whileHover={{ x: isCollapsed ? 0 : 2 }}
                whileTap={{ scale: 0.98 }}
                transition={SPRING_SNAPPY}
                onClick={() => {
                  onSelectSpace(space.id);
                  onCloseMobileDrawer?.();
                }}
                title={
                  detailTooltip
                    ? `${space.code} — ${space.name} (${detailTooltip})`
                    : `${space.code} — ${space.name}`
                }
                aria-label={
                  pendingCount > 0
                    ? `${space.name} — ${pendingCount} élément${pendingCount > 1 ? 's' : ''} à traiter`
                    : space.name
                }
                data-testid={`admin-nav-${space.id}`}
                className={`relative w-full p-2 rounded-xl text-left flex items-center gap-2.5 transition cursor-pointer ${
                  isActive
                    ? 'bg-[#DE1B34] text-white shadow-md shadow-[#DE1B34]/25 font-bold'
                    : pendingCount > 0 && isUrgent
                      ? 'bg-[#DE1B34]/[0.08] border border-[#DE1B34]/25 text-white hover:bg-[#DE1B34]/[0.14]'
                      : 'bg-transparent text-[#A3A9BA] hover:bg-white/5 hover:text-[#F8FAFC]'
                }`}
              >
                <div
                  className={`relative w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    isActive ? 'bg-white/20 text-white' : 'bg-white/5 text-[#CBD5E1]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {isCollapsed && pendingCount > 0 && (
                    <span
                      aria-hidden="true"
                      className={`absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full text-[8.5px] font-mono font-extrabold tabular-nums flex items-center justify-center border border-[#0D1017] ${
                        isUrgent ? 'bg-[#DE1B34] text-white' : 'bg-[#F2C45A] text-[#141008]'
                      }`}
                    >
                      {pendingCount > 9 ? '9+' : pendingCount}
                    </span>
                  )}
                </div>

                {!isCollapsed && (
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs truncate flex items-center gap-1.5">
                        <span
                          className={`font-mono text-[10px] ${
                            isActive ? 'text-white/80' : 'text-[#A3A9BA]/70'
                          }`}
                        >
                          {space.code}
                        </span>
                        <span className="truncate">{space.name}</span>
                      </span>

                      {pendingCount > 0 && (
                        <span
                          data-testid={`admin-badge-${space.id}`}
                          className={`min-w-[20px] h-[19px] px-1.5 rounded-full text-[10px] font-mono font-extrabold tabular-nums inline-flex items-center justify-center shrink-0 ${
                            isActive
                              ? 'bg-white text-[#DE1B34]'
                              : isUrgent
                                ? 'bg-[#DE1B34] text-white'
                                : 'bg-[#F2C45A] text-[#141008]'
                          }`}
                        >
                          {displayCount}
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-[10px] truncate ${
                        isActive ? 'text-white/80' : 'text-[#A3A9BA]'
                      }`}
                    >
                      {pendingCount > 0 && detailTooltip ? detailTooltip : space.subtitle}
                    </p>
                  </div>
                )}
              </motion.button>
            );
          })}
        </nav>
      </div>

      <div className="p-3 border-t border-white/10 bg-[#080A0F] shrink-0">
        <div
          className={`flex items-center gap-2 ${
            isCollapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          <div className="flex items-center gap-1.5">
            <Radio
              className={`w-3.5 h-3.5 ${
                isRealtimeConnected ? 'text-emerald-400' : 'text-amber-400'
              }`}
            />
            {!isCollapsed && (
              <span className="text-[10px] font-mono text-[#A3A9BA]">
                {isRealtimeConnected ? '● Connecté (Live Sync)' : '● Sync serveur'}
              </span>
            )}
          </div>
          {!isCollapsed && <span className="text-[9px] font-mono text-[#A3A9BA]/60">DROP Admin</span>}
        </div>
      </div>
    </aside>
  );
};
