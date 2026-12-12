/**
 * Dossier d'Audit Chronologique Dormant (Cold Storage par Portail DROP).
 *
 * Architecture ZÉRO RAM au repos :
 * - Chaque action (connexion, soumission, démo, contrat PDF, alerte script, négociation,
 *   match, signalement, modération, migration) est horodatée (ISO + UTC) et chaînée en SHA-256.
 * - Aucune liste complète d'historique n'est gardée en RAM : les événements sont écrits
 *   en mode append-only vers Postgres (`portal_audit_dossier_events`) ET/OU vers un fichier
 *   froid dédié par portail (`storage/dossiers/<portalId>.jsonl`).
 * - Le dossier reste totalement « en sommeil » jusqu'à ce qu'un Admin DROP le sollicite
 *   à la demande (lecture paginée ou export forensic complet).
 */
import crypto from 'node:crypto';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import { getServerSupabaseAdmin } from '../../src/services/cloud/serverSupabaseBridge.js';

export interface PortalDossierEvent {
  id: string;
  portalId: string;
  portalName: string;
  actorRole: 'PARTNER' | 'ADMIN' | 'SYSTEM';
  actionCode: string;
  summary: string;
  metadata: Record<string, unknown>;
  prevHash: string;
  eventHash: string;
  recordedAtIso: string;
}

const DOSSIERS_DIR = path.resolve(process.cwd(), 'storage', 'dossiers');

// Seul le dernier hash par portail (~64 octets) reste en mémoire pour le chaînage SHA-256
const lastHashByPortal = new Map<string, string>();
// Repli mémoire ultra-léger uniquement utilisé en environnement sans disque ni Postgres (ex. tests)
const fallbackTestEventsByPortal = new Map<string, PortalDossierEvent[]>();

function sanitizePortalFileId(portalId: string): string {
  return portalId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96) || 'unknown_portal';
}

function getDossierFilePath(portalId: string): string {
  return path.join(DOSSIERS_DIR, `${sanitizePortalFileId(portalId)}.jsonl`);
}

function computeDossierEventHash(params: {
  prevHash: string;
  portalId: string;
  actionCode: string;
  summary: string;
  recordedAtIso: string;
}): string {
  return crypto
    .createHash('sha256')
    .update(
      `${params.prevHash}|${params.portalId}|${params.actionCode}|${params.summary}|${params.recordedAtIso}`
    )
    .digest('hex');
}

function mapDossierRow(row: Record<string, unknown>): PortalDossierEvent {
  return {
    id: String(row.id),
    portalId: String(row.portal_id),
    portalName: String(row.portal_name || ''),
    actorRole: (String(row.actor_role || 'PARTNER') as PortalDossierEvent['actorRole']),
    actionCode: String(row.action_code || 'EVENT'),
    summary: String(row.summary || ''),
    metadata:
      row.metadata && typeof row.metadata === 'object'
        ? (row.metadata as Record<string, unknown>)
        : {},
    prevHash: String(row.prev_hash || 'GENESIS'),
    eventHash: String(row.event_hash || ''),
    recordedAtIso: String(row.recorded_at || new Date().toISOString()),
  };
}

