/**
 * Service Serveur :
 * 1. Gestion Multi-Artistes pour Labels & Maisons de Disque (Roster)
 * 2. Coffre Contrats & Documents PDF Pro vérifiés anti-scripts
 *    + Avertissements automatiques (3 strikes -> suspension automatique pour enquête)
 *    + Consultation strictement réservée aux professionnels habilités (DROP Pro / Propriétaire / Admin)
 * 3. Continuité, Snapshots de Secours signés SHA-256 & Migration complète de portail
 */
import crypto from 'node:crypto';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import {
  getServerSupabase,
  getServerSupabaseAdmin,
} from '../../src/services/cloud/serverSupabaseBridge.js';
import { scanPdfBufferForScripts } from '../security/pdfSecurityScanner.js';
import {
  findPartnerPortalById,
  isPartnerProActive,
  toPublicPartnerPortal,
  updatePartnerPortalByAdmin,
  type PartnerEntityType,
} from './partnerPortal.service.js';
import {
  appendPortalDossierEvent,
  migratePortalDossierHistory,
  readPortalDossierOnDemand,
} from './portalAuditDossier.service.js';
import { publishPartnerLiveEvent } from './partnerRealtimeBus.service.js';

export const MAX_SECURITY_STRIKES_BEFORE_SUSPENSION = 3;

export type ProPdfDocumentKind =
  | 'CONTRAT_EXPLOITATION'
  | 'CONDITIONS_PRESTATION'
  | 'DEVIS_TARIFAIRE'
  | 'LICENCE_BEAT'
  | 'MANDAT_GESTION'
  | 'AUTRE_PRO';

