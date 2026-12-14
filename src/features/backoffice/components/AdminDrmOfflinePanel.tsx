import React from 'react';
import { Shield, Wifi, WifiOff, RefreshCw, Check } from 'lucide-react';
import {
  streamTracker,
  type SyncStatusSnapshot,
  type OfflineStreamEvent,
} from '../../../services/offlineStreamTracker';
import { bytesToHex } from '../../../shared/utils/mediaFormatters';
import type {
  Track,
  AdminDrmVaultRecord,
} from '../../../shared/types/domain.types';

export interface AdminDrmOfflinePanelProps {
  allTracksFlat: Track[];
  currentTrack: Track;
  adminDrmTargetTrackId: string;
  setAdminDrmTargetTrackId: React.Dispatch<React.SetStateAction<string>>;
  adminDrmVault: Record<string, AdminDrmVaultRecord>;
  isEncryptingAdminDrm: boolean;
  adminDrmStatusMsg: string | null;
  onEncryptTrackToSandbox: (track: Track) => void;
  onTestRamDecrypt: (trackId: string) => void;
  onSimulateExfiltrationSelfDestruct?: (trackId: string) => void;
  syncSnapshot: SyncStatusSnapshot;
}

export const AdminDrmOfflinePanel: React.FC<AdminDrmOfflinePanelProps> = ({
  allTracksFlat,
  currentTrack,
  adminDrmTargetTrackId,
  setAdminDrmTargetTrackId,
  adminDrmVault,
  isEncryptingAdminDrm,
  adminDrmStatusMsg,
  onEncryptTrackToSandbox,
  onTestRamDecrypt,
  onSimulateExfiltrationSelfDestruct,
  syncSnapshot,
}) => {
  const targetTrack =
    allTracksFlat.find((t) => t.id === adminDrmTargetTrackId) || currentTrack;
  const drmRec = adminDrmVault[targetTrack.id];

  return (
    <div className="flex-1 w-full overflow-y-auto flex flex-col gap-3 pr-0.5">
      <div className="w-full bg-white border border-[#E6DFFF] rounded-xl p-3.5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E6DFFF]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#E9FBF7] border border-[#0D9488]/30 flex items-center justify-center text-[#0D9488] shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-bold text-[#4C22B8] truncate">
                Coffre-fort DRM Sandbox (Exclusif Admin)
              </h3>
              <p className="text-[11px] text-[#3F445C] truncate">
                Web Crypto API • AES-256-GCM (extractable: false) &amp;
                Auto-destruction
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={targetTrack.id}
              onChange={(e) => setAdminDrmTargetTrackId(e.target.value)}
              className="bg-[#F7F4FF] border border-[#DBD2FA] rounded-lg px-2.5 py-1.5 text-xs text-[#120A2E] focus:outline-none"
            >
              {allTracksFlat.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} — {t.artist}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onEncryptTrackToSandbox(targetTrack)}
              disabled={isEncryptingAdminDrm}
              className="px-3 py-1.5 rounded-lg bg-emerald-500 text-[#07080C] text-xs font-bold hover:bg-emerald-400 transition disabled:opacity-50"
            >
              {drmRec ? 'Re-chiffrer AES-256' : 'Chiffrer en Sandbox'}
            </button>
          </div>
        </div>

        {adminDrmStatusMsg && (
          <div className="px-3 py-2 rounded-lg bg-[#F7F4FF] border border-[#E6DFFF] text-[11px] font-mono text-[#B45309]">
            {adminDrmStatusMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
          <div className="p-2.5 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF]">
            <span className="text-[#5E6582] block">Statut Clé CryptoKey</span>
            <span
              className={!drmRec
                  ? 'font-semibold text-[#5E6582]'
                  : drmRec.corrupted
                    ? 'font-bold text-rose-500'
                    : 'font-semibold text-[#0D9488]'}
            >
              {!drmRec
                ? 'Non initialisée (Cliquer sur Chiffrer)'
                : drmRec.corrupted
                  ? 'RÉVOQUÉE & DÉTRUITE'
                  : 'Verrouillée RAM (extractable: false)'}
            </span>
          </div>
          <div className="p-2.5 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF]">
            <span className="text-[#5E6582] block">Conteneur Audio Local</span>
            <span
              className={!drmRec
                  ? 'font-semibold text-[#5E6582]'
                  : drmRec.corrupted
                    ? 'font-bold text-rose-500'
                    : 'font-semibold text-[#B45309]'}
            >
              {!drmRec
                ? 'En attente de chiffrement'
                : drmRec.corrupted
                  ? 'CORROMPU (0x00 WIPED)'
                  : `Fragments .drm (${drmRec.timestamp})`}
            </span>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] space-y-1.5">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-[#5E6582] uppercase tracking-wider font-semibold">
              Inspecteur Binaire Stocké (Illisible par VLC / Fichiers)
            </span>
            <span className="text-[#0D9488] font-mono">IV: 96-bit GCM</span>
          </div>
          <p className="font-mono text-[10px] leading-relaxed text-[#B45309]/90 break-all select-all bg-[#F2EEFF]/50 p-2 rounded-lg border border-[#E8EBF5]">
            {!drmRec
              ? 'Aucun flux binaire chiffré pour ce titre. Cliquez sur "Chiffrer en Sandbox" pour générer les chunks AES-256-GCM.'
              : drmRec.corrupted
                ? '00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 [CONTENEUR AUDIO AUTODÉTRUIT SUITE À UNE TENTATIVE D’EXFILTRATION]'
                : bytesToHex(drmRec.cipherBytes)}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={!drmRec}
            onClick={() => onTestRamDecrypt(targetTrack.id)}
            className="py-2 px-3 rounded-xl bg-[#E9FBF7] hover:bg-[#D2F7EE] border border-[#0D9488]/30 text-[#0F766E] text-xs font-semibold transition disabled:opacity-40"
          >
            Tester le déchiffrement en RAM
          </button>
        </div>
      </div>

      <div className="w-full bg-white border border-[#E6DFFF] rounded-xl p-3.5 flex flex-col gap-3">
        <div className="w-full flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E6DFFF]">
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-[#4C22B8] truncate">
              Synchronisation Offline-First (/api/sync-metrics)
            </h3>
            <p className="text-[11px] text-[#3F445C] truncate">
              Comptage silencieux en tâche de fond + Idempotence UUID
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border ${
                syncSnapshot.isOnline
                  ? 'bg-[#E9FBF7] text-[#0F766E] border-[#0D9488]/30'
                  : 'bg-[#FEF6E4] text-[#B45309] border-amber-500/50'
              }`}
            >
              {syncSnapshot.isOnline ? (
                <>
                  <Wifi className="w-3.5 h-3.5" />
                  <span>Connecté (Réseau Réel)</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5" />
                  <span>Hors ligne</span>
                </>
              )}
            </span>

            <button
              type="button"
              onClick={() => streamTracker.sync()}
              disabled={!syncSnapshot.isOnline || syncSnapshot.queue.length === 0}
              className="px-2.5 py-1.5 rounded-lg bg-[#681BFF] text-white text-xs font-bold disabled:opacity-40 flex items-center gap-1"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  syncSnapshot.isSyncing ? 'animate-spin' : ''
                }`}
              />
              <span>Sync ({syncSnapshot.queue.length})</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl p-3 flex flex-col gap-2">
            <span className="font-mono text-xs text-[#B45309] font-semibold">
              En attente ({syncSnapshot.queue.length})
            </span>
            {syncSnapshot.queue.length === 0 ? (
              <div className="py-4 text-center text-[11px] font-mono text-[#5E6582]">
                File locale vide.
              </div>
            ) : (
              <div className="max-h-40 overflow-y-auto flex flex-col gap-1.5">
                {syncSnapshot.queue.map((evt: OfflineStreamEvent) => (
                  <div
                    key={evt.eventId}
                    className="flex items-center justify-between px-2 py-1.5 rounded bg-white border border-[#F59E0B]/40 font-mono text-[11px]"
                  >
                    <span className="text-[#B45309] uppercase">{evt.action}</span>
                    <span className="text-[#120A2E] truncate mx-2">
                      {evt.trackId}
                    </span>
                    <span className="text-[#5E6582] text-[10px] shrink-0">
                      {evt.eventId.slice(0, 6)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl p-3 flex flex-col gap-2">
            <span className="font-mono text-xs text-[#0D9488] font-semibold">
              Synchronisés ({syncSnapshot.totalSyncedCount})
            </span>
            {syncSnapshot.syncedHistory.length === 0 ? (
              <div className="py-4 text-center text-[11px] font-mono text-[#5E6582]">
                Aucun lot envoyé.
              </div>
            ) : (
              <div className="max-h-40 overflow-y-auto flex flex-col gap-1.5">
                {syncSnapshot.syncedHistory.slice(0, 10).map((evt) => (
                  <div
                    key={evt.eventId}
                    className="flex items-center justify-between px-2 py-1.5 rounded bg-white border border-emerald-500/20 font-mono text-[11px]"
                  >
                    <span className="text-[#0F766E] uppercase">{evt.action}</span>
                    <span className="text-[#120A2E] truncate mx-2">
                      {evt.trackId}
                    </span>
                    <Check className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
