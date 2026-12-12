-- ============================================================================
-- DROP — Migration 0015
-- 1. Abonnements Pro (Gratuit / Mensuel / Annuel) sur partner_portals + priorité file soumissions
-- 2. Option séparée Badge Bleu Vérifié sur user_profiles (indépendante du Premium classique)
-- ============================================================================

ALTER TABLE public.partner_portals
  ADD COLUMN IF NOT EXISTS pro_plan_tier text NOT NULL DEFAULT 'FREE'
    CHECK (pro_plan_tier IN ('FREE', 'PRO_MONTHLY', 'PRO_ANNUAL')),
  ADD COLUMN IF NOT EXISTS pro_plan_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS blue_badge_verified boolean NOT NULL DEFAULT false;

-- Les artistes existants ont le badge bleu activé par défaut
UPDATE public.partner_portals
  SET blue_badge_verified = true
  WHERE entity_type = 'ARTIST' AND blue_badge_verified = false;

ALTER TABLE public.partner_track_submissions
  ADD COLUMN IF NOT EXISTS is_priority_queue boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_partner_submissions_priority_submitted
  ON public.partner_track_submissions (is_priority_queue DESC, submitted_at DESC);

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS blue_badge_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS blue_badge_status text NOT NULL DEFAULT 'NONE'
    CHECK (blue_badge_status IN ('NONE', 'PENDING', 'ACTIVE')),
  ADD COLUMN IF NOT EXISTS blue_badge_requested_at timestamptz;
