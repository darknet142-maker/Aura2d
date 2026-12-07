-- ============================================================================
-- DROP (+241) — MIGRATION 0005 : SUPER ADMIN GOD, HONEYPOTS & COFFRE 4-CLÉS 32C
-- ============================================================================

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS is_super_admin_god BOOLEAN NOT NULL DEFAULT false;

-- Protection SQL inviolable autour du Super Admin God (appliquée à toute session client authenticated/anon)
CREATE OR REPLACE FUNCTION public.guard_user_profile_self_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  caller_role TEXT := COALESCE(NULLIF(current_setting('role', true), ''), current_user);
  is_client_role BOOLEAN := caller_role IN ('authenticated', 'anon');
BEGIN
  IF is_client_role THEN
    IF OLD.is_super_admin_god = true THEN
      IF NEW.is_super_admin_god IS DISTINCT FROM OLD.is_super_admin_god
         OR NEW.role IS DISTINCT FROM OLD.role
         OR NEW.account_status IS DISTINCT FROM OLD.account_status
         OR lower(COALESCE(NEW.email, '')) IS DISTINCT FROM lower(COALESCE(OLD.email, '')) THEN
        RAISE EXCEPTION 'Violation critique : le compte Super Admin God est protégé contre toute altération';
      END IF;
    END IF;

    IF NEW.is_super_admin_god = true AND OLD.is_super_admin_god IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'Escalade critique refusée : is_super_admin_god réservé au noyau serveur';
    END IF;

    IF NOT public.is_drop_admin() THEN
      IF NEW.role IS DISTINCT FROM OLD.role THEN
        RAISE EXCEPTION 'Escalade de privilèges refusée : modification de role interdite';
      END IF;
      IF OLD.account_status IN ('SUSPENDED', 'RESTRICTED') AND NEW.account_status IS DISTINCT FROM OLD.account_status THEN
        RAISE EXCEPTION 'Action refusée : seul un administrateur peut lever cette restriction';
      END IF;
    END IF;
  END IF;

  IF OLD.username IS NOT NULL AND NEW.username IS DISTINCT FROM OLD.username THEN
    IF is_client_role AND NOT public.is_drop_admin() THEN
      IF OLD.username_updated_at IS NOT NULL AND now() < (OLD.username_updated_at + interval '180 days') THEN
        RAISE EXCEPTION 'Cooldown 6 mois actif : le nom d''utilisateur ne peut être modifié que tous les 180 jours';
      END IF;
    END IF;
    NEW.username_updated_at := now();
  ELSIF OLD.username IS NULL AND NEW.username IS NOT NULL THEN
    NEW.username_updated_at := COALESCE(NEW.username_updated_at, now());
  END IF;

  RETURN NEW;
END;
$$;

-- Promotion exclusive du compte fondateur enjoymegabon@gmail.com (@harianamaica)
UPDATE public.user_profiles
SET role = 'ADMIN',
    is_super_admin_god = true,
    account_status = 'ACTIVE',
    updated_at = now()
WHERE lower(email) = 'enjoymegabon@gmail.com';

-- Table 1 : État cryptographique du coffre Super Admin God
CREATE TABLE IF NOT EXISTS public.super_admin_vault_state (
  id TEXT PRIMARY KEY DEFAULT 'primary',
  god_user_id UUID REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  god_email TEXT NOT NULL,
  key_hash TEXT,
  key_version INTEGER NOT NULL DEFAULT 0,
  shard_order INTEGER[] NOT NULL DEFAULT ARRAY[1,2,3,4],
  totp_secret TEXT,
  totp_enabled BOOLEAN NOT NULL DEFAULT false,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  lockout_stage INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  last_rotated_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table 2 : 4 sous-comptes gardiens
CREATE TABLE IF NOT EXISTS public.super_admin_key_shards (
  slot_index SMALLINT PRIMARY KEY CHECK (slot_index BETWEEN 1 AND 4),
  guardian_user_id UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  guardian_email TEXT NOT NULL,
  guardian_label TEXT,
  order_position SMALLINT NOT NULL CHECK (order_position BETWEEN 1 AND 4),
  shard_value TEXT NOT NULL,
  key_version INTEGER NOT NULL DEFAULT 1,
  delivered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_super_admin_shards_guardian_email
  ON public.super_admin_key_shards (lower(guardian_email));

CREATE INDEX IF NOT EXISTS idx_super_admin_shards_guardian_user_id
  ON public.super_admin_key_shards (guardian_user_id);

-- Table 3 : Incidents de sécurité, pièges Honeypot & bans automatiques
CREATE TABLE IF NOT EXISTS public.super_admin_security_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attacker_user_id UUID,
  attacker_email TEXT,
  attacker_ip TEXT,
  user_agent TEXT,
  trap_code TEXT NOT NULL,
  route_path TEXT NOT NULL,
  auto_banned BOOLEAN NOT NULL DEFAULT true,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_super_admin_incidents_created_at
  ON public.super_admin_security_incidents (created_at DESC);

ALTER TABLE public.super_admin_vault_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.super_admin_key_shards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.super_admin_security_incidents ENABLE ROW LEVEL SECURITY;

INSERT INTO public.super_admin_vault_state (id, god_user_id, god_email)
SELECT 'primary', id, email
FROM public.user_profiles
WHERE lower(email) = 'enjoymegabon@gmail.com'
ON CONFLICT (id) DO UPDATE
SET god_user_id = EXCLUDED.god_user_id,
    god_email = EXCLUDED.god_email,
    updated_at = now();
