import React, { useState, useMemo } from 'react';
import {
  LISTENER_OFFERS,
  PAYMENT_CHANNEL_LABELS,
  type ListenerPlanId,
  type PaymentChannel,
  type RoyaltySettings,
} from '../economics/economicConfig';
import { computeNetBase } from '../economics/fiscalEngine';
import { formatFcfa, formatFcfaPrecise, formatPercent } from '../economics/formatters';

export interface ListenerTrackShareItem {
  trackId: string;
  title: string;
  artist: string;
  validStreams: number;
  listenSeconds: number;
}

export interface ListenerPassAndDataSaverCardProps {
  selectedPlan: ListenerPlanId;
  onSelectPlan: (plan: ListenerPlanId) => void;
  paymentChannel: PaymentChannel;
  onSelectPaymentChannel: (channel: PaymentChannel) => void;
  audioProfile: 'DATA_SAVER_32K' | 'STANDARD_96K' | 'HIRES_256K';
  onSelectAudioProfile: (profile: 'DATA_SAVER_32K' | 'STANDARD_96K' | 'HIRES_256K') => void;
  offlineDownloadedCount: number;
  listenerTracks: ListenerTrackShareItem[];
  settings: RoyaltySettings;
}

const TELECOM_BUNDLES = [
  { id: 'MICRO', label: 'Micro-forfait 50 Mo (400 FCFA)', costPerGb: 8000 },
  { id: 'MOOV_1_5G', label: 'Moov Mensuel 1,5 Go (4 500 FCFA)', costPerGb: 3000 },
  { id: 'WAMI_750M', label: 'Airtel Wami Hebdo 750 Mo (2 000 FCFA)', costPerGb: 2667 },
  { id: 'WAMI_3G', label: 'Airtel Wami Mensuel 3 Go (6 000 FCFA)', costPerGb: 2000 },
  { id: 'AIRTEL_NUIT', label: 'Airtel Nuit 500 Mo 23h-06h (400 FCFA)', costPerGb: 800 },
] as const;

const AUDIO_PROFILES = [
  {
    id: 'DATA_SAVER_32K' as const,
    label: 'Économie de données (OPUS · 64 kbps)',
    mbPerHour: 28.8,
    badge: 'Économie',
    desc: 'Consommation réduite, avec une perte de fidélité potentielle (~28,8 Mo/h).',
  },
  {
    id: 'STANDARD_96K' as const,
    label: 'Haute qualité (OPUS · 128 kbps)',
    mbPerHour: 57.6,
    badge: 'Équilibré',
    desc: 'Excellent compromis entre qualité et consommation (~57,6 Mo/h).',
  },
  {
    id: 'HIRES_256K' as const,
    label: 'Très haute qualité / Sans perte (OPUS 192 · FLAC)',
    mbPerHour: 86.4,
    badge: 'Premium audio',
    desc: 'Qualité compressée très élevée (OPUS 192) ou FLAC Lossless depuis le master.',
  },
];

