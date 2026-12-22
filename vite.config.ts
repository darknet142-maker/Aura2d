import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function readReleaseNotesChangelog(): string[] {
  const fallback = [
    'Améliorations de performance et fluidité générale',
    'Correctifs de sécurité et renforcement de la protection des sessions',
  ];
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'release-notes.json'), 'utf8');
    const parsed = JSON.parse(raw) as { changelog?: unknown };
    if (Array.isArray(parsed.changelog)) {
      const notes = parsed.changelog
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .map((x) => x.trim());
      if (notes.length > 0) {
        if (!notes.some((n) => /correctifs?\s+de\s+s[ée]curit[ée]/i.test(n))) {
          notes.push('Correctifs de sécurité et renforcement de la protection des sessions');
        }
        return notes;
      }
    }
  } catch {
    // Fallback par défaut
  }
  return fallback;
}

function dropVersionManifestPlugin(buildId: string): Plugin {
  const rawAudiences = (process.env.VITE_UPDATE_AUDIENCES || 'ALL')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  const audiences = rawAudiences.length > 0 ? rawAudiences : ['ALL'];
  const changelog = readReleaseNotesChangelog();

  return {
    name: 'drop-version-manifest',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify(
          {
            buildId,
            builtAt: new Date().toISOString(),
            mandatory: true,
            audiences,
            changelog,
          },
          null,
          2
        ),
      });
    },
  };
}

export default defineConfig(() => {
  const buildId =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.VERCEL_DEPLOYMENT_ID ||
    `drop-build-${Date.now()}`;

  return {
    define: {
      __DROP_BUILD_ID__: JSON.stringify(buildId),
    },
    plugins: [react(), tailwindcss(), dropVersionManifestPlugin(buildId)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      sourcemap: false,
      target: 'es2022',
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules/react-dom/') || id.includes('node_modules/react/')) {
              return 'vendor-react';
            }
            if (
              id.includes('node_modules/react-router/') ||
              id.includes('node_modules/@radix-ui/') ||
              id.includes('node_modules/@tanstack/') ||
              id.includes('node_modules/zustand/') ||
              id.includes('node_modules/zod/')
            ) {
              return 'vendor-ui-state';
            }
            if (id.includes('node_modules/motion/') || id.includes('node_modules/framer-motion/')) {
              return 'vendor-motion';
            }
            if (id.includes('node_modules/lucide-react/')) {
              return 'vendor-icons';
            }
            if (id.includes('node_modules/@supabase/')) {
              return 'vendor-supabase';
            }
            if (id.includes('node_modules/hls.js/')) {
              return 'vendor-hls';
            }
            if (id.includes('node_modules/qrcode/')) {
              return 'vendor-qrcode';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
