import React, { useCallback, useRef, useState } from 'react';
import { AdminUploadWizard } from '../backoffice/components/AdminUploadWizard';
import { EchoJayLoudnessConsole } from '../backoffice/components/spaces/studio/EchoJayLoudnessConsole';
import { SpectrumWaveformCard } from '../backoffice/components/spaces/studio/SpectrumWaveformCard';
import { useAdminUploadController } from '../backoffice/hooks/useAdminUploadController';
import type { AdminMainTabId } from '../backoffice/backoffice.types';
import type { AlbumNode, EntityDatabase, Track } from '../../shared/types/domain.types';

const DEFAULT_PARTNER_CATEGORIES = [
  'Ntcham',
  'Afrobeat',
  'Afro-Pop',
  'Rap / Hip-Hop',
  'Afro-Trap',
  'R&B / Soul',
  'Rumba / Bikutsi',
  'Gospel',
  'Amapiano',
  'Beats & Instrumentales',
];

export interface PartnerAssistedUploadWorkspaceProps {
  partnerToken: string;
  entityName: string;
  entityType: 'ARTIST' | 'LABEL' | 'RECORD_HOUSE';
  existingTracks: {
    id: string;
    title: string;
    artist: string;
    album: string;
    category: string;
    labelName: string;
    cover: string;
    duration: number;
    dropStart: number;
    dropDuration: number;
    bpm: number;
    dropContentId: string;
  }[];
  onSubmitted: () => void | Promise<void>;
}

/**
 * Réutilise TEXTUELLEMENT le même module assisté 4 étapes que le Studio Admin DROP :
 * Console Loudness EBU R128 + Spectre Waveform + Assistant Upload (Calage Drop, Analyse BPM/Tonalité,
 * Détection doublon Content ID, Crédits Studio BUGADA & Aperçu complet).
 */
