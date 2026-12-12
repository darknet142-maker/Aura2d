/**
 * Service Serveur Réseau Collaboratif Inter-Professionnels DROP :
 * - Annuaire de tous les métiers (Réalisateurs, Ingés son, Studios d'enregistrement,
 *   Beatmakers, Coloristes, Cadreurs, Photographes, Promoteurs, Chorégraphes)
 * - Radar Catalogue & Artistes DROP pour les professionnels créatifs (statut Clip officiel :
 *   SANS_CLIP / EN_PRODUCTION / CLIP_DISPONIBLE, stats 100 % anonymisées)
 * - Chat interne direct Pro <-> Pro + Propositions de collaboration & accords structurés
 * - Campagnes publicitaires internes Pro (disponibilités, tarifs, conditions, impressions/clics/demandes)
 *
 * CONFIDENTIALITÉ : zéro nom/email/compte d'auditeur exposé.
 */
import crypto from 'node:crypto';
import {
  getServerSupabase,
  getServerSupabaseAdmin,
} from '../../src/services/cloud/serverSupabaseBridge.js';
import type { AlbumNode } from '../../src/shared/types/domain.types.js';
import {
  findPartnerPortalById,
  isCreativeServiceProType,
  isPartnerProActive,
  listAllActivePortalsPublic,
  type PartnerEntityType,
  type PublicPartnerPortal,
} from './partnerPortal.service.js';
import { computeAggregatedRealtimeAnalytics } from './realtimeListeningAnalytics.service.js';
import { appendPortalDossierEvent } from './portalAuditDossier.service.js';
import { publishPartnerLiveEvent } from './partnerRealtimeBus.service.js';
import { getProReviewSummaryMap } from './proPortfolioAndSafety.service.js';

export type TrackVideoStatus = 'NO_VIDEO' | 'IN_PRODUCTION' | 'RELEASED';
export type ProCollaborationStatus =
  | 'PROPOSED'
  | 'NEGOTIATING'
  | 'ACCEPTED'
  | 'DECLINED'
  | 'COMPLETED';
export type ProAdCampaignStatus = 'ACTIVE' | 'PAUSED' | 'ENDED';
export type ProAdAudienceScope = 'PRO_ONLY' | 'LISTENERS_ONLY' | 'PRO_AND_LISTENERS';

export interface TrackProductionStatusRecord {
  trackId: string;
  hasMusicVideo: boolean;
  videoStatus: TrackVideoStatus;
  openForVideoPitch: boolean;
  openForMixOrMaster: boolean;
  productionNotes: string;
  updatedByPortalId: string | null;
  updatedAtIso: string;
}

export interface ProCollaborationRecord {
  id: string;
  initiatorPortalId: string;
  targetPortalId: string;
  trackId: string | null;
  trackTitle: string | null;
  serviceType: string;
  proposedBudgetFcfa: number;
  deadlineLabel: string;
  conditionsText: string;
  status: ProCollaborationStatus;
  createdAtIso: string;
  updatedAtIso: string;
}

export type ProNegotiationActionType =
  | 'MESSAGE'
  | 'COUNTER_OFFER'
  | 'REQUEST_MORE'
  | 'DEPOSIT_TERMS'
  | 'DEADLINE_PROPOSAL'
  | 'ACCEPTED'
  | 'DECLINED';

export type MessageDeliveryStatus = 'SENT' | 'DELIVERED' | 'READ';

export interface ProCollaborationMessageRecord {
  id: string;
  collaborationId: string;
  senderPortalId: string;
  senderName: string;
  senderRoleLabel: string;
  actionType?: ProNegotiationActionType;
  body: string;
  offerAmountFcfa: number | null;
  deliveredAtIso?: string | null;
  readAtIso?: string | null;
  createdAtIso: string;
}

export interface ProAdCampaignRecord {
  id: string;
  portalId: string;
  headline: string;
  pitchDescription: string;
  targetEntityTypes: PartnerEntityType[];
  audienceScope: ProAdAudienceScope;
  featuredRateFcfa: number;
  availabilityNote: string;
  conditionsSummary: string;
  budgetFcfa: number;
  status: ProAdCampaignStatus;
  impressionsCount: number;
  clicksCount: number;
  inquiriesCount: number;
  startsAtIso: string;
  endsAtIso: string | null;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ProProfessionDescriptor {
  type: PartnerEntityType;
  label: string;
  shortLabel: string;
  category: 'CREATOR' | 'VIDEO_VISUAL' | 'AUDIO_PRODUCTION' | 'BUSINESS_STAGE';
  defaultServiceLabel: string;
}

export const PRO_PROFESSION_LABELS: Record<PartnerEntityType, ProProfessionDescriptor> = {
  ARTIST: {
    type: 'ARTIST',
    label: 'Artiste Certifié',
    shortLabel: 'Artiste',
    category: 'CREATOR',
    defaultServiceLabel: 'Collaboration artistique / Featuring',
  },
  LABEL: {
    type: 'LABEL',
    label: 'Label Officiel',
    shortLabel: 'Label',
    category: 'CREATOR',
    defaultServiceLabel: 'Signature / Distribution & Production',
  },
  RECORD_HOUSE: {
    type: 'RECORD_HOUSE',
    label: 'Maison de Disque',
    shortLabel: 'Maison de Disque',
    category: 'CREATOR',
    defaultServiceLabel: 'Production phonographique',
  },
  DIRECTOR: {
    type: 'DIRECTOR',
    label: 'Réalisateur Clip',
    shortLabel: 'Réalisateur',
    category: 'VIDEO_VISUAL',
    defaultServiceLabel: 'Réalisation de clip officiel',
  },
  SOUND_ENGINEER: {
    type: 'SOUND_ENGINEER',
    label: 'Ingénieur Son (Mix & Master)',
    shortLabel: 'Ingé Son',
    category: 'AUDIO_PRODUCTION',
    defaultServiceLabel: 'Mixage & Mastering LUFS -14',
  },
  RECORDING_STUDIO: {
    type: 'RECORDING_STUDIO',
    label: 'Studio d’Enregistrement',
    shortLabel: 'Studio Rec',
    category: 'AUDIO_PRODUCTION',
    defaultServiceLabel: 'Session d’enregistrement studio',
  },
  BEATMAKER: {
    type: 'BEATMAKER',
    label: 'Beatmaker / Producteur',
    shortLabel: 'Beatmaker',
    category: 'AUDIO_PRODUCTION',
    defaultServiceLabel: 'Composition instrumentale sur-mesure',
  },
  COLORIST: {
    type: 'COLORIST',
    label: 'Coloriste / Étalonneur',
    shortLabel: 'Coloriste',
    category: 'VIDEO_VISUAL',
    defaultServiceLabel: 'Étalonnage cinéma & post-production',
  },
  CAMERAMAN: {
    type: 'CAMERAMAN',
    label: 'Cadreur / Chef Opérateur (DOP)',
    shortLabel: 'Cadreur / DOP',
    category: 'VIDEO_VISUAL',
    defaultServiceLabel: 'Cadrage cinéma 4K & direction photo',
  },
  PHOTOGRAPHER: {
    type: 'PHOTOGRAPHER',
    label: 'Photographe & Direction Cover',
    shortLabel: 'Photographe',
    category: 'VIDEO_VISUAL',
    defaultServiceLabel: 'Shooting pochette & direction artistique',
  },
  PROMOTER: {
    type: 'PROMOTER',
    label: 'Promoteur / Booking & RP',
    shortLabel: 'Promoteur',
    category: 'BUSINESS_STAGE',
    defaultServiceLabel: 'Campagne média, booking & concerts',
  },
  CHOREOGRAPHER: {
    type: 'CHOREOGRAPHER',
    label: 'Chorégraphe & Direction Scène',
    shortLabel: 'Chorégraphe',
    category: 'BUSINESS_STAGE',
    defaultServiceLabel: 'Chorégraphie clip & mise en scène live',
  },
};

const memoryTrackProdStatus = new Map<string, TrackProductionStatusRecord>();
const memoryCollaborations = new Map<string, ProCollaborationRecord>();
const memoryCollabMessages: ProCollaborationMessageRecord[] = [];
const memoryProAds = new Map<string, ProAdCampaignRecord>();

export function resetProCollaborationNetworkForTests(): void {
  memoryTrackProdStatus.clear();
  memoryCollaborations.clear();
  memoryCollabMessages.length = 0;
  memoryProAds.clear();
}

function getLiveSupabase() {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') return null;
  return getServerSupabaseAdmin() ?? getServerSupabase();
}

export async function getTrackProductionStatusMap(): Promise<
  Map<string, TrackProductionStatusRecord>
> {
  const result = new Map<string, TrackProductionStatusRecord>(memoryTrackProdStatus);
  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb.from('track_production_status').select('*');
      if (Array.isArray(data)) {
        for (const r of data) {
          const row = r as Record<string, unknown>;
          const tid = String(row.track_id);
          const rawStatus = String(row.video_status || 'NO_VIDEO');
          const videoStatus: TrackVideoStatus =
            rawStatus === 'IN_PRODUCTION' || rawStatus === 'RELEASED' ? rawStatus : 'NO_VIDEO';
          result.set(tid, {
            trackId: tid,
            hasMusicVideo: Boolean(row.has_music_video) || videoStatus === 'RELEASED',
            videoStatus,
            openForVideoPitch: row.open_for_video_pitch !== false,
            openForMixOrMaster: Boolean(row.open_for_mix_or_master),
            productionNotes: String(row.production_notes || ''),
            updatedByPortalId:
              typeof row.updated_by_portal_id === 'string' ? row.updated_by_portal_id : null,
            updatedAtIso: String(row.updated_at || new Date().toISOString()),
          });
        }
      }
    } catch {
      // Fallback mémoire
    }
  }
  return result;
}

