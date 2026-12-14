import React, { useEffect, useState } from 'react';
import { Activity, Headphones, Infinity as InfinityIcon, Power, RotateCcw, Sliders, X } from 'lucide-react';
import { motion } from 'motion/react';
import { DropOfficialLogo } from '../../CoverArtwork';
import { SPRING_SNAPPY, SUBTLE_ENTRANCE_VARIANTS } from '../../../shared/ui/springMotion';
import {
  DEFAULT_PLAYBACK_PREFS,
  DEFAULT_SPATIAL_CONFIG,
  DSP_BANDS_SPEC,
  EqBandsPreampQSection,
  EqPlaybackModeSection,
  EqPreampMasterCard,
  EqRealtimeRtaGraph,
  EqSpatializerSection,
  type AudioSpectrumSnapshot,
  type PlaybackEnginePrefs,
  type PrecisionEqPreset,
  type SpatialAudioConfig,
} from '../../../features/audio-dsp';

export interface EqualizerModalProps {
  isOpen: boolean;
  isPro?: boolean;
  isPlaying?: boolean;
  isDropMode?: boolean;
  eqGains: number[];
  eqQFactors?: number[];
  eqBypassed?: boolean;
  preampDb?: number;
  effectivePreampDb?: number;
  eqQFactor?: number;
  autoHeadroom?: boolean;
  phaseInvert?: boolean;
  spatialConfig?: SpatialAudioConfig;
  playbackPrefs?: PlaybackEnginePrefs;
  masterVolume: number;
  onClose: () => void;
  onResetEq: () => void;
  onApplyEqPreset: (gains: number[]) => void;
  onApplyPrecisionPreset?: (preset: PrecisionEqPreset) => void;
  onChangeEqBand: (bandIdx: number, gainDb: number) => void;
  onChangeBandQ?: (bandIdx: number, q: number, applyAll?: boolean) => void;
  onToggleEqBypass?: () => void;
  onChangePreampDb?: (db: number) => void;
  onChangeEqQFactor?: (q: number) => void;
  onToggleAutoHeadroom?: () => void;
  onTogglePhaseInvert?: () => void;
  onChangeSpatialConfig?: (cfg: SpatialAudioConfig) => void;
  onChangePlaybackPrefs?: (prefs: PlaybackEnginePrefs) => void;
  onChangeMasterVolume: (val: number) => void;
  getAudioSpectrumData?: () => AudioSpectrumSnapshot | null;
  onRequirePro?: (feature: string, reason?: string) => void;
  onToast: (msg: string) => void;
}

type ConsoleTab = 'EQ_Q' | 'SPATIAL' | 'PLAYBACK';

