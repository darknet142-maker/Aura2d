-- ============================================================================
-- DROP — Migration 0017 :
-- 1. Catalogue de Démos 30 secondes max (Audio Opus / Vidéo 720p / Visuel WebP)
--    pour tous les profils professionnels (/studio/:slug)
-- 2. Système de Signalement d'Abus, Fraudes & Modération Admin Pro <-> Pro
-- Confidentialité stricte : zéro exposition de comptes auditeurs.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.pro_portfolio_demos (
  id TEXT PRIMARY KEY,
  portal_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  media_kind TEXT NOT NULL
    CHECK (media_kind IN ('AUDIO', 'VIDEO', 'IMAGE')),
  media_url TEXT NOT NULL,
  poster_url TEXT,
  mime_type TEXT NOT NULL DEFAULT 'audio/ogg',
  duration_seconds INTEGER NOT NULL DEFAULT 0
    CHECK (duration_seconds >= 0 AND duration_seconds <= 30),
  original_size_bytes BIGINT NOT NULL DEFAULT 0 CHECK (original_size_bytes >= 0),
  compressed_size_bytes BIGINT NOT NULL DEFAULT 0 CHECK (compressed_size_bytes >= 0),
  compression_codec TEXT NOT NULL DEFAULT 'OPUS_96K',
  demo_tag TEXT NOT NULL DEFAULT '',
  waveform_peaks JSONB NOT NULL DEFAULT '[]'::jsonb,
  plays_count INTEGER NOT NULL DEFAULT 0 CHECK (plays_count >= 0),
  is_hidden_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pro_portfolio_demos_portal
  ON public.pro_portfolio_demos (portal_id, is_hidden_by_admin, created_at DESC);

CREATE TABLE IF NOT EXISTS public.pro_abuse_reports (
  id TEXT PRIMARY KEY,
  reporter_portal_id TEXT NOT NULL,
  reporter_name TEXT NOT NULL,
  reported_portal_id TEXT NOT NULL,
  reported_name TEXT NOT NULL,
  target_kind TEXT NOT NULL DEFAULT 'PROFILE'
    CHECK (target_kind IN ('PROFILE', 'DEMO', 'COLLABORATION_CHAT')),
  target_ref_id TEXT,
  category TEXT NOT NULL
    CHECK (
      category IN (
        'ARNAQUE_PAIEMENT',
        'USURPATION_IDENTITE',
        'VOL_OEUVRE_DROITS',
        'HARCELEMENT_PROPOS',
        'CONTENU_INAPPROPRIE',
        'SPAM_DEMARCHAGE'
      )
    ),
  details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN'
    CHECK (
      status IN (
        'OPEN',
        'UNDER_REVIEW',
        'RESOLVED_WARNED',
        'RESOLVED_SUSPENDED',
        'DISMISSED'
      )
    ),
  admin_resolution_note TEXT,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pro_abuse_reports_status_created
  ON public.pro_abuse_reports (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pro_abuse_reports_reported
  ON public.pro_abuse_reports (reported_portal_id, status);

ALTER TABLE public.pro_portfolio_demos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pro_abuse_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_pro_portfolio_demos" ON public.pro_portfolio_demos;
CREATE POLICY "service_role_full_pro_portfolio_demos"
  ON public.pro_portfolio_demos
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

DROP POLICY IF EXISTS "service_role_full_pro_abuse_reports" ON public.pro_abuse_reports;
CREATE POLICY "service_role_full_pro_abuse_reports"
  ON public.pro_abuse_reports
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);