export async function updateTrackProductionStatus(params: {
  trackId: string;
  videoStatus: TrackVideoStatus;
  openForVideoPitch?: boolean;
  openForMixOrMaster?: boolean;
  productionNotes?: string;
  portalId: string;
}): Promise<TrackProductionStatusRecord> {
  const nowIso = new Date().toISOString();
  const hasMusicVideo = params.videoStatus === 'RELEASED';
  const record: TrackProductionStatusRecord = {
    trackId: params.trackId.trim(),
    hasMusicVideo,
    videoStatus: params.videoStatus,
    openForVideoPitch:
      params.openForVideoPitch !== undefined ? params.openForVideoPitch : !hasMusicVideo,
    openForMixOrMaster: Boolean(params.openForMixOrMaster),
    productionNotes: (params.productionNotes || '').trim(),
    updatedByPortalId: params.portalId,
    updatedAtIso: nowIso,
  };
  memoryTrackProdStatus.set(record.trackId, record);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb.from('track_production_status').upsert(
        [
          {
            track_id: record.trackId,
            has_music_video: record.hasMusicVideo,
            video_status: record.videoStatus,
            open_for_video_pitch: record.openForVideoPitch,
            open_for_mix_or_master: record.openForMixOrMaster,
            production_notes: record.productionNotes,
            updated_by_portal_id: record.updatedByPortalId,
            updated_at: nowIso,
          },
        ],
        { onConflict: 'track_id' }
      );
    } catch {
      // Fallback mémoire
    }
  }
  return record;
}

export async function listProAdCampaigns(filters?: {
  portalId?: string;
  activeOnly?: boolean;
}): Promise<ProAdCampaignRecord[]> {
  const byId = new Map<string, ProAdCampaignRecord>();
  for (const ad of memoryProAds.values()) {
    byId.set(ad.id, ad);
  }
  const sb = getLiveSupabase();
  if (sb) {
    try {
      let q = sb.from('pro_ad_campaigns').select('*').order('created_at', { ascending: false });
      if (filters?.portalId) q = q.eq('portal_id', filters.portalId);
      if (filters?.activeOnly) q = q.eq('status', 'ACTIVE');
      const { data } = await q;
      if (Array.isArray(data)) {
        for (const r of data) {
          const row = r as Record<string, unknown>;
          const id = String(row.id);
          byId.set(id, {
            id,
            portalId: String(row.portal_id),
            headline: String(row.headline || ''),
            pitchDescription: String(row.pitch_description || ''),
            targetEntityTypes: Array.isArray(row.target_entity_types)
              ? (row.target_entity_types as PartnerEntityType[])
              : ['ARTIST', 'LABEL', 'RECORD_HOUSE'],
            audienceScope:
              row.audience_scope === 'LISTENERS_ONLY' || row.audience_scope === 'PRO_AND_LISTENERS'
                ? row.audience_scope
                : 'PRO_ONLY',
            featuredRateFcfa: Math.max(0, Number(row.featured_rate_fcfa || 0)),
            availabilityNote: String(row.availability_note || 'Disponible'),
            conditionsSummary: String(row.conditions_summary || ''),
            budgetFcfa: Math.max(0, Number(row.budget_fcfa || 0)),
            status:
              row.status === 'PAUSED' || row.status === 'ENDED'
                ? row.status
                : 'ACTIVE',
            impressionsCount: Math.max(0, Number(row.impressions_count || 0)),
            clicksCount: Math.max(0, Number(row.clicks_count || 0)),
            inquiriesCount: Math.max(0, Number(row.inquiries_count || 0)),
            startsAtIso: String(row.starts_at || new Date().toISOString()),
            endsAtIso: typeof row.ends_at === 'string' ? row.ends_at : null,
            createdAtIso: String(row.created_at || new Date().toISOString()),
            updatedAtIso: String(row.updated_at || new Date().toISOString()),
          });
        }
      }
    } catch {
      // Fallback mémoire
    }
  }

  return Array.from(byId.values())
    .filter((ad) => {
      if (filters?.portalId && ad.portalId !== filters.portalId) return false;
      if (filters?.activeOnly && ad.status !== 'ACTIVE') return false;
      return true;
    })
    .sort((a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso));
}

