import crypto from 'node:crypto';
import { getServerSupabaseAdmin } from '../../src/services/cloud/serverSupabaseBridge.js';

function getLiveSb() {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') return null;
  return getServerSupabaseAdmin();
}

export interface ModerationAutomationRules {
  /** Nombre de signalements d'utilisateurs distincts déclenchant le masquage préventif automatique. */
  autoHideReportThreshold: number;
  /** Nombre d'infractions confirmées (strikes) déclenchant la suspension préventive automatique. */
  autoSuspendStrikesThreshold: number;
  /** Mots-clés ou expressions bloqués automatiquement à la publication (posts & commentaires). */
  blockedKeywords: string[];
  /** Bloque automatiquement les URLs externes suspectes dans le Fil et les commentaires. */
  blockExternalLinks: boolean;
  /** Mode Zéro Tolérance (raid spam) : masque dès le 1er signalement en attendant revue Admin. */
  zeroToleranceMode: boolean;
  updatedAtIso: string;
  updatedBy: string;
}

export type CommentReportStatus =
  | 'OPEN'
  | 'DISMISSED'
  | 'COMMENT_REMOVED'
  | 'APPROVED_RESTORED'
  | 'KEEP_CENSORED';

export interface SocialCommentReportRecord {
  id: string;
  postId: string;
  commentId: string;
  commentAuthorId: string;
  commentAuthorName: string;
  commentBody: string;
  /** Note vocale associée si le commentaire signalé est vocal (écoutable par l'Admin). */
  voiceNoteUrl?: string | null;
  voiceDurationSec?: number | null;
  /** Version brute non censurée (visible UNIQUEMENT en modération Admin, jamais exécutable). */
  rawUncensoredBody?: string | null;
  detectedViolations?: Array<{ kind: 'LINK' | 'SCRIPT'; original: string; cipher: string }>;
  postTitle: string;
  reporterUserId: string;
  reporterName: string;
  reasonId: string;
  /** Explication libre saisie par l'utilisateur lors du signalement. */
  reporterExplanation?: string | null;
  status: CommentReportStatus;
  adminNote: string | null;
  createdAtIso: string;
  reviewedAtIso: string | null;
  reviewedBy: string | null;
}

export interface ModerationDecisionAuditRecord {
  id: string;
  actorName: string;
  automated: boolean;
  targetType: 'FEED_POST' | 'FEED_COMMENT' | 'PRO_REPORT' | 'USER_ACCOUNT' | 'RULES';
  targetId: string;
  action: string;
  summary: string;
  createdAtIso: string;
}

const DEFAULT_RULES: ModerationAutomationRules = {
  autoHideReportThreshold: 3,
  autoSuspendStrikesThreshold: 3,
  blockedKeywords: ['arnaque', 'phishing', 'escroquerie', 'cryptoscam'],
  blockExternalLinks: false,
  zeroToleranceMode: false,
  updatedAtIso: new Date().toISOString(),
  updatedBy: 'Système DROP',
};

let currentRules: ModerationAutomationRules = {
  ...DEFAULT_RULES,
  blockedKeywords: [...DEFAULT_RULES.blockedKeywords],
};

const authorStrikesMap = new Map<string, number>();
const commentReportsMap = new Map<string, SocialCommentReportRecord>();
const decisionsAuditLog: ModerationDecisionAuditRecord[] = [];

export function getModerationRules(): ModerationAutomationRules {
  return {
    ...currentRules,
    blockedKeywords: [...currentRules.blockedKeywords],
  };
}

