import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computeAutoHeadroomOffsetDb } from '../services/biquad-transfer.service';
import {
  DSP_BANDS_SPEC,
  SPATIAL_AUDIO_PRESETS,
  loadSavedPlaybackPrefs,
  loadSavedSpatialConfig,
  savePlaybackPrefs,
  saveSpatialConfig,
} from '../services/mastering-presets.service';
import {
  applySpatialDspParams,
  type SpatialDspNodes,
} from '../services/spatial-dsp-graph.service';
import type {
  PlaybackEnginePrefs,
  PrecisionEqPreset,
  SpatialAudioConfig,
} from '../types/audio-dsp.types';

const EQ_PREFS_STORAGE_KEY = 'drop_eq_dsp_prefs_v2';

interface SavedEqPrefs {
  eqGains: number[];
  eqQFactors: number[];
  eqBypassed: boolean;
  preampDb: number;
  autoHeadroom: boolean;
  phaseInvert: boolean;
}

/**
 * Défaut strictement FLAT & TRANSPARENT (standard Spotify / Deezer / Apple Music) :
 * zéro coloration des masters d'artistes au premier démarrage.
 */
const DEFAULT_EQ_PREFS: SavedEqPrefs = {
  eqGains: [0, 0, 0, 0, 0],
  eqQFactors: [0.71, 1.15, 1.2, 1.35, 0.71],
  eqBypassed: true,
  preampDb: 0,
  autoHeadroom: true,
  phaseInvert: false,
};

