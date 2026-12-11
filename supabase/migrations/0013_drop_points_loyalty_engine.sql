-- ============================================================================
-- DROP — Migration 0013 : Moteur officiel de Points d'Utilisation & Avantages
-- Séparation comptable stricte : Points de Fidélité DROP != Jetons Sponsors B2B
-- ============================================================================

-- 1. SOLDE & PROFIL DE FIDÉLITÉ PAR UTILISATEUR
CREATE TABLE IF NOT EXISTS public.user_points_accounts (
  user_id text PRIMARY KEY,
  available_points integer NOT NULL DEFAULT 0 CHECK (available_points >= 0),
  lifetime_earned_points integer NOT NULL DEFAULT 0 CHECK (lifetime_earned_points >= 0),
  lifetime_spent_points integer NOT NULL DEFAULT 0 CHECK (lifetime_spent_points >= 0),
  current_streak_days integer NOT NULL DEFAULT 0 CHECK (current_streak_days >= 0),
  best_streak_days integer NOT NULL DEFAULT 0 CHECK (best_streak_days >= 0),
  last_active_day_utc text,
  bonus_playlist_slots integer NOT NULL DEFAULT 0 CHECK (bonus_playlist_slots >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_points_accounts_lifetime_desc
  ON public.user_points_accounts (lifetime_earned_points DESC);

ALTER TABLE public.user_points_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_user_points_accounts" ON public.user_points_accounts;
CREATE POLICY "service_role_full_user_points_accounts"
  ON public.user_points_accounts
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 2. GRAND LIVRE IMMUABLE DES POINTS GAGNÉS ET AVANTAGES ÉCHANGÉS
CREATE TABLE IF NOT EXISTS public.user_points_ledger (
  id text PRIMARY KEY,
  user_id text NOT NULL,
  entry_kind text NOT NULL CHECK (entry_kind IN ('EARN', 'REDEEM', 'BONUS')),
  action_code text NOT NULL,
  target_id text,
  day_utc text NOT NULL,
  base_points integer NOT NULL,
  multiplier numeric(4,2) NOT NULL DEFAULT 1.00,
  final_points integer NOT NULL,
  balance_after integer NOT NULL CHECK (balance_after >= 0),
  label text NOT NULL,
  reward_voucher_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_points_ledger_user_created
  ON public.user_points_ledger (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_points_ledger_user_day
  ON public.user_points_ledger (user_id, day_utc, action_code);

ALTER TABLE public.user_points_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_user_points_ledger" ON public.user_points_ledger;
CREATE POLICY "service_role_full_user_points_ledger"
  ON public.user_points_ledger
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
