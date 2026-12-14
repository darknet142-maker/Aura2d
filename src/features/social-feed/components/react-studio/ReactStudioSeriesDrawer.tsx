import React from 'react';
import { Check, Layers, Plus, PlusCircle, X } from 'lucide-react';
import { MAX_REACT_SERIES_EPISODES, type CreatorSeriesSummary } from '../../services/react-series.service';
import type { StudioSeriesLaunchContext } from '../../types/social-feed.types';

export interface ReactStudioSeriesDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  seriesEnabled: boolean;
  onToggleSeriesEnabled: (enabled: boolean) => void;
  activeSeriesContext: StudioSeriesLaunchContext | null;
  existingCreatorSeries: CreatorSeriesSummary[];
  seriesTitle: string;
  onChangeSeriesTitle: (title: string) => void;
  plannedEpisodes: number;
  onChangePlannedEpisodes: (count: number) => void;
  currentEpisodeNumber: number;
  currentEpisodeRecorded: boolean;
  currentThumbnailUrl?: string | null;
  onSelectExistingSeries: (summary: CreatorSeriesSummary) => void;
  onStartNextEpisodeSlot?: () => void;
}

/**
 * Panneau 5 de la D.A « React. » :
 * Gestion claire « Mes épisodes (X/5) » — jusqu'à 5 épisodes successifs de 30 secondes.
 */
