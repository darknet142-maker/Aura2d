import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Globe,
  Layers,
  Mic,
  Music2,
  PlusCircle,
  Send,
} from 'lucide-react';
import type {
  ReactPublishDestination,
  ReactSeriesMetadata,
  SocialTargetSubject,
  StudioAudioCaptureMode,
  StudioSeriesLaunchContext,
} from '../types/social-feed.types';
import {
  MAX_REACT_SERIES_EPISODES,
  generateNewSeriesId,
  type CreatorSeriesSummary,
} from '../services/react-series.service';
import { StudioSearchableTargetDropdown } from './StudioSearchableTargetDropdown';
import type { TargetAudioLookupItem } from '../hooks/useTargetDropAudioPreview';

export interface TrendStudioCaptureModeSelectorProps {
  captureMode: StudioAudioCaptureMode;
  onChangeCaptureMode: (mode: StudioAudioCaptureMode) => void;
  activeTarget: SocialTargetSubject;
  availableTargets?: SocialTargetSubject[];
  onChangeTarget?: (target: SocialTargetSubject) => void;
  onPreviewTargetDrop?: (target: SocialTargetSubject) => void;
  previewingKey?: string | null;
  isRecording: boolean;
  micLevel01: number;
  catalogueLookup?: TargetAudioLookupItem[];
  activeSeriesContext?: StudioSeriesLaunchContext | null;
}

export const TrendStudioCaptureModeSelector: React.FC<TrendStudioCaptureModeSelectorProps> = ({
  captureMode,
  onChangeCaptureMode,
  activeTarget,
  availableTargets = [],
  onChangeTarget,
  onPreviewTargetDrop,
  previewingKey,
  isRecording,
  micLevel01,
  catalogueLookup,
  activeSeriesContext,
}) => {
  return (
    <div className="absolute top-14 inset-x-3 z-30 flex flex-col items-center gap-2 pointer-events-auto">
      {activeSeriesContext && (
        <div
          data-testid="studio-active-series-hud-pill"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0C140E]/92 backdrop-blur-md border border-[#22E545]/60 text-[11px] font-extrabold text-[#6BF27E] max-w-[92%]"
        >
          <Layers className="w-3.5 h-3.5 text-[#22E545] shrink-0" aria-hidden="true" />
          <span className="truncate">
            Série « {activeSeriesContext.seriesTitle} » · Ép.{' '}
            {activeSeriesContext.nextEpisodeNumber}
            {activeSeriesContext.plannedTotalEpisodes
              ? ` / ${Math.min(MAX_REACT_SERIES_EPISODES, activeSeriesContext.plannedTotalEpisodes)}`
              : ` / ${MAX_REACT_SERIES_EPISODES}`}
          </span>
        </div>
      )}

      {!isRecording ? (
        <>
          <div className="inline-flex items-center p-1 rounded-full bg-[#0A0C10]/85 backdrop-blur-xl border border-white/15">
            <button
              type="button"
              onClick={() => onChangeCaptureMode('DROP_MUSIC_30S')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                captureMode === 'DROP_MUSIC_30S'
                  ? 'bg-[#22E545] text-[#051808]'
                  : 'text-[#A3A9BA] hover:text-white'
              }`}
            >
              <Music2 className="w-3 h-3 shrink-0" />
              <span>Voix + Musique</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeCaptureMode('VOICE_OPINION_NO_MUSIC')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                captureMode === 'VOICE_OPINION_NO_MUSIC'
                  ? 'bg-white text-[#0A0C10]'
                  : 'text-[#A3A9BA] hover:text-white'
              }`}
            >
              <Mic className="w-3 h-3 shrink-0" />
              <span>Voix seule</span>
            </button>
          </div>

          {availableTargets.length > 1 && onChangeTarget ? (
            <StudioSearchableTargetDropdown
              selectedTarget={activeTarget}
              options={availableTargets}
              onSelectTarget={onChangeTarget}
              onPreviewTargetDrop={onPreviewTargetDrop}
              previewingKey={previewingKey}
              variant="studio-glass"
              ariaLabel="Choisir la chanson ou le sujet pour le React"
              catalogueLookup={catalogueLookup}
            />
          ) : (
            <span className="max-w-[90%] px-3 py-1 rounded-full bg-[#0A0C10]/75 border border-white/15 text-[11px] font-medium text-[#F8FAFC] truncate">
              {activeTarget.title}
            </span>
          )}
        </>
      ) : (
        captureMode === 'VOICE_OPINION_NO_MUSIC' && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#0A0C10]/85 backdrop-blur-md border border-[#22E545]/45">
            <Mic className="w-3.5 h-3.5 text-[#22E545] shrink-0" />
            <span className="text-[10px] font-mono font-bold text-[#6BF27E]">MICRO ACTIF</span>
            <div className="w-20 h-2 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-[#22E545] transition-all duration-75"
                style={{ width: `${Math.max(8, Math.round(micLevel01 * 100))}%` }}
              />
            </div>
          </div>
        )
      )}
    </div>
  );
};

