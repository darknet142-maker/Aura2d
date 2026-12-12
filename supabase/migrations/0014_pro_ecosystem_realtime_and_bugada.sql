-- ============================================================================
-- DROP — Migration 0014
-- 1. Écosystème Professionnel Étendu (Métiers créatifs, tarifs, dispos, statuts clip)
-- 2. Analytique Temps Réel & Comportementale 100 % Anonymisée (zéro PII auditeur)
-- 3. Collaborations Pro <-> Pro, Chat Interne & Campagnes Publicitaires Pro
-- 4. Portail Exclusif BUGADA (Membres, Bordereaux SHA-256, Liaison officielle)
-- ============================================================================

-- 1. EXTENSION DE partner_portals POUR TOUS LES MÉTIERS PROS
ALTER TABLE public.partner_portals
  DROP CONSTRAINT IF EXISTS partner_portals_entity_type_check;

ALTER TABLE public.partner_portals
  ADD CONSTRAINT partner_portals_entity_type_check CHECK (
    entity_type IN (
      'ARTIST',
      'LABEL',
      'RECORD_HOUSE',
      'DIRECTOR',
      'SOUND_ENGINEER',
      'RECORDING_STUDIO',
      'BEATMAKER',
      'COLORIST',
      'CAMERAMAN',
      'PHOTOGRAPHER',
      'PROMOTER',
      'CHOREOGRAPHER'
    )
  );

ALTER TABLE public.partner_portals
  ADD COLUMN IF NOT EXISTS profession_specialty text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS city text NOT NULL DEFAULT 'Libreville, Gabon',
  ADD COLUMN IF NOT EXISTS availability_status text NOT NULL DEFAULT 'AVAILABLE'
    CHECK (availability_status IN ('AVAILABLE', 'LIMITED', 'BOOKED')),
  ADD COLUMN IF NOT EXISTS min_rate_fcfa integer NOT NULL DEFAULT 0 CHECK (min_rate_fcfa >= 0),
  ADD COLUMN IF NOT EXISTS max_rate_fcfa integer NOT NULL DEFAULT 0 CHECK (max_rate_fcfa >= 0),
  ADD COLUMN IF NOT EXISTS pricing_packages jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS terms_and_conditions text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS equipment_and_skills text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS portfolio_highlights text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS is_verified_pro boolean NOT NULL DEFAULT true;

