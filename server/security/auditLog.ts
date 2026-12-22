import crypto from 'node:crypto';
import { persistSecurityAuditToSupabase } from '../services/betaCloudPersistence.service.js';
import { enqueueCriticalServerlessWrite } from '../services/serverlessWriteDrain.service.js';

export interface SecurityAuditEntry {
  id: string;
  timestampIso: string;
  actorId: string | null;
  actorRole: string | null;
  action: string;
  targetResource: string | null;
  ipHash: string | null;
  outcome: 'ALLOW' | 'DENY' | 'ERROR';
  metadata: Record<string, unknown>;
}

const REDACTED_KEYS = new Set([
  'password',
  'authorization',
  'cookie',
  'token',
  'accesstoken',
  'refreshtoken',
  'secret',
  'apikey',
  'phone',
  'cardnumber',
  'cvv',
]);

function redactObject(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (REDACTED_KEYS.has(k.toLowerCase())) {
      out[k] = '[REDACTED]';
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = redactObject(v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out;
}

const MAX_AUDIT_RING_SIZE = 1000;
const auditRingBuffer: SecurityAuditEntry[] = [];

export function hashIpAddress(ip: string | undefined): string | null {
  if (!ip) return null;
  return crypto.createHash('sha256').update(ip).digest('hex').slice(0, 16);
}

export function recordSecurityAudit(params: {
  actorId?: string | null;
  actorRole?: string | null;
  action: string;
  targetResource?: string | null;
  ip?: string;
  outcome: 'ALLOW' | 'DENY' | 'ERROR';
  metadata?: Record<string, unknown>;
}): SecurityAuditEntry {
  const entry: SecurityAuditEntry = {
    id: crypto.randomUUID(),
    timestampIso: new Date().toISOString(),
    actorId: params.actorId ?? null,
    actorRole: params.actorRole ?? null,
    action: params.action,
    targetResource: params.targetResource ?? null,
    ipHash: hashIpAddress(params.ip),
    outcome: params.outcome,
    metadata: redactObject(params.metadata ?? {}),
  };

  auditRingBuffer.unshift(entry);
  if (auditRingBuffer.length > MAX_AUDIT_RING_SIZE) {
    auditRingBuffer.length = MAX_AUDIT_RING_SIZE;
  }
  enqueueCriticalServerlessWrite('security.audit_log', persistSecurityAuditToSupabase(entry));

  return entry;
}

export function getRecentSecurityAuditLogs(limit = 50): SecurityAuditEntry[] {
  const safeLimit = Math.min(MAX_AUDIT_RING_SIZE, Math.max(1, limit));
  return auditRingBuffer.slice(0, safeLimit);
}

export function getSecurityAuditStats(): {
  totalRecorded: number;
  deniedCount: number;
  errorCount: number;
} {
  let deniedCount = 0;
  let errorCount = 0;
  for (const e of auditRingBuffer) {
    if (e.outcome === 'DENY') deniedCount++;
    else if (e.outcome === 'ERROR') errorCount++;
  }
  return {
    totalRecorded: auditRingBuffer.length,
    deniedCount,
    errorCount,
  };
}
