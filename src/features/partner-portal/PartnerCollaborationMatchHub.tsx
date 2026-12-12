import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Bell,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  Handshake,
  Loader2,
  Lock,
  MessageSquare,
  Music2,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { DropProDBadge, DropVerifiedBlueBadge } from '../../shared/ui/PremiumIcons';
import { ProPublicProfileModal } from './ProPublicProfileModal';

type MatchRoleCode =
  | 'CLIP_DIRECTION'
  | 'BEATMAKING'
  | 'MIX_MASTER'
  | 'STUDIO_SESSION'
  | 'CINEMATOGRAPHY'
  | 'COLOR_GRADING'
  | 'PHOTO_COVER'
  | 'BOOKING_PROMO'
  | 'CHOREOGRAPHY'
  | 'FEATURING'
  | 'CUSTOM';

interface WishlistItem {
  id: string;
  requesterPortalId: string;
  requesterName: string;
  requesterEntityType: string;
  requesterRoleHint?: string;
  requesterHasProDBadge: boolean;
  isIdentityLockedForFree?: boolean;
  targetPortalId: string | null;
  targetName: string;
  targetEntityType: string | null;
  targetIsRegisteredOnDrop: boolean;
  projectScope: 'SPECIFIC_TRACK' | 'FUTURE_PROJECT';
  trackId: string | null;
  trackTitle: string | null;
  desiredRole: MatchRoleCode;
  desiredRoleLabel: string;
  visibilityMode: 'NOTIFY_DIRECT' | 'DISCREET_MUTUAL_ONLY';
  intentNote: string | null;
  status: 'ACTIVE' | 'MATCHED' | 'CONVERSATION_STARTED' | 'DECLINED' | 'ARCHIVED';
  isMutualMatch: boolean;
  linkedCollaborationId: string | null;
  deliveredAtIso?: string | null;
  viewedAtIso?: string | null;
  respondedAtIso?: string | null;
  trackingStage?:
    | 'SENT'
    | 'DELIVERED'
    | 'VIEWED'
    | 'MATCHED'
    | 'CONVERSATION_STARTED'
    | 'DECLINED'
    | 'DISCREET_WAITING';
  createdAtIso: string;
}

interface MatchNotificationItem {
  id: string;
  wishlistId: string;
  actorPortalId: string;
  actorName: string;
  actorEntityType: string;
  kind: 'DIRECT_WISH_RECEIVED' | 'MUTUAL_MATCH' | 'CHAT_OPENED_FROM_MATCH';
  headline: string;
  message: string;
  desiredRoleLabel: string;
  trackTitle: string | null;
  isRead: boolean;
  createdAtIso: string;
}

interface CandidateItem {
  portalId: string;
  slug: string;
  entityName: string;
  entityType: string;
  professionLabel: string;
  city: string;
  availabilityStatus: 'AVAILABLE' | 'LIMITED' | 'BOOKED';
  hasProDBadge: boolean;
  hasBlueBadge: boolean;
}

interface MatchOverviewPayload {
  quota: {
    isProActive: boolean;
    activeOutgoingCount: number;
    maxFreeActiveWishes: number;
    remainingFreeSlots: number | null;
  };
  unreadNotificationsCount: number;
  lockedIncomingCount?: number;
  outgoingWishes: WishlistItem[];
  incomingSignals: WishlistItem[];
  mutualMatches: WishlistItem[];
  notifications: MatchNotificationItem[];
  candidates: CandidateItem[];
}

interface InlineCollabMessage {
  id: string;
  senderPortalId: string;
  senderName: string;
  senderRoleLabel: string;
  isLockedForFreeRecipient?: boolean;
  body: string | null;
  deliveredAtIso?: string | null;
  readAtIso?: string | null;
  deliveryStatus?: 'SENT' | 'DELIVERED' | 'READ';
  createdAtIso: string;
}

interface InlineCollabThread {
  id: string;
  serviceType: string;
  trackTitle: string | null;
  status: string;
  hasLockedProMessages?: boolean;
  unreadIncomingCount?: number;
  messages: InlineCollabMessage[];
}

export interface PartnerCollaborationMatchHubProps {
  token: string;
  currentPortalId?: string;
  portalEntityType: string;
  isProActive: boolean;
  liveRefreshNonce?: number;
  publishedTracks: { id: string; title: string }[];
  onNotice: (message: string) => void;
  onOpenProPlan: () => void;
  onOpenCollaborationChat?: (collaborationId: string) => void;
  onUnreadCountChange?: (count: number) => void;
}

const ROLE_OPTIONS: { code: MatchRoleCode; label: string; hint: string }[] = [
  { code: 'CLIP_DIRECTION', label: 'Réalisation du clip', hint: 'Réalisateur, conception et tournage du clip' },
  { code: 'BEATMAKING', label: 'Production de beats / instrus', hint: 'Beatmaker, composition instrumentale' },
  { code: 'MIX_MASTER', label: 'Mixage & Mastering', hint: 'Ingénieur son mixage / mastering' },
  { code: 'STUDIO_SESSION', label: 'Session d’enregistrement studio', hint: 'Studio d’enregistrement / prise de voix' },
  { code: 'CINEMATOGRAPHY', label: 'Direction photo & Cadrage', hint: 'Cadreur / DOP / chef opérateur' },
  { code: 'COLOR_GRADING', label: 'Étalonnage & Colorisation', hint: 'Coloriste vidéo / post-production' },
  { code: 'PHOTO_COVER', label: 'Shooting Photo & Cover', hint: 'Photographe / direction artistique' },
  { code: 'BOOKING_PROMO', label: 'Booking, Concerts & Promotion', hint: 'Promoteur / manager scène & média' },
  { code: 'CHOREOGRAPHY', label: 'Chorégraphie & Scénographie', hint: 'Chorégraphe clip ou concert' },
  { code: 'FEATURING', label: 'Featuring / Collaboration musicale', hint: 'Duo, couplet invité ou co-écriture' },
  { code: 'CUSTOM', label: 'Autre besoin sur mesure', hint: 'Précisez le rôle souhaité' },
];

