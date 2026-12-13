import React, { useEffect, useState } from 'react';
import {
  Check,
  Globe,
  Layers,
  Mic,
  Music2,
  PlusCircle,
  Radio,
} from 'lucide-react';
import type {
  ReactSeriesMetadata,
  SocialTargetSubject,
  StudioAudioCaptureMode,
  StudioSeriesLaunchContext,
} from '../types/social-feed.types';
import {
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
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#151109]/92 backdrop-blur-md border border-[#E5B857]/65 text-[11px] font-extrabold text-[#F5DA8D] shadow-lg max-w-[92%]"
        >
          <Layers className="w-3.5 h-3.5 text-[#E5B857] shrink-0" aria-hidden="true" />
          <span className="truncate">
            Série « {activeSeriesContext.seriesTitle} » · Ép.{' '}
            {activeSeriesContext.nextEpisodeNumber}
            {activeSeriesContext.plannedTotalEpisodes
              ? ` / ${activeSeriesContext.plannedTotalEpisodes}`
              : ''}
          </span>
        </div>
      )}

      {!isRecording ? (
        <>
          <div className="inline-flex items-center p-1 rounded-full bg-[#07090E]/82 backdrop-blur-xl border border-white/15 shadow-lg">
            <button
              type="button"
              onClick={() => onChangeCaptureMode('DROP_MUSIC_30S')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                captureMode === 'DROP_MUSIC_30S'
                  ? 'bg-[#DE1B34] text-white'
                  : 'text-[#A3A9BA] hover:text-white'
              }`}
            >
              <Music2 className="w-3 h-3 shrink-0" />
              <span>Studio Live (Voix + Son)</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeCaptureMode('VOICE_OPINION_NO_MUSIC')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                captureMode === 'VOICE_OPINION_NO_MUSIC'
                  ? 'bg-amber-400 text-[#080A0F]'
                  : 'text-[#A3A9BA] hover:text-white'
              }`}
            >
              <Mic className="w-3 h-3 shrink-0" />
              <span>Micro seul</span>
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
              ariaLabel="Choisir la chanson ou le projet pour la vidéo"
              catalogueLookup={catalogueLookup}
            />
          ) : (
            <span className="max-w-[90%] px-3 py-1 rounded-full bg-[#07090E]/75 border border-white/15 text-[11px] font-medium text-[#F8FAFC] truncate">
              {activeTarget.title}
            </span>
          )}
        </>
      ) : (
        captureMode === 'VOICE_OPINION_NO_MUSIC' && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#07090E]/80 backdrop-blur-md border border-amber-400/40">
            <Mic className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="text-[10px] font-mono font-bold text-amber-300">MICRO ACTIF</span>
            <div className="w-20 h-2 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-emerald-400 transition-all duration-75"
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
  onPublishToDrop: (options: {
    caption: string;
    publishToStatus: boolean;
    publishToFeed: boolean;
    series?: ReactSeriesMetadata;
    continueNextEpisode?: boolean;
  }) => Promise<boolean | void> | boolean | void;
}

const PLANNED_EPISODE_CHOICES: Array<number | null> = [null, 2, 3, 4, 5, 6];

