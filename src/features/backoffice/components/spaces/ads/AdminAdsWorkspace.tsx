import React from 'react';
import { Layers, Eye, MousePointerClick } from 'lucide-react';
import { AdminBannersManager } from '../../AdminBannersManager';
import type { ReturnTypeUseDropPlatformController } from '../../../../listener/hooks/useDropPlatformController';

export interface AdminAdsWorkspaceProps {
  ctrl: ReturnTypeUseDropPlatformController;
}

export const AdminAdsWorkspace: React.FC<AdminAdsWorkspaceProps> = ({ ctrl }) => {
  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-white border border-[#E6DFFF] shadow-[0_8px_24px_-10px_rgba(8,5,27,0.10)]">
        <div className="p-3 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#F1ECFF] border border-[#681BFF]/30 flex items-center justify-center text-[#681BFF] shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-mono text-[#5E6582] uppercase">Slides Actifs</span>
            <p className="text-sm font-mono font-extrabold text-[#3F445C]">
              {ctrl.adBanners.length} Campagne(s)
            </p>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#ECFAFE] border border-cyan-500/30 flex items-center justify-center text-[#0284C7] shrink-0">
            <Eye className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-mono text-[#5E6582] uppercase">Bannières Actives</span>
            <p className="text-sm font-mono font-extrabold text-[#0284C7] tabular-nums">
              {ctrl.adBanners.filter((b) => b.active).length} active(s)
            </p>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#E9FBF7] border border-[#0D9488]/30 flex items-center justify-center text-[#0D9488] shrink-0">
            <MousePointerClick className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-mono text-[#5E6582] uppercase">Rotation Carrousel</span>
            <p className="text-sm font-mono font-extrabold text-[#0D9488] tabular-nums">
              {ctrl.adBannerSettings.slideIntervalSec}s
            </p>
          </div>
        </div>
      </div>

      <AdminBannersManager
        adBanners={ctrl.adBanners}
        setAdBanners={ctrl.setAdBanners}
        adBannerSettings={ctrl.adBannerSettings}
        setAdBannerSettings={ctrl.setAdBannerSettings}
        allTracksFlat={ctrl.allTracksFlat}
        catalogue={ctrl.catalogue}
        onSaveAndSyncAll={ctrl.handleSaveAndSyncAllAdmin}
        pushNotification={ctrl.pushNotification}
      />
    </div>
  );
};
