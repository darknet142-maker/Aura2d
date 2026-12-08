-- Migration 0009 : Protocole de transfert mono-appareil validé exclusivement par l'appareil déjà connecté
-- Garantit qu'aucune session active n'est jamais interrompue sans validation expresse du détenteur connecté.

alter table public.user_profiles
  add column if not exists pending_handover_id text,
  add column if not exists pending_handover_fingerprint text,
  add column if not exists pending_handover_label text,
  add column if not exists pending_handover_session_id text,
  add column if not exists pending_handover_status text,
  add column if not exists pending_handover_requested_at timestamptz;