export interface TrendStudioInAppPublishPanelProps {
  activeTarget: SocialTargetSubject;
  captureMode: StudioAudioCaptureMode;
  durationSec: number;
  currentUserId?: string;
  activeSeriesContext?: StudioSeriesLaunchContext | null;
  existingCreatorSeries?: CreatorSeriesSummary[];
  initialSeriesEnabled?: boolean;
  initialSeriesTitle?: string;
  initialPlannedTotal?: number;
  onPublishToDrop: (options: {
    caption: string;
    publishToStatus: boolean;
    publishToFeed: boolean;
    destination: ReactPublishDestination;
    series?: ReactSeriesMetadata;
    continueNextEpisode?: boolean;
  }) => Promise<boolean | void> | boolean | void;
}

const PLANNED_EPISODE_CHOICES: number[] = [2, 3, 4, 5];

export const TrendStudioInAppPublishPanel: React.FC<TrendStudioInAppPublishPanelProps> = ({
  activeTarget,
  captureMode,
  currentUserId = 'usr',
  activeSeriesContext = null,
  existingCreatorSeries = [],
  initialSeriesEnabled = false,
  initialSeriesTitle,
  initialPlannedTotal = 3,
  onPublishToDrop,
}) => {
  const [caption, setCaption] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasPublishedOnce, setHasPublishedOnce] = useState(false);

  // Destination explicite : par défaut "Uniquement dans React" (sans forcer le Statut 4h)
  const [destination, setDestination] = useState<ReactPublishDestination>('REACT_ONLY');

  // Mode Série React multi-épisodes (30s par épisode, jusqu'à 5 épisodes max)
  const [seriesEnabled, setSeriesEnabled] = useState<boolean>(
    Boolean(activeSeriesContext) || initialSeriesEnabled
  );
  const [seriesMode, setSeriesMode] = useState<'NEW' | 'APPEND'>(
    activeSeriesContext ? 'APPEND' : 'NEW'
  );
  const [selectedExistingSeriesId, setSelectedExistingSeriesId] = useState<string>(
    activeSeriesContext?.seriesId || existingCreatorSeries[0]?.seriesId || ''
  );
  const [newSeriesTitle, setNewSeriesTitle] = useState<string>(
    initialSeriesTitle || activeSeriesContext?.seriesTitle || `Série ${activeTarget.title}`
  );
  const [plannedTotal, setPlannedTotal] = useState<number>(
    Math.min(
      MAX_REACT_SERIES_EPISODES,
      Math.max(2, activeSeriesContext?.plannedTotalEpisodes ?? initialPlannedTotal)
    )
  );
  const [episodeTitle, setEpisodeTitle] = useState<string>('');

  useEffect(() => {
    if (activeSeriesContext) {
      setSeriesEnabled(true);
      setSeriesMode('APPEND');
      setSelectedExistingSeriesId(activeSeriesContext.seriesId);
      setNewSeriesTitle(activeSeriesContext.seriesTitle);
      setPlannedTotal(
        Math.min(
          MAX_REACT_SERIES_EPISODES,
          Math.max(2, activeSeriesContext.plannedTotalEpisodes ?? MAX_REACT_SERIES_EPISODES)
        )
      );
    }
  }, [activeSeriesContext]);

  const resolvedSeriesDraft = (): ReactSeriesMetadata | undefined => {
    if (!seriesEnabled) return undefined;

    if (seriesMode === 'APPEND') {
      if (activeSeriesContext && selectedExistingSeriesId === activeSeriesContext.seriesId) {
        const epNum = Math.min(MAX_REACT_SERIES_EPISODES, activeSeriesContext.nextEpisodeNumber);
        const capPlanned = activeSeriesContext.plannedTotalEpisodes
          ? Math.min(MAX_REACT_SERIES_EPISODES, Math.max(epNum, activeSeriesContext.plannedTotalEpisodes))
          : MAX_REACT_SERIES_EPISODES;
        return {
          seriesId: activeSeriesContext.seriesId,
          seriesTitle: activeSeriesContext.seriesTitle,
          episodeNumber: epNum,
          plannedTotalEpisodes: capPlanned,
          ...(episodeTitle.trim() ? { episodeTitle: episodeTitle.trim() } : {}),
        };
      }
      const existing = existingCreatorSeries.find(
        (s) => s.seriesId === selectedExistingSeriesId
      );
      if (existing) {
        const epNum = Math.min(MAX_REACT_SERIES_EPISODES, existing.nextEpisodeNumber);
        return {
          seriesId: existing.seriesId,
          seriesTitle: existing.seriesTitle,
          episodeNumber: epNum,
          plannedTotalEpisodes: Math.min(
            MAX_REACT_SERIES_EPISODES,
            Math.max(epNum, existing.plannedTotalEpisodes ?? MAX_REACT_SERIES_EPISODES)
          ),
          ...(episodeTitle.trim() ? { episodeTitle: episodeTitle.trim() } : {}),
        };
      }
    }

    const cleanTitle = newSeriesTitle.trim() || `Série ${activeTarget.title}`;
    return {
      seriesId: generateNewSeriesId(currentUserId),
      seriesTitle: cleanTitle,
      episodeNumber: 1,
      plannedTotalEpisodes: Math.min(MAX_REACT_SERIES_EPISODES, Math.max(2, plannedTotal)),
      ...(episodeTitle.trim() ? { episodeTitle: episodeTitle.trim() } : {}),
    };
  };

  const previewSeriesMeta = seriesEnabled ? resolvedSeriesDraft() : undefined;
  const canAppendExisting = Boolean(
    activeSeriesContext ||
      existingCreatorSeries.some((s) => s.nextEpisodeNumber <= MAX_REACT_SERIES_EPISODES)
  );
  const canRecordNextEpisode = Boolean(
    previewSeriesMeta && previewSeriesMeta.episodeNumber < MAX_REACT_SERIES_EPISODES
  );

  const triggerPublish = async (
    forcedDestination?: ReactPublishDestination,
    continueNextEpisode = false
  ) => {
    if (isSubmitting) return;
    if (!continueNextEpisode && hasPublishedOnce) return;

    const series = resolvedSeriesDraft();
    const effectiveDest: ReactPublishDestination =
      series || continueNextEpisode
        ? (forcedDestination ?? destination) === 'STATUS_ONLY'
          ? 'REACT_ONLY'
          : (forcedDestination ?? destination)
        : (forcedDestination ?? destination);

    const publishToFeed = effectiveDest === 'REACT_ONLY' || effectiveDest === 'REACT_AND_STATUS';
    const publishToStatus = effectiveDest === 'STATUS_ONLY' || effectiveDest === 'REACT_AND_STATUS';

    setIsSubmitting(true);
    try {
      const ok = await onPublishToDrop({
        caption,
        publishToStatus,
        publishToFeed,
        destination: effectiveDest,
        series,
        continueNextEpisode,
      });
      if (ok !== false) {
        if (continueNextEpisode) {
          setCaption('');
          setEpisodeTitle('');
          setHasPublishedOnce(false);
        } else {
          setHasPublishedOnce(true);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const destinationChoices: Array<{
    id: ReactPublishDestination;
    label: string;
    icon: React.ReactNode;
    disabled?: boolean;
  }> = [
    {
      id: 'REACT_ONLY',
      label: 'React uniquement',
      icon: <Send className="w-3 h-3 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'REACT_AND_STATUS',
      label: 'React + Statut 4h',
      icon: <Globe className="w-3 h-3 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'STATUS_ONLY',
      label: 'Statut 4h seul',
      icon: <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />,
      disabled: seriesEnabled,
    },
  ];

  return (
    <div className="rounded-2xl bg-[#11141A] border border-white/[0.12] p-3 space-y-2.5">
      {/* 1. Destination de publication (inclut "React uniquement" sans forcer le Statut) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-bold text-[#9CA3B8]">
            Où publier ce React ?
          </span>
          <button
            type="button"
            data-testid="studio-series-mode-toggle"
            aria-pressed={seriesEnabled}
            onClick={() => {
              setSeriesEnabled((v) => {
                const next = !v;
                if (next && destination === 'STATUS_ONLY') setDestination('REACT_ONLY');
                return next;
              });
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold border transition cursor-pointer ${
              seriesEnabled
                ? 'bg-[#22E545]/18 border-[#22E545] text-[#6BF27E]'
                : 'bg-white/[0.05] border-white/12 text-[#CBD5E1] hover:text-white'
            }`}
          >
            <Layers className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Série (max 5 ép.)</span>
          </button>
        </div>

        <div
          role="radiogroup"
          aria-label="Destination de publication du React"
          className="grid grid-cols-3 gap-1.5"
        >
          {destinationChoices.map((choice) => {
            const active =
              (seriesEnabled && destination === 'STATUS_ONLY' ? 'REACT_ONLY' : destination) ===
              choice.id;
            return (
              <button
                key={choice.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={choice.disabled}
                data-testid={
                  choice.id === 'REACT_ONLY'
                    ? 'studio-dest-react-only'
                    : choice.id === 'REACT_AND_STATUS'
                      ? 'studio-dest-react-and-status'
                      : 'studio-dest-status-only'
                }
                onClick={() => setDestination(choice.id)}
                className={`min-h-[36px] px-2 rounded-xl text-[10.5px] font-extrabold border inline-flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                  active
                    ? 'bg-[#122216] border-[#22E545] text-[#6BF27E]'
                    : 'bg-[#171A22] border-white/[0.08] text-[#A3A9BA] hover:text-white'
                }`}
              >
                {choice.icon}
                <span className="truncate">{choice.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Configuration de la Série (si activée — jusqu'à 5 épisodes) */}
      {seriesEnabled && previewSeriesMeta && (
        <div
          data-testid="studio-series-config-panel"
          className="rounded-xl bg-[#0B0D12] border border-[#22E545]/35 p-2.5 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold text-white truncate">
              Configuration de ta série React
            </span>
            <span
              data-testid="studio-series-episode-badge"
              className="px-2 py-0.5 rounded-full bg-[#22E545] text-[#051808] text-[10px] font-black tracking-wide shrink-0"
            >
              ÉP. {previewSeriesMeta.episodeNumber} /{' '}
              {previewSeriesMeta.plannedTotalEpisodes || MAX_REACT_SERIES_EPISODES}
            </span>
          </div>

          {canAppendExisting && (
            <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setSeriesMode('NEW')}
                className={`py-1 rounded-md text-[10.5px] font-bold transition cursor-pointer ${
                  seriesMode === 'NEW'
                    ? 'bg-[#22E545] text-[#051808]'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                Nouvelle série
              </button>
              <button
                type="button"
                onClick={() => {
                  setSeriesMode('APPEND');
                  if (!selectedExistingSeriesId) {
                    setSelectedExistingSeriesId(
                      activeSeriesContext?.seriesId || existingCreatorSeries[0]?.seriesId || ''
                    );
                  }
                }}
                className={`py-1 rounded-md text-[10.5px] font-bold transition cursor-pointer ${
                  seriesMode === 'APPEND'
                    ? 'bg-[#22E545] text-[#051808]'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                Suite d’une série
              </button>
            </div>
          )}

          {seriesMode === 'APPEND' && canAppendExisting ? (
            <select
              aria-label="Choisir la série à poursuivre"
              value={selectedExistingSeriesId}
              onChange={(e) => setSelectedExistingSeriesId(e.target.value)}
              className="w-full bg-[#151820] border border-white/12 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white focus:outline-none focus:border-[#22E545]"
            >
              {activeSeriesContext &&
                !existingCreatorSeries.some(
                  (s) => s.seriesId === activeSeriesContext.seriesId
                ) && (
                  <option value={activeSeriesContext.seriesId}>
                    {activeSeriesContext.seriesTitle} → Ép. {activeSeriesContext.nextEpisodeNumber}
                  </option>
                )}
              {existingCreatorSeries
                .filter((s) => s.nextEpisodeNumber <= MAX_REACT_SERIES_EPISODES)
                .map((s) => (
                  <option key={s.seriesId} value={s.seriesId}>
                    {s.seriesTitle} → Ép. {s.nextEpisodeNumber} /{' '}
                    {Math.min(
                      MAX_REACT_SERIES_EPISODES,
                      s.plannedTotalEpisodes ?? MAX_REACT_SERIES_EPISODES
                    )}
                  </option>
                ))}
            </select>
          ) : (
            <>
              <input
                type="text"
                maxLength={80}
                value={newSeriesTitle}
                onChange={(e) => setNewSeriesTitle(e.target.value)}
                placeholder="Titre de votre série (ex: Mon avis sur AKALEZE)"
                aria-label="Titre de la série"
                className="w-full bg-[#151820] border border-white/12 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-[#7C8496] focus:outline-none focus:border-[#22E545]"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] text-[#94A3B8] shrink-0">
                  Épisodes (max 5) :
                </span>
                <div className="flex items-center gap-1">
                  {PLANNED_EPISODE_CHOICES.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPlannedTotal(n)}
                      className={`w-7 h-7 rounded-lg text-[11px] font-black cursor-pointer transition ${
                        plannedTotal === n
                          ? 'bg-[#22E545] text-[#051808]'
                          : 'bg-white/[0.08] text-[#CBD5E1] hover:text-white'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <input
            type="text"
            maxLength={72}
            value={episodeTitle}
            onChange={(e) => setEpisodeTitle(e.target.value)}
            placeholder={`Titre de l’épisode ${previewSeriesMeta.episodeNumber} (optionnel)`}
            aria-label="Titre court de l'épisode"
            className="w-full bg-[#151820] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-[#7C8496] focus:outline-none focus:border-[#22E545]"
          />
        </div>
      )}

      {/* 3. Légende */}
      <input
        type="text"
        value={caption}
        onChange={(e) => setCaption(e.target.value)}
        placeholder={
          seriesEnabled && previewSeriesMeta
            ? `Légende de l’épisode ${previewSeriesMeta.episodeNumber}…`
            : captureMode === 'VOICE_OPINION_NO_MUSIC'
              ? `Ton avis sur ${activeTarget.title}...`
              : `Ajoute une légende ou un #hashtag à ton React...`
        }
        className="w-full bg-[#0A0C10] border border-white/12 rounded-xl px-3 py-2 text-xs text-white placeholder-[#7C8496] focus:outline-none focus:border-[#22E545]"
      />

      {/* 4. Boutons d'action de publication */}
      {seriesEnabled && previewSeriesMeta ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {canRecordNextEpisode && (
            <button
              type="button"
              data-testid="studio-publish-and-next-episode-btn"
              disabled={isSubmitting}
              onClick={() => void triggerPublish(undefined, true)}
              className="min-h-[44px] py-2 px-3 rounded-full bg-[linear-gradient(180deg,#52F464_0%,#22E545_65%,#19BF37_100%)] hover:brightness-105 disabled:opacity-60 text-[#051808] text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <PlusCircle className="w-4 h-4 shrink-0" />
              <span className="truncate">
                Publier + Ép. {previewSeriesMeta.episodeNumber + 1}
              </span>
            </button>
          )}
          <button
            type="button"
            data-testid="studio-publish-react-primary-btn"
            disabled={isSubmitting || hasPublishedOnce}
            onClick={() => void triggerPublish(undefined, false)}
            className={`min-h-[44px] py-2 px-3 rounded-full ${
              canRecordNextEpisode
                ? 'bg-[#1D212B] hover:bg-[#272D3B] border border-white/15 text-white'
                : 'sm:col-span-2 bg-[linear-gradient(180deg,#52F464_0%,#22E545_65%,#19BF37_100%)] text-[#051808]'
            } disabled:opacity-60 text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer`}
          >
            {hasPublishedOnce ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <Send className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">
              {hasPublishedOnce
                ? `Ép. ${previewSeriesMeta.episodeNumber} publié`
                : `Publier Ép. ${previewSeriesMeta.episodeNumber} & Terminer`}
            </span>
          </button>
        </div>
      ) : (
        <button
          type="button"
          data-testid="studio-publish-react-primary-btn"
          disabled={isSubmitting || hasPublishedOnce}
          onClick={() => void triggerPublish(destination, false)}
          className="w-full min-h-[46px] px-4 rounded-full bg-[linear-gradient(180deg,#52F464_0%,#22E545_65%,#19BF37_100%)] hover:brightness-105 disabled:opacity-60 text-[#051808] text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer"
        >
          {hasPublishedOnce ? (
            <>
              <Check className="w-4 h-4 stroke-[3] shrink-0" />
              <span>React publié !</span>
            </>
          ) : (
            <>
              <Send className="w-4 h-4 shrink-0" />
              <span>
                {destination === 'REACT_ONLY'
                  ? 'Publier uniquement dans React'
                  : destination === 'STATUS_ONLY'
                    ? 'Publier en Statut 4h'
                    : 'Publier dans React + Statut 4h'}
              </span>
            </>
          )}
        </button>
      )}
    </div>
  );
};
