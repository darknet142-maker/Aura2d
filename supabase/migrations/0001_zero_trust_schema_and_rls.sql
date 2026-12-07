-- ============================================================================
-- DROP (+241) — MIGRATION 0001 : SCHÉMA SOUVERAIN, RLS ZERO-TRUST & LEDGER ACID
-- ============================================================================
-- Idempotent, conforme Postgres 17 + Supabase Security & Performance Advisors.
-- Remplace intégralement les anciennes politiques permissives USING (true)
-- tout en préservant les 18 pistes existantes et la lecture audio publique.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 0. FONCTIONS UTILITAIRES DURCIES (search_path immuable, zéro SECURITY DEFINER inutile)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_drop_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT COALESCE(
    ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin',
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Trigger d'immutabilité absolue pour journaux comptables et audit de sécurité
CREATE OR REPLACE FUNCTION public.prevent_immutable_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Violation intégrité : la table % est strictement append-only (% interdit)', TG_TABLE_NAME, TG_OP;
END;
$$;

-- Verrouiller rls_auto_enable si présente (bloque /rest/v1/rpc/rls_auto_enable pour anon/authenticated)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'rls_auto_enable'
  ) THEN
    REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. PROFILS UTILISATEURS & STATUT DE COMPTE (LIÉS À auth.users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 2 AND 80),
  email TEXT NOT NULL,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'LISTENER' CHECK (role IN ('LISTENER', 'ARTIST', 'ADMIN')),
  account_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (account_status IN ('ACTIVE', 'RESTRICTED', 'SUSPENDED')),
  verified_phone_ga TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Empêche un utilisateur de s'auto-promouvoir ADMIN ou de lever sa suspension
CREATE OR REPLACE FUNCTION public.guard_user_profile_self_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_drop_admin() AND current_setting('role', true) <> 'service_role' THEN
    IF NEW.role IS DISTINCT FROM OLD.role OR NEW.account_status IS DISTINCT FROM OLD.account_status THEN
      RAISE EXCEPTION 'Escalade de privilèges refusée : modification de role ou account_status interdite';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_user_profile ON public.user_profiles;
CREATE TRIGGER trg_guard_user_profile
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_user_profile_self_update();

-- Création automatique d'un profil LISTENER à l'inscription Supabase Auth (trigger interne uniquement)
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.user_profiles (id, display_name, email, role, account_status)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''), split_part(NEW.email, '@', 1), 'Auditeur DROP'),
    COALESCE(NEW.email, ''),
    'LISTENER',
    'ACTIVE'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ----------------------------------------------------------------------------