export function updateModerationRules(
  patch: Partial<
    Pick<
      ModerationAutomationRules,
      | 'autoHideReportThreshold'
      | 'autoSuspendStrikesThreshold'
      | 'blockedKeywords'
      | 'blockExternalLinks'
      | 'zeroToleranceMode'
    >
  >,
  actorName = 'Admin DROP'
): ModerationAutomationRules {
  const nextAutoHide =
    typeof patch.autoHideReportThreshold === 'number' && Number.isFinite(patch.autoHideReportThreshold)
      ? Math.max(1, Math.min(20, Math.round(patch.autoHideReportThreshold)))
      : currentRules.autoHideReportThreshold;

  const nextStrikes =
    typeof patch.autoSuspendStrikesThreshold === 'number' &&
    Number.isFinite(patch.autoSuspendStrikesThreshold)
      ? Math.max(1, Math.min(10, Math.round(patch.autoSuspendStrikesThreshold)))
      : currentRules.autoSuspendStrikesThreshold;

  const nextKeywords = Array.isArray(patch.blockedKeywords)
    ? Array.from(
        new Set(
          patch.blockedKeywords
            .map((k) => String(k || '').trim().toLowerCase())
            .filter((k) => k.length >= 2 && k.length <= 40)
        )
      ).slice(0, 60)
    : currentRules.blockedKeywords;

  currentRules = {
    autoHideReportThreshold: nextAutoHide,
    autoSuspendStrikesThreshold: nextStrikes,
    blockedKeywords: nextKeywords,
    blockExternalLinks:
      typeof patch.blockExternalLinks === 'boolean'
        ? patch.blockExternalLinks
        : currentRules.blockExternalLinks,
    zeroToleranceMode:
      typeof patch.zeroToleranceMode === 'boolean'
        ? patch.zeroToleranceMode
        : currentRules.zeroToleranceMode,
    updatedAtIso: new Date().toISOString(),
    updatedBy: actorName,
  };

  recordModerationDecision({
    actorName,
    automated: false,
    targetType: 'RULES',
    targetId: 'moderation-rules',
    action: 'RULES_UPDATED',
    summary: `Seuil auto-masquage: ${currentRules.autoHideReportThreshold} • Strikes auto-suspension: ${currentRules.autoSuspendStrikesThreshold} • Mode Zéro Tolérance: ${currentRules.zeroToleranceMode ? 'ON' : 'OFF'}`,
  });

  const sb = getLiveSb();
  if (sb) {
    void (async () => {
      try {
        await sb.from('moderation_automation_config').upsert(
          {
            id: 'default',
            auto_hide_report_threshold: currentRules.autoHideReportThreshold,
            auto_suspend_strikes_threshold: currentRules.autoSuspendStrikesThreshold,
            blocked_keywords: currentRules.blockedKeywords,
            block_external_links: currentRules.blockExternalLinks,
            zero_tolerance_mode: currentRules.zeroToleranceMode,
            updated_at: currentRules.updatedAtIso,
            updated_by: currentRules.updatedBy,
          },
          { onConflict: 'id' }
        );
      } catch {
        // Non bloquant si migration 0024 pas encore appliquée
      }
    })();
  }

  return getModerationRules();
}

export function evaluateContentAutoModeration(text: string): {
  allowed: boolean;
  reason?: string;
  matchedToken?: string;
} {
  const normalized = String(text || '').toLowerCase();
  if (!normalized.trim()) return { allowed: true };

  if (currentRules.blockExternalLinks) {
    const linkMatch = normalized.match(/https?:\/\/[^\s]+|www\.[^\s]+/i);
    if (linkMatch) {
      return {
        allowed: false,
        reason: 'Les liens externes sont temporairement bloqués par la modération automatique DROP.',
        matchedToken: linkMatch[0],
      };
    }
  }

  for (const kw of currentRules.blockedKeywords) {
    if (kw && normalized.includes(kw)) {
      return {
        allowed: false,
        reason: `Contenu bloqué automatiquement par le filtre anti-abus DROP (« ${kw} »).`,
        matchedToken: kw,
      };
    }
  }

  return { allowed: true };
}

export function getAuthorStrikeCount(authorId: string): number {
  return authorStrikesMap.get(authorId) ?? 0;
}

export function incrementAuthorStrike(authorId: string): {
  strikes: number;
  shouldAutoSuspend: boolean;
} {
  const next = (authorStrikesMap.get(authorId) ?? 0) + 1;
  authorStrikesMap.set(authorId, next);
  return {
    strikes: next,
    shouldAutoSuspend: next >= currentRules.autoSuspendStrikesThreshold,
  };
}

