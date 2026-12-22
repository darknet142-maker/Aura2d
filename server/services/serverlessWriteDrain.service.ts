/**
 * File d'attente déterministe de drainage des écritures critiques sur Vercel Serverless.
 *
 * Problème résolu :
 * Sur Vercel Functions, toute promesse lancée en `void persist...` non attendue avant la
 * résolution de `handler(req, res)` est gelée/tuée dès la réponse HTTP envoyée, causant
 * des pertes silencieuses d'écritures (jetons, abonnements, streams validés, bans IP).
 *
 * Toutes les écritures asynchrones déclenchées depuis des fonctions synchrones ou des
 * callbacks Express passent désormais par `enqueueCriticalServerlessWrite` et sont
 * systématiquement drainées avant la fin d'exécution de la lambda (`api/index.ts`),
 * avec journalisation structurée en cas d'erreur (zéro échec silencieux).
 */

interface InFlightWrite {
  id: number;
  label: string;
  settled: Promise<boolean>;
}

const pendingWrites = new Map<number, InFlightWrite>();
let nextWriteSeq = 1;
let totalFailedWrites = 0;

export function enqueueCriticalServerlessWrite(
  label: string,
  operation: Promise<unknown>
): Promise<boolean> {
  const id = nextWriteSeq++;
  const settled = Promise.resolve(operation)
    .then(() => true)
    .catch((err: unknown) => {
      totalFailedWrites += 1;
      const reason = err instanceof Error ? err.message : String(err);
      if (process.env.VITEST !== 'true' && process.env.NODE_ENV !== 'test') {
        console.error(
          JSON.stringify({
            level: 'error',
            event: 'serverless_persistence_write_failed',
            label,
            reason,
            ts: new Date().toISOString(),
          })
        );
      }
      return false;
    })
    .finally(() => {
      pendingWrites.delete(id);
    });

  pendingWrites.set(id, { id, label, settled });
  return settled;
}

export async function drainCriticalServerlessWrites(timeoutMs = 3000): Promise<{
  drained: number;
  failed: number;
  timedOut: boolean;
}> {
  if (pendingWrites.size === 0) {
    return { drained: 0, failed: 0, timedOut: false };
  }

  let drained = 0;
  let failed = 0;
  const deadlineMs = Date.now() + Math.max(100, timeoutMs);

  while (pendingWrites.size > 0) {
    const remainingMs = deadlineMs - Date.now();
    if (remainingMs <= 0) {
      return { drained, failed, timedOut: true };
    }

    const snapshot = Array.from(pendingWrites.values());
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    const timeoutSentinel = new Promise<'TIMEOUT'>((resolve) => {
      timeoutHandle = setTimeout(() => resolve('TIMEOUT'), remainingMs);
    });

    const outcome = await Promise.race([
      Promise.all(snapshot.map((w) => w.settled)),
      timeoutSentinel,
    ]);

    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }

    if (outcome === 'TIMEOUT') {
      return { drained, failed, timedOut: true };
    }

    for (const ok of outcome) {
      drained += 1;
      if (!ok) failed += 1;
    }
  }

  return { drained, failed, timedOut: false };
}

export function getPendingServerlessWritesCount(): number {
  return pendingWrites.size;
}

export function getTotalFailedServerlessWritesCount(): number {
  return totalFailedWrites;
}