-- 2. CATALOGUE & TABLES SOCIALES : PISTES, HLS/LUFS, CONTENT ID, FEED, STATUTS
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.tracks
  ADD COLUMN IF NOT EXISTS release_status TEXT NOT NULL DEFAULT 'PUBLISHED'
    CHECK (release_status IN ('PUBLISHED', 'SCHEDULED', 'PENDING', 'DRAFT')),
  ADD COLUMN IF NOT EXISTS scheduled_publish_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS hls_manifest_path TEXT,
  ADD COLUMN IF NOT EXISTS true_peak_dbtp NUMERIC(4,1),
  ADD COLUMN IF NOT EXISTS replay_gain_db NUMERIC(5,2),
  ADD COLUMN IF NOT EXISTS intro_silence_end_sec NUMERIC(6,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS outro_silence_start_sec NUMERIC(6,2),
  ADD COLUMN IF NOT EXISTS acoustic_fingerprint TEXT,
  ADD COLUMN IF NOT EXISTS organic_plays BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sponsored_plays BIGINT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_tracks_release_status ON public.tracks (release_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tracks_fingerprint ON public.tracks (acoustic_fingerprint) WHERE acoustic_fingerprint IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_user_playlists_user_id ON public.user_playlists (user_id);
CREATE INDEX IF NOT EXISTS idx_community_recs_user_id ON public.community_recommendations (user_id);

CREATE TABLE IF NOT EXISTS public.social_posts (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_avatar TEXT,
  post_type TEXT NOT NULL DEFAULT 'TRACK_SHARE',
  track_id TEXT,
  content TEXT NOT NULL DEFAULT '',
  media_url TEXT,
  likes_count BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_social_posts_author_id ON public.social_posts (author_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.user_statuses (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  media_url TEXT NOT NULL,
  caption TEXT,
  track_id TEXT,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '24 hours'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_user_statuses_active ON public.user_statuses (expires_at DESC, user_id);

-- ----------------------------------------------------------------------------
-- 3. ABONNEMENTS & PAIEMENTS MOBILE MONEY (SOURCE DE VÉRITÉ SERVEUR)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL CHECK (provider IN ('AIRTEL_MONEY', 'MOOV_MONEY', 'SINGPAY', 'CARD', 'SANDBOX')),
  provider_txn_ref TEXT UNIQUE,
  plan_id TEXT NOT NULL CHECK (plan_id IN ('PASS_24H', 'PASS_7J', 'PREMIUM_MENSUEL')),
  amount_xaf_centimes BIGINT NOT NULL CHECK (amount_xaf_centimes > 0),
  phone_masked TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'CONFIRMED', 'FAILED', 'REFUNDED', 'EXPIRED')),
  webhook_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payment_tx_user_id ON public.payment_transactions (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.user_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  plan_id TEXT NOT NULL CHECK (plan_id IN ('FREE', 'PASS_24H', 'PASS_7J', 'PREMIUM_MENSUEL')),
  funding_source TEXT NOT NULL CHECK (funding_source IN ('DIRECT_PAID', 'TOKEN_UNLOCKED', 'PROMO')),
  payment_tx_id UUID REFERENCES public.payment_transactions(id),
  token_ledger_tx_id UUID,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXPIRED', 'REVOKED')),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  offline_track_cap INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_anti_hybrid_subscription CHECK (
    (funding_source = 'DIRECT_PAID' AND payment_tx_id IS NOT NULL AND token_ledger_tx_id IS NULL)
    OR (funding_source = 'TOKEN_UNLOCKED' AND token_ledger_tx_id IS NOT NULL AND payment_tx_id IS NULL)
    OR (funding_source = 'PROMO')
  )
);

CREATE INDEX IF NOT EXISTS idx_user_subs_active ON public.user_subscriptions (user_id, expires_at DESC) WHERE status = 'ACTIVE';
CREATE INDEX IF NOT EXISTS idx_user_subs_payment_tx ON public.user_subscriptions (payment_tx_id) WHERE payment_tx_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 4. ÉCONOMIE DES JETONS ACID (DOUBLE-ENTRÉE IMMUABLE + VERROUS ANTI-DOUBLE-DÉPENSE)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.token_wallets (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  available_balance BIGINT NOT NULL DEFAULT 0 CHECK (available_balance >= 0),
  lifetime_earned BIGINT NOT NULL DEFAULT 0 CHECK (lifetime_earned >= 0),
  lifetime_spent BIGINT NOT NULL DEFAULT 0 CHECK (lifetime_spent >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sponsor_wallets (
  sponsor_id TEXT PRIMARY KEY,
  sponsor_name TEXT NOT NULL,
  legal_entity TEXT NOT NULL,
  is_verified BOOLEAN NOT NULL DEFAULT false,
  funded_balance BIGINT NOT NULL DEFAULT 0 CHECK (funded_balance >= 0),
  reserved_balance BIGINT NOT NULL DEFAULT 0 CHECK (reserved_balance >= 0),
  remaining_available BIGINT NOT NULL DEFAULT 0 CHECK (remaining_available >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sponsor_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sponsor_id TEXT NOT NULL REFERENCES public.sponsor_wallets(sponsor_id),
  title TEXT NOT NULL,
  target_track_id TEXT,
  target_artist_name TEXT,
  mission_type TEXT NOT NULL CHECK (mission_type IN ('LISTEN_1_TRACK', 'DISCOVER_ARTIST', 'IN_APP_OPINION')),
  total_budget_tokens BIGINT NOT NULL CHECK (total_budget_tokens > 0),
  distributed_tokens BIGINT NOT NULL DEFAULT 0 CHECK (distributed_tokens >= 0 AND distributed_tokens <= total_budget_tokens),
  reward_per_mission BIGINT NOT NULL CHECK (reward_per_mission > 0),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED')),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sponsor_campaigns_sponsor ON public.sponsor_campaigns (sponsor_id, status);

CREATE TABLE IF NOT EXISTS public.token_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT NOT NULL UNIQUE,
  source_bucket TEXT NOT NULL CHECK (source_bucket IN ('SYSTEM_PLATFORM', 'SPONSOR_FUNDING', 'CAMPAIGN_BUDGET', 'USER_WALLET')),
  destination_bucket TEXT NOT NULL CHECK (destination_bucket IN ('SPONSOR_FUNDING', 'CAMPAIGN_BUDGET', 'USER_WALLET', 'PLATFORM_REDEMPTION')),
  amount_tokens BIGINT NOT NULL CHECK (amount_tokens > 0),
  user_id UUID REFERENCES auth.users(id),
  sponsor_id TEXT REFERENCES public.sponsor_wallets(sponsor_id),
  campaign_id UUID REFERENCES public.sponsor_campaigns(id),
  reason TEXT NOT NULL CHECK (reason IN ('FUNDING', 'CAMPAIGN_RESERVE', 'MISSION_REWARD', 'DAILY_STREAK', 'PASS_REDEMPTION', 'REFUND')),
  reference_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_token_ledger_user ON public.token_ledger (user_id, created_at DESC) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_token_ledger_sponsor ON public.token_ledger (sponsor_id) WHERE sponsor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_token_ledger_campaign ON public.token_ledger (campaign_id) WHERE campaign_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_token_ledger_immutable ON public.token_ledger;
CREATE TRIGGER trg_token_ledger_immutable
  BEFORE UPDATE OR DELETE ON public.token_ledger
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_mutation();

CREATE TABLE IF NOT EXISTS public.mission_completions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  campaign_id UUID NOT NULL REFERENCES public.sponsor_campaigns(id) ON DELETE RESTRICT,
  ledger_tx_id UUID NOT NULL REFERENCES public.token_ledger(id),
  playback_session_id UUID,
  reward_tokens BIGINT NOT NULL CHECK (reward_tokens > 0),
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, campaign_id)
);
CREATE INDEX IF NOT EXISTS idx_mission_completions_campaign ON public.mission_completions (campaign_id);
CREATE INDEX IF NOT EXISTS idx_mission_completions_ledger ON public.mission_completions (ledger_tx_id);

CREATE TABLE IF NOT EXISTS public.daily_reward_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  claim_date_utc DATE NOT NULL,
  streak_day INTEGER NOT NULL CHECK (streak_day BETWEEN 1 AND 7),
  reward_tokens BIGINT NOT NULL CHECK (reward_tokens > 0),
  ledger_tx_id UUID NOT NULL REFERENCES public.token_ledger(id),
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, claim_date_utc)
);
CREATE INDEX IF NOT EXISTS idx_daily_claims_ledger ON public.daily_reward_claims (ledger_tx_id);

-- ----------------------------------------------------------------------------
-- 5. PROOF-OF-LISTEN, ÉVÉNEMENTS D'ÉCOUTE ECG & TICKETS QR HORS-LIGNE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.playback_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  track_id TEXT NOT NULL,
  stream_category TEXT NOT NULL DEFAULT 'ORGANIC_STREAM' CHECK (stream_category IN ('ORGANIC_STREAM', 'SPONSORED_STREAM')),
  campaign_id UUID REFERENCES public.sponsor_campaigns(id),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_heartbeat_at TIMESTAMPTZ,
  heartbeat_count INTEGER NOT NULL DEFAULT 0,
  validated_at TIMESTAMPTZ,
  ip_hash TEXT,
  user_agent_hash TEXT
);
CREATE INDEX IF NOT EXISTS idx_playback_sessions_user ON public.playback_sessions (user_id, issued_at DESC);
CREATE INDEX IF NOT EXISTS idx_playback_sessions_campaign ON public.playback_sessions (campaign_id) WHERE campaign_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.stream_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT NOT NULL UNIQUE,
  session_id UUID REFERENCES public.playback_sessions(id),
  user_id UUID REFERENCES auth.users(id),
  track_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('play', 'complete', 'loop', 'skip', 'like', 'unlike')),
  stream_category TEXT NOT NULL DEFAULT 'ORGANIC_STREAM' CHECK (stream_category IN ('ORGANIC_STREAM', 'SPONSORED_STREAM')),
  campaign_id UUID REFERENCES public.sponsor_campaigns(id),
  duration_played_sec INTEGER NOT NULL DEFAULT 0 CHECK (duration_played_sec BETWEEN 0 AND 7200),
  ecg_weight NUMERIC(4,2) NOT NULL DEFAULT 0,
  client_recorded_at TIMESTAMPTZ NOT NULL,
  server_received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stream_events_user_track_day
  ON public.stream_events (user_id, track_id, server_received_at DESC)
  WHERE action = 'play';
