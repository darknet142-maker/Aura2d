/**
 * Service Serveur Portails Privés Artistes, Labels & Maisons de Disque (/studio/:slug).
 * - Authentification par mot de passe haché scrypt + JWT HMAC scopé PARTNER_PORTAL
 * - Analytique 100 % réelle (zéro chiffre gonflé) : écoutes validées, hors-ligne, likes, boucles, revenus FCFA
 * - Soumission d'œuvres avec le même contrat de métadonnées que l'Upload Admin DROP
 * - Validation Admin -> publication instantanée sur le catalogue DROP
 * - Messagerie directe bidirectionnelle Artiste/Label <-> Admins DROP
 * - Demandes de retrait royalties (Airtel Money / Moov Money / Virement bancaire)
 */
import crypto from 'node:crypto';
import { getServerEnv } from '../config/env.js';
import {
  getServerSupabase,
  getServerSupabaseAdmin,
} from '../../src/services/cloud/serverSupabaseBridge.js';
import type { AlbumNode, Track } from '../../src/shared/types/domain.types.js';
import {
  computeAggregatedRealtimeAnalytics,
  type AggregatedRealtimeAnalytics,
} from './realtimeListeningAnalytics.service.js';
import {
  PRO_PLAN_OFFERS,
  resolveProSegmentForEntityType,
  type ProPlanTier,
} from '../../src/shared/constants/proPlans.config.js';
import {
  EMPTY_COMMERCIAL_TERMS,
  EMPTY_LEGAL_PROFILE,
  type ProCommercialTermsConfig,
  type ProLegalProfile,
  type ProPricingPackageItem,
} from '../../src/shared/constants/proCommercialAndLegal.config.js';

export type { ProPlanTier, ProCommercialTermsConfig, ProLegalProfile, ProPricingPackageItem };

export type PartnerEntityType =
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

export const ALL_PARTNER_ENTITY_TYPES: readonly PartnerEntityType[] = [
  'ARTIST',
  'LABEL',
  'RECORD_HOUSE',
  'DIRECTOR',
  'SOUND_ENGINEER',
  'RECORDING_STUDIO',
  'BEATMAKER',
  'COLORIST',
  'CAMERAMAN',
  'PHOTOGRAPHER',
  'PROMOTER',
  'CHOREOGRAPHER',
] as const;

export function isCreativeServiceProType(type: PartnerEntityType): boolean {
  return type !== 'ARTIST' && type !== 'LABEL' && type !== 'RECORD_HOUSE';
}

export type PartnerAvailabilityStatus = 'AVAILABLE' | 'LIMITED' | 'BOOKED';

export type PartnerPricingPackage = ProPricingPackageItem;

export type PartnerSubmissionStatus =
  | 'PENDING_REVIEW'
  | 'IN_REVIEW'
  | 'CHANGES_REQUESTED'
  | 'APPROVED_PUBLISHED'
  | 'REJECTED';

export interface PartnerPortalRecord {
  id: string;
  slug: string;
  entityName: string;
  entityType: PartnerEntityType;
  logoUrl: string | null;
  passwordHash: string;
  contactEmail: string | null;
  contactPhone: string | null;
  payoutOperator: string;
  payoutAccount: string | null;
  taxRegime: string;
  royaltySplitPct: number;
  bio: string | null;
  professionSpecialty: string;
  city: string;
  availabilityStatus: PartnerAvailabilityStatus;
  minRateFcfa: number;
  maxRateFcfa: number;
  pricingPackages: PartnerPricingPackage[];
  commercialTerms: ProCommercialTermsConfig;
  legalProfile: ProLegalProfile;
  termsAndConditions: string;
  equipmentAndSkills: string[];
  portfolioHighlights: string[];
  proPlanTier: ProPlanTier;
  proPlanExpiresAtIso: string | null;
  blueBadgeVerified: boolean;
  isVerifiedPro: boolean;
  isActive: boolean;
  lastLoginAtIso: string | null;
  createdByAdminId: string | null;
  createdAtIso: string;
  updatedAtIso: string;
}

export type PublicPartnerPortal = Omit<PartnerPortalRecord, 'passwordHash'>;

export interface PartnerTrackSubmissionRecord {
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
  isPriorityQueue: boolean;
  status: PartnerSubmissionStatus;
  adminReviewNote: string | null;
  publishedTrackId: string | null;
  reviewedByAdminId: string | null;
  submittedAtIso: string;
  reviewedAtIso: string | null;
}

export interface PartnerSupportMessageRecord {
  id: string;
  portalId: string;
  senderRole: 'PARTNER' | 'ADMIN';
  senderName: string;
  category: string;
  messageText: string;
  readByAdmin: boolean;
  readByPartner: boolean;
  createdAtIso: string;
}

export interface PartnerPayoutRequestRecord {
  id: string;
  portalId: string;
  amountFcfa: number;
  payoutOperator: string;
  payoutAccount: string;
  status: 'PENDING' | 'PROCESSING' | 'PAID' | 'REJECTED';
  adminNote: string | null;
  requestedAtIso: string;
  processedAtIso: string | null;
}

export interface PartnerPasswordResetRequestRecord {
  id: string;
  portalId: string;
  portalSlug: string;
  entityName: string;
  requesterContact: string;
  reasonNote: string;
  status: 'PENDING' | 'RESOLVED' | 'DISMISSED';
  resolvedByAdminId: string | null;
  adminNote: string | null;
  createdAtIso: string;
  resolvedAtIso: string | null;
}

export interface PartnerTokenClaims {
  scope: 'PARTNER_PORTAL';
  portalId: string;
  slug: string;
  entityName: string;
  entityType: PartnerEntityType;
  exp: number;
}

// Revenu moyen transparent par stream ECG organique validé (FCFA — base tarifaire Gabon DROP)
const FCFA_PER_VALIDATED_STREAM = 3.5;

const memoryPortals = new Map<string, PartnerPortalRecord>();
const memorySubmissions = new Map<string, PartnerTrackSubmissionRecord>();
const memoryMessages: PartnerSupportMessageRecord[] = [];
const memoryPayouts = new Map<string, PartnerPayoutRequestRecord>();
const memoryPasswordResetRequests = new Map<string, PartnerPasswordResetRequestRecord>();

export function resetPartnerPortalsForTests(): void {
  memoryPortals.clear();
  memorySubmissions.clear();
  memoryMessages.length = 0;
  memoryPayouts.clear();
  memoryPasswordResetRequests.clear();
}

function getLiveSupabase() {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') return null;
  return getServerSupabase();
}

export function slugifyPartnerName(raw: string): string {
  const base = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || `studio-${crypto.randomBytes(3).toString('hex')}`;
}

