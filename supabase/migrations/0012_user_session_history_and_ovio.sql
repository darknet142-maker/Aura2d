-- ============================================================================
-- DROP / OVIO — Migration 0012
-- 1. Journal 24/7 des connexions / déconnexions utilisateurs (Audit & Récompenses)
-- 2. Plateforme vidéo OVIO (Clips musicaux, vidéos, vues réelles, commentaires,
--    droits d'auteur & réclamations DMCA / BUGADA)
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

-- 2. PLATEFORME VIDÉO OVIO (CLIPS MUSICAUX & CONTENUS VIDÉO)
CREATE TABLE IF NOT EXISTS public.ovio_videos (
  id text PRIMARY KEY,
  content_id text NOT NULL UNIQUE,
  title text NOT NULL,
  artist_name text NOT NULL,
  featuring_artists text[] NOT NULL DEFAULT '{}',
  category text NOT NULL DEFAULT 'CLIPS_OFFICIELS'
    CHECK (category IN (
      'CLIPS_OFFICIELS',
      'SESSIONS_LIVE',
      'FREESTYLES',
      'MAKING_OF',
      'INTERVIEWS',
      'SHORTS'
    )),
  description text NOT NULL DEFAULT '',
  video_url text NOT NULL,
  video_url_hd text,
  video_url_4k text,
  thumbnail_url text NOT NULL DEFAULT '',
  duration_seconds integer NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  aspect_ratio text NOT NULL DEFAULT '16:9' CHECK (aspect_ratio IN ('16:9', '9:16')),
  linked_track_id text,
  release_year integer NOT NULL DEFAULT 2026,
  tags text[] NOT NULL DEFAULT '{}',
  is_premium_only boolean NOT NULL DEFAULT false,
  -- Droits d'auteur & Propriété intellectuelle
  copyright_status text NOT NULL DEFAULT 'VERIFIED'
    CHECK (copyright_status IN ('VERIFIED', 'PENDING_REVIEW', 'DISPUTED', 'DEMONETIZED', 'TAKEDOWN')),
  copyright_holder text NOT NULL DEFAULT '',
  director_name text NOT NULL DEFAULT '',
  producer_name text NOT NULL DEFAULT '',
  label_name text NOT NULL DEFAULT '',
  isrc_code text NOT NULL DEFAULT '',
  license_type text NOT NULL DEFAULT 'EXCLUSIVE_DROP_OVIO'
    CHECK (license_type IN ('EXCLUSIVE_DROP_OVIO', 'STANDARD_ARTIST', 'LABEL_DISTRIBUTION', 'CREATIVE_COMMONS')),
  territory text NOT NULL DEFAULT 'Monde (Priorité Gabon / CEMAC)',
  rights_splits jsonb NOT NULL DEFAULT '{"artistPct": 45, "directorPct": 20, "labelPct": 23, "bugadaPct": 12}'::jsonb,
  monetization_enabled boolean NOT NULL DEFAULT true,
  -- Compteurs 100 % réels (jamais gonflés)
  real_views bigint NOT NULL DEFAULT 0 CHECK (real_views >= 0),
  real_likes bigint NOT NULL DEFAULT 0 CHECK (real_likes >= 0),
  real_shares bigint NOT NULL DEFAULT 0 CHECK (real_shares >= 0),
  watch_seconds_total bigint NOT NULL DEFAULT 0 CHECK (watch_seconds_total >= 0),
  -- Publication & audit
  status text NOT NULL DEFAULT 'PUBLISHED'
    CHECK (status IN ('PUBLISHED', 'PENDING', 'SUSPENDED', 'ARCHIVED')),
  submitted_by_user_id text,
  submitted_by_partner_id text,
  published_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ovio_videos_status_published
  ON public.ovio_videos (status, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_ovio_videos_category_published
  ON public.ovio_videos (category, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_ovio_videos_artist
  ON public.ovio_videos (artist_name);

CREATE INDEX IF NOT EXISTS idx_ovio_videos_linked_track
  ON public.ovio_videos (linked_track_id)
  WHERE linked_track_id IS NOT NULL;

ALTER TABLE public.ovio_videos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_published_ovio_videos" ON public.ovio_videos;
CREATE POLICY "public_read_published_ovio_videos"
  ON public.ovio_videos
  FOR SELECT
  USING (status = 'PUBLISHED' AND copyright_status <> 'TAKEDOWN');

DROP POLICY IF EXISTS "service_role_full_ovio_videos" ON public.ovio_videos;
CREATE POLICY "service_role_full_ovio_videos"
  ON public.ovio_videos
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 3. RÉCLAMATIONS DROITS D'AUTEUR OVIO (DMCA / BUGADA)
CREATE TABLE IF NOT EXISTS public.ovio_copyright_claims (
  id text PRIMARY KEY,
  video_id text NOT NULL REFERENCES public.ovio_videos(id) ON DELETE CASCADE,
  claimant_name text NOT NULL,
  claimant_contact text NOT NULL,
  claimant_role text NOT NULL DEFAULT 'RIGHTS_HOLDER'
    CHECK (claimant_role IN ('RIGHTS_HOLDER', 'ARTIST', 'LABEL', 'DIRECTOR', 'BUGADA', 'LISTENER')),
  reason text NOT NULL
    CHECK (reason IN ('UNLICENSED_AUDIO', 'UNAUTHORIZED_VIDEO_COPY', 'DIRECTOR_PRODUCER_RIGHTS', 'IMPERSONATION', 'OTHER')),
  timestamp_ref text,
  evidence_details text NOT NULL,
  status text NOT NULL DEFAULT 'OPEN'
    CHECK (status IN ('OPEN', 'UNDER_REVIEW', 'UPHELD_TAKEDOWN', 'UPHELD_DEMONETIZED', 'REJECTED')),
  admin_resolution_note text,
  resolved_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_ovio_copyright_claims_status_created
  ON public.ovio_copyright_claims (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ovio_copyright_claims_video
  ON public.ovio_copyright_claims (video_id, created_at DESC);

ALTER TABLE public.ovio_copyright_claims ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_ovio_copyright_claims" ON public.ovio_copyright_claims;
CREATE POLICY "service_role_full_ovio_copyright_claims"
  ON public.ovio_copyright_claims
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 4. COMMENTAIRES RÉELS OVIO
CREATE TABLE IF NOT EXISTS public.ovio_video_comments (
  id text PRIMARY KEY,
  video_id text NOT NULL REFERENCES public.ovio_videos(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  author_name text NOT NULL,
  author_is_verified boolean NOT NULL DEFAULT false,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ovio_video_comments_video_created
  ON public.ovio_video_comments (video_id, created_at DESC);

ALTER TABLE public.ovio_video_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_ovio_video_comments" ON public.ovio_video_comments;
CREATE POLICY "public_read_ovio_video_comments"
  ON public.ovio_video_comments
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "service_role_full_ovio_video_comments" ON public.ovio_video_comments;
CREATE POLICY "service_role_full_ovio_video_comments"
  ON public.ovio_video_comments
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
