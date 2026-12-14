import React from 'react';
import { Coins, ArrowDownRight, ArrowUpRight, Shield } from 'lucide-react';
import { getOrCreateUserWallet } from '../../../../tokens';
import type { AppUser } from '../../../../../shared/types/domain.types';

export interface UserTokenWalletCardProps {
  user: AppUser;
}

export const UserTokenWalletCard: React.FC<UserTokenWalletCardProps> = ({ user }) => {
  const wallet = getOrCreateUserWallet(user.id);

  return (
    <div className="p-3.5 rounded-2xl bg-white border border-[#E6DFFF] shadow-[0_8px_24px_-10px_rgba(8,5,27,0.10)] flex flex-col justify-between space-y-2.5">
      <div className="flex items-center justify-between border-b border-[#E6DFFF] pb-2">
        <div className="flex items-center gap-2">
          <Coins className="w-4 h-4 text-[#D97706]" />
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#120A2E]">
            Portefeuille &amp; Grand Livre Auditeur
          </span>
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#FEF6E4] text-[#B45309] border border-[#F59E0B]/40">
          Zéro Cashout
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="p-2 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF]">
          <span className="text-[10px] font-mono uppercase text-[#5E6582] block">Solde Actuel</span>
          <span className="text-base font-mono font-extrabold text-[#D97706]">
            {wallet.availableBalanceTokens.toLocaleString('fr-FR')}
          </span>
          <span className="text-[9px] font-mono text-[#5E6582] block">JTN dispo</span>
        </div>
        <div className="p-2 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF]">
          <span className="text-[10px] font-mono uppercase text-[#5E6582] block">Total Gagné</span>
          <span className="text-base font-mono font-extrabold text-[#0D9488]">
            {wallet.lifetimeEarnedTokens.toLocaleString('fr-FR')}
          </span>
          <span className="text-[9px] font-mono text-[#5E6582] block">via missions</span>
        </div>
        <div className="p-2 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF]">
          <span className="text-[10px] font-mono uppercase text-[#5E6582] block">Dépensé Pass</span>
          <span className="text-base font-mono font-extrabold text-[#120A2E]">
            {wallet.lifetimeSpentTokens.toLocaleString('fr-FR')}
          </span>
          <span className="text-[9px] font-mono text-[#5E6582] block">en abonnements</span>
        </div>
      </div>

      <div className="p-2 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] flex items-center justify-between text-[10px] font-mono text-[#5E6582]">
        <span className="flex items-center gap-1.5 text-[#0D9488]">
          <Shield className="w-3.5 h-3.5" />
          Conformité Modèle A : Intransférable entre auditeurs
        </span>
        <span className="text-[#120A2E]/80">3 missions validées</span>
      </div>
    </div>
  );
};