export function hashPartnerPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPartnerPassword(plain: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(plain, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function issuePartnerSessionToken(portal: PartnerPortalRecord): string {
  const env = getServerEnv();
  const payload: PartnerTokenClaims = {
    scope: 'PARTNER_PORTAL',
    portalId: portal.id,
    slug: portal.slug,
    entityName: portal.entityName,
    entityType: portal.entityType,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', `${env.hmacPlaybackSecret}:partner-portal`)
    .update(encoded)
    .digest('base64url');
  return `prt1.${encoded}.${sig}`;
}

export function verifyPartnerSessionToken(token: string): PartnerTokenClaims | null {
  if (!token || !token.startsWith('prt1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const env = getServerEnv();
  const expectedSig = crypto
    .createHmac('sha256', `${env.hmacPlaybackSecret}:partner-portal`)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as PartnerTokenClaims;
    if (parsed.scope !== 'PARTNER_PORTAL') return null;
    if (typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function toPublicPartnerPortal(record: PartnerPortalRecord): PublicPartnerPortal {
  const { passwordHash: _ignored, ...rest } = record;
  void _ignored;
  return rest;
}

function parseEntityTypeSafe(raw: unknown): PartnerEntityType {
  const s = String(raw || 'ARTIST');
  return (ALL_PARTNER_ENTITY_TYPES as readonly string[]).includes(s)
    ? (s as PartnerEntityType)
    : 'ARTIST';
}

export function isPartnerProActive(
  portal: Pick<PartnerPortalRecord, 'proPlanTier' | 'proPlanExpiresAtIso'>
): boolean {
  if (portal.proPlanTier !== 'PRO_MONTHLY' && portal.proPlanTier !== 'PRO_ANNUAL') {
    return false;
  }
  if (!portal.proPlanExpiresAtIso) return true;
  const expMs = Date.parse(portal.proPlanExpiresAtIso);
  return !Number.isFinite(expMs) || expMs > Date.now();
}

function normalizePricingPackages(raw: unknown): PartnerPricingPackage[] {
  if (!Array.isArray(raw)) return [];
  const list: PartnerPricingPackage[] = [];
  for (const item of raw.slice(0, 20)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const title = String(obj.title || '').trim();
    if (!title) continue;
    const rawMode = String(obj.pricingMode || 'FIXED').toUpperCase();
    const pricingMode: PartnerPricingPackage['pricingMode'] =
      rawMode === 'RANGE' || rawMode === 'ON_QUOTE' ? rawMode : 'FIXED';
    const priceFcfa = Math.max(0, Math.floor(Number(obj.priceFcfa || 0)));
    const maxPriceRaw =
      obj.maxPriceFcfa !== undefined && obj.maxPriceFcfa !== null
        ? Math.max(0, Math.floor(Number(obj.maxPriceFcfa || 0)))
        : null;
    list.push({
      id: String(obj.id || `pkg-${list.length + 1}`),
      title: title.slice(0, 120),
      pricingMode,
      priceFcfa,
      maxPriceFcfa: pricingMode === 'RANGE' ? maxPriceRaw : null,
      unitLabel: String(obj.unitLabel || 'par projet').trim().slice(0, 50),
      deliveryDays: Math.max(0, Math.min(365, Math.floor(Number(obj.deliveryDays || 0)))),
      negotiable: obj.negotiable !== false,
      details: String(obj.details || '').trim().slice(0, 500),
    });
  }
  return list;
}

function normalizeCommercialTerms(raw: unknown): ProCommercialTermsConfig {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_COMMERCIAL_TERMS };
  const obj = raw as Record<string, unknown>;
  const cleanArr = (val: unknown): string[] =>
    Array.isArray(val)
      ? Array.from(
          new Set(
            val
              .map((v) => String(v || '').trim().slice(0, 180))
              .filter(Boolean)
          )
        ).slice(0, 12)
      : [];
  return {
    paymentDelayOptions: cleanArr(obj.paymentDelayOptions),
    volumeDiscountOptions: cleanArr(obj.volumeDiscountOptions),
    cancellationClauses: cleanArr(obj.cancellationClauses),
    latePenaltyClauses: cleanArr(obj.latePenaltyClauses),
    deliverablesAndRightsClauses: cleanArr(obj.deliverablesAndRightsClauses),
    customNegotiationNote: String(obj.customNegotiationNote || '').trim().slice(0, 800),
  };
}

function normalizeLegalProfile(raw: unknown): ProLegalProfile {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_LEGAL_PROFILE };
  const obj = raw as Record<string, unknown>;
  return {
    legalStatus: String(obj.legalStatus || '').trim().slice(0, 120),
    companyOrTradeName: String(obj.companyOrTradeName || '').trim().slice(0, 140),
    registrationNumber: String(obj.registrationNumber || '').trim().slice(0, 100),
    businessAddress: String(obj.businessAddress || '').trim().slice(0, 200),
    professionalContact: String(obj.professionalContact || '').trim().slice(0, 140),
    cguText: String(obj.cguText || '').trim().slice(0, 8000),
    mentionsLegalesText: String(obj.mentionsLegalesText || '').trim().slice(0, 6000),
    privacyAndRightsNotice: String(obj.privacyAndRightsNotice || '').trim().slice(0, 4000),
    updatedAtIso: typeof obj.updatedAtIso === 'string' ? obj.updatedAtIso : null,
  };
}

function mapPortalRow(row: Record<string, unknown>): PartnerPortalRecord {
  const rawAvail = String(row.availability_status || 'AVAILABLE');
  const availabilityStatus: PartnerAvailabilityStatus =
    rawAvail === 'LIMITED' || rawAvail === 'BOOKED' ? rawAvail : 'AVAILABLE';
  const entityType = parseEntityTypeSafe(row.entity_type);
  const rawTier = String(row.pro_plan_tier || 'FREE');
  const proPlanTier: ProPlanTier =
    rawTier === 'PRO_MONTHLY' || rawTier === 'PRO_ANNUAL' ? rawTier : 'FREE';
  return {
    id: String(row.id),
    slug: String(row.slug),
    entityName: String(row.entity_name),
    entityType,
    logoUrl: typeof row.logo_url === 'string' && row.logo_url.trim() ? row.logo_url.trim() : null,
    passwordHash: String(row.password_hash || ''),
    contactEmail: typeof row.contact_email === 'string' ? row.contact_email : null,
    contactPhone: typeof row.contact_phone === 'string' ? row.contact_phone : null,
    payoutOperator:
      typeof row.payout_operator === 'string' ? row.payout_operator : 'AIRTEL_MONEY',
    payoutAccount: typeof row.payout_account === 'string' ? row.payout_account : null,
    taxRegime:
      typeof row.tax_regime === 'string' ? row.tax_regime : 'ARTISTE_INDEPENDANT',
    royaltySplitPct: Number(row.royalty_split_pct ?? 70),
    bio: typeof row.bio === 'string' ? row.bio : null,
    professionSpecialty:
      typeof row.profession_specialty === 'string' ? row.profession_specialty : '',
    city: typeof row.city === 'string' && row.city.trim() ? row.city : 'Libreville, Gabon',
    availabilityStatus,
    minRateFcfa: Math.max(0, Number(row.min_rate_fcfa ?? 0)),
    maxRateFcfa: Math.max(0, Number(row.max_rate_fcfa ?? 0)),
    pricingPackages: normalizePricingPackages(row.pricing_packages),
    commercialTerms: normalizeCommercialTerms(row.commercial_terms_json),
    legalProfile: normalizeLegalProfile(row.legal_profile_json),
    termsAndConditions:
      typeof row.terms_and_conditions === 'string' ? row.terms_and_conditions : '',
    equipmentAndSkills: Array.isArray(row.equipment_and_skills)
      ? row.equipment_and_skills.map((x) => String(x))
      : [],
    portfolioHighlights: Array.isArray(row.portfolio_highlights)
      ? row.portfolio_highlights.map((x) => String(x))
      : [],
    proPlanTier,
    proPlanExpiresAtIso:
      typeof row.pro_plan_expires_at === 'string' ? row.pro_plan_expires_at : null,
    blueBadgeVerified:
      typeof row.blue_badge_verified === 'boolean'
        ? row.blue_badge_verified
        : entityType === 'ARTIST',
    isVerifiedPro: row.is_verified_pro !== false,
    isActive: row.is_active !== false,
    lastLoginAtIso: typeof row.last_login_at === 'string' ? row.last_login_at : null,
    createdByAdminId:
      typeof row.created_by_admin_id === 'string' ? row.created_by_admin_id : null,
    createdAtIso: String(row.created_at || new Date().toISOString()),
    updatedAtIso: String(row.updated_at || new Date().toISOString()),
  };
}

function mapSubmissionRow(row: Record<string, unknown>): PartnerTrackSubmissionRecord {
  return {
    id: String(row.id),
    portalId: String(row.portal_id),
    title: String(row.title),
    artist: String(row.artist),
    featuringArtists: Array.isArray(row.featuring_artists)
      ? row.featuring_artists.map((x) => String(x))
      : [],
    featuringSplitMode: row.featuring_split_mode === '50_50' ? '50_50' : '70_30',
    album: String(row.album || 'Single'),
    category: String(row.category || 'Ntcham'),
    labelName: String(row.label_name || 'Indépendant'),
    copyrightText: String(row.copyright_text || ''),
    beatmakerName: String(row.beatmaker_name || ''),
    soundEngineerName: String(row.sound_engineer_name || ''),
    recordingEngineerName: String(row.recording_engineer_name || ''),
    mixingEngineerName: String(row.mixing_engineer_name || ''),
    masteringEngineerName: String(row.mastering_engineer_name || ''),
    lyricistName: String(row.lyricist_name || ''),
    isExternalLyricist: Boolean(row.is_external_lyricist),
    isInstrumental: Boolean(row.is_instrumental),
    audioUrl: String(row.audio_url || ''),
    coverUrl: String(row.cover_url || ''),
    audioCodec:
      row.audio_codec === 'FLAC' || row.audio_codec === 'WAV' || row.audio_codec === 'AAC'
        ? row.audio_codec
        : 'OPUS',
    lufsMasterLevel: Number(row.lufs_master_level ?? -14),
    duration: Number(row.duration ?? 180),
    dropStart: Number(row.drop_start ?? 30),
    dropDuration: Number(row.drop_duration ?? 30),
    bpm: Number(row.bpm ?? 120),
    musicalKey: String(row.musical_key || ''),
    lyrics: Array.isArray(row.lyrics)
      ? (row.lyrics as { time: number; text: string }[])
      : [],
    releaseDateTarget:
      typeof row.release_date_target === 'string' ? row.release_date_target : null,
    artistNotes: typeof row.artist_notes === 'string' ? row.artist_notes : null,
    isPriorityQueue: Boolean(row.is_priority_queue),
    status: (row.status as PartnerSubmissionStatus) || 'PENDING_REVIEW',
    adminReviewNote:
      typeof row.admin_review_note === 'string' ? row.admin_review_note : null,
    publishedTrackId:
      typeof row.published_track_id === 'string' ? row.published_track_id : null,
    reviewedByAdminId:
      typeof row.reviewed_by_admin_id === 'string' ? row.reviewed_by_admin_id : null,
    submittedAtIso: String(row.submitted_at || new Date().toISOString()),
    reviewedAtIso: typeof row.reviewed_at === 'string' ? row.reviewed_at : null,
  };
}

function mapMessageRow(row: Record<string, unknown>): PartnerSupportMessageRecord {
  return {
    id: String(row.id),
    portalId: String(row.portal_id),
    senderRole: row.sender_role === 'ADMIN' ? 'ADMIN' : 'PARTNER',
    senderName: String(row.sender_name || ''),
    category: String(row.category || 'GENERAL'),
    messageText: String(row.message_text || ''),
    readByAdmin: Boolean(row.read_by_admin),
    readByPartner: Boolean(row.read_by_partner),
    createdAtIso: String(row.created_at || new Date().toISOString()),
  };
}

function mapPayoutRow(row: Record<string, unknown>): PartnerPayoutRequestRecord {
  return {
    id: String(row.id),
    portalId: String(row.portal_id),
    amountFcfa: Number(row.amount_fcfa || 0),
    payoutOperator: String(row.payout_operator || 'AIRTEL_MONEY'),
    payoutAccount: String(row.payout_account || ''),
    status: (row.status as PartnerPayoutRequestRecord['status']) || 'PENDING',
    adminNote: typeof row.admin_note === 'string' ? row.admin_note : null,
    requestedAtIso: String(row.requested_at || new Date().toISOString()),
    processedAtIso: typeof row.processed_at === 'string' ? row.processed_at : null,
  };
}

export async function findPartnerPortalBySlug(
  slug: string
): Promise<PartnerPortalRecord | null> {
  const cleanSlug = slug.trim().toLowerCase();
  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('partner_portals')
        .select('*')
        .ilike('slug', cleanSlug)
        .maybeSingle();
      if (data) {
        const row = data as Record<string, unknown>;
        // Continuité absolue : si ce portail a été migré vers un portail recréé, bascule automatiquement dessus
        if (typeof row.migrated_to_portal_id === 'string' && row.migrated_to_portal_id.trim()) {
          const target = await findPartnerPortalById(row.migrated_to_portal_id.trim());
          if (target) return target;
        }
        const mapped = mapPortalRow(row);
        memoryPortals.set(mapped.id, mapped);
        return mapped;
      }
      // Recherche de secours dans les anciens alias de slug (`slug_aliases`) pour ne JAMAIS rendre un lien inaccessible
      const { data: aliasRows } = await sb
        .from('partner_portals')
        .select('*')
        .contains('slug_aliases', [cleanSlug])
        .limit(1);
      if (Array.isArray(aliasRows) && aliasRows.length > 0) {
        const mapped = mapPortalRow(aliasRows[0] as Record<string, unknown>);
        memoryPortals.set(mapped.id, mapped);
        return mapped;
      }
    } catch {
      // Fallback mémoire
    }
  }
  for (const p of memoryPortals.values()) {
    if (p.slug.toLowerCase() === cleanSlug) return p;
  }
  return null;
}

export async function findPartnerPortalById(
  portalId: string
): Promise<PartnerPortalRecord | null> {
  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('partner_portals')
        .select('*')
        .eq('id', portalId)
        .maybeSingle();
      if (data) {
        const mapped = mapPortalRow(data as Record<string, unknown>);
        memoryPortals.set(mapped.id, mapped);
        return mapped;
      }
    } catch {
      // Fallback mémoire
    }
  }
  return memoryPortals.get(portalId) ?? null;
}

export async function createPartnerPortalByAdmin(params: {
  entityName: string;
  entityType: PartnerEntityType;
  slug?: string;
  password: string;
  logoDataUrl?: string | null;
  contactEmail?: string;
  contactPhone?: string;
  royaltySplitPct?: number;
  professionSpecialty?: string;
  city?: string;
  minRateFcfa?: number;
  maxRateFcfa?: number;
  proPlanTier?: ProPlanTier;
  adminId: string;
}): Promise<{ ok: true; portal: PublicPartnerPortal } | { ok: false; error: string }> {
  const slug = slugifyPartnerName(params.slug || params.entityName);
  const existing = await findPartnerPortalBySlug(slug);
  if (existing) {
    return { ok: false, error: `Un portail existe déjà avec le lien /studio/${slug}.` };
  }

  const nowIso = new Date().toISOString();
  const portalId = `prt-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
  let resolvedLogoUrl: string | null = null;
  if (params.logoDataUrl && params.logoDataUrl.trim()) {
    const logoUpload = await storeValidatedPartnerLogo(portalId, params.logoDataUrl);
    if (!logoUpload.ok) {
      return { ok: false, error: logoUpload.error };
    }
    resolvedLogoUrl = logoUpload.logoUrl;
  }

  const record: PartnerPortalRecord = {
    id: portalId,
    slug,
    entityName: params.entityName.trim(),
    entityType: params.entityType,
    logoUrl: resolvedLogoUrl,
    passwordHash: hashPartnerPassword(params.password),
    contactEmail: params.contactEmail?.trim() || null,
    contactPhone: params.contactPhone?.trim() || null,
    payoutOperator: 'AIRTEL_MONEY',
    payoutAccount: params.contactPhone?.trim() || null,
    taxRegime: params.entityType === 'ARTIST' ? 'ARTISTE_INDEPENDANT' : 'SOCIETE_LABEL',
    royaltySplitPct: params.royaltySplitPct ?? 70,
    bio: null,
    professionSpecialty: params.professionSpecialty?.trim() || '',
    city: params.city?.trim() || 'Libreville, Gabon',
    availabilityStatus: 'AVAILABLE',
    minRateFcfa: Math.max(0, Math.floor(params.minRateFcfa ?? 0)),
    maxRateFcfa: Math.max(0, Math.floor(params.maxRateFcfa ?? 0)),
    pricingPackages: [],
    commercialTerms: { ...EMPTY_COMMERCIAL_TERMS },
    legalProfile: { ...EMPTY_LEGAL_PROFILE },
    termsAndConditions: '',
    equipmentAndSkills: [],
    portfolioHighlights: [],
    proPlanTier: params.proPlanTier ?? 'FREE',
    proPlanExpiresAtIso:
      params.proPlanTier === 'PRO_ANNUAL'
        ? new Date(Date.now() + 365 * 86_400_000).toISOString()
        : params.proPlanTier === 'PRO_MONTHLY'
          ? new Date(Date.now() + 30 * 86_400_000).toISOString()
          : null,
    blueBadgeVerified: params.entityType === 'ARTIST',
    isVerifiedPro: true,
    isActive: true,
    lastLoginAtIso: null,
    createdByAdminId: params.adminId,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  memoryPortals.set(record.id, record);

  const sb = getLiveSupabase();
  if (sb) {
    const { error } = await sb.from('partner_portals').insert([
      {
        id: record.id,
        slug: record.slug,
        entity_name: record.entityName,
        entity_type: record.entityType,
        logo_url: record.logoUrl,
        password_hash: record.passwordHash,
        contact_email: record.contactEmail,
        contact_phone: record.contactPhone,
        payout_operator: record.payoutOperator,
        payout_account: record.payoutAccount,
        tax_regime: record.taxRegime,
        royalty_split_pct: record.royaltySplitPct,
        profession_specialty: record.professionSpecialty,
        city: record.city,
        min_rate_fcfa: record.minRateFcfa,
        max_rate_fcfa: record.maxRateFcfa,
        pro_plan_tier: record.proPlanTier,
        pro_plan_expires_at: record.proPlanExpiresAtIso,
        blue_badge_verified: record.blueBadgeVerified,
        is_verified_pro: record.isVerifiedPro,
        is_active: record.isActive,
        created_by_admin_id: record.createdByAdminId,
      },
    ]);
    if (error) {
      return { ok: false, error: `Erreur création portail : ${error.message}` };
    }
  }

  return { ok: true, portal: toPublicPartnerPortal(record) };
}

export async function updatePartnerPortalByAdmin(
  portalId: string,
  updates: {
    newPassword?: string;
    isActive?: boolean;
    royaltySplitPct?: number;
    contactEmail?: string;
    contactPhone?: string;
    proPlanTier?: ProPlanTier;
    blueBadgeVerified?: boolean;
  }
): Promise<PublicPartnerPortal | null> {
  const existing = await findPartnerPortalById(portalId);
  if (!existing) return null;

  const nowIso = new Date().toISOString();
  const nextProTier = updates.proPlanTier ?? existing.proPlanTier;
  const nextProExpires =
    updates.proPlanTier !== undefined
      ? updates.proPlanTier === 'PRO_ANNUAL'
        ? new Date(Date.now() + 365 * 86_400_000).toISOString()
        : updates.proPlanTier === 'PRO_MONTHLY'
          ? new Date(Date.now() + 30 * 86_400_000).toISOString()
          : null
      : existing.proPlanExpiresAtIso;

  const updated: PartnerPortalRecord = {
    ...existing,
    ...(updates.newPassword ? { passwordHash: hashPartnerPassword(updates.newPassword) } : {}),
    ...(typeof updates.isActive === 'boolean' ? { isActive: updates.isActive } : {}),
    ...(typeof updates.royaltySplitPct === 'number'
      ? { royaltySplitPct: updates.royaltySplitPct }
      : {}),
    ...(updates.contactEmail !== undefined ? { contactEmail: updates.contactEmail || null } : {}),
    ...(updates.contactPhone !== undefined ? { contactPhone: updates.contactPhone || null } : {}),
    proPlanTier: nextProTier,
    proPlanExpiresAtIso: nextProExpires,
    blueBadgeVerified:
      typeof updates.blueBadgeVerified === 'boolean'
        ? updates.blueBadgeVerified
        : existing.blueBadgeVerified,
    updatedAtIso: nowIso,
  };
  memoryPortals.set(updated.id, updated);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('partner_portals')
        .update({
          password_hash: updated.passwordHash,
          is_active: updated.isActive,
          royalty_split_pct: updated.royaltySplitPct,
          contact_email: updated.contactEmail,
          contact_phone: updated.contactPhone,
          pro_plan_tier: updated.proPlanTier,
          pro_plan_expires_at: updated.proPlanExpiresAtIso,
          blue_badge_verified: updated.blueBadgeVerified,
          updated_at: nowIso,
        })
        .eq('id', portalId);
    } catch {
      await sb
        .from('partner_portals')
        .update({
          password_hash: updated.passwordHash,
          is_active: updated.isActive,
          royalty_split_pct: updated.royaltySplitPct,
          contact_email: updated.contactEmail,
          contact_phone: updated.contactPhone,
          updated_at: nowIso,
        })
        .eq('id', portalId);
    }
  }

  return toPublicPartnerPortal(updated);
}

export async function activatePartnerProSubscription(params: {
  portalId: string;
  tier: 'PRO_MONTHLY' | 'PRO_ANNUAL';
}): Promise<
  | {
      ok: true;
      portal: PublicPartnerPortal;
      chargedFcfa: number;
      expiresAtIso: string;
    }
  | { ok: false; error: string }
> {
  const existing = await findPartnerPortalById(params.portalId);
  if (!existing) return { ok: false, error: 'Portail introuvable.' };

  const segment = resolveProSegmentForEntityType(existing.entityType);
  const spec = PRO_PLAN_OFFERS[segment];
  const durationDays = params.tier === 'PRO_ANNUAL' ? 365 : 30;
  const chargedFcfa = params.tier === 'PRO_ANNUAL' ? spec.annualPriceFcfa : spec.monthlyPriceFcfa;
  const nowIso = new Date().toISOString();
  const expiresAtIso = new Date(Date.now() + durationDays * 86_400_000).toISOString();

  const updated: PartnerPortalRecord = {
    ...existing,
    proPlanTier: params.tier,
    proPlanExpiresAtIso: expiresAtIso,
    updatedAtIso: nowIso,
  };
  memoryPortals.set(updated.id, updated);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('partner_portals')
        .update({
          pro_plan_tier: updated.proPlanTier,
          pro_plan_expires_at: updated.proPlanExpiresAtIso,
          updated_at: nowIso,
        })
        .eq('id', updated.id);
    } catch {
      // Fallback mémoire garanti
    }
  }

  return {
    ok: true,
    portal: toPublicPartnerPortal(updated),
    chargedFcfa,
    expiresAtIso,
  };
}

export async function authenticatePartnerPortal(
  slug: string,
  password: string
): Promise<
  | { ok: true; token: string; portal: PublicPartnerPortal }
  | { ok: false; code: 'NOT_FOUND' | 'DISABLED' | 'INVALID_PASSWORD'; error: string }
> {
  const portal = await findPartnerPortalBySlug(slug);
  if (!portal) {
    return { ok: false, code: 'NOT_FOUND', error: 'Portail Artiste/Label introuvable.' };
  }
  if (!portal.isActive) {
    return {
      ok: false,
      code: 'DISABLED',
      error: 'Ce portail est actuellement désactivé par l’administration DROP.',
    };
  }
  if (!verifyPartnerPassword(password, portal.passwordHash)) {
    return { ok: false, code: 'INVALID_PASSWORD', error: 'Mot de passe incorrect.' };
  }

  const nowIso = new Date().toISOString();
  portal.lastLoginAtIso = nowIso;
  memoryPortals.set(portal.id, portal);

  const sb = getLiveSupabase();
  if (sb) {
    await sb
      .from('partner_portals')
      .update({ last_login_at: nowIso })
      .eq('id', portal.id);
  }

  return {
    ok: true,
    token: issuePartnerSessionToken(portal),
    portal: toPublicPartnerPortal(portal),
  };
}

export async function listPartnerSubmissions(
  portalId?: string
): Promise<PartnerTrackSubmissionRecord[]> {
  const byId = new Map<string, PartnerTrackSubmissionRecord>();
  const sb = getLiveSupabase();
  if (sb) {
    try {
      let query = sb
        .from('partner_track_submissions')
        .select('*')
        .order('submitted_at', { ascending: false })
        .limit(100);
      if (portalId) query = query.eq('portal_id', portalId);
      const { data } = await query;
      if (Array.isArray(data)) {
        for (const row of data) {
          const mapped = mapSubmissionRow(row as Record<string, unknown>);
          byId.set(mapped.id, mapped);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }
  for (const sub of memorySubmissions.values()) {
    if ((!portalId || sub.portalId === portalId) && !byId.has(sub.id)) {
      byId.set(sub.id, sub);
    }
  }
  return Array.from(byId.values()).sort((a, b) => {
    // Les soumissions des abonnés Pro passent toujours en priorité dans la file d'attente Admin
    if (a.status === 'PENDING_REVIEW' && b.status === 'PENDING_REVIEW') {
      if (b.isPriorityQueue !== a.isPriorityQueue) {
        return b.isPriorityQueue ? 1 : -1;
      }
    }
    return Date.parse(b.submittedAtIso) - Date.parse(a.submittedAtIso);
  });
}

export async function submitPartnerTrack(
  portal: PartnerPortalRecord,
  input: Omit<
    PartnerTrackSubmissionRecord,
    | 'id'
    | 'portalId'
    | 'isPriorityQueue'
    | 'status'
    | 'adminReviewNote'
    | 'publishedTrackId'
    | 'reviewedByAdminId'
    | 'submittedAtIso'
    | 'reviewedAtIso'
  >
): Promise<PartnerTrackSubmissionRecord> {
  const nowIso = new Date().toISOString();
  const isPriorityQueue = isPartnerProActive(portal);
  const submission: PartnerTrackSubmissionRecord = {
    ...input,
    id: `sub-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`,
    portalId: portal.id,
    isPriorityQueue,
    status: 'PENDING_REVIEW',
    adminReviewNote: null,
    publishedTrackId: null,
    reviewedByAdminId: null,
    submittedAtIso: nowIso,
    reviewedAtIso: null,
  };

  memorySubmissions.set(submission.id, submission);

  const sb = getLiveSupabase();
  if (sb) {
    await sb.from('partner_track_submissions').insert([
      {
        id: submission.id,
        portal_id: submission.portalId,
        title: submission.title,
        artist: submission.artist,
        featuring_artists: submission.featuringArtists,
        featuring_split_mode: submission.featuringSplitMode,
        album: submission.album,
        category: submission.category,
        label_name: submission.labelName,
        copyright_text: submission.copyrightText,
        beatmaker_name: submission.beatmakerName,
        sound_engineer_name: submission.soundEngineerName,
        recording_engineer_name: submission.recordingEngineerName,
        mixing_engineer_name: submission.mixingEngineerName,
        mastering_engineer_name: submission.masteringEngineerName,
        lyricist_name: submission.lyricistName,
        is_external_lyricist: submission.isExternalLyricist,
        is_instrumental: submission.isInstrumental,
        audio_url: submission.audioUrl,
        cover_url: submission.coverUrl,
        audio_codec: submission.audioCodec,
        lufs_master_level: submission.lufsMasterLevel,
        duration: submission.duration,
        drop_start: submission.dropStart,
        drop_duration: submission.dropDuration,
        bpm: submission.bpm,
        musical_key: submission.musicalKey,
        lyrics: submission.lyrics,
        release_date_target: submission.releaseDateTarget,
        artist_notes: submission.artistNotes,
        is_priority_queue: submission.isPriorityQueue,
        status: submission.status,
      },
    ]);
  }

  return submission;
}

export async function reviewPartnerSubmissionByAdmin(params: {
  submissionId: string;
  adminId: string;
  decision: 'APPROVE_PUBLISH' | 'REQUEST_CHANGES' | 'REJECT';
  reviewNote?: string;
  publishedTrackId?: string;
  masterAudioUrl?: string;
  audioVariants?: {
    lossless?: string;
    opus192?: string;
    opus128?: string;
    opus64?: string;
  };
  onPublishToCatalog: (track: Track) => Promise<void>;
}): Promise<{ ok: true; submission: PartnerTrackSubmissionRecord } | { ok: false; error: string }> {
  const all = await listPartnerSubmissions();
  const target = all.find((s) => s.id === params.submissionId);
  if (!target) {
    return { ok: false, error: 'Soumission introuvable.' };
  }

  const nowIso = new Date().toISOString();
  let publishedTrackId = target.publishedTrackId;
  const nextStatus: PartnerSubmissionStatus =
    params.decision === 'APPROVE_PUBLISH'
      ? 'APPROVED_PUBLISHED'
      : params.decision === 'REQUEST_CHANGES'
        ? 'CHANGES_REQUESTED'
        : 'REJECTED';

  if (params.decision === 'APPROVE_PUBLISH' && !publishedTrackId) {
    publishedTrackId = params.publishedTrackId || `t-${Date.now()}`;
    const resolvedMasterUrl = params.masterAudioUrl || target.audioUrl;
    const resolvedVariants = {
      lossless: params.audioVariants?.lossless || resolvedMasterUrl,
      opus192: params.audioVariants?.opus192 || resolvedMasterUrl,
      opus128: params.audioVariants?.opus128 || resolvedMasterUrl,
      opus64: params.audioVariants?.opus64 || resolvedMasterUrl,
    };
    const publishedTrack: Track = {
      id: publishedTrackId,
      title: target.title,
      artist: target.artist,
      featuringArtists: target.featuringArtists,
      featuringSplitMode: target.featuringSplitMode,
      album: target.album,
      category: target.category,
      labelName: target.labelName,
      copyrightText: target.copyrightText || `Copyright ${new Date().getFullYear()} ${target.labelName}. Tous droits réservés`,
      beatmakerName: target.beatmakerName,
      soundEngineerName: target.soundEngineerName,
      recordingEngineerName: target.recordingEngineerName || target.soundEngineerName,
      mixingEngineerName: target.mixingEngineerName || target.soundEngineerName,
      masteringEngineerName: target.masteringEngineerName || target.soundEngineerName,
      lyricistName: target.lyricistName || target.artist,
      isExternalLyricist: target.isExternalLyricist,
      isInstrumental: target.isInstrumental,
      audioCodec: target.audioCodec,
      masterAudioUrl: resolvedMasterUrl,
      masterFormat: target.audioCodec,
      audioVariants: resolvedVariants,
      lufsMasterLevel: target.lufsMasterLevel,
      cover: target.coverUrl,
      artworkType: 'creative_yellow',
      ambientPrimary: '#f59e0b',
      ambientSecondary: '#de1b34',
      duration: target.duration,
      dropStart: target.dropStart,
      dropDuration: target.dropDuration,
      baseFreq: target.bpm,
      bpm: target.bpm,
      audioUrl: resolvedVariants.opus128 || target.audioUrl,
      realPlays: 0,
      lastActivityAgo: 'Nouvelle sortie',
      totalListenSeconds: 0,
      listenSessions: 0,
      avgRetentionPct: 0,
      retention30sPct: 0,
      algoPoints: 0,
      likesCount: 0,
      loopPlaysCount: 0,
      recommendationsCount: 0,
      lyricsOpensCount: 0,
      lyricsSharesCount: 0,
      longevityDays: 0,
      consecutiveLoops: 0,
      baselineRank: 0,
      waveformPeaks: [],
      dropContentId: `CID-${publishedTrackId}`,
      isBeatDownloadable: false,
      lyrics: target.lyrics,
      releaseStatus: 'PUBLISHED',
    };
    await params.onPublishToCatalog(publishedTrack);
  }

  const updated: PartnerTrackSubmissionRecord = {
    ...target,
    status: nextStatus,
    adminReviewNote: params.reviewNote?.trim() || null,
    publishedTrackId,
    reviewedByAdminId: params.adminId,
    reviewedAtIso: nowIso,
  };
  memorySubmissions.set(updated.id, updated);

  const sb = getLiveSupabase();
  if (sb) {
    await sb
      .from('partner_track_submissions')
      .update({
        status: updated.status,
        admin_review_note: updated.adminReviewNote,
        published_track_id: updated.publishedTrackId,
        reviewed_by_admin_id: updated.reviewedByAdminId,
        reviewed_at: updated.reviewedAtIso,
      })
      .eq('id', updated.id);
  }

  return { ok: true, submission: updated };
}

export async function listPartnerMessages(
  portalId: string
): Promise<PartnerSupportMessageRecord[]> {
  const byId = new Map<string, PartnerSupportMessageRecord>();
  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('partner_support_messages')
        .select('*')
        .eq('portal_id', portalId)
        .order('created_at', { ascending: true })
        .limit(200);
      if (Array.isArray(data)) {
        for (const row of data) {
          const mapped = mapMessageRow(row as Record<string, unknown>);
          byId.set(mapped.id, mapped);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }
  for (const m of memoryMessages) {
    if (m.portalId === portalId && !byId.has(m.id)) {
      byId.set(m.id, m);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => Date.parse(a.createdAtIso) - Date.parse(b.createdAtIso)
  );
}

export async function sendPartnerSupportMessage(params: {
  portalId: string;
  senderRole: 'PARTNER' | 'ADMIN';
  senderName: string;
  category?: string;
  messageText: string;
}): Promise<PartnerSupportMessageRecord> {
  const nowIso = new Date().toISOString();
  const msg: PartnerSupportMessageRecord = {
    id: `pmsg-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`,
    portalId: params.portalId,
    senderRole: params.senderRole,
    senderName: params.senderName.trim(),
    category: params.category || 'GENERAL',
    messageText: params.messageText.trim(),
    readByAdmin: params.senderRole === 'ADMIN',
    readByPartner: params.senderRole === 'PARTNER',
    createdAtIso: nowIso,
  };
  memoryMessages.push(msg);

  const sb = getLiveSupabase();
  if (sb) {
    await sb.from('partner_support_messages').insert([
      {
        id: msg.id,
        portal_id: msg.portalId,
        sender_role: msg.senderRole,
        sender_name: msg.senderName,
        category: msg.category,
        message_text: msg.messageText,
        read_by_admin: msg.readByAdmin,
        read_by_partner: msg.readByPartner,
      },
    ]);
  }
  return msg;
}

export async function listPartnerPayouts(
  portalId: string
): Promise<PartnerPayoutRequestRecord[]> {
  const byId = new Map<string, PartnerPayoutRequestRecord>();
  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('partner_payout_requests')
        .select('*')
        .eq('portal_id', portalId)
        .order('requested_at', { ascending: false });
      if (Array.isArray(data)) {
        for (const row of data) {
          const mapped = mapPayoutRow(row as Record<string, unknown>);
          byId.set(mapped.id, mapped);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }
  for (const p of memoryPayouts.values()) {
    if (p.portalId === portalId && !byId.has(p.id)) {
      byId.set(p.id, p);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => Date.parse(b.requestedAtIso) - Date.parse(a.requestedAtIso)
  );
}

export async function createPartnerPayoutRequest(params: {
  portal: PartnerPortalRecord;
  amountFcfa: number;
  payoutOperator: string;
  payoutAccount: string;
  availableBalanceFcfa: number;
}): Promise<{ ok: true; payout: PartnerPayoutRequestRecord } | { ok: false; error: string }> {
  if (params.amountFcfa < 1000) {
    return { ok: false, error: 'Le montant minimum de retrait est de 1 000 FCFA.' };
  }
  if (params.amountFcfa > params.availableBalanceFcfa) {
    return {
      ok: false,
      error: `Solde insuffisant (${params.availableBalanceFcfa.toLocaleString('fr-FR')} FCFA disponibles).`,
    };
  }

  const nowIso = new Date().toISOString();
  const payout: PartnerPayoutRequestRecord = {
    id: `pay-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`,
    portalId: params.portal.id,
    amountFcfa: Math.round(params.amountFcfa),
    payoutOperator: params.payoutOperator,
    payoutAccount: params.payoutAccount.trim(),
    status: 'PENDING',
    adminNote: null,
    requestedAtIso: nowIso,
    processedAtIso: null,
  };
  memoryPayouts.set(payout.id, payout);

  const sb = getLiveSupabase();
  if (sb) {
    await sb.from('partner_payout_requests').insert([
      {
        id: payout.id,
        portal_id: payout.portalId,
        amount_fcfa: payout.amountFcfa,
        payout_operator: payout.payoutOperator,
        payout_account: payout.payoutAccount,
        status: payout.status,
      },
    ]);
  }
  return { ok: true, payout };
}

export async function updatePartnerOwnSettings(
  portalId: string,
  updates: {
    contactEmail?: string;
    contactPhone?: string;
    payoutOperator?: string;
    payoutAccount?: string;
    taxRegime?: string;
    bio?: string;
    professionSpecialty?: string;
    city?: string;
    availabilityStatus?: PartnerAvailabilityStatus;
    minRateFcfa?: number;
    maxRateFcfa?: number;
    pricingPackages?: PartnerPricingPackage[];
    commercialTerms?: ProCommercialTermsConfig;
    legalProfile?: ProLegalProfile;
    termsAndConditions?: string;
    equipmentAndSkills?: string[];
    portfolioHighlights?: string[];
    currentPassword?: string;
    newPassword?: string;
  }
): Promise<{ ok: true; portal: PublicPartnerPortal } | { ok: false; error: string }> {
  const existing = await findPartnerPortalById(portalId);
  if (!existing) return { ok: false, error: 'Portail introuvable.' };

  let nextHash = existing.passwordHash;
  if (updates.newPassword) {
    if (
      !updates.currentPassword ||
      !verifyPartnerPassword(updates.currentPassword, existing.passwordHash)
    ) {
      return { ok: false, error: 'Mot de passe actuel incorrect.' };
    }
    nextHash = hashPartnerPassword(updates.newPassword);
  }

  const nowIso = new Date().toISOString();
  const updated: PartnerPortalRecord = {
    ...existing,
    passwordHash: nextHash,
    contactEmail:
      updates.contactEmail !== undefined ? updates.contactEmail || null : existing.contactEmail,
    contactPhone:
      updates.contactPhone !== undefined ? updates.contactPhone || null : existing.contactPhone,
    payoutOperator: updates.payoutOperator || existing.payoutOperator,
    payoutAccount:
      updates.payoutAccount !== undefined ? updates.payoutAccount || null : existing.payoutAccount,
    taxRegime: updates.taxRegime || existing.taxRegime,
    bio: updates.bio !== undefined ? updates.bio || null : existing.bio,
    professionSpecialty:
      updates.professionSpecialty !== undefined
        ? updates.professionSpecialty.trim()
        : existing.professionSpecialty,
    city: updates.city !== undefined ? updates.city.trim() || 'Libreville, Gabon' : existing.city,
    availabilityStatus: updates.availabilityStatus ?? existing.availabilityStatus,
    minRateFcfa:
      updates.minRateFcfa !== undefined
        ? Math.max(0, Math.floor(updates.minRateFcfa))
        : existing.minRateFcfa,
    maxRateFcfa:
      updates.maxRateFcfa !== undefined
        ? Math.max(0, Math.floor(updates.maxRateFcfa))
        : existing.maxRateFcfa,
    pricingPackages:
      updates.pricingPackages !== undefined
        ? normalizePricingPackages(updates.pricingPackages)
        : existing.pricingPackages,
    commercialTerms:
      updates.commercialTerms !== undefined
        ? normalizeCommercialTerms(updates.commercialTerms)
        : existing.commercialTerms,
    legalProfile:
      updates.legalProfile !== undefined
        ? {
            ...normalizeLegalProfile(updates.legalProfile),
            updatedAtIso: nowIso,
          }
        : existing.legalProfile,
    termsAndConditions:
      updates.termsAndConditions !== undefined
        ? updates.termsAndConditions.trim()
        : existing.termsAndConditions,
    equipmentAndSkills: updates.equipmentAndSkills ?? existing.equipmentAndSkills,
    portfolioHighlights: updates.portfolioHighlights ?? existing.portfolioHighlights,
    updatedAtIso: nowIso,
  };
  memoryPortals.set(updated.id, updated);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('partner_portals')
        .update({
          password_hash: updated.passwordHash,
          contact_email: updated.contactEmail,
          contact_phone: updated.contactPhone,
          payout_operator: updated.payoutOperator,
          payout_account: updated.payoutAccount,
          tax_regime: updated.taxRegime,
          bio: updated.bio,
          profession_specialty: updated.professionSpecialty,
          city: updated.city,
          availability_status: updated.availabilityStatus,
          min_rate_fcfa: updated.minRateFcfa,
          max_rate_fcfa: updated.maxRateFcfa,
          pricing_packages: updated.pricingPackages,
          commercial_terms_json: updated.commercialTerms,
          legal_profile_json: updated.legalProfile,
          terms_and_conditions: updated.termsAndConditions,
          equipment_and_skills: updated.equipmentAndSkills,
          portfolio_highlights: updated.portfolioHighlights,
          updated_at: nowIso,
        })
        .eq('id', portalId);
    } catch {
      // Fallback si colonnes 0014 pas encore appliquées sur l'instance distante
      await sb
        .from('partner_portals')
        .update({
          password_hash: updated.passwordHash,
          contact_email: updated.contactEmail,
          contact_phone: updated.contactPhone,
          payout_operator: updated.payoutOperator,
          payout_account: updated.payoutAccount,
          tax_regime: updated.taxRegime,
          bio: updated.bio,
          updated_at: nowIso,
        })
        .eq('id', portalId);
    }
  }
  return { ok: true, portal: toPublicPartnerPortal(updated) };
}

export async function listAllActivePortalsPublic(): Promise<PublicPartnerPortal[]> {
  const byId = new Map<string, PartnerPortalRecord>();
  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('partner_portals')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false });
      if (Array.isArray(data)) {
        for (const row of data) {
          const mapped = mapPortalRow(row as Record<string, unknown>);
          byId.set(mapped.id, mapped);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }
  for (const p of memoryPortals.values()) {
    if (p.isActive && !byId.has(p.id)) {
      byId.set(p.id, p);
    }
  }
  return Array.from(byId.values()).map(toPublicPartnerPortal);
}

export async function listAllPartnerPortalsForAdmin(): Promise<
  (PublicPartnerPortal & { pendingSubmissionsCount: number; unreadMessagesCount: number })[]
> {
  const byId = new Map<string, PartnerPortalRecord>();
  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('partner_portals')
        .select('*')
        .order('created_at', { ascending: false });
      if (Array.isArray(data)) {
        for (const row of data) {
          const mapped = mapPortalRow(row as Record<string, unknown>);
          byId.set(mapped.id, mapped);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }
  for (const p of memoryPortals.values()) {
    if (!byId.has(p.id)) byId.set(p.id, p);
  }

  const allSubs = await listPartnerSubmissions();
  const results: (PublicPartnerPortal & {
    pendingSubmissionsCount: number;
    unreadMessagesCount: number;
  })[] = [];
  for (const portal of byId.values()) {
    const msgs = await listPartnerMessages(portal.id);
    const pendingSubs = allSubs.filter(
      (s) => s.portalId === portal.id && s.status === 'PENDING_REVIEW'
    ).length;
    const unreadMsgs = msgs.filter(
      (m) => m.senderRole === 'PARTNER' && !m.readByAdmin
    ).length;
    results.push({
      ...toPublicPartnerPortal(portal),
      pendingSubmissionsCount: pendingSubs,
      unreadMessagesCount: unreadMsgs,
    });
  }
  return results;
}

export async function buildPartnerDashboardPayload(
  portal: PartnerPortalRecord,
  catalogAlbums: AlbumNode[]
) {
  const entityLower = portal.entityName.trim().toLowerCase();
  const allTracks = catalogAlbums.flatMap((a) => a.tracks || []);

  // Associe toutes les œuvres réelles de l'Artiste, du Label ou de la Maison de Disque
  const matchingTracks = allTracks.filter((t) => {
    const artistMatch = (t.artist || '').trim().toLowerCase() === entityLower;
    const featMatch = (t.featuringArtists || []).some(
      (f) => f.trim().toLowerCase() === entityLower
    );
    const labelMatch = (t.labelName || '').trim().toLowerCase() === entityLower;
    if (portal.entityType === 'ARTIST') {
      return artistMatch || featMatch;
    }
    return labelMatch || artistMatch;
  });

  // Récupère les écoutes hors-ligne validées en base pour ces œuvres
  const offlinePlaysByTrack = new Map<string, number>();
  const sb = getLiveSupabase();
  if (sb && matchingTracks.length > 0) {
    try {
      const trackIds = matchingTracks.map((t) => t.id);
      const { data } = await sb
        .from('validated_offline_streams')
        .select('track_id')
        .in('track_id', trackIds)
        .eq('validation_status', 'VALIDATED');
      if (Array.isArray(data)) {
        for (const row of data) {
          const tid = String((row as { track_id: unknown }).track_id);
          offlinePlaysByTrack.set(tid, (offlinePlaysByTrack.get(tid) || 0) + 1);
        }
      }
    } catch {
      // Non bloquant
    }
  }

  const splitRatio = Math.max(0, Math.min(1, portal.royaltySplitPct / 100));

  const trackBreakdown = matchingTracks.map((t) => {
    const plays = Math.max(0, Number(t.realPlays || 0));
    const offlinePlays = offlinePlaysByTrack.get(t.id) || 0;
    const grossFcfa = Math.round(plays * FCFA_PER_VALIDATED_STREAM);
    const netPartnerFcfa = Math.round(grossFcfa * splitRatio);
    return {
      id: t.id,
      title: t.title,
      artist: t.artist,
      featuringArtists: t.featuringArtists || [],
      album: t.album,
      category: t.category,
      labelName: t.labelName,
      cover: t.cover,
      audioUrl: t.audioUrl,
      duration: t.duration,
      dropStart: t.dropStart,
      dropDuration: t.dropDuration,
      bpm: t.bpm || 120,
      lufsMasterLevel: t.lufsMasterLevel ?? -14,
      audioCodec: t.audioCodec || 'OPUS',
      beatmakerName: t.beatmakerName,
      soundEngineerName: t.soundEngineerName,
      lyricistName: t.lyricistName || t.artist,
      dropContentId: t.dropContentId || `CID-${t.id}`,
      realPlays: plays,
      offlineValidatedPlays: offlinePlays,
      likesCount: Math.max(0, Number(t.likesCount || 0)),
      loopPlaysCount: Math.max(0, Number(t.loopPlaysCount || 0)),
      recommendationsCount: Math.max(0, Number(t.recommendationsCount || 0)),
      totalListenSeconds: Math.max(0, Number(t.totalListenSeconds || 0)),
      avgRetentionPct: Math.max(0, Number(t.avgRetentionPct || 0)),
      grossRevenueFcfa: grossFcfa,
      netPartnerRevenueFcfa: netPartnerFcfa,
    };
  });

  const totalValidatedStreams = trackBreakdown.reduce((s, t) => s + t.realPlays, 0);
  const totalOfflineValidatedStreams = trackBreakdown.reduce(
    (s, t) => s + t.offlineValidatedPlays,
    0
  );
  const totalLikes = trackBreakdown.reduce((s, t) => s + t.likesCount, 0);
  const totalLoops = trackBreakdown.reduce((s, t) => s + t.loopPlaysCount, 0);
  const totalRecommendations = trackBreakdown.reduce(
    (s, t) => s + t.recommendationsCount,
    0
  );
  const totalListenSeconds = trackBreakdown.reduce(
    (s, t) => s + t.totalListenSeconds,
    0
  );
  const avgRetentionPct =
    trackBreakdown.length > 0
      ? Math.round(
          trackBreakdown.reduce((s, t) => s + t.avgRetentionPct, 0) /
            trackBreakdown.length
        )
      : 0;
  const estimatedGrossRevenueFcfa = trackBreakdown.reduce(
    (s, t) => s + t.grossRevenueFcfa,
    0
  );
  const estimatedNetRoyaltiesFcfa = trackBreakdown.reduce(
    (s, t) => s + t.netPartnerRevenueFcfa,
    0
  );

  const [submissions, messages, payouts, realtimeAnalytics]: [
    PartnerTrackSubmissionRecord[],
    PartnerSupportMessageRecord[],
    PartnerPayoutRequestRecord[],
    AggregatedRealtimeAnalytics,
  ] = await Promise.all([
    listPartnerSubmissions(portal.id),
    listPartnerMessages(portal.id),
    listPartnerPayouts(portal.id),
    computeAggregatedRealtimeAnalytics(
      matchingTracks.map((t) => ({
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

  const withdrawnFcfa = payouts
    .filter((p) => p.status !== 'REJECTED')
    .reduce((s, p) => s + p.amountFcfa, 0);
  const availableBalanceFcfa = Math.max(0, estimatedNetRoyaltiesFcfa - withdrawnFcfa);

  // Seuils certification DROP
  const nextCertThreshold =
    totalValidatedStreams >= 1_500_000
      ? 1_500_000
      : totalValidatedStreams >= 750_000
        ? 1_500_000
        : totalValidatedStreams >= 300_000
          ? 750_000
          : 300_000;
  const nextCertName =
    totalValidatedStreams >= 1_500_000
      ? 'Disque de Diamant Atteint'
      : totalValidatedStreams >= 750_000
        ? 'Disque de Diamant (1,5M)'
        : totalValidatedStreams >= 300_000
          ? 'Disque de Platine (750K)'
          : 'Disque d’Or (300K)';

  const isProActive = isPartnerProActive(portal);
  const proSegment = resolveProSegmentForEntityType(portal.entityType);
  const proOfferSpec = PRO_PLAN_OFFERS[proSegment];

  return {
    portal: toPublicPartnerPortal(portal),
    subscription: {
      proPlanTier: portal.proPlanTier,
      isProActive,
      proPlanExpiresAtIso: portal.proPlanExpiresAtIso,
      hasProDBadge: isProActive,
      hasBlueBadge: portal.entityType === 'ARTIST' || portal.blueBadgeVerified,
      offer: proOfferSpec,
    },
    kpis: {
      publishedTracksCount: trackBreakdown.length,
      pendingSubmissionsCount: submissions.filter(
        (s) => s.status === 'PENDING_REVIEW' || s.status === 'IN_REVIEW'
      ).length,
      totalValidatedStreams,
      totalOfflineValidatedStreams,
      totalLikes,
      totalLoops,
      totalRecommendations,
      totalListenSeconds,
      avgRetentionPct,
      estimatedGrossRevenueFcfa,
      estimatedNetRoyaltiesFcfa,
      withdrawnFcfa,
      availableBalanceFcfa,
      rateFcfaPerStream: FCFA_PER_VALIDATED_STREAM,
      nextCertName,
      nextCertThreshold,
      nextCertProgressPct: Math.min(
        100,
        Math.round((totalValidatedStreams / nextCertThreshold) * 1000) / 10
      ),
    },
    realtimeAnalytics: isProActive ? realtimeAnalytics : null,
    tracks: trackBreakdown,
    submissions,
    messages,
    payouts,
  };
}

const MAX_PARTNER_LOGO_BYTES = 340 * 1024; // 340 Ko max pour un logo 512x512 WebP/AVIF

function detectCompressedLogoFormat(bytes: Buffer): { mime: 'image/webp' | 'image/avif'; ext: 'webp' | 'avif' } | null {
  if (bytes.length < 12) return null;
  // RIFF....WEBP
  const isWebp =
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;
  if (isWebp) return { mime: 'image/webp', ext: 'webp' };

  // ISO BMFF ftyp box with avif/avis brand
  const isFtyp = bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70;
  if (isFtyp) {
    const head = bytes.subarray(8, Math.min(bytes.length, 32)).toString('ascii');
    if (head.includes('avif') || head.includes('avis')) {
      return { mime: 'image/avif', ext: 'avif' };
    }
  }
  return null;
}

export async function storeValidatedPartnerLogo(
  portalId: string,
  logoDataUrl: string
): Promise<{ ok: true; logoUrl: string } | { ok: false; error: string }> {
  const trimmed = logoDataUrl.trim();
  const match = /^data:image\/(webp|avif);base64,([A-Za-z0-9+/=]+)$/.exec(trimmed);
  if (!match) {
    return {
      ok: false,
      error: 'Format de logo invalide : conversion WebP ou AVIF (512×512) requise.',
    };
  }
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length === 0 || bytes.length > MAX_PARTNER_LOGO_BYTES) {
    return {
      ok: false,
      error: 'Logo trop volumineux (max 340 Ko après compression 512×512 WebP/AVIF).',
    };
  }
  const detected = detectCompressedLogoFormat(bytes);
  if (!detected) {
    return {
      ok: false,
      error: 'Signature binaire du logo non conforme (WebP ou AVIF authentique exigé).',
    };
  }

  const sbAdmin = process.env.VITEST === 'true' || process.env.NODE_ENV === 'test' ? null : getServerSupabaseAdmin();
  if (sbAdmin) {
    try {
      const storagePath = `partner-logos/${portalId.replace(/[^a-zA-Z0-9_-]/g, '')}-${Date.now()}.${detected.ext}`;
      const { error } = await sbAdmin.storage.from('covers').upload(storagePath, bytes, {
        contentType: detected.mime,
        upsert: true,
        cacheControl: '31536000',
      });
      if (!error) {
        const { data: pub } = sbAdmin.storage.from('covers').getPublicUrl(storagePath);
        if (pub?.publicUrl) {
          return { ok: true, logoUrl: pub.publicUrl };
        }
      }
    } catch {
      // Fallback sécurisé sur data URL WebP compressé (~20-50 Ko)
    }
  }

  return { ok: true, logoUrl: `data:${detected.mime};base64,${bytes.toString('base64')}` };
}

export async function updatePartnerPortalLogo(
  portalId: string,
  logoDataUrl: string | null
): Promise<{ ok: true; portal: PublicPartnerPortal } | { ok: false; error: string }> {
  const existing = await findPartnerPortalById(portalId);
  if (!existing) return { ok: false, error: 'Portail introuvable.' };

  let nextLogoUrl: string | null = null;
  if (logoDataUrl && logoDataUrl.trim()) {
    const stored = await storeValidatedPartnerLogo(portalId, logoDataUrl);
    if (!stored.ok) return stored;
    nextLogoUrl = stored.logoUrl;
  }

  const nowIso = new Date().toISOString();
  const updated: PartnerPortalRecord = {
    ...existing,
    logoUrl: nextLogoUrl,
    updatedAtIso: nowIso,
  };
  memoryPortals.set(updated.id, updated);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('partner_portals')
        .update({ logo_url: nextLogoUrl, updated_at: nowIso })
        .eq('id', portalId);
    } catch {
      // Colonne optionnelle si migration 0023 pas encore collée
    }
  }

  return { ok: true, portal: toPublicPartnerPortal(updated) };
}

function mapPasswordResetRow(row: Record<string, unknown>): PartnerPasswordResetRequestRecord {
  const rawStatus = String(row.status || 'PENDING');
  const status: PartnerPasswordResetRequestRecord['status'] =
    rawStatus === 'RESOLVED' || rawStatus === 'DISMISSED' ? rawStatus : 'PENDING';
  return {
    id: String(row.id),
    portalId: String(row.portal_id),
    portalSlug: String(row.portal_slug),
    entityName: String(row.entity_name || ''),
    requesterContact: String(row.requester_contact || ''),
    reasonNote: String(row.reason_note || ''),
    status,
    resolvedByAdminId:
      typeof row.resolved_by_admin_id === 'string' ? row.resolved_by_admin_id : null,
    adminNote: typeof row.admin_note === 'string' ? row.admin_note : null,
    createdAtIso: String(row.created_at || new Date().toISOString()),
    resolvedAtIso: typeof row.resolved_at === 'string' ? row.resolved_at : null,
  };
}

export async function submitPartnerPasswordResetRequest(params: {
  slug: string;
  requesterContact: string;
  reasonNote?: string;
}): Promise<{ ok: true; requestId: string; matchedPortal: boolean }> {
  const cleanContact = params.requesterContact.trim().slice(0, 140);
  const cleanReason = (params.reasonNote || '').trim().slice(0, 400);
  const portal = await findPartnerPortalBySlug(params.slug);
  const reqId = `prst-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;

  if (!portal) {
    // Anti-énumération : on renvoie un identifiant neutre sans révéler si le portail existe
    return { ok: true, requestId: reqId, matchedPortal: false };
  }

  const record: PartnerPasswordResetRequestRecord = {
    id: reqId,
    portalId: portal.id,
    portalSlug: portal.slug,
    entityName: portal.entityName,
    requesterContact: cleanContact,
    reasonNote: cleanReason,
    status: 'PENDING',
    resolvedByAdminId: null,
    adminNote: null,
    createdAtIso: new Date().toISOString(),
    resolvedAtIso: null,
  };
  memoryPasswordResetRequests.set(record.id, record);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb.from('partner_password_reset_requests').insert([
        {
          id: record.id,
          portal_id: record.portalId,
          portal_slug: record.portalSlug,
          entity_name: record.entityName,
          requester_contact: record.requesterContact,
          reason_note: record.reasonNote,
          status: record.status,
        },
      ]);
    } catch {
      // Fallback mémoire garanti
    }
  }

  return { ok: true, requestId: record.id, matchedPortal: true };
}

