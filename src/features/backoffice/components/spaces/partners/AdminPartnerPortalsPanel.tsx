import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileAudio,
  FileSearch,
  Flag,
  KeyRound,
  Landmark,
  Loader2,
  Lock,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Square,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { useAuthStore } from '../../../../../features/auth/stores/useAuthStore';
import { CoverArtwork } from '../../../../../components/CoverArtwork';
import { DropProDBadge, DropVerifiedBlueBadge } from '../../../../../shared/ui/PremiumIcons';
import { transcodeRemoteAudioUrlAndUploadVariants } from '../../../../../services/cloud/catalogueAndEntitiesCloud.service';
import { AdminBugadaAccessPanel } from './AdminBugadaAccessPanel';
import { AdminPortalDossierModal } from './AdminPortalDossierModal';
import {
  PartnerLogoAvatar,
  PartnerLogoUploader,
} from '../../../../partner-portal/components/PartnerLogoAvatar';

type PartnerEntityType =
  | 'ARTIST'
  | 'LABEL'
  | 'RECORD_HOUSE'
  | 'DIRECTOR'
  | 'SOUND_ENGINEER'
  | 'RECORDING_STUDIO'
  | 'BEATMAKER'
  | 'COLORIST'
  | 'CAMERAMAN'
  | 'PHOTOGRAPHER'
  | 'PROMOTER'
  | 'CHOREOGRAPHER';
type AdminPartnerSubTab = 'PORTALS' | 'SUBMISSIONS' | 'CHAT' | 'REPORTS' | 'BUGADA';
type SubmissionFilter = 'ALL' | 'PENDING_REVIEW' | 'CHANGES_REQUESTED' | 'APPROVED_PUBLISHED' | 'REJECTED';

interface AdminPartnerPortalItem {
  id: string;
  slug: string;
  entityName: string;
  entityType: PartnerEntityType;
  logoUrl?: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  payoutOperator: string;
  payoutAccount: string | null;
  taxRegime: string;
  royaltySplitPct: number;
  bio: string | null;
  proPlanTier?: 'FREE' | 'PRO_MONTHLY' | 'PRO_ANNUAL';
  proPlanExpiresAtIso?: string | null;
  blueBadgeVerified?: boolean;
  isActive: boolean;
  lastLoginAtIso: string | null;
  createdAtIso: string;
  updatedAtIso: string;
}

interface AdminSubmissionItem {
  id: string;
  portalId: string;
  title: string;
  artist: string;
  featuringArtists: string[];
  featuringSplitMode: '70_30' | '50_50';
  album: string;
  category: string;
  labelName: string;
  copyrightText: string;
  beatmakerName: string;
  soundEngineerName: string;
  recordingEngineerName: string;
  mixingEngineerName: string;
  masteringEngineerName: string;
  lyricistName: string;
  isExternalLyricist: boolean;
  isInstrumental: boolean;
  audioUrl: string;
  coverUrl: string;
  audioCodec: 'FLAC' | 'WAV' | 'OPUS' | 'AAC';
  lufsMasterLevel: number;
  duration: number;
  dropStart: number;
  dropDuration: number;
  bpm: number;
  musicalKey: string;
  lyrics: { time: number; text: string }[];
  releaseDateTarget: string | null;
  artistNotes: string | null;
  status: string;
  isPriorityQueue?: boolean;
  adminReviewNote: string | null;
  publishedTrackId: string | null;
  submittedAtIso: string;
  reviewedAtIso: string | null;
}

interface AdminProAbuseReportItem {
  id: string;
  reporterPortalId: string;
  reporterName: string;
  reportedPortalId: string;
  reportedName: string;
  targetKind: 'PROFILE' | 'DEMO' | 'COLLABORATION_CHAT' | 'REVIEW';
  targetRefId: string | null;
  category: string;
  details: string;
  status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED_WARNED' | 'RESOLVED_SUSPENDED' | 'DISMISSED';
  adminResolutionNote: string | null;
  reviewedBy: string | null;
  createdAtIso: string;
}

interface AdminPartnerMessageItem {
  id: string;
  portalId: string;
  senderRole: 'PARTNER' | 'ADMIN';
  senderName: string;
  category: string;
  messageText: string;
  createdAtIso: string;
}

interface AdminPasswordResetRequestItem {
  id: string;
  portalId: string;
  portalSlug: string;
  entityName: string;
  requesterContact: string;
  reasonNote: string;
  status: 'PENDING' | 'RESOLVED' | 'DISMISSED';
  createdAtIso: string;
}

export interface AdminPartnerPortalsPanelProps {
  onRefreshCatalog?: () => Promise<void> | void;
  onToast: (title: string, message: string) => void;
}

const ENTITY_LABELS: Record<PartnerEntityType, string> = {
  ARTIST: 'Artiste',
  LABEL: 'Label Officiel',
  RECORD_HOUSE: 'Maison de Disque',
  DIRECTOR: 'Réalisateur Clip',
  SOUND_ENGINEER: 'Ingénieur Son',
  RECORDING_STUDIO: 'Studio d’Enregistrement',
  BEATMAKER: 'Beatmaker / Producteur',
  COLORIST: 'Coloriste / Étalonneur',
  CAMERAMAN: 'Cadreur / DOP',
  PHOTOGRAPHER: 'Photographe',
  PROMOTER: 'Promoteur / Booking',
  CHOREOGRAPHER: 'Chorégraphe',
};

