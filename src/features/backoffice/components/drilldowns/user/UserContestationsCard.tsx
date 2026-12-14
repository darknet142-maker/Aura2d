import React, { useState } from 'react';
import { HelpCircle, Check, X, AlertCircle, MessageSquare } from 'lucide-react';
import type { AppUser } from '../../../../../shared/types/domain.types';

export interface UserContestationsCardProps {
  user: AppUser;
  onToast?: (msg: string) => void;
}

interface ContestationItem {
  id: string;
  date: string;
  reason: string;
  details: string;
  requestedCompensation: number;
  status: 'PENDING' | 'RESOLVED' | 'REJECTED';
}

export const UserContestationsCard: React.FC<UserContestationsCardProps> = ({ user, onToast }) => {
  const [items, setItems] = useState<ContestationItem[]>([
    {
      id: `cont-${user.id}-1`,
      date: 'Hier à 16:30',
      reason: 'Écoute hors-ligne non synchronisée',
      details: 'L’auditeur réclame la validation d’une écoute de 50s en mode avion non comptabilisée lors du zap.',
      requestedCompensation: 25,
      status: 'PENDING',
    },
  ]);

  const handleResolve = (id: string, approve: boolean) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, status: approve ? 'RESOLVED' : 'REJECTED' } : it))
    );
    if (onToast) {
      onToast(
        approve
          ? `Contestation arbitrée en faveur de ${user.name} (+25 JTN crédités).`
          : `Contestation rejetée avec notification explicative envoyée à ${user.name}.`
      );
    }
  };

  return (
    <div className="p-4 rounded-2xl bg-white border border-[#E6DFFF] shadow-[0_8px_24px_-10px_rgba(8,5,27,0.10)] space-y-3 font-mono">
      <div className="flex items-center justify-between border-b border-[#E6DFFF] pb-2.5">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-[#E0285A]" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#4C22B8]">
            Procédures de Contestation &amp; Litiges Auditeur ({items.length})
          </h3>
        </div>
        <span className="text-[10px] text-[#D97706] font-bold">Arbitrage Humain Garanti</span>
      </div>

      <div className="space-y-2">
        {items.map((it) => (
          <div
            key={it.id}
            className="p-3 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] flex flex-col gap-2.5 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-bold text-[#120A2E]">{it.reason}</span>
                <span
                  className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${
                    it.status === 'PENDING'
                      ? 'bg-[#FEF6E4] text-[#D97706] border-[#F59E0B]/40'
                      : it.status === 'RESOLVED'
                      ? 'bg-[#E9FBF7] text-[#0D9488] border-[#0D9488]/30'
                      : 'bg-[#FFF0F4] text-[#E0285A] border-[#FF4775]/40'
                  }`}
                >
                  {it.status === 'PENDING' ? 'En attente' : it.status === 'RESOLVED' ? 'Résolue' : 'Rejetée'}
                </span>
              </div>
              <span className="text-[10px] text-[#5E6582]">{it.date}</span>
            </div>

            <p className="text-[10.5px] text-[#3F445C] leading-relaxed">{it.details}</p>

            {it.status === 'PENDING' && (
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E6DFFF]">
                <button
                  type="button"
                  onClick={() => handleResolve(it.id, false)}
                  className="px-2.5 py-1 rounded-lg bg-[#FFF0F4] hover:bg-[#FFE0E9] border border-[#FF4775]/40 text-[#BE1847] text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Rejeter</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleResolve(it.id, true)}
                  className="px-2.5 py-1 rounded-lg bg-[#E9FBF7] hover:bg-emerald-500/30 border border-[#0D9488]/30 text-[#0F766E] text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Accorder dédommagement (+{it.requestedCompensation} JTN)</span>
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