export const EqualizerModal: React.FC<EqualizerModalProps> = (props) => {
  const {
    isOpen, isPro = false, isPlaying = false, isDropMode = false, eqGains, eqBypassed = false,
    preampDb = 0, effectivePreampDb = preampDb, autoHeadroom = true, phaseInvert = false,
    spatialConfig = DEFAULT_SPATIAL_CONFIG, playbackPrefs = DEFAULT_PLAYBACK_PREFS,
    masterVolume, onClose, onResetEq, onApplyEqPreset, onApplyPrecisionPreset,
    onChangeEqBand, onChangeBandQ, onToggleEqBypass, onChangePreampDb, onChangeEqQFactor,
    onToggleAutoHeadroom, onTogglePhaseInvert, onChangeSpatialConfig, onChangePlaybackPrefs,
    onChangeMasterVolume, getAudioSpectrumData, onRequirePro, onToast,
  } = props;

  const [activeTab, setActiveTab] = useState<ConsoleTab>('EQ_Q');
  const [selectedBandIdx, setSelectedBandIdx] = useState<number>(0);
  const [meters, setMeters] = useState({ rmsDb: -14.0, peakDb: -5.8, grDb: 0 });

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const qFactors = props.eqQFactors ?? DSP_BANDS_SPEC.map((b) => props.eqQFactor ?? b.defaultQ);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Drop Console"
      className="absolute inset-0 z-40 flex flex-col justify-end p-2.5 sm:p-4"
    >
      <button
        type="button"
        aria-label="Fermer la console DSP"
        onClick={onClose}
        className="absolute inset-0 bg-[#F2EEFF]/90 backdrop-blur-xl cursor-default"
      />
      <motion.div
        variants={SUBTLE_ENTRANCE_VARIANTS}
        initial="hidden"
        animate="visible"
        className="relative z-10 w-full bg-white border border-[#DBD2FA] rounded-[26px] p-3.5 sm:p-5 space-y-3 shadow-[0_24px_70px_-12px_rgba(6,8,14,0.95)] max-h-[92dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-0.5">
              <DropOfficialLogo className="h-4 w-auto max-w-[72px] shrink-0" />
              <h2 className="text-sm sm:text-base font-extrabold text-[#120A2E] truncate">Console</h2>
            </div>
            <p className="text-[10px] font-mono text-[#3F445C] truncate">RTA Log 20Hz–20kHz • Biquad Exact • Mid/Side 3D</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <motion.button type="button" whileTap={{ scale: 0.94 }} transition={SPRING_SNAPPY} onClick={() => { onToggleEqBypass?.(); onToast(!eqBypassed ? 'Bypass A/B activé (0 dB)' : 'Moteur DSP réactivé'); }} className={`px-2.5 py-1.5 rounded-xl border text-[10.5px] font-mono font-bold flex items-center gap-1 ${!eqBypassed ? 'bg-[#E9FBF7] border-emerald-400/50 text-[#0F766E]' : 'bg-[#F2EEFF] border-[#DBD2FA] text-[#5E6582]'}`}>
              <Power className="w-3.5 h-3.5" /><span>{eqBypassed ? 'BYPASS' : 'DSP ON'}</span>
            </motion.button>
            <motion.button type="button" whileTap={{ scale: 0.94 }} transition={SPRING_SNAPPY} onClick={() => { onResetEq(); onToast('Console DSP remise à plat (0.0 dB)'); }} className="px-2.5 py-1.5 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#E6DFFF] text-[10.5px] font-bold text-[#B45309] flex items-center gap-1">
              <RotateCcw className="w-3 h-3" /><span>Plat</span>
            </motion.button>
            <button type="button" onClick={onClose} aria-label="Fermer la console DSP" className="w-8 h-8 rounded-full bg-[#F2EEFF] hover:bg-[#EAE2FF] text-[#120A2E] flex items-center justify-center"><X className="w-4 h-4" /></button>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5 p-2 rounded-2xl bg-[#F7F4FF] border border-[#E6DFFF] text-[10px] font-mono">
          <div className="min-w-0"><span className="text-[#5E6582] block truncate">RMS Broadcast</span><strong className="text-[#0D9488] flex items-center gap-1"><Activity className="w-3 h-3 shrink-0" />{meters.rmsDb.toFixed(1)} dB</strong></div>
          <div className="border-l border-[#E6DFFF] pl-2 min-w-0"><span className="text-[#5E6582] block truncate">Crête Peak</span><strong className={meters.peakDb > -1.2 ? 'text-[#B45309]' : 'text-[#120A2E]'}>{meters.peakDb.toFixed(1)} dBFS</strong></div>
          <div className="border-l border-[#E6DFFF] pl-2 min-w-0"><span className="text-[#5E6582] block truncate">Limiteur GR</span><strong className="text-[#B45309]">{meters.grDb.toFixed(1)} dB</strong></div>
          <div className="border-l border-[#E6DFFF] pl-2 min-w-0"><span className="text-[#5E6582] block truncate">Mode Flux</span><strong className="text-[#0F766E] truncate block">{playbackPrefs.defaultStartMode === 'FULL_NONSTOP' ? 'Non-Stop' : 'Drop 30s'}</strong></div>
        </div>

        <EqRealtimeRtaGraph isOpen={isOpen} isPlaying={isPlaying} eqGains={eqGains} eqQFactors={qFactors} eqBypassed={eqBypassed} effectivePreampDb={effectivePreampDb} selectedBandIdx={selectedBandIdx} onSelectBand={setSelectedBandIdx} onDragBandGain={onChangeEqBand} onChangeBandQ={(idx, q) => (onChangeBandQ ? onChangeBandQ(idx, q, false) : onChangeEqQFactor?.(q))} getAudioSpectrumData={getAudioSpectrumData} onUpdateLiveMeters={setMeters} />

        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#F7F4FF] border border-[#E6DFFF]">
          {([
            { id: 'EQ_Q', label: 'Égaliseur & Q', icon: Sliders },
            { id: 'SPATIAL', label: 'Spatialisation 3D', icon: Headphones },
            { id: 'PLAYBACK', label: 'Lecture Non-Stop', icon: InfinityIcon },
          ] as const).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} className={`py-2 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 min-w-0 ${active ? 'bg-[#681BFF] text-white shadow-[0_8px_18px_-6px_rgba(222,27,52,0.65)]' : 'text-[#5E6582] hover:text-[#120A2E]'}`}>
                <Icon className="w-3.5 h-3.5 shrink-0" /><span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {activeTab === 'EQ_Q' && (
          <>
            <EqBandsPreampQSection eqGains={eqGains} eqQFactors={qFactors} eqBypassed={eqBypassed} selectedBandIdx={selectedBandIdx} onSelectBand={setSelectedBandIdx} onChangeBandGain={onChangeEqBand} onChangeBandQ={(idx, q, all) => (onChangeBandQ ? onChangeBandQ(idx, q, all) : onChangeEqQFactor?.(q))} />
            <EqPreampMasterCard eqGains={eqGains} eqBypassed={eqBypassed} preampDb={preampDb} effectivePreampDb={effectivePreampDb} autoHeadroom={autoHeadroom} phaseInvert={phaseInvert} masterVolume={masterVolume} onChangePreampDb={(db) => onChangePreampDb?.(db)} onToggleAutoHeadroom={() => onToggleAutoHeadroom?.()} onTogglePhaseInvert={() => onTogglePhaseInvert?.()} onApplyPrecisionPreset={(p) => (onApplyPrecisionPreset ? onApplyPrecisionPreset(p) : onApplyEqPreset(p.gains))} onChangeMasterVolume={onChangeMasterVolume} onToast={onToast} />
          </>
        )}

        {activeTab === 'SPATIAL' && <EqSpatializerSection spatialConfig={spatialConfig} onChangeSpatialConfig={(cfg) => onChangeSpatialConfig?.(cfg)} onToast={onToast} />}

        {activeTab === 'PLAYBACK' && (
          <EqPlaybackModeSection
            playbackPrefs={playbackPrefs}
            isDropMode={isDropMode}
            isPro={isPro}
            onRequirePro={onRequirePro}
            onChangePlaybackPrefs={(p) => onChangePlaybackPrefs?.(p)}
            onToast={onToast}
          />
        )}
      </motion.div>
    </div>
  );
};