const SUBMISSION_STATUS_META: Record<string, { label: string; badgeClass: string }> = {
  PENDING_REVIEW: {
    label: 'En attente de validation',
    badgeClass: 'bg-amber-400/15 text-amber-300 border-amber-400/35',
  },
  IN_REVIEW: {
    label: 'En révision',
    badgeClass: 'bg-cyan-400/15 text-cyan-300 border-cyan-400/35',
  },
  CHANGES_REQUESTED: {
    label: 'Modifications demandées',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
  },
  APPROVED_PUBLISHED: {
    label: 'Publiée sur DROP',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  REJECTED: {
    label: 'Refusée',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  },
};

function generateStrongPartnerPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%';
  const bytes = new Uint8Array(14);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = 'DRP-';
  for (let i = 0; i < bytes.length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function slugPreview(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function formatSecondsMmSs(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const AdminPartnerPortalsPanel: React.FC<AdminPartnerPortalsPanelProps> = ({
  onRefreshCatalog,
  onToast,
}) => {
  const accessToken = useAuthStore((s) => s.accessToken);

  const [subTab, setSubTab] = useState<AdminPartnerSubTab>('PORTALS');
  const [portals, setPortals] = useState<AdminPartnerPortalItem[]>([]);
  const [submissions, setSubmissions] = useState<AdminSubmissionItem[]>([]);
  const [abuseReports, setAbuseReports] = useState<AdminProAbuseReportItem[]>([]);
  const [passwordResetRequests, setPasswordResetRequests] = useState<
    AdminPasswordResetRequestItem[]
  >([]);
  const [resolvingResetId, setResolvingResetId] = useState<string | null>(null);
  const [newLogoDataUrl, setNewLogoDataUrl] = useState<string | null>(null);
  const [resolvingReportId, setResolvingReportId] = useState<string | null>(null);
  const [confirmSuspendReportId, setConfirmSuspendReportId] = useState<string | null>(null);
  const [dossierPortal, setDossierPortal] = useState<AdminPartnerPortalItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Création d'un nouveau portail protégé par mot de passe
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [entityName, setEntityName] = useState('');
  const [entityType, setEntityType] = useState<PartnerEntityType>('ARTIST');
  const [customSlug, setCustomSlug] = useState('');
  const [password, setPassword] = useState(() => generateStrongPartnerPassword());
  const [showNewPassword, setShowNewPassword] = useState(true);
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [royaltySplitPct, setRoyaltySplitPct] = useState(60);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [justCreatedCredentials, setJustCreatedCredentials] = useState<{
    entityName: string;
    url: string;
    password: string;
  } | null>(null);

  // Réinitialisation mot de passe d'un portail existant
  const [resetPwdPortalId, setResetPwdPortalId] = useState<string | null>(null);
  const [resetPwdValue, setResetPwdValue] = useState('');
  const [updatingPortalId, setUpdatingPortalId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Révision des œuvres soumises
  const [submissionFilter, setSubmissionFilter] = useState<SubmissionFilter>('ALL');
  const [reviewNotesById, setReviewNotesById] = useState<Record<string, string>>({});
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [previewPlayingKey, setPreviewPlayingKey] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewStopTimerRef = useRef<number | null>(null);

  // Chat direct Admins <-> Partenaires
  const [selectedChatPortalId, setSelectedChatPortalId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<AdminPartnerMessageItem[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatReplyText, setChatReplyText] = useState('');
  const [chatReplyCategory, setChatReplyCategory] = useState<
    'GENERAL' | 'SUBMISSION' | 'ROYALTIES' | 'RIGHTS' | 'TECHNICAL'
  >('GENERAL');
  const [sendingReply, setSendingReply] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://aura2d.vercel.app';

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    }),
    [accessToken]
  );

  const loadAll = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [pRes, sRes, rRes, pwdRes] = await Promise.all([
        fetch('/api/admin/partner-portals', { headers: { Authorization: `Bearer ${accessToken}` } }),
        fetch('/api/admin/partner-submissions', { headers: { Authorization: `Bearer ${accessToken}` } }),
        fetch('/api/admin/pro-reports', { headers: { Authorization: `Bearer ${accessToken}` } }),
        fetch('/api/admin/partner-password-resets', {
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
      ]);
      if (pRes.ok) {
        const pData = (await pRes.json()) as { portals?: AdminPartnerPortalItem[] };
        const nextPortals = pData.portals || [];
        setPortals(nextPortals);
        setSelectedChatPortalId((prev) => prev || nextPortals[0]?.id || null);
      }
      if (sRes.ok) {
        const sData = (await sRes.json()) as { submissions?: AdminSubmissionItem[] };
        setSubmissions(sData.submissions || []);
      }
      if (rRes.ok) {
        const rData = (await rRes.json()) as { reports?: AdminProAbuseReportItem[] };
        setAbuseReports(rData.reports || []);
      }
      if (pwdRes.ok) {
        const prData = (await pwdRes.json()) as {
          requests?: AdminPasswordResetRequestItem[];
        };
        setPasswordResetRequests(prData.requests || []);
      }
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const loadChatMessages = useCallback(
    async (portalId: string) => {
      if (!accessToken || !portalId) return;
      setChatLoading(true);
      try {
        const res = await fetch(`/api/admin/partner-portals/${encodeURIComponent(portalId)}/messages`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (res.ok) {
          const data = (await res.json()) as { messages?: AdminPartnerMessageItem[] };
          setChatMessages(data.messages || []);
        }
      } finally {
        setChatLoading(false);
      }
    },
    [accessToken]
  );

  useEffect(() => {
    if (subTab === 'CHAT' && selectedChatPortalId) {
      void loadChatMessages(selectedChatPortalId);
    }
  }, [subTab, selectedChatPortalId, loadChatMessages]);

  useEffect(() => {
    return () => {
      if (previewStopTimerRef.current) window.clearTimeout(previewStopTimerRef.current);
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
    };
  }, []);

  const stopPreviewAudio = () => {
    if (previewStopTimerRef.current) {
      window.clearTimeout(previewStopTimerRef.current);
      previewStopTimerRef.current = null;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    setPreviewPlayingKey(null);
  };

  const handleToggleSubmissionPreview = (sub: AdminSubmissionItem, mode: 'DROP' | 'FULL') => {
    const key = `${sub.id}:${mode}`;
    if (previewPlayingKey === key) {
      stopPreviewAudio();
      return;
    }
    stopPreviewAudio();
    if (!sub.audioUrl) {
      onToast('Audio manquant', 'Aucun fichier audio valide n’est associé à cette soumission.');
      return;
    }
    const audio = new Audio(sub.audioUrl);
    previewAudioRef.current = audio;
    setPreviewPlayingKey(key);
    audio.onended = () => setPreviewPlayingKey(null);
    audio.onerror = () => {
      setPreviewPlayingKey(null);
      onToast('Erreur lecture', 'Impossible de charger la pré-écoute de cette soumission.');
    };
    audio.addEventListener(
      'loadedmetadata',
      () => {
        if (mode === 'DROP') {
          audio.currentTime = Math.min(sub.dropStart || 0, Math.max(0, (audio.duration || 0) - 5));
        }
        void audio.play().catch(() => setPreviewPlayingKey(null));
        if (mode === 'DROP') {
          previewStopTimerRef.current = window.setTimeout(() => {
            stopPreviewAudio();
          }, Math.max(5, sub.dropDuration || 30) * 1000);
        }
      },
      { once: true }
    );
    audio.load();
  };

  const handleCopyText = async (id: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      onToast('Copié', `${label} copié dans le presse-papiers.`);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      onToast('Copie manuelle', value);
    }
  };

  const handleCreatePortal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setCreateError(null);
    const trimmedName = entityName.trim();
    if (trimmedName.length < 2) {
      setCreateError('Indiquez le nom de l’artiste, du label ou de la maison de disque.');
      return;
    }
    if (password.trim().length < 6) {
      setCreateError('Le mot de passe d’accès doit contenir au moins 6 caractères.');
      return;
    }
    setCreating(true);
    try {
      const res = await fetch('/api/admin/partner-portals', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          entityName: trimmedName,
          entityType,
          slug: customSlug.trim() || undefined,
          password: password.trim(),
          logoDataUrl: newLogoDataUrl,
          contactEmail: contactEmail.trim() || undefined,
          contactPhone: contactPhone.trim() || undefined,
          royaltySplitPct,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        portal?: AdminPartnerPortalItem;
        message?: string;
      };
      if (!res.ok || !data.portal) {
        setCreateError(data.message || 'Impossible de créer ce portail.');
        return;
      }

      const fullUrl = `${origin}/studio/${data.portal.slug}`;
      setJustCreatedCredentials({
        entityName: data.portal.entityName,
        url: fullUrl,
        password: password.trim(),
      });
      setPortals((prev) => [data.portal!, ...prev]);
      setSelectedChatPortalId(data.portal.id);
      setEntityName('');
      setCustomSlug('');
      setContactEmail('');
      setContactPhone('');
      setNewLogoDataUrl(null);
      setPassword(generateStrongPartnerPassword());
      setShowCreateForm(false);
      onToast('Portail Partenaire créé', `Lien sécurisé prêt : /studio/${data.portal.slug}`);
    } finally {
      setCreating(false);
    }
  };

  const handleResolvePasswordReset = async (
    reqItem: AdminPasswordResetRequestItem,
    status: 'RESOLVED' | 'DISMISSED'
  ) => {
    if (!accessToken) return;
    setResolvingResetId(reqItem.id);
    try {
      const generatedPwd = status === 'RESOLVED' ? generateStrongPartnerPassword() : undefined;
      const res = await fetch(
        `/api/admin/partner-password-resets/${encodeURIComponent(reqItem.id)}/resolve`,
        {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            status,
            ...(generatedPwd ? { newPassword: generatedPwd } : {}),
            adminNote:
              status === 'RESOLVED'
                ? 'Mot de passe réinitialisé par Admin DROP.'
                : 'Demande classée sans suite.',
          }),
        }
      );
      if (res.ok) {
        setPasswordResetRequests((prev) =>
          prev.map((r) => (r.id === reqItem.id ? { ...r, status } : r))
        );
        if (generatedPwd) {
          setJustCreatedCredentials({
            entityName: `${reqItem.entityName} (Nouveau mot de passe)`,
            url: `${origin}/studio/${reqItem.portalSlug}`,
            password: generatedPwd,
          });
          onToast(
            'Mot de passe réinitialisé',
            `Nouveau mot de passe généré pour ${reqItem.entityName}. Transmettez-le sur ${reqItem.requesterContact}.`
          );
        } else {
          onToast('Demande ignorée', `Demande de ${reqItem.entityName} clôturée.`);
        }
      }
    } finally {
      setResolvingResetId(null);
    }
  };

  const handleUpdateProPlanTier = async (
    portal: AdminPartnerPortalItem,
    nextTier: 'FREE' | 'PRO_MONTHLY' | 'PRO_ANNUAL'
  ) => {
    if (!accessToken) return;
    setUpdatingPortalId(portal.id);
    try {
      const res = await fetch(`/api/admin/partner-portals/${encodeURIComponent(portal.id)}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ proPlanTier: nextTier }),
      });
      if (res.ok) {
        const data = (await res.json()) as { portal?: AdminPartnerPortalItem };
        if (data.portal) {
          setPortals((prev) => prev.map((p) => (p.id === portal.id ? data.portal! : p)));
          onToast(
            'Formule Pro mise à jour',
            `${portal.entityName} → ${nextTier === 'FREE' ? 'Gratuit' : nextTier === 'PRO_ANNUAL' ? 'Pro Annuel (Badge D)' : 'Pro Mensuel (Badge D)'}`
          );
        }
      }
    } finally {
      setUpdatingPortalId(null);
    }
  };

  const handleResolveReport = async (
    report: AdminProAbuseReportItem,
    nextStatus: AdminProAbuseReportItem['status'],
    opts?: { suspendReportedPortal?: boolean; hideReportedDemo?: boolean; note?: string }
  ) => {
    if (!accessToken) return;
    setResolvingReportId(report.id);
    try {
      const res = await fetch(`/api/admin/pro-reports/${encodeURIComponent(report.id)}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          status: nextStatus,
          adminResolutionNote: opts?.note || `Décision modération Admin (${nextStatus})`,
          suspendReportedPortal: Boolean(opts?.suspendReportedPortal),
          hideReportedDemo: Boolean(opts?.hideReportedDemo),
        }),
      });
      if (res.ok) {
        setConfirmSuspendReportId(null);
        onToast(
          'Signalement traité',
          opts?.suspendReportedPortal
            ? `Portail ${report.reportedName} suspendu et dossier clôturé.`
            : opts?.hideReportedDemo
              ? `Démo signalée retirée sur ${report.reportedName}.`
              : `Statut du signalement mis à jour (${nextStatus}).`
        );
        await loadAll();
      }
    } finally {
      setResolvingReportId(null);
    }
  };

  const handleTogglePortalActive = async (portal: AdminPartnerPortalItem) => {
    if (!accessToken) return;
    setUpdatingPortalId(portal.id);
    try {
      const res = await fetch(`/api/admin/partner-portals/${encodeURIComponent(portal.id)}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ isActive: !portal.isActive }),
      });
      if (res.ok) {
        const data = (await res.json()) as { portal?: AdminPartnerPortalItem };
        if (data.portal) {
          setPortals((prev) => prev.map((p) => (p.id === portal.id ? data.portal! : p)));
          onToast(
            data.portal.isActive ? 'Portail réactivé' : 'Portail suspendu',
            `${portal.entityName} (/studio/${portal.slug})`
          );
        }
      }
    } finally {
      setUpdatingPortalId(null);
    }
  };

  const handleSaveResetPassword = async (portalId: string) => {
    if (!accessToken || resetPwdValue.trim().length < 6) {
      onToast('Mot de passe trop court', 'Minimum 6 caractères requis.');
      return;
    }
    setUpdatingPortalId(portalId);
    try {
      const res = await fetch(`/api/admin/partner-portals/${encodeURIComponent(portalId)}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ newPassword: resetPwdValue.trim() }),
      });
      if (res.ok) {
        const target = portals.find((p) => p.id === portalId);
        setJustCreatedCredentials(
          target
            ? {
                entityName: target.entityName,
                url: `${origin}/studio/${target.slug}`,
                password: resetPwdValue.trim(),
              }
            : null
        );
        setResetPwdPortalId(null);
        setResetPwdValue('');
        onToast('Mot de passe mis à jour', 'Le nouveau mot de passe est actif immédiatement.');
      }
    } finally {
      setUpdatingPortalId(null);
    }
  };

  const handleReviewSubmission = async (
    submissionId: string,
    decision: 'APPROVE_PUBLISH' | 'REQUEST_CHANGES' | 'REJECT'
  ) => {
    if (!accessToken) return;
    setReviewingId(submissionId);
    try {
      let publishedTrackId: string | undefined;
      let masterAudioUrl: string | undefined;
      let audioVariants:
        | { lossless?: string; opus192?: string; opus128?: string; opus64?: string }
        | undefined;
      let transcodedFormatsCount = 0;

      // Dès que l'Admin valide la publication, encoder et organiser automatiquement les 3 variantes OPUS 192/128/64
      if (decision === 'APPROVE_PUBLISH') {
        const targetSub = submissions.find((s) => s.id === submissionId);
        if (targetSub?.audioUrl) {
          publishedTrackId = `t-${Date.now()}`;
          masterAudioUrl = targetSub.audioUrl;
          onToast(
            'Encodage multi-débits en cours',
            `Création automatique des versions OPUS 192 / 128 / 64 kbps pour « ${targetSub.title} »...`
          );
          const encoded = await transcodeRemoteAudioUrlAndUploadVariants(
            targetSub.audioUrl,
            publishedTrackId
          );
          transcodedFormatsCount = encoded.transcodedCount;
          audioVariants = {
            lossless: encoded.lossless,
            ...(encoded.opus192 ? { opus192: encoded.opus192 } : {}),
            ...(encoded.opus128 ? { opus128: encoded.opus128 } : {}),
            ...(encoded.opus64 ? { opus64: encoded.opus64 } : {}),
          };
        }
      }

      const res = await fetch(
        `/api/admin/partner-submissions/${encodeURIComponent(submissionId)}/review`,
        {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            decision,
            reviewNote: (reviewNotesById[submissionId] || '').trim() || undefined,
            ...(publishedTrackId ? { publishedTrackId } : {}),
            ...(masterAudioUrl ? { masterAudioUrl } : {}),
            ...(audioVariants ? { audioVariants } : {}),
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        submission?: AdminSubmissionItem;
        message?: string;
      };
      if (!res.ok || !data.submission) {
        onToast('Erreur validation', data.message || 'Impossible de traiter cette soumission.');
        return;
      }
      setSubmissions((prev) => prev.map((s) => (s.id === submissionId ? data.submission! : s)));
      if (decision === 'APPROVE_PUBLISH') {
        await onRefreshCatalog?.();
        onToast(
          'Œuvre publiée sur Drop',
          transcodedFormatsCount > 0
            ? `« ${data.submission.title} » est en ligne avec ses ${transcodedFormatsCount} formats OPUS + Master organisés automatiquement.`
            : `« ${data.submission.title} » (${data.submission.artist}) est désormais en ligne avec tous ses compteurs à zéro.`
        );
      } else if (decision === 'REQUEST_CHANGES') {
        onToast('Modifications demandées', `Retour envoyé à ${data.submission.artist}.`);
      } else {
        onToast('Soumission refusée', `Décision enregistrée pour « ${data.submission.title} ».`);
      }
    } finally {
      setReviewingId(null);
    }
  };

  const handleSendAdminReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !selectedChatPortalId || !chatReplyText.trim()) return;
    setSendingReply(true);
    try {
      const res = await fetch(
        `/api/admin/partner-portals/${encodeURIComponent(selectedChatPortalId)}/messages`,
        {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            category: chatReplyCategory,
            messageText: chatReplyText.trim(),
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as { message?: AdminPartnerMessageItem };
        if (data.message) {
          setChatMessages((prev) => [...prev, data.message!]);
        }
        setChatReplyText('');
      }
    } finally {
      setSendingReply(false);
    }
  };

  const pendingSubmissionsCount = useMemo(
    () => submissions.filter((s) => s.status === 'PENDING_REVIEW' || s.status === 'IN_REVIEW').length,
    [submissions]
  );

  const filteredPortals = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return portals;
    return portals.filter(
      (p) =>
        p.entityName.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        (p.contactEmail || '').toLowerCase().includes(q)
    );
  }, [portals, searchTerm]);

  const filteredSubmissions = useMemo(() => {
    if (submissionFilter === 'ALL') return submissions;
    return submissions.filter((s) => s.status === submissionFilter);
  }, [submissions, submissionFilter]);

  const selectedChatPortal = portals.find((p) => p.id === selectedChatPortalId) || null;
  const portalById = useMemo(() => {
    const map = new Map<string, AdminPartnerPortalItem>();
    portals.forEach((p) => map.set(p.id, p));
    return map;
  }, [portals]);

  return (
    <div className="flex flex-col gap-4 w-full text-xs">
      {/* En-tête Studio Portails Partenaires */}
      <div className="rounded-2xl bg-[#0D1017] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#DE1B34]/25 to-sky-500/20 border border-sky-400/35 flex items-center justify-center text-sky-300 shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                Drop Business — Portails Privés Artistes, Labels &amp; Pros
              </h2>
              <DropVerifiedBlueBadge size={16} />
            </div>
            <p className="text-[11px] text-[#A3A9BA]">
              Créez un lien <code className="text-sky-300">/studio/nom-artiste</code> protégé par mot de passe : suivi 100% réel des œuvres, revenus FCFA, dépôt d&apos;œuvres &amp; chat direct.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[#F8FAFC] font-semibold cursor-pointer transition min-h-[38px]"
            aria-label="Actualiser les portails et soumissions"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('PORTALS');
              setShowCreateForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] text-white font-extrabold cursor-pointer transition shadow-lg shadow-[#DE1B34]/25 min-h-[38px]"
          >
            <Plus className="w-4 h-4" />
            <span>Créer un Portail Privé</span>
          </button>
        </div>
      </div>

      {/* Carte récapitulative des accès fraîchement créés / réinitialisés */}
      {justCreatedCredentials && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl bg-emerald-500/10 border border-emerald-400/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-emerald-300 font-extrabold text-xs">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Accès sécurisé prêt à transmettre à {justCreatedCredentials.entityName}</span>
            </div>
            <p className="text-[11px] text-[#F8FAFC] break-all">
              Lien privé : <strong className="text-sky-300">{justCreatedCredentials.url}</strong>
            </p>
            <p className="text-[11px] text-[#F8FAFC]">
              Mot de passe :{' '}
              <code className="px-2 py-0.5 rounded bg-black/40 border border-white/15 text-amber-300 font-bold">
                {justCreatedCredentials.password}
              </code>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                void handleCopyText(
                  'just-created-pack',
                  `Portail Officiel DROP — ${justCreatedCredentials.entityName}\nLien sécurisé : ${justCreatedCredentials.url}\nMot de passe : ${justCreatedCredentials.password}`,
                  'Pack lien + mot de passe'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#080A0F] font-extrabold cursor-pointer transition"
            >
              {copiedId === 'just-created-pack' ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>Copier Lien + Mot de passe</span>
            </button>
            <button
              type="button"
              onClick={() => setJustCreatedCredentials(null)}
              className="px-2.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-[#A3A9BA] hover:text-white cursor-pointer"
              aria-label="Fermer l’encart d’identifiants"
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      {/* Sous-onglets de pilotage */}
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Gestion Portails Partenaires">
        {(
          [
            {
              id: 'PORTALS' as const,
              label: `Portails Privés (${portals.length})`,
              icon: Lock,
            },
            {
              id: 'SUBMISSIONS' as const,
              label: `Œuvres Soumises (${submissions.length})`,
              badge: pendingSubmissionsCount > 0 ? `${pendingSubmissionsCount} à valider` : undefined,
              icon: UploadCloud,
            },
            {
              id: 'CHAT' as const,
              label: 'Messagerie Directe',
              icon: MessageSquare,
            },
            {
              id: 'REPORTS' as const,
              label: `Signalements (${abuseReports.length})`,
              badge:
                abuseReports.filter((r) => r.status === 'OPEN' || r.status === 'UNDER_REVIEW')
                  .length > 0
                  ? `${abuseReports.filter((r) => r.status === 'OPEN' || r.status === 'UNDER_REVIEW').length} ouverts`
                  : undefined,
              icon: Flag,
            },
            {
              id: 'BUGADA' as const,
              label: 'Portail Exclusif BUGADA (/bugada)',
              icon: Landmark,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer transition min-h-[40px] ${
                active
                  ? 'bg-[#DE1B34]/20 border-[#DE1B34]/60 text-white shadow-md shadow-[#DE1B34]/15'
                  : 'bg-[#0D1017] border-white/10 text-[#A3A9BA] hover:text-white hover:border-white/25'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {'badge' in tab && tab.badge && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-[#080A0F] text-[10px] font-extrabold">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1 : PORTAILS PRIVÉS (/studio/:slug)                               */}
      {/* ===================================================================== */}
      {subTab === 'PORTALS' && (
        <div className="space-y-4">
          {showCreateForm && (
            <form
              onSubmit={handleCreatePortal}
              className="rounded-2xl bg-[#0D1017] border border-sky-400/35 p-4 sm:p-5 space-y-4 shadow-xl"
            >
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                <h3 className="text-sm font-extrabold text-[#F8FAFC] flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-sky-400" />
                  <span>Nouveau Portail Protégé par Mot de Passe</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="text-[11px] text-[#A3A9BA] hover:text-white cursor-pointer"
                >
                  Annuler
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold text-[#D3D8E6]">
                    Nom Artiste / Label / Maison de Disque *
                  </span>
                  <input
                    type="text"
                    required
                    value={entityName}
                    onChange={(e) => setEntityName(e.target.value)}
                    placeholder="Ex: Direct Prod, Eboloko, Famous Records..."
                    className="w-full px-3 py-2.5 rounded-xl bg-[#07090E] border border-white/15 text-white placeholder-[#687086] focus:outline-none focus:border-sky-400"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold text-[#D3D8E6]">Type de compte *</span>
                  <select
                    value={entityType}
                    onChange={(e) => setEntityType(e.target.value as PartnerEntityType)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#07090E] border border-white/15 text-white focus:outline-none focus:border-sky-400"
                  >
                    <optgroup label="Créateurs & Producteurs Phonographiques">
                      <option value="ARTIST">Artiste Indépendant</option>
                      <option value="LABEL">Label Officiel</option>
                      <option value="RECORD_HOUSE">Maison de Disque</option>
                    </optgroup>
                    <optgroup label="Métiers Créatifs & Techniques (Réseau Pro)">
                      <option value="DIRECTOR">Réalisateur Clip</option>
                      <option value="SOUND_ENGINEER">Ingénieur Son (Mix &amp; Master)</option>
                      <option value="RECORDING_STUDIO">Studio d’Enregistrement</option>
                      <option value="BEATMAKER">Beatmaker / Producteur</option>
                      <option value="COLORIST">Coloriste / Étalonneur</option>
                      <option value="CAMERAMAN">Cadreur / Chef Opérateur (DOP)</option>
                      <option value="PHOTOGRAPHER">Photographe &amp; Cover</option>
                      <option value="PROMOTER">Promoteur / Booking &amp; RP</option>
                      <option value="CHOREOGRAPHER">Chorégraphe &amp; Scène</option>
                    </optgroup>
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold text-[#D3D8E6]">
                    Slug du lien (/studio/...)
                  </span>
                  <input
                    type="text"
                    value={customSlug}
                    onChange={(e) => setCustomSlug(e.target.value)}
                    placeholder={slugPreview(entityName) || 'auto-genere'}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#07090E] border border-white/15 text-sky-300 placeholder-[#687086] focus:outline-none focus:border-sky-400"
                  />
                </label>

                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-[#D3D8E6] block">
                    Mot de passe du portail *
                  </span>
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full px-3 py-2.5 pr-9 rounded-xl bg-[#07090E] border border-white/15 text-amber-300 font-mono font-bold focus:outline-none focus:border-sky-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#A3A9BA] hover:text-white cursor-pointer"
                        aria-label={showNewPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPassword(generateStrongPartnerPassword())}
                      className="px-2.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-[#D3D8E6] font-semibold cursor-pointer shrink-0"
                      title="Générer un mot de passe fort"
                    >
                      Générer
                    </button>
                  </div>
                </div>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold text-[#D3D8E6]">
                    Email de contact (optionnel)
                  </span>
                  <input
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="contact@label.ga"
                    className="w-full px-3 py-2.5 rounded-xl bg-[#07090E] border border-white/15 text-white placeholder-[#687086] focus:outline-none focus:border-sky-400"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold text-[#D3D8E6]">
                    Part Royalties Partenaire (%)
                  </span>
                  <input
                    type="number"
                    min={10}
                    max={95}
                    value={royaltySplitPct}
                    onChange={(e) => setRoyaltySplitPct(Number(e.target.value) || 60)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#07090E] border border-white/15 text-white focus:outline-none focus:border-sky-400"
                  />
                </label>
              </div>

              <PartnerLogoUploader
                currentLogoUrl={newLogoDataUrl}
                entityName={entityName || 'Nouveau portail'}
                compact
                onCompressedLogoReady={(res) => {
                  setNewLogoDataUrl(res ? res.dataUrl : null);
                }}
              />

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                <p className="text-[11px] text-[#A3A9BA]">
                  URL finale :{' '}
                  <code className="text-sky-300">
                    {origin}/studio/{slugPreview(customSlug || entityName) || 'mon-portail'}
                  </code>
                </p>
                {createError && (
                  <p role="alert" className="text-xs font-bold text-rose-400">
                    {createError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] disabled:opacity-60 text-white font-extrabold cursor-pointer transition"
                >
                  {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  <span>Générer le lien sécurisé</span>
                </button>
              </div>
            </form>
          )}

          {/* Demandes de réinitialisation mot de passe en attente */}
          {passwordResetRequests.some((r) => r.status === 'PENDING') && (
            <div className="rounded-2xl bg-amber-500/10 border border-amber-400/35 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <span>
                    Demandes de réinitialisation mot de passe en attente (
                    {passwordResetRequests.filter((r) => r.status === 'PENDING').length})
                  </span>
                </h3>
              </div>
              <div className="space-y-2">
                {passwordResetRequests
                  .filter((r) => r.status === 'PENDING')
                  .map((reqItem) => (
                    <div
                      key={reqItem.id}
                      className="p-3 rounded-xl bg-[#07090E] border border-white/10 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <strong className="text-xs text-white">{reqItem.entityName}</strong>
                          <code className="text-[10.5px] text-sky-300">/studio/{reqItem.portalSlug}</code>
                          <span className="text-[10px] font-mono text-[#8A93A8]">
                            {new Date(reqItem.createdAtIso).toLocaleString('fr-FR')}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#CBD5E1]">
                          Contact demandeur : <strong className="text-emerald-300">{reqItem.requesterContact}</strong>
                          {reqItem.reasonNote ? ` — ${reqItem.reasonNote}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={resolvingResetId === reqItem.id}
                          onClick={() => void handleResolvePasswordReset(reqItem, 'RESOLVED')}
                          className="min-h-[36px] px-3 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#07090F] text-[11px] font-extrabold cursor-pointer"
                        >
                          {resolvingResetId === reqItem.id
                            ? 'Génération...'
                            : 'Réinitialiser & générer MDP'}
                        </button>
                        <button
                          type="button"
                          disabled={resolvingResetId === reqItem.id}
                          onClick={() => void handleResolvePasswordReset(reqItem, 'DISMISSED')}
                          className="min-h-[36px] px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[#A3A9BA] text-[11px] font-semibold cursor-pointer"
                        >
                          Ignorer
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Barre de recherche */}
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-[#A3A9BA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Rechercher un artiste, label ou slug..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#0D1017] border border-white/10 text-white placeholder-[#687086] focus:outline-none focus:border-sky-400"
            />
          </div>

          {loading ? (
            <div className="p-10 rounded-2xl bg-[#0D1017] border border-white/10 flex items-center justify-center gap-2 text-[#A3A9BA]">
              <Loader2 className="w-4 h-4 animate-spin text-[#DE1B34]" />
              <span>Chargement des portails partenaires...</span>
            </div>
          ) : filteredPortals.length === 0 ? (
            <div className="p-10 rounded-2xl bg-[#0D1017] border border-dashed border-white/15 text-center space-y-2">
              <Building2 className="w-8 h-8 text-[#687086] mx-auto" />
              <p className="text-sm font-bold text-[#F8FAFC]">Aucun portail partenaire configuré</p>
              <p className="text-xs text-[#A3A9BA]">
                Cliquez sur « Créer un Portail Privé » pour générer le lien dédié d&apos;un artiste, d&apos;un label ou d&apos;une maison de disque.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {filteredPortals.map((portal) => {
                const portalUrl = `${origin}/studio/${portal.slug}`;
                const portalSubsCount = submissions.filter((s) => s.portalId === portal.id).length;
                const pendingCount = submissions.filter(
                  (s) => s.portalId === portal.id && s.status === 'PENDING_REVIEW'
                ).length;

                return (
                  <div
                    key={portal.id}
                    className="rounded-2xl bg-[#0D1017] border border-white/10 p-4 flex flex-col justify-between gap-3 hover:border-white/20 transition"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <PartnerLogoAvatar
                            logoUrl={portal.logoUrl}
                            entityName={portal.entityName}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h4 className="text-sm font-extrabold text-[#F8FAFC] truncate">
                                {portal.entityName}
                              </h4>
                            {(portal.entityType === 'ARTIST' || portal.blueBadgeVerified) && (
                              <DropVerifiedBlueBadge size={15} />
                            )}
                            {(portal.proPlanTier === 'PRO_MONTHLY' || portal.proPlanTier === 'PRO_ANNUAL') && (
                              <DropProDBadge size={16} />
                            )}
                            <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 text-[10px] font-bold">
                              {ENTITY_LABELS[portal.entityType]}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#A3A9BA] truncate mt-0.5">
                            {portal.contactEmail || 'Aucun email'} • Part royalties :{' '}
                            <strong className="text-emerald-300">{portal.royaltySplitPct}%</strong>
                          </p>
                          </div>
                        </div>

                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 ${
                            portal.isActive
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
                              : 'bg-rose-500/15 text-rose-300 border-rose-400/35'
                          }`}
                        >
                          {portal.isActive ? 'ACTIF' : 'SUSPENDU'}
                        </span>
                      </div>

                      {/* Lien privé protégé */}
                      <div className="p-2.5 rounded-xl bg-[#07090E] border border-white/10 flex items-center justify-between gap-2">
                        <code className="text-[11px] text-sky-300 truncate">{portalUrl}</code>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleCopyText(portal.id, portalUrl, 'Lien privé')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white text-[11px] font-bold cursor-pointer"
                          >
                            {copiedId === portal.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedId === portal.id ? 'Copié' : 'Copier'}</span>
                          </button>
                          <a
                            href={`/studio/${encodeURIComponent(portal.slug)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center p-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 transition"
                            aria-label={`Ouvrir le portail ${portal.entityName} dans un nouvel onglet`}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>

                      {/* Métriques du portail */}
                      <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-[#A3A9BA]">
                        <span>
                          Soumissions : <strong className="text-white">{portalSubsCount}</strong>
                        </span>
                        {pendingCount > 0 && (
                          <span className="text-amber-300 font-bold">
                            ({pendingCount} à valider)
                          </span>
                        )}
                        <span>•</span>
                        <span>
                          Dernière connexion :{' '}
                          <strong className="text-white">
                            {portal.lastLoginAtIso
                              ? new Date(portal.lastLoginAtIso).toLocaleString('fr-FR')
                              : 'Jamais connecté'}
                          </strong>
                        </span>
                      </div>
                    </div>

                    {/* Réinitialisation mot de passe inline */}
                    {resetPwdPortalId === portal.id && (
                      <div className="p-2.5 rounded-xl bg-amber-400/10 border border-amber-400/35 flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={resetPwdValue}
                          onChange={(e) => setResetPwdValue(e.target.value)}
                          placeholder="Nouveau mot de passe (min 6 car.)"
                          className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg bg-[#07090E] border border-white/15 text-amber-300 font-mono text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setResetPwdValue(generateStrongPartnerPassword())}
                          className="px-2 py-1.5 rounded-lg bg-white/10 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Aléatoire
                        </button>
                        <button
                          type="button"
                          disabled={updatingPortalId === portal.id}
                          onClick={() => void handleSaveResetPassword(portal.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-400 text-[#080A0F] font-extrabold text-[11px] cursor-pointer"
                        >
                          Enregistrer
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetPwdPortalId(null);
                            setResetPwdValue('');
                          }}
                          className="px-2 py-1.5 text-[11px] text-[#A3A9BA] hover:text-white cursor-pointer"
                        >
                          Annuler
                        </button>
                      </div>
                    )}

                    {/* Actions du portail */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedChatPortalId(portal.id);
                            setSubTab('CHAT');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[#F8FAFC] font-semibold cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
                          <span>Discuter</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDossierPortal(portal)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 border border-sky-400/30 text-sky-300 font-semibold cursor-pointer"
                        >
                          <FileSearch className="w-3.5 h-3.5" />
                          <span>Dossier &amp; Reprise</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetPwdPortalId(portal.id);
                            setResetPwdValue(generateStrongPartnerPassword());
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-amber-300 font-semibold cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Nouveau mot de passe</span>
                        </button>
                        <select
                          value={portal.proPlanTier || 'FREE'}
                          disabled={updatingPortalId === portal.id}
                          onChange={(e) =>
                            void handleUpdateProPlanTier(
                              portal,
                              e.target.value as 'FREE' | 'PRO_MONTHLY' | 'PRO_ANNUAL'
                            )
                          }
                          aria-label={`Abonnement Pro de ${portal.entityName}`}
                          className="px-2.5 py-1.5 rounded-lg bg-[#07090E] border border-white/15 text-[#F8FAFC] text-[11px] font-semibold cursor-pointer"
                        >
                          <option value="FREE">Gratuit (Base)</option>
                          <option value="PRO_MONTHLY">Pro Mensuel (Badge D)</option>
                          <option value="PRO_ANNUAL">Pro Annuel (Badge D)</option>
                        </select>
                      </div>

                      <button
                        type="button"
                        disabled={updatingPortalId === portal.id}
                        onClick={() => void handleTogglePortalActive(portal)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                          portal.isActive
                            ? 'bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/30 text-rose-300'
                            : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/35 text-emerald-300'
                        }`}
                      >
                        {portal.isActive ? 'Suspendre accès' : 'Réactiver accès'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2 : ŒUVRES SOUMISES PAR LES ARTISTES & LABELS                     */}
      {/* ===================================================================== */}
      {subTab === 'SUBMISSIONS' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'ALL', label: `Toutes (${submissions.length})` },
                { id: 'PENDING_REVIEW', label: `En attente (${pendingSubmissionsCount})` },
                { id: 'CHANGES_REQUESTED', label: 'Modifications demandées' },
                { id: 'APPROVED_PUBLISHED', label: 'Publiées sur DROP' },
                { id: 'REJECTED', label: 'Refusées' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSubmissionFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer transition ${
                  submissionFilter === f.id
                    ? 'bg-sky-500/20 border-sky-400/50 text-white'
                    : 'bg-[#0D1017] border-white/10 text-[#A3A9BA] hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredSubmissions.length === 0 ? (
            <div className="p-10 rounded-2xl bg-[#0D1017] border border-dashed border-white/15 text-center space-y-2">
              <FileAudio className="w-8 h-8 text-[#687086] mx-auto" />
              <p className="text-sm font-bold text-[#F8FAFC]">Aucune œuvre dans cette file</p>
              <p className="text-xs text-[#A3A9BA]">
                Dès qu&apos;un artiste ou label soumet un titre depuis son portail <code className="text-sky-300">/studio/:slug</code>, il apparaît ici avec toutes ses métadonnées DROP et son calage Drop.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredSubmissions.map((sub) => {
                const statusMeta =
                  SUBMISSION_STATUS_META[sub.status] || SUBMISSION_STATUS_META.PENDING_REVIEW;
                const portal = portalById.get(sub.portalId);
                const isDropPlaying = previewPlayingKey === `${sub.id}:DROP`;
                const isFullPlaying = previewPlayingKey === `${sub.id}:FULL`;

                return (
                  <article
                    key={sub.id}
                    className="rounded-2xl bg-[#0D1017] border border-white/10 p-4 space-y-3 shadow-lg"
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-16 h-16 rounded-xl overflow-hidden border border-white/15 shrink-0 bg-[#07090E]">
                          <CoverArtwork
                            coverUrl={sub.coverUrl}
                            artworkType="creative_yellow"
                            title={sub.title}
                            artist={sub.artist}
                          />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm font-extrabold text-[#F8FAFC]">{sub.title}</h4>
                            {sub.isPriorityQueue && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#DE1B34]/15 text-[#FF8C9B] border border-[#DE1B34]/40">
                                <DropProDBadge size={12} />
                                <span>Prioritaire Pro</span>
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label}
                            </span>
                          </div>
                          <p className="text-xs text-[#D3D8E6]">
                            <strong>{sub.artist}</strong>
                            {sub.featuringArtists.length > 0 && (
                              <span className="text-[#A3A9BA]">
                                {' '}
                                feat. {sub.featuringArtists.join(', ')} ({sub.featuringSplitMode.replace('_', '/')})
                              </span>
                            )}{' '}
                            • Album : <span className="text-[#A3A9BA]">{sub.album}</span> • Genre :{' '}
                            <span className="text-amber-300 font-semibold">{sub.category}</span>
                          </p>
                          <p className="text-[11px] text-[#A3A9BA]">
                            Portail émetteur :{' '}
                            <strong className="text-sky-300">
                              {portal ? `${portal.entityName} (/studio/${portal.slug})` : sub.labelName}
                            </strong>{' '}
                            • Soumis le {new Date(sub.submittedAtIso).toLocaleString('fr-FR')}
                          </p>
                        </div>
                      </div>

                      {/* Contrôles pré-écoute audio & Drop exact */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleSubmissionPreview(sub, 'DROP')}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer transition ${
                            isDropPlaying
                              ? 'bg-[#DE1B34] border-[#DE1B34] text-white'
                              : 'bg-[#DE1B34]/15 border-[#DE1B34]/45 text-[#FF7A8C] hover:bg-[#DE1B34]/25'
                          }`}
                        >
                          {isDropPlaying ? (
                            <Square className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                          <span>
                            Drop {formatSecondsMmSs(sub.dropStart)} →{' '}
                            {formatSecondsMmSs(sub.dropStart + sub.dropDuration)}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleSubmissionPreview(sub, 'FULL')}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition ${
                            isFullPlaying
                              ? 'bg-sky-500 border-sky-400 text-[#080A0F]'
                              : 'bg-white/5 border-white/15 text-[#F8FAFC] hover:bg-white/10'
                          }`}
                        >
                          {isFullPlaying ? (
                            <Square className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                          <span>Titre entier ({formatSecondsMmSs(sub.duration)})</span>
                        </button>
                      </div>
                    </div>

                    {/* Métadonnées complètes BUGADA & Mastering */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-xl bg-[#07090E] border border-white/[0.07] text-[11px]">
                      <div>
                        <span className="text-[#687086] block">Label &amp; Copyright</span>
                        <strong className="text-[#F8FAFC]">{sub.labelName}</strong>
                      </div>
                      <div>
                        <span className="text-[#687086] block">Beatmaker / Prod.</span>
                        <strong className="text-[#F8FAFC]">{sub.beatmakerName}</strong>
                      </div>
                      <div>
                        <span className="text-[#687086] block">Ingé Son / Mix / Master</span>
                        <strong className="text-[#F8FAFC]">
                          {sub.soundEngineerName} / {sub.mixingEngineerName} / {sub.masteringEngineerName}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#687086] block">Signal &amp; Paroles</span>
                        <strong className="text-[#F8FAFC]">
                          {sub.audioCodec} • {sub.lufsMasterLevel} LUFS • {sub.bpm} BPM • {sub.lyrics.length} lignes
                        </strong>
                      </div>
                    </div>

                    {sub.artistNotes && (
                      <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-400/25 text-[11px] text-sky-100">
                        <strong>Note de l&apos;artiste / label :</strong> {sub.artistNotes}
                      </div>
                    )}

                    {/* Zone de décision Admin */}
                    {sub.status !== 'APPROVED_PUBLISHED' ? (
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-white/10">
                        <input
                          type="text"
                          value={reviewNotesById[sub.id] ?? sub.adminReviewNote ?? ''}
                          onChange={(e) =>
                            setReviewNotesById((prev) => ({ ...prev, [sub.id]: e.target.value }))
                          }
                          placeholder="Note Admin optionnelle (ex: Master validé, ou raison de modification)..."
                          className="flex-1 px-3 py-2 rounded-xl bg-[#07090E] border border-white/15 text-white placeholder-[#687086] focus:outline-none focus:border-sky-400"
                        />
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={reviewingId === sub.id}
                            onClick={() => void handleReviewSubmission(sub.id, 'APPROVE_PUBLISH')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#080A0F] font-extrabold cursor-pointer transition"
                          >
                            {reviewingId === sub.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            <span>Approuver &amp; Publier sur DROP</span>
                          </button>
                          <button
                            type="button"
                            disabled={reviewingId === sub.id}
                            onClick={() => void handleReviewSubmission(sub.id, 'REQUEST_CHANGES')}
                            className="px-3 py-2 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-amber-300 font-bold cursor-pointer transition"
                          >
                            Demander modifs
                          </button>
                          <button
                            type="button"
                            disabled={reviewingId === sub.id}
                            onClick={() => void handleReviewSubmission(sub.id, 'REJECT')}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 font-bold cursor-pointer transition"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Refuser</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-[11px] text-emerald-300 pt-2 border-t border-white/10">
                        <span className="inline-flex items-center gap-1.5 font-bold">
                          <CheckCircle2 className="w-4 h-4" />
                          Publiée en direct sur DROP (ID piste : {sub.publishedTrackId})
                        </span>
                        {sub.adminReviewNote && (
                          <span className="text-[#A3A9BA]">Note : {sub.adminReviewNote}</span>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3 : MESSAGERIE DIRECTE ARTISTES & LABELS <-> ADMINS DROP          */}
      {/* ===================================================================== */}
      {subTab === 'CHAT' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[460px]">
          {/* Colonne gauche : sélection du partenaire */}
          <div className="lg:col-span-4 rounded-2xl bg-[#0D1017] border border-white/10 p-3 space-y-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#A3A9BA] px-1">
              Canaux Partenaires ({portals.length})
            </h3>
            {portals.length === 0 ? (
              <p className="text-xs text-[#687086] p-3">Créez d&apos;abord un portail partenaire.</p>
            ) : (
              <div className="space-y-1.5 max-h-[400px] overflow-y-auto pr-1">
                {portals.map((p) => {
                  const selected = p.id === selectedChatPortalId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedChatPortalId(p.id)}
                      className={`w-full text-left p-3 rounded-xl border cursor-pointer transition ${
                        selected
                          ? 'bg-sky-500/15 border-sky-400/50 text-white'
                          : 'bg-[#07090E] border-white/5 text-[#A3A9BA] hover:border-white/20 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-xs truncate">{p.entityName}</span>
                        <span className="text-[10px] text-sky-300 shrink-0">
                          {ENTITY_LABELS[p.entityType]}
                        </span>
                      </div>
                      <span className="text-[10px] text-[#687086] block truncate">
                        /studio/{p.slug}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Colonne droite : fil de discussion */}
          <div className="lg:col-span-8 rounded-2xl bg-[#0D1017] border border-white/10 p-4 flex flex-col justify-between gap-3">
            {!selectedChatPortal ? (
              <div className="flex-1 flex items-center justify-center text-[#A3A9BA]">
                Sélectionnez un artiste ou label pour consulter et répondre à ses messages.
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h4 className="text-sm font-extrabold text-white">
                        {selectedChatPortal.entityName}
                      </h4>
                      {(selectedChatPortal.entityType === 'ARTIST' ||
                        selectedChatPortal.blueBadgeVerified) && (
                        <DropVerifiedBlueBadge size={15} />
                      )}
                      {(selectedChatPortal.proPlanTier === 'PRO_MONTHLY' ||
                        selectedChatPortal.proPlanTier === 'PRO_ANNUAL') && (
                        <DropProDBadge size={16} />
                      )}
                    </div>
                    <p className="text-[11px] text-[#A3A9BA]">
                      Canal direct chiffré • /studio/{selectedChatPortal.slug}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadChatMessages(selectedChatPortal.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-[#F8FAFC] cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${chatLoading ? 'animate-spin' : ''}`} />
                    <span>Actualiser</span>
                  </button>
                </div>

                <div className="flex-1 max-h-[320px] overflow-y-auto space-y-2.5 pr-1">
                  {chatLoading ? (
                    <div className="py-10 flex items-center justify-center gap-2 text-[#A3A9BA]">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Chargement de la conversation...</span>
                    </div>
                  ) : chatMessages.length === 0 ? (
                    <div className="py-10 text-center text-[#687086]">
                      Aucun message échangé pour le moment. Envoyez un message de bienvenue à ce partenaire.
                    </div>
                  ) : (
                    chatMessages.map((m) => {
                      const isAdminMsg = m.senderRole === 'ADMIN';
                      return (
                        <div
                          key={m.id}
                          className={`flex flex-col ${isAdminMsg ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 border ${
                              isAdminMsg
                                ? 'bg-sky-500/15 border-sky-400/35 text-white'
                                : 'bg-[#141925] border-white/10 text-[#F8FAFC]'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 text-[10px] mb-1">
                              <strong className={isAdminMsg ? 'text-sky-300' : 'text-amber-300'}>
                                {m.senderName}
                              </strong>
                              {isAdminMsg && <DropVerifiedBlueBadge size={12} />}
                              <span className="px-1.5 py-0.2 rounded bg-white/10 text-[#A3A9BA]">
                                {m.category}
                              </span>
                              <time
                                dateTime={m.createdAtIso}
                                title={new Date(m.createdAtIso).toLocaleString('fr-FR')}
                                className="text-[#8A93A8] tabular-nums"
                              >
                                {new Date(m.createdAtIso).toLocaleString('fr-FR', {
                                  day: '2-digit',
                                  month: '2-digit',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </time>
                            </div>
                            <p className="text-xs leading-relaxed whitespace-pre-wrap">
                              {m.messageText}
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <form
                  onSubmit={handleSendAdminReply}
                  className="pt-3 border-t border-white/10 flex flex-col sm:flex-row gap-2"
                >
                  <select
                    value={chatReplyCategory}
                    onChange={(e) =>
                      setChatReplyCategory(
                        e.target.value as 'GENERAL' | 'SUBMISSION' | 'ROYALTIES' | 'RIGHTS' | 'TECHNICAL'
                      )
                    }
                    aria-label="Catégorie du message"
                    className="px-2.5 py-2.5 rounded-xl bg-[#07090E] border border-white/15 text-[#D3D8E6] text-xs"
                  >
                    <option value="GENERAL">Assistance générale</option>
                    <option value="SUBMISSION">Validation œuvre</option>
                    <option value="ROYALTIES">Royalties &amp; FCFA</option>
                    <option value="RIGHTS">Droits &amp; BUGADA</option>
                    <option value="TECHNICAL">Support technique</option>
                  </select>
                  <input
                    type="text"
                    value={chatReplyText}
                    onChange={(e) => setChatReplyText(e.target.value)}
                    placeholder={`Répondre à ${selectedChatPortal.entityName}...`}
                    className="flex-1 px-3 py-2.5 rounded-xl bg-[#07090E] border border-white/15 text-white placeholder-[#687086] focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="submit"
                    disabled={sendingReply || !chatReplyText.trim()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] disabled:opacity-50 text-white font-extrabold cursor-pointer transition"
                  >
                    {sendingReply ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>Envoyer</span>
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {subTab === 'REPORTS' && (
        <div className="space-y-3">
          {abuseReports.length === 0 ? (
            <div className="p-10 rounded-2xl bg-[#0D1017] border border-dashed border-white/15 text-center space-y-2">
              <ShieldCheck className="w-8 h-8 text-emerald-400 mx-auto" />
              <p className="text-sm font-bold text-[#F8FAFC]">Aucun signalement d&apos;abus en attente</p>
              <p className="text-xs text-[#A3A9BA]">
                Tout signalement soumis depuis un profil Pro, une démo 30s ou un chat de collaboration apparaît ici en temps réel.
              </p>
            </div>
          ) : (
            abuseReports.map((rep) => {
              const isOpen = rep.status === 'OPEN' || rep.status === 'UNDER_REVIEW';
              return (
                <article
                  key={rep.id}
                  className={`rounded-2xl bg-[#0D1017] border p-4 space-y-3 ${
                    isOpen ? 'border-rose-500/40' : 'border-white/10'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/35 text-rose-300 text-[10px] font-extrabold">
                          {rep.category.replace(/_/g, ' ')}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-white/10 text-[#CBD5E1] text-[10px] font-bold">
                          {rep.targetKind}
                        </span>
                        <span className="text-[10.5px] text-[#8A93A8]">
                          {new Date(rep.createdAtIso).toLocaleString('fr-FR')}
                        </span>
                      </div>
                      <h4 className="text-sm font-extrabold text-white">
                        Profil visé : <span className="text-rose-300">{rep.reportedName}</span>{' '}
                        <span className="text-xs font-normal text-[#A3A9BA]">
                          (signalé par {rep.reporterName})
                        </span>
                      </h4>
                      <p className="text-xs text-[#D3D8E6] leading-relaxed whitespace-pre-wrap">
                        {rep.details}
                      </p>
                    </div>

                    <span className="px-2.5 py-1 rounded-full bg-white/10 text-[10.5px] font-extrabold text-white shrink-0">
                      {rep.status}
                    </span>
                  </div>

                  {isOpen && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                      {rep.status === 'OPEN' && (
                        <button
                          type="button"
                          disabled={resolvingReportId === rep.id}
                          onClick={() => void handleResolveReport(rep, 'UNDER_REVIEW')}
                          className="px-3 py-1.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-amber-200 text-xs font-bold cursor-pointer"
                        >
                          Passer en examen
                        </button>
                      )}
                      {(rep.targetKind === 'DEMO' || rep.targetKind === 'REVIEW') && rep.targetRefId && (
                        <button
                          type="button"
                          disabled={resolvingReportId === rep.id}
                          onClick={() =>
                            void handleResolveReport(rep, 'RESOLVED_WARNED', {
                              hideReportedDemo: true,
                              note:
                                rep.targetKind === 'REVIEW'
                                  ? 'Avis public masqué par la modération DROP'
                                  : 'Démo retirée par la modération DROP',
                            })
                          }
                          className="px-3 py-1.5 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/40 text-orange-200 text-xs font-bold cursor-pointer"
                        >
                          {rep.targetKind === 'REVIEW'
                            ? 'Masquer l’avis signalé'
                            : 'Retirer la démo signalée'}
                        </button>
                      )}
                      {confirmSuspendReportId === rep.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={resolvingReportId === rep.id}
                            onClick={() =>
                              void handleResolveReport(rep, 'RESOLVED_SUSPENDED', {
                                suspendReportedPortal: true,
                                note: 'Portail suspendu suite à signalement vérifié',
                              })
                            }
                            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
                          >
                            Confirmer suspension de {rep.reportedName}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmSuspendReportId(null)}
                            className="px-2.5 py-1.5 text-xs text-[#94A3B8] hover:text-white cursor-pointer"
                          >
                            Annuler
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={resolvingReportId === rep.id}
                          onClick={() => setConfirmSuspendReportId(rep.id)}
                          className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-300 text-xs font-bold cursor-pointer"
                        >
                          Suspendre le portail
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={resolvingReportId === rep.id}
                        onClick={() => void handleResolveReport(rep, 'DISMISSED')}
                        className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-[#A3A9BA] text-xs font-semibold cursor-pointer"
                      >
                        Classer sans suite
                      </button>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {subTab === 'BUGADA' && <AdminBugadaAccessPanel onToast={onToast} />}

      {accessToken && (
        <AdminPortalDossierModal
          isOpen={Boolean(dossierPortal)}
          onClose={() => setDossierPortal(null)}
          accessToken={accessToken}
          portal={dossierPortal}
          allOtherPortals={portals
            .filter((p) => p.id !== dossierPortal?.id)
            .map((p) => ({ id: p.id, slug: p.slug, entityName: p.entityName }))}
          onToast={onToast}
          onMigrated={loadAll}
        />
      )}
    </div>
  );
};
