import type { Request, Response } from 'express';
import type express from 'express';
import { createDropApiApp, hydrateServerCatalogFromSupabase } from '../server/app.js';
import { drainCriticalServerlessWrites } from '../server/services/serverlessWriteDrain.service.js';

let cachedApp: express.Express | null = null;
let catalogHydratedAtMs = 0;
const CATALOG_CACHE_TTL_MS = 300_000; // 5 min par lambda (évite les scans complets répétés à haute charge)

/**
 * Point d'entrée Vercel Serverless Function pour l'API Zero-Trust DROP (/api/*).
 * - Attend explicitement la fin du flux HTTP Express (`finish` / `close`)
 * - Draine toutes les écritures persistantes critiques en vol avant le gel du conteneur Serverless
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
    await hydrateServerCatalogFromSupabase().catch((err: unknown) => {
      const reason = err instanceof Error ? err.message : String(err);
      console.warn(
        JSON.stringify({
          level: 'warn',
          event: 'catalog_hydration_fallback_active',
          reason,
          ts: new Date().toISOString(),
        })
      );
    });
  }

  const appInstance = cachedApp;
  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    res.once('finish', done);
    res.once('close', done);
    appInstance(req, res);
  });

  await drainCriticalServerlessWrites(3000);
}
