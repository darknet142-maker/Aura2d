-- Ajout des compteurs d'engagement persistants réels (partages & commentaires) sur public.tracks
ALTER TABLE public.tracks
  ADD COLUMN IF NOT EXISTS shares_count bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS comments_count bigint NOT NULL DEFAULT 0;