export async function listPartnerPasswordResetRequests(): Promise<PartnerPasswordResetRequestRecord[]> {
  const byId = new Map<string, PartnerPasswordResetRequestRecord>();
  for (const r of memoryPasswordResetRequests.values()) {
    byId.set(r.id, r);
  }
  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('partner_password_reset_requests')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      if (Array.isArray(data)) {
        for (const row of data) {
          const mapped = mapPasswordResetRow(row as Record<string, unknown>);
          byId.set(mapped.id, mapped);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }
  return Array.from(byId.values()).sort((a, b) => {
    if (a.status === 'PENDING' && b.status !== 'PENDING') return -1;
    if (a.status !== 'PENDING' && b.status === 'PENDING') return 1;
    return Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso);
  });
}

export async function resolvePartnerPasswordResetRequest(params: {
  requestId: string;
  adminId: string;
  status: 'RESOLVED' | 'DISMISSED';
  newPassword?: string;
  adminNote?: string;
}): Promise<{ ok: true; request: PartnerPasswordResetRequestRecord } | { ok: false; error: string }> {
  const all = await listPartnerPasswordResetRequests();
  const existing = all.find((r) => r.id === params.requestId);
  if (!existing) return { ok: false, error: 'Demande de réinitialisation introuvable.' };

  if (params.status === 'RESOLVED' && params.newPassword && params.newPassword.trim().length >= 8) {
    await updatePartnerPortalByAdmin(existing.portalId, {
      newPassword: params.newPassword.trim(),
    });
  }

  const nowIso = new Date().toISOString();
  const updated: PartnerPasswordResetRequestRecord = {
    ...existing,
    status: params.status,
    resolvedByAdminId: params.adminId,
    adminNote: params.adminNote?.trim().slice(0, 300) || null,
    resolvedAtIso: nowIso,
  };
  memoryPasswordResetRequests.set(updated.id, updated);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('partner_password_reset_requests')
        .update({
          status: updated.status,
          resolved_by_admin_id: updated.resolvedByAdminId,
          admin_note: updated.adminNote,
          resolved_at: nowIso,
        })
        .eq('id', updated.id);
    } catch {
      // Fallback mémoire
    }
  }

  return { ok: true, request: updated };
}
