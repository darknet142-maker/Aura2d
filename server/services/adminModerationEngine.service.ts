import crypto from 'node:crypto';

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
    status: 'OPEN',
    adminNote: null,
    createdAtIso: new Date().toISOString(),
    reviewedAtIso: null,
    reviewedBy: null,
  };
  commentReportsMap.set(report.id, report);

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