export const ReactStudioSeriesDrawer: React.FC<ReactStudioSeriesDrawerProps> = ({
  isOpen,
  onClose,
  seriesEnabled,
  onToggleSeriesEnabled,
  activeSeriesContext,
  existingCreatorSeries,
  seriesTitle,
  onChangeSeriesTitle,
  plannedEpisodes,
  onChangePlannedEpisodes,
  currentEpisodeNumber,
  currentEpisodeRecorded,
  currentThumbnailUrl,
  onSelectExistingSeries,
  onStartNextEpisodeSlot,
}) => {
  if (!isOpen) return null;

  const safeMax = Math.min(MAX_REACT_SERIES_EPISODES, Math.max(2, plannedEpisodes));
  const completedCount = Math.min(
    MAX_REACT_SERIES_EPISODES,
    (currentEpisodeNumber - 1) + (currentEpisodeRecorded ? 1 : 0)
  );
  const slots = Array.from({ length: MAX_REACT_SERIES_EPISODES }, (_, i) => i + 1);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="React en série : mes épisodes"
      data-testid="react-studio-series-drawer"
      className="fixed inset-0 z-[180] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full max-w-md rounded-t-[26px] sm:rounded-[26px] bg-[#F2EEFF] border border-[#DBD2FA] overflow-hidden flex flex-col max-h-[88dvh] shadow-2xl">
        {/* Header */}
        <div className="px-4 pt-4 pb-3 border-b border-[#E6DFFF] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-full bg-white text-[#080A0F] flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4 text-[#EF233C]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-[#120A2E] truncate">
                Mes épisodes ({completedCount}/{MAX_REACT_SERIES_EPISODES})
              </h2>
              <p className="text-[11px] text-[#3F445C] truncate">
                Jusqu&apos;à {MAX_REACT_SERIES_EPISODES} épisodes successifs de 30 s
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la gestion des épisodes"
            className="w-9 h-9 rounded-full bg-[#F2EEFF] hover:bg-[#EAE2FF] text-[#120A2E] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5 overflow-y-auto">
          {/* Activation du mode Série */}
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#F2EEFF] border border-[#E6DFFF] p-3">
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#3F445C]">Mode React en série</p>
              <p className="text-[11px] text-[#3F445C]">
                Enchaîne jusqu&apos;à 5 parties liées de 30 secondes
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={seriesEnabled}
              data-testid="react-series-drawer-switch"
              onClick={() => onToggleSeriesEnabled(!seriesEnabled)}
              className={`w-12 h-7 rounded-full p-1 transition cursor-pointer shrink-0 ${
                seriesEnabled ? 'bg-[#E5B857]' : 'bg-[#EAE2FF]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  seriesEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Titre de la série & reprise série existante */}
          {seriesEnabled && (
            <div className="space-y-2.5">
              <input
                type="text"
                maxLength={80}
                value={seriesTitle}
                onChange={(e) => onChangeSeriesTitle(e.target.value)}
                placeholder="Nom de ta série (ex. Mon décryptage en 3 parties)"
                aria-label="Nom de la série React"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F2EEFF] border border-[#DBD2FA] text-xs font-semibold text-[#120A2E] placeholder-[#7A829E] focus:outline-none focus:border-[#22E545]"
              />

              {existingCreatorSeries.length > 0 && !activeSeriesContext && (
                <div className="space-y-1">
                  <span className="text-[10.5px] font-bold text-[#5E6582]">
                    Ou poursuivre une série existante :
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {existingCreatorSeries
                      .filter((s) => s.nextEpisodeNumber <= MAX_REACT_SERIES_EPISODES)
                      .slice(0, 4)
                      .map((s) => (
                        <button
                          key={s.seriesId}
                          type="button"
                          onClick={() => onSelectExistingSeries(s)}
                          className="px-2.5 py-1 rounded-lg bg-[#F2EEFF] hover:bg-[#22E545]/15 border border-[#E6DFFF] hover:border-[#22E545] text-[11px] font-bold text-[#120A2E] transition cursor-pointer"
                        >
                          {s.seriesTitle} · Ép. {s.nextEpisodeNumber}/{MAX_REACT_SERIES_EPISODES}
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Liste des 5 emplacements d'épisodes fidèle au Panneau 5 */}
          <div className="space-y-2">
            {slots.map((epNum) => {
              const isCompleted =
                epNum < currentEpisodeNumber ||
                (epNum === currentEpisodeNumber && currentEpisodeRecorded);
              const isCurrent = epNum === currentEpisodeNumber && !currentEpisodeRecorded;
              const isWithinPlan = epNum <= safeMax;

              return (
                <div
                  key={epNum}
                  data-testid={`react-series-slot-${epNum}`}
                  className={`rounded-2xl p-2.5 border flex items-center justify-between gap-3 transition ${
                    isCompleted || isCurrent
                      ? 'bg-[#F2EEFF] border-[#E5B857]'
                      : isWithinPlan
                        ? 'bg-[#F2EEFF] border-[#E6DFFF]'
                        : 'bg-[#F2EEFF] border-[#E6DFFF] opacity-60'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] overflow-hidden flex items-center justify-center shrink-0">
                      {isCompleted && currentThumbnailUrl ? (
                        <img
                          src={currentThumbnailUrl}
                          alt={`Épisode ${epNum}`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-xs font-black text-[#5E6582] tabular-nums">
                          {epNum}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#3F445C] truncate">
                        Épisode {epNum} — 00:30
                      </p>
                      <p className="text-[11px] text-[#3F445C] truncate">
                        {isCompleted
                          ? 'Enregistré'
                          : isCurrent
                            ? 'Prêt à enregistrer maintenant'
                            : isWithinPlan
                              ? 'Épisode prévu dans ta série'
                              : 'Optionnel (jusqu’à 5 max)'}
                      </p>
                    </div>
                  </div>

                  {isCompleted ? (
                    <span className="w-7 h-7 rounded-full bg-[#E5B857] text-[#080A0F] flex items-center justify-center shrink-0">
                      <Check className="w-4 h-4 stroke-[3]" />
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onToggleSeriesEnabled(true);
                        if (epNum > safeMax) onChangePlannedEpisodes(epNum);
                        if (isCurrent || onStartNextEpisodeSlot) {
                          onClose();
                        }
                      }}
                      aria-label={`Préparer l'épisode ${epNum}`}
                      className="w-7 h-7 rounded-full bg-[#F2EEFF] hover:bg-[#22E545] hover:text-[#051808] text-[#120A2E] flex items-center justify-center shrink-0 transition cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Bouton bas "+ Ajouter un épisode" (plafonné à 5) */}
          <button
            type="button"
            data-testid="react-series-add-episode-btn"
            disabled={safeMax >= MAX_REACT_SERIES_EPISODES && seriesEnabled}
            onClick={() => {
              onToggleSeriesEnabled(true);
              onChangePlannedEpisodes(Math.min(MAX_REACT_SERIES_EPISODES, safeMax + 1));
            }}
            className="w-full min-h-[44px] rounded-full bg-[#F2EEFF] hover:bg-[#EAE2FF] disabled:opacity-45 border border-[#DBD2FA] text-xs font-extrabold text-[#120A2E] inline-flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <PlusCircle className="w-4 h-4 text-[#B45309]" aria-hidden="true" />
            <span>
              {safeMax >= MAX_REACT_SERIES_EPISODES && seriesEnabled
                ? 'Maximum atteint (5/5 épisodes)'
                : `Ajouter un épisode (${Math.min(MAX_REACT_SERIES_EPISODES, safeMax)}/5)`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