CREATE INDEX IF NOT EXISTS idx_stream_events_session ON public.stream_events (session_id) WHERE session_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_stream_events_campaign ON public.stream_events (campaign_id) WHERE campaign_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.download_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  track_id TEXT NOT NULL,
  quality TEXT NOT NULL DEFAULT 'STANDARD_128K' CHECK (quality IN ('DATA_SAVER_64K', 'STANDARD_128K', 'HIRES_256K')),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'CONFIRMED', 'EXPIRED', 'REVOKED')),
  expires_at TIMESTAMPTZ NOT NULL,
  confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_download_tickets_user ON public.download_tickets (user_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 6. CLÔTURES ROYALTIES BUGADA / DGI (ENTIERS XAF CENTIMES) & AUDIT SÉCURITÉ
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.royalty_periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'LOCKED', 'DISBURSED')),
  gross_ttc_centimes BIGINT NOT NULL DEFAULT 0,
  net_base_centimes BIGINT NOT NULL DEFAULT 0,
  rights_pool_centimes BIGINT NOT NULL DEFAULT 0,
  bugada_total_centimes BIGINT NOT NULL DEFAULT 0,
  withholding_dgi_centimes BIGINT NOT NULL DEFAULT 0,
  escrow_carry_over_centimes BIGINT NOT NULL DEFAULT 0,
  closed_by UUID REFERENCES auth.users(id),
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_royalty_periods_closed_by ON public.royalty_periods (closed_by) WHERE closed_by IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.royalty_payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id UUID NOT NULL REFERENCES public.royalty_periods(id) ON DELETE RESTRICT,
  holder_name TEXT NOT NULL,
  holder_role TEXT NOT NULL,
  tax_status TEXT NOT NULL,
  gross_centimes BIGINT NOT NULL CHECK (gross_centimes >= 0),
  withholding_centimes BIGINT NOT NULL CHECK (withholding_centimes >= 0),
  net_payable_centimes BIGINT NOT NULL CHECK (net_payable_centimes >= 0),
  payout_status TEXT NOT NULL CHECK (payout_status IN ('PAYABLE', 'CARRIED_OVER', 'DISBURSED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_royalty_payouts_period ON public.royalty_payouts (period_id);

CREATE TABLE IF NOT EXISTS public.security_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID,
  actor_role TEXT,
  action TEXT NOT NULL,
  target_resource TEXT,
  ip_address TEXT,
  outcome TEXT NOT NULL CHECK (outcome IN ('ALLOW', 'DENY', 'ERROR')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_security_audit_created ON public.security_audit_logs (created_at DESC);

DROP TRIGGER IF EXISTS trg_security_audit_immutable ON public.security_audit_logs;
CREATE TRIGGER trg_security_audit_immutable
  BEFORE UPDATE OR DELETE ON public.security_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_mutation();

-- ----------------------------------------------------------------------------
-- 7. FONCTION SQL ATOMIQUE ANTI-DOUBLE-DÉPENSE (EXCLUSIVEMENT service_role)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_redeem_pass_with_tokens(
  p_user_id UUID,
  p_plan_id TEXT,
  p_token_cost BIGINT,
  p_duration_days INTEGER,
  p_offline_cap INTEGER,
  p_idempotency_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_existing_tx UUID;
  v_balance BIGINT;
  v_tx_id UUID;
  v_sub_id UUID;
  v_expires_at TIMESTAMPTZ;
BEGIN
  IF p_token_cost <= 0 THEN
    RAISE EXCEPTION 'Coût en jetons invalide';
  END IF;

  SELECT id INTO v_existing_tx FROM public.token_ledger WHERE idempotency_key = p_idempotency_key;
  IF v_existing_tx IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'duplicate', 'ledger_tx_id', v_existing_tx);
  END IF;

  INSERT INTO public.token_wallets (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;
  SELECT available_balance INTO v_balance
    FROM public.token_wallets
    WHERE user_id = p_user_id
    FOR UPDATE;

  IF v_balance < p_token_cost THEN
    RAISE EXCEPTION 'Solde insuffisant (% disponibles, % requis)', v_balance, p_token_cost;
  END IF;

  UPDATE public.token_wallets
    SET available_balance = available_balance - p_token_cost,
        lifetime_spent = lifetime_spent + p_token_cost,
        updated_at = now()
    WHERE user_id = p_user_id;

  INSERT INTO public.token_ledger (
    idempotency_key, source_bucket, destination_bucket, amount_tokens, user_id, reason, reference_note
  ) VALUES (
    p_idempotency_key, 'USER_WALLET', 'PLATFORM_REDEMPTION', p_token_cost, p_user_id, 'PASS_REDEMPTION',
    'Activation 100% Jetons : ' || p_plan_id
  ) RETURNING id INTO v_tx_id;

  v_expires_at := now() + make_interval(days => p_duration_days);

  INSERT INTO public.user_subscriptions (
    user_id, plan_id, funding_source, token_ledger_tx_id, status, starts_at, expires_at, offline_track_cap
  ) VALUES (
    p_user_id, p_plan_id, 'TOKEN_UNLOCKED', v_tx_id, 'ACTIVE', now(), v_expires_at, p_offline_cap
  ) RETURNING id INTO v_sub_id;

  RETURN jsonb_build_object(
    'status', 'ok',
    'ledger_tx_id', v_tx_id,
    'subscription_id', v_sub_id,
    'expires_at', v_expires_at,
    'remaining_balance', v_balance - p_token_cost
  );
END;
$$;

-- Interdiction stricte d'appel RPC direct par anon/authenticated (service_role uniquement)
REVOKE ALL ON FUNCTION public.rpc_redeem_pass_with_tokens(UUID, TEXT, BIGINT, INTEGER, INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_redeem_pass_with_tokens(UUID, TEXT, BIGINT, INTEGER, INTEGER, TEXT) TO service_role;

-- ----------------------------------------------------------------------------
-- 8. DURCISSEMENT STORAGE : ZÉRO SVG XSS & ÉCRITURE STRICTEMENT ADMIN
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'audio_files',
    'audio_files',
    true,
    83886080,
    ARRAY['audio/ogg', 'audio/opus', 'audio/webm', 'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/wav', 'audio/flac', 'application/vnd.apple.mpegurl']
  ),
  (
    'cover_files',
    'cover_files',
    true,
    5242880,
    ARRAY['image/webp', 'image/jpeg', 'image/png']
  ),
  (
    'status_videos',
    'status_videos',
    false,
    26214400,
    ARRAY['video/mp4', 'video/webm']
  )
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Suppression de TOUTES les anciennes politiques Storage ouvertes en écriture/suppression
DROP POLICY IF EXISTS "Lecture publique audio et pochettes" ON storage.objects;
DROP POLICY IF EXISTS "Upload public audio et pochettes" ON storage.objects;
DROP POLICY IF EXISTS "Modification publique audio et pochettes" ON storage.objects;
DROP POLICY IF EXISTS "Suppression publique audio et pochettes" ON storage.objects;
DROP POLICY IF EXISTS "cover_files_public_read" ON storage.objects;
DROP POLICY IF EXISTS "media_public_read" ON storage.objects;
DROP POLICY IF EXISTS "storage_admin_write" ON storage.objects;
DROP POLICY IF EXISTS "storage_admin_update" ON storage.objects;
DROP POLICY IF EXISTS "storage_admin_delete" ON storage.objects;

CREATE POLICY "media_public_read"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id IN ('cover_files', 'audio_files'));

CREATE POLICY "storage_admin_write"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id IN ('audio_files', 'cover_files') AND (SELECT public.is_drop_admin()));

CREATE POLICY "storage_admin_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id IN ('audio_files', 'cover_files') AND (SELECT public.is_drop_admin()))
  WITH CHECK (bucket_id IN ('audio_files', 'cover_files') AND (SELECT public.is_drop_admin()));

CREATE POLICY "storage_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id IN ('audio_files', 'cover_files') AND (SELECT public.is_drop_admin()));

-- ----------------------------------------------------------------------------
-- 9. POLITIQUES RLS ZERO-TRUST SUR TOUTES LES TABLES (OPTIMISÉES INITPLAN)
-- ----------------------------------------------------------------------------
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.studio_entities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_playlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_library_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_banner_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_statuses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.token_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sponsor_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sponsor_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.token_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mission_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_reward_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.playback_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stream_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.download_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.royalty_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.royalty_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_audit_logs ENABLE ROW LEVEL SECURITY;

-- Suppression systématique des anciennes politiques dangereuses USING (true)
DROP POLICY IF EXISTS "Acces complet aux pistes" ON public.tracks;
DROP POLICY IF EXISTS "Acces complet au repertoire metiers" ON public.studio_entities;
DROP POLICY IF EXISTS "Acces complet aux playlists" ON public.user_playlists;
DROP POLICY IF EXISTS "Acces complet aux favoris et ecoutes" ON public.user_library_state;
DROP POLICY IF EXISTS "Acces complet aux bannieres pub" ON public.ad_banners;
DROP POLICY IF EXISTS "Acces complet aux reglages bannieres" ON public.ad_banner_settings;
DROP POLICY IF EXISTS "Acces complet aux recommandations" ON public.community_recommendations;

-- user_profiles
DROP POLICY IF EXISTS "profiles_owner_or_admin_select" ON public.user_profiles;
DROP POLICY IF EXISTS "profiles_owner_update" ON public.user_profiles;
CREATE POLICY "profiles_owner_or_admin_select" ON public.user_profiles
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR (SELECT public.is_drop_admin()));
CREATE POLICY "profiles_owner_update" ON public.user_profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()) OR (SELECT public.is_drop_admin()))
  WITH CHECK (id = (SELECT auth.uid()) OR (SELECT public.is_drop_admin()));

