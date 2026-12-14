import React, { useCallback, useEffect, useId, useState } from 'react';
import { ListRowsSkeleton } from '../../shared/ui/DropSkeleton';
import {
  AlertTriangle,
  ExternalLink,
  FileText,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { DropProDBadge } from '../../shared/ui/PremiumIcons';

interface ProPdfDocItem {
  id: string;
  title: string;
  documentKind:
    | 'CONTRAT_EXPLOITATION'
    | 'CONDITIONS_PRESTATION'
    | 'DEVIS_TARIFAIRE'
    | 'LICENCE_BEAT'
    | 'MANDAT_GESTION'
    | 'AUTRE_PRO';
  summary: string;
  fileSizeBytes: number;
  fileSha256: string;
  visibility: 'PRO_NETWORK_ONLY' | 'SHARED_COLLAB_ONLY';
  consultationsCount: number;
  createdAtIso: string;
}

export interface ProContractsVaultPanelProps {
  token: string;
  onNotice: (msg: string) => void;
}

const DOC_KIND_LABELS: Record<ProPdfDocItem['documentKind'], string> = {
  CONTRAT_EXPLOITATION: 'Contrat d’exploitation',
  CONDITIONS_PRESTATION: 'Conditions de prestation',
  DEVIS_TARIFAIRE: 'Devis & Grille tarifaire',
  LICENCE_BEAT: 'Contrat de licence Beat',
  MANDAT_GESTION: 'Mandat de gestion / droits',
  AUTRE_PRO: 'Document professionnel',
};

export const ProContractsVaultPanel: React.FC<ProContractsVaultPanelProps> = ({
  token,
  onNotice,
}) => {
  const [docs, setDocs] = useState<ProPdfDocItem[]>([]);
  const [strikesCount, setStrikesCount] = useState(0);
  const [maxStrikes, setMaxStrikes] = useState(3);
  const [loading, setLoading] = useState(true);

  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [docKind, setDocKind] = useState<ProPdfDocItem['documentKind']>('CONTRAT_EXPLOITATION');
  const [summary, setSummary] = useState('');
  const [uploading, setUploading] = useState(false);
  const [securityWarning, setSecurityWarning] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fileId = useId();
  const titleId = useId();
  const kindId = useId();
  const summaryId = useId();

  const loadDocs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/partner/me/documents', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        documents?: ProPdfDocItem[];
        strikesCount?: number;
        maxStrikes?: number;
      };
      setDocs(data.documents || []);
      setStrikesCount(data.strikesCount || 0);
      setMaxStrikes(data.maxStrikes || 3);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadDocs();
  }, [loadDocs]);

  const handleUploadPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityWarning(null);
    if (!file) {
      setSecurityWarning('Sélectionnez un document PDF (max 5 Mo).');
      return;
    }
    if (title.trim().length < 2) {
      setSecurityWarning('Indiquez un titre clair pour ce contrat ou document.');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('title', title.trim());
      formData.append('documentKind', docKind);
      formData.append('summary', summary.trim());
      formData.append('visibility', 'PRO_NETWORK_ONLY');

      const res = await fetch('/api/partner/me/documents/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        strikesCount?: number;
        suspendedForInvestigation?: boolean;
      };
      if (!res.ok) {
        if (typeof data.strikesCount === 'number') setStrikesCount(data.strikesCount);
        setSecurityWarning(data.message || 'Document PDF refusé par le scanner de sécurité.');
        return;
      }
      setFile(null);
      setTitle('');
      setSummary('');
      onNotice('Document PDF vérifié anti-scripts et ajouté à votre coffre Pro.');
      await loadDocs();
    } finally {
      setUploading(false);
    }
  };

  const handleOpenSecurePdf = async (doc: ProPdfDocItem) => {
    const res = await fetch(`/api/partner/network/documents/${encodeURIComponent(doc.id)}/download`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { message?: string };
      onNotice(err.message || 'Impossible d’ouvrir ce document PDF.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener,noreferrer');
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const handleDelete = async (docId: string) => {
    setDeletingId(docId);
    try {
      const res = await fetch(`/api/partner/me/documents/${encodeURIComponent(docId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        onNotice('Document PDF supprimé.');
        await loadDocs();
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section className="space-y-5" aria-label="Coffre Contrats & Documents PDF Pro">
      <div className="rounded-2xl bg-white border border-[#E6DFFF] p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#0F766E]">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>Coffre Contrats &amp; Conditions PDF — Analyse Anti-Scripts Active</span>
          </div>
          <h2 className="text-lg font-black text-[#120A2E]">
            Déposez vos contrats d’exploitation, licences et conditions en PDF
          </h2>
          <p className="text-xs text-[#3F445C] leading-relaxed">
            Chaque PDF est inspecté en profondeur (zéro JavaScript, zéro action automatique, zéro pièce jointe active) et consultable uniquement par les professionnels habilités (abonnés DROP Pro). Tout fichier contenant un script est rejeté avec avertissement ({maxStrikes} avertissements = suspension automatique pour enquête).
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-bold ${
              strikesCount > 0
                ? 'bg-[#FFF0F4] border-[#FF4775]/40 text-[#BE1847]'
                : 'bg-[#E9FBF7] border-[#0D9488]/30 text-[#0F766E]'
            }`}
          >
            {strikesCount > 0 ? (
              <ShieldAlert className="w-3.5 h-3.5" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5" />
            )}
            <span>
              Avertissements sécurité : {strikesCount} / {maxStrikes}
            </span>
          </span>
        </div>
      </div>

      <form
        onSubmit={handleUploadPdf}
        className="rounded-2xl bg-white border border-[#E6DFFF] p-5 space-y-4"
      >
        <h3 className="text-sm font-extrabold text-[#4C22B8] flex items-center gap-2">
          <UploadCloud className="w-4 h-4 text-[#D97706]" aria-hidden="true" />
          <span>Charger un nouveau document PDF (5 Mo max)</span>
        </h3>

        {securityWarning && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-[#FFF0F4] border border-rose-500/45 text-xs text-[#BE1847] flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#E0285A]" />
            <span>{securityWarning}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label htmlFor={fileId} className="block text-xs font-bold text-[#4C22B8]">
              Fichier PDF uniquement
            </label>
            <input
              id={fileId}
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => {
                const picked = e.target.files?.[0] || null;
                setFile(picked);
                if (picked && !title.trim()) {
                  setTitle(picked.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').slice(0, 90));
                }
              }}
              className="w-full text-xs text-[#4C22B8] file:mr-2.5 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#F2EEFF] file:text-[#120A2E] cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={titleId} className="block text-xs font-bold text-[#4C22B8]">
              Intitulé du document
            </label>
            <input
              id={titleId}
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex : Contrat d’exploitation Clip 2026"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#F2EEFF] border border-[#DBD2FA] text-xs text-[#120A2E]"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={kindId} className="block text-xs font-bold text-[#4C22B8]">
              Catégorie juridique
            </label>
            <select
              id={kindId}
              value={docKind}
              onChange={(e) => setDocKind(e.target.value as ProPdfDocItem['documentKind'])}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#F2EEFF] border border-[#DBD2FA] text-xs text-[#120A2E]"
            >
              {Object.entries(DOC_KIND_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor={summaryId} className="block text-xs font-bold text-[#4C22B8]">
            Résumé rapide des clauses (visible avant ouverture)
          </label>
          <input
            id={summaryId}
            type="text"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Ex : Cession droits vidéo, délais de livraison, modalités d’acompte 40/60"
            className="w-full min-h-[42px] px-3 rounded-xl bg-[#F2EEFF] border border-[#DBD2FA] text-xs text-[#120A2E]"
          />
        </div>

        <button
          type="submit"
          disabled={uploading || !file}
          className="min-h-[44px] px-5 rounded-xl bg-[#681BFF] hover:bg-[#5510E0] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition disabled:opacity-50"
        >
          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
          <span>Analyser anti-scripts &amp; publier le PDF</span>
        </button>
      </form>

      {/* Liste des contrats PDF vérifiés */}
      <div className="rounded-2xl bg-white border border-[#E6DFFF] p-5 space-y-3">
        <h3 className="text-sm font-extrabold text-[#4C22B8] flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#0284C7]" />
          <span>Mes documents PDF vérifiés ({docs.length})</span>
        </h3>

        {loading ? (
          <ListRowsSkeleton rows={3} label="Chargement du coffre PDF..." />
        ) : docs.length === 0 ? (
          <p className="text-xs text-[#3F445C]">
            Aucun contrat PDF chargé. Vos documents vérifiés apparaissent sur votre profil et ne peuvent être ouverts que par les professionnels habilités DROP Pro.
          </p>
        ) : (
          <div className="space-y-2.5">
            {docs.map((d) => (
              <div
                key={d.id}
                className="p-3.5 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-extrabold text-[#120A2E]">{d.title}</span>
                    <span className="px-2 py-0.5 rounded-full bg-[#ECFAFE] border border-[#35CCF0]/55 text-[#0369A1] text-[10px] font-bold">
                      {DOC_KIND_LABELS[d.documentKind]}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E9FBF7] border border-[#0D9488]/30 text-[#0F766E] text-[10px] font-bold">
                      <DropProDBadge size={11} />
                      <span>Accès Pro uniquement</span>
                    </span>
                  </div>
                  {d.summary && <p className="text-[11px] text-[#3F445C]">{d.summary}</p>}
                  <p className="text-[10.5px] text-[#5E6582] font-mono">
                    SHA-256 : {d.fileSha256.slice(0, 14)}… • {Math.max(1, Math.round(d.fileSizeBytes / 1024))} Ko •{' '}
                    {d.consultationsCount} consultation{d.consultationsCount > 1 ? 's' : ''} •{' '}
                    {new Date(d.createdAtIso).toLocaleString('fr-FR')}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleOpenSecurePdf(d)}
                    className="min-h-[36px] px-3 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] text-[#120A2E] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Consulter PDF</span>
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === d.id}
                    onClick={() => void handleDelete(d.id)}
                    aria-label={`Supprimer ${d.title}`}
                    className="min-w-[36px] min-h-[36px] rounded-xl bg-[#F7F4FF] hover:bg-[#FFF0F4] text-[#5E6582] hover:text-[#BE1847] flex items-center justify-center cursor-pointer"
                  >
                    {deletingId === d.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
