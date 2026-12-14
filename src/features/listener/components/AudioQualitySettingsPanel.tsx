import React, { useState } from 'react';
import { Check, Download, Headphones, Lock, Radio } from 'lucide-react';
import {
  DROP_AUDIO_QUALITY_TIERS,
  estimateAudioDownloadMb,
  formatEstimatedMbFr,
  useAudioQualityPreferences,
  type DropAudioQualityTier,
} from '../../../shared/constants/audioQuality.config';
import { useAuthStore } from '../../auth/stores/useAuthStore';

export interface AudioQualitySettingsPanelProps {
  compact?: boolean;
  initialMode?: 'STREAMING' | 'DOWNLOADS';
  isPremiumOverride?: boolean;
  onQualityChanged?: (scope: 'STREAMING' | 'DOWNLOADS', tier: DropAudioQualityTier) => void;
  onRequirePremium?: (tierTitle: string) => void;
}

/**
 * Interface complète des Paramètres de Qualité Audio DROP :
 * - Zéro choix automatique imposé par la connexion : l'utilisateur garde le contrôle.
 * - Hautes qualités (FLAC · Lossless et OPUS · 192 kbps) réservées au Premium (Admin = Premium par défaut).
 * - Séparation claire entre Qualité de Streaming et Qualité des Téléchargements hors ligne.
 */
