import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Ban,
  Bot,
  CheckCircle2,
  CheckSquare,
  Eye,
  EyeOff,
  FileWarning,
  Flag,
  History,
  Layers,
  LayoutGrid,
  LayoutList,
  MessageSquareWarning,
  Mic,
  Plus,
  RefreshCw,
  Scale,
  Search,
  ShieldAlert,
  Sliders,
  Square,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { useAuthStore } from '../../../../auth/stores/useAuthStore';
import { ListRowsSkeleton } from '../../../../../shared/ui/DropSkeleton';
import { CensoredSafeText } from '../../../../../shared/ui/CensoredSafeText';
import { FeedVideoPlayer } from '../../../../social-feed/components/FeedVideoPlayer';
import { triggerAdminInboxRefresh } from '../../../hooks/useAdminInboxCounts';
import {
  ModerationInspectionModal,
  type InspectableCommentReport,
  type InspectableFeedReport,
  type InspectedModerationTarget,
} from './ModerationInspectionModal';
import type { ReturnTypeUseDropPlatformController } from '../../../../listener/hooks/useDropPlatformController';

type ModerationTab =
  | 'FEED_REPORTS'
  | 'COMMENT_REPORTS'
  | 'PUBLICATIONS_MANAGER'
  | 'PRO_REPORTS'
  | 'CREDIT_DISPUTES'
  | 'AUTOMATIONS'
  | 'HISTORY';

interface AdminManagedPostItem {
  id: string;
  archetype: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  caption: string;
  createdAtIso: string;
  videoDurationSec?: number;
  hiddenByModeration?: boolean;
  series?: {
    seriesId: string;
    seriesTitle: string;
    episodeNumber: number;
    plannedTotalEpisodes?: number | null;
    episodeTitle?: string;
  };
  target?: { title?: string; entityName?: string };
  likedByUserIds?: string[];
  comments?: Array<{ id: string; voiceNoteUrl?: string }>;
}

type FeedPostReportItem = InspectableFeedReport;
type CommentReportItem = InspectableCommentReport;

interface ProAbuseReportItem {
  id: string;
  reportedPortalId: string;
  reportedPortalName: string;
  targetType: 'PROFILE' | 'DEMO' | 'CHAT' | 'REVIEW';
  targetId: string;
  reporterName: string;
  reason: string;
  details: string;
  status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED_ACTION_TAKEN' | 'DISMISSED';
  createdAtIso: string;
}

interface ModerationRulesConfig {
  autoHideReportThreshold: number;
  autoSuspendStrikesThreshold: number;
  blockedKeywords: string[];
  blockExternalLinks: boolean;
  zeroToleranceMode: boolean;
  updatedAtIso: string;
  updatedBy: string;
}

interface ModerationDecisionItem {
  id: string;
  actorName: string;
  automated: boolean;
  targetType: string;
  targetId: string;
  action: string;
  summary: string;
  createdAtIso: string;
}

const REASON_LABELS: Record<string, string> = {
  LINK_DETECTED: 'Lien externe censuré (Auto)',
  SCRIPT_DETECTED: 'Script bloqué & neutralisé (Auto)',
  SPAM: 'Spam / Publicité',
  HARASSMENT: 'Harcèlement / Haine',
  HATE_SPEECH: 'Discours haineux',
  COPYRIGHT: 'Droits d’auteur / Usurpation',
  INAPPROPRIATE: 'Contenu inapproprié',
  INAPPROPRIATE_AUDIO: 'Note vocale inappropriée',
  ABUSIVE_COMMENT: 'Commentaire abusif',
  OTHER: 'Autre motif',
};

type ModerationSortKey = 'NEWEST' | 'OLDEST' | 'MOST_REPORTED' | 'MOST_STRIKES' | 'AUTHOR_AZ';
type ModerationViewMode = 'LIST' | 'GRID';

