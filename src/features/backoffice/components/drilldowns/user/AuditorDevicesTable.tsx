import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Trash2, Cpu, Monitor, Globe, ShieldCheck } from 'lucide-react';
import type { AppUser } from '../../../../../shared/types/domain.types';
import { ListRowsSkeleton } from '../../../../../shared/ui/DropSkeleton';
import { useAuthStore } from '../../../../auth/stores/useAuthStore';
import {
  DropDeviceLaptopIcon,
  DropDevicePhoneIcon,
} from '../../../../../shared/ui/PremiumIcons';

export interface AuditorDevicesTableProps {
  user: AppUser;
  onRevokeDevice?: (deviceId: string) => void;
}

interface RealUserDevice {
  id: string;
  userId: string;
  userEmail: string | null;
  deviceLabel: string;
  deviceType: 'MOBILE' | 'TABLET' | 'DESKTOP';
  deviceBrand: string | null;
  deviceModel: string | null;
  osName: string;
  osVersion: string | null;
  browserName: string;
  browserVersion: string | null;
  gpuRenderer: string | null;
  cpuCores: number | null;
  memoryGb: number | null;
  screenResolution: string | null;
  architecture: string | null;
  isPwa: boolean;
  timezone: string | null;
  ipMasked: string;
  geoLabel: string;
  status: 'AUTHORIZED' | 'REVOKED';
  firstSeenAtIso: string;
  lastSeenAtIso: string;
}

function formatRelativeSeen(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (!Number.isFinite(diffSec)) return 'Récemment';
  if (diffSec < 120) return 'En ligne maintenant';
  if (diffSec < 3600) return `Il y a ${Math.floor(diffSec / 60)} min`;
  if (diffSec < 86400) return `Il y a ${Math.floor(diffSec / 3600)} h`;
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(iso));
}

