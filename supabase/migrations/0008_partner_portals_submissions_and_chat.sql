-- ============================================================================
-- DROP (+241) — MIGRATION 0008 : PORTAILS DÉDIÉS ARTISTES, LABELS & MAISONS DE DISQUE
-- ============================================================================
-- 1) public.partner_portals : liens dédiés /studio/:slug protégés par mot de passe scrypt
-- 2) public.partner_track_submissions : soumissions d'œuvres (même moteur métadonnées que l'Admin DROP)
-- 3) public.partner_support_messages : messagerie directe Artistes/Labels <-> Admins DROP
-- 4) public.partner_payout_requests : demandes de retrait royalties (Airtel/Moov/Banque)

CREATE TABLE IF NOT EXISTS public.partner_portals (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  entity_name TEXT NOT NULL,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('ARTIST', 'LABEL', 'RECORD_HOUSE')),
  password_hash TEXT NOT NULL,
  contact_email TEXT,
  contact_phone TEXT,
  payout_operator TEXT NOT NULL DEFAULT 'AIRTEL_MONEY',
  payout_account TEXT,
  tax_regime TEXT NOT NULL DEFAULT 'ARTISTE_INDEPENDANT',
  royalty_split_pct NUMERIC(5, 2) NOT NULL DEFAULT 70.00,
  bio TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_login_at TIMESTAMPTZ,
  created_by_admin_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_partner_portals_slug ON public.partner_portals (lower(slug));
CREATE INDEX IF NOT EXISTS idx_partner_portals_entity ON public.partner_portals (lower(entity_name));

CREATE TABLE IF NOT EXISTS public.partner_track_submissions (
  id TEXT PRIMARY KEY,
  portal_id TEXT NOT NULL REFERENCES public.partner_portals(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  featuring_artists JSONB NOT NULL DEFAULT '[]'::jsonb,
  featuring_split_mode TEXT NOT NULL DEFAULT '70_30',
  album TEXT NOT NULL DEFAULT 'Single',
  category TEXT NOT NULL DEFAULT 'Ntcham',
  label_name TEXT NOT NULL,
  copyright_text TEXT,
  beatmaker_name TEXT NOT NULL,
  sound_engineer_name TEXT NOT NULL,
  recording_engineer_name TEXT,
  mixing_engineer_name TEXT,
  mastering_engineer_name TEXT,
  lyricist_name TEXT,
  is_external_lyricist BOOLEAN NOT NULL DEFAULT false,
  is_instrumental BOOLEAN NOT NULL DEFAULT false,
  audio_url TEXT NOT NULL,
  cover_url TEXT,
  audio_codec TEXT NOT NULL DEFAULT 'OPUS',
  lufs_master_level NUMERIC(5, 2) DEFAULT -14.0,
  duration INTEGER NOT NULL DEFAULT 180,
  drop_start INTEGER NOT NULL DEFAULT 30,
  drop_duration INTEGER NOT NULL DEFAULT 30,
  bpm INTEGER NOT NULL DEFAULT 120,
  musical_key TEXT,
  lyrics JSONB NOT NULL DEFAULT '[]'::jsonb,
  release_date_target TEXT,
  artist_notes TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING_REVIEW' CHECK (
    status IN ('PENDING_REVIEW', 'IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED_PUBLISHED', 'REJECTED')
  ),
  admin_review_note TEXT,
  published_track_id TEXT,
  reviewed_by_admin_id TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_partner_submissions_portal ON public.partner_track_submissions (portal_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_partner_submissions_status ON public.partner_track_submissions (status, submitted_at DESC);

CREATE TABLE IF NOT EXISTS public.partner_support_messages (
  id TEXT PRIMARY KEY,
  portal_id TEXT NOT NULL REFERENCES public.partner_portals(id) ON DELETE CASCADE,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('PARTNER', 'ADMIN')),
  sender_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'GENERAL',
  message_text TEXT NOT NULL,
  read_by_admin BOOLEAN NOT NULL DEFAULT false,
  read_by_partner BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_partner_messages_portal ON public.partner_support_messages (portal_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.partner_payout_requests (
  id TEXT PRIMARY KEY,
  portal_id TEXT NOT NULL REFERENCES public.partner_portals(id) ON DELETE CASCADE,
  amount_fcfa INTEGER NOT NULL CHECK (amount_fcfa > 0),
  payout_operator TEXT NOT NULL,
  payout_account TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PROCESSING', 'PAID', 'REJECTED')),
  admin_note TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_partner_payouts_portal ON public.partner_payout_requests (portal_id, requested_at DESC);

ALTER TABLE public.partner_portals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_track_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_support_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_payout_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS partner_portals_admin_all ON public.partner_portals;
CREATE POLICY partner_portals_admin_all ON public.partner_portals
  FOR ALL TO authenticated
  USING ((SELECT public.is_drop_admin()))
  WITH CHECK ((SELECT public.is_drop_admin()));

DROP POLICY IF EXISTS partner_submissions_admin_all ON public.partner_track_submissions;
CREATE POLICY partner_submissions_admin_all ON public.partner_track_submissions
  FOR ALL TO authenticated
  USING ((SELECT public.is_drop_admin()))
  WITH CHECK ((SELECT public.is_drop_admin()));

DROP POLICY IF EXISTS partner_messages_admin_all ON public.partner_support_messages;
CREATE POLICY partner_messages_admin_all ON public.partner_support_messages
  FOR ALL TO authenticated
  USING ((SELECT public.is_drop_admin()))
  WITH CHECK ((SELECT public.is_drop_admin()));

DROP POLICY IF EXISTS partner_payouts_admin_all ON public.partner_payout_requests;
CREATE POLICY partner_payouts_admin_all ON public.partner_payout_requests
  FOR ALL TO authenticated
  USING ((SELECT public.is_drop_admin()))
  WITH CHECK ((SELECT public.is_drop_admin()));
