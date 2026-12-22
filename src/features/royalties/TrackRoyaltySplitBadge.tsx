import React, { useState, useMemo } from 'react';
import {
  DEFAULT_ROYALTY_SETTINGS,
  type RoyaltySettings,
} from '../economics/economicConfig';
import {
  RIGHTS_ROLE_LABELS,
  splitTrackRights,
  type RightsLine,
  type TrackRightsMeta,
} from '../economics/rightsSplitEngine';
import { formatFcfa, formatFcfaPrecise } from '../economics/formatters';

export interface TrackRoyaltySplitBadgeProps {
  trackMeta: TrackRightsMeta & { realPlays?: number };
  trackRightsLines?: RightsLine[];
  settings?: RoyaltySettings;
  onOpenEntityProfile?: (
    name: string,
    role: 'ARTIST' | 'LABEL' | 'BEATMAKER' | 'ENGINEER' | 'LYRICIST'
  ) => void;
}

export const TrackRoyaltySplitBadge: React.FC<TrackRoyaltySplitBadgeProps> = ({
  trackMeta,
  trackRightsLines,
  settings = DEFAULT_ROYALTY_SETTINGS,
  onOpenEntityProfile,
}) => {
  const [quickTipOpen, setQuickTipOpen] = useState<boolean>(false);
  const [tipConfirmedMsg, setTipConfirmedMsg] = useState<string | null>(null);

  const isrcCode =
    trackMeta.isrc ||
    `GA-DRP-26-${trackMeta.trackId.replace(/[^0-9A-Za-z]/g, '').slice(-5).padStart(5, '0').toUpperCase()}`;

  // Si aucune ligne User-Centric n'est fournie pour ce titre, calcule la ventilation sur une base nominale de 1 000 FCFA
  const computedLines = useMemo(() => {
    const filtered = (trackRightsLines ?? []).filter((l) => l.trackId === trackMeta.trackId);
    if (filtered.length > 0) return filtered;
    const estTotal = Math.max(600, Math.round((trackMeta.realPlays ?? 120) * 6.5));
    return splitTrackRights(
      {
        trackId: trackMeta.trackId,
        validStreams: trackMeta.realPlays ?? 120,
        fromSubscriptions: estTotal * 0.85,
        fromAdPool: estTotal * 0.15,
        fromEmergingFund: 0,
        fromZeroStreamPool: 0,
        total: estTotal,
      },
      { ...trackMeta, isrc: isrcCode },
      settings
    );
  }, [trackRightsLines, trackMeta, isrcCode, settings]);

  const totalTrackRoyalties = useMemo(
    () => computedLines.reduce((s, l) => s + l.amount, 0),
    [computedLines]
  );

  const masterTotal = useMemo(
    () =>
      computedLines
        .filter((l) => l.stratum === 'MASTER_DIRECT')
        .reduce((s, l) => s + l.amount, 0),
    [computedLines]
  );

  const bugadaTotal = useMemo(
    () =>
      computedLines
        .filter((l) => l.stratum === 'AUTHORSHIP_BUGADA')
        .reduce((s, l) => s + l.amount, 0),
    [computedLines]
  );

  const handleQuickTip = (amount: number, operator: 'AIRTEL' | 'MOOV') => {
    const fee = Math.round(amount * 0.02);
    const artistNet = Math.round(amount * 0.9);
    const stkRef = `STK-${Date.now().toString(36).toUpperCase()}`;
    setTipConfirmedMsg(
      `Don ${operator === 'AIRTEL' ? 'Airtel Money (*150#)' : 'Moov Money (*555#)'} validé (${stkRef}) : ${formatFcfa(artistNet)} nets reversés à ${trackMeta.artist} (${formatFcfa(amount + fee)} TTC).`
    );
  };

  return (
    <div className="bg-[#F7F4FF] border border-[#0D9488]/30 rounded-2xl p-3.5 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-[#E9FBF7] text-[#0F766E] font-mono text-[10px] font-bold">
              CERTIFIÉ BUGADA × MINISTÈRE DE LA CULTURE
            </span>
            <span className="px-2 py-0.5 rounded bg-[#F2EEFF] text-[#B45309] font-mono text-[10px]">
              ISRC : {isrcCode}
            </span>
          </div>
          <h4 className="text-xs sm:text-sm font-bold text-[#4C22B8] mt-1">
            Clé de Répartition des Royalties du Titre ({formatFcfaPrecise(totalTrackRoyalties)})
          </h4>
        </div>

        <button
          type="button"
          onClick={() => setQuickTipOpen((v) => !v)}
          className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#07080C] font-bold text-xs transition"
        >
          {quickTipOpen ? 'Masquer Soutien' : '♥ Soutenir ce titre'}
        </button>
      </div>

      {quickTipOpen && (
        <div className="p-3 rounded-xl bg-white border border-[#F59E0B]/40 space-y-2 animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#3F445C] font-medium">
              Soutien direct Mobile Money (90% net à {trackMeta.artist}, frais 2% inclus) :
            </span>
            <div className="flex flex-wrap gap-1.5">
              {[500, 1000, 2500].map((amt) => (
                <button
                  key={`airtel-${amt}`}
                  type="button"
                  onClick={() => handleQuickTip(amt, 'AIRTEL')}
                  className="px-2.5 py-1 rounded-lg bg-[#FFF0F4] hover:bg-rose-500/30 border border-[#FF4775]/40 text-[#BE1847] font-mono text-[11px] font-bold"
                >
                  Airtel {formatFcfa(amt)}
                </button>
              ))}
              {[500, 1000].map((amt) => (
                <button
                  key={`moov-${amt}`}
                  type="button"
                  onClick={() => handleQuickTip(amt, 'MOOV')}
                  className="px-2.5 py-1 rounded-lg bg-[#ECFAFE] hover:bg-[#D5F3FC] border border-[#35CCF0]/55 text-[#0369A1] font-mono text-[11px] font-bold"
                >
                  Moov {formatFcfa(amt)}
                </button>
              ))}
            </div>
          </div>
          {tipConfirmedMsg && (
            <div className="text-[11px] font-mono text-[#0F766E] bg-[#E9FBF7] border border-[#0D9488]/30 rounded-lg px-2.5 py-1.5">
              {tipConfirmedMsg}
            </div>
          )}
        </div>
      )}

      {/* Résumé 48 % Master Direct vs 12 % Droits d'Auteur BUGADA */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="p-2.5 rounded-xl bg-white border border-[#0D9488]/30">
          <span className="text-[10px] font-mono text-[#0D9488] block">
            Droits Voisins / Master (48 % du Net = 80 %)
          </span>
          <span className="font-mono text-xs sm:text-sm font-bold text-[#120A2E] block mt-0.5">
            {formatFcfaPrecise(masterTotal)}
          </span>
          <span className="text-[10px] text-[#5E6582]">
            Paiement direct DROP (Artistes, Labels, Ingés)
          </span>
        </div>

        <div className="p-2.5 rounded-xl bg-white border border-[#F59E0B]/40">
          <span className="text-[10px] font-mono text-[#B45309] block">
            Droits d&apos;Auteur &amp; Édition (12 % du Net = 20 %)
          </span>
          <span className="font-mono text-xs sm:text-sm font-bold text-[#B45309] block mt-0.5">
            {formatFcfaPrecise(bugadaTotal)}
          </span>
          <span className="text-[10px] text-[#5E6582]">
            Bordereau CRD BUGADA (Parolier &amp; Beatmaker)
          </span>
        </div>
      </div>

      {/* Ventilation nominative par ayant droit du morceau */}
      <div className="space-y-1.5">
        {computedLines.map((line, idx) => {
          const sharePct =
            totalTrackRoyalties > 0 ? Math.round((line.amount / totalTrackRoyalties) * 100) : 0;
          const mappedStudioRole =
            line.role === 'MASTER_OWNER'
              ? 'LABEL'
              : line.role === 'COMPOSER'
                ? 'BEATMAKER'
                : line.role === 'LYRICIST'
                  ? 'LYRICIST'
                  : line.role === 'SOUND_ENGINEER'
                    ? 'ENGINEER'
                    : 'ARTIST';
          return (
            <div
              key={`${line.holderName}-${line.role}-${idx}`}
              role={onOpenEntityProfile ? 'button' : undefined}
              tabIndex={onOpenEntityProfile ? 0 : undefined}
              onClick={() =>
                onOpenEntityProfile && onOpenEntityProfile(line.holderName, mappedStudioRole)
              }
              onKeyDown={(e) => {
                if (onOpenEntityProfile && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onOpenEntityProfile(line.holderName, mappedStudioRole);
                }
              }}
              className={`flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white border border-[#E6DFFF] text-xs ${
                onOpenEntityProfile ? 'cursor-pointer hover:border-[#681BFF]/45 transition' : ''
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold text-[#120A2E] truncate">{line.holderName}</span>
                <span className="px-1.5 py-0.5 rounded bg-[#F2EEFF] text-[#3F445C] font-mono text-[10px]">
                  {RIGHTS_ROLE_LABELS[line.role]}
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono text-[11px]">
                <span className="text-[#5E6582]">{sharePct}%</span>
                <span
                  className={`font-bold ${
                    line.stratum === 'MASTER_DIRECT' ? 'text-[#0F766E]' : 'text-[#B45309]'
                  }`}
                >
                  {formatFcfaPrecise(line.amount)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

