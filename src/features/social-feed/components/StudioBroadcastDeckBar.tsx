import React from 'react';
import {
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
  telemetry: BroadcastMixerTelemetry;
  onToggleLiveMusic: () => void;
  onCueDrop: () => void;
  onToggleMicMute: () => void;
}

const PRESET_ORDER: DuckPresetId[] = ['RADIO', 'SOFT', 'STRONG', 'OFF'];

/**
 * Console Broadcast Live du Studio Réact 1080×1080 :
 * - Avant enregistrement : permet de choisir le départ (Intro au micro vs Drop immédiat)
 *   et l'intensité de l'Auto-Duck radio (Voix prioritaire).
 * - Pendant l'enregistrement : contrôle total en direct pour lancer la musique, la couper,
 *   relancer le Drop au repère exact, couper le micro ou parler par-dessus avec abaissement
 *   dynamique automatique de la musique (comme en studio radio).
 */
export const StudioBroadcastDeckBar: React.FC<StudioBroadcastDeckBarProps> = ({
  captureMode,
  isRecording,
  trackTitle,
  startWithMusicPlaying,
  onChangeStartWithMusicPlaying,
  duckPreset,
  onChangeDuckPreset,
  telemetry,
  onToggleLiveMusic,
  onCueDrop,
  onToggleMicMute,
}) => {
  if (captureMode === 'VOICE_OPINION_NO_MUSIC') {
    return null;
  }

  const activePreset = DUCK_PRESETS[duckPreset];

  const cycleDuckPreset = () => {
    const idx = PRESET_ORDER.indexOf(duckPreset);
    const next = PRESET_ORDER[(idx + 1) % PRESET_ORDER.length];
    onChangeDuckPreset(next);
  };

  if (!isRecording) {
    return (
      <div
        data-testid="studio-broadcast-pre-deck"
        className="w-full max-w-[min(94vw,540px)] rounded-2xl bg-[#0D1018]/95 border border-[#E5B857]/30 px-3.5 py-2.5 space-y-2 shadow-xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#F5E7C4]">
            <Radio className="w-3.5 h-3.5 text-[#E5B857] shrink-0" aria-hidden="true" />
            <span>Mixeur Radio Live · Voix prioritaire</span>
          </div>

          {/* Choix du départ : Intro parlée d'abord ou Musique immédiate */}
          <div className="inline-flex items-center p-0.5 rounded-full bg-[#07090E] border border-white/10">
            <button
              type="button"
              data-testid="studio-start-mic-first-btn"
              onClick={() => onChangeStartWithMusicPlaying(false)}
              className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold transition cursor-pointer ${
                !startWithMusicPlaying
                  ? 'bg-[#E5B857] text-[#090A0E]'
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
                  ? 'bg-[#DE1B34] text-white'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Drop immédiat
            </button>
          </div>
        </div>

        {/* Sélecteur d'intensité d'Auto-Duck vocal */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
          <span className="text-[10.5px] text-[#94A3B8] inline-flex items-center gap-1">
            <Sliders className="w-3 h-3 text-[#E5B857] shrink-0" aria-hidden="true" />
            <span>Auto-Duck voix :</span>
          </span>
          <div className="flex items-center gap-1 flex-wrap">
            {PRESET_ORDER.map((pid) => {
              const cfg = DUCK_PRESETS[pid];
              const active = duckPreset === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => onChangeDuckPreset(pid)}
                  className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border transition cursor-pointer ${
                    active
                      ? 'bg-[#E5B857]/20 border-[#E5B857] text-[#F5DA8D]'
                      : 'bg-white/[0.04] border-white/[0.08] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {cfg.label}
                </button>
              );
            })}
          </div>
        </div>

        <p className="text-[10.5px] text-[#8E95A8] leading-snug">
          {!startWithMusicPlaying
            ? 'Parlez d’abord face caméra, puis lancez ou coupez le Drop en direct quand vous voulez.'
            : 'Le Drop démarre aussitôt et s’abaisse automatiquement dès que vous parlez par-dessus.'}
        </p>
      </div>
    );
  }

  // PENDANT L'ENREGISTREMENT : Console Live Tactile + VU-Mètres Voix / Musique + Indicateur Auto-Duck
  return (
    <div
      data-testid="studio-broadcast-live-deck"
      className="w-full max-w-[min(94vw,540px)] rounded-2xl bg-[#0B0D14]/96 border border-[#E5B857]/45 px-3.5 py-2.5 space-y-2.5 shadow-[0_14px_40px_rgba(0,0,0,0.75)]"
    >
      {/* Ligne 1 : VU-mètres temps réel Voix + Musique + Témoin Auto-Duck Radio */}
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span className="text-[#F2C45A] inline-flex items-center gap-1">
              <Mic className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{telemetry.isMicMuted ? 'MICRO COUPÉ' : 'VOIX'}</span>
            </span>
            {telemetry.isVoiceDucking ? (
              <span
                data-testid="studio-auto-duck-active-badge"
                className="px-1.5 py-0.5 rounded bg-[#E5B857]/20 border border-[#E5B857]/50 text-[#F5DA8D] font-mono text-[9.5px] font-extrabold"
              >
                AUTO-DUCK {telemetry.musicReductionDb} dB
              </span>
            ) : (
              <span className="text-[#6B7285] font-mono text-[9.5px]">
                {activePreset.shortLabel}
              </span>
            )}
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#D9A546] to-[#F5DA8D] transition-all duration-75"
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
                telemetry.isMusicPlaying ? 'text-emerald-300' : 'text-[#8E95A8]'
              }`}
            >
              <Music2 className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{trackTitle}</span>
            </span>
            <span className="text-[9.5px] font-mono shrink-0 text-[#94A3B8]">
              {telemetry.isMusicPlaying ? 'EN LECTURE' : 'COUPÉE'}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-75 ${
                telemetry.isVoiceDucking ? 'bg-amber-400/75' : 'bg-emerald-400'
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

      {/* Ligne 2 : Commandes Live (Lancer / Couper musique, Relancer Drop, Micro, Auto-Duck) */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          data-testid="studio-live-music-toggle"
          onClick={onToggleLiveMusic}
          className={`flex-1 min-h-[46px] px-4 rounded-xl text-xs sm:text-[13px] font-extrabold inline-flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer ${
            telemetry.isMusicPlaying
              ? 'bg-[#DE1B34] hover:bg-[#c5172e] text-white shadow-[0_6px_20px_-4px_rgba(222,27,52,0.6)]'
              : 'bg-[linear-gradient(180deg,#F5DA8D_0%,#D9A546_55%,#B8842A_100%)] hover:brightness-105 text-[#090A0E] shadow-[0_8px_22px_-6px_rgba(229,184,75,0.55)]'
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
          className="min-h-[46px] px-3 rounded-xl bg-[#151925] hover:bg-[#1E2436] border border-[#E5B857]/35 text-[#F5DA8D] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 active:scale-95 transition cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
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
              : 'bg-[#151925] border-white/15 text-white hover:bg-[#1E2436]'
          }`}
        >
          {telemetry.isMicMuted ? (
            <MicOff className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Mic className="w-4 h-4 text-[#F2C45A]" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          data-testid="studio-live-duck-cycle"
          onClick={cycleDuckPreset}
          title="Changer l'intensité de l'Auto-Duck radio"
          className="hidden sm:inline-flex min-h-[46px] px-2.5 rounded-xl bg-[#151925] hover:bg-[#1E2436] border border-white/15 text-[10.5px] font-mono font-bold text-[#F5E7C4] items-center gap-1 shrink-0 cursor-pointer"
        >
          <Radio className="w-3.5 h-3.5 text-[#E5B857]" aria-hidden="true" />
          <span>{activePreset.shortLabel}</span>
        </button>
      </div>
    </div>
  );
};
