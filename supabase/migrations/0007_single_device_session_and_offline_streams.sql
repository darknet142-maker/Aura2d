-- ============================================================================
-- DROP (+241) — MIGRATION 0007 : SESSION UNIQUE (1 APPAREIL) & ÉCOUTES HORS-LIGNE
-- ============================================================================
-- 1) Exclusivité stricte 1 compte = 1 appareil actif à la fois sur public.user_profiles
-- 2) Table public.validated_offline_streams : journal immuable vérifié serveur des écoutes
--    effectuées hors-ligne puis synchronisées et créditées aux artistes au retour réseau.

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS active_device_fingerprint TEXT,
  ADD COLUMN IF NOT EXISTS active_device_label TEXT,
  ADD COLUMN IF NOT EXISTS active_session_id TEXT,
  ADD COLUMN IF NOT EXISTS active_session_updated_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.validated_offline_streams (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  track_id TEXT NOT NULL,
  action TEXT NOT NULL,
  duration_played_seconds INTEGER NOT NULL DEFAULT 0,
  master_volume_pct INTEGER NOT NULL DEFAULT 100,
  ecg_value NUMERIC(6, 3) NOT NULL DEFAULT 0,
  stream_category TEXT NOT NULL DEFAULT 'ORGANIC_STREAM',
  device_fingerprint TEXT,
  listened_offline BOOLEAN NOT NULL DEFAULT true,
  listened_at TIMESTAMPTZ NOT NULL,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  validation_status TEXT NOT NULL CHECK (
    validation_status IN (
      'VALIDATED',
      'REJECTED_SHORT',
      'REJECTED_MUTE',
      'REJECTED_EXPIRED',
      'REJECTED_DUPLICATE'
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_validated_offline_streams_user_synced
  ON public.validated_offline_streams (user_id, synced_at DESC);

CREATE INDEX IF NOT EXISTS idx_validated_offline_streams_track_status
  ON public.validated_offline_streams (track_id, validation_status);

ALTER TABLE public.validated_offline_streams ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS offline_streams_owner_select ON public.validated_offline_streams;
CREATE POLICY offline_streams_owner_select
  ON public.validated_offline_streams
  FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())::text
    OR (SELECT public.is_drop_admin())
  );

DROP POLICY IF EXISTS offline_streams_admin_all ON public.validated_offline_streams;
CREATE POLICY offline_streams_admin_all
  ON public.validated_offline_streams
  FOR ALL
  TO authenticated
  USING ((SELECT public.is_drop_admin()))
  WITH CHECK ((SELECT public.is_drop_admin()));
