import React from 'react';
import { Key } from 'lucide-react';

export interface FortanixKeyInsightCardProps {
  totalTracks: number;
  encryptedCount: number;
}

export const FortanixKeyInsightCard: React.FC<FortanixKeyInsightCardProps> = ({
  totalTracks,
  encryptedCount,
}) => {
  const safeTotal = Math.max(0, totalTracks);
  const safeEncrypted = Math.min(safeTotal, Math.max(0, encryptedCount));
  const coveragePct = safeTotal > 0 ? Math.round((safeEncrypted / safeTotal) * 100) : 0;

  return (
    <div className="flex flex-col gap-3 p-4 rounded-2xl bg-white border border-[#E2E5F1]">
      <div className="flex items-center justify-between border-b border-[#E2E5F1] pb-2">
        <div className="flex items-center gap-2">
          <Key className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
          <span className="text-xs font-mono font-bold tracking-wider uppercase text-[#08051B]">
            Coffre Audio Hors-Ligne (Web Crypto AES-256-GCM)
          </span>
        </div>
        <span className="text-xs font-mono px-2.5 py-0.5 rounded bg-[#E9FBF7] text-[#0F766E] border border-[#0D9488]/30">
          Clés non-extractibles
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-3 rounded-xl bg-[#F4F5FA] border border-[#E2E5F1] flex items-center gap-3">
          <div className="w-12 h-12 rounded-full border-4 border-emerald-500 flex items-center justify-center shrink-0">
            <span className="text-sm font-mono font-extrabold text-[#08051B]">{safeEncrypted}</span>
          </div>
          <div className="min-w-0">
            <span className="text-xs font-mono text-[#5E6582] uppercase">Pistes en Coffre Local</span>
            <p className="text-xs font-bold text-[#0D9488]">
              {safeEncrypted} / {safeTotal} ({coveragePct} %)
            </p>
            <p className="text-xs font-mono text-[#3F445C]">IndexedDB chiffré AES-GCM</p>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#F4F5FA] border border-[#E2E5F1] flex flex-col justify-between">
          <span className="text-xs font-mono uppercase text-[#5E6582] flex items-center justify-between">
            <span>Expiration Coffre Hors-Ligne</span>
            <span className="text-[#0D9488]">14j TTL</span>
          </span>
          <div className="w-full bg-[#EEF0F8] h-2 rounded-full overflow-hidden flex my-2">
            <div className="bg-emerald-500 h-full" style={{ width: `${coveragePct}%` }} />
          </div>
          <div className="flex items-center justify-between text-xs font-mono text-[#5E6582]">
            <span>En coffre : {safeEncrypted}</span>
            <span>Catalogue : {safeTotal}</span>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#F4F5FA] border border-[#E2E5F1] flex flex-col justify-between">
          <span className="text-xs font-mono uppercase text-[#5E6582] flex items-center justify-between">
            <span>Tickets QR Téléchargement</span>
            <span className="text-[#0284C7]">120s TTL</span>
          </span>
          <p className="text-xs font-bold text-[#3F445C] my-1">
            Usage Unique &amp; Liaison authUser.id
          </p>
          <span className="text-xs font-mono text-[#0D9488]">
            Vérification HMAC serveur active
          </span>
        </div>
      </div>
    </div>
  );
};
