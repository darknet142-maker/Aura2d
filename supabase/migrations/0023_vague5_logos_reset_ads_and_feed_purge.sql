-- ============================================================================
-- DROP — MIGRATION 0023 : LOGOS PORTAILS 512x512 WEBP, RESET MOT DE PASSE,
--                         CIBLAGE PUBLICITÉS PRO/AUDITEURS & PURGE TOTALE FIL
-- ============================================================================
-- Idempotent, conforme Postgres 17 + Supabase Security & Performance Advisors.

-- ----------------------------------------------------------------------------
-- 1. LOGO D'ENTREPRISE (1:1 512x512 WebP/AVIF) SUR public.partner_portals
-- ----------------------------------------------------------------------------
ALTER TABLE public.partner_portals
  ADD COLUMN IF NOT EXISTS logo_url TEXT;

-- ----------------------------------------------------------------------------
-- 2. DEMANDES DE RÉINITIALISATION MOT DE PASSE PORTAILS PRIVÉS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.partner_password_reset_requests (
  id TEXT PRIMARY KEY,
  portal_id TEXT NOT NULL,
  portal_slug TEXT NOT NULL,
  entity_name TEXT NOT NULL,
  requester_contact TEXT NOT NULL,
  reason_note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'RESOLVED', 'DISMISSED')),
  resolved_by_admin_id TEXT,
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_partner_pwd_reset_status
  ON public.partner_password_reset_requests (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_partner_pwd_reset_portal
  ON public.partner_password_reset_requests (portal_id, created_at DESC);

ALTER TABLE public.partner_password_reset_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "partner_pwd_reset_admin_all" ON public.partner_password_reset_requests;
CREATE POLICY "partner_pwd_reset_admin_all"
  ON public.partner_password_reset_requests FOR ALL
  TO authenticated
  USING ((SELECT public.is_drop_admin()))
  WITH CHECK ((SELECT public.is_drop_admin()));

-- ----------------------------------------------------------------------------
-- 3. CIBLAGE AUDIENCE PUBLICITÉS PRO (PROS SEULEMENT / AUDITEURS / LES DEUX)
-- ----------------------------------------------------------------------------
ALTER TABLE public.pro_ad_campaigns
  ADD COLUMN IF NOT EXISTS audience_scope TEXT NOT NULL DEFAULT 'PRO_ONLY';

ALTER TABLE public.pro_ad_campaigns
  DROP CONSTRAINT IF EXISTS chk_pro_ad_campaigns_audience_scope;

ALTER TABLE public.pro_ad_campaigns
  ADD CONSTRAINT chk_pro_ad_campaigns_audience_scope
  CHECK (audience_scope IN ('PRO_ONLY', 'LISTENERS_ONLY', 'PRO_AND_LISTENERS'));

CREATE INDEX IF NOT EXISTS idx_pro_ad_campaigns_audience_active
  ON public.pro_ad_campaigns (audience_scope, status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 4. PURGE TOTALE DES ANCIENNES DONNÉES « FIL RECOS » (DÉPART 100 % PROPRE « FIL »)
-- ----------------------------------------------------------------------------
DELETE FROM public.social_post_reports;
DELETE FROM public.social_posts;
DELETE FROM public.user_statuses;
