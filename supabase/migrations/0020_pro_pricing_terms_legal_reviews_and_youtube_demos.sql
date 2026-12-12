-- ============================================================================
-- MIGRATION 0020 : Tarifs Multi-Prestations & Sur Devis, Clauses Commerciales
-- Assistées, CGU & Mentions Légales Pro Publiques, Avis Publics entre Pros,
-- Signalement d'Avis & Démos YouTube intégrées dans DROP
-- ============================================================================

-- 1. Colonnes Tarifs, Clauses Commerciales Assistées & Cadre Légal sur partner_portals
ALTER TABLE public.partner_portals
  ADD COLUMN IF NOT EXISTS pricing_packages JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS commercial_terms_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS legal_profile_json JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 2. Support des liens YouTube intégrés in-app dans pro_portfolio_demos
ALTER TABLE public.pro_portfolio_demos
  ADD COLUMN IF NOT EXISTS youtube_video_id TEXT;

ALTER TABLE public.pro_portfolio_demos
  DROP CONSTRAINT IF EXISTS pro_portfolio_demos_media_kind_check;

ALTER TABLE public.pro_portfolio_demos
  ADD CONSTRAINT pro_portfolio_demos_media_kind_check
  CHECK (media_kind IN ('AUDIO', 'VIDEO', 'IMAGE', 'YOUTUBE'));

-- 3. Support du signalement d'avis publics dans pro_abuse_reports
ALTER TABLE public.pro_abuse_reports
  DROP CONSTRAINT IF EXISTS pro_abuse_reports_target_kind_check;

ALTER TABLE public.pro_abuse_reports
  ADD CONSTRAINT pro_abuse_reports_target_kind_check
  CHECK (target_kind IN ('PROFILE', 'DEMO', 'COLLABORATION_CHAT', 'REVIEW'));

-- 4. Table des avis publics entre professionnels (fiabilité transparente, 1 avis actif par paire)
CREATE TABLE IF NOT EXISTS public.pro_public_reviews (
  id TEXT PRIMARY KEY,
  target_portal_id TEXT NOT NULL REFERENCES public.partner_portals(id) ON DELETE CASCADE,
  reviewer_portal_id TEXT NOT NULL REFERENCES public.partner_portals(id) ON DELETE CASCADE,
  reviewer_name TEXT NOT NULL,
  reviewer_entity_type TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  reliability_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  comment TEXT NOT NULL,
  collaboration_id TEXT,
  is_verified_collaboration BOOLEAN NOT NULL DEFAULT FALSE,
  owner_reply TEXT,
  owner_replied_at TIMESTAMPTZ,
  is_hidden_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT pro_public_reviews_no_self CHECK (target_portal_id <> reviewer_portal_id),
  CONSTRAINT pro_public_reviews_unique_pair UNIQUE (target_portal_id, reviewer_portal_id)
);

CREATE INDEX IF NOT EXISTS idx_pro_public_reviews_target
  ON public.pro_public_reviews(target_portal_id, is_hidden_by_admin, created_at DESC);

ALTER TABLE public.pro_public_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "pro_public_reviews_service_only" ON public.pro_public_reviews;
CREATE POLICY "pro_public_reviews_service_only"
  ON public.pro_public_reviews
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');
