import React from 'react';
import {
  Building2, Check, CheckCircle2, Disc, Edit3, Headphones, Pause,
  Play, Shield, Sliders, Trash2, Upload,
} from 'lucide-react';
import { CoverArtwork } from '../../../../components/CoverArtwork';
import { formatTime } from '../../../../shared/utils/mediaFormatters';
import type { AdminUploadWizardProps } from './uploadWizard.types';
import { generateStandardLyricsTemplate } from '../../services/lyrics-parser.service';

export const UploadStep3StudioCredits: React.FC<AdminUploadWizardProps> = ({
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
  newLyricsText,
  setNewLyricsText,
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
  handlePublishTrack,
}) => {
  return (
<div className="flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Label */}
              <div className="bg-[#F4F5FA] border border-[#E2E5F1] rounded-xl p-3 flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#08051B] flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#5448EE]" />
                    <span>Label Producteur *</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (newLabelName.trim()) {
                        handleRegisterEntityInDb('labels', newLabelName);
                      }
                    }}
                    className="text-[10px] font-bold text-[#0D9488] hover:underline"
                  >
                    + Sauver en BDD
                  </button>
                </div>
                <select
                  value={entityDb.labels.includes(newLabelName) ? newLabelName : ''}
                  onChange={(e) => {
                    if (e.target.value) setNewLabelName(e.target.value);
                  }}
                  className="w-full bg-white border border-[#D5DAEE] rounded-xl px-2.5 py-1.5 text-xs text-[#08051B]"
                >
                  <option value="">
                    Choisir un Label existant ({entityDb.labels.length})
                  </option>
                  {entityDb.labels.map((lbl) => (
                    <option key={lbl} value={lbl}>
                      {lbl}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newLabelName}
                  onChange={(e) => setNewLabelName(e.target.value)}
                  placeholder="Ou saisir un nouveau label..."
                  className="w-full bg-white border border-[#E2E5F1] rounded-xl px-3 py-1.5 text-xs text-[#08051B]"
                />
              </div>

              {/* Beatmaker */}
              <div className="bg-[#F4F5FA] border border-[#E2E5F1] rounded-xl p-3 flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#08051B] flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-[#0D9488]" />
                    <span>Beatmaker / Compositeur *</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (newBeatmakerName.trim()) {
                        handleRegisterEntityInDb('beatmakers', newBeatmakerName);
                      }
                    }}
                    className="text-[10px] font-bold text-[#0D9488] hover:underline"
                  >
                    + Sauver en BDD
                  </button>
                </div>
                <select
                  value={entityDb.beatmakers.includes(newBeatmakerName) ? newBeatmakerName : ''}
                  onChange={(e) => {
                    if (e.target.value) setNewBeatmakerName(e.target.value);
                  }}
                  className="w-full bg-white border border-[#D5DAEE] rounded-xl px-2.5 py-1.5 text-xs text-[#08051B]"
                >
                  <option value="">
                    Choisir un Beatmaker existant ({entityDb.beatmakers.length})
                  </option>
                  {entityDb.beatmakers.map((bm) => (
                    <option key={bm} value={bm}>
                      {bm}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newBeatmakerName}
                  onChange={(e) => setNewBeatmakerName(e.target.value)}
                  placeholder="Ou saisir un nouveau beatmaker..."
                  className="w-full bg-white border border-[#E2E5F1] rounded-xl px-3 py-1.5 text-xs text-[#08051B]"
                />
              </div>
            </div>

            {/* Ingénierie du Son */}
            <div className="bg-[#F4F5FA] border border-[#F59E0B]/40 rounded-xl p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#B45309] flex items-center gap-1.5">
                  <Headphones className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>Ingénierie du Son (-14.0 LUFS)</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const allEng = [
                      newRecordingEngineerName,
                      newMixingEngineerName || newSoundEngineerName,
                      newMasteringEngineerName,
                    ]
                      .filter(Boolean)
                      .join(', ');
                    if (allEng) handleRegisterEntityInDb('engineers', allEng);
                  }}
                  className="text-[10px] font-bold text-[#B45309] hover:underline"
                >
                  + Sauver les ingés en BDD
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {!newIsInstrumental ? (
                  <div className="flex flex-col gap-1">
                    <label className="block text-[10px] font-mono text-[#5E6582]">
                      1. Ingé Prise de Voix (Optionnel)
                    </label>
                    <select
                      value={
                        entityDb.engineers.includes(newRecordingEngineerName)
                          ? newRecordingEngineerName
                          : ''
                      }
                      onChange={(e) => {
                        if (e.target.value) setNewRecordingEngineerName(e.target.value);
                      }}
                      className="w-full bg-white border border-[#E2E5F1] rounded-lg px-2 py-1 text-[11px] text-[#08051B]"
                    >
                      <option value="">Choisir dans la BDD</option>
                      {entityDb.engineers.map((eng) => (
                        <option key={eng} value={eng}>
                          {eng}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={newRecordingEngineerName}
                      onChange={(e) => setNewRecordingEngineerName(e.target.value)}
                      placeholder="Junior Nzeng"
                      className="w-full bg-white border border-[#E2E5F1] rounded-lg px-2.5 py-1.5 text-xs text-[#08051B]"
                    />
                  </div>
                ) : (
                  <div className="p-2.5 rounded-lg bg-white border border-[#E2E5F1] flex flex-col justify-center">
                    <span className="text-[10px] font-mono text-[#B45309]">
                      1. Ingé Prise de Voix
                    </span>
                    <span className="text-[11px] text-[#5E6582] mt-0.5">
                      Désactivé (Titre Instrumental)
                    </span>
                  </div>
                )}

                <div className="flex flex-col gap-1">
                  <label className="block text-[10px] font-mono text-[#B45309]">
                    2. Ingé Mixage *
                  </label>
                  <select
                    value={
                      entityDb.engineers.includes(newMixingEngineerName || newSoundEngineerName)
                        ? newMixingEngineerName || newSoundEngineerName
                        : ''
                    }
                    onChange={(e) => {
                      if (e.target.value) {
                        setNewMixingEngineerName(e.target.value);
                        setNewSoundEngineerName(e.target.value);
                      }
                    }}
                    className="w-full bg-white border border-[#F59E0B]/45 rounded-lg px-2 py-1 text-[11px] text-[#08051B]"
                  >
                    <option value="">Choisir dans la BDD</option>
                    {entityDb.engineers.map((eng) => (
                      <option key={eng} value={eng}>
                        {eng}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newMixingEngineerName || newSoundEngineerName}
                    onChange={(e) => {
                      setNewMixingEngineerName(e.target.value);
                      setNewSoundEngineerName(e.target.value);
                    }}
                    placeholder="Maître Boussengui (Studio K)"
                    className="w-full bg-white border border-[#F59E0B]/45 rounded-lg px-2.5 py-1.5 text-xs text-[#08051B]"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="block text-[10px] font-mono text-[#5E6582]">
                    3. Ingé Mastering (Optionnel)
                  </label>
                  <select
                    value={
                      entityDb.engineers.includes(newMasteringEngineerName)
                        ? newMasteringEngineerName
                        : ''
                    }
                    onChange={(e) => {
                      if (e.target.value) setNewMasteringEngineerName(e.target.value);
                    }}
                    className="w-full bg-white border border-[#E2E5F1] rounded-lg px-2 py-1 text-[11px] text-[#08051B]"
                  >
                    <option value="">Choisir dans la BDD</option>
                    {entityDb.engineers.map((eng) => (
                      <option key={eng} value={eng}>
                        {eng}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newMasteringEngineerName}
                    onChange={(e) => setNewMasteringEngineerName(e.target.value)}
                    placeholder="Samy Master LBV"
                    className="w-full bg-white border border-[#E2E5F1] rounded-lg px-2.5 py-1.5 text-xs text-[#08051B]"
                  />
                </div>
              </div>
            </div>

            {/* Parolier / Auteur du texte (Uniquement si chanson vocale) */}
            {!(newIsInstrumental || newCategory === 'Beats & Instrumentales') ? (
              <div className="bg-[#F4F5FA] border border-[#35CCF0]/55 rounded-xl p-3 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#0369A1] flex items-center gap-1.5">
                    <Edit3 className="w-3.5 h-3.5 text-[#0284C7]" />
                    <span>Parolier / Auteur des paroles (chanson vocale) *</span>
                  </label>
                  <div className="flex items-center gap-3">
                    {newArtist.trim() && (
                      <button
                        type="button"
                        onClick={() => setNewLyricistName(newArtist.trim())}
                        className="text-[10px] font-bold text-[#0369A1] hover:underline cursor-pointer"
                        title="Remplir avec l'artiste principal"
                      >
                        • L'artiste ({newArtist}) a écrit les paroles
                      </button>
                    )}
                    <label className="flex items-center gap-1.5 text-[11px] font-mono text-[#0369A1] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newIsExternalLyricist}
                        onChange={(e) => setNewIsExternalLyricist(e.target.checked)}
                        className="accent-sky-400"
                      />
                      <span>Auteur externe dédié</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        if (newLyricistName.trim()) {
                          handleRegisterEntityInDb('lyricists', newLyricistName);
                        }
                      }}
                      className="text-[10px] font-bold text-[#0369A1] hover:underline cursor-pointer"
                    >
                      + Sauver en BDD
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={entityDb.lyricists.includes(newLyricistName) ? newLyricistName : ''}
                    onChange={(e) => {
                      if (e.target.value) setNewLyricistName(e.target.value);
                    }}
                    className="w-full bg-white border border-[#D5DAEE] rounded-xl px-2.5 py-2 text-xs text-[#08051B]"
                  >
                    <option value="">
                      Choisir un Auteur existant ({entityDb.lyricists.length})
                    </option>
                    {entityDb.lyricists.map((lyr) => (
                      <option key={lyr} value={lyr}>
                        {lyr}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newLyricistName}
                    onChange={(e) => setNewLyricistName(e.target.value)}
                    placeholder="Ou saisir un nouvel auteur..."
                    className="w-full bg-white border border-[#E2E5F1] rounded-xl px-3 py-2 text-xs text-[#08051B]"
                  />
                </div>

                {/* Éditeur de Paroles (Synchronisées [MM:SS] ou Texte Libre) */}
                <div className="pt-2 border-t border-[#E2E5F1] flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[#08051B]">
                      Paroles du morceau (Texte libre ou synchronisé [MM:SS])
                    </span>
                    <button
                      type="button"
                      onClick={() => setNewLyricsText?.(generateStandardLyricsTemplate(newTitle, newArtist))}
                      className="text-[10px] font-bold text-[#0284C7] hover:underline cursor-pointer"
                    >
                      + Insérer modèle structuré
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={newLyricsText || ''}
                    onChange={(e) => setNewLyricsText?.(e.target.value)}
                    placeholder="[00:15] Premier couplet...\n[00:45] [DROP] Refrain...\nOu collez le texte brut des paroles..."
                    className="w-full bg-white border border-[#E2E5F1] rounded-xl p-2.5 text-xs text-[#08051B] font-mono placeholder-[#7A829E]/50 focus:outline-none focus:border-sky-400"
                  />
                  <div className="flex items-center justify-between text-[10px] text-[#5E6582]">
                    <span>Format : [MM:SS] Paroles ou texte brut ligne par ligne.</span>
                    <span className="text-[#0D9488] font-mono">
                      {(newLyricsText || '').split('\n').filter((l) => l.trim()).length} vers saisis
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-[#FEF6E4] border border-[#F59E0B]/40 text-xs text-[#B45309] flex items-center justify-between">
                <span>
                  Format <strong>Instrumentale / Beat</strong> (sans paroles) : Aucun parolier requis. Le Beatmaker/Compositeur est l'auteur-compositeur de l'œuvre.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setNewIsInstrumental(false);
                    if (newCategory === 'Beats & Instrumentales') setNewCategory('Afro-Pop');
                  }}
                  className="text-[11px] underline hover:text-[#08051B] transition cursor-pointer"
                >
                  Changer en chanson vocale
                </button>
              </div>
            )}

            {!isWizardStep3Valid && (
              <div className="px-3 py-2 rounded-xl bg-[#FEF6E4] border border-[#F59E0B]/40 text-[11px] text-[#B45309]">
                Veuillez renseigner le Label, le Beatmaker, l'Ingénieur Mixage
                {!newIsInstrumental ? ' et le Parolier/Auteur' : ''} pour accéder à l'aperçu final.
              </div>
            )}
          </div>
  );
};