export async function createProAdCampaign(params: {
  portalId: string;
  headline: string;
  pitchDescription: string;
  targetEntityTypes?: PartnerEntityType[];
  audienceScope?: ProAdAudienceScope;
  featuredRateFcfa: number;
  availabilityNote: string;
  conditionsSummary: string;
  budgetFcfa: number;
  endsAtIso?: string | null;
}): Promise<ProAdCampaignRecord> {
  const nowIso = new Date().toISOString();
  const audienceScope: ProAdAudienceScope =
    params.audienceScope === 'LISTENERS_ONLY' || params.audienceScope === 'PRO_AND_LISTENERS'
      ? params.audienceScope
      : 'PRO_ONLY';
  const ad: ProAdCampaignRecord = {
    id: `pad-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    portalId: params.portalId,
    headline: params.headline.trim(),
    pitchDescription: params.pitchDescription.trim(),
    targetEntityTypes:
      params.targetEntityTypes && params.targetEntityTypes.length > 0
        ? params.targetEntityTypes
        : ['ARTIST', 'LABEL', 'RECORD_HOUSE'],
    audienceScope,
    featuredRateFcfa: Math.max(0, Math.floor(params.featuredRateFcfa)),
    availabilityNote: params.availabilityNote.trim() || 'Disponible immédiatement',
    conditionsSummary: params.conditionsSummary.trim(),
    budgetFcfa: Math.max(0, Math.floor(params.budgetFcfa)),
    status: 'ACTIVE',
    impressionsCount: 0,
    clicksCount: 0,
    inquiriesCount: 0,
    startsAtIso: nowIso,
    endsAtIso: params.endsAtIso || null,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
  memoryProAds.set(ad.id, ad);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb.from('pro_ad_campaigns').insert([
        {
          id: ad.id,
          portal_id: ad.portalId,
          headline: ad.headline,
          pitch_description: ad.pitchDescription,
          target_entity_types: ad.targetEntityTypes,
          audience_scope: ad.audienceScope,
          featured_rate_fcfa: ad.featuredRateFcfa,
          availability_note: ad.availabilityNote,
          conditions_summary: ad.conditionsSummary,
          budget_fcfa: ad.budgetFcfa,
          status: ad.status,
          starts_at: ad.startsAtIso,
          ends_at: ad.endsAtIso,
        },
      ]);
    } catch {
      // Fallback mémoire
    }
  }
  return ad;
}

export async function updateProAdCampaignStatus(params: {
  campaignId: string;
  portalId: string;
  status: ProAdCampaignStatus;
}): Promise<ProAdCampaignRecord | null> {
  const existing = (await listProAdCampaigns({ portalId: params.portalId })).find(
    (c) => c.id === params.campaignId
  );
  if (!existing) return null;
  const nowIso = new Date().toISOString();
  const updated: ProAdCampaignRecord = {
    ...existing,
    status: params.status,
    updatedAtIso: nowIso,
  };
  memoryProAds.set(updated.id, updated);
  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('pro_ad_campaigns')
        .update({ status: updated.status, updated_at: nowIso })
        .eq('id', updated.id)
        .eq('portal_id', params.portalId);
    } catch {
      // Fallback mémoire
    }
  }
  return updated;
}

export async function recordProAdCampaignMetric(
  campaignId: string,
  metric: 'IMPRESSION' | 'CLICK' | 'INQUIRY'
): Promise<void> {
  const all = await listProAdCampaigns();
  const target = all.find((c) => c.id === campaignId);
  if (!target) return;
  const updated: ProAdCampaignRecord = {
    ...target,
    impressionsCount: target.impressionsCount + (metric === 'IMPRESSION' ? 1 : 0),
    clicksCount: target.clicksCount + (metric === 'CLICK' ? 1 : 0),
    inquiriesCount: target.inquiriesCount + (metric === 'INQUIRY' ? 1 : 0),
    updatedAtIso: new Date().toISOString(),
  };
  memoryProAds.set(updated.id, updated);
  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('pro_ad_campaigns')
        .update({
          impressions_count: updated.impressionsCount,
          clicks_count: updated.clicksCount,
          inquiries_count: updated.inquiriesCount,
          updated_at: updated.updatedAtIso,
        })
        .eq('id', updated.id);
    } catch {
      // Non bloquant
    }
  }
}

export async function listProDirectoryAndSpotlight(viewerPortal: PublicPartnerPortal): Promise<{
  spotlightCampaigns: (ProAdCampaignRecord & {
    proPortal: PublicPartnerPortal;
    professionLabel: string;
  })[];
  professionals: (PublicPartnerPortal & {
    professionLabel: string;
    professionCategory: ProProfessionDescriptor['category'];
    isCreativePro: boolean;
    hasProDBadge: boolean;
    hasBlueBadge: boolean;
    activeCampaign: ProAdCampaignRecord | null;
  })[];
}> {
  const [allPortals, activeAds] = await Promise.all([
    listAllActivePortalsPublic(),
    listProAdCampaigns({ activeOnly: true }),
  ]);

  const portalById = new Map(allPortals.map((p) => [p.id, p]));
  const adByPortalId = new Map<string, ProAdCampaignRecord>();
  for (const ad of activeAds) {
    if (!adByPortalId.has(ad.portalId)) {
      adByPortalId.set(ad.portalId, ad);
    }
  }

  const spotlightCampaigns = activeAds
    .filter((ad) => {
      if (ad.portalId === viewerPortal.id) return false;
      if (ad.audienceScope === 'LISTENERS_ONLY') return false;
      return (
        ad.targetEntityTypes.length === 0 ||
        ad.targetEntityTypes.includes(viewerPortal.entityType)
      );
    })
    .map((ad) => {
      const proPortal = portalById.get(ad.portalId);
      if (!proPortal || !isPartnerProActive(proPortal)) return null;
      return {
        ...ad,
        proPortal,
        professionLabel: PRO_PROFESSION_LABELS[proPortal.entityType]?.label || proPortal.entityType,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const candidatePortals = allPortals.filter((p) => p.id !== viewerPortal.id);
  const reviewSummaryMap = await getProReviewSummaryMap(candidatePortals.map((p) => p.id));

  const professionals = candidatePortals
    .map((p) => {
      const desc = PRO_PROFESSION_LABELS[p.entityType];
      const hasProDBadge = isPartnerProActive(p);
      const revSummary = reviewSummaryMap.get(p.id) || {
        averageRating: 0,
        reviewsCount: 0,
        verifiedReviewsCount: 0,
        topTags: [],
      };
      const hasOnQuotePricing = (p.pricingPackages || []).some(
        (pkg) => pkg.pricingMode === 'ON_QUOTE'
      );
      const hasCompleteLegal = Boolean(
        p.legalProfile?.cguText?.trim() || p.legalProfile?.mentionsLegalesText?.trim()
      );
      return {
        ...p,
        professionLabel: desc?.label || p.entityType,
        professionCategory: desc?.category || 'CREATOR',
        isCreativePro: isCreativeServiceProType(p.entityType),
        hasProDBadge,
        hasBlueBadge: p.entityType === 'ARTIST' || p.blueBadgeVerified,
        activeCampaign: hasProDBadge ? adByPortalId.get(p.id) || null : null,
        reviewSummary: revSummary,
        hasOnQuotePricing,
        pricingPackagesCount: (p.pricingPackages || []).length,
        hasCompleteLegal,
      };
    })
    .sort((a, b) => {
      // Campagnes actives Pro -> Abonnés Pro (Badge D) -> Disponibles -> Gratuits basiques
      if (Boolean(b.activeCampaign) !== Boolean(a.activeCampaign)) {
        return b.activeCampaign ? 1 : -1;
      }
      if (b.hasProDBadge !== a.hasProDBadge) {
        return b.hasProDBadge ? 1 : -1;
      }
      if (a.availabilityStatus !== b.availabilityStatus) {
        if (a.availabilityStatus === 'AVAILABLE') return -1;
        if (b.availabilityStatus === 'AVAILABLE') return 1;
      }
      return a.entityName.localeCompare(b.entityName);
    });

  return { spotlightCampaigns, professionals };
}

export interface ListenerPublicProAdItem {
  id: string;
  headline: string;
  pitchDescription: string;
  featuredRateFcfa: number;
  availabilityNote: string;
  audienceScope: ProAdAudienceScope;
  proName: string;
  proSlug: string;
  proLogoUrl: string | null;
  professionLabel: string;
  city: string;
  createdAtIso: string;
}

/**
 * Retourne les campagnes publicitaires Pro actives autorisées à s'afficher côté auditeurs
 * (`LISTENERS_ONLY` ou `PRO_AND_LISTENERS`) dont le créateur dispose d'un abonnement Pro actif.
 */
export async function listPublicListenerProAdCampaigns(): Promise<ListenerPublicProAdItem[]> {
  const [allPortals, activeAds] = await Promise.all([
    listAllActivePortalsPublic(),
    listProAdCampaigns({ activeOnly: true }),
  ]);
  const portalById = new Map(allPortals.map((p) => [p.id, p]));
  const items: ListenerPublicProAdItem[] = [];

  for (const ad of activeAds) {
    if (ad.audienceScope !== 'LISTENERS_ONLY' && ad.audienceScope !== 'PRO_AND_LISTENERS') {
      continue;
    }
    const proPortal = portalById.get(ad.portalId);
    if (!proPortal || !isPartnerProActive(proPortal)) continue;
    items.push({
      id: ad.id,
      headline: ad.headline,
      pitchDescription: ad.pitchDescription,
      featuredRateFcfa: ad.featuredRateFcfa,
      availabilityNote: ad.availabilityNote,
      audienceScope: ad.audienceScope,
      proName: proPortal.entityName,
      proSlug: proPortal.slug,
      proLogoUrl: proPortal.logoUrl,
      professionLabel: PRO_PROFESSION_LABELS[proPortal.entityType]?.label || proPortal.entityType,
      city: proPortal.city || 'Libreville, Gabon',
      createdAtIso: ad.createdAtIso,
    });
  }
  return items;
}

/**
 * Radar Catalogue DROP pour les professionnels créatifs & techniques :
 * - Liste les artistes et leurs titres publiés sur DROP (100 % anonymisé)
 * - Indique clairement si chaque chanson a déjà un clip officiel ou non
 * - Relie automatiquement chaque artiste/label à son portail /studio s'il existe
 */
export async function buildCatalogOpportunityRadar(
  catalogAlbums: AlbumNode[],
  options?: { isProActive?: boolean }
) {
  const allTracks = catalogAlbums.flatMap((a) => a.tracks || []);
  const [prodStatusMap, allPortals, realtime] = await Promise.all([
    getTrackProductionStatusMap(),
    listAllActivePortalsPublic(),
    computeAggregatedRealtimeAnalytics(
      allTracks.map((t) => ({
        id: t.id,
        title: t.title,
        artist: t.artist,
        duration: t.duration,
        realPlays: Math.max(0, Number(t.realPlays || 0)),
        likesCount: Math.max(0, Number(t.likesCount || 0)),
        loopPlaysCount: Math.max(0, Number(t.loopPlaysCount || 0)),
        recommendationsCount: Math.max(0, Number(t.recommendationsCount || 0)),
        totalListenSeconds: Math.max(0, Number(t.totalListenSeconds || 0)),
        avgRetentionPct: Math.max(0, Number(t.avgRetentionPct || 0)),
        isSponsored: Boolean(t.sponsoredCampaign),
      }))
    ),
  ]);

  const liveByTrack = new Map(realtime.byTrack.map((r) => [r.trackId, r]));
  const creatorPortals = allPortals.filter((p) => !isCreativeServiceProType(p.entityType));

  const findOwnerPortal = (artist: string, labelName: string): PublicPartnerPortal | null => {
    const aLower = (artist || '').trim().toLowerCase();
    const lLower = (labelName || '').trim().toLowerCase();
    return (
      creatorPortals.find((p) => p.entityName.trim().toLowerCase() === aLower) ||
      creatorPortals.find((p) => p.entityName.trim().toLowerCase() === lLower) ||
      null
    );
  };

  const trackOpportunities = allTracks.map((t) => {
    const prod = prodStatusMap.get(t.id);
    const live = liveByTrack.get(t.id);
    const ownerPortal = findOwnerPortal(t.artist, t.labelName);
    const videoStatus: TrackVideoStatus = prod?.videoStatus || 'NO_VIDEO';
    return {
      trackId: t.id,
      title: t.title,
      artist: t.artist,
      labelName: t.labelName || 'Indépendant',
      album: t.album,
      category: t.category,
      cover: t.cover,
      duration: t.duration,
      bpm: t.bpm || 120,
      hasMusicVideo: videoStatus === 'RELEASED',
      videoStatus,
      openForVideoPitch: prod ? prod.openForVideoPitch : true,
      openForMixOrMaster: prod ? prod.openForMixOrMaster : false,
      productionNotes: prod?.productionNotes || '',
      currentListeners: live?.currentListeners ?? 0,
      playsAllTime: live?.playsAllTime ?? Math.max(0, Number(t.realPlays || 0)),
      playsWeek: live?.playsWeek ?? 0,
      likesCount: Math.max(0, Number(t.likesCount || 0)),
      ownerPortalId: ownerPortal?.id || null,
      ownerPortalSlug: ownerPortal?.slug || null,
      ownerPortalName: ownerPortal?.entityName || t.artist,
    };
  });

  // Synthèse par artiste
  const artistMap = new Map<
    string,
    {
      artistName: string;
      labelName: string;
      tracksCount: number;
      tracksWithoutVideoCount: number;
      totalPlays: number;
      currentListeners: number;
      ownerPortalId: string | null;
      ownerPortalSlug: string | null;
    }
  >();

  for (const item of trackOpportunities) {
    const key = item.artist.trim().toLowerCase();
    const prev = artistMap.get(key);
    if (!prev) {
      artistMap.set(key, {
        artistName: item.artist,
        labelName: item.labelName,
        tracksCount: 1,
        tracksWithoutVideoCount: item.hasMusicVideo ? 0 : 1,
        totalPlays: item.playsAllTime,
        currentListeners: item.currentListeners,
        ownerPortalId: item.ownerPortalId,
        ownerPortalSlug: item.ownerPortalSlug,
      });
    } else {
      prev.tracksCount += 1;
      if (!item.hasMusicVideo) prev.tracksWithoutVideoCount += 1;
      prev.totalPlays += item.playsAllTime;
      prev.currentListeners += item.currentListeners;
      if (!prev.ownerPortalId && item.ownerPortalId) {
        prev.ownerPortalId = item.ownerPortalId;
        prev.ownerPortalSlug = item.ownerPortalSlug;
      }
    }
  }

  const sortedTracks = trackOpportunities.sort((a, b) => {
    if (b.currentListeners !== a.currentListeners) return b.currentListeners - a.currentListeners;
    return b.playsAllTime - a.playsAllTime;
  });
  const isPro = options?.isProActive !== false;
  const visibleTracks = isPro ? sortedTracks : sortedTracks.slice(0, 3);

  return {
    anonymizationGuarantee: 'AGGREGATED_ZERO_PII' as const,
    isLimitedPreview: !isPro,
    hiddenTracksCount: Math.max(0, sortedTracks.length - visibleTracks.length),
    totalTracksPublished: trackOpportunities.length,
    tracksWithoutVideoCount: trackOpportunities.filter((t) => !t.hasMusicVideo).length,
    artists: Array.from(artistMap.values()).sort((a, b) => b.totalPlays - a.totalPlays),
    tracks: visibleTracks,
  };
}

export async function getPortalCollaborationUnreadSummary(portalId: string): Promise<{
  unreadMessagesCount: number;
  pendingIncomingProposalsCount: number;
}> {
  const collabs = await listPortalCollaborations(portalId);
  const unreadMessagesCount = collabs.reduce(
    (sum, c) => sum + (c.unreadIncomingCount ?? 0),
    0
  );
  const pendingIncomingProposalsCount = collabs.filter(
    (c) => c.direction === 'INCOMING' && c.status === 'PROPOSED'
  ).length;
  return { unreadMessagesCount, pendingIncomingProposalsCount };
}

/**
 * Contact 1-clic « Droit au but » :
 * Ouvre immédiatement la conversation active existante entre deux portails,
 * ou crée instantanément un fil prêt à écrire sans formulaire intermédiaire.
 */
export async function openOrCreateDirectCollaboration(params: {
  initiatorPortal: PublicPartnerPortal;
  targetPortalId: string;
  trackId?: string | null;
  trackTitle?: string | null;
  serviceType?: string | null;
  sourceCampaignId?: string | null;
}): Promise<
  | { ok: true; collaborationId: string; created: boolean; targetName: string }
  | { ok: false; error: string }
> {
  if (params.targetPortalId === params.initiatorPortal.id) {
    return { ok: false, error: 'Vous ne pouvez pas ouvrir une conversation avec vous-même.' };
  }
  const targetRaw = await findPartnerPortalById(params.targetPortalId);
  if (!targetRaw || !targetRaw.isActive) {
    return { ok: false, error: 'Professionnel introuvable ou inactif.' };
  }

  const existingCollabs = await listPortalCollaborations(params.initiatorPortal.id);
  const existingThread = existingCollabs.find(
    (c) =>
      c.status !== 'DECLINED' &&
      ((c.initiatorPortalId === params.initiatorPortal.id &&
        c.targetPortalId === targetRaw.id) ||
        (c.targetPortalId === params.initiatorPortal.id &&
          c.initiatorPortalId === targetRaw.id))
  );
  if (existingThread) {
    return {
      ok: true,
      collaborationId: existingThread.id,
      created: false,
      targetName: targetRaw.entityName,
    };
  }

  const nowIso = new Date().toISOString();
  const targetDesc = PRO_PROFESSION_LABELS[targetRaw.entityType]?.label || targetRaw.entityType;
  const resolvedService =
    params.serviceType?.trim() ||
    (params.trackTitle
      ? `Collaboration sur « ${params.trackTitle} »`
      : `Discussion directe — ${targetDesc}`);

  const collab: ProCollaborationRecord = {
    id: `col-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    initiatorPortalId: params.initiatorPortal.id,
    targetPortalId: targetRaw.id,
    trackId: params.trackId?.trim() || null,
    trackTitle: params.trackTitle?.trim() || null,
    serviceType: resolvedService.slice(0, 160),
    proposedBudgetFcfa: Math.max(0, targetRaw.minRateFcfa || 0),
    deadlineLabel: 'À convenir ensemble',
    conditionsText:
      targetRaw.termsAndConditions?.trim() || 'Conditions & devis à discuter directement.',
    status: 'NEGOTIATING',
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
  memoryCollaborations.set(collab.id, collab);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb.from('pro_collaborations').insert([
        {
          id: collab.id,
          initiator_portal_id: collab.initiatorPortalId,
          target_portal_id: collab.targetPortalId,
          track_id: collab.trackId,
          track_title: collab.trackTitle,
          service_type: collab.serviceType,
          proposed_budget_fcfa: collab.proposedBudgetFcfa,
          deadline_label: collab.deadlineLabel,
          conditions_text: collab.conditionsText,
          status: collab.status,
        },
      ]);
    } catch {
      // Fallback mémoire
    }
  }

  if (params.sourceCampaignId) {
    await recordProAdCampaignMetric(params.sourceCampaignId, 'INQUIRY');
  }

  return {
    ok: true,
    collaborationId: collab.id,
    created: true,
    targetName: targetRaw.entityName,
  };
}

