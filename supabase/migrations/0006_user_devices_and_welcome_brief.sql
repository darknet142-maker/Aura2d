-- ============================================================================
-- DROP (+241) — MIGRATION 0006 : TÉLÉMÉTRIE APPAREILS RÉELS & BRIEFING ACTEUR
-- ============================================================================
-- 1) Table public.user_devices : enregistre les vrais appareils détectés
--    (modèle matériel/iPhone, OS, architecture, GPU, navigateur, écran, IP masquée, géo)
-- 2) Colonnes d'activité & influence sur public.user_profiles :
--    last_active_at, influence_points, last_rank_position, total_interactions

CREATE TABLE IF NOT EXISTS public.user_devices (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_email TEXT,
  device_fingerprint TEXT NOT NULL,
  device_label TEXT NOT NULL,
  device_type TEXT NOT NULL CHECK (device_type IN ('MOBILE', 'TABLET', 'DESKTOP')),
  device_brand TEXT,
  device_model TEXT,
  os_name TEXT NOT NULL,
  os_version TEXT,
  browser_name TEXT NOT NULL,
  browser_version TEXT,
  gpu_renderer TEXT,
  cpu_cores INTEGER,
  memory_gb NUMERIC(5, 2),
  screen_resolution TEXT,
  architecture TEXT,
  is_pwa BOOLEAN NOT NULL DEFAULT false,
  timezone TEXT,
  language TEXT,
  connection_type TEXT,
  ip_masked TEXT,
  geo_label TEXT,
  status TEXT NOT NULL DEFAULT 'AUTHORIZED' CHECK (status IN ('AUTHORIZED', 'REVOKED')),
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, device_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_user_devices_user_last_seen
  ON public.user_devices (user_id, last_seen_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_devices_email_last_seen
  ON public.user_devices (lower(user_email), last_seen_at DESC)
  WHERE user_email IS NOT NULL;

ALTER TABLE public.user_devices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_devices_owner_select ON public.user_devices;
CREATE POLICY user_devices_owner_select
  ON public.user_devices
  FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())::text
    OR (SELECT public.is_drop_admin())
  );

DROP POLICY IF EXISTS user_devices_owner_insert ON public.user_devices;
CREATE POLICY user_devices_owner_insert
  ON public.user_devices
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())::text
    OR (SELECT public.is_drop_admin())
  );

DROP POLICY IF EXISTS user_devices_owner_update ON public.user_devices;
CREATE POLICY user_devices_owner_update
  ON public.user_devices
  FOR UPDATE
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())::text
    OR (SELECT public.is_drop_admin())
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())::text
    OR (SELECT public.is_drop_admin())
  );

DROP POLICY IF EXISTS user_devices_admin_delete ON public.user_devices;
CREATE POLICY user_devices_admin_delete
  ON public.user_devices
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_drop_admin()));

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ DEFAULT now(),
  ADD COLUMN IF NOT EXISTS influence_points INTEGER NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS last_rank_position INTEGER,
  ADD COLUMN IF NOT EXISTS total_interactions INTEGER NOT NULL DEFAULT 0;

UPDATE public.user_profiles
SET last_active_at = COALESCE(last_active_at, updated_at, created_at, now())
WHERE last_active_at IS NULL;
