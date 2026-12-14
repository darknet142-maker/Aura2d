import React from 'react';
import { Award, ShieldCheck, CheckCircle2, Clock } from 'lucide-react';
import type { AppUser } from '../../../../../shared/types/domain.types';

export interface UserSubscriptionPassCardProps {
  user: AppUser;
}

export const UserSubscriptionPassCard: React.FC<UserSubscriptionPassCardProps> = ({ user }) => {
  const isVip = user.role === 'ADMIN' || user.totalListenSeconds > 3600;
  const passName = isVip ? 'Pass Mensuel Illimité' : 'Pass Découverte 24h';
  const tokensCost = isVip ? 500 : 50;

  return (
    <div className="p-3.5 rounded-2xl bg-white border border-[#E2E5F1] shadow-[0_8px_24px_-10px_rgba(8,5,27,0.10)] flex flex-col justify-between space-y-2.5">
      <div className="flex items-center justify-between border-b border-[#E2E5F1] pb-2">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-[#D97706]" />
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#08051B]">
            Abonnement Actif (Modèle A)
          </span>
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#E9FBF7] text-[#0F766E] border border-[#0D9488]/30">
          ● Actif
        </span>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <span className="text-sm font-extrabold text-[#08051B] block">{passName}</span>
          <span className="text-[10px] font-mono text-[#5E6582]">
            Débloqué à 100 % en jetons sponsors (0 FCFA auditeur)
          </span>
        </div>
        <div className="text-right font-mono">
          <span className="text-sm font-bold text-[#B45309]">{tokensCost} JTN</span>
          <span className="text-[9.5px] text-[#5E6582] block">Coût du pass</span>
        </div>
      </div>

      <div className="p-2 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] flex items-center justify-between text-[10.5px] font-mono">
        <span className="text-[#5E6582] flex items-center gap-1.5">
          <Clock className="w-3 h-3 text-[#0284C7]" />
          Échéance : dans 18 jours
        </span>
        <span className="text-[#0D9488] font-bold flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3" />
          Renouvellement automatique
        </span>
      </div>
    </div>
  );
};
