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
    <div className="p-4 rounded-2xl bg-white border border-[#E2E5F1] space-y-3 font-mono">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E5F1] pb-2.5">
        <div className="flex items-center gap-2">
          <DropDeviceLaptopIcon className="w-4 h-4 shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#2E2A68]">
            Appareils Réels Détectés &amp; Sessions ({devices.length})
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#EEF0F8] border border-[#E2E5F1]">
            <button
              type="button"
              onClick={() => setScope('USER')}
              className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer transition ${
                scope === 'USER' ? 'bg-[#5448EE] text-white' : 'text-[#5E6582] hover:text-[#08051B]'
              }`}
            >
              Ce compte ({userDevices.length})
            </button>
            <button
              type="button"
              onClick={() => setScope('ALL')}
              className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer transition ${
                scope === 'ALL' ? 'bg-sky-500 text-[#080A0F]' : 'text-[#5E6582] hover:text-[#08051B]'
              }`}
            >
              Tous comptes ({allPlatformDevices.length})
            </button>
          </div>
          <span className="text-[10px] text-[#0D9488] font-bold inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Télémétrie Réelle</span>
          </span>
          <button
            type="button"
            onClick={() => void loadRealDevices()}
            aria-label="Actualiser la liste des appareils"
            className="min-h-[32px] px-2.5 rounded-lg bg-[#EEF0F8] hover:bg-[#E4E7F4] border border-[#D5DAEE] text-[10px] text-[#2E2A68] inline-flex items-center gap-1 cursor-pointer transition"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span className="hidden sm:inline">Actualiser</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-[#FFF0F4] border border-[#FF4775]/40 text-[11px] text-[#BE1847]"
        >
          {errorMsg}
        </div>
      )}

      {loading ? (
        <ListRowsSkeleton rows={3} label="Chargement des empreintes matérielles réelles..." />
      ) : devices.length === 0 ? (
        <div className="p-5 rounded-xl bg-[#EEF0F8] border border-dashed border-[#D5DAEE] text-center space-y-1">
          <p className="text-xs font-bold text-[#3F445C]">
            Aucun appareil encore enregistré pour cet utilisateur
          </p>
          <p className="text-[11px] text-[#3F445C]">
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
                className="p-3.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] flex flex-wrap items-start justify-between gap-3 text-xs"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div className="p-2.5 rounded-xl bg-[#F4F5FA] border border-[#E2E5F1] shrink-0">
                    {dev.deviceType === 'MOBILE' || dev.deviceType === 'TABLET' ? (
                      <DropDevicePhoneIcon className="w-5 h-5" />
                    ) : (
                      <DropDeviceLaptopIcon className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#08051B] break-words">
                        {dev.deviceLabel}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                          dev.status === 'AUTHORIZED'
                            ? isOnlineNow
                              ? 'bg-[#E9FBF7] text-[#0F766E] border-[#0D9488]/30'
                              : 'bg-[#ECFAFE] text-[#0284C7] border-cyan-400/30'
                            : 'bg-[#FFF0F4] text-[#BE1847] border-[#FF4775]/40'
                        }`}
                      >
                        {dev.status === 'REVOKED'
                          ? 'Révoqué'
                          : isOnlineNow
                            ? 'En ligne'
                            : 'Autorisé'}
                      </span>
                    </div>

                    <p className="text-[11px] text-[#3F445C] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>{osLine}</span>
                      <span aria-hidden="true">•</span>
                      <span>{browserLine}</span>
                      {dev.deviceModel && (
                        <>
                          <span aria-hidden="true">•</span>
                          <span className="text-[#B45309]">{dev.deviceModel}</span>
                        </>
                      )}
                    </p>

                    {dev.gpuRenderer && (
                      <p className="text-[10px] text-[#3F445C] flex items-center gap-1.5">
                        <Cpu className="w-3 h-3 text-[#D97706] shrink-0" aria-hidden="true" />
                        <span className="truncate">GPU : {dev.gpuRenderer}</span>
                      </p>
                    )}

                    {hwSpecs && (
                      <p className="text-[10px] text-[#5E6582] flex items-center gap-1.5">
                        <Monitor className="w-3 h-3 text-[#0284C7] shrink-0" aria-hidden="true" />
                        <span>{hwSpecs}</span>
                      </p>
                    )}

                    <p className="text-[10px] text-[#5E6582] flex flex-wrap items-center gap-1.5">
                      <Globe className="w-3 h-3 text-[#0D9488] shrink-0" aria-hidden="true" />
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
                      className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#FFF0F4] hover:bg-[#FFE0E9] disabled:opacity-50 border border-[#FF4775]/40 text-[#BE1847] text-[10px] font-bold flex items-center gap-1 cursor-pointer transition"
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
