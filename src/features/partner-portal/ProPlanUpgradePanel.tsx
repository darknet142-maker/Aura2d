import React, { useState } from 'react';
import { Check, Lock } from 'lucide-react';
import { DropProDBadge } from '../../shared/ui/PremiumIcons';
import {
  PRO_PLAN_OFFERS,
  resolveProSegmentForEntityType,
  type ProPlanTier,
} from '../../shared/constants/proPlans.config';

export interface ProPlanUpgradePanelProps {
  token: string;
  entityType: string;
  currentTier: ProPlanTier;
  isProActive: boolean;
  expiresAtIso?: string | null;
  lockedFeatureLabel?: string;
  onUpgraded: (message: string) => Promise<void> | void;
}

/**
 * Carte sobre et élégante de gestion d'abonnement DROP Pro (Mensuel / Annuel).
 * Aucune bannière agressive : présentée calmement sur l'onglet Abonnement Pro ou lorsqu'une
 * fonctionnalité Pro est consultée par un compte gratuit.
 */
export const ProPlanUpgradePanel: React.FC<ProPlanUpgradePanelProps> = ({
  token,
  entityType,
  currentTier,
  isProActive,
  expiresAtIso,
  lockedFeatureLabel,
  onUpgraded,
}) => {
  const segment = resolveProSegmentForEntityType(entityType);
  const spec = PRO_PLAN_OFFERS[segment];
  const [billing, setBilling] = useState<'PRO_ANNUAL' | 'PRO_MONTHLY'>('PRO_ANNUAL');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedPrice =
    billing === 'PRO_ANNUAL' ? spec.annualPriceFcfa : spec.monthlyPriceFcfa;

  const handleActivate = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/partner/me/subscription', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ tier: billing }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        chargedFcfa?: number;
      };
      if (!res.ok) {
        setErrorMsg(data.message || 'Impossible d’activer cet abonnement.');
        return;
      }
      await onUpgraded(
        `${spec.productName} (${billing === 'PRO_ANNUAL' ? 'Annuel' : 'Mensuel'}) activé — votre badge « D » Pro et toutes les fonctionnalités sont débloqués.`
      );
    } catch {
      setErrorMsg('Serveur inaccessible pour le moment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-3xl bg-white border border-[#D5DAEE] p-5 sm:p-6 space-y-5 max-w-4xl mx-auto">
      {lockedFeatureLabel && !isProActive && (
        <div className="flex items-center gap-2 text-xs text-[#2E2A68] pb-3 border-b border-[#E2E5F1]">
          <Lock className="w-4 h-4 text-[#B45309] shrink-0" aria-hidden="true" />
          <span>
            <strong className="text-[#08051B]">{lockedFeatureLabel}</strong> fait partie de l’offre{' '}
            <strong className="text-[#B45309]">{spec.productName}</strong>. Votre espace gratuit reste entièrement fonctionnel pour vos usages essentiels.
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <DropProDBadge size={20} label={spec.productName} />
            <h3 className="text-base sm:text-lg font-black text-[#2E2A68]">{spec.productName}</h3>
            {isProActive && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#E9FBF7] border border-[#0D9488]/30 text-[10.5px] font-bold text-[#0F766E]">
                Actif ({currentTier === 'PRO_ANNUAL' ? 'Annuel' : 'Mensuel'})
              </span>
            )}
          </div>
          <p className="text-xs text-[#5E6582]">
            {isProActive && expiresAtIso
              ? `Renouvellement prévu le ${new Date(expiresAtIso).toLocaleDateString('fr-FR')}. Votre badge « D » est actif.`
              : 'Choisissez votre rythme mensuel ou annuel. Aucun engagement caché.'}
          </p>
        </div>

        {/* Sélecteur Mensuel / Annuel sobre */}
        <div
          role="group"
          aria-label="Période de facturation Pro"
          className="inline-flex items-center p-1 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] text-xs"
        >
          <button
            type="button"
            onClick={() => setBilling('PRO_MONTHLY')}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition ${
              billing === 'PRO_MONTHLY' ? 'bg-[#E4E7F4] text-[#08051B]' : 'text-[#5E6582] hover:text-[#08051B]'
            }`}
          >
            Mensuel
          </button>
          <button
            type="button"
            onClick={() => setBilling('PRO_ANNUAL')}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition flex items-center gap-1.5 ${
              billing === 'PRO_ANNUAL' ? 'bg-amber-400 text-[#07090F]' : 'text-[#5E6582] hover:text-[#08051B]'
            }`}
          >
            <span>Annuel</span>
            <span className="text-[10px] opacity-85">-2 mois</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Plan Gratuit */}
        <div className="p-4 sm:p-5 rounded-2xl bg-[#EEF0F8] border border-[#E2E5F1] space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h4 className="text-sm font-extrabold text-[#2E2A68]">Standard (Gratuit)</h4>
              <p className="text-[11px] text-[#5E6582] mt-0.5">{spec.freeSummary}</p>
            </div>
            <strong className="text-lg font-black text-[#08051B] shrink-0">0 FCFA</strong>
          </div>
          <ul className="space-y-2 pt-2 border-t border-[#E2E5F1] text-xs text-[#5E6582]">
            {spec.freeFeatures.map((feat) => (
              <li key={feat} className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-[#7C8498] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Plan Pro */}
        <div className="p-4 sm:p-5 rounded-2xl bg-[#EEF0F8] border border-[#F59E0B]/40 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-sm font-extrabold text-[#B45309] flex items-center gap-1.5">
                  <DropProDBadge size={16} />
                  <span>{spec.productName}</span>
                </h4>
                <p className="text-[11px] text-[#3F445C] mt-0.5">
                  {billing === 'PRO_ANNUAL' ? spec.annualSavingsLabel : 'Facturation mensuelle souple'}
                </p>
              </div>
              <div className="text-right shrink-0">
                <strong className="text-xl font-black text-[#B45309] tabular-nums block leading-none">
                  {selectedPrice.toLocaleString('fr-FR')} F
                </strong>
                <span className="text-[10.5px] text-[#5E6582]">
                  {billing === 'PRO_ANNUAL' ? '/ an' : '/ mois'}
                </span>
              </div>
            </div>

            <ul className="space-y-2 pt-2 border-t border-[#E2E5F1] text-xs text-[#2E2A68]">
              {spec.proFeatures.map((feat) => (
                <li key={feat} className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[#0D9488] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs text-[#BE1847] font-semibold">
              {errorMsg}
            </p>
          )}

          {!isProActive && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleActivate()}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#07090F] text-xs font-black cursor-pointer transition disabled:opacity-50"
            >
              {submitting
                ? 'Activation en cours...'
                : `Passer à ${spec.productName} (${selectedPrice.toLocaleString('fr-FR')} FCFA)`}
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