export interface LabelRosterArtistRecord {
  id: string;
  labelPortalId: string;
  artistName: string;
  stageBio: string;
  royaltySplitPct: number;
  contractStatus: 'ACTIVE' | 'DEVELOPMENT' | 'ARCHIVED';
  linkedArtistPortalId: string | null;
  notes: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ProPdfDocumentRecord {
  id: string;
  ownerPortalId: string;
  ownerName: string;
  title: string;
  documentKind: ProPdfDocumentKind;
  summary: string;
  fileUrl: string;
  fileSizeBytes: number;
  fileSha256: string;
  visibility: 'PRO_NETWORK_ONLY' | 'SHARED_COLLAB_ONLY';
  sharedWithPortalId: string | null;
  isHiddenByAdmin: boolean;
  consultationsCount: number;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface PortalSecurityStrikeRecord {
  id: string;
  portalId: string;
  portalName: string;
  reasonCode: string;
  severity: 'MEDIUM' | 'HIGH' | 'CRITICAL';
  details: string;
  detectedSignatures: string[];
  triggeredAutoSuspension: boolean;
  createdAtIso: string;
}

export interface PortalRecoverySnapshotRecord {
  id: string;
  sourcePortalId: string;
  sourceSlug: string;
  sourceEntityName: string;
  createdBy: string;
  snapshotSha256: string;
  payload: Record<string, unknown>;
  restoredToPortalId: string | null;
  createdAtIso: string;
}

const CONTRACTS_DIR = path.resolve(process.cwd(), 'storage', 'contracts');

const memoryRoster = new Map<string, LabelRosterArtistRecord>();
const memoryPdfDocs = new Map<string, ProPdfDocumentRecord>();
const memoryPdfBuffers = new Map<string, Buffer>();
const memoryStrikes = new Map<string, PortalSecurityStrikeRecord>();
const memorySnapshots = new Map<string, PortalRecoverySnapshotRecord>();

export function isMultiArtistLabelEntity(entityType: PartnerEntityType): boolean {
  return entityType === 'LABEL' || entityType === 'RECORD_HOUSE';
}

// ============================================================================
// 1. GESTION MULTI-ARTISTES (LABELS & MAISONS DE DISQUE)
// ============================================================================

export async function listLabelRosterArtists(labelPortalId: string): Promise<LabelRosterArtistRecord[]> {
  const byId = new Map<string, LabelRosterArtistRecord>();
  for (const r of memoryRoster.values()) {
    if (r.labelPortalId === labelPortalId) byId.set(r.id, r);
  }

  const admin = getServerSupabaseAdmin();
  if (admin && process.env.VITEST !== 'true') {
    try {
      const { data, error } = await admin
        .from('label_roster_artists')
        .select('*')
        .eq('label_portal_id', labelPortalId)
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const r = row as Record<string, unknown>;
          const mapped: LabelRosterArtistRecord = {
            id: String(r.id),
            labelPortalId: String(r.label_portal_id),
            artistName: String(r.artist_name),
            stageBio: String(r.stage_bio || ''),
            royaltySplitPct: Number(r.royalty_split_pct ?? 50),
            contractStatus: (String(r.contract_status || 'ACTIVE') as LabelRosterArtistRecord['contractStatus']),
            linkedArtistPortalId: r.linked_artist_portal_id ? String(r.linked_artist_portal_id) : null,
            notes: String(r.notes || ''),
            createdAtIso: String(r.created_at || new Date().toISOString()),
            updatedAtIso: String(r.updated_at || new Date().toISOString()),
          };
          byId.set(mapped.id, mapped);
          memoryRoster.set(mapped.id, mapped);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }

  return Array.from(byId.values()).sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
}

export async function addLabelRosterArtist(params: {
  labelPortalId: string;
  labelName: string;
  entityType: PartnerEntityType;
  artistName: string;
  stageBio?: string;
  royaltySplitPct?: number;
  contractStatus?: 'ACTIVE' | 'DEVELOPMENT' | 'ARCHIVED';
  notes?: string;
}): Promise<{ ok: true; artist: LabelRosterArtistRecord } | { ok: false; error: string }> {
  if (!isMultiArtistLabelEntity(params.entityType)) {
    return {
      ok: false,
      error: 'La gestion multi-artistes est exclusivement réservée aux Labels et Maisons de Disque.',
    };
  }
  const cleanName = params.artistName.trim();
  if (cleanName.length < 2) {
    return { ok: false, error: 'Le nom de l’artiste doit contenir au moins 2 caractères.' };
  }

  const existing = await listLabelRosterArtists(params.labelPortalId);
  if (existing.some((a) => a.artistName.toLowerCase() === cleanName.toLowerCase())) {
    return { ok: false, error: `L’artiste « ${cleanName} » figure déjà dans votre roster.` };
  }

  const nowIso = new Date().toISOString();
  const record: LabelRosterArtistRecord = {
    id: `rost-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    labelPortalId: params.labelPortalId,
    artistName: cleanName,
    stageBio: (params.stageBio || '').trim(),
    royaltySplitPct: Math.max(0, Math.min(100, Number(params.royaltySplitPct ?? 50))),
    contractStatus: params.contractStatus || 'ACTIVE',
    linkedArtistPortalId: null,
    notes: (params.notes || '').trim(),
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
  memoryRoster.set(record.id, record);

  const admin = getServerSupabaseAdmin();
  if (admin && process.env.VITEST !== 'true') {
    await admin
      .from('label_roster_artists')
      .upsert({
        id: record.id,
        label_portal_id: record.labelPortalId,
        artist_name: record.artistName,
        stage_bio: record.stageBio,
        royalty_split_pct: record.royaltySplitPct,
        contract_status: record.contractStatus,
        linked_artist_portal_id: record.linkedArtistPortalId,
        notes: record.notes,
        created_at: record.createdAtIso,
        updated_at: record.updatedAtIso,
      })
      .then(
        () => {},
        () => {}
      );
  }

  await appendPortalDossierEvent({
    portalId: params.labelPortalId,
    portalName: params.labelName,
    actorRole: 'PARTNER',
    actionCode: 'LABEL_ROSTER_ARTIST_ADDED',
    summary: `Artiste ajouté au roster du label : ${record.artistName} (part ${record.royaltySplitPct}%).`,
    metadata: { rosterArtistId: record.id, artistName: record.artistName },
  });

  return { ok: true, artist: record };
}

export async function removeLabelRosterArtist(params: {
  labelPortalId: string;
  labelName: string;
  rosterArtistId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const existing = await listLabelRosterArtists(params.labelPortalId);
  const target = existing.find((a) => a.id === params.rosterArtistId);
  if (!target) return { ok: false, error: 'Artiste introuvable dans votre roster.' };

  memoryRoster.delete(target.id);
  const admin = getServerSupabaseAdmin();
  if (admin && process.env.VITEST !== 'true') {
    await admin
      .from('label_roster_artists')
      .delete()
      .eq('id', target.id)
      .eq('label_portal_id', params.labelPortalId)
      .then(
        () => {},
        () => {}
      );
  }

  await appendPortalDossierEvent({
    portalId: params.labelPortalId,
    portalName: params.labelName,
    actorRole: 'PARTNER',
    actionCode: 'LABEL_ROSTER_ARTIST_REMOVED',
    summary: `Artiste retiré du roster : ${target.artistName}.`,
    metadata: { rosterArtistId: target.id, artistName: target.artistName },
  });

  return { ok: true };
}

// ============================================================================
// 2. COFFRE CONTRATS PDF VÉRIFIÉS ANTI-SCRIPTS & AUTO-SUSPENSION (3 STRIKES)
// ============================================================================

export async function listPortalSecurityStrikes(portalId?: string): Promise<PortalSecurityStrikeRecord[]> {
  const byId = new Map<string, PortalSecurityStrikeRecord>();
  for (const s of memoryStrikes.values()) {
    if (!portalId || s.portalId === portalId) byId.set(s.id, s);
  }

  const admin = getServerSupabaseAdmin();
  if (admin && process.env.VITEST !== 'true') {
    try {
      let query = admin.from('portal_security_strikes').select('*').order('created_at', { ascending: false }).limit(200);
      if (portalId) query = query.eq('portal_id', portalId);
      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const r = row as Record<string, unknown>;
          const mapped: PortalSecurityStrikeRecord = {
            id: String(r.id),
            portalId: String(r.portal_id),
            portalName: String(r.portal_name || ''),
            reasonCode: String(r.reason_code || ''),
            severity: (String(r.severity || 'HIGH') as PortalSecurityStrikeRecord['severity']),
            details: String(r.details || ''),
            detectedSignatures: Array.isArray(r.detected_signatures)
              ? r.detected_signatures.map((x) => String(x))
              : [],
            triggeredAutoSuspension: Boolean(r.triggered_auto_suspension),
            createdAtIso: String(r.created_at || new Date().toISOString()),
          };
          byId.set(mapped.id, mapped);
          memoryStrikes.set(mapped.id, mapped);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }

  return Array.from(byId.values()).sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
}

async function recordPortalSecurityStrike(params: {
  portalId: string;
  portalName: string;
  reasonCode: string;
  details: string;
  detectedSignatures: string[];
}): Promise<{ strike: PortalSecurityStrikeRecord; strikesCount: number; suspendedForInvestigation: boolean }> {
  const prior = await listPortalSecurityStrikes(params.portalId);
  const nextCount = prior.length + 1;
  const triggeredAutoSuspension = nextCount >= MAX_SECURITY_STRIKES_BEFORE_SUSPENSION;

  const strike: PortalSecurityStrikeRecord = {
    id: `strk-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    portalId: params.portalId,
    portalName: params.portalName,
    reasonCode: params.reasonCode,
    severity: triggeredAutoSuspension ? 'CRITICAL' : 'HIGH',
    details: params.details,
    detectedSignatures: params.detectedSignatures,
    triggeredAutoSuspension,
    createdAtIso: new Date().toISOString(),
  };
  memoryStrikes.set(strike.id, strike);

  const admin = getServerSupabaseAdmin();
  if (admin && process.env.VITEST !== 'true') {
    await admin
      .from('portal_security_strikes')
      .insert({
        id: strike.id,
        portal_id: strike.portalId,
        portal_name: strike.portalName,
        reason_code: strike.reasonCode,
        severity: strike.severity,
        details: strike.details,
        detected_signatures: strike.detectedSignatures,
        triggered_auto_suspension: strike.triggeredAutoSuspension,
        created_at: strike.createdAtIso,
      })
      .then(
        () => {},
        () => {}
      );
  }

  await appendPortalDossierEvent({
    portalId: params.portalId,
    portalName: params.portalName,
    actorRole: 'SYSTEM',
    actionCode: triggeredAutoSuspension
      ? 'PORTAL_AUTO_SUSPENDED_FOR_INVESTIGATION'
      : 'PDF_MALICIOUS_SCRIPT_STRIKE',
    summary: triggeredAutoSuspension
      ? `Suspension automatique pour enquête après ${nextCount}/${MAX_SECURITY_STRIKES_BEFORE_SUSPENSION} avertissements : ${params.details}`
      : `Avertissement sécurité ${nextCount}/${MAX_SECURITY_STRIKES_BEFORE_SUSPENSION} : ${params.details}`,
    metadata: {
      strikeId: strike.id,
      strikesCount: nextCount,
      detectedSignatures: params.detectedSignatures,
      triggeredAutoSuspension,
    },
  });

  if (triggeredAutoSuspension) {
    await updatePartnerPortalByAdmin(params.portalId, { isActive: false });
    if (admin && process.env.VITEST !== 'true') {
      await admin
        .from('partner_portals')
        .update({
          security_strikes_count: nextCount,
          suspended_for_investigation: true,
          suspension_reason: `Suspension automatique pour enquête (${nextCount} tentatives de chargement PDF avec scripts actifs).`,
        })
        .eq('id', params.portalId)
        .then(
          () => {},
          () => {}
        );
    }
    publishPartnerLiveEvent(params.portalId, {
      type: 'SECURITY_ALERT',
      title: 'Compte momentanément suspendu pour enquête sécurité',
      preview: `${nextCount} documents PDF suspects bloqués. Contactez la modération DROP.`,
    });
  } else if (admin && process.env.VITEST !== 'true') {
    await admin
      .from('partner_portals')
      .update({ security_strikes_count: nextCount })
      .eq('id', params.portalId)
      .then(
        () => {},
        () => {}
      );
  }

  return {
    strike,
    strikesCount: nextCount,
    suspendedForInvestigation: triggeredAutoSuspension,
  };
}

export async function uploadAndVerifyProPdfDocument(params: {
  ownerPortalId: string;
  ownerSlug: string;
  ownerName: string;
  title: string;
  documentKind: ProPdfDocumentKind;
  summary?: string;
  visibility?: 'PRO_NETWORK_ONLY' | 'SHARED_COLLAB_ONLY';
  sharedWithPortalId?: string | null;
  pdfBuffer: Buffer;
}): Promise<
  | { ok: true; document: ProPdfDocumentRecord }
  | {
      ok: false;
      code: string;
      error: string;
      strikesCount?: number;
      maxStrikes?: number;
      suspendedForInvestigation?: boolean;
      detectedThreats?: string[];
    }
> {
  const scan = scanPdfBufferForScripts(params.pdfBuffer);
  if (!scan.safe) {
    // Si c'est un vrai PDF mais contenant des scripts / actions dangereuses -> STRIKE automatique !
    if (scan.validPdfStructure && scan.detectedThreats.length > 0) {
      const strikeOutcome = await recordPortalSecurityStrike({
        portalId: params.ownerPortalId,
        portalName: params.ownerName,
        reasonCode: 'MALICIOUS_PDF_SCRIPT',
        details: `Tentative de dépôt du PDF « ${params.title.trim()} » contenant des scripts ou actions actives (${scan.detectedThreats.join(', ')}).`,
        detectedSignatures: scan.detectedThreats,
      });

      return {
        ok: false,
        code: strikeOutcome.suspendedForInvestigation
          ? 'PORTAL_SUSPENDED_FOR_INVESTIGATION'
          : 'PDF_MALICIOUS_SCRIPT_DETECTED',
        error: strikeOutcome.suspendedForInvestigation
          ? `Document rejeté : scripts dangereux détectés (${scan.detectedThreats.join(', ')}). Avertissement ${strikeOutcome.strikesCount}/${MAX_SECURITY_STRIKES_BEFORE_SUSPENSION} atteint — votre espace est momentanément suspendu pour enquête sécurité.`
          : `Document PDF rejeté : scripts ou actions actives détectés (${scan.detectedThreats.join(', ')}). Avertissement sécurité ${strikeOutcome.strikesCount}/${MAX_SECURITY_STRIKES_BEFORE_SUSPENSION} (suspension automatique à ${MAX_SECURITY_STRIKES_BEFORE_SUSPENSION}).`,
        strikesCount: strikeOutcome.strikesCount,
        maxStrikes: MAX_SECURITY_STRIKES_BEFORE_SUSPENSION,
        suspendedForInvestigation: strikeOutcome.suspendedForInvestigation,
        detectedThreats: scan.detectedThreats,
      };
    }

    return {
      ok: false,
      code: 'INVALID_PDF_FILE',
      error: scan.reason || 'Document PDF invalide.',
      detectedThreats: scan.detectedThreats,
    };
  }

  const docId = `pdf-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const fileUuid = `${crypto.randomUUID()}.pdf`;
  let fileUrl = `/api/partner/network/documents/${encodeURIComponent(docId)}/download`;

  const sb = getServerSupabase();
  if (sb && process.env.VITEST !== 'true') {
    try {
      const storagePath = `${params.ownerSlug}/${fileUuid}`;
      const { error: uploadErr } = await sb.storage
        .from('pro_contracts')
        .upload(storagePath, params.pdfBuffer, {
          contentType: 'application/pdf',
          upsert: true,
        });
      if (!uploadErr) {
        // Référence privée interne : jamais d'URL publique permanente sur un contrat confidentiel
        fileUrl = `storage://pro_contracts/${storagePath}`;
      }
    } catch {
      // Fallback disque/mémoire sécurisé
    }
  }

