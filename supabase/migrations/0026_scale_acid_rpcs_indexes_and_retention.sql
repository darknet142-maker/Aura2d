-- Migration 0026 : Durcissement Scalabilité & Sécurité Distribuée (1 000 -> 1 000 000 utilisateurs)
-- 1. Tables distribuées anti-fraude / sécurité inter-lambdas (révocations JWT + bans IP)
-- 2. RPC SQL ACID atomique `drop_atomic_token_mutate` (verrou ligne FOR UPDATE + idempotence UNIQUE)
-- 3. Index composites B-Tree pour pagination par curseur (React., paiements, sessions, activité)
-- 4. Fonction de rétention automatique RGPD / APDPVP (`drop_purge_expired_telemetry`)
-- Idempotent, PostgreSQL 17 & Supabase RLS strict.

-- ============================================================================
-- 1. TABLES DE SÉCURITÉ DISTRIBUÉE (PARTAGÉES ENTRE TOUTES LES LAMBDAS VERCEL)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.security_token_revocations (
  user_id TEXT PRIMARY KEY,
  revoked_before_sec BIGINT NOT NULL DEFAULT 0,
  deactivated_at TIMESTAMPTZ,
  reason TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.security_token_revocations ENABLE ROW LEVEL SECURITY;
-- Aucune politique publique : exclusivement accessible via Service Role côté serveur.

CREATE TABLE IF NOT EXISTS public.security_ip_bans (
  ip_hash TEXT PRIMARY KEY,
  banned_until TIMESTAMPTZ NOT NULL,
  reason TEXT NOT NULL DEFAULT 'ABUSE',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_security_ip_bans_until
  ON public.security_ip_bans (banned_until DESC);

ALTER TABLE public.security_ip_bans ENABLE ROW LEVEL SECURITY;
-- Exclusivement accessible via Service Role côté serveur.

-- ============================================================================
-- 2. RPC SQL ATOMIQUE ANTI-DOUBLE-DÉPENSE SUR LES JETONS (ACID + FOR UPDATE)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.token_atomic_idempotency (
  idempotency_key TEXT PRIMARY KEY,
  user_id UUID NOT NULL,
  delta_tokens INTEGER NOT NULL,
  reason TEXT NOT NULL,
  new_balance INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_token_atomic_idem_user
  ON public.token_atomic_idempotency (user_id, created_at DESC);

ALTER TABLE public.token_atomic_idempotency ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.drop_atomic_token_mutate(
  p_user_id UUID,
  p_delta_tokens INTEGER,
  p_idempotency_key TEXT,
  p_reason TEXT,
  p_source_bucket TEXT DEFAULT 'SYSTEM_PLATFORM',
  p_destination_bucket TEXT DEFAULT 'USER_WALLET',
  p_reference_note TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing RECORD;
  v_current_balance INTEGER;
  v_new_balance INTEGER;
BEGIN
  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) < 4 THEN
    RETURN jsonb_build_object('ok', false, 'duplicate', false, 'new_balance', 0, 'error_code', 'INVALID_IDEMPOTENCY_KEY');
  END IF;

  -- Vérifie d'abord l'idempotence (évite double crédit / double débit inter-lambdas)
  SELECT * INTO v_existing
  FROM public.token_atomic_idempotency
  WHERE idempotency_key = p_idempotency_key;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'new_balance', v_existing.new_balance
    );
  END IF;

  -- Crée le portefeuille s'il n'existe pas encore (upsert concurrent-safe)
  INSERT INTO public.user_token_wallets (user_id, available_balance_tokens, lifetime_earned_tokens, lifetime_spent_tokens, updated_at)
  VALUES (p_user_id, 0, 0, 0, NOW())
  ON CONFLICT (user_id) DO NOTHING;

  -- Verrou exclusif ligne par ligne (empêche 50 requêtes parallèles de lire le même solde)
  SELECT available_balance_tokens INTO v_current_balance
  FROM public.user_token_wallets
  WHERE user_id = p_user_id
  FOR UPDATE;

  v_current_balance := COALESCE(v_current_balance, 0);
  v_new_balance := v_current_balance + p_delta_tokens;

  IF v_new_balance < 0 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'duplicate', false,
      'new_balance', v_current_balance,
      'error_code', 'INSUFFICIENT_BALANCE'
    );
  END IF;

  UPDATE public.user_token_wallets
  SET
    available_balance_tokens = v_new_balance,
    lifetime_earned_tokens = lifetime_earned_tokens + GREATEST(p_delta_tokens, 0),
    lifetime_spent_tokens = lifetime_spent_tokens + GREATEST(-p_delta_tokens, 0),
    updated_at = NOW()
  WHERE user_id = p_user_id;

  INSERT INTO public.token_atomic_idempotency (idempotency_key, user_id, delta_tokens, reason, new_balance)
  VALUES (p_idempotency_key, p_user_id, p_delta_tokens, COALESCE(p_reason, 'MUTATION'), v_new_balance)
  ON CONFLICT (idempotency_key) DO NOTHING;

  RETURN jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'new_balance', v_new_balance
  );