-- tracks : lecture publique des pistes PUBLISHED ; écriture réservée admin
DROP POLICY IF EXISTS "tracks_public_published_read" ON public.tracks;
DROP POLICY IF EXISTS "tracks_admin_all" ON public.tracks;
DROP POLICY IF EXISTS "tracks_admin_insert" ON public.tracks;
DROP POLICY IF EXISTS "tracks_admin_update" ON public.tracks;
DROP POLICY IF EXISTS "tracks_admin_delete" ON public.tracks;
CREATE POLICY "tracks_public_published_read" ON public.tracks
  FOR SELECT TO anon, authenticated
  USING (release_status = 'PUBLISHED' OR (SELECT public.is_drop_admin()));
CREATE POLICY "tracks_admin_insert" ON public.tracks
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_drop_admin()));
CREATE POLICY "tracks_admin_update" ON public.tracks
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_drop_admin()))
  WITH CHECK ((SELECT public.is_drop_admin()));
CREATE POLICY "tracks_admin_delete" ON public.tracks
  FOR DELETE TO authenticated
  USING ((SELECT public.is_drop_admin()));

-- studio_entities, ad_banners, ad_banner_settings : lecture publique, écriture admin
DROP POLICY IF EXISTS "entities_public_read" ON public.studio_entities;
DROP POLICY IF EXISTS "entities_admin_write" ON public.studio_entities;
DROP POLICY IF EXISTS "entities_admin_insert" ON public.studio_entities;
DROP POLICY IF EXISTS "entities_admin_update" ON public.studio_entities;
DROP POLICY IF EXISTS "entities_admin_delete" ON public.studio_entities;
CREATE POLICY "entities_public_read" ON public.studio_entities
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "entities_admin_insert" ON public.studio_entities
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_drop_admin()));
CREATE POLICY "entities_admin_update" ON public.studio_entities
  FOR UPDATE TO authenticated USING ((SELECT public.is_drop_admin())) WITH CHECK ((SELECT public.is_drop_admin()));
