import React from 'react';
import { QrCode, CheckCircle2 } from 'lucide-react';
import type { AppUser } from '../../../../../shared/types/domain.types';
import { DropVaultShieldIcon } from '../../../../../shared/ui/PremiumIcons';

export interface UserOfflineDrmCardProps {
  user: AppUser;
}

export const UserOfflineDrmCard: React.FC<UserOfflineDrmCardProps> = ({ user }) => {
  const downloadedTracksCount = Object.values(user.trackStats || {}).filter(
    (st) => st && st.playsCount > 0
  ).length;

  return (
    <div className="p-3.5 rounded-2xl bg-white border border-[#E2E5F1] shadow-[0_8px_24px_-10px_rgba(8,5,27,0.10)] flex flex-col justify-between space-y-2.5">
      <div className="flex items-center justify-between border-b border-[#E2E5F1] pb-2">
        <div className="flex items-center gap-2">
          <DropVaultShieldIcon className="w-4 h-4" active={true} />
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#08051B]">
            Coffre Hors-Ligne &amp; DRM DRP2
          </span>
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#ECFAFE] text-[#0284C7] border border-cyan-500/30">
          AES-256-GCM
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs font-mono">
        <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] flex items-center justify-between">
          <div>
            <span className="text-[10px] text-[#5E6582] block">Titres Actifs</span>
            <span className="text-base font-extrabold text-[#08051B]">
              {downloadedTracksCount} Piste{downloadedTracksCount > 1 ? 's' : ''}
            </span>
          </div>
          <DropVaultShieldIcon className="w-4 h-4" active={downloadedTracksCount > 0} />
        </div>

        <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] flex items-center justify-between">
          <div>
            <span className="text-[10px] text-[#5E6582] block">Clé Liée Compte</span>
            <span className="text-base font-extrabold text-[#0284C7]">Auto-Destr.</span>
          </div>
          <QrCode className="w-4 h-4 text-[#0284C7]" aria-hidden="true" />
        </div>
      </div>

      <div className="p-2 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] flex items-center justify-between text-[10px] font-mono">
        <span className="text-[#5E6582]">Coffre scellé dans le navigateur</span>
        <span className="text-[#0D9488] font-bold flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
          Zéro export fichier
        </span>
      </div>
    </div>
  );
};
