-- ============================================================================
-- DROP — MIGRATION 0022 : SERVERLESS ZERO-RAM & FIL SOCIAL MULTI-UTILISATEURS
-- ============================================================================
-- Idempotent, conforme Postgres 17 + Supabase Security & Performance Advisors.
-- 1. Étend public.social_posts et public.user_statuses pour la synchronisation
--    complète du Fil (likes, dislikes, commentaires/réponses, re-drops, vidéos 30 s).
-- 2. Crée public.social_post_reports pour la modération Admin du Fil.
-- 3. Crée public.super_admin_2fa_challenges pour la continuité 2FA entre Lambdas Vercel.
-- 4. Ajoute track_duration_sec & plan_id sur public.playback_sessions pour le rechargement
--    inter-lambdas des sessions ECG.

-- ----------------------------------------------------------------------------
-- 1. EXTENSION public.social_posts (FIL SOCIAL MULTI-UTILISATEURS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.social_posts
  ADD COLUMN IF NOT EXISTS archetype TEXT NOT NULL DEFAULT 'TRACK_VINYL',
  ADD COLUMN IF NOT EXISTS author_handle TEXT NOT NULL DEFAULT '@auditeur',
  ADD COLUMN IF NOT EXISTS target JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS capture_mode TEXT,
  ADD COLUMN IF NOT EXISTS video_idb_key TEXT,
  ADD COLUMN IF NOT EXISTS video_duration_sec INTEGER,
  ADD COLUMN IF NOT EXISTS liked_by_user_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS disliked_by_user_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS re_dropped_by_user_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS re_drop_relays JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS comments JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS discoveries_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discoverer_user_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS discoverer_initials TEXT[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS total_points_generated NUMERIC(10, 3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_boosted_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_social_posts_recent
  ON public.social_posts (last_boosted_at DESC, created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. EXTENSION public.user_statuses (STATUTS ÉPHÉMÈRES 4 H)
-- ----------------------------------------------------------------------------
ALTER TABLE public.user_statuses
  ALTER COLUMN media_url SET DEFAULT '',
  ADD COLUMN IF NOT EXISTS user_handle TEXT NOT NULL DEFAULT '@auditeur',
  ADD COLUMN IF NOT EXISTS user_avatar TEXT NOT NULL DEFAULT 'DR',
  ADD COLUMN IF NOT EXISTS capture_mode TEXT NOT NULL DEFAULT 'DROP_MUSIC_30S',
  ADD COLUMN IF NOT EXISTS video_idb_key TEXT,
  ADD COLUMN IF NOT EXISTS duration_sec INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS target JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS seen_by_user_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS liked_by_user_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS disliked_by_user_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS re_dropped_by_user_ids TEXT[] NOT NULL DEFAULT '{}'::text[];

-- ----------------------------------------------------------------------------
-- 3. MODÉRATION DES SIGNALEMENTS DU FIL (public.social_post_reports)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.social_post_reports (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  reporter_user_id TEXT NOT NULL,
  reporter_name TEXT NOT NULL DEFAULT 'Auditeur',
  reason_id TEXT NOT NULL DEFAULT 'OTHER',
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'DISMISSED', 'POST_REMOVED')),
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_social_post_reports_status
  ON public.social_post_reports (status, created_at DESC);

ALTER TABLE public.social_post_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "social_post_reports_admin_all" ON public.social_post_reports;
CREATE POLICY "social_post_reports_admin_all"
  ON public.social_post_reports FOR ALL
  TO authenticated
  USING ((SELECT public.is_drop_admin()))
  WITH CHECK ((SELECT public.is_drop_admin()));

-- ----------------------------------------------------------------------------
-- 4. CONTINUITÉ SERVERLESS DES SESSIONS ECG & CHALLENGES 2FA SUPER ADMIN
-- ----------------------------------------------------------------------------
ALTER TABLE public.playback_sessions
  ADD COLUMN IF NOT EXISTS track_duration_sec INTEGER NOT NULL DEFAULT 180,
  ADD COLUMN IF NOT EXISTS plan_id TEXT NOT NULL DEFAULT 'FREE';

CREATE TABLE IF NOT EXISTS public.super_admin_2fa_challenges (
  id TEXT PRIMARY KEY,
  target_email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_super_admin_2fa_expires
  ON public.super_admin_2fa_challenges (expires_at DESC);

ALTER TABLE public.super_admin_2fa_challenges ENABLE ROW LEVEL SECURITY;
