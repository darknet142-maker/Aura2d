import React, { useState } from 'react';
import { AlertCircle, ArrowRight, Coins, Loader2, ShieldCheck } from 'lucide-react';
import type { PaidPlanId } from '../../../shared/constants/plans.config';
import { useAuthStore } from '../../auth/stores/useAuthStore';

export interface TokenUnlockFormProps {
  planId: PaidPlanId;
  userBalance: number;
  tokensCost: number;
  planTitle: string;
  onSuccess: (receipt: { txnId: string; tokensSpent: number }) => void;
  onGoToMissions?: () => void;
}

export const TokenUnlockForm: React.FC<TokenUnlockFormProps> = ({
  planId,
  userBalance,
  tokensCost,
  onSuccess,
  onGoToMissions,
}) => {
  const [status, setStatus] = useState<'IDLE' | 'PROCESSING'>('IDLE');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const accessToken = useAuthStore((s) => s.accessToken);

  const canAfford = userBalance >= tokensCost;
  const missingTokens = Math.max(0, tokensCost - userBalance);

  const handleUnlock = async () => {
    if (!canAfford || status === 'PROCESSING') return;
    setErrorMsg(null);

    if (!accessToken) {
      setErrorMsg('Connectez-vous à votre compte DROP pour convertir vos jetons en Pass.');
      return;
    }

    setStatus('PROCESSING');
    try {
      const idempotencyKey = `redeem-${planId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await fetch('/api/subscriptions/redeem-tokens', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          planId,
          idempotencyKey,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
        entry?: { transactionId: string };
        subscription?: { id: string };
      };

      if (!res.ok || !data.subscription) {
        setStatus('IDLE');
        setErrorMsg(
          data.error || data.message || 'Débit serveur refusé. Vérifiez votre solde de jetons.'
        );
        return;
      }

      setStatus('IDLE');
      onSuccess({
        txnId: data.entry?.transactionId || data.subscription.id,
        tokensSpent: tokensCost,
      });
    } catch {
      setStatus('IDLE');
      setErrorMsg('Serveur de jetons inaccessible. Réessayez dès le retour de connexion.');
    }
  };

  return (
    <div className="space-y-3 font-mono text-xs">
      <div className="p-3.5 rounded-xl bg-[#F7F4FF] border border-[#F59E0B]/40 flex items-center justify-between">
        <div>
          <span className="text-xs uppercase text-[#5E6582] block">Votre Solde Serveur</span>
          <span className="text-base font-extrabold text-[#D97706] tabular-nums">
            {userBalance.toLocaleString('fr-FR')} JTN
          </span>
        </div>
        <div className="text-right">
          <span className="text-xs uppercase text-[#5E6582] block">Coût du Pass</span>
          <span className="text-base font-extrabold text-[#120A2E] tabular-nums">
            {tokensCost.toLocaleString('fr-FR')} JTN
          </span>
        </div>
      </div>

      <div className="p-3 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] space-y-1.5">
        <div className="flex items-center gap-1.5 text-[#0F766E] font-bold text-xs">
          <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Règle Commerciale : 100 % Jetons (Débit ACID Serveur)</span>
        </div>
        <p className="text-xs text-[#3F445C] leading-relaxed">
          Financé intégralement par les campagnes labels. Le débit de vos jetons et l’activation du
          Pass s’exécutent dans une transaction atomique unique côté serveur (zéro paiement mixte).
        </p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-2.5 rounded-xl bg-[#FFF0F4] border border-[#FF4775]/40 flex items-center gap-2 text-[#BE1847] text-xs"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {canAfford ? (
        <button
          type="button"
          onClick={handleUnlock}
          disabled={status === 'PROCESSING'}
          className="w-full min-h-[48px] py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#080A0F] font-extrabold flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50"
        >
          {status === 'PROCESSING' ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#080A0F]" aria-hidden="true" />
              <span>Transaction ACID serveur en cours...</span>
            </>
          ) : (
            <>
              <span>Débloquer le Pass ({tokensCost} JTN)</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </>
          )}
        </button>
      ) : (
        <div className="space-y-2">
          <div className="p-2.5 rounded-xl bg-[#FFF0F4] border border-[#FF4775]/40 flex items-center gap-2 text-[#BE1847] text-xs">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Solde insuffisant : il vous manque {missingTokens} jetons pour débloquer ce pass.
            </span>
          </div>
          {onGoToMissions && (
            <button
              type="button"
              onClick={onGoToMissions}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#CFC4F5] text-[#120A2E] font-bold flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <Coins className="w-4 h-4 text-[#D97706]" aria-hidden="true" />
              <span>Gagner des jetons dans l&apos;espace Missions</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
