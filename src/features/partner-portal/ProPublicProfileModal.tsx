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
  ShieldCheck,
  X,
} from 'lucide-react';
import { AccessibleModal } from '../../shared/ui/AccessibleModal';
import { DropProDBadge, DropVerifiedBlueBadge } from '../../shared/ui/PremiumIcons';
import { ProAbuseReportModal } from './ProAbuseReportModal';

export interface ConsultableDemoItem {
  id: string;
  portalId: string;
  title: string;
  description: string;
  mediaKind: 'AUDIO' | 'VIDEO' | 'IMAGE';
  mediaUrl: string;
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

export interface ConsultableProProfile {
  id: string;
  slug: string;
  entityName: string;
  entityType: string;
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
  termsAndConditions: string;
  equipmentAndSkills: string[];
  createdAtIso: string;
  trustStats: {
    completedCollaborationsCount: number;
    demosCount: number;
    totalDemoPlays: number;
    underSafetyWatch: boolean;
  };
}

export interface ProPublicProfileModalProps {
  isOpen: boolean;
  portalId: string | null;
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
  token,
  onClose,
  onContactPro,
  onNotice,
}) => {
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState<ConsultableProProfile | null>(null);
  const [demos, setDemos] = useState<ConsultableDemoItem[]>([]);
  const [pdfDocs, setPdfDocs] = useState<ProfilePdfDocItem[]>([]);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [audioProgressPct, setAudioProgressPct] = useState(0);
  const [expandedImageDemo, setExpandedImageDemo] = useState<ConsultableDemoItem | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    kind: 'PROFILE' | 'DEMO';
    refId?: string | null;
    label?: string;
  } | null>(null);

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
        setPdfDocs([]);
        return;
      }
      const data = (await res.json()) as {
        profile?: ConsultableProProfile;
        demos?: ConsultableDemoItem[];
      };
      setProfile(data.profile || null);
      setDemos(data.demos || []);
      if (docsRes.ok) {
        const dd = (await docsRes.json()) as { documents?: ProfilePdfDocItem[] };
        setPdfDocs(dd.documents || []);
      }
    } finally {
      setLoading(false);
    }
  }, [isOpen, portalId, token]);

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

                {/* Indicateurs réels de confiance DROP (zéro avis fabriqué) */}
                <div className="grid grid-cols-3 gap-2.5 pt-1">
                  <div className="p-3 rounded-xl bg-[#07090F] border border-white/[0.06]">
                    <span className="text-[10.5px] text-[#8A93A8] block">Accords DROP</span>
                    <strong className="text-sm font-black text-emerald-300 inline-flex items-center gap-1 mt-0.5 tabular-nums">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      {profile.trustStats.completedCollaborationsCount}
                    </strong>
                  </div>
                  <div className="p-3 rounded-xl bg-[#07090F] border border-white/[0.06]">
                    <span className="text-[10.5px] text-[#8A93A8] block">Démos 30s</span>
                    <strong className="text-sm font-black text-white mt-0.5 block tabular-nums">
                      {profile.trustStats.demosCount}
                    </strong>
                  </div>
                  <div className="p-3 rounded-xl bg-[#07090F] border border-white/[0.06]">
                    <span className="text-[10.5px] text-[#8A93A8] block">Vues / Écoutes réelles</span>
                    <strong className="text-sm font-black text-sky-300 mt-0.5 block tabular-nums">
                      {profile.trustStats.totalDemoPlays}
                    </strong>
                  </div>
                </div>

                {profile.termsAndConditions && (
                  <div className="p-3 rounded-xl bg-[#07090F] border border-white/[0.06] text-[11.5px] text-[#A3A9BA]">
                    <span className="font-bold text-[#E2E8F0]">Conditions de prestation : </span>
                    {profile.termsAndConditions}
                  </div>
                )}
              </div>

              {/* Catalogue de Démos 30 secondes max */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                    <span>Catalogue de Démos ({demos.length}) — Extraits 30s max</span>
                  </h3>
                  <span className="text-[11px] text-[#8A93A8]">
                    Écoute &amp; visionnage protégés dans DROP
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
                                  ) : (
                                    <ImageIcon className="w-3 h-3 text-emerald-300" />
                                  )}
                                  {demo.durationSeconds > 0 ? `${demo.durationSeconds}s` : 'Visuel'}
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
