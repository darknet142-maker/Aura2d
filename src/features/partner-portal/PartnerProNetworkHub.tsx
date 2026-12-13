import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Coins,
  Eye,
  Flag,
  Lock,
  MapPin,
  Megaphone,
  MessageSquare,
  RefreshCw,
  Scale,
  Search,
  Send,
  Star,
  XCircle,
} from 'lucide-react';
import { DropProDBadge, DropVerifiedBlueBadge } from '../../shared/ui/PremiumIcons';
import { buildContextualProposalDefaults } from '../../shared/constants/proProfessionMessaging.config';
import { ProPublicProfileModal, type ConsultableProProfile } from './ProPublicProfileModal';
import { ProAbuseReportModal } from './ProAbuseReportModal';

export interface DirectoryProItem {
  id: string;
  slug: string;
  entityName: string;
  entityType: string;
  professionLabel: string;
  professionCategory: 'CREATOR' | 'VIDEO_VISUAL' | 'AUDIO_PRODUCTION' | 'BUSINESS_STAGE';
  isCreativePro: boolean;
  hasProDBadge?: boolean;
  hasBlueBadge?: boolean;
  city: string;
  bio: string | null;
  professionSpecialty: string;
  availabilityStatus: 'AVAILABLE' | 'LIMITED' | 'BOOKED';
  minRateFcfa: number;
  maxRateFcfa: number;
  termsAndConditions: string;
  equipmentAndSkills: string[];
  activeCampaign: ProSpotlightCampaignItem | null;
  reviewSummary?: {
    averageRating: number;
    reviewsCount: number;
    verifiedReviewsCount: number;
  };
  hasOnQuotePricing?: boolean;
  pricingPackagesCount?: number;
  hasCompleteLegal?: boolean;
}

export interface ProSpotlightCampaignItem {
  id: string;
  portalId: string;
  headline: string;
  pitchDescription: string;
  featuredRateFcfa: number;
  availabilityNote: string;
  conditionsSummary: string;
  impressionsCount: number;
  clicksCount: number;
  inquiriesCount: number;
  proPortal?: DirectoryProItem;
  professionLabel?: string;
}

export interface ProCollaborationItem {
  id: string;
  direction: 'OUTGOING' | 'INCOMING';
  initiatorPortalId: string;
  targetPortalId: string;
  counterpartName: string;
  counterpartProfessionLabel: string;
  counterpartCity: string;
  trackId: string | null;
  trackTitle: string | null;
  serviceType: string;
  proposedBudgetFcfa: number;
  deadlineLabel: string;
  conditionsText: string;
  status: 'PROPOSED' | 'NEGOTIATING' | 'ACCEPTED' | 'DECLINED' | 'COMPLETED';
  hasLockedProMessages?: boolean;
  unreadIncomingCount?: number;
  counterpartHasProDBadge?: boolean;
  updatedAtIso: string;
  messages: {
    id: string;
    senderPortalId: string;
    senderName: string;
    senderRoleLabel: string;
    senderHasProDBadge?: boolean;
    actionType?:
      | 'MESSAGE'
      | 'COUNTER_OFFER'
      | 'REQUEST_MORE'
      | 'DEPOSIT_TERMS'
      | 'DEADLINE_PROPOSAL'
      | 'ACCEPTED'
      | 'DECLINED';
    isLockedForFreeRecipient?: boolean;
    body: string | null;
    offerAmountFcfa: number | null;
    deliveredAtIso?: string | null;
    readAtIso?: string | null;
    deliveryStatus?: 'SENT' | 'DELIVERED' | 'READ';
    createdAtIso: string;
  }[];
}

export interface PartnerProNetworkHubProps {
  token: string;
  currentPortalId: string;
  currentEntityType?: string;
  ownTracks?: { id: string; title: string }[];
  defaultSubView?: 'DIRECTORY' | 'CHAT';
  initialCollabId?: string | null;
  onClearInitialCollab?: () => void;
  liveRefreshNonce?: number;
  onOpenProPlan?: () => void;
  preselectedTarget?: {
    targetPortalId: string;
    targetName: string;
    trackId?: string | null;
    trackTitle?: string | null;
    defaultServiceType?: string;
  } | null;
  onClearPreselected?: () => void;
  onNotice?: (msg: string) => void;
}

