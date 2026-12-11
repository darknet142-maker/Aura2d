import React, { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  ChevronLeft,
  Copyright,
  Eye,
  Flag,
  Heart,
  Lock,
  MessageSquare,
  Music2,
  PictureInPicture2,
  Play,
  Send,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatCompactPlays } from '../../../components/player/playerEngineHelpers';
import { useAuthStore } from '../../auth/stores/useAuthStore';
import type { PremiumFeatureId } from '../../../shared/config/premiumEntitlements';
import { OvioLogo } from './OvioLogo';
import { classifyOvioVideoSource } from '../utils/videoSource';
import {
  fetchOvioComments,
  postOvioComment,
  recordOvioShare,
  recordOvioView,
  submitOvioCopyrightClaimClient,
  toggleOvioLike,
} from '../services/ovioClient.service';
import {
  OVIO_CLAIM_REASON_LABELS,
  OVIO_COPYRIGHT_BADGES,
  OVIO_LICENSE_LABELS,
  formatOvioDuration,
  type OvioClaimReason,
  type OvioCopyrightClaim,
  type OvioVideoComment,
  type OvioVideoItem,
  type OvioVideoQuality,
} from '../types';

export interface OvioWatchModalProps {
  video: OvioVideoItem;
  upNextVideos: OvioVideoItem[];
  isPremium: boolean;
  onClose: () => void;
  onSelectVideo: (video: OvioVideoItem) => void;
  onVideoUpdated: (updated: OvioVideoItem) => void;
  onPauseDropAudio?: () => void;
  onPlayLinkedDropTrack?: (trackId: string) => void;
  onRequestPremium: (featureId: PremiumFeatureId) => boolean;
  onToast?: (msg: string, dotColor?: string) => void;
}

const QUALITY_OPTIONS: Array<{
  id: OvioVideoQuality;
  label: string;
  premiumOnly: boolean;
}> = [
  { id: 'AUTO', label: 'Auto', premiumOnly: false },
  { id: '480P', label: '480p', premiumOnly: false },
  { id: '720P', label: '720p HD', premiumOnly: false },
  { id: '1080P', label: '1080p Full HD', premiumOnly: true },
  { id: '4K_HDR', label: '4K HDR', premiumOnly: true },
];

