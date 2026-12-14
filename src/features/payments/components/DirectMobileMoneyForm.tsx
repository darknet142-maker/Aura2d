import React, { useId, useState } from 'react';
import { AlertCircle, ArrowRight, CreditCard, Loader2, ShieldCheck } from 'lucide-react';
import { validateGabonMobileMoneyPhone } from '../services/payment-gateway.service';
import type { PaidPlanId } from '../../../shared/constants/plans.config';
import { useAuthStore } from '../../auth/stores/useAuthStore';

export type MobileOperator = 'AIRTEL' | 'MOOV' | 'CARD';

export interface DirectMobileMoneyFormProps {
  planId: PaidPlanId;
  priceFcfa: number;
  planTitle: string;
  onSuccess: (receipt: {
    operator: MobileOperator;
    phone: string;
    txnId: string;
    amount: number;
    status: 'PENDING' | 'CONFIRMED';
    isSandboxMode?: boolean;
  }) => void;
}

export const DirectMobileMoneyForm: React.FC<DirectMobileMoneyFormProps> = ({
  planId,
  priceFcfa,
  onSuccess,
}) => {
  const [operator, setOperator] = useState<MobileOperator>('AIRTEL');
  const [phone, setPhone] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [status, setStatus] = useState<'IDLE' | 'PROCESSING' | 'SUBMITTED'>('IDLE');
  const accessToken = useAuthStore((s) => s.accessToken);
  const phoneInputId = useId();

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status === 'PROCESSING') return;
    setValidationError(null);

    if (!accessToken) {
      setValidationError('Veuillez vous connecter à votre compte DROP avant d’initier un paiement.');
      return;
    }

    const trimmed = phone.trim();
    if (!trimmed) {
      setValidationError('Veuillez saisir un numéro valide.');
      return;
    }

    let normalizedPhone = trimmed;
    if (operator === 'AIRTEL' || operator === 'MOOV') {
      const val = validateGabonMobileMoneyPhone(trimmed, operator);
      if (!val.isValid) {
        setValidationError(val.error || 'Numéro Mobile Money gabonais invalide.');
        return;
      }
      normalizedPhone = val.normalizedPhone || trimmed;
    }

    setStatus('PROCESSING');
    try {
      const apiOperator =
        operator === 'AIRTEL' ? 'AIRTEL_MONEY' : operator === 'MOOV' ? 'MOOV_MONEY' : 'CARD';
      const idempotencyKey = `pay-${planId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const res = await fetch('/api/payments/initiate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          planId,
          operator: apiOperator,
          phone: operator === 'CARD' ? undefined : normalizedPhone,
          idempotencyKey,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
        transaction?: {
          providerTxnRef: string;
          amountFcfa: number;
          status: 'PENDING' | 'CONFIRMED';
          isSandboxMode?: boolean;
        };
      };

      if (!res.ok || !data.transaction) {
        setStatus('IDLE');
        setValidationError(
          data.error ||
            data.message ||
            'Impossible d’initier la transaction auprès de la passerelle serveur.'
        );
        return;
      }

      setStatus('SUBMITTED');
      onSuccess({
        operator,
        phone: normalizedPhone,
        txnId: data.transaction.providerTxnRef,
        amount: data.transaction.amountFcfa,
        status: data.transaction.status,
        isSandboxMode: data.transaction.isSandboxMode,
      });
    } catch {
      setStatus('IDLE');
      setValidationError('Passerelle de paiement serveur inaccessible. Vérifiez votre connexion.');
    }
  };

  return (
    <form onSubmit={handlePay} className="space-y-3 font-mono text-xs" noValidate>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Opérateur de paiement">
        <button
          type="button"
          role="radio"
          aria-checked={operator === 'AIRTEL'}
          onClick={() => setOperator('AIRTEL')}
          className={`min-h-[44px] p-2.5 rounded-xl border flex items-center justify-center gap-2 cursor-pointer transition ${
            operator === 'AIRTEL'
              ? 'bg-[#EEECFD] border-[#5448EE] text-[#08051B] font-bold'
              : 'bg-[#F4F5FA] border-[#E2E5F1] text-[#5E6582] hover:text-[#08051B]'
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-[#5448EE]" aria-hidden="true" />
          <span>Airtel</span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={operator === 'MOOV'}
          onClick={() => setOperator('MOOV')}
          className={`min-h-[44px] p-2.5 rounded-xl border flex items-center justify-center gap-2 cursor-pointer transition ${
            operator === 'MOOV'
              ? 'bg-[#ECFAFE] border-cyan-400 text-[#08051B] font-bold'
              : 'bg-[#F4F5FA] border-[#E2E5F1] text-[#5E6582] hover:text-[#08051B]'
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" aria-hidden="true" />
          <span>Moov</span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={operator === 'CARD'}
          onClick={() => setOperator('CARD')}
          className={`min-h-[44px] p-2.5 rounded-xl border flex items-center justify-center gap-2 cursor-pointer transition ${
            operator === 'CARD'
              ? 'bg-[#E9FBF7] border-emerald-400 text-[#08051B] font-bold'
              : 'bg-[#F4F5FA] border-[#E2E5F1] text-[#5E6582] hover:text-[#08051B]'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Carte</span>
        </button>
      </div>

      <div className="p-3 rounded-xl bg-[#F4F5FA] border border-[#E2E5F1] space-y-2">
        <label htmlFor={phoneInputId} className="text-xs text-[#5E6582] block">
          {operator === 'CARD'
            ? 'Référence titulaire (redirection PSP)'
            : 'Numéro Mobile Money'}
        </label>
        <div className="flex items-center gap-2">
          {operator !== 'CARD' && (
            <span className="px-2.5 py-2.5 rounded-lg bg-[#F4F5FA] border border-[#E2E5F1] text-[#08051B] font-bold text-xs shrink-0">
              +241
            </span>
          )}
          <input
            id={phoneInputId}
            type={operator === 'CARD' ? 'text' : 'tel'}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={
              operator === 'AIRTEL'
                ? '074 12 34 56'
                : operator === 'MOOV'
                  ? '062 12 34 56'
                  : 'Nom du titulaire'
            }
            className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-white border border-[#D5DAEE] text-[#08051B] placeholder:text-[#5E6582]/60 text-sm font-mono"
            required
          />
        </div>

        {validationError && (
          <div
            role="alert"
            className="flex items-center gap-2 text-xs text-[#BE1847] font-semibold bg-[#FFF0F4] p-2.5 rounded-lg border border-[#FF4775]/40"
          >
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{validationError}</span>
          </div>
        )}

        <p className="text-xs text-[#3F445C]">
          {operator === 'CARD'
            ? 'La transaction est initiée côté serveur et validée uniquement après confirmation signée du prestataire.'
            : 'Une demande USSD opérateur sera créée côté serveur ; l’abonnement s’active après confirmation webhook HMAC.'}
        </p>
      </div>

      <button
        type="submit"
        disabled={status === 'PROCESSING'}
        className="w-full min-h-[48px] py-3 rounded-xl bg-[#5448EE] hover:bg-[#c0172c] text-white font-extrabold flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50"
      >
        {status === 'PROCESSING' ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>Initiation serveur en cours...</span>
          </>
        ) : (
          <>
            <span>Initier le règlement ({priceFcfa.toLocaleString('fr-FR')} FCFA)</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </>
        )}
      </button>

      <div className="flex items-center justify-between text-xs text-[#5E6582] pt-1">
        <span className="flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
          <span>Validation serveur HMAC-SHA256</span>
        </span>
        <span className="text-[#0F766E] font-semibold">Idempotent</span>
      </div>
    </form>
  );
};
