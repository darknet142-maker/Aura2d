export type AdminSpaceId =
  | '00_OVERVIEW'
  | '01_MODERATION'
  | '01_CATALOGUE'
  | '02_STUDIO'
  | '03_LISTENERS'
  | '04_PARTNERS'
  | '05_FINANCE'
  | '06_ADS'
  | '07_INFRASTRUCTURE'
  | '08_SECURITY';

export interface AdminSpaceDef {
  id: AdminSpaceId;
  code: string;
  name: string;
  subtitle: string;
  iconName: string;
  /** Urgent = pastille rouge (#DE1B34), Opérationnel = pastille ambre (#F2C45A). */
  badgeTone?: 'URGENT' | 'OPERATIONAL';
}

export const ADMIN_SPACES_REGISTRY: AdminSpaceDef[] = [
  { id: '00_OVERVIEW', code: '00', name: "Vue d'ensemble", subtitle: 'KPIs réels, santé & alertes live', iconName: 'Home', badgeTone: 'URGENT' },
  { id: '01_MODERATION', code: '01', name: 'Modération & Litiges', subtitle: 'Fil, vidéos 1:1, commentaires, pros & règles', iconName: 'ShieldAlert', badgeTone: 'URGENT' },
  { id: '01_CATALOGUE', code: '02', name: 'Catalogue musical', subtitle: 'Pistes, albums, artistes & audit qualité', iconName: 'Music', badgeTone: 'OPERATIONAL' },
  { id: '02_STUDIO', code: '03', name: 'Studio & Audio', subtitle: 'Import, LUFS -14 & publication', iconName: 'Sliders', badgeTone: 'OPERATIONAL' },
  { id: '03_LISTENERS', code: '04', name: 'Auditeurs', subtitle: 'Comptes, 24/7, pass & Badge Bleu', iconName: 'Users', badgeTone: 'OPERATIONAL' },
  { id: '04_PARTNERS', code: '05', name: 'Drop Business & Labels', subtitle: 'Portails /studio, soumissions, resets & chat', iconName: 'Building2', badgeTone: 'OPERATIONAL' },
  { id: '05_FINANCE', code: '06', name: 'Royalties & Finance', subtitle: 'BUGADA 12%, Master 48% & grand livre', iconName: 'Coins', badgeTone: 'OPERATIONAL' },
  { id: '06_ADS', code: '07', name: 'Publicité', subtitle: 'Bannières Central & campagnes Pro', iconName: 'Layers', badgeTone: 'OPERATIONAL' },
  { id: '07_INFRASTRUCTURE', code: '08', name: 'Infrastructure', subtitle: 'Supabase, SQL & Offline sync', iconName: 'Cpu', badgeTone: 'OPERATIONAL' },
  { id: '08_SECURITY', code: '09', name: 'Sécurité & DRM', subtitle: 'Audit logs, AES-256 & coffre-fort', iconName: 'ShieldCheck', badgeTone: 'URGENT' },
];
