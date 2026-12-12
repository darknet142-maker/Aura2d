-- ============================================================================
-- DROP — Migration 0012
-- Journal 24/7 des connexions / déconnexions utilisateurs (Audit & Récompenses)
-- ============================================================================

-- 1. JOURNAL 24/7 DES SESSIONS UTILISATEURS
CREATE TABLE IF NOT EXISTS public.user_session_logs (
  id text PRIMARY KEY,
  user_id text NOT NULL,
  user_email text,
  user_name text,
  device_id text NOT NULL,
  device_label text NOT NULL DEFAULT 'Appareil web',
  device_type text NOT NULL DEFAULT 'DESKTOP'
    CHECK (device_type IN ('MOBILE', 'TABLET', 'DESKTOP')),
  os_name text NOT NULL DEFAULT 'Inconnu',
  browser_name text NOT NULL DEFAULT 'Navigateur',
  network_type text,
  ip_masked text NOT NULL DEFAULT 'Non exposée',
  geo_label text NOT NULL DEFAULT 'Réseau web',
  app_version text,
  connected_at timestamptz NOT NULL DEFAULT now(),
  last_heartbeat_at timestamptz NOT NULL DEFAULT now(),
  disconnected_at timestamptz,
  disconnect_reason text NOT NULL DEFAULT 'ACTIVE'
    CHECK (disconnect_reason IN ('ACTIVE', 'LOGOUT', 'TAB_CLOSED', 'HANDOVER', 'TIMEOUT', 'REVOKED')),
  duration_seconds integer NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  tracks_played_count integer NOT NULL DEFAULT 0 CHECK (tracks_played_count >= 0),
  videos_watched_count integer NOT NULL DEFAULT 0 CHECK (videos_watched_count >= 0),
  offline_sync_count integer NOT NULL DEFAULT 0 CHECK (offline_sync_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_session_logs_user_connected
  ON public.user_session_logs (user_id, connected_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_session_logs_connected_desc
  ON public.user_session_logs (connected_at DESC);

-- Index partiel dédié à la supervision en temps réel 24/7 (sessions encore ouvertes)
CREATE INDEX IF NOT EXISTS idx_user_session_logs_active_online
  ON public.user_session_logs (last_heartbeat_at DESC)
  WHERE disconnected_at IS NULL;

ALTER TABLE public.user_session_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_user_session_logs" ON public.user_session_logs;
CREATE POLICY "service_role_full_user_session_logs"
  ON public.user_session_logs
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
