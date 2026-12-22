import crypto from 'node:crypto';
import { getServerSupabaseAdmin } from '../../src/services/cloud/serverSupabaseBridge.js';
import {
  findPartnerPortalById,
  isPartnerProActive,
  listAllActivePortalsPublic,
  toPublicPartnerPortal,
  type PartnerEntityType,
  type PublicPartnerPortal,
} from './partnerPortal.service.js';
import {
  createProCollaborationProposal,
  PRO_PROFESSION_LABELS,
} from './proCollaborationNetwork.service.js';
import { publishPartnerLiveEvent } from './partnerRealtimeBus.service.js';
import { appendPortalDossierEvent } from './portalAuditDossier.service.js';

function buildActiveProPortalIdSet(portals: PublicPartnerPortal[]): Set<string> {
  return new Set(portals.filter((p) => isPartnerProActive(p)).map((p) => p.id));
}

export type CollaborationMatchRoleCode =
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

export type CollaborationProjectScope = 'SPECIFIC_TRACK' | 'FUTURE_PROJECT';
export type CollaborationVisibilityMode = 'NOTIFY_DIRECT' | 'DISCREET_MUTUAL_ONLY';
export type CollaborationWishlistStatus =
  | 'ACTIVE'
  | 'MATCHED'
  | 'CONVERSATION_STARTED'
  | 'DECLINED'
  | 'ARCHIVED';

export type MatchNotificationKind =
  | 'DIRECT_WISH_RECEIVED'
  | 'MUTUAL_MATCH'
  | 'CHAT_OPENED_FROM_MATCH';

export const FREE_PORTAL_MAX_ACTIVE_WISHES = 3;

export const COLLAB_MATCH_ROLE_META: Record<
  CollaborationMatchRoleCode,
  {
    label: string;
    artistToProPhrase: string;
    proToArtistPhrase: string;
  }
> = {
  CLIP_DIRECTION: {
    label: 'Réalisation du clip',
    artistToProPhrase: 'vous voit bien réaliser son clip',
    proToArtistPhrase: 'souhaite réaliser votre clip',
  },
  BEATMAKING: {
    label: 'Production de beats / instrus',
    artistToProPhrase: 'souhaite que vous lui proposiez des beats',
    proToArtistPhrase: 'souhaite vous proposer des beats / instrus',
  },
  MIX_MASTER: {
    label: 'Mixage & Mastering',
    artistToProPhrase: 'souhaite vous confier le mixage / mastering',
    proToArtistPhrase: 'souhaite mixer ou masteriser votre projet',
  },
  STUDIO_SESSION: {
    label: 'Session d’enregistrement studio',
    artistToProPhrase: 'souhaite enregistrer dans votre studio',
    proToArtistPhrase: 'souhaite vous accueillir en session studio',
  },
  CINEMATOGRAPHY: {
    label: 'Direction photo & Cadrage',
    artistToProPhrase: 'vous voit bien à la caméra / direction photo',
    proToArtistPhrase: 'souhaite assurer la caméra / direction photo',
  },
  COLOR_GRADING: {
    label: 'Étalonnage & Colorisation',
    artistToProPhrase: 'souhaite vous confier l’étalonnage',
    proToArtistPhrase: 'souhaite assurer l’étalonnage de vos visuels',
  },
  PHOTO_COVER: {
    label: 'Shooting Photo & Cover',
    artistToProPhrase: 'vous voit bien sur sa direction visuelle / cover',
    proToArtistPhrase: 'souhaite créer votre cover ou shooting photo',
  },
  BOOKING_PROMO: {
    label: 'Booking, Concerts & Promotion',
    artistToProPhrase: 'souhaite collaborer avec vous sur le booking / promo',
    proToArtistPhrase: 'souhaite vous accompagner sur le booking / promo',
  },
  CHOREOGRAPHY: {
    label: 'Chorégraphie & Scénographie',
    artistToProPhrase: 'vous voit bien chorégraphier son projet',
    proToArtistPhrase: 'souhaite chorégraphier votre clip ou scène',
  },
  FEATURING: {
    label: 'Featuring / Collaboration musicale',
    artistToProPhrase: 'souhaite faire un featuring / une collaboration musicale avec vous',
    proToArtistPhrase: 'souhaite faire un featuring / une collaboration musicale avec vous',
  },
  CUSTOM: {
    label: 'Collaboration sur mesure',
    artistToProPhrase: 'souhaite collaborer avec vous',
    proToArtistPhrase: 'souhaite collaborer avec vous',
  },
};

export type CollaborationMatchTrackingStage =
  | 'SENT'
  | 'DELIVERED'
  | 'VIEWED'
  | 'MATCHED'
  | 'CONVERSATION_STARTED'
  | 'DECLINED'
  | 'DISCREET_WAITING';