export const AudioQualitySettingsPanel: React.FC<AudioQualitySettingsPanelProps> = ({
  compact = false,
  initialMode = 'STREAMING',
  isPremiumOverride,
  onQualityChanged,
  onRequirePremium,
}) => {
  const authUser = useAuthStore((s) => s.user);
  const effectivePlanId = useAuthStore((s) => s.effectivePlanId);
  const resolvedIsPremium =
    isPremiumOverride !== undefined
      ? isPremiumOverride
      : authUser?.role === 'ADMIN' || effectivePlanId !== 'FREE';

  const {
    isPremiumUser,
    streamingQuality,
    downloadQuality,
    streamingSpec,
    downloadSpec,
    setStreamingQuality,
    setDownloadQuality,
  } = useAudioQualityPreferences(resolvedIsPremium);

  const [scopeTab, setScopeTab] = useState<'STREAMING' | 'DOWNLOADS'>(initialMode);
  const [premiumGateNotice, setPremiumGateNotice] = useState<string | null>(null);

  const activeTier = scopeTab === 'STREAMING' ? streamingQuality : downloadQuality;

  const handleSelectTier = (tier: DropAudioQualityTier, tierTitle: string) => {
    setPremiumGateNotice(null);
    const result =
      scopeTab === 'STREAMING' ? setStreamingQuality(tier) : setDownloadQuality(tier);
    if (!result.ok) {
      setPremiumGateNotice(
        `« ${tierTitle} » est réservé aux abonnés DROP Premium. Passez en Premium pour débloquer OPUS 192 kbps et FLAC Lossless.`
      );
      onRequirePremium?.(tierTitle);
      return;
    }
    onQualityChanged?.(scopeTab, tier);
  };

  return (
    <section
      aria-label="Paramètres de qualité audio DROP"
      className={`rounded-2xl bg-white border border-[#DBD2FA] ${
        compact ? 'p-3.5 space-y-3' : 'p-4 sm:p-5 space-y-4'
      }`}
    >
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-sm sm:text-base font-extrabold text-[#4C22B8] flex items-center gap-2">
            <Headphones className="w-4 h-4 text-[#D97706] shrink-0" aria-hidden="true" />
            <span>Qualité audio</span>
          </h3>
          <span className="text-[10.5px] font-mono text-[#0F766E] px-2 py-0.5 rounded-full bg-[#E9FBF7] border border-[#0D9488]/30">
            {isPremiumUser ? 'Toutes qualités débloquées' : 'Contrôle manuel'}
          </span>
        </div>
        <p className="text-xs text-[#3F445C]">
          Choisissez votre expérience d’écoute. DROP applique et conserve votre choix sans modification automatique.
        </p>
      </div>

      {/* Bascule indépendante Streaming vs Téléchargements hors ligne */}
      <div
        role="tablist"
        aria-label="Contexte de qualité audio"
        className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#F2EEFF] border border-[#E6DFFF]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={scopeTab === 'STREAMING'}
          onClick={() => {
            setScopeTab('STREAMING');
            setPremiumGateNotice(null);
          }}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-left transition cursor-pointer flex items-center gap-2 ${
            scopeTab === 'STREAMING'
              ? 'bg-[#E6DCFF] border border-[#681BFF]/55 text-[#120A2E]'
              : 'border border-transparent text-[#5E6582] hover:text-[#120A2E]'
          }`}
        >
          <Radio className="w-4 h-4 text-[#681BFF] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="text-[11px] font-extrabold block truncate">Streaming</span>
            <span className="text-[10px] font-mono text-[#4C22B8] block truncate">
              {streamingSpec.codecLabel}
            </span>
          </div>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={scopeTab === 'DOWNLOADS'}
          onClick={() => {
            setScopeTab('DOWNLOADS');
            setPremiumGateNotice(null);
          }}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-left transition cursor-pointer flex items-center gap-2 ${
            scopeTab === 'DOWNLOADS'
              ? 'bg-[#ECFAFE] border border-sky-400/55 text-[#120A2E]'
              : 'border border-transparent text-[#5E6582] hover:text-[#120A2E]'
          }`}
        >
          <Download className="w-4 h-4 text-[#0284C7] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="text-[11px] font-extrabold block truncate">Téléchargements</span>
            <span className="text-[10px] font-mono text-[#4C22B8] block truncate">
              {downloadSpec.codecLabel}
            </span>
          </div>
        </button>
      </div>

      {premiumGateNotice && (
        <div
          role="status"
          aria-live="polite"
          className="p-3 rounded-xl bg-amber-400/12 border border-[#F59E0B]/40 text-xs text-[#B45309] flex items-center gap-2"
        >
          <Lock className="w-4 h-4 text-[#B45309] shrink-0" aria-hidden="true" />
          <span>{premiumGateNotice}</span>
        </div>
      )}

      {/* Les 4 paliers officiels DROP (zéro effet de lueur néon superflu) */}
      <div
        role="radiogroup"
        aria-label={`Qualité pour ${scopeTab === 'STREAMING' ? 'le streaming' : 'les téléchargements'}`}
        className="space-y-2"
      >
        {DROP_AUDIO_QUALITY_TIERS.map((tier) => {
          const selected = activeTier === tier.id;
          const locked = tier.requiresPremium && !isPremiumUser;
          const estTrackMb = estimateAudioDownloadMb(210, tier.id);
          return (
            <button
              key={tier.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-disabled={locked}
              onClick={() => handleSelectTier(tier.id, tier.title)}
              className={`w-full text-left p-3.5 rounded-2xl border transition cursor-pointer flex items-start justify-between gap-3 ${
                selected
                  ? tier.isLossless
                    ? 'bg-[#F2EEFF] border-amber-400/70'
                    : 'bg-[#ECFAFE] border-sky-400/60'
                  : locked
                    ? 'bg-[#F7F4FF]/70 border-[#E6DFFF] opacity-75 hover:border-[#F59E0B]/45'
                    : 'bg-[#F7F4FF] border-[#E6DFFF] hover:border-[#681BFF]/45'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs sm:text-sm font-extrabold text-[#120A2E]">
                    {tier.title}
                  </span>
                  {tier.badge && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF6E4] border border-[#F59E0B]/40 text-[10px] font-extrabold text-[#B45309]">
                      {locked && <Lock className="w-2.5 h-2.5" aria-hidden="true" />}
                      <span>{tier.badge}</span>
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-mono font-bold text-[#0369A1]">
                  {tier.codecLabel}
                </p>
                <p className="text-[11px] text-[#3F445C] leading-snug">
                  {tier.description}
                </p>
                <p className="text-[10px] font-mono text-[#5E6582] pt-0.5">
                  {scopeTab === 'STREAMING'
                    ? `≈ ${formatEstimatedMbFr(tier.mbPerHour)} / heure d’écoute`
                    : `≈ ${formatEstimatedMbFr(estTrackMb)} / titre (3 min 30) • ≈ ${formatEstimatedMbFr(estTrackMb * 12)} / album (12 titres)`}
                </p>
              </div>

              <span
                className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition ${
                  locked
                    ? 'border-[#F59E0B]/40 bg-[#FEF6E4] text-[#B45309]'
                    : selected
                      ? 'bg-emerald-400 border-emerald-300 text-[#07090F]'
                      : 'border-[#CFC4F5] bg-[#F7F4FF]'
                }`}
                aria-hidden="true"
              >
                {locked ? (
                  <Lock className="w-3 h-3" />
                ) : selected ? (
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                ) : null}
              </span>
            </button>
          );
        })}
      </div>

      {!compact && (
        <p className="text-[11px] text-[#5E6582] leading-relaxed pt-1 border-t border-[#E6DFFF]">
          Astuce DROP : écoutez en <strong className="text-[#4C22B8]">OPUS · 64 kbps</strong> sur données mobiles et téléchargez vos albums en <strong className="text-[#B45309]">FLAC · Lossless</strong> sur Wi-Fi (Premium). Les masters FLAC/WAV sont archivés sans dégradation cumulative.
        </p>
      )}
    </section>
  );
};
