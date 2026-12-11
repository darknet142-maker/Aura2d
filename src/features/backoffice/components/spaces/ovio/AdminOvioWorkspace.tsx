import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clapperboard,
  Copyright,
  Eye,
  Flag,
  ImagePlus,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useAuthStore } from '../../../../auth/stores/useAuthStore';
import {
  classifyOvioVideoSource,
  createAdminOvioVideo,
  fetchAdminOvioClaims,
  fetchAdminOvioVideos,
  patchAdminOvioVideo,
  readLocalVideoDurationSeconds,
  resolveAdminOvioClaim,
  uploadOvioThumbnailFile,
  uploadOvioVideoFile,
  OVIO_CATEGORY_LIST,
  OVIO_CLAIM_REASON_LABELS,
  OVIO_COPYRIGHT_BADGES,
  OVIO_LICENSE_LABELS,
  OvioLogo,
  type OvioCopyrightClaim,
  type OvioLicenseType,
  type OvioVideoCategory,
  type OvioVideoItem,
} from '../../../../ovio';
import { AdminPanelSkeleton } from '../../../../../shared/ui/DropSkeleton';
import type { ReturnTypeUseDropPlatformController } from '../../../../listener/hooks/useDropPlatformController';

export interface AdminOvioWorkspaceProps {
  ctrl: ReturnTypeUseDropPlatformController;
}