export const TrendStudioInAppPublishPanel: React.FC<TrendStudioInAppPublishPanelProps> = ({
  activeTarget,
  captureMode,
  currentUserId = 'usr',
  activeSeriesContext = null,
  existingCreatorSeries = [],
  onPublishToDrop,
}) => {
  const [caption, setCaption] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [publishedToStatus, setPublishedToStatus] = useState(false);
  const [publishedToFeed, setPublishedToFeed] = useState(false);

  // Mode Série Réact multi-épisodes (30s par épisode)
  const [seriesEnabled, setSeriesEnabled] = useState<boolean>(Boolean(activeSeriesContext));
  const [seriesMode, setSeriesMode] = useState<'NEW' | 'APPEND'>(
    activeSeriesContext ? 'APPEND' : 'NEW'
  );
  const [selectedExistingSeriesId, setSelectedExistingSeriesId] = useState<string>(
    activeSeriesContext?.seriesId || existingCreatorSeries[0]?.seriesId || ''
  );
  const [newSeriesTitle, setNewSeriesTitle] = useState<string>(
    activeSeriesContext?.seriesTitle || `Décryptage ${activeTarget.title}`
  );
  const [plannedTotal, setPlannedTotal] = useState<number | null>(
    activeSeriesContext?.plannedTotalEpisodes ?? 3
  );
  const [episodeTitle, setEpisodeTitle] = useState<string>('');

  useEffect(() => {
    if (activeSeriesContext) {
      setSeriesEnabled(true);
      setSeriesMode('APPEND');
      setSelectedExistingSeriesId(activeSeriesContext.seriesId);
      setNewSeriesTitle(activeSeriesContext.seriesTitle);
      setPlannedTotal(activeSeriesContext.plannedTotalEpisodes ?? null);
    }
  }, [activeSeriesContext]);

  const resolvedSeriesDraft = (): ReactSeriesMetadata | undefined => {
    if (!seriesEnabled) return undefined;

    if (seriesMode === 'APPEND') {
      if (activeSeriesContext && selectedExistingSeriesId === activeSeriesContext.seriesId) {
        return {
          seriesId: activeSeriesContext.seriesId,
          seriesTitle: activeSeriesContext.seriesTitle,
          episodeNumber: activeSeriesContext.nextEpisodeNumber,
          plannedTotalEpisodes: activeSeriesContext.plannedTotalEpisodes ?? null,
          ...(episodeTitle.trim() ? { episodeTitle: episodeTitle.trim() } : {}),
        };
      }
      const existing = existingCreatorSeries.find(
        (s) => s.seriesId === selectedExistingSeriesId
      );
      if (existing) {
        return {
          seriesId: existing.seriesId,
          seriesTitle: existing.seriesTitle,
          episodeNumber: existing.nextEpisodeNumber,
          plannedTotalEpisodes: existing.plannedTotalEpisodes,
          ...(episodeTitle.trim() ? { episodeTitle: episodeTitle.trim() } : {}),
        };
      }
    }

    const cleanTitle = newSeriesTitle.trim() || `Série ${activeTarget.title}`;
    return {
      seriesId: generateNewSeriesId(currentUserId),
      seriesTitle: cleanTitle,
      episodeNumber: 1,
      plannedTotalEpisodes: plannedTotal,
      ...(episodeTitle.trim() ? { episodeTitle: episodeTitle.trim() } : {}),
    };
  };

  const previewSeriesMeta = seriesEnabled ? resolvedSeriesDraft() : undefined;
  const canAppendExisting = Boolean(activeSeriesContext || existingCreatorSeries.length > 0);

  const triggerPublish = async (toFeed: boolean, continueNextEpisode = false) => {
    if (isSubmitting) return;
    if (!continueNextEpisode && toFeed && publishedToFeed) return;
    if (!continueNextEpisode && !toFeed && publishedToStatus) return;
    setIsSubmitting(true);
    try {
      const series = resolvedSeriesDraft();
      const ok = await onPublishToDrop({
        caption,
        publishToStatus: true,
        publishToFeed: toFeed || Boolean(series) || continueNextEpisode,
        series,
        continueNextEpisode,
      });
      if (ok !== false) {
        if (continueNextEpisode) {
          setCaption('');
          setEpisodeTitle('');
          setPublishedToStatus(false);
          setPublishedToFeed(false);
        } else {
          setPublishedToStatus(true);
          if (toFeed || series) setPublishedToFeed(true);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl bg-[#0D1017]/95 border border-white/20 p-3 space-y-2.5 shadow-xl">
      {/* Interrupteur Mode Série Réact (Multi-épisodes 30s) */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          data-testid="studio-series-mode-toggle"
          aria-pressed={seriesEnabled}
          onClick={() => setSeriesEnabled((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
            seriesEnabled
              ? 'bg-[#E5B857]/18 border-[#E5B857] text-[#F5DA8D]'
              : 'bg-white/[0.05] border-white/15 text-[#CBD5E1] hover:text-white'
          }`}
        >
          <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Mode Série (Épisodes 30s)</span>
        </button>

        {previewSeriesMeta && (
          <span
            data-testid="studio-series-episode-badge"
            className="px-2 py-0.5 rounded-full bg-[#E5B857] text-[#090A0E] text-[10px] font-black tracking-wide shrink-0"
          >
            ÉP. {previewSeriesMeta.episodeNumber}
            {previewSeriesMeta.plannedTotalEpisodes
              ? ` / ${previewSeriesMeta.plannedTotalEpisodes}`
              : ''}
          </span>
        )}
      </div>

      {/* Configuration de la Série si activée */}
      {seriesEnabled && (
        <div
          data-testid="studio-series-config-panel"
          className="rounded-xl bg-[#080A10] border border-[#E5B857]/30 p-2.5 space-y-2"
        >
          {canAppendExisting && (
            <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setSeriesMode('NEW')}
                className={`py-1 rounded-md text-[10.5px] font-bold transition cursor-pointer ${
                  seriesMode === 'NEW'
                    ? 'bg-[#E5B857] text-[#090A0E]'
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
                    ? 'bg-[#E5B857] text-[#090A0E]'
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
              className="w-full bg-[#111522] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white focus:outline-none focus:border-[#E5B857]"
            >
              {activeSeriesContext &&
                !existingCreatorSeries.some(
                  (s) => s.seriesId === activeSeriesContext.seriesId
                ) && (
                  <option value={activeSeriesContext.seriesId}>
                    {activeSeriesContext.seriesTitle} → Ép. {activeSeriesContext.nextEpisodeNumber}
                  </option>
                )}
              {existingCreatorSeries.map((s) => (
                <option key={s.seriesId} value={s.seriesId}>
                  {s.seriesTitle} → Ép. {s.nextEpisodeNumber}
                  {s.plannedTotalEpisodes ? ` / ${s.plannedTotalEpisodes}` : ''}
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
                placeholder="Titre de votre série (ex: Décryptage AKALEZE)"
                aria-label="Titre de la série"
                className="w-full bg-[#111522] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-[#6B7285] focus:outline-none focus:border-[#E5B857]"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] text-[#94A3B8] shrink-0">Épisodes prévus :</span>
                <div className="flex items-center gap-1 flex-wrap justify-end">
                  {PLANNED_EPISODE_CHOICES.map((n) => (
                    <button
                      key={String(n)}
                      type="button"
                      onClick={() => setPlannedTotal(n)}
                      className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold cursor-pointer ${
                        plannedTotal === n
                          ? 'bg-[#E5B857] text-[#090A0E]'
                          : 'bg-white/10 text-[#CBD5E1] hover:text-white'
                      }`}
                    >
                      {n === null ? 'Libre' : `${n}`}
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
            placeholder={`Titre de l’épisode ${previewSeriesMeta?.episodeNumber ?? 1} (ex: L’intro, Le Drop, Ma note…)`}
            aria-label="Titre court de l'épisode"
            className="w-full bg-[#111522] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-[#6B7285] focus:outline-none focus:border-[#E5B857]"
          />
        </div>
      )}

      <input
        type="text"
        value={caption}
        onChange={(e) => setCaption(e.target.value)}
        placeholder={
          seriesEnabled
            ? `Légende de l’épisode ${previewSeriesMeta?.episodeNumber ?? 1}…`
            : captureMode === 'VOICE_OPINION_NO_MUSIC'
              ? `Votre avis sur ${activeTarget.title}...`
              : `Ajouter une légende à votre statut...`
        }
        className="w-full bg-[#07090E]/75 border border-white/15 rounded-xl px-3 py-1.5 text-xs text-[#F8FAFC] placeholder-[#A3A9BA]/70 focus:outline-none focus:border-amber-400"
      />

      {seriesEnabled && previewSeriesMeta ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="studio-publish-and-next-episode-btn"
            disabled={isSubmitting}
            onClick={() => void triggerPublish(true, true)}
            className="py-2.5 px-3 rounded-xl bg-[linear-gradient(180deg,#F5DA8D_0%,#D9A546_55%,#B8842A_100%)] hover:brightness-105 disabled:opacity-60 text-[#090A0E] text-[11.5px] font-black flex items-center justify-center gap-1.5 transition cursor-pointer shadow-lg"
          >
            <PlusCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              Publier + Tourner Ép. {previewSeriesMeta.episodeNumber + 1}
            </span>
          </button>
          <button
            type="button"
            disabled={isSubmitting || publishedToFeed}
            onClick={() => void triggerPublish(true, false)}
            className="py-2.5 px-3 rounded-xl bg-[#DE1B34] hover:bg-[#f02842] disabled:opacity-60 text-white text-[11.5px] font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            {publishedToFeed ? (
              <Check className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Globe className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">
              {publishedToFeed
                ? `Ép. ${previewSeriesMeta.episodeNumber} publié`
                : `Publier Ép. ${previewSeriesMeta.episodeNumber} & Terminer`}
            </span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={isSubmitting || publishedToStatus}
            onClick={() => void triggerPublish(false)}
            className="py-2 px-2.5 rounded-xl bg-[#DE1B34] hover:bg-[#f02842] disabled:opacity-60 text-white text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            {publishedToStatus ? (
              <Check className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Radio className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">
              {publishedToStatus ? 'Publié en statut' : 'Publier en statut'}
            </span>
          </button>
          <button
            type="button"
            disabled={isSubmitting || publishedToFeed}
            onClick={() => void triggerPublish(true)}
            className="py-2 px-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#080A0F] text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            {publishedToFeed ? (
              <Check className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Globe className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">
              {publishedToFeed ? 'Publié partout' : 'Statut + Fil'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
