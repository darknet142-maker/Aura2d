import React from 'react';
import {
  Building2, Check, CheckCircle2, Disc, Edit3, Headphones, Pause,
  Play, Shield, Sliders, Trash2, Upload,
} from 'lucide-react';
import { CoverArtwork } from '../../../../components/CoverArtwork';
import { formatTime } from '../../../../shared/utils/mediaFormatters';
import { AnalysisReview } from '../../../music-intelligence';
import type { AdminUploadWizardProps } from './uploadWizard.types';

export const UploadStep2ArtistMetadata: React.FC<AdminUploadWizardProps> = ({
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
  newAcousticEnergy,
  setNewAcousticEnergy,
  newGroove,
  setNewGroove,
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
  handleConfirmBpm,
  handleConfirmKey,
  handlePublishTrack,
}) => {
  return (
<div className="flex flex-col gap-3">
            {/* Sélecteur Type d'œuvre */}
            <div className="p-3 rounded-xl bg-[#FEF6E4] border border-[#F59E0B]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#B45309]">
                  Nature de la publication : Chanson Vocale ou Beat / Instrumentale
                </div>
                <div className="text-[11px] text-[#5E6582]">
                  En mode Beat / Instrumentale, le bouton « Télécharger le Beat » est activé dans
                  Central et les champs voix/paroles deviennent facultatifs.
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setNewIsInstrumental(false);
                    setNewIsBeatDownloadable(false);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                    !newIsInstrumental
                      ? 'bg-[#681BFF] border-[#681BFF] text-white'
                      : 'bg-[#F7F4FF] border-[#E6DFFF] text-[#5E6582]'
                  }`}
                >
                  Chanson Vocale
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewIsInstrumental(true);
                    setNewIsBeatDownloadable(true);
                    setNewCategory('Beats & Instrumentales');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                    newIsInstrumental
                      ? 'bg-amber-400 text-[#07080C] border-amber-300'
                      : 'bg-[#F7F4FF] border-[#F59E0B]/45 text-[#B45309]'
                  }`}
                >
                  Beat / Instrumentale ⬇
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-[#5E6582] mb-1">
                  Titre de l'œuvre ou du Beat *
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ex: Souverain du Komo / Akanda 808 Beat"
                  className="w-full bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl px-3 py-2 text-xs text-[#120A2E]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] text-[#5E6582]">Artiste Principal *</label>
                  <button
                    type="button"
                    onClick={() => {
                      setInlineNewEntityField(
                        inlineNewEntityField === 'artist' ? null : 'artist'
                      );
                      setInlineNewEntityValue('');
                    }}
                    className="text-[10px] font-bold text-[#0D9488] hover:underline"
                  >
                    + Nouvel artiste dans la BDD
                  </button>
                </div>
                <div className="flex gap-1.5">
                  <select
                    value={entityDb.artists.includes(newArtist) ? newArtist : ''}
                    onChange={(e) => {
                      if (e.target.value) setNewArtist(e.target.value);
                    }}
                    className="w-1/2 bg-[#F7F4FF] border border-[#DBD2FA] rounded-xl px-2.5 py-2 text-xs text-[#120A2E]"
                  >
                    <option value="">Choisir dans la liste ({entityDb.artists.length})</option>
                    {entityDb.artists.map((art) => (
                      <option key={art} value={art}>
                        {art}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newArtist}
                    onChange={(e) => setNewArtist(e.target.value)}
                    placeholder="Ou saisir un nom..."
                    className="w-1/2 bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl px-2.5 py-2 text-xs text-[#120A2E]"
                  />
                </div>
                {inlineNewEntityField === 'artist' && (
                  <div className="flex gap-1.5 mt-1.5">
                    <input
                      type="text"
                      value={inlineNewEntityValue}
                      onChange={(e) => setInlineNewEntityValue(e.target.value)}
                      placeholder="Nom du nouvel artiste à sauvegarder..."
                      className="flex-1 bg-[#F7F4FF] border border-[#0D9488]/30 rounded-lg px-2.5 py-1 text-xs text-[#120A2E]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (inlineNewEntityValue.trim()) {
                          handleRegisterEntityInDb('artists', inlineNewEntityValue);
                          setNewArtist(inlineNewEntityValue.trim());
                          setInlineNewEntityValue('');
                          setInlineNewEntityField(null);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500 text-[#07080C] text-xs font-bold"
                    >
                      Sauver
                    </button>
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] text-[#0369A1]">
                    Artistes en Featuring (optionnel)
                  </label>
                  <select
                    value=""
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      const currentList = newFeaturingInput
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean);
                      if (!currentList.includes(val)) {
                        setNewFeaturingInput([...currentList, val].join(', '));
                      }
                    }}
                    className="bg-[#F7F4FF] border border-[#35CCF0]/55 rounded-lg px-2 py-0.5 text-[10px] text-[#0369A1]"
                  >
                    <option value="">+ Ajouter depuis la BDD</option>
                    {entityDb.artists
                      .filter((a) => a !== newArtist)
                      .map((art) => (
                        <option key={art} value={art}>
                          {art}
                        </option>
                      ))}
                  </select>
                </div>
                <input
                  type="text"
                  value={newFeaturingInput}
                  onChange={(e) => setNewFeaturingInput(e.target.value)}
                  placeholder="Ex: Eboloko, Ng Bling"
                  className="w-full bg-[#F7F4FF] border border-[#35CCF0]/55 rounded-xl px-3 py-2 text-xs text-[#120A2E]"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[#0369A1] mb-1">
                  Contrat de Partage Featuring
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setNewFeaturingSplitMode('70_30')}
                    className={`py-2 px-2 rounded-xl text-[11px] font-mono border transition-colors ${
                      newFeaturingSplitMode === '70_30'
                        ? 'bg-[#ECFAFE] border-sky-500/50 text-[#0369A1] font-bold'
                        : 'bg-[#F7F4FF] border-[#E6DFFF] text-[#5E6582]'
                    }`}
                  >
                    70% Lead / 30% Feat
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewFeaturingSplitMode('50_50')}
                    className={`py-2 px-2 rounded-xl text-[11px] font-mono border transition-colors ${
                      newFeaturingSplitMode === '50_50'
                        ? 'bg-[#ECFAFE] border-sky-500/50 text-[#0369A1] font-bold'
                        : 'bg-[#F7F4FF] border-[#E6DFFF] text-[#5E6582]'
                    }`}
                  >
                    50% / 50% Co-Lead
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-[#5E6582] mb-1">
                  Durée totale (MM:SS) *
                </label>
                <input
                  type="text"
                  value={newDurationFormatted}
                  onChange={(e) => setNewDurationFormatted(e.target.value)}
                  placeholder="03:00"
                  className="w-full bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl px-3 py-2 text-xs font-mono text-[#F59E0B]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#0F766E] mb-1">
                  Quota Écoutes Territoire : {newGabonTerritoryPct}%
                </label>
                <input
                  type="range"
                  min={50}
                  max={99}
                  value={newGabonTerritoryPct}
                  onChange={(e) => setNewGabonTerritoryPct(Number(e.target.value))}
                  className="w-full accent-emerald-400 mt-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#5E6582] mb-1">
                  Projet / Album / Beat Tape
                </label>
                <input
                  type="text"
                  value={newAlbum}
                  onChange={(e) => setNewAlbum(e.target.value)}
                  placeholder="Ex: Bantou Ntcham Vol. 2 / Libreville Beat Tape"
                  className="w-full bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl px-3 py-2 text-xs text-[#120A2E]"
                />
              </div>
            </div>

            {/* MODULE DE DÉTECTION CHIRURGICALE BPM, CANDIDATS OCTAVE & VALIDATION HUMAINE */}
            <AnalysisReview
              analysis={currentTrackAnalysis || null}
              currentBpm={newBpm}
              currentKey={newMusicalKey || ''}
              onConfirmBpm={(bpm) => {
                if (handleConfirmBpm) {
                  handleConfirmBpm(bpm);
                } else {
                  setNewBpm(bpm);
                }
              }}
              onConfirmKey={(key) => {
                if (handleConfirmKey) {
                  handleConfirmKey(key);
                } else {
                  setNewMusicalKey(key);
                }
              }}
            />

            {/* MODULE DE SAISIE MANUELLE : ÉNERGIE ACOUSTIQUE & GROOVE */}
            <div className="rounded-2xl bg-white border border-[#F59E0B]/40 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#120A2E]">
                  Dynamique Acoustique &amp; Groove (Saisie Manuelle)
                </span>
                <span className="text-[10px] font-mono text-[#5E6582]">
                  Calibrage direct (0 – 100%)
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* ÉNERGIE ACOUSTIQUE */}
                <div className="p-3 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-bold text-[#681BFF] flex items-center gap-1.5">
                      <span>Énergie acoustique</span>
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={newAcousticEnergy}
                        onChange={(e) => {
                          const v = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                          setNewAcousticEnergy(v);
                        }}
                        className="w-14 bg-[#F7F4FF] border border-[#DBD2FA] rounded-lg px-2 py-0.5 text-xs font-mono font-bold text-center text-[#120A2E]"
                      />
                      <span className="text-xs text-[#5E6582] font-mono">%</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={newAcousticEnergy}
                    onChange={(e) => setNewAcousticEnergy(Number(e.target.value))}
                    className="w-full accent-[#DE1B34] cursor-pointer"
                  />
                  <div className="flex justify-between text-[9.5px] font-mono text-[#5E6582]">
                    <span>0% Doux / Intimiste</span>
                    <span className="text-[#681BFF] font-semibold">{newAcousticEnergy}%</span>
                    <span>100% Impact Massif</span>
                  </div>
                </div>

                {/* INDICE DE GROOVE */}
                <div className="p-3 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-bold text-[#D97706] flex items-center gap-1.5">
                      <span>Indice Groove</span>
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={newGroove}
                        onChange={(e) => {
                          const v = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                          setNewGroove(v);
                        }}
                        className="w-14 bg-[#F7F4FF] border border-[#DBD2FA] rounded-lg px-2 py-0.5 text-xs font-mono font-bold text-center text-[#120A2E]"
                      />
                      <span className="text-xs text-[#5E6582] font-mono">%</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={newGroove}
                    onChange={(e) => setNewGroove(Number(e.target.value))}
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                  <div className="flex justify-between text-[9.5px] font-mono text-[#5E6582]">
                    <span>0% Rigide / Linéaire</span>
                    <span className="text-[#D97706] font-semibold">{newGroove}%</span>
                    <span>100% Bounce &amp; Danse</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl p-3 flex flex-col gap-2">
              <span className="text-[11px] text-[#5E6582]">
                Genre / Style Musical *
              </span>
              <div className="flex flex-wrap gap-1.5">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setNewCategory(cat);
                      if (cat === 'Beats & Instrumentales') {
                        setNewIsInstrumental(true);
                        setNewIsBeatDownloadable(true);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs ${
                      newCategory === cat
                        ? 'bg-[#681BFF] text-white font-bold'
                        : 'bg-white text-[#5E6582]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={customCategoryInput}
                  onChange={(e) => setCustomCategoryInput(e.target.value)}
                  placeholder="Nouveau genre (ex: Ikokou Moderne, Afro-Trap LBV)..."
                  className="flex-1 min-w-0 bg-white border border-[#E6DFFF] rounded-lg px-2.5 py-1 text-xs text-[#120A2E]"
                />
                <button
                  type="button"
                  onClick={handleAddCategory}
                  className="px-2.5 py-1 rounded-lg bg-[#F2EEFF] text-xs text-[#120A2E] shrink-0"
                >
                  + Ajouter
                </button>
              </div>
            </div>

            {!isWizardStep2Valid && (
              <div className="px-3 py-2 rounded-xl bg-[#FEF6E4] border border-[#F59E0B]/40 text-[11px] text-[#B45309]">
                Veuillez renseigner le Titre, l&apos;Artiste Principal et confirmer un BPM chirurgical valide (zéro BPM fictif par défaut) pour débloquer l&apos;étape 3.
              </div>
            )}
          </div>
  );
};