export const AuditorDevicesTable: React.FC<AuditorDevicesTableProps> = ({
  user,
  onRevokeDevice,
}) => {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [scope, setScope] = useState<'USER' | 'ALL'>('USER');
  const [userDevices, setUserDevices] = useState<RealUserDevice[]>([]);
  const [allPlatformDevices, setAllPlatformDevices] = useState<RealUserDevice[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const devices = scope === 'ALL' ? allPlatformDevices : userDevices;

  const loadRealDevices = useCallback(async () => {
    if (!accessToken) {
      setUserDevices([]);
      setAllPlatformDevices([]);
      setLoading(false);
      setErrorMsg('Session Admin authentifiée requise pour lire la télémétrie matérielle.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = user.email ? `?email=${encodeURIComponent(user.email)}` : '';
      const [userRes, allRes] = await Promise.all([
        fetch(`/api/admin/devices/${encodeURIComponent(user.id)}${qs}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
        fetch('/api/admin/devices', {
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
      ]);
      if (!userRes.ok && !allRes.ok) {
        setErrorMsg(`Impossible de lire les appareils détectés (HTTP ${userRes.status}).`);
        setLoading(false);
        return;
      }
      const userData = userRes.ok
        ? ((await userRes.json()) as { devices?: RealUserDevice[] })
        : { devices: [] };
      const allData = allRes.ok
        ? ((await allRes.json()) as { devices?: RealUserDevice[] })
        : { devices: [] };
      const uList = Array.isArray(userData.devices) ? userData.devices : [];
      const aList = Array.isArray(allData.devices) ? allData.devices : [];
      setUserDevices(uList);
      setAllPlatformDevices(aList);
      // Si l'utilisateur sélectionné a 0 appareil mais que la plateforme en a, proposer clairement l'onglet Tous
      if (uList.length === 0 && aList.length > 0) {
        setScope((prev) => prev);
      }
    } catch {
      setErrorMsg('Connexion serveur interrompue lors de la lecture des appareils.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, user.id, user.email]);

  useEffect(() => {
    void loadRealDevices();
  }, [loadRealDevices]);

  const handleRevoke = async (devId: string) => {
    if (!accessToken) return;
    setRevokingId(devId);
    try {
      const res = await fetch(
        `/api/admin/devices/${encodeURIComponent(devId)}/revoke`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (res.ok) {
        setUserDevices((prev) =>
          prev.map((d) => (d.id === devId ? { ...d, status: 'REVOKED' } : d))
        );
        setAllPlatformDevices((prev) =>
          prev.map((d) => (d.id === devId ? { ...d, status: 'REVOKED' } : d))
        );
        onRevokeDevice?.(devId);
      }
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <div className="p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08] space-y-3 font-mono">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2.5">
        <div className="flex items-center gap-2">
          <DropDeviceLaptopIcon className="w-4 h-4 shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#F8FAFC]">
            Appareils Réels Détectés &amp; Sessions ({devices.length})
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#07090E] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setScope('USER')}
              className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer transition ${
                scope === 'USER' ? 'bg-[#DE1B34] text-white' : 'text-[#A3A9BA] hover:text-white'
              }`}
            >
              Ce compte ({userDevices.length})
            </button>
            <button
              type="button"
              onClick={() => setScope('ALL')}
              className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer transition ${
                scope === 'ALL' ? 'bg-sky-500 text-[#080A0F]' : 'text-[#A3A9BA] hover:text-white'
              }`}
            >
              Tous comptes ({allPlatformDevices.length})
            </button>
          </div>
          <span className="text-[10px] text-emerald-400 font-bold inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Télémétrie Réelle</span>
          </span>
          <button
            type="button"
            onClick={() => void loadRealDevices()}
            aria-label="Actualiser la liste des appareils"
            className="min-h-[32px] px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-[10px] text-[#E2E8F0] inline-flex items-center gap-1 cursor-pointer transition"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span className="hidden sm:inline">Actualiser</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-200"
        >
          {errorMsg}
        </div>
      )}

      {loading ? (
        <ListRowsSkeleton rows={3} label="Chargement des empreintes matérielles réelles..." />
      ) : devices.length === 0 ? (
        <div className="p-5 rounded-xl bg-[#07090E] border border-dashed border-white/[0.1] text-center space-y-1">
          <p className="text-xs font-bold text-[#F5F2EB]">
            Aucun appareil encore enregistré pour cet utilisateur
          </p>
          <p className="text-[11px] text-[#A3A9BA]">
            Dès la prochaine connexion de {user.name}, le modèle exact, l&apos;OS, le GPU, l&apos;écran et le navigateur s&apos;afficheront ici automatiquement.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {devices.map((dev) => {
            const isOnlineNow =
              Date.now() - Date.parse(dev.lastSeenAtIso) < 120_000 &&
              dev.status === 'AUTHORIZED';
            const osLine = [dev.osName, dev.osVersion, dev.architecture]
              .filter(Boolean)
              .join(' ');
            const browserLine = [dev.browserName, dev.browserVersion]
              .filter(Boolean)
              .join(' ');
            const hwSpecs = [
              dev.cpuCores ? `${dev.cpuCores} cœurs CPU` : null,
              dev.memoryGb ? `${dev.memoryGb} Go RAM` : null,
              dev.screenResolution ? `Écran ${dev.screenResolution}` : null,
              dev.isPwa ? 'App PWA installée' : 'Session Web',
            ]
              .filter(Boolean)
              .join(' • ');

            return (
              <div
                key={dev.id}
                className="p-3.5 rounded-xl bg-[#07090E] border border-white/[0.06] flex flex-wrap items-start justify-between gap-3 text-xs"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] shrink-0">
                    {dev.deviceType === 'MOBILE' || dev.deviceType === 'TABLET' ? (
                      <DropDevicePhoneIcon className="w-5 h-5" />
                    ) : (
                      <DropDeviceLaptopIcon className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#F8FAFC] break-words">
                        {dev.deviceLabel}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                          dev.status === 'AUTHORIZED'
                            ? isOnlineNow
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                              : 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30'
                            : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                        }`}
                      >
                        {dev.status === 'REVOKED'
                          ? 'Révoqué'
                          : isOnlineNow
                            ? 'En ligne'
                            : 'Autorisé'}
                      </span>
                    </div>

                    <p className="text-[11px] text-[#CBD5E1] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>{osLine}</span>
                      <span aria-hidden="true">•</span>
                      <span>{browserLine}</span>
                      {dev.deviceModel && (
                        <>
                          <span aria-hidden="true">•</span>
                          <span className="text-amber-300">{dev.deviceModel}</span>
                        </>
                      )}
                    </p>

                    {dev.gpuRenderer && (
                      <p className="text-[10px] text-[#A3A9BA] flex items-center gap-1.5">
                        <Cpu className="w-3 h-3 text-amber-400 shrink-0" aria-hidden="true" />
                        <span className="truncate">GPU : {dev.gpuRenderer}</span>
                      </p>
                    )}

                    {hwSpecs && (
                      <p className="text-[10px] text-[#8A93A8] flex items-center gap-1.5">
                        <Monitor className="w-3 h-3 text-cyan-400 shrink-0" aria-hidden="true" />
                        <span>{hwSpecs}</span>
                      </p>
                    )}

                    <p className="text-[10px] text-[#8A93A8] flex flex-wrap items-center gap-1.5">
                      <Globe className="w-3 h-3 text-emerald-400 shrink-0" aria-hidden="true" />
                      <span>
                        {dev.geoLabel} • IP : {dev.ipMasked} • Vu : {formatRelativeSeen(dev.lastSeenAtIso)}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {dev.status === 'AUTHORIZED' && (
                    <button
                      type="button"
                      disabled={revokingId === dev.id}
                      onClick={() => void handleRevoke(dev.id)}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-50 border border-rose-500/30 text-rose-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer transition"
                      title="Révoquer l'appareil et invalider la clé DRM locale"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                      <span>Révoquer session</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
