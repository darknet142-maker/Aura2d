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
      <div className="p-3.5 rounded-xl bg-[#080A0F] border border-amber-400/25 flex items-center justify-between">
        <div>
          <span className="text-xs uppercase text-[#A3A9BA] block">Votre Solde Serveur</span>
          <span className="text-base font-extrabold text-amber-400 tabular-nums">
            {userBalance.toLocaleString('fr-FR')} JTN
          </span>
        </div>
        <div className="text-right">
          <span className="text-xs uppercase text-[#A3A9BA] block">Coût du Pass</span>
          <span className="text-base font-extrabold text-[#F5F2EB] tabular-nums">
            {tokensCost.toLocaleString('fr-FR')} JTN
          </span>
        </div>
      </div>

      <div className="p-3 rounded-xl bg-[#080A0F] border border-white/[0.08] space-y-1.5">
        <div className="flex items-center gap-1.5 text-emerald-300 font-bold text-xs">
          <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Règle Commerciale : 100 % Jetons (Débit ACID Serveur)</span>
        </div>
        <p className="text-xs text-[#A3A9BA] leading-relaxed">
          Financé intégralement par les campagnes labels. Le débit de vos jetons et l’activation du
          Pass s’exécutent dans une transaction atomique unique côté serveur (zéro paiement mixte).
        </p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 flex items-center gap-2 text-rose-200 text-xs"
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
          <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-center gap-2 text-rose-300 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Solde insuffisant : il vous manque {missingTokens} jetons pour débloquer ce pass.
            </span>
          </div>
          {onGoToMissions && (
            <button
              type="button"
              onClick={onGoToMissions}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-[#F5F2EB] font-bold flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <Coins className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <span>Gagner des jetons dans l&apos;espace Missions</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
