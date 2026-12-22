import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import type { ZodTypeAny } from 'zod';
import { getServerEnv } from '../config/env.js';
import { hasPrototypePollutionKey } from '../../src/shared/utils/securitySanitizers.js';
import { recordSecurityAudit } from '../security/auditLog.js';
import {
  checkDistributedRateLimit,
  hashIpForStorage,
} from '../services/distributedState.service.js';

export function createHelmetMiddleware() {
  const env = getServerEnv();
  const isDevServer = env.nodeEnv === 'development';
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: isDevServer
          ? ["'self'", "'unsafe-inline'", "'unsafe-eval'", 'blob:']
          : ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: [
          "'self'",
          'data:',
          'blob:',
          'https://*.supabase.co',
          'https://lh3.googleusercontent.com',
          'https://i.ytimg.com',
        ],
        frameSrc: ["'self'", 'https://www.youtube-nocookie.com', 'https://www.youtube.com'],
        mediaSrc: ["'self'", 'blob:', 'https://*.supabase.co'],
        connectSrc: isDevServer
          ? [
              "'self'",
              'http://localhost:*',
              'http://127.0.0.1:*',
              'ws:',
              'wss:',
              'https://*.supabase.co',
              'wss://*.supabase.co',
            ]
          : ["'self'", 'https://*.supabase.co', 'wss://*.supabase.co'],
        workerSrc: ["'self'", 'blob:'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: env.isProduction ? [] : null,
      },
    },
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginEmbedderPolicy: false,
    frameguard: { action: 'deny' },
    hsts: env.isProduction
      ? { maxAge: 63072000, includeSubDomains: true, preload: true }
      : false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    xssFilter: false,
  });
}

export function createCorsMiddleware() {
  const env = getServerEnv();
  return cors({
    origin(origin, callback) {
      // Allow same-origin requests without Origin header (server-to-server / curl / local SPA)
      if (!origin) {
        callback(null, true);
        return;
      }
      if (env.allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      recordSecurityAudit({
        action: 'CORS_ORIGIN_BLOCKED',
        targetResource: origin,
        outcome: 'DENY',
        metadata: { origin },
      });
      callback(new Error('Origine CORS non autorisée'));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Idempotency-Key', 'Range'],
    credentials: true,
    maxAge: 600,
  });
}

export function permissionsPolicyMiddleware(_req: Request, res: Response, next: NextFunction) {
  res.setHeader(
    'Permissions-Policy',
    'geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=()'
  );
  next();
}

export function prototypePollutionGuard(req: Request, res: Response, next: NextFunction) {
  if (
    hasPrototypePollutionKey(req.body) ||
    hasPrototypePollutionKey(req.query) ||
    hasPrototypePollutionKey(req.params)
  ) {
    recordSecurityAudit({
      action: 'PROTOTYPE_POLLUTION_ATTEMPT',
      targetResource: req.path,
      ip: req.ip,
      outcome: 'DENY',
    });
    res.status(400).json({
      status: 'error',
      code: 'INVALID_PAYLOAD_KEYS',
      message: 'Clés JSON interdites détectées dans la requête.',
    });
    return;
  }
  next();
}

function makeLimiter(windowMs: number, max: number, code: string, localInstanceScope: string) {
  const windowSec = Math.max(1, Math.round(windowMs / 1000));
  return async (req: Request, res: Response, next: NextFunction) => {
    const rawIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
        : undefined) ||
      req.ip ||
      'unknown';
    const ipKey = hashIpForStorage(rawIp);

    const check = await checkDistributedRateLimit({
      namespace: code,
      key: ipKey,
      windowSec,
      maxRequests: max,
      localInstanceScope,
    });

    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(check.remaining));
    res.setHeader('RateLimit-Reset', String(check.resetAfterSec));

    if (!check.allowed) {
      res.setHeader('Retry-After', String(check.resetAfterSec));
      recordSecurityAudit({
        action: `RATE_LIMIT_${code}`,
        targetResource: req.path,
        ip: req.ip,
        outcome: 'DENY',
      });
      res.status(429).json({
        status: 'error',
        code,
        message: 'Trop de requêtes. Veuillez patienter avant de réessayer.',
      });
      return;
    }

    next();
  };
}

export function createApiRateLimiters() {
  const scope = crypto.randomUUID();
  return {
    globalApiRateLimiter: makeLimiter(60_000, 120, 'RATE_LIMIT_API', scope),
    authRateLimiter: makeLimiter(15 * 60_000, 15, 'RATE_LIMIT_AUTH', scope),
    financialRateLimiter: makeLimiter(60_000, 30, 'RATE_LIMIT_FINANCIAL', scope),
    uploadRateLimiter: makeLimiter(60_000, 10, 'RATE_LIMIT_UPLOAD', scope),
  };
}

/**
 * Middleware de validation Zod strict (.strict() recommandé sur tous les schémas)
 * empêchant Mass Assignment et champs non déclarés.
 */
export function validateBody<T extends ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        status: 'error',
        code: 'VALIDATION_ERROR',
        message: 'Données de requête invalides.',
        issues: result.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      });
      return;
    }
    req.body = result.data;
    next();
  };
}
