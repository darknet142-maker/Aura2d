import React, { useState, useEffect } from 'react';
import { X, Check, Music, Layers, Zap, Mic, Heart, Radio, Disc3, ShieldCheck } from 'lucide-react';
import { AccessibleModal } from '../../../shared/ui/AccessibleModal';

export type AcousticEnergyPreference = 'CALM' | 'BALANCED' | 'EXPLOSIVE';
export interface UserTasteProfile { selectedStyles: string[]; acousticEnergy: AcousticEnergyPreference; blindDiscoveryBoost: boolean; }
export interface TasteVibeOption { id: string; label: string; icon: React.ComponentType<{ className?: string }>; genreKeywords: string[]; }

export const DROP_VIBES_CATALOG: TasteVibeOption[] = [
  { id: 'AFROBEATS', label: 'Afrobeat & Afro-Pop', icon: Music, genreKeywords: ['afrobeats', 'afro-pop', 'pop'] },
  { id: 'AMAPIANO', label: 'Amapiano & Log Drum', icon: Layers, genreKeywords: ['amapiano', 'dance', 'club'] },
  { id: 'COUPE_DECALE', label: 'Coupé-Décalé & Ndombolo', icon: Zap, genreKeywords: ['coupé-décalé', 'ndombolo', 'danse'] },
  { id: 'RAP_DRILL', label: 'Trap & Rap Urbain', icon: Mic, genreKeywords: ['rap', 'drill', 'hip-hop'] },
  { id: 'RNB', label: 'R&B & Soul Acoustique', icon: Heart, genreKeywords: ['r&b', 'soul', 'acoustique'] },
  { id: 'FOLKLORE', label: 'Folklore & Acoustique', icon: Radio, genreKeywords: ['folklore', 'traditionnel', 'bantou'] },
  { id: 'BEATS', label: 'Beats & Instrumentales', icon: Disc3, genreKeywords: ['beats', 'instrumentales', 'type beat'] },
];

export const TASTE_STORAGE_KEY = 'drop_user_selected_vibes_v1';
export const TASTE_PROFILE_STORAGE_KEY = 'drop_user_taste_profile_v1';

export function loadUserTasteProfile(): UserTasteProfile {
  try { const raw = localStorage.getItem(TASTE_PROFILE_STORAGE_KEY); if (raw) return JSON.parse(raw); } catch { /* ignore storage */ }
  return { selectedStyles: ['AFROBEATS', 'AMAPIANO', 'RAP_DRILL'], acousticEnergy: 'BALANCED', blindDiscoveryBoost: true };
}

export interface TasteOnboardingVibesModalProps {
  isOpen: boolean; onClose: () => void; onApplyVibes: (vibeIds: string[]) => void;
}