  // Conservation disque / mémoire pour téléchargement contrôlé côté API
  memoryPdfBuffers.set(docId, Buffer.from(params.pdfBuffer));
  if (process.env.VITEST !== 'true') {
    try {
      await fsPromises.mkdir(CONTRACTS_DIR, { recursive: true });
      await fsPromises.writeFile(path.join(CONTRACTS_DIR, `${docId}.pdf`), params.pdfBuffer);
    } catch {
      // Lecture seule serverless : storage Supabase + cache mémoire
    }
  }

  const nowIso = new Date().toISOString();
  const doc: ProPdfDocumentRecord = {
    id: docId,
    ownerPortalId: params.ownerPortalId,
    ownerName: params.ownerName,
    title: params.title.trim(),
    documentKind: params.documentKind,
    summary: (params.summary || '').trim(),
    fileUrl,
    fileSizeBytes: scan.sizeBytes,
    fileSha256: scan.sha256,
    visibility: params.visibility || 'PRO_NETWORK_ONLY',
    sharedWithPortalId: params.sharedWithPortalId?.trim() || null,
    isHiddenByAdmin: false,
    consultationsCount: 0,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
  memoryPdfDocs.set(doc.id, doc);

  const admin = getServerSupabaseAdmin();
  if (admin && process.env.VITEST !== 'true') {
    await admin
      .from('pro_pdf_documents')
      .upsert({
        id: doc.id,
        owner_portal_id: doc.ownerPortalId,
        owner_name: doc.ownerName,
        title: doc.title,
        document_kind: doc.documentKind,
        summary: doc.summary,
        file_url: doc.fileUrl,
        file_size_bytes: doc.fileSizeBytes,
        file_sha256: doc.fileSha256,
        visibility: doc.visibility,
        shared_with_portal_id: doc.sharedWithPortalId,
        is_hidden_by_admin: doc.isHiddenByAdmin,
        consultations_count: doc.consultationsCount,
        created_at: doc.createdAtIso,
        updated_at: doc.updatedAtIso,
      })
      .then(
        () => {},
        () => {}
      );
  }

  await appendPortalDossierEvent({
    portalId: params.ownerPortalId,
    portalName: params.ownerName,
    actorRole: 'PARTNER',
    actionCode: 'PRO_PDF_DOCUMENT_UPLOADED',
    summary: `Document PDF vérifié publié : « ${doc.title} » (${doc.documentKind}, SHA-256 ${doc.fileSha256.slice(0, 12)}…).`,
    metadata: { documentId: doc.id, documentKind: doc.documentKind, sizeBytes: doc.fileSizeBytes },
  });

  if (doc.sharedWithPortalId) {
    publishPartnerLiveEvent(doc.sharedWithPortalId, {
      type: 'CONTRACT_SHARED',
      title: `Nouveau contrat PDF partagé par ${params.ownerName}`,
      preview: doc.title,
      refId: doc.id,
    });
  }

  return { ok: true, document: doc };
}

async function loadAllPdfDocs(): Promise<ProPdfDocumentRecord[]> {
  const byId = new Map<string, ProPdfDocumentRecord>();
  for (const d of memoryPdfDocs.values()) byId.set(d.id, d);

  const admin = getServerSupabaseAdmin();
  if (admin && process.env.VITEST !== 'true') {
    try {
      const { data, error } = await admin
        .from('pro_pdf_documents')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(300);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const r = row as Record<string, unknown>;
          const mapped: ProPdfDocumentRecord = {
            id: String(r.id),
            ownerPortalId: String(r.owner_portal_id),
            ownerName: String(r.owner_name || ''),
            title: String(r.title || ''),
            documentKind: String(r.document_kind || 'CONTRAT_EXPLOITATION') as ProPdfDocumentKind,
            summary: String(r.summary || ''),
            fileUrl: String(r.file_url || ''),
            fileSizeBytes: Math.max(0, Number(r.file_size_bytes || 0)),
            fileSha256: String(r.file_sha256 || ''),
            visibility:
              String(r.visibility) === 'SHARED_COLLAB_ONLY'
                ? 'SHARED_COLLAB_ONLY'
                : 'PRO_NETWORK_ONLY',
            sharedWithPortalId: r.shared_with_portal_id ? String(r.shared_with_portal_id) : null,
            isHiddenByAdmin: Boolean(r.is_hidden_by_admin),
            consultationsCount: Math.max(0, Number(r.consultations_count || 0)),
            createdAtIso: String(r.created_at || new Date().toISOString()),
            updatedAtIso: String(r.updated_at || new Date().toISOString()),
          };
          byId.set(mapped.id, mapped);
          memoryPdfDocs.set(mapped.id, mapped);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }

  return Array.from(byId.values()).sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
}

export async function listProPdfDocumentsForOwner(ownerPortalId: string): Promise<ProPdfDocumentRecord[]> {
  const all = await loadAllPdfDocs();
  return all.filter((d) => d.ownerPortalId === ownerPortalId && !d.isHiddenByAdmin);
}

export async function listProPdfDocumentsForProfile(params: {
  targetPortalId: string;
  viewerPortalId: string;
  viewerIsPro: boolean;
}) {
  const all = await loadAllPdfDocs();
  const visible = all.filter(
    (d) =>
      d.ownerPortalId === params.targetPortalId &&
      !d.isHiddenByAdmin &&
      (d.visibility === 'PRO_NETWORK_ONLY' ||
        d.ownerPortalId === params.viewerPortalId ||
        d.sharedWithPortalId === params.viewerPortalId)
  );

  const isOwner = params.targetPortalId === params.viewerPortalId;
  const canOpenPdf = isOwner || params.viewerIsPro;

  return visible.map((d) => ({
    id: d.id,
    ownerPortalId: d.ownerPortalId,
    ownerName: d.ownerName,
    title: d.title,
    documentKind: d.documentKind,
    summary: d.summary,
    fileSizeBytes: d.fileSizeBytes,
    fileSha256: d.fileSha256,
    consultationsCount: d.consultationsCount,
    createdAtIso: d.createdAtIso,
    canConsultPdf: canOpenPdf,
    // Ne transmet JAMAIS l'URL directe du PDF à un compte gratuit non habilité !
    downloadUrl: canOpenPdf ? `/api/partner/network/documents/${encodeURIComponent(d.id)}/download` : null,
  }));
}

export async function readAuthorizedProPdfDocument(params: {
  documentId: string;
  viewerPortalId: string;
  viewerIsPro: boolean;
  isAdmin?: boolean;
}): Promise<
  | { ok: true; document: ProPdfDocumentRecord; buffer: Buffer | null; redirectUrl?: string }
  | { ok: false; statusCode: number; code?: string; error: string }
> {
  const all = await loadAllPdfDocs();
  const doc = all.find((d) => d.id === params.documentId && !d.isHiddenByAdmin);
  if (!doc) {
    return { ok: false, statusCode: 404, error: 'Document PDF introuvable.' };
  }

  const isOwner = doc.ownerPortalId === params.viewerPortalId;
  if (!params.isAdmin && !isOwner && !params.viewerIsPro) {
    return {
      ok: false,
      statusCode: 403,
      code: 'PRO_SUBSCRIPTION_REQUIRED',
      error: 'La consultation des contrats et documents PDF est réservée aux professionnels habilités (DROP Pro).',
    };
  }
  if (
    !params.isAdmin &&
    !isOwner &&
    doc.visibility === 'SHARED_COLLAB_ONLY' &&
    doc.sharedWithPortalId !== params.viewerPortalId
  ) {
    return { ok: false, statusCode: 403, error: 'Document réservé à une collaboration spécifique.' };
  }

  doc.consultationsCount += 1;
  doc.updatedAtIso = new Date().toISOString();
  memoryPdfDocs.set(doc.id, doc);

  const adminSb = getServerSupabaseAdmin();
  if (adminSb && process.env.VITEST !== 'true') {
    try {
      await adminSb
        .from('pro_pdf_documents')
        .update({
          consultations_count: doc.consultationsCount,
          updated_at: doc.updatedAtIso,
        })
        .eq('id', doc.id);
    } catch {
      // Non bloquant
    }
  }

  const memBuf = memoryPdfBuffers.get(doc.id);
  if (memBuf) {
    return { ok: true, document: doc, buffer: memBuf };
  }

  try {
    const diskBuf = await fsPromises.readFile(path.join(CONTRACTS_DIR, `${doc.id}.pdf`));
    return { ok: true, document: doc, buffer: diskBuf };
  } catch {
    // Téléchargement authentifié côté serveur depuis le bucket PRIVÉ pro_contracts (conserve CSP: sandbox)
    if (adminSb && doc.fileUrl.startsWith('storage://pro_contracts/')) {
      const storagePath = doc.fileUrl.slice('storage://pro_contracts/'.length);
      try {
        const { data: blob, error: dlErr } = await adminSb.storage
          .from('pro_contracts')
          .download(storagePath);
        if (!dlErr && blob) {
          const arrBuf = await blob.arrayBuffer();
          const buf = Buffer.from(arrBuf);
          memoryPdfBuffers.set(doc.id, buf);
          return { ok: true, document: doc, buffer: buf };
        }
      } catch {
        // Poursuit vers 404 propre
      }
    }
    return { ok: false, statusCode: 404, error: 'Binaire PDF temporairement indisponible.' };
  }
}

export async function deleteProPdfDocument(params: {
  ownerPortalId: string;
  ownerName: string;
  documentId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const all = await loadAllPdfDocs();
  const target = all.find((d) => d.id === params.documentId && d.ownerPortalId === params.ownerPortalId);
  if (!target) return { ok: false, error: 'Document introuvable sur votre portail.' };

  memoryPdfDocs.delete(target.id);
  memoryPdfBuffers.delete(target.id);

  const admin = getServerSupabaseAdmin();
  if (admin && process.env.VITEST !== 'true') {
    await admin
      .from('pro_pdf_documents')
      .delete()
      .eq('id', target.id)
      .eq('owner_portal_id', params.ownerPortalId)
      .then(
        () => {},
        () => {}
      );
  }

  await appendPortalDossierEvent({
    portalId: params.ownerPortalId,
    portalName: params.ownerName,
    actorRole: 'PARTNER',
    actionCode: 'PRO_PDF_DOCUMENT_DELETED',
    summary: `Document PDF retiré : « ${target.title} ».`,
    metadata: { documentId: target.id },
  });

  return { ok: true };
}

// ============================================================================
// 3. CONTINUITÉ, SNAPSHOT DE SECOURS SIGNÉ & MIGRATION DE COMPTE
// ============================================================================

export async function createPortalRecoverySnapshot(params: {
  portalId: string;
  createdBy: string;
}): Promise<{ ok: true; snapshot: PortalRecoverySnapshotRecord } | { ok: false; error: string }> {
  const raw = await findPartnerPortalById(params.portalId);
  if (!raw) return { ok: false, error: 'Portail introuvable pour sauvegarde.' };

  const pub = toPublicPartnerPortal(raw);
  const [roster, pdfDocs, strikes, dossier] = await Promise.all([
    listLabelRosterArtists(pub.id),
    listProPdfDocumentsForOwner(pub.id),
    listPortalSecurityStrikes(pub.id),
    readPortalDossierOnDemand({ portalId: pub.id, limit: 250, offset: 0 }),
  ]);

  const payload = {
    schemaVersion: 'DROP_PORTAL_SNAPSHOT_V1',
    exportedAtIso: new Date().toISOString(),
    portal: pub,
    rosterArtists: roster,
    pdfDocuments: pdfDocs,
    securityStrikes: strikes,
    dossierEventsCount: dossier.totalEvents,
    dossierRecentEvents: dossier.events,
  };

  const snapshotSha256 = crypto
    .createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('hex');

  const snapshot: PortalRecoverySnapshotRecord = {
    id: `snap-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    sourcePortalId: pub.id,
    sourceSlug: pub.slug,
    sourceEntityName: pub.entityName,
    createdBy: params.createdBy,
    snapshotSha256,
    payload,
    restoredToPortalId: null,
    createdAtIso: new Date().toISOString(),
  };
  memorySnapshots.set(snapshot.id, snapshot);

  const admin = getServerSupabaseAdmin();
  if (admin && process.env.VITEST !== 'true') {
    await admin
      .from('portal_recovery_snapshots')
      .insert({
        id: snapshot.id,
        source_portal_id: snapshot.sourcePortalId,
        source_slug: snapshot.sourceSlug,
        source_entity_name: snapshot.sourceEntityName,
        created_by: snapshot.createdBy,
        snapshot_sha256: snapshot.snapshotSha256,
        payload: snapshot.payload,
        created_at: snapshot.createdAtIso,
      })
      .then(
        () => {},
        () => {}
      );
  }

  await appendPortalDossierEvent({
    portalId: pub.id,
    portalName: pub.entityName,
    actorRole: 'ADMIN',
    actionCode: 'PORTAL_RECOVERY_SNAPSHOT_CREATED',
    summary: `Snapshot de reprise signé SHA-256 créé (${snapshot.id}) par ${params.createdBy}.`,
    metadata: { snapshotId: snapshot.id, snapshotSha256 },
  });

  return { ok: true, snapshot };
}

/**
 * Reprise d'urgence / Migration : transfère le roster, les contrats PDF et tout l'historique
 * du dossier chronologique d'un ancien portail (supprimé/suspendu) vers un nouveau portail recréé.
 */
export async function migratePortalDataToTargetPortal(params: {
  sourcePortalId: string;
  targetPortalId: string;
  adminName: string;
}): Promise<
  | {
      ok: true;
      migratedRosterCount: number;
      migratedDocumentsCount: number;
      migratedDossierEventsCount: number;
      snapshotId: string;
    }
  | { ok: false; error: string }
> {
  if (params.sourcePortalId === params.targetPortalId) {
    return { ok: false, error: 'Le portail source et le portail cible doivent être différents.' };
  }

  const [source, target] = await Promise.all([
    findPartnerPortalById(params.sourcePortalId),
    findPartnerPortalById(params.targetPortalId),
  ]);
  if (!source) return { ok: false, error: 'Portail source introuvable.' };
  if (!target) return { ok: false, error: 'Portail cible introuvable.' };

  // 1. Prend automatiquement un snapshot de sécurité avant migration
  const snapRes = await createPortalRecoverySnapshot({
    portalId: source.id,
    createdBy: params.adminName,
  });
  const snapshotId = snapRes.ok ? snapRes.snapshot.id : 'snap-inline';

  // 2. Migre les artistes du roster
  const roster = await listLabelRosterArtists(source.id);
  let migratedRosterCount = 0;
  for (const r of roster) {
    r.labelPortalId = target.id;
    r.updatedAtIso = new Date().toISOString();
    memoryRoster.set(r.id, r);
    migratedRosterCount += 1;
  }

  // 3. Migre les contrats PDF vérifiés
  const docs = await listProPdfDocumentsForOwner(source.id);
  let migratedDocumentsCount = 0;
  for (const d of docs) {
    d.ownerPortalId = target.id;
    d.ownerName = target.entityName;
    d.updatedAtIso = new Date().toISOString();
    memoryPdfDocs.set(d.id, d);
    migratedDocumentsCount += 1;
  }

  const admin = getServerSupabaseAdmin();
  if (admin && process.env.VITEST !== 'true') {
    await Promise.allSettled([
      admin.from('label_roster_artists').update({ label_portal_id: target.id }).eq('label_portal_id', source.id),
      admin
        .from('pro_pdf_documents')
        .update({ owner_portal_id: target.id, owner_name: target.entityName })
        .eq('owner_portal_id', source.id),
      admin.from('pro_portfolio_demos').update({ portal_id: target.id }).eq('portal_id', source.id),
      admin.from('partner_track_submissions').update({ portal_id: target.id }).eq('portal_id', source.id),
      admin.from('partner_payout_requests').update({ portal_id: target.id }).eq('portal_id', source.id),
      admin.from('partner_portals').update({ migrated_to_portal_id: target.id }).eq('id', source.id),
    ]);
  }

  // 4. Transfère l'intégralité du dossier historique chronologique
  const dossierMigration = await migratePortalDossierHistory({
    sourcePortalId: source.id,
    targetPortalId: target.id,
    targetPortalName: target.entityName,
  });

  return {
    ok: true,
    migratedRosterCount,
    migratedDocumentsCount,
    migratedDossierEventsCount: dossierMigration.migratedCount,
    snapshotId,
  };
}

export function resetProDocumentsAndRosterForTests(): void {
  memoryRoster.clear();
  memoryPdfDocs.clear();
  memoryPdfBuffers.clear();
  memoryStrikes.clear();
  memorySnapshots.clear();
}

export { isPartnerProActive };