export async function createProCollaborationProposal(params: {
  initiatorPortal: PublicPartnerPortal;
  targetPortalId: string;
  trackId?: string | null;
  trackTitle?: string | null;
  serviceType: string;
  proposedBudgetFcfa: number;
  deadlineLabel?: string;
  conditionsText?: string;
  initialMessage: string;
  sourceCampaignId?: string | null;
}): Promise<
  | { ok: true; collaboration: ProCollaborationRecord; message: ProCollaborationMessageRecord }
  | { ok: false; error: string }
> {
  if (params.initiatorPortal.id === params.targetPortalId) {
    return { ok: false, error: 'Impossible de créer une collaboration avec votre propre portail.' };
  }
  const target = await findPartnerPortalById(params.targetPortalId);
  if (!target || !target.isActive) {
    return { ok: false, error: 'Professionnel destinataire introuvable ou inactif.' };
  }

  const nowIso = new Date().toISOString();
  const collab: ProCollaborationRecord = {
    id: `col-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    initiatorPortalId: params.initiatorPortal.id,
    targetPortalId: target.id,
    trackId: params.trackId?.trim() || null,
    trackTitle: params.trackTitle?.trim() || null,
    serviceType: params.serviceType.trim(),
    proposedBudgetFcfa: Math.max(0, Math.floor(params.proposedBudgetFcfa)),
    deadlineLabel: (params.deadlineLabel || 'À convenir').trim(),
    conditionsText: (params.conditionsText || '').trim(),
    status: 'PROPOSED',
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
  memoryCollaborations.set(collab.id, collab);

  const firstMsg: ProCollaborationMessageRecord = {
    id: `cmsg-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    collaborationId: collab.id,
    senderPortalId: params.initiatorPortal.id,
    senderName: params.initiatorPortal.entityName,
    senderRoleLabel: PRO_PROFESSION_LABELS[params.initiatorPortal.entityType]?.shortLabel || 'Pro',
    body: params.initialMessage.trim(),
    offerAmountFcfa: collab.proposedBudgetFcfa > 0 ? collab.proposedBudgetFcfa : null,
    createdAtIso: nowIso,
  };
  memoryCollabMessages.push(firstMsg);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb.from('pro_collaborations').insert([
        {
          id: collab.id,
          initiator_portal_id: collab.initiatorPortalId,
          target_portal_id: collab.targetPortalId,
          track_id: collab.trackId,
          track_title: collab.trackTitle,
          service_type: collab.serviceType,
          proposed_budget_fcfa: collab.proposedBudgetFcfa,
          deadline_label: collab.deadlineLabel,
          conditions_text: collab.conditionsText,
          status: collab.status,
        },
      ]);
      await sb.from('pro_collaboration_messages').insert([
        {
          id: firstMsg.id,
          collaboration_id: firstMsg.collaborationId,
          sender_portal_id: firstMsg.senderPortalId,
          sender_name: firstMsg.senderName,
          sender_role_label: firstMsg.senderRoleLabel,
          body: firstMsg.body,
          offer_amount_fcfa: firstMsg.offerAmountFcfa,
        },
      ]);
    } catch {
      // Fallback mémoire
    }
  }

  if (params.sourceCampaignId) {
    await recordProAdCampaignMetric(params.sourceCampaignId, 'INQUIRY');
  }

  const initiatorIsPro = isPartnerProActive(params.initiatorPortal);
  const targetIsPro = isPartnerProActive(target);
  const lockedForFreeTarget = initiatorIsPro && !targetIsPro;

  publishPartnerLiveEvent(target.id, {
    type: 'COLLAB_MESSAGE',
    title: `Nouvelle proposition de ${params.initiatorPortal.entityName}`,
    preview: lockedForFreeTarget
      ? 'Message Pro protégé — passez à DROP Pro pour lire et répondre.'
      : `${collab.serviceType}${collab.trackTitle ? ` · « ${collab.trackTitle} »` : ''}`,
    refId: collab.id,
    lockedForFree: lockedForFreeTarget,
  });

  await Promise.allSettled([
    appendPortalDossierEvent({
      portalId: params.initiatorPortal.id,
      portalName: params.initiatorPortal.entityName,
      actorRole: 'PARTNER',
      actionCode: 'COLLABORATION_PROPOSED',
      summary: `Proposition envoyée à ${target.entityName} (${collab.serviceType}, ${collab.proposedBudgetFcfa.toLocaleString('fr-FR')} FCFA).`,
      metadata: { collaborationId: collab.id, targetPortalId: target.id },
    }),
    appendPortalDossierEvent({
      portalId: target.id,
      portalName: target.entityName,
      actorRole: 'PARTNER',
      actionCode: 'COLLABORATION_RECEIVED',
      summary: `Proposition reçue de ${params.initiatorPortal.entityName} (${collab.serviceType}).`,
      metadata: { collaborationId: collab.id, initiatorPortalId: params.initiatorPortal.id },
    }),
  ]);

  return { ok: true, collaboration: collab, message: firstMsg };
}

