import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { FeatureErrorBoundary } from './shared/ui/ErrorBoundary';
import App from './App.tsx';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: 2,
      refetchOnWindowFocus: false,
    },
  },
});

if (typeof window !== 'undefined') {
  // Aucun rechargement automatique : vite:preloadError est intercepté par useLiveAppAutoUpdater
  // qui affiche la carte modale de mise à jour et attend EXCLUSIVEMENT le clic de l'utilisateur.
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
  });

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((registration) => {
          // Vérifie uniquement la disponibilité en arrière-plan (n'active JAMAIS sans clic utilisateur)
          window.setInterval(() => {
            registration.update().catch(() => {});
          }, 30_000);
        })
        .catch(() => {
          // Service worker indisponible dans ce contexte (ex: navigateur privé)
        });
    });
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Point de montage #root introuvable dans le DOM.');
}

createRoot(rootElement).render(
  <React.StrictMode>
    <FeatureErrorBoundary scopeLabel="Application DROP">
      <QueryClientProvider client={queryClient}>
        <MotionConfig reducedMotion="user">
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </MotionConfig>
      </QueryClientProvider>
    </FeatureErrorBoundary>
  </React.StrictMode>
);
