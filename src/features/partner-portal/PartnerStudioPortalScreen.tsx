import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router';
import {
  Activity,
  BarChart3,
  Briefcase,
  CheckCircle2,
  Coins,
  Download,
  Eye,
  FileAudio,
  FileText,
  Handshake,
  Heart,
  LogOut,
  MessageSquare,
  Play,
  RefreshCw,
  Send,
  Settings,
  Square,
  UploadCloud,
  Users,
  Wallet,
} from 'lucide-react';
import { CoverArtwork, DropOfficialLogo } from '../../components/CoverArtwork';
import { ThemeModeToggleButton } from '../../shared/ui/ThemeModeToggleButton';
import {
  DropCrownIcon,
  DropProDBadge,
  DropTrophyCrestIcon,
  DropVerifiedBlueBadge,
} from '../../shared/ui/PremiumIcons';
import type { PartnerRealtimeAnalyticsData } from './PartnerRealtimeAnalyticsPanel';

const PartnerAssistedUploadWorkspace = lazy(() =>
  import('./PartnerAssistedUploadWorkspace').then((m) => ({
    default: m.PartnerAssistedUploadWorkspace,
  }))
);
const PartnerRealtimeAnalyticsPanel = lazy(() =>
  import('./PartnerRealtimeAnalyticsPanel').then((m) => ({
    default: m.PartnerRealtimeAnalyticsPanel,
  }))
);
const PartnerProNetworkHub = lazy(() =>
  import('./PartnerProNetworkHub').then((m) => ({ default: m.PartnerProNetworkHub }))
);
const CreativeProStudioWorkspace = lazy(() =>
  import('./CreativeProStudioWorkspace').then((m) => ({
    default: m.CreativeProStudioWorkspace,
  }))
);
const PartnerCollaborationMatchHub = lazy(() =>
  import('./PartnerCollaborationMatchHub').then((m) => ({
    default: m.PartnerCollaborationMatchHub,
  }))
);
const ProDemoCatalogManager = lazy(() =>
  import('./ProDemoCatalogManager').then((m) => ({ default: m.ProDemoCatalogManager }))
);
const LabelRosterManager = lazy(() =>
  import('./LabelRosterManager').then((m) => ({ default: m.LabelRosterManager }))
);
const ProContractsVaultPanel = lazy(() =>
  import('./ProContractsVaultPanel').then((m) => ({ default: m.ProContractsVaultPanel }))
);
const ProPlanUpgradePanel = lazy(() =>
  import('./ProPlanUpgradePanel').then((m) => ({ default: m.ProPlanUpgradePanel }))
);
const ProPricingTermsAndLegalManager = lazy(() =>
  import('./ProPricingTermsAndLegalManager').then((m) => ({
    default: m.ProPricingTermsAndLegalManager,
  }))
);
const ProPublicProfileModal = lazy(() =>
  import('./ProPublicProfileModal').then((m) => ({ default: m.ProPublicProfileModal }))
);
import {
  PartnerLogoAvatar,
  PartnerLogoUploader,
} from './components/PartnerLogoAvatar';
import { PartnerPrivateStudioLoginCard } from './components/PartnerPrivateStudioLoginCard';
import { StudioPortalSkeleton } from '../../shared/ui/DropSkeleton';
import { usePartnerLiveStream } from './hooks/usePartnerLiveStream';
import type { ProPlanTier } from '../../shared/constants/proPlans.config';
import type {
  ProCommercialTermsConfig,
  ProLegalProfile,
  ProPricingPackageItem,
} from '../../shared/constants/proCommercialAndLegal.config';

type PortalTab =
  | 'OVERVIEW'
  | 'REALTIME'
  | 'SHOWCASE_CATALOG'
  | 'CATALOG'
  | 'ROSTER'
  | 'DROP_MATCH'
  | 'PRO_NETWORK'
  | 'CONTRACTS'
  | 'SUBMIT'
  | 'SUBMISSIONS'
  | 'FINANCES'
  | 'PRO_PLAN'
  | 'CHAT'
  | 'SETTINGS';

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

interface PartnerPublicInfo {
  slug: string;
  entityName: string;
  entityType: PartnerEntityType;
  logoUrl?: string | null;
  isActive: boolean;
}

interface PartnerDashboardResponse {
  portal: PartnerPublicInfo & {
    id: string;
    contactEmail: string | null;
    contactPhone: string | null;
    payoutOperator: string;
    payoutAccount: string | null;
    taxRegime: string;
    royaltySplitPct: number;
    bio: string | null;
    professionSpecialty?: string;
    city?: string;
    availabilityStatus?: 'AVAILABLE' | 'LIMITED' | 'BOOKED';
    minRateFcfa?: number;
    maxRateFcfa?: number;
    pricingPackages?: ProPricingPackageItem[];
    commercialTerms?: ProCommercialTermsConfig;
    legalProfile?: ProLegalProfile;
    termsAndConditions?: string;
    proPlanTier?: ProPlanTier;
    proPlanExpiresAtIso?: string | null;
    blueBadgeVerified?: boolean;
  };
  subscription?: {
    proPlanTier: ProPlanTier;
    isProActive: boolean;
    proPlanExpiresAtIso: string | null;
    hasProDBadge: boolean;
    hasBlueBadge: boolean;
  };
  realtimeAnalytics?: PartnerRealtimeAnalyticsData | null;
  matchUnreadCount?: number;
  notificationCounts?: {
    matchUnread: number;
    collabUnreadMessages: number;
    collabPendingProposals: number;
    collabTotal: number;
    supportUnreadAdmin: number;
    pendingSubmissions: number;
    totalAttention: number;
  };
  kpis: {
    publishedTracksCount: number;
    pendingSubmissionsCount: number;
    totalValidatedStreams: number;
    totalOfflineValidatedStreams: number;
    totalLikes: number;
    totalLoops: number;
    totalRecommendations: number;
    totalListenSeconds: number;
    avgRetentionPct: number;
    estimatedGrossRevenueFcfa: number;
    estimatedNetRoyaltiesFcfa: number;
    withdrawnFcfa: number;
    availableBalanceFcfa: number;
    rateFcfaPerStream: number;
    nextCertName: string;
    nextCertThreshold: number;
    nextCertProgressPct: number;
  };
  tracks: {
    id: string;
    title: string;
    artist: string;
    featuringArtists: string[];
    album: string;
    category: string;
    labelName: string;
    cover: string;
    audioUrl?: string;
    duration: number;
    dropStart: number;
    dropDuration: number;
    bpm: number;
    lufsMasterLevel: number;
    audioCodec: string;
    beatmakerName: string;
    soundEngineerName: string;
    lyricistName: string;
    dropContentId: string;
    realPlays: number;
    offlineValidatedPlays: number;
    likesCount: number;
    loopPlaysCount: number;
    recommendationsCount: number;
    totalListenSeconds: number;
    avgRetentionPct: number;
    grossRevenueFcfa: number;
    netPartnerRevenueFcfa: number;
  }[];
  submissions: {
    id: string;
    title: string;
    artist: string;
    album: string;
    category: string;
    dropStart: number;
    dropDuration: number;
    status: string;
    adminReviewNote: string | null;
    publishedTrackId: string | null;
    submittedAtIso: string;
  }[];
  messages: {
    id: string;
    senderRole: 'PARTNER' | 'ADMIN';
    senderName: string;
    category: string;
    messageText: string;
    createdAtIso: string;
  }[];
  payouts: {
    id: string;
    amountFcfa: number;
    payoutOperator: string;
    payoutAccount: string;
    status: string;
    adminNote: string | null;
    requestedAtIso: string;
  }[];
}

const ENTITY_TYPE_LABELS: Record<PartnerEntityType, string> = {
  ARTIST: 'Artiste Certifié',
  LABEL: 'Label Officiel',
  RECORD_HOUSE: 'Maison de Disque',
  DIRECTOR: 'Réalisateur Clip',
  SOUND_ENGINEER: 'Ingénieur Son (Mix & Master)',
  RECORDING_STUDIO: 'Studio d’Enregistrement',
  BEATMAKER: 'Beatmaker / Producteur',
  COLORIST: 'Coloriste / Étalonneur',
  CAMERAMAN: 'Cadreur / Chef Opérateur',
  PHOTOGRAPHER: 'Photographe & Cover',
  PROMOTER: 'Promoteur / Booking & RP',
  CHOREOGRAPHER: 'Chorégraphe & Scène',
};

