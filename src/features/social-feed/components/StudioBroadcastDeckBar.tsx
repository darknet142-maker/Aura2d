import React from 'react';
import {
  BarChart2,
  Feather,
  Mic,
  MicOff,
  Music2,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import {
  DUCK_PRESETS,
  type BroadcastMixerTelemetry,
  type DuckPresetId,
} from '../services/studioBroadcastAudioMixer.service';
import type { StudioAudioCaptureMode } from '../types/social-feed.types';

export interface StudioBroadcastDeckBarProps {
  captureMode: StudioAudioCaptureMode;
  isRecording: boolean;
  trackTitle: string;
  startWithMusicPlaying: boolean;
  onChangeStartWithMusicPlaying: (startPlaying: boolean) => void;
  duckPreset: DuckPresetId;
  onChangeDuckPreset: (preset: DuckPresetId) => void;
  manualVoiceGainPct?: number;
  manualMusicGainPct?: number;
  onChangeManualVoiceGainPct?: (pct: number) => void;
  onChangeManualMusicGainPct?: (pct: number) => void;
  telemetry: BroadcastMixerTelemetry;
  onToggleLiveMusic: () => void;
  onCueDrop: () => void;
  onToggleMicMute: () => void;
}

const PRESET_TILES: Array<{
  id: DuckPresetId;
  label: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'RADIO',
    label: 'Radio',
    desc: 'Voix prioritaire (-16 dB)',
    icon: <Radio className="w-4 h-4" aria-hidden="true" />,
  },
  {
    id: 'SOFT',
    label: 'Doux',
    desc: 'Fond musical doux (-10 dB)',
    icon: <Feather className="w-4 h-4" aria-hidden="true" />,
  },
  {
    id: 'STRONG',
    label: 'Fort',
    desc: 'Voix très présente (-22 dB)',
    icon: <BarChart2 className="w-4 h-4" aria-hidden="true" />,
  },
  {
    id: 'OFF',
    label: 'Manuel',
    desc: 'Réglages libres Voix/Son',
    icon: <Sliders className="w-4 h-4" aria-hidden="true" />,
  },
];

const PRESET_ORDER: DuckPresetId[] = ['RADIO', 'SOFT', 'STRONG', 'OFF'];
const IDLE_SPECTRUM = [
  0.18, 0.24, 0.36, 0.28, 0.48, 0.62, 0.44, 0.78, 0.92, 0.66, 0.54, 0.72, 0.86,
  0.58, 0.42, 0.64, 0.48, 0.34, 0.26, 0.16,
];

function getSpectrumBarColor(index: number, total: number): string {
  const ratio = index / Math.max(1, total - 1);
  if (ratio < 0.45) return '#22E545';
  if (ratio < 0.72) return '#1AD1B8';
  return '#7B5CFF';
}

/**
 * Panneau 4 de la D.A « React. » — Console de Mixage Audio Live :
 * - Spectre temps réel vert -> turquoise -> violet
 * - 4 tuiles exactes : Radio · Doux · Fort · Manuel
 * - En mode Manuel : curseurs Voix (0-150%) et Musique (0-100%)
 * - Pendant l'enregistrement : contrôle total en direct (Lancer/Couper le Drop, Relancer, Micro, Auto-Duck)
 */
