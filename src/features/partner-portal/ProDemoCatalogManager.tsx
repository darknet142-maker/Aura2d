import React, { useCallback, useEffect, useId, useState } from 'react';
import {
  CheckCircle2,
  Film,
  Image as ImageIcon,
  Loader2,
  Music2,
  Scissors,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { DropProDBadge } from '../../shared/ui/PremiumIcons';
import { getProfessionContactPreset } from '../../shared/constants/proProfessionMessaging.config';
import {
  compressProDemoAuto,
  PRO_DEMO_MAX_DURATION_SECONDS,
  probeDemoMediaFile,
  type MediaProbeInfo,
} from './services/demoMediaCompressor.service';
import type { ConsultableDemoItem } from './ProPublicProfileModal';

export interface ProDemoCatalogManagerProps {
  token: string;
  entityType: string;
  isProActive: boolean;
  onNotice: (msg: string) => void;
  onOpenProPlan?: () => void;
}

function formatBytesReadable(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
  return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}

export const ProDemoCatalogManager: React.FC<ProDemoCatalogManagerProps> = ({
  token,
  entityType,
  isProActive,
  onNotice,
  onOpenProPlan,
}) => {
  const preset = getProfessionContactPreset(entityType);
  const [demos, setDemos] = useState<ConsultableDemoItem[]>([]);
  const [quota, setQuota] = useState({ usedCount: 0, maxAllowed: isProActive ? 12 : 3 });
  const [loading, setLoading] = useState(true);

  // Formulaire ajout démo 30s
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [probe, setProbe] = useState<MediaProbeInfo | null>(null);
  const [trimStartSec, setTrimStartSec] = useState(0);
  const [title, setTitle] = useState('');
  const [demoTag, setDemoTag] = useState('');
  const [description, setDescription] = useState('');
  const [compressProgress, setCompressProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fileInputId = useId();
  const titleInputId = useId();
  const tagInputId = useId();
  const descInputId = useId();

  const loadDemos = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/partner/me/demos', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        demos?: ConsultableDemoItem[];
        quota?: { usedCount: number; maxAllowed: number };
      };
      setDemos(data.demos || []);
      if (data.quota) setQuota(data.quota);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadDemos();
  }, [loadDemos]);

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const info = await probeDemoMediaFile(file);
      setSelectedFile(file);
      setProbe(info);
      setTrimStartSec(0);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 80));
      }
    } catch (err) {
      setSelectedFile(null);
      setProbe(null);
      setErrorMsg(err instanceof Error ? err.message : 'Fichier non reconnu.');
    }
  };

  const handlePublishDemo = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!selectedFile) {
      setErrorMsg('Sélectionnez d’abord un fichier Audio, Vidéo ou Image.');
      return;
    }
    if (title.trim().length < 2) {
      setErrorMsg('Donnez un titre clair à votre démo (ex : Clip Afropop 4K ou Beat Trap 120 BPM).');
      return;
    }

    setUploading(true);
    setCompressProgress(5);
    try {
      // 1. Découpe exacte 30s max + compression haute efficacité (Opus 96k / VP9 720p / WebP HD)
      const compressed = await compressProDemoAuto(selectedFile, trimStartSec, (pct) => {
        setCompressProgress(Math.min(82, Math.round(pct * 0.82)));
      });

      // 2. Upload du média compressé vers Supabase Storage / serveur DROP
      setCompressProgress(86);
      const formData = new FormData();
      formData.append('file', compressed.file);
      formData.append('mediaKind', compressed.mediaKind);

      const uploadRes = await fetch('/api/partner/me/demos/upload-media', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const uploadData = (await uploadRes.json().catch(() => ({}))) as {
        url?: string;
        mimeType?: string;
        sizeBytes?: number;
        message?: string;
      };
      if (!uploadRes.ok || !uploadData.url) {
        setErrorMsg(uploadData.message || 'Échec de l’envoi du fichier compressé.');
        return;
      }

      // 3. Enregistrement officiel de la démo sur le profil public consultable
      setCompressProgress(95);
      const createRes = await fetch('/api/partner/me/demos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          mediaKind: compressed.mediaKind,
          mediaUrl: uploadData.url,
          posterUrl: compressed.posterDataUrl ?? null,
          mimeType: uploadData.mimeType || compressed.file.type || 'audio/ogg',
          durationSeconds: compressed.durationSeconds,
          originalSizeBytes: compressed.originalSizeBytes,
          compressedSizeBytes: uploadData.sizeBytes ?? compressed.compressedSizeBytes,
          compressionCodec: compressed.compressionCodec,
          demoTag: demoTag.trim(),
          waveformPeaks: compressed.waveformPeaks,
        }),
      });
      const createData = (await createRes.json().catch(() => ({}))) as { message?: string };
      if (!createRes.ok) {
        setErrorMsg(createData.message || 'Impossible de publier cette démo.');
        return;
      }

      setCompressProgress(100);
      setSelectedFile(null);
      setProbe(null);
      setTitle('');
      setDemoTag('');
      setDescription('');
      onNotice(
        `Démo publiée (${formatBytesReadable(compressed.originalSizeBytes)} → ${formatBytesReadable(
          compressed.compressedSizeBytes
        )}, -${compressed.savedPercent} % en ${compressed.compressionCodec}) !`
      );
      await loadDemos();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la compression de la démo.');
    } finally {
      setUploading(false);
      setCompressProgress(0);
    }
  };

  const handleDeleteDemo = async (demoId: string) => {
    setDeletingId(demoId);
    try {
      const res = await fetch(`/api/partner/me/demos/${encodeURIComponent(demoId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        onNotice('Démo supprimée de votre catalogue.');
        await loadDemos();
      }
    } finally {
      setDeletingId(null);
    }
  };

  const maxTrimStart =
    probe && probe.durationSeconds > PRO_DEMO_MAX_DURATION_SECONDS
      ? Math.max(0, probe.durationSeconds - PRO_DEMO_MAX_DURATION_SECONDS)
      : 0;

  return (
    <section className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
            <UploadCloud className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <span>Mon Catalogue de Démos (30 secondes max)</span>
          </h3>
          <p className="text-xs text-[#94A3B8] max-w-2xl">
            {preset.demoUploadHint} Compression automatique intelligente (Audio Opus 96 kbps ~360 Ko, Vidéo 720p ~2,5 Mo, Visuel WebP HD) : chargement instantané sans perte visible ni audible.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/10 text-[11px] font-bold text-[#E2E8F0]">
            {isProActive && <DropProDBadge size={14} />}
            <span>
              {quota.usedCount} / {quota.maxAllowed} démos
            </span>
          </span>
          {!isProActive && quota.usedCount >= quota.maxAllowed && onOpenProPlan && (
            <button
              type="button"
              onClick={onOpenProPlan}
              className="px-3 py-1.5 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] text-[11px] font-extrabold text-white cursor-pointer"
            >
              Passer à 12 démos Pro
            </button>
          )}
        </div>
      </div>

      {/* Formulaire d'upload & découpe 30s */}
      <form
        onSubmit={handlePublishDemo}
        className="p-4 rounded-2xl bg-[#07090F] border border-white/[0.08] space-y-3.5"
      >
        {errorMsg && (
          <div role="alert" className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor={fileInputId} className="block text-xs font-bold text-[#CBD5E1]">
              Fichier démo (Audio, Vidéo ou Image)
            </label>
            <input
              id={fileInputId}
              type="file"
              accept="audio/*,video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp"
              onChange={(e) => void handleFilePicked(e)}
              className="w-full text-xs text-[#CBD5E1] file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-white/10 file:text-white hover:file:bg-white/20 cursor-pointer"
            />
            {selectedFile && probe && (
              <p className="text-[11px] text-emerald-300 font-semibold">
                {probe.mediaKind === 'AUDIO'
                  ? 'Audio'
                  : probe.mediaKind === 'VIDEO'
                    ? `Vidéo ${probe.width || ''}×${probe.height || ''}`
                    : 'Image'}{' '}
                • {formatBytesReadable(selectedFile.size)}
                {probe.durationSeconds > 0 ? ` • Durée source : ${probe.durationSeconds}s` : ''}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor={titleInputId} className="block text-xs font-bold text-[#CBD5E1]">
              Titre de la démo
            </label>
            <input
              id={titleInputId}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex : Extrait Clip Afro-Pop 4K, Beat Ntcham 118 BPM, Mix Avant/Après…"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#0D1018] border border-white/15 text-xs text-white"
            />
          </div>
        </div>

        {/* Sélecteur d'extrait 30s si le média source dépasse 30 secondes */}
        {probe && maxTrimStart > 0 && (
          <div className="p-3 rounded-xl bg-amber-400/10 border border-amber-400/30 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-amber-200 inline-flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5" />
                <span>Découpe automatique 30s : choisissez votre meilleur passage</span>
              </span>
              <span className="font-mono font-bold text-white tabular-nums">
                {trimStartSec}s → {Math.min(probe.durationSeconds, trimStartSec + PRO_DEMO_MAX_DURATION_SECONDS)}s
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={maxTrimStart}
              value={trimStartSec}
              onChange={(e) => setTrimStartSec(Number(e.target.value))}
              aria-label="Seconde de début de l'extrait 30 secondes"
              className="w-full accent-[#DE1B34]"
            />
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor={tagInputId} className="block text-xs font-bold text-[#CBD5E1]">
              Tag / Spécialité (optionnel)
            </label>
            <input
              id={tagInputId}
              type="text"
              value={demoTag}
              onChange={(e) => setDemoTag(e.target.value)}
              placeholder="Ex : Avant/Après, Clip 4K, Afropop, Ntcham, Shoot Studio…"
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#0D1018] border border-white/15 text-xs text-white"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor={descInputId} className="block text-xs font-bold text-[#CBD5E1]">
              Note rapide (matériel, style, rôle)
            </label>
            <input
              id={descInputId}
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex : Tourné à la Sony FX3 + étalonnage DaVinci, livré en 10 jours"
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#0D1018] border border-white/15 text-xs text-white"
            />
          </div>
        </div>

        {uploading && (
          <div className="space-y-1.5">
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#DE1B34] to-[#F4C97A] transition-all duration-300"
                style={{ width: `${Math.max(8, compressProgress)}%` }}
              />
            </div>
            <p className="text-[11px] text-amber-200 font-semibold">
              Découpe 30s &amp; compression intelligente haute qualité en cours… {compressProgress}%
            </p>
          </div>
        )}

        <button
          type="submit"
          disabled={uploading || !selectedFile}
          className="min-h-[44px] px-5 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition disabled:opacity-50"
        >
          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
          <span>Compresser (30s max) &amp; publier sur mon profil</span>
        </button>
      </form>

      {/* Liste des démos publiées */}
      {loading ? (
        <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#94A3B8]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Chargement de votre catalogue de démos…</span>
        </div>
      ) : demos.length === 0 ? (
        <p className="text-xs text-[#94A3B8]">
          Aucune démo publiée. Ajoutez au moins 1 extrait de 30 secondes pour donner immédiatement confiance aux artistes et professionnels qui consultent votre profil.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {demos.map((d) => (
            <div
              key={d.id}
              className="p-3.5 rounded-xl bg-[#07090F] border border-white/[0.08] flex items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {d.mediaKind === 'AUDIO' ? (
                    <Music2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  ) : d.mediaKind === 'VIDEO' ? (
                    <Film className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  )}
                  <span className="text-xs font-extrabold text-white truncate">{d.title}</span>
                  {d.durationSeconds > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-bold text-[#CBD5E1]">
                      {d.durationSeconds}s
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#94A3B8] flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                    <CheckCircle2 className="w-3 h-3" />
                    {formatBytesReadable(d.compressedSizeBytes)}
                    {d.savedPercent > 0 ? ` (-${d.savedPercent}%)` : ''}
                  </span>
                  <span>•</span>
                  <span>{d.playsCount} lecture{d.playsCount > 1 ? 's' : ''}</span>
                  {d.demoTag && (
                    <>
                      <span>•</span>
                      <span className="text-sky-300">{d.demoTag}</span>
                    </>
                  )}
                </p>
              </div>

              <button
                type="button"
                disabled={deletingId === d.id}
                onClick={() => void handleDeleteDemo(d.id)}
                aria-label={`Supprimer la démo ${d.title}`}
                className="min-w-[36px] min-h-[36px] rounded-xl bg-white/[0.05] hover:bg-rose-500/20 text-[#94A3B8] hover:text-rose-300 flex items-center justify-center cursor-pointer transition shrink-0"
              >
                {deletingId === d.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