CREATE POLICY "entities_admin_delete" ON public.studio_entities
  FOR DELETE TO authenticated USING ((SELECT public.is_drop_admin()));

DROP POLICY IF EXISTS "banners_public_read" ON public.ad_banners;
DROP POLICY IF EXISTS "banners_admin_write" ON public.ad_banners;
DROP POLICY IF EXISTS "banners_admin_insert" ON public.ad_banners;
DROP POLICY IF EXISTS "banners_admin_update" ON public.ad_banners;
DROP POLICY IF EXISTS "banners_admin_delete" ON public.ad_banners;
CREATE POLICY "banners_public_read" ON public.ad_banners
  FOR SELECT TO anon, authenticated USING (active = true OR (SELECT public.is_drop_admin()));
CREATE POLICY "banners_admin_insert" ON public.ad_banners
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_drop_admin()));
CREATE POLICY "banners_admin_update" ON public.ad_banners
  FOR UPDATE TO authenticated USING ((SELECT public.is_drop_admin())) WITH CHECK ((SELECT public.is_drop_admin()));
CREATE POLICY "banners_admin_delete" ON public.ad_banners
  FOR DELETE TO authenticated USING ((SELECT public.is_drop_admin()));

DROP POLICY IF EXISTS "banner_settings_public_read" ON public.ad_banner_settings;
DROP POLICY IF EXISTS "banner_settings_admin_write" ON public.ad_banner_settings;
DROP POLICY IF EXISTS "banner_settings_admin_insert" ON public.ad_banner_settings;
DROP POLICY IF EXISTS "banner_settings_admin_update" ON public.ad_banner_settings;
DROP POLICY IF EXISTS "banner_settings_admin_delete" ON public.ad_banner_settings;
CREATE POLICY "banner_settings_public_read" ON public.ad_banner_settings
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "banner_settings_admin_insert" ON public.ad_banner_settings
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_drop_admin()));
CREATE POLICY "banner_settings_admin_update" ON public.ad_banner_settings
  FOR UPDATE TO authenticated USING ((SELECT public.is_drop_admin())) WITH CHECK ((SELECT public.is_drop_admin()));