export const StudioBroadcastDeckBar: React.FC<StudioBroadcastDeckBarProps> = ({
  captureMode,
  isRecording,
  trackTitle,
  startWithMusicPlaying,
  onChangeStartWithMusicPlaying,
  duckPreset,
  onChangeDuckPreset,
  manualVoiceGainPct = 100,
  manualMusicGainPct = 85,
  onChangeManualVoiceGainPct,
  onChangeManualMusicGainPct,
  telemetry,
  onToggleLiveMusic,
  onCueDrop,
  onToggleMicMute,
}) => {
  if (captureMode === 'VOICE_OPINION_NO_MUSIC') {
    return null;
  }

  const activePreset = DUCK_PRESETS[duckPreset];
  const bars =
    isRecording && telemetry.spectrumBins && telemetry.spectrumBins.length > 0
      ? telemetry.spectrumBins
      : IDLE_SPECTRUM;

  const cycleDuckPreset = () => {
    const idx = PRESET_ORDER.indexOf(duckPreset);
    const next = PRESET_ORDER[(idx + 1) % PRESET_ORDER.length];
    onChangeDuckPreset(next);
  };

  if (!isRecording) {
    return (
      <div
        data-testid="studio-broadcast-pre-deck"
        className="w-full max-w-[min(94vw,540px)] rounded-[22px] bg-[#101217] border border-white/[0.1] px-3.5 py-3 space-y-2.5"
      >
        {/* Ligne supérieure : titre réglage audio + choix départ Intro / Drop immédiat */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-[11.5px] font-extrabold text-white">
            <Radio className="w-3.5 h-3.5 text-[#22E545] shrink-0" aria-hidden="true" />
            <span>Réglage audio</span>
            <span className="text-[10.5px] font-semibold text-[#8E95A8] hidden sm:inline">
              · {activePreset.label}
            </span>
          </div>

          <div className="inline-flex items-center p-0.5 rounded-full bg-[#090B0E] border border-white/[0.08]">
            <button
              type="button"
              data-testid="studio-start-mic-first-btn"
              onClick={() => onChangeStartWithMusicPlaying(false)}
              className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold transition cursor-pointer ${
                !startWithMusicPlaying
                  ? 'bg-[#22E545] text-[#051808]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Intro au micro
            </button>
            <button
              type="button"
              data-testid="studio-start-music-now-btn"
              onClick={() => onChangeStartWithMusicPlaying(true)}
              className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold transition cursor-pointer ${
                startWithMusicPlaying
                  ? 'bg-[#EF233C] text-white'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Drop immédiat
            </button>
          </div>
        </div>

        {/* Forme d'onde chromatique React (vert -> cyan -> violet) */}
        <div
          aria-hidden="true"
          className="h-9 rounded-xl bg-[#090B0E] border border-white/[0.06] px-3 flex items-center justify-between gap-1"
        >
          {bars.map((val, idx) => (
            <span
              key={idx}
              className="flex-1 rounded-full transition-all duration-150"
              style={{
                height: `${Math.max(18, Math.round(val * 100))}%`,
                backgroundColor: getSpectrumBarColor(idx, bars.length),
                opacity: 0.9,
              }}
            />
          ))}
        </div>

        {/* 4 Tuiles exactes de la planche : Radio · Doux · Fort · Manuel */}
        <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Mode de mixage audio">
          {PRESET_TILES.map((tile) => {
            const active = duckPreset === tile.id;
            return (
              <button
                key={tile.id}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`studio-audio-preset-${tile.id}`}
                onClick={() => onChangeDuckPreset(tile.id)}
                title={tile.desc}
                className={`min-h-[54px] rounded-xl px-2 py-2 border flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                  active
                    ? 'bg-[#22E545] border-[#22E545] text-[#051808]'
                    : 'bg-[#171A21] border-white/[0.08] text-[#CBD5E1] hover:text-white hover:border-white/20'
                }`}
              >
                {tile.icon}
                <span className="text-[11px] font-extrabold leading-none">{tile.label}</span>
              </button>
            );
          })}
        </div>

        {/* Réglages précis quand le mode Manuel est sélectionné */}
        {duckPreset === 'OFF' && (
          <div
            data-testid="studio-manual-mix-panel"
            className="rounded-xl bg-[#090B0E] border border-white/[0.08] p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5"
          >
            <label className="space-y-1 text-[10.5px] text-[#9CA3B8]">
              <span className="flex items-center justify-between font-bold">
                <span>Gain Voix</span>
                <strong className="text-[#22E545] font-mono tabular-nums">
                  {manualVoiceGainPct}%
                </strong>
              </span>
              <input
                type="range"
                min={0}
                max={150}
                step={5}
                value={manualVoiceGainPct}
                onChange={(e) => onChangeManualVoiceGainPct?.(Number(e.target.value))}
                aria-label="Gain manuel de la voix"
                data-testid="studio-manual-voice-slider"
                className="w-full h-1.5 rounded-full accent-[#22E545] bg-white/15 cursor-pointer"
              />
            </label>
            <label className="space-y-1 text-[10.5px] text-[#9CA3B8]">
              <span className="flex items-center justify-between font-bold">
                <span>Volume Musique</span>
                <strong className="text-[#7B5CFF] font-mono tabular-nums">
                  {manualMusicGainPct}%
                </strong>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={manualMusicGainPct}
                onChange={(e) => onChangeManualMusicGainPct?.(Number(e.target.value))}
                aria-label="Volume manuel de la musique"
                data-testid="studio-manual-music-slider"
                className="w-full h-1.5 rounded-full accent-[#7B5CFF] bg-white/15 cursor-pointer"
              />
            </label>
          </div>
        )}
      </div>
    );
  }

  // PENDANT L'ENREGISTREMENT : Spectre Live + VU-mètres Voix / Musique + Contrôles directs
  return (
    <div
      data-testid="studio-broadcast-live-deck"
      className="w-full max-w-[min(94vw,540px)] rounded-[22px] bg-[#0D1015] border border-[#22E545]/45 px-3.5 py-2.5 space-y-2.5"
    >
      {/* Spectre temps réel compact */}
      <div
        aria-hidden="true"
        className="h-7 rounded-lg bg-[#080A0D] border border-white/[0.06] px-2.5 flex items-center justify-between gap-1"
      >
        {bars.map((val, idx) => (
          <span
            key={idx}
            className="flex-1 rounded-full transition-all duration-75"
            style={{
              height: `${Math.max(15, Math.round(val * 100))}%`,
              backgroundColor: getSpectrumBarColor(idx, bars.length),
            }}
          />
        ))}
      </div>

      {/* VU-mètres Voix + Musique + Témoin Auto-Duck */}
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span className="text-[#22E545] inline-flex items-center gap-1">
              <Mic className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{telemetry.isMicMuted ? 'MICRO COUPÉ' : 'VOIX'}</span>
            </span>
            {telemetry.isVoiceDucking ? (
              <span
                data-testid="studio-auto-duck-active-badge"
                className="px-1.5 py-0.5 rounded bg-[#22E545]/15 border border-[#22E545]/45 text-[#6BF27E] font-mono text-[9.5px] font-extrabold"
              >
                AUTO-DUCK {telemetry.musicReductionDb} dB
              </span>
            ) : (
              <span className="text-[#7C8496] font-mono text-[9.5px]">
                {activePreset.shortLabel}
              </span>
            )}
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#22E545] transition-all duration-75"
              style={{
                width: `${
                  telemetry.isMicMuted ? 0 : Math.max(4, Math.round(telemetry.voiceLevel01 * 100))
                }%`,
              }}
            />
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span
              className={`inline-flex items-center gap-1 truncate ${
                telemetry.isMusicPlaying ? 'text-[#7B5CFF]' : 'text-[#8E95A8]'
              }`}
            >
              <Music2 className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{trackTitle}</span>
            </span>
            <span className="text-[9.5px] font-mono shrink-0 text-[#94A3B8]">
              {telemetry.isMusicPlaying ? 'ON' : 'OFF'}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-75 ${
                telemetry.isVoiceDucking ? 'bg-[#1AD1B8]' : 'bg-[#7B5CFF]'
              }`}
              style={{
                width: `${
                  telemetry.isMusicPlaying
                    ? Math.max(8, Math.round(telemetry.musicLevel01 * 100))
                    : 0
                }%`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Commandes Live (Lancer/Couper Drop, Relancer Drop, Micro, Preset) */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          data-testid="studio-live-music-toggle"
          onClick={onToggleLiveMusic}
          className={`flex-1 min-h-[46px] px-4 rounded-xl text-xs sm:text-[13px] font-extrabold inline-flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer ${
            telemetry.isMusicPlaying
              ? 'bg-[#EF233C] hover:bg-[#d91e34] text-white'
              : 'bg-[#22E545] hover:bg-[#32EE54] text-[#051808]'
          }`}
        >
          {telemetry.isMusicPlaying ? (
            <>
              <Pause className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
              <span>Couper la musique</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
              <span>Lancer le Drop</span>
            </>
          )}
        </button>

        <button
          type="button"
          data-testid="studio-live-cue-drop"
          onClick={onCueDrop}
          title="Reprendre au début exact du Drop"
          aria-label="Relancer le Drop au repère"
          className="min-h-[46px] px-3 rounded-xl bg-[#171B24] hover:bg-[#1F2430] border border-white/12 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 active:scale-95 transition cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#22E545] shrink-0" aria-hidden="true" />
          <span>Drop</span>
        </button>

        <button
          type="button"
          data-testid="studio-live-mic-mute"
          onClick={onToggleMicMute}
          aria-pressed={telemetry.isMicMuted}
          aria-label={telemetry.isMicMuted ? 'Réactiver le micro' : 'Couper le micro'}
          className={`w-11 min-h-[46px] rounded-xl border flex items-center justify-center shrink-0 active:scale-95 transition cursor-pointer ${
            telemetry.isMicMuted
              ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
              : 'bg-[#171B24] border-white/12 text-white hover:bg-[#1F2430]'
          }`}
        >
          {telemetry.isMicMuted ? (
            <MicOff className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Mic className="w-4 h-4 text-[#22E545]" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          data-testid="studio-live-duck-cycle"
          onClick={cycleDuckPreset}
          title="Changer le réglage audio (Radio / Doux / Fort / Manuel)"
          className="hidden sm:inline-flex min-h-[46px] px-2.5 rounded-xl bg-[#171B24] hover:bg-[#1F2430] border border-white/12 text-[10.5px] font-mono font-bold text-[#E6E8EE] items-center gap-1 shrink-0 cursor-pointer"
        >
          <Radio className="w-3.5 h-3.5 text-[#22E545]" aria-hidden="true" />
          <span>{activePreset.shortLabel}</span>
        </button>
      </div>
    </div>
  );
};
