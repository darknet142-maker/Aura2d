-- ============================================================================
-- DROP (+241) — MIGRATION 0004 : VERROU PSEUDO 6 MOIS & CYCLE DE VIE COMPTE
-- ============================================================================
-- Ajoute :
-- 1) username_updated_at : règle stricte de 180 jours (6 mois) entre deux changements de @username
-- 2) account_status = 'DEACTIVATED' + deactivated_at : désactivation temporaire réversible par l'utilisateur
-- 3) Garde SQL Zero-Trust renforcée dans guard_user_profile_self_update()

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS username_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ;

UPDATE public.user_profiles
SET username_updated_at = COALESCE(updated_at, created_at, now())
WHERE username IS NOT NULL AND username_updated_at IS NULL;

ALTER TABLE public.user_profiles
  DROP CONSTRAINT IF EXISTS user_profiles_account_status_check;

ALTER TABLE public.user_profiles
  ADD CONSTRAINT user_profiles_account_status_check
  CHECK (account_status IN ('ACTIVE', 'DEACTIVATED', 'RESTRICTED', 'SUSPENDED'));

CREATE OR REPLACE FUNCTION public.guard_user_profile_self_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_drop_admin() AND current_setting('role', true) <> 'service_role' THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Escalade de privilèges refusée : modification de role interdite';
    END IF;
    IF OLD.account_status IN ('SUSPENDED', 'RESTRICTED') AND NEW.account_status IS DISTINCT FROM OLD.account_status THEN
      RAISE EXCEPTION 'Action refusée : seul un administrateur peut lever cette restriction';
    END IF;
  END IF;

  IF OLD.username IS NOT NULL AND NEW.username IS DISTINCT FROM OLD.username THEN
    IF NOT public.is_drop_admin() THEN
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
