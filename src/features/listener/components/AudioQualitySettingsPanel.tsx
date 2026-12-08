import React, { useState } from 'react';
import { Check, Download, Headphones, Radio, Sparkles } from 'lucide-react';
import {
  DROP_AUDIO_QUALITY_TIERS,
  estimateAudioDownloadMb,
  formatEstimatedMbFr,
  useAudioQualityPreferences,
  type DropAudioQualityTier,
} from '../../../shared/constants/audioQuality.config';

export interface AudioQualitySettingsPanelProps {
  compact?: boolean;
  initialMode?: 'STREAMING' | 'DOWNLOADS';
  onQualityChanged?: (scope: 'STREAMING' | 'DOWNLOADS', tier: DropAudioQualityTier) => void;
}

/**
 * Interface complète des Paramètres de Qualité Audio DROP :
 * - Zéro choix automatique imposé par la connexion : l'utilisateur garde un contrôle total.
 * - Séparation claire entre Qualité de Streaming et Qualité des Téléchargements hors ligne.
 * - Affichage de l'estimation de consommation (Mo/h et Mo pour un titre moyen de 3 min 30).
 */
export const AudioQualitySettingsPanel: React.FC<AudioQualitySettingsPanelProps> = ({
  compact = false,
  initialMode = 'STREAMING',
  onQualityChanged,
}) => {
  const {
    streamingQuality,
    downloadQuality,
    streamingSpec,
    downloadSpec,
    setStreamingQuality,
    setDownloadQuality,
  } = useAudioQualityPreferences();

  const [scopeTab, setScopeTab] = useState<'STREAMING' | 'DOWNLOADS'>(initialMode);

  const activeTier = scopeTab === 'STREAMING' ? streamingQuality : downloadQuality;

  const handleSelectTier = (tier: DropAudioQualityTier) => {
    if (scopeTab === 'STREAMING') {
      setStreamingQuality(tier);
    } else {
      setDownloadQuality(tier);
    }
    onQualityChanged?.(scopeTab, tier);
  };

  return (
    <section
      aria-label="Paramètres de qualité audio DROP"
      className={`rounded-2xl bg-[#0D1018] border border-white/[0.1] ${
        compact ? 'p-3.5 space-y-3' : 'p-4 sm:p-5 space-y-4'
      }`}
    >
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC] flex items-center gap-2">
            <Headphones className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span>Qualité audio</span>
          </h3>
          <span className="text-[10.5px] font-mono text-emerald-300 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25">
            Contrôle manuel permanent
          </span>
        </div>
        <p className="text-xs text-[#A3A9BA]">
          Choisissez votre expérience d’écoute. DROP conserve votre choix sans le modifier automatiquement selon votre connexion.
        </p>
      </div>

      {/* Bascule indépendante Streaming vs Téléchargements hors ligne */}
      <div
        role="tablist"
        aria-label="Contexte de qualité audio"
        className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#07090E] border border-white/[0.08]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={scopeTab === 'STREAMING'}
          onClick={() => setScopeTab('STREAMING')}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-left transition cursor-pointer flex items-center gap-2 ${
            scopeTab === 'STREAMING'
              ? 'bg-[#DE1B34]/20 border border-[#DE1B34]/55 text-white'
              : 'border border-transparent text-[#A3A9BA] hover:text-white'
          }`}
        >
          <Radio className="w-4 h-4 text-[#DE1B34] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="text-[11px] font-extrabold block truncate">Streaming</span>
            <span className="text-[10px] font-mono text-[#CBD5E1] block truncate">
              {streamingSpec.codecLabel}
            </span>
          </div>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={scopeTab === 'DOWNLOADS'}
          onClick={() => setScopeTab('DOWNLOADS')}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-left transition cursor-pointer flex items-center gap-2 ${
            scopeTab === 'DOWNLOADS'
              ? 'bg-sky-500/20 border border-sky-400/55 text-white'
              : 'border border-transparent text-[#A3A9BA] hover:text-white'
          }`}
        >
          <Download className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="text-[11px] font-extrabold block truncate">Téléchargements</span>
            <span className="text-[10px] font-mono text-[#CBD5E1] block truncate">
              {downloadSpec.codecLabel}
            </span>
          </div>
        </button>
      </div>

      {/* Les 4 paliers officiels DROP */}
      <div role="radiogroup" aria-label={`Qualité pour ${scopeTab === 'STREAMING' ? 'le streaming' : 'les téléchargements'}`} className="space-y-2">
        {DROP_AUDIO_QUALITY_TIERS.map((tier) => {
          const selected = activeTier === tier.id;
          const estTrackMb = estimateAudioDownloadMb(210, tier.id); // titre moyen 3m30
          return (
            <button
              key={tier.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => handleSelectTier(tier.id)}
              className={`w-full text-left p-3.5 rounded-2xl border transition cursor-pointer flex items-start justify-between gap-3 ${
                selected
                  ? tier.isLossless
                    ? 'bg-gradient-to-r from-amber-400/15 via-[#131826] to-sky-500/15 border-amber-400/65 shadow-[0_0_24px_-8px_rgba(245,158,11,0.45)]'
                    : 'bg-sky-500/15 border-sky-400/60'
                  : 'bg-[#080B12] border-white/[0.08] hover:border-white/25'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs sm:text-sm font-extrabold text-white">
                    {tier.title}
                  </span>
                  {tier.badge && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/45 text-[10px] font-extrabold text-amber-300">
                      <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                      <span>{tier.badge}</span>
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-mono font-bold text-sky-300">
                  {tier.codecLabel}
                </p>
                <p className="text-[11px] text-[#A3A9BA] leading-snug">
                  {tier.description}
                </p>
                <p className="text-[10px] font-mono text-[#8A93A8] pt-0.5">
                  {scopeTab === 'STREAMING'
                    ? `≈ ${formatEstimatedMbFr(tier.mbPerHour)} / heure d’écoute`
                    : `≈ ${formatEstimatedMbFr(estTrackMb)} / titre (3 min 30) • ≈ ${formatEstimatedMbFr(estTrackMb * 12)} / album (12 titres)`}
                </p>
              </div>

              <span
                className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition ${
                  selected
                    ? 'bg-emerald-400 border-emerald-300 text-[#07090F]'
                    : 'border-white/20 bg-white/[0.03]'
                }`}
                aria-hidden="true"
              >
                {selected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </span>
            </button>
          );
        })}
      </div>

      {!compact && (
        <p className="text-[11px] text-[#8A93A8] leading-relaxed pt-1 border-t border-white/[0.06]">
          Astuce DROP : vous pouvez par exemple écouter en <strong className="text-[#CBD5E1]">OPUS · 64 kbps</strong> sur vos données mobiles et télécharger vos albums en <strong className="text-amber-300">FLAC · Lossless</strong> lorsque vous êtes en Wi-Fi. Les fichiers maîtres sont conservés en FLAC/WAV pour garantir une restitution sans dégradation cumulative.
        </p>
      )}
    </section>
  );
};
