import React, { useState, useMemo } from 'react';
import {
  DEFAULT_ROYALTY_SETTINGS,
  TAX_STATUS_LABELS,
  type RoyaltySettings,
} from '../economics/economicConfig';
import { RIGHTS_ROLE_LABELS, type RightsLine } from '../economics/rightsSplitEngine';
import type { PayoutStatement } from '../economics/payoutEngine';
import { formatFcfa, formatFcfaPrecise } from '../economics/formatters';

export interface ArtistRoyaltyAndTipCardProps {
  entityName: string;
  entityRole: 'ARTIST' | 'LABEL' | 'BEATMAKER' | 'ENGINEER' | 'LYRICIST';
  rightsLines?: RightsLine[];
  statement?: PayoutStatement;
  settings?: RoyaltySettings;
  onSendTip?: (params: {
    recipientName: string;
    nominalAmount: number;
    chargedToFan: number;
    artistNetAmount: number;
    platformCommission: number;
    operator: 'AIRTEL_MONEY' | 'MOOV_MONEY';
    idempotencyKey: string;
  }) => void;
}

const TIP_AMOUNTS = [500, 1000, 2500, 5000] as const;

export const ArtistRoyaltyAndTipCard: React.FC<ArtistRoyaltyAndTipCardProps> = ({
  entityName,
  entityRole,
  rightsLines = [],
  statement,
  settings = DEFAULT_ROYALTY_SETTINGS,
  onSendTip,
}) => {
  const [selectedTip, setSelectedTip] = useState<number>(1000);
  const [tipOperator, setTipOperator] = useState<'AIRTEL_MONEY' | 'MOOV_MONEY'>('AIRTEL_MONEY');
  const [passFeeToDonor, setPassFeeToDonor] = useState<boolean>(settings.tipFeePassedToDonor);
  const [tipFeedback, setTipFeedback] = useState<string | null>(null);
  const [receivedTipsTotal, setReceivedTipsTotal] = useState<number>(0);

  const entityLines = useMemo(
    () =>
      rightsLines.filter(
        (l) => l.holderName.trim().toLowerCase() === entityName.trim().toLowerCase()
      ),
    [rightsLines, entityName]
  );

  const masterDirectTotal = useMemo(
    () =>
      entityLines
        .filter((l) => l.stratum === 'MASTER_DIRECT')
        .reduce((s, l) => s + l.amount, 0),
    [entityLines]
  );

  const bugadaAuthorshipTotal = useMemo(
    () =>
      entityLines
        .filter((l) => l.stratum === 'AUTHORSHIP_BUGADA')
        .reduce((s, l) => s + l.amount, 0),
    [entityLines]
  );

  const totalGrossWithCarry = (statement?.totalGross ?? masterDirectTotal) + receivedTipsTotal;
  const thresholdPct = Math.min(100, Math.round((totalGrossWithCarry / settings.payoutThreshold) * 100));

  // Calcul du don selon l'audit (§4) : frais Mobile Money (2%) supportés par le fan pour préserver 90% artiste + 10% plateforme
  const gatewayFee = Math.round(selectedTip * settings.paymentFeeRate.MOBILE_MONEY);
  const chargedToFan = passFeeToDonor ? selectedTip + gatewayFee : selectedTip;
  const artistNetTip = Math.round(selectedTip * (1 - settings.tipCommissionRate));
  const platformNetCommission = passFeeToDonor
    ? Math.round(selectedTip * settings.tipCommissionRate)
    : Math.round(selectedTip * settings.tipCommissionRate - gatewayFee);

  const handleConfirmTip = () => {
    const idempotencyKey = `STK-${Date.now().toString(36).toUpperCase()}`;
    setReceivedTipsTotal((prev) => prev + artistNetTip);
    setTipFeedback(
      `Push STK ${tipOperator === 'AIRTEL_MONEY' ? 'Airtel Money (*150#)' : 'Moov Money (*555#)'} validé (${idempotencyKey}) : ${formatFcfa(artistNetTip)} crédités à ${entityName} !`
    );
    if (onSendTip) {
      onSendTip({
        recipientName: entityName,
        nominalAmount: selectedTip,
        chargedToFan,
        artistNetAmount: artistNetTip,
        platformCommission: platformNetCommission,
        operator: tipOperator,
        idempotencyKey,
      });
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
      {/* VOLET 1 : COMPTE SÉQUESTRE ROYALTIES (48 % MASTER DIRECT / 12 % BUGADA) */}
      <div className="bg-[#F4F5FA] border border-[#0D9488]/30 rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-3">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#0D9488]">
              Portail Ayant Droit • Convention BUGADA × Ministère de la Culture
            </span>
            <span
              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                totalGrossWithCarry >= settings.payoutThreshold
                  ? 'bg-[#E9FBF7] text-[#0F766E] border border-[#0D9488]/30'
                  : 'bg-[#FEF6E4] text-[#B45309] border border-[#F59E0B]/40'
              }`}
            >
              {totalGrossWithCarry >= settings.payoutThreshold
                ? '✓ Éligible retrait Mobile Money'
                : `Seuil retrait : ${thresholdPct}% de ${formatFcfa(settings.payoutThreshold)}`}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
            <div className="p-2.5 rounded-xl bg-white border border-[#E2E5F1]">
              <span className="text-[10px] text-[#5E6582] block">Droits Voisins / Master (48%)</span>
              <span className="font-mono text-xs sm:text-sm font-bold text-[#0F766E]">
                {formatFcfaPrecise(masterDirectTotal + receivedTipsTotal)}
              </span>
              <span className="text-[9.5px] text-[#5E6582] block mt-0.5">Paiement direct DROP</span>
            </div>

            <div className="p-2.5 rounded-xl bg-white border border-[#E2E5F1]">
              <span className="text-[10px] text-[#5E6582] block">Droits d&apos;Auteur (12%)</span>
              <span className="font-mono text-xs sm:text-sm font-bold text-[#B45309]">
                {formatFcfaPrecise(bugadaAuthorshipTotal)}
              </span>
              <span className="text-[9.5px] text-[#5E6582] block mt-0.5">Gestion collective BUGADA</span>
            </div>

            <div className="p-2.5 rounded-xl bg-white border border-[#E2E5F1] col-span-2 sm:col-span-1">
              <span className="text-[10px] text-[#5E6582] block">Net Mobile Money estimé</span>
              <span className="font-mono text-xs sm:text-sm font-bold text-[#08051B]">
                {formatFcfaPrecise(
                  (statement?.netPayable ?? masterDirectTotal * 0.89595) + receivedTipsTotal
                )}
              </span>
              <span className="text-[9.5px] text-[#5E6582] block mt-0.5">
                Après BNC (9,5%) &amp; frais (1%)
              </span>
            </div>
          </div>

          {entityLines.length > 0 && (
            <div className="pt-1 space-y-1 max-h-28 overflow-y-auto pr-1">
              {entityLines.slice(0, 5).map((line, idx) => (
                <div
                  key={`${line.trackId}-${line.role}-${idx}`}
                  className="flex items-center justify-between text-[11px] px-2.5 py-1 rounded-lg bg-white border border-[#E2E5F1]"
                >
                  <span className="text-[#3F445C] truncate">
                    <strong>{line.trackTitle}</strong> • {RIGHTS_ROLE_LABELS[line.role]}
                  </span>
                  <span
                    className={`font-mono font-bold shrink-0 ml-2 ${
                      line.stratum === 'MASTER_DIRECT' ? 'text-[#0F766E]' : 'text-[#B45309]'
                    }`}
                  >
                    {formatFcfaPrecise(line.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-1.5 pt-2 border-t border-[#E2E5F1]">
          <div className="w-full h-1.5 bg-white rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all duration-300"
              style={{ width: `${thresholdPct}%` }}
            />
          </div>
          <p className="text-[10px] text-[#5E6582] flex items-center justify-between">
            <span>
              Statut fiscal :{' '}
              <strong className="text-[#3F445C]">
                {TAX_STATUS_LABELS[statement?.taxStatus ?? (entityRole === 'LABEL' ? 'RESIDENT_COMPANY' : 'RESIDENT_INDIVIDUAL')]}
              </strong>
            </span>
            <span className="font-mono text-[#5E6582]">Report sans annulation &lt; 5 000 FCFA</span>
          </p>
        </div>
      </div>

      {/* VOLET 2 : SOUTIEN DIRECT DES FANS (TIPPING MOBILE MONEY +241) */}
      <div className="bg-[#F4F5FA] border border-[#F59E0B]/40 rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-3">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#B45309] block">
                Soutien Direct des Fans
              </span>
              <h4 className="text-xs sm:text-sm font-bold text-[#2E2A68]">
                Envoyer un don Mobile Money à {entityName}
              </h4>
            </div>
            <span className="px-2 py-0.5 rounded bg-[#FEF6E4] text-[#B45309] font-mono text-[10px] font-bold">
              90 % versés à l&apos;ayant droit
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {TIP_AMOUNTS.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setSelectedTip(amt)}
                className={`py-2 px-2 rounded-xl font-mono text-xs font-bold border transition ${
                  selectedTip === amt
                    ? 'bg-[#5448EE] border-[#5448EE] text-white'
                    : 'bg-white border-[#E2E5F1] text-[#3F445C] hover:border-[#5448EE]/45'
                }`}
              >
                {formatFcfa(amt)}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTipOperator('AIRTEL_MONEY')}
                className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-mono transition ${
                  tipOperator === 'AIRTEL_MONEY'
                    ? 'bg-[#FFF0F4] border-rose-400 text-[#BE1847] font-bold'
                    : 'bg-white border-[#E2E5F1] text-[#5E6582]'
                }`}
              >
                Airtel Money (*150#)
              </button>
              <button
                type="button"
                onClick={() => setTipOperator('MOOV_MONEY')}
                className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-mono transition ${
                  tipOperator === 'MOOV_MONEY'
                    ? 'bg-[#ECFAFE] border-sky-400 text-[#0369A1] font-bold'
                    : 'bg-white border-[#E2E5F1] text-[#5E6582]'
                }`}
              >
                Moov Money (*555#)
              </button>
            </div>

            <label className="flex items-center gap-1.5 text-[10.5px] text-[#3F445C] cursor-pointer">
              <input
                type="checkbox"
                checked={passFeeToDonor}
                onChange={(e) => setPassFeeToDonor(e.target.checked)}
                className="accent-emerald-400 rounded"
              />
              <span>Couvrir les frais Mobile Money (+{formatFcfa(gatewayFee)})</span>
            </label>
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-[#E2E5F1]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <span className="text-[#5E6582]">
              Débité : <strong className="text-[#08051B]">{formatFcfa(chargedToFan)}</strong> • Net artiste :{' '}
              <strong className="text-[#0F766E]">{formatFcfa(artistNetTip)}</strong>
            </span>
            <button
              type="button"
              onClick={handleConfirmTip}
              className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#07080C] font-sans font-bold text-xs transition"
            >
              Soutenir via Push STK ({formatFcfa(chargedToFan)})
            </button>
          </div>
          {tipFeedback && (
            <div
              role="status"
              className="px-3 py-1.5 rounded-xl bg-[#E9FBF7] border border-[#0D9488]/30 text-[#0F766E] text-[11px] font-mono"
            >
              {tipFeedback}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