export async function appendPortalDossierEvent(params: {
  portalId: string;
  portalName: string;
  actorRole?: 'PARTNER' | 'ADMIN' | 'SYSTEM';
  actionCode: string;
  summary: string;
  metadata?: Record<string, unknown>;
}): Promise<PortalDossierEvent> {
  const recordedAtIso = new Date().toISOString();
  const admin = getServerSupabaseAdmin();
  let prevHash = lastHashByPortal.get(params.portalId);
  if (!prevHash && admin && process.env.VITEST !== 'true') {
    // Reprise froide après cold start : relire le dernier hash en Postgres pour préserver la chaîne SHA-256
    try {
      const { data: latestRow } = await admin
        .from('portal_audit_dossier_events')
        .select('event_hash')
        .eq('portal_id', params.portalId)
        .order('recorded_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (latestRow && typeof latestRow.event_hash === 'string' && latestRow.event_hash.length > 0) {
        prevHash = latestRow.event_hash;
      }
    } catch {
      // Fallback GENESIS
    }
  }
  if (!prevHash) prevHash = 'GENESIS';
  const eventHash = computeDossierEventHash({
    prevHash,
    portalId: params.portalId,
    actionCode: params.actionCode,
    summary: params.summary,
    recordedAtIso,
  });

  const event: PortalDossierEvent = {
    id: `dos-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    portalId: params.portalId,
    portalName: params.portalName,
    actorRole: params.actorRole || 'PARTNER',
    actionCode: params.actionCode,
    summary: params.summary,
    metadata: params.metadata || {},
    prevHash,
    eventHash,
    recordedAtIso,
  };

  lastHashByPortal.set(params.portalId, eventHash);

  // 1. Écriture froide Postgres (zéro RAM serveur)
  let persistedInDb = false;
  if (admin && process.env.VITEST !== 'true') {
    try {
      const { error } = await admin.from('portal_audit_dossier_events').insert({
        id: event.id,
        portal_id: event.portalId,
        portal_name: event.portalName,
        actor_role: event.actorRole,
        action_code: event.actionCode,
        summary: event.summary,
        metadata: event.metadata,
        prev_hash: event.prevHash,
        event_hash: event.eventHash,
        recorded_at: event.recordedAtIso,
      });
      if (!error) persistedInDb = true;
    } catch {
      // Fallback fichier froid ci-dessous
    }
  }

  // 2. Append-only dans le fichier froid dédié `<portalId>.jsonl` (jamais chargé en RAM au repos)
  let persistedOnDisk = false;
  if (process.env.VITEST !== 'true') {
    try {
      await fsPromises.mkdir(DOSSIERS_DIR, { recursive: true });
      await fsPromises.appendFile(getDossierFilePath(params.portalId), `${JSON.stringify(event)}\n`, 'utf8');
      persistedOnDisk = true;
    } catch {
      // Environnement serverless lecture seule (Vercel Lambda) : Postgres reste la source froide principale
    }
  }

  // 3. Repli tests / sans DB ni disque (borné à 200 entrées par portail)
  if (!persistedInDb && !persistedOnDisk) {
    const arr = fallbackTestEventsByPortal.get(params.portalId) || [];
    arr.push(event);
    if (arr.length > 200) arr.splice(0, arr.length - 200);
    fallbackTestEventsByPortal.set(params.portalId, arr);
  }

  return event;
}

/**
 * Réveil à la demande du dossier d'un portail (ex : Dossier de Xreal).
 * Ne charge QUE le portail sollicité, puis libère la mémoire dès la réponse HTTP envoyée.
 */
export async function readPortalDossierOnDemand(params: {
  portalId: string;
  limit?: number;
  offset?: number;
  actionFilter?: string;
  internalUnbounded?: boolean;
}): Promise<{
  portalId: string;
  storageMode: 'POSTGRES_COLD' | 'DISK_JSONL_COLD' | 'MEMORY_FALLBACK';
  totalEvents: number;
  chainVerified: boolean;
  events: PortalDossierEvent[];
}> {
  const maxAllowed = params.internalUnbounded ? 2000 : 250;
  const limit = Math.min(maxAllowed, Math.max(1, params.limit ?? 80));
  const offset = Math.max(0, params.offset ?? 0);
  const filter = (params.actionFilter || '').trim().toUpperCase();

  let allEvents: PortalDossierEvent[] = [];
  let storageMode: 'POSTGRES_COLD' | 'DISK_JSONL_COLD' | 'MEMORY_FALLBACK' = 'MEMORY_FALLBACK';

  const admin = getServerSupabaseAdmin();
  if (admin && process.env.VITEST !== 'true') {
    try {
      const { data, error } = await admin
        .from('portal_audit_dossier_events')
        .select('*')
        .eq('portal_id', params.portalId)
        .order('recorded_at', { ascending: true })
        .limit(2000);
      if (!error && Array.isArray(data) && data.length > 0) {
        allEvents = data.map((row) => mapDossierRow(row as Record<string, unknown>));
        storageMode = 'POSTGRES_COLD';
      }
    } catch {
      // Fallback fichier JSONL froid
    }
  }

  if (allEvents.length === 0 && process.env.VITEST !== 'true') {
    try {
      const content = await fsPromises.readFile(getDossierFilePath(params.portalId), 'utf8');
      allEvents = content
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => JSON.parse(line) as PortalDossierEvent);
      if (allEvents.length > 0) storageMode = 'DISK_JSONL_COLD';
    } catch {
      // Aucun fichier sur disque pour ce portail
    }
  }

  if (allEvents.length === 0) {
    allEvents = [...(fallbackTestEventsByPortal.get(params.portalId) || [])];
  }

  // Vérification cryptographique stricte de chaque entrée ET du chaînage continu prevHash[i] === eventHash[i-1]
  let chainVerified = true;
  for (let i = 0; i < allEvents.length; i += 1) {
    const ev = allEvents[i];
    if (i > 0 && ev.prevHash !== allEvents[i - 1].eventHash) {
      chainVerified = false;
      break;
    }
    const expected = computeDossierEventHash({
      prevHash: ev.prevHash,
      portalId: ev.portalId,
      actionCode: ev.actionCode,
      summary: ev.summary,
      recordedAtIso: ev.recordedAtIso,
    });
    if (expected !== ev.eventHash) {
      chainVerified = false;
      break;
    }
  }

  const filtered = filter
    ? allEvents.filter(
        (e) =>
          e.actionCode.toUpperCase().includes(filter) ||
          e.summary.toUpperCase().includes(filter)
      )
    : allEvents;

  // Tri décroissant (plus récent en haut) pour lecture rapide par l'Admin
  const reversed = [...filtered].reverse();
  const paged = reversed.slice(offset, offset + limit);

  return {
    portalId: params.portalId,
    storageMode,
    totalEvents: filtered.length,
    chainVerified,
    events: paged,
  };
}

/**
 * Transfère l'intégralité du dossier historique d'un ancien portail vers un portail recréé
 * (garantit la continuité totale en cas de recréation de compte).
 */
export async function migratePortalDossierHistory(params: {
  sourcePortalId: string;
  targetPortalId: string;
  targetPortalName: string;
}): Promise<{ migratedCount: number }> {
  const sourceDossier = await readPortalDossierOnDemand({
    portalId: params.sourcePortalId,
    limit: 2000,
    offset: 0,
    internalUnbounded: true,
  });

  const chronological = [...sourceDossier.events].reverse();
  for (const ev of chronological) {
    await appendPortalDossierEvent({
      portalId: params.targetPortalId,
      portalName: params.targetPortalName,
      actorRole: ev.actorRole,
      actionCode: ev.actionCode,
      summary: `[Repris de ${params.sourcePortalId}] ${ev.summary}`,
      metadata: {
        ...ev.metadata,
        originalRecordedAtIso: ev.recordedAtIso,
        migratedFromPortalId: params.sourcePortalId,
      },
    });
  }

  await appendPortalDossierEvent({
    portalId: params.targetPortalId,
    portalName: params.targetPortalName,
    actorRole: 'ADMIN',
    actionCode: 'PORTAL_HISTORY_MIGRATED',
    summary: `Reprise intégrale de ${chronological.length} événements depuis l’ancien portail ${params.sourcePortalId}.`,
    metadata: {
      sourcePortalId: params.sourcePortalId,
      migratedEventsCount: chronological.length,
    },
  });

  return { migratedCount: chronological.length };
}

export function resetPortalAuditDossierForTests(): void {
  lastHashByPortal.clear();
  fallbackTestEventsByPortal.clear();
}
