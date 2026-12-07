/**
 * Bibliothèque d'avatars pré-enregistrés DROP (100 % SVG vectoriels inline).
 * Zéro requête réseau, affichage instantané 0 ms, disponible hors-ligne,
 * et partageable client/serveur pour validation stricte Zod.
 */

export type AvatarMotif =
  | 'vinyl'
  | 'wave'
  | 'eq'
  | 'pulse'
  | 'crown'
  | 'disc'
  | 'headphones'
  | 'mic'
  | 'speaker'
  | 'star'
  | 'drum'
  | 'prism';

export interface AvatarPresetDefinition {
  id: string;
  label: string;
  bgFrom: string;
  bgTo: string;
  accent: string;
  secondary: string;
  motif: AvatarMotif;
}

export const DEFAULT_AVATAR_PRESET_ID = 'preset:vinyl-ruby';

export const AVATAR_PRESETS: readonly AvatarPresetDefinition[] = [
  {
    id: 'preset:vinyl-ruby',
    label: 'Vinyle Rubis',
    bgFrom: '#1C0B10',
    bgTo: '#0D1017',
    accent: '#DE1B34',
    secondary: '#F59E0B',
    motif: 'vinyl',
  },
  {
    id: 'preset:wave-gold',
    label: 'Onde Or',
    bgFrom: '#231908',
    bgTo: '#0D1017',
    accent: '#F59E0B',
    secondary: '#F5F2EB',
    motif: 'wave',
  },
  {
    id: 'preset:studio-emerald',
    label: 'Égaliseur Studio',
    bgFrom: '#082018',
    bgTo: '#0D1017',
    accent: '#10B981',
    secondary: '#F5F2EB',
    motif: 'eq',
  },
  {
    id: 'preset:pulse-azur',
    label: 'Fréquence Azur',
    bgFrom: '#081C29',
    bgTo: '#0D1017',
    accent: '#0EA5E9',
    secondary: '#F5F2EB',
    motif: 'pulse',
  },
  {
    id: 'preset:crown-gold',
    label: 'Couronne +241',
    bgFrom: '#1E1508',
    bgTo: '#0D1017',
    accent: '#F59E0B',
    secondary: '#DE1B34',
    motif: 'crown',
  },
  {
    id: 'preset:disc-copper',
    label: 'Platine Cuivre',
    bgFrom: '#241108',
    bgTo: '#0D1017',
    accent: '#EA580C',
    secondary: '#F59E0B',
    motif: 'disc',
  },
  {
    id: 'preset:headphones-ruby',
    label: 'Casque Mastering',
    bgFrom: '#1D0A10',
    bgTo: '#131824',
    accent: '#DE1B34',
    secondary: '#F5F2EB',
    motif: 'headphones',
  },
  {
    id: 'preset:mic-ivory',
    label: 'Micro Broadcast',
    bgFrom: '#131824',
    bgTo: '#080A0F',
    accent: '#F5F2EB',
    secondary: '#F59E0B',
    motif: 'mic',
  },
  {
    id: 'preset:speaker-slate',
    label: 'Moniteur Studio',
    bgFrom: '#171C28',
    bgTo: '#0D1017',
    accent: '#0EA5E9',
    secondary: '#10B981',
    motif: 'speaker',
  },
  {
    id: 'preset:star-amber',
    label: 'Étoile Libreville',
    bgFrom: '#201607',
    bgTo: '#0D1017',
    accent: '#F59E0B',
    secondary: '#10B981',
    motif: 'star',
  },
  {
    id: 'preset:drum-terracotta',
    label: 'Tambour Bantou',
    bgFrom: '#251009',
    bgTo: '#0D1017',
    accent: '#EA580C',
    secondary: '#F5F2EB',
    motif: 'drum',
  },
  {
    id: 'preset:prism-obsidian',
    label: 'Prisme Obsidienne',
    bgFrom: '#131824',
    bgTo: '#0D1017',
    accent: '#10B981',
    secondary: '#F59E0B',
    motif: 'prism',
  },
] as const;

const AVATAR_PRESET_MAP = new Map<string, AvatarPresetDefinition>(
  AVATAR_PRESETS.map((preset) => [preset.id, preset])
);

export function isValidAvatarPresetId(value: unknown): value is string {
  return typeof value === 'string' && AVATAR_PRESET_MAP.has(value);
}

export function getAvatarPresetById(id?: string | null): AvatarPresetDefinition | null {
  if (!id) return null;
  return AVATAR_PRESET_MAP.get(id) ?? null;
}
