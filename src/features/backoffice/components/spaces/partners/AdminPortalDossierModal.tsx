import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRightLeft,
  Clock,
  Download,
  FileSearch,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AccessibleModal } from '../../../../../shared/ui/AccessibleModal';

interface DossierEventItem {
  id: string;
  portalId: string;
  portalName: string;
  actorRole: 'PARTNER' | 'ADMIN' | 'SYSTEM';
  actionCode: string;
  summary: string;
  prevHash: string;
  eventHash: string;
  recordedAtIso: string;
}

interface SecurityStrikeItem {
  id: string;
  reasonCode: string;
  severity: string;
  details: string;
  detectedSignatures: string[];
  triggeredAutoSuspension: boolean;
  createdAtIso: string;
}

export interface AdminPortalDossierModalProps {
  isOpen: boolean;
  onClose: () => void;
  accessToken: string;
  portal: {
    id: string;
    slug: string;
    entityName: string;
    entityType: string;
    isActive: boolean;
  } | null;
  allOtherPortals: { id: string; slug: string; entityName: string }[];
  onToast: (title: string, message: string) => void;
  onMigrated?: () => Promise<void> | void;
}

export const AdminPortalDossierModal: React.FC<AdminPortalDossierModalProps> = ({
  isOpen,
  onClose,
  accessToken,
  portal,
  allOtherPortals,
  onToast,
  onMigrated,
}) => {
  const [loading, setLoading] = useState(false);
  const [storageMode, setStorageMode] = useState('');
  const [totalEvents, setTotalEvents] = useState(0);
  const [chainVerified, setChainVerified] = useState(true);
  const [events, setEvents] = useState<DossierEventItem[]>([]);
  const [strikes, setStrikes] = useState<SecurityStrikeItem[]>([]);
  const [actionFilter, setActionFilter] = useState('');

  const [takingSnapshot, setTakingSnapshot] = useState(false);
  const [migrateTargetId, setMigrateTargetId] = useState('');
  const [confirmMigrate, setConfirmMigrate] = useState(false);
  const [migrating, setMigrating] = useState(false);

  const loadDossier = useCallback(async () => {
    if (!isOpen || !portal || !accessToken) return;
    setLoading(true);
    try {
      const qs = actionFilter.trim()
        ? `?limit=120&action=${encodeURIComponent(actionFilter.trim())}`
        : '?limit=120';
      const res = await fetch(
        `/api/admin/partner-portals/${encodeURIComponent(portal.id)}/dossier${qs}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        dossier?: {
          storageMode: string;
          totalEvents: number;
          chainVerified: boolean;
          events: DossierEventItem[];
        };
        strikes?: SecurityStrikeItem[];
      };
      if (data.dossier) {
        setStorageMode(data.dossier.storageMode);
        setTotalEvents(data.dossier.totalEvents);
        setChainVerified(data.dossier.chainVerified);
        setEvents(data.dossier.events);
      }
      setStrikes(data.strikes || []);
    } finally {
      setLoading(false);
    }
  }, [isOpen, portal, accessToken, actionFilter]);

  useEffect(() => {
    void loadDossier();
  }, [loadDossier]);

  const handleExportSnapshot = async () => {
    if (!portal || takingSnapshot) return;
    setTakingSnapshot(true);
    try {
      const res = await fetch(
        `/api/admin/partner-portals/${encodeURIComponent(portal.id)}/snapshot`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (!res.ok) {
        onToast('Snapshot refusé', 'Impossible de générer la sauvegarde de ce portail.');
        return;
      }
      const data = (await res.json()) as { snapshot?: Record<string, unknown> };
      const blob = new Blob([JSON.stringify(data.snapshot, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `drop-dossier-snapshot-${portal.slug}-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onToast(
        'Snapshot signé SHA-256 exporté',
        `Sauvegarde complète du dossier ${portal.entityName} téléchargée.`
      );
      await loadDossier();
    } finally {
      setTakingSnapshot(false);
    }
  };

  const handleMigrateData = async () => {
    if (!portal || !migrateTargetId || migrating) return;
    setMigrating(true);
    try {
      const res = await fetch(
        `/api/admin/partner-portals/${encodeURIComponent(portal.id)}/migrate-data`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ targetPortalId: migrateTargetId }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        migratedRosterCount?: number;
        migratedDocumentsCount?: number;
        migratedDossierEventsCount?: number;
        message?: string;
      };
      if (!res.ok) {
        onToast('Migration impossible', data.message || 'Erreur lors du transfert.');
        return;
      }
      setConfirmMigrate(false);
      setMigrateTargetId('');
      onToast(
        'Reprise & Migration terminée',
        `${data.migratedDossierEventsCount || 0} événements, ${data.migratedDocumentsCount || 0} PDF et ${data.migratedRosterCount || 0} artistes transférés vers le nouveau portail.`
      );
      await onMigrated?.();
      await loadDossier();
    } finally {
      setMigrating(false);
    }
  };

  return (
    <AccessibleModal
      isOpen={isOpen && Boolean(portal)}
      onClose={onClose}
      title={portal ? `Dossier & Continuité — ${portal.entityName}` : 'Dossier Portail'}
      overlayClassName="fixed inset-0 z-[200] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/82 backdrop-blur-md"
      contentClassName="relative w-full max-w-4xl rounded-t-[26px] sm:rounded-[26px] bg-[#0B0E17] border border-white/[0.12] shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] text-[#F5F2EB] focus:outline-none"
    >
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.08] bg-[#0D1018]">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <FileSearch className="w-4 h-4 text-sky-400 shrink-0" />
            <h3 className="text-sm font-black text-white truncate">
              Dossier Chronologique Dormant — {portal?.entityName}
            </h3>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                chainVerified
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                  : 'bg-rose-500/15 border-rose-400/35 text-rose-300'
              }`}
            >
              {chainVerified ? 'Chaîne SHA-256 intègre' : 'Anomalie chaîne détectée'}
            </span>
          </div>
          <p className="text-[11px] text-[#8A93A8] mt-0.5">
            Stockage froid : {storageMode || 'COLD'} • {totalEvents} événement{totalEvents > 1 ? 's' : ''} horodaté{totalEvents > 1 ? 's' : ''} • Chargé à la demande (zéro RAM au repos)
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le dossier"
          className="w-9 h-9 rounded-full text-[#94A3B8] hover:text-white hover:bg-white/[0.08] flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-5 overflow-y-auto space-y-5 text-xs">
        {/* Bandeau Continuité : Snapshot signé + Migration vers un compte recréé */}
        <div className="rounded-2xl bg-[#0D1018] border border-sky-400/25 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="font-extrabold text-sky-300 flex items-center gap-1.5">
                <Archive className="w-4 h-4" />
                <span>Plan de Continuité &amp; Reprise de Compte (Zéro Perte)</span>
              </h4>
              <p className="text-[11px] text-[#A3A9BA]">
                Exportez un snapshot JSON signé SHA-256 ou transférez tout l’historique, les PDF et le roster vers un nouveau portail si ce compte doit être recréé.
              </p>
            </div>
            <button
              type="button"
              disabled={takingSnapshot}
              onClick={() => void handleExportSnapshot()}
              className="min-h-[38px] px-3.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {takingSnapshot ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>Exporter Snapshot JSON</span>
            </button>
          </div>

          {allOtherPortals.length > 0 && (
            <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-amber-300 shrink-0" />
              <select
                value={migrateTargetId}
                onChange={(e) => {
                  setMigrateTargetId(e.target.value);
                  setConfirmMigrate(false);
                }}
                aria-label="Portail cible pour migration de données"
                className="flex-1 min-w-[200px] min-h-[38px] px-3 rounded-xl bg-[#07090F] border border-white/15 text-xs text-white"
              >
                <option value="">Sélectionner le portail recréé cible…</option>
                {allOtherPortals.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.entityName} (/studio/{p.slug})
                  </option>
                ))}
              </select>
              {migrateTargetId && !confirmMigrate && (
                <button
                  type="button"
                  onClick={() => setConfirmMigrate(true)}
                  className="min-h-[38px] px-3.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-200 font-bold cursor-pointer"
                >
                  Migrer l’historique
                </button>
              )}
              {confirmMigrate && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={migrating}
                    onClick={() => void handleMigrateData()}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] text-white font-extrabold cursor-pointer"
                  >
                    {migrating ? 'Transfert…' : 'Confirmer la migration complète'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmMigrate(false)}
                    className="px-2 py-1 text-[#94A3B8] hover:text-white cursor-pointer"
                  >
                    Annuler
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Strikes Sécurité (PDF malveillants / Auto-suspension enquête) */}
        {strikes.length > 0 && (
          <div className="rounded-2xl bg-rose-500/10 border border-rose-500/35 p-4 space-y-2.5">
            <h4 className="font-extrabold text-rose-300 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              <span>Alertes Sécurité &amp; Enquête ({strikes.length} avertissement{strikes.length > 1 ? 's' : ''})</span>
            </h4>
            <div className="space-y-2">
              {strikes.map((s) => (
                <div key={s.id} className="p-3 rounded-xl bg-[#07090F] border border-rose-500/25 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="font-extrabold text-rose-300">
                      {s.reasonCode} {s.triggeredAutoSuspension ? '• AUTO-SUSPENSION DÉCLENCHÉE' : ''}
                    </span>
                    <time dateTime={s.createdAtIso} className="text-[#94A3B8] tabular-nums">
                      {new Date(s.createdAtIso).toLocaleString('fr-FR')}
                    </time>
                  </div>
                  <p className="text-[#F8FAFC]">{s.details}</p>
                  {s.detectedSignatures.length > 0 && (
                    <p className="text-[10px] font-mono text-amber-300">
                      Signatures détectées : {s.detectedSignatures.join(', ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Journal Chronologique Horodaté */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-extrabold text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Historique Chronologique Horodaté</span>
            </h4>
            <input
              type="search"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              placeholder="Filtrer par action (PDF, LOGIN, COLLAB, ROSTER…)"
              className="min-w-[220px] min-h-[36px] px-3 rounded-xl bg-[#07090F] border border-white/15 text-xs text-white"
            />
          </div>

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-[#94A3B8]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Réveil du dossier froid…</span>
            </div>
          ) : events.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#0D1018] border border-dashed border-white/15 text-center text-[#94A3B8]">
              <AlertTriangle className="w-5 h-5 mx-auto mb-2 text-[#64748B]" />
              Aucun événement enregistré pour ce filtre. Toutes les prochaines actions seront consignées ici avec horodatage et hash SHA-256.
            </div>
          ) : (
            <div className="space-y-2">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="p-3 rounded-xl bg-[#0D1018] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 font-mono text-[10px] font-bold">
                        {ev.actionCode}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-white/10 text-[#CBD5E1] text-[10px] font-bold">
                        {ev.actorRole}
                      </span>
                      <span className="font-mono text-[10px] text-[#64748B]">
                        #{ev.eventHash.slice(0, 10)}
                      </span>
                    </div>
                    <p className="text-[#E2E8F0]">{ev.summary}</p>
                  </div>
                  <time
                    dateTime={ev.recordedAtIso}
                    className="text-[10.5px] text-[#94A3B8] inline-flex items-center gap-1 tabular-nums shrink-0"
                  >
                    <Clock className="w-3 h-3" />
                    {new Date(ev.recordedAtIso).toLocaleString('fr-FR')}
                  </time>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AccessibleModal>
  );
};
