import React, { useState } from 'react';
import { Music2, Scissors, Smile, Type, Volume2, VolumeX, X } from 'lucide-react';
import type {
  ReactStickerOverlayItem,
  ReactTextOverlayConfig,
} from '../../types/social-feed.types';
import { TrendStudioVideoTrimmer } from '../TrendStudioVideoTrimmer';

export type ReactEditorToolTab = 'EDIT' | 'AUDIO' | 'TEXT' | 'STICKERS';

export interface ReactStudioEditorToolbarProps {
  totalDuration: number;
  trimStartSec: number;
  trimEndSec: number;
  onChangeTrim: (start: number, end: number) => void;
  onPreviewSeek: (timeSec: number) => void;
  previewVolume: number;
  onChangePreviewVolume: (vol: number) => void;
  textOverlay: ReactTextOverlayConfig | null;
  onChangeTextOverlay: (overlay: ReactTextOverlayConfig | null) => void;
  stickers: ReactStickerOverlayItem[];
  onToggleSticker: (preset: Omit<ReactStickerOverlayItem, 'xPct' | 'yPct'>) => void;
  onClearStickers: () => void;
}

const STUDIO_STICKER_PRESETS: Array<Omit<ReactStickerOverlayItem, 'xPct' | 'yPct'>> = [
  { id: 'stk-react', label: 'REACT.', style: 'GREEN' },
  { id: 'stk-banger', label: 'BANGER', style: 'GOLD' },
  { id: 'stk-10', label: '10 / 10', style: 'GREEN' },
  { id: 'stk-classic', label: 'CLASSIC', style: 'DARK' },
  { id: 'stk-drop', label: 'DROP', style: 'RED' },
  { id: 'stk-hype', label: 'CHOC', style: 'GOLD' },
];

/**
 * Panneau 6 de la D.A « React. » :
 * Prépare et édite ta création avant publication :
 * 4 outils clairs — Éditer (Trim timeline) · Audio · Texte (Aa) · Stickers.
 */
