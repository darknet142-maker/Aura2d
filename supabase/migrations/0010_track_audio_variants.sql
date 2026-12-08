-- Migration 0010 : Variantes audio multi-débits réelles (FLAC Lossless + OPUS 192 / 128 / 64 kbps)
ALTER TABLE public.tracks
  ADD COLUMN IF NOT EXISTS master_audio_url text,
  ADD COLUMN IF NOT EXISTS audio_variants jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.tracks.master_audio_url IS 'URL publique du fichier Master Lossless (FLAC / WAV / source haute fidélité)';
COMMENT ON COLUMN public.tracks.audio_variants IS 'Variantes audio pré-transcodées réelles par palier DROP : { lossless, opus192, opus128, opus64 }';
