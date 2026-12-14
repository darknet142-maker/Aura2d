import type { Request, Response } from 'express';
import type express from 'express';
import { createDropApiApp, hydrateServerCatalogFromSupabase } from '../server/app.js';

let cachedApp: express.Express | null = null;
let catalogHydratedAtMs = 0;
const CATALOG_CACHE_TTL_MS = 300_000; // 5 min par lambda (évite les scans complets répétés à haute charge)

/**
 * Point d'entrée Vercel Serverless Function pour l'API Zero-Trust DROP (/api/*).
 * Conserve la validation stricte des secrets en production (zéro dégradation sécuritaire)
 * tout en renvoyant un diagnostic 503 explicite si les variables Vercel ne sont pas encore posées.
 */
export default async function handler(req: Request, res: Response): Promise<void> {
  if (!cachedApp) {
    try {
      cachedApp = createDropApiApp();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Configuration environnement serveur incomplète sur Vercel.';
      res.status(503).json({
        status: 'error',
        code: 'SERVER_ENV_NOT_CONFIGURED',
        message,
        requiredEnvVars: [
          'HMAC_PLAYBACK_SECRET',
          'PAYMENT_WEBHOOK_SECRET',
          'PAYMENT_PROVIDER',
          'SUPABASE_URL',
          'SUPABASE_ANON_KEY',
          'SUPABASE_SERVICE_ROLE_KEY',
        ],
      });
      return;
    }
  }

  const nowMs = Date.now();
  if (nowMs - catalogHydratedAtMs >= CATALOG_CACHE_TTL_MS) {
    catalogHydratedAtMs = nowMs;
    await hydrateServerCatalogFromSupabase().catch(() => {
      // Le catalogue par défaut reste actif si Supabase n'est pas joignable
    });
  }

  cachedApp(req, res);
}
