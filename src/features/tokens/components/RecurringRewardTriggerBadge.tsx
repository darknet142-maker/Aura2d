import React, { useState, useEffect } from 'react';
import { Gift, Flame, Sparkles, Check } from 'lucide-react';
import { getDailyStreakInfo, type UserStreakInfo } from '../services/recurring-reward.service';

export interface RecurringRewardTriggerBadgeProps {
  userId: string;
  onClick: () => void;
  className?: string;
}

export const RecurringRewardTriggerBadge: React.FC<RecurringRewardTriggerBadgeProps> = ({
  userId,
  onClick,
  className = '',
}) => {
  const [info, setInfo] = useState<UserStreakInfo>(() => getDailyStreakInfo(userId));

  useEffect(() => {
    setInfo(getDailyStreakInfo(userId));

    const handleBalanceUpdate = () => {
      setInfo(getDailyStreakInfo(userId));
    };

    window.addEventListener('drop:token-balance-updated', handleBalanceUpdate);
    return () => window.removeEventListener('drop:token-balance-updated', handleBalanceUpdate);
  }, [userId]);

  const canClaim = info.canClaimToday;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={canClaim ? 'Réclamer votre récompense quotidienne' : 'Consulter votre série de fidélité'}
      className={`relative px-3 py-1.5 rounded-full text-[11px] font-extrabold flex items-center gap-1.5 transition cursor-pointer select-none ${
        canClaim
          ? 'bg-[linear-gradient(135deg,#FFE6A8_0%,#FFC15E_100%)] hover:brightness-105 border border-[#F59E0B]/55 text-[#5C2D00] shadow-[0_4px_14px_rgba(245,158,11,0.28)]'
          : 'bg-[#F4F0FF] hover:bg-[#E7DFFF] border border-[#DDD3FF] text-[#4C1D95]'
      } ${className}`}
    >
      {canClaim ? (
        <>
          <Gift className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
          <span className="hidden sm:inline">Drop Quotidien</span>
          <span className="font-mono tabular-nums text-[#7C2D12]">· {info.currentTier.tokens}</span>
          <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#681BFF] ring-2 ring-white" />
        </>
      ) : (
        <>
          <Flame className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
          <span className="hidden sm:inline">Série</span>
          <span className="font-mono tabular-nums text-[#120A2E]">J{info.effectiveDay}</span>
          <Check className="w-3 h-3 text-[#059669] shrink-0 ml-0.5" />
        </>
      )}
    </button>
  );
};

