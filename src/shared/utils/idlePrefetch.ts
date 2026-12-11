/**
 * Préchargement intelligent en temps mort (requestIdleCallback) respectant
 * le mode Économie de données (navigator.connection.saveData) et les réseaux 2G.
 */
interface NetworkInfoLite {
  saveData?: boolean;
  effectiveType?: string;
}

const prefetchedKeys = new Set<string>();

export function shouldAllowBackgroundPrefetch(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (!navigator.onLine) return false;
  const conn = (navigator as Navigator & { connection?: NetworkInfoLite }).connection;
  if (conn?.saveData) return false;
  if (conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g') return false;
  return true;
}

export function scheduleIdlePrefetch(key: string, loader: () => Promise<unknown>): void {
  if (typeof window === 'undefined' || prefetchedKeys.has(key)) return;
  if (!shouldAllowBackgroundPrefetch()) return;

  prefetchedKeys.add(key);

  const run = () => {
    void loader().catch(() => {
      prefetchedKeys.delete(key);
    });
  };

  const ric = (window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  }).requestIdleCallback;

  if (typeof ric === 'function') {
    ric(run, { timeout: 2500 });
  } else {
    window.setTimeout(run, 900);
  }
}
