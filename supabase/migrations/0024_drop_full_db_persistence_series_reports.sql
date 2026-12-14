-- ============================================================================
-- DROP — MIGRATION 0024 : PERSISTANCE 100 % BASE DE DONNÉES
-- (Signalements expliqués, Commentaires/Notes vocales, Préférences Séries,
--  Règles & Journal de Modération Admin)
-- ============================================================================
-- Idempotent, conforme Postgres 17 + Supabase RLS.

-- 1. Enrichissement de public.social_post_reports (explication utilisateur + portée Série)
ALTER TABLE public.social_post_reports
  ADD COLUMN IF NOT EXISTS reporter_explanation TEXT,
  ADD COLUMN IF NOT EXISTS report_scope TEXT NOT NULL DEFAULT 'POST',
  ADD COLUMN IF NOT EXISTS series_id TEXT;

ALTER TABLE public.social_post_reports
  DROP CONSTRAINT IF EXISTS social_post_reports_status_check;

ALTER TABLE public.social_post_reports
  ADD CONSTRAINT social_post_reports_status_check
  CHECK (status IN ('OPEN', 'DISMISSED', 'POST_REMOVED', 'APPROVED_RESTORED', 'KEEP_CENSORED'));

CREATE INDEX IF NOT EXISTS idx_social_post_reports_reporter
  ON public.social_post_reports (reporter_user_id, created_at DESC);

-- 2. Persistance des signalements de commentaires & notes vocales
CREATE TABLE IF NOT EXISTS public.social_comment_reports (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  comment_id TEXT NOT NULL,
  comment_author_id TEXT NOT NULL DEFAULT 'unknown',
  comment_author_name TEXT NOT NULL DEFAULT 'Auditeur',
  comment_body TEXT NOT NULL DEFAULT '',
  voice_note_url TEXT,
  voice_duration_sec INTEGER,
  raw_uncensored_body TEXT,
  detected_violations JSONB,
  post_title TEXT NOT NULL DEFAULT 'Fil DROP',
  reporter_user_id TEXT NOT NULL,
  reporter_name TEXT NOT NULL DEFAULT 'Auditeur',
  reason_id TEXT NOT NULL DEFAULT 'OTHER',
  reporter_explanation TEXT,
  status TEXT NOT NULL DEFAULT 'OPEN'
    CHECK (status IN ('OPEN', 'DISMISSED', 'COMMENT_REMOVED', 'APPROVED_RESTORED', 'KEEP_CENSORED')),
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_social_comment_reports_status
  ON public.social_comment_reports (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_social_comment_reports_reporter
  ON public.social_comment_reports (reporter_user_id, created_at DESC);

ALTER TABLE public.social_comment_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "social_comment_reports_admin_all" ON public.social_comment_reports;
CREATE POLICY "social_comment_reports_admin_all"
  ON public.social_comment_reports FOR ALL
  TO authenticated
  USING ((SELECT public.is_drop_admin()))
  WITH CHECK ((SELECT public.is_drop_admin()));

-- 3. Préférences utilisateur Séries Réact (suivis + épisodes vus synchronisés multi-appareils)
CREATE TABLE IF NOT EXISTS public.user_series_preferences (
  user_id TEXT PRIMARY KEY,
  followed_series_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
  watched_episode_post_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.user_series_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_series_preferences_owner_or_admin" ON public.user_series_preferences;
CREATE POLICY "user_series_preferences_owner_or_admin"
  ON public.user_series_preferences FOR ALL
  TO authenticated
  USING (auth.uid()::text = user_id OR (SELECT public.is_drop_admin()))
  WITH CHECK (auth.uid()::text = user_id OR (SELECT public.is_drop_admin()));

-- 4. Configuration des règles d'auto-modération & Journal d'audit modération
CREATE TABLE IF NOT EXISTS public.moderation_automation_config (
  id TEXT PRIMARY KEY DEFAULT 'default',
  auto_hide_report_threshold INTEGER NOT NULL DEFAULT 3,
  auto_suspend_strikes_threshold INTEGER NOT NULL DEFAULT 3,
  blocked_keywords TEXT[] NOT NULL DEFAULT '{}'::text[],
  block_external_links BOOLEAN NOT NULL DEFAULT false,
  zero_tolerance_mode BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by TEXT NOT NULL DEFAULT 'Système DROP'
);

ALTER TABLE public.moderation_automation_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "moderation_automation_config_admin_all" ON public.moderation_automation_config;
CREATE POLICY "moderation_automation_config_admin_all"
  ON public.moderation_automation_config FOR ALL
  TO authenticated
  USING ((SELECT public.is_drop_admin()))
  WITH CHECK ((SELECT public.is_drop_admin()));

CREATE TABLE IF NOT EXISTS public.moderation_decisions_audit (
  id TEXT PRIMARY KEY,
  actor_name TEXT NOT NULL,
  automated BOOLEAN NOT NULL DEFAULT false,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  action TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_moderation_decisions_audit_created
  ON public.moderation_decisions_audit (created_at DESC);

ALTER TABLE public.moderation_decisions_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "moderation_decisions_audit_admin_all" ON public.moderation_decisions_audit;
CREATE POLICY "moderation_decisions_audit_admin_all"
  ON public.moderation_decisions_audit FOR ALL
  TO authenticated
  USING ((SELECT public.is_drop_admin()))
  WITH CHECK ((SELECT public.is_drop_admin()));
