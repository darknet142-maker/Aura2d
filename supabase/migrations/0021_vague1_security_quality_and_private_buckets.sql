-- ============================================================================
-- DROP — MIGRATION 0021 : VAGUE 1 SÉCURITÉ, QUALITÉ AUDIO, RLS ADMIN & BUCKETS PRIVÉS
-- ============================================================================
-- Idempotent, conforme Postgres 17 + Supabase Security & Performance Advisors.
-- 1. Met à jour chk_user_profiles_audio_quality pour accepter OPUS 64/128/192 & FLAC_LOSSLESS.
-- 2. Durcit public.is_drop_admin() pour reconnaître aussi les ADMIN promus dans user_profiles
--    (notamment Super Admin God) afin de débloquer l'upload Admin vers Supabase Storage & tracks.
-- 3. Crée les buckets dédiés :
--    - pro_contracts (PRIVÉ, application/pdf uniquement, accès exclusif via URL signée serveur)
--    - pro_demos (audio/vidéo/webp pour démos 30 s des professionnels)
--    - policies Storage sur status_videos (statuts 4 h & réacts vidéo 30 s)
-- 4. Crée public.partner_upgrade_requests pour enregistrer proprement les demandes Pro
--    tant que la passerelle Mobile Money n'est pas encore ouverte en production.

-- ----------------------------------------------------------------------------
-- 1. CONTRAINTE CHECK QUALITÉ AUDIO (OPUS 64/128/192 + FLAC + RÉTROCOMPAT)
-- ----------------------------------------------------------------------------
ALTER TABLE public.user_profiles
  DROP CONSTRAINT IF EXISTS chk_user_profiles_audio_quality;

ALTER TABLE public.user_profiles
  ADD CONSTRAINT chk_user_profiles_audio_quality
  CHECK (
    preferred_audio_quality IN (
      'FLAC_LOSSLESS',
      'OPUS_192',
      'OPUS_128',
      'OPUS_64',
      'DATA_SAVER_64K',
      'STANDARD_128K',
      'HIRES_256K'
    )
  );

ALTER TABLE public.user_profiles
  ALTER COLUMN preferred_audio_quality SET DEFAULT 'OPUS_128';

-- ----------------------------------------------------------------------------
-- 2. FONCTION public.is_drop_admin() SYNCHRONISÉE AVEC user_profiles.role = 'ADMIN'
-- ----------------------------------------------------------------------------
-- SECURITY DEFINER avec search_path vide : vérifie soit le claim app_metadata.role = 'admin',
-- soit la ligne active de auth.uid() dans public.user_profiles (role = 'ADMIN' & status ACTIVE).
CREATE OR REPLACE FUNCTION public.is_drop_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin',
    false
  )
  OR EXISTS (
    SELECT 1
    FROM public.user_profiles up
    WHERE up.id = (SELECT auth.uid())
      AND upper(up.role) = 'ADMIN'
      AND up.account_status = 'ACTIVE'
  );
$$;

-- ----------------------------------------------------------------------------
-- 3. BUCKETS STORAGE SÉCURISÉS (CONTRATS PDF PRIVÉS, DÉMOS 30 S, VIDÉOS STATUTS)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'pro_contracts',
    'pro_contracts',
    false,
    10485760,
    ARRAY['application/pdf']
  ),
  (
    'pro_demos',
    'pro_demos',
    true,
    15728640,
    ARRAY[
      'audio/ogg',
      'audio/opus',
      'audio/webm',
      'audio/mpeg',
      'audio/mp4',
      'audio/aac',
      'audio/wav',
      'video/mp4',
      'video/webm',
      'image/webp',
      'image/jpeg',
      'image/png'
    ]
  )
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Lecture publique uniquement sur pro_demos (JAMAIS sur pro_contracts qui reste strictement privé)
DROP POLICY IF EXISTS "pro_demos_public_read" ON storage.objects;
CREATE POLICY "pro_demos_public_read"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'pro_demos');

-- Policies sur status_videos (lecture authentifiée + écriture limitée au dossier propre de l'utilisateur)
DROP POLICY IF EXISTS "status_videos_auth_read" ON storage.objects;
CREATE POLICY "status_videos_auth_read"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'status_videos');

DROP POLICY IF EXISTS "status_videos_owner_write" ON storage.objects;
CREATE POLICY "status_videos_owner_write"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'status_videos'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "status_videos_owner_delete" ON storage.objects;
CREATE POLICY "status_videos_owner_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'status_videos'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (SELECT public.is_drop_admin())
    )
  );

-- ----------------------------------------------------------------------------
-- 4. TABLE DES DEMANDES D'ACTIVATION PRO (EN ATTENTE PASSERELLE PAIEMENT)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.partner_upgrade_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  portal_id TEXT NOT NULL,
  requested_tier TEXT NOT NULL CHECK (requested_tier IN ('PRO_MONTHLY', 'PRO_ANNUAL')),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  note TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by_admin_id UUID
);

CREATE INDEX IF NOT EXISTS idx_partner_upgrade_requests_portal
  ON public.partner_upgrade_requests (portal_id, requested_at DESC);

ALTER TABLE public.partner_upgrade_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "partner_upgrade_requests_admin_read" ON public.partner_upgrade_requests;
CREATE POLICY "partner_upgrade_requests_admin_read"
  ON public.partner_upgrade_requests FOR SELECT
  TO authenticated
  USING ((SELECT public.is_drop_admin()));