export const TasteOnboardingVibesModal: React.FC<TasteOnboardingVibesModalProps> = ({ isOpen, onClose, onApplyVibes }) => {
  const [profile, setProfile] = useState<UserTasteProfile>(loadUserTasteProfile);
  const selectedIds = profile.selectedStyles;

  useEffect(() => { if (isOpen) setProfile(loadUserTasteProfile()); }, [isOpen]);

  const toggleStyle = (id: string) => {
    setProfile((prev) => ({
      ...prev,
      selectedStyles: prev.selectedStyles.includes(id) ? prev.selectedStyles.filter((s) => s !== id) : [...prev.selectedStyles, id],
    }));
  };

  const handleConfirm = () => {
    try {
      localStorage.setItem(TASTE_STORAGE_KEY, JSON.stringify(selectedIds));
      localStorage.setItem(TASTE_PROFILE_STORAGE_KEY, JSON.stringify(profile));
    } catch { /* ignore storage */ }
    onApplyVibes(selectedIds);
    onClose();
  };

  const canContinue = selectedIds.length >= 3;

  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={onClose}
      title="Profil d’écoute et goûts musicaux DROP"
      contentClassName="w-full max-w-lg rounded-t-2xl sm:rounded-2xl bg-white border border-[#D5DAEE] p-5 sm:p-6 space-y-4 max-h-[92dvh] overflow-y-auto focus:outline-none"
    >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 pr-2 space-y-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E9FBF7] border border-[#0D9488]/30 text-[11px] font-medium text-[#0F766E]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" /> Calibrage studio • -14.0 LUFS
            </span>
            <h2 className="text-lg sm:text-xl font-bold text-[#08051B] tracking-tight leading-snug">
              Qu&apos;aimerais-tu écouter sur DROP ?
            </h2>
            <p className="text-xs text-[#3F445C]">
              Ajustez vos styles de prédilection et votre signature acoustique.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="w-8 h-8 rounded-full bg-[#EEF0F8] hover:bg-[#E4E7F4] text-[#08051B] flex items-center justify-center shrink-0 cursor-pointer transition">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#3F445C]">Styles &amp; Univers Sonores (min. 3)</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {DROP_VIBES_CATALOG.map(({ id, label, icon: Icon }) => {
              const sel = selectedIds.includes(id);
              return (
                <button
                  key={id} type="button" onClick={() => toggleStyle(id)}
                  className={`p-2.5 rounded-2xl border text-left text-xs font-bold flex items-center justify-between gap-2 transition cursor-pointer ${
                    sel ? 'bg-[#EEF0F8] border-amber-400 text-[#08051B]' : 'bg-[#EEF0F8] border-[#E2E5F1] text-[#5E6582] hover:text-[#08051B]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${sel ? 'text-[#D97706]' : 'text-[#5E6582]'}`} />
                    <span className="truncate">{label}</span>
                  </div>
                  {sel && <Check className="w-3.5 h-3.5 text-[#D97706] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#3F445C]">Énergie Acoustique Préférée</p>
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#F4F5FA] border border-[#E2E5F1]">
            {([{ id: 'CALM', label: 'Calme' }, { id: 'BALANCED', label: 'Équilibré' }, { id: 'EXPLOSIVE', label: 'Club / Drop' }] as const).map((e) => (
              <button
                key={e.id} type="button" onClick={() => setProfile((p) => ({ ...p, acousticEnergy: e.id }))}
                className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer ${profile.acousticEnergy === e.id ? 'bg-[#5448EE] text-white shadow-md' : 'text-[#5E6582] hover:text-[#08051B]'}`}
              >
                {e.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-3 rounded-2xl bg-[#EEF0F8] border border-[#E2E5F1] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#3F445C] truncate">Pépites Émergentes (-14.0 LUFS)</p>
            <p className="text-[11px] text-[#3F445C] truncate">Booster les découvertes à l&apos;aveugle sans effet de notoriété</p>
          </div>
          <button
            type="button" role="switch" aria-checked={profile.blindDiscoveryBoost}
            onClick={() => setProfile((p) => ({ ...p, blindDiscoveryBoost: !p.blindDiscoveryBoost }))}
            className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${profile.blindDiscoveryBoost ? 'bg-emerald-500' : 'bg-[#DCE0F2]'}`}
          >
            <span className={`block w-4 h-4 rounded-full bg-white transition-transform ${profile.blindDiscoveryBoost ? 'translate-x-6' : 'translate-x-1'}`} />
          </button>
        </div>

        <div className="space-y-2 pt-1 border-t border-[#E2E5F1]">
          <button
            type="button" disabled={!canContinue} onClick={handleConfirm}
            className={`w-full py-3 rounded-2xl font-extrabold text-xs transition cursor-pointer ${
              canContinue ? 'bg-amber-400 hover:bg-amber-300 text-[#080A0F] shadow-lg' : 'bg-[#EEF0F8] text-[#08051B]/40 cursor-not-allowed'
            }`}
          >
            {canContinue ? `Appliquer mon profil d'écoute (${selectedIds.length})` : `Sélectionnez au moins 3 univers (${selectedIds.length}/3)`}
          </button>
        </div>
    </AccessibleModal>
  );
};
