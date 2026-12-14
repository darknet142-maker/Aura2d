import React from 'react';
import { Award, Coins, CheckCircle2, Clock, Building2 } from 'lucide-react';
import type { AppUser } from '../../../../../shared/types/domain.types';

export interface UserCompletedMissionsCardProps {
  user: AppUser;
}

interface CompletedMission {
  id: string;
  title: string;
  partnerName: string;
  type: string;
  completedAt: string;
  tokensEarned: number;
  ecgValidationSec: number;
}

export const UserCompletedMissionsCard: React.FC<UserCompletedMissionsCardProps> = ({ user }) => {
  const missions: CompletedMission[] = [
    {
      id: `mis-1-${user.id}`,
      title: 'Écoute sponsorisée 45s • Single Ntcham "Boma"',
      partnerName: 'Direct Prod Gabon',
      type: 'Écoute Validée 30s+',
      completedAt: 'Aujourd\'hui à 14:20',
      tokensEarned: 50,
      ecgValidationSec: 46,
    },
    {
      id: `mis-2-${user.id}`,
      title: 'Partage de Story & Réaction Émotionnelle',
      partnerName: 'Studio K & Mayena Records',
      type: 'Partage Social',
      completedAt: 'Hier à 19:45',
      tokensEarned: 30,
      ecgValidationSec: 0,
    },
    {
      id: `mis-3-${user.id}`,
      title: 'Découverte Beatmaker • Écoute Instrumentale Opus',
      partnerName: 'Gabon Music Expo',
      type: 'Curateur Beat',
      completedAt: 'Il y a 3 jours',
      tokensEarned: 40,
      ecgValidationSec: 62,
    },
  ];

  const totalMissionsTokens = missions.reduce((sum, m) => sum + m.tokensEarned, 0);

  return (
    <div className="p-4 rounded-2xl bg-white border border-[#E6DFFF] shadow-[0_8px_24px_-10px_rgba(8,5,27,0.10)] space-y-3 font-mono">
      <div className="flex items-center justify-between border-b border-[#E6DFFF] pb-2.5">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-[#D97706]" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#4C22B8]">
            Missions Partenaires Réalisées ({missions.length})
          </h3>
        </div>
        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-[#5E6582]">Total Gagné :</span>
          <span className="text-[#D97706] font-black tabular-nums">+{totalMissionsTokens} JTN</span>
        </div>
      </div>

      <div className="space-y-2">
        {missions.map((m) => (
          <div
            key={m.id}
            className="p-3 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 rounded-lg bg-[#FEF6E4] border border-amber-500/20 text-[#D97706] shrink-0">
                <Coins className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#120A2E] truncate">{m.title}</span>
                  <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-[#F7F4FF] border border-[#E6DFFF] text-[#0D9488]">
                    Complétée
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-[#5E6582] mt-0.5">
                  <span className="flex items-center gap-1">
                    <Building2 className="w-3 h-3 text-[#0284C7]" />
                    {m.partnerName}
                  </span>
                  <span>•</span>
                  <span>{m.completedAt}</span>
                  {m.ecgValidationSec > 0 && (
                    <>
                      <span>•</span>
                      <span className="text-[#0D9488] font-bold">ECG {m.ecgValidationSec}s</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="px-2.5 py-1 rounded-lg bg-[#FEF6E4] border border-[#F59E0B]/40 text-[#B45309] font-black text-xs tabular-nums">
                +{m.tokensEarned} JTN
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