CREATE POLICY "banner_settings_admin_delete" ON public.ad_banner_settings
  FOR DELETE TO authenticated USING ((SELECT public.is_drop_admin()));

-- community_recommendations : lecture publique, insertion/suppression auteur authentifié ou admin
DROP POLICY IF EXISTS "community_recs_public_read" ON public.community_recommendations;
DROP POLICY IF EXISTS "community_recs_owner_insert" ON public.community_recommendations;
DROP POLICY IF EXISTS "community_recs_owner_delete" ON public.community_recommendations;
CREATE POLICY "community_recs_public_read" ON public.community_recommendations
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "community_recs_owner_insert" ON public.community_recommendations
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid())::text);
CREATE POLICY "community_recs_owner_delete" ON public.community_recommendations
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid())::text OR (SELECT public.is_drop_admin()));

-- user_playlists & user_library_state : strictement propriétaire auth.uid()
DROP POLICY IF EXISTS "playlists_owner_all" ON public.user_playlists;
CREATE POLICY "playlists_owner_all" ON public.user_playlists
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())::text OR (SELECT public.is_drop_admin()))
  WITH CHECK (user_id = (SELECT auth.uid())::text OR (SELECT public.is_drop_admin()));

DROP POLICY IF EXISTS "library_owner_all" ON public.user_library_state;
CREATE POLICY "library_owner_all" ON public.user_library_state
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())::text OR (SELECT public.is_drop_admin()))
  WITH CHECK (user_id = (SELECT auth.uid())::text OR (SELECT public.is_drop_admin()));