export const ListenerPassAndDataSaverCard: React.FC<ListenerPassAndDataSaverCardProps> = ({
  selectedPlan,
  onSelectPlan,
  paymentChannel,
  onSelectPaymentChannel,
  audioProfile,
  onSelectAudioProfile,
  offlineDownloadedCount,
  listenerTracks,
  settings,
}) => {
  const [monthlyListenHours, setMonthlyListenHours] = useState<number>(20);
  const [selectedBundleId, setSelectedBundleId] = useState<string>('MOOV_1_5G');

  const activeOffer = LISTENER_OFFERS[selectedPlan];
  const netBreakdown = useMemo(
    () => computeNetBase(activeOffer.priceTtc, paymentChannel, settings),
    [activeOffer.priceTtc, paymentChannel, settings]
  );

  // Calcul du coût data mensuel selon le profil de compression
  const activeProfileSpec =
    AUDIO_PROFILES.find((p) => p.id === audioProfile) || AUDIO_PROFILES[0];
  const bundleSpec =
    TELECOM_BUNDLES.find((b) => b.id === selectedBundleId) || TELECOM_BUNDLES[1];

  const standardStreamGb = (monthlyListenHours * 57.6) / 1000; // 128 kbps classique = 57,6 Mo/h
  const currentStreamGb = (monthlyListenHours * activeProfileProfileMb(activeProfileSpec.mbPerHour)) / 1000;
  const standardDataCostFcfa = Math.round(standardStreamGb * bundleSpec.costPerGb);
  const opusDataCostFcfa = Math.round(currentStreamGb * bundleSpec.costPerGb);
  const offlineNightCostFcfa = Math.round(currentStreamGb * 800); // Airtel Nuit 800 FCFA/Go

  // Répartition User-Centric en direct du panier de l'auditeur
  const userCentricShares = useMemo(() => {
    const valid = listenerTracks.filter((t) => t.validStreams > 0);
    const totalStreams = valid.reduce((s, t) => s + t.validStreams, 0);
    const totalCappedSec = valid.reduce(
      (s, t) => s + Math.min(t.listenSeconds, t.validStreams * settings.maxCountedSecondsPerStream),
      0
    );
    if (totalStreams === 0 || netBreakdown.rightsHoldersPool <= 0) return [];

    const byArtist = new Map<string, { artist: string; streams: number; seconds: number; weight: number }>();
    valid.forEach((t) => {
      const cappedSec = Math.min(t.listenSeconds, t.validStreams * settings.maxCountedSecondsPerStream);
      const w =
        0.5 * (t.validStreams / totalStreams) +
        0.5 * (totalCappedSec > 0 ? cappedSec / totalCappedSec : t.validStreams / totalStreams);
      const prev = byArtist.get(t.artist) ?? { artist: t.artist, streams: 0, seconds: 0, weight: 0 };
      prev.streams += t.validStreams;
      prev.seconds += t.listenSeconds;
      prev.weight += w;
      byArtist.set(t.artist, prev);
    });

    return Array.from(byArtist.values())
      .map((item) => {
        const rawAmount = netBreakdown.rightsHoldersPool * item.weight;
        const cappedAmount = Math.min(rawAmount, item.streams * settings.capPerStream);
        return {
          ...item,
          rawAmount,
          cappedAmount,
          masterDirect48: cappedAmount * settings.masterShareOfRights,
          bugadaAuthorship12: cappedAmount * (1 - settings.masterShareOfRights),
        };
      })
      .sort((a, b) => b.cappedAmount - a.cappedAmount);
  }, [listenerTracks, netBreakdown.rightsHoldersPool, settings]);

  return (
    <div className="space-y-3.5">
      {/* 1. OFFRES OFFICIELLES & PLAFOND ANTI-CANNIBALISATION */}
      <div className="bg-[#F7F4FF] border border-[#0D9488]/30 rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-[#0D9488] block">
              Simulateur Tarifaire Officiel DROP × BUGADA
            </span>
            <h4 className="text-sm font-bold text-[#4C22B8]">
              Comparer les formules Mobile Money &amp; Cache Hors-Ligne (activation via Checkout)
            </h4>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-[#E9FBF7] border border-[#0D9488]/30 text-[#0F766E] font-mono text-[10.5px]">
            Cache hors-ligne :{' '}
            {activeOffer.offlineTrackCap === null
              ? `${offlineDownloadedCount} / Illimité`
              : `${offlineDownloadedCount} / ${activeOffer.offlineTrackCap} titres max`}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {(Object.keys(LISTENER_OFFERS) as ListenerPlanId[]).map((planId) => {
            const offer = LISTENER_OFFERS[planId];
            const active = selectedPlan === planId;
            return (
              <button
                key={planId}
                type="button"
                onClick={() => onSelectPlan(planId)}
                className={`p-3 rounded-xl border text-left transition flex flex-col justify-between gap-2 ${
                  active
                    ? 'bg-[#E9FBF7] border-emerald-400 text-[#120A2E]'
                    : 'bg-white border-[#E6DFFF] text-[#3F445C] hover:border-[#681BFF]/45'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-[#120A2E]">{offer.label}</span>
                    <span className="font-mono text-xs font-extrabold text-[#B45309]">
                      {formatFcfa(offer.priceTtc)}
                    </span>
                  </div>
                  <p className="text-[10.5px] text-[#5E6582] mt-1 leading-snug">{offer.pitch}</p>
                </div>
                <ul className="space-y-1 pt-1.5 border-t border-[#E6DFFF]">
                  {offer.features.map((feat, i) => (
                    <li key={i} className="text-[10px] text-[#3F445C] flex items-start gap-1.5">
                      <span className="text-[#0D9488] font-bold">✓</span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>

        {/* Canal de paiement : Mobile Money (2%) vs Crédit d'appel DCB (40%) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6DFFF]">
          <span className="text-[11px] font-mono text-[#5E6582]">Canal d&apos;encaissement :</span>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(PAYMENT_CHANNEL_LABELS) as PaymentChannel[]).map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => onSelectPaymentChannel(ch)}
                className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-mono transition ${
                  paymentChannel === ch
                    ? 'bg-[#FEF6E4] border-amber-400 text-[#B45309] font-bold'
                    : 'bg-white border-[#E6DFFF] text-[#5E6582] hover:text-[#120A2E]'
                }`}
              >
                {PAYMENT_CHANNEL_LABELS[ch]} ({formatPercent(settings.paymentFeeRate[ch])})
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 2. BOUCLIER CONTRE LA « TAXE DATA » & CODEC OPUS 32 KBPS */}
      <div className="bg-[#F7F4FF] border border-[#F59E0B]/40 rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#B45309] block">
              Économiseur de Forfait Internet Mobile
            </span>
            <h4 className="text-xs sm:text-sm font-bold text-[#4C22B8]">
              Pourquoi le Premium + Cache Hors-Ligne coûte moins cher que le Gratuit
            </h4>
          </div>
          <span className="px-2 py-0.5 rounded bg-[#FEF6E4] text-[#B45309] font-mono text-[10.5px]">
            {monthlyListenHours}h d&apos;écoute / mois
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {AUDIO_PROFILES.map((prof) => {
            const active = audioProfile === prof.id;
            return (
              <button
                key={prof.id}
                type="button"
                onClick={() => onSelectAudioProfile(prof.id)}
                className={`p-2.5 rounded-xl border text-left transition flex flex-col justify-between gap-1 ${
                  active
                    ? 'bg-[#FEF6E4] border-amber-400 text-[#120A2E]'
                    : 'bg-white border-[#E6DFFF] text-[#3F445C] hover:border-[#681BFF]/45'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold">{prof.label}</span>
                  <span className="px-1.5 py-0.5 rounded bg-[#FEF6E4] text-[#B45309] font-mono text-[9.5px]">
                    {prof.badge}
                  </span>
                </div>
                <p className="text-[10px] text-[#5E6582] leading-snug">{prof.desc}</p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <div className="p-2.5 rounded-xl bg-white border border-[#E6DFFF] space-y-1.5">
            <label className="text-[10.5px] font-mono text-[#5E6582] flex justify-between">
              <span>Temps d&apos;écoute mensuel :</span>
              <strong className="text-[#120A2E]">{monthlyListenHours} heures / mois</strong>
            </label>
            <input
              type="range"
              min={5}
              max={60}
              step={5}
              value={monthlyListenHours}
              onChange={(e) => setMonthlyListenHours(Number(e.target.value))}
              className="w-full accent-amber-400"
            />
            <select
              value={selectedBundleId}
              onChange={(e) => setSelectedBundleId(e.target.value)}
              className="w-full bg-[#F7F4FF] border border-[#DBD2FA] rounded-lg px-2.5 py-1.5 text-[11px] text-[#120A2E]"
            >
              {TELECOM_BUNDLES.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label} — {formatFcfa(b.costPerGb)}/Go
                </option>
              ))}
            </select>
          </div>

          <div className="p-2.5 rounded-xl bg-white border border-[#0D9488]/30 flex flex-col justify-between gap-1 text-[11px]">
            <div className="flex justify-between text-[#5E6582]">
              <span>Flux classique 128 kbps ({standardStreamGb.toFixed(2)} Go) :</span>
              <span className="font-mono text-[#BE1847] font-bold">{formatFcfa(standardDataCostFcfa)} de data</span>
            </div>
            <div className="flex justify-between text-[#3F445C]">
              <span>Flux DROP sélectionné ({currentStreamGb.toFixed(2)} Go) :</span>
              <span className="font-mono text-[#B45309] font-bold">{formatFcfa(opusDataCostFcfa)} de data</span>
            </div>
            <div className="flex justify-between text-[#0F766E] pt-1 border-t border-[#E6DFFF] font-bold">
              <span>En Cache Hors-Ligne (Wi-Fi / Airtel Nuit) :</span>
              <span className="font-mono">0 à {formatFcfa(offlineNightCostFcfa)} / mois</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. TRANSPARENCE USER-CENTRIC : « OÙ VONT MES 1 500 FCFA ? » */}
      <div className="bg-[#F7F4FF] border border-[#DBD2FA] rounded-2xl p-3.5 sm:p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#0284C7] block">
              Modèle User-Centric Transparent (60 % Ayants Droit / 40 % Plateforme)
            </span>
            <h4 className="text-xs sm:text-sm font-bold text-[#4C22B8]">
              Répartition exacte de votre forfait ({formatFcfa(activeOffer.priceTtc)})
            </h4>
          </div>
          <span className="px-2 py-0.5 rounded bg-[#ECFAFE] text-[#0369A1] font-mono text-[10.5px]">
            Pot artistes : {formatFcfaPrecise(netBreakdown.rightsHoldersPool)}
          </span>
        </div>

        {activeOffer.priceTtc === 0 ? (
          <p className="text-xs text-[#5E6582]">
            En formule Gratuite, vos écoutes sont rémunérées via le fonds publicitaire mutualisé. Passez au{' '}
            <strong className="text-[#0F766E]">Premium (1 500 FCFA)</strong> pour que 60 % de votre abonnement
            financent directement les artistes gabonais que vous écoutez.
          </p>
        ) : userCentricShares.length === 0 ? (
          <p className="text-xs text-[#5E6582]">
            Aucune écoute certifiée sur la période : conformément à la convention BUGADA, les {formatFcfaPrecise(netBreakdown.rightsHoldersPool)}{' '}
            de votre pot sont reversés au prorata du Catalogue National Gabonais.
          </p>
        ) : (
          <div className="space-y-1.5">
            {userCentricShares.map((item) => (
              <div
                key={item.artist}
                className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl bg-white border border-[#E6DFFF] text-xs"
              >
                <div className="min-w-0">
                  <span className="font-bold text-[#120A2E]">{item.artist}</span>
                  <span className="text-[10.5px] font-mono text-[#5E6582] ml-2">
                    ({item.streams} écoutes • {formatPercent(item.weight)} de votre panier)
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  <span className="text-[#0F766E]" title="48 % Master Direct (Artiste & Producteur)">
                    Master: {formatFcfaPrecise(item.masterDirect48)}
                  </span>
                  <span className="text-[#B45309]" title="12 % Droits d'Auteur BUGADA (Parolier & Beatmaker)">
                    BUGADA: {formatFcfaPrecise(item.bugadaAuthorship12)}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#F2EEFF] text-[#120A2E] font-bold">
                    {formatFcfaPrecise(item.cappedAmount)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

function activeProfileProfileMb(mb: number): number {
  return mb;
}

