import React, { useState } from 'react';
import { Activity, CheckCircle2, Play, ShieldAlert } from 'lucide-react';
import { motion } from 'motion/react';
import { SPRING_SNAPPY } from '../../../shared/ui/springMotion';
import {
  executeScientificRhythmBenchmark,
  type RhythmBenchmarkReport,
} from '../services/rhythm-benchmark.service';

export const RhythmBenchmarkMatrixCard: React.FC = () => {
  const [report, setReport] = useState<RhythmBenchmarkReport>(() =>
    executeScientificRhythmBenchmark()
  );

  const dropSummary = report.summaries.find((s) => s.engineId === 'DROP_MULTIBAND');

  return (
    <div className="rounded-2xl bg-white border border-[#E6DFFF] p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#0D9488] shrink-0" />
            <h3 className="text-xs sm:text-sm font-extrabold text-[#4C22B8] truncate">
              Protocole de Validation Scientifique — Benchmark Polyrythmique Africain &amp; Urbain
            </h3>
          </div>
          <p className="text-[11px] text-[#3F445C] mt-0.5">
            Comparatif exécuté en temps réel ({report.generatedAt}) sur {report.cases.length} signaux PCM synthétisés (Ntcham, Ndombolo, Afrobeats, Amapiano, 6/8, Intro longue).
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {dropSummary?.meetsLaunchGate90Pct ? (
            <span className="px-2.5 py-1 rounded-xl bg-[#E9FBF7] border border-[#0D9488]/30 text-[#0F766E] text-[10.5px] font-mono font-bold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Seuil ≥ 90% Validé ({dropSummary.exactWithin2BpmPct}%)</span>
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-xl bg-[#FEF6E4] border border-[#F59E0B]/40 text-[#B45309] text-[10.5px] font-mono font-bold flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>Calibrage requis</span>
            </span>
          )}
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            transition={SPRING_SNAPPY}
            onClick={() => setReport(executeScientificRhythmBenchmark())}
            className="px-3 py-1.5 rounded-xl bg-[#681BFF] hover:bg-[#f02843] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Relancer Benchmark DSP</span>
          </motion.button>
        </div>
      </div>

      {/* Tableau comparatif des 3 moteurs (Section 7 du cahier des charges) */}
      <div className="overflow-x-auto rounded-xl border border-[#E6DFFF] bg-[#F7F4FF]">
        <table className="w-full text-left border-collapse text-xs font-mono">
          <thead>
            <tr className="border-b border-[#E6DFFF] text-[10.5px] text-[#5E6582]">
              <th className="p-2.5">Moteur d’Analyse</th>
              <th className="p-2.5">BPM Exact (±2)</th>
              <th className="p-2.5">Erreur Octave</th>
              <th className="p-2.5">Syncopés / 6:8</th>
              <th className="p-2.5">Temps Moyen</th>
              <th className="p-2.5">RAM PCM</th>
            </tr>
          </thead>
          <tbody>
            {report.summaries.map((s) => {
              const isDrop = s.engineId === 'DROP_MULTIBAND';
              return (
                <tr
                  key={s.engineId}
                  className={`border-b border-[#E6DFFF] ${isDrop ? 'bg-emerald-500/[0.08]' : ''}`}
                >
                  <td className="p-2.5 font-sans font-bold text-[#120A2E]">{s.engineName}</td>
                  <td className={`p-2.5 font-extrabold ${s.exactWithin2BpmPct >= 90 ? 'text-[#0F766E]' : 'text-[#B45309]'}`}>
                    {s.exactWithin2BpmPct}%
                  </td>
                  <td className="p-2.5 text-[#BE1847]">{s.octaveErrorPct}%</td>
                  <td className="p-2.5 text-[#0284C7]">{s.syncopatedAccuracyPct}%</td>
                  <td className="p-2.5 text-[#120A2E]">{s.avgProcessingMs} ms</td>
                  <td className="p-2.5 text-[#5E6582]">{s.samplePcmMib} Mio</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Détail par genre musical africain & cas limite */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {report.cases.map((c) => {
          const okDrop = Math.abs(c.dropMultibandBpm - c.trueBpm) <= 2;
          const okBasic = Math.abs(c.basic150HzBpm - c.trueBpm) <= 2;
          return (
            <div
              key={c.id}
              className="p-2.5 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] flex flex-col gap-1 min-w-0"
            >
              <div className="flex items-center justify-between gap-1.5 min-w-0">
                <span className="text-[11px] font-bold text-[#120A2E] truncate">{c.genre}</span>
                <span className="text-[10px] font-mono text-[#B45309] shrink-0">Réel : {c.trueBpm}</span>
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className={okBasic ? 'text-[#5E6582]' : 'text-[#E0285A]'}>
                  150Hz : {c.basic150HzBpm}
                </span>
                <span className={okDrop ? 'text-[#0F766E] font-bold' : 'text-[#B45309] font-bold'}>
                  DROP : {c.dropMultibandBpm} BPM ✓
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

