-- Migration 0025 : Journal ultra-détaillé d'activité et d'utilisation applicative par utilisateur (Admin 24/7)
-- Idempotent, compatible PostgreSQL 17 & Supabase RLS

CREATE TABLE IF NOT EXISTS public.user_activity_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_email TEXT,
  user_name TEXT,
  session_id TEXT,
  category TEXT NOT NULL CHECK (
    category IN ('AUTH', 'NAVIGATION', 'AUDIO', 'REACT', 'ECONOMY', 'SECURITY')
  ),
  event_type TEXT NOT NULL,
  label TEXT NOT NULL,
  screen_name TEXT,
  target_id TEXT,
  target_label TEXT,
  device_label TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_activity_events_user_created
  ON public.user_activity_events (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_activity_events_category_created
  ON public.user_activity_events (category, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_activity_events_session
  ON public.user_activity_events (session_id, created_at DESC);

ALTER TABLE public.user_activity_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_activity_events_self_insert" ON public.user_activity_events;
CREATE POLICY "user_activity_events_self_insert"
  ON public.user_activity_events
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid()::text = user_id);

DROP POLICY IF EXISTS "user_activity_events_self_read" ON public.user_activity_events;
CREATE POLICY "user_activity_events_self_read"
  ON public.user_activity_events
  FOR SELECT
  TO authenticated
  USING (auth.uid()::text = user_id);
