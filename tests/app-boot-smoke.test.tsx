import React from 'react';
import { describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import request from 'supertest';
import { createServer as createViteServer } from 'vite';
import { createDropApiApp } from '../server/app';
import { resetServerEnvForTests } from '../server/config/env';
import { FeatureErrorBoundary } from '../src/shared/ui/ErrorBoundary';
import App from '../src/App';

describe('App boot smoke test (anti-écran-blanc)', () => {
  it('monte la racine complète en mode Mobile sans crash ni ErrorBoundary', async () => {
    window.matchMedia = (query: string) =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList;

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { container } = render(
      <FeatureErrorBoundary scopeLabel="Application DROP">
        <QueryClientProvider client={queryClient}>
          <MotionConfig reducedMotion="user">
            <MemoryRouter initialEntries={['/']}>
              <App />
            </MemoryRouter>
          </MotionConfig>
        </QueryClientProvider>
      </FeatureErrorBoundary>
    );

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
    });

    expect(container.innerHTML.length).toBeGreaterThan(200);
    expect(screen.queryByText(/Module temporairement indisponible/i)).toBeNull();
  });

  it('monte la racine complète en mode Desktop (1440px) sans crash ni ErrorBoundary', async () => {
    window.matchMedia = (query: string) =>
      ({
        matches: query.includes('min-width: 1024px'),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList;

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { container } = render(
      <FeatureErrorBoundary scopeLabel="Application DROP">
        <QueryClientProvider client={queryClient}>
          <MotionConfig reducedMotion="user">
            <MemoryRouter initialEntries={['/']}>
              <App />
            </MemoryRouter>
          </MotionConfig>
        </QueryClientProvider>
      </FeatureErrorBoundary>
    );

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
    });

    expect(container.innerHTML.length).toBeGreaterThan(200);
    expect(screen.queryByText(/Module temporairement indisponible/i)).toBeNull();
  });

  it('sert index.html, main.tsx et index.css en mode dev via Express + Vite middleware', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    delete process.env.NODE_ENV;
    resetServerEnvForTests();

    const app = createDropApiApp();
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    try {
      const rHtml = await request(app)
        .get('/')
        .set('Accept', 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8');
      expect(rHtml.status).toBe(200);
      expect(rHtml.text).toContain('/src/main.tsx');

      const rMain = await request(app).get('/src/main.tsx');
      expect(rMain.status).toBe(200);

      const rCss = await request(app).get('/src/index.css');
      expect(rCss.status).toBe(200);
    } finally {
      await vite.close();
      process.env.NODE_ENV = prevNodeEnv;
      resetServerEnvForTests();
    }
  }, 60000);
});