export const ReactStudioEditorToolbar: React.FC<ReactStudioEditorToolbarProps> = ({
  totalDuration,
  trimStartSec,
  trimEndSec,
  onChangeTrim,
  onPreviewSeek,
  previewVolume,
  onChangePreviewVolume,
  textOverlay,
  onChangeTextOverlay,
  stickers,
  onToggleSticker,
  onClearStickers,
}) => {
  const [activeTool, setActiveTool] = useState<ReactEditorToolTab>('EDIT');

  const tools: { id: ReactEditorToolTab; label: string; icon: React.ReactNode }[] = [
    { id: 'EDIT', label: 'Éditer', icon: <Scissors className="w-4 h-4" aria-hidden="true" /> },
    { id: 'AUDIO', label: 'Audio', icon: <Music2 className="w-4 h-4" aria-hidden="true" /> },
    { id: 'TEXT', label: 'Texte', icon: <Type className="w-4 h-4" aria-hidden="true" /> },
    { id: 'STICKERS', label: 'Stickers', icon: <Smile className="w-4 h-4" aria-hidden="true" /> },
  ];

  return (
    <div
      data-testid="react-studio-editor-toolbar"
      className="rounded-2xl bg-[#11141A] border border-white/[0.1] p-2.5 space-y-2.5"
    >
      {/* Contenu de l'outil actif */}
      {activeTool === 'EDIT' && (
        <TrendStudioVideoTrimmer
          totalDuration={totalDuration}
          trimStartSec={trimStartSec}
          trimEndSec={trimEndSec}
          onChangeTrim={onChangeTrim}
          onPreviewSeek={onPreviewSeek}
        />
      )}

      {activeTool === 'AUDIO' && (
        <div className="rounded-xl bg-[#0B0D12] border border-white/[0.08] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-white inline-flex items-center gap-1.5">
              {previewVolume <= 0.01 ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#22E545]" />
              )}
              <span>Volume d&apos;écoute de l&apos;aperçu</span>
            </span>
            <span className="font-mono font-bold text-[#22E545] tabular-nums">
              {Math.round(previewVolume * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={previewVolume}
            onChange={(e) => onChangePreviewVolume(parseFloat(e.target.value))}
            aria-label="Volume d'écoute de l'aperçu React"
            className="w-full h-1.5 rounded-full accent-[#22E545] bg-white/15 cursor-pointer"
          />
          <p className="text-[10.5px] text-[#8E95A8]">
            Le mixage voix + musique broadcast enregistré est déjà gravé dans ta piste audio.
          </p>
        </div>
      )}

      {activeTool === 'TEXT' && (
        <div className="rounded-xl bg-[#0B0D12] border border-white/[0.08] p-3 space-y-2.5">
          <div className="flex items-center gap-2">
            <input
              type="text"
              maxLength={60}
              value={textOverlay?.text || ''}
              onChange={(e) => {
                const val = e.target.value;
                if (!val.trim()) {
                  onChangeTextOverlay(null);
                  return;
                }
                onChangeTextOverlay({
                  text: val,
                  position: textOverlay?.position || 'TOP',
                  color: textOverlay?.color || 'WHITE',
                });
              }}
              placeholder="Ajouter un titre sur ton React…"
              aria-label="Texte affiché sur le React"
              data-testid="react-editor-text-input"
              className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#161922] border border-white/10 text-xs text-white placeholder-[#7C8496] focus:outline-none focus:border-[#22E545]"
            />
            {textOverlay && (
              <button
                type="button"
                onClick={() => onChangeTextOverlay(null)}
                aria-label="Supprimer le texte"
                className="w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-rose-500/20 text-[#9CA3B8] hover:text-rose-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {textOverlay && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {(['TOP', 'CENTER', 'BOTTOM'] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => onChangeTextOverlay({ ...textOverlay, position: pos })}
                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer ${
                      textOverlay.position === pos
                        ? 'bg-[#22E545] text-[#051808]'
                        : 'bg-white/[0.06] text-[#CBD5E1]'
                    }`}
                  >
                    {pos === 'TOP' ? 'Haut' : pos === 'CENTER' ? 'Centre' : 'Bas'}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                {([
                  { id: 'WHITE', swatch: 'bg-white' },
                  { id: 'REACT_GREEN', swatch: 'bg-[#22E545]' },
                  { id: 'GOLD', swatch: 'bg-[#F2C45A]' },
                ] as const).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-label={`Couleur ${c.id}`}
                    onClick={() => onChangeTextOverlay({ ...textOverlay, color: c.id })}
                    className={`w-6 h-6 rounded-full ${c.swatch} border-2 cursor-pointer ${
                      textOverlay.color === c.id ? 'border-white scale-110' : 'border-transparent opacity-70'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTool === 'STICKERS' && (
        <div className="rounded-xl bg-[#0B0D12] border border-white/[0.08] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-[#CBD5E1]">
              Badges React ({stickers.length}/3)
            </span>
            {stickers.length > 0 && (
              <button
                type="button"
                onClick={onClearStickers}
                className="text-[10.5px] font-bold text-rose-400 hover:underline cursor-pointer"
              >
                Tout retirer
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {STUDIO_STICKER_PRESETS.map((preset) => {
              const active = stickers.some((s) => s.id === preset.id);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onToggleSticker(preset)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-black tracking-wide border transition cursor-pointer ${
                    active
                      ? 'bg-[#22E545] border-[#22E545] text-[#051808]'
                      : 'bg-[#171B24] border-white/10 text-white hover:border-white/25'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Barre des 4 boutons ronds (Éditer · Audio · Texte · Stickers) fidèle au Panneau 6 */}
      <div className="grid grid-cols-4 gap-2 pt-0.5">
        {tools.map((t) => {
          const isActive = activeTool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              data-testid={`react-editor-tool-${t.id.toLowerCase()}`}
              onClick={() => setActiveTool(t.id)}
              className="flex flex-col items-center gap-1 py-1 cursor-pointer group"
            >
              <span
                className={`w-10 h-10 rounded-full flex items-center justify-center border transition ${
                  isActive
                    ? 'bg-[#22E545] border-[#22E545] text-[#051808]'
                    : 'bg-[#191D26] border-white/[0.1] text-[#D4D8E3] group-hover:text-white'
                }`}
              >
                {t.icon}
              </span>
              <span
                className={`text-[10.5px] font-bold ${
                  isActive ? 'text-[#22E545]' : 'text-[#9CA3B8]'
                }`}
              >
                {t.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
