import React from 'react';
import {
  Building2, Check, CheckCircle2, Disc, Edit3, Headphones, Pause,
  Play, Shield, Sliders, Trash2, Upload,
} from 'lucide-react';
import { CoverArtwork } from '../../../../components/CoverArtwork';
import { formatTime } from '../../../../shared/utils/mediaFormatters';
import { AnalysisStatus } from '../../../music-intelligence';
import type { AdminUploadWizardProps } from './uploadWizard.types';

export const UploadStep1AudioCover: React.FC<AdminUploadWizardProps> = ({
  wizardStep,
  setWizardStep,
  isWizardStep1Valid,
  isWizardStep2Valid,
  isWizardStep3Valid,
  canAccessWizardStep,
  uploadSuccess,
  uploadSourceType,
  setUploadSourceType,
  newAudioFileName,
  handleAudioFileDrop,
  handleLoadStudioOpusMasterPreset,
  handleSimulateDuplicateWaveformUpload,
  allTracksFlat,
  newExternalUrl,
  setNewExternalUrl,
  isUploadingFile,
  uploadProgress,
  newCoverFileUrl,
  newCoverFileName,
  handleRemoveNewCover,
  handleCoverFileSelect,
  waveformVerificationReport,
  handleCancelDuplicateUpload,
  newIsInstrumental,
  setNewIsInstrumental,
  setNewIsBeatDownloadable,
  newCategory,
  setNewCategory,
  newTitle,
  setNewTitle,
  newArtist,
  setNewArtist,
  inlineNewEntityField,
  setInlineNewEntityField,
  inlineNewEntityValue,
  setInlineNewEntityValue,
  entityDb,
  handleRegisterEntityInDb,
  newFeaturingInput,
  setNewFeaturingInput,
  newFeaturingSplitMode,
  setNewFeaturingSplitMode,
  newDurationFormatted,
  setNewDurationFormatted,
  newGabonTerritoryPct,
  setNewGabonTerritoryPct,
  newAlbum,
  setNewAlbum,
  newBpm,
  setNewBpm,
  newMusicalKey,
  setNewMusicalKey,
  categories,
  customCategoryInput,
  setCustomCategoryInput,
  handleAddCategory,
  newLabelName,
  setNewLabelName,
  newBeatmakerName,
  setNewBeatmakerName,
  newRecordingEngineerName,
  setNewRecordingEngineerName,
  newMixingEngineerName,
  setNewMixingEngineerName,
  newSoundEngineerName,
  setNewSoundEngineerName,
  newMasteringEngineerName,
  setNewMasteringEngineerName,
  newLyricistName,
  setNewLyricistName,
  newIsExternalLyricist,
  setNewIsExternalLyricist,
  newDropContentId,
  newAudioCodec,
  newMeasuredLufs,
  parsedNewDuration,
  toggleUploadDropPreview,
  isPreviewingUploadDrop,
  uploadPreviewTime,
  newDropStart,
  setNewDropStart,
  newDropDuration,
  setNewDropDuration,
  newCopyrightText,
  waveformPeaks,
  currentTrackAnalysis,
  isAnalyzingAudio,
  handleReanalyzeAudio,
  handleCancelAudioAnalysis,
  handlePublishTrack,
}) => {
  return (
<div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#681BFF]">
                    1. Source Master Lossless (FLAC / WAV recommandé — -14.0 LUFS) *
                  </span>
                  <div className="flex bg-[#F7F4FF] p-0.5 rounded-lg border border-[#E6DFFF] text-[11px]">
                    <button
                      type="button"
                      onClick={() => setUploadSourceType('FILE')}
                      className={`px-2 py-0.5 rounded ${
                        uploadSourceType === 'FILE'
                          ? 'bg-[#681BFF] text-white font-semibold'
                          : 'text-[#5E6582]'
                      }`}
                    >
                      Fichier
                    </button>
                    <button
                      type="button"
                      onClick={() => setUploadSourceType('STREAM')}
                      className={`px-2 py-0.5 rounded ${
                        uploadSourceType === 'STREAM'
                          ? 'bg-[#681BFF] text-white font-semibold'
                          : 'text-[#5E6582]'
                      }`}
                    >
                      Flux Externe
                    </button>
                  </div>
                </div>

                {uploadSourceType === 'FILE' ? (
                  <div className="flex flex-col gap-2">
                    <label className="flex flex-col items-center justify-center border border-dashed border-[#DBD2FA] rounded-xl p-5 cursor-pointer hover:border-[#681BFF]/60 bg-[#F7F4FF]/60 text-center">
                      <Upload className="w-5 h-5 text-[#681BFF] mb-1.5" />
                      <span className="text-xs font-medium text-[#120A2E] truncate max-w-full px-2">
                        {newAudioFileName ||
                          'Importer le Master Audio (FLAC / WAV recommandé, ou OPUS, MP3, AAC)'}
                      </span>
                      <span className="text-[10px] text-[#0D9488] font-mono mt-1">
                        Archivage Master sans perte → génération FLAC Lossless &amp; OPUS 192 / 128 / 64 kbps
                      </span>
                      <input
                        type="file"
                        accept="audio/*,.flac,.wav,.opus,.ogg,.mp3,.m4a,.aac"
                        onChange={handleAudioFileDrop}
                        className="hidden"
                      />
                    </label>
                    {!newAudioFileName && (
                      <p className="text-[10px] text-[#5E6582] font-mono text-center">
                        Conserve le master FLAC / WAV sans dégradation cumulative • Analyse spectrale &amp; Drop auto
                      </p>
                    )}
                  </div>
                ) : (
                  <input
                    type="text"
                    value={newExternalUrl}
                    onChange={(e) => setNewExternalUrl(e.target.value)}
                    placeholder="Lien ou ID du flux audio externe..."
                    className="w-full bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl px-3 py-2.5 text-xs text-[#120A2E]"
                  />
                )}

                {(isUploadingFile || uploadProgress > 0) && (
                  <div className="bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl p-2.5">
                    <div className="flex justify-between text-[11px] font-mono mb-1">
                      <span className="text-[#0D9488]">
                        Encodage OPUS, Empreinte d’Onde &amp; Content ID DROP
                      </span>
                      <span className="text-[#681BFF]">{uploadProgress}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#F2EEFF] overflow-hidden">
                      <div
                        style={{ width: `${uploadProgress}%` }}
                        className="h-full bg-emerald-400"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0D9488]">
                    2. Pochette / Cover Officielle
                  </span>
                  {newCoverFileUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveNewCover}
                      className="text-[11px] text-[#E0285A] flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Supprimer</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-3 bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl p-3">
                  <div className="w-16 h-16 rounded-xl overflow-hidden cover-card-bevel cover-gloss-sheen bg-[#F2EEFF] shrink-0 flex items-center justify-center">
                    {newCoverFileUrl ? (
                      <img
                        src={newCoverFileUrl}
                        alt="Cover"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Disc className="w-6 h-6 text-[#5E6582]/40" />
                    )}
                  </div>

                  <label className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#F2EEFF] border border-[#DBD2FA] text-xs font-semibold text-[#120A2E] cursor-pointer text-center truncate">
                    {newCoverFileName || 'Importer Cover'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleCoverFileSelect}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="p-2.5 rounded-xl bg-[#E9FBF7] border border-[#0D9488]/30 text-[11px] text-[#0F766E] flex items-center justify-between">
                  <span>Format de sortie :</span>
                  <span className="font-mono font-bold">OPUS • -14.0 LUFS Uniforme</span>
                </div>
              </div>
            </div>

            {/* STATUT DU MOTEUR D'INTELLIGENCE MUSICALE & BPM SUR LE FICHIER IMPORTÉ */}
            {(newAudioFileName || currentTrackAnalysis || isAnalyzingAudio) && (
              <AnalysisStatus
                analysis={
                  currentTrackAnalysis ||
                  (isAnalyzingAudio
                    ? {
                        detectedBpm: null,
                        confirmedBpm: null,
                        alternativeBpms: [],
                        bpmConfidence: null,
                        detectedKey: null,
                        confirmedKey: null,
                        mode: null,
                        energy: null,
                        danceability: null,
                        beatPositions: [],
                        durationSec: 0,
                        analysisStatus: 'processing',
                        algorithmVersion: 'essentia-multiband-v2.4',
                        analyzedAt: null,
                      }
                    : null)
                }
                onReanalyze={handleReanalyzeAudio}
                onCancel={handleCancelAudioAnalysis}
              />
            )}

            {/* ÉTAPE DE VÉRIFICATION OBLIGATOIRE DE LA FORME D'ONDE & ATTRIBUTION DU CONTENT ID DROP */}
            {waveformVerificationReport && (
              <div
                className={`rounded-2xl p-3.5 border flex flex-col gap-3 ${
                  waveformVerificationReport.isBlocked
                    ? 'bg-rose-950/35 border-rose-500/60'
                    : 'bg-[#F7F4FF] border-cyan-500/35'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6DFFF] pb-2.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                        waveformVerificationReport.isBlocked
                          ? 'bg-rose-500 text-white'
                          : 'bg-[#E9FBF7] text-[#0F766E] border border-[#0D9488]/30'
                      }`}
                    >
                      {waveformVerificationReport.isBlocked ? (
                        'BLOCAGE AUTOMATIQUE (CONCORDANCE ≥ 85%)'
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <Check className="w-3 h-3 text-[#0D9488]" />
                          <span>EMPREINTE D’ONDE UNIQUE VALIDÉE (&lt; 85%)</span>
                        </span>
                      )}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#ECFAFE] border border-cyan-400/30 text-[#0284C7] text-[10px] font-mono font-bold">
                      {waveformVerificationReport.candidateCid}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {waveformVerificationReport.isBlocked && (
                      <button
                        type="button"
                        onClick={handleCancelDuplicateUpload}
                        className="px-3 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-[11px] font-bold transition"
                      >
                        Annuler le téléversement &amp; Réinitialiser
                      </button>
                    )}
                  </div>
                </div>

                {/* Détails de l'analyse spectrale et de forme d'onde 64 bandes */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div className="p-2 rounded-xl bg-[#F2EEFF]/40 border border-[#E6DFFF]">
                    <span className="text-[#5E6582] block text-[10px]">
                      Concordance Globale d’Onde
                    </span>
                    <span
                      className={`font-mono text-sm font-extrabold ${
                        waveformVerificationReport.isBlocked ? 'text-[#E0285A]' : 'text-[#0D9488]'
                      }`}
                    >
                      {waveformVerificationReport.concordance.similarityPct}%{' '}
                      <span className="text-[10px] font-normal text-[#5E6582]">
                        (Seuil max: 85%)
                      </span>
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-[#F2EEFF]/40 border border-[#E6DFFF]">
                    <span className="text-[#5E6582] block text-[10px]">
                      Similarité Cosinus (64 bandes)
                    </span>
                    <span className="font-mono text-sm font-bold text-[#120A2E]">
                      {waveformVerificationReport.concordance.cosineSimilarityPct}%
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-[#F2EEFF]/40 border border-[#E6DFFF]">
                    <span className="text-[#5E6582] block text-[10px]">
                      Corrélation d’Enveloppe RMS
                    </span>
                    <span className="font-mono text-sm font-bold text-[#B45309]">
                      {waveformVerificationReport.concordance.envelopeCorrelationPct}%
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-[#F2EEFF]/40 border border-[#E6DFFF]">
                    <span className="text-[#5E6582] block text-[10px]">Proximité Temporelle</span>
                    <span className="font-mono text-sm font-bold text-[#0284C7]">
                      {waveformVerificationReport.concordance.durationProximityPct}%
                    </span>
                  </div>
                </div>

                {/* Superposition visuelle des 64 bandes d'onde */}
                <div className="bg-[#F2EEFF]/50 border border-[#E6DFFF] rounded-xl p-2.5 flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
                    <span className="text-[#0284C7]">
                      ■ Onde Téléversée ({waveformVerificationReport.candidateCid})
                    </span>
                    {waveformVerificationReport.matchedTrack && (
                      <span
                        className={waveformVerificationReport.isBlocked
                            ? 'text-[#E0285A] font-bold'
                            : 'text-[#5E6582]'}
                      >
                        ■ Plus proche dans le catalogue : «{' '}
                        {waveformVerificationReport.matchedTrack.title} » —{' '}
                        {waveformVerificationReport.matchedTrack.artist} (
                        {waveformVerificationReport.matchedCid})
                      </span>
                    )}
                  </div>

                  <div className="relative h-12 w-full flex items-end gap-[2px] px-1 pt-1">
                    {waveformVerificationReport.candidatePeaks.map((pk, idx) => {
                      const refPk = waveformVerificationReport.matchedPeaks[idx] ?? 0.3;
                      return (
                        <div
                          key={idx}
                          className="flex-1 h-full flex items-end justify-center relative"
                        >
                          <div
                            style={{ height: `${Math.round(refPk * 95)}%` }}
                            className={`w-full rounded-t opacity-45 ${
                              waveformVerificationReport.isBlocked ? 'bg-rose-500' : 'bg-zinc-600'
                            }`}
                          />
                          <div
                            style={{ height: `${Math.round(pk * 95)}%` }}
                            className={`w-2/3 rounded-t absolute bottom-0 ${
                              waveformVerificationReport.isBlocked ? 'bg-amber-300' : 'bg-cyan-400'
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {waveformVerificationReport.isBlocked &&
                  waveformVerificationReport.matchedTrack && (
                    <div className="p-3 rounded-xl bg-[#FFF0F4] border border-[#FF4775]/40 text-xs text-[#BE1847] flex flex-col gap-1.5">
                      <div className="font-bold text-[#BE1847] flex items-center justify-between">
                        <span>
                          Rapport de Concordance Positif : Téléversement annulé et verrouillé
                        </span>
                        <span className="font-mono">
                          {waveformVerificationReport.concordance.similarityPct}% de concordance
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed">
                        L’empreinte acoustique de ce fichier concorde à{' '}
                        <strong>{waveformVerificationReport.concordance.similarityPct}%</strong> avec
                        le titre déjà présent sur la plateforme :{' '}
                        <strong className="text-[#120A2E]">
                          « {waveformVerificationReport.matchedTrack.title} »
                        </strong>{' '}
                        de{' '}
                        <strong className="text-[#B45309]">
                          {waveformVerificationReport.matchedTrack.artist}
                        </strong>{' '}
                        (Album : <em>{waveformVerificationReport.matchedTrack.album}</em> • ID :{' '}
                        <code className="text-[#0284C7]">
                          {waveformVerificationReport.matchedCid}
                        </code>
                        ). Conformément à la politique d’unicité DROP Content ID, aucun doublon ne
                        peut être publié.
                      </p>
                    </div>
                  )}
              </div>
            )}

            {!isWizardStep1Valid && !waveformVerificationReport?.isBlocked && (
              <div className="px-3 py-2 rounded-xl bg-[#FEF6E4] border border-[#F59E0B]/40 text-[11px] text-[#B45309]">
                Veuillez sélectionner un fichier audio (ou charger un master Opus de test) pour
                lancer la vérification d’onde Content ID et débloquer l’étape 2.
              </div>
            )}
          </div>
  );
};