export const PartnerAssistedUploadWorkspace: React.FC<PartnerAssistedUploadWorkspaceProps> = ({
  partnerToken,
  entityName,
  entityType,
  existingTracks,
  onSubmitted,
}) => {
  const [categories, setCategories] = useState<string[]>(DEFAULT_PARTNER_CATEGORIES);
  const [catalogue, setCatalogue] = useState<AlbumNode[]>([]);
  const [, setAlbumIdx] = useState<number>(0);
  const [, setTrackIdx] = useState<number>(0);
  const [, setIsDropMode] = useState<boolean>(true);
  const [, setCurrentTime] = useState<number>(0);
  const [, setAdminMainTab] = useState<AdminMainTabId>('UPLOAD');
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [, setIsPlaying] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [entityDb, setEntityDb] = useState<EntityDatabase>(() => ({
    artists: Array.from(
      new Set([
        ...(entityType === 'ARTIST' ? [entityName] : []),
        ...existingTracks.map((t) => t.artist).filter(Boolean),
      ])
    ),
    labels: Array.from(
      new Set([entityName, ...existingTracks.map((t) => t.labelName).filter(Boolean)])
    ),
    beatmakers: [],
    engineers: [],
    lyricists: [],
  }));

  const [inlineNewEntityField, setInlineNewEntityField] = useState<string | null>(null);
  const [inlineNewEntityValue, setInlineNewEntityValue] = useState<string>('');

  const uploadPreviewAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const loudnessNormGainRef = useRef<GainNode | null>(null);
  const stepCounterRef = useRef<number>(0);

  const handleRegisterEntityInDb = useCallback(
    (role: keyof EntityDatabase, rawNames: string) => {
      const parsed = rawNames
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean);
      if (parsed.length === 0) return;
      setEntityDb((prev) => ({
        ...prev,
        [role]: Array.from(new Set([...(prev[role] || []), ...parsed])),
      }));
    },
    []
  );

  const pushNotification = useCallback((title: string, message: string) => {
    setStatusNotice(`${title} — ${message}`);
  }, []);

  const noopInitAudio = useCallback(() => {}, []);
  const computeLoudnessGain = useCallback((lufsLevel = -14) => {
    const deltaDb = -14 - lufsLevel;
    return Math.pow(10, Math.max(-12, Math.min(12, deltaDb)) / 20);
  }, []);
  const noopSynth = useCallback(() => {}, []);

  const allTracksFlat: Track[] = existingTracks.map((t) => ({
    id: t.id,
    title: t.title,
    artist: t.artist,
    album: t.album,
    category: t.category,
    labelName: t.labelName,
    beatmakerName: '',
    soundEngineerName: '',
    lyricistName: '',
    cover: t.cover,
    duration: t.duration,
    dropStart: t.dropStart,
    dropDuration: t.dropDuration,
    baseFreq: t.bpm || 120,
    bpm: t.bpm || 120,
    dropContentId: t.dropContentId,
    realPlays: 0,
    lastActivityAgo: '',
    totalListenSeconds: 0,
    listenSessions: 0,
    avgRetentionPct: 0,
    retention30sPct: 0,
    algoPoints: 0,
    likesCount: 0,
    loopPlaysCount: 0,
    recommendationsCount: 0,
    lyricsOpensCount: 0,
    lyricsSharesCount: 0,
    longevityDays: 0,
    consecutiveLoops: 0,
    baselineRank: 0,
  }));

  const upload = useAdminUploadController({
    allTracksFlat,
    catalogue,
    categories,
    setCategories,
    setCatalogue,
    setAlbumIdx,
    setTrackIdx,
    setIsDropMode,
    setCurrentTime,
    setAdminMainTab,
    selectedTrackId,
    setSelectedTrackId,
    pushNotification,
    handleRegisterEntityInDb,
    setIsPlaying,
    initAudioContext: noopInitAudio,
    loudnessNormGainRef,
    audioCtxRef,
    computeTrackLoudnessGain: computeLoudnessGain,
    uploadPreviewAudioRef,
    masterVolume: 85,
    stepCounterRef,
    triggerSynthNote: noopSynth,
    partnerSubmissionConfig: {
      partnerToken,
      entityName,
      entityType,
      onSubmitted,
    },
  });

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Lecteur de pré-écoute dédié pour le calibrage exact du Drop */}
      <audio
        ref={uploadPreviewAudioRef}
        crossOrigin="anonymous"
        className="hidden"
        preload="none"
        controlsList="nodownload noplaybackrate"
      >
        <track kind="captions" />
      </audio>

      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          className="px-3.5 py-2 rounded-xl bg-[#ECFAFE] border border-[#35CCF0]/55 text-xs text-[#0369A1] flex items-center justify-between gap-2"
        >
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-[11px] text-[#0369A1] hover:text-[#08051B] cursor-pointer shrink-0"
          >
            Fermer
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 space-y-4">
          <EchoJayLoudnessConsole
            measuredLufs={upload.newMeasuredLufs}
            audioCodec={upload.newAudioCodec}
            isAnalyzing={upload.isAnalyzingAudio}
          />
          <SpectrumWaveformCard
            waveformPeaks={upload.waveformPeaks}
            audioFileName={upload.newAudioFileName || 'Master_Lossless_FLAC_WAV.flac'}
            duration={upload.newDurationFormatted || '03:00'}
          />
        </div>

        <div className="lg:col-span-7">
          <AdminUploadWizard
            wizardStep={upload.wizardStep}
            setWizardStep={upload.setWizardStep}
            isWizardStep1Valid={upload.isWizardStep1Valid}
            isWizardStep2Valid={upload.isWizardStep2Valid}
            isWizardStep3Valid={upload.isWizardStep3Valid}
            canAccessWizardStep={upload.canAccessWizardStep}
            uploadSuccess={upload.uploadSuccess}
            uploadSourceType={upload.uploadSourceType}
            setUploadSourceType={upload.setUploadSourceType}
            newAudioFileName={upload.newAudioFileName}
            handleAudioFileDrop={upload.handleAudioFileDrop}
            handleLoadStudioOpusMasterPreset={upload.handleLoadStudioOpusMasterPreset}
            handleSimulateDuplicateWaveformUpload={upload.handleSimulateDuplicateWaveformUpload}
            allTracksFlat={allTracksFlat}
            newExternalUrl={upload.newExternalUrl}
            setNewExternalUrl={upload.setNewExternalUrl}
            isUploadingFile={upload.isUploadingFile}
            uploadProgress={upload.uploadProgress}
            newCoverFileUrl={upload.newCoverFileUrl}
            newCoverFileName={upload.newCoverFileName}
            handleRemoveNewCover={upload.handleRemoveNewCover}
            handleCoverFileSelect={upload.handleCoverFileSelect}
            waveformVerificationReport={upload.waveformVerificationReport}
            handleCancelDuplicateUpload={upload.handleCancelDuplicateUpload}
            newIsInstrumental={upload.newIsInstrumental}
            setNewIsInstrumental={upload.setNewIsInstrumental}
            setNewIsBeatDownloadable={upload.setNewIsBeatDownloadable}
            newCategory={upload.newCategory}
            setNewCategory={upload.setNewCategory}
            newTitle={upload.newTitle}
            setNewTitle={upload.setNewTitle}
            newArtist={upload.newArtist}
            setNewArtist={upload.setNewArtist}
            inlineNewEntityField={inlineNewEntityField}
            setInlineNewEntityField={setInlineNewEntityField}
            inlineNewEntityValue={inlineNewEntityValue}
            setInlineNewEntityValue={setInlineNewEntityValue}
            entityDb={entityDb}
            handleRegisterEntityInDb={handleRegisterEntityInDb}
            newFeaturingInput={upload.newFeaturingInput}
            setNewFeaturingInput={upload.setNewFeaturingInput}
            newFeaturingSplitMode={upload.newFeaturingSplitMode}
            setNewFeaturingSplitMode={upload.setNewFeaturingSplitMode}
            newDurationFormatted={upload.newDurationFormatted}
            setNewDurationFormatted={upload.setNewDurationFormatted}
            newGabonTerritoryPct={upload.newGabonTerritoryPct}
            setNewGabonTerritoryPct={upload.setNewGabonTerritoryPct}
            newAlbum={upload.newAlbum}
            setNewAlbum={upload.setNewAlbum}
            newBpm={upload.newBpm}
            setNewBpm={upload.setNewBpm}
            newMusicalKey={upload.newMusicalKey}
            setNewMusicalKey={upload.setNewMusicalKey}
            newAcousticEnergy={upload.newAcousticEnergy}
            setNewAcousticEnergy={upload.setNewAcousticEnergy}
            newGroove={upload.newGroove}
            setNewGroove={upload.setNewGroove}
            categories={categories}
            customCategoryInput={upload.customCategoryInput}
            setCustomCategoryInput={upload.setCustomCategoryInput}
            handleAddCategory={upload.handleAddCategory}
            newLabelName={upload.newLabelName}
            setNewLabelName={upload.setNewLabelName}
            newBeatmakerName={upload.newBeatmakerName}
            setNewBeatmakerName={upload.setNewBeatmakerName}
            newRecordingEngineerName={upload.newRecordingEngineerName}
            setNewRecordingEngineerName={upload.setNewRecordingEngineerName}
            newMixingEngineerName={upload.newMixingEngineerName}
            setNewMixingEngineerName={upload.setNewMixingEngineerName}
            newSoundEngineerName={upload.newSoundEngineerName}
            setNewSoundEngineerName={upload.setNewSoundEngineerName}
            newMasteringEngineerName={upload.newMasteringEngineerName}
            setNewMasteringEngineerName={upload.setNewMasteringEngineerName}
            newLyricistName={upload.newLyricistName}
            setNewLyricistName={upload.setNewLyricistName}
            newLyricsText={upload.newLyricsText}
            setNewLyricsText={upload.setNewLyricsText}
            newIsExternalLyricist={upload.newIsExternalLyricist}
            setNewIsExternalLyricist={upload.setNewIsExternalLyricist}
            newDropContentId={upload.newDropContentId}
            newAudioCodec={upload.newAudioCodec}
            newMeasuredLufs={upload.newMeasuredLufs}
            parsedNewDuration={upload.parsedNewDuration}
            toggleUploadDropPreview={upload.toggleUploadDropPreview}
            isPreviewingUploadDrop={upload.isPreviewingUploadDrop}
            uploadPreviewTime={upload.uploadPreviewTime}
            newDropStart={upload.newDropStart}
            setNewDropStart={upload.setNewDropStart}
            newDropDuration={upload.newDropDuration}
            setNewDropDuration={upload.setNewDropDuration}
            newCopyrightText={upload.newCopyrightText}
            waveformPeaks={upload.waveformPeaks}
            currentTrackAnalysis={upload.currentTrackAnalysis}
            isAnalyzingAudio={upload.isAnalyzingAudio}
            handleConfirmBpm={upload.handleConfirmBpm}
            handleConfirmKey={upload.handleConfirmKey}
            handleReanalyzeAudio={upload.handleReanalyzeAudio}
            handleCancelAudioAnalysis={upload.handleCancelAudioAnalysis}
            handlePublishTrack={upload.handlePublishTrack}
            step4Title="4. Aperçu Drop & Soumission"
            submitButtonLabel="Soumettre mon œuvre aux Admins DROP"
          />
        </div>
      </div>
    </div>
  );
};
