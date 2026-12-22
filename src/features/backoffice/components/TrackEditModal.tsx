import React from 'react';
import { X } from 'lucide-react';
import {
  uploadCoverFile,
  fileToPersistentDataUrl,
} from '../../../services/musicService';
import type { FeaturingSplitMode } from '../../../utils/rankingEngine';
import type { EntityDatabase } from '../../../shared/types/domain.types';
import type { EditingTrackState } from '../backoffice.types';
import { AnalysisReview, ensureTrackSurgicalAnalysis } from '../../music-intelligence';
import { formatLyricsToRawText, parseRawLyricsInput, generateStandardLyricsTemplate } from '../services/lyrics-parser.service';

export interface TrackEditModalProps {
  editingTrack: EditingTrackState | null;
  setEditingTrack: React.Dispatch<
    React.SetStateAction<EditingTrackState | null>
  >;
  entityDb: EntityDatabase;
  categories: string[];
  onSaveEditedTrack: (e: React.FormEvent) => void;
}

export const TrackEditModal: React.FC<TrackEditModalProps> = ({
  editingTrack,
  setEditingTrack,
  entityDb,
  categories,
  onSaveEditedTrack,
}) => {
  const [lyricsDraftText, setLyricsDraftText] = React.useState<string>(() =>
    formatLyricsToRawText(editingTrack?.track.lyrics)
  );
  const lastDraftTrackIdRef = React.useRef<string | null>(editingTrack?.track.id ?? null);

  React.useEffect(() => {
    const nextId = editingTrack?.track.id ?? null;
    if (nextId !== lastDraftTrackIdRef.current) {
      lastDraftTrackIdRef.current = nextId;
      setLyricsDraftText(formatLyricsToRawText(editingTrack?.track.lyrics));
    }
  }, [editingTrack?.track.id, editingTrack?.track.lyrics]);

  if (!editingTrack) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#F2EEFF]/75 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={onSaveEditedTrack}
        className="w-full max-w-md bg-white border border-[#DBD2FA] rounded-2xl p-4 flex flex-col gap-3 max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-[#E6DFFF] pb-2">
          <h3 className="text-sm font-bold text-[#4C22B8] truncate">
            Modifier — {editingTrack.track.title}
          </h3>
          <button
            type="button"
            onClick={() => setEditingTrack(null)}
            className="p-1 text-[#5E6582]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="flex items-center justify-between p-2.5 rounded-xl bg-[#FEF6E4] border border-[#F59E0B]/40 cursor-pointer">
          <span className="text-xs font-bold text-[#B45309]">
            Piste Instrumentale (Sans paroles)
          </span>
          <input
            type="checkbox"
            checked={Boolean(editingTrack.track.isInstrumental)}
            onChange={(e) =>
              setEditingTrack({
                ...editingTrack,
                track: {
                  ...editingTrack.track,
                  isInstrumental: e.target.checked,
                },
              })
            }
            className="w-4 h-4 accent-amber-400"
          />
        </label>

        {/* Cycle de Vie & Statut de Publication */}
        <div className="p-3 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] space-y-2.5">
          <span className="block text-[11px] font-bold text-[#120A2E]">
            Statut de Publication &amp; Diffusion
          </span>
          <div className="grid grid-cols-4 gap-1.5 text-[11px]">
            {(
              [
                { id: 'PUBLISHED', label: 'En ligne' },
                { id: 'SCHEDULED', label: 'Programmé' },
                { id: 'PENDING', label: 'En attente' },
                { id: 'DRAFT', label: 'Brouillon' },
              ] as const
            ).map((st) => {
              const active = (editingTrack.track.releaseStatus || 'PUBLISHED') === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() =>
                    setEditingTrack({
                      ...editingTrack,
                      track: { ...editingTrack.track, releaseStatus: st.id },
                    })
                  }
                  className={`py-1.5 px-2 rounded-lg font-bold text-center cursor-pointer transition ${
                    active
                      ? st.id === 'PUBLISHED'
                        ? 'bg-[#E9FBF7] text-[#0F766E] border border-[#0D9488]/30'
                        : st.id === 'SCHEDULED'
                        ? 'bg-[#ECFAFE] text-[#0284C7] border border-cyan-500/40'
                        : st.id === 'PENDING'
                        ? 'bg-[#FEF6E4] text-[#B45309] border border-[#F59E0B]/45'
                        : 'bg-zinc-700/60 text-[#3F445C] border border-zinc-600/40'
                      : 'bg-[#F7F4FF] text-[#5E6582] hover:text-[#120A2E] border border-[#E8EBF5]'
                  }`}
                >
                  {st.label}
                </button>
              );
            })}
          </div>

          {editingTrack.track.releaseStatus === 'SCHEDULED' && (
            <div className="pt-1">
              <label htmlFor="track-edit-scheduled-date" className="block text-[10.5px] text-[#5E6582] mb-1">
                Date &amp; Heure de publication programmée
              </label>
              <input
                id="track-edit-scheduled-date"
                type="datetime-local"
                value={
                  editingTrack.track.scheduledPublishDate
                    ? editingTrack.track.scheduledPublishDate.slice(0, 16)
                    : ''
                }
                onChange={(e) =>
                  setEditingTrack({
                    ...editingTrack,
                    track: {
                      ...editingTrack.track,
                      scheduledPublishDate: e.target.value ? new Date(e.target.value).toISOString() : undefined,
                    },
                  })
                }
                className="w-full bg-white border border-[#E6DFFF] rounded-xl px-2.5 py-1.5 text-xs text-[#120A2E]"
              />
            </div>
          )}

          <label className="flex items-center justify-between pt-1 cursor-pointer">
            <span className="text-[11px] text-[#4C22B8]">Master Audio Immersif 3D / Spatial</span>
            <input
              type="checkbox"
              checked={Boolean(editingTrack.track.isSpatialAudio || editingTrack.track.category === 'Immersif 3D')}
              onChange={(e) =>
                setEditingTrack({
                  ...editingTrack,
                  track: {
                    ...editingTrack.track,
                    isSpatialAudio: e.target.checked,
                  },
                })
              }
              className="w-3.5 h-3.5 accent-[#DE1B34]"
            />
          </label>
        </div>

        {/* Annonce Sponsorisée sur le Lecteur (Cover Flow) */}
        <div className="p-3 rounded-xl bg-[#F1ECFF] border border-[#681BFF]/30 space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <label htmlFor="track-edit-sponsored-toggle" className="text-xs font-bold text-[#BE1847] block cursor-pointer">
                ✦ Annonce Sponsorisée Broadcast (Cover Flow)
              </label>
              <span className="text-[10px] text-[#5E6582]">
                Affiche une publicité au balayage sur le lecteur avec boutons masqués
              </span>
            </div>
            <input
              id="track-edit-sponsored-toggle"
              type="checkbox"
              checked={Boolean(editingTrack.track.isSponsoredAnnouncement)}
              onChange={(e) =>
                setEditingTrack({
                  ...editingTrack,
                  track: {
                    ...editingTrack.track,
                    isSponsoredAnnouncement: e.target.checked,
                    sponsoredCampaign: e.target.checked
                      ? editingTrack.track.sponsoredCampaign || {
                          brandName: editingTrack.track.labelName || 'Airtel Gabon',
                          tagline: 'Offre Spéciale Broadcast • Écoute sans modération',
                          ctaText: 'Découvrir',
                          ctaUrl: 'https://drop.ga',
                        }
                      : undefined,
                  },
                })
              }
              className="w-4 h-4 accent-[#DE1B34]"
            />
          </div>

          {editingTrack.track.isSponsoredAnnouncement && (
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#681BFF]/20 text-[11px]">
              <div>
                <label htmlFor="track-edit-sponsor-brand" className="block text-[10px] text-[#5E6582] mb-1">Nom de la marque / Annonceur</label>
                <input
                  id="track-edit-sponsor-brand"
                  type="text"
                  value={editingTrack.track.sponsoredCampaign?.brandName || ''}
                  onChange={(e) =>
                    setEditingTrack({
                      ...editingTrack,
                      track: {
                        ...editingTrack.track,
                        sponsoredCampaign: {
                          brandName: e.target.value,
                          tagline: editingTrack.track.sponsoredCampaign?.tagline || '',
                          ctaText: editingTrack.track.sponsoredCampaign?.ctaText || 'Découvrir',
                          ctaUrl: editingTrack.track.sponsoredCampaign?.ctaUrl || '',
                        },
                      },
                    })
                  }
                  placeholder="Ex: Airtel Gabon, Canal+, Gloss"
                  className="w-full bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl px-2 py-1 text-xs text-[#120A2E]"
                />
              </div>

              <div>
                <label htmlFor="track-edit-sponsor-cta" className="block text-[10px] text-[#5E6582] mb-1">Texte du Bouton CTA</label>
                <input
                  id="track-edit-sponsor-cta"
                  type="text"
                  value={editingTrack.track.sponsoredCampaign?.ctaText || ''}
                  onChange={(e) =>
                    setEditingTrack({
                      ...editingTrack,
                      track: {
                        ...editingTrack.track,
                        sponsoredCampaign: {
                          brandName: editingTrack.track.sponsoredCampaign?.brandName || '',
                          tagline: editingTrack.track.sponsoredCampaign?.tagline || '',
                          ctaText: e.target.value,
                          ctaUrl: editingTrack.track.sponsoredCampaign?.ctaUrl || '',
                        },
                      },
                    })
                  }
                  placeholder="Ex: Activer le Pass, Découvrir"
                  className="w-full bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl px-2 py-1 text-xs text-[#120A2E]"
                />
              </div>

              <div className="col-span-2">
                <label htmlFor="track-edit-sponsor-tagline" className="block text-[10px] text-[#5E6582] mb-1">Message / Accroche promotionnelle</label>
                <input
                  id="track-edit-sponsor-tagline"
                  type="text"
                  value={editingTrack.track.sponsoredCampaign?.tagline || ''}
                  onChange={(e) =>
                    setEditingTrack({
                      ...editingTrack,
                      track: {
                        ...editingTrack.track,
                        sponsoredCampaign: {
                          brandName: editingTrack.track.sponsoredCampaign?.brandName || '',
                          tagline: e.target.value,
                          ctaText: editingTrack.track.sponsoredCampaign?.ctaText || 'Découvrir',
                          ctaUrl: editingTrack.track.sponsoredCampaign?.ctaUrl || '',
                        },
                      },
                    })
                  }
                  placeholder="Ex: Forfait Nuit Illimité 500F • Écoutez sans modération"
                  className="w-full bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl px-2 py-1 text-xs text-[#120A2E]"
                />
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="track-edit-title" className="block text-[11px] text-[#5E6582] mb-1">
              Titre
            </label>
            <input
              id="track-edit-title"
              type="text"
              value={editingTrack.track.title}
              onChange={(e) =>
                setEditingTrack({
                  ...editingTrack,
                  track: { ...editingTrack.track, title: e.target.value },
                })
              }
              className="w-full bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl px-2.5 py-1.5 text-xs text-[#120A2E]"
            />
          </div>
          <div>
            <label htmlFor="track-edit-artist-input" className="block text-[11px] text-[#5E6582] mb-1">
              Artiste
            </label>
            <select
              aria-label="Sélectionner un artiste dans la base"
              value={
                entityDb.artists.includes(editingTrack.track.artist)
                  ? editingTrack.track.artist
                  : ''
              }
              onChange={(e) => {
                if (e.target.value) {
                  setEditingTrack({
                    ...editingTrack,
                    track: { ...editingTrack.track, artist: e.target.value },
                  });
                }
              }}
              className="w-full bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl px-2 py-1 text-[11px] text-[#120A2E] mb-1"
            >
              <option value="">Sélectionner dans la BDD</option>
              {entityDb.artists.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            <input
              id="track-edit-artist-input"
              type="text"
              value={editingTrack.track.artist}
              onChange={(e) =>
                setEditingTrack({
                  ...editingTrack,
                  track: { ...editingTrack.track, artist: e.target.value },
                })
              }
              className="w-full bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl px-2.5 py-1.5 text-xs text-[#120A2E]"
            />
          </div>
          <div>
            <label htmlFor="track-edit-featuring" className="block text-[11px] text-[#0369A1] mb-1">
              Artistes en Featuring
            </label>
            <input
              id="track-edit-featuring"
              type="text"
              value={
                editingTrack.featuringInput !== undefined
                  ? editingTrack.featuringInput
                  : (editingTrack.track.featuringArtists || []).join(', ')
              }
              onChange={(e) =>
                setEditingTrack({
                  ...editingTrack,
                  featuringInput: e.target.value,
                })
              }
              placeholder="Ex: Eboloko, Ng Bling"
              className="w-full bg-[#F7F4FF] border border-[#35CCF0]/55 rounded-xl px-2.5 py-1.5 text-xs text-[#120A2E]"
            />
          </div>
          <div>
            <label htmlFor="track-edit-feat-split" className="block text-[11px] text-[#0369A1] mb-1">
              Partage Featuring
            </label>
            <select
              id="track-edit-feat-split"
              value={editingTrack.track.featuringSplitMode || '70_30'}
              onChange={(e) =>
                setEditingTrack({
                  ...editingTrack,
                  track: {
                    ...editingTrack.track,
                    featuringSplitMode: e.target.value as FeaturingSplitMode,
                  },
                })
              }
              className="w-full bg-[#F7F4FF] border border-[#35CCF0]/55 rounded-xl px-2.5 py-1.5 text-xs text-[#120A2E]"
            >
              <option value="70_30">70% Lead / 30% Feat</option>
              <option value="50_50">50% / 50% Co-Lead</option>
            </select>
          </div>
          <div>
            <label htmlFor="track-edit-category" className="block text-[11px] text-[#5E6582] mb-1">
              Catégorie
            </label>
            <select
              id="track-edit-category"
              value={editingTrack.track.category}
              onChange={(e) =>
                setEditingTrack({
                  ...editingTrack,
                  track: { ...editingTrack.track, category: e.target.value },
                })
              }
              className="w-full bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl px-2.5 py-1.5 text-xs text-[#120A2E]"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="track-edit-duration" className="block text-[11px] text-[#5E6582] mb-1">
              Durée (MM:SS)
            </label>
            <input
              id="track-edit-duration"
              type="text"
              value={editingTrack.durationFormatted}
              onChange={(e) =>
                setEditingTrack({
                  ...editingTrack,
                  durationFormatted: e.target.value,
                })
              }
              className="w-full bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl px-2.5 py-1.5 text-xs font-mono text-[#F59E0B]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="track-edit-drop-start" className="block text-[11px] text-[#5E6582] mb-1">
                Début Drop (sec)
              </label>
              <input
                id="track-edit-drop-start"
                type="number"
                min={0}
                value={editingTrack.track.dropStart || 0}
                onChange={(e) => {
                  const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                  setEditingTrack({
                    ...editingTrack,
                    track: { ...editingTrack.track, dropStart: val },
                  });
                }}
                className="w-full bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl px-2.5 py-1.5 text-xs font-mono text-[#F59E0B]"
              />
            </div>
            <div>
              <label htmlFor="track-edit-drop-dur" className="block text-[11px] text-[#5E6582] mb-1">
                Durée Drop (sec)
              </label>
              <input
                id="track-edit-drop-dur"
                type="number"
                min={5}
                max={30}
                value={editingTrack.track.dropDuration || 30}
                onChange={(e) => {
                  const val = Math.min(30, Math.max(5, parseInt(e.target.value, 10) || 30));
                  setEditingTrack({
                    ...editingTrack,
                    track: { ...editingTrack.track, dropDuration: val },
                  });
                }}
                className="w-full bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl px-2.5 py-1.5 text-xs font-mono text-[#F59E0B]"
              />
            </div>
          </div>
          <div>
            <label htmlFor="track-edit-label-input" className="block text-[11px] text-[#5E6582] mb-1">
              Label
            </label>
            <select
              aria-label="Sélectionner un label dans la base"
              value={
                entityDb.labels.includes(editingTrack.track.labelName)
                  ? editingTrack.track.labelName
                  : ''
              }
              onChange={(e) => {
                if (e.target.value) {
                  setEditingTrack({
                    ...editingTrack,
                    track: { ...editingTrack.track, labelName: e.target.value },
                  });
                }
              }}
              className="w-full bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl px-2 py-1 text-[11px] text-[#120A2E] mb-1"
            >
              <option value="">Sélectionner dans la BDD</option>
              {entityDb.labels.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
            <input
              id="track-edit-label-input"
              type="text"
              value={editingTrack.track.labelName}
              onChange={(e) =>
                setEditingTrack({
                  ...editingTrack,
                  track: { ...editingTrack.track, labelName: e.target.value },
                })
              }
              className="w-full bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl px-2.5 py-1.5 text-xs text-[#120A2E]"
            />
          </div>
          <div>
            <label htmlFor="track-edit-beatmaker-input" className="block text-[11px] text-[#5E6582] mb-1">
              Beatmaker
            </label>
            <select
              aria-label="Sélectionner un beatmaker dans la base"
              value={
                entityDb.beatmakers.includes(editingTrack.track.beatmakerName)
                  ? editingTrack.track.beatmakerName
                  : ''
              }
              onChange={(e) => {
                if (e.target.value) {
                  setEditingTrack({
                    ...editingTrack,
                    track: {
                      ...editingTrack.track,
                      beatmakerName: e.target.value,
                    },
                  });
                }
              }}
              className="w-full bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl px-2 py-1 text-[11px] text-[#120A2E] mb-1"
            >
              <option value="">Sélectionner dans la BDD</option>
              {entityDb.beatmakers.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            <input
              id="track-edit-beatmaker-input"
              type="text"
              value={editingTrack.track.beatmakerName}
              onChange={(e) =>
                setEditingTrack({
                  ...editingTrack,
                  track: {
                    ...editingTrack.track,
                    beatmakerName: e.target.value,
                  },
                })
              }
              className="w-full bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl px-2.5 py-1.5 text-xs text-[#120A2E]"
            />
          </div>
          <div>
            <label htmlFor="track-edit-engineer-input" className="block text-[11px] text-[#B45309] mb-1">
              Ingé Mixage
            </label>
            <select
              aria-label="Sélectionner un ingénieur mixage dans la base"
              value={
                entityDb.engineers.includes(editingTrack.track.soundEngineerName)
                  ? editingTrack.track.soundEngineerName
                  : ''
              }
              onChange={(e) => {
                if (e.target.value) {
                  setEditingTrack({
                    ...editingTrack,
                    track: {
                      ...editingTrack.track,
                      soundEngineerName: e.target.value,
                      mixingEngineerName: e.target.value,
                    },
                  });
                }
              }}
              className="w-full bg-[#F7F4FF] border border-[#F59E0B]/45 rounded-xl px-2 py-1 text-[11px] text-[#120A2E] mb-1"
            >
              <option value="">Sélectionner dans la BDD</option>
              {entityDb.engineers.map((eng) => (
                <option key={eng} value={eng}>
                  {eng}
                </option>
              ))}
            </select>
            <input
              id="track-edit-engineer-input"
              type="text"
              value={editingTrack.track.soundEngineerName}
              onChange={(e) =>
                setEditingTrack({
                  ...editingTrack,
                  track: {
                    ...editingTrack.track,
                    soundEngineerName: e.target.value,
                    mixingEngineerName: e.target.value,
                  },
                })
              }
              className="w-full bg-[#F7F4FF] border border-[#F59E0B]/45 rounded-xl px-2.5 py-1.5 text-xs text-[#120A2E]"
            />
          </div>
          {!editingTrack.track.isInstrumental && editingTrack.track.category !== 'Beats & Instrumentales' && (
            <div>
              <label htmlFor="track-edit-lyricist-select" className="block text-[11px] text-[#0369A1] mb-1">
                Parolier / Auteur
              </label>
              <select
                id="track-edit-lyricist-select"
                value={
                  entityDb.lyricists.includes(editingTrack.track.lyricistName)
                    ? editingTrack.track.lyricistName
                    : ''
                }
                onChange={(e) => {
                  if (e.target.value) {
                    setEditingTrack({
                      ...editingTrack,
                      track: {
                        ...editingTrack.track,
                        lyricistName: e.target.value,
                      },
                    });
                  }
                }}
                className="w-full bg-[#F7F4FF] border border-[#35CCF0]/55 rounded-xl px-2 py-1 text-[11px] text-[#120A2E] mb-1"
              >
                <option value="">Sélectionner dans la BDD</option>
                {entityDb.lyricists.map((lyr) => (
                  <option key={lyr} value={lyr}>
                    {lyr}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={editingTrack.track.lyricistName}
                onChange={(e) =>
                  setEditingTrack({
                    ...editingTrack,
                    track: {
                      ...editingTrack.track,
                      lyricistName: e.target.value,
                    },
                  })
                }
                className="w-full bg-[#F7F4FF] border border-[#35CCF0]/55 rounded-xl px-2.5 py-1.5 text-xs text-[#120A2E]"
              />
            </div>
          )}
        </div>

        {/* Éditeur de Paroles du morceau publié (Synchronisées ou Texte Libre) */}
        {!editingTrack.track.isInstrumental && editingTrack.track.category !== 'Beats & Instrumentales' && (
          <div className="bg-[#F7F4FF] border border-[#35CCF0]/55 rounded-xl p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#0369A1]">
                Paroles du Morceau (Synchronisées [MM:SS] ou Texte Libre)
              </span>
              <button
                type="button"
                onClick={() => {
                  const template = generateStandardLyricsTemplate(editingTrack.track.title, editingTrack.track.artist);
                  setLyricsDraftText(template);
                  const parsed = parseRawLyricsInput(template, editingTrack.track.duration);
                  setEditingTrack({
                    ...editingTrack,
                    track: {
                      ...editingTrack.track,
                      lyrics: parsed,
                      hasSynchronizedLyrics: true,
                    },
                  });
                }}
                className="text-xs font-bold text-[#0284C7] hover:underline cursor-pointer"
              >
                + Modèle structuré
              </button>
            </div>
            <textarea
              rows={5}
              value={lyricsDraftText}
              onChange={(e) => {
                const rawValue = e.target.value;
                setLyricsDraftText(rawValue);
                const parsed = parseRawLyricsInput(rawValue, editingTrack.track.duration);
                setEditingTrack({
                  ...editingTrack,
                  track: {
                    ...editingTrack.track,
                    lyrics: parsed,
                    hasSynchronizedLyrics: parsed.length > 0,
                  },
                });
              }}
              placeholder="[00:15] Premier couplet...\n[00:45] [DROP] Refrain...\nOu collez le texte brut des paroles..."
              className="w-full bg-white border border-[#E6DFFF] rounded-xl p-2.5 text-xs text-[#120A2E] font-mono placeholder-[#7A829E]/50 focus:outline-none focus:border-sky-400"
            />
            <div className="flex items-center justify-between text-[10px] text-[#5E6582]">
              <span>Modifiez ou ajoutez les vers. Prise en compte immédiate au lecteur.</span>
              <span className="text-[#0D9488] font-mono">
                {(editingTrack.track.lyrics || []).length} vers enregistrés
              </span>
            </div>
          </div>
        )}

        <AnalysisReview
          analysis={
            editingTrack.track.trackAnalysis ||
            ensureTrackSurgicalAnalysis(editingTrack.track)
          }
          currentBpm={editingTrack.track.bpm}
          currentKey={editingTrack.track.musicalKey || 'A minor (8A)'}
          onConfirmBpm={(confirmedBpm) => {
            const baseAnalysis =
              editingTrack.track.trackAnalysis ||
              ensureTrackSurgicalAnalysis(editingTrack.track);
            setEditingTrack({
              ...editingTrack,
              track: {
                ...editingTrack.track,
                bpm: confirmedBpm,
                trackAnalysis: {
                  ...baseAnalysis,
                  confirmedBpm,
                  confirmedByHumanAt: new Date().toISOString(),
                  analysisStatus: 'completed',
                },
              },
            });
          }}
          onConfirmKey={(confirmedKey) => {
            const baseAnalysis =
              editingTrack.track.trackAnalysis ||
              ensureTrackSurgicalAnalysis(editingTrack.track);
            setEditingTrack({
              ...editingTrack,
              track: {
                ...editingTrack.track,
                musicalKey: confirmedKey,
                trackAnalysis: {
                  ...baseAnalysis,
                  confirmedKey,
                  confirmedByHumanAt: new Date().toISOString(),
                },
              },
            });
          }}
        />

        <div className="flex items-center justify-between gap-2 bg-[#F7F4FF] p-2.5 rounded-xl border border-[#E6DFFF]">
          <label className="px-3 py-1.5 rounded-lg bg-[#F2EEFF] text-xs font-medium text-[#120A2E] cursor-pointer">
            Changer le cover
            <input
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const uploaded = await uploadCoverFile(file, 900, 900);
                  setEditingTrack({
                    ...editingTrack,
                    track: {
                      ...editingTrack.track,
                      cover: uploaded.coverUrl,
                    },
                  });
                } catch {
                  const dataUrl = await fileToPersistentDataUrl(
                    file,
                    900,
                    900,
                    0.85
                  );
                  setEditingTrack({
                    ...editingTrack,
                    track: { ...editingTrack.track, cover: dataUrl },
                  });
                }
              }}
              className="hidden"
            />
          </label>
          {editingTrack.track.cover && (
            <button
              type="button"
              onClick={() =>
                setEditingTrack({
                  ...editingTrack,
                  track: { ...editingTrack.track, cover: '' },
                })
              }
              className="px-2.5 py-1.5 rounded-lg bg-[#FFF0F4] text-[#E0285A] text-xs"
            >
              Supprimer cover
            </button>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => setEditingTrack(null)}
            className="px-3.5 py-1.5 rounded-xl bg-[#F2EEFF] text-xs text-[#5E6582]"
          >
            Annuler
          </button>
          <button
            type="submit"
            className="px-4 py-1.5 rounded-xl bg-[#681BFF] text-white font-bold text-xs"
          >
            Enregistrer
          </button>
        </div>
      </form>
    </div>
  );
};

