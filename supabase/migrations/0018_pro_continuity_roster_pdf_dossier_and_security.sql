-- ============================================================================
-- DROP — Migration 0018 :
-- 1. Continuité & Reprise de Compte (slug_aliases, snapshots de récupération,
--    suspension automatique pour enquête & compteur d'avertissements sécurité)
-- 2. Gestion Multi-Artistes pour Labels & Maisons de Disque (label_roster_artists)
-- 3. Coffre Contrats & Documents PDF Pro vérifiés anti-scripts (pro_pdf_documents)
-- 4. Avertissements Sécurité & Auto-Suspension Enquête (portal_security_strikes)
-- 5. Dossier d'Audit Chronologique Dormant par Portail (portal_audit_dossier_events)
-- 6. Types d'actions structurées de négociation rapide sur pro_collaboration_messages
-- ============================================================================

-- 1. Colonnes de continuité, alias de liens et enquête sécurité sur partner_portals
ALTER TABLE public.partner_portals
  ADD COLUMN IF NOT EXISTS slug_aliases TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS security_strikes_count INTEGER NOT NULL DEFAULT 0 CHECK (security_strikes_count >= 0),
  ADD COLUMN IF NOT EXISTS suspended_for_investigation BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS suspension_reason TEXT,
  ADD COLUMN IF NOT EXISTS migrated_to_portal_id TEXT;

-- 2. Métadonnées de négociation rapide sur les messages de collaboration Pro <-> Pro
ALTER TABLE public.pro_collaboration_messages
  ADD COLUMN IF NOT EXISTS action_type TEXT NOT NULL DEFAULT 'MESSAGE'
    CHECK (action_type IN ('MESSAGE', 'COUNTER_OFFER', 'REQUEST_MORE', 'DEPOSIT_TERMS', 'DEADLINE_PROPOSAL', 'ACCEPTED', 'DECLINED'));

-- 3. Gestion Multi-Artistes pour Labels & Maisons de Disque
CREATE TABLE IF NOT EXISTS public.label_roster_artists (
  id TEXT PRIMARY KEY,
  label_portal_id TEXT NOT NULL,
  artist_name TEXT NOT NULL,
  stage_bio TEXT NOT NULL DEFAULT '',
  royalty_split_pct NUMERIC(5, 2) NOT NULL DEFAULT 50.00 CHECK (royalty_split_pct >= 0 AND royalty_split_pct <= 100),
  contract_status TEXT NOT NULL DEFAULT 'ACTIVE'
    CHECK (contract_status IN ('ACTIVE', 'DEVELOPMENT', 'ARCHIVED')),
  linked_artist_portal_id TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_label_roster_portal
  ON public.label_roster_artists (label_portal_id, contract_status, created_at DESC);

ALTER TABLE public.label_roster_artists ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_label_roster_artists" ON public.label_roster_artists;
CREATE POLICY "service_role_full_label_roster_artists"
  ON public.label_roster_artists
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- 4. Coffre Contrats & Documents PDF Professionnels (consultables uniquement par les Pros habilités)
CREATE TABLE IF NOT EXISTS public.pro_pdf_documents (
  id TEXT PRIMARY KEY,
  owner_portal_id TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  title TEXT NOT NULL,
  document_kind TEXT NOT NULL DEFAULT 'CONTRAT_EXPLOITATION'
    CHECK (
      document_kind IN (
        'CONTRAT_EXPLOITATION',
        'CONDITIONS_PRESTATION',
        'DEVIS_TARIFAIRE',
        'LICENCE_BEAT',
        'MANDAT_GESTION',
        'AUTRE_PRO'
      )
    ),
  summary TEXT NOT NULL DEFAULT '',
  file_url TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL DEFAULT 0 CHECK (file_size_bytes >= 0),
  file_sha256 TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'PRO_NETWORK_ONLY'
    CHECK (visibility IN ('PRO_NETWORK_ONLY', 'SHARED_COLLAB_ONLY')),
  shared_with_portal_id TEXT,
  is_hidden_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
  consultations_count INTEGER NOT NULL DEFAULT 0 CHECK (consultations_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pro_pdf_documents_owner
  ON public.pro_pdf_documents (owner_portal_id, is_hidden_by_admin, created_at DESC);

ALTER TABLE public.pro_pdf_documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_pro_pdf_documents" ON public.pro_pdf_documents;
CREATE POLICY "service_role_full_pro_pdf_documents"
  ON public.pro_pdf_documents
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- 5. Avertissements Sécurité (Strikes PDF malveillant -> suspension automatique à 3 avertissements)
CREATE TABLE IF NOT EXISTS public.portal_security_strikes (
  id TEXT PRIMARY KEY,
  portal_id TEXT NOT NULL,
  portal_name TEXT NOT NULL,
  reason_code TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'HIGH' CHECK (severity IN ('MEDIUM', 'HIGH', 'CRITICAL')),
  details TEXT NOT NULL,
  detected_signatures TEXT[] NOT NULL DEFAULT '{}',
  triggered_auto_suspension BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portal_security_strikes_portal
  ON public.portal_security_strikes (portal_id, created_at DESC);

ALTER TABLE public.portal_security_strikes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_portal_security_strikes" ON public.portal_security_strikes;
CREATE POLICY "service_role_full_portal_security_strikes"
  ON public.portal_security_strikes
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- 6. Dossier d'Audit Chronologique Dormant (Cold Storage par portail — zéro RAM au repos)
CREATE TABLE IF NOT EXISTS public.portal_audit_dossier_events (
  id TEXT PRIMARY KEY,
  portal_id TEXT NOT NULL,
  portal_name TEXT NOT NULL,
  actor_role TEXT NOT NULL DEFAULT 'PARTNER',
  action_code TEXT NOT NULL,
  summary TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  prev_hash TEXT NOT NULL DEFAULT 'GENESIS',
  event_hash TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portal_dossier_portal_time
  ON public.portal_audit_dossier_events (portal_id, recorded_at DESC);

ALTER TABLE public.portal_audit_dossier_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_portal_audit_dossier_events" ON public.portal_audit_dossier_events;
CREATE POLICY "service_role_full_portal_audit_dossier_events"
  ON public.portal_audit_dossier_events
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- 7. Snapshots de Sauvegarde & Migration de Portail (zéro perte de données)
CREATE TABLE IF NOT EXISTS public.portal_recovery_snapshots (
  id TEXT PRIMARY KEY,
  source_portal_id TEXT NOT NULL,
  source_slug TEXT NOT NULL,
  source_entity_name TEXT NOT NULL,
  created_by TEXT NOT NULL DEFAULT 'ADMIN',
  snapshot_sha256 TEXT NOT NULL,
  payload JSONB NOT NULL,
  restored_to_portal_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portal_snapshots_source
  ON public.portal_recovery_snapshots (source_portal_id, created_at DESC);

ALTER TABLE public.portal_recovery_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_full_portal_recovery_snapshots" ON public.portal_recovery_snapshots;
CREATE POLICY "service_role_full_portal_recovery_snapshots"
  ON public.portal_recovery_snapshots
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);
