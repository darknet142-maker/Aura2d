import React from 'react';
import { ArrowDownLeft, ArrowUpRight, History } from 'lucide-react';
import type { TokenLedgerEntry } from '../types/token-economy.types';

export interface UserTokenHistoryListProps {
  history: TokenLedgerEntry[];
}

export const UserTokenHistoryList: React.FC<UserTokenHistoryListProps> = ({ history }) => {
  if (history.length === 0) {
    return (
      <div className="p-8 text-center rounded-2xl bg-[#F7F4FF] border border-[#E8EBF5] space-y-2">
        <History className="w-6 h-6 text-[#5E6582] mx-auto opacity-50" />
        <p className="text-xs text-[#3F445C] font-semibold">Aucune transaction pour le moment</p>
        <p className="text-[11px] text-[#3F445C]">Accomplissez des missions d’écoute sponsorisées pour gagner vos premiers jetons.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
      {history.map((tx) => {
        const isCredit = tx.destinationBucket === 'USER_WALLET';
        const dateStr = new Date(tx.timestampIso).toLocaleDateString('fr-FR', {
          day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
        });

        return (
          <div
            key={tx.transactionId}
            className="p-2.5 rounded-xl bg-[#F2EEFF] border border-[#E8EBF5] flex items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  isCredit ? 'bg-[#E9FBF7] text-[#0D9488]' : 'bg-[#FEF6E4] text-[#D97706]'
                }`}
              >
                {isCredit ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <div className="text-[#120A2E] font-bold truncate">
                  {tx.referenceNote || (isCredit ? 'Récompense mission' : 'Déblocage abonnement')}
                </div>
                <div className="text-[10px] text-[#5E6582] font-mono">{dateStr}</div>
              </div>
            </div>
            <div
              className={`font-mono font-extrabold text-right shrink-0 ${
                isCredit ? 'text-[#0D9488]' : 'text-[#D97706]'
              }`}
            >
              {isCredit ? `+${tx.amountTokens.toLocaleString()}` : `-${tx.amountTokens.toLocaleString()}`} jetons
            </div>
          </div>
        );
      })}
    </div>
  );
};