END;
$$;

REVOKE ALL ON FUNCTION public.drop_atomic_token_mutate(UUID, INTEGER, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.drop_atomic_token_mutate(UUID, INTEGER, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;

-- ============================================================================
-- 3. INDEX COMPOSITES HAUTE PERFORMANCE (PAGINATION CURSEUR & REQUÊTES CHAUDES)
-- ============================================================================

DO $$
BEGIN
  IF to_regclass('public.social_posts') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_social_posts_cursor
      ON public.social_posts (last_boosted_at DESC, id DESC);
  END IF;

  IF to_regclass('public.social_feed_posts') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_social_feed_posts_cursor
      ON public.social_feed_posts (created_at DESC, id DESC);
  END IF;

  IF to_regclass('public.payment_transactions') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_payment_transactions_provider_ref
      ON public.payment_transactions (provider_txn_ref);
    CREATE INDEX IF NOT EXISTS idx_payment_transactions_user_created
      ON public.payment_transactions (user_id, created_at DESC);
  END IF;

  IF to_regclass('public.user_session_logs') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_user_session_logs_user_connected
      ON public.user_session_logs (user_id, connected_at DESC);
  END IF;

  IF to_regclass('public.user_activity_events') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_user_activity_events_user_type_created
      ON public.user_activity_events (user_id, event_type, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_user_activity_events_user_target_created
      ON public.user_activity_events (user_id, target_id, created_at DESC);
  END IF;
END
$$;

-- ============================================================================
-- 4. NETTOYAGE TECHNIQUE SÛR (CONSERVATION PERMANENTE DE L'HISTORIQUE UTILISATEUR)
-- Les tables public.user_activity_events et public.user_session_logs ne sont
-- JAMAIS purgées afin de garantir une traçabilité intégrale et permanente côté Admin.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.drop_purge_expired_telemetry(p_retention_days INTEGER DEFAULT 180)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cutoff TIMESTAMPTZ;
  v_deleted_bans INTEGER := 0;
  v_deleted_idempotency INTEGER := 0;
BEGIN
  v_cutoff := NOW() - make_interval(days => GREATEST(30, LEAST(730, COALESCE(p_retention_days, 180))));

  -- Seuls les bans IP déjà expirés et les clés techniques d'idempotence anciennes sont nettoyés.
  IF to_regclass('public.security_ip_bans') IS NOT NULL THEN
    DELETE FROM public.security_ip_bans WHERE banned_until < NOW();
    GET DIAGNOSTICS v_deleted_bans = ROW_COUNT;
  END IF;

  IF to_regclass('public.token_atomic_idempotency') IS NOT NULL THEN
    DELETE FROM public.token_atomic_idempotency WHERE created_at < v_cutoff;
    GET DIAGNOSTICS v_deleted_idempotency = ROW_COUNT;
  END IF;

  RETURN jsonb_build_object(
    'cutoffIso', v_cutoff,
    'preservedUserHistory', TRUE,
    'deletedExpiredIpBans', v_deleted_bans,
    'deletedExpiredIdempotency', v_deleted_idempotency
  );
END;
$$;

REVOKE ALL ON FUNCTION public.drop_purge_expired_telemetry(INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.drop_purge_expired_telemetry(INTEGER) TO service_role;
