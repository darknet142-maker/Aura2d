import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Film,
  Megaphone,
  MessageSquare,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { CoverArtwork } from '../../components/CoverArtwork';
import { PresenceIndicatorLed } from '../../shared/ui/PresenceIndicatorLed';
import { PartnerProNetworkHub } from './PartnerProNetworkHub';
import { ProDemoCatalogManager } from './ProDemoCatalogManager';
import { ProPricingTermsAndLegalManager } from './ProPricingTermsAndLegalManager';
import { formatCompactCount } from './PartnerRealtimeAnalyticsPanel';
import { ProPlanUpgradePanel } from './ProPlanUpgradePanel';
import type { ProPlanTier } from '../../shared/constants/proPlans.config';
import type {
  ProCommercialTermsConfig,
  ProLegalProfile,
  ProPricingPackageItem,
} from '../../shared/constants/proCommercialAndLegal.config';

interface RadarTrackItem {
  trackId: string;
  title: string;
  artist: string;
  labelName: string;
  category: string;
  cover: string;
  hasMusicVideo: boolean;
  videoStatus: 'NO_VIDEO' | 'IN_PRODUCTION' | 'RELEASED';
  openForVideoPitch: boolean;
  currentListeners: number;
  playsAllTime: number;
  playsWeek: number;
  ownerPortalId: string | null;
  ownerPortalName: string;
}

interface RadarArtistItem {
  artistName: string;
  labelName: string;
  tracksCount: number;
  tracksWithoutVideoCount: number;
  totalPlays: number;
  currentListeners: number;
  ownerPortalId: string | null;
}

interface ProAdCampaignItem {
  id: string;
  headline: string;
  pitchDescription: string;
  audienceScope?: 'PRO_ONLY' | 'LISTENERS_ONLY' | 'PRO_AND_LISTENERS';
  featuredRateFcfa: number;
  availabilityNote: string;
  conditionsSummary: string;
  budgetFcfa: number;
  status: 'ACTIVE' | 'PAUSED' | 'ENDED';
  impressionsCount: number;
  clicksCount: number;
  inquiriesCount: number;
  createdAtIso: string;
}

export interface CreativeProStudioWorkspaceProps {
  token: string;
  portal: {
    id: string;
    entityName: string;
    entityType: string;
    professionSpecialty?: string;
    city?: string;
    availabilityStatus?: 'AVAILABLE' | 'LIMITED' | 'BOOKED';
    minRateFcfa?: number;
    maxRateFcfa?: number;
    pricingPackages?: ProPricingPackageItem[];
    commercialTerms?: ProCommercialTermsConfig;
    legalProfile?: ProLegalProfile;
    termsAndConditions?: string;
    bio?: string | null;
  };
  professionLabel: string;
  isProActive: boolean;
  currentProTier: ProPlanTier;
  proExpiresAtIso?: string | null;
  liveRefreshNonce?: number;
  collabUnreadBadge?: number;
  initialCollabId?: string | null;
  onClearInitialCollab?: () => void;
  onOpenProPlan?: () => void;
  onRefreshDashboard: () => Promise<void>;
  onNotice: (msg: string) => void;
}

