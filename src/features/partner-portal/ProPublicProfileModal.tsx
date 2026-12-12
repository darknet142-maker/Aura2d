import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Coins,
  ExternalLink,
  Eye,
  FileText,
  Film,
  Flag,
  Image as ImageIcon,
  Loader2,
  Lock,
  MapPin,
  MessageSquare,
  Music2,
  Pause,
  Play,
  Scale,
  Send,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import { AccessibleModal } from '../../shared/ui/AccessibleModal';
import { DropProDBadge, DropVerifiedBlueBadge } from '../../shared/ui/PremiumIcons';
import { ProAbuseReportModal } from './ProAbuseReportModal';
import { PartnerLogoAvatar } from './components/PartnerLogoAvatar';
import {
  buildYoutubeEmbedUrl,
  extractYoutubeVideoId,
  formatPricingPackageBadge,
  PRO_REVIEW_TAG_META,
  type ProCommercialTermsConfig,
  type ProLegalProfile,
  type ProPricingPackageItem,
  type ProReviewReliabilityTag,
} from '../../shared/constants/proCommercialAndLegal.config';

export interface ConsultableDemoItem {
  id: string;
  portalId: string;
  title: string;
  description: string;
  mediaKind: 'AUDIO' | 'VIDEO' | 'IMAGE' | 'YOUTUBE';
  mediaUrl: string;
  youtubeVideoId?: string | null;
  posterUrl: string | null;
  mimeType: string;
  durationSeconds: number;
  originalSizeBytes: number;
  compressedSizeBytes: number;
  savedPercent: number;
  compressionCodec: string;
  demoTag: string;
  waveformPeaks: number[];
  playsCount: number;
  createdAtIso: string;
}

export interface ProPublicReviewItem {
  id: string;
  targetPortalId: string;
  reviewerPortalId: string;
  reviewerName: string;
  reviewerEntityType: string;
  rating: number;
  reliabilityTags: ProReviewReliabilityTag[];
  comment: string;
  collaborationId: string | null;
  isVerifiedCollaboration: boolean;
  ownerReply: string | null;
  ownerRepliedAtIso: string | null;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ConsultableProProfile {
  id: string;
  slug: string;
  entityName: string;
  entityType: string;
  logoUrl?: string | null;
  professionLabel: string;
  professionCategory: 'CREATOR' | 'VIDEO_VISUAL' | 'AUDIO_PRODUCTION' | 'BUSINESS_STAGE';
  isCreativePro: boolean;
  hasProDBadge: boolean;
  hasBlueBadge: boolean;
  city: string;
  bio: string | null;
  professionSpecialty: string;
  availabilityStatus: 'AVAILABLE' | 'LIMITED' | 'BOOKED';
  minRateFcfa: number;
  maxRateFcfa: number;
  pricingPackages?: ProPricingPackageItem[];
  hasOnQuotePricing?: boolean;
  commercialTerms?: ProCommercialTermsConfig;
  legalProfile?: ProLegalProfile;
  hasCompleteLegal?: boolean;
  termsAndConditions: string;
  equipmentAndSkills: string[];
  createdAtIso: string;
  trustStats: {
    completedCollaborationsCount: number;
    demosCount: number;
    totalDemoPlays: number;
    averageRating?: number;
    reviewsCount?: number;
    verifiedReviewsCount?: number;
    topReliabilityTags?: ProReviewReliabilityTag[];
    hasCompleteLegal?: boolean;
    underSafetyWatch: boolean;
  };
}

export interface ProPublicProfileModalProps {
  isOpen: boolean;
  portalId: string | null;
  currentViewerPortalId?: string | null;
  token: string;
  onClose: () => void;
  onContactPro: (params: {
    profile: ConsultableProProfile;
    demoTitle?: string | null;
  }) => void;
  onNotice?: (msg: string) => void;
}

const AVAILABILITY_META: Record<'AVAILABLE' | 'LIMITED' | 'BOOKED', { label: string; cls: string }> = {
  AVAILABLE: {
    label: 'Disponible',
    cls: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300',
  },
  LIMITED: {
    label: 'Créneaux limités',
    cls: 'bg-amber-400/15 border-amber-400/35 text-amber-200',
  },
  BOOKED: {
    label: 'Complet',
    cls: 'bg-rose-500/15 border-rose-400/35 text-rose-300',
  },
};

function formatFileWeight(bytes: number): string {
  if (bytes <= 0) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}

interface ProfilePdfDocItem {
  id: string;
  title: string;
  documentKind: string;
  summary: string;
  fileSizeBytes: number;
  canConsultPdf: boolean;
  downloadUrl: string | null;
  createdAtIso: string;
}

export const ProPublicProfileModal: React.FC<ProPublicProfileModalProps> = ({
  isOpen,
  portalId,
  currentViewerPortalId = null,
  token,
  onClose,
  onContactPro,
  onNotice,
}) => {
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState<ConsultableProProfile | null>(null);
  const [demos, setDemos] = useState<ConsultableDemoItem[]>([]);
  const [reviews, setReviews] = useState<ProPublicReviewItem[]>([]);
  const [pdfDocs, setPdfDocs] = useState<ProfilePdfDocItem[]>([]);
  const [profileTab, setProfileTab] = useState<'DEMOS' | 'PRICING' | 'REVIEWS' | 'LEGAL'>('DEMOS');
  const [activeYoutubeDemoIds, setActiveYoutubeDemoIds] = useState<Record<string, boolean>>({});
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [audioProgressPct, setAudioProgressPct] = useState(0);
  const [expandedImageDemo, setExpandedImageDemo] = useState<ConsultableDemoItem | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    kind: 'PROFILE' | 'DEMO' | 'REVIEW';
    refId?: string | null;
    label?: string;
  } | null>(null);

