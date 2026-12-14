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
  /** True si un sujet libre sans morceau est sélectionné (désactive la platine musicale). */
  hasTrackAudio?: boolean;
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
    desc: 'Voix prioritaire : la musique baisse dès que tu parles (-16 dB)',
    icon: <Radio className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  {
    id: 'SOFT',
    label: 'Doux',
    desc: 'Fond musical feutré (-10 dB)',
    icon: <Feather className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  {
    id: 'STRONG',
    label: 'Fort',
    desc: 'Voix maximale devant le son (-22 dB)',
    icon: <BarChart2 className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  {
    id: 'OFF',
    label: 'Manuel',
    desc: 'Contrôle manuel Voix & Musique',
    icon: <Sliders className="w-3.5 h-3.5" aria-hidden="true" />,
  },
];

const PRESET_ORDER: DuckPresetId[] = ['RADIO', 'SOFT', 'STRONG', 'OFF'];
const IDLE_SPECTRUM = [
  0.18, 0.28, 0.42, 0.3, 0.56, 0.72, 0.48, 0.84, 0.92, 0.64, 0.52, 0.76, 0.88,
  0.58, 0.44, 0.62, 0.46, 0.34, 0.24, 0.16,
];

function getDropSpectrumBarColor(index: number, total: number): string {
  const ratio = index / Math.max(1, total - 1);
  if (ratio < 0.45) return '#8B3DFF';
  if (ratio < 0.78) return '#FFC15E';
  return '#FF2D6B';
}

/**
 * Platine Audio Broadcast Live du Studio « React. » (D.A. DROP Noir × TikTok Cinema) :
 * - Avant prise : choisir si la musique part tout de suite ou si tu parles d'abord + 4 modes (Radio, Doux, Fort, Manuel)
 * - Pendant la prise : contrôle instantané en 1 touche pour JOUER ou COUPER la musique à volonté
 *   tout en continuant d'enregistrer ta voix (avec Auto-Duck broadcast automatique dès que tu parles par-dessus).
 */
export const StudioBroadcastDeckBar: React.FC<StudioBroadcastDeckBarProps> = ({
  captureMode,
  hasTrackAudio = true,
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
  if (!hasTrackAudio || (captureMode === 'VOICE_OPINION_NO_MUSIC' && !isRecording && !hasTrackAudio)) {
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
        className="w-full max-w-[min(94vw,480px)] rounded-2xl bg-white border border-[#DBD2FA] px-3.5 py-2.5 space-y-2.5 shadow-[0_10px_28px_-10px_rgba(76,29,149,0.18)]"
      >
        {/* Départ au choix : Parler d'abord (musique prête) ou Son au départ */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold text-[#120A2E] inline-flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-[#681BFF] shrink-0" aria-hidden="true" />
            <span>Mix voix + son</span>
          </span>

          <div className="inline-flex items-center p-0.5 rounded-full bg-[#F2EEFF] border border-[#DBD2FA]">
            <button
              type="button"
              data-testid="studio-start-mic-first-btn"
              onClick={() => onChangeStartWithMusicPlaying(false)}
              className={`px-3 py-1 rounded-full text-[10.5px] font-extrabold transition cursor-pointer ${
                !startWithMusicPlaying
                  ? 'bg-[#681BFF] text-white shadow-sm'
                  : 'text-[#4C22B8] hover:text-[#120A2E]'
              }`}
            >
              Parler d&apos;abord
            </button>
            <button
              type="button"
              data-testid="studio-start-music-now-btn"
              onClick={() => onChangeStartWithMusicPlaying(true)}
              className={`px-3 py-1 rounded-full text-[10.5px] font-extrabold transition cursor-pointer ${
                startWithMusicPlaying
                  ? 'bg-[#FF2D6B] text-white shadow-sm'
                  : 'text-[#4C22B8] hover:text-[#120A2E]'
              }`}
            >
              Son au départ
            </button>
          </div>
        </div>

        {/* 4 Tuiles épurées : Radio · Doux · Fort · Manuel */}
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
                className={`min-h-[44px] rounded-xl px-2 py-1.5 border flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                  active
                    ? 'bg-[linear-gradient(135deg,#8B3DFF_0%,#681BFF_100%)] border-[#681BFF] text-white shadow-[0_6px_16px_-4px_rgba(104,27,255,0.45)]'
                    : 'bg-[#F7F4FF] border-[#E6DFFF] text-[#4C22B8] hover:text-[#120A2E] hover:bg-[#EAE2FF]'
                }`}
              >
                {tile.icon}
                <span className="text-[10.5px] font-extrabold leading-none">{tile.label}</span>
              </button>
            );
          })}
        </div>

        {/* Curseurs de précision en mode Manuel */}
        {duckPreset === 'OFF' && (
          <div
            data-testid="studio-manual-mix-panel"
            className="rounded-xl bg-[#F7F4FF] border border-[#DBD2FA] p-2.5 grid grid-cols-2 gap-3"
          >
            <label className="space-y-1 text-[10.5px] text-[#4C22B8]">
              <span className="flex items-center justify-between font-bold">
                <span>Voix</span>
                <strong className="text-[#681BFF] font-mono tabular-nums">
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
                className="w-full h-1.5 rounded-full accent-[#681BFF] bg-[#EAE2FF] cursor-pointer"
              />
            </label>
            <label className="space-y-1 text-[10.5px] text-[#4C22B8]">
              <span className="flex items-center justify-between font-bold">
                <span>Musique</span>
                <strong className="text-[#120A2E] font-mono tabular-nums">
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
                className="w-full h-1.5 rounded-full accent-[#FF2D6B] bg-[#EAE2FF] cursor-pointer"
              />
            </label>
          </div>
        )}

        <p className="text-[10.5px] text-[#3A3556] leading-snug">
          Tu peux <strong className="text-[#120A2E]">jouer ou couper la musique en direct</strong> pendant que tu parles : ta voix continue d&apos;enregistrer sans coupure.
        </p>
      </div>
    );
  }

  // PENDANT L'ENREGISTREMENT : CONTRÔLE DIRECT MUSIQUE ON/OFF SANS COUPER LA VOIX
  return (
    <div
      data-testid="studio-broadcast-live-deck"
      className="w-full max-w-[min(94vw,480px)] rounded-2xl bg-white border border-[#DBD2FA] px-3.5 py-2.5 space-y-2.5 shadow-[0_12px_30px_-10px_rgba(76,29,149,0.22)]"
    >
      {/* Spectre live DROP */}
      <div
        aria-hidden="true"
        className="h-6 rounded-lg bg-[#171033] border border-[#34266B] px-2.5 flex items-center justify-between gap-1"
      >
        {bars.map((val, idx) => (
          <span
            key={idx}
            className="flex-1 rounded-full transition-all duration-75"
            style={{
              height: `${Math.max(16, Math.round(val * 100))}%`,
              backgroundColor: getDropSpectrumBarColor(idx, bars.length),
            }}
          />
        ))}
      </div>

      {/* VU-mètres Voix + Musique + Auto-Duck */}
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span className="text-[#B45309] inline-flex items-center gap-1">
              <Mic className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{telemetry.isMicMuted ? 'MICRO COUPÉ' : 'VOIX ACTIVE'}</span>
            </span>
            {telemetry.isVoiceDucking ? (
              <span
                data-testid="studio-auto-duck-active-badge"
                className="px-1.5 py-0.5 rounded bg-[#E5B857]/20 border border-[#E5B857]/45 text-[#B45309] font-mono text-[9.5px] font-extrabold"
              >
                AUTO-DUCK {telemetry.musicReductionDb} dB
              </span>
            ) : (
              <span className="text-[#5E6582] font-mono text-[9.5px]">
                {activePreset.shortLabel}
              </span>
            )}
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#F2EEFF] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#E5B857] transition-all duration-75"
              style={{
                width: `${
                  telemetry.isMicMuted ? 0 : Math.max(5, Math.round(telemetry.voiceLevel01 * 100))
                }%`,
              }}
            />
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span
              className={`inline-flex items-center gap-1 truncate ${
                telemetry.isMusicPlaying ? 'text-[#120A2E]' : 'text-[#5E6582]'
              }`}
            >
              <Music2 className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{trackTitle}</span>
            </span>
            <span className="text-[9.5px] font-mono shrink-0 text-[#4C22B8]">
              {telemetry.isMusicPlaying ? 'EN LECTURE' : 'COUPÉE'}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#F2EEFF] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-75 ${
                telemetry.isVoiceDucking ? 'bg-[#E5B857]/80' : 'bg-[#EF233C]'
              }`}
              style={{
                width: `${
                  telemetry.isMusicPlaying
                    ? Math.max(10, Math.round(telemetry.musicLevel01 * 100))
                    : 0
                }%`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Bouton maître Jouer / Couper la musique sans arrêter la voix */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          data-testid="studio-live-music-toggle"
          onClick={onToggleLiveMusic}
          className={`flex-1 min-h-[46px] px-4 rounded-full text-xs sm:text-[13px] font-black inline-flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer shadow-md ${
            telemetry.isMusicPlaying
              ? 'bg-[#FF2D6B] hover:bg-[#E11D62] text-white'
              : 'bg-[linear-gradient(135deg,#8B3DFF_0%,#681BFF_100%)] hover:brightness-110 text-white'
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
              <span>Jouer la musique</span>
            </>
          )}
        </button>

        <button
          type="button"
          data-testid="studio-live-cue-drop"
          onClick={onCueDrop}
          title="Reprendre au début exact du Drop"
          aria-label="Relancer le Drop au repère"
          className="min-h-[46px] px-3 rounded-full bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#DBD2FA] text-[#120A2E] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 active:scale-95 transition cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#B45309] shrink-0" aria-hidden="true" />
          <span>Drop</span>
        </button>

        <button
          type="button"
          data-testid="studio-live-mic-mute"
          onClick={onToggleMicMute}
          aria-pressed={telemetry.isMicMuted}
          aria-label={telemetry.isMicMuted ? 'Réactiver le micro' : 'Couper le micro'}
          className={`w-11 min-h-[46px] rounded-full border flex items-center justify-center shrink-0 active:scale-95 transition cursor-pointer ${
            telemetry.isMicMuted
              ? 'bg-[#FFF0F4] border-rose-500/50 text-[#BE1847]'
              : 'bg-[#F2EEFF] border-[#DBD2FA] text-[#120A2E] hover:bg-[#EAE2FF]'
          }`}
        >
          {telemetry.isMicMuted ? (
            <MicOff className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Mic className="w-4 h-4 text-[#B45309]" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          data-testid="studio-live-duck-cycle"
          onClick={cycleDuckPreset}
          title="Changer le mode de mix (Radio / Doux / Fort / Manuel)"
          className="hidden sm:inline-flex min-h-[46px] px-3 rounded-full bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#DBD2FA] text-[10.5px] font-mono font-bold text-[#120A2E] items-center gap-1 shrink-0 cursor-pointer"
        >
          <Radio className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
          <span>{activePreset.shortLabel}</span>
        </button>
      </div>
    </div>
  );
};
