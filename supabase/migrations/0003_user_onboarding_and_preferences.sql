-- ============================================================================
-- DROP (+241) — MIGRATION 0003 : ONBOARDING GOOGLE, PSEUDO UNIQUE & PRÉFÉRENCES
-- ============================================================================
-- Étend public.user_profiles pour la finalisation du compte après Google OAuth :
-- pseudo @handle unique, avatar Google synchronisé, genres, artistes favoris,
-- énergie acoustique, qualité audio et mode de découverte.

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS username TEXT,
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS preferred_genres TEXT[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS favorite_artists TEXT[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS acoustic_energy TEXT NOT NULL DEFAULT 'BALANCED',
  ADD COLUMN IF NOT EXISTS preferred_audio_quality TEXT NOT NULL DEFAULT 'STANDARD_128K',
  ADD COLUMN IF NOT EXISTS discovery_mode TEXT NOT NULL DEFAULT 'BALANCED';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_user_profiles_username_format'
  ) THEN
    ALTER TABLE public.user_profiles
      ADD CONSTRAINT chk_user_profiles_username_format
      CHECK (username IS NULL OR username ~ '^[a-z0-9_.]{3,24}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_user_profiles_acoustic_energy'
  ) THEN
    ALTER TABLE public.user_profiles
      ADD CONSTRAINT chk_user_profiles_acoustic_energy
      CHECK (acoustic_energy IN ('CALM', 'BALANCED', 'EXPLOSIVE'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_user_profiles_audio_quality'
  ) THEN
    ALTER TABLE public.user_profiles
      ADD CONSTRAINT chk_user_profiles_audio_quality
      CHECK (preferred_audio_quality IN ('DATA_SAVER_64K', 'STANDARD_128K', 'HIRES_256K'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_user_profiles_discovery_mode'
  ) THEN
    ALTER TABLE public.user_profiles
      ADD CONSTRAINT chk_user_profiles_discovery_mode
      CHECK (discovery_mode IN ('LOCAL_SCENE', 'BALANCED', 'BLIND_DISCOVERY'));
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_profiles_username_lower
  ON public.user_profiles (lower(username))
  WHERE username IS NOT NULL;

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_name TEXT;
  v_avatar TEXT;
BEGIN
  v_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''),
    split_part(COALESCE(NEW.email, ''), '@', 1),
    'Auditeur DROP'
  );
  IF char_length(v_name) < 2 THEN
    v_name := 'Auditeur DROP';
  END IF;
  v_name := left(v_name, 80);

  v_avatar := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'avatar_url'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'picture'), '')
  );

  INSERT INTO public.user_profiles (
    id, display_name, email, avatar_url, role, account_status, onboarding_completed
  )
  VALUES (
    NEW.id,
    v_name,
    COALESCE(NEW.email, ''),
    v_avatar,
    'LISTENER',
    'ACTIVE',
    false
  )
  ON CONFLICT (id) DO UPDATE SET
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.user_profiles.avatar_url),
    updated_at = now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