export interface ProCollaborationWishlistRecord {
  id: string;
  requesterPortalId: string;
  requesterName: string;
  requesterEntityType: PartnerEntityType;
  requesterHasProDBadge: boolean;
  targetPortalId: string | null;
  targetName: string;
  targetNameNormalized: string;
  targetEntityType: PartnerEntityType | null;
  targetIsRegisteredOnDrop: boolean;
  projectScope: CollaborationProjectScope;
  trackId: string | null;
  trackTitle: string | null;
  desiredRole: CollaborationMatchRoleCode;
  desiredRoleLabel: string;
  visibilityMode: CollaborationVisibilityMode;
  intentNote: string | null;
  status: CollaborationWishlistStatus;
  isMutualMatch: boolean;
  linkedCollaborationId: string | null;
  deliveredAtIso: string | null;
  viewedAtIso: string | null;
  respondedAtIso: string | null;
  trackingStage: CollaborationMatchTrackingStage;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ProMatchNotificationRecord {
  id: string;
  recipientPortalId: string;
  wishlistId: string;
  actorPortalId: string;
  actorName: string;
  actorEntityType: PartnerEntityType;
  kind: MatchNotificationKind;
  headline: string;
  message: string;
  desiredRoleLabel: string;
  trackTitle: string | null;
  isRead: boolean;
  readAtIso: string | null;
  createdAtIso: string;
}

export interface MatchCandidateSummary {
  portalId: string;
  slug: string;
  entityName: string;
  entityType: PartnerEntityType;
  professionLabel: string;
  city: string;
  availabilityStatus: 'AVAILABLE' | 'LIMITED' | 'BOOKED';
  hasProDBadge: boolean;
  hasBlueBadge: boolean;
}

const memoryWishlists = new Map<string, ProCollaborationWishlistRecord>();
const memoryNotifications = new Map<string, ProMatchNotificationRecord>();

export function normalizeMatchName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function isArtistOrLabelType(entityType: PartnerEntityType): boolean {
  return entityType === 'ARTIST' || entityType === 'LABEL' || entityType === 'RECORD_HOUSE';
}

function buildDirectWishCopy(params: {
  requesterName: string;
  requesterEntityType: PartnerEntityType;
  desiredRole: CollaborationMatchRoleCode;
  desiredRoleLabel: string;
  projectScope: CollaborationProjectScope;
  trackTitle: string | null;
  intentNote: string | null;
}): { headline: string; message: string } {
  const roleMeta = COLLAB_MATCH_ROLE_META[params.desiredRole] || COLLAB_MATCH_ROLE_META.CUSTOM;
  const requesterIsArtistSide = isArtistOrLabelType(params.requesterEntityType);
  const roleTag = PRO_PROFESSION_LABELS[params.requesterEntityType]?.shortLabel || 'Pro';

  const actionPhrase =
    params.desiredRole === 'CUSTOM'
      ? `souhaite collaborer avec vous (${params.desiredRoleLabel})`
      : requesterIsArtistSide
        ? roleMeta.artistToProPhrase
        : roleMeta.proToArtistPhrase;

  const projectSuffix =
    params.projectScope === 'SPECIFIC_TRACK' && params.trackTitle
      ? ` sur le titre « ${params.trackTitle} »`
      : ' sur un prochain projet';

  const headline = requesterIsArtistSide
    ? `${params.requesterName} ${actionPhrase}${projectSuffix}`
    : `${params.requesterName} (${roleTag}) ${actionPhrase}${projectSuffix}`;

  const noteSnippet = params.intentNote?.trim()
    ? ` Message : « ${params.intentNote.trim()} »`
    : ' Lancez la discussion en 1 clic pour échanger sur les modalités.';

  return {
    headline,
    message: `${headline}.${noteSnippet}`,
  };
}

export function computeWishlistTrackingStage(
  w: Pick<
    ProCollaborationWishlistRecord,
    'status' | 'isMutualMatch' | 'visibilityMode' | 'deliveredAtIso' | 'viewedAtIso'
  >
): CollaborationMatchTrackingStage {
  if (w.status === 'CONVERSATION_STARTED') return 'CONVERSATION_STARTED';
  if (w.status === 'DECLINED') return 'DECLINED';
  if (w.status === 'MATCHED' || w.isMutualMatch) return 'MATCHED';
  if (w.visibilityMode === 'DISCREET_MUTUAL_ONLY') return 'DISCREET_WAITING';
  if (w.viewedAtIso) return 'VIEWED';
  if (w.deliveredAtIso) return 'DELIVERED';
  return 'SENT';
}

function mapWishlistRow(row: Record<string, unknown>, proPortalIds: Set<string>): ProCollaborationWishlistRecord {
  const requesterPortalId = String(row.requester_portal_id);
  const targetPortalId = row.target_portal_id ? String(row.target_portal_id) : null;
  const status = String(row.status || 'ACTIVE') as CollaborationWishlistStatus;
  const isMutualMatch = Boolean(row.is_mutual_match);
  const visibilityMode = String(row.visibility_mode || 'NOTIFY_DIRECT') as CollaborationVisibilityMode;
  const deliveredAtIso = row.delivered_at ? String(row.delivered_at) : null;
  const viewedAtIso = row.viewed_at ? String(row.viewed_at) : null;
  const respondedAtIso = row.responded_at ? String(row.responded_at) : null;

  return {
    id: String(row.id),
    requesterPortalId,
    requesterName: String(row.requester_name),
    requesterEntityType: String(row.requester_entity_type) as PartnerEntityType,
    requesterHasProDBadge: proPortalIds.has(requesterPortalId),
    targetPortalId,
    targetName: String(row.target_name),
    targetNameNormalized: String(row.target_name_normalized),
    targetEntityType: row.target_entity_type ? (String(row.target_entity_type) as PartnerEntityType) : null,
    targetIsRegisteredOnDrop: Boolean(targetPortalId),
    projectScope: String(row.project_scope || 'FUTURE_PROJECT') as CollaborationProjectScope,
    trackId: row.track_id ? String(row.track_id) : null,
    trackTitle: row.track_title ? String(row.track_title) : null,
    desiredRole: String(row.desired_role || 'CLIP_DIRECTION') as CollaborationMatchRoleCode,
    desiredRoleLabel: String(row.desired_role_label || 'Collaboration'),
    visibilityMode,
    intentNote: row.intent_note ? String(row.intent_note) : null,
    status,
    isMutualMatch,
    linkedCollaborationId: row.linked_collaboration_id ? String(row.linked_collaboration_id) : null,
    deliveredAtIso,
    viewedAtIso,
    respondedAtIso,
    trackingStage: computeWishlistTrackingStage({
      status,
      isMutualMatch,
      visibilityMode,
      deliveredAtIso,
      viewedAtIso,
    }),
    createdAtIso: String(row.created_at || new Date().toISOString()),
    updatedAtIso: String(row.updated_at || new Date().toISOString()),
  };
}

function mapNotifRow(row: Record<string, unknown>): ProMatchNotificationRecord {
  return {
    id: String(row.id),
    recipientPortalId: String(row.recipient_portal_id),
    wishlistId: String(row.wishlist_id),
    actorPortalId: String(row.actor_portal_id),
    actorName: String(row.actor_name),
    actorEntityType: String(row.actor_entity_type) as PartnerEntityType,
    kind: String(row.kind) as MatchNotificationKind,
    headline: String(row.headline),
    message: String(row.message),
    desiredRoleLabel: String(row.desired_role_label || 'Collaboration'),
    trackTitle: row.track_title ? String(row.track_title) : null,
    isRead: Boolean(row.is_read),
    readAtIso: row.read_at ? String(row.read_at) : null,
    createdAtIso: String(row.created_at || new Date().toISOString()),
  };
}

async function persistWishlist(record: ProCollaborationWishlistRecord): Promise<void> {
  record.trackingStage = computeWishlistTrackingStage(record);
  memoryWishlists.set(record.id, record);
  const admin = getServerSupabaseAdmin();
  if (!admin) return;
  await admin
    .from('pro_collaboration_wishlists')
    .upsert({
      id: record.id,
      requester_portal_id: record.requesterPortalId,
      requester_name: record.requesterName,
      requester_entity_type: record.requesterEntityType,
      target_portal_id: record.targetPortalId,
      target_name: record.targetName,
      target_name_normalized: record.targetNameNormalized,
      target_entity_type: record.targetEntityType,
      project_scope: record.projectScope,
      track_id: record.trackId,
      track_title: record.trackTitle,
      desired_role: record.desiredRole,
      desired_role_label: record.desiredRoleLabel,
      visibility_mode: record.visibilityMode,
      intent_note: record.intentNote,
      status: record.status,
      is_mutual_match: record.isMutualMatch,
      linked_collaboration_id: record.linkedCollaborationId,
      delivered_at: record.deliveredAtIso,
      viewed_at: record.viewedAtIso,
      responded_at: record.respondedAtIso,
      created_at: record.createdAtIso,
      updated_at: record.updatedAtIso,
    })
    .then(
      () => {},
      () => {}
    );
}

async function persistNotification(notif: ProMatchNotificationRecord): Promise<void> {
  memoryNotifications.set(notif.id, notif);
  const admin = getServerSupabaseAdmin();
  if (!admin) return;
  await admin
    .from('pro_match_notifications')
    .upsert({
      id: notif.id,
      recipient_portal_id: notif.recipientPortalId,
      wishlist_id: notif.wishlistId,
      actor_portal_id: notif.actorPortalId,
      actor_name: notif.actorName,
      actor_entity_type: notif.actorEntityType,
      kind: notif.kind,
      headline: notif.headline,
      message: notif.message,
      desired_role_label: notif.desiredRoleLabel,
      track_title: notif.trackTitle,
      is_read: notif.isRead,
      read_at: notif.readAtIso,
      created_at: notif.createdAtIso,
    })
    .then(
      () => {},
      () => {}
    );
}

async function loadAllWishlists(proPortalIds: Set<string>): Promise<ProCollaborationWishlistRecord[]> {
  const byId = new Map<string, ProCollaborationWishlistRecord>();
  for (const w of memoryWishlists.values()) {
    byId.set(w.id, {
      ...w,
      requesterHasProDBadge: proPortalIds.has(w.requesterPortalId),
    });
  }

  const admin = getServerSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('pro_collaboration_wishlists')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const mapped = mapWishlistRow(row as Record<string, unknown>, proPortalIds);
          byId.set(mapped.id, mapped);
          memoryWishlists.set(mapped.id, mapped);
        }
      }
    } catch {
      // Fallback mémoire uniquement si table 0016 pas encore migrée
    }
  }

  return Array.from(byId.values()).sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
}