const AVAILABILITY_BADGE: Record<'AVAILABLE' | 'LIMITED' | 'BOOKED', { label: string; cls: string }> = {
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

const COLLAB_STATUS_META: Record<ProCollaborationItem['status'], { label: string; cls: string }> = {
  PROPOSED: { label: 'Proposition envoyée', cls: 'bg-sky-500/15 border-sky-400/35 text-sky-300' },
  NEGOTIATING: { label: 'En négociation', cls: 'bg-amber-400/15 border-amber-400/35 text-amber-200' },
  ACCEPTED: { label: 'Accord conclu', cls: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300' },
  DECLINED: { label: 'Déclinée', cls: 'bg-rose-500/15 border-rose-400/35 text-rose-300' },
  COMPLETED: { label: 'Terminée', cls: 'bg-white/10 border-white/20 text-white' },
};

export const PartnerProNetworkHub: React.FC<PartnerProNetworkHubProps> = ({
  token,
  currentPortalId,
  currentEntityType,
  ownTracks = [],
  defaultSubView = 'DIRECTORY',
  initialCollabId = null,
  onClearInitialCollab,
  liveRefreshNonce = 0,
  onOpenProPlan,
  preselectedTarget = null,
  onClearPreselected,
  onNotice,
}) => {
  const [subView, setSubView] = useState<'DIRECTORY' | 'CHAT'>(defaultSubView);
  const [spotlight, setSpotlight] = useState<ProSpotlightCampaignItem[]>([]);
  const [pros, setPros] = useState<DirectoryProItem[]>([]);
  const [collabs, setCollabs] = useState<ProCollaborationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [professionFilter, setProfessionFilter] = useState<string>('ALL');
  const [availabilityFilter, setAvailabilityFilter] = useState<string>('ALL');

  // Formulaire de proposition Pro <-> Pro (prérempli selon le métier exact du pro ciblé)
  const [draftTarget, setDraftTarget] = useState<{
    portalId: string;
    name: string;
    targetEntityType?: string | null;
    defaultService: string;
    quickReplies: string[];
    sourceCampaignId?: string | null;
    trackId?: string | null;
    trackTitle?: string | null;
  } | null>(null);
  const [serviceType, setServiceType] = useState('Proposition de collaboration');
  const [selectedTrackId, setSelectedTrackId] = useState<string>('');
  const [budgetFcfa, setBudgetFcfa] = useState<string>('250000');
  const [deadlineLabel, setDeadlineLabel] = useState('À convenir ensemble');
  const [conditionsText, setConditionsText] = useState('Modalités, droits et livrables à valider ensemble.');
  const [initialMsg, setInitialMsg] = useState('');
  const [submittingProposal, setSubmittingProposal] = useState(false);

  // Profil consultable & signalement d'abus
  const [viewingProfilePortalId, setViewingProfilePortalId] = useState<string | null>(null);
  const [chatReportTarget, setChatReportTarget] = useState<{
    portalId: string;
    name: string;
    collabId: string;
    targetLabel?: string;
  } | null>(null);

  // Chat interne
  const [selectedCollabId, setSelectedCollabId] = useState<string | null>(initialCollabId);
  const [replyBody, setReplyBody] = useState('');
  const [replyOffer, setReplyOffer] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [openingDirectChatId, setOpeningDirectChatId] = useState<string | null>(null);
  const [quickChatPrompts, setQuickChatPrompts] = useState<string[]>([]);
  const lastReadAckKeyRef = useRef<string>('');
  const replyInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialCollabId) {
      setSelectedCollabId(initialCollabId);
      setSubView('CHAT');
      onClearInitialCollab?.();
      window.setTimeout(() => replyInputRef.current?.focus(), 80);
    }
  }, [initialCollabId, onClearInitialCollab]);

  const loadNetwork = useCallback(async () => {
    setLoading(true);
    try {
      const [dirRes, colRes] = await Promise.all([
        fetch('/api/partner/network/directory', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/partner/network/collaborations', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      if (dirRes.ok) {
        const d = (await dirRes.json()) as {
          spotlightCampaigns?: ProSpotlightCampaignItem[];
          professionals?: DirectoryProItem[];
        };
        setSpotlight(d.spotlightCampaigns || []);
        setPros(d.professionals || []);
      }
      if (colRes.ok) {
        const c = (await colRes.json()) as { collaborations?: ProCollaborationItem[] };
        const list = c.collaborations || [];
        setCollabs(list);
        if (!selectedCollabId && list.length > 0) {
          setSelectedCollabId(list[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [token, selectedCollabId]);

  useEffect(() => {
    void loadNetwork();
  }, [loadNetwork, liveRefreshNonce]);

  const openDirectChatInstant = useCallback(
    async (params: {
      targetPortalId: string;
      targetName: string;
      targetEntityType?: string | null;
      sourceCampaignId?: string | null;
      trackId?: string | null;
      trackTitle?: string | null;
      defaultServiceType?: string | null;
      demoTitle?: string | null;
    }) => {
      setOpeningDirectChatId(params.targetPortalId);
      try {
        if (params.sourceCampaignId) {
          void fetch(
            `/api/partner/network/ad-campaigns/${encodeURIComponent(params.sourceCampaignId)}/event`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ metric: 'CLICK' }),
            }
          );
        }
        const defaults = buildContextualProposalDefaults({
          senderEntityType: currentEntityType,
          targetEntityType: params.targetEntityType || 'ARTIST',
          targetName: params.targetName,
          trackTitle: params.trackTitle,
          demoTitle: params.demoTitle,
        });

        const res = await fetch('/api/partner/network/collaborations/instant-open', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            targetPortalId: params.targetPortalId,
            trackId: params.trackId ?? null,
            trackTitle: params.trackTitle ?? null,
            serviceType: params.defaultServiceType || defaults.serviceType,
            sourceCampaignId: params.sourceCampaignId ?? null,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          collaborationId?: string;
          message?: string;
        };
        if (!res.ok || !data.collaborationId) {
          onNotice?.(data.message || 'Impossible d’ouvrir la conversation directe.');
          return;
        }
        setDraftTarget(null);
        setQuickChatPrompts([
          defaults.openingMessage,
          ...defaults.quickReplies,
          'Peux-tu me faire un devis personnalisé selon mon projet ?',
        ].slice(0, 4));
        await loadNetwork();
        setSelectedCollabId(data.collaborationId);
        setSubView('CHAT');
        window.setTimeout(() => {
          replyInputRef.current?.focus();
        }, 90);
      } finally {
        setOpeningDirectChatId(null);
      }
    },
    [token, currentEntityType, loadNetwork, onNotice]
  );

  useEffect(() => {
    if (preselectedTarget) {
      void openDirectChatInstant({
        targetPortalId: preselectedTarget.targetPortalId,
        targetName: preselectedTarget.targetName,
        targetEntityType: 'ARTIST',
        trackId: preselectedTarget.trackId ?? null,
        trackTitle: preselectedTarget.trackTitle ?? null,
        defaultServiceType: preselectedTarget.defaultServiceType ?? null,
      });
      onClearPreselected?.();
    }
  }, [preselectedTarget, openDirectChatInstant, onClearPreselected]);

  const filteredPros = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pros.filter((p) => {
      if (professionFilter !== 'ALL' && p.entityType !== professionFilter) return false;
      if (availabilityFilter !== 'ALL' && p.availabilityStatus !== availabilityFilter) return false;
      if (!q) return true;
      return (
        p.entityName.toLowerCase().includes(q) ||
        p.professionLabel.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        (p.professionSpecialty || '').toLowerCase().includes(q)
      );
    });
  }, [pros, search, professionFilter, availabilityFilter]);

  const activeCollab = useMemo(
    () => collabs.find((c) => c.id === selectedCollabId) || collabs[0] || null,
    [collabs, selectedCollabId]
  );

  const totalUnreadMessages = useMemo(
    () => collabs.reduce((sum, c) => sum + (c.unreadIncomingCount ?? 0), 0),
    [collabs]
  );

  // Accusé de lecture temps réel (Lu ✓✓) dès ouverture d'un fil déverrouillé contenant des messages non lus
  useEffect(() => {
    if (subView !== 'CHAT' || !activeCollab) return;
    if (activeCollab.hasLockedProMessages) return;
    const unread = activeCollab.unreadIncomingCount ?? 0;
    if (unread <= 0) return;

    const lastIncoming = [...activeCollab.messages]
      .reverse()
      .find((m) => m.senderPortalId !== currentPortalId);
    const ackKey = `${activeCollab.id}:${lastIncoming?.id || unread}`;
    if (lastReadAckKeyRef.current === ackKey) return;
    lastReadAckKeyRef.current = ackKey;

    const collabIdToMark = activeCollab.id;
    void fetch(`/api/partner/network/collaborations/${encodeURIComponent(collabIdToMark)}/read`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({}),
    }).then((res) => {
      if (!res.ok) return;
      const nowIso = new Date().toISOString();
      setCollabs((prev) =>
        prev.map((c) =>
          c.id !== collabIdToMark
            ? c
            : {
                ...c,
                unreadIncomingCount: 0,
                messages: c.messages.map((m) =>
                  m.senderPortalId !== currentPortalId && !m.isLockedForFreeRecipient && !m.readAtIso
                    ? {
                        ...m,
                        deliveredAtIso: m.deliveredAtIso || nowIso,
                        readAtIso: nowIso,
                        deliveryStatus: 'READ',
                      }
                    : m
                ),
              }
        )
      );
    });
  }, [subView, activeCollab, currentPortalId, token]);

  const openContactForm = (
    targetPortal: Pick<
      DirectoryProItem,
      'id' | 'entityName' | 'entityType' | 'professionLabel' | 'minRateFcfa' | 'termsAndConditions'
    >,
    sourceCampaignId?: string | null,
    demoTitle?: string | null
  ) => {
    // Contact 1-clic « Droit au but » : atterrit immédiatement sur le champ de message du chat
    void openDirectChatInstant({
      targetPortalId: targetPortal.id,
      targetName: targetPortal.entityName,
      targetEntityType: targetPortal.entityType,
      sourceCampaignId,
      demoTitle,
    });
  };

  const handleContactFromProfileModal = ({
    profile,
    demoTitle,
  }: {
    profile: ConsultableProProfile;
    demoTitle?: string | null;
  }) => {
    setViewingProfilePortalId(null);
    openContactForm(
      {
        id: profile.id,
        entityName: profile.entityName,
        entityType: profile.entityType,
        professionLabel: profile.professionLabel,
        minRateFcfa: profile.minRateFcfa,
        termsAndConditions: profile.termsAndConditions,
      },
      null,
      demoTitle
    );
  };

  const handleSubmitProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTarget || !initialMsg.trim()) return;
    setSubmittingProposal(true);
    try {
      const chosenTrack = ownTracks.find((t) => t.id === selectedTrackId);
      const res = await fetch('/api/partner/network/collaborations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          targetPortalId: draftTarget.portalId,
          trackId: draftTarget.trackId || chosenTrack?.id || null,
          trackTitle: draftTarget.trackTitle || chosenTrack?.title || null,
          serviceType: serviceType.trim(),
          proposedBudgetFcfa: Math.max(0, Number(budgetFcfa) || 0),
          deadlineLabel: deadlineLabel.trim(),
          conditionsText: conditionsText.trim(),
          initialMessage: initialMsg.trim(),
          sourceCampaignId: draftTarget.sourceCampaignId ?? null,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { collaboration?: { id: string } };
        setDraftTarget(null);
        onClearPreselected?.();
        setInitialMsg('');
        onNotice?.('Proposition envoyée dans la messagerie interne Pro ↔ Pro.');
        await loadNetwork();
        if (data.collaboration?.id) {
          setSelectedCollabId(data.collaboration.id);
          setSubView('CHAT');
        }
      }
    } finally {
      setSubmittingProposal(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCollab || !replyBody.trim()) return;
    setSendingReply(true);
    try {
      const offerNum = replyOffer.trim() ? Math.max(0, Number(replyOffer) || 0) : null;
      const res = await fetch(
        `/api/partner/network/collaborations/${encodeURIComponent(activeCollab.id)}/messages`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            body: replyBody.trim(),
            offerAmountFcfa: offerNum,
            actionType: offerNum !== null ? 'COUNTER_OFFER' : 'MESSAGE',
          }),
        }
      );
      if (res.ok) {
        setReplyBody('');
        setReplyOffer('');
        await loadNetwork();
      }
    } finally {
      setSendingReply(false);
    }
  };

  const handleQuickNegotiationAction = async (params: {
    actionType:
      | 'COUNTER_OFFER'
      | 'REQUEST_MORE'
      | 'DEPOSIT_TERMS'
      | 'DEADLINE_PROPOSAL'
      | 'ACCEPTED'
      | 'DECLINED';
    body: string;
    offerAmountFcfa?: number | null;
  }) => {
    if (!activeCollab || sendingReply) return;
    setSendingReply(true);
    try {
      const res = await fetch(
        `/api/partner/network/collaborations/${encodeURIComponent(activeCollab.id)}/messages`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            body: params.body,
            offerAmountFcfa: params.offerAmountFcfa ?? null,
            actionType: params.actionType,
          }),
        }
      );
      if (res.ok) {
        onNotice?.('Action de négociation envoyée et horodatée.');
        await loadNetwork();
      }
    } finally {
      setSendingReply(false);
    }
  };

  const handleDecision = async (status: 'ACCEPTED' | 'DECLINED' | 'COMPLETED') => {
    if (!activeCollab) return;
    const res = await fetch(
      `/api/partner/network/collaborations/${encodeURIComponent(activeCollab.id)}/status`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      }
    );
    if (res.ok) {
      onNotice?.(
        status === 'ACCEPTED'
          ? 'Accord de collaboration confirmé entre les deux professionnels.'
          : status === 'DECLINED'
            ? 'Proposition déclinée.'
            : 'Prestation marquée terminée.'
      );
      await loadNetwork();
    }
  };

  return (
    <div className="space-y-5">
      {/* Sous-navigation Annuaire vs Chat Collaborations */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#0D1017] border border-white/[0.08]">
          <button
            type="button"
            onClick={() => setSubView('DIRECTORY')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
              subView === 'DIRECTORY'
                ? 'bg-[#DE1B34] text-white'
                : 'text-[#A3A9BA] hover:text-white'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span>Annuaire Pros &amp; Recommandations ({pros.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('CHAT')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
              subView === 'CHAT' ? 'bg-[#DE1B34] text-white' : 'text-[#A3A9BA] hover:text-white'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Chat Interne &amp; Accords ({collabs.length})</span>
            {totalUnreadMessages > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-sky-500 text-[#07090F] text-[10px] font-black tabular-nums">
                {totalUnreadMessages}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => void loadNetwork()}
          disabled={loading}
          className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      </div>

      {/* Formulaire modal intégré de proposition Pro <-> Pro */}
      {draftTarget && (
        <form
          onSubmit={handleSubmitProposal}
          className="p-5 rounded-2xl bg-[#0D1017] border border-amber-400/35 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-amber-300">
                Nouvelle proposition de collaboration → {draftTarget.name}
              </h3>
              <p className="text-[11px] text-[#A3A9BA]">
                Ouvre un fil de discussion interne dédié pour négocier tarifs, délais et conditions.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setDraftTarget(null);
                onClearPreselected?.();
              }}
              className="text-xs text-[#A3A9BA] hover:text-white cursor-pointer"
            >
              Annuler
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-[11px]">
              <span className="text-[#A3A9BA] font-semibold">Prestation demandée / proposée</span>
              <input
                type="text"
                required
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-white text-xs outline-none focus:border-amber-400"
              />
            </label>
            <label className="space-y-1 text-[11px]">
              <span className="text-[#A3A9BA] font-semibold">Budget proposé (FCFA)</span>
              <input
                type="number"
                min={0}
                value={budgetFcfa}
                onChange={(e) => setBudgetFcfa(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-white text-xs outline-none focus:border-amber-400"
              />
            </label>
            <label className="space-y-1 text-[11px]">
              <span className="text-[#A3A9BA] font-semibold">Délai souhaité</span>
              <input
                type="text"
                value={deadlineLabel}
                onChange={(e) => setDeadlineLabel(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-white text-xs outline-none focus:border-amber-400"
              />
            </label>
          </div>

          {ownTracks.length > 0 && !draftTarget.trackTitle && (
            <label className="block space-y-1 text-[11px]">
              <span className="text-[#A3A9BA] font-semibold">Chanson DROP concernée (optionnel)</span>
              <select
                value={selectedTrackId}
                onChange={(e) => setSelectedTrackId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-white text-xs outline-none focus:border-amber-400"
              >
                <option value="">Aucune piste spécifique / Projet global</option>
                {ownTracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="block space-y-1 text-[11px]">
            <span className="text-[#A3A9BA] font-semibold">Conditions &amp; modalités</span>
            <input
              type="text"
              value={conditionsText}
              onChange={(e) => setConditionsText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-white text-xs outline-none focus:border-amber-400"
            />
          </label>

          <label className="block space-y-1 text-[11px]">
            <span className="text-[#A3A9BA] font-semibold">Message initial adapté au métier</span>
            <textarea
              rows={3}
              required
              value={initialMsg}
              onChange={(e) => setInitialMsg(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-white text-xs outline-none focus:border-amber-400"
            />
          </label>

          {draftTarget.quickReplies.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {draftTarget.quickReplies.map((qr) => (
                <button
                  key={qr}
                  type="button"
                  onClick={() =>
                    setInitialMsg((prev) => (prev.trim() ? `${prev.trim()}\n${qr}` : qr))
                  }
                  className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[10.5px] text-[#CBD5E1] cursor-pointer transition text-left"
                >
                  + {qr}
                </button>
              ))}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submittingProposal}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#DE1B34] hover:bg-[#FF4D64] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submittingProposal ? 'Envoi...' : 'Envoyer la proposition & ouvrir le chat'}</span>
            </button>
          </div>
        </form>
      )}

      {subView === 'DIRECTORY' ? (
        <div className="space-y-5">
          {/* Espace Recommandations Sponsorisées Pro */}
          {spotlight.length > 0 && (
            <section className="p-4 rounded-2xl bg-[#0D1017] border border-amber-400/25 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs sm:text-sm font-extrabold text-amber-300 flex items-center gap-2">
                  <Megaphone className="w-4 h-4 shrink-0" />
                  <span>Professionnels Recommandés — Disponibilités &amp; Tarifs Vérifiés</span>
                </h3>
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-200 border border-amber-400/30">
                  Campagnes Pro Actives
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {spotlight.map((ad) => (
                  <div
                    key={ad.id}
                    className="p-4 rounded-xl bg-[#07090E] border border-amber-400/20 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-bold text-amber-300">
                          {ad.professionLabel || ad.proPortal?.professionLabel}
                        </span>
                        <span className="text-[10.5px] font-mono text-emerald-300">
                          {ad.availabilityNote}
                        </span>
                      </div>
                      <h4 className="text-sm font-black text-white">{ad.headline}</h4>
                      <p className="text-xs text-[#A3A9BA]">{ad.pitchDescription}</p>
                      {ad.conditionsSummary && (
                        <p className="text-[11px] text-[#8C93A6]">
                          Conditions : {ad.conditionsSummary}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                      <div>
                        <span className="text-[10px] text-[#9AA2B5] block">Tarif indicatif</span>
                        <strong className="text-sm font-black text-white tabular-nums">
                          {ad.featuredRateFcfa.toLocaleString('fr-FR')} FCFA
                        </strong>
                      </div>
                      {ad.proPortal && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingProfilePortalId(ad.proPortal!.id)}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Profil &amp; Démos</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openContactForm(ad.proPortal!, ad.id)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#080A0F] text-xs font-extrabold cursor-pointer transition"
                          >
                            Contacter {ad.proPortal.entityName}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Filtres Annuaire */}
          <div className="flex flex-wrap items-center gap-2.5 p-3 rounded-2xl bg-[#0D1017] border border-white/[0.08]">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#9AA2B5] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher un réalisateur, ingé son, studio, beatmaker, coloriste, ville..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-xs text-white outline-none focus:border-[#DE1B34]"
              />
            </div>
            <select
              value={professionFilter}
              onChange={(e) => setProfessionFilter(e.target.value)}
              aria-label="Filtrer par métier professionnel"
              className="px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-xs text-white outline-none"
            >
              <option value="ALL">Tous les métiers</option>
              <option value="DIRECTOR">Réalisateurs Clip</option>
              <option value="SOUND_ENGINEER">Ingénieurs Son</option>
              <option value="RECORDING_STUDIO">Studios d’Enregistrement</option>
              <option value="BEATMAKER">Beatmakers / Producteurs</option>
              <option value="COLORIST">Coloristes / Étalonneurs</option>
              <option value="CAMERAMAN">Cadreurs / DOP</option>
              <option value="PHOTOGRAPHER">Photographes</option>
              <option value="PROMOTER">Promoteurs / Booking</option>
              <option value="CHOREOGRAPHER">Chorégraphes</option>
              <option value="ARTIST">Artistes</option>
              <option value="LABEL">Labels</option>
            </select>
            <select
              value={availabilityFilter}
              onChange={(e) => setAvailabilityFilter(e.target.value)}
              aria-label="Filtrer par disponibilité"
              className="px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-xs text-white outline-none"
            >
              <option value="ALL">Toutes disponibilités</option>
              <option value="AVAILABLE">Disponibles maintenant</option>
              <option value="LIMITED">Créneaux limités</option>
              <option value="BOOKED">Complets</option>
            </select>
          </div>

          {/* Cartes Professionnels */}
          {filteredPros.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#0D1017] border border-white/[0.08] text-center text-xs text-[#9AA2B5]">
              Aucun professionnel trouvé pour ces filtres. Les nouveaux portails créés sur DROP apparaissent automatiquement ici.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredPros.map((pro) => {
                const avail = AVAILABILITY_BADGE[pro.availabilityStatus];
                return (
                  <div
                    key={pro.id}
                    className="p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08] flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h4 className="text-sm font-black text-white truncate">{pro.entityName}</h4>
                            {pro.hasBlueBadge && (
                              <DropVerifiedBlueBadge className="w-3.5 h-3.5" label="Artiste Certifié DROP" />
                            )}
                            {pro.hasProDBadge && (
                              <DropProDBadge size={15} label="Abonné DROP Pro" />
                            )}
                          </div>
                          <span className="text-[11px] font-semibold text-amber-300 block">
                            {pro.professionLabel}
                          </span>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${avail.cls}`}>
                          {avail.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#9AA2B5]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {pro.city}
                        </span>
                        {(pro.reviewSummary?.reviewsCount ?? 0) > 0 && (
                          <span className="inline-flex items-center gap-1 text-amber-300 font-bold tabular-nums">
                            <Star className="w-3 h-3 fill-amber-300" aria-hidden="true" />
                            {pro.reviewSummary!.averageRating.toFixed(1)} ({pro.reviewSummary!.reviewsCount})
                          </span>
                        )}
                        {(pro.minRateFcfa > 0 || pro.maxRateFcfa > 0) ? (
                          <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                            <Coins className="w-3 h-3" />
                            {pro.minRateFcfa.toLocaleString('fr-FR')}
                            {pro.maxRateFcfa > pro.minRateFcfa
                              ? ` – ${pro.maxRateFcfa.toLocaleString('fr-FR')}`
                              : ''}{' '}
                            FCFA
                          </span>
                        ) : pro.hasOnQuotePricing ? (
                          <span className="inline-flex items-center gap-1 text-sky-300 font-semibold">
                            <Coins className="w-3 h-3" />
                            Sur devis
                          </span>
                        ) : null}
                        {pro.hasCompleteLegal && (
                          <span className="inline-flex items-center gap-1 text-[#CBD5E1] text-[10px] px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/10">
                            <Scale className="w-2.5 h-2.5 text-sky-300" aria-hidden="true" />
                            CGU
                          </span>
                        )}
                      </div>

                      {(pro.professionSpecialty || pro.bio) && (
                        <p className="text-xs text-[#CBD5E1] line-clamp-2">
                          {pro.professionSpecialty || pro.bio}
                        </p>
                      )}

                      {pro.termsAndConditions && (
                        <p className="text-[10.5px] text-[#8C93A6] line-clamp-2">
                          Conditions : {pro.termsAndConditions}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setViewingProfilePortalId(pro.id)}
                        className="min-h-[40px] px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-bold text-[#F5F2EB] inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                      >
                        <Eye className="w-3.5 h-3.5 text-amber-300" />
                        <span>Profil &amp; Démos</span>
                      </button>
                      <button
                        type="button"
                        disabled={openingDirectChatId === pro.id}
                        onClick={() => openContactForm(pro, pro.activeCampaign?.id ?? null)}
                        className="min-h-[40px] px-3 py-2 rounded-xl bg-[#DE1B34]/90 hover:bg-[#DE1B34] border border-[#DE1B34]/40 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer transition disabled:opacity-55"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{openingDirectChatId === pro.id ? 'Ouverture...' : 'Contacter'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Messagerie Interne Pro <-> Pro & Validation d'Accords */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 rounded-2xl bg-[#0D1017] border border-white/[0.08] overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.08] text-xs font-extrabold text-white">
              Fils de Collaboration ({collabs.length})
            </div>
            {collabs.length === 0 ? (
              <div className="p-5 text-xs text-[#9AA2B5]">
                Aucune collaboration en cours. Contactez un professionnel depuis l’annuaire pour démarrer une discussion.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06] max-h-[500px] overflow-y-auto">
                {collabs.map((c) => {
                  const st = COLLAB_STATUS_META[c.status];
                  const active = activeCollab?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCollabId(c.id)}
                      className={`w-full text-left p-3.5 space-y-1 cursor-pointer transition ${
                        active ? 'bg-white/[0.08]' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <strong className="text-xs text-white truncate">{c.counterpartName}</strong>
                          {(c.unreadIncomingCount ?? 0) > 0 && (
                            <span
                              aria-label={`${c.unreadIncomingCount} message(s) non lu(s)`}
                              className="px-1.5 py-0.5 rounded-full bg-[#DE1B34] text-white text-[9.5px] font-black tabular-nums shrink-0"
                            >
                              {c.unreadIncomingCount}
                            </span>
                          )}
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold border shrink-0 ${st.cls}`}>
                          {st.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-amber-300 truncate">{c.serviceType}</p>
                      <div className="flex items-center justify-between text-[10.5px] text-[#9AA2B5]">
                        <span>{c.trackTitle ? `Titre : ${c.trackTitle}` : c.counterpartProfessionLabel}</span>
                        <span className="font-mono text-white">
                          {c.proposedBudgetFcfa.toLocaleString('fr-FR')} F
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-8 rounded-2xl bg-[#0D1017] border border-white/[0.08] flex flex-col min-h-[420px]">
            {!activeCollab ? (
              <div className="flex-1 flex items-center justify-center p-6 text-xs text-[#9AA2B5]">
                Sélectionnez une collaboration pour afficher le chat interne.
              </div>
            ) : (
              <>
                <div className="p-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-black text-white">
                      {activeCollab.counterpartName} · {activeCollab.serviceType}
                    </h4>
                    <p className="text-[11px] text-[#A3A9BA]">
                      Budget :{' '}
                      <strong className="text-emerald-300">
                        {activeCollab.proposedBudgetFcfa.toLocaleString('fr-FR')} FCFA
                      </strong>{' '}
                      · Délai : {activeCollab.deadlineLabel}
                      {activeCollab.trackTitle ? ` · Titre : « ${activeCollab.trackTitle} »` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const otherId =
                          activeCollab.initiatorPortalId === currentPortalId
                            ? activeCollab.targetPortalId
                            : activeCollab.initiatorPortalId;
                        setViewingProfilePortalId(otherId);
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[#E2E8F0] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Profil</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const otherId =
                          activeCollab.initiatorPortalId === currentPortalId
                            ? activeCollab.targetPortalId
                            : activeCollab.initiatorPortalId;
                        setChatReportTarget({
                          portalId: otherId,
                          name: activeCollab.counterpartName,
                          collabId: activeCollab.id,
                        });
                      }}
                      aria-label={`Signaler un abus dans la discussion avec ${activeCollab.counterpartName}`}
                      className="px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-rose-500/15 border border-white/10 text-[#94A3B8] hover:text-rose-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Signaler</span>
                    </button>
                    {activeCollab.status !== 'ACCEPTED' && activeCollab.status !== 'COMPLETED' && (
                      <button
                        type="button"
                        onClick={() => void handleDecision('ACCEPTED')}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Valider l’accord</span>
                      </button>
                    )}
                    {activeCollab.status === 'ACCEPTED' && (
                      <button
                        type="button"
                        onClick={() => void handleDecision('COMPLETED')}
                        className="px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-bold cursor-pointer"
                      >
                        Marquer livré
                      </button>
                    )}
                    {activeCollab.status !== 'DECLINED' && activeCollab.status !== 'COMPLETED' && (
                      <button
                        type="button"
                        onClick={() => void handleDecision('DECLINED')}
                        className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Décliner</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex-1 p-4 space-y-2.5 max-h-[340px] overflow-y-auto">
                  {activeCollab.messages.map((m) => {
                    const isMine = m.senderPortalId === currentPortalId;
                    const exactTimeLabel = new Date(m.createdAtIso).toLocaleString('fr-FR', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                    const exactTimeWithSeconds = new Date(m.createdAtIso).toLocaleString('fr-FR');
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[85%] p-3 rounded-2xl text-xs space-y-1.5 ${
                            m.isLockedForFreeRecipient
                              ? 'bg-[#101420] border border-amber-400/35 text-[#E2E8F0]'
                              : isMine
                                ? 'bg-[#DE1B34]/20 border border-[#DE1B34]/40 text-white'
                                : 'bg-[#07090E] border border-white/10 text-[#E2E8F0]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 text-[10px] text-[#9AA2B5]">
                            <strong className="text-white inline-flex items-center gap-1">
                              <span>
                                {m.senderName} ({m.senderRoleLabel})
                              </span>
                              {m.senderHasProDBadge && <DropProDBadge size={12} />}
                            </strong>
                            <time
                              dateTime={m.createdAtIso}
                              title={`Horodatage certifié : ${exactTimeWithSeconds}`}
                              className="inline-flex items-center gap-1 tabular-nums shrink-0"
                            >
                              <Clock className="w-2.5 h-2.5" />
                              {exactTimeLabel}
                            </time>
                          </div>

                          {m.isLockedForFreeRecipient ? (
                            <div className="space-y-2 pt-1">
                              {/* Design flouté impossible à déchiffrer (contenu réel jamais transmis par le serveur) */}
                              <div
                                aria-hidden="true"
                                className="space-y-1.5 select-none pointer-events-none blur-[6px] opacity-60"
                              >
                                <div className="h-2.5 w-56 rounded bg-white/40" />
                                <div className="h-2.5 w-44 rounded bg-white/30" />
                                <div className="h-2.5 w-36 rounded bg-amber-300/40" />
                              </div>
                              <div className="p-2.5 rounded-xl bg-amber-400/10 border border-amber-400/30 flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-amber-200 inline-flex items-center gap-1.5">
                                  <Lock className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    Message d’un abonné DROP Pro — passez Pro pour déverrouiller et répondre
                                  </span>
                                </span>
                                {onOpenProPlan && (
                                  <button
                                    type="button"
                                    onClick={onOpenProPlan}
                                    className="px-3 py-1 rounded-lg bg-[#DE1B34] hover:bg-[#c5172e] text-white text-[11px] font-extrabold cursor-pointer"
                                  >
                                    Activer DROP Pro
                                  </button>
                                )}
                              </div>
                            </div>
                          ) : (
                            <>
                              {m.actionType && m.actionType !== 'MESSAGE' && (
                                <span className="inline-block px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-sky-300 text-[9.5px] font-extrabold uppercase tracking-wide">
                                  {m.actionType === 'COUNTER_OFFER'
                                    ? 'Contre-offre'
                                    : m.actionType === 'REQUEST_MORE'
                                      ? 'Demande de revalorisation'
                                      : m.actionType === 'DEPOSIT_TERMS'
                                        ? 'Condition d’acompte'
                                        : m.actionType === 'DEADLINE_PROPOSAL'
                                          ? 'Proposition de délai'
                                          : m.actionType === 'ACCEPTED'
                                            ? 'Offre acceptée'
                                            : 'Offre déclinée'}
                                </span>
                              )}
                              <p className="whitespace-pre-wrap">{m.body}</p>
                              {!isMine && activeCollab && (
                                <div className="flex items-center justify-end pt-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setChatReportTarget({
                                        portalId: m.senderPortalId,
                                        name: m.senderName,
                                        collabId: m.id,
                                        targetLabel: `Message de ${m.senderName} : « ${(m.body || '').slice(0, 70)} »`,
                                      })
                                    }
                                    aria-label={`Signaler ce message de ${m.senderName}`}
                                    className="inline-flex items-center gap-1 text-[10px] text-[#8A93A8] hover:text-rose-300 transition cursor-pointer"
                                  >
                                    <Flag className="w-3 h-3" aria-hidden="true" />
                                    <span>Signaler ce message</span>
                                  </button>
                                </div>
                              )}
                              {m.offerAmountFcfa !== null && (
                                <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-200 text-[10.5px] font-bold">
                                  Offre budgétaire : {m.offerAmountFcfa.toLocaleString('fr-FR')} FCFA
                                </span>
                              )}
                              {isMine && (
                                <div className="flex items-center justify-end gap-1 pt-0.5">
                                  {m.deliveryStatus === 'READ' || m.readAtIso ? (
                                    <span
                                      title={
                                        m.readAtIso
                                          ? `Lu le ${new Date(m.readAtIso).toLocaleString('fr-FR')}`
                                          : 'Lu par le destinataire'
                                      }
                                      className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-400"
                                    >
                                      <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Lu</span>
                                    </span>
                                  ) : m.deliveryStatus === 'DELIVERED' || m.deliveredAtIso ? (
                                    <span
                                      title={
                                        m.deliveredAtIso
                                          ? `Reçu sur son espace le ${new Date(m.deliveredAtIso).toLocaleString('fr-FR')}`
                                          : 'Reçu sur son espace DROP'
                                      }
                                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#CBD5E1]"
                                    >
                                      <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Reçu</span>
                                    </span>
                                  ) : (
                                    <span
                                      title={`Envoyé le ${exactTimeWithSeconds}`}
                                      className="inline-flex items-center gap-1 text-[10px] font-medium text-[#8A93A8]"
                                    >
                                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Envoyé</span>
                                    </span>
                                  )}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Barre de négociation rapide en quelques clics (zéro blabla) */}
                {!activeCollab.hasLockedProMessages &&
                  activeCollab.status !== 'COMPLETED' &&
                  activeCollab.status !== 'DECLINED' && (
                    <div className="px-3 pt-2.5 pb-1 border-t border-white/[0.06] flex flex-wrap items-center gap-1.5 bg-[#0A0D14]">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A93A8] mr-1">
                        Négo rapide :
                      </span>
                      <button
                        type="button"
                        disabled={sendingReply}
                        onClick={() => {
                          const base = Math.max(50_000, activeCollab.proposedBudgetFcfa || 200_000);
                          const bumped = Math.round((base * 1.15) / 5000) * 5000;
                          void handleQuickNegotiationAction({
                            actionType: 'REQUEST_MORE',
                            offerAmountFcfa: bumped,
                            body: `Je propose une revalorisation du budget à ${bumped.toLocaleString('fr-FR')} FCFA (+15 %) pour couvrir l’ensemble des livrables.`,
                          });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-amber-200 text-[11px] font-bold cursor-pointer transition"
                      >
                        Demander +15 %
                      </button>
                      <button
                        type="button"
                        disabled={sendingReply}
                        onClick={() =>
                          void handleQuickNegotiationAction({
                            actionType: 'DEPOSIT_TERMS',
                            body: 'Conditions proposées : 50 % d’acompte à la validation du projet, 50 % à la livraison finale.',
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[#E2E8F0] text-[11px] font-semibold cursor-pointer transition"
                      >
                        Acompte 50 / 50
                      </button>
                      <button
                        type="button"
                        disabled={sendingReply}
                        onClick={() =>
                          void handleQuickNegotiationAction({
                            actionType: 'DEADLINE_PROPOSAL',
                            body: 'Proposition de calendrier : livraison complète garantie sous 14 jours ouvrés.',
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[#E2E8F0] text-[11px] font-semibold cursor-pointer transition"
                      >
                        Délai 14j
                      </button>
                      <button
                        type="button"
                        disabled={sendingReply}
                        onClick={() =>
                          void handleQuickNegotiationAction({
                            actionType: 'ACCEPTED',
                            offerAmountFcfa: activeCollab.proposedBudgetFcfa || null,
                            body: `Offre acceptée (${activeCollab.proposedBudgetFcfa.toLocaleString('fr-FR')} FCFA). On peut démarrer le projet !`,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold cursor-pointer transition"
                      >
                        Accepter
                      </button>
                      <button
                        type="button"
                        disabled={sendingReply}
                        onClick={() =>
                          void handleQuickNegotiationAction({
                            actionType: 'DECLINED',
                            body: 'Merci pour votre proposition, je ne pourrai malheureusement pas donner suite sur ces conditions.',
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-300 text-[11px] font-bold cursor-pointer transition"
                      >
                        Refuser
                      </button>
                    </div>
                  )}

                {/* Suggestions contextuelles 1-clic dès l'ouverture directe du chat */}
                {!activeCollab.hasLockedProMessages &&
                  quickChatPrompts.length > 0 &&
                  activeCollab.messages.length === 0 && (
                    <div className="px-3 pt-2 pb-1 border-t border-white/[0.06] flex flex-wrap items-center gap-1.5 bg-[#0A0D14]">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300 mr-1">
                        Démarrage rapide :
                      </span>
                      {quickChatPrompts.map((promptText) => (
                        <button
                          key={promptText}
                          type="button"
                          onClick={() => {
                            setReplyBody(promptText);
                            replyInputRef.current?.focus();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-[10.5px] text-[#E2E8F0] max-w-xs truncate cursor-pointer transition"
                        >
                          {promptText}
                        </button>
                      ))}
                    </div>
                  )}

                <form
                  onSubmit={handleSendReply}
                  className="p-3 border-t border-white/[0.08] flex flex-col sm:flex-row gap-2"
                >
                  <input
                    ref={replyInputRef}
                    type="text"
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    disabled={Boolean(activeCollab.hasLockedProMessages)}
                    placeholder={
                      activeCollab.hasLockedProMessages
                        ? 'Activez DROP Pro pour lire et répondre à ce message Pro...'
                        : 'Écrivez directement votre message, demande de devis ou proposition...'
                    }
                    className="flex-1 px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-xs text-white outline-none focus:border-amber-400 disabled:opacity-50"
                  />
                  <input
                    type="number"
                    min={0}
                    value={replyOffer}
                    onChange={(e) => setReplyOffer(e.target.value)}
                    disabled={Boolean(activeCollab.hasLockedProMessages)}
                    placeholder="Contre-offre FCFA (opt.)"
                    className="sm:w-44 px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-xs text-white outline-none focus:border-amber-400 disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={sendingReply || !replyBody.trim() || Boolean(activeCollab.hasLockedProMessages)}
                    className="min-h-[38px] px-4 py-2 rounded-xl bg-[#DE1B34] hover:bg-[#FF4D64] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Envoyer</span>
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
      <ProPublicProfileModal
        isOpen={Boolean(viewingProfilePortalId)}
        portalId={viewingProfilePortalId}
        currentViewerPortalId={currentPortalId}
        token={token}
        onClose={() => setViewingProfilePortalId(null)}
        onContactPro={handleContactFromProfileModal}
        onNotice={onNotice}
      />

      {chatReportTarget && (
        <ProAbuseReportModal
          isOpen
          onClose={() => setChatReportTarget(null)}
          token={token}
          reportedPortalId={chatReportTarget.portalId}
          reportedName={chatReportTarget.name}
          targetKind="COLLABORATION_CHAT"
          targetRefId={chatReportTarget.collabId}
          targetLabel={chatReportTarget.targetLabel || `Discussion avec ${chatReportTarget.name}`}
          onSubmitted={(msg) => onNotice?.(msg)}
        />
      )}
    </div>
  );
};