export const OvioWatchModal: React.FC<OvioWatchModalProps> = ({
  video,
  upNextVideos,
  isPremium,
  onClose,
  onSelectVideo,
  onVideoUpdated,
  onPauseDropAudio,
  onPlayLinkedDropTrack,
  onRequestPremium,
  onToast,
}) => {
  const accessToken = useAuthStore((s) => s.accessToken);
  const authUser = useAuthStore((s) => s.user);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [quality, setQuality] = useState<OvioVideoQuality>(isPremium ? '1080P' : '720P');
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [liked, setLiked] = useState(false);
  const [comments, setComments] = useState<OvioVideoComment[]>([]);
  const [commentInput, setCommentInput] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [showCopyrightPanel, setShowCopyrightPanel] = useState(false);
  const [showClaimForm, setShowClaimForm] = useState(false);

  // Formulaire de réclamation droits d'auteur (DMCA / BUGADA)
  const [claimantName, setClaimantName] = useState(authUser?.displayName || '');
  const [claimantContact, setClaimantContact] = useState(authUser?.email || '');
  const [claimantRole, setClaimantRole] =
    useState<OvioCopyrightClaim['claimantRole']>('RIGHTS_HOLDER');
  const [claimReason, setClaimReason] = useState<OvioClaimReason>('UNLICENSED_AUDIO');
  const [timestampRef, setTimestampRef] = useState('');
  const [evidenceDetails, setEvidenceDetails] = useState('');
  const [claimSubmitting, setClaimSubmitting] = useState(false);
  const [claimFeedback, setClaimFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const watchedSecondsRef = useRef(0);
  const viewReportedRef = useRef(false);
  const classifiedSource = classifyOvioVideoSource(video.videoUrl);
  const isYouTubeSource = classifiedSource.kind === 'YOUTUBE';

  useEffect(() => {
    watchedSecondsRef.current = 0;
    viewReportedRef.current = false;
    setLiked(false);
    setShowClaimForm(false);
    setClaimFeedback(null);
    if (isYouTubeSource) {
      onPauseDropAudio?.();
    }
    let cancelled = false;
    void fetchOvioComments(video.id).then((list) => {
      if (!cancelled) setComments(list);
    });
    return () => {
      cancelled = true;
    };
  }, [video.id, isYouTubeSource, onPauseDropAudio]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const resolvedVideoSrc =
    quality === '4K_HDR' && isPremium && video.videoUrl4k
      ? video.videoUrl4k
      : (quality === '1080P' || quality === '720P') && video.videoUrlHd
        ? video.videoUrlHd
        : video.videoUrl;

  const handleQualityPick = (opt: (typeof QUALITY_OPTIONS)[number]) => {
    if (opt.premiumOnly && !onRequestPremium('OVIO_4K_HDR')) {
      return;
    }
    setQuality(opt.id);
    onToast?.(`OVIO — Qualité réglée sur ${opt.label}`, 'bg-amber-400');
  };

  const handleSpeedCycle = () => {
    const speeds = [0.75, 1, 1.25, 1.5];
    const next = speeds[(speeds.indexOf(playbackRate) + 1) % speeds.length];
    setPlaybackRate(next);
    if (videoRef.current) {
      videoRef.current.playbackRate = next;
    }
  };

  const handleTogglePiP = async () => {
    if (!onRequestPremium('OVIO_PIP_BACKGROUND')) return;
    const el = videoRef.current;
    if (!el || typeof document === 'undefined' || !('pictureInPictureEnabled' in document)) {
      onToast?.('Mode Image dans l’image non supporté par ce navigateur.', 'bg-zinc-400');
      return;
    }
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await el.requestPictureInPicture();
      }
    } catch {
      onToast?.('Impossible d’activer Image dans l’image pour le moment.', 'bg-zinc-400');
    }
  };

  // Comptabilisation stricte des vues réelles (après >= 15s ou 40% de lecture réelle) + crédit Points DROP
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (!isYouTubeSource) {
        const el = videoRef.current;
        if (!el || el.paused || el.ended) return;
      }
      watchedSecondsRef.current += 1;
      const threshold = isYouTubeSource
        ? 30
        : video.durationSeconds > 0
          ? Math.min(30, Math.max(10, Math.floor(video.durationSeconds * 0.4)))
          : 15;
      if (!viewReportedRef.current && watchedSecondsRef.current >= threshold) {
        viewReportedRef.current = true;
        void recordOvioView({
          videoId: video.id,
          watchedSeconds: watchedSecondsRef.current,
          accessToken,
        }).then((res) => {
          if (res.counted && typeof res.realViews === 'number') {
            onVideoUpdated({ ...video, realViews: res.realViews });
            onToast?.('Vue OVIO validée · Points DROP crédités', 'bg-emerald-400');
          }
        });
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [video, accessToken, isYouTubeSource, onVideoUpdated, onToast]);

  const handleLikeClick = async () => {
    if (!accessToken) {
      onToast?.('Connectez-vous pour aimer ce clip OVIO.', 'bg-amber-400');
      return;
    }
    const res = await toggleOvioLike({ videoId: video.id, accessToken });
    if (res) {
      setLiked(res.liked);
      onVideoUpdated({ ...video, realLikes: res.realLikes });
    }
  };

  const handleShareClick = async () => {
    const shareUrl = `${window.location.origin}/?ovio=${encodeURIComponent(video.id)}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${video.title} — ${video.artistName} sur OVIO`,
          url: shareUrl,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      }
    } catch {
      // L'utilisateur a annulé le partage natif
    }
    const nextShares = await recordOvioShare(video.id);
    if (typeof nextShares === 'number') {
      onVideoUpdated({ ...video, realShares: nextShares });
    }
    onToast?.('Lien du clip OVIO copié et partage comptabilisé.', 'bg-emerald-400');
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !commentInput.trim()) return;
    setSubmittingComment(true);
    try {
      const created = await postOvioComment({
        videoId: video.id,
        body: commentInput.trim(),
        accessToken,
      });
      if (created) {
        setComments((prev) => [created, ...prev]);
        setCommentInput('');
      }
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleSubmitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (evidenceDetails.trim().length < 10) {
      setClaimFeedback({
        ok: false,
        text: 'Veuillez détailler la preuve ou la référence de vos droits (10 caractères min.).',
      });
      return;
    }
    setClaimSubmitting(true);
    setClaimFeedback(null);
    try {
      const res = await submitOvioCopyrightClaimClient({
        videoId: video.id,
        claimantName: claimantName.trim() || 'Ayant droit',
        claimantContact: claimantContact.trim() || 'Non précisé',
        claimantRole,
        reason: claimReason,
        timestampRef: timestampRef.trim() || undefined,
        evidenceDetails: evidenceDetails.trim(),
        accessToken,
      });
      if (res.ok) {
        setClaimFeedback({
          ok: true,
          text: `Réclamation enregistrée (${res.claim?.id || 'en attente'}). Le clip passe en revue Copyright par l'équipe DROP / OVIO.`,
        });
        setEvidenceDetails('');
        setTimestampRef('');
        onVideoUpdated({ ...video, copyrightStatus: 'DISPUTED' });
      } else {
        setClaimFeedback({ ok: false, text: res.error || 'Échec de soumission.' });
      }
    } finally {
      setClaimSubmitting(false);
    }
  };

  const copyrightBadge = OVIO_COPYRIGHT_BADGES[video.copyrightStatus];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Lecture OVIO : ${video.title}`}
      className="fixed inset-0 z-[150] bg-[#06070B]/98 backdrop-blur-xl flex flex-col overflow-hidden text-[#F5F2EB]"
    >
      {/* Barre supérieure Cinéma OVIO */}
      <header className="shrink-0 px-4 sm:px-6 py-3 border-b border-white/[0.08] flex items-center justify-between gap-3 bg-[#080A0F]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Retour au catalogue OVIO"
            className="min-w-[40px] min-h-[40px] rounded-full bg-white/[0.07] hover:bg-white/[0.14] flex items-center justify-center text-white cursor-pointer transition shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <OvioLogo />
          <span className="hidden md:inline text-xs font-mono text-[#9AA2B5] truncate border-l border-white/10 pl-3">
            {video.contentId}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le lecteur OVIO"
          className="min-w-[40px] min-h-[40px] rounded-full bg-white/[0.07] hover:bg-white/[0.14] flex items-center justify-center text-[#CBD5E1] hover:text-white cursor-pointer transition"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      {/* Corps défilant : Lecteur + Infos + Colonne À suivre */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-[1320px] mx-auto grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6">
          {/* Colonne Principale */}
          <div className="space-y-4 min-w-0">
            {/* Scène Vidéo : YouTube Officiel OU Fichier Vidéo Importé Directement */}
            <div
              className={`relative w-full rounded-2xl overflow-hidden bg-black border border-white/[0.1] shadow-[0_24px_70px_rgba(0,0,0,0.85)] ${
                video.aspectRatio === '9:16'
                  ? 'max-w-[360px] mx-auto aspect-[9/16]'
                  : 'aspect-video'
              }`}
            >
              {classifiedSource.kind === 'YOUTUBE' ? (
                <iframe
                  src={classifiedSource.embedUrl}
                  title={`${video.title} — ${video.artistName}`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                  className="w-full h-full border-0 bg-black"
                />
              ) : (
                <video
                  ref={videoRef}
                  key={resolvedVideoSrc}
                  src={resolvedVideoSrc}
                  poster={video.thumbnailUrl || undefined}
                  controls
                  playsInline
                  controlsList="nodownload"
                  onPlay={() => onPauseDropAudio?.()}
                  className="w-full h-full object-contain bg-black"
                >
                  <track kind="captions" srcLang="fr" label="Sous-titres français" />
                </video>
              )}
            </div>

            {/* Barre Qualité / Vitesse / PiP (uniquement pour les vidéos hébergées directement) */}
            {!isYouTubeSource && (
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl bg-[#0D1017] border border-white/[0.08]">
                <div className="flex items-center gap-1 flex-wrap" role="group" aria-label="Qualité vidéo OVIO">
                  {QUALITY_OPTIONS.map((opt) => {
                    const locked = opt.premiumOnly && !isPremium;
                    const active = quality === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleQualityPick(opt)}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer transition ${
                          active
                            ? 'bg-[#DE1B34] text-white'
                            : locked
                              ? 'bg-white/[0.04] text-[#9AA2B5] border border-amber-400/25 hover:border-amber-400/50'
                              : 'bg-white/[0.05] text-[#CBD5E1] hover:bg-white/[0.1]'
                        }`}
                      >
                        {locked && <Lock className="w-3 h-3 text-amber-400" aria-hidden="true" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSpeedCycle}
                    className="px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-mono font-bold text-[#F5F2EB] cursor-pointer transition"
                    title="Changer la vitesse de lecture"
                  >
                    {playbackRate}x
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleTogglePiP()}
                    className="px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-bold text-[#F5F2EB] flex items-center gap-1 cursor-pointer transition"
                    title="Image dans l'image (Premium)"
                  >
                    {!isPremium && <Lock className="w-3 h-3 text-amber-400" aria-hidden="true" />}
                    <PictureInPicture2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">PiP</span>
                  </button>
                </div>
              </div>
            )}

            {/* Métadonnées & Compteurs 100 % Réels */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="text-lg sm:text-xl font-black text-white leading-tight">
                    {video.title}
                  </h1>
                  <p className="text-sm text-amber-300 font-semibold mt-0.5">
                    {video.artistName}
                    {video.featuringArtists.length > 0
                      ? ` feat. ${video.featuringArtists.join(', ')}`
                      : ''}
                  </p>
                </div>

                <span
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-mono font-bold inline-flex items-center gap-1.5 shrink-0 ${copyrightBadge.cls}`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{copyrightBadge.label}</span>
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-white/[0.08]">
                <div className="flex items-center gap-3 text-xs font-mono text-[#CBD5E1] tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-bold text-white">
                    <Eye className="w-4 h-4 text-amber-400" aria-hidden="true" />
                    {formatCompactPlays(video.realViews)}{' '}
                    {video.realViews === 1 ? 'vue' : 'vues'}
                  </span>
                  <span>•</span>
                  <span>{video.releaseYear}</span>
                  {video.durationSeconds > 0 && (
                    <>
                      <span>•</span>
                      <span>{formatOvioDuration(video.durationSeconds)}</span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => void handleLikeClick()}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-full border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition tabular-nums ${
                      liked
                        ? 'bg-[#DE1B34]/20 border-[#DE1B34] text-rose-200'
                        : 'bg-white/[0.06] border-white/10 text-white hover:bg-white/[0.12]'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${liked ? 'fill-current text-[#DE1B34]' : ''}`} />
                    <span>{formatCompactPlays(video.realLikes)}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleShareClick()}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer transition tabular-nums"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Partager ({formatCompactPlays(video.realShares)})</span>
                  </button>

                  {video.linkedTrackId && onPlayLinkedDropTrack && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onPlayLinkedDropTrack(video.linkedTrackId!);
                      }}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-[#080A0F] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition"
                    >
                      <Music2 className="w-4 h-4" />
                      <span>Écouter sur DROP</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowCopyrightPanel((prev) => !prev)}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-bold text-[#CBD5E1] hover:text-white flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Copyright className="w-4 h-4 text-amber-400" />
                    <span>Droits d’auteur</span>
                  </button>
                </div>
              </div>

              {video.description && (
                <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed bg-[#0D1017] border border-white/[0.07] rounded-2xl p-3.5">
                  {video.description}
                </p>
              )}

              {/* Panneau Droits d'Auteur & Propriété Intellectuelle */}
              {showCopyrightPanel && (
                <section
                  aria-label="Registre des droits d'auteur OVIO"
                  className="rounded-2xl bg-[#0D1017] border border-amber-400/25 p-4 space-y-3.5 font-mono text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-2.5">
                    <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
                      <Copyright className="w-4 h-4 text-amber-400" />
                      <span>Registre des Droits d’Auteur &amp; Ayants Droit</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => setShowClaimForm((prev) => !prev)}
                      className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 font-bold flex items-center gap-1.5 cursor-pointer transition"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Signaler une atteinte (DMCA / BUGADA)</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="p-2.5 rounded-xl bg-[#07090E] border border-white/[0.06]">
                      <span className="text-[10px] text-[#A3A9BA] block">Titulaire des droits</span>
                      <strong className="text-white">{video.copyrightHolder || video.artistName}</strong>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#07090E] border border-white/[0.06]">
                      <span className="text-[10px] text-[#A3A9BA] block">Licence &amp; Territoire</span>
                      <strong className="text-amber-300">
                        {OVIO_LICENSE_LABELS[video.licenseType]}
                      </strong>
                      <span className="block text-[10px] text-[#A3A9BA]">{video.territory}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#07090E] border border-white/[0.06]">
                      <span className="text-[10px] text-[#A3A9BA] block">Crédits Production</span>
                      <span className="text-white block">
                        Réalisation : {video.directorName || 'Non spécifié'}
                      </span>
                      <span className="text-[#CBD5E1] block">
                        Label / Prod : {video.labelName || video.producerName || 'Indépendant'}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#07090E] border border-white/[0.06]">
                      <span className="text-[10px] text-[#A3A9BA] block">Identifiants officiels</span>
                      <span className="text-white block">CID : {video.contentId}</span>
                      <span className="text-[#CBD5E1] block">
                        ISRC : {video.isrcCode || 'En cours d’attribution'}
                      </span>
                    </div>
                  </div>

                  {/* Répartition des revenus ayants droit */}
                  <div className="p-3 rounded-xl bg-[#07090E] border border-white/[0.06] space-y-2">
                    <span className="text-[10px] uppercase text-[#A3A9BA] block">
                      Répartition certifiée des droits vidéo
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                      <div className="p-2 rounded-lg bg-white/[0.04]">
                        <span className="text-[10px] text-[#A3A9BA] block">Artiste</span>
                        <strong className="text-white text-sm">{video.rightsSplits.artistPct}%</strong>
                      </div>
                      <div className="p-2 rounded-lg bg-white/[0.04]">
                        <span className="text-[10px] text-[#A3A9BA] block">Réalisateur</span>
                        <strong className="text-amber-300 text-sm">
                          {video.rightsSplits.directorPct}%
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-white/[0.04]">
                        <span className="text-[10px] text-[#A3A9BA] block">Label / Prod</span>
                        <strong className="text-sky-300 text-sm">{video.rightsSplits.labelPct}%</strong>
                      </div>
                      <div className="p-2 rounded-lg bg-white/[0.04]">
                        <span className="text-[10px] text-[#A3A9BA] block">BUGADA</span>
                        <strong className="text-emerald-300 text-sm">
                          {video.rightsSplits.bugadaPct}%
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* Formulaire Réclamation DMCA / BUGADA */}
                  {showClaimForm && (
                    <form
                      onSubmit={(e) => void handleSubmitClaim(e)}
                      className="p-3.5 rounded-xl bg-[#07090E] border border-rose-500/30 space-y-3"
                    >
                      <h3 className="text-xs font-extrabold text-rose-200">
                        Déposer une réclamation de droits d’auteur
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          required
                          value={claimantName}
                          onChange={(e) => setClaimantName(e.target.value)}
                          placeholder="Votre nom ou raison sociale"
                          className="px-3 py-2 rounded-xl bg-[#0D1017] border border-white/10 text-white"
                        />
                        <input
                          type="text"
                          required
                          value={claimantContact}
                          onChange={(e) => setClaimantContact(e.target.value)}
                          placeholder="Téléphone WhatsApp ou email de contact"
                          className="px-3 py-2 rounded-xl bg-[#0D1017] border border-white/10 text-white"
                        />
                        <select
                          value={claimantRole}
                          onChange={(e) =>
                            setClaimantRole(e.target.value as OvioCopyrightClaim['claimantRole'])
                          }
                          aria-label="Qualité du déclarant"
                          className="px-3 py-2 rounded-xl bg-[#0D1017] border border-white/10 text-white"
                        >
                          <option value="RIGHTS_HOLDER">Titulaire des droits</option>
                          <option value="ARTIST">Artiste interprète</option>
                          <option value="LABEL">Label / Maison de disques</option>
                          <option value="DIRECTOR">Réalisateur / Producteur vidéo</option>
                          <option value="BUGADA">Représentant BUGADA</option>
                          <option value="LISTENER">Signalement communautaire</option>
                        </select>
                        <select
                          value={claimReason}
                          onChange={(e) => setClaimReason(e.target.value as OvioClaimReason)}
                          aria-label="Motif de la réclamation"
                          className="px-3 py-2 rounded-xl bg-[#0D1017] border border-white/10 text-white"
                        >
                          {(Object.entries(OVIO_CLAIM_REASON_LABELS) as Array<[OvioClaimReason, string]>).map(
                            ([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            )
                          )}
                        </select>
                      </div>
                      <input
                        type="text"
                        value={timestampRef}
                        onChange={(e) => setTimestampRef(e.target.value)}
                        placeholder="Passage concerné (ex. 01:12 – 01:45, optionnel)"
                        className="w-full px-3 py-2 rounded-xl bg-[#0D1017] border border-white/10 text-white"
                      />
                      <textarea
                        required
                        rows={3}
                        value={evidenceDetails}
                        onChange={(e) => setEvidenceDetails(e.target.value)}
                        placeholder="Décrivez précisément l'atteinte et indiquez vos références (ISRC, contrat, dépôt BUGADA...)"
                        className="w-full px-3 py-2 rounded-xl bg-[#0D1017] border border-white/10 text-white"
                      />
                      {claimFeedback && (
                        <p
                          role="alert"
                          className={`text-xs font-bold ${
                            claimFeedback.ok ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {claimFeedback.text}
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={claimSubmitting}
                        className="px-4 py-2 rounded-xl bg-[#DE1B34] hover:bg-[#c0172c] text-white font-extrabold cursor-pointer transition disabled:opacity-50"
                      >
                        {claimSubmitting ? 'Envoi en cours...' : 'Transmettre la réclamation'}
                      </button>
                    </form>
                  )}
                </section>
              )}

              {/* Commentaires Réels */}
              <section aria-label="Commentaires OVIO" className="space-y-3 pt-2">
                <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-amber-400" />
                  <span>Commentaires ({comments.length})</span>
                </h2>

                <form onSubmit={(e) => void handlePostComment(e)} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder={
                      accessToken
                        ? 'Ajouter un commentaire réel sur ce clip...'
                        : 'Connectez-vous pour commenter'
                    }
                    disabled={!accessToken || submittingComment}
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#0D1017] border border-white/10 text-xs sm:text-sm text-white placeholder-[#9AA2B5] focus:outline-none focus:border-amber-400 disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={!accessToken || !commentInput.trim() || submittingComment}
                    aria-label="Publier le commentaire"
                    className="min-w-[44px] min-h-[44px] px-3.5 rounded-xl bg-[#DE1B34] hover:bg-[#c0172c] text-white font-bold flex items-center justify-center cursor-pointer transition disabled:opacity-40"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>

                {comments.length === 0 ? (
                  <p className="text-xs text-[#9AA2B5] py-2">
                    Aucun commentaire pour le moment. Soyez le premier à réagir.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {comments.map((c) => (
                      <div
                        key={c.id}
                        className="p-3 rounded-xl bg-[#0D1017] border border-white/[0.06] space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white inline-flex items-center gap-1">
                            <span>{c.authorName}</span>
                            {c.authorIsVerified && (
                              <BadgeCheck
                                className="w-3.5 h-3.5 text-sky-400"
                                aria-label="Compte certifié"
                              />
                            )}
                          </span>
                          <span className="text-[10px] font-mono text-[#9AA2B5]">
                            {new Date(c.createdAtIso).toLocaleDateString('fr-FR')}
                          </span>
                        </div>
                        <p className="text-xs text-[#CBD5E1] leading-relaxed">{c.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>

          {/* Colonne À suivre */}
          <aside className="space-y-3" aria-label="À suivre sur OVIO">
            <h2 className="text-xs font-mono uppercase tracking-wider text-[#9AA2B5] font-bold">
              À suivre sur OVIO ({upNextVideos.length})
            </h2>
            {upNextVideos.length === 0 ? (
              <p className="text-xs text-[#9AA2B5] bg-[#0D1017] border border-white/[0.06] rounded-2xl p-3.5">
                Aucune autre vidéo publiée dans la file pour le moment.
              </p>
            ) : (
              <div className="space-y-2.5">
                {upNextVideos.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectVideo(item)}
                    className="cv-auto-row w-full text-left flex items-center gap-2.5 p-2 rounded-2xl bg-[#0D1017] hover:bg-white/[0.06] border border-white/[0.06] cursor-pointer transition"
                  >
                    <div className="relative w-28 aspect-video rounded-xl overflow-hidden bg-[#141824] shrink-0">
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt={item.title}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#9AA2B5]">
                          <Play className="w-5 h-5" />
                        </div>
                      )}
                      {item.durationSeconds > 0 && (
                        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 text-[9.5px] font-mono text-white">
                          {formatOvioDuration(item.durationSeconds)}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-white line-clamp-2">{item.title}</p>
                      <p className="text-[11px] text-amber-300 truncate mt-0.5">{item.artistName}</p>
                      <p className="text-[10px] font-mono text-[#9AA2B5] mt-0.5 tabular-nums">
                        {formatCompactPlays(item.realViews)} {item.realViews === 1 ? 'vue' : 'vues'}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
};