function formatTimeFr(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export interface AdminModerationWorkspaceProps {
  ctrl: ReturnTypeUseDropPlatformController;
}

export const AdminModerationWorkspace: React.FC<AdminModerationWorkspaceProps> = ({ ctrl }) => {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [activeTab, setActiveTab] = useState<ModerationTab>('FEED_REPORTS');
  const [statusFilter, setStatusFilter] = useState<'OPEN' | 'ALL'>('OPEN');
  const [viewMode, setViewMode] = useState<ModerationViewMode>('LIST');
  const [searchQuery, setSearchQuery] = useState('');
  const [reasonFilter, setReasonFilter] = useState<string>('ALL');
  const [mediaFilter, setMediaFilter] = useState<'ALL' | 'VIDEO' | 'TEXT' | 'CENSORED'>('ALL');
  const [sortBy, setSortBy] = useState<ModerationSortKey>('NEWEST');
  const [inspectedTarget, setInspectedTarget] = useState<InspectedModerationTarget>(null);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [feedReports, setFeedReports] = useState<FeedPostReportItem[]>([]);
  const [commentReports, setCommentReports] = useState<CommentReportItem[]>([]);
  const [allPlatformPosts, setAllPlatformPosts] = useState<AdminManagedPostItem[]>([]);
  const [pubFilter, setPubFilter] = useState<'ALL' | 'SERIES' | 'VOICE' | 'HIDDEN'>('ALL');
  const [proReports, setProReports] = useState<ProAbuseReportItem[]>([]);
  const [decisions, setDecisions] = useState<ModerationDecisionItem[]>([]);
  const [rules, setRules] = useState<ModerationRulesConfig>({
    autoHideReportThreshold: 3,
    autoSuspendStrikesThreshold: 3,
    blockedKeywords: ['arnaque', 'phishing', 'escroquerie'],
    blockExternalLinks: false,
    zeroToleranceMode: false,
    updatedAtIso: new Date().toISOString(),
    updatedBy: 'Système DROP',
  });

  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [focusedIndex, setFocusedIndex] = useState<number>(0);
  const [newKeyword, setNewKeyword] = useState('');
  const [savingRules, setSavingRules] = useState(false);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    }),
    [accessToken]
  );

  const fetchAll = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [fRes, cRes, pRes, rRes, dRes, postsRes] = await Promise.all([
        fetch('/api/admin/feed/reports', { headers: authHeaders, cache: 'no-store' }),
        fetch('/api/admin/feed/comment-reports', { headers: authHeaders, cache: 'no-store' }),
        fetch('/api/admin/pro-reports', { headers: authHeaders, cache: 'no-store' }),
        fetch('/api/admin/moderation/rules', { headers: authHeaders, cache: 'no-store' }),
        fetch('/api/admin/moderation/decisions?limit=60', { headers: authHeaders, cache: 'no-store' }),
        fetch('/api/admin/feed/posts', { headers: authHeaders, cache: 'no-store' }),
      ]);
      if (fRes.ok) {
        const d = (await fRes.json()) as { reports?: FeedPostReportItem[] };
        if (Array.isArray(d.reports)) setFeedReports(d.reports);
      }
      if (cRes.ok) {
        const d = (await cRes.json()) as { reports?: CommentReportItem[] };
        if (Array.isArray(d.reports)) setCommentReports(d.reports);
      }
      if (pRes.ok) {
        const d = (await pRes.json()) as { reports?: ProAbuseReportItem[] };
        if (Array.isArray(d.reports)) setProReports(d.reports);
      }
      if (rRes.ok) {
        const d = (await rRes.json()) as { rules?: ModerationRulesConfig };
        if (d.rules) setRules(d.rules);
      }
      if (dRes.ok) {
        const d = (await dRes.json()) as { decisions?: ModerationDecisionItem[] };
        if (Array.isArray(d.decisions)) setDecisions(d.decisions);
      }
      if (postsRes.ok) {
        const d = (await postsRes.json()) as { posts?: AdminManagedPostItem[] };
        if (Array.isArray(d.posts)) setAllPlatformPosts(d.posts);
      }
    } finally {
      setLoading(false);
    }
  }, [accessToken, authHeaders]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  // Contestations de crédits en temps réel sur tout le catalogue
  const openCreditDisputes = useMemo(() => {
    const list: {
      trackId: string;
      trackTitle: string;
      artist: string;
      creditId: string;
      entityName: string;
      role: 'BEATMAKER' | 'ENGINEER' | 'LYRICIST';
      reason: string;
    }[] = [];
    for (const t of ctrl.allTracksFlat || []) {
      const hs = t.creditHandshake;
      if (hs && hs.status === 'DISPUTED') {
        const disputedRole: 'BEATMAKER' | 'ENGINEER' | 'LYRICIST' =
          hs.lyricistStatus === 'DISPUTED_ESCROW'
            ? 'LYRICIST'
            : hs.recordingEngineerStatus === 'DISPUTED_ESCROW' ||
                hs.mixingEngineerStatus === 'DISPUTED_ESCROW' ||
                hs.masteringEngineerStatus === 'DISPUTED_ESCROW'
              ? 'ENGINEER'
              : 'BEATMAKER';
        const entityName =
          disputedRole === 'LYRICIST'
            ? t.lyricistName || t.artist
            : disputedRole === 'ENGINEER'
              ? t.soundEngineerName || t.mixingEngineerName || t.artist
              : t.beatmakerName || t.artist;
        list.push({
          trackId: t.id,
          trackTitle: t.title,
          artist: t.artist,
          creditId: `${t.id}-${disputedRole}`,
          entityName,
          role: disputedRole,
          reason: hs.disputeReason || 'Contestation de crédit déposée',
        });
      }
    }
    return list;
  }, [ctrl.allTracksFlat]);

  const openFeedCount = feedReports.filter((r) => r.status === 'OPEN').length;
  const openCommentCount = commentReports.filter((r) => r.status === 'OPEN').length;
  const openProCount = proReports.filter(
    (r) => r.status === 'OPEN' || r.status === 'UNDER_REVIEW'
  ).length;

  const visibleFeedReports = useMemo(() => {
    let list =
      statusFilter === 'OPEN'
        ? feedReports.filter((r) => r.status === 'OPEN')
        : [...feedReports];

    if (reasonFilter === 'LINK_OR_SCRIPT') {
      list = list.filter(
        (r) =>
          r.reasonId === 'LINK_DETECTED' ||
          r.reasonId === 'SCRIPT_DETECTED' ||
          Boolean(r.postSnapshot?.rawUncensoredCaption)
      );
    } else if (reasonFilter !== 'ALL') {
      list = list.filter((r) => r.reasonId === reasonFilter);
    }

    if (mediaFilter === 'VIDEO') {
      list = list.filter((r) => Boolean(r.postSnapshot?.videoIdbKey));
    } else if (mediaFilter === 'TEXT') {
      list = list.filter((r) => !r.postSnapshot?.videoIdbKey);
    } else if (mediaFilter === 'CENSORED') {
      list = list.filter(
        (r) =>
          Boolean(r.postSnapshot?.rawUncensoredCaption) ||
          r.reasonId === 'LINK_DETECTED' ||
          r.reasonId === 'SCRIPT_DETECTED'
      );
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((r) => {
        const snap = r.postSnapshot;
        return (
          r.reporterName.toLowerCase().includes(q) ||
          r.reasonId.toLowerCase().includes(q) ||
          r.postId.toLowerCase().includes(q) ||
          (snap?.authorName || '').toLowerCase().includes(q) ||
          (snap?.authorHandle || '').toLowerCase().includes(q) ||
          (snap?.caption || '').toLowerCase().includes(q) ||
          (snap?.rawUncensoredCaption || '').toLowerCase().includes(q) ||
          (snap?.targetTitle || '').toLowerCase().includes(q)
        );
      });
    }

    list.sort((a, b) => {
      if (sortBy === 'OLDEST') {
        return Date.parse(a.createdAtIso) - Date.parse(b.createdAtIso);
      }
      if (sortBy === 'MOST_REPORTED') {
        return (b.distinctReportersCount ?? 0) - (a.distinctReportersCount ?? 0);
      }
      if (sortBy === 'MOST_STRIKES') {
        return (b.authorStrikesCount ?? 0) - (a.authorStrikesCount ?? 0);
      }
      if (sortBy === 'AUTHOR_AZ') {
        return (a.postSnapshot?.authorName || '').localeCompare(b.postSnapshot?.authorName || '');
      }
      return Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso);
    });
    return list;
  }, [feedReports, statusFilter, reasonFilter, mediaFilter, searchQuery, sortBy]);

  const visibleCommentReports = useMemo(() => {
    let list =
      statusFilter === 'OPEN'
        ? commentReports.filter((r) => r.status === 'OPEN')
        : [...commentReports];

    if (reasonFilter === 'LINK_OR_SCRIPT') {
      list = list.filter(
        (r) =>
          r.reasonId === 'LINK_DETECTED' ||
          r.reasonId === 'SCRIPT_DETECTED' ||
          Boolean(r.rawUncensoredBody)
      );
    } else if (reasonFilter !== 'ALL') {
      list = list.filter((r) => r.reasonId === reasonFilter);
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (r) =>
          r.commentAuthorName.toLowerCase().includes(q) ||
          r.reporterName.toLowerCase().includes(q) ||
          r.commentBody.toLowerCase().includes(q) ||
          (r.rawUncensoredBody || '').toLowerCase().includes(q) ||
          r.postTitle.toLowerCase().includes(q)
      );
    }

    list.sort((a, b) => {
      if (sortBy === 'OLDEST') return Date.parse(a.createdAtIso) - Date.parse(b.createdAtIso);
      if (sortBy === 'AUTHOR_AZ') return a.commentAuthorName.localeCompare(b.commentAuthorName);
      return Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso);
    });
    return list;
  }, [commentReports, statusFilter, reasonFilter, searchQuery, sortBy]);

  const visibleProReports = useMemo(
    () =>
      statusFilter === 'OPEN'
        ? proReports.filter((r) => r.status === 'OPEN' || r.status === 'UNDER_REVIEW')
        : proReports,
    [proReports, statusFilter]
  );

  const resolveFeedReport = useCallback(
    async (
      reportId: string,
      decision: 'DISMISSED' | 'POST_REMOVED' | 'APPROVED_RESTORED' | 'KEEP_CENSORED',
      suspendAuthor = false
    ) => {
      setBusyId(reportId);
      try {
        const res = await fetch(`/api/admin/feed/reports/${encodeURIComponent(reportId)}`, {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({ decision, suspendAuthor }),
        });
        if (res.ok) {
          const data = (await res.json()) as { autoSuspended?: boolean };
          setNotice(
            decision === 'POST_REMOVED'
              ? data.autoSuspended
                ? 'Contenu retiré et compte auteur suspendu.'
                : 'Publication / vidéo retirée de React.'
              : decision === 'APPROVED_RESTORED'
                ? 'Contenu examiné et affiché tel quel sur React.'
                : decision === 'KEEP_CENSORED'
                  ? 'Censure chiffrée maintenue définitivement.'
                  : 'Signalement classé sans suite.'
          );
          setInspectedTarget((prev) =>
            prev?.kind === 'FEED' && prev.report.id === reportId ? null : prev
          );
          setSelectedIds((prev) => {
            const copy = { ...prev };
            delete copy[reportId];
            return copy;
          });
          await fetchAll();
          triggerAdminInboxRefresh();
        }
      } finally {
        setBusyId(null);
      }
    },
    [authHeaders, fetchAll]
  );

  const handleBulkFeedResolve = async (decision: 'DISMISSED' | 'POST_REMOVED') => {
    const ids = visibleFeedReports.filter((r) => selectedIds[r.id]).map((r) => r.id);
    if (ids.length === 0) return;
    setBusyId('bulk');
    try {
      const res = await fetch('/api/admin/feed/reports/bulk', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ reportIds: ids, decision }),
      });
      if (res.ok) {
        setSelectedIds({});
        setNotice(
          `${ids.length} signalement(s) traités en masse (${
            decision === 'POST_REMOVED' ? 'contenus retirés' : 'classés sans suite'
          }).`
        );
        await fetchAll();
        triggerAdminInboxRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const resolveCommentReport = async (
    reportId: string,
    decision: 'DISMISSED' | 'COMMENT_REMOVED' | 'APPROVED_RESTORED' | 'KEEP_CENSORED'
  ) => {
    setBusyId(reportId);
    try {
      const res = await fetch(`/api/admin/feed/comment-reports/${encodeURIComponent(reportId)}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ decision }),
      });
      if (res.ok) {
        setNotice(
          decision === 'COMMENT_REMOVED'
            ? 'Commentaire retiré de React.'
            : decision === 'APPROVED_RESTORED'
              ? 'Commentaire approuvé et affiché tel quel.'
              : decision === 'KEEP_CENSORED'
                ? 'Censure chiffrée maintenue sur le commentaire.'
                : 'Signalement de commentaire classé sans suite.'
        );
        setInspectedTarget((prev) =>
          prev?.kind === 'COMMENT' && prev.report.id === reportId ? null : prev
        );
        await fetchAll();
        triggerAdminInboxRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkCommentResolve = async (decision: 'DISMISSED' | 'COMMENT_REMOVED') => {
    const ids = visibleCommentReports.filter((r) => selectedIds[r.id]).map((r) => r.id);
    if (ids.length === 0) return;
    setBusyId('bulk');
    try {
      const res = await fetch('/api/admin/feed/comment-reports/bulk', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ reportIds: ids, decision }),
      });
      if (res.ok) {
        setSelectedIds({});
        setNotice(`${ids.length} signalement(s) de commentaires traités en masse.`);
        await fetchAll();
        triggerAdminInboxRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const resolveProReport = async (
    reportId: string,
    status: 'DISMISSED' | 'RESOLVED_ACTION_TAKEN',
    suspendReportedPortal = false
  ) => {
    setBusyId(reportId);
    try {
      const res = await fetch(`/api/admin/pro-reports/${encodeURIComponent(reportId)}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          status,
          suspendReportedPortal,
          hideReportedDemo: status === 'RESOLVED_ACTION_TAKEN',
          adminResolutionNote: suspendReportedPortal
            ? 'Portail suspendu depuis Console Modération'
            : 'Traité depuis Console Modération',
        }),
      });
      if (res.ok) {
        setNotice(
          suspendReportedPortal
            ? 'Portail Pro suspendu et signalement clôturé.'
            : 'Signalement Pro traité.'
        );
        await fetchAll();
        triggerAdminInboxRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveRules = async (nextRules: ModerationRulesConfig) => {
    setSavingRules(true);
    try {
      const res = await fetch('/api/admin/moderation/rules', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify(nextRules),
      });
      if (res.ok) {
        const d = (await res.json()) as { rules?: ModerationRulesConfig };
        if (d.rules) setRules(d.rules);
        setNotice('Automatismes de modération enregistrés et actifs en temps réel.');
        await fetchAll();
      }
    } finally {
      setSavingRules(false);
    }
  };

  // Raccourcis clavier Speed-Queue sur l'onglet Fil & Vidéos (J/K = naviguer, I = ignorer, R = retirer, S = suspendre)
  useEffect(() => {
    if (activeTab !== 'FEED_REPORTS' || visibleFeedReports.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      const target = visibleFeedReports[focusedIndex];
      if (key === 'j') {
        e.preventDefault();
        setFocusedIndex((i) => Math.min(visibleFeedReports.length - 1, i + 1));
      } else if (key === 'k') {
        e.preventDefault();
        setFocusedIndex((i) => Math.max(0, i - 1));
      } else if (key === 'i' && target && target.status === 'OPEN') {
        e.preventDefault();
        void resolveFeedReport(target.id, 'DISMISSED', false);
      } else if (key === 'r' && target && target.status === 'OPEN') {
        e.preventDefault();
        void resolveFeedReport(target.id, 'POST_REMOVED', false);
      } else if (key === 's' && target && target.status === 'OPEN') {
        e.preventDefault();
        void resolveFeedReport(target.id, 'POST_REMOVED', true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, visibleFeedReports, focusedIndex, resolveFeedReport]);

  const selectedCount = useMemo(() => {
    const activeList =
      activeTab === 'FEED_REPORTS'
        ? visibleFeedReports
        : activeTab === 'COMMENT_REPORTS'
          ? visibleCommentReports
          : [];
    return activeList.filter((item) => selectedIds[item.id]).length;
  }, [activeTab, visibleFeedReports, visibleCommentReports, selectedIds]);

  const toggleSelectAll = () => {
    const activeList =
      activeTab === 'FEED_REPORTS'
        ? visibleFeedReports
        : activeTab === 'COMMENT_REPORTS'
          ? visibleCommentReports
          : [];
    if (selectedCount === activeList.length && activeList.length > 0) {
      setSelectedIds({});
    } else {
      const map: Record<string, boolean> = {};
      activeList.forEach((item) => {
        map[item.id] = true;
      });
      setSelectedIds(map);
    }
  };

  const tabs: { id: ModerationTab; label: string; count?: number; icon: React.ReactNode }[] = [
    {
      id: 'FEED_REPORTS',
      label: 'React & Vidéos',
      count: openFeedCount,
      icon: <Video className="w-3.5 h-3.5" />,
    },
    {
      id: 'COMMENT_REPORTS',
      label: 'Commentaires',
      count: openCommentCount,
      icon: <MessageSquareWarning className="w-3.5 h-3.5" />,
    },
    {
      id: 'PUBLICATIONS_MANAGER',
      label: 'Publications & Séries',
      count: allPlatformPosts.length,
      icon: <Layers className="w-3.5 h-3.5" />,
    },
    {
      id: 'PRO_REPORTS',
      label: 'Pros & Avis',
      count: openProCount,
      icon: <Flag className="w-3.5 h-3.5" />,
    },
    {
      id: 'CREDIT_DISPUTES',
      label: 'Réclamations Crédits',
      count: openCreditDisputes.length,
      icon: <Scale className="w-3.5 h-3.5" />,
    },
    {
      id: 'AUTOMATIONS',
      label: 'Automatismes',
      icon: <Bot className="w-3.5 h-3.5" />,
    },
    {
      id: 'HISTORY',
      label: 'Historique',
      count: decisions.length,
      icon: <History className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div className="flex flex-col gap-4 w-full text-xs">
      {/* En-tête Console Modération + Raccourcis Speed-Queue */}
      <div className="rounded-2xl bg-[#0D1017] border border-white/[0.08] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <ShieldAlert className="w-4 h-4 text-[#DE1B34] shrink-0" />
            <h2 className="text-sm font-extrabold text-white">
              Console de Modération &amp; Réclamations Unifiée
            </h2>
            {rules.zeroToleranceMode && (
              <span className="px-2 py-0.5 rounded-full bg-[#DE1B34] text-white text-[10px] font-extrabold">
                MODE ZÉRO TOLÉRANCE ACTIF
              </span>
            )}
          </div>
          <p className="text-[11px] text-[#A3A9BA]">
            Triage rapide clavier : <kbd className="px-1 rounded bg-white/10 text-white">J</kbd>/
            <kbd className="px-1 rounded bg-white/10 text-white">K</kbd> naviguer ·{' '}
            <kbd className="px-1 rounded bg-white/10 text-white">I</kbd> ignorer ·{' '}
            <kbd className="px-1 rounded bg-white/10 text-white">R</kbd> retirer ·{' '}
            <kbd className="px-1 rounded bg-white/10 text-white">S</kbd> retirer + suspendre
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex rounded-xl bg-[#07090E] border border-white/10 p-0.5">
            {(['OPEN', 'ALL'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => {
                  setStatusFilter(f);
                  setSelectedIds({});
                }}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                  statusFilter === f ? 'bg-[#DE1B34] text-white' : 'text-[#A3A9BA] hover:text-white'
                }`}
              >
                {f === 'OPEN' ? 'À traiter' : 'Tout voir'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              void fetchAll();
              triggerAdminInboxRefresh();
            }}
            aria-label="Actualiser les files de modération"
            className="min-h-[36px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Actualiser</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 flex items-center justify-between gap-2"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-emerald-300 hover:text-white cursor-pointer"
            aria-label="Fermer la notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Onglets avec pastilles exactes */}
      <div
        role="tablist"
        aria-label="Files de modération Admin"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
      >
        {tabs.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveTab(t.id);
                setSelectedIds({});
                setFocusedIndex(0);
              }}
              className={`min-h-[40px] px-3.5 rounded-xl font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer border transition ${
                active
                  ? 'bg-[#DE1B34] border-[#DE1B34] text-white'
                  : 'bg-[#0D1017] border-white/10 text-[#A3A9BA] hover:text-white'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              {typeof t.count === 'number' && t.count > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold tabular-nums ${
                    active
                      ? 'bg-white text-[#DE1B34]'
                      : t.id === 'HISTORY'
                        ? 'bg-white/10 text-[#CBD5E1]'
                        : 'bg-[#DE1B34] text-white'
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Barre de recherche, tri avancé, filtres & bascule Liste / Grille */}
      {(activeTab === 'FEED_REPORTS' || activeTab === 'COMMENT_REPORTS') && (
        <div className="rounded-2xl bg-[#0D1017] border border-white/[0.08] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher auteur, motif, lien/script, texte, titre…"
                aria-label="Rechercher dans les signalements"
                className="w-full min-h-[38px] pl-9 pr-3 rounded-xl bg-[#07090E] border border-white/10 text-xs text-white placeholder-[#64748B] focus:outline-none focus:border-[#F2C45A]"
              />
            </div>

            <select
              value={reasonFilter}
              onChange={(e) => setReasonFilter(e.target.value)}
              aria-label="Filtrer par motif"
              className="min-h-[38px] px-3 rounded-xl bg-[#07090E] border border-white/10 text-xs text-[#E2E8F0] focus:outline-none focus:border-[#F2C45A] cursor-pointer"
            >
              <option value="ALL">Tous les motifs</option>
              <option value="LINK_OR_SCRIPT">Liens &amp; Scripts censurés (Auto)</option>
              <option value="LINK_DETECTED">Lien externe uniquement</option>
              <option value="SCRIPT_DETECTED">Script bloqué uniquement</option>
              <option value="SPAM">Spam / Publicité</option>
              <option value="HARASSMENT">Harcèlement</option>
              <option value="HATE_SPEECH">Discours haineux</option>
              <option value="COPYRIGHT">Droits d&apos;auteur</option>
              <option value="ABUSIVE_COMMENT">Commentaire abusif</option>
            </select>

            {activeTab === 'FEED_REPORTS' && (
              <select
                value={mediaFilter}
                onChange={(e) => setMediaFilter(e.target.value as 'ALL' | 'VIDEO' | 'TEXT' | 'CENSORED')}
                aria-label="Filtrer par format média"
                className="min-h-[38px] px-3 rounded-xl bg-[#07090E] border border-white/10 text-xs text-[#E2E8F0] focus:outline-none focus:border-[#F2C45A] cursor-pointer"
              >
                <option value="ALL">Tous formats</option>
                <option value="VIDEO">Vidéos 1080×1080</option>
                <option value="TEXT">Texte / Audio</option>
                <option value="CENSORED">Contenus censurés</option>
              </select>
            )}

            <div className="inline-flex items-center gap-1.5 px-2.5 min-h-[38px] rounded-xl bg-[#07090E] border border-white/10">
              <ArrowUpDown className="w-3.5 h-3.5 text-[#F2C45A] shrink-0" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ModerationSortKey)}
                aria-label="Trier les signalements"
                className="bg-transparent text-xs text-[#E2E8F0] focus:outline-none cursor-pointer"
              >
                <option value="NEWEST" className="bg-[#0D1017]">Plus récents</option>
                <option value="OLDEST" className="bg-[#0D1017]">Plus anciens</option>
                <option value="MOST_REPORTED" className="bg-[#0D1017]">Plus signalés (Urgence)</option>
                <option value="MOST_STRIKES" className="bg-[#0D1017]">Récidivistes (Strikes)</option>
                <option value="AUTHOR_AZ" className="bg-[#0D1017]">Auteur (A → Z)</option>
              </select>
            </div>

            <div
              role="group"
              aria-label="Mode d'affichage Liste ou Grille"
              className="inline-flex items-center p-1 rounded-xl bg-[#07090E] border border-white/10"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'LIST'}
                onClick={() => setViewMode('LIST')}
                title="Affichage en liste détaillée"
                className={`min-h-[30px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-bold transition cursor-pointer ${
                  viewMode === 'LIST'
                    ? 'bg-[#F2C45A] text-[#080A0F]'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <LayoutList className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Liste</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'GRID'}
                onClick={() => setViewMode('GRID')}
                title="Affichage en grille"
                className={`min-h-[30px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-bold transition cursor-pointer ${
                  viewMode === 'GRID'
                    ? 'bg-[#F2C45A] text-[#080A0F]'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Grille</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
            <button
              type="button"
              onClick={toggleSelectAll}
              className="inline-flex items-center gap-2 text-xs font-bold text-[#E2E8F0] hover:text-white cursor-pointer"
            >
              {selectedCount > 0 ? (
                <CheckSquare className="w-4 h-4 text-[#F2C45A]" />
              ) : (
                <Square className="w-4 h-4 text-[#64748B]" />
              )}
              <span>
                {selectedCount > 0
                  ? `${selectedCount} sélectionné(s)`
                  : 'Tout sélectionner pour traitement groupé'}
              </span>
            </button>

            {selectedCount > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyId === 'bulk'}
                  onClick={() =>
                    void (activeTab === 'FEED_REPORTS'
                      ? handleBulkFeedResolve('DISMISSED')
                      : handleBulkCommentResolve('DISMISSED'))
                  }
                  className="min-h-[34px] px-3 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
                >
                  Ignorer en masse ({selectedCount})
                </button>
                <button
                  type="button"
                  disabled={busyId === 'bulk'}
                  onClick={() =>
                    void (activeTab === 'FEED_REPORTS'
                      ? handleBulkFeedResolve('POST_REMOVED')
                      : handleBulkCommentResolve('COMMENT_REMOVED'))
                  }
                  className="min-h-[34px] px-3 rounded-lg bg-[#DE1B34] hover:bg-[#c5172e] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Retirer en masse ({selectedCount})</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CONTENU DES ONGLETS */}
      {loading && activeTab !== 'CREDIT_DISPUTES' && activeTab !== 'AUTOMATIONS' ? (
        <ListRowsSkeleton rows={4} label="Chargement des signalements..." />
      ) : activeTab === 'FEED_REPORTS' ? (
        visibleFeedReports.length === 0 ? (
          <div className="rounded-2xl bg-[#0D1017] border border-white/[0.07] p-8 text-center space-y-1.5">
            <CheckCircle2 className="w-7 h-7 text-emerald-400 mx-auto" />
            <p className="text-sm font-bold text-white">Aucun signalement React/Vidéo en attente</p>
            <p className="text-xs text-[#A3A9BA]">
              Dès qu’un utilisateur signale une publication ou une vidéo réact 1080×1080, elle apparaît ici instantanément.
            </p>
          </div>
        ) : (
          <div
            data-testid="moderation-feed-container"
            data-view-mode={viewMode}
            className={
              viewMode === 'GRID'
                ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3'
                : 'space-y-3'
            }
          >
            {visibleFeedReports.map((rep, idx) => {
              const isSelected = Boolean(selectedIds[rep.id]);
              const isFocused = idx === focusedIndex;
              const snap = rep.postSnapshot;
              const hasCensored = Boolean(
                snap?.rawUncensoredCaption ||
                  rep.reasonId === 'LINK_DETECTED' ||
                  rep.reasonId === 'SCRIPT_DETECTED'
              );
              return (
                <article
                  key={rep.id}
                  onMouseEnter={() => setFocusedIndex(idx)}
                  onFocusCapture={() => setFocusedIndex(idx)}
                  className={`rounded-2xl bg-[#0D1017] border p-4 space-y-3 transition flex flex-col justify-between ${
                    isFocused
                      ? 'border-[#F2C45A]/70'
                      : 'border-white/[0.08] hover:border-white/20'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        aria-label={`Sélectionner le signalement ${rep.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedIds((prev) => ({ ...prev, [rep.id]: !prev[rep.id] }));
                        }}
                        className="mt-0.5 text-[#F2C45A] cursor-pointer shrink-0"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4" />
                        ) : (
                          <Square className="w-4 h-4 text-[#64748B]" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full bg-[#DE1B34]/20 border border-[#DE1B34]/45 text-rose-200 font-bold text-[10.5px]">
                            {REASON_LABELS[rep.reasonId] || rep.reasonId}
                          </span>
                          {hasCensored && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/45 text-amber-200 font-bold text-[10px]">
                              Censure auto active
                            </span>
                          )}
                          {(rep.distinctReportersCount ?? 0) > 1 && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/45 text-amber-200 font-mono font-bold text-[10px]">
                              {rep.distinctReportersCount} signalements
                            </span>
                          )}
                          {snap?.hiddenByModeration && (
                            <span className="px-2 py-0.5 rounded-full bg-purple-500/20 border border-purple-400/45 text-purple-200 font-bold text-[10px]">
                              Auto-masqué
                            </span>
                          )}
                          {(rep.authorStrikesCount ?? 0) > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-500/25 text-rose-200 font-mono font-bold text-[10px]">
                              {rep.authorStrikesCount} strike(s)
                            </span>
                          )}
                          <span className="text-[10.5px] text-[#8E95A8] font-mono">
                            {formatTimeFr(rep.createdAtIso)}
                          </span>
                        </div>

                        <p className="text-xs text-[#CBD5E1]">
                          Signalé par <strong className="text-white">{rep.reporterName}</strong> ·
                          Auteur :{' '}
                          <strong className="text-white">
                            {snap?.authorName || 'Compte'} ({snap?.authorHandle || '@inconnu'})
                          </strong>{' '}
                          · Titre : <strong className="text-[#F2C45A]">{snap?.targetTitle || rep.postId}</strong>
                        </p>

                        {snap?.caption && (
                          <p className="p-2.5 rounded-xl bg-[#07090E] border border-white/[0.06] text-xs text-[#F8FAFC] break-words line-clamp-3">
                            <CensoredSafeText text={snap.caption} />
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Aperçu direct de la vidéo 1080×1080 signalée */}
                    {snap?.videoIdbKey && (
                      <div className={viewMode === 'GRID' ? 'w-full max-w-[220px] mx-auto' : 'max-w-[240px]'}>
                        <FeedVideoPlayer
                          videoIdbKey={snap.videoIdbKey}
                          durationSec={snap.videoDurationSec || 30}
                          title={snap.targetTitle}
                          onBeforePlay={() => {}}
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => setInspectedTarget({ kind: 'FEED', report: rep })}
                      className="min-h-[36px] px-3 rounded-xl bg-[#F2C45A]/15 hover:bg-[#F2C45A]/25 border border-[#F2C45A]/45 text-[#F2C45A] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Consulter en détail</span>
                    </button>

                    {rep.status === 'OPEN' ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === rep.id}
                          onClick={() => void resolveFeedReport(rep.id, 'DISMISSED', false)}
                          className="min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
                        >
                          Ignorer (I)
                        </button>
                        <button
                          type="button"
                          disabled={busyId === rep.id}
                          onClick={() => void resolveFeedReport(rep.id, 'POST_REMOVED', false)}
                          className="min-h-[36px] px-3 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Retirer (R)</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === rep.id}
                          onClick={() => void resolveFeedReport(rep.id, 'POST_REMOVED', true)}
                          className="min-h-[36px] px-3 rounded-xl bg-rose-950 hover:bg-rose-900 border border-rose-500/45 text-rose-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Suspendre (S)</span>
                        </button>
                      </div>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-white/10 text-[#CBD5E1] font-bold text-[10.5px]">
                        {rep.status === 'POST_REMOVED'
                          ? 'Contenu retiré'
                          : rep.status === 'APPROVED_RESTORED'
                            ? 'Affiché (Approuvé)'
                            : rep.status === 'KEEP_CENSORED'
                              ? 'Laissé masqué'
                              : 'Classé sans suite'}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : activeTab === 'COMMENT_REPORTS' ? (
        visibleCommentReports.length === 0 ? (
          <div className="rounded-2xl bg-[#0D1017] border border-white/[0.07] p-8 text-center space-y-1.5">
            <CheckCircle2 className="w-7 h-7 text-emerald-400 mx-auto" />
            <p className="text-sm font-bold text-white">Aucun commentaire signalé en attente</p>
          </div>
        ) : (
          <div
            data-testid="moderation-comments-container"
            data-view-mode={viewMode}
            className={
              viewMode === 'GRID'
                ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3'
                : 'space-y-2.5'
            }
          >
            {visibleCommentReports.map((rep) => {
              const isSelected = Boolean(selectedIds[rep.id]);
              const hasCensored = Boolean(
                rep.rawUncensoredBody ||
                  rep.reasonId === 'LINK_DETECTED' ||
                  rep.reasonId === 'SCRIPT_DETECTED'
              );
              return (
                <div
                  key={rep.id}
                  className="rounded-2xl bg-[#0D1017] border border-white/[0.08] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <button
                      type="button"
                      aria-label={`Sélectionner commentaire ${rep.id}`}
                      onClick={() =>
                        setSelectedIds((prev) => ({ ...prev, [rep.id]: !prev[rep.id] }))
                      }
                      className="mt-0.5 text-[#F2C45A] cursor-pointer shrink-0"
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4 h-4" />
                      ) : (
                        <Square className="w-4 h-4 text-[#64748B]" />
                      )}
                    </button>
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 font-bold text-[10px]">
                          {REASON_LABELS[rep.reasonId] || rep.reasonId}
                        </span>
                        {hasCensored && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-200 font-bold text-[10px]">
                            Lien / Script intercepté
                          </span>
                        )}
                        <span className="text-[10.5px] text-[#8E95A8] font-mono">
                          {formatTimeFr(rep.createdAtIso)}
                        </span>
                      </div>
                      <p className="text-xs text-[#CBD5E1]">
                        Auteur : <strong className="text-white">{rep.commentAuthorName}</strong> ·
                        Signalé par <strong className="text-white">{rep.reporterName}</strong> · Sur « {rep.postTitle} »
                      </p>
                      <p className="p-2.5 rounded-xl bg-[#07090E] border border-white/[0.06] text-xs text-white break-words">
                        <CensoredSafeText text={rep.commentBody} />
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => setInspectedTarget({ kind: 'COMMENT', report: rep })}
                      className="min-h-[36px] px-3 rounded-xl bg-[#F2C45A]/15 hover:bg-[#F2C45A]/25 border border-[#F2C45A]/45 text-[#F2C45A] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Consulter en détail</span>
                    </button>

                    {rep.status === 'OPEN' ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === rep.id}
                          onClick={() => void resolveCommentReport(rep.id, 'DISMISSED')}
                          className="min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
                        >
                          Ignorer
                        </button>
                        <button
                          type="button"
                          disabled={busyId === rep.id}
                          onClick={() => void resolveCommentReport(rep.id, 'COMMENT_REMOVED')}
                          className="min-h-[36px] px-3 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] text-white font-bold cursor-pointer"
                        >
                          Supprimer
                        </button>
                      </div>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-white/10 text-[#CBD5E1] font-bold text-[10.5px]">
                        {rep.status}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : activeTab === 'PRO_REPORTS' ? (
        visibleProReports.length === 0 ? (
          <div className="rounded-2xl bg-[#0D1017] border border-white/[0.07] p-8 text-center space-y-1.5">
            <CheckCircle2 className="w-7 h-7 text-emerald-400 mx-auto" />
            <p className="text-sm font-bold text-white">Aucun signalement Pro / Avis en attente</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleProReports.map((rep) => (
              <div
                key={rep.id}
                className="rounded-2xl bg-[#0D1017] border border-white/[0.08] p-4 flex flex-wrap items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full bg-[#DE1B34]/20 text-rose-200 font-bold text-[10px]">
                      {rep.targetType} · {rep.reason}
                    </span>
                    <span className="text-[10.5px] text-[#8E95A8] font-mono">
                      {formatTimeFr(rep.createdAtIso)}
                    </span>
                  </div>
                  <p className="text-xs text-[#CBD5E1]">
                    Portail visé : <strong className="text-white">{rep.reportedPortalName}</strong>{' '}
                    · Signalé par <strong className="text-white">{rep.reporterName}</strong>
                  </p>
                  {rep.details && (
                    <p className="p-2.5 rounded-xl bg-[#07090E] border border-white/[0.06] text-xs text-white">
                      {rep.details}
                    </p>
                  )}
                </div>
                {rep.status === 'OPEN' || rep.status === 'UNDER_REVIEW' ? (
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === rep.id}
                      onClick={() => void resolveProReport(rep.id, 'DISMISSED', false)}
                      className="min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
                    >
                      Ignorer
                    </button>
                    <button
                      type="button"
                      disabled={busyId === rep.id}
                      onClick={() => void resolveProReport(rep.id, 'RESOLVED_ACTION_TAKEN', false)}
                      className="min-h-[36px] px-3 rounded-xl bg-amber-400 text-[#141008] font-extrabold cursor-pointer"
                    >
                      Masquer contenu
                    </button>
                    <button
                      type="button"
                      disabled={busyId === rep.id}
                      onClick={() => void resolveProReport(rep.id, 'RESOLVED_ACTION_TAKEN', true)}
                      className="min-h-[36px] px-3 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] text-white font-bold cursor-pointer"
                    >
                      Suspendre portail
                    </button>
                  </div>
                ) : (
                  <span className="px-2.5 py-1 rounded-full bg-white/10 text-[#CBD5E1] font-bold text-[10.5px]">
                    {rep.status}
                  </span>
                )}
              </div>
            ))}
          </div>
        )
      ) : activeTab === 'CREDIT_DISPUTES' ? (
        openCreditDisputes.length === 0 ? (
          <div className="rounded-2xl bg-[#0D1017] border border-white/[0.07] p-8 text-center space-y-1.5">
            <CheckCircle2 className="w-7 h-7 text-emerald-400 mx-auto" />
            <p className="text-sm font-bold text-white">Aucune contestation de crédits ouverte</p>
            <p className="text-xs text-[#A3A9BA]">
              Toutes les réclamations Beatmaker / Ingé son / Parolier / Featuring apparaissent ici automatiquement.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {openCreditDisputes.map((d) => (
              <div
                key={`${d.trackId}-${d.creditId}`}
                className="rounded-2xl bg-[#0D1017] border border-amber-400/30 p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <FileWarning className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="font-extrabold text-white">
                      {d.trackTitle} — {d.artist}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-200 font-bold text-[10px]">
                      {d.role} : {d.entityName}
                    </span>
                  </div>
                  <p className="text-xs text-[#CBD5E1]">Motif : {d.reason}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      ctrl.handleResolveCreditDispute(d.trackId, d.artist, d.role);
                      setNotice(`Contestation sur « ${d.trackTitle} » clôturée (crédit maintenu).`);
                      triggerAdminInboxRefresh();
                    }}
                    className="min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
                  >
                    Maintenir l&apos;artiste
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      ctrl.handleResolveCreditDispute(d.trackId, d.entityName, d.role);
                      setNotice(`Crédit validé pour ${d.entityName} sur « ${d.trackTitle} ».`);
                      triggerAdminInboxRefresh();
                    }}
                    className="min-h-[36px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#080A0F] font-extrabold cursor-pointer"
                  >
                    Valider le crédit
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : activeTab === 'AUTOMATIONS' ? (
        <div className="rounded-2xl bg-[#0D1017] border border-white/[0.08] p-5 space-y-5">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.07]">
            <div>
              <h3 className="text-sm font-extrabold text-white inline-flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#F2C45A]" />
                <span>Moteur d’Automatismes de Modération (Temps réel serveur)</span>
              </h3>
              <p className="text-[11px] text-[#A3A9BA] mt-0.5">
                Dernière mise à jour : {formatTimeFr(rules.updatedAtIso)} par {rules.updatedBy}
              </p>
            </div>
            <button
              type="button"
              disabled={savingRules}
              onClick={() => void handleSaveRules(rules)}
              className="min-h-[40px] px-4 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] text-white font-extrabold cursor-pointer disabled:opacity-50"
            >
              {savingRules ? 'Enregistrement…' : 'Enregistrer les règles'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="rounded-xl bg-[#07090E] border border-white/[0.07] p-4 space-y-2 block">
              <span className="text-xs font-extrabold text-white block">
                Seuil d’auto-masquage (signalements distincts)
              </span>
              <span className="text-[11px] text-[#A3A9BA] block">
                Masque automatiquement une publication, vidéo ou commentaire dès ce nombre de signaleurs différents.
              </span>
              <input
                type="number"
                min={1}
                max={20}
                value={rules.autoHideReportThreshold}
                onChange={(e) =>
                  setRules((prev) => ({
                    ...prev,
                    autoHideReportThreshold: Math.max(1, Math.min(20, Number(e.target.value) || 1)),
                  }))
                }
                className="w-28 px-3 py-2 rounded-xl bg-[#111521] border border-white/15 text-white font-mono font-bold"
              />
            </label>

            <label className="rounded-xl bg-[#07090E] border border-white/[0.07] p-4 space-y-2 block">
              <span className="text-xs font-extrabold text-white block">
                Seuil de suspension préventive (strikes)
              </span>
              <span className="text-[11px] text-[#A3A9BA] block">
                Suspend automatiquement un compte après ce nombre de contenus retirés pour infraction confirmée.
              </span>
              <input
                type="number"
                min={1}
                max={10}
                value={rules.autoSuspendStrikesThreshold}
                onChange={(e) =>
                  setRules((prev) => ({
                    ...prev,
                    autoSuspendStrikesThreshold: Math.max(
                      1,
                      Math.min(10, Number(e.target.value) || 1)
                    ),
                  }))
                }
                className="w-28 px-3 py-2 rounded-xl bg-[#111521] border border-white/15 text-white font-mono font-bold"
              />
            </label>

            <button
              type="button"
              onClick={() =>
                setRules((prev) => ({ ...prev, blockExternalLinks: !prev.blockExternalLinks }))
              }
              className="rounded-xl bg-[#07090E] border border-white/[0.07] p-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:border-white/20"
            >
              <div>
                <span className="text-xs font-extrabold text-white block">
                  Blocage automatique des liens externes (anti-phishing)
                </span>
                <span className="text-[11px] text-[#A3A9BA]">
                  Refuse automatiquement les URL http/www dans React et les commentaires.
                </span>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${
                  rules.blockExternalLinks
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                    : 'bg-white/10 text-[#94A3B8]'
                }`}
              >
                {rules.blockExternalLinks ? 'ACTIF' : 'INACTIF'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setRules((prev) => ({ ...prev, zeroToleranceMode: !prev.zeroToleranceMode }))
              }
              className={`rounded-xl border p-4 flex items-center justify-between gap-3 text-left cursor-pointer ${
                rules.zeroToleranceMode
                  ? 'bg-[#DE1B34]/15 border-[#DE1B34]/50'
                  : 'bg-[#07090E] border-white/[0.07] hover:border-white/20'
              }`}
            >
              <div>
                <span className="text-xs font-extrabold text-white inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#DE1B34]" />
                  <span>Mode Zéro Tolérance (anti-raid spam)</span>
                </span>
                <span className="text-[11px] text-[#A3A9BA] block mt-0.5">
                  Masque préventivement dès le 1er signalement en attendant validation Admin.
                </span>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${
                  rules.zeroToleranceMode ? 'bg-[#DE1B34] text-white' : 'bg-white/10 text-[#94A3B8]'
                }`}
              >
                {rules.zeroToleranceMode ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>

          {/* Liste noire mots-clés */}
          <div className="rounded-xl bg-[#07090E] border border-white/[0.07] p-4 space-y-3">
            <span className="text-xs font-extrabold text-white block">
              Mots-clés bloqués automatiquement ({rules.blockedKeywords.length})
            </span>
            <div className="flex flex-wrap gap-1.5">
              {rules.blockedKeywords.map((kw) => (
                <span
                  key={kw}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/15 text-xs text-white"
                >
                  <span>{kw}</span>
                  <button
                    type="button"
                    aria-label={`Retirer le mot-clé ${kw}`}
                    onClick={() =>
                      setRules((prev) => ({
                        ...prev,
                        blockedKeywords: prev.blockedKeywords.filter((k) => k !== kw),
                      }))
                    }
                    className="text-[#94A3B8] hover:text-rose-300 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2 max-w-md">
              <input
                type="text"
                value={newKeyword}
                onChange={(e) => setNewKeyword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const cleaned = newKeyword.trim().toLowerCase();
                    if (cleaned.length >= 2 && !rules.blockedKeywords.includes(cleaned)) {
                      setRules((prev) => ({
                        ...prev,
                        blockedKeywords: [...prev.blockedKeywords, cleaned],
                      }));
                      setNewKeyword('');
                    }
                  }
                }}
                placeholder="Ajouter un mot interdit (ex: scam)…"
                className="flex-1 px-3 py-2 rounded-xl bg-[#111521] border border-white/15 text-xs text-white"
              />
              <button
                type="button"
                onClick={() => {
                  const cleaned = newKeyword.trim().toLowerCase();
                  if (cleaned.length >= 2 && !rules.blockedKeywords.includes(cleaned)) {
                    setRules((prev) => ({
                      ...prev,
                      blockedKeywords: [...prev.blockedKeywords, cleaned],
                    }));
                    setNewKeyword('');
                  }
                }}
                className="min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter</span>
              </button>
            </div>
          </div>
        </div>
      ) : activeTab === 'PUBLICATIONS_MANAGER' ? (
        /* Gestion complète de toutes les Publications & Séries Réact de la plateforme */
        <div className="rounded-2xl bg-[#0D1017] border border-white/[0.08] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.07]">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'ALL', label: `Toutes (${allPlatformPosts.length})` },
                  {
                    id: 'SERIES',
                    label: `Séries Réact (${allPlatformPosts.filter((p) => Boolean(p.series)).length})`,
                  },
                  {
                    id: 'VOICE',
                    label: `Notes vocales (${
                      allPlatformPosts.filter((p) =>
                        (p.comments ?? []).some((c) => Boolean(c.voiceNoteUrl))
                      ).length
                    })`,
                  },
                  {
                    id: 'HIDDEN',
                    label: `Masquées (${allPlatformPosts.filter((p) => p.hiddenByModeration).length})`,
                  },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPubFilter(f.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    pubFilter === f.id
                      ? 'bg-[#E5B857] text-[#090A0E]'
                      : 'bg-white/[0.05] text-[#A3A9BA] hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {(() => {
            const q = searchQuery.trim().toLowerCase();
            const filtered = allPlatformPosts.filter((p) => {
              if (pubFilter === 'SERIES' && !p.series) return false;
              if (
                pubFilter === 'VOICE' &&
                !(p.comments ?? []).some((c) => Boolean(c.voiceNoteUrl))
              )
                return false;
              if (pubFilter === 'HIDDEN' && !p.hiddenByModeration) return false;
              if (q) {
                const hay =
                  `${p.authorName} ${p.caption} ${p.series?.seriesTitle || ''} ${p.target?.title || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
              }
              return true;
            });

            if (filtered.length === 0) {
              return (
                <p className="text-center py-8 text-[#A3A9BA]">
                  Aucune publication ou série ne correspond à ce filtre.
                </p>
              );
            }

            return (
              <div className="space-y-2.5">
                {filtered.map((post) => {
                  const voiceCount = (post.comments ?? []).filter((c) =>
                    Boolean(c.voiceNoteUrl)
                  ).length;
                  return (
                    <div
                      key={post.id}
                      className="rounded-xl bg-[#07090E] border border-white/[0.08] p-3.5 flex flex-wrap items-start justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold text-white">{post.authorName}</span>
                          <span className="text-[11px] text-[#8E95A8]">{post.authorHandle}</span>
                          {post.series && (
                            <span className="px-2 py-0.5 rounded-full bg-[#E5B857]/20 border border-[#E5B857]/40 text-[#F5DA8D] text-[10px] font-black">
                              SÉRIE « {post.series.seriesTitle} » · Ép. {post.series.episodeNumber}
                            </span>
                          )}
                          {post.hiddenByModeration && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                              Masquée
                            </span>
                          )}
                          <span className="text-[10.5px] text-[#64748B]">
                            {formatTimeFr(post.createdAtIso)}
                          </span>
                        </div>
                        <p className="text-xs text-[#E2E8F0] line-clamp-2">
                          <CensoredSafeText text={post.caption || '(Sans texte)'} />
                        </p>
                        <div className="flex items-center gap-3 text-[11px] text-[#94A3B8]">
                          <span>Œuvre : {post.target?.title || '—'}</span>
                          <span>J’aime : {post.likedByUserIds?.length ?? 0}</span>
                          <span>Commentaires : {post.comments?.length ?? 0}</span>
                          {voiceCount > 0 && (
                            <span className="text-[#E5B857] inline-flex items-center gap-1 font-bold">
                              <Mic className="w-3 h-3" />
                              {voiceCount} note{voiceCount > 1 ? 's' : ''} vocale
                              {voiceCount > 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                        <button
                          type="button"
                          disabled={busyId === post.id}
                          onClick={async () => {
                            setBusyId(post.id);
                            try {
                              const res = await fetch(
                                `/api/admin/feed/posts/${encodeURIComponent(post.id)}/visibility`,
                                {
                                  method: 'PATCH',
                                  headers: authHeaders,
                                  body: JSON.stringify({ hidden: !post.hiddenByModeration }),
                                }
                              );
                              if (res.ok) {
                                setNotice(
                                  post.hiddenByModeration
                                    ? 'Publication rétablie sur React.'
                                    : 'Publication masquée de React.'
                                );
                                await fetchAll();
                              }
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] font-bold text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          {post.hiddenByModeration ? (
                            <>
                              <Eye className="w-3.5 h-3.5 text-emerald-300" />
                              <span>Rétablir</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3.5 h-3.5 text-amber-300" />
                              <span>Masquer</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={busyId === post.id}
                          onClick={async () => {
                            setBusyId(post.id);
                            try {
                              const res = await fetch(
                                `/api/feed/posts/${encodeURIComponent(post.id)}`,
                                { method: 'DELETE', headers: authHeaders }
                              );
                              if (res.ok) {
                                setNotice('Publication supprimée définitivement.');
                                await fetchAll();
                              }
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-[11px] font-bold text-rose-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Supprimer</span>
                        </button>

                        {post.series && (
                          <button
                            type="button"
                            disabled={busyId === post.series.seriesId}
                            onClick={async () => {
                              if (!post.series) return;
                              setBusyId(post.series.seriesId);
                              try {
                                const res = await fetch(
                                  `/api/feed/series/${encodeURIComponent(post.series.seriesId)}`,
                                  { method: 'DELETE', headers: authHeaders }
                                );
                                if (res.ok) {
                                  setNotice(
                                    `Série « ${post.series.seriesTitle} » supprimée entièrement.`
                                  );
                                  await fetchAll();
                                }
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[#DE1B34] hover:bg-[#c5172e] text-[11px] font-extrabold text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            <span>Suppr. série</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      ) : (
        /* Historique & Audit des décisions */
        <div className="rounded-2xl bg-[#0D1017] border border-white/[0.08] p-4 space-y-2.5">
          {decisions.length === 0 ? (
            <p className="text-center py-6 text-[#A3A9BA]">
              Aucune décision de modération enregistrée pour l’instant.
            </p>
          ) : (
            decisions.map((d) => (
              <div
                key={d.id}
                className="rounded-xl bg-[#07090E] border border-white/[0.06] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        d.automated
                          ? 'bg-purple-500/20 text-purple-200 border border-purple-400/35'
                          : 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                      }`}
                    >
                      {d.automated ? 'AUTO' : 'ADMIN'} · {d.actorName}
                    </span>
                    <span className="font-mono text-[10.5px] text-[#F2C45A] font-bold">
                      {d.action}
                    </span>
                  </div>
                  <p className="text-xs text-[#E2E8F0]">{d.summary}</p>
                </div>
                <span className="text-[10.5px] font-mono text-[#8E95A8] shrink-0">
                  {formatTimeFr(d.createdAtIso)}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      <ModerationInspectionModal
        target={inspectedTarget}
        busy={Boolean(busyId)}
        reasonLabels={REASON_LABELS}
        onClose={() => setInspectedTarget(null)}
        onResolveFeed={(rid, dec, suspend) => void resolveFeedReport(rid, dec, Boolean(suspend))}
        onResolveComment={(rid, dec) => void resolveCommentReport(rid, dec)}
      />
    </div>
  );
};
