/**
 * Service Serveur Portail Exclusif BUGADA (Bureau Gabonais du Droit d'Auteur et des Droits Voisins).
 * Conformité Ordonnance n°0011/PR/2024 (République Gabonaise).
 *
 * RÈGLES NON NÉGOCIABLES :
 * 1. Authentification dédiée scrypt + JWT HMAC scopé `BUGADA_PORTAL` (totalement séparée d'Admin DROP et des Artistes).
 * 2. ZÉRO exposition des utilisateurs finaux (aucun nom d'auditeur, email, userId ou adresse IP).
 * 3. Séparation comptable stricte : les écoutes sponsorisées sont affichées séparément et
 *    EXCLUSIVES de tout calcul de redevances musicales BUGADA.
 * 4. Transparence maximale : audit œuvre par œuvre, membres/ayants droit, clés de répartition,
 *    données temps réel anonymisées, bordereaux certifiés SHA-256 et canal de liaison officiel.
 */
import crypto from 'node:crypto';
import { getServerEnv } from '../config/env.js';
import {
  getServerSupabase,
  getServerSupabaseAdmin,
} from '../../src/services/cloud/serverSupabaseBridge.js';
import type { AlbumNode } from '../../src/shared/types/domain.types.js';
import {
  computeAggregatedRealtimeAnalytics,
  type AggregatedRealtimeAnalytics,
} from './realtimeListeningAnalytics.service.js';

export type BugadaMemberRole = 'AUTEUR' | 'COMPOSITEUR' | 'INTERPRETE' | 'PRODUCTEUR' | 'EDITEUR';
export type BugadaStatementStatus = 'EN_PREPARATION' | 'VALIDE_DROP' | 'CERTIFIE_BUGADA' | 'VERSE';

export interface BugadaPortalAccount {
  id: string;
  accessCode: string;
  officerName: string;
  officerRole: string;
  passwordHash: string;
  isActive: boolean;
  lastLoginAtIso: string | null;
  createdAtIso: string;
  updatedAtIso: string;
}

export type PublicBugadaAccount = Omit<BugadaPortalAccount, 'passwordHash'>;

export interface BugadaMemberRecord {
  id: string;
  memberName: string;
  affiliationNumber: string;
  ipiCode: string;
  memberRoles: BugadaMemberRole[];
  verificationStatus: 'VERIFIED' | 'PENDING' | 'SUSPENDED';
  bugadaSharePct: number;
  city: string;
  notes: string;
  createdAtIso: string;
}

export interface BugadaRoyaltyStatementRecord {
  id: string;
  periodLabel: string;
  organicStreamsCount: number;
  sponsoredStreamsExcluded: number;
  grossPoolFcfa: number;
  bugadaDueFcfa: number;
  status: BugadaStatementStatus;
  integritySha256: string;
  createdBy: string;
  certifiedBy: string | null;
  certifiedAtIso: string | null;
  createdAtIso: string;
}

export interface BugadaLiaisonMessageRecord {
  id: string;
  senderRole: 'BUGADA' | 'DROP_ADMIN';
  senderName: string;
  subject: string;
  body: string;
  createdAtIso: string;
}

export interface BugadaTokenClaims {
  scope: 'BUGADA_PORTAL';
  accountId: string;
  accessCode: string;
  officerName: string;
  officerRole: string;
  exp: number;
}

const FCFA_PER_ORGANIC_STREAM = 3.5;
const BUGADA_RATE_PCT = 12;
const MASTER_LABEL_RATE_PCT = 48;
const DGI_WITHHOLDING_PCT = 9.5;

const memoryBugadaAccounts = new Map<string, BugadaPortalAccount>();
const memoryBugadaMembers = new Map<string, BugadaMemberRecord>();
const memoryBugadaStatements = new Map<string, BugadaRoyaltyStatementRecord>();
const memoryBugadaMessages: BugadaLiaisonMessageRecord[] = [];

