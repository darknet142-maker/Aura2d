import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Disc3,
  ImagePlus,
  Loader2,
  Music,
  Play,
  Send,
  Square,
  UploadCloud,
} from 'lucide-react';

export interface PartnerSubmitTrackFormProps {
  partnerToken: string;
  defaultEntityName: string;
  entityType: 'ARTIST' | 'LABEL' | 'RECORD_HOUSE';
  onSubmitted: () => void;
}

const CATEGORIES = [
  'Ntcham',
  'Afrobeats',
  'Afropop',
  'Rap / Hip-Hop',
  'Tradimoderne',
  'R&B / Soul',
  'Amapiano',
  'Gospel',
  'Coupé-Décalé',
  'Électro / Afro-House',
];

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

/**
 * Moteur de soumission d'œuvre Artiste / Label / Maison de Disque :
 * Reprend exactement le contrat de métadonnées, crédits studio et calage Drop de l'Admin DROP.
 */
export const PartnerSubmitTrackForm: React.FC<PartnerSubmitTrackFormProps> = ({
  partnerToken,
  defaultEntityName,
  entityType,
  onSubmitted,
}) => {
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState(entityType === 'ARTIST' ? defaultEntityName : '');
  const [featuringRaw, setFeaturingRaw] = useState('');
  const [featuringSplitMode, setFeaturingSplitMode] = useState<'70_30' | '50_50'>('70_30');
  const [album, setAlbum] = useState('Single');
  const [category, setCategory] = useState('Ntcham');
  const [labelName, setLabelName] = useState(
    entityType === 'ARTIST' ? 'Indépendant' : defaultEntityName
  );
  const [copyrightText, setCopyrightText] = useState(
    `© ℗ ${new Date().getFullYear()} ${defaultEntityName}. Tous droits réservés`
  );
  const [beatmakerName, setBeatmakerName] = useState('');
  const [soundEngineerName, setSoundEngineerName] = useState('');
  const [recordingEngineerName, setRecordingEngineerName] = useState('');
  const [mixingEngineerName, setMixingEngineerName] = useState('');
  const [masteringEngineerName, setMasteringEngineerName] = useState('');
  const [lyricistName, setLyricistName] = useState('');
  const [isExternalLyricist, setIsExternalLyricist] = useState(false);
  const [isInstrumental, setIsInstrumental] = useState(false);

  const [audioUrl, setAudioUrl] = useState('');
  const [audioFileName, setAudioFileName] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [audioCodec, setAudioCodec] = useState<'OPUS' | 'AAC' | 'WAV'>('OPUS');
  const [lufsMasterLevel, setLufsMasterLevel] = useState(-14);
  const [duration, setDuration] = useState(180);
  const [dropStart, setDropStart] = useState(45);
  const [dropDuration, setDropDuration] = useState(30);
  const [bpm, setBpm] = useState(120);
  const [musicalKey, setMusicalKey] = useState('');
  const [lyricsRaw, setLyricsRaw] = useState('');
  const [releaseDateTarget, setReleaseDateTarget] = useState('');
  const [artistNotes, setArtistNotes] = useState('');

  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const handleUploadMedia = async (file: File, kind: 'audio' | 'cover') => {
    setFeedback(null);
    if (kind === 'audio') setUploadingAudio(true);
    else setUploadingCover(true);

    try {
      // Extraction locale immédiate de la durée réelle pour le calage Drop
      if (kind === 'audio') {
        setAudioFileName(file.name);
        if (file.name.toLowerCase().endsWith('.wav')) setAudioCodec('WAV');
        else if (file.name.toLowerCase().endsWith('.m4a') || file.name.toLowerCase().endsWith('.aac')) setAudioCodec('AAC');
        else setAudioCodec('OPUS');

        const localBlobUrl = URL.createObjectURL(file);
        const probe = new Audio(localBlobUrl);
        probe.addEventListener('loadedmetadata', () => {
          if (Number.isFinite(probe.duration) && probe.duration >= 10) {
            const dur = Math.round(probe.duration);
            setDuration(dur);
            setDropStart(Math.min(Math.round(dur * 0.35), Math.max(0, dur - 30)));
          }
          URL.revokeObjectURL(localBlobUrl);
        });
      }

      const fd = new FormData();
      fd.append('file', file);
      fd.append('kind', kind);

      const res = await fetch('/api/partner/me/upload-media', {
        method: 'POST',
        headers: { Authorization: `Bearer ${partnerToken}` },
        body: fd,
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; message?: string };
      if (!res.ok || !data.url) {
        setFeedback({
          kind: 'err',
          text: data.message || `Échec d'envoi du fichier ${kind === 'audio' ? 'audio' : 'pochette'}.`,
        });
        return;
      }

      if (kind === 'audio') setAudioUrl(data.url);
      else setCoverUrl(data.url);
    } catch {
      setFeedback({ kind: 'err', text: 'Connexion interrompue pendant le téléversement.' });
    } finally {
      if (kind === 'audio') setUploadingAudio(false);
      else setUploadingCover(false);
    }
  };

  const toggleDropPreview = () => {
    const el = previewAudioRef.current;
    if (!el || !audioUrl) return;
    if (isPreviewPlaying) {
      el.pause();
      setIsPreviewPlaying(false);
      return;
    }
    el.currentTime = dropStart;
    el.play()
      .then(() => setIsPreviewPlaying(true))
      .catch(() => setIsPreviewPlaying(false));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!title.trim() || !artist.trim() || !beatmakerName.trim() || !soundEngineerName.trim()) {
      setFeedback({
        kind: 'err',
        text: 'Veuillez renseigner le titre, l’artiste, le beatmaker et l’ingénieur son.',
      });
      return;
    }
    if (!audioUrl.trim()) {
      setFeedback({
        kind: 'err',
        text: 'Veuillez importer votre fichier audio master (MP3, WAV, OGG ou M4A).',
      });
      return;
    }

    const parsedLyrics = lyricsRaw
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, idx, arr) => ({
        time: Math.round((idx / Math.max(1, arr.length)) * Math.max(30, duration - 10)),
        text: line,
      }));

    setSubmitting(true);
    try {
      const res = await fetch('/api/partner/me/submissions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${partnerToken}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          artist: artist.trim(),
          featuringArtists: featuringRaw
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          featuringSplitMode,
          album: album.trim() || 'Single',
          category,
          labelName: labelName.trim() || defaultEntityName,
          copyrightText: copyrightText.trim(),
          beatmakerName: beatmakerName.trim(),
          soundEngineerName: soundEngineerName.trim(),
          recordingEngineerName: recordingEngineerName.trim() || soundEngineerName.trim(),
          mixingEngineerName: mixingEngineerName.trim() || soundEngineerName.trim(),
          masteringEngineerName: masteringEngineerName.trim() || soundEngineerName.trim(),
          lyricistName: lyricistName.trim() || artist.trim(),
          isExternalLyricist,
          isInstrumental,
          audioUrl: audioUrl.trim(),
          coverUrl: coverUrl.trim(),
          audioCodec,
          lufsMasterLevel,
          duration,
          dropStart: Math.min(dropStart, Math.max(0, duration - 10)),
          dropDuration,
          bpm,
          musicalKey: musicalKey.trim(),
          lyrics: parsedLyrics,
          releaseDateTarget: releaseDateTarget || null,
          artistNotes: artistNotes.trim() || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setFeedback({ kind: 'err', text: data.message || 'Erreur lors de la soumission.' });
        return;
      }
      setFeedback({
        kind: 'ok',
        text: `Œuvre « ${title.trim()} » transmise avec succès à l’équipe Admin DROP pour validation et publication !`,
      });
      setTitle('');
      setAudioUrl('');
      setAudioFileName('');
      setCoverUrl('');
      setLyricsRaw('');
      setArtistNotes('');
      onSubmitted();
    } catch {
      setFeedback({ kind: 'err', text: 'Erreur réseau lors de l’envoi de votre œuvre.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="rounded-2xl bg-[#101521] border border-amber-400/25 p-4 flex items-start gap-3">
        <Disc3 className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1 text-xs text-[#CBD5E1]">
          <p className="font-bold text-white">
            Moteur officiel de dépôt d’œuvre DROP (identique à l’ingestion Admin)
          </p>
          <p>
            Remplissez les métadonnées, les crédits ayants-droit (BUGADA) et réglez la fenêtre exacte de votre <strong>Drop</strong>. Dès validation par les administrateurs DROP, votre titre est publié en direct avec 100 % de ses crédits.
          </p>
        </div>
      </div>

      {/* 1. Fichiers Master Audio & Pochette HD */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#0D1018] border border-white/[0.09] p-4 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-2">
            <Music className="w-4 h-4" aria-hidden="true" />
            <span>1. Fichier Master Audio *</span>
          </p>
          <label className="flex flex-col items-center justify-center gap-2 p-5 rounded-xl border border-dashed border-white/20 hover:border-amber-400/60 bg-[#080B12] cursor-pointer transition text-center">
            {uploadingAudio ? (
              <Loader2 className="w-6 h-6 animate-spin text-amber-400" aria-hidden="true" />
            ) : (
              <UploadCloud className="w-6 h-6 text-amber-400" aria-hidden="true" />
            )}
            <span className="text-xs font-semibold text-white">
              {audioFileName || 'Choisir un fichier MP3, WAV, OGG ou M4A'}
            </span>
            <span className="text-[11px] text-[#8A93A8]">
              {audioUrl ? `Prêt (${formatSec(duration)} • ${audioCodec})` : 'Qualité studio recommandée (-14 LUFS)'}
            </span>
            <input
              type="file"
              accept="audio/*"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadMedia(f, 'audio');
              }}
            />
          </label>

          {audioUrl && (
            <div className="space-y-2.5 pt-1">
              <audio
                ref={previewAudioRef}
                src={audioUrl}
                onTimeUpdate={(e) => {
                  const a = e.currentTarget;
                  if (a.currentTime >= dropStart + dropDuration) {
                    a.currentTime = dropStart;
                  }
                }}
                onEnded={() => setIsPreviewPlaying(false)}
              >
                <track kind="captions" />
              </audio>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#A3A9BA]">
                  Fenêtre Drop : <strong className="text-amber-300">{formatSec(dropStart)} → {formatSec(Math.min(duration, dropStart + dropDuration))}</strong>
                </span>
                <button
                  type="button"
                  onClick={toggleDropPreview}
                  className="min-h-[34px] px-3 rounded-lg bg-[#DE1B34] hover:bg-[#c5172e] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isPreviewPlaying ? (
                    <>
                      <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                      <span>Tester le Drop</span>
                    </>
                  )}
                </button>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-[#A3A9BA] flex justify-between">
                  <span>Début du Drop ({formatSec(dropStart)})</span>
                  <span>Durée piste : {formatSec(duration)}</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={Math.max(10, duration - 10)}
                  value={dropStart}
                  onChange={(e) => setDropStart(Number(e.target.value))}
                  className="w-full accent-[#F59E0B]"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="block">
                  <span className="text-[11px] text-[#8A93A8] block mb-1">Durée Drop (s)</span>
                  <input
                    type="number"
                    min={10}
                    max={45}
                    value={dropDuration}
                    onChange={(e) => setDropDuration(Number(e.target.value) || 30)}
                    className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#080B12] border border-white/10 text-xs text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-[#8A93A8] block mb-1">BPM</span>
                  <input
                    type="number"
                    min={40}
                    max={240}
                    value={bpm}
                    onChange={(e) => setBpm(Number(e.target.value) || 120)}
                    className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#080B12] border border-white/10 text-xs text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-[#8A93A8] block mb-1">LUFS</span>
                  <input
                    type="number"
                    step="0.1"
                    min={-30}
                    max={0}
                    value={lufsMasterLevel}
                    onChange={(e) => setLufsMasterLevel(Number(e.target.value) || -14)}
                    className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#080B12] border border-white/10 text-xs text-white"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-[#0D1018] border border-white/[0.09] p-4 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-2">
            <ImagePlus className="w-4 h-4" aria-hidden="true" />
            <span>2. Pochette Officielle HD (1:1)</span>
          </p>
          <label className="flex flex-col items-center justify-center gap-2 p-5 rounded-xl border border-dashed border-white/20 hover:border-amber-400/60 bg-[#080B12] cursor-pointer transition text-center">
            {uploadingCover ? (
              <Loader2 className="w-6 h-6 animate-spin text-amber-400" aria-hidden="true" />
            ) : coverUrl ? (
              <img
                src={coverUrl}
                alt="Aperçu pochette"
                className="w-24 h-24 rounded-xl object-cover border border-white/20"
              />
            ) : (
              <ImagePlus className="w-6 h-6 text-amber-400" aria-hidden="true" />
            )}
            <span className="text-xs font-semibold text-white">
              {coverUrl ? 'Changer la pochette' : 'Importer une pochette PNG, JPG ou WebP'}
            </span>
            <span className="text-[11px] text-[#8A93A8]">Format carré haute définition sans filigrane</span>
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadMedia(f, 'cover');
              }}
            />
          </label>
        </div>
      </div>

      {/* 2. Métadonnées Principales */}
      <div className="rounded-2xl bg-[#0D1018] border border-white/[0.09] p-4 sm:p-5 space-y-4">
        <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
          3. Métadonnées &amp; Identité de l’Œuvre
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <label className="block">
            <span className="text-xs text-[#A3A9BA] block mb-1">Titre du morceau *</span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex : Nuit sur Libreville"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
            />
          </label>
          <label className="block">
            <span className="text-xs text-[#A3A9BA] block mb-1">Artiste principal *</span>
            <input
              type="text"
              required
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              placeholder="Nom de l'artiste"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
            />
          </label>
          <label className="block">
            <span className="text-xs text-[#A3A9BA] block mb-1">Album / EP / Single</span>
            <input
              type="text"
              value={album}
              onChange={(e) => setAlbum(e.target.value)}
              placeholder="Single"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
            />
          </label>
          <label className="block">
            <span className="text-xs text-[#A3A9BA] block mb-1">Genre / Catégorie *</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-[#A3A9BA] block mb-1">Featurings (séparés par virgule)</span>
            <input
              type="text"
              value={featuringRaw}
              onChange={(e) => setFeaturingRaw(e.target.value)}
              placeholder="Artiste B, Artiste C"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
            />
          </label>
          <label className="block">
            <span className="text-xs text-[#A3A9BA] block mb-1">Partage Featuring</span>
            <select
              value={featuringSplitMode}
              onChange={(e) => setFeaturingSplitMode(e.target.value as '70_30' | '50_50')}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
            >
              <option value="70_30">70% Principal / 30% Featuring</option>
              <option value="50_50">50% / 50% Co-lead</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-[#A3A9BA] block mb-1">Label / Maison de Disque *</span>
            <input
              type="text"
              required
              value={labelName}
              onChange={(e) => setLabelName(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
            />
          </label>
          <label className="block">
            <span className="text-xs text-[#A3A9BA] block mb-1">Date de sortie souhaitée</span>
            <input
              type="date"
              value={releaseDateTarget}
              onChange={(e) => setReleaseDateTarget(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
            />
          </label>
          <label className="block">
            <span className="text-xs text-[#A3A9BA] block mb-1">Tonalité musicale</span>
            <input
              type="text"
              value={musicalKey}
              onChange={(e) => setMusicalKey(e.target.value)}
              placeholder="Ex : F# minor"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
            />
          </label>
        </div>

        <label className="block">
          <span className="text-xs text-[#A3A9BA] block mb-1">Mention Copyright (© / ℗)</span>
          <input
            type="text"
            value={copyrightText}
            onChange={(e) => setCopyrightText(e.target.value)}
            className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
          />
        </label>
      </div>

      {/* 3. Crédits Studio Obligatoires (Ayants-Droit & BUGADA) */}
      <div className="rounded-2xl bg-[#0D1018] border border-white/[0.09] p-4 sm:p-5 space-y-4">
        <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
          4. Crédits Studio &amp; Ayants-Droit (Obligatoires pour la répartition)
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <label className="block">
            <span className="text-xs text-[#A3A9BA] block mb-1">Beatmaker / Compositeur *</span>
            <input
              type="text"
              required
              value={beatmakerName}
              onChange={(e) => setBeatmakerName(e.target.value)}
              placeholder="Ex : ISAMKB"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
            />
          </label>
          <label className="block">
            <span className="text-xs text-[#A3A9BA] block mb-1">Ingénieur Son Principal *</span>
            <input
              type="text"
              required
              value={soundEngineerName}
              onChange={(e) => setSoundEngineerName(e.target.value)}
              placeholder="Ex : Studio Master GA"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
            />
          </label>
          <label className="block">
            <span className="text-xs text-[#A3A9BA] block mb-1">Parolier / Auteur</span>
            <input
              type="text"
              value={lyricistName}
              onChange={(e) => setLyricistName(e.target.value)}
              placeholder="Nom de l'auteur des paroles"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
            />
          </label>
          <label className="block">
            <span className="text-xs text-[#A3A9BA] block mb-1">Ingénieur Enregistrement</span>
            <input
              type="text"
              value={recordingEngineerName}
              onChange={(e) => setRecordingEngineerName(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
            />
          </label>
          <label className="block">
            <span className="text-xs text-[#A3A9BA] block mb-1">Ingénieur Mixage</span>
            <input
              type="text"
              value={mixingEngineerName}
              onChange={(e) => setMixingEngineerName(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
            />
          </label>
          <label className="block">
            <span className="text-xs text-[#A3A9BA] block mb-1">Ingénieur Mastering</span>
            <input
              type="text"
              value={masteringEngineerName}
              onChange={(e) => setMasteringEngineerName(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-white/10 text-sm text-white"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-5 pt-1 text-xs text-[#CBD5E1]">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isExternalLyricist}
              onChange={(e) => setIsExternalLyricist(e.target.checked)}
              className="w-4 h-4 accent-[#DE1B34]"
            />
            <span>Parolier externe à l’artiste</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isInstrumental}
              onChange={(e) => setIsInstrumental(e.target.checked)}
              className="w-4 h-4 accent-[#DE1B34]"
            />
            <span>Œuvre 100 % instrumentale (sans paroles)</span>
          </label>
        </div>
      </div>

      {/* 4. Paroles & Note aux Admins DROP */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <label className="rounded-2xl bg-[#0D1018] border border-white/[0.09] p-4 space-y-2 block">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-300 block">
            5. Paroles du titre (1 phrase par ligne)
          </span>
          <textarea
            rows={5}
            value={lyricsRaw}
            onChange={(e) => setLyricsRaw(e.target.value)}
            placeholder="Collez les paroles ici pour la synchronisation..."
            className="w-full p-3 rounded-xl bg-[#080B12] border border-white/10 text-xs text-white"
          />
        </label>
        <label className="rounded-2xl bg-[#0D1018] border border-white/[0.09] p-4 space-y-2 block">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-300 block">
            6. Note éditoriale à l’équipe Admin DROP
          </span>
          <textarea
            rows={5}
            value={artistNotes}
            onChange={(e) => setArtistNotes(e.target.value)}
            placeholder="Contexte de sortie, clip prévu, histoire du morceau, demande de mise en avant..."
            className="w-full p-3 rounded-xl bg-[#080B12] border border-white/10 text-xs text-white"
          />
        </label>
      </div>

      {feedback && (
        <div
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={`p-4 rounded-2xl border text-xs font-semibold flex items-center gap-2.5 ${
            feedback.kind === 'ok'
              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
              : 'bg-[#DE1B34]/15 border-[#DE1B34]/45 text-rose-200'
          }`}
        >
          {feedback.kind === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting || uploadingAudio || uploadingCover}
          className="min-h-[50px] px-7 rounded-full bg-gradient-to-r from-[#DE1B34] to-[#F59E0B] hover:brightness-110 disabled:opacity-55 text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-[0_12px_30px_rgba(222,27,52,0.35)] cursor-pointer transition"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Envoi à l’équipe DROP...</span>
            </>
          ) : (
            <>
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>Soumettre mon œuvre pour publication sur DROP</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
};
