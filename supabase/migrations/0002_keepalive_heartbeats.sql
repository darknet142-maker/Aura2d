-- ============================================================================
-- DROP (+241) — MIGRATION 0002 : TABLE HEARTBEAT ANTI-VEILLE SUPABASE
-- ============================================================================
-- Enregistre les pings automatiques planifiés (Vercel Schedules 12h + GitHub Actions)
-- pour garantir une activité PostgreSQL continue (lecture + écriture légère).
-- Lecture strictement Admin, écriture exclusive service_role.

CREATE TABLE IF NOT EXISTS public.system_keepalive_heartbeats (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  execution_id TEXT,
  latency_ms INTEGER NOT NULL DEFAULT 0 CHECK (latency_ms >= 0),
  ping_count BIGINT NOT NULL DEFAULT 1 CHECK (ping_count >= 1),
  last_ping_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.system_keepalive_heartbeats ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "keepalive_admin_read" ON public.system_keepalive_heartbeats;
CREATE POLICY "keepalive_admin_read" ON public.system_keepalive_heartbeats
  FOR SELECT TO authenticated
  USING ((SELECT public.is_drop_admin()));

INSERT INTO public.system_keepalive_heartbeats (id, source, execution_id, latency_ms, ping_count)
VALUES ('bootstrap', 'supabase-migration-0002', 'init', 0, 1)
ON CONFLICT (id) DO UPDATE SET last_ping_at = now();