  // Formulaire avis public entre pros
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTags, setReviewTags] = useState<ProReviewReliabilityTag[]>(['QUALITE_PRO']);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [replyDraftByReviewId, setReplyDraftByReviewId] = useState<Record<string, string>>({});
  const [sendingReplyId, setSendingReplyId] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const countedPlayIdsRef = useRef<Set<string>>(new Set());

  const loadProfile = useCallback(async () => {
    if (!isOpen || !portalId) return;
    setLoading(true);
    try {
      const [res, docsRes] = await Promise.all([
        fetch(`/api/partner/network/profiles/${encodeURIComponent(portalId)}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`/api/partner/network/profiles/${encodeURIComponent(portalId)}/documents`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      if (!res.ok) {
        setProfile(null);
        setDemos([]);
        setReviews([]);
        setPdfDocs([]);
        return;
      }
      const data = (await res.json()) as {
        profile?: ConsultableProProfile;
        demos?: ConsultableDemoItem[];
        reviews?: ProPublicReviewItem[];
      };
      setProfile(data.profile || null);
      setDemos(data.demos || []);
      setReviews(data.reviews || []);
      if (docsRes.ok) {
        const dd = (await docsRes.json()) as { documents?: ProfilePdfDocItem[] };
        setPdfDocs(dd.documents || []);
      }
    } finally {
      setLoading(false);
    }
  }, [isOpen, portalId, token]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setReviewError(null);
    if (reviewComment.trim().length < 8) {
      setReviewError('Écrivez au moins 8 caractères pour partager un retour utile et factuel.');
      return;
    }
    setSubmittingReview(true);
    try {
      const res = await fetch(
        `/api/partner/network/profiles/${encodeURIComponent(profile.id)}/reviews`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            rating: reviewRating,
            reliabilityTags: reviewTags,
            comment: reviewComment.trim(),
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setReviewError(data.message || 'Impossible de publier cet avis.');
        return;
      }
      setReviewComment('');
      onNotice?.(`Avis public enregistré pour ${profile.entityName}.`);
      await loadProfile();
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleOwnerReply = async (reviewId: string) => {
    const draft = (replyDraftByReviewId[reviewId] || '').trim();
    if (draft.length < 4) return;
    setSendingReplyId(reviewId);
    try {
      const res = await fetch(
        `/api/partner/network/reviews/${encodeURIComponent(reviewId)}/reply`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ replyText: draft }),
        }
      );
      if (res.ok) {
        setReplyDraftByReviewId((prev) => ({ ...prev, [reviewId]: '' }));
        onNotice?.('Réponse publique enregistrée sous cet avis.');
        await loadProfile();
      }
    } finally {
      setSendingReplyId(null);
    }
  };

  useEffect(() => {
    void loadProfile();
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
      setPlayingAudioId(null);
    };
  }, [loadProfile]);

  const trackRealPlay = useCallback(
    async (demoId: string) => {
      if (countedPlayIdsRef.current.has(demoId)) return;
      countedPlayIdsRef.current.add(demoId);
      const res = await fetch(`/api/partner/network/demos/${encodeURIComponent(demoId)}/play`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => null);
      if (res?.ok) {
        const data = (await res.json().catch(() => ({}))) as { playsCount?: number };
        if (typeof data.playsCount === 'number') {
          setDemos((prev) =>
            prev.map((d) => (d.id === demoId ? { ...d, playsCount: data.playsCount! } : d))
          );
        }
      }
    },
    [token]
  );

  const handleToggleAudioDemo = (demo: ConsultableDemoItem) => {
    const el = audioRef.current;
    if (!el) return;
    if (playingAudioId === demo.id) {
      el.pause();
      setPlayingAudioId(null);
      return;
    }
    el.src = demo.mediaUrl;
    el.currentTime = 0;
    setAudioProgressPct(0);
    setPlayingAudioId(demo.id);
    void el.play().catch(() => {
      setPlayingAudioId(null);
    });
    void trackRealPlay(demo.id);
  };

  const avail = profile ? AVAILABILITY_META[profile.availabilityStatus] : AVAILABILITY_META.AVAILABLE;

  return (
    <>
      <AccessibleModal
        isOpen={isOpen}
        onClose={() => {
          audioRef.current?.pause();
          setPlayingAudioId(null);
          onClose();
        }}
        title={profile ? `Profil Pro — ${profile.entityName}` : 'Profil Professionnel DROP'}
        overlayClassName="fixed inset-0 z-[190] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/82 backdrop-blur-md"
        contentClassName="relative w-full max-w-3xl rounded-t-[28px] sm:rounded-[28px] bg-[#0B0E17] border border-white/[0.12] shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] text-[#F5F2EB] focus:outline-none"
      >
        <audio
          ref={audioRef}
          controlsList="nodownload"
          onTimeUpdate={(e) => {
            const cur = e.currentTarget.currentTime;
            const dur = Math.min(30, e.currentTarget.duration || 30);
            setAudioProgressPct(Math.min(100, Math.round((cur / Math.max(1, dur)) * 100)));
            if (cur >= 30.1) {
              e.currentTarget.pause();
              setPlayingAudioId(null);
            }
          }}
          onEnded={() => {
            setPlayingAudioId(null);
            setAudioProgressPct(0);
          }}
          className="hidden"
        >
          <track kind="captions" />
        </audio>

        {/* Barre d'en-tête */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.08] bg-[#0D1018]">
          <div className="min-w-0 flex items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
              Profil Professionnel Consultable
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {profile && (
              <button
                type="button"
                onClick={() =>
                  setReportTarget({
                    kind: 'PROFILE',
                    refId: profile.id,
                    label: `Profil de ${profile.entityName}`,
                  })
                }
                className="min-h-[36px] px-3 rounded-xl bg-white/[0.04] hover:bg-rose-500/15 border border-white/10 hover:border-rose-400/35 text-[11px] font-semibold text-[#94A3B8] hover:text-rose-200 inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Signaler</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                audioRef.current?.pause();
                setPlayingAudioId(null);
                onClose();
              }}
              aria-label="Fermer le profil professionnel"
              className="w-9 h-9 rounded-full text-[#94A3B8] hover:text-white hover:bg-white/[0.08] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Corps scrollable */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-xs text-[#94A3B8]">
              <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
              <span>Chargement du profil et du catalogue de démos…</span>
            </div>
          ) : !profile ? (
            <div className="py-12 text-center text-xs text-[#94A3B8]">
              Profil professionnel introuvable ou temporairement indisponible.
            </div>
          ) : (
            <>
              {/* Identité + Badges + Disponibilité */}
              <div className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <PartnerLogoAvatar
                      logoUrl={profile.logoUrl}
                      entityName={profile.entityName}
                      size="lg"
                    />
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-xl font-black text-white">{profile.entityName}</h2>
                      {profile.hasBlueBadge && (
                        <DropVerifiedBlueBadge className="w-5 h-5" label="Compte Certifié DROP" />
                      )}
                      {profile.hasProDBadge && (
                        <DropProDBadge size={18} label="Abonné DROP Pro" />
                      )}
                      <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${avail.cls}`}>
                        {avail.label}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-amber-300">
                      {profile.professionLabel}
                      {profile.professionSpecialty && profile.professionSpecialty !== profile.professionLabel
                        ? ` — ${profile.professionSpecialty}`
                        : ''}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#94A3B8]">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                        {profile.city}
                      </span>
                      {profile.minRateFcfa > 0 && (
                        <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                          <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                          {profile.minRateFcfa.toLocaleString('fr-FR')}
                          {profile.maxRateFcfa > profile.minRateFcfa
                            ? ` – ${profile.maxRateFcfa.toLocaleString('fr-FR')}`
                            : '+'}{' '}
                          FCFA
                        </span>
                      )}
                    </div>
                  </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onContactPro({ profile })}
                    className="min-h-[44px] px-4 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition shrink-0"
                  >
                    <MessageSquare className="w-4 h-4" aria-hidden="true" />
                    <span>Contacter {profile.entityName}</span>
                  </button>
                </div>

                {profile.trustStats.underSafetyWatch && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/35 text-xs text-amber-200 flex items-start gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Ce profil fait l’objet d’une vérification préventive par la modération DROP. Privilégiez les échanges écrits dans la messagerie interne DROP.
                    </span>
                  </div>
                )}

                {profile.bio && (
                  <p className="text-xs text-[#CBD5E1] leading-relaxed whitespace-pre-wrap">
                    {profile.bio}
                  </p>
                )}

                {/* Indicateurs réels de confiance DROP (100 % vérifiés) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                  <div className="p-3 rounded-xl bg-[#07090F] border border-white/[0.06]">
                    <span className="text-[10.5px] text-[#8A93A8] block">Note Publique</span>
                    <strong className="text-sm font-black text-amber-300 inline-flex items-center gap-1 mt-0.5 tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-amber-300" aria-hidden="true" />
                      {(profile.trustStats.reviewsCount ?? 0) > 0
                        ? `${profile.trustStats.averageRating?.toFixed(1)} (${profile.trustStats.reviewsCount})`
                        : 'Nouveau'}
                    </strong>
                  </div>
                  <div className="p-3 rounded-xl bg-[#07090F] border border-white/[0.06]">
                    <span className="text-[10.5px] text-[#8A93A8] block">Accords DROP</span>
                    <strong className="text-sm font-black text-emerald-300 inline-flex items-center gap-1 mt-0.5 tabular-nums">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      {profile.trustStats.completedCollaborationsCount}
                    </strong>
                  </div>
                  <div className="p-3 rounded-xl bg-[#07090F] border border-white/[0.06]">
                    <span className="text-[10.5px] text-[#8A93A8] block">Démos &amp; YouTube</span>
                    <strong className="text-sm font-black text-white mt-0.5 block tabular-nums">
                      {profile.trustStats.demosCount}
                    </strong>
                  </div>
                  <div className="p-3 rounded-xl bg-[#07090F] border border-white/[0.06]">
                    <span className="text-[10.5px] text-[#8A93A8] block">Lectures réelles</span>
                    <strong className="text-sm font-black text-sky-300 mt-0.5 block tabular-nums">
                      {profile.trustStats.totalDemoPlays}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Navigation 4 onglets du Profil Public Consultable */}
              <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-[#0D1018] border border-white/[0.08]">
                {(
                  [
                    { id: 'DEMOS', label: 'Démos & YouTube', count: demos.length },
                    {
                      id: 'PRICING',
                      label: 'Tarifs, Devis & Clauses',
                      count: profile.pricingPackages?.length || 0,
                    },
                    { id: 'REVIEWS', label: 'Avis & Fiabilité', count: reviews.length },
                    { id: 'LEGAL', label: 'CGU & Mentions légales', count: profile.hasCompleteLegal ? 1 : 0 },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setProfileTab(t.id)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                      profileTab === t.id
                        ? 'bg-[#DE1B34] text-white'
                        : 'text-[#A3A9BA] hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    <span>{t.label}</span>
                    {t.id !== 'LEGAL' && t.count > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                          profileTab === t.id ? 'bg-black/30 text-white' : 'bg-white/10 text-[#CBD5E1]'
                        }`}
                      >
                        {t.count}
                      </span>
                    )}
                    {t.id === 'LEGAL' && profile.hasCompleteLegal && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                    )}
                  </button>
                ))}
              </div>

              {/* ONGLET 1 : Catalogue de Démos 30s & Vidéos YouTube In-App */}
              {profileTab === 'DEMOS' && (
              <div className="space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                    <span>Catalogue de Démos ({demos.length}) — Extraits 30s &amp; YouTube</span>
                  </h3>
                  <span className="text-[11px] text-[#8A93A8]">
                    Lecture directe dans DROP
                  </span>
                </div>

                {demos.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-[#0D1018] border border-dashed border-white/15 text-center space-y-1.5">
                    <p className="text-xs font-bold text-[#E2E8F0]">
                      Aucune démo publiée pour le moment
                    </p>
                    <p className="text-[11px] text-[#94A3B8]">
                      Vous pouvez néanmoins contacter {profile.entityName} directement pour lui demander des références adaptées à votre projet.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {demos.map((demo) => {
                      const isPlaying = playingAudioId === demo.id;
                      const peaks =
                        demo.waveformPeaks.length > 0
                          ? demo.waveformPeaks
                          : [0.35, 0.65, 0.5, 0.85, 0.72, 0.45, 0.9, 0.6, 0.5, 0.8, 0.4, 0.68, 0.55, 0.78, 0.48, 0.62];

                      return (
                        <article
                          key={demo.id}
                          className="rounded-2xl bg-[#0D1018] border border-white/[0.09] overflow-hidden flex flex-col justify-between"
                        >
                          {/* Zone média protégée */}
                          {demo.mediaKind === 'YOUTUBE' && (() => {
                            const ytId =
                              demo.youtubeVideoId || extractYoutubeVideoId(demo.mediaUrl);
                            const isEmbedOpen = Boolean(activeYoutubeDemoIds[demo.id]);
                            if (!ytId) return null;
                            return (
                              <div className="relative aspect-video bg-black">
                                {isEmbedOpen ? (
                                  <iframe
                                    src={`${buildYoutubeEmbedUrl(ytId)}&autoplay=1`}
                                    title={demo.title}
                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                    allowFullScreen
                                    className="w-full h-full border-0"
                                  />
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveYoutubeDemoIds((prev) => ({ ...prev, [demo.id]: true }));
                                      void trackRealPlay(demo.id);
                                    }}
                                    className="relative w-full h-full group cursor-pointer"
                                  >
                                    <img
                                      src={
                                        demo.posterUrl ||
                                        `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`
                                      }
                                      alt={demo.title}
                                      loading="lazy"
                                      className="w-full h-full object-cover opacity-85 group-hover:opacity-100 transition"
                                    />
                                    <span className="absolute inset-0 flex items-center justify-center">
                                      <span className="w-12 h-12 rounded-full bg-[#DE1B34] group-hover:scale-105 transition flex items-center justify-center text-white shadow-xl">
                                        <Play className="w-5 h-5 fill-current ml-0.5" />
                                      </span>
                                    </span>
                                    <span className="pointer-events-none absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 text-[10px] font-bold text-white">
                                      YouTube • Lecture dans DROP
                                    </span>
                                  </button>
                                )}
                              </div>
                            );
                          })()}

                          {demo.mediaKind === 'VIDEO' && (
                            <div className="relative aspect-video bg-black">
                              <video
                                src={demo.mediaUrl}
                                poster={demo.posterUrl || undefined}
                                controls
                                controlsList="nodownload noplaybackrate"
                                disablePictureInPicture
                                playsInline
                                preload="metadata"
                                onPlay={() => void trackRealPlay(demo.id)}
                                onTimeUpdate={(e) => {
                                  if (e.currentTarget.currentTime >= 30.1) {
                                    e.currentTarget.pause();
                                  }
                                }}
                                onContextMenu={(e) => e.preventDefault()}
                                className="w-full h-full object-cover"
                              >
                                <track kind="captions" />
                              </video>
                              <span className="pointer-events-none absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 text-[10px] font-bold text-white/85">
                                {profile.entityName} • Démo {demo.durationSeconds}s
                              </span>
                            </div>
                          )}

                          {demo.mediaKind === 'IMAGE' && (
                            <button
                              type="button"
                              onClick={() => {
                                setExpandedImageDemo(demo);
                                void trackRealPlay(demo.id);
                              }}
                              className="relative aspect-video w-full bg-[#07090F] overflow-hidden group cursor-pointer"
                            >
                              <img
                                src={demo.mediaUrl}
                                alt={demo.title}
                                loading="lazy"
                                draggable={false}
                                onContextMenu={(e) => e.preventDefault()}
                                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                              />
                              <span className="pointer-events-none absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 text-[10px] font-bold text-white/85">
                                {profile.entityName} • Portfolio
                              </span>
                              <span className="pointer-events-none absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-black/70 text-[10px] font-bold text-white inline-flex items-center gap-1">
                                <Eye className="w-3 h-3" /> Agrandir
                              </span>
                            </button>
                          )}

                          {demo.mediaKind === 'AUDIO' && (
                            <div className="p-4 bg-[#07090F] border-b border-white/[0.06] space-y-3">
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => handleToggleAudioDemo(demo)}
                                  aria-label={isPlaying ? `Mettre en pause ${demo.title}` : `Écouter ${demo.title}`}
                                  className="w-11 h-11 rounded-full bg-[#DE1B34] hover:bg-[#c5172e] text-white flex items-center justify-center shrink-0 cursor-pointer transition"
                                >
                                  {isPlaying ? (
                                    <Pause className="w-4 h-4 fill-current" />
                                  ) : (
                                    <Play className="w-4 h-4 fill-current ml-0.5" />
                                  )}
                                </button>
                                <div className="flex-1 flex items-end gap-[3px] h-10" aria-hidden="true">
                                  {peaks.map((p, idx) => {
                                    const barPct = ((idx + 1) / peaks.length) * 100;
                                    const filled = isPlaying && barPct <= audioProgressPct;
                                    return (
                                      <span
                                        key={idx}
                                        style={{ height: `${Math.max(18, Math.round(p * 100))}%` }}
                                        className={`flex-1 rounded-full transition-colors ${
                                          filled ? 'bg-[#DE1B34]' : 'bg-white/20'
                                        }`}
                                      />
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Métadonnées & Actions de la démo */}
                          <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                            <div className="space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <h4 className="text-xs font-extrabold text-white leading-snug">
                                  {demo.title}
                                </h4>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.06] text-[10px] font-bold text-[#CBD5E1] shrink-0">
                                  {demo.mediaKind === 'AUDIO' ? (
                                    <Music2 className="w-3 h-3 text-amber-300" />
                                  ) : demo.mediaKind === 'VIDEO' ? (
                                    <Film className="w-3 h-3 text-sky-300" />
                                  ) : demo.mediaKind === 'YOUTUBE' ? (
                                    <Play className="w-3 h-3 text-[#FF4D64]" />
                                  ) : (
                                    <ImageIcon className="w-3 h-3 text-emerald-300" />
                                  )}
                                  {demo.mediaKind === 'YOUTUBE'
                                    ? 'YouTube'
                                    : demo.durationSeconds > 0
                                      ? `${demo.durationSeconds}s`
                                      : 'Visuel'}
                                </span>
                              </div>
                              {demo.description && (
                                <p className="text-[11px] text-[#94A3B8] line-clamp-2">
                                  {demo.description}
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-2 text-[10px] text-[#8A93A8] pt-0.5">
                                {demo.demoTag && (
                                  <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 font-semibold">
                                    {demo.demoTag}
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3" /> {demo.playsCount} lecture{demo.playsCount > 1 ? 's' : ''}
                                </span>
                                {demo.compressedSizeBytes > 0 && (
                                  <span>{formatFileWeight(demo.compressedSizeBytes)}</span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                              <button
                                type="button"
                                onClick={() => onContactPro({ profile, demoTitle: demo.title })}
                                className="min-h-[34px] px-3 rounded-lg bg-white/[0.07] hover:bg-[#DE1B34] text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                              >
                                <MessageSquare className="w-3 h-3" />
                                <span>Projet similaire</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setReportTarget({
                                    kind: 'DEMO',
                                    refId: demo.id,
                                    label: `Démo « ${demo.title} » (${profile.entityName})`,
                                  })
                                }
                                aria-label={`Signaler la démo ${demo.title}`}
                                className="p-2 rounded-lg text-[#64748B] hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer transition"
                              >
                                <Flag className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Contrats & Conditions PDF vérifiés (consultables uniquement par les Pros habilités) */}
              {pdfDocs.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                    <FileText className="w-4 h-4 text-sky-400" aria-hidden="true" />
                    <span>Contrats &amp; Documents PDF vérifiés ({pdfDocs.length})</span>
                  </h3>
                  <div className="space-y-2">
                    {pdfDocs.map((doc) => (
                      <div
                        key={doc.id}
                        className="p-3.5 rounded-xl bg-[#0D1018] border border-white/[0.08] flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-extrabold text-white">{doc.title}</span>
                            <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 text-[10px] font-bold">
                              {doc.documentKind.replace(/_/g, ' ')}
                            </span>
                          </div>
                          {doc.summary && <p className="text-[11px] text-[#94A3B8]">{doc.summary}</p>}
                        </div>
                        {doc.canConsultPdf && doc.downloadUrl ? (
                          <button
                            type="button"
                            onClick={async () => {
                              const r = await fetch(doc.downloadUrl!, {
                                headers: { Authorization: `Bearer ${token}` },
                              });
                              if (!r.ok) {
                                onNotice?.('Impossible d’ouvrir ce document PDF.');
                                return;
                              }
                              const blob = await r.blob();
                              const url = URL.createObjectURL(blob);
                              window.open(url, '_blank', 'noopener,noreferrer');
                              window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
                            }}
                            className="min-h-[36px] px-3 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Consulter PDF</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400/10 border border-amber-400/30 text-amber-200 text-[11px] font-bold">
                            <Lock className="w-3.5 h-3.5" />
                            <span>Réservé aux Pros habilités</span>
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              </div>
              )}

              {/* ONGLET 2 : Tarifs Multi-Prestations, Option Sur Devis & Clauses Commerciales Assistées */}
              {profileTab === 'PRICING' && (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                        <Coins className="w-4 h-4 text-amber-300" aria-hidden="true" />
                        <span>Grille Tarifaire &amp; Prestations</span>
                      </h3>
                      {profile.hasOnQuotePricing && (
                        <span className="px-2.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-300 text-[10.5px] font-bold">
                          Devis personnalisé disponible
                        </span>
                      )}
                    </div>

                    {(profile.pricingPackages?.length ?? 0) === 0 ? (
                      <p className="text-xs text-[#94A3B8]">
                        {profile.minRateFcfa > 0
                          ? `Tarif indicatif : à partir de ${profile.minRateFcfa.toLocaleString('fr-FR')} FCFA (modulable selon le projet).`
                          : 'Tarification sur devis — contactez ce professionnel en 1 clic pour discuter de votre projet.'}
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {(profile.pricingPackages || []).map((pkg) => (
                          <div
                            key={pkg.id}
                            className="p-3.5 rounded-xl bg-[#07090F] border border-white/[0.08] flex flex-col justify-between gap-2"
                          >
                            <div className="space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <h4 className="text-xs font-extrabold text-white">{pkg.title}</h4>
                                {pkg.negotiable && (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[9.5px] font-bold shrink-0">
                                    Négociable
                                  </span>
                                )}
                              </div>
                              <p className="text-sm font-black text-amber-300 tabular-nums">
                                {formatPricingPackageBadge(pkg)}
                              </p>
                              {pkg.deliveryDays > 0 && (
                                <p className="text-[10.5px] text-[#8A93A8]">
                                  Délai moyen indicatif : {pkg.deliveryDays} jour{pkg.deliveryDays > 1 ? 's' : ''}
                                </p>
                              )}
                              {pkg.details && (
                                <p className="text-[11px] text-[#CBD5E1]">{pkg.details}</p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onContactPro({ profile, demoTitle: pkg.title })}
                              className="min-h-[34px] px-3 rounded-lg bg-white/[0.07] hover:bg-[#DE1B34] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                            >
                              <MessageSquare className="w-3 h-3" />
                              <span>
                                {pkg.pricingMode === 'ON_QUOTE'
                                  ? 'Demander un devis'
                                  : 'Discuter de cette prestation'}
                              </span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Clauses commerciales sélectionnées (délais paiement, dégressifs, résiliation, pénalités) */}
                  <div className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-4 space-y-3">
                    <h3 className="text-sm font-extrabold text-white">
                      Conditions Commerciales &amp; Points Négociables
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      {[
                        {
                          label: 'Délais de paiement',
                          items: profile.commercialTerms?.paymentDelayOptions || [],
                        },
                        {
                          label: 'Tarifs dégressifs',
                          items: profile.commercialTerms?.volumeDiscountOptions || [],
                        },
                        {
                          label: 'Clauses de résiliation & report',
                          items: profile.commercialTerms?.cancellationClauses || [],
                        },
                        {
                          label: 'Pénalités de retard',
                          items: profile.commercialTerms?.latePenaltyClauses || [],
                        },
                        {
                          label: 'Livrables, révisions & droits',
                          items: profile.commercialTerms?.deliverablesAndRightsClauses || [],
                        },
                      ].map((group) =>
                        group.items.length > 0 ? (
                          <div
                            key={group.label}
                            className="p-3 rounded-xl bg-[#07090F] border border-white/[0.06] space-y-1.5"
                          >
                            <p className="text-[11px] font-extrabold text-sky-300">{group.label}</p>
                            <ul className="space-y-1 text-[11px] text-[#CBD5E1]">
                              {group.items.map((item) => (
                                <li key={item} className="flex items-start gap-1.5">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0 mt-0.5" />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null
                      )}
                    </div>
                    {(profile.commercialTerms?.customNegotiationNote || profile.termsAndConditions) && (
                      <p className="text-xs text-[#CBD5E1] bg-[#07090F] p-3 rounded-xl border border-white/[0.06] whitespace-pre-wrap">
                        {profile.commercialTerms?.customNegotiationNote || profile.termsAndConditions}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* ONGLET 3 : Avis Publics entre Pros, Fiabilité & Signalement */}
              {profileTab === 'REVIEWS' && (
                <div className="space-y-4">
                  {/* Formulaire laisser un avis (masqué si le pro consulte son propre profil) */}
                  {currentViewerPortalId !== profile.id && (
                    <form
                      onSubmit={handleSubmitReview}
                      className="p-4 rounded-2xl bg-[#0D1018] border border-white/[0.08] space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs sm:text-sm font-extrabold text-white">
                          Laisser un avis public sur la fiabilité de {profile.entityName}
                        </h3>
                        <div className="flex items-center gap-1" role="radiogroup" aria-label="Note de 1 à 5 étoiles">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setReviewRating(star)}
                              aria-label={`${star} étoile${star > 1 ? 's' : ''}`}
                              className="p-1 cursor-pointer"
                            >
                              <Star
                                className={`w-5 h-5 transition ${
                                  star <= reviewRating
                                    ? 'text-amber-300 fill-amber-300'
                                    : 'text-white/20'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {(Object.keys(PRO_REVIEW_TAG_META) as ProReviewReliabilityTag[]).map((tag) => {
                          const meta = PRO_REVIEW_TAG_META[tag];
                          const selected = reviewTags.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() =>
                                setReviewTags((prev) =>
                                  prev.includes(tag)
                                    ? prev.filter((x) => x !== tag)
                                    : prev.length < 4
                                      ? [...prev, tag]
                                      : prev
                                )
                              }
                              className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold border cursor-pointer transition ${
                                selected
                                  ? meta.tone === 'warning'
                                    ? 'bg-rose-500/20 border-rose-400/45 text-rose-200'
                                    : 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                                  : 'bg-[#07090F] border-white/10 text-[#94A3B8] hover:text-white'
                              }`}
                            >
                              {meta.label}
                            </button>
                          );
                        })}
                      </div>

                      <textarea
                        rows={2}
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        maxLength={1200}
                        placeholder="Partagez un avis factuel et utile : ponctualité, respect des délais, qualité du rendu, transparence des prix…"
                        className="w-full px-3 py-2 rounded-xl bg-[#07090F] border border-white/15 text-xs text-white placeholder:text-[#64748B]"
                      />
                      {reviewError && (
                        <p role="alert" className="text-xs text-rose-300 font-semibold">
                          {reviewError}
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={submittingReview || reviewComment.trim().length < 8}
                        className="min-h-[38px] px-4 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {submittingReview ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>Publier mon avis public</span>
                      </button>
                    </form>
                  )}

                  {/* Liste des avis publics */}
                  {reviews.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-[#0D1018] border border-dashed border-white/10 text-center text-xs text-[#94A3B8]">
                      Aucun avis public pour l’instant. Les retours des autres professionnels apparaissent ici en toute transparence.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {reviews.map((rev) => (
                        <article
                          key={rev.id}
                          className="p-4 rounded-2xl bg-[#0D1018] border border-white/[0.08] space-y-2.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-extrabold text-white">
                                  {rev.reviewerName}
                                </span>
                                {rev.isVerifiedCollaboration && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[10px] font-bold">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Collaboration vérifiée DROP
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-0.5 text-amber-300">
                                  {Array.from({ length: 5 }).map((_, i) => (
                                    <Star
                                      key={i}
                                      className={`w-3 h-3 ${
                                        i < rev.rating ? 'fill-amber-300 text-amber-300' : 'text-white/15'
                                      }`}
                                    />
                                  ))}
                                </span>
                              </div>
                              <time
                                dateTime={rev.updatedAtIso}
                                className="text-[10.5px] text-[#8A93A8] block"
                              >
                                {new Date(rev.updatedAtIso).toLocaleString('fr-FR', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </time>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setReportTarget({
                                  kind: 'REVIEW',
                                  refId: rev.id,
                                  label: `Avis de ${rev.reviewerName} sur ${profile.entityName}`,
                                })
                              }
                              className="px-2 py-1 rounded-lg bg-white/[0.04] hover:bg-rose-500/15 text-[10.5px] text-[#94A3B8] hover:text-rose-200 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Flag className="w-3 h-3" />
                              <span>Signaler</span>
                            </button>
                          </div>

                          {rev.reliabilityTags.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {rev.reliabilityTags.map((t) => {
                                const m = PRO_REVIEW_TAG_META[t];
                                if (!m) return null;
                                return (
                                  <span
                                    key={t}
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                      m.tone === 'warning'
                                        ? 'bg-rose-500/10 border-rose-400/30 text-rose-200'
                                        : 'bg-sky-500/10 border-sky-400/25 text-sky-200'
                                    }`}
                                  >
                                    {m.label}
                                  </span>
                                );
                              })}
                            </div>
                          )}

                          <p className="text-xs text-[#E2E8F0] leading-relaxed whitespace-pre-wrap">
                            {rev.comment}
                          </p>

                          {rev.ownerReply && (
                            <div className="p-3 rounded-xl bg-[#07090F] border-l-2 border-amber-400 space-y-1">
                              <span className="text-[10.5px] font-extrabold text-amber-300">
                                Réponse de {profile.entityName}
                              </span>
                              <p className="text-xs text-[#CBD5E1] whitespace-pre-wrap">
                                {rev.ownerReply}
                              </p>
                            </div>
                          )}

                          {currentViewerPortalId === profile.id && !rev.ownerReply && (
                            <div className="flex items-center gap-2 pt-1">
                              <input
                                type="text"
                                value={replyDraftByReviewId[rev.id] || ''}
                                onChange={(e) =>
                                  setReplyDraftByReviewId((prev) => ({
                                    ...prev,
                                    [rev.id]: e.target.value,
                                  }))
                                }
                                placeholder="Publier un droit de réponse courtois..."
                                className="flex-1 min-h-[36px] px-3 rounded-lg bg-[#07090F] border border-white/10 text-xs text-white"
                              />
                              <button
                                type="button"
                                disabled={sendingReplyId === rev.id}
                                onClick={() => void handleOwnerReply(rev.id)}
                                className="min-h-[36px] px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#07090F] text-xs font-extrabold cursor-pointer"
                              >
                                Répondre
                              </button>
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ONGLET 4 : CGU & Mentions Légales Propres au Professionnel (Publiques) */}
              {profileTab === 'LEGAL' && (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                        <Scale className="w-4 h-4 text-sky-400" aria-hidden="true" />
                        <span>Mentions Légales &amp; Identité Professionnelle</span>
                      </h3>
                      <span className="text-[10.5px] text-emerald-300 font-semibold">
                        Consultable publiquement
                      </span>
                    </div>

                    {!profile.hasCompleteLegal ? (
                      <p className="text-xs text-[#94A3B8]">
                        {profile.entityName} n’a pas encore complété ses CGU et mentions légales personnalisées dans ses paramètres.
                      </p>
                    ) : (
                      <div className="space-y-3 text-xs">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-[#07090F] border border-white/[0.06]">
                          <div>
                            <span className="text-[10px] text-[#8A93A8] block">Raison sociale / Nom</span>
                            <strong className="text-white">
                              {profile.legalProfile?.companyOrTradeName || profile.entityName}
                            </strong>
                          </div>
                          <div>
                            <span className="text-[10px] text-[#8A93A8] block">Statut juridique</span>
                            <strong className="text-white">
                              {profile.legalProfile?.legalStatus || 'Non précisé'}
                            </strong>
                          </div>
                          {profile.legalProfile?.registrationNumber && (
                            <div>
                              <span className="text-[10px] text-[#8A93A8] block">RCCM / NIF / BUGADA</span>
                              <strong className="text-white font-mono">
                                {profile.legalProfile.registrationNumber}
                              </strong>
                            </div>
                          )}
                          <div>
                            <span className="text-[10px] text-[#8A93A8] block">Adresse / Contact pro</span>
                            <strong className="text-white">
                              {[
                                profile.legalProfile?.businessAddress || profile.city,
                                profile.legalProfile?.professionalContact,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </strong>
                          </div>
                        </div>

                        {profile.legalProfile?.cguText && (
                          <div className="p-3.5 rounded-xl bg-[#07090F] border border-white/[0.06] space-y-1.5">
                            <h4 className="text-xs font-extrabold text-amber-300">
                              Conditions Générales d’Utilisation &amp; de Prestation (CGU)
                            </h4>
                            <p className="text-[11.5px] text-[#CBD5E1] leading-relaxed whitespace-pre-wrap">
                              {profile.legalProfile.cguText}
                            </p>
                          </div>
                        )}

                        {profile.legalProfile?.mentionsLegalesText && (
                          <div className="p-3.5 rounded-xl bg-[#07090F] border border-white/[0.06] space-y-1.5">
                            <h4 className="text-xs font-extrabold text-sky-300">Mentions Légales</h4>
                            <p className="text-[11.5px] text-[#CBD5E1] leading-relaxed whitespace-pre-wrap">
                              {profile.legalProfile.mentionsLegalesText}
                            </p>
                          </div>
                        )}

                        {profile.legalProfile?.privacyAndRightsNotice && (
                          <div className="p-3.5 rounded-xl bg-[#07090F] border border-white/[0.06] space-y-1.5">
                            <h4 className="text-xs font-extrabold text-emerald-300">
                              Confidentialité &amp; Droits d’Auteur
                            </h4>
                            <p className="text-[11.5px] text-[#CBD5E1] leading-relaxed whitespace-pre-wrap">
                              {profile.legalProfile.privacyAndRightsNotice}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </AccessibleModal>

      {/* Lightbox visuel HD protégé */}
      {expandedImageDemo && profile && (
        <AccessibleModal
          isOpen
          onClose={() => setExpandedImageDemo(null)}
          title={expandedImageDemo.title}
          overlayClassName="fixed inset-0 z-[205] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md"
          contentClassName="relative max-w-4xl w-full rounded-2xl overflow-hidden bg-[#0B0E17] border border-white/15 focus:outline-none"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
            <span className="text-xs font-bold text-white">
              {expandedImageDemo.title} — {profile.entityName}
            </span>
            <button
              type="button"
              onClick={() => setExpandedImageDemo(null)}
              aria-label="Fermer l'aperçu visuel"
              className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="relative bg-black flex items-center justify-center max-h-[78dvh]">
            <img
              src={expandedImageDemo.mediaUrl}
              alt={expandedImageDemo.title}
              draggable={false}
              onContextMenu={(e) => e.preventDefault()}
              className="max-h-[78dvh] w-auto object-contain"
            />
            <span className="pointer-events-none absolute bottom-3 right-3 px-2.5 py-1 rounded bg-black/70 text-[11px] font-bold text-white/80">
              Portfolio {profile.entityName} · DROP
            </span>
          </div>
        </AccessibleModal>
      )}

      {/* Modale de signalement d'abus */}
      {profile && reportTarget && (
        <ProAbuseReportModal
          isOpen
          onClose={() => setReportTarget(null)}
          token={token}
          reportedPortalId={profile.id}
          reportedName={profile.entityName}
          targetKind={reportTarget.kind}
          targetRefId={reportTarget.refId}
          targetLabel={reportTarget.label}
          onSubmitted={(msg) => onNotice?.(msg)}
        />
      )}
    </>
  );
};
