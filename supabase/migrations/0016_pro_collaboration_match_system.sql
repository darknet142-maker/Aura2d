-- ============================================================================
-- DROP — Migration 0016 : Drop Match Pro (Souhaits de Collaboration & Matchs)
-- Permet aux Artistes, Labels et Professionnels (Réalisateurs, Beatmakers,
-- Ingénieurs Son, Studios, Coloristes, Cadreurs, etc.) de déclarer les noms
-- des professionnels avec qui ils souhaitent collaborer (sur un titre précis
-- ou un projet à venir), de déclencher automatiquement des notifications
-- ciblées ou des matchs mutuels, et d'ouvrir une discussion interne en 1 clic.
-- Strictement réservé aux professionnels (ZÉRO exposition de comptes auditeurs).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.pro_collaboration_wishlists (
  id TEXT PRIMARY KEY,
  requester_portal_id TEXT NOT NULL,
  requester_name TEXT NOT NULL,
  requester_entity_type TEXT NOT NULL,
  target_portal_id TEXT,
  target_name TEXT NOT NULL,
  target_name_normalized TEXT NOT NULL,
  target_entity_type TEXT,
  project_scope TEXT NOT NULL DEFAULT 'FUTURE_PROJECT'
    CHECK (project_scope IN ('SPECIFIC_TRACK', 'FUTURE_PROJECT')),
  track_id TEXT,
  track_title TEXT,
  desired_role TEXT NOT NULL DEFAULT 'CLIP_DIRECTION',
  desired_role_label TEXT NOT NULL,
  visibility_mode TEXT NOT NULL DEFAULT 'NOTIFY_DIRECT'
    CHECK (visibility_mode IN ('NOTIFY_DIRECT', 'DISCREET_MUTUAL_ONLY')),
  intent_note TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE', 'MATCHED', 'CONVERSATION_STARTED', 'DECLINED', 'ARCHIVED')),
  is_mutual_match BOOLEAN NOT NULL DEFAULT FALSE,
  linked_collaboration_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pro_wishlists_requester
  ON public.pro_collaboration_wishlists (requester_portal_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pro_wishlists_target_portal
  ON public.pro_collaboration_wishlists (target_portal_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pro_wishlists_target_name_norm
  ON public.pro_collaboration_wishlists (target_name_normalized, status);

CREATE TABLE IF NOT EXISTS public.pro_match_notifications (
  id TEXT PRIMARY KEY,
  recipient_portal_id TEXT NOT NULL,
  wishlist_id TEXT NOT NULL REFERENCES public.pro_collaboration_wishlists (id) ON DELETE CASCADE,
  actor_portal_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_entity_type TEXT NOT NULL,
  kind TEXT NOT NULL
    CHECK (kind IN ('DIRECT_WISH_RECEIVED', 'MUTUAL_MATCH', 'CHAT_OPENED_FROM_MATCH')),
  headline TEXT NOT NULL,
  message TEXT NOT NULL,
  desired_role_label TEXT NOT NULL,
  track_title TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pro_match_notifs_recipient
  ON public.pro_match_notifications (recipient_portal_id, is_read, created_at DESC);

-- Sécurité RLS : accès exclusif via le backend sécurisé (service_role)
ALTER TABLE public.pro_collaboration_wishlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pro_match_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "deny_all_pro_wishlists" ON public.pro_collaboration_wishlists;
CREATE POLICY "deny_all_pro_wishlists"
  ON public.pro_collaboration_wishlists
  FOR ALL
  USING (FALSE)
  WITH CHECK (FALSE);

DROP POLICY IF EXISTS "deny_all_pro_match_notifs" ON public.pro_match_notifications;
CREATE POLICY "deny_all_pro_match_notifs"
  ON public.pro_match_notifications
  FOR ALL
  USING (FALSE)
  WITH CHECK (FALSE);