async function loadNotificationsForPortal(portalId: string): Promise<ProMatchNotificationRecord[]> {
  const byId = new Map<string, ProMatchNotificationRecord>();
  for (const n of memoryNotifications.values()) {
    if (n.recipientPortalId === portalId) byId.set(n.id, n);
  }

  const admin = getServerSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('pro_match_notifications')
        .select('*')
        .eq('recipient_portal_id', portalId)
        .order('created_at', { ascending: false })
        .limit(120);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const mapped = mapNotifRow(row as Record<string, unknown>);
          byId.set(mapped.id, mapped);
          memoryNotifications.set(mapped.id, mapped);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }

  return Array.from(byId.values()).sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
}

async function emitNotificationIfAbsent(params: {
  recipientPortalId: string;
  wishlistId: string;
  actorPortalId: string;
  actorName: string;
  actorEntityType: PartnerEntityType;
  kind: MatchNotificationKind;
  headline: string;
  message: string;
  desiredRoleLabel: string;
  trackTitle: string | null;
}): Promise<ProMatchNotificationRecord> {
  const existing = Array.from(memoryNotifications.values()).find(
    (n) =>
      n.recipientPortalId === params.recipientPortalId &&
      n.wishlistId === params.wishlistId &&
      n.kind === params.kind
  );
  if (existing) return existing;

  const notif: ProMatchNotificationRecord = {
    id: `mnot-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    recipientPortalId: params.recipientPortalId,
    wishlistId: params.wishlistId,
    actorPortalId: params.actorPortalId,
    actorName: params.actorName,
    actorEntityType: params.actorEntityType,
    kind: params.kind,
    headline: params.headline,
    message: params.message,
    desiredRoleLabel: params.desiredRoleLabel,
    trackTitle: params.trackTitle,
    isRead: false,
    readAtIso: null,
    createdAtIso: new Date().toISOString(),
  };
  await persistNotification(notif);
  publishPartnerLiveEvent(params.recipientPortalId, {
    type: 'DROP_MATCH',
    title: params.headline,
    preview: params.message.slice(0, 120),
    refId: params.wishlistId,
  });
  return notif;
}

/**
 * Rattache automatiquement tout souhait créé avant l'inscription d'un pro
 * (ex: un artiste a tapé "Xreal" avant que "Xreal" n'ouvre son portail DROP),
 * puis déclenche immédiatement sa notification !
 */
async function reconcileUnlinkedWishlistsForPortal(
  currentPortal: PublicPartnerPortal,
  allWishlists: ProCollaborationWishlistRecord[]
): Promise<void> {
  const portalNameNorm = normalizeMatchName(currentPortal.entityName);
  const portalSlugNorm = normalizeMatchName(currentPortal.slug);

  for (const w of allWishlists) {
    if (w.targetPortalId || w.requesterPortalId === currentPortal.id) continue;
    if (w.status === 'ARCHIVED' || w.status === 'DECLINED') continue;
    if (w.targetNameNormalized === portalNameNorm || w.targetNameNormalized === portalSlugNorm) {
      w.targetPortalId = currentPortal.id;
      w.targetEntityType = currentPortal.entityType;
      w.targetIsRegisteredOnDrop = true;
      w.updatedAtIso = new Date().toISOString();
      await persistWishlist(w);

      if (w.visibilityMode === 'NOTIFY_DIRECT') {
        const copy = buildDirectWishCopy({
          requesterName: w.requesterName,
          requesterEntityType: w.requesterEntityType,
          desiredRole: w.desiredRole,
          desiredRoleLabel: w.desiredRoleLabel,
          projectScope: w.projectScope,
          trackTitle: w.trackTitle,
          intentNote: w.intentNote,
        });
        await emitNotificationIfAbsent({
          recipientPortalId: currentPortal.id,
          wishlistId: w.id,
          actorPortalId: w.requesterPortalId,
          actorName: w.requesterName,
          actorEntityType: w.requesterEntityType,
          kind: 'DIRECT_WISH_RECEIVED',
          headline: copy.headline,
          message: copy.message,
          desiredRoleLabel: w.desiredRoleLabel,
          trackTitle: w.trackTitle,
        });
      }
    }
  }
}

export async function createCollaborationMatchWish(params: {
  requesterPortal: PublicPartnerPortal;
  isProActive: boolean;
  targetPortalId?: string | null;
  targetName: string;
  projectScope: CollaborationProjectScope;
  trackId?: string | null;
  trackTitle?: string | null;
  desiredRole: CollaborationMatchRoleCode;
  customRoleLabel?: string | null;
  visibilityMode: CollaborationVisibilityMode;
  intentNote?: string | null;
}): Promise<
  | {
      ok: true;
      wishlist: ProCollaborationWishlistRecord;
      isMutualMatch: boolean;
      notifiedTarget: boolean;
    }
  | { ok: false; code?: string; error: string }
> {
  const portals = await listAllActivePortalsPublic();
  const proPortalIds = buildActiveProPortalIdSet(portals);
  const allWishlists = await loadAllWishlists(proPortalIds);

  // Vérification quota gratuit (3 souhaits actifs simultanés, illimité pour les abonnés Pro)
  const activeMine = allWishlists.filter(
    (w) =>
      w.requesterPortalId === params.requesterPortal.id &&
      w.status !== 'ARCHIVED' &&
      w.status !== 'DECLINED'
  );
  if (!params.isProActive && activeMine.length >= FREE_PORTAL_MAX_ACTIVE_WISHES) {
    return {
      ok: false,
      code: 'PRO_SUBSCRIPTION_REQUIRED',
      error: `Le compte gratuit inclut ${FREE_PORTAL_MAX_ACTIVE_WISHES} souhaits actifs de collaboration. Passez à DROP Pro pour déclarer un nombre illimité de professionnels.`,
    };
  }

  // SÉLECTION STRICTEMENT OFFICIELLE : uniquement parmi les professionnels inscrits en base DROP
  const requestedId = (params.targetPortalId || '').trim();
  if (!requestedId) {
    return {
      ok: false,
      code: 'OFFICIAL_PORTAL_REQUIRED',
      error:
        'Sélectionnez obligatoirement un professionnel officiellement inscrit sur DROP via la barre de recherche.',
    };
  }
  const resolvedTarget =
    portals.find((p) => p.id === requestedId && p.isActive) || null;
  if (!resolvedTarget) {
    return {
      ok: false,
      code: 'OFFICIAL_PORTAL_REQUIRED',
      error:
        'Professionnel introuvable ou non inscrit officiellement dans la base DROP.',
    };
  }

  const rawTargetName = resolvedTarget.entityName.trim();
  const normalizedTarget = normalizeMatchName(rawTargetName);

  if (resolvedTarget.id === params.requesterPortal.id) {
    return { ok: false, error: 'Vous ne pouvez pas vous ajouter vous-même dans vos souhaits.' };
  }

  // Anti-doublon actif sur la même cible + même projet + même rôle
  const duplicate = activeMine.find(
    (w) =>
      w.targetNameNormalized === normalizedTarget &&
      w.desiredRole === params.desiredRole &&
      (w.trackId || null) === (params.projectScope === 'SPECIFIC_TRACK' ? params.trackId?.trim() || null : null)
  );
  if (duplicate) {
    return {
      ok: false,
      error: `Un souhait actif existe déjà pour ${rawTargetName} sur ce projet.`,
    };
  }

  const roleMeta = COLLAB_MATCH_ROLE_META[params.desiredRole] || COLLAB_MATCH_ROLE_META.CUSTOM;
  const desiredRoleLabel =
    params.desiredRole === 'CUSTOM' && params.customRoleLabel?.trim()
      ? params.customRoleLabel.trim()
      : roleMeta.label;

  const nowIso = new Date().toISOString();
  const record: ProCollaborationWishlistRecord = {
    id: `wish-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    requesterPortalId: params.requesterPortal.id,
    requesterName: params.requesterPortal.entityName,
    requesterEntityType: params.requesterPortal.entityType,
    requesterHasProDBadge: params.isProActive,
    targetPortalId: resolvedTarget?.id ?? null,
    targetName: resolvedTarget?.entityName ?? rawTargetName,
    targetNameNormalized: normalizedTarget,
    targetEntityType: resolvedTarget?.entityType ?? null,
    targetIsRegisteredOnDrop: Boolean(resolvedTarget),
    projectScope: params.projectScope,
    trackId: params.projectScope === 'SPECIFIC_TRACK' ? params.trackId?.trim() || null : null,
    trackTitle: params.projectScope === 'SPECIFIC_TRACK' ? params.trackTitle?.trim() || null : null,
    desiredRole: params.desiredRole,
    desiredRoleLabel,
    visibilityMode: params.visibilityMode,
    intentNote: params.intentNote?.trim() || null,
    status: 'ACTIVE',
    isMutualMatch: false,
    linkedCollaborationId: null,
    deliveredAtIso: null,
    viewedAtIso: null,
    respondedAtIso: null,
    trackingStage:
      params.visibilityMode === 'DISCREET_MUTUAL_ONLY' ? 'DISCREET_WAITING' : 'SENT',
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  // Vérification de MATCH MUTUEL (réciproque)
  const requesterNorm = normalizeMatchName(params.requesterPortal.entityName);
  const reciprocal = allWishlists.find(
    (w) =>
      w.status !== 'ARCHIVED' &&
      w.status !== 'DECLINED' &&
      w.requesterPortalId === resolvedTarget.id &&
      (w.targetPortalId === params.requesterPortal.id || w.targetNameNormalized === requesterNorm)
  );

  let isMutualMatch = false;
  let notifiedTarget = false;

  if (reciprocal) {
    isMutualMatch = true;
    record.status = 'MATCHED';
    record.isMutualMatch = true;
    record.deliveredAtIso = nowIso;
    record.viewedAtIso = nowIso;
    record.respondedAtIso = nowIso;
    record.trackingStage = 'MATCHED';
    reciprocal.status = 'MATCHED';
    reciprocal.isMutualMatch = true;
    reciprocal.targetPortalId = params.requesterPortal.id;
    reciprocal.targetEntityType = params.requesterPortal.entityType;
    reciprocal.targetIsRegisteredOnDrop = true;
    reciprocal.deliveredAtIso = reciprocal.deliveredAtIso || nowIso;
    reciprocal.viewedAtIso = reciprocal.viewedAtIso || nowIso;
    reciprocal.respondedAtIso = nowIso;
    reciprocal.trackingStage = 'MATCHED';
    reciprocal.updatedAtIso = nowIso;
    await persistWishlist(reciprocal);
    await persistWishlist(record);

    // Notification Match Mutuel envoyée aux DEUX parties
    await emitNotificationIfAbsent({
      recipientPortalId: resolvedTarget.id,
      wishlistId: record.id,
      actorPortalId: params.requesterPortal.id,
      actorName: params.requesterPortal.entityName,
      actorEntityType: params.requesterPortal.entityType,
      kind: 'MUTUAL_MATCH',
      headline: `Match mutuel avec ${params.requesterPortal.entityName} !`,
      message: `Vous souhaitez tous les deux collaborer ensemble (${desiredRoleLabel}${
        record.trackTitle ? ` — « ${record.trackTitle} »` : ''
      }). Ouvrez la discussion interne en 1 clic.`,
      desiredRoleLabel,
      trackTitle: record.trackTitle,
    });
    await emitNotificationIfAbsent({
      recipientPortalId: params.requesterPortal.id,
      wishlistId: reciprocal.id,
      actorPortalId: resolvedTarget.id,
      actorName: resolvedTarget.entityName,
      actorEntityType: resolvedTarget.entityType,
      kind: 'MUTUAL_MATCH',
      headline: `Match mutuel avec ${resolvedTarget.entityName} !`,
      message: `${resolvedTarget.entityName} avait également indiqué vouloir travailler avec vous (${reciprocal.desiredRoleLabel}). Ouvrez la discussion interne en 1 clic.`,
      desiredRoleLabel: reciprocal.desiredRoleLabel,
      trackTitle: reciprocal.trackTitle || record.trackTitle,
    });
    notifiedTarget = true;
  } else {
    await persistWishlist(record);

    // Si mode direct (brise-glace immédiat) et que le professionnel est déjà inscrit sur DROP -> notification instantanée !
    if (resolvedTarget && record.visibilityMode === 'NOTIFY_DIRECT') {
      const copy = buildDirectWishCopy({
        requesterName: record.requesterName,
        requesterEntityType: record.requesterEntityType,
        desiredRole: record.desiredRole,
        desiredRoleLabel: record.desiredRoleLabel,
        projectScope: record.projectScope,
        trackTitle: record.trackTitle,
        intentNote: record.intentNote,
      });
      await emitNotificationIfAbsent({
        recipientPortalId: resolvedTarget.id,
        wishlistId: record.id,
        actorPortalId: params.requesterPortal.id,
        actorName: params.requesterPortal.entityName,
        actorEntityType: params.requesterPortal.entityType,
        kind: 'DIRECT_WISH_RECEIVED',
        headline: copy.headline,
        message: copy.message,
        desiredRoleLabel: record.desiredRoleLabel,
        trackTitle: record.trackTitle,
      });
      notifiedTarget = true;
    }
  }

  await appendPortalDossierEvent({
    portalId: params.requesterPortal.id,
    portalName: params.requesterPortal.entityName,
    actorRole: 'PARTNER',
    actionCode: isMutualMatch ? 'DROP_MATCH_MUTUAL_CONFIRMED' : 'DROP_MATCH_WISH_CREATED',
    summary: isMutualMatch
      ? `Match mutuel confirmé avec ${record.targetName} (${record.desiredRoleLabel}).`
      : `Souhait Drop Match déclaré vers ${record.targetName} (${record.desiredRoleLabel}, ${record.visibilityMode}).`,
    metadata: { wishlistId: record.id, targetPortalId: record.targetPortalId, isMutualMatch },
  });

  return {
    ok: true,
    wishlist: record,
    isMutualMatch,
    notifiedTarget,
  };
}

export async function getCollaborationMatchOverview(currentPortal: PublicPartnerPortal) {
  const portals = await listAllActivePortalsPublic();
  const proPortalIds = buildActiveProPortalIdSet(portals);
  const allWishlists = await loadAllWishlists(proPortalIds);
  await reconcileUnlinkedWishlistsForPortal(currentPortal, allWishlists);

  const outgoingWishes = allWishlists.filter(
    (w) => w.requesterPortalId === currentPortal.id && w.status !== 'ARCHIVED'
  );

  // Un destinataire voit : les souhaits directs (NOTIFY_DIRECT) OU tout match mutuel (MATCHED / CONVERSATION_STARTED).
  // Les souhaits en mode DISCREET_MUTUAL_ONLY non matchés restent strictement confidentiels !
  const incomingSignals = allWishlists.filter(
    (w) =>
      w.targetPortalId === currentPortal.id &&
      w.status !== 'ARCHIVED' &&
      w.status !== 'DECLINED' &&
      (w.visibilityMode === 'NOTIFY_DIRECT' || w.isMutualMatch || w.status === 'MATCHED')
  );

  // Marque automatiquement « Reçu » (`deliveredAtIso`) dès que le destinataire consulte son espace Drop Match
  const deliveryStamp = new Date().toISOString();
  for (const sig of incomingSignals) {
    if (!sig.deliveredAtIso) {
      sig.deliveredAtIso = deliveryStamp;
      sig.updatedAtIso = deliveryStamp;
      await persistWishlist(sig);
      publishPartnerLiveEvent(sig.requesterPortalId, {
        type: 'DROP_MATCH',
        title: `Signal reçu par ${currentPortal.entityName}`,
        preview: `Votre souhait Drop Match (${sig.desiredRoleLabel}) a bien été remis dans l’espace de ${currentPortal.entityName}.`,
        refId: sig.id,
      });
    }
  }

  // Déduplication stricte des Matchs Mutuels par paire unique (A <-> B = 1 seul match, jamais 2 doublons)
  const rawMutuals = allWishlists.filter(
    (w) =>
      w.isMutualMatch &&
      w.status !== 'ARCHIVED' &&
      (w.requesterPortalId === currentPortal.id || w.targetPortalId === currentPortal.id)
  );
  const mutualByPair = new Map<string, ProCollaborationWishlistRecord>();
  for (const w of rawMutuals) {
    const otherId = w.requesterPortalId === currentPortal.id ? w.targetPortalId : w.requesterPortalId;
    const pairKey = [currentPortal.id, otherId || w.targetName.toLowerCase()].sort().join('::');
    const prev = mutualByPair.get(pairKey);
    // Préfère la ligne où currentPortal est demandeur (pour afficher directement le nom de l'interlocuteur)
    if (!prev || (w.requesterPortalId === currentPortal.id && prev.requesterPortalId !== currentPortal.id)) {
      mutualByPair.set(pairKey, w);
    }
  }
  const mutualMatches = Array.from(mutualByPair.values());

  const notifications = await loadNotificationsForPortal(currentPortal.id);
  const unreadNotificationsCount = notifications.filter((n) => !n.isRead).length;

  const activeOutgoingCount = outgoingWishes.filter((w) => w.status !== 'DECLINED').length;
  const isProActive = proPortalIds.has(currentPortal.id);

  // Révélation d'identité des signaux entrants via abonnement DROP Pro :
  // Un compte gratuit voit qu'un professionnel (métier + rôle demandé) veut travailler avec lui,
  // mais l'identité exacte et le message restent masqués côté serveur tant qu'il n'est pas Pro
  // (ou qu'un Match Mutuel réciproque n'a pas eu lieu).
  const lockedWishlistIds = new Set<string>();
  const exposedIncomingSignals = incomingSignals.map((sig) => {
    const roleHint =
      PRO_PROFESSION_LABELS[sig.requesterEntityType as PartnerEntityType]?.label ||
      sig.requesterEntityType;
    const isIdentityLockedForFree =
      !isProActive && !sig.isMutualMatch && sig.status !== 'CONVERSATION_STARTED';
    if (isIdentityLockedForFree) {
      lockedWishlistIds.add(sig.id);
      return {
        ...sig,
        requesterPortalId: '',
        requesterName: 'Professionnel intéressé',
        requesterRoleHint: roleHint,
        intentNote: null,
        isIdentityLockedForFree: true,
      };
    }
    return {
      ...sig,
      requesterRoleHint: roleHint,
      isIdentityLockedForFree: false,
    };
  });

  const exposedNotifications = notifications.map((notif) => {
    if (
      !isProActive &&
      notif.kind === 'DIRECT_WISH_RECEIVED' &&
      lockedWishlistIds.has(notif.wishlistId)
    ) {
      const roleHint =
        PRO_PROFESSION_LABELS[notif.actorEntityType as PartnerEntityType]?.label ||
        'Un professionnel DROP';
      return {
        ...notif,
        actorPortalId: '',
        actorName: roleHint,
        headline: `${roleHint} souhaite travailler avec vous (${notif.desiredRoleLabel})`,
        message:
          'Activez DROP Pro pour révéler immédiatement son identité, consulter son profil et ouvrir le chat en 1 clic.',
        isIdentityLockedForFree: true,
      };
    }
    return {
      ...notif,
      isIdentityLockedForFree: false,
    };
  });

  // Suggestions d'autocomplétion (uniquement des portails Pro/Artistes/Labels — ZÉRO auditeur)
  const candidates: MatchCandidateSummary[] = portals
    .filter((p) => p.isActive && p.id !== currentPortal.id)
    .map((p) => ({
      portalId: p.id,
      slug: p.slug,
      entityName: p.entityName,
      entityType: p.entityType,
      professionLabel: PRO_PROFESSION_LABELS[p.entityType]?.label || p.entityType,
      city: p.city || 'Libreville, Gabon',
      availabilityStatus: p.availabilityStatus || 'AVAILABLE',
      hasProDBadge: proPortalIds.has(p.id),
      hasBlueBadge: p.entityType === 'ARTIST' || Boolean(p.blueBadgeVerified),
    }))
    .sort((a, b) => Number(b.hasProDBadge) - Number(a.hasProDBadge) || a.entityName.localeCompare(b.entityName));

  return {
    anonymizationGuarantee: 'PRO_TO_PRO_ZERO_LISTENER_PII' as const,
    quota: {
      isProActive,
      activeOutgoingCount,
      maxFreeActiveWishes: FREE_PORTAL_MAX_ACTIVE_WISHES,
      remainingFreeSlots: isProActive
        ? null
        : Math.max(0, FREE_PORTAL_MAX_ACTIVE_WISHES - activeOutgoingCount),
    },
    unreadNotificationsCount,
    lockedIncomingCount: lockedWishlistIds.size,
    outgoingWishes,
    incomingSignals: exposedIncomingSignals,
    mutualMatches,
    notifications: exposedNotifications,
    candidates,
  };
}

export async function markMatchNotificationsRead(params: {
  portalId: string;
  notificationId?: string;
}): Promise<{ updatedCount: number }> {
  const list = await loadNotificationsForPortal(params.portalId);
  const nowIso = new Date().toISOString();
  let updatedCount = 0;
  const viewedWishlistIds = new Set<string>();

  for (const notif of list) {
    if (params.notificationId && notif.id !== params.notificationId) continue;
    viewedWishlistIds.add(notif.wishlistId);
    if (notif.isRead) continue;
    notif.isRead = true;
    notif.readAtIso = nowIso;
    await persistNotification(notif);
    updatedCount += 1;
  }

  // Met à jour l'accusé « Consulté / Lu » (`viewedAtIso`) sur les souhaits correspondants
  if (viewedWishlistIds.size > 0) {
    const portals = await listAllActivePortalsPublic();
    const proPortalIds = new Set(
      portals.filter((p) => p.proPlanTier === 'PRO_MONTHLY' || p.proPlanTier === 'PRO_ANNUAL').map((p) => p.id)
    );
    const allWishes = await loadAllWishlists(proPortalIds);
    const viewerIsPro = proPortalIds.has(params.portalId);
    for (const w of allWishes) {
      if (!viewedWishlistIds.has(w.id) || w.targetPortalId !== params.portalId) continue;
      if (w.visibilityMode === 'DISCREET_MUTUAL_ONLY' && !w.isMutualMatch) continue;
      // Ne pas envoyer « Lu » si l'identité du signal reste verrouillée/masquée côté compte Gratuit
      const isIdentityLocked =
        !viewerIsPro && !w.isMutualMatch && w.status !== 'CONVERSATION_STARTED';
      if (isIdentityLocked) continue;
      if (!w.viewedAtIso) {
        w.deliveredAtIso = w.deliveredAtIso || nowIso;
        w.viewedAtIso = nowIso;
        w.updatedAtIso = nowIso;
        await persistWishlist(w);
        publishPartnerLiveEvent(w.requesterPortalId, {
          type: 'DROP_MATCH',
          title: `${w.targetName} a consulté votre Drop Match`,
          preview: `Votre signal (${w.desiredRoleLabel}) a été lu.`,
          refId: w.id,
        });
      }
    }
  }

  return { updatedCount };
}

export async function markMatchWishlistViewed(params: {
  portalId: string;
  wishlistId: string;
}): Promise<{ ok: boolean; viewedAtIso: string | null }> {
  const portals = await listAllActivePortalsPublic();
  const proPortalIds = buildActiveProPortalIdSet(portals);
  const all = await loadAllWishlists(proPortalIds);
  const w = all.find((x) => x.id === params.wishlistId && x.targetPortalId === params.portalId);
  if (!w) return { ok: false, viewedAtIso: null };
  if (w.visibilityMode === 'DISCREET_MUTUAL_ONLY' && !w.isMutualMatch) {
    return { ok: false, viewedAtIso: null };
  }

  const nowIso = new Date().toISOString();
  if (!w.viewedAtIso) {
    w.deliveredAtIso = w.deliveredAtIso || nowIso;
    w.viewedAtIso = nowIso;
    w.updatedAtIso = nowIso;
    await persistWishlist(w);
    publishPartnerLiveEvent(w.requesterPortalId, {
      type: 'DROP_MATCH',
      title: `${w.targetName} a consulté votre Drop Match`,
      preview: `Votre signal (${w.desiredRoleLabel}) a été lu.`,
      refId: w.id,
    });
  }
  return { ok: true, viewedAtIso: w.viewedAtIso };
}

export async function archiveOrDeclineMatchWish(params: {
  portalId: string;
  wishlistId: string;
}): Promise<{ ok: true; status: CollaborationWishlistStatus } | { ok: false; error: string }> {
  const portals = await listAllActivePortalsPublic();
  const proPortalIds = buildActiveProPortalIdSet(portals);
  const all = await loadAllWishlists(proPortalIds);
  const target = all.find((w) => w.id === params.wishlistId);
  if (!target) {
    return { ok: false, error: 'Souhait de collaboration introuvable.' };
  }
  if (target.requesterPortalId !== params.portalId && target.targetPortalId !== params.portalId) {
    return { ok: false, error: 'Action non autorisée sur ce souhait.' };
  }

  const nowIso = new Date().toISOString();
  const nextStatus: CollaborationWishlistStatus =
    target.requesterPortalId === params.portalId ? 'ARCHIVED' : 'DECLINED';
  target.status = nextStatus;
  if (nextStatus === 'DECLINED') {
    target.deliveredAtIso = target.deliveredAtIso || nowIso;
    target.viewedAtIso = target.viewedAtIso || nowIso;
    target.respondedAtIso = nowIso;
  }
  target.updatedAtIso = nowIso;
  await persistWishlist(target);
  if (nextStatus === 'DECLINED') {
    publishPartnerLiveEvent(target.requesterPortalId, {
      type: 'DROP_MATCH',
      title: `Réponse à votre Drop Match (${target.targetName})`,
      preview: `${target.targetName} a décliné cette proposition pour le moment.`,
      refId: target.id,
    });
  }
  return { ok: true, status: nextStatus };
}

/**
 * Action 1-clic « Lancer la discussion » depuis un signal reçu ou un Match Mutuel :
 * crée automatiquement le fil de négociation interne dans le Réseau Pro et brise la glace !
 */
export async function startCollaborationChatFromMatch(params: {
  actorPortal: PublicPartnerPortal;
  wishlistId: string;
  openingMessage?: string;
  proposedBudgetFcfa?: number;
}): Promise<
  | {
      ok: true;
      collaborationId: string;
      wishlist: ProCollaborationWishlistRecord;
    }
  | { ok: false; code?: string; error: string }
> {
  const portals = await listAllActivePortalsPublic();
  const proPortalIds = buildActiveProPortalIdSet(portals);
  const all = await loadAllWishlists(proPortalIds);
  const wish = all.find((w) => w.id === params.wishlistId);
  if (!wish) {
    return { ok: false, error: 'Souhait ou match introuvable.' };
  }
  if (wish.requesterPortalId !== params.actorPortal.id && wish.targetPortalId !== params.actorPortal.id) {
    return { ok: false, error: 'Accès non autorisé à ce match.' };
  }

  // Révélation protégée par abonnement Pro pour les signaux unilatéraux reçus par un compte gratuit
  const actorIsTarget = wish.targetPortalId === params.actorPortal.id;
  const actorIsPro = proPortalIds.has(params.actorPortal.id);
  if (actorIsTarget && !actorIsPro && !wish.isMutualMatch && wish.status !== 'CONVERSATION_STARTED') {
    return {
      ok: false,
      code: 'PRO_SUBSCRIPTION_REQUIRED',
      error:
        'Passez à DROP Pro pour révéler l’identité de ce professionnel et ouvrir la discussion en 1 clic.',
    };
  }

  if (wish.linkedCollaborationId) {
    return { ok: true, collaborationId: wish.linkedCollaborationId, wishlist: wish };
  }

  const counterpartId =
    wish.requesterPortalId === params.actorPortal.id ? wish.targetPortalId : wish.requesterPortalId;
  if (!counterpartId) {
    return {
      ok: false,
      error: `${wish.targetName} n’a pas encore activé son portail sur DROP. Dès son inscription, la mise en relation s’ouvrira automatiquement.`,
    };
  }

  const counterpartRaw = await findPartnerPortalById(counterpartId);
  if (!counterpartRaw || !counterpartRaw.isActive) {
    return { ok: false, error: 'Le portail destinataire est actuellement indisponible.' };
  }
  const counterpart = toPublicPartnerPortal(counterpartRaw);

  const defaultOpening =
    params.openingMessage?.trim() ||
    (wish.isMutualMatch
      ? `Bonjour ${counterpart.entityName}, ravi de ce match mutuel sur DROP ! Discutons de notre collaboration (${wish.desiredRoleLabel}${
          wish.trackTitle ? ` — « ${wish.trackTitle} »` : ''
        }).`
      : `Bonjour ${counterpart.entityName}, j’ai bien reçu votre signal Drop Match pour « ${wish.desiredRoleLabel} »${
          wish.trackTitle ? ` sur « ${wish.trackTitle} »` : ''
        }. Je suis ouvert pour en discuter !`);

  const created = await createProCollaborationProposal({
    initiatorPortal: params.actorPortal,
    targetPortalId: counterpart.id,
    trackId: wish.trackId,
    trackTitle: wish.trackTitle,
    serviceType: wish.desiredRoleLabel,
    proposedBudgetFcfa: Math.max(0, Math.floor(params.proposedBudgetFcfa ?? 0)),
    deadlineLabel: 'À définir ensemble',
    conditionsText: 'Initié via Drop Match Pro',
    initialMessage: defaultOpening,
  });

  if (!created.ok) {
    return { ok: false, error: created.error };
  }

  const nowIso = new Date().toISOString();
  wish.status = 'CONVERSATION_STARTED';
  wish.linkedCollaborationId = created.collaboration.id;
  wish.deliveredAtIso = wish.deliveredAtIso || nowIso;
  wish.viewedAtIso = wish.viewedAtIso || nowIso;
  wish.respondedAtIso = nowIso;
  wish.updatedAtIso = nowIso;
  await persistWishlist(wish);

  await emitNotificationIfAbsent({
    recipientPortalId: counterpart.id,
    wishlistId: wish.id,
    actorPortalId: params.actorPortal.id,
    actorName: params.actorPortal.entityName,
    actorEntityType: params.actorPortal.entityType,
    kind: 'CHAT_OPENED_FROM_MATCH',
    headline: `${params.actorPortal.entityName} a lancé la discussion avec vous !`,
    message: `Une conversation interne vient d’être ouverte suite à votre Drop Match (${wish.desiredRoleLabel}). Répondez dès maintenant.`,
    desiredRoleLabel: wish.desiredRoleLabel,
    trackTitle: wish.trackTitle,
  });

  return {
    ok: true,
    collaborationId: created.collaboration.id,
    wishlist: wish,
  };
}

export async function getPortalMatchUnreadCount(portalId: string): Promise<number> {
  const raw = await findPartnerPortalById(portalId);
  if (!raw) return 0;
  const pub = toPublicPartnerPortal(raw);
  const portals = await listAllActivePortalsPublic();
  const proPortalIds = buildActiveProPortalIdSet(portals);
  const all = await loadAllWishlists(proPortalIds);
  await reconcileUnlinkedWishlistsForPortal(pub, all);
  const notifs = await loadNotificationsForPortal(portalId);
  return notifs.filter((n) => !n.isRead).length;
}

export function resetProCollaborationMatchForTests(): void {
  memoryWishlists.clear();
  memoryNotifications.clear();
}

export { isPartnerProActive };
