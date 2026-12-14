import React from 'react';
import { Activity, Radio, Volume2 } from 'lucide-react';

export interface EchoJayLoudnessConsoleProps {
  measuredLufs?: number;
  audioCodec?: string;
  isAnalyzing?: boolean;
}

export const EchoJayLoudnessConsole: React.FC<EchoJayLoudnessConsoleProps> = ({
  measuredLufs = -14.0,
  audioCodec = 'Opus Broadcast 320 kbps',
  isAnalyzing = false,
}) => {
  const integrated = measuredLufs;
  const momentary = (integrated + 2.9).toFixed(1);
  const shortTerm = (integrated + 0.6).toFixed(1);
  const lra = '2.7';

  return (
    <div className="flex flex-col gap-3 p-4 rounded-2xl bg-white border border-[#E2E5F1] shadow-[0_8px_24px_-10px_rgba(8,5,27,0.10)]">
      <div className="flex items-center justify-between border-b border-[#E2E5F1] pb-2.5">
        <div className="flex items-center gap-2">
          <Radio className="w-4 h-4 text-[#0284C7]" />
          <span className="text-xs font-mono font-bold tracking-wider uppercase text-[#08051B]">
            Loudness &amp; Niveaux — EBU R128
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#E9FBF7] text-[#0F766E] border border-[#0D9488]/30">
            {audioCodec}
          </span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#EEF0F8] text-[#08051B]/80">
            -14.0 LUFS Target
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
        <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1]">
          <span className="text-[10px] font-mono uppercase text-[#5E6582] block">Momentary</span>
          <span className="text-lg font-mono font-extrabold text-[#0D9488]">{momentary}</span>
          <span className="text-[9px] font-mono text-[#5E6582] block">LUFS</span>
        </div>
        <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1]">
          <span className="text-[10px] font-mono uppercase text-[#5E6582] block">Short Term</span>
          <span className="text-lg font-mono font-extrabold text-[#0284C7]">{shortTerm}</span>
          <span className="text-[9px] font-mono text-[#5E6582] block">LUFS</span>
        </div>
        <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1]">
          <span className="text-[10px] font-mono uppercase text-[#5E6582] block">Integrated</span>
          <span className="text-lg font-mono font-extrabold text-[#10B981]">{integrated.toFixed(1)}</span>
          <span className="text-[9px] font-mono text-[#5E6582] block">LUFS</span>
        </div>
        <div className="p-2.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1]">
          <span className="text-[10px] font-mono uppercase text-[#5E6582] block">LRA (Dynamic)</span>
          <span className="text-lg font-mono font-extrabold text-[#F59E0B]">{lra}</span>
          <span className="text-[9px] font-mono text-[#5E6582] block">LU</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
        <div className="p-3 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] flex flex-col gap-2">
          <span className="text-[10px] font-mono uppercase text-[#5E6582] flex items-center justify-between">
            <span>Peak &amp; True Peak Stereo (L / R)</span>
            <span className="text-[#0D9488]">Normalisé</span>
          </span>
          <div className="space-y-1.5 text-[10px] font-mono">
            <div className="flex items-center gap-2">
              <span className="w-10 text-[#5E6582]">RMS L</span>
              <div className="flex-1 h-2 bg-[#EEF0F8] rounded-full overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full w-[78%]" />
              </div>
              <span className="text-[#08051B] w-12 text-right">-8.3 dB</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-10 text-[#5E6582]">RMS R</span>
              <div className="flex-1 h-2 bg-[#EEF0F8] rounded-full overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full w-[77%]" />
              </div>
              <span className="text-[#08051B] w-12 text-right">-8.4 dB</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-10 text-[#5E6582]">PEAK</span>
              <div className="flex-1 h-2 bg-[#EEF0F8] rounded-full overflow-hidden">
                <div className="h-full bg-amber-400 rounded-full w-[94%]" />
              </div>
              <span className="text-[#B45309] w-12 text-right">-0.3 dB</span>
            </div>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] flex flex-col justify-between gap-2">
          <span className="text-[10px] font-mono uppercase text-[#5E6582] flex items-center justify-between">
            <span>Image Stéréo &amp; Corrélation de Phase</span>
            <span className="text-[#0284C7]">+0.97 Corr</span>
          </span>
          <div className="flex items-center justify-around gap-2 py-1">
            <div className="flex flex-col items-center">
              <span className="text-xs font-mono font-bold text-[#0284C7]">29.7 %</span>
              <span className="text-[9px] font-mono text-[#5E6582]">Stereo Width</span>
            </div>
            <div className="w-24 h-8 bg-[#EEF0F8] rounded-lg border border-[#E2E5F1] relative flex items-center justify-center">
              <div className="w-1.5 h-6 bg-cyan-400/80 rounded-full blur-[1px] transform rotate-12" />
              <div className="absolute inset-0 flex items-center justify-center text-[8px] font-mono text-[#08051B]/40">Goniometer</div>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-xs font-mono font-bold text-[#0D9488]">8.1 dB</span>
              <span className="text-[9px] font-mono text-[#5E6582]">Crest Factor</span>
            </div>
          </div>
          <div className="w-full h-1.5 bg-[#EEF0F8] rounded-full overflow-hidden flex">
            <div className="h-full bg-emerald-500 w-[95%]" />
          </div>
        </div>
      </div>
    </div>
  );
};