function isCreativeProEntity(type: PartnerEntityType): boolean {
  return type !== 'ARTIST' && type !== 'LABEL' && type !== 'RECORD_HOUSE';
}

function formatDurationHm(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m} min`;
}

export interface PartnerStudioPortalScreenProps {
  slugOverride?: string;
}

export const PartnerStudioPortalScreen: React.FC<PartnerStudioPortalScreenProps> = ({
  slugOverride,
}) => {
  const params = useParams<{ slug?: string }>();
  const slug = (slugOverride || params.slug || '').trim().toLowerCase();
  const storageKey = `drop_partner_token_v1:${slug}`;

  const [portalInfo, setPortalInfo] = useState<PartnerPublicInfo | null>(null);
  const [infoLoading, setInfoLoading] = useState(true);
  const [infoError, setInfoError] = useState<string | null>(null);

  const [token, setToken] = useState<string | null>(() => {
    try {
      return window.sessionStorage.getItem(storageKey);
    } catch {
      return null;
    }
  });
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotContact, setForgotContact] = useState('');
  const [forgotReason, setForgotReason] = useState('');
  const [forgotSubmitting, setForgotSubmitting] = useState(false);
  const [forgotResult, setForgotResult] = useState<{
    kind: 'ok' | 'err';
    text: string;
    requestId?: string;
  } | null>(null);
  const [previewOwnProfileOpen, setPreviewOwnProfileOpen] = useState(false);

  const tabStorageKey = `drop_partner_tab_v1:${slug}`;
  const [dashboard, setDashboard] = useState<PartnerDashboardResponse | null>(null);
  const [liveMatchUnreadCount, setLiveMatchUnreadCount] = useState(0);
  const [pendingChatCollabId, setPendingChatCollabId] = useState<string | null>(null);
  const [dashLoading, setDashLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<PortalTab>(() => {
    try {
      const saved = window.sessionStorage.getItem(tabStorageKey);
      if (
        saved === 'OVERVIEW' ||
        saved === 'REALTIME' ||
        saved === 'SHOWCASE_CATALOG' ||
        saved === 'CATALOG' ||
        saved === 'ROSTER' ||
        saved === 'PRO_NETWORK' ||
        saved === 'DROP_MATCH' ||
        saved === 'CONTRACTS' ||
        saved === 'SUBMIT' ||
        saved === 'SUBMISSIONS' ||
        saved === 'FINANCES' ||
        saved === 'PRO_PLAN' ||
        saved === 'CHAT' ||
        saved === 'SETTINGS'
      ) {
        return saved;
      }
    } catch {
      // Ignore storage error
    }
    return 'OVERVIEW';
  });

  useEffect(() => {
    if (!slug) return;
    try {
      window.sessionStorage.setItem(tabStorageKey, activeTab);
    } catch {
      // Ignore storage error
    }
  }, [slug, tabStorageKey, activeTab]);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [portalNotice, setPortalNotice] = useState<string | null>(null);

  // Audio preview d'une œuvre publiée
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const previewElRef = useRef<HTMLAudioElement | null>(null);

  // Messagerie directe Admins DROP
  const [chatText, setChatText] = useState('');
  const [chatCategory, setChatCategory] = useState<
    'GENERAL' | 'SUBMISSION' | 'ROYALTIES' | 'RIGHTS' | 'TECHNICAL'
  >('GENERAL');
  const [sendingChat, setSendingChat] = useState(false);

  // Retrait royalties
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutOperator, setPayoutOperator] = useState<'AIRTEL_MONEY' | 'MOOV_MONEY' | 'BANK_IBAN'>(
    'AIRTEL_MONEY'
  );
  const [payoutAccount, setPayoutAccount] = useState('');
  const [payoutFeedback, setPayoutFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [requestingPayout, setRequestingPayout] = useState(false);

  // Paramètres & Mot de passe
  const [settingsEmail, setSettingsEmail] = useState('');
  const [settingsPhone, setSettingsPhone] = useState('');
  const [settingsBio, setSettingsBio] = useState('');
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [settingsFeedback, setSettingsFeedback] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!slug) {
      setInfoError('Lien de portail invalide.');
      setInfoLoading(false);
      return;
    }
    let cancelled = false;
    setInfoLoading(true);
    fetch(`/api/partner/portal/${encodeURIComponent(slug)}/info`)
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          portal?: PartnerPublicInfo;
          message?: string;
        };
        if (cancelled) return;
        if (!res.ok || !data.portal) {
          setInfoError(data.message || 'Ce portail Artiste / Label est introuvable.');
          setPortalInfo(null);
        } else {
          setPortalInfo(data.portal);
          setInfoError(null);
        }
      })
      .catch(() => {
        if (!cancelled) setInfoError('Impossible de joindre le serveur DROP.');
      })
      .finally(() => {
        if (!cancelled) setInfoLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const fetchDashboard = useCallback(async () => {
    if (!token) return;
    setDashLoading(true);
    try {
      const res = await fetch('/api/partner/me/dashboard', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        setToken(null);
        setDashboard(null);
        try {
          window.sessionStorage.removeItem(storageKey);
        } catch {
          // ignore
        }
        return;
      }
      const data = (await res.json()) as PartnerDashboardResponse;
      setDashboard(data);
      setLiveMatchUnreadCount(data.matchUnreadCount ?? 0);
      setSettingsEmail(data.portal.contactEmail || '');
      setSettingsPhone(data.portal.contactPhone || '');
      setSettingsBio(data.portal.bio || '');
      setPayoutAccount(data.portal.payoutAccount || data.portal.contactPhone || '');
      if (
        data.portal.payoutOperator === 'MOOV_MONEY' ||
        data.portal.payoutOperator === 'BANK_IBAN'
      ) {
        setPayoutOperator(data.portal.payoutOperator);
      }
    } finally {
      setDashLoading(false);
    }
  }, [token, storageKey]);

  const { isConnected: isLiveStreamConnected, liveRefreshNonce } = usePartnerLiveStream(
    token,
    (event) => {
      setPortalNotice(
        `${event.title}${event.preview ? ` — ${event.preview}` : ''}`
      );
      void fetchDashboard();
    }
  );

  useEffect(() => {
    if (!token) return;
    void fetchDashboard();
    const timer = window.setInterval(() => {
      void fetchDashboard();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [token, fetchDashboard]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const res = await fetch(`/api/partner/portal/${encodeURIComponent(slug)}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        message?: string;
      };
      if (!res.ok || !data.token) {
        setLoginError(data.message || 'Mot de passe invalide.');
        return;
      }
      try {
        window.sessionStorage.setItem(storageKey, data.token);
      } catch {
        // ignore
      }
      setToken(data.token);
      setPasswordInput('');
    } catch {
      setLoginError('Connexion serveur interrompue.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLockPortal = () => {
    previewElRef.current?.pause();
    setPlayingTrackId(null);
    setToken(null);
    setDashboard(null);
    try {
      window.sessionStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !chatText.trim()) return;
    setSendingChat(true);
    try {
      const res = await fetch('/api/partner/me/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ messageText: chatText.trim(), category: chatCategory }),
      });
      if (res.ok) {
        setChatText('');
        await fetchDashboard();
      }
    } finally {
      setSendingChat(false);
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setPayoutFeedback(null);
    setRequestingPayout(true);
    try {
      const res = await fetch('/api/partner/me/payouts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          amountFcfa: Math.round(Number(payoutAmount) || 0),
          payoutOperator,
          payoutAccount: payoutAccount.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setPayoutFeedback({ kind: 'err', text: data.message || 'Demande refusée.' });
        return;
      }
      setPayoutFeedback({
        kind: 'ok',
        text: 'Demande de retrait transmise à la trésorerie DROP.',
      });
      setPayoutAmount('');
      await fetchDashboard();
    } finally {
      setRequestingPayout(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSettingsFeedback(null);
    const res = await fetch('/api/partner/me/settings', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        contactEmail: settingsEmail.trim(),
        contactPhone: settingsPhone.trim(),
        payoutOperator,
        payoutAccount: payoutAccount.trim(),
        bio: settingsBio.trim(),
        ...(newPwd.trim() ? { currentPassword: currentPwd, newPassword: newPwd.trim() } : {}),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { message?: string };
    if (!res.ok) {
      setSettingsFeedback({ kind: 'err', text: data.message || 'Échec de mise à jour.' });
      return;
    }
    setCurrentPwd('');
    setNewPwd('');
    setSettingsFeedback({ kind: 'ok', text: 'Paramètres du portail enregistrés.' });
    await fetchDashboard();
  };

  const handleExportCsv = () => {
    if (!dashboard) return;
    const headers = [
      'ID',
      'Titre',
      'Artiste',
      'Album',
      'Genre',
      'Streams ECG Validés',
      'Hors-Ligne Validés',
      'Likes',
      'Boucles',
      'Revenu Brut (FCFA)',
      'Part Nette Ayant-Droit (FCFA)',
    ];
    const rows = dashboard.tracks.map((t) => [
      t.id,
      `"${t.title.replace(/"/g, '""')}"`,
      `"${t.artist.replace(/"/g, '""')}"`,
      `"${t.album.replace(/"/g, '""')}"`,
      t.category,
      t.realPlays,
      t.offlineValidatedPlays,
      t.likesCount,
      t.loopPlaysCount,
      t.grossRevenueFcfa,
      t.netPartnerRevenueFcfa,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `drop-studio-${dashboard.portal.slug}-rapport.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredTracks = useMemo(() => {
    if (!dashboard) return [];
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return dashboard.tracks;
    return dashboard.tracks.filter((t) =>
      `${t.title} ${t.artist} ${t.album} ${t.category}`.toLowerCase().includes(q)
    );
  }, [dashboard, catalogSearch]);

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotContact.trim() || !slug) return;
    setForgotSubmitting(true);
    setForgotResult(null);
    try {
      const res = await fetch(`/api/partner/portal/${encodeURIComponent(slug)}/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requesterContact: forgotContact.trim(),
          reasonNote: forgotReason.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        requestId?: string;
        message?: string;
      };
      if (!res.ok) {
        setForgotResult({
          kind: 'err',
          text: data.message || 'Impossible d’envoyer votre demande pour le moment.',
        });
      } else {
        setForgotResult({
          kind: 'ok',
          text:
            data.message ||
            'Demande transmise aux administrateurs DROP. Vous serez recontacté rapidement.',
          requestId: data.requestId,
        });
        setForgotReason('');
      }
    } catch {
      setForgotResult({
        kind: 'err',
        text: 'Connexion au serveur DROP impossible. Vérifiez votre réseau.',
      });
    } finally {
      setForgotSubmitting(false);
    }
  };

  const handleUploadPortalLogo = async (logoDataUrl: string | null) => {
    if (!token) return;
    const res = await fetch('/api/partner/me/logo', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ logoDataUrl }),
    });
    const data = (await res.json().catch(() => ({}))) as { message?: string };
    if (!res.ok) {
      setPortalNotice(data.message || 'Impossible de mettre à jour le logo.');
      return;
    }
    setPortalNotice(
      logoDataUrl
        ? 'Logo d’entreprise (512×512 WebP) enregistré et publié sur votre vitrine.'
        : 'Logo retiré de votre portail.'
    );
    await fetchDashboard();
  };

  // 1A. Pendant la restauration automatique d'une session Drop Business active, afficher le vrai skeleton du dashboard
  if (token && !dashboard) {
    return <StudioPortalSkeleton label="Ouverture de votre tableau de bord Drop Business..." />;
  }

  // 1B. ÉCRAN DE VERROUILLAGE PAR MOT DE PASSE (/studio/:slug) — CARTE LUXE DROP PRIVATE STUDIO
  if (!token || !dashboard) {
    return (
      <PartnerPrivateStudioLoginCard
        slug={slug}
        infoLoading={infoLoading}
        infoError={infoError}
        portalInfo={portalInfo}
        entityTypeLabel={
          portalInfo ? ENTITY_TYPE_LABELS[portalInfo.entityType] || portalInfo.entityType : ''
        }
        passwordInput={passwordInput}
        onChangePassword={setPasswordInput}
        showPassword={showPassword}
        onToggleShowPassword={() => setShowPassword((v) => !v)}
        loginLoading={loginLoading}
        loginError={loginError}
        onSubmitUnlock={handleUnlock}
        forgotOpen={forgotOpen}
        onToggleForgot={() => {
          setForgotOpen((v) => !v);
          setForgotResult(null);
        }}
        forgotContact={forgotContact}
        onChangeForgotContact={setForgotContact}
        forgotReason={forgotReason}
        onChangeForgotReason={setForgotReason}
        forgotSubmitting={forgotSubmitting}
        forgotResult={forgotResult}
        onSubmitForgot={handleForgotPasswordSubmit}
      />
    );
  }

  // 2. TABLEAU DE BORD COMPLET PROFESSIONNEL (ARTISTE/LABEL OU MÉTIER CRÉATIF/TECHNIQUE)
  const { portal, kpis } = dashboard;
  const isCreativePro = isCreativeProEntity(portal.entityType);
  const isMultiArtistLabel =
    portal.entityType === 'LABEL' || portal.entityType === 'RECORD_HOUSE';
  const isProActive = Boolean(dashboard.subscription?.isProActive);
  const currentProTier: ProPlanTier = dashboard.subscription?.proPlanTier || 'FREE';
  const hasProDBadge = Boolean(dashboard.subscription?.hasProDBadge);
  const hasBlueBadge = Boolean(
    dashboard.subscription?.hasBlueBadge ?? portal.entityType === 'ARTIST'
  );
  const liveListenersNow = dashboard.realtimeAnalytics?.totalCurrentListeners ?? 0;
  const notifCounts = dashboard.notificationCounts;
  const collabUnreadBadge = notifCounts?.collabTotal ?? 0;
  const supportUnreadBadge = notifCounts?.supportUnreadAdmin ?? 0;

  const tabs: {
    id: PortalTab;
    label: string;
    badge?: number;
    badgeUrgent?: boolean;
    icon: React.ReactNode;
  }[] =
    isCreativePro
      ? [
          {
            id: 'PRO_NETWORK',
            label: `Espace ${ENTITY_TYPE_LABELS[portal.entityType]}`,
            badge: collabUnreadBadge || undefined,
            badgeUrgent: collabUnreadBadge > 0,
            icon: <Briefcase className="w-4 h-4" />,
          },
          {
            id: 'SHOWCASE_CATALOG',
            label: 'Mon Catalogue & Démos',
            icon: <FileAudio className="w-4 h-4" />,
          },
          {
            id: 'DROP_MATCH',
            label: 'Drop Match',
            badge: liveMatchUnreadCount || undefined,
            badgeUrgent: liveMatchUnreadCount > 0,
            icon: <Handshake className="w-4 h-4" />,
          },
          {
            id: 'CONTRACTS',
            label: 'Contrats PDF',
            icon: <FileText className="w-4 h-4" />,
          },
          {
            id: 'PRO_PLAN',
            label: isProActive ? 'Mon Abonnement Pro' : 'Passer Pro',
            icon: <DropProDBadge size={16} />,
          },
          {
            id: 'CHAT',
            label: 'Assistance Admin DROP',
            badge: supportUnreadBadge || undefined,
            badgeUrgent: supportUnreadBadge > 0,
            icon: <MessageSquare className="w-4 h-4" />,
          },
          { id: 'SETTINGS', label: 'Sécurité & Compte', icon: <Settings className="w-4 h-4" /> },
        ]
      : [
          { id: 'OVERVIEW', label: 'Vue d’Ensemble', icon: <BarChart3 className="w-4 h-4" /> },
          {
            id: 'REALTIME',
            label: 'Temps Réel & Stats',
            badge: isProActive && liveListenersNow > 0 ? liveListenersNow : undefined,
            icon: <Activity className="w-4 h-4" />,
          },
          {
            id: 'SHOWCASE_CATALOG',
            label: 'Mon Catalogue & Démos',
            icon: <Briefcase className="w-4 h-4" />,
          },
          {
            id: 'CATALOG',
            label: 'Mes Œuvres',
            badge: kpis.publishedTracksCount || undefined,
            icon: <FileAudio className="w-4 h-4" />,
          },
          ...(isMultiArtistLabel
            ? [
                {
                  id: 'ROSTER' as const,
                  label: 'Mes Artistes (Roster)',
                  icon: <Users className="w-4 h-4" />,
                },
              ]
            : []),
          {
            id: 'DROP_MATCH',
            label: 'Drop Match',
            badge: liveMatchUnreadCount || undefined,
            badgeUrgent: liveMatchUnreadCount > 0,
            icon: <Handshake className="w-4 h-4" />,
          },
          {
            id: 'PRO_NETWORK',
            label: 'Réseau Pro & Chat',
            badge: collabUnreadBadge || undefined,
            badgeUrgent: collabUnreadBadge > 0,
            icon: <Briefcase className="w-4 h-4" />,
          },
          {
            id: 'CONTRACTS',
            label: 'Contrats PDF',
            icon: <FileText className="w-4 h-4" />,
          },
          { id: 'SUBMIT', label: 'Soumettre une Œuvre', icon: <UploadCloud className="w-4 h-4" /> },
          {
            id: 'SUBMISSIONS',
            label: 'Suivi Soumissions',
            badge: kpis.pendingSubmissionsCount || undefined,
            icon: <CheckCircle2 className="w-4 h-4" />,
          },
          { id: 'FINANCES', label: 'Revenus & Retraits', icon: <Wallet className="w-4 h-4" /> },
          {
            id: 'PRO_PLAN',
            label: isProActive ? 'Abonnement Pro' : 'Offre Pro',
            icon: <DropProDBadge size={16} />,
          },
          {
            id: 'CHAT',
            label: 'Assistance Admin',
            badge: supportUnreadBadge || undefined,
            badgeUrgent: supportUnreadBadge > 0,
            icon: <MessageSquare className="w-4 h-4" />,
          },
          { id: 'SETTINGS', label: 'Paramètres & Tarifs', icon: <Settings className="w-4 h-4" /> },
        ];

  const effectiveTab: PortalTab =
    isCreativePro &&
    activeTab !== 'SHOWCASE_CATALOG' &&
    activeTab !== 'DROP_MATCH' &&
    activeTab !== 'CONTRACTS' &&
    activeTab !== 'CHAT' &&
    activeTab !== 'SETTINGS' &&
    activeTab !== 'PRO_PLAN'
      ? 'PRO_NETWORK'
      : activeTab;

  return (
    <div className="min-h-[100dvh] h-[100dvh] w-full bg-[#F2EEFF] text-[#120A2E] flex flex-col overflow-hidden">
      <audio
        ref={previewElRef}
        onEnded={() => setPlayingTrackId(null)}
        className="hidden"
      >
        <track kind="captions" />
      </audio>

      {/* Top Header Studio */}
      <header className="shrink-0 border-b border-[#E6DFFF] bg-white/95 backdrop-blur-xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <DropOfficialLogo className="h-[22px] w-auto max-w-[115px] shrink-0" />
          <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-[#FEF6E4] border border-[#F59E0B]/40 text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#B45309] shrink-0">
            Business
          </span>
          <div className="h-6 w-px bg-[#F2EEFF] hidden sm:block" />
          <PartnerLogoAvatar
            logoUrl={portal.logoUrl}
            entityName={portal.entityName}
            size="sm"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm sm:text-base font-black text-[#120A2E] truncate">
                {portal.entityName}
              </h1>
              {hasBlueBadge && (
                <DropVerifiedBlueBadge className="w-4 h-4" label="Artiste Certifié DROP" />
              )}
              {hasProDBadge && (
                <DropProDBadge size={16} label="Abonnement Drop Business actif" />
              )}
              <span className="hidden md:inline-flex px-2 py-0.5 rounded-full bg-[#F2EEFF] border border-[#E6DFFF] text-[10px] font-bold text-[#4C22B8]">
                {ENTITY_TYPE_LABELS[portal.entityType]}
              </span>
            </div>
            <p className="text-[11px] text-[#5E6582] truncate">
              Part droits : {portal.royaltySplitPct}% • 100 % données réelles vérifiées ECG
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            title={
              isLiveStreamConnected
                ? 'Notifications et messages instantanés actifs sans rechargement'
                : 'Synchronisation arrière-plan active'
            }
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F7F4FF] border border-[#E6DFFF] text-[10.5px] font-bold text-[#4C22B8]"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isLiveStreamConnected ? 'bg-emerald-400 drop-live-blink' : 'bg-amber-400'
              }`}
              aria-hidden="true"
            />
            <span>{isLiveStreamConnected ? 'Live' : 'Sync'}</span>
          </span>
          {liveMatchUnreadCount > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab('DROP_MATCH')}
              aria-label={`${liveMatchUnreadCount} notification(s) Drop Match`}
              className="min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-[#E9FBF7] hover:bg-[#D2F7EE] border border-[#0D9488]/30 text-xs font-extrabold text-[#0F766E] inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="tabular-nums">{liveMatchUnreadCount}</span>
              <span className="hidden md:inline">Match{liveMatchUnreadCount > 1 ? 's' : ''}</span>
            </button>
          )}
          {collabUnreadBadge > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab('PRO_NETWORK')}
              aria-label={`${collabUnreadBadge} message(s) Pro non lu(s)`}
              className="min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-[#ECFAFE] hover:bg-[#D5F3FC] border border-[#35CCF0]/55 text-xs font-extrabold text-[#0369A1] inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="tabular-nums">{collabUnreadBadge}</span>
              <span className="hidden md:inline">Chat Pro</span>
            </button>
          )}
          <ThemeModeToggleButton variant="icon" />
          <button
            type="button"
            onClick={() => void fetchDashboard()}
            aria-label="Actualiser les données"
            title="Actualiser"
            className="min-w-[40px] min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#E6DFFF] text-xs font-semibold text-[#4C22B8] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${dashLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Actualiser</span>
          </button>
          <button
            type="button"
            onClick={handleLockPortal}
            aria-label="Verrouiller le portail"
            title="Verrouiller"
            className="min-w-[40px] min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-[#F1ECFF] hover:bg-[#E6DCFF] border border-[#681BFF]/35 text-xs font-bold text-[#BE1847] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            <span className="hidden sm:inline">Verrouiller</span>
          </button>
        </div>
      </header>

      {/* Navigation par onglets */}
      <nav
        aria-label="Navigation Studio Partenaire"
        className="shrink-0 border-b border-[#E6DFFF] bg-white px-4 sm:px-6 py-2 flex items-center gap-1.5 overflow-x-auto"
      >
        {tabs.map((t) => {
          const active = effectiveTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              aria-label={t.label}
              title={t.label}
              className={`min-w-[44px] min-h-[42px] px-3 sm:px-3.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer transition ${
                active
                  ? 'bg-[#681BFF] text-white'
                  : 'bg-[#F7F4FF] hover:bg-[#EAE2FF] text-[#5E6582] hover:text-[#120A2E] border border-[#E6DFFF]'
              }`}
            >
              {t.icon}
              <span className="hidden sm:inline">{t.label}</span>
              {typeof t.badge === 'number' && t.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                    active
                      ? 'bg-black/35 text-white'
                      : t.badgeUrgent
                        ? 'bg-[#681BFF] text-white'
                        : 'bg-[#EAE2FF] text-[#120A2E]'
                  }`}
                >
                  {t.badge > 99 ? '99+' : t.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Contenu scrollable */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
        <Suspense fallback={<StudioPortalSkeleton label="Chargement du module Drop Business..." />}>
        <div className="max-w-6xl mx-auto space-y-6 pb-12">
          {portalNotice && (
            <div
              role="status"
              aria-live="polite"
              className="px-4 py-2.5 rounded-2xl bg-[#E9FBF7] border border-[#0D9488]/30 text-xs text-[#0F766E] flex items-center justify-between gap-2"
            >
              <span>{portalNotice}</span>
              <button
                type="button"
                onClick={() => setPortalNotice(null)}
                className="text-[#0F766E] hover:text-[#120A2E] font-bold cursor-pointer"
              >
                Fermer
              </button>
            </div>
          )}

          {/* 0. INTERFACE DÉDIÉE MÉTIERS CRÉATIFS & TECHNIQUES */}
          {isCreativePro && effectiveTab === 'PRO_NETWORK' && (
            <CreativeProStudioWorkspace
              token={token}
              portal={portal}
              professionLabel={ENTITY_TYPE_LABELS[portal.entityType]}
              isProActive={isProActive}
              currentProTier={currentProTier}
              proExpiresAtIso={dashboard.subscription?.proPlanExpiresAtIso ?? null}
              liveRefreshNonce={liveRefreshNonce}
              collabUnreadBadge={collabUnreadBadge}
              initialCollabId={pendingChatCollabId}
              onClearInitialCollab={() => setPendingChatCollabId(null)}
              onOpenProPlan={() => setActiveTab('PRO_PLAN')}
              onRefreshDashboard={fetchDashboard}
              onNotice={(msg) => setPortalNotice(msg)}
            />
          )}

          {/* 0A. ONGLET DÉDIÉ « MON CATALOGUE & DÉMOS » (TOUS LES PROS, ARTISTES & LABELS) */}
          {effectiveTab === 'SHOWCASE_CATALOG' && (
            <div className="space-y-5">
              <div className="rounded-2xl bg-white border border-[#E6DFFF] p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#B45309]">
                    Vitrine Publique &amp; Promotion Pro
                  </span>
                  <h2 className="text-lg font-black text-[#120A2E]">
                    Mon Catalogue, Logo &amp; Démos Consultables
                  </h2>
                  <p className="text-xs text-[#3F445C] max-w-2xl">
                    Personnalisez votre logo, ajoutez vos extraits 30 s compressés ou liens YouTube, et configurez vos tarifs et conditions afin que les artistes et autres pros découvrent votre travail.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewOwnProfileOpen(true)}
                  className="min-h-[42px] px-4 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#DBD2FA] text-xs font-extrabold text-[#120A2E] inline-flex items-center gap-2 cursor-pointer transition"
                >
                  <Eye className="w-4 h-4 text-[#B45309]" aria-hidden="true" />
                  <span>Prévisualiser ma fiche publique</span>
                </button>
              </div>

              <PartnerLogoUploader
                currentLogoUrl={portal.logoUrl}
                entityName={portal.entityName}
                onCompressedLogoReady={async (res) => {
                  await handleUploadPortalLogo(res ? res.dataUrl : null);
                }}
              />

              <ProDemoCatalogManager
                token={token}
                entityType={portal.entityType}
                isProActive={isProActive}
                onNotice={(msg) => setPortalNotice(msg)}
                onOpenProPlan={() => setActiveTab('PRO_PLAN')}
              />

              <ProPricingTermsAndLegalManager
                token={token}
                entityName={portal.entityName}
                professionLabel={ENTITY_TYPE_LABELS[portal.entityType]}
                city={portal.city}
                initialPackages={portal.pricingPackages || []}
                initialCommercialTerms={portal.commercialTerms}
                initialLegalProfile={portal.legalProfile}
                onSaved={fetchDashboard}
                onNotice={(msg) => setPortalNotice(msg)}
              />
            </div>
          )}

          {/* 0B. ONGLET ABONNEMENT PRO (SOBRE, MENSUEL / ANNUEL) */}
          {effectiveTab === 'PRO_PLAN' && (
            <ProPlanUpgradePanel
              token={token}
              entityType={portal.entityType}
              currentTier={currentProTier}
              isProActive={isProActive}
              expiresAtIso={dashboard.subscription?.proPlanExpiresAtIso ?? null}
              onUpgraded={async (msg) => {
                setPortalNotice(msg);
                await fetchDashboard();
              }}
            />
          )}

          {/* 1. VUE D'ENSEMBLE */}
          {!isCreativePro && effectiveTab === 'OVERVIEW' && (
            <div className="space-y-6">
              {isProActive && (
                <div className="rounded-2xl bg-white border border-[#0D9488]/30 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#0F766E]">
                      Audience en temps réel (100 % anonymisée)
                    </span>
                    <p className="text-lg font-black text-[#3F445C] tabular-nums">
                      {liveListenersNow.toLocaleString('fr-FR')}{' '}
                      {liveListenersNow > 1
                        ? 'auditeurs écoutent vos chansons actuellement'
                        : 'auditeur écoute vos chansons actuellement'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('REALTIME')}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#E9FBF7] hover:bg-[#D2F7EE] border border-[#0D9488]/30 text-[#0F766E] text-xs font-extrabold cursor-pointer transition"
                  >
                    Ouvrir le direct détaillé par titre →
                  </button>
                </div>
              )}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="rounded-2xl bg-white border border-[#E6DFFF] p-4 space-y-1">
                  <span className="text-[11px] text-[#5E6582]">Streams ECG Validés</span>
                  <p className="text-2xl font-black text-[#3F445C] tabular-nums">
                    {kpis.totalValidatedStreams.toLocaleString('fr-FR')}
                  </p>
                  <p className="text-[11px] text-[#0D9488]">
                    dont {kpis.totalOfflineValidatedStreams} hors-ligne vérifiés
                  </p>
                </div>
                <div className="rounded-2xl bg-white border border-[#F59E0B]/40 p-4 space-y-1">
                  <span className="text-[11px] text-[#B45309]/80">Revenus Nets ({portal.royaltySplitPct}%)</span>
                  <p className="text-2xl font-black text-[#B45309] tabular-nums">
                    {kpis.estimatedNetRoyaltiesFcfa.toLocaleString('fr-FR')} FCFA
                  </p>
                  <p className="text-[11px] text-[#3F445C]">
                    Disponible : {kpis.availableBalanceFcfa.toLocaleString('fr-FR')} FCFA
                  </p>
                </div>
                <div className="rounded-2xl bg-white border border-[#E6DFFF] p-4 space-y-1">
                  <span className="text-[11px] text-[#5E6582]">Likes &amp; Recommandations</span>
                  <p className="text-2xl font-black text-[#E0285A] tabular-nums">
                    {kpis.totalLikes.toLocaleString('fr-FR')}
                  </p>
                  <p className="text-[11px] text-[#3F445C]">
                    {kpis.totalRecommendations} recommandations • {kpis.totalLoops} boucles
                  </p>
                </div>
                <div className="rounded-2xl bg-white border border-[#E6DFFF] p-4 space-y-1">
                  <span className="text-[11px] text-[#5E6582]">Temps d’Écoute &amp; Rétention</span>
                  <p className="text-2xl font-black text-[#0369A1] tabular-nums">
                    {formatDurationHm(kpis.totalListenSeconds)}
                  </p>
                  <p className="text-[11px] text-[#3F445C]">
                    Rétention moyenne : {kpis.avgRetentionPct}%
                  </p>
                </div>
              </div>

              {/* Progression Certification DROP */}
              <div className="rounded-2xl bg-white border border-[#E6DFFF] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <DropTrophyCrestIcon className="w-5 h-5" />
                    <div>
                      <h2 className="text-sm font-extrabold text-[#120A2E]">
                        Progression vers : {kpis.nextCertName}
                      </h2>
                      <p className="text-xs text-[#3F445C]">
                        {kpis.totalValidatedStreams.toLocaleString('fr-FR')} / {kpis.nextCertThreshold.toLocaleString('fr-FR')} streams ECG validés
                      </p>
                    </div>
                  </div>
                  <span className="text-sm font-black text-[#B45309] tabular-nums">
                    {kpis.nextCertProgressPct}%
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[#F2EEFF] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#DE1B34] to-[#F59E0B]"
                    style={{ width: `${Math.max(2, kpis.nextCertProgressPct)}%` }}
                  />
                </div>
              </div>

              {/* Actions rapides */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('SUBMIT')}
                  className="p-4 rounded-2xl bg-[#F7F4FF] hover:bg-[#EFEAFF] border border-[#DBD2FA] text-left space-y-1.5 cursor-pointer transition"
                >
                  <UploadCloud className="w-5 h-5 text-[#681BFF]" />
                  <p className="text-sm font-bold text-[#120A2E]">Soumettre une nouvelle œuvre</p>
                  <p className="text-xs text-[#3A3556]">
                    Uploadez votre master, réglez votre Drop et remplissez les crédits BUGADA.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('FINANCES')}
                  className="p-4 rounded-2xl bg-[#FEF6E4] hover:bg-[#FDEBC2] border border-[#F59E0B]/45 text-left space-y-1.5 cursor-pointer transition"
                >
                  <Coins className="w-5 h-5 text-[#B45309]" />
                  <p className="text-sm font-bold text-[#120A2E]">Suivre mes revenus &amp; retirer</p>
                  <p className="text-xs text-[#3A3556]">
                    Détail transparent par titre en FCFA + demandes Airtel Money / Moov Money.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('CHAT')}
                  className="p-4 rounded-2xl bg-[#ECFAFE] hover:bg-[#D5F5FE] border border-[#35CCF0]/55 text-left space-y-1.5 cursor-pointer transition"
                >
                  <MessageSquare className="w-5 h-5 text-[#0369A1]" />
                  <p className="text-sm font-bold text-[#120A2E]">Assistance directe Admin DROP</p>
                  <p className="text-xs text-[#3A3556]">
                    Discutez directement avec les administrateurs pour vos sorties ou paiements.
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* 1B. ANALYTIQUE TEMPS RÉEL & COMPORTEMENT DÉTAILLÉ (PRO) */}
          {!isCreativePro && effectiveTab === 'REALTIME' && (
            isProActive ? (
              <PartnerRealtimeAnalyticsPanel
                token={token}
                initialAnalytics={dashboard.realtimeAnalytics || null}
                entityName={portal.entityName}
                onStatusNotice={(msg) => setPortalNotice(msg)}
              />
            ) : (
              <ProPlanUpgradePanel
                token={token}
                entityType={portal.entityType}
                currentTier={currentProTier}
                isProActive={false}
                lockedFeatureLabel="L’analytique temps réel, les pics simultanés et le comportement détaillé"
                onUpgraded={async (msg) => {
                  setPortalNotice(msg);
                  await fetchDashboard();
                }}
              />
            )
          )}

          {/* 1D. DROP MATCH PRO — SOUHAITS DE COLLABORATION & NOTIFICATIONS DE MATCH (ARTISTES, LABELS & PROS) */}
          {effectiveTab === 'DROP_MATCH' && (
            <PartnerCollaborationMatchHub
              token={token}
              currentPortalId={portal.id}
              portalEntityType={portal.entityType}
              isProActive={isProActive}
              liveRefreshNonce={liveRefreshNonce}
              publishedTracks={dashboard.tracks.map((t) => ({ id: t.id, title: t.title }))}
              onNotice={(msg) => setPortalNotice(msg)}
              onOpenProPlan={() => setActiveTab('PRO_PLAN')}
              onUnreadCountChange={(count) => setLiveMatchUnreadCount(count)}
              onOpenCollaborationChat={(collabId) => {
                setPendingChatCollabId(collabId);
                setActiveTab('PRO_NETWORK');
              }}
            />
          )}

          {/* 1E. GESTION MULTI-ARTISTES (LABELS & MAISONS DE DISQUE UNIQUEMENT) */}
          {isMultiArtistLabel && effectiveTab === 'ROSTER' && (
            <LabelRosterManager
              token={token}
              labelName={portal.entityName}
              publishedTracks={dashboard.tracks.map((t) => ({
                id: t.id,
                title: t.title,
                artist: t.artist,
                realPlays: t.realPlays,
                netPartnerRevenueFcfa: t.netPartnerRevenueFcfa,
              }))}
              onNotice={(msg) => setPortalNotice(msg)}
              onQuickSubmitForArtist={() => setActiveTab('SUBMIT')}
            />
          )}

          {/* 1F. COFFRE CONTRATS & DOCUMENTS PDF VÉRIFIÉS ANTI-SCRIPTS */}
          {effectiveTab === 'CONTRACTS' && (
            <ProContractsVaultPanel
              token={token}
              onNotice={(msg) => setPortalNotice(msg)}
            />
          )}

          {/* 1C. RÉSEAU PRO & CHAT COLLABORATIONS (PRO) */}
          {!isCreativePro && effectiveTab === 'PRO_NETWORK' && (
            isProActive ? (
              <PartnerProNetworkHub
                token={token}
                currentPortalId={portal.id}
                currentEntityType={portal.entityType}
                defaultSubView={pendingChatCollabId ? 'CHAT' : 'DIRECTORY'}
                initialCollabId={pendingChatCollabId}
                onClearInitialCollab={() => setPendingChatCollabId(null)}
                liveRefreshNonce={liveRefreshNonce}
                onOpenProPlan={() => setActiveTab('PRO_PLAN')}
                ownTracks={dashboard.tracks.map((t) => ({ id: t.id, title: t.title }))}
                onNotice={(msg) => setPortalNotice(msg)}
              />
            ) : (
              <ProPlanUpgradePanel
                token={token}
                entityType={portal.entityType}
                currentTier={currentProTier}
                isProActive={false}
                lockedFeatureLabel="Le Réseau Pro DROP (réalisateurs, ingés son, studios, beatmakers & chat interne)"
                onUpgraded={async (msg) => {
                  setPortalNotice(msg);
                  await fetchDashboard();
                }}
              />
            )
          )}

          {/* 2. CATALOGUE & ANALYTIQUE DÉTAILLÉE PAR ŒUVRE */}
          {!isCreativePro && effectiveTab === 'CATALOG' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  type="search"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Rechercher une de mes œuvres publiées..."
                  className="flex-1 min-w-[220px] max-w-md min-h-[42px] px-3.5 rounded-xl bg-white border border-[#E6DFFF] text-sm text-[#120A2E]"
                />
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="min-h-[42px] px-4 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#DBD2FA] text-xs font-bold text-[#120A2E] inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#B45309]" />
                  <span>Exporter rapport CSV</span>
                </button>
              </div>

              {filteredTracks.length === 0 ? (
                <div className="p-8 rounded-2xl bg-white border border-dashed border-[#DBD2FA] text-center space-y-2">
                  <p className="text-sm font-bold text-[#3F445C]">
                    Aucune œuvre publiée associée à « {portal.entityName} » pour l’instant
                  </p>
                  <p className="text-xs text-[#3F445C]">
                    Soumettez votre premier titre via l’onglet « Soumettre une Œuvre » pour apparaître sur DROP.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredTracks.map((t) => {
                    const isPlaying = playingTrackId === t.id;
                    return (
                      <div
                        key={t.id}
                        className="rounded-2xl bg-white border border-[#E6DFFF] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <CoverArtwork
                              coverUrl={t.cover}
                              title={t.title}
                              artist={t.artist}
                              className="w-14 h-14 rounded-xl shrink-0"
                            />
                            <div className="min-w-0">
                              <h3 className="text-sm font-extrabold text-[#4C22B8] truncate">
                                {t.title}
                              </h3>
                              <p className="text-xs text-[#3F445C] truncate">
                                {t.artist} • {t.album} • {t.category} • {t.audioCodec} ({t.lufsMasterLevel} LUFS)
                              </p>
                              <p className="text-[11px] font-mono text-[#5E6582]">
                                CID : {t.dropContentId} • Drop : {t.dropStart}s (+{t.dropDuration}s) • {t.bpm} BPM
                              </p>
                            </div>
                          </div>

                          {t.audioUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                const el = previewElRef.current;
                                if (!el) return;
                                if (isPlaying) {
                                  el.pause();
                                  setPlayingTrackId(null);
                                } else {
                                  el.src = t.audioUrl!;
                                  el.currentTime = t.dropStart;
                                  el.play().catch(() => {});
                                  setPlayingTrackId(t.id);
                                }
                              }}
                              className="min-h-[40px] px-3.5 rounded-xl bg-[#E6DCFF] hover:bg-[#D8D2FA] border border-[#681BFF]/45 text-xs font-bold text-[#120A2E] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              {isPlaying ? (
                                <>
                                  <Square className="w-3.5 h-3.5 fill-current" />
                                  <span>Stop Drop</span>
                                </>
                              ) : (
                                <>
                                  <Play className="w-3.5 h-3.5 fill-current" />
                                  <span>Écouter Drop</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
                          <div className="p-2.5 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF]">
                            <span className="text-[10px] text-[#5E6582] block">Streams ECG</span>
                            <strong className="text-[#120A2E] tabular-nums">{t.realPlays}</strong>
                          </div>
                          <div className="p-2.5 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF]">
                            <span className="text-[10px] text-[#5E6582] block">Hors-Ligne</span>
                            <strong className="text-[#0F766E] tabular-nums">{t.offlineValidatedPlays}</strong>
                          </div>
                          <div className="p-2.5 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF]">
                            <span className="text-[10px] text-[#5E6582] block">Likes</span>
                            <strong className="text-[#BE1847] tabular-nums inline-flex items-center gap-1">
                              <Heart className="w-3 h-3" /> {t.likesCount}
                            </strong>
                          </div>
                          <div className="p-2.5 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF]">
                            <span className="text-[10px] text-[#5E6582] block">Boucles</span>
                            <strong className="text-[#120A2E] tabular-nums">{t.loopPlaysCount}</strong>
                          </div>
                          <div className="p-2.5 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF]">
                            <span className="text-[10px] text-[#5E6582] block">Revenu Brut</span>
                            <strong className="text-[#4C22B8] tabular-nums">
                              {t.grossRevenueFcfa.toLocaleString('fr-FR')} F
                            </strong>
                          </div>
                          <div className="p-2.5 rounded-xl bg-[#F7F4FF] border border-[#F59E0B]/40">
                            <span className="text-[10px] text-[#B45309]/80 block">Ma Part Nette</span>
                            <strong className="text-[#B45309] tabular-nums">
                              {t.netPartnerRevenueFcfa.toLocaleString('fr-FR')} FCFA
                            </strong>
                          </div>
                        </div>

                        <p className="text-[11px] text-[#5E6582]">
                          Crédits enregistrés — Beatmaker : <span className="text-[#4C22B8]">{t.beatmakerName}</span> • Ingé Son : <span className="text-[#4C22B8]">{t.soundEngineerName}</span> • Parolier : <span className="text-[#4C22B8]">{t.lyricistName}</span> • Label : <span className="text-[#4C22B8]">{t.labelName}</span>
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 3. SOUMETTRE UNE ŒUVRE (EXACTEMENT LE MÊME MODULE ASSISTÉ 4 ÉTAPES QUE L'ADMIN DROP) */}
          {activeTab === 'SUBMIT' && (
            <PartnerAssistedUploadWorkspace
              partnerToken={token}
              entityName={portal.entityName}
              entityType={
                portal.entityType === 'LABEL' || portal.entityType === 'RECORD_HOUSE'
                  ? portal.entityType
                  : 'ARTIST'
              }
              existingTracks={dashboard.tracks}
              onSubmitted={() => {
                void fetchDashboard();
                setActiveTab('SUBMISSIONS');
              }}
            />
          )}

          {/* 4. SUIVI DES SOUMISSIONS */}
          {activeTab === 'SUBMISSIONS' && (
            <div className="space-y-3">
              <h2 className="text-base font-extrabold text-[#120A2E]">
                Historique &amp; statut de vos œuvres soumises ({dashboard.submissions.length})
              </h2>
              {dashboard.submissions.length === 0 ? (
                <div className="p-8 rounded-2xl bg-white border border-dashed border-[#DBD2FA] text-center text-xs text-[#5E6582]">
                  Aucune œuvre soumise depuis ce portail pour le moment.
                </div>
              ) : (
                dashboard.submissions.map((sub) => (
                  <div
                    key={sub.id}
                    className="p-4 rounded-2xl bg-white border border-[#E6DFFF] flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#120A2E]">{sub.title}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            sub.status === 'APPROVED_PUBLISHED'
                              ? 'bg-[#E9FBF7] text-[#0F766E] border-[#0D9488]/30'
                              : sub.status === 'REJECTED'
                                ? 'bg-[#FFF0F4] text-[#BE1847] border-[#FF4775]/40'
                                : sub.status === 'CHANGES_REQUESTED'
                                  ? 'bg-[#FEF6E4] text-[#B45309] border-[#F59E0B]/40'
                                  : 'bg-[#ECFAFE] text-[#0369A1] border-[#35CCF0]/55'
                          }`}
                        >
                          {sub.status === 'APPROVED_PUBLISHED'
                            ? 'Publié sur DROP'
                            : sub.status === 'REJECTED'
                              ? 'Refusé'
                              : sub.status === 'CHANGES_REQUESTED'
                                ? 'Modifications demandées'
                                : 'En attente de validation Admin'}
                        </span>
                      </div>
                      <p className="text-xs text-[#3F445C]">
                        {sub.artist} • {sub.album} ({sub.category}) • Drop à {sub.dropStart}s ({sub.dropDuration}s)
                      </p>
                      {sub.adminReviewNote && (
                        <p className="text-xs text-[#B45309] bg-[#FEF6E4] border border-[#F59E0B]/40 rounded-lg px-2.5 py-1.5 mt-1">
                          Note Admin DROP : {sub.adminReviewNote}
                        </p>
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-[#5E6582]">
                      Soumis le {new Date(sub.submittedAtIso).toLocaleDateString('fr-FR')}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 5. FINANCES, ROYALTIES & RETRAITS */}
          {activeTab === 'FINANCES' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 space-y-4">
                <div className="rounded-2xl bg-white border border-[#F59E0B]/40 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-extrabold text-[#120A2E] flex items-center gap-2">
                      <DropCrownIcon className="w-5 h-5" />
                      <span>Relevé Financier Transparent (FCFA)</span>
                    </h2>
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="text-xs text-[#B45309] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> CSV
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF]">
                      <span className="text-[#5E6582] block">Revenu Brut</span>
                      <strong className="text-sm text-[#120A2E] tabular-nums">
                        {kpis.estimatedGrossRevenueFcfa.toLocaleString('fr-FR')} F
                      </strong>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF]">
                      <span className="text-[#5E6582] block">Ma Part ({portal.royaltySplitPct}%)</span>
                      <strong className="text-sm text-[#B45309] tabular-nums">
                        {kpis.estimatedNetRoyaltiesFcfa.toLocaleString('fr-FR')} F
                      </strong>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF]">
                      <span className="text-[#5E6582] block">Déjà retiré</span>
                      <strong className="text-sm text-[#4C22B8] tabular-nums">
                        {kpis.withdrawnFcfa.toLocaleString('fr-FR')} F
                      </strong>
                    </div>
                    <div className="p-3 rounded-xl bg-[#E9FBF7] border border-[#0D9488]/30">
                      <span className="text-[#0F766E] block">Solde Disponible</span>
                      <strong className="text-sm text-[#0F766E] tabular-nums">
                        {kpis.availableBalanceFcfa.toLocaleString('fr-FR')} FCFA
                      </strong>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#5E6582]">
                    Barème de calcul transparence : {kpis.rateFcfaPerStream} FCFA par stream ECG organique validé (en ligne + hors-ligne vérifié) × votre part contractuelle de {portal.royaltySplitPct}%.
                  </p>
                </div>

                <div className="rounded-2xl bg-white border border-[#E6DFFF] p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#4C22B8]">
                    Historique des demandes de versement ({dashboard.payouts.length})
                  </h3>
                  {dashboard.payouts.length === 0 ? (
                    <p className="text-xs text-[#5E6582]">Aucune demande de retrait enregistrée.</p>
                  ) : (
                    dashboard.payouts.map((pay) => (
                      <div
                        key={pay.id}
                        className="p-3 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-bold text-[#3F445C] tabular-nums">
                            {pay.amountFcfa.toLocaleString('fr-FR')} FCFA via {pay.payoutOperator}
                          </p>
                          <p className="text-[11px] text-[#5E6582]">
                            Compte : {pay.payoutAccount} • {new Date(pay.requestedAtIso).toLocaleDateString('fr-FR')}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-[#FEF6E4] border border-[#F59E0B]/40 text-[#B45309] text-[10px] font-bold">
                          {pay.status}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <form
                onSubmit={handleRequestPayout}
                className="lg:col-span-5 rounded-2xl bg-white border border-[#E6DFFF] p-5 space-y-4 h-fit"
              >
                <h3 className="text-sm font-extrabold text-[#4C22B8]">Demander un versement</h3>
                <label className="block">
                  <span className="text-xs text-[#5E6582] block mb-1">Montant (FCFA — min 1 000)</span>
                  <input
                    type="number"
                    min={1000}
                    max={Math.max(1000, kpis.availableBalanceFcfa)}
                    value={payoutAmount}
                    onChange={(e) => setPayoutAmount(e.target.value)}
                    placeholder="Ex : 25000"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] text-sm text-[#120A2E]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-[#5E6582] block mb-1">Canal de paiement</span>
                  <select
                    value={payoutOperator}
                    onChange={(e) =>
                      setPayoutOperator(
                        e.target.value as 'AIRTEL_MONEY' | 'MOOV_MONEY' | 'BANK_IBAN'
                      )
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] text-sm text-[#120A2E]"
                  >
                    <option value="AIRTEL_MONEY">Airtel Money</option>
                    <option value="MOOV_MONEY">Moov Money</option>
                    <option value="BANK_IBAN">Virement Bancaire (IBAN)</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs text-[#5E6582] block mb-1">Numéro Mobile Money ou IBAN</span>
                  <input
                    type="text"
                    required
                    value={payoutAccount}
                    onChange={(e) => setPayoutAccount(e.target.value)}
                    placeholder="Numéro Mobile Money ou IBAN"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] text-sm text-[#120A2E]"
                  />
                </label>
                {payoutFeedback && (
                  <p
                    role={payoutFeedback.kind === 'err' ? 'alert' : 'status'}
                    className={`text-xs font-semibold ${
                      payoutFeedback.kind === 'ok' ? 'text-[#0F766E]' : 'text-[#BE1847]'
                    }`}
                  >
                    {payoutFeedback.text}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={requestingPayout || kpis.availableBalanceFcfa < 1000}
                  className="w-full min-h-[46px] rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-[#080A0F] text-xs font-extrabold cursor-pointer transition"
                >
                  {requestingPayout ? 'Transmission...' : 'Demander mon virement'}
                </button>
              </form>
            </div>
          )}

          {/* 6. MESSAGERIE DIRECTE AVEC LES ADMINS DROP */}
          {activeTab === 'CHAT' && (
            <div className="rounded-2xl bg-white border border-[#E6DFFF] flex flex-col h-[560px] overflow-hidden">
              <div className="p-4 border-b border-[#E6DFFF] flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-[#120A2E] flex items-center gap-2">
                    <span>Assistance Directe Équipe Admin DROP</span>
                    <DropVerifiedBlueBadge className="w-4 h-4" />
                  </h2>
                  <p className="text-xs text-[#3F445C]">
                    Posez vos questions sur vos œuvres, vos droits, votre mise en avant ou vos paiements.
                  </p>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {dashboard.messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-xs text-[#5E6582] space-y-1">
                    <MessageSquare className="w-6 h-6 text-[#0284C7]" />
                    <p className="font-semibold text-[#3F445C]">Démarrez la conversation avec DROP</p>
                    <p>Votre message arrive directement dans la console des administrateurs.</p>
                  </div>
                ) : (
                  dashboard.messages.map((m) => {
                    const isMine = m.senderRole === 'PARTNER';
                    return (
                      <div
                        key={m.id}
                        className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-4 py-2.5 space-y-1 text-xs ${
                            isMine
                              ? 'bg-[#E6DCFF] border border-[#681BFF]/45 text-[#120A2E]'
                              : 'bg-[#F2EEFF] border border-[#35CCF0]/55 text-[#120A2E]'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-[10px] font-bold">
                            <span className={isMine ? 'text-[#BE1847]' : 'text-[#0369A1]'}>
                              {m.senderName}
                            </span>
                            {!isMine && <DropVerifiedBlueBadge className="w-3 h-3" />}
                            <time
                              dateTime={m.createdAtIso}
                              title={new Date(m.createdAtIso).toLocaleString('fr-FR')}
                              className="text-[#5E6582] font-normal tabular-nums"
                            >
                              • {new Date(m.createdAtIso).toLocaleString('fr-FR', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </time>
                          </div>
                          <p className="leading-relaxed whitespace-pre-wrap">{m.messageText}</p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form
                onSubmit={handleSendChat}
                className="p-3 border-t border-[#E6DFFF] bg-white flex flex-wrap sm:flex-nowrap items-center gap-2"
              >
                <select
                  aria-label="Sujet du message"
                  value={chatCategory}
                  onChange={(e) =>
                    setChatCategory(
                      e.target.value as
                        | 'GENERAL'
                        | 'SUBMISSION'
                        | 'ROYALTIES'
                        | 'RIGHTS'
                        | 'TECHNICAL'
                    )
                  }
                  className="min-h-[42px] px-2.5 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] text-xs text-[#120A2E]"
                >
                  <option value="GENERAL">Général</option>
                  <option value="SUBMISSION">Soumission</option>
                  <option value="ROYALTIES">Royalties</option>
                  <option value="RIGHTS">Droits</option>
                  <option value="TECHNICAL">Technique</option>
                </select>
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Écrivez votre message aux admins DROP..."
                  className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] text-sm text-[#120A2E]"
                />
                <button
                  type="submit"
                  disabled={sendingChat || !chatText.trim()}
                  className="min-h-[42px] px-4 rounded-xl bg-[#681BFF] hover:bg-[#5510E0] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Envoyer</span>
                </button>
              </form>
            </div>
          )}

          {/* 7. PARAMÈTRES, CATALOGUE DE DÉMOS 30S / YOUTUBE, TARIFS, CLAUSES, CGU & SÉCURITÉ */}
          {activeTab === 'SETTINGS' && (
            <div className="space-y-5">
              {!isCreativePro && (
                <>
                  <ProDemoCatalogManager
                    token={token}
                    entityType={portal.entityType}
                    isProActive={isProActive}
                    onNotice={(msg) => setPortalNotice(msg)}
                    onOpenProPlan={() => setActiveTab('PRO_PLAN')}
                  />
                  <ProPricingTermsAndLegalManager
                    token={token}
                    entityName={portal.entityName}
                    professionLabel={ENTITY_TYPE_LABELS[portal.entityType]}
                    city={portal.city}
                    initialPackages={portal.pricingPackages || []}
                    initialCommercialTerms={portal.commercialTerms}
                    initialLegalProfile={portal.legalProfile}
                    onSaved={fetchDashboard}
                    onNotice={(msg) => setPortalNotice(msg)}
                  />
                </>
              )}

              <form
                onSubmit={handleSaveSettings}
                className="rounded-2xl bg-white border border-[#E6DFFF] p-5 space-y-4 max-w-2xl"
              >
              <h2 className="text-base font-extrabold text-[#120A2E]">
                Coordonnées, Paiement &amp; Mot de Passe du Portail
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs text-[#5E6582] block mb-1">E-mail de contact</span>
                  <input
                    type="email"
                    value={settingsEmail}
                    onChange={(e) => setSettingsEmail(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] text-sm text-[#120A2E]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-[#5E6582] block mb-1">Téléphone / WhatsApp</span>
                  <input
                    type="text"
                    value={settingsPhone}
                    onChange={(e) => setSettingsPhone(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] text-sm text-[#120A2E]"
                  />
                </label>
              </div>
              <label className="block">
                <span className="text-xs text-[#5E6582] block mb-1">Bio officielle / Présentation</span>
                <textarea
                  rows={3}
                  value={settingsBio}
                  onChange={(e) => setSettingsBio(e.target.value)}
                  className="w-full p-3 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] text-xs text-[#120A2E]"
                />
              </label>
              <div className="pt-3 border-t border-[#E6DFFF] grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs text-[#5E6582] block mb-1">Mot de passe actuel (si changement)</span>
                  <input
                    type="password"
                    value={currentPwd}
                    onChange={(e) => setCurrentPwd(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] text-sm text-[#120A2E]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-[#5E6582] block mb-1">Nouveau mot de passe (6+ car.)</span>
                  <input
                    type="password"
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] text-sm text-[#120A2E]"
                  />
                </label>
              </div>
              {settingsFeedback && (
                <p
                  role={settingsFeedback.kind === 'err' ? 'alert' : 'status'}
                  className={`text-xs font-semibold ${
                    settingsFeedback.kind === 'ok' ? 'text-[#0F766E]' : 'text-[#BE1847]'
                  }`}
                >
                  {settingsFeedback.text}
                </p>
              )}
              <button
                type="submit"
                className="min-h-[44px] px-6 rounded-xl bg-[#681BFF] hover:bg-[#5510E0] text-white text-xs font-bold cursor-pointer"
              >
                Enregistrer les paramètres
              </button>
              </form>
            </div>
          )}
        </div>
        </Suspense>
      </main>

      {previewOwnProfileOpen && (
        <Suspense fallback={null}>
          <ProPublicProfileModal
            isOpen={previewOwnProfileOpen}
            portalId={portal.id}
            currentViewerPortalId={portal.id}
            token={token}
            onClose={() => setPreviewOwnProfileOpen(false)}
            onContactPro={() => setPreviewOwnProfileOpen(false)}
            onNotice={(msg) => setPortalNotice(msg)}
          />
        </Suspense>
      )}
    </div>
  );
};