-- social_posts & user_statuses
DROP POLICY IF EXISTS "social_posts_public_read" ON public.social_posts;
DROP POLICY IF EXISTS "social_posts_author_insert" ON public.social_posts;
DROP POLICY IF EXISTS "social_posts_author_delete" ON public.social_posts;
CREATE POLICY "social_posts_public_read" ON public.social_posts
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "social_posts_author_insert" ON public.social_posts
  FOR INSERT TO authenticated WITH CHECK (author_id = (SELECT auth.uid())::text);
CREATE POLICY "social_posts_author_delete" ON public.social_posts
  FOR DELETE TO authenticated USING (author_id = (SELECT auth.uid())::text OR (SELECT public.is_drop_admin()));

DROP POLICY IF EXISTS "user_statuses_active_read" ON public.user_statuses;
DROP POLICY IF EXISTS "user_statuses_owner_insert" ON public.user_statuses;
DROP POLICY IF EXISTS "user_statuses_owner_delete" ON public.user_statuses;
CREATE POLICY "user_statuses_active_read" ON public.user_statuses
  FOR SELECT TO anon, authenticated
  USING (expires_at > now() OR user_id = (SELECT auth.uid())::text OR (SELECT public.is_drop_admin()));
CREATE POLICY "user_statuses_owner_insert" ON public.user_statuses
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid())::text);
CREATE POLICY "user_statuses_owner_delete" ON public.user_statuses
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid())::text OR (SELECT public.is_drop_admin()));