export function resetBugadaPortalForTests(): void {
  memoryBugadaAccounts.clear();
  memoryBugadaMembers.clear();
  memoryBugadaStatements.clear();
  memoryBugadaMessages.length = 0;
}

function getLiveSupabase() {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') return null;
  return getServerSupabaseAdmin() ?? getServerSupabase();
}

function hashBugadaPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyBugadaPassword(plain: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(plain, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function issueBugadaSessionToken(account: BugadaPortalAccount): string {
  const env = getServerEnv();
  const payload: BugadaTokenClaims = {
    scope: 'BUGADA_PORTAL',
    accountId: account.id,
    accessCode: account.accessCode,
    officerName: account.officerName,
    officerRole: account.officerRole,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', `${env.hmacPlaybackSecret}:bugada-portal`)
    .update(encoded)
    .digest('base64url');
  return `bgd1.${encoded}.${sig}`;
}

export function verifyBugadaSessionToken(token: string): BugadaTokenClaims | null {
  if (!token || !token.startsWith('bgd1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const env = getServerEnv();
  const expectedSig = crypto
    .createHmac('sha256', `${env.hmacPlaybackSecret}:bugada-portal`)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as BugadaTokenClaims;
    if (parsed.scope !== 'BUGADA_PORTAL') return null;
    if (typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function toPublicAccount(a: BugadaPortalAccount): PublicBugadaAccount {
  const { passwordHash: _ignored, ...rest } = a;
  void _ignored;
  return rest;
}

export async function findBugadaAccountById(
  accountId: string
): Promise<PublicBugadaAccount | null> {
  const cached = memoryBugadaAccounts.get(accountId);
  if (cached) return toPublicAccount(cached);
  const all = await listBugadaAccountsForAdmin();
  return all.find((a) => a.id === accountId) || null;
}

export async function listBugadaAccountsForAdmin(): Promise<PublicBugadaAccount[]> {
  const byId = new Map<string, BugadaPortalAccount>(memoryBugadaAccounts);
  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('bugada_portals')
        .select('*')
        .order('created_at', { ascending: false });
      if (Array.isArray(data)) {
        for (const r of data) {
          const row = r as Record<string, unknown>;
          const acc: BugadaPortalAccount = {
            id: String(row.id),
            accessCode: String(row.access_code),
            officerName: String(row.officer_name || 'Inspecteur BUGADA'),
            officerRole: String(row.officer_role || 'Direction de la Répartition & Audit'),
            passwordHash: String(row.password_hash || ''),
            isActive: row.is_active !== false,
            lastLoginAtIso: typeof row.last_login_at === 'string' ? row.last_login_at : null,
            createdAtIso: String(row.created_at || new Date().toISOString()),
            updatedAtIso: String(row.updated_at || new Date().toISOString()),
          };
          byId.set(acc.id, acc);
          memoryBugadaAccounts.set(acc.id, acc);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }
  return Array.from(byId.values()).map(toPublicAccount);
}

export async function createBugadaAccountByAdmin(params: {
  accessCode: string;
  officerName: string;
  officerRole?: string;
  password: string;
}): Promise<{ ok: true; account: PublicBugadaAccount } | { ok: false; error: string }> {
  const cleanCode = params.accessCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (cleanCode.length < 3) {
    return { ok: false, error: 'Code d’accès BUGADA trop court (3 caractères minimum).' };
  }
  const existing = await listBugadaAccountsForAdmin();
  if (existing.some((a) => a.accessCode.toUpperCase() === cleanCode)) {
    return { ok: false, error: `Le code d’accès BUGADA « ${cleanCode} » existe déjà.` };
  }

  const nowIso = new Date().toISOString();
  const acc: BugadaPortalAccount = {
    id: `bgd-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    accessCode: cleanCode,
    officerName: params.officerName.trim(),
    officerRole: (params.officerRole || 'Direction de la Répartition & Audit').trim(),
    passwordHash: hashBugadaPassword(params.password),
    isActive: true,
    lastLoginAtIso: null,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
  memoryBugadaAccounts.set(acc.id, acc);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb.from('bugada_portals').insert([
        {
          id: acc.id,
          access_code: acc.accessCode,
          officer_name: acc.officerName,
          officer_role: acc.officerRole,
          password_hash: acc.passwordHash,
          is_active: true,
        },
      ]);
    } catch {
      // Fallback mémoire
    }
  }

  return { ok: true, account: toPublicAccount(acc) };
}

export async function rotateBugadaPasswordByAdmin(
  accountId: string,
  newPassword: string
): Promise<boolean> {
  await listBugadaAccountsForAdmin();
  const acc = memoryBugadaAccounts.get(accountId);
  if (!acc) return false;
  const nowIso = new Date().toISOString();
  const updated: BugadaPortalAccount = {
    ...acc,
    passwordHash: hashBugadaPassword(newPassword),
    updatedAtIso: nowIso,
  };
  memoryBugadaAccounts.set(acc.id, updated);
  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('bugada_portals')
        .update({ password_hash: updated.passwordHash, updated_at: nowIso })
        .eq('id', acc.id);
    } catch {
      // Fallback mémoire
    }
  }
  return true;
}

export async function authenticateBugadaPortal(params: {
  accessCode: string;
  password: string;
}): Promise<
  | { ok: true; token: string; account: PublicBugadaAccount }
  | { ok: false; error: string }
> {
  await listBugadaAccountsForAdmin();
  const cleanCode = params.accessCode.trim().toUpperCase();
  const target = Array.from(memoryBugadaAccounts.values()).find(
    (a) => a.accessCode.toUpperCase() === cleanCode
  );
  if (!target || !target.isActive) {
    return { ok: false, error: 'Code d’accès BUGADA inconnu ou désactivé.' };
  }
  if (!verifyBugadaPassword(params.password, target.passwordHash)) {
    return { ok: false, error: 'Mot de passe BUGADA invalide.' };
  }

  const nowIso = new Date().toISOString();
  const updated: BugadaPortalAccount = { ...target, lastLoginAtIso: nowIso };
  memoryBugadaAccounts.set(target.id, updated);
  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb.from('bugada_portals').update({ last_login_at: nowIso }).eq('id', target.id);
    } catch {
      // Non bloquant
    }
  }

  return {
    ok: true,
    token: issueBugadaSessionToken(updated),
    account: toPublicAccount(updated),
  };
}

export async function listBugadaMembers(): Promise<BugadaMemberRecord[]> {
  const byId = new Map<string, BugadaMemberRecord>(memoryBugadaMembers);
  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('bugada_members')
        .select('*')
        .order('created_at', { ascending: false });
      if (Array.isArray(data)) {
        for (const r of data) {
          const row = r as Record<string, unknown>;
          const m: BugadaMemberRecord = {
            id: String(row.id),
            memberName: String(row.member_name || ''),
            affiliationNumber: String(row.affiliation_number || ''),
            ipiCode: String(row.ipi_code || ''),
            memberRoles: Array.isArray(row.member_roles)
              ? (row.member_roles as BugadaMemberRole[])
              : ['AUTEUR', 'INTERPRETE'],
            verificationStatus:
              row.verification_status === 'PENDING' || row.verification_status === 'SUSPENDED'
                ? row.verification_status
                : 'VERIFIED',
            bugadaSharePct: Number(row.bugada_share_pct ?? BUGADA_RATE_PCT),
            city: String(row.city || 'Libreville, Gabon'),
            notes: String(row.notes || ''),
            createdAtIso: String(row.created_at || new Date().toISOString()),
          };
          byId.set(m.id, m);
          memoryBugadaMembers.set(m.id, m);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }
  return Array.from(byId.values());
}

export async function upsertBugadaMember(params: {
  memberName: string;
  affiliationNumber: string;
  ipiCode?: string;
  memberRoles: BugadaMemberRole[];
  verificationStatus?: 'VERIFIED' | 'PENDING' | 'SUSPENDED';
  city?: string;
  notes?: string;
}): Promise<BugadaMemberRecord> {
  const nowIso = new Date().toISOString();
  const normalizedAffiliation = params.affiliationNumber.trim().toUpperCase();
  const existingMembers = await listBugadaMembers();
  const existingMatch = existingMembers.find(
    (m) => m.affiliationNumber.trim().toUpperCase() === normalizedAffiliation
  );

  const member: BugadaMemberRecord = {
    id:
      existingMatch?.id ||
      `bgm-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    memberName: params.memberName.trim(),
    affiliationNumber: normalizedAffiliation,
    ipiCode: (params.ipiCode || '').trim(),
    memberRoles: params.memberRoles.length > 0 ? params.memberRoles : ['AUTEUR', 'INTERPRETE'],
    verificationStatus: params.verificationStatus || 'VERIFIED',
    bugadaSharePct: BUGADA_RATE_PCT,
    city: (params.city || 'Libreville, Gabon').trim(),
    notes: (params.notes || '').trim(),
    createdAtIso: existingMatch?.createdAtIso || nowIso,
  };
  memoryBugadaMembers.set(member.id, member);
  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb.from('bugada_members').upsert(
        [
          {
            id: member.id,
            member_name: member.memberName,
            affiliation_number: member.affiliationNumber,
            ipi_code: member.ipiCode,
            member_roles: member.memberRoles,
            verification_status: member.verificationStatus,
            bugada_share_pct: member.bugadaSharePct,
            city: member.city,
            notes: member.notes,
          },
        ],
        { onConflict: 'affiliation_number' }
      );
    } catch {
      // Fallback mémoire
    }
  }
  return member;
}

export async function listBugadaStatements(): Promise<BugadaRoyaltyStatementRecord[]> {
  const byId = new Map<string, BugadaRoyaltyStatementRecord>(memoryBugadaStatements);
  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('bugada_royalty_statements')
        .select('*')
        .order('created_at', { ascending: false });
      if (Array.isArray(data)) {
        for (const r of data) {
          const row = r as Record<string, unknown>;
          const st: BugadaRoyaltyStatementRecord = {
            id: String(row.id),
            periodLabel: String(row.period_label || ''),
            organicStreamsCount: Math.max(0, Number(row.organic_streams_count || 0)),
            sponsoredStreamsExcluded: Math.max(0, Number(row.sponsored_streams_excluded || 0)),
            grossPoolFcfa: Math.max(0, Number(row.gross_pool_fcfa || 0)),
            bugadaDueFcfa: Math.max(0, Number(row.bugada_due_fcfa || 0)),
            status: (row.status as BugadaStatementStatus) || 'EN_PREPARATION',
            integritySha256: String(row.integrity_sha256 || ''),
            createdBy: String(row.created_by || 'DROP Finance'),
            certifiedBy: typeof row.certified_by === 'string' ? row.certified_by : null,
            certifiedAtIso: typeof row.certified_at === 'string' ? row.certified_at : null,
            createdAtIso: String(row.created_at || new Date().toISOString()),
          };
          byId.set(st.id, st);
          memoryBugadaStatements.set(st.id, st);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso)
  );
}

export async function createBugadaStatement(params: {
  periodLabel: string;
  organicStreamsCount: number;
  sponsoredStreamsExcluded: number;
  createdBy: string;
}): Promise<BugadaRoyaltyStatementRecord> {
  const nowIso = new Date().toISOString();
  const organic = Math.max(0, Math.floor(params.organicStreamsCount));
  const sponsored = Math.max(0, Math.floor(params.sponsoredStreamsExcluded));
  const grossPoolFcfa = Math.round(organic * FCFA_PER_ORGANIC_STREAM);
  const bugadaDueFcfa = Math.round(grossPoolFcfa * (BUGADA_RATE_PCT / 100));

  const integritySha256 = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        periodLabel: params.periodLabel.trim(),
        organic,
        sponsored,
        grossPoolFcfa,
        bugadaDueFcfa,
        nowIso,
      })
    )
    .digest('hex');

  const st: BugadaRoyaltyStatementRecord = {
    id: `BGD-ST-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
    periodLabel: params.periodLabel.trim(),
    organicStreamsCount: organic,
    sponsoredStreamsExcluded: sponsored,
    grossPoolFcfa,
    bugadaDueFcfa,
    status: 'VALIDE_DROP',
    integritySha256,
    createdBy: params.createdBy,
    certifiedBy: null,
    certifiedAtIso: null,
    createdAtIso: nowIso,
  };
  memoryBugadaStatements.set(st.id, st);

  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb.from('bugada_royalty_statements').insert([
        {
          id: st.id,
          period_label: st.periodLabel,
          organic_streams_count: st.organicStreamsCount,
          sponsored_streams_excluded: st.sponsoredStreamsExcluded,
          gross_pool_fcfa: st.grossPoolFcfa,
          bugada_due_fcfa: st.bugadaDueFcfa,
          status: st.status,
          integrity_sha256: st.integritySha256,
          created_by: st.createdBy,
          created_at: st.createdAtIso,
        },
      ]);
    } catch {
      // Fallback mémoire
    }
  }
  return st;
}

export async function certifyBugadaStatement(params: {
  statementId: string;
  officerName: string;
}): Promise<BugadaRoyaltyStatementRecord | null> {
  await listBugadaStatements();
  const st = memoryBugadaStatements.get(params.statementId);
  if (!st) return null;
  const nowIso = new Date().toISOString();
  const updated: BugadaRoyaltyStatementRecord = {
    ...st,
    status: 'CERTIFIE_BUGADA',
    certifiedBy: params.officerName,
    certifiedAtIso: nowIso,
  };
  memoryBugadaStatements.set(st.id, updated);
  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb
        .from('bugada_royalty_statements')
        .update({
          status: updated.status,
          certified_by: updated.certifiedBy,
          certified_at: nowIso,
        })
        .eq('id', st.id);
    } catch {
      // Fallback mémoire
    }
  }
  return updated;
}

export async function listBugadaLiaisonMessages(): Promise<BugadaLiaisonMessageRecord[]> {
  const byId = new Map<string, BugadaLiaisonMessageRecord>(
    memoryBugadaMessages.map((m) => [m.id, m])
  );
  const sb = getLiveSupabase();
  if (sb) {
    try {
      const { data } = await sb
        .from('bugada_liaison_messages')
        .select('*')
        .order('created_at', { ascending: true });
      if (Array.isArray(data)) {
        for (const r of data) {
          const row = r as Record<string, unknown>;
          const m: BugadaLiaisonMessageRecord = {
            id: String(row.id),
            senderRole: row.sender_role === 'DROP_ADMIN' ? 'DROP_ADMIN' : 'BUGADA',
            senderName: String(row.sender_name || ''),
            subject: String(row.subject || 'Suivi de répartition'),
            body: String(row.body || ''),
            createdAtIso: String(row.created_at || new Date().toISOString()),
          };
          byId.set(m.id, m);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => Date.parse(a.createdAtIso) - Date.parse(b.createdAtIso)
  );
}

export async function postBugadaLiaisonMessage(params: {
  senderRole: 'BUGADA' | 'DROP_ADMIN';
  senderName: string;
  subject: string;
  body: string;
}): Promise<BugadaLiaisonMessageRecord> {
  const msg: BugadaLiaisonMessageRecord = {
    id: `bmsg-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    senderRole: params.senderRole,
    senderName: params.senderName.trim(),
    subject: params.subject.trim() || 'Suivi BUGADA',
    body: params.body.trim(),
    createdAtIso: new Date().toISOString(),
  };
  memoryBugadaMessages.push(msg);
  const sb = getLiveSupabase();
  if (sb) {
    try {
      await sb.from('bugada_liaison_messages').insert([
        {
          id: msg.id,
          sender_role: msg.senderRole,
          sender_name: msg.senderName,
          subject: msg.subject,
          body: msg.body,
        },
      ]);
    } catch {
      // Fallback mémoire
    }
  }
  return msg;
}

/**
 * Construit le tableau de bord exclusif ultra-détaillé BUGADA.
 * GARANTIE ABSOLUE : aucune donnée nominative d'auditeur final.
 */
export async function buildBugadaDashboardPayload(
  catalogAlbums: AlbumNode[],
  officer: { officerName: string; officerRole: string; accessCode: string }
) {
  const allTracks = catalogAlbums.flatMap((a) => a.tracks || []);
  const [realtime, registeredMembers, statements, liaisonMessages]: [
    AggregatedRealtimeAnalytics,
    BugadaMemberRecord[],
    BugadaRoyaltyStatementRecord[],
    BugadaLiaisonMessageRecord[],
  ] = await Promise.all([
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
    listBugadaMembers(),
    listBugadaStatements(),
    listBugadaLiaisonMessages(),
  ]);

  const rtByTrack = new Map(realtime.byTrack.map((r) => [r.trackId, r]));
  const regMemberByLower = new Map(
    registeredMembers.map((m) => [m.memberName.trim().toLowerCase(), m])
  );

  // Audit exhaustif œuvre par œuvre (Feuille de répartition BUGADA)
  const worksAudit = allTracks.map((t) => {
    const rt = rtByTrack.get(t.id);
    const organicPlays = rt?.organicPlaysAllTime ?? Math.max(0, Number(t.realPlays || 0));
    const sponsoredExcluded = rt?.sponsoredPlaysAllTime ?? 0;
    const grossOrganicFcfa = Math.round(organicPlays * FCFA_PER_ORGANIC_STREAM);
    const bugadaDueFcfa = Math.round(grossOrganicFcfa * (BUGADA_RATE_PCT / 100));
    const masterShareFcfa = Math.round(grossOrganicFcfa * (MASTER_LABEL_RATE_PCT / 100));
    const dgiWithholdingFcfa = Math.round(grossOrganicFcfa * (DGI_WITHHOLDING_PCT / 100));
    const hasIsrcOrCid = Boolean(t.dropContentId && t.dropContentId.trim().length > 0);
    const registeredPrimary = regMemberByLower.get((t.artist || '').trim().toLowerCase());

    return {
      trackId: t.id,
      dropContentId: t.dropContentId || `CID-${t.id}`,
      title: t.title,
      artist: t.artist,
      featuringArtists: t.featuringArtists || [],
      lyricistName: t.lyricistName || t.artist,
      beatmakerName: t.beatmakerName || 'Non renseigné',
      soundEngineerName: t.soundEngineerName || 'Non renseigné',
      labelName: t.labelName || 'Indépendant',
      album: t.album,
      category: t.category,
      durationSeconds: t.duration,
      copyrightText: t.copyrightText || `© ${t.labelName || t.artist}`,
      affiliationNumber: registeredPrimary?.affiliationNumber || 'A-AFFILIER',
      ipiCode: registeredPrimary?.ipiCode || 'EN_ATTENTE_IPI',
      declarationStatus: registeredPrimary ? 'AFFILIE_VERIFIE' : hasIsrcOrCid ? 'DECLARE_DROP' : 'INCOMPLET',
      currentListeners: rt?.currentListeners ?? 0,
      peakConcurrentListeners: rt?.peakConcurrentListeners ?? 0,
      playsToday: rt?.playsToday ?? 0,
      playsWeek: rt?.playsWeek ?? 0,
      playsMonth: rt?.playsMonth ?? 0,
      playsYear: rt?.playsYear ?? 0,
      organicPlaysAllTime: organicPlays,
      sponsoredPlaysExcluded: sponsoredExcluded,
      grossOrganicFcfa,
      bugadaRatePct: BUGADA_RATE_PCT,
      bugadaDueFcfa,
      masterShareFcfa,
      dgiWithholdingFcfa,
      completionRatePct: rt?.completionRatePct ?? 0,
    };
  });

  // Consolidation complète des Membres & Ayants Droit (inscrits BUGADA + détectés sur les œuvres)
  const memberStatsMap = new Map<
    string,
    {
      id: string;
      memberName: string;
      affiliationNumber: string;
      ipiCode: string;
      roles: Set<BugadaMemberRole>;
      verificationStatus: 'VERIFIED' | 'PENDING' | 'SUSPENDED';
      city: string;
      worksCount: number;
      currentListeners: number;
      organicPlaysAllTime: number;
      sponsoredExcluded: number;
      estimatedBugadaRightsFcfa: number;
      isOfficiallyRegistered: boolean;
    }
  >();

  for (const rm of registeredMembers) {
    const key = rm.memberName.trim().toLowerCase();
    memberStatsMap.set(key, {
      id: rm.id,
      memberName: rm.memberName,
      affiliationNumber: rm.affiliationNumber,
      ipiCode: rm.ipiCode || 'Non renseigné',
      roles: new Set(rm.memberRoles),
      verificationStatus: rm.verificationStatus,
      city: rm.city,
      worksCount: 0,
      currentListeners: 0,
      organicPlaysAllTime: 0,
      sponsoredExcluded: 0,
      estimatedBugadaRightsFcfa: 0,
      isOfficiallyRegistered: true,
    });
  }

  const creditMember = (
    rawName: string | undefined,
    role: BugadaMemberRole,
    work: (typeof worksAudit)[number],
    shareRatio: number
  ) => {
    const clean = (rawName || '').trim();
    if (!clean || clean === 'Non renseigné' || clean === 'Indépendant') return;
    const key = clean.toLowerCase();
    let entry = memberStatsMap.get(key);
    if (!entry) {
      entry = {
        id: `auto-${crypto.createHash('sha1').update(key).digest('hex').slice(0, 10)}`,
        memberName: clean,
        affiliationNumber: 'NON_IMMATRICULE',
        ipiCode: 'EN_ATTENTE',
        roles: new Set([role]),
        verificationStatus: 'PENDING',
        city: 'Gabon',
        worksCount: 0,
        currentListeners: 0,
        organicPlaysAllTime: 0,
        sponsoredExcluded: 0,
        estimatedBugadaRightsFcfa: 0,
        isOfficiallyRegistered: false,
      };
      memberStatsMap.set(key, entry);
    } else {
      entry.roles.add(role);
    }
    entry.worksCount += 1;
    entry.currentListeners += work.currentListeners;
    entry.organicPlaysAllTime += work.organicPlaysAllTime;
    entry.sponsoredExcluded += work.sponsoredPlaysExcluded;
    entry.estimatedBugadaRightsFcfa += Math.round(work.bugadaDueFcfa * shareRatio);
  };

  const isEligibleHolder = (rawName?: string) => {
    const clean = (rawName || '').trim();
    return Boolean(clean && clean !== 'Non renseigné' && clean !== 'Indépendant');
  };

  for (const w of worksAudit) {
    const weightedHolders: Array<{ name: string; role: BugadaMemberRole; weight: number }> = [];
    const validFeats = (w.featuringArtists || []).filter((f) => isEligibleHolder(f));

    if (isEligibleHolder(w.artist)) {
      if (validFeats.length > 0) {
        weightedHolders.push({ name: w.artist, role: 'INTERPRETE', weight: 0.35 });
        const featWeight = 0.15 / validFeats.length;
        for (const feat of validFeats) {
          weightedHolders.push({ name: feat, role: 'INTERPRETE', weight: featWeight });
        }
      } else {
        weightedHolders.push({ name: w.artist, role: 'INTERPRETE', weight: 0.5 });
      }
    }

    const hasDistinctLyricist =
      isEligibleHolder(w.lyricistName) &&
      w.lyricistName.trim().toLowerCase() !== (w.artist || '').trim().toLowerCase();
    if (hasDistinctLyricist) {
      weightedHolders.push({ name: w.lyricistName, role: 'AUTEUR', weight: 0.25 });
    } else if (isEligibleHolder(w.artist)) {
      weightedHolders.push({ name: w.artist, role: 'AUTEUR', weight: 0.15 });
    }

    if (isEligibleHolder(w.beatmakerName)) {
      weightedHolders.push({ name: w.beatmakerName, role: 'COMPOSITEUR', weight: 0.25 });
    }
    if (isEligibleHolder(w.labelName)) {
      weightedHolders.push({ name: w.labelName, role: 'PRODUCTEUR', weight: 0.25 });
    }

    // Normalisation mathématique stricte : la somme des clés de répartition d'une œuvre vaut TOUJOURS 100 % (1.0)
    const totalWeight = weightedHolders.reduce((sum, h) => sum + h.weight, 0);
    if (totalWeight > 0) {
      for (const h of weightedHolders) {
        creditMember(h.name, h.role, w, h.weight / totalWeight);
      }
    }
  }

  const membersDirectory = Array.from(memberStatsMap.values())
    .map((m) => ({
      ...m,
      roles: Array.from(m.roles),
    }))
    .sort((a, b) => {
      if (b.estimatedBugadaRightsFcfa !== a.estimatedBugadaRightsFcfa) {
        return b.estimatedBugadaRightsFcfa - a.estimatedBugadaRightsFcfa;
      }
      return b.organicPlaysAllTime - a.organicPlaysAllTime;
    });

  const totalOrganicPlays = worksAudit.reduce((s, w) => s + w.organicPlaysAllTime, 0);
  const totalSponsoredExcluded = worksAudit.reduce((s, w) => s + w.sponsoredPlaysExcluded, 0);
  const totalGrossOrganicFcfa = worksAudit.reduce((s, w) => s + w.grossOrganicFcfa, 0);
  const totalBugadaDueFcfa = worksAudit.reduce((s, w) => s + w.bugadaDueFcfa, 0);
  const totalDgiProvisionFcfa = worksAudit.reduce((s, w) => s + w.dgiWithholdingFcfa, 0);
  const verifiedWorksCount = worksAudit.filter(
    (w) => w.declarationStatus === 'AFFILIE_VERIFIE'
  ).length;

  return {
    generatedAtIso: new Date().toISOString(),
    legalFramework: 'Ordonnance n°0011/PR/2024 — Protection du Droit d’Auteur & Droits Voisins (Gabon)',
    anonymizationGuarantee: 'AGGREGATED_ZERO_PII' as const,
    officer,
    executiveKpis: {
      totalWorksMonitored: worksAudit.length,
      verifiedAffiliatedWorksCount: verifiedWorksCount,
      pendingAffiliationWorksCount: worksAudit.length - verifiedWorksCount,
      totalRightsHoldersTracked: membersDirectory.length,
      officiallyAffiliatedMembersCount: registeredMembers.length,
      currentLiveListenersTotal: realtime.totalCurrentListeners,
      peakConcurrentListeners: realtime.allTimePeak.maxConcurrentListeners,
      peakTrackTitle: realtime.allTimePeak.peakTrackTitle,
      organicPlaysToday: realtime.periodSummary.today,
      organicPlaysWeek: realtime.periodSummary.week,
      organicPlaysMonth: realtime.periodSummary.month,
      organicPlaysYear: realtime.periodSummary.year,
      organicPlaysAllTime: totalOrganicPlays,
      sponsoredPlaysExcludedAllTime: totalSponsoredExcluded,
      grossOrganicRevenueFcfa: totalGrossOrganicFcfa,
      bugadaRatePct: BUGADA_RATE_PCT,
      bugadaProvisionTotalFcfa: totalBugadaDueFcfa,
      dgiProvisionTotalFcfa: totalDgiProvisionFcfa,
      fcfaPerOrganicStream: FCFA_PER_ORGANIC_STREAM,
    },
    realtimeBehavior: realtime.behavior,
    membersDirectory,
    worksAudit: worksAudit.sort((a, b) => b.organicPlaysAllTime - a.organicPlaysAllTime),
    statements,
    liaisonMessages,
  };
}