export const CreativeProStudioWorkspace: React.FC<CreativeProStudioWorkspaceProps> = ({
  token,
  portal,
  professionLabel,
  isProActive,
  currentProTier,
  proExpiresAtIso,
  liveRefreshNonce = 0,
  collabUnreadBadge = 0,
  initialCollabId = null,
  onClearInitialCollab,
  onOpenProPlan,
  onRefreshDashboard,
  onNotice,
}) => {
  const [tab, setTab] = useState<'RADAR' | 'NETWORK_CHAT' | 'CAMPAIGNS' | 'PROFILE'>(
    initialCollabId ? 'NETWORK_CHAT' : 'RADAR'
  );

  useEffect(() => {
    if (initialCollabId) {
      setTab('NETWORK_CHAT');
    }
  }, [initialCollabId]);
  const [radarTracks, setRadarTracks] = useState<RadarTrackItem[]>([]);
  const [radarArtists, setRadarArtists] = useState<RadarArtistItem[]>([]);
  const [hiddenRadarCount, setHiddenRadarCount] = useState(0);
  const [adCampaigns, setAdCampaigns] = useState<ProAdCampaignItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [onlyNoVideo, setOnlyNoVideo] = useState(true);
  const [search, setSearch] = useState('');

  // Cible présélectionnée pour proposer ses services
  const [preselectedTarget, setPreselectedTarget] = useState<{
    targetPortalId: string;
    targetName: string;
    trackId?: string | null;
    trackTitle?: string | null;
    defaultServiceType?: string;
  } | null>(null);

  // Création d'une campagne publicitaire interne Pro
  const [adHeadline, setAdHeadline] = useState('');
  const [adPitch, setAdPitch] = useState('');
  const [adRate, setAdRate] = useState(String(portal.minRateFcfa || 300000));
  const [adAvail, setAdAvail] = useState('Disponible dès cette semaine — 2 créneaux ouverts');
  const [adConds, setAdConds] = useState('Acompte 40 %, livraison 10 jours ouvrés, révisions incluses.');
  const [adBudget, setAdBudget] = useState('50000');
  const [adAudienceScope, setAdAudienceScope] = useState<
    'PRO_ONLY' | 'LISTENERS_ONLY' | 'PRO_AND_LISTENERS'
  >('PRO_AND_LISTENERS');
  const [creatingAd, setCreatingAd] = useState(false);

  // Profil pro, tarifs & disponibilités
  const [specialty, setSpecialty] = useState(portal.professionSpecialty || '');
  const [city, setCity] = useState(portal.city || 'Libreville, Gabon');
  const [availabilityStatus, setAvailabilityStatus] = useState<'AVAILABLE' | 'LIMITED' | 'BOOKED'>(
    portal.availabilityStatus || 'AVAILABLE'
  );
  const [minRate, setMinRate] = useState(String(portal.minRateFcfa || 0));
  const [maxRate, setMaxRate] = useState(String(portal.maxRateFcfa || 0));
  const [terms, setTerms] = useState(portal.termsAndConditions || '');
  const [bio, setBio] = useState(portal.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [radarRes, adsRes] = await Promise.all([
        fetch('/api/partner/network/catalog-radar', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/partner/network/ad-campaigns', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      if (radarRes.ok) {
        const d = (await radarRes.json()) as {
          radar?: {
            tracks?: RadarTrackItem[];
            artists?: RadarArtistItem[];
            hiddenTracksCount?: number;
          };
        };
        setRadarTracks(d.radar?.tracks || []);
        setRadarArtists(d.radar?.artists || []);
        setHiddenRadarCount(d.radar?.hiddenTracksCount || 0);
      }
      if (adsRes.ok) {
        const a = (await adsRes.json()) as { campaigns?: ProAdCampaignItem[] };
        setAdCampaigns(a.campaigns || []);
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredTracks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return radarTracks.filter((t) => {
      if (onlyNoVideo && t.videoStatus !== 'NO_VIDEO') return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.labelName.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  }, [radarTracks, onlyNoVideo, search]);

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adHeadline.trim() || !adPitch.trim()) return;
    setCreatingAd(true);
    try {
      const res = await fetch('/api/partner/network/ad-campaigns', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          headline: adHeadline.trim(),
          pitchDescription: adPitch.trim(),
          targetEntityTypes: ['ARTIST', 'LABEL', 'RECORD_HOUSE'],
          audienceScope: adAudienceScope,
          featuredRateFcfa: Math.max(0, Number(adRate) || 0),
          availabilityNote: adAvail.trim(),
          conditionsSummary: adConds.trim(),
          budgetFcfa: Math.max(0, Number(adBudget) || 0),
        }),
      });
      if (res.ok) {
        setAdHeadline('');
        setAdPitch('');
        onNotice(
          adAudienceScope === 'PRO_ONLY'
            ? 'Campagne publicitaire activée uniquement côté Pros & Artistes.'
            : adAudienceScope === 'LISTENERS_ONLY'
              ? 'Campagne publicitaire activée uniquement côté Auditeurs DROP.'
              : 'Campagne publicitaire activée en double diffusion : Pros & Auditeurs DROP.'
        );
        await loadData();
      }
    } finally {
      setCreatingAd(false);
    }
  };

  const handleToggleCampaign = async (c: ProAdCampaignItem) => {
    const nextStatus = c.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    const res = await fetch(`/api/partner/network/ad-campaigns/${encodeURIComponent(c.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      onNotice(nextStatus === 'ACTIVE' ? 'Campagne réactivée.' : 'Campagne mise en pause.');
      await loadData();
    }
  };

  const handleSaveProProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch('/api/partner/me/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          professionSpecialty: specialty.trim(),
          city: city.trim(),
          availabilityStatus,
          minRateFcfa: Math.max(0, Number(minRate) || 0),
          maxRateFcfa: Math.max(0, Number(maxRate) || 0),
          termsAndConditions: terms.trim(),
          bio: bio.trim(),
        }),
      });
      if (res.ok) {
        onNotice('Profil professionnel, tarifs et disponibilités enregistrés.');
        await onRefreshDashboard();
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const noVideoTotal = radarTracks.filter((t) => t.videoStatus === 'NO_VIDEO').length;

  return (
    <div className="space-y-5">
      {/* Bandeau Métier Dédié */}
      <section className="p-5 rounded-3xl bg-white border border-[#F59E0B]/40 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full bg-[#FEF6E4] border border-[#F59E0B]/40 text-[#B45309] text-[10.5px] font-extrabold uppercase">
              Drop Business · {professionLabel}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#EEF0F8] border border-[#E2E5F1] text-[10.5px] text-[#2E2A68] inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488]" />
              Catalogue anonymisé · Zéro compte auditeur exposé
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-black text-[#08051B]">
            Opportunités Artistes, Propositions de Prestations &amp; Campagnes Pro
          </h2>
          <p className="text-xs text-[#3F445C]">
            Repérez les nouvelles sorties DROP sans clip officiel ({noVideoTotal} opportunités), proposez vos services directement aux artistes/labels et boostez votre visibilité.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-[#EEF0F8] hover:bg-[#E4E7F4] border border-[#E2E5F1] text-xs font-bold text-[#08051B] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualiser le radar</span>
        </button>
      </section>

      {/* Navigation Métier */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-white border border-[#E2E5F1] w-fit">
        {(
          [
            { id: 'RADAR', label: `Radar Artistes & Clips (${noVideoTotal} sans clip)`, badge: 0, icon: Film },
            { id: 'NETWORK_CHAT', label: 'Collaborations & Chat Interne', badge: collabUnreadBadge, icon: MessageSquare },
            { id: 'CAMPAIGNS', label: `Mes Campagnes Pub Pro (${adCampaigns.length})`, badge: 0, icon: Megaphone },
            { id: 'PROFILE', label: 'Tarifs, Clauses, Démos & CGU', badge: 0, icon: Settings },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                tab === item.id ? 'bg-[#5448EE] text-white' : 'text-[#5E6582] hover:text-[#08051B]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
              {item.badge > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-sky-500 text-[#07090F] text-[10px] font-black tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {tab === 'RADAR' && (
        <div className="space-y-4">
          {/* Synthèse Artistes DROP */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {radarArtists.slice(0, 4).map((a) => (
              <div
                key={a.artistName}
                className="p-3.5 rounded-2xl bg-white border border-[#E2E5F1] space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-xs text-[#08051B] truncate">{a.artistName}</strong>
                  <PresenceIndicatorLed isOnline={a.currentListeners > 0} size="sm" />
                </div>
                <span className="text-[10.5px] text-[#5E6582] block truncate">{a.labelName}</span>
                <p className="text-[11px] font-mono text-[#B45309]">
                  {a.tracksWithoutVideoCount} titre{a.tracksWithoutVideoCount > 1 ? 's' : ''} sans clip ·{' '}
                  {formatCompactCount(a.totalPlays)} écoutes
                </p>
              </div>
            ))}
          </div>

          {/* Barre de recherche + filtre Sans Clip */}
          <div className="flex flex-wrap items-center gap-2.5 p-3 rounded-2xl bg-white border border-[#E2E5F1]">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#5E6582] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher un artiste, une chanson publiée sur DROP, un style..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] text-xs text-[#08051B] outline-none focus:border-[#5448EE]"
              />
            </div>
            <button
              type="button"
              onClick={() => setOnlyNoVideo((v) => !v)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer transition ${
                onlyNoVideo
                  ? 'bg-[#FEF6E4] border-[#F59E0B]/45 text-[#B45309]'
                  : 'bg-[#EEF0F8] border-[#E2E5F1] text-[#5E6582]'
              }`}
            >
              {onlyNoVideo ? 'Filtre actif : Sans clip uniquement' : 'Afficher uniquement les titres sans clip'}
            </button>
          </div>

          {/* Liste des chansons DROP & Opportunités */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredTracks.map((tr) => (
              <div
                key={tr.trackId}
                className="p-4 rounded-2xl bg-white border border-[#E2E5F1] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <CoverArtwork
                    coverUrl={tr.cover}
                    title={tr.title}
                    artist={tr.artist}
                    className="w-12 h-12 rounded-xl shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <strong className="text-xs font-black text-[#08051B] truncate">{tr.title}</strong>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold border ${
                          tr.videoStatus === 'NO_VIDEO'
                            ? 'bg-[#FEF6E4] border-[#F59E0B]/40 text-[#B45309]'
                            : tr.videoStatus === 'IN_PRODUCTION'
                              ? 'bg-[#ECFAFE] border-[#35CCF0]/55 text-[#0369A1]'
                              : 'bg-[#E9FBF7] border-[#0D9488]/30 text-[#0F766E]'
                        }`}
                      >
                        {tr.videoStatus === 'NO_VIDEO'
                          ? 'Sans clip officiel'
                          : tr.videoStatus === 'IN_PRODUCTION'
                            ? 'Clip en cours'
                            : 'Clip déjà sorti'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#3F445C] truncate">
                      {tr.artist} · {tr.labelName} · {tr.category}
                    </p>
                    <p className="text-[10.5px] font-mono text-[#5E6582] mt-0.5">
                      {formatCompactCount(tr.currentListeners)} en direct ·{' '}
                      {formatCompactCount(tr.playsAllTime)} écoutes cumulées
                    </p>
                  </div>
                </div>

                {tr.ownerPortalId ? (
                  isProActive ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPreselectedTarget({
                          targetPortalId: tr.ownerPortalId!,
                          targetName: tr.ownerPortalName,
                          trackId: tr.trackId,
                          trackTitle: tr.title,
                          defaultServiceType:
                            tr.videoStatus === 'NO_VIDEO'
                              ? `Réalisation du clip officiel — ${tr.title}`
                              : `Prestation ${professionLabel} — ${tr.title}`,
                        });
                        setTab('NETWORK_CHAT');
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#5448EE] hover:bg-[#FF4D64] text-white text-xs font-bold shrink-0 cursor-pointer transition"
                    >
                      Proposer mes services
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setTab('CAMPAIGNS')}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#EEF0F8] hover:bg-[#E4E7F4] border border-[#D5DAEE] text-[#2E2A68] text-xs font-bold shrink-0 cursor-pointer transition"
                    >
                      Pro requis
                    </button>
                  )
                ) : (
                  <span className="text-[10px] text-[#7C8498] text-right shrink-0 max-w-[110px]">
                    Portail artiste non encore activé
                  </span>
                )}
              </div>
            ))}
          </div>
          {!isProActive && hiddenRadarCount > 0 && (
            <div className="p-4 rounded-2xl bg-white border border-[#E2E5F1] flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-[#5E6582]">
                Aperçu gratuit limité à 3 sorties ({hiddenRadarCount} autres chansons DROP disponibles avec Drop Business).
              </span>
              <button
                type="button"
                onClick={() => setTab('CAMPAIGNS')}
                className="px-3.5 py-1.5 rounded-xl bg-amber-400 text-[#07090F] font-extrabold cursor-pointer"
              >
                Découvrir Drop Business
              </button>
            </div>
          )}
        </div>
      )}

      {tab === 'NETWORK_CHAT' && (
        <PartnerProNetworkHub
          token={token}
          currentPortalId={portal.id}
          currentEntityType={portal.entityType}
          liveRefreshNonce={liveRefreshNonce}
          initialCollabId={initialCollabId}
          onClearInitialCollab={onClearInitialCollab}
          onOpenProPlan={onOpenProPlan}
          defaultSubView="CHAT"
          preselectedTarget={preselectedTarget}
          onClearPreselected={() => setPreselectedTarget(null)}
          onNotice={onNotice}
        />
      )}

      {tab === 'CAMPAIGNS' && (
        !isProActive ? (
          <ProPlanUpgradePanel
            token={token}
            entityType={portal.entityType}
            currentTier={currentProTier}
            isProActive={false}
            expiresAtIso={proExpiresAtIso}
            lockedFeatureLabel="La prospection directe et les Campagnes Publicitaires Pro recommandées"
            onUpgraded={async (msg) => {
              onNotice(msg);
              await onRefreshDashboard();
              await loadData();
            }}
          />
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form
            onSubmit={handleCreateCampaign}
            className="lg:col-span-5 p-5 rounded-2xl bg-white border border-[#E2E5F1] space-y-3"
          >
            <h3 className="text-sm font-black text-[#2E2A68] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#D97706]" />
              Injecter une Campagne Publicitaire Pro
            </h3>
            <p className="text-[11px] text-[#5E6582]">
              Choisissez la diffusion de votre publicité : uniquement côté Pros/Artistes, uniquement côté Auditeurs DROP, ou les deux simultanément.
            </p>
            <label className="block space-y-1 text-[11px]">
              <span className="text-[#2E2A68] font-bold">Audience de diffusion</span>
              <select
                aria-label="Audience de diffusion publicitaire"
                value={adAudienceScope}
                onChange={(e) =>
                  setAdAudienceScope(
                    e.target.value as 'PRO_ONLY' | 'LISTENERS_ONLY' | 'PRO_AND_LISTENERS'
                  )
                }
                className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#EEF0F8] border border-[#D5DAEE] text-xs text-[#08051B] outline-none focus:border-[#5448EE]"
              >
                <option value="PRO_AND_LISTENERS">
                  Pros, Artistes &amp; Auditeurs DROP (double diffusion)
                </option>
                <option value="PRO_ONLY">
                  Uniquement côté Pros &amp; Artistes (Réseau Pro)
                </option>
                <option value="LISTENERS_ONLY">
                  Uniquement côté Auditeurs (application DROP)
                </option>
              </select>
            </label>
            <input
              type="text"
              required
              value={adHeadline}
              onChange={(e) => setAdHeadline(e.target.value)}
              placeholder="Titre d’accroche (ex. Clip Cinéma 4K clé en main — Promo Mai)"
              className="w-full px-3 py-2 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] text-xs text-[#08051B] outline-none focus:border-[#5448EE]"
            />
            <textarea
              rows={3}
              required
              value={adPitch}
              onChange={(e) => setAdPitch(e.target.value)}
              placeholder="Décrivez votre prestation, style, matériel, livrables..."
              className="w-full px-3 py-2 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] text-xs text-[#08051B] outline-none focus:border-[#5448EE]"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1 text-[11px]">
                <span className="text-[#5E6582]">Tarif mis en avant (FCFA)</span>
                <input
                  type="number"
                  min={0}
                  value={adRate}
                  onChange={(e) => setAdRate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] text-xs text-[#08051B] outline-none"
                />
              </label>
              <label className="space-y-1 text-[11px]">
                <span className="text-[#5E6582]">Budget campagne (FCFA)</span>
                <input
                  type="number"
                  min={0}
                  value={adBudget}
                  onChange={(e) => setAdBudget(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] text-xs text-[#08051B] outline-none"
                />
              </label>
            </div>
            <input
              type="text"
              required
              value={adAvail}
              onChange={(e) => setAdAvail(e.target.value)}
              placeholder="Disponibilités (ex. 2 tournages dispo cette semaine)"
              className="w-full px-3 py-2 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] text-xs text-[#08051B] outline-none"
            />
            <input
              type="text"
              value={adConds}
              onChange={(e) => setAdConds(e.target.value)}
              placeholder="Conditions (acompte, délais, droits...)"
              className="w-full px-3 py-2 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] text-xs text-[#08051B] outline-none"
            />
            <button
              type="submit"
              disabled={creatingAd}
              className="min-h-[42px] w-full px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#080A0F] text-xs font-extrabold cursor-pointer transition disabled:opacity-50"
            >
              {creatingAd ? 'Publication...' : 'Activer ma campagne recommandée'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {adCampaigns.length === 0 ? (
              <div className="p-6 rounded-2xl bg-white border border-[#E2E5F1] text-xs text-[#5E6582]">
                Aucune campagne active. Lancez votre première campagne pour apparaître en tête des recommandations auprès des artistes &amp; labels.
              </div>
            ) : (
              adCampaigns.map((c) => (
                <div
                  key={c.id}
                  className="p-4 rounded-2xl bg-white border border-[#E2E5F1] space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <strong className="text-sm text-[#08051B]">{c.headline}</strong>
                        <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-[#ECFAFE] border border-[#35CCF0]/55 text-[#0369A1]">
                          {c.audienceScope === 'LISTENERS_ONLY'
                            ? 'Auditeurs DROP'
                            : c.audienceScope === 'PRO_AND_LISTENERS'
                              ? 'Pros + Auditeurs'
                              : 'Pros uniquement'}
                        </span>
                      </div>
                      <span className="text-[11px] text-[#B45309]">
                        {c.featuredRateFcfa.toLocaleString('fr-FR')} FCFA · {c.availabilityNote}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleCampaign(c)}
                      className="px-3 py-1.5 rounded-xl bg-[#EEF0F8] hover:bg-[#E4E7F4] text-xs font-bold text-[#08051B] inline-flex items-center gap-1 cursor-pointer"
                    >
                      {c.status === 'ACTIVE' ? (
                        <>
                          <Pause className="w-3 h-3" /> Pause
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3" /> Activer
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-[#3F445C]">{c.pitchDescription}</p>
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E2E5F1] text-center font-mono text-[11px]">
                    <div className="p-2 rounded-lg bg-[#EEF0F8]">
                      <strong className="text-[#08051B] block">{c.impressionsCount}</strong>
                      <span className="text-[#5E6582]">Vues</span>
                    </div>
                    <div className="p-2 rounded-lg bg-[#EEF0F8]">
                      <strong className="text-[#0369A1] block">{c.clicksCount}</strong>
                      <span className="text-[#5E6582]">Clics</span>
                    </div>
                    <div className="p-2 rounded-lg bg-[#EEF0F8]">
                      <strong className="text-[#0F766E] block">{c.inquiriesCount}</strong>
                      <span className="text-[#5E6582]">Demandes reçues</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
        )
      )}

      {tab === 'PROFILE' && (
        <div className="space-y-5">
          <ProDemoCatalogManager
            token={token}
            entityType={portal.entityType}
            isProActive={isProActive}
            onNotice={onNotice}
            onOpenProPlan={onOpenProPlan}
          />

          <ProPricingTermsAndLegalManager
            token={token}
            entityName={portal.entityName}
            professionLabel={professionLabel}
            city={portal.city}
            initialPackages={portal.pricingPackages || []}
            initialCommercialTerms={portal.commercialTerms}
            initialLegalProfile={portal.legalProfile}
            onSaved={onRefreshDashboard}
            onNotice={onNotice}
          />

          <form
            onSubmit={handleSaveProProfile}
            className="p-5 rounded-2xl bg-white border border-[#E2E5F1] max-w-2xl space-y-3.5"
          >
          <h3 className="text-sm font-black text-[#2E2A68] flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-[#D97706]" />
            Vitrine Professionnelle, Grille Tarifaire &amp; Conditions
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-[11px]">
              <span className="text-[#5E6582]">Spécialité précise</span>
              <input
                type="text"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder="ex. Clips Afro / Ntcham 4K, Étalonnage DaVinci"
                className="w-full px-3 py-2 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] text-xs text-[#08051B] outline-none"
              />
            </label>
            <label className="space-y-1 text-[11px]">
              <span className="text-[#5E6582]">Ville / Zone d’intervention</span>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] text-xs text-[#08051B] outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-[11px]">
              <span className="text-[#5E6582]">Disponibilité actuelle</span>
              <select
                value={availabilityStatus}
                onChange={(e) =>
                  setAvailabilityStatus(e.target.value as 'AVAILABLE' | 'LIMITED' | 'BOOKED')
                }
                className="w-full px-3 py-2 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] text-xs text-[#08051B] outline-none"
              >
                <option value="AVAILABLE">Disponible</option>
                <option value="LIMITED">Créneaux limités</option>
                <option value="BOOKED">Complet</option>
              </select>
            </label>
            <label className="space-y-1 text-[11px]">
              <span className="text-[#5E6582]">Tarif minimum (FCFA)</span>
              <input
                type="number"
                min={0}
                value={minRate}
                onChange={(e) => setMinRate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] text-xs text-[#08051B] outline-none"
              />
            </label>
            <label className="space-y-1 text-[11px]">
              <span className="text-[#5E6582]">Tarif maximum (FCFA)</span>
              <input
                type="number"
                min={0}
                value={maxRate}
                onChange={(e) => setMaxRate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] text-xs text-[#08051B] outline-none"
              />
            </label>
          </div>

          <label className="block space-y-1 text-[11px]">
            <span className="text-[#5E6582]">Présentation &amp; références</span>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] text-xs text-[#08051B] outline-none"
            />
          </label>

          <label className="block space-y-1 text-[11px]">
            <span className="text-[#5E6582]">Conditions de collaboration (acompte, délais, droits)</span>
            <textarea
              rows={3}
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] text-xs text-[#08051B] outline-none"
            />
          </label>

          <button
            type="submit"
            disabled={savingProfile}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#080A0F] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{savingProfile ? 'Enregistrement...' : 'Enregistrer ma vitrine Pro'}</span>
          </button>
          </form>
        </div>
      )}
    </div>
  );
};