-- Tables financières, jetons, abonnements & anti-fraude : lecture propriétaire/admin uniquement, écriture EXCLUSIVE via service_role backend
DROP POLICY IF EXISTS "subs_owner_read" ON public.user_subscriptions;
DROP POLICY IF EXISTS "payments_owner_read" ON public.payment_transactions;
DROP POLICY IF EXISTS "wallets_owner_read" ON public.token_wallets;
DROP POLICY IF EXISTS "ledger_owner_read" ON public.token_ledger;
DROP POLICY IF EXISTS "campaigns_active_read" ON public.sponsor_campaigns;
DROP POLICY IF EXISTS "missions_owner_read" ON public.mission_completions;
DROP POLICY IF EXISTS "daily_claims_owner_read" ON public.daily_reward_claims;
DROP POLICY IF EXISTS "downloads_owner_read" ON public.download_tickets;
DROP POLICY IF EXISTS "playback_sessions_owner_read" ON public.playback_sessions;
DROP POLICY IF EXISTS "stream_events_owner_read" ON public.stream_events;

CREATE POLICY "subs_owner_read" ON public.user_subscriptions
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_drop_admin()));
CREATE POLICY "payments_owner_read" ON public.payment_transactions
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_drop_admin()));
CREATE POLICY "wallets_owner_read" ON public.token_wallets
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_drop_admin()));
CREATE POLICY "ledger_owner_read" ON public.token_ledger
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_drop_admin()));
CREATE POLICY "campaigns_active_read" ON public.sponsor_campaigns
  FOR SELECT TO anon, authenticated USING (status = 'ACTIVE' OR (SELECT public.is_drop_admin()));
CREATE POLICY "missions_owner_read" ON public.mission_completions
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_drop_admin()));
CREATE POLICY "daily_claims_owner_read" ON public.daily_reward_claims
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_drop_admin()));
CREATE POLICY "downloads_owner_read" ON public.download_tickets
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_drop_admin()));
CREATE POLICY "playback_sessions_owner_read" ON public.playback_sessions
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_drop_admin()));
CREATE POLICY "stream_events_owner_read" ON public.stream_events
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_drop_admin()));

-- Tables strictement Admin
DROP POLICY IF EXISTS "sponsor_wallets_admin_read" ON public.sponsor_wallets;
DROP POLICY IF EXISTS "royalty_periods_admin_read" ON public.royalty_periods;
DROP POLICY IF EXISTS "royalty_payouts_admin_read" ON public.royalty_payouts;
DROP POLICY IF EXISTS "audit_logs_admin_read" ON public.security_audit_logs;

CREATE POLICY "sponsor_wallets_admin_read" ON public.sponsor_wallets
  FOR SELECT TO authenticated USING ((SELECT public.is_drop_admin()));
CREATE POLICY "royalty_periods_admin_read" ON public.royalty_periods
  FOR SELECT TO authenticated USING ((SELECT public.is_drop_admin()));
CREATE POLICY "royalty_payouts_admin_read" ON public.royalty_payouts
  FOR SELECT TO authenticated USING ((SELECT public.is_drop_admin()));
CREATE POLICY "audit_logs_admin_read" ON public.security_audit_logs
  FOR SELECT TO authenticated USING ((SELECT public.is_drop_admin()));
