import React, { useEffect, useState } from 'react';
import { X, Check, Plus, ListMusic } from 'lucide-react';
import { UserPlaylist } from '../../ReusableAnalyticsSheets';
import { DropOfficialLogo } from '../../CoverArtwork';

const MODAL_COLOR_SWATCHES = [
  { id: '#DE1B34', label: 'Rubis' },
  { id: '#F59E0B', label: 'Or' },
  { id: '#10B981', label: 'Émeraude' },
  { id: '#0EA5E9', label: 'Azur' },
  { id: '#6366F1', label: 'Indigo' },
  { id: '#EC4899', label: 'Fuchsia' },
] as const;

export interface PlaylistModalProps {
  isOpen: boolean;
  currentTrackId: string;
  playlists: UserPlaylist[];
  onClose: () => void;
  onToggleTrackInPlaylist: (playlistId: string, trackId: string) => void;
  onCreatePlaylist: (name: string, colorTheme: string, initialTrackId?: string) => string | void;
}

export const PlaylistModal: React.FC<PlaylistModalProps> = ({
  isOpen,
  currentTrackId,
  playlists,
  onClose,
  onToggleTrackInPlaylist,
  onCreatePlaylist,
}) => {
  const [newPlaylistInput, setNewPlaylistInput] = useState('');
  const [selectedColor, setSelectedColor] = useState<string>('#DE1B34');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const addedCount = playlists.filter((pl) => pl.trackIds.includes(currentTrackId)).length;

  const handleCreate = (e?: React.FormEvent) => {
    e?.preventDefault();
    const val = newPlaylistInput.trim();
    if (!val) return;
    onCreatePlaylist(val, selectedColor, currentTrackId);
    setNewPlaylistInput('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ajouter à mes playlists"
      className="absolute inset-0 z-40 flex flex-col justify-end p-4"
    >
      <button
        type="button"
        aria-label="Fermer la fenêtre des playlists"
        onClick={onClose}
        className="absolute inset-0 bg-[#EEF0F8]/75 backdrop-blur-md cursor-default"
      />
      <div className="relative z-10 w-full bg-zinc-900/95 border border-[#D5DAEE] rounded-3xl p-5 space-y-4 shadow-2xl animate-fade-in">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <DropOfficialLogo className="h-4 w-auto max-w-[80px]" />
              <h2 className="text-base font-bold text-[#08051B]">Ajouter à mes playlists</h2>
            </div>
            <p className="text-xs text-[#5E6582]">
              {addedCount > 0
                ? `Présent dans ${addedCount} playlist${addedCount > 1 ? 's' : ''} • Gérez tout dans Mon Profil`
                : 'Cochez une playlist ou créez-en une nouvelle avec ce morceau'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-[#EEF0F8] hover:bg-[#E4E7F4] text-[#08051B]/70 hover:text-[#08051B] flex items-center justify-center transition active:scale-95 shrink-0"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {playlists.length === 0 ? (
            <div className="p-4 rounded-2xl bg-[#F4F5FA] border border-dashed border-[#D5DAEE] text-center space-y-1">
              <ListMusic className="w-5 h-5 text-[#D97706] mx-auto" aria-hidden="true" />
              <p className="text-xs font-semibold text-[#3F445C]">Aucune playlist pour le moment</p>
              <p className="text-[11px] text-[#5E6582]">
                Saisissez un nom ci-dessous pour créer votre première playlist avec ce titre.
              </p>
            </div>
          ) : (
            playlists.map((pl) => {
              const isAdded = pl.trackIds.includes(currentTrackId);
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => onToggleTrackInPlaylist(pl.id, currentTrackId)}
                  aria-pressed={isAdded}
                  className={`w-full flex items-center justify-between p-3 rounded-2xl border transition text-left ${
                    isAdded
                      ? 'bg-[#FEF6E4] border-[#F59E0B]/45 hover:bg-[#FEF6E4]'
                      : 'bg-[#F4F5FA] hover:bg-[#E4E7F4] border-[#E2E5F1]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-9 h-9 rounded-xl border border-[#D5DAEE] flex items-center justify-center shrink-0 text-[#08051B] font-bold text-xs"
                      style={{
                        backgroundColor: pl.colorTheme || '#DE1B34',
                      }}
                    >
                      {pl.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#3F445C] truncate">{pl.name}</p>
                      <p className="text-xs text-[#5E6582]">
                        {pl.trackIds.length} titre{pl.trackIds.length > 1 ? 's' : ''}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs transition ${
                      isAdded
                        ? 'bg-amber-400 text-black'
                        : 'border border-[#BFC6E3] text-[#08051B]'
                    }`}
                  >
                    {isAdded ? (
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    ) : (
                      <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <form onSubmit={handleCreate} className="pt-1 space-y-2.5">
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={60}
              value={newPlaylistInput}
              onChange={(e) => setNewPlaylistInput(e.target.value)}
              placeholder="Créer une nouvelle playlist..."
              aria-label="Nom de la nouvelle playlist"
              className="flex-1 min-h-[44px] bg-[#F4F5FA] border border-[#D5DAEE] rounded-xl px-3.5 text-sm text-[#08051B] placeholder-[#7A829E] focus:outline-none focus:border-[#5448EE]"
            />
            <button
              type="submit"
              disabled={!newPlaylistInput.trim()}
              className="min-h-[44px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-black font-bold text-xs transition shrink-0"
            >
              Créer &amp; ajouter
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="text-[11px] text-[#5E6582]">Couleur</span>
            <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Couleur de playlist">
              {MODAL_COLOR_SWATCHES.map((sw) => {
                const active = selectedColor === sw.id;
                return (
                  <button
                    key={sw.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={sw.label}
                    onClick={() => setSelectedColor(sw.id)}
                    className={`w-5 h-5 rounded-full border-2 transition ${
                      active ? 'border-white scale-110' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: sw.id }}
                  />
                );
              })}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

