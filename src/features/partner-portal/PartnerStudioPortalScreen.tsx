import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router';
import {
  Activity,
  BarChart3,
  Briefcase,
  CheckCircle2,
  Coins,
  Download,
  Eye,
  EyeOff,
  FileAudio,
  FileText,
  Handshake,
  Heart,
  Loader2,
  Lock,
  LogOut,
  MessageSquare,
  Play,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  Square,
  UploadCloud,
  Users,
  Wallet,
} from 'lucide-react';
import { CoverArtwork, DropOfficialLogo } from '../../components/CoverArtwork';
import {
  DropCrownIcon,
  DropProDBadge,
  DropTrophyCrestIcon,
  DropVerifiedBlueBadge,
} from '../../shared/ui/PremiumIcons';
import { PartnerAssistedUploadWorkspace } from './PartnerAssistedUploadWorkspace';
import {
  PartnerRealtimeAnalyticsPanel,
  type PartnerRealtimeAnalyticsData,
} from './PartnerRealtimeAnalyticsPanel';
import { PartnerProNetworkHub } from './PartnerProNetworkHub';
import { CreativeProStudioWorkspace } from './CreativeProStudioWorkspace';
import { PartnerCollaborationMatchHub } from './PartnerCollaborationMatchHub';
import { ProDemoCatalogManager } from './ProDemoCatalogManager';
import { LabelRosterManager } from './LabelRosterManager';
import { ProContractsVaultPanel } from './ProContractsVaultPanel';
import { ProPlanUpgradePanel } from './ProPlanUpgradePanel';
import { ProPricingTermsAndLegalManager } from './ProPricingTermsAndLegalManager';
import { ProPublicProfileModal } from './ProPublicProfileModal';
import {
  PartnerLogoAvatar,
  PartnerLogoUploader,
} from './components/PartnerLogoAvatar';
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

  // 1. ÉCRAN DE VERROUILLAGE PAR MOT DE PASSE (/studio/:slug)
  if (!token || !dashboard) {
    return (
      <main className="relative min-h-[100dvh] w-full bg-[#07090F] text-[#F5F2EB] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
        <div
          className="relative z-10 w-full max-w-md rounded-[28px] border border-white/[0.12] bg-[#0D1018] shadow-[0_24px_60px_rgba(3,5,12,0.85)]"
        >
          <div className="rounded-[26.5px] p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between gap-2">
              <DropOfficialLogo className="h-[24px] w-auto max-w-[130px]" />
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/35 text-[11px] font-bold text-sky-300">
                <Lock className="w-3 h-3" aria-hidden="true" />
                <span>Espace Pro Privé</span>
              </span>
            </div>

            {infoLoading ? (
              <div className="py-8 flex flex-col items-center gap-3 text-center">
                <Loader2 className="w-7 h-7 animate-spin text-amber-400" aria-hidden="true" />
                <p className="text-xs text-[#A3A9BA]">Vérification du portail Studio...</p>
              </div>
            ) : infoError || !portalInfo ? (
              <div role="alert" className="p-4 rounded-2xl bg-[#DE1B34]/15 border border-[#DE1B34]/45 text-sm text-white text-center space-y-2">
                <p className="font-bold">Portail introuvable</p>
                <p className="text-xs text-[#CBD5E1]">{infoError}</p>
              </div>
            ) : (
              <div className="space-y-5">
                <form onSubmit={handleUnlock} className="space-y-5">
                  <div className="flex items-start gap-3.5">
                    <PartnerLogoAvatar
                      logoUrl={portalInfo.logoUrl}
                      entityName={portalInfo.entityName}
                      size="lg"
                    />
                    <div className="min-w-0 space-y-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                        {ENTITY_TYPE_LABELS[portalInfo.entityType]}
                      </span>
                      <h1 className="text-2xl font-black text-white flex items-center gap-2 flex-wrap">
                        <span className="truncate">{portalInfo.entityName}</span>
                        {portalInfo.entityType === 'ARTIST' && (
                          <DropVerifiedBlueBadge className="w-5 h-5" label="Artiste Officiel Certifié Drop" />
                        )}
                      </h1>
                    </div>
                  </div>
                  <p className="text-xs text-[#A3A9BA] leading-relaxed">
                    Accès protégé par mot de passe. Consultez vos statistiques réelles, gérez votre catalogue &amp; démos, vos revenus FCFA et discutez directement avec les admins DROP.
                  </p>

                  {loginError && (
                    <div role="alert" className="p-3 rounded-xl bg-[#DE1B34]/15 border border-[#DE1B34]/45 text-xs text-rose-200 font-medium">
                      {loginError}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="partner-pwd" className="text-xs font-semibold text-[#CBD5E1]">
                        Mot de passe d’accès privé
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotOpen((v) => !v);
                          setForgotResult(null);
                        }}
                        className="text-[11px] font-bold text-amber-300 hover:text-amber-200 underline underline-offset-2 cursor-pointer"
                      >
                        {forgotOpen ? 'Fermer l’aide' : 'Mot de passe oublié ?'}
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="partner-pwd"
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="Saisissez le mot de passe fourni par DROP"
                        className="w-full min-h-[48px] pl-4 pr-11 rounded-xl bg-[#080B12] border border-white/15 focus:border-amber-400 text-sm text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg text-[#A3A9BA] hover:text-white flex items-center justify-center cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loginLoading || !passwordInput}
                    className="w-full min-h-[52px] rounded-full bg-[#DE1B34] hover:bg-[#c5172e] disabled:opacity-55 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition"
                  >
                    {loginLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Vérification...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        <span>Déverrouiller mon Studio</span>
                      </>
                    )}
                  </button>
                </form>

                {forgotOpen && (
                  <form
                    onSubmit={handleForgotPasswordSubmit}
                    className="p-4 rounded-2xl bg-[#080B12] border border-amber-400/30 space-y-3"
                  >
                    <div className="space-y-0.5">
                      <h2 className="text-xs font-extrabold text-amber-300">
                        Demander une réinitialisation de mot de passe
                      </h2>
                      <p className="text-[11px] text-[#A3A9BA]">
                        Votre demande est envoyée directement à l’administration DROP qui vous transmettra un nouveau mot de passe sécurisé.
                      </p>
                    </div>
                    <input
                      type="text"
                      required
                      value={forgotContact}
                      onChange={(e) => setForgotContact(e.target.value)}
                      placeholder="Votre numéro WhatsApp ou e-mail officiel"
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#0D1018] border border-white/15 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={forgotReason}
                      onChange={(e) => setForgotReason(e.target.value)}
                      placeholder="Précision utile (optionnel : nom du responsable)"
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#0D1018] border border-white/15 text-xs text-white"
                    />
                    {forgotResult && (
                      <div
                        role={forgotResult.kind === 'err' ? 'alert' : 'status'}
                        className={`p-2.5 rounded-xl text-[11px] font-semibold border ${
                          forgotResult.kind === 'ok'
                            ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                            : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                        }`}
                      >
                        <p>{forgotResult.text}</p>
                        {forgotResult.requestId && (
                          <p className="mt-1 font-mono text-[10px] text-emerald-300">
                            Réf. demande : {forgotResult.requestId}
                          </p>
                        )}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="submit"
                        disabled={forgotSubmitting || !forgotContact.trim()}
                        className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#07090F] text-xs font-extrabold cursor-pointer transition"
                      >
                        {forgotSubmitting ? 'Envoi...' : 'Envoyer la demande'}
                      </button>
                      <a
                        href={`https://wa.me/24174747013?text=${encodeURIComponent(
                          `Bonjour Support DROP, j'ai oublié le mot de passe de mon portail privé /studio/${portalInfo.slug} (${portalInfo.entityName}).${
                            forgotResult?.requestId ? ` Réf: ${forgotResult.requestId}` : ''
                          }`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[42px] px-3.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-xs font-bold inline-flex items-center justify-center"
                      >
                        WhatsApp Support
                      </a>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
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
    <div className="min-h-[100dvh] h-[100dvh] w-full bg-[#07090F] text-[#F5F2EB] flex flex-col overflow-hidden">
      <audio
        ref={previewElRef}
        onEnded={() => setPlayingTrackId(null)}
        className="hidden"
      >
        <track kind="captions" />
      </audio>

      {/* Top Header Studio */}
      <header className="shrink-0 border-b border-white/[0.08] bg-[#0B0E17]/95 backdrop-blur-xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <DropOfficialLogo className="h-[22px] w-auto max-w-[115px] shrink-0" />
          <div className="h-6 w-px bg-white/10 hidden sm:block" />
          <PartnerLogoAvatar
            logoUrl={portal.logoUrl}
            entityName={portal.entityName}
            size="sm"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm sm:text-base font-black text-white truncate">
                {portal.entityName}
              </h1>
              {hasBlueBadge && (
                <DropVerifiedBlueBadge className="w-4 h-4" label="Artiste Certifié DROP" />
              )}
              {hasProDBadge && (
                <DropProDBadge size={16} label="Abonnement DROP Pro actif" />
              )}
              <span className="hidden md:inline-flex px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[10px] font-bold text-[#CBD5E1]">
                {ENTITY_TYPE_LABELS[portal.entityType]}
              </span>
            </div>
            <p className="text-[11px] text-[#8A93A8] truncate">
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
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/10 text-[10.5px] font-bold text-[#CBD5E1]"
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
              className="min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-xs font-extrabold text-emerald-300 inline-flex items-center gap-1.5 cursor-pointer transition"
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
              className="min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-xs font-extrabold text-sky-300 inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="tabular-nums">{collabUnreadBadge}</span>
              <span className="hidden md:inline">Chat Pro</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void fetchDashboard()}
            aria-label="Actualiser les données"
            title="Actualiser"
            className="min-w-[40px] min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-[#E2E8F0] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${dashLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Actualiser</span>
          </button>
          <button
            type="button"
            onClick={handleLockPortal}
            aria-label="Verrouiller le portail"
            title="Verrouiller"
            className="min-w-[40px] min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-[#DE1B34]/15 hover:bg-[#DE1B34]/25 border border-[#DE1B34]/35 text-xs font-bold text-rose-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            <span className="hidden sm:inline">Verrouiller</span>
          </button>
        </div>
      </header>

      {/* Navigation par onglets */}
      <nav
        aria-label="Navigation Studio Partenaire"
        className="shrink-0 border-b border-white/[0.07] bg-[#0A0D15] px-4 sm:px-6 py-2 flex items-center gap-1.5 overflow-x-auto"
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
                  ? 'bg-[#DE1B34] text-white'
                  : 'bg-white/[0.03] hover:bg-white/[0.08] text-[#A3A9BA] hover:text-white border border-white/[0.06]'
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
                        ? 'bg-[#DE1B34] text-white'
                        : 'bg-white/15 text-white'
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
        <div className="max-w-6xl mx-auto space-y-6 pb-12">
          {portalNotice && (
            <div
              role="status"
              aria-live="polite"
              className="px-4 py-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200 flex items-center justify-between gap-2"
            >
              <span>{portalNotice}</span>
              <button
                type="button"
                onClick={() => setPortalNotice(null)}
                className="text-emerald-300 hover:text-white font-bold cursor-pointer"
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
              <div className="rounded-2xl bg-[#0D1018] border border-white/[0.09] p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-amber-300">
                    Vitrine Publique &amp; Promotion Pro
                  </span>
                  <h2 className="text-lg font-black text-white">
                    Mon Catalogue, Logo &amp; Démos Consultables
                  </h2>
                  <p className="text-xs text-[#A3A9BA] max-w-2xl">
                    Personnalisez votre logo, ajoutez vos extraits 30 s compressés ou liens YouTube, et configurez vos tarifs et conditions afin que les artistes et autres pros découvrent votre travail.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewOwnProfileOpen(true)}
                  className="min-h-[42px] px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-xs font-extrabold text-white inline-flex items-center gap-2 cursor-pointer transition"
                >
                  <Eye className="w-4 h-4 text-amber-300" aria-hidden="true" />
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
                <div className="rounded-2xl bg-[#0D1018] border border-emerald-500/25 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                      Audience en temps réel (100 % anonymisée)
                    </span>
                    <p className="text-lg font-black text-white tabular-nums">
                      {liveListenersNow.toLocaleString('fr-FR')}{' '}
                      {liveListenersNow > 1
                        ? 'auditeurs écoutent vos chansons actuellement'
                        : 'auditeur écoute vos chansons actuellement'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('REALTIME')}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-xs font-extrabold cursor-pointer transition"
                  >
                    Ouvrir le direct détaillé par titre →
                  </button>
                </div>
              )}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-4 space-y-1">
                  <span className="text-[11px] text-[#8A93A8]">Streams ECG Validés</span>
                  <p className="text-2xl font-black text-white tabular-nums">
                    {kpis.totalValidatedStreams.toLocaleString('fr-FR')}
                  </p>
                  <p className="text-[11px] text-emerald-400">
                    dont {kpis.totalOfflineValidatedStreams} hors-ligne vérifiés
                  </p>
                </div>
                <div className="rounded-2xl bg-[#0D1018] border border-amber-400/25 p-4 space-y-1">
                  <span className="text-[11px] text-amber-200/80">Revenus Nets ({portal.royaltySplitPct}%)</span>
                  <p className="text-2xl font-black text-amber-300 tabular-nums">
                    {kpis.estimatedNetRoyaltiesFcfa.toLocaleString('fr-FR')} FCFA
                  </p>
                  <p className="text-[11px] text-[#A3A9BA]">
                    Disponible : {kpis.availableBalanceFcfa.toLocaleString('fr-FR')} FCFA
                  </p>
                </div>
                <div className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-4 space-y-1">
                  <span className="text-[11px] text-[#8A93A8]">Likes &amp; Recommandations</span>
                  <p className="text-2xl font-black text-rose-400 tabular-nums">
                    {kpis.totalLikes.toLocaleString('fr-FR')}
                  </p>
                  <p className="text-[11px] text-[#A3A9BA]">
                    {kpis.totalRecommendations} recommandations • {kpis.totalLoops} boucles
                  </p>
                </div>
                <div className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-4 space-y-1">
                  <span className="text-[11px] text-[#8A93A8]">Temps d’Écoute &amp; Rétention</span>
                  <p className="text-2xl font-black text-sky-300 tabular-nums">
                    {formatDurationHm(kpis.totalListenSeconds)}
                  </p>
                  <p className="text-[11px] text-[#A3A9BA]">
                    Rétention moyenne : {kpis.avgRetentionPct}%
                  </p>
                </div>
              </div>

              {/* Progression Certification DROP */}
              <div className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <DropTrophyCrestIcon className="w-5 h-5" />
                    <div>
                      <h2 className="text-sm font-extrabold text-white">
                        Progression vers : {kpis.nextCertName}
                      </h2>
                      <p className="text-xs text-[#A3A9BA]">
                        {kpis.totalValidatedStreams.toLocaleString('fr-FR')} / {kpis.nextCertThreshold.toLocaleString('fr-FR')} streams ECG validés
                      </p>
                    </div>
                  </div>
                  <span className="text-sm font-black text-amber-300 tabular-nums">
                    {kpis.nextCertProgressPct}%
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-white/[0.08] overflow-hidden">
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
                  className="p-4 rounded-2xl bg-gradient-to-br from-[#DE1B34]/20 to-[#0D1018] border border-[#DE1B34]/35 text-left space-y-1.5 hover:brightness-110 cursor-pointer transition"
                >
                  <UploadCloud className="w-5 h-5 text-[#FF8A9A]" />
                  <p className="text-sm font-bold text-white">Soumettre une nouvelle œuvre</p>
                  <p className="text-xs text-[#CBD5E1]">
                    Uploadez votre master, réglez votre Drop et remplissez les crédits BUGADA.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('FINANCES')}
                  className="p-4 rounded-2xl bg-gradient-to-br from-amber-500/15 to-[#0D1018] border border-amber-400/35 text-left space-y-1.5 hover:brightness-110 cursor-pointer transition"
                >
                  <Coins className="w-5 h-5 text-amber-300" />
                  <p className="text-sm font-bold text-white">Suivre mes revenus &amp; retirer</p>
                  <p className="text-xs text-[#CBD5E1]">
                    Détail transparent par titre en FCFA + demandes Airtel Money / Moov Money.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('CHAT')}
                  className="p-4 rounded-2xl bg-gradient-to-br from-sky-500/15 to-[#0D1018] border border-sky-400/35 text-left space-y-1.5 hover:brightness-110 cursor-pointer transition"
                >
                  <MessageSquare className="w-5 h-5 text-sky-300" />
                  <p className="text-sm font-bold text-white">Assistance directe Admin DROP</p>
                  <p className="text-xs text-[#CBD5E1]">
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
                  className="flex-1 min-w-[220px] max-w-md min-h-[42px] px-3.5 rounded-xl bg-[#0D1018] border border-white/10 text-sm text-white"
                />
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="min-h-[42px] px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs font-bold text-white inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-amber-300" />
                  <span>Exporter rapport CSV</span>
                </button>
              </div>

              {filteredTracks.length === 0 ? (
                <div className="p-8 rounded-2xl bg-[#0D1018] border border-dashed border-white/15 text-center space-y-2">
                  <p className="text-sm font-bold text-white">
                    Aucune œuvre publiée associée à « {portal.entityName} » pour l’instant
                  </p>
                  <p className="text-xs text-[#A3A9BA]">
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
                        className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-4 space-y-3"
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
                              <h3 className="text-sm font-extrabold text-white truncate">
                                {t.title}
                              </h3>
                              <p className="text-xs text-[#A3A9BA] truncate">
                                {t.artist} • {t.album} • {t.category} • {t.audioCodec} ({t.lufsMasterLevel} LUFS)
                              </p>
                              <p className="text-[11px] font-mono text-[#8A93A8]">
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
                              className="min-h-[40px] px-3.5 rounded-xl bg-[#DE1B34]/20 hover:bg-[#DE1B34]/35 border border-[#DE1B34]/45 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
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
                          <div className="p-2.5 rounded-xl bg-[#080B12] border border-white/[0.06]">
                            <span className="text-[10px] text-[#8A93A8] block">Streams ECG</span>
                            <strong className="text-white tabular-nums">{t.realPlays}</strong>
                          </div>
                          <div className="p-2.5 rounded-xl bg-[#080B12] border border-white/[0.06]">
                            <span className="text-[10px] text-[#8A93A8] block">Hors-Ligne</span>
                            <strong className="text-emerald-300 tabular-nums">{t.offlineValidatedPlays}</strong>
                          </div>
                          <div className="p-2.5 rounded-xl bg-[#080B12] border border-white/[0.06]">
                            <span className="text-[10px] text-[#8A93A8] block">Likes</span>
                            <strong className="text-rose-300 tabular-nums inline-flex items-center gap-1">
                              <Heart className="w-3 h-3" /> {t.likesCount}
                            </strong>
                          </div>
                          <div className="p-2.5 rounded-xl bg-[#080B12] border border-white/[0.06]">
                            <span className="text-[10px] text-[#8A93A8] block">Boucles</span>
                            <strong className="text-white tabular-nums">{t.loopPlaysCount}</strong>
                          </div>
                          <div className="p-2.5 rounded-xl bg-[#080B12] border border-white/[0.06]">
                            <span className="text-[10px] text-[#8A93A8] block">Revenu Brut</span>
                            <strong className="text-[#CBD5E1] tabular-nums">
                              {t.grossRevenueFcfa.toLocaleString('fr-FR')} F
                            </strong>
                          </div>
                          <div className="p-2.5 rounded-xl bg-[#080B12] border border-amber-400/25">
                            <span className="text-[10px] text-amber-200/80 block">Ma Part Nette</span>
                            <strong className="text-amber-300 tabular-nums">
                              {t.netPartnerRevenueFcfa.toLocaleString('fr-FR')} FCFA
                            </strong>
                          </div>
                        </div>

                        <p className="text-[11px] text-[#8A93A8]">
                          Crédits enregistrés — Beatmaker : <span className="text-[#CBD5E1]">{t.beatmakerName}</span> • Ingé Son : <span className="text-[#CBD5E1]">{t.soundEngineerName}</span> • Parolier : <span className="text-[#CBD5E1]">{t.lyricistName}</span> • Label : <span className="text-[#CBD5E1]">{t.labelName}</span>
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
              <h2 className="text-base font-extrabold text-white">
                Historique &amp; statut de vos œuvres soumises ({dashboard.submissions.length})
              </h2>
              {dashboard.submissions.length === 0 ? (
                <div className="p-8 rounded-2xl bg-[#0D1018] border border-dashed border-white/15 text-center text-xs text-[#A3A9BA]">
                  Aucune œuvre soumise depuis ce portail pour le moment.
                </div>
              ) : (
                dashboard.submissions.map((sub) => (
                  <div
                    key={sub.id}
                    className="p-4 rounded-2xl bg-[#0D1018] border border-white/[0.08] flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-white">{sub.title}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            sub.status === 'APPROVED_PUBLISHED'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
                              : sub.status === 'REJECTED'
                                ? 'bg-rose-500/15 text-rose-300 border-rose-400/35'
                                : sub.status === 'CHANGES_REQUESTED'
                                  ? 'bg-amber-500/15 text-amber-300 border-amber-400/35'
                                  : 'bg-sky-500/15 text-sky-300 border-sky-400/35'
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
                      <p className="text-xs text-[#A3A9BA]">
                        {sub.artist} • {sub.album} ({sub.category}) • Drop à {sub.dropStart}s ({sub.dropDuration}s)
                      </p>
                      {sub.adminReviewNote && (
                        <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-400/25 rounded-lg px-2.5 py-1.5 mt-1">
                          Note Admin DROP : {sub.adminReviewNote}
                        </p>
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-[#8A93A8]">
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
                <div className="rounded-2xl bg-[#0D1018] border border-amber-400/30 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                      <DropCrownIcon className="w-5 h-5" />
                      <span>Relevé Financier Transparent (FCFA)</span>
                    </h2>
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="text-xs text-amber-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> CSV
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-[#080B12] border border-white/[0.06]">
                      <span className="text-[#8A93A8] block">Revenu Brut</span>
                      <strong className="text-sm text-white tabular-nums">
                        {kpis.estimatedGrossRevenueFcfa.toLocaleString('fr-FR')} F
                      </strong>
                    </div>
                    <div className="p-3 rounded-xl bg-[#080B12] border border-white/[0.06]">
                      <span className="text-[#8A93A8] block">Ma Part ({portal.royaltySplitPct}%)</span>
                      <strong className="text-sm text-amber-300 tabular-nums">
                        {kpis.estimatedNetRoyaltiesFcfa.toLocaleString('fr-FR')} F
                      </strong>
                    </div>
                    <div className="p-3 rounded-xl bg-[#080B12] border border-white/[0.06]">
                      <span className="text-[#8A93A8] block">Déjà retiré</span>
                      <strong className="text-sm text-[#CBD5E1] tabular-nums">
                        {kpis.withdrawnFcfa.toLocaleString('fr-FR')} F
                      </strong>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/35">
                      <span className="text-emerald-200 block">Solde Disponible</span>
                      <strong className="text-sm text-emerald-300 tabular-nums">
                        {kpis.availableBalanceFcfa.toLocaleString('fr-FR')} FCFA
                      </strong>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#8A93A8]">
                    Barème de calcul transparence : {kpis.rateFcfaPerStream} FCFA par stream ECG organique validé (en ligne + hors-ligne vérifié) × votre part contractuelle de {portal.royaltySplitPct}%.
                  </p>
                </div>

                <div className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-5 space-y-3">
                  <h3 className="text-sm font-bold text-white">
                    Historique des demandes de versement ({dashboard.payouts.length})
                  </h3>
                  {dashboard.payouts.length === 0 ? (
                    <p className="text-xs text-[#8A93A8]">Aucune demande de retrait enregistrée.</p>
                  ) : (
                    dashboard.payouts.map((pay) => (
                      <div
                        key={pay.id}
                        className="p-3 rounded-xl bg-[#080B12] border border-white/[0.06] flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-bold text-white tabular-nums">
                            {pay.amountFcfa.toLocaleString('fr-FR')} FCFA via {pay.payoutOperator}
                          </p>
                          <p className="text-[11px] text-[#8A93A8]">
                            Compte : {pay.payoutAccount} • {new Date(pay.requestedAtIso).toLocaleDateString('fr-FR')}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-300 text-[10px] font-bold">
                          {pay.status}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <form
                onSubmit={handleRequestPayout}
                className="lg:col-span-5 rounded-2xl bg-[#0D1018] border border-white/[0.09] p-5 space-y-4 h-fit"
              >
                <h3 className="text-sm font-extrabold text-white">Demander un versement</h3>
                <label className="block">
                  <span className="text-xs text-[#A3A9BA] block mb-1">Montant (FCFA — min 1 000)</span>
                  <input
                    type="number"
                    min={1000}
                    max={Math.max(1000, kpis.availableBalanceFcfa)}
                    value={payoutAmount}
                    onChange={(e) => setPayoutAmount(e.target.value)}
                    placeholder="Ex : 25000"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-[#A3A9BA] block mb-1">Canal de paiement</span>
                  <select
                    value={payoutOperator}
                    onChange={(e) =>
                      setPayoutOperator(
                        e.target.value as 'AIRTEL_MONEY' | 'MOOV_MONEY' | 'BANK_IBAN'
                      )
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
                  >
                    <option value="AIRTEL_MONEY">Airtel Money</option>
                    <option value="MOOV_MONEY">Moov Money</option>
                    <option value="BANK_IBAN">Virement Bancaire (IBAN)</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs text-[#A3A9BA] block mb-1">Numéro Mobile Money ou IBAN</span>
                  <input
                    type="text"
                    required
                    value={payoutAccount}
                    onChange={(e) => setPayoutAccount(e.target.value)}
                    placeholder="Numéro Mobile Money ou IBAN"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
                  />
                </label>
                {payoutFeedback && (
                  <p
                    role={payoutFeedback.kind === 'err' ? 'alert' : 'status'}
                    className={`text-xs font-semibold ${
                      payoutFeedback.kind === 'ok' ? 'text-emerald-300' : 'text-rose-300'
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
            <div className="rounded-2xl bg-[#0D1018] border border-white/[0.09] flex flex-col h-[560px] overflow-hidden">
              <div className="p-4 border-b border-white/[0.08] flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
                    <span>Assistance Directe Équipe Admin DROP</span>
                    <DropVerifiedBlueBadge className="w-4 h-4" />
                  </h2>
                  <p className="text-xs text-[#A3A9BA]">
                    Posez vos questions sur vos œuvres, vos droits, votre mise en avant ou vos paiements.
                  </p>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {dashboard.messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-xs text-[#8A93A8] space-y-1">
                    <MessageSquare className="w-6 h-6 text-sky-400" />
                    <p className="font-semibold text-[#CBD5E1]">Démarrez la conversation avec DROP</p>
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
                              ? 'bg-[#DE1B34]/25 border border-[#DE1B34]/45 text-white'
                              : 'bg-[#141A29] border border-sky-400/35 text-[#F5F2EB]'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-[10px] font-bold">
                            <span className={isMine ? 'text-rose-200' : 'text-sky-300'}>
                              {m.senderName}
                            </span>
                            {!isMine && <DropVerifiedBlueBadge className="w-3 h-3" />}
                            <time
                              dateTime={m.createdAtIso}
                              title={new Date(m.createdAtIso).toLocaleString('fr-FR')}
                              className="text-[#8A93A8] font-normal tabular-nums"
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
                className="p-3 border-t border-white/[0.08] bg-[#090C13] flex flex-wrap sm:flex-nowrap items-center gap-2"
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
                  className="min-h-[42px] px-2.5 rounded-xl bg-[#111622] border border-white/10 text-xs text-white"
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
                  className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#111622] border border-white/10 text-sm text-white"
                />
                <button
                  type="submit"
                  disabled={sendingChat || !chatText.trim()}
                  className="min-h-[42px] px-4 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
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
                className="rounded-2xl bg-[#0D1018] border border-white/[0.09] p-5 space-y-4 max-w-2xl"
              >
              <h2 className="text-base font-extrabold text-white">
                Coordonnées, Paiement &amp; Mot de Passe du Portail
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs text-[#A3A9BA] block mb-1">E-mail de contact</span>
                  <input
                    type="email"
                    value={settingsEmail}
                    onChange={(e) => setSettingsEmail(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-[#A3A9BA] block mb-1">Téléphone / WhatsApp</span>
                  <input
                    type="text"
                    value={settingsPhone}
                    onChange={(e) => setSettingsPhone(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
                  />
                </label>
              </div>
              <label className="block">
                <span className="text-xs text-[#A3A9BA] block mb-1">Bio officielle / Présentation</span>
                <textarea
                  rows={3}
                  value={settingsBio}
                  onChange={(e) => setSettingsBio(e.target.value)}
                  className="w-full p-3 rounded-xl bg-[#080B12] border border-white/10 text-xs text-white"
                />
              </label>
              <div className="pt-3 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs text-[#A3A9BA] block mb-1">Mot de passe actuel (si changement)</span>
                  <input
                    type="password"
                    value={currentPwd}
                    onChange={(e) => setCurrentPwd(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-[#A3A9BA] block mb-1">Nouveau mot de passe (6+ car.)</span>
                  <input
                    type="password"
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
                  />
                </label>
              </div>
              {settingsFeedback && (
                <p
                  role={settingsFeedback.kind === 'err' ? 'alert' : 'status'}
                  className={`text-xs font-semibold ${
                    settingsFeedback.kind === 'ok' ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {settingsFeedback.text}
                </p>
              )}
              <button
                type="submit"
                className="min-h-[44px] px-6 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] text-white text-xs font-bold cursor-pointer"
              >
                Enregistrer les paramètres
              </button>
              </form>
            </div>
          )}
        </div>
      </main>

      <ProPublicProfileModal
        isOpen={previewOwnProfileOpen}
        portalId={portal.id}
        currentViewerPortalId={portal.id}
        token={token}
        onClose={() => setPreviewOwnProfileOpen(false)}
        onContactPro={() => setPreviewOwnProfileOpen(false)}
        onNotice={(msg) => setPortalNotice(msg)}
      />
    </div>
  );
};