export async function listPortalCollaborations(
  portalId: string,
  options?: { skipDeliveryAck?: boolean }
) {
  const byId = new Map<string, ProCollaborationRecord>();
  for (const c of memoryCollaborations.values()) {
    if (c.initiatorPortalId === portalId || c.targetPortalId === portalId) {
      byId.set(c.id, c);
    }
  }

  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('pro_collaborations')
        .select('*')
        .or(`initiator_portal_id.eq.${portalId},target_portal_id.eq.${portalId}`)
        .order('updated_at', { ascending: false });
      if (Array.isArray(data)) {
        for (const r of data) {
          const row = r as Record<string, unknown>;
          const id = String(row.id);
          byId.set(id, {
            id,
            initiatorPortalId: String(row.initiator_portal_id),
            targetPortalId: String(row.target_portal_id),
            trackId: typeof row.track_id === 'string' ? row.track_id : null,
            trackTitle: typeof row.track_title === 'string' ? row.track_title : null,
            serviceType: String(row.service_type || ''),
            proposedBudgetFcfa: Math.max(0, Number(row.proposed_budget_fcfa || 0)),
            deadlineLabel: String(row.deadline_label || 'À convenir'),
            conditionsText: String(row.conditions_text || ''),
            status: (row.status as ProCollaborationStatus) || 'PROPOSED',
            createdAtIso: String(row.created_at || new Date().toISOString()),
            updatedAtIso: String(row.updated_at || new Date().toISOString()),
          });
        }
      }
    } catch {
      // Fallback mémoire
    }
  }

  const collabList = Array.from(byId.values()).sort(
    (a, b) => Date.parse(b.updatedAtIso) - Date.parse(a.updatedAtIso)
  );
  const collabIds = collabList.map((c) => c.id);
  const messagesByCollab = new Map<string, ProCollaborationMessageRecord[]>();

  for (const m of memoryCollabMessages) {
    if (collabIds.includes(m.collaborationId)) {
      const arr = messagesByCollab.get(m.collaborationId) || [];
      arr.push(m);
      messagesByCollab.set(m.collaborationId, arr);
    }
  }

  if (sb && collabIds.length > 0) {
    try {
      const { data } = await sb
        .from('pro_collaboration_messages')
        .select('*')
        .in('collaboration_id', collabIds)
        .order('created_at', { ascending: true });
      if (Array.isArray(data)) {
        const seen = new Set(memoryCollabMessages.map((m) => m.id));
        for (const r of data) {
          const row = r as Record<string, unknown>;
          const id = String(row.id);
          if (seen.has(id)) continue;
          const cid = String(row.collaboration_id);
          const arr = messagesByCollab.get(cid) || [];
          arr.push({
            id,
            collaborationId: cid,
            senderPortalId: String(row.sender_portal_id),
            senderName: String(row.sender_name || ''),
            senderRoleLabel: String(row.sender_role_label || 'Pro'),
            actionType: (typeof row.action_type === 'string'
              ? row.action_type
              : 'MESSAGE') as ProNegotiationActionType,
            body: String(row.body || ''),
            offerAmountFcfa:
              row.offer_amount_fcfa !== null && row.offer_amount_fcfa !== undefined
                ? Number(row.offer_amount_fcfa)
                : null,
            deliveredAtIso: typeof row.delivered_at === 'string' ? row.delivered_at : null,
            readAtIso: typeof row.read_at === 'string' ? row.read_at : null,
            createdAtIso: String(row.created_at || new Date().toISOString()),
          });
          messagesByCollab.set(cid, arr);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }

  const allPortals = await listAllActivePortalsPublic();
  const portalById = new Map(allPortals.map((p) => [p.id, p]));
  const viewerPortal = portalById.get(portalId);
  const viewerIsPro = viewerPortal ? isPartnerProActive(viewerPortal) : false;
  const nowDeliveredIso = new Date().toISOString();

  // Marque automatiquement comme « Reçu » (`deliveredAtIso`) tous les messages entrants fraîchement récupérés
  // (sauf consultation publique du profil tiers via `skipDeliveryAck: true`)
  const newlyDeliveredSenders = new Set<string>();
  const newlyDeliveredIds: string[] = [];
  if (!options?.skipDeliveryAck) {
    for (const c of collabList) {
      const msgs = messagesByCollab.get(c.id) || [];
      for (const m of msgs) {
        if (m.senderPortalId !== portalId && !m.deliveredAtIso) {
          m.deliveredAtIso = nowDeliveredIso;
          newlyDeliveredIds.push(m.id);
          newlyDeliveredSenders.add(m.senderPortalId);
        }
      }
    }
  }
  if (newlyDeliveredIds.length > 0) {
    if (sb) {
      void sb
        .from('pro_collaboration_messages')
        .update({ delivered_at: nowDeliveredIso })
        .in('id', newlyDeliveredIds)
        .is('delivered_at', null)
        .then(
          () => {},
          () => {}
        );
    }
    for (const senderId of newlyDeliveredSenders) {
      publishPartnerLiveEvent(senderId, {
        type: 'COLLAB_STATUS',
        title: 'Message reçu',
        preview: `${viewerPortal?.entityName || 'Votre contact'} a reçu votre message.`,
      });
    }
  }

  return collabList.map((c) => {
    const initiator = portalById.get(c.initiatorPortalId);
    const target = portalById.get(c.targetPortalId);
    const counterpart = c.initiatorPortalId === portalId ? target : initiator;
    const counterpartIsPro = counterpart ? isPartnerProActive(counterpart) : false;

    const sortedRawMessages = (messagesByCollab.get(c.id) || []).sort(
      (a, b) => Date.parse(a.createdAtIso) - Date.parse(b.createdAtIso)
    );

    let hasLockedProMessages = false;
    let unreadIncomingCount = 0;
    const safeMessages = sortedRawMessages.map((m) => {
      const senderPortal = portalById.get(m.senderPortalId);
      const senderIsPro = senderPortal ? isPartnerProActive(senderPortal) : false;
      const deliveredAtIso = m.deliveredAtIso ?? null;
      const readAtIso = m.readAtIso ?? null;
      const deliveryStatus: MessageDeliveryStatus = readAtIso
        ? 'READ'
        : deliveredAtIso
          ? 'DELIVERED'
          : 'SENT';

      if (m.senderPortalId !== portalId && !readAtIso) {
        unreadIncomingCount += 1;
      }

      // SÉCURITÉ STRICTE : si un abonné Pro écrit à un compte Gratuit, le texte réel
      // n'est JAMAIS envoyé sur le réseau (impossible à déchiffrer dans DevTools).
      const isLockedForFreeRecipient =
        m.senderPortalId !== portalId && senderIsPro && !viewerIsPro;
      if (isLockedForFreeRecipient) {
        hasLockedProMessages = true;
        return {
          id: m.id,
          collaborationId: m.collaborationId,
          senderPortalId: m.senderPortalId,
          senderName: m.senderName,
          senderRoleLabel: m.senderRoleLabel,
          senderHasProDBadge: true,
          actionType: m.actionType || 'MESSAGE',
          isLockedForFreeRecipient: true,
          body: null as string | null,
          offerAmountFcfa: null as number | null,
          deliveredAtIso,
          readAtIso: null as string | null,
          deliveryStatus: deliveredAtIso ? ('DELIVERED' as const) : ('SENT' as const),
          createdAtIso: m.createdAtIso,
        };
      }
      return {
        ...m,
        actionType: m.actionType || 'MESSAGE',
        senderHasProDBadge: senderIsPro,
        isLockedForFreeRecipient: false,
        deliveredAtIso,
        readAtIso,
        deliveryStatus,
      };
    });

    const lockHeaderBudget = hasLockedProMessages && counterpartIsPro && !viewerIsPro;

    return {
      ...c,
      proposedBudgetFcfa: lockHeaderBudget ? 0 : c.proposedBudgetFcfa,
      conditionsText: lockHeaderBudget ? '' : c.conditionsText,
      hasLockedProMessages,
      unreadIncomingCount,
      counterpartHasProDBadge: counterpartIsPro,
      direction: c.initiatorPortalId === portalId ? ('OUTGOING' as const) : ('INCOMING' as const),
      initiatorName: initiator?.entityName || c.initiatorPortalId,
      initiatorProfessionLabel: initiator
        ? PRO_PROFESSION_LABELS[initiator.entityType]?.label || initiator.entityType
        : 'Pro',
      targetName: target?.entityName || c.targetPortalId,
      targetProfessionLabel: target
        ? PRO_PROFESSION_LABELS[target.entityType]?.label || target.entityType
        : 'Pro',
      counterpartName: counterpart?.entityName || 'Professionnel',
      counterpartProfessionLabel: counterpart
        ? PRO_PROFESSION_LABELS[counterpart.entityType]?.label || counterpart.entityType
        : 'Pro',
      counterpartCity: counterpart?.city || 'Libreville, Gabon',
      messages: safeMessages,
    };
  });
}

export async function sendProCollaborationMessage(params: {
  collaborationId: string;
  senderPortal: PublicPartnerPortal;
  body: string;
  offerAmountFcfa?: number | null;
  actionType?: ProNegotiationActionType;
}): Promise<
  { ok: true; message: ProCollaborationMessageRecord } | { ok: false; error: string }
> {
  const collabs = await listPortalCollaborations(params.senderPortal.id);
  const existing = collabs.find((c) => c.id === params.collaborationId);
  if (!existing) {
    return { ok: false, error: 'Conversation de collaboration introuvable ou non autorisée.' };
  }
  if (existing.hasLockedProMessages) {
    return {
      ok: false,
      error: 'Abonnement DROP Pro requis pour déchiffrer et répondre à cette proposition Pro.',
    };
  }
  const rawStored = memoryCollaborations.get(existing.id);
  const previousBudget = rawStored ? rawStored.proposedBudgetFcfa : existing.proposedBudgetFcfa;
  const previousConditions = rawStored ? rawStored.conditionsText : existing.conditionsText;

  const nowIso = new Date().toISOString();
  const actionType: ProNegotiationActionType = params.actionType || 'MESSAGE';
  const msg: ProCollaborationMessageRecord = {
    id: `cmsg-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    collaborationId: existing.id,
    senderPortalId: params.senderPortal.id,
    senderName: params.senderPortal.entityName,
    senderRoleLabel: PRO_PROFESSION_LABELS[params.senderPortal.entityType]?.shortLabel || 'Pro',
    actionType,
    body: params.body.trim(),
    offerAmountFcfa:
      typeof params.offerAmountFcfa === 'number' && params.offerAmountFcfa >= 0
        ? Math.floor(params.offerAmountFcfa)
        : null,
    createdAtIso: nowIso,
  };
  memoryCollabMessages.push(msg);

  const nextStatus: ProCollaborationStatus =
    actionType === 'ACCEPTED'
      ? 'ACCEPTED'
      : actionType === 'DECLINED'
        ? 'DECLINED'
        : existing.status === 'PROPOSED'
          ? 'NEGOTIATING'
          : existing.status;
  const nextBudget = msg.offerAmountFcfa !== null ? msg.offerAmountFcfa : previousBudget;

  const updatedCollab: ProCollaborationRecord = {
    id: existing.id,
    initiatorPortalId: existing.initiatorPortalId,
    targetPortalId: existing.targetPortalId,
    trackId: existing.trackId,
    trackTitle: existing.trackTitle,
    serviceType: existing.serviceType,
    proposedBudgetFcfa: nextBudget,
    deadlineLabel: existing.deadlineLabel,
    conditionsText: previousConditions,
    status: nextStatus,
    createdAtIso: existing.createdAtIso,
    updatedAtIso: nowIso,
  };
  memoryCollaborations.set(updatedCollab.id, updatedCollab);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb.from('pro_collaboration_messages').insert([
        {
          id: msg.id,
          collaboration_id: msg.collaborationId,
          sender_portal_id: msg.senderPortalId,
          sender_name: msg.senderName,
          sender_role_label: msg.senderRoleLabel,
          action_type: actionType,
          body: msg.body,
          offer_amount_fcfa: msg.offerAmountFcfa,
        },
      ]);
      await sb
        .from('pro_collaborations')
        .update({
          status: updatedCollab.status,
          proposed_budget_fcfa: updatedCollab.proposedBudgetFcfa,
          updated_at: nowIso,
        })
        .eq('id', updatedCollab.id);
    } catch {
      // Fallback mémoire
    }
  }

  const recipientPortalId =
    existing.initiatorPortalId === params.senderPortal.id
      ? existing.targetPortalId
      : existing.initiatorPortalId;
  const recipientRaw = await findPartnerPortalById(recipientPortalId);
  const senderIsPro = isPartnerProActive(params.senderPortal);
  const recipientIsPro = recipientRaw ? isPartnerProActive(recipientRaw) : false;
  const lockedForFreeRecipient = senderIsPro && !recipientIsPro;

  publishPartnerLiveEvent(recipientPortalId, {
    type: 'COLLAB_MESSAGE',
    title: `Nouveau message de ${params.senderPortal.entityName}`,
    preview: lockedForFreeRecipient
      ? 'Message Pro protégé — passez à DROP Pro pour lire et répondre.'
      : msg.body.slice(0, 90),
    refId: existing.id,
    lockedForFree: lockedForFreeRecipient,
  });

  await appendPortalDossierEvent({
    portalId: params.senderPortal.id,
    portalName: params.senderPortal.entityName,
    actorRole: 'PARTNER',
    actionCode: `COLLAB_${actionType}`,
    summary: `Action « ${actionType} » envoyée dans la collaboration ${existing.id}${
      msg.offerAmountFcfa !== null ? ` (${msg.offerAmountFcfa.toLocaleString('fr-FR')} FCFA)` : ''
    }.`,
    metadata: { collaborationId: existing.id, actionType, offerAmountFcfa: msg.offerAmountFcfa },
  });

  return { ok: true, message: msg };
}

export async function markProCollaborationMessagesRead(params: {
  collaborationId: string;
  readerPortal: PublicPartnerPortal;
}): Promise<{ ok: true; markedReadCount: number; readAtIso: string } | { ok: false; error: string }> {
  const collabs = await listPortalCollaborations(params.readerPortal.id);
  const existing = collabs.find((c) => c.id === params.collaborationId);
  if (!existing) {
    return { ok: false, error: 'Conversation introuvable ou accès refusé.' };
  }

  // Un compte gratuit ne marque PAS comme « Lu » des messages Pro verrouillés/floutés qu'il ne peut pas lire
  if (existing.hasLockedProMessages && !isPartnerProActive(params.readerPortal)) {
    return { ok: true, markedReadCount: 0, readAtIso: new Date().toISOString() };
  }

  const nowIso = new Date().toISOString();
  const markedIdSet = new Set<string>();
  const sendersToNotify = new Set<string>();

  // Inclut aussi les messages hydratés depuis Postgres (critique après cold start Vercel)
  for (const m of existing.messages) {
    if (m.senderPortalId !== params.readerPortal.id && !m.readAtIso) {
      markedIdSet.add(m.id);
      sendersToNotify.add(m.senderPortalId);
    }
  }
  for (const m of memoryCollabMessages) {
    if (
      m.collaborationId === existing.id &&
      m.senderPortalId !== params.readerPortal.id &&
      !m.readAtIso
    ) {
      m.deliveredAtIso = m.deliveredAtIso || nowIso;
      m.readAtIso = nowIso;
      markedIdSet.add(m.id);
      sendersToNotify.add(m.senderPortalId);
    }
  }
  const markedIds = Array.from(markedIdSet);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('pro_collaboration_messages')
        .update({ delivered_at: nowIso, read_at: nowIso })
        .eq('collaboration_id', existing.id)
        .neq('sender_portal_id', params.readerPortal.id)
        .is('read_at', null);
    } catch {
      // Fallback mémoire
    }
  }

  const counterpartId =
    existing.initiatorPortalId === params.readerPortal.id
      ? existing.targetPortalId
      : existing.initiatorPortalId;
  if (markedIds.length > 0 || sendersToNotify.size > 0) {
    publishPartnerLiveEvent(counterpartId, {
      type: 'COLLAB_STATUS',
      title: `Message lu par ${params.readerPortal.entityName}`,
      preview: `${params.readerPortal.entityName} a consulté votre discussion.`,
      refId: existing.id,
    });
  }

  return { ok: true, markedReadCount: markedIds.length, readAtIso: nowIso };
}

export async function updateProCollaborationStatus(params: {
  collaborationId: string;
  actorPortal: PublicPartnerPortal;
  status: ProCollaborationStatus;
  note?: string;
}): Promise<
  { ok: true; collaboration: ProCollaborationRecord } | { ok: false; error: string }
> {
  const collabs = await listPortalCollaborations(params.actorPortal.id);
  const existing = collabs.find((c) => c.id === params.collaborationId);
  if (!existing) {
    return { ok: false, error: 'Collaboration introuvable ou accès refusé.' };
  }
  if (existing.hasLockedProMessages) {
    return {
      ok: false,
      error: 'Abonnement DROP Pro requis pour accepter ou modifier cette proposition Pro.',
    };
  }

  const rawStored = memoryCollaborations.get(existing.id);
  const nowIso = new Date().toISOString();
  const updated: ProCollaborationRecord = {
    id: existing.id,
    initiatorPortalId: existing.initiatorPortalId,
    targetPortalId: existing.targetPortalId,
    trackId: existing.trackId,
    trackTitle: existing.trackTitle,
    serviceType: existing.serviceType,
    proposedBudgetFcfa: rawStored ? rawStored.proposedBudgetFcfa : existing.proposedBudgetFcfa,
    deadlineLabel: existing.deadlineLabel,
    conditionsText: rawStored ? rawStored.conditionsText : existing.conditionsText,
    status: params.status,
    createdAtIso: existing.createdAtIso,
    updatedAtIso: nowIso,
  };
  memoryCollaborations.set(updated.id, updated);

  const statusLabels: Record<ProCollaborationStatus, string> = {
    PROPOSED: 'Proposition soumise',
    NEGOTIATING: 'En cours de négociation',
    ACCEPTED: 'Accord confirmé et validé entre les deux parties',
    DECLINED: 'Proposition déclinée',
    COMPLETED: 'Prestation finalisée et livrée',
  };

  const sysMsg: ProCollaborationMessageRecord = {
    id: `cmsg-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    collaborationId: updated.id,
    senderPortalId: params.actorPortal.id,
    senderName: params.actorPortal.entityName,
    senderRoleLabel: PRO_PROFESSION_LABELS[params.actorPortal.entityType]?.shortLabel || 'Pro',
    body: params.note?.trim()
      ? `${statusLabels[params.status]} — ${params.note.trim()}`
      : statusLabels[params.status],
    offerAmountFcfa: null,
    createdAtIso: nowIso,
  };
  memoryCollabMessages.push(sysMsg);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('pro_collaborations')
        .update({ status: updated.status, updated_at: nowIso })
        .eq('id', updated.id);
      await sb.from('pro_collaboration_messages').insert([
        {
          id: sysMsg.id,
          collaboration_id: sysMsg.collaborationId,
          sender_portal_id: sysMsg.senderPortalId,
          sender_name: sysMsg.senderName,
          sender_role_label: sysMsg.senderRoleLabel,
          body: sysMsg.body,
          offer_amount_fcfa: null,
        },
      ]);
    } catch {
      // Fallback mémoire
    }
  }

  return { ok: true, collaboration: updated };
}
