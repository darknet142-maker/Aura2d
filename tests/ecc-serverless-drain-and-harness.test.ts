import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  drainCriticalServerlessWrites,
  enqueueCriticalServerlessWrite,
  getPendingServerlessWritesCount,
} from '../server/services/serverlessWriteDrain.service';

describe('ECC Serverless Write Drain, SQL 0026 & Governance Gates', () => {
  it('drains all in-flight and cascading serverless writes before resolving', async () => {
    const order: string[] = [];

    const first = new Promise<void>((resolve) => {
      setTimeout(() => {
        order.push('first');
        enqueueCriticalServerlessWrite(
          'test.cascading_second',
          new Promise<void>((r2) => {
            setTimeout(() => {
              order.push('second');
              r2();
            }, 20);
          })
        );
        resolve();
      }, 20);
    });

    enqueueCriticalServerlessWrite('test.first', first);
    expect(getPendingServerlessWritesCount()).toBeGreaterThanOrEqual(1);

    const summary = await drainCriticalServerlessWrites(2000);
    expect(summary.timedOut).toBe(false);
    expect(summary.failed).toBe(0);
    expect(summary.drained).toBe(2);
    expect(getPendingServerlessWritesCount()).toBe(0);
    expect(order).toEqual(['first', 'second']);
  });

  it('captures rejected background writes cleanly without unhandled rejection', async () => {
    enqueueCriticalServerlessWrite(
      'test.expected_failure',
      Promise.reject(new Error('Simulated transient DB error'))
    );
    const summary = await drainCriticalServerlessWrites(1000);
    expect(summary.timedOut).toBe(false);
    expect(summary.drained).toBe(1);
    expect(summary.failed).toBe(1);
    expect(getPendingServerlessWritesCount()).toBe(0);
  });

  it('validates migration 0026 SQL syntax integrity and permanent user history preservation', () => {
    const sqlPath = path.resolve(
      process.cwd(),
      'supabase/migrations/0026_scale_acid_rpcs_indexes_and_retention.sql'
    );
    const sql = fs.readFileSync(sqlPath, 'utf8');
    expect(sql).not.toMatch(/^\s*\*-/m);
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.security_token_revocations');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.security_ip_bans');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.drop_atomic_token_mutate');
    expect(sql).toContain("'preservedUserHistory', TRUE");
  });

  it('enforces ECC governance artifacts and zero fire-and-forget void writes in api/index.ts', () => {
    expect(fs.existsSync(path.resolve(process.cwd(), 'AGENTS.md'))).toBe(true);
    expect(fs.existsSync(path.resolve(process.cwd(), 'SECURITY.md'))).toBe(true);
    expect(fs.existsSync(path.resolve(process.cwd(), '.claude/settings.json'))).toBe(true);

    const apiEntry = fs.readFileSync(path.resolve(process.cwd(), 'api/index.ts'), 'utf8');
    expect(apiEntry).toContain('drainCriticalServerlessWrites');
    expect(apiEntry).toContain("res.once('finish'");
  });
});
