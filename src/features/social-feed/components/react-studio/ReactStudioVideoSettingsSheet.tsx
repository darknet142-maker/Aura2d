import React from 'react';
import { FlipHorizontal2, Grid3x3, Sliders, Timer, X } from 'lucide-react';

export type StudioVideoFilterId = 'NATUREL' | 'STUDIO_OR' | 'NUIT_VIOLET' | 'CINEMA' | 'NOIR_OR';
export type StudioVideoQualityId = 'HD_1080' | 'ECO_4G' | 'COMPACT';

export const STUDIO_VIDEO_FILTERS: { id: StudioVideoFilterId; label: string; cssFilter: string }[] = [
  { id: 'NATUREL', label: 'Naturel', cssFilter: 'none' },
  { id: 'STUDIO_OR', label: 'Studio', cssFilter: 'contrast(1.08) saturate(1.16) sepia(0.14) brightness(1.03)' },
  { id: 'NUIT_VIOLET', label: 'Nuit', cssFilter: 'contrast(1.12) saturate(1.22) hue-rotate(-10deg)' },
  { id: 'CINEMA', label: 'Cinéma', cssFilter: 'contrast(1.18) saturate(0.92) brightness(0.98)' },
  { id: 'NOIR_OR', label: 'Noir & Blanc', cssFilter: 'grayscale(0.85) contrast(1.22)' },
];

export const STUDIO_VIDEO_QUALITIES: { id: StudioVideoQualityId; label: string; bitrate: number; detail: string }[] = [
  { id: 'HD_1080', label: '1080p HD', bitrate: 6_000_000, detail: '6 Mbps' },
  { id: 'ECO_4G', label: 'Éco 4G', bitrate: 2_500_000, detail: '2,5 Mbps' },
  { id: 'COMPACT', label: 'Léger', bitrate: 1_400_000, detail: '1,4 Mbps' },
];

export interface ReactStudioVideoSettingsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  videoFilterId: StudioVideoFilterId;
  onChangeVideoFilterId: (id: StudioVideoFilterId) => void;
  videoQualityId: StudioVideoQualityId;
  onChangeVideoQualityId: (id: StudioVideoQualityId) => void;
  maxDurationChoice: 15 | 30;
  onChangeMaxDurationChoice: (sec: 15 | 30) => void;
  countdownChoice: 0 | 3 | 5;
  onChangeCountdownChoice: (sec: 0 | 3 | 5) => void;
  mirrorFrontCamera: boolean;
  onToggleMirrorFrontCamera: () => void;
  showFramingGrid: boolean;
  onToggleShowFramingGrid: () => void;
}

export const ReactStudioVideoSettingsSheet: React.FC<ReactStudioVideoSettingsSheetProps> = ({
  isOpen,
  onClose,
  videoFilterId,
  onChangeVideoFilterId,
  videoQualityId,
  onChangeVideoQualityId,
  maxDurationChoice,
  onChangeMaxDurationChoice,
  countdownChoice,
  onChangeCountdownChoice,
  mirrorFrontCamera,
  onToggleMirrorFrontCamera,
  showFramingGrid,
  onToggleShowFramingGrid,
}) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-label="Réglages caméra et export 1080×1080"
      className="absolute inset-x-3 bottom-24 z-40 rounded-2xl bg-[#101319]/96 backdrop-blur-xl border border-white/[0.14] p-3.5 shadow-2xl space-y-3 text-xs"
    >
      <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
        <span className="font-extrabold text-white inline-flex items-center gap-1.5">
          <Sliders className="w-3.5 h-3.5 text-[#22E545]" aria-hidden="true" />
          <span>Réglages Studio 1080×1080</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer les réglages vidéo"
          className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="space-y-1">
        <span className="text-[10.5px] font-semibold text-[#9CA3B8]">Étalonnage couleur</span>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {STUDIO_VIDEO_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onChangeVideoFilterId(f.id)}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition ${
                videoFilterId === f.id
                  ? 'bg-[#22E545] text-[#051808]'
                  : 'bg-white/[0.06] text-[#D4D8E3] hover:bg-white/[0.12]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <span className="text-[10.5px] font-semibold text-[#9CA3B8]">Qualité d&apos;encodage</span>
        <div className="grid grid-cols-3 gap-1.5">
          {STUDIO_VIDEO_QUALITIES.map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => onChangeVideoQualityId(q.id)}
              className={`p-2 rounded-xl text-left border transition cursor-pointer ${
                videoQualityId === q.id
                  ? 'bg-[#122216] border-[#22E545] text-white'
                  : 'bg-white/[0.04] border-white/[0.08] text-[#A3A9BA] hover:text-white'
              }`}
            >
              <span className="block text-[10.5px] font-extrabold truncate">{q.label}</span>
              <span className="block text-[9.5px] opacity-80 truncate">{q.detail}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="flex items-center justify-between gap-1.5 rounded-xl bg-white/[0.04] border border-white/[0.08] px-2.5 py-1.5">
          <span className="text-[10.5px] text-[#A3A9BA] font-semibold">Durée</span>
          <div className="flex items-center gap-1">
            {([15, 30] as const).map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => onChangeMaxDurationChoice(sec)}
                className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold cursor-pointer ${
                  maxDurationChoice === sec ? 'bg-[#22E545] text-[#051808]' : 'bg-white/10 text-white'
                }`}
              >
                {sec}s
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-1.5 rounded-xl bg-white/[0.04] border border-white/[0.08] px-2.5 py-1.5">
          <span className="text-[10.5px] text-[#A3A9BA] font-semibold inline-flex items-center gap-1">
            <Timer className="w-3 h-3 text-[#22E545]" />
            <span>Départ</span>
          </span>
          <div className="flex items-center gap-1">
            {([0, 3, 5] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onChangeCountdownChoice(t)}
                className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-bold cursor-pointer ${
                  countdownChoice === t ? 'bg-[#22E545] text-[#051808]' : 'bg-white/10 text-white'
                }`}
              >
                {t === 0 ? '0s' : `${t}s`}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleMirrorFrontCamera}
          className="flex items-center justify-between rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] px-2.5 py-1.5 cursor-pointer"
        >
          <span className="text-[10.5px] font-semibold text-[#D4D8E3] inline-flex items-center gap-1">
            <FlipHorizontal2 className="w-3 h-3 text-[#22E545]" />
            <span>Miroir</span>
          </span>
          <span className={`text-[10px] font-bold ${mirrorFrontCamera ? 'text-[#22E545]' : 'text-[#7D8498]'}`}>
            {mirrorFrontCamera ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleShowFramingGrid}
          className="flex items-center justify-between rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] px-2.5 py-1.5 cursor-pointer"
        >
          <span className="text-[10.5px] font-semibold text-[#D4D8E3] inline-flex items-center gap-1">
            <Grid3x3 className="w-3 h-3 text-[#22E545]" />
            <span>Grille 3×3</span>
          </span>
          <span className={`text-[10px] font-bold ${showFramingGrid ? 'text-[#22E545]' : 'text-[#7D8498]'}`}>
            {showFramingGrid ? 'ON' : 'OFF'}
          </span>
        </button>
      </div>
    </div>
  );
};