export function recordModerationDecision(params: {
  actorName: string;
  automated: boolean;
  targetType: ModerationDecisionAuditRecord['targetType'];
  targetId: string;
  action: string;
  summary: string;
}): ModerationDecisionAuditRecord {
  const entry: ModerationDecisionAuditRecord = {
    id: `mdec-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    actorName: params.actorName.trim() || 'Admin DROP',
    automated: params.automated,
    targetType: params.targetType,
    targetId: params.targetId,
    action: params.action,
    summary: params.summary.trim().slice(0, 320),
    createdAtIso: new Date().toISOString(),
  };
  decisionsAuditLog.unshift(entry);
  if (decisionsAuditLog.length > 250) {
    decisionsAuditLog.length = 250;
  }
  const sb = getLiveSb();
  if (sb) {
    void (async () => {
      try {
        await sb.from('moderation_decisions_audit').insert({
          id: entry.id,
          actor_name: entry.actorName,
          automated: entry.automated,
          target_type: entry.targetType,
          target_id: entry.targetId,
          action: entry.action,
          summary: entry.summary,
          created_at: entry.createdAtIso,
        });
      } catch {
        // Non bloquant
      }
    })();
  }
  return entry;
}

export function listModerationDecisions(limit = 60): ModerationDecisionAuditRecord[] {
  return decisionsAuditLog.slice(0, Math.max(1, Math.min(200, limit)));
}

export function createSocialCommentReport(params: {
  postId: string;
  commentId: string;
  commentAuthorId: string;
  commentAuthorName: string;
  commentBody: string;
  voiceNoteUrl?: string | null;
  voiceDurationSec?: number | null;
  rawUncensoredBody?: string | null;
  detectedViolations?: Array<{ kind: 'LINK' | 'SCRIPT'; original: string; cipher: string }>;
  postTitle: string;
  reporterUserId: string;
  reporterName: string;
  reasonId: string;
  reporterExplanation?: string | null;
}): { report: SocialCommentReportRecord; distinctReporters: number; shouldAutoRemove: boolean } {
  const report: SocialCommentReportRecord = {
    id: `crep-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    postId: params.postId,
    commentId: params.commentId,
    commentAuthorId: params.commentAuthorId,
    commentAuthorName: params.commentAuthorName || 'Auditeur',
    commentBody: params.commentBody.slice(0, 500),
    voiceNoteUrl: params.voiceNoteUrl || null,
    voiceDurationSec:
      typeof params.voiceDurationSec === 'number' && Number.isFinite(params.voiceDurationSec)
        ? Math.max(1, Math.min(30, Math.round(params.voiceDurationSec)))
        : null,
    rawUncensoredBody: params.rawUncensoredBody ? params.rawUncensoredBody.slice(0, 600) : null,
    detectedViolations: params.detectedViolations?.length ? params.detectedViolations : undefined,
    postTitle: params.postTitle.slice(0, 120) || 'Fil DROP',
    reporterUserId: params.reporterUserId,
    reporterName: params.reporterName || 'Auditeur',
    reasonId: params.reasonId.trim().slice(0, 48) || 'OTHER',
    reporterExplanation: params.reporterExplanation?.trim().slice(0, 500) || null,
    status: 'OPEN',
    adminNote: null,
    createdAtIso: new Date().toISOString(),
    reviewedAtIso: null,
    reviewedBy: null,
  };
  commentReportsMap.set(report.id, report);

  const sb = getLiveSb();
  if (sb) {
    void (async () => {
      try {
        await sb.from('social_comment_reports').insert({
          id: report.id,
          post_id: report.postId,
          comment_id: report.commentId,
          comment_author_id: report.commentAuthorId,
          comment_author_name: report.commentAuthorName,
          comment_body: report.commentBody,
          voice_note_url: report.voiceNoteUrl ?? null,
          voice_duration_sec: report.voiceDurationSec ?? null,
          raw_uncensored_body: report.rawUncensoredBody ?? null,
          detected_violations: report.detectedViolations ?? null,
          post_title: report.postTitle,
          reporter_user_id: report.reporterUserId,
          reporter_name: report.reporterName,
          reason_id: report.reasonId,
          reporter_explanation: report.reporterExplanation ?? null,
          status: report.status,
          created_at: report.createdAtIso,
        });
      } catch {
        // Non bloquant
      }
    })();
  }

  const distinct = new Set<string>();
  for (const r of commentReportsMap.values()) {
    if (
      r.postId === params.postId &&
      r.commentId === params.commentId &&
      r.status === 'OPEN' &&
      r.reporterUserId !== 'system-drop-guard'
    ) {
      distinct.add(r.reporterUserId);
    }
  }
  const threshold = currentRules.zeroToleranceMode ? 1 : currentRules.autoHideReportThreshold;
  const shouldAutoRemove = distinct.size >= threshold;

  return { report, distinctReporters: distinct.size, shouldAutoRemove };
}

export function listSocialCommentReportsForAdmin(): SocialCommentReportRecord[] {
  return Array.from(commentReportsMap.values()).sort(
    (a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso)
  );
}

