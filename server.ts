import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { getServerEnv } from './server/config/env.js';
import { createDropApiApp, hydrateServerCatalogFromSupabase } from './server/app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const env = getServerEnv();
  const app = createDropApiApp();

  await hydrateServerCatalogFromSupabase().catch(() => {
    // Le catalogue par défaut reste actif si Supabase n'est pas configuré en local
  });

  if (!env.isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        maxAge: '1y',
        immutable: true,
        index: false,
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(env.port, '0.0.0.0', () => {
    console.info(
      `[DROP Server] Démarré en mode ${env.nodeEnv} sur http://localhost:${env.port}`
    );
  });
}

startServer();
