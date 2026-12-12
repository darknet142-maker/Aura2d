-- ============================================================================
-- DROP — Migration 0019 :
-- 1. Accusés de réception & lecture horodatés (Envoyé -> Reçu -> Lu)
--    sur les messages Pro <-> Pro et Support Partenaire
-- 2. Suivi complet horodaté des souhaits & matchs Drop Match Pro
--    (Envoyé -> Reçu -> Consulté/Lu -> Match/Discussion/Décliné)
-- ============================================================================

ALTER TABLE public.pro_collaboration_messages
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;

ALTER TABLE public.partner_support_messages
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;

ALTER TABLE public.pro_collaboration_wishlists
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS viewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS responded_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_pro_collab_messages_read_state
  ON public.pro_collaboration_messages (collaboration_id, read_at);

CREATE INDEX IF NOT EXISTS idx_pro_wishlists_tracking
  ON public.pro_collaboration_wishlists (requester_portal_id, target_portal_id, status);