export async function hydrateSocialCommentReportsFromDb(): Promise<SocialCommentReportRecord[]> {
  const sb = getLiveSb();
  if (sb) {
    try {
      const { data, error } = await sb
        .from('social_comment_reports')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(120);
      if (!error && Array.isArray(data)) {
        for (const row of data as Record<string, unknown>[]) {
          const rec: SocialCommentReportRecord = {
            id: String(row.id),
            postId: String(row.post_id || ''),
            commentId: String(row.comment_id || ''),
            commentAuthorId: String(row.comment_author_id || 'unknown'),
            commentAuthorName: String(row.comment_author_name || 'Auditeur'),
            commentBody: String(row.comment_body || ''),
            voiceNoteUrl: typeof row.voice_note_url === 'string' ? row.voice_note_url : null,
            voiceDurationSec:
              typeof row.voice_duration_sec === 'number' ? row.voice_duration_sec : null,
            rawUncensoredBody:
              typeof row.raw_uncensored_body === 'string' ? row.raw_uncensored_body : null,
            detectedViolations: Array.isArray(row.detected_violations)
              ? (row.detected_violations as Array<{
                  kind: 'LINK' | 'SCRIPT';
                  original: string;
                  cipher: string;
                }>)
              : undefined,
            postTitle: String(row.post_title || 'Fil DROP'),
            reporterUserId: String(row.reporter_user_id || ''),
            reporterName: String(row.reporter_name || 'Auditeur'),
            reasonId: String(row.reason_id || 'OTHER'),
            reporterExplanation:
              typeof row.reporter_explanation === 'string' ? row.reporter_explanation : null,
            status: (String(row.status || 'OPEN') as CommentReportStatus) || 'OPEN',
            adminNote: typeof row.admin_note === 'string' ? row.admin_note : null,
            createdAtIso: String(row.created_at || new Date().toISOString()),
            reviewedAtIso: typeof row.reviewed_at === 'string' ? row.reviewed_at : null,
            reviewedBy: typeof row.reviewed_by === 'string' ? row.reviewed_by : null,
          };
          commentReportsMap.set(rec.id, rec);
        }
      }
    } catch {
      // Fallback mémoire
    }
  }
  return listSocialCommentReportsForAdmin();
}

export function resolveSocialCommentReportRecord(params: {
  reportId: string;
  decision: Exclude<CommentReportStatus, 'OPEN'>;
  adminNote?: string;
  reviewerName: string;
}): { ok: true; report: SocialCommentReportRecord } | { ok: false; error: string } {
  const existing = commentReportsMap.get(params.reportId);
  if (!existing) return { ok: false, error: 'Signalement de commentaire introuvable.' };

  const updated: SocialCommentReportRecord = {
    ...existing,
    status: params.decision,
    adminNote: params.adminNote?.trim() || null,
    reviewedAtIso: new Date().toISOString(),
    reviewedBy: params.reviewerName,
  };
  commentReportsMap.set(updated.id, updated);

  const sb = getLiveSb();
  if (sb) {
    void (async () => {
      try {
        await sb
          .from('social_comment_reports')
          .update({
            status: updated.status,
            admin_note: updated.adminNote,
            reviewed_at: updated.reviewedAtIso,
            reviewed_by: updated.reviewedBy,
          })
          .eq('id', updated.id);
      } catch {
        // Non bloquant
      }
    })();
  }

  const summary =
    params.decision === 'COMMENT_REMOVED'
      ? `Commentaire de ${updated.commentAuthorName} retiré (${updated.reasonId})`
      : params.decision === 'APPROVED_RESTORED'
        ? `Contenu de ${updated.commentAuthorName} approuvé et réaffiché par l'Admin`
        : params.decision === 'KEEP_CENSORED'
          ? `Censure maintenue sur le commentaire de ${updated.commentAuthorName}`
          : `Signalement commentaire de ${updated.commentAuthorName} classé sans suite`;

  recordModerationDecision({
    actorName: params.reviewerName,
    automated: false,
    targetType: 'FEED_COMMENT',
    targetId: updated.commentId,
    action: params.decision,
    summary,
  });

  return { ok: true, report: updated };
}

export function resetAdminModerationEngineForTests(): void {
  currentRules = {
    ...DEFAULT_RULES,
    blockedKeywords: [...DEFAULT_RULES.blockedKeywords],
    updatedAtIso: new Date().toISOString(),
  };
  authorStrikesMap.clear();
  commentReportsMap.clear();
  decisionsAuditLog.length = 0;
}