function loadSavedEqPrefs(): SavedEqPrefs {
  try {
    const raw = window.localStorage.getItem(EQ_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_EQ_PREFS;
    const parsed = JSON.parse(raw) as Partial<SavedEqPrefs>;
    return {
      eqGains:
        Array.isArray(parsed.eqGains) && parsed.eqGains.length === 5
          ? parsed.eqGains
          : DEFAULT_EQ_PREFS.eqGains,
      eqQFactors:
        Array.isArray(parsed.eqQFactors) && parsed.eqQFactors.length === 5
          ? parsed.eqQFactors
          : DEFAULT_EQ_PREFS.eqQFactors,
      eqBypassed: typeof parsed.eqBypassed === 'boolean' ? parsed.eqBypassed : true,
      preampDb: typeof parsed.preampDb === 'number' ? parsed.preampDb : 0,
      autoHeadroom: typeof parsed.autoHeadroom === 'boolean' ? parsed.autoHeadroom : true,
      phaseInvert: typeof parsed.phaseInvert === 'boolean' ? parsed.phaseInvert : false,
    };
  } catch {
    return DEFAULT_EQ_PREFS;
  }
}

export function useStudioAudioDspEngine(params: {
  audioCtxRef: React.MutableRefObject<AudioContext | null>;
  preampGainRef: React.MutableRefObject<GainNode | null>;
  eqFiltersRef: React.MutableRefObject<BiquadFilterNode[]>;
  onEnsureAudioContext: () => void;
  onUnlockFullNonStop?: () => void;
}) {
  const { audioCtxRef, preampGainRef, eqFiltersRef, onEnsureAudioContext, onUnlockFullNonStop } =
    params;
  const spatialNodesRef = useRef<SpatialDspNodes | null>(null);
  const initialEq = useMemo(() => loadSavedEqPrefs(), []);

  const [eqGains, setEqGains] = useState<number[]>(initialEq.eqGains);
  const [eqQFactors, setEqQFactors] = useState<number[]>(initialEq.eqQFactors);
  const [eqBypassed, setEqBypassed] = useState<boolean>(initialEq.eqBypassed);
  const [preampDb, setPreampDb] = useState<number>(initialEq.preampDb);
  const [autoHeadroom, setAutoHeadroom] = useState<boolean>(initialEq.autoHeadroom);
  const [phaseInvert, setPhaseInvert] = useState<boolean>(initialEq.phaseInvert);
  const [spatialConfig, setSpatialConfig] = useState<SpatialAudioConfig>(() =>
    loadSavedSpatialConfig()
  );
  const [playbackPrefs, setPlaybackPrefs] = useState<PlaybackEnginePrefs>(() =>
    loadSavedPlaybackPrefs()
  );

  // Persistance automatique des réglages EQ/DSP
  useEffect(() => {
    try {
      const payload: SavedEqPrefs = {
        eqGains,
        eqQFactors,
        eqBypassed,
        preampDb,
        autoHeadroom,
        phaseInvert,
      };
      window.localStorage.setItem(EQ_PREFS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Quota storage non bloquant
    }
  }, [eqGains, eqQFactors, eqBypassed, preampDb, autoHeadroom, phaseInvert]);

  const effectivePreampDb = useMemo(() => {
    const comp =
      autoHeadroom && !eqBypassed
        ? computeAutoHeadroomOffsetDb(DSP_BANDS_SPEC, eqGains, eqQFactors)
        : 0;
    return Math.max(-18, Math.min(12, Math.round((preampDb + comp) * 10) / 10));
  }, [preampDb, autoHeadroom, eqBypassed, eqGains, eqQFactors]);

  useEffect(() => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (preampGainRef.current) {
      const lin = (phaseInvert ? -1 : 1) * Math.pow(10, (eqBypassed ? 0 : effectivePreampDb) / 20);
      preampGainRef.current.gain.setTargetAtTime(lin, now, 0.016);
    }
    eqFiltersRef.current.forEach((filter, idx) => {
      const spec = DSP_BANDS_SPEC[idx] || DSP_BANDS_SPEC[0];
      filter.gain.setTargetAtTime(eqBypassed ? 0 : (eqGains[idx] ?? 0), now, 0.016);
      // Conformité W3C Web Audio : Q ne s'applique qu'aux filtres peaking (pas lowshelf/highshelf)
      if (spec.filterType === 'peaking') {
        filter.Q.setTargetAtTime(
          Math.max(0.3, Math.min(10, eqQFactors[idx] ?? spec.defaultQ)),
          now,
          0.016
        );
      }
    });
    if (spatialNodesRef.current) {
      applySpatialDspParams(ctx, spatialNodesRef.current, spatialConfig, eqBypassed);
    }
  }, [
    eqGains,
    eqQFactors,
    eqBypassed,
    effectivePreampDb,
    phaseInvert,
    spatialConfig,
    audioCtxRef,
    preampGainRef,
    eqFiltersRef,
  ]);

  const handleChangeEqBand = useCallback(
    (bandIdx: number, dbVal: number) => {
      onEnsureAudioContext();
      const clamped = Math.max(-12, Math.min(12, Math.round(dbVal * 10) / 10));
      setEqBypassed(false);
      setEqGains((prev) => prev.map((g, i) => (i === bandIdx ? clamped : g)));
    },
    [onEnsureAudioContext]
  );

  const handleChangeBandQ = useCallback(
    (bandIdx: number, nextQ: number, applyAll = false) => {
      onEnsureAudioContext();
      const clamped = Math.max(0.3, Math.min(10, Math.round(nextQ * 100) / 100));
      setEqQFactors((prev) =>
        prev.map((q, i) => {
          const spec = DSP_BANDS_SPEC[i];
          if (spec && spec.filterType !== 'peaking') return q;
          return applyAll || i === bandIdx ? clamped : q;
        })
      );
    },
    [onEnsureAudioContext]
  );

  const handleChangeEqQFactor = useCallback(
    (nextQ: number) => handleChangeBandQ(2, nextQ, true),
    [handleChangeBandQ]
  );

  const handleApplyEqPreset = useCallback(
    (gains: number[]) => {
      onEnsureAudioContext();
      setEqGains(gains.map((g) => Math.max(-12, Math.min(12, Math.round(g * 10) / 10))));
      setEqBypassed(gains.every((g) => g === 0));
    },
    [onEnsureAudioContext]
  );

  const handleApplyPrecisionPreset = useCallback(
    (preset: PrecisionEqPreset) => {
      onEnsureAudioContext();
      setEqGains([...preset.gains]);
      setEqQFactors([...preset.qFactors]);
      setPreampDb(preset.recommendedPreampDb);
      const isFlat = preset.id === 'flat';
      setEqBypassed(isFlat);
      const sp = SPATIAL_AUDIO_PRESETS.find((s) => s.id === preset.spatialPresetId);
      if (sp) {
        const nextSp: SpatialAudioConfig = {
          enabled: !isFlat,
          presetId: sp.id,
          stereoWidthPct: sp.stereoWidthPct,
          roomAmbiencePct: isFlat ? 0 : sp.roomAmbiencePct,
        };
        setSpatialConfig(nextSp);
        saveSpatialConfig(nextSp);
      }
    },
    [onEnsureAudioContext]
  );

  const handleResetEq = useCallback(() => {
    onEnsureAudioContext();
    setEqGains([0, 0, 0, 0, 0]);
    setEqQFactors(DSP_BANDS_SPEC.map((b) => b.defaultQ));
    setPreampDb(0);
    setPhaseInvert(false);
    setEqBypassed(true);
    const flatSp: SpatialAudioConfig = {
      enabled: false,
      presetId: 'studio_nearfield',
      stereoWidthPct: 100,
      roomAmbiencePct: 0,
    };
    setSpatialConfig(flatSp);
    saveSpatialConfig(flatSp);
  }, [onEnsureAudioContext]);

  const handleToggleEqBypass = useCallback(() => {
    onEnsureAudioContext();
    setEqBypassed((p) => !p);
  }, [onEnsureAudioContext]);

  const handleChangePreampDb = useCallback(
    (db: number) => {
      onEnsureAudioContext();
      setPreampDb(Math.max(-12, Math.min(12, Math.round(db * 10) / 10)));
    },
    [onEnsureAudioContext]
  );

  const handleToggleAutoHeadroom = useCallback(() => {
    onEnsureAudioContext();
    setAutoHeadroom((p) => !p);
  }, [onEnsureAudioContext]);

  const handleTogglePhaseInvert = useCallback(() => {
    onEnsureAudioContext();
    setPhaseInvert((p) => !p);
  }, [onEnsureAudioContext]);

  const handleChangeSpatialConfig = useCallback(
    (next: SpatialAudioConfig) => {
      onEnsureAudioContext();
      setSpatialConfig(next);
      saveSpatialConfig(next);
    },
    [onEnsureAudioContext]
  );

  const handleChangePlaybackPrefs = useCallback(
    (next: PlaybackEnginePrefs) => {
      setPlaybackPrefs(next);
      savePlaybackPrefs(next);
      if (next.defaultStartMode === 'FULL_NONSTOP') onUnlockFullNonStop?.();
    },
    [onUnlockFullNonStop]
  );

  return {
    spatialNodesRef,
    eqGains,
    eqQFactors,
    eqQFactor: eqQFactors[2] ?? 1.2,
    eqBypassed,
    preampDb,
    effectivePreampDb,
    autoHeadroom,
    phaseInvert,
    spatialConfig,
    playbackPrefs,
    handleChangeEqBand,
    handleChangeBandQ,
    handleChangeEqQFactor,
    handleApplyEqPreset,
    handleApplyPrecisionPreset,
    handleResetEq,
    handleToggleEqBypass,
    handleChangePreampDb,
    handleToggleAutoHeadroom,
    handleTogglePhaseInvert,
    handleChangeSpatialConfig,
    handleChangePlaybackPrefs,
  };
}