function formatRelativeDateFr(iso: string): string {
  try {
    return new Date(iso).toLocaleString('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function normalizeSearchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const AVAILABILITY_LABEL_SHORT: Record<CandidateItem['availabilityStatus'], { label: string; cls: string }> = {
  AVAILABLE: { label: 'Disponible', cls: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30' },
  LIMITED: { label: 'Limité', cls: 'text-amber-200 bg-amber-400/15 border-amber-400/30' },
  BOOKED: { label: 'Complet', cls: 'text-rose-300 bg-rose-500/15 border-rose-400/30' },
};

export const PartnerCollaborationMatchHub: React.FC<PartnerCollaborationMatchHubProps> = ({
  token,
  currentPortalId,
  portalEntityType,
  isProActive,
  liveRefreshNonce = 0,
  publishedTracks,
  onNotice,
  onOpenProPlan,
  onOpenCollaborationChat,
  onUnreadCountChange,
}) => {
  const isArtistSide =
    portalEntityType === 'ARTIST' ||
    portalEntityType === 'LABEL' ||
    portalEntityType === 'RECORD_HOUSE';

  const [overview, setOverview] = useState<MatchOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyWishlistId, setBusyWishlistId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [quotaReachedPrompt, setQuotaReachedPrompt] = useState(false);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [activeThread, setActiveThread] = useState<InlineCollabThread | null>(null);
  const [threadLoading, setThreadLoading] = useState(false);
  const [threadReply, setThreadReply] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [previewProfileId, setPreviewProfileId] = useState<string | null>(null);
  const [rightSection, setRightSection] = useState<'ALL' | 'INCOMING' | 'MUTUAL' | 'OUTGOING'>('ALL');
  const [celebrationMatch, setCelebrationMatch] = useState<{
    wishlistId: string;
    partnerName: string;
    roleLabel: string;
    trackTitle: string | null;
  } | null>(null);
  const prefersReducedMotion = useReducedMotion();

  // Formulaire de souhait de collaboration
  const [targetQuery, setTargetQuery] = useState('');
  const [selectedCandidate, setSelectedCandidate] = useState<CandidateItem | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [projectScope, setProjectScope] = useState<'FUTURE_PROJECT' | 'SPECIFIC_TRACK'>('FUTURE_PROJECT');
  const [selectedTrackId, setSelectedTrackId] = useState<string>(publishedTracks[0]?.id || '');
  const [desiredRole, setDesiredRole] = useState<MatchRoleCode>('CLIP_DIRECTION');
  const [customRoleLabel, setCustomRoleLabel] = useState('');
  const [visibilityMode, setVisibilityMode] = useState<'NOTIFY_DIRECT' | 'DISCREET_MUTUAL_ONLY'>('NOTIFY_DIRECT');
  const [intentNote, setIntentNote] = useState('');

  const targetInputId = useId();
  const roleSelectId = useId();
  const trackSelectId = useId();
  const noteInputId = useId();

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/partner/network/matches', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as MatchOverviewPayload;
      setOverview(data);
      onUnreadCountChange?.(data.unreadNotificationsCount || 0);
    } finally {
      setLoading(false);
    }
  }, [token, onUnreadCountChange]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview, liveRefreshNonce]);

  const filteredCandidates = useMemo(() => {
    const all = overview?.candidates || [];
    const q = normalizeSearchText(targetQuery);
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

    const scored = all
      .map((cand) => {
        const nameNorm = normalizeSearchText(cand.entityName);
        const profNorm = normalizeSearchText(cand.professionLabel);
        const cityNorm = normalizeSearchText(cand.city);
        const slugNorm = normalizeSearchText(cand.slug);
        const fullHaystack = `${nameNorm} ${profNorm} ${cityNorm} ${slugNorm}`;

        let score = 0;
        if (q) {
          // Chaque mot tapé doit correspondre au moins à un champ officiel du pro
          const allTokensMatch = tokens.every((tok) => fullHaystack.includes(tok));
          if (!allTokensMatch) return null;

          if (nameNorm === q) score += 200;
          else if (nameNorm.startsWith(q)) score += 130;
          else if (nameNorm.split(/\s+/).some((w) => w.startsWith(q))) score += 95;
          else if (nameNorm.includes(q)) score += 70;

          if (profNorm.startsWith(q)) score += 50;
          else if (profNorm.includes(q)) score += 35;

          if (cityNorm.startsWith(q)) score += 25;
          else if (cityNorm.includes(q)) score += 15;
        }

        // Priorise les métiers complémentaires (Artistes -> Pros créatifs ; Pros créatifs -> Artistes/Labels)
        const candIsArtist =
          cand.entityType === 'ARTIST' ||
          cand.entityType === 'LABEL' ||
          cand.entityType === 'RECORD_HOUSE';
        const preferred = isArtistSide ? !candIsArtist : candIsArtist;
        if (preferred) score += 15;
        if (cand.availabilityStatus === 'AVAILABLE') score += 6;
        else if (cand.availabilityStatus === 'LIMITED') score += 2;
        if (cand.hasProDBadge) score += 5;

        return { cand, score };
      })
      .filter((entry): entry is { cand: CandidateItem; score: number } => entry !== null)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.cand.entityName.localeCompare(b.cand.entityName, 'fr');
      });

    return scored.slice(0, q ? 12 : 8).map((s) => s.cand);
  }, [overview?.candidates, targetQuery, isArtistSide]);

  const totalRegisteredCandidates = overview?.candidates?.length ?? 0;

  const handleSubmitWish = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setQuotaReachedPrompt(false);

    if (!selectedCandidate) {
      setErrorMsg(
        'Sélectionnez obligatoirement un professionnel ou un artiste inscrit officiellement dans la liste DROP.'
      );
      return;
    }
    if (desiredRole === 'CUSTOM' && customRoleLabel.trim().length < 2) {
      setErrorMsg('Précisez le rôle souhaité pour cette collaboration.');
      return;
    }

    const trackObj =
      projectScope === 'SPECIFIC_TRACK'
        ? publishedTracks.find((t) => t.id === selectedTrackId) || publishedTracks[0] || null
        : null;

    setSubmitting(true);
    try {
      const res = await fetch('/api/partner/network/matches', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          targetPortalId: selectedCandidate.portalId,
          targetName: selectedCandidate.entityName,
          projectScope: trackObj ? 'SPECIFIC_TRACK' : 'FUTURE_PROJECT',
          trackId: trackObj?.id ?? null,
          trackTitle: trackObj?.title ?? null,
          desiredRole,
          customRoleLabel: desiredRole === 'CUSTOM' ? customRoleLabel.trim() : null,
          visibilityMode,
          intentNote: intentNote.trim() || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        code?: string;
        message?: string;
        isMutualMatch?: boolean;
        notifiedTarget?: boolean;
        wishlist?: WishlistItem;
      };

      if (!res.ok) {
        if (res.status === 403 && data.code === 'PRO_SUBSCRIPTION_REQUIRED') {
          setQuotaReachedPrompt(true);
        }
        setErrorMsg(data.message || 'Impossible d’enregistrer ce souhait.');
        return;
      }

      const targetDisplayName = data.wishlist?.targetName || selectedCandidate.entityName;
      setTargetQuery('');
      setSelectedCandidate(null);
      setIntentNote('');
      setCustomRoleLabel('');

      if (data.isMutualMatch) {
        if (data.wishlist) {
          setCelebrationMatch({
            wishlistId: data.wishlist.id,
            partnerName: targetDisplayName,
            roleLabel: data.wishlist.desiredRoleLabel,
            trackTitle: data.wishlist.trackTitle,
          });
        }
        onNotice(
          `Match mutuel confirmé avec ${targetDisplayName} ! Vous pouvez lancer la discussion dès maintenant.`
        );
      } else if (data.notifiedTarget) {
        onNotice(
          `Signal envoyé à ${targetDisplayName} sur son espace DROP. Suivez son statut (Reçu / Lu / Répondu) en direct ci-dessous.`
        );
      } else {
        onNotice(
          `Souhait enregistré en mode confidentiel pour ${targetDisplayName}. Si l’envie est réciproque, le Match Mutuel se déclenchera instantanément.`
        );
      }

      await loadOverview();
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkAllRead = async () => {
    await fetch('/api/partner/network/matches/notifications/read', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({}),
    });
    await loadOverview();
  };

  const handleMarkWishViewed = useCallback(
    async (wishlistId: string) => {
      try {
        await fetch(`/api/partner/network/matches/${encodeURIComponent(wishlistId)}/viewed`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({}),
        });
      } catch {
        // Non bloquant
      }
    },
    [token]
  );

  const loadInlineThread = useCallback(
    async (collabId: string) => {
      setActiveThreadId(collabId);
      setThreadLoading(true);
      try {
        const res = await fetch('/api/partner/network/collaborations', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as { collaborations?: InlineCollabThread[] };
        const found = (data.collaborations || []).find((c) => c.id === collabId) || null;
        setActiveThread(found);
        if (found && !found.hasLockedProMessages && (found.unreadIncomingCount ?? 0) > 0) {
          void fetch(`/api/partner/network/collaborations/${encodeURIComponent(collabId)}/read`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({}),
          });
        }
      } finally {
        setThreadLoading(false);
      }
    },
    [token]
  );

  const handleSendThreadReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThreadId || !threadReply.trim() || sendingReply) return;
    setSendingReply(true);
    try {
      const res = await fetch(
        `/api/partner/network/collaborations/${encodeURIComponent(activeThreadId)}/messages`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ body: threadReply.trim() }),
        }
      );
      if (res.ok) {
        setThreadReply('');
        await loadInlineThread(activeThreadId);
      }
    } finally {
      setSendingReply(false);
    }
  };

  const handleStartChat = async (wishlistId: string) => {
    setBusyWishlistId(wishlistId);
    try {
      const res = await fetch(`/api/partner/network/matches/${encodeURIComponent(wishlistId)}/start-chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        collaborationId?: string;
        code?: string;
        message?: string;
      };
      if (!res.ok || !data.collaborationId) {
        if (res.status === 403 && data.code === 'PRO_SUBSCRIPTION_REQUIRED') {
          onNotice(data.message || 'Passez à DROP Pro pour révéler ce contact et ouvrir le chat.');
          onOpenProPlan();
          return;
        }
        onNotice(data.message || 'Impossible d’ouvrir la discussion pour le moment.');
        return;
      }
      setCelebrationMatch(null);
      onNotice('Discussion ouverte ! Écrivez directement votre message.');
      await loadOverview();
      if (onOpenCollaborationChat && isProActive) {
        onOpenCollaborationChat(data.collaborationId);
      } else {
        await loadInlineThread(data.collaborationId);
      }
    } finally {
      setBusyWishlistId(null);
    }
  };

  const handleRemoveWish = async (wishlistId: string) => {
    setBusyWishlistId(wishlistId);
    try {
      const res = await fetch(`/api/partner/network/matches/${encodeURIComponent(wishlistId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        onNotice('Souhait retiré de votre liste.');
        await loadOverview();
      }
    } finally {
      setBusyWishlistId(null);
    }
  };

  const unreadCount = overview?.unreadNotificationsCount ?? 0;
  const incomingSignals = overview?.incomingSignals ?? [];
  const outgoingWishes = overview?.outgoingWishes ?? [];
  const notifications = overview?.notifications ?? [];
  const mutualCount = overview?.mutualMatches?.length ?? 0;
  const quota = overview?.quota;

  return (
    <section className="space-y-5" aria-label="Drop Match Pro — Souhaits de collaboration">
      {/* En-tête éditorial sobre */}
      <div className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-300">
            <Handshake className="w-4 h-4" aria-hidden="true" />
            <span>Drop Match Pro — Brisez la glace sans barrière</span>
          </div>
          <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
            {isArtistSide
              ? 'Indiquez avec quels professionnels vous souhaitez travailler'
              : 'Indiquez quels artistes ou labels vous aimeriez accompagner'}
          </h2>
          <p className="text-xs text-[#A3A9BA] leading-relaxed">
            {isArtistSide
              ? 'Un réalisateur pour votre prochain clip ? Un beatmaker ou un ingé son précis ? Renseignez son nom ici : il reçoit une notification claire dans son espace DROP et peut ouvrir la discussion en 1 clic.'
              : 'Vous voyez un artiste sur un futur clip, un beat ou un mix ? Renseignez son nom : il est prévenu de votre intérêt (ou matché automatiquement si l’envie est réciproque).'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {quota && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-[11px] font-bold text-[#E2E8F0]">
              {quota.isProActive ? (
                <>
                  <DropProDBadge size={14} />
                  <span>Souhaits illimités</span>
                </>
              ) : (
                <span>
                  {quota.activeOutgoingCount} / {quota.maxFreeActiveWishes} souhaits actifs
                </span>
              )}
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadOverview()}
            aria-label="Actualiser Drop Match"
            className="min-w-[40px] min-h-[40px] px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-[#E2E8F0] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Actualiser</span>
          </button>
        </div>
      </div>

      {/* KPIs rapides */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-[#8A93A8]">Signaux reçus pour vous</p>
            <p className="text-2xl font-black text-white tabular-nums mt-0.5">{incomingSignals.length}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center text-sky-300">
            <Bell className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>
        <div className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-[#8A93A8]">Matchs mutuels confirmés</p>
            <p className="text-2xl font-black text-emerald-300 tabular-nums mt-0.5">{mutualCount}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center text-emerald-300">
            <UserCheck className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>
        <div className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-[#8A93A8]">Mes souhaits déclarés</p>
            <p className="text-2xl font-black text-amber-300 tabular-nums mt-0.5">{outgoingWishes.length}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/25 flex items-center justify-center text-amber-300">
            <Send className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* Grille principale : Formulaire à gauche + Signaux & Matchs reçus à droite */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Colonne gauche (5 cols) : Déclarer un professionnel souhaité */}
        <form
          onSubmit={handleSubmitWish}
          className="lg:col-span-5 rounded-2xl bg-[#0D1018] border border-white/[0.08] p-5 space-y-4 self-start"
        >
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#DE1B34]" aria-hidden="true" />
            <h3 className="text-sm font-extrabold text-white">
              {isArtistSide
                ? 'Ajouter un professionnel souhaité'
                : 'Ajouter un artiste / label souhaité'}
            </h3>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#DE1B34]/15 border border-[#DE1B34]/40 text-xs text-rose-200 space-y-2"
            >
              <p>{errorMsg}</p>
              {quotaReachedPrompt && !isProActive && (
                <button
                  type="button"
                  onClick={onOpenProPlan}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#DE1B34] hover:bg-[#c5172e] text-white font-bold cursor-pointer"
                >
                  <DropProDBadge size={13} />
                  <span>Débloquer les souhaits illimités (DROP Pro)</span>
                </button>
              )}
            </div>
          )}

          {/* Mini barre de recherche intelligente — Pros inscrits officiellement sur DROP uniquement */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={targetInputId} className="block text-xs font-bold text-[#CBD5E1]">
                {isArtistSide
                  ? 'Sélectionner un professionnel inscrit sur DROP'
                  : 'Sélectionner un artiste ou label inscrit sur DROP'}
              </label>
              <span className="text-[10px] font-semibold text-[#8A93A8] tabular-nums">
                {totalRegisteredCandidates} inscrit{totalRegisteredCandidates > 1 ? 's' : ''}
              </span>
            </div>

            {selectedCandidate ? (
              <div className="p-3 rounded-xl bg-emerald-500/[0.08] border border-emerald-400/40 flex items-center justify-between gap-2.5">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                    <span className="text-xs font-extrabold text-white truncate">
                      {selectedCandidate.entityName}
                    </span>
                    {selectedCandidate.hasBlueBadge && (
                      <DropVerifiedBlueBadge className="w-3.5 h-3.5 shrink-0" />
                    )}
                    {selectedCandidate.hasProDBadge && <DropProDBadge size={14} />}
                  </div>
                  <p className="text-[11px] text-[#CBD5E1] truncate">
                    {selectedCandidate.professionLabel} · {selectedCandidate.city}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCandidate(null);
                    setTargetQuery('');
                    setShowSuggestions(true);
                  }}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-[11px] font-bold text-white shrink-0 cursor-pointer transition"
                >
                  Changer
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-[#8A93A8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id={targetInputId}
                    type="search"
                    value={targetQuery}
                    onFocus={() => setShowSuggestions(true)}
                    onChange={(e) => {
                      setTargetQuery(e.target.value);
                      setShowSuggestions(true);
                    }}
                    placeholder={
                      isArtistSide
                        ? 'Tapez une lettre : nom, métier (réalisateur, beatmaker…), ville…'
                        : 'Tapez une lettre : nom d’artiste, label, ville…'
                    }
                    autoComplete="off"
                    className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl bg-[#07090F] border border-white/15 text-xs text-white placeholder:text-[#64748B] focus:outline-none focus:border-sky-400"
                  />
                </div>

                {(showSuggestions || targetQuery.trim().length > 0 || totalRegisteredCandidates > 0) && (
                  <div
                    role="listbox"
                    aria-label="Professionnels officiellement inscrits sur DROP"
                    className="rounded-xl bg-[#07090F] border border-white/10 overflow-hidden max-h-52 overflow-y-auto divide-y divide-white/[0.05]"
                  >
                    {filteredCandidates.length === 0 ? (
                      <div className="px-3.5 py-3 text-[11px] text-[#94A3B8]">
                        {totalRegisteredCandidates === 0 ? (
                          <span>Aucun autre professionnel actif n’est encore inscrit dans la base DROP.</span>
                        ) : (
                          <span>
                            Aucun membre officiel DROP ne correspond à «{' '}
                            <strong className="text-white">{targetQuery.trim()}</strong> ». Seuls les pros
                            inscrits dans la base peuvent être sélectionnés.
                          </span>
                        )}
                      </div>
                    ) : (
                      filteredCandidates.map((cand) => {
                        const avail = AVAILABILITY_LABEL_SHORT[cand.availabilityStatus];
                        return (
                          <button
                            key={cand.portalId}
                            type="button"
                            role="option"
                            aria-selected={false}
                            onClick={() => {
                              setSelectedCandidate(cand);
                              setTargetQuery(cand.entityName);
                              setShowSuggestions(false);
                              setErrorMsg(null);
                            }}
                            className="w-full text-left px-3 py-2.5 hover:bg-white/[0.06] flex items-center justify-between gap-2 cursor-pointer transition"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-white truncate">
                                  {cand.entityName}
                                </span>
                                {cand.hasBlueBadge && (
                                  <DropVerifiedBlueBadge className="w-3.5 h-3.5 shrink-0" />
                                )}
                                {cand.hasProDBadge && <DropProDBadge size={14} />}
                              </div>
                              <p className="text-[10.5px] text-[#94A3B8] truncate">
                                {cand.professionLabel} · {cand.city}
                              </p>
                            </div>
                            <span
                              className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${avail.cls}`}
                            >
                              {avail.label}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
                <p className="text-[10.5px] text-[#8A93A8]">
                  Base officielle DROP uniquement : sélectionnez un profil dans la liste ci-dessus.
                </p>
              </div>
            )}
          </div>

          {/* Rôle / Besoin */}
          <div className="space-y-1.5">
            <label htmlFor={roleSelectId} className="block text-xs font-bold text-[#CBD5E1]">
              Rôle ou type de collaboration souhaité
            </label>
            <select
              id={roleSelectId}
              value={desiredRole}
              onChange={(e) => setDesiredRole(e.target.value as MatchRoleCode)}
              className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#07090F] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
            >
              {ROLE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
            {desiredRole === 'CUSTOM' && (
              <input
                type="text"
                value={customRoleLabel}
                onChange={(e) => setCustomRoleLabel(e.target.value)}
                placeholder="Ex : Arrangement guitare live, Sound design..."
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#07090F] border border-white/15 text-xs text-white"
              />
            )}
          </div>

          {/* Portée : Projet à venir ou Titre précis */}
          <div className="space-y-2">
            <span className="block text-xs font-bold text-[#CBD5E1]">Pour quel projet ?</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setProjectScope('FUTURE_PROJECT')}
                aria-pressed={projectScope === 'FUTURE_PROJECT'}
                className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  projectScope === 'FUTURE_PROJECT'
                    ? 'bg-sky-500/15 border-sky-400/50 text-white'
                    : 'bg-[#07090F] border-white/10 text-[#94A3B8] hover:text-white'
                }`}
              >
                <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Projet à venir</span>
              </button>
              <button
                type="button"
                disabled={publishedTracks.length === 0}
                onClick={() => {
                  setProjectScope('SPECIFIC_TRACK');
                  if (!selectedTrackId && publishedTracks[0]) {
                    setSelectedTrackId(publishedTracks[0].id);
                  }
                }}
                aria-pressed={projectScope === 'SPECIFIC_TRACK'}
                className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                  publishedTracks.length === 0
                    ? 'bg-[#07090F] border-white/5 text-[#475569] cursor-not-allowed'
                    : projectScope === 'SPECIFIC_TRACK'
                      ? 'bg-sky-500/15 border-sky-400/50 text-white cursor-pointer'
                      : 'bg-[#07090F] border-white/10 text-[#94A3B8] hover:text-white cursor-pointer'
                }`}
              >
                <Music2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Un titre précis</span>
              </button>
            </div>

            {projectScope === 'SPECIFIC_TRACK' && publishedTracks.length > 0 && (
              <select
                id={trackSelectId}
                aria-label="Choisir le titre concerné"
                value={selectedTrackId}
                onChange={(e) => setSelectedTrackId(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#07090F] border border-white/15 text-xs text-white"
              >
                {publishedTracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Mode de visibilité */}
          <div className="space-y-2">
            <span className="block text-xs font-bold text-[#CBD5E1]">Comment prévenir cette personne ?</span>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => setVisibilityMode('NOTIFY_DIRECT')}
                aria-pressed={visibilityMode === 'NOTIFY_DIRECT'}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  visibilityMode === 'NOTIFY_DIRECT'
                    ? 'bg-emerald-500/10 border-emerald-400/45'
                    : 'bg-[#07090F] border-white/10 hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                    <span>Notifier directement (Recommandé)</span>
                  </span>
                  {visibilityMode === 'NOTIFY_DIRECT' && (
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  )}
                </div>
                <p className="text-[11px] text-[#94A3B8] mt-1">
                  Il reçoit immédiatement une notification claire et peut engager la discussion sans appréhension.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setVisibilityMode('DISCREET_MUTUAL_ONLY')}
                aria-pressed={visibilityMode === 'DISCREET_MUTUAL_ONLY'}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  visibilityMode === 'DISCREET_MUTUAL_ONLY'
                    ? 'bg-sky-500/10 border-sky-400/45'
                    : 'bg-[#07090F] border-white/10 hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <EyeOff className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                    <span>Discret (révélé uniquement si Match Mutuel)</span>
                  </span>
                  {visibilityMode === 'DISCREET_MUTUAL_ONLY' && (
                    <Check className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                  )}
                </div>
                <p className="text-[11px] text-[#94A3B8] mt-1">
                  100 % confidentiel tant que l’autre personne ne vous cite pas aussi dans son espace.
                </p>
              </button>
            </div>
          </div>

          {/* Note d'intention optionnelle */}
          <div className="space-y-1.5">
            <label htmlFor={noteInputId} className="block text-xs font-bold text-[#CBD5E1]">
              Mot d’intention (facultatif)
            </label>
            <textarea
              id={noteInputId}
              rows={2}
              value={intentNote}
              onChange={(e) => setIntentNote(e.target.value)}
              maxLength={600}
              placeholder="Ex : J’aime ton esthétique visuelle, je te vois bien réaliser le clip de mon prochain single."
              className="w-full px-3 py-2.5 rounded-xl bg-[#07090F] border border-white/15 text-xs text-white placeholder:text-[#64748B] focus:outline-none focus:border-sky-400 resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !selectedCandidate}
            className="w-full min-h-[46px] px-4 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {!selectedCandidate
                ? 'Sélectionnez d’abord un pro inscrit'
                : visibilityMode === 'NOTIFY_DIRECT'
                  ? `Envoyer le signal à ${selectedCandidate.entityName}`
                  : `Enregistrer en discret (${selectedCandidate.entityName})`}
            </span>
          </button>
        </form>

        {/* Colonne droite (7 cols) : Organisation claire par onglets avec pastilles de compteurs */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-[#0D1018] border border-white/[0.08]">
            {(
              [
                { id: 'ALL', label: 'Tout voir', count: incomingSignals.length + outgoingWishes.length },
                { id: 'MUTUAL', label: 'Matchs Mutuels', count: mutualCount },
                { id: 'INCOMING', label: 'Ils vous veulent', count: incomingSignals.length },
                { id: 'OUTGOING', label: 'Mes souhaits & suivi', count: outgoingWishes.length },
              ] as const
            ).map((seg) => (
              <button
                key={seg.id}
                type="button"
                onClick={() => setRightSection(seg.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  rightSection === seg.id
                    ? 'bg-[#DE1B34] text-white'
                    : 'text-[#A3A9BA] hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                <span>{seg.label}</span>
                {seg.count > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                      rightSection === seg.id
                        ? 'bg-black/30 text-white'
                        : seg.id === 'MUTUAL'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : seg.id === 'INCOMING'
                            ? 'bg-[#DE1B34]/25 text-rose-200'
                            : 'bg-white/10 text-[#CBD5E1]'
                    }`}
                  >
                    {seg.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Bloc 0 : Matchs Mutuels confirmés mis en avant */}
          {(rightSection === 'ALL' || rightSection === 'MUTUAL') &&
            (overview?.mutualMatches?.length ?? 0) > 0 && (
              <div className="rounded-2xl bg-gradient-to-br from-emerald-500/[0.11] via-[#0D1018] to-[#0D1018] border border-emerald-400/35 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                    <h3 className="text-sm font-extrabold text-white">
                      Matchs Mutuels Confirmés
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-black tabular-nums">
                      {mutualCount}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(overview?.mutualMatches || []).map((m) => {
                    const counterpartName =
                      m.requesterName === m.targetName ? m.targetName : `${m.requesterName} ↔ ${m.targetName}`;
                    return (
                      <div
                        key={m.id}
                        className="rounded-xl bg-[#07090F]/90 border border-emerald-400/30 p-3 flex flex-col justify-between gap-2.5"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-black text-white truncate">
                              {counterpartName}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[9.5px] font-extrabold shrink-0">
                              Match !
                            </span>
                          </div>
                          <p className="text-[11px] text-amber-200 font-semibold">
                            {m.desiredRoleLabel}
                            {m.trackTitle ? ` · « ${m.trackTitle} »` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busyWishlistId === m.id}
                          onClick={() => void handleStartChat(m.id)}
                          className="w-full min-h-[38px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#07090F] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                        >
                          <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Écrire directement</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

          {/* Bloc 1 : Notifications & Signaux reçus (qui veut travailler avec vous !) */}
          {(rightSection === 'ALL' || rightSection === 'INCOMING') && (
          <div className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-sky-400" aria-hidden="true" />
                <h3 className="text-sm font-extrabold text-white">
                  Ils veulent collaborer avec vous
                </h3>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#DE1B34] text-white text-[10px] font-extrabold tabular-nums">
                    {unreadCount} nouveau{unreadCount > 1 ? 'x' : ''}
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  className="text-[11px] font-bold text-sky-300 hover:text-sky-200 cursor-pointer"
                >
                  Tout marquer comme lu
                </button>
              )}
            </div>

            {incomingSignals.length === 0 && notifications.length === 0 ? (
              <div className="p-6 rounded-xl bg-[#07090F] border border-dashed border-white/10 text-center space-y-1.5">
                <Handshake className="w-7 h-7 text-[#64748B] mx-auto" aria-hidden="true" />
                <p className="text-xs font-bold text-[#E2E8F0]">
                  Aucun signal reçu pour le moment
                </p>
                <p className="text-[11px] text-[#94A3B8] max-w-md mx-auto">
                  Dès qu’un artiste, un label ou un professionnel vous cite dans son espace Drop Match, sa notification apparaît ici avec un bouton pour ouvrir la discussion immédiatement.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {incomingSignals.map((sig) =>
                  sig.isIdentityLockedForFree ? (
                    <article
                      key={sig.id}
                      className="rounded-xl p-4 border border-amber-400/35 bg-gradient-to-br from-amber-500/[0.07] via-[#07090F] to-[#07090F] space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[10px] font-extrabold">
                              <Lock className="w-3 h-3" aria-hidden="true" />
                              Identité masquée
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 text-[10px] font-bold">
                              {sig.desiredRoleLabel}
                            </span>
                          </div>
                          <p className="text-xs text-white font-bold">
                            Un(e) <span className="text-amber-300">{sig.requesterRoleHint || 'Professionnel DROP'}</span> souhaite travailler avec vous
                            {sig.trackTitle ? ` sur « ${sig.trackTitle} »` : ''} !
                          </p>
                          <div
                            aria-hidden="true"
                            className="flex items-center gap-2 select-none pointer-events-none"
                          >
                            <div className="h-3 w-32 rounded bg-white/30 blur-[5px]" />
                            <div className="h-3 w-20 rounded bg-amber-300/30 blur-[5px]" />
                          </div>
                        </div>
                        <span className="text-[10px] text-[#64748B] shrink-0">
                          {formatRelativeDateFr(sig.createdAtIso)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                        <p className="text-[11px] text-[#94A3B8]">
                          Passez à DROP Pro pour révéler son nom, voir son profil et lui répondre en 1 clic.
                        </p>
                        <button
                          type="button"
                          onClick={onOpenProPlan}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition shrink-0"
                        >
                          <DropProDBadge size={14} />
                          <span>Révéler avec DROP Pro</span>
                        </button>
                      </div>
                    </article>
                  ) : (
                  <article
                    key={sig.id}
                    className={`rounded-xl p-4 border space-y-2.5 ${
                      sig.isMutualMatch
                        ? 'bg-emerald-500/[0.07] border-emerald-400/35'
                        : 'bg-[#07090F] border-white/[0.08]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-extrabold text-white">
                            {sig.requesterName}
                          </span>
                          {sig.requesterHasProDBadge && <DropProDBadge size={14} />}
                          {sig.isMutualMatch && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-extrabold">
                              Match Mutuel
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 text-[10px] font-bold">
                            {sig.desiredRoleLabel}
                          </span>
                        </div>
                        <p className="text-xs text-[#E2E8F0] leading-relaxed">
                          <strong>{sig.requesterName}</strong> vous voit bien pour{' '}
                          <strong className="text-amber-300">{sig.desiredRoleLabel}</strong>
                          {sig.trackTitle ? (
                            <>
                              {' '}
                              sur le titre <strong className="text-white">« {sig.trackTitle} »</strong>
                            </>
                          ) : (
                            ' sur un prochain projet'
                          )}
                          .
                        </p>
                        {sig.intentNote && (
                          <p className="text-[11px] text-[#CBD5E1] italic bg-white/[0.03] px-3 py-2 rounded-lg border border-white/[0.06]">
                            « {sig.intentNote} »
                          </p>
                        )}
                      </div>

                      <span className="text-[10px] text-[#64748B] shrink-0">
                        {formatRelativeDateFr(sig.createdAtIso)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          void handleMarkWishViewed(sig.id);
                          setPreviewProfileId(sig.requesterPortalId);
                        }}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                      >
                        <Eye className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                        <span>Voir profil &amp; démos</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyWishlistId === sig.id}
                        onClick={() => void handleStartChat(sig.id)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#07090F] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
                      >
                        {busyWishlistId === sig.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {sig.linkedCollaborationId
                            ? 'Ouvrir la discussion'
                            : 'Écrire en 1 clic'}
                        </span>
                      </button>

                      {!sig.linkedCollaborationId && (
                        <button
                          type="button"
                          disabled={busyWishlistId === sig.id}
                          onClick={() => void handleRemoveWish(sig.id)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-[#94A3B8] hover:text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Décliner</span>
                        </button>
                      )}
                    </div>
                  </article>
                  )
                )}
              </div>
            )}
          </div>
          )}

          {/* Bloc 1B : Fil de discussion interne ouvert suite à un Drop Match */}
          {activeThreadId && (
            <div className="rounded-2xl bg-[#0D1018] border border-emerald-400/35 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-emerald-300">
                    Discussion interne Drop Match — {activeThread?.serviceType || 'Collaboration'}
                  </p>
                  {activeThread?.trackTitle && (
                    <p className="text-[11px] text-[#94A3B8]">Titre : « {activeThread.trackTitle} »</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveThreadId(null);
                    setActiveThread(null);
                  }}
                  aria-label="Fermer le fil de discussion"
                  className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#94A3B8] hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                {threadLoading && !activeThread ? (
                  <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#94A3B8]">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Chargement de la conversation...</span>
                  </div>
                ) : (
                  (activeThread?.messages || []).map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl bg-[#07090F] border border-white/[0.07] px-3.5 py-2.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10.5px]">
                        <span className="font-bold text-white">
                          {m.senderName}{' '}
                          <span className="text-sky-300 font-semibold">({m.senderRoleLabel})</span>
                        </span>
                        <time
                          dateTime={m.createdAtIso}
                          title={new Date(m.createdAtIso).toLocaleString('fr-FR')}
                          className="text-[#8A93A8] tabular-nums"
                        >
                          {formatRelativeDateFr(m.createdAtIso)}
                        </time>
                      </div>
                      {m.isLockedForFreeRecipient ? (
                        <div className="space-y-1.5 pt-1">
                          <div aria-hidden="true" className="space-y-1 select-none pointer-events-none blur-[6px] opacity-60">
                            <div className="h-2.5 w-48 rounded bg-white/40" />
                            <div className="h-2.5 w-36 rounded bg-amber-300/40" />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <span className="text-[11px] font-bold text-amber-200 inline-flex items-center gap-1">
                              <Lock className="w-3 h-3" />
                              Message Pro flouté — passez Pro pour lire et répondre
                            </span>
                            <button
                              type="button"
                              onClick={onOpenProPlan}
                              className="px-2.5 py-1 rounded-lg bg-[#DE1B34] hover:bg-[#c5172e] text-white text-[10.5px] font-extrabold cursor-pointer"
                            >
                              Passer Pro
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-[#E2E8F0] whitespace-pre-wrap">{m.body}</p>
                      )}
                    </div>
                  ))
                )}
              </div>

              {activeThread?.hasLockedProMessages ? (
                <div className="p-3 rounded-xl bg-amber-400/10 border border-amber-400/30 flex items-center justify-between gap-3">
                  <p className="text-xs text-amber-200">
                    Abonnement DROP Pro requis pour déchiffrer et répondre à ce fil de discussion.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenProPlan}
                    className="px-3 py-1.5 rounded-lg bg-amber-400 text-[#07090F] text-xs font-extrabold shrink-0 cursor-pointer"
                  >
                    Passer DROP Pro
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSendThreadReply} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={threadReply}
                    onChange={(e) => setThreadReply(e.target.value)}
                    placeholder="Écrivez votre réponse (disponibilités, tarif, idées)..."
                    className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#07090F] border border-white/15 text-xs text-white placeholder:text-[#64748B] focus:outline-none focus:border-emerald-400"
                  />
                  <button
                    type="submit"
                    disabled={sendingReply || !threadReply.trim()}
                    className="min-h-[42px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#07090F] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {sendingReply ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>Envoyer</span>
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Bloc 2 : Mes souhaits de collaboration déclarés & suivi temps réel */}
          {(rightSection === 'ALL' || rightSection === 'OUTGOING') && (
          <div className="rounded-2xl bg-[#0D1018] border border-white/[0.08] p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-white">
                Suivi de mes Drop Matchs ({outgoingWishes.length})
              </h3>
              <span className="text-[10.5px] text-[#8A93A8]">
                Accusés en temps réel : Envoyé → Reçu → Lu → Réponse
              </span>
            </div>

            {outgoingWishes.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">
                Aucun professionnel déclaré pour l’instant. Recherchez un membre officiel DROP à gauche pour briser la glace et suivre sa réaction étape par étape.
              </p>
            ) : (
              <div className="space-y-3">
                {outgoingWishes.map((w) => {
                  const stage =
                    w.trackingStage ||
                    (w.status === 'CONVERSATION_STARTED'
                      ? 'CONVERSATION_STARTED'
                      : w.status === 'DECLINED'
                        ? 'DECLINED'
                        : w.isMutualMatch || w.status === 'MATCHED'
                          ? 'MATCHED'
                          : w.visibilityMode === 'DISCREET_MUTUAL_ONLY'
                            ? 'DISCREET_WAITING'
                            : w.viewedAtIso
                              ? 'VIEWED'
                              : w.deliveredAtIso
                                ? 'DELIVERED'
                                : 'SENT');

                  const isDelivered =
                    Boolean(w.deliveredAtIso) ||
                    stage === 'DELIVERED' ||
                    stage === 'VIEWED' ||
                    stage === 'MATCHED' ||
                    stage === 'CONVERSATION_STARTED' ||
                    stage === 'DECLINED';
                  const isViewed =
                    Boolean(w.viewedAtIso) ||
                    stage === 'VIEWED' ||
                    stage === 'MATCHED' ||
                    stage === 'CONVERSATION_STARTED' ||
                    stage === 'DECLINED';
                  const isResponded =
                    stage === 'MATCHED' ||
                    stage === 'CONVERSATION_STARTED' ||
                    stage === 'DECLINED';

                  return (
                    <div
                      key={w.id}
                      className="rounded-xl bg-[#07090F] border border-white/[0.08] p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-extrabold text-white">{w.targetName}</span>
                            <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-[#CBD5E1] text-[10px] font-semibold">
                              {w.desiredRoleLabel}
                            </span>
                            {stage === 'CONVERSATION_STARTED' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                <span>Discussion ouverte</span>
                              </span>
                            ) : stage === 'MATCHED' ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-extrabold">
                                Match Mutuel !
                              </span>
                            ) : stage === 'DECLINED' ? (
                              <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/35 text-rose-300 text-[10px] font-bold">
                                Décliné
                              </span>
                            ) : stage === 'DISCREET_WAITING' ? (
                              <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 text-[10px] font-bold">
                                Confidentiel · En attente de réciprocité
                              </span>
                            ) : stage === 'VIEWED' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-300 text-[10px] font-bold">
                                <Eye className="w-3 h-3" aria-hidden="true" />
                                <span>Consulté par {w.targetName}</span>
                              </span>
                            ) : stage === 'DELIVERED' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-200 text-[10px] font-bold">
                                <CheckCheck className="w-3 h-3" aria-hidden="true" />
                                <span>Reçu sur son espace</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.06] text-[#CBD5E1] text-[10px] font-semibold">
                                <Check className="w-3 h-3" aria-hidden="true" />
                                <span>Envoyé</span>
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#94A3B8]">
                            {w.trackTitle ? `Titre : « ${w.trackTitle} »` : 'Projet à venir'} ·{' '}
                            {formatRelativeDateFr(w.createdAtIso)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {(w.isMutualMatch || w.linkedCollaborationId) && (
                            <button
                              type="button"
                              disabled={busyWishlistId === w.id}
                              onClick={() => void handleStartChat(w.id)}
                              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Chat</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyWishlistId === w.id}
                            onClick={() => void handleRemoveWish(w.id)}
                            aria-label={`Retirer le souhait pour ${w.targetName}`}
                            className="min-w-[36px] min-h-[36px] rounded-xl bg-white/[0.04] hover:bg-rose-500/15 text-[#94A3B8] hover:text-rose-300 flex items-center justify-center cursor-pointer transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {/* Suivi visuel détaillé en 4 étapes */}
                      {stage === 'DISCREET_WAITING' ? (
                        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/[0.05] text-[10.5px] text-[#94A3B8]">
                          <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                            <Check className="w-3 h-3" aria-hidden="true" />
                            Enregistré ({formatRelativeDateFr(w.createdAtIso)})
                          </span>
                          <span aria-hidden="true">→</span>
                          <span className="inline-flex items-center gap-1 text-sky-300">
                            <EyeOff className="w-3 h-3" aria-hidden="true" />
                            Invisible tant que {w.targetName} ne vous cite pas à son tour
                          </span>
                        </div>
                      ) : (
                        <ol
                          aria-label={`Suivi du signal vers ${w.targetName}`}
                          className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-2 border-t border-white/[0.05] text-[10px]"
                        >
                          <li
                            title={`Envoyé le ${new Date(w.createdAtIso).toLocaleString('fr-FR')}`}
                            className="px-2 py-1 rounded-lg bg-white/[0.05] border border-white/10 text-[#E2E8F0] flex items-center gap-1 font-semibold"
                          >
                            <Check className="w-3 h-3 text-emerald-400 shrink-0" aria-hidden="true" />
                            <span className="truncate">Envoyé</span>
                          </li>
                          <li
                            title={
                              w.deliveredAtIso
                                ? `Reçu sur son espace le ${new Date(w.deliveredAtIso).toLocaleString('fr-FR')}`
                                : 'En attente de connexion sur son espace DROP'
                            }
                            className={`px-2 py-1 rounded-lg border flex items-center gap-1 ${
                              isDelivered
                                ? 'bg-amber-400/10 border-amber-400/30 text-amber-200 font-semibold'
                                : 'bg-white/[0.02] border-white/[0.05] text-[#64748B]'
                            }`}
                          >
                            <CheckCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">
                              {isDelivered ? 'Reçu' : 'Non reçu'}
                            </span>
                          </li>
                          <li
                            title={
                              w.viewedAtIso
                                ? `Lu / consulté le ${new Date(w.viewedAtIso).toLocaleString('fr-FR')}`
                                : 'Pas encore ouvert par le destinataire'
                            }
                            className={`px-2 py-1 rounded-lg border flex items-center gap-1 ${
                              isViewed
                                ? 'bg-sky-500/15 border-sky-400/35 text-sky-300 font-semibold'
                                : 'bg-white/[0.02] border-white/[0.05] text-[#64748B]'
                            }`}
                          >
                            <Eye className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">{isViewed ? 'Lu' : 'Non lu'}</span>
                          </li>
                          <li
                            title={
                              w.respondedAtIso
                                ? `Répondu le ${new Date(w.respondedAtIso).toLocaleString('fr-FR')}`
                                : 'En attente de décision du destinataire'
                            }
                            className={`px-2 py-1 rounded-lg border flex items-center gap-1 ${
                              stage === 'DECLINED'
                                ? 'bg-rose-500/15 border-rose-400/35 text-rose-300 font-semibold'
                                : isResponded
                                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300 font-semibold'
                                  : 'bg-white/[0.02] border-white/[0.05] text-[#64748B]'
                            }`}
                          >
                            {stage === 'DECLINED' ? (
                              <X className="w-3 h-3 shrink-0" aria-hidden="true" />
                            ) : (
                              <Handshake className="w-3 h-3 shrink-0" aria-hidden="true" />
                            )}
                            <span className="truncate">
                              {stage === 'CONVERSATION_STARTED'
                                ? 'Chat ouvert'
                                : stage === 'MATCHED'
                                  ? 'Match !'
                                  : stage === 'DECLINED'
                                    ? 'Décliné'
                                    : 'En attente'}
                            </span>
                          </li>
                        </ol>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          )}
        </div>
      </div>

      {/* Animation célébration Match Mutuel (sobre, fluide GPU, respecte prefers-reduced-motion) */}
      <AnimatePresence>
        {celebrationMatch && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Match Mutuel Confirmé"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-[210] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
            onClick={() => setCelebrationMatch(null)}
          >
            <motion.div
              initial={prefersReducedMotion ? { scale: 1 } : { scale: 0.9, y: 18, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={prefersReducedMotion ? { scale: 1 } : { scale: 0.94, y: 12, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 24 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-[#0B0E17] border border-emerald-400/45 p-6 text-center space-y-5 shadow-2xl"
            >
              <motion.div
                initial={prefersReducedMotion ? { scale: 1 } : { scale: 0.7 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 280, damping: 18, delay: 0.08 }}
                className="w-16 h-16 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-400/45 flex items-center justify-center text-emerald-300"
              >
                <Handshake className="w-8 h-8" aria-hidden="true" />
              </motion.div>

              <div className="space-y-1.5">
                <span className="inline-block px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-black uppercase tracking-wider">
                  Match Mutuel Confirmé
                </span>
                <h3 className="text-xl font-black text-white">
                  Vous et {celebrationMatch.partnerName} voulez collaborer
                </h3>
                <p className="text-xs text-[#CBD5E1]">
                  Projet : <strong className="text-amber-300">{celebrationMatch.roleLabel}</strong>
                  {celebrationMatch.trackTitle ? ` — « ${celebrationMatch.trackTitle} »` : ''}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void handleStartChat(celebrationMatch.wishlistId)}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#07090F] text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <MessageSquare className="w-4 h-4" aria-hidden="true" />
                  <span>Écrire maintenant</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCelebrationMatch(null)}
                  className="w-full sm:w-auto min-h-[46px] px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-bold text-[#CBD5E1] cursor-pointer transition"
                >
                  Plus tard
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ProPublicProfileModal
        isOpen={Boolean(previewProfileId)}
        portalId={previewProfileId}
        currentViewerPortalId={currentPortalId}
        token={token}
        onClose={() => setPreviewProfileId(null)}
        onContactPro={({ profile }) => {
          setPreviewProfileId(null);
          const matchingSignal = incomingSignals.find(
            (s) => s.requesterPortalId === profile.id
          );
          if (matchingSignal) {
            void handleStartChat(matchingSignal.id);
          } else {
            const officialCand = (overview?.candidates || []).find(
              (c) => c.portalId === profile.id
            );
            if (officialCand) {
              setSelectedCandidate(officialCand);
              setTargetQuery(officialCand.entityName);
            } else {
              setTargetQuery(profile.entityName);
            }
          }
        }}
        onNotice={onNotice}
      />
    </section>
  );
};