export const AdminOvioWorkspace: React.FC<AdminOvioWorkspaceProps> = ({ ctrl }) => {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [subTab, setSubTab] = useState<'CATALOG' | 'PUBLISH' | 'CLAIMS'>('CATALOG');
  const [videos, setVideos] = useState<OvioVideoItem[]>([]);
  const [claims, setClaims] = useState<OvioCopyrightClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Mode source vidéo : UNIQUEMENT Lien YouTube OU Import direct de fichier vidéo
  const [sourceMode, setSourceMode] = useState<'YOUTUBE' | 'UPLOAD'>('YOUTUBE');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadedThumbUrl, setUploadedThumbUrl] = useState('');
  const [uploadingThumb, setUploadingThumb] = useState(false);

  // Métadonnées du clip
  const [title, setTitle] = useState('');
  const [artistName, setArtistName] = useState('');
  const [category, setCategory] = useState<OvioVideoCategory>('CLIPS_OFFICIELS');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [durationSeconds, setDurationSeconds] = useState('210');
  const [linkedTrackId, setLinkedTrackId] = useState('');
  const [description, setDescription] = useState('');
  const [isPremiumOnly, setIsPremiumOnly] = useState(false);

  // Droits d'auteur
  const [copyrightHolder, setCopyrightHolder] = useState('');
  const [directorName, setDirectorName] = useState('');
  const [labelName, setLabelName] = useState('');
  const [isrcCode, setIsrcCode] = useState('');
  const [licenseType, setLicenseType] = useState<OvioLicenseType>('EXCLUSIVE_DROP_OVIO');
  const [artistPct, setArtistPct] = useState('45');
  const [directorPct, setDirectorPct] = useState('20');
  const [labelPct, setLabelPct] = useState('23');
  const [bugadaPct, setBugadaPct] = useState('12');
  const [publishing, setPublishing] = useState(false);

  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});

  const youtubePreview =
    sourceMode === 'YOUTUBE' && youtubeUrl.trim()
      ? classifyOvioVideoSource(youtubeUrl)
      : null;

  const loadAll = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [vids, clms] = await Promise.all([
        fetchAdminOvioVideos(accessToken),
        fetchAdminOvioClaims(accessToken),
      ]);
      setVideos(vids);
      setClaims(clms);
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleDirectVideoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !accessToken) return;
    setUploadingVideo(true);
    setStatusMessage(null);
    try {
      const detectedSec = await readLocalVideoDurationSeconds(file);
      if (detectedSec > 0) {
        setDurationSeconds(String(detectedSec));
      }
      const res = await uploadOvioVideoFile(file, accessToken);
      if (res.ok) {
        setUploadedVideoUrl(res.url);
        setUploadedFileName(file.name);
        setStatusMessage({
          ok: true,
          text: `Vidéo « ${file.name} » importée et prête à être publiée sur OVIO.`,
        });
      } else {
        setStatusMessage({ ok: false, text: res.error });
      }
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleThumbnailFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !accessToken) return;
    setUploadingThumb(true);
    setStatusMessage(null);
    try {
      const res = await uploadOvioThumbnailFile(file, accessToken);
      if (res.ok) {
        setUploadedThumbUrl(res.url);
      } else {
        setStatusMessage({ ok: false, text: res.error });
      }
    } finally {
      setUploadingThumb(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setStatusMessage(null);

    let resolvedVideoUrl = '';
    let resolvedThumbUrl = uploadedThumbUrl;
    let resolvedAspect = aspectRatio;

    if (sourceMode === 'YOUTUBE') {
      const parsed = classifyOvioVideoSource(youtubeUrl);
      if (parsed.kind !== 'YOUTUBE') {
        setStatusMessage({
          ok: false,
          text: 'Veuillez coller un lien YouTube valide (youtube.com/watch?v=..., youtu.be/... ou youtube.com/shorts/...).',
        });
        return;
      }
      resolvedVideoUrl = parsed.canonicalUrl;
      if (!resolvedThumbUrl) resolvedThumbUrl = parsed.thumbnailUrl;
      if (parsed.isShort) resolvedAspect = '9:16';
    } else {
      if (!uploadedVideoUrl) {
        setStatusMessage({
          ok: false,
          text: 'Veuillez d’abord importer un fichier vidéo (MP4, WebM ou MOV) depuis votre appareil.',
        });
        return;
      }
      resolvedVideoUrl = uploadedVideoUrl;
    }

    setPublishing(true);
    try {
      const res = await createAdminOvioVideo(accessToken, {
        title: title.trim(),
        artistName: artistName.trim(),
        category,
        aspectRatio: resolvedAspect,
        videoUrl: resolvedVideoUrl,
        thumbnailUrl: resolvedThumbUrl,
        durationSeconds: Math.max(0, parseInt(durationSeconds, 10) || 0),
        linkedTrackId: linkedTrackId || null,
        description: description.trim(),
        isPremiumOnly,
        copyrightHolder: copyrightHolder.trim() || artistName.trim(),
        directorName: directorName.trim(),
        labelName: labelName.trim(),
        isrcCode: isrcCode.trim(),
        licenseType,
        rightsSplits: {
          artistPct: Number(artistPct) || 45,
          directorPct: Number(directorPct) || 20,
          labelPct: Number(labelPct) || 23,
          bugadaPct: Number(bugadaPct) || 12,
        },
      });
      if (res.ok && res.video) {
        setVideos((prev) => [res.video!, ...prev]);
        setTitle('');
        setArtistName('');
        setYoutubeUrl('');
        setUploadedVideoUrl('');
        setUploadedFileName('');
        setUploadedThumbUrl('');
        setDescription('');
        setCopyrightHolder('');
        setDirectorName('');
        setLabelName('');
        setIsrcCode('');
        setLinkedTrackId('');
        setSubTab('CATALOG');
        setStatusMessage({
          ok: true,
          text: `Clip « ${res.video.title} » publié sur OVIO (${res.video.contentId}) avec compteurs réels à 0.`,
        });
      } else {
        setStatusMessage({ ok: false, text: res.error || 'Publication impossible.' });
      }
    } finally {
      setPublishing(false);
    }
  };

  const handleTogglePatch = async (
    vid: OvioVideoItem,
    patch: Parameters<typeof patchAdminOvioVideo>[2]
  ) => {
    if (!accessToken) return;
    const updated = await patchAdminOvioVideo(accessToken, vid.id, patch);
    if (updated) {
      setVideos((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    }
  };

  const handleResolveClaim = async (
    claimId: string,
    decision: 'UPHELD_TAKEDOWN' | 'UPHELD_DEMONETIZED' | 'REJECTED'
  ) => {
    if (!accessToken) return;
    const note =
      (resolutionNotes[claimId] || '').trim() ||
      (decision === 'REJECTED'
        ? 'Droits vérifiés conformes au dossier artiste/label.'
        : 'Mesure de protection des droits d’auteur appliquée.');
    const resolved = await resolveAdminOvioClaim({
      accessToken,
      claimId,
      decision,
      adminResolutionNote: note,
    });
    if (resolved) {
      setClaims((prev) => prev.map((c) => (c.id === resolved.id ? resolved : c)));
      void loadAll();
      setStatusMessage({
        ok: true,
        text: `Réclamation ${claimId} traitée (${decision}).`,
      });
    }
  };

  if (loading) {
    return <AdminPanelSkeleton />;
  }

  const openClaimsCount = claims.filter((c) => c.status === 'OPEN' || c.status === 'UNDER_REVIEW').length;
  const totalRealViews = videos.reduce((acc, v) => acc + v.realViews, 0);

  return (
    <div className="space-y-4 font-mono text-xs w-full">
      {/* En-tête OVIO Studio */}
      <div className="p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <OvioLogo showTagline />
          <p className="text-[11px] text-[#A3A9BA]">
            Publication de clips via lien YouTube officiel ou import direct de fichier vidéo, gestion des droits d’auteur et modération DMCA.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white font-bold flex items-center gap-1.5 cursor-pointer transition"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Synchroniser</span>
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-[#0D1017] border border-white/[0.08]">
          <span className="text-[10px] uppercase text-[#A3A9BA] flex items-center gap-1.5">
            <Clapperboard className="w-3.5 h-3.5 text-[#DE1B34]" />
            Vidéos OVIO
          </span>
          <strong className="text-2xl font-black text-white block mt-1 tabular-nums">
            {videos.length}
          </strong>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#0D1017] border border-white/[0.08]">
          <span className="text-[10px] uppercase text-[#A3A9BA] flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-amber-400" />
            Vues réelles cumulées
          </span>
          <strong className="text-2xl font-black text-white block mt-1 tabular-nums">
            {totalRealViews.toLocaleString('fr-FR')}
          </strong>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#0D1017] border border-white/[0.08]">
          <span className="text-[10px] uppercase text-[#A3A9BA] flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-amber-300" />
            Clips Exclusifs Premium
          </span>
          <strong className="text-2xl font-black text-amber-300 block mt-1 tabular-nums">
            {videos.filter((v) => v.isPremiumOnly).length}
          </strong>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#0D1017] border border-rose-500/25">
          <span className="text-[10px] uppercase text-rose-300 flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5" />
            Litiges Copyright ouverts
          </span>
          <strong className="text-2xl font-black text-rose-300 block mt-1 tabular-nums">
            {openClaimsCount}
          </strong>
        </div>
      </div>

      {/* Sous-onglets */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#07090E] border border-white/[0.08] w-fit">
        <button
          type="button"
          onClick={() => setSubTab('CATALOG')}
          className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition ${
            subTab === 'CATALOG' ? 'bg-white/10 text-white' : 'text-[#A3A9BA] hover:text-white'
          }`}
        >
          Catalogue OVIO ({videos.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('PUBLISH')}
          className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition ${
            subTab === 'PUBLISH' ? 'bg-[#DE1B34] text-white' : 'text-[#A3A9BA] hover:text-white'
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Publier un Clip / Vidéo</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('CLAIMS')}
          className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition ${
            subTab === 'CLAIMS' ? 'bg-white/10 text-white' : 'text-[#A3A9BA] hover:text-white'
          }`}
        >
          <Flag className="w-3.5 h-3.5 text-rose-400" />
          <span>Réclamations Copyright ({openClaimsCount})</span>
        </button>
      </div>

      {statusMessage && (
        <div
          role="status"
          className={`p-3 rounded-xl border text-xs font-bold ${
            statusMessage.ok
              ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-200'
              : 'bg-rose-500/10 border-rose-400/35 text-rose-200'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* ONGLET 1 : CATALOGUE */}
      {subTab === 'CATALOG' && (
        <div className="space-y-2.5">
          {videos.length === 0 ? (
            <div className="p-6 rounded-2xl bg-[#0D1017] border border-white/[0.08] text-center space-y-2">
              <p className="text-white font-bold">Aucune vidéo OVIO publiée pour le moment.</p>
              <p className="text-[#A3A9BA]">
                Publiez votre premier clip depuis un lien YouTube ou en important directement votre fichier vidéo.
              </p>
            </div>
          ) : (
            videos.map((v) => {
              const cBadge = OVIO_COPYRIGHT_BADGES[v.copyrightStatus];
              const src = classifyOvioVideoSource(v.videoUrl);
              return (
                <div
                  key={v.id}
                  className="p-3.5 rounded-2xl bg-[#0D1017] border border-white/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="text-sm text-white">{v.title}</strong>
                      <span className="text-amber-300 font-bold">{v.artistName}</span>
                      <span className="px-2 py-0.5 rounded-full bg-white/[0.07] text-[#CBD5E1] text-[10px]">
                        {src.kind === 'YOUTUBE' ? 'YouTube' : 'Vidéo importée'}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${cBadge.cls}`}>
                        {cBadge.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#A3A9BA]">
                      CID: {v.contentId} • Ayant droit: {v.copyrightHolder} • {v.realViews} vues • {v.realLikes} likes
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void handleTogglePatch(v, {
                          status: v.status === 'PUBLISHED' ? 'SUSPENDED' : 'PUBLISHED',
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white font-bold cursor-pointer transition"
                    >
                      {v.status === 'PUBLISHED' ? 'Suspendre' : 'Publier'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleTogglePatch(v, { isPremiumOnly: !v.isPremiumOnly })
                      }
                      className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer transition ${
                        v.isPremiumOnly
                          ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                          : 'bg-white/[0.06] text-[#CBD5E1]'
                      }`}
                    >
                      {v.isPremiumOnly ? 'Exclusif Premium' : 'Accès Public'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleTogglePatch(v, {
                          copyrightStatus:
                            v.copyrightStatus === 'VERIFIED' ? 'DEMONETIZED' : 'VERIFIED',
                          monetizationEnabled: v.copyrightStatus !== 'VERIFIED',
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-200 font-bold cursor-pointer transition"
                    >
                      {v.copyrightStatus === 'VERIFIED' ? 'Démonétiser' : 'Certifier Droits'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ONGLET 2 : PUBLICATION (UNIQUEMENT YOUTUBE OU UPLOAD DIRECT DE FICHIER) */}
      {subTab === 'PUBLISH' && (
        <form
          onSubmit={(e) => void handlePublish(e)}
          className="p-4 sm:p-5 rounded-2xl bg-[#0D1017] border border-white/[0.08] space-y-4"
        >
          <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
            <Clapperboard className="w-4 h-4 text-[#DE1B34]" />
            <span>Publier un clip sur OVIO</span>
          </h3>

          {/* Sélecteur strict de source : YouTube OU Fichier Vidéo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setSourceMode('YOUTUBE')}
              className={`p-3 rounded-xl border text-left flex items-center gap-2.5 cursor-pointer transition ${
                sourceMode === 'YOUTUBE'
                  ? 'bg-[#DE1B34]/15 border-[#DE1B34] text-white'
                  : 'bg-[#07090E] border-white/10 text-[#A3A9BA] hover:text-white'
              }`}
            >
              <Link2 className="w-4 h-4 text-[#DE1B34] shrink-0" />
              <div>
                <strong className="block text-xs">Lien YouTube officiel</strong>
                <span className="text-[10.5px] opacity-80">Clip, Session Live ou YouTube Short</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSourceMode('UPLOAD')}
              className={`p-3 rounded-xl border text-left flex items-center gap-2.5 cursor-pointer transition ${
                sourceMode === 'UPLOAD'
                  ? 'bg-amber-400/15 border-amber-400 text-white'
                  : 'bg-[#07090E] border-white/10 text-[#A3A9BA] hover:text-white'
              }`}
            >
              <Upload className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <strong className="block text-xs">Importer une vidéo (MP4 / WebM / MOV)</strong>
                <span className="text-[10.5px] opacity-80">Téléversement direct depuis votre appareil</span>
              </div>
            </button>
          </div>

          {/* Zone Source selon mode choisi */}
          {sourceMode === 'YOUTUBE' ? (
            <div className="p-3.5 rounded-xl bg-[#07090E] border border-white/[0.08] space-y-3">
              <label className="space-y-1 block">
                <span className="text-[10.5px] text-[#A3A9BA] block">
                  Collez le lien YouTube *
                </span>
                <input
                  type="url"
                  required
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... ou https://youtu.be/..."
                  className="w-full px-3 py-2.5 rounded-xl bg-[#0D1017] border border-white/10 text-white"
                />
              </label>

              {youtubePreview && youtubePreview.kind === 'YOUTUBE' && (
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-400/30">
                  <img
                    src={youtubePreview.thumbnailUrl}
                    alt="Aperçu miniature YouTube"
                    className="w-24 aspect-video rounded-lg object-cover shrink-0 bg-black"
                  />
                  <div className="min-w-0">
                    <span className="text-emerald-300 font-bold block">
                      Vidéo YouTube reconnue ({youtubePreview.isShort ? 'Format Short 9:16' : 'Format Cinéma 16:9'})
                    </span>
                    <span className="text-[10.5px] text-[#CBD5E1] block">
                      ID : {youtubePreview.youtubeId} · Miniature HD récupérée automatiquement
                    </span>
                  </div>
                </div>
              )}

              {youtubePreview && youtubePreview.kind === 'INVALID' && (
                <p className="text-xs text-rose-300 font-bold">{youtubePreview.reason}</p>
              )}
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-[#07090E] border border-white/[0.08] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="p-3 rounded-xl border border-dashed border-amber-400/40 hover:border-amber-400 bg-[#0D1017] flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition">
                  <Upload className="w-5 h-5 text-amber-400" />
                  <span className="text-xs font-bold text-white">
                    {uploadingVideo
                      ? 'Import vidéo en cours...'
                      : uploadedFileName || 'Choisir un fichier vidéo (MP4 / WebM / MOV)'}
                  </span>
                  <span className="text-[10px] text-[#A3A9BA]">
                    {uploadedVideoUrl ? 'Fichier prêt sur DROP' : 'Durée détectée automatiquement'}
                  </span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    onChange={(e) => void handleDirectVideoFileChange(e)}
                    disabled={uploadingVideo}
                    className="sr-only"
                  />
                </label>

                <label className="p-3 rounded-xl border border-dashed border-white/20 hover:border-white/40 bg-[#0D1017] flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition">
                  <ImagePlus className="w-5 h-5 text-[#CBD5E1]" />
                  <span className="text-xs font-bold text-white">
                    {uploadingThumb
                      ? 'Compression WebP...'
                      : uploadedThumbUrl
                        ? 'Miniature WebP prête'
                        : 'Importer une miniature (optionnel)'}
                  </span>
                  <span className="text-[10px] text-[#A3A9BA]">
                    Convertie automatiquement en WebP léger (&lt; 75 Ko)
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleThumbnailFileChange(e)}
                    disabled={uploadingThumb}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[10.5px] text-[#A3A9BA] block">Titre du clip *</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex. Kaba — Clip Officiel"
                className="w-full px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] text-[#A3A9BA] block">Artiste principal *</span>
              <input
                type="text"
                required
                value={artistName}
                onChange={(e) => setArtistName(e.target.value)}
                placeholder="Ex. Eboloko"
                className="w-full px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] text-[#A3A9BA] block">Catégorie OVIO</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as OvioVideoCategory)}
                className="w-full px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-white"
              >
                {OVIO_CATEGORY_LIST.filter((c) => c.id !== 'ALL').map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] text-[#A3A9BA] block">Format d’image</span>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as '16:9' | '9:16')}
                className="w-full px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-white"
              >
                <option value="16:9">16:9 Cinéma / Paysage</option>
                <option value="9:16">9:16 Vertical / Short</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] text-[#A3A9BA] block">Durée (secondes)</span>
              <input
                type="number"
                min={0}
                value={durationSeconds}
                onChange={(e) => setDurationSeconds(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] text-[#A3A9BA] block">
                Associer à une chanson DROP (optionnel)
              </span>
              <select
                value={linkedTrackId}
                onChange={(e) => setLinkedTrackId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-white"
              >
                <option value="">Aucune liaison audio</option>
                {ctrl.allTracksFlat.map((track) => (
                  <option key={track.id} value={track.id}>
                    {track.title} — {track.artist}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="space-y-1 block">
            <span className="text-[10.5px] text-[#A3A9BA] block">Description éditoriale</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Crédits, histoire du tournage, lieu..."
              className="w-full px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-white"
            />
          </label>

          {/* Bloc Droits d'Auteur */}
          <div className="p-3.5 rounded-2xl bg-[#07090E] border border-amber-400/25 space-y-3">
            <h4 className="font-extrabold text-amber-300 flex items-center gap-1.5">
              <Copyright className="w-4 h-4" />
              <span>Propriété Intellectuelle &amp; Répartition Ayants Droit</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[10.5px] text-[#A3A9BA] block">Titulaire des droits *</span>
                <input
                  type="text"
                  required
                  value={copyrightHolder}
                  onChange={(e) => setCopyrightHolder(e.target.value)}
                  placeholder="Ex. Mmedia Universe / Nom du Label"
                  className="w-full px-3 py-2 rounded-xl bg-[#0D1017] border border-white/10 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10.5px] text-[#A3A9BA] block">Licence d’exploitation</span>
                <select
                  value={licenseType}
                  onChange={(e) => setLicenseType(e.target.value as OvioLicenseType)}
                  className="w-full px-3 py-2 rounded-xl bg-[#0D1017] border border-white/10 text-white"
                >
                  {(Object.entries(OVIO_LICENSE_LABELS) as Array<[OvioLicenseType, string]>).map(
                    ([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    )
                  )}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[10.5px] text-[#A3A9BA] block">Réalisateur</span>
                <input
                  type="text"
                  value={directorName}
                  onChange={(e) => setDirectorName(e.target.value)}
                  placeholder="Nom du réalisateur"
                  className="w-full px-3 py-2 rounded-xl bg-[#0D1017] border border-white/10 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10.5px] text-[#A3A9BA] block">Label / Code ISRC</span>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={labelName}
                    onChange={(e) => setLabelName(e.target.value)}
                    placeholder="Label"
                    className="w-full px-3 py-2 rounded-xl bg-[#0D1017] border border-white/10 text-white"
                  />
                  <input
                    type="text"
                    value={isrcCode}
                    onChange={(e) => setIsrcCode(e.target.value)}
                    placeholder="GA-XXX-26-00001"
                    className="w-full px-3 py-2 rounded-xl bg-[#0D1017] border border-white/10 text-white"
                  />
                </div>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] text-[#A3A9BA] block">Artiste %</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={artistPct}
                  onChange={(e) => setArtistPct(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#0D1017] border border-white/10 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-[#A3A9BA] block">Réalisateur %</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={directorPct}
                  onChange={(e) => setDirectorPct(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#0D1017] border border-white/10 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-[#A3A9BA] block">Label %</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={labelPct}
                  onChange={(e) => setLabelPct(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#0D1017] border border-white/10 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-[#A3A9BA] block">BUGADA %</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={bugadaPct}
                  onChange={(e) => setBugadaPct(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#0D1017] border border-white/10 text-white"
                />
              </label>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-white cursor-pointer">
            <input
              type="checkbox"
              checked={isPremiumOnly}
              onChange={(e) => setIsPremiumOnly(e.target.checked)}
              className="rounded border-white/20"
            />
            <span>Réserver ce clip en Avant-Première / Exclusif DROP Premium</span>
          </label>

          <button
            type="submit"
            disabled={publishing || uploadingVideo}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#DE1B34] hover:bg-[#c0172c] text-white font-extrabold cursor-pointer transition disabled:opacity-50"
          >
            {publishing ? 'Publication en cours...' : 'Publier sur OVIO'}
          </button>
        </form>
      )}

      {/* ONGLET 3 : MODÉRATION COPYRIGHT */}
      {subTab === 'CLAIMS' && (
        <div className="space-y-3">
          {claims.length === 0 ? (
            <div className="p-6 rounded-2xl bg-[#0D1017] border border-white/[0.08] text-center space-y-1.5">
              <ShieldCheck className="w-7 h-7 text-emerald-400 mx-auto" />
              <p className="text-white font-bold">Aucune réclamation droits d’auteur en attente.</p>
              <p className="text-[#A3A9BA]">
                Toute réclamation DMCA ou BUGADA déposée sur une vidéo OVIO apparaît ici instantanément.
              </p>
            </div>
          ) : (
            claims.map((cl) => (
              <div
                key={cl.id}
                className="p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong className="text-white text-sm">
                      {OVIO_CLAIM_REASON_LABELS[cl.reason]}
                    </strong>
                    <p className="text-[11px] text-[#A3A9BA]">
                      Vidéo : {cl.videoId} • Déclarant : {cl.claimantName} ({cl.claimantRole}) • Contact :{' '}
                      {cl.claimantContact}
                      {cl.timestampRef ? ` • Passage : ${cl.timestampRef}` : ''}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-amber-300 font-bold text-[10px]">
                    {cl.status}
                  </span>
                </div>

                <p className="text-xs text-[#CBD5E1] bg-[#07090E] p-3 rounded-xl border border-white/[0.06]">
                  {cl.evidenceDetails}
                </p>

                {cl.status === 'OPEN' || cl.status === 'UNDER_REVIEW' ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={resolutionNotes[cl.id] || ''}
                      onChange={(e) =>
                        setResolutionNotes((prev) => ({ ...prev, [cl.id]: e.target.value }))
                      }
                      placeholder="Note de décision Admin (enregistrée dans le registre d'audit)..."
                      className="w-full px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-white"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleResolveClaim(cl.id, 'UPHELD_TAKEDOWN')}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer transition"
                      >
                        Retirer la vidéo (Takedown)
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResolveClaim(cl.id, 'UPHELD_DEMONETIZED')}
                        className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 font-bold cursor-pointer transition"
                      >
                        Démonétiser la vidéo
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResolveClaim(cl.id, 'REJECTED')}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 font-bold flex items-center gap-1 cursor-pointer transition"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Rejeter &amp; Rétablir</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-emerald-300">
                    Résolu par {cl.resolvedBy || 'Admin'} : {cl.adminResolutionNote}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