-- 2. STATUT PRODUCTION / CLIP PAR CHANSON PUBLIÉE SUR DROP
CREATE TABLE IF NOT EXISTS public.track_production_status (
  track_id text PRIMARY KEY,
  has_music_video boolean NOT NULL DEFAULT false,
  video_status text NOT NULL DEFAULT 'NO_VIDEO'
    CHECK (video_status IN ('NO_VIDEO', 'IN_PRODUCTION', 'RELEASED')),
  open_for_video_pitch boolean NOT NULL DEFAULT true,
  open_for_mix_or_master boolean NOT NULL DEFAULT false,
  production_notes text NOT NULL DEFAULT '',
  updated_by_portal_id text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.track_production_status ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_track_production_status" ON public.track_production_status;
CREATE POLICY "service_role_full_track_production_status"
  ON public.track_production_status
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 3. ÉVÉNEMENTS D'ÉCOUTE ANONYMISÉS (ZÉRO NOM / EMAIL / COMPTE AUDITEUR)
CREATE TABLE IF NOT EXISTS public.track_listening_events_anon (
  id text PRIMARY KEY,
  track_id text NOT NULL,
  artist_name text NOT NULL,
  listened_seconds integer NOT NULL DEFAULT 0 CHECK (listened_seconds >= 0),
  track_duration_seconds integer NOT NULL DEFAULT 180 CHECK (track_duration_seconds >= 0),
  completed_full boolean NOT NULL DEFAULT false,
  is_sponsored boolean NOT NULL DEFAULT false,
  is_replay boolean NOT NULL DEFAULT false,
  audio_quality text NOT NULL DEFAULT 'OPUS_128',
  device_type text NOT NULL DEFAULT 'MOBILE'
    CHECK (device_type IN ('MOBILE', 'TABLET', 'DESKTOP')),
  city_label text NOT NULL DEFAULT 'Libreville',
  country_code text NOT NULL DEFAULT 'GA',
  recorded_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_track_listening_anon_track_time
  ON public.track_listening_events_anon (track_id, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_track_listening_anon_artist_time
  ON public.track_listening_events_anon (artist_name, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_track_listening_anon_time
  ON public.track_listening_events_anon (recorded_at DESC);

ALTER TABLE public.track_listening_events_anon ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_track_listening_events_anon" ON public.track_listening_events_anon;
CREATE POLICY "service_role_full_track_listening_events_anon"
  ON public.track_listening_events_anon
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 4. RECORDS DE PICS D'ÉCOUTES SIMULTANÉES PAR TITRE
CREATE TABLE IF NOT EXISTS public.track_peak_records (
  track_id text PRIMARY KEY,
  artist_name text NOT NULL,
  track_title text NOT NULL,
  peak_concurrent_listeners integer NOT NULL DEFAULT 0 CHECK (peak_concurrent_listeners >= 0),
  peak_reached_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.track_peak_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_track_peak_records" ON public.track_peak_records;
CREATE POLICY "service_role_full_track_peak_records"
  ON public.track_peak_records
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 5. COLLABORATIONS PRO <-> PRO & CHAT INTERNE
CREATE TABLE IF NOT EXISTS public.pro_collaborations (
  id text PRIMARY KEY,
  initiator_portal_id text NOT NULL,
  target_portal_id text NOT NULL,
  track_id text,
  track_title text,
  service_type text NOT NULL,
  proposed_budget_fcfa integer NOT NULL DEFAULT 0 CHECK (proposed_budget_fcfa >= 0),
  deadline_label text NOT NULL DEFAULT 'À convenir',
  conditions_text text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'PROPOSED'
    CHECK (status IN ('PROPOSED', 'NEGOTIATING', 'ACCEPTED', 'DECLINED', 'COMPLETED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pro_collaborations_initiator
  ON public.pro_collaborations (initiator_portal_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_pro_collaborations_target
  ON public.pro_collaborations (target_portal_id, updated_at DESC);

ALTER TABLE public.pro_collaborations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_pro_collaborations" ON public.pro_collaborations;
CREATE POLICY "service_role_full_pro_collaborations"
  ON public.pro_collaborations
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.pro_collaboration_messages (
  id text PRIMARY KEY,
  collaboration_id text NOT NULL REFERENCES public.pro_collaborations(id) ON DELETE CASCADE,
  sender_portal_id text NOT NULL,
  sender_name text NOT NULL,
  sender_role_label text NOT NULL,
  body text NOT NULL,
  offer_amount_fcfa integer CHECK (offer_amount_fcfa IS NULL OR offer_amount_fcfa >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pro_collab_messages_collab_created
  ON public.pro_collaboration_messages (collaboration_id, created_at ASC);

ALTER TABLE public.pro_collaboration_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_pro_collaboration_messages" ON public.pro_collaboration_messages;
CREATE POLICY "service_role_full_pro_collaboration_messages"
  ON public.pro_collaboration_messages
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 6. CAMPAGNES PUBLICITAIRES INTERNES PRO -> ARTISTES / LABELS
CREATE TABLE IF NOT EXISTS public.pro_ad_campaigns (
  id text PRIMARY KEY,
  portal_id text NOT NULL,
  headline text NOT NULL,
  pitch_description text NOT NULL,
  target_entity_types text[] NOT NULL DEFAULT ARRAY['ARTIST', 'LABEL', 'RECORD_HOUSE'],
  featured_rate_fcfa integer NOT NULL DEFAULT 0 CHECK (featured_rate_fcfa >= 0),
  availability_note text NOT NULL DEFAULT 'Disponible cette semaine',
  conditions_summary text NOT NULL DEFAULT '',
  budget_fcfa integer NOT NULL DEFAULT 0 CHECK (budget_fcfa >= 0),
  status text NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE', 'PAUSED', 'ENDED')),
  impressions_count integer NOT NULL DEFAULT 0 CHECK (impressions_count >= 0),
  clicks_count integer NOT NULL DEFAULT 0 CHECK (clicks_count >= 0),
  inquiries_count integer NOT NULL DEFAULT 0 CHECK (inquiries_count >= 0),
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pro_ad_campaigns_status_created
  ON public.pro_ad_campaigns (status, created_at DESC);

ALTER TABLE public.pro_ad_campaigns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_pro_ad_campaigns" ON public.pro_ad_campaigns;
CREATE POLICY "service_role_full_pro_ad_campaigns"
  ON public.pro_ad_campaigns
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 7. PORTAIL EXCLUSIF BUGADA (ACCÈS, MEMBRES, BORDEREAUX, LIAISON DROP)
CREATE TABLE IF NOT EXISTS public.bugada_portals (
  id text PRIMARY KEY,
  access_code text NOT NULL UNIQUE,
  officer_name text NOT NULL,
  officer_role text NOT NULL DEFAULT 'Direction de la Répartition & Audit',
  password_hash text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.bugada_portals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_bugada_portals" ON public.bugada_portals;
CREATE POLICY "service_role_full_bugada_portals"
  ON public.bugada_portals
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.bugada_members (
  id text PRIMARY KEY,
  member_name text NOT NULL,
  affiliation_number text NOT NULL,
  ipi_code text NOT NULL DEFAULT '',
  member_roles text[] NOT NULL DEFAULT ARRAY['AUTEUR', 'INTERPRETE'],
  verification_status text NOT NULL DEFAULT 'VERIFIED'
    CHECK (verification_status IN ('VERIFIED', 'PENDING', 'SUSPENDED')),
  bugada_share_pct numeric(5, 2) NOT NULL DEFAULT 12.00,
  city text NOT NULL DEFAULT 'Libreville, Gabon',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bugada_members_name
  ON public.bugada_members (member_name);

ALTER TABLE public.bugada_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_bugada_members" ON public.bugada_members;
CREATE POLICY "service_role_full_bugada_members"
  ON public.bugada_members
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.bugada_royalty_statements (
  id text PRIMARY KEY,
  period_label text NOT NULL,
  organic_streams_count bigint NOT NULL DEFAULT 0 CHECK (organic_streams_count >= 0),
  sponsored_streams_excluded bigint NOT NULL DEFAULT 0 CHECK (sponsored_streams_excluded >= 0),
  gross_pool_fcfa bigint NOT NULL DEFAULT 0 CHECK (gross_pool_fcfa >= 0),
  bugada_due_fcfa bigint NOT NULL DEFAULT 0 CHECK (bugada_due_fcfa >= 0),
  status text NOT NULL DEFAULT 'EN_PREPARATION'
    CHECK (status IN ('EN_PREPARATION', 'VALIDE_DROP', 'CERTIFIE_BUGADA', 'VERSE')),
  integrity_sha256 text NOT NULL,
  created_by text NOT NULL DEFAULT 'DROP Finance',
  certified_by text,
  certified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bugada_statements_created
  ON public.bugada_royalty_statements (created_at DESC);

ALTER TABLE public.bugada_royalty_statements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_bugada_royalty_statements" ON public.bugada_royalty_statements;
CREATE POLICY "service_role_full_bugada_royalty_statements"
  ON public.bugada_royalty_statements
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.bugada_liaison_messages (
  id text PRIMARY KEY,
  sender_role text NOT NULL CHECK (sender_role IN ('BUGADA', 'DROP_ADMIN')),
  sender_name text NOT NULL,
  subject text NOT NULL DEFAULT 'Suivi de répartition',
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bugada_liaison_created
  ON public.bugada_liaison_messages (created_at ASC);

ALTER TABLE public.bugada_liaison_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_bugada_liaison_messages" ON public.bugada_liaison_messages;
CREATE POLICY "service_role_full_bugada_liaison_messages"
  ON public.bugada_liaison_messages
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
