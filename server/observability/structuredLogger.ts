/**
 * Observabilité Production-Grade DROP :
 * - Corrélation `x-request-id` sur 100 % des requêtes/réponses API
 * - Logs JSON structurés avec masquage strict des données personnelles (zéro token/email/mot de passe)
 * - Détection automatique des requêtes lentes (> 1200 ms) et erreurs 5xx
 * - Envoi optionnel natif vers Sentry (`SENTRY_DSN`) sans dépendance lourde
 */
import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export type LogLevel = 'info' | 'warn' | 'error';

export interface StructuredLogPayload {
  level: LogLevel;
  timestamp: string;
  service: string;
  event: string;
  requestId?: string;
  method?: string;
  path?: string;
  statusCode?: number;
  durationMs?: number;
  actorId?: string;
  errorCode?: string;
  message?: string;
  meta?: Record<string, unknown>;
}

const SENSITIVE_KEY_REGEX = /(password|secret|token|authorization|cookie|email|phone|iban|card)/i;

export function redactSensitiveFields(
  input: Record<string, unknown> | undefined
): Record<string, unknown> | undefined {
  if (!input) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (SENSITIVE_KEY_REGEX.test(k)) {
      out[k] = '[REDACTED]';
    } else if (typeof v === 'string') {
      out[k] = v.slice(0, 240);
    } else if (typeof v === 'number' || typeof v === 'boolean' || v === null) {
      out[k] = v;
    }
  }
  return out;
}

export function emitStructuredLog(entry: Omit<StructuredLogPayload, 'timestamp' | 'service'>): void {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') {
    return;
  }
  const line: StructuredLogPayload = {
    timestamp: new Date().toISOString(),
    service: 'drop-api',
    ...entry,
    ...(entry.meta ? { meta: redactSensitiveFields(entry.meta) } : {}),
  };
  const serialized = JSON.stringify(line);
  if (entry.level === 'error') {
    console.error(serialized);
  } else if (entry.level === 'warn') {
    console.warn(serialized);
  } else {
    console.info(serialized);
  }
}

/**
 * Envoie une erreur serveur critique vers Sentry via l'API HTTP Store/Envelope
 * si `SENTRY_DSN` est défini dans l'environnement Vercel.
 */
export async function reportErrorToSentryIfConfigured(params: {
  message: string;
  stack?: string;
  requestId?: string;
  path?: string;
  statusCode?: number;
  tags?: Record<string, string>;
}): Promise<void> {
  const dsn = (process.env.SENTRY_DSN || '').trim();
  if (!dsn || process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') return;
  try {
    const parsed = new URL(dsn);
    const projectId = parsed.pathname.replace(/^\/+/, '');
    const publicKey = parsed.username;
    if (!projectId || !publicKey) return;
    const endpoint = `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/`;
    const eventId = crypto.randomBytes(16).toString('hex');
    const envelopeHeader = JSON.stringify({
      event_id: eventId,
      dsn,
      sent_at: new Date().toISOString(),
    });
    const itemHeader = JSON.stringify({ type: 'event' });
    const eventPayload = JSON.stringify({
      event_id: eventId,
      level: 'error',
      platform: 'node',
      environment: process.env.VERCEL_ENV || process.env.NODE_ENV || 'production',
      message: params.message.slice(0, 300),
      tags: {
        service: 'drop-api',
        ...(params.requestId ? { request_id: params.requestId } : {}),
        ...(params.path ? { route: params.path } : {}),
        ...(params.statusCode ? { status_code: String(params.statusCode) } : {}),
        ...(params.tags || {}),
      },
      extra: params.stack ? { stack: params.stack.slice(0, 1500) } : undefined,
    });
    const body = `${envelopeHeader}\n${itemHeader}\n${eventPayload}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-sentry-envelope' },
      body,
      signal: controller.signal,
    });
    clearTimeout(timer);
  } catch {
    // Best-effort non bloquant
  }
}

export function requestObservabilityMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const incoming =
    typeof req.headers['x-request-id'] === 'string'
      ? req.headers['x-request-id'].trim().slice(0, 64)
      : '';
  const requestId =
    incoming && /^[a-zA-Z0-9._-]+$/.test(incoming)
      ? incoming
      : `req_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

  (req as Request & { requestId?: string }).requestId = requestId;
  res.setHeader('x-request-id', requestId);

  const startedAt = performance.now();
  res.on('finish', () => {
    const durationMs = Math.round(performance.now() - startedAt);
    const statusCode = res.statusCode;
    if (statusCode >= 500) {
      emitStructuredLog({
        level: 'error',
        event: 'http_request_5xx',
        requestId,
        method: req.method,
        path: req.path,
        statusCode,
        durationMs,
        actorId: req.authUser?.id,
      });
    } else if (durationMs >= 1200) {
      emitStructuredLog({
        level: 'warn',
        event: 'http_request_slow',
        requestId,
        method: req.method,
        path: req.path,
        statusCode,
        durationMs,
        actorId: req.authUser?.id,
      });
    }
  });

  next();
}
