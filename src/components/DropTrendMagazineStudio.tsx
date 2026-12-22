import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Download,
  X,
  RefreshCw,
  Check,
  Camera,
  Play,
  Pause,
  Settings,
  Music2,
  Layers,
  Video,
  Headphones,
  ChevronDown,
} from 'lucide-react';
import QRCode from 'qrcode';
import { ArtworkType } from './CoverArtwork';
import { FeaturingSplitMode } from '../utils/rankingEngine';
import { globalAudioCoordinator } from '../services/globalAudioCoordinator';
import {
  MAX_REACT_SERIES_EPISODES,
  ReactBrandLogo,
  ReactPublishedSuccessScreen,
  ReactStudioEditorToolbar,
  ReactStudioSeriesDrawer,
  ReactStudioTrackAndTopicModal,
  ReactStudioVideoSettingsSheet,
  STUDIO_VIDEO_FILTERS,
  STUDIO_VIDEO_QUALITIES,
  StudioBroadcastDeckBar,
  TrendStudioInAppPublishPanel,
  buildDynamicTargetQrUrl,
  createStudioBroadcastAudioMixer,
  startVoiceOpinionMicrophone,
  useTargetDropAudioPreview,
  type BroadcastMixerTelemetry,
  type CreatorSeriesSummary,
  type DuckPresetId,
  type ReactPublishDestination,
  type ReactSeriesMetadata,
  type ReactStickerOverlayItem,
  type ReactTextOverlayConfig,
  type SocialTargetSubject,
  type StudioAudioCaptureMode,
  type StudioBroadcastAudioMixer,
  type StudioMediaFormat,
  type StudioSeriesLaunchContext,
  type StudioVideoFilterId,
  type StudioVideoQualityId,
  type VoiceMicSession,
} from '../features/social-feed';

export interface StudioTrackProp {
  id: string;
  title: string;
  artist: string;
  featuring?: string[];
  featuringSplitMode?: FeaturingSplitMode;
  album: string;
  category: string;
  labelName: string;
  copyrightText?: string;
  beatmakerName: string;
  soundEngineerName: string;
  lyricistName?: string;
  isInstrumental?: boolean;
  audioCodec?: 'FLAC' | 'WAV' | 'OPUS' | 'AAC';
  audioUrl?: string;
  cover?: string;
  artworkType?: ArtworkType;
  ambientPrimary: string;
  ambientSecondary: string;
  duration: number;
  dropStart: number;
  dropDuration: number;
  bpm: number;
  synthNotes: number[];
  realPlays: number;
  lastActivityAgo: string;
  totalListenSeconds: number;
  listenSessions: number;
  avgRetentionPct: number;
  algoPoints: number;
  likesCount: number;
  loopPlaysCount: number;
  longevityDays: number;
  consecutiveLoops: number;
  baselineRank: number;
}

export type StudioPublishResult =
  | boolean
  | void
  | { ok: boolean; postId?: string; threadRootId?: string };

export interface DropTrendMagazineStudioProps {
  track: StudioTrackProp;
  isOpen: boolean;
  onClose: () => void;
  onPauseMainPlayer: () => void;
  initialCaptureMode?: StudioAudioCaptureMode;
  initialTargetSubject?: SocialTargetSubject;
  initialSeriesContext?: StudioSeriesLaunchContext | null;
  existingCreatorSeries?: CreatorSeriesSummary[];
  currentUserId?: string;
  availableTargets?: SocialTargetSubject[];
  catalogueAudioLookup?: {
    id: string;
    audioUrl?: string;
    dropStart?: number;
    dropDuration?: number;
    cover?: string;
    notes?: number[];
    bpm?: number;
    baseFreq?: number;
    title?: string;
    artist?: string;
  }[];
  onPublishVideoToDrop?: (payload: {
    blob: Blob;
    durationSec: number;
    captureMode: StudioAudioCaptureMode;
    target: SocialTargetSubject;
    caption: string;
    publishToStatus: boolean;
    publishToFeed: boolean;
    series?: ReactSeriesMetadata;
    continueNextEpisode?: boolean;
  }) => Promise<StudioPublishResult> | StudioPublishResult;
  onNavigateToPublishedReact?: (options: {
    postId?: string;
    threadRootId?: string;
    publishToFeed: boolean;
    series?: ReactSeriesMetadata;
  }) => void;
}

type FullscreenStep = 'CAMERA_CAPTURE' | 'INSTANT_PREVIEW' | 'PUBLISHED_SUCCESS';

// ============================================================================
// GÉOMÉTRIE DU FILIGRANE DROP ÉPURÉ (1080 × 1080 CARRÉ 1:1 FULL HD)
// - Format strictement identique entre la capture, le rendu et la diffusion sur le Fil
// - Uniquement le logo officiel DROP + le QR Code dynamique
// ============================================================================
const CANVAS_W = 1080;
const CANVAS_H = 1080;

const OFFICIAL_DROP_LOGO_SRC = '/drop-logo.png?v=2';

// Dimensions du logo officiel écrit DROP sur le canvas 1080×1080 (ratio 5:1 préservé)
const DROP_LOGO_W = 200;
const DROP_LOGO_H = 40;
const DROP_LOGO_OPACITY = 0.35;

// Dimensions et position du QR Code dynamique permettant de scanner vers la chanson sur Drop
const QR_SIZE = 132;
const QR_LEFT_X = CANVAS_W - QR_SIZE - 36;
const QR_TOP_Y = CANVAS_H - QR_SIZE - 36;

// Cycle temporel exact du logo DROP :
// Visible durant 2 secondes (2000 ms), puis disparaît 1/8 de seconde (125 ms)
// pour réapparaître ailleurs sur l'écran aléatoirement.
const LOGO_VISIBLE_MS = 2000;
const LOGO_HIDDEN_MS = 125; // 1/8 de seconde = 125 ms
const LOGO_CYCLE_MS = LOGO_VISIBLE_MS + LOGO_HIDDEN_MS; // 2125 ms

interface LogoPosition {
  x: number;
  y: number;
}

/**
 * Calcule une position aléatoire (x, y) sur l'écran 1080×1920 pour le logo officiel DROP
 * sans jamais se superposer au QR Code dynamique ni sortir des marges de sécurité.
 */
function pickRandomDropLogoPosition(prev?: LogoPosition): LogoPosition {
  const marginX = 64;
  const marginTop = 96;
  const marginBottom = 96;

  const minX = marginX;
  const maxX = CANVAS_W - DROP_LOGO_W - marginX;
  const minY = marginTop;
  const maxY = CANVAS_H - DROP_LOGO_H - marginBottom;

  // Zone de sécurité autour du QR Code
  const qrSafePad = 36;
  const qrBoxLeft = QR_LEFT_X - qrSafePad;
  const qrBoxRight = QR_LEFT_X + QR_SIZE + qrSafePad;
  const qrBoxTop = QR_TOP_Y - qrSafePad;
  const qrBoxBottom = QR_TOP_Y + QR_SIZE + qrSafePad;

  for (let attempt = 0; attempt < 30; attempt++) {
    const x = Math.round(minX + Math.random() * (maxX - minX));
    const y = Math.round(minY + Math.random() * (maxY - minY));

    const logoRight = x + DROP_LOGO_W;
    const logoBottom = y + DROP_LOGO_H;

    const overlapsQr =
      x < qrBoxRight &&
      logoRight > qrBoxLeft &&
      y < qrBoxBottom &&
      logoBottom > qrBoxTop;

    if (overlapsQr) continue;

    if (!prev) {
      return { x, y };
    }

    const dist = Math.hypot(x - prev.x, y - prev.y);
    if (dist >= 220) {
      return { x, y };
    }
  }

  return {
    x: Math.round(minX + Math.random() * (maxX - minX)),
    y: Math.round(minY + Math.random() * (QR_TOP_Y - DROP_LOGO_H - 60 - minY)),
  };
}

/**
 * Dessin vectoriel de secours fidèle au logo officiel blanc "DROP"
 * au cas où l'image PNG n'est pas encore décodée à la toute première frame.
 */
function drawFallbackOfficialDropLogo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#FFFFFF';

  const scaleX = w / 440;
  const scaleY = h / 100;
  ctx.scale(scaleX, scaleY);

  // Lettre D avec fente diagonale et triangle Play
  const dW = 108;
  const dH = 100;
  const r = dH / 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(dW - r, 0);
  ctx.arc(dW - r, r, r, -Math.PI / 2, Math.PI / 2, false);
  ctx.lineTo(0, dH);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.moveTo(-2, 52);
  ctx.lineTo(36, 18);
  ctx.lineTo(80, 50);
  ctx.lineTo(36, 82);
  ctx.lineTo(24, 82);
  ctx.lineTo(24, 48);
  ctx.lineTo(-2, 70);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(35, 30);
  ctx.lineTo(68, 50);
  ctx.lineTo(35, 70);
  ctx.closePath();
  ctx.fill();

  const strokeT = 20;

  // Lettre R
  const rx = 124;
  const rw = 92;
  const bowlH = 58;
  ctx.fillRect(rx, 0, strokeT, dH);
  ctx.fillRect(rx, 0, rw - 28, strokeT);
  ctx.fillRect(rx, bowlH - strokeT, rw - 28, strokeT);
  ctx.beginPath();
  ctx.arc(rx + rw - 28, bowlH / 2, bowlH / 2, -Math.PI / 2, Math.PI / 2, false);
  ctx.arc(rx + rw - 28, bowlH / 2, bowlH / 2 - strokeT, Math.PI / 2, -Math.PI / 2, true);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(rx + rw - 48, bowlH - 2);
  ctx.lineTo(rx + rw - 24, bowlH - 2);
  ctx.lineTo(rx + rw, dH);
  ctx.lineTo(rx + rw - 24, dH);
  ctx.closePath();
  ctx.fill();

  // Lettre O
  const ox = 230;
  const ow = 104;
  ctx.beginPath();
  ctx.ellipse(ox + ow / 2, dH / 2, ow / 2, dH / 2, 0, 0, Math.PI * 2);
  ctx.ellipse(
    ox + ow / 2,
    dH / 2,
    ow / 2 - strokeT - 2,
    dH / 2 - strokeT,
    0,
    0,
    Math.PI * 2,
    true
  );
  ctx.fill('evenodd');

  // Lettre P
  const px = 350;
  const pw = 90;
  const pBowlH = 60;
  ctx.fillRect(px, 0, strokeT, dH);
  ctx.fillRect(px, 0, pw - 28, strokeT);
  ctx.fillRect(px, pBowlH - strokeT, pw - 28, strokeT);
  ctx.beginPath();
  ctx.arc(px + pw - 28, pBowlH / 2, pBowlH / 2, -Math.PI / 2, Math.PI / 2, false);
  ctx.arc(px + pw - 28, pBowlH / 2, pBowlH / 2 - strokeT, Math.PI / 2, -Math.PI / 2, true);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

export const DropTrendMagazineStudio: React.FC<DropTrendMagazineStudioProps> = ({
  track,
  isOpen,
  onClose,
  onPauseMainPlayer,
  initialCaptureMode = 'DROP_MUSIC_30S',
  initialTargetSubject,
  initialSeriesContext = null,
  existingCreatorSeries = [],
  currentUserId,
  availableTargets = [],
  catalogueAudioLookup = [],
  onPublishVideoToDrop,
  onNavigateToPublishedReact,
}) => {
  const defaultTrackTarget: SocialTargetSubject = useMemo(
    () => ({
      kind: 'TRACK',
      trackId: track.id,
      entityName: track.artist,
      title: track.title,
      subtitle: track.artist,
      genre: track.category,
      cover: track.cover || '',
      artworkType: track.artworkType,
      bpm: track.bpm,
    }),
    [track]
  );

  const [captureMode, setCaptureMode] = useState<StudioAudioCaptureMode>(initialCaptureMode);
  const [mediaFormat, setMediaFormat] = useState<StudioMediaFormat>('VIDEO_1_1');
  const [activeTarget, setActiveTarget] = useState<SocialTargetSubject>(
    initialTargetSubject || defaultTrackTarget
  );
  const [activeSeriesContext, setActiveSeriesContext] =
    useState<StudioSeriesLaunchContext | null>(initialSeriesContext);
  const [seriesDraftEnabled, setSeriesDraftEnabled] = useState<boolean>(
    Boolean(initialSeriesContext)
  );
  const [seriesDraftTitle, setSeriesDraftTitle] = useState<string>(
    initialSeriesContext?.seriesTitle || `Série ${(initialTargetSubject || defaultTrackTarget).title}`
  );
  const [seriesDraftPlanned, setSeriesDraftPlanned] = useState<number>(
    Math.min(MAX_REACT_SERIES_EPISODES, Math.max(2, initialSeriesContext?.plannedTotalEpisodes ?? 3))
  );
  const [isTrackPickerOpen, setIsTrackPickerOpen] = useState<boolean>(false);
  const [isSeriesDrawerOpen, setIsSeriesDrawerOpen] = useState<boolean>(false);
  const [previewVolume, setPreviewVolume] = useState<number>(1);
  const [textOverlay, setTextOverlay] = useState<ReactTextOverlayConfig | null>(null);
  const [stickers, setStickers] = useState<ReactStickerOverlayItem[]>([]);
  const [publishedResult, setPublishedResult] = useState<{
    destination: ReactPublishDestination;
    publishToFeed: boolean;
    series?: ReactSeriesMetadata;
  } | null>(null);

  // Moteur de pré-écoute acoustique du Drop dans la liste déroulante des morceaux
  const dropPreviewEngine = useTargetDropAudioPreview(onPauseMainPlayer);

  const resolvedSelectedAudio = useMemo(() => {
    const tid = activeTarget.trackId || track.id;
    const found = catalogueAudioLookup.find((item) => item.id === tid);
    return {
      id: tid,
      audioUrl: found?.audioUrl ?? (tid === track.id ? track.audioUrl : undefined),
      dropStart: Math.max(0, found?.dropStart ?? track.dropStart ?? 0),
      dropDuration: Math.min(30, Math.max(5, found?.dropDuration ?? track.dropDuration ?? 30)),
      cover: activeTarget.cover || found?.cover || track.cover,
    };
  }, [activeTarget, catalogueAudioLookup, track]);

  // Verrouillage strict sur les 30 secondes max du Drop de la chanson sélectionnée
  const maxAllowedDropDuration = resolvedSelectedAudio.dropDuration;
  const dropStartSec = resolvedSelectedAudio.dropStart;
  const dropEndSec = dropStartSec + maxAllowedDropDuration;
  const [micLevel01, setMicLevel01] = useState<number>(0);
  const micSessionRef = useRef<VoiceMicSession | null>(null);

  // Console Broadcast Radio Live (Voix + Musique + Auto-Duck dynamique + Manuel)
  const [startWithMusicPlaying, setStartWithMusicPlaying] = useState<boolean>(false);
  const [duckPreset, setDuckPreset] = useState<DuckPresetId>('RADIO');
  const [manualVoiceGainPct, setManualVoiceGainPct] = useState<number>(100);
  const [manualMusicGainPct, setManualMusicGainPct] = useState<number>(85);
  const [mixerTelemetry, setMixerTelemetry] = useState<BroadcastMixerTelemetry>({
    voiceLevel01: 0,
    musicLevel01: 0,
    isVoiceDucking: false,
    musicReductionDb: 0,
    isMusicPlaying: false,
    isMicMuted: false,
    micAvailable: true,
    musicAvailable: true,
    musicPositionSec: 0,
    duckPreset: 'RADIO',
    manualVoiceGainPct: 100,
    manualMusicGainPct: 85,
  });
  const broadcastMixerRef = useRef<StudioBroadcastAudioMixer | null>(null);
  const mediaFormatRef = useRef<StudioMediaFormat>(mediaFormat);
  mediaFormatRef.current = mediaFormat;
  const activeTargetRef = useRef<SocialTargetSubject>(activeTarget);
  activeTargetRef.current = activeTarget;
  const micLevelRef = useRef<number>(micLevel01);
  micLevelRef.current = micLevel01;

  const [step, setStep] = useState<FullscreenStep>('CAMERA_CAPTURE');
  const [seriesBannerHint, setSeriesBannerHint] = useState<string | null>(null);
  const wasOpenRef = useRef<boolean>(false);

  // Initialiser le studio UNIQUEMENT à l'ouverture (false -> true) pour ne JAMAIS écraser l'état lors des re-rendus parents
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      onPauseMainPlayerRef.current?.();
      globalAudioCoordinator.forceStopAll();
      setStep('CAMERA_CAPTURE');
      setCaptureMode(initialCaptureMode);
      setMediaFormat('VIDEO_1_1');
      setActiveTarget(initialTargetSubject || defaultTrackTarget);
      setActiveSeriesContext(initialSeriesContext ?? null);
      setSeriesDraftEnabled(Boolean(initialSeriesContext));
      setSeriesDraftTitle(
        initialSeriesContext?.seriesTitle ||
          `Série ${(initialTargetSubject || defaultTrackTarget).title}`
      );
      setSeriesDraftPlanned(
        Math.min(
          MAX_REACT_SERIES_EPISODES,
          Math.max(2, initialSeriesContext?.plannedTotalEpisodes ?? 3)
        )
      );
      setSeriesBannerHint(null);
      setIsTrackPickerOpen(false);
      setIsSeriesDrawerOpen(false);
      setTextOverlay(null);
      setStickers([]);
      setPreviewVolume(1);
      setPublishedResult(null);
    } else if (!isOpen) {
      wasOpenRef.current = false;
    }
  }, [
    isOpen,
    initialCaptureMode,
    initialTargetSubject,
    initialSeriesContext,
    defaultTrackTarget,
  ]);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [cameraReady, setCameraReady] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<boolean>(false);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [activeDeviceIndex, setActiveDeviceIndex] = useState<number>(0);

  // Réglages vidéo du studio carré 1080×1080 (tous appliqués en direct ET dans le rendu final)
  const [videoConfigOpen, setVideoConfigOpen] = useState<boolean>(false);
  const [videoFilterId, setVideoFilterId] = useState<StudioVideoFilterId>('NATUREL');
  const [videoQualityId, setVideoQualityId] = useState<StudioVideoQualityId>('HD_1080');
  const [maxDurationChoice, setMaxDurationChoice] = useState<15 | 30>(30);
  const [countdownChoice, setCountdownChoice] = useState<0 | 3 | 5>(0);
  const [countdownRemaining, setCountdownRemaining] = useState<number>(0);
  const [mirrorFrontCamera, setMirrorFrontCamera] = useState<boolean>(true);
  const [showFramingGrid, setShowFramingGrid] = useState<boolean>(true);
  const countdownTimerRef = useRef<number | null>(null);

  const activeVideoFilterCss =
    STUDIO_VIDEO_FILTERS.find((f) => f.id === videoFilterId)?.cssFilter || 'none';
  const activeVideoBitrate =
    STUDIO_VIDEO_QUALITIES.find((q) => q.id === videoQualityId)?.bitrate || 6_000_000;
  const activeVideoFilterCssRef = useRef<string>(activeVideoFilterCss);
  activeVideoFilterCssRef.current = activeVideoFilterCss;
  const mirrorFrontCameraRef = useRef<boolean>(mirrorFrontCamera);
  mirrorFrontCameraRef.current = mirrorFrontCamera;

  // État d'enregistrement
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordedSeconds, setRecordedSeconds] = useState<number>(0);
  const [finalRecordedDuration, setFinalRecordedDuration] = useState<number>(0);

  // État de lecture / pause et barre de progression manipulable sur la prévisualisation
  const [isPreviewPlaying, setIsPreviewPlaying] = useState<boolean>(false);
  const [previewCurrentTime, setPreviewCurrentTime] = useState<number>(0);
  const [previewDuration, setPreviewDuration] = useState<number>(0);
  const [trimStartSec, setTrimStartSec] = useState<number>(0);
  const [trimEndSec, setTrimEndSec] = useState<number>(0);

  // URL de la vidéo brute (pour l'aperçu avec le filigrane superposé sans double incrustation)
  const [rawPreviewVideoUrl, setRawPreviewVideoUrl] = useState<string | null>(null);
  // URL & Blob de la vidéo 1080×1920 avec le filigrane DROP gravé dedans (pour téléchargement & partage)
  const [watermarkedVideoUrl, setWatermarkedVideoUrl] = useState<string | null>(null);
  const [watermarkedVideoBlob, setWatermarkedVideoBlob] = useState<Blob | null>(null);
  const [recordedMimeExtension, setRecordedMimeExtension] = useState<'mp4' | 'webm'>('webm');

  // Confirmation visuelle discrète sur les boutons d'actions rapides
  const [savedToGalleryDone, setSavedToGalleryDone] = useState<boolean>(false);

  // Position et cycle du logo officiel DROP (2s visible / 1/8s masqué / aléatoire)
  const logoPosRef = useRef<LogoPosition>(pickRandomDropLogoPosition());
  const logoCycleIndexRef = useRef<number>(0);
  const logoCycleStartRef = useRef<number>(performance.now());
  const officialLogoImgRef = useRef<HTMLImageElement | null>(null);
  const trackCoverImgRef = useRef<HTMLImageElement | null>(null);

  // Préchargement de la pochette officielle du morceau sélectionné pour le mode affiche
  useEffect(() => {
    if (resolvedSelectedAudio.cover) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = resolvedSelectedAudio.cover;
      img.onload = () => {
        trackCoverImgRef.current = img;
      };
    }
  }, [resolvedSelectedAudio.cover]);

  // Références vidéo, canvas et audio
  const liveViewfinderVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const blurredPreviewVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraOffscreenVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const nativeFileInputRef = useRef<HTMLInputElement | null>(null);
  const onPauseMainPlayerRef = useRef(onPauseMainPlayer);
  onPauseMainPlayerRef.current = onPauseMainPlayer;

  const exportWatermarkedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportRawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewWatermarkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);

  const watermarkedRecorderRef = useRef<MediaRecorder | null>(null);
  const rawRecorderRef = useRef<MediaRecorder | null>(null);
  const watermarkedChunksRef = useRef<Blob[]>([]);
  const rawChunksRef = useRef<Blob[]>([]);
  const recordingStartTimeRef = useRef<number>(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);

  // Préchargement du logo officiel DROP ci-joint (Drop-logo-officiel.png)
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = OFFICIAL_DROP_LOGO_SRC;
    img.onload = () => {
      officialLogoImgRef.current = img;
    };
  }, []);

  // Lien direct vers le Titre, Projet ou Artiste tagué dans DROP pour le QR Code dynamique
  const songDirectUrl = useMemo(
    () => buildDynamicTargetQrUrl(activeTarget, track.id),
    [activeTarget, track.id]
  );

  // Génération du QR code dynamique dès le chargement du titre
  useEffect(() => {
    const offscreenQr = document.createElement('canvas');
    offscreenQr.width = QR_SIZE;
    offscreenQr.height = QR_SIZE;

    QRCode.toCanvas(
      offscreenQr,
      songDirectUrl,
      {
        width: QR_SIZE,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#000000',
          light: '#FFFFFF',
        },
      },
      (err) => {
        if (!err) {
          qrCanvasRef.current = offscreenQr;
        }
      }
    );
  }, [songDirectUrl]);

  // Nettoyage flux caméra
  const stopCameraStream = useCallback(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    if (cameraOffscreenVideoRef.current) {
      cameraOffscreenVideoRef.current.srcObject = null;
      cameraOffscreenVideoRef.current = null;
    }
    if (liveViewfinderVideoRef.current) {
      liveViewfinderVideoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  // Nettoyage immédiat de l'audio du Drop, du mixeur broadcast et du microphone vocal
  const stopDropAudioPlayback = useCallback(() => {
    dropPreviewEngine.stopPreview();
    if (broadcastMixerRef.current) {
      broadcastMixerRef.current.stop();
      broadcastMixerRef.current = null;
    }
    if (micSessionRef.current) {
      micSessionRef.current.stop();
      micSessionRef.current = null;
    }
    setMicLevel01(0);
    setMixerTelemetry((prev) => ({
      ...prev,
      voiceLevel01: 0,
      musicLevel01: 0,
      isVoiceDucking: false,
      musicReductionDb: 0,
      isMusicPlaying: false,
      isMicMuted: false,
    }));
    if (htmlAudioRef.current) {
      try {
        htmlAudioRef.current.pause();
        htmlAudioRef.current.src = '';
      } catch {
        // Ignore
      }
      htmlAudioRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close();
      } catch {
        // Ignore
      }
      audioCtxRef.current = null;
    }
  }, []);

  useEffect(() => {
    return globalAudioCoordinator.register('STUDIO_VIDEO_PREVIEW', () => {
      if (previewVideoRef.current) previewVideoRef.current.pause();
      if (blurredPreviewVideoRef.current) blurredPreviewVideoRef.current.pause();
      setIsPreviewPlaying(false);
    });
  }, []);

  // Connexion robuste à la caméra native ou web (mobile, tablette, PC) avec paliers de repli
  const startLiveCamera = useCallback(
    async (
      facing: 'user' | 'environment' = 'user',
      preferredDeviceId?: string
    ) => {
      stopCameraStream();
      setCameraError(false);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(true);
        setCameraReady(false);
        return;
      }

      const constraintAttempts: MediaStreamConstraints[] = [];

      if (preferredDeviceId) {
        constraintAttempts.push({
          video: {
            deviceId: { exact: preferredDeviceId },
            width: { ideal: 1080 },
            height: { ideal: 1080 },
            aspectRatio: { ideal: 1 },
          },
          audio: false,
        });
        constraintAttempts.push({
          video: { deviceId: { exact: preferredDeviceId } },
          audio: false,
        });
      }

      // Palier 1 : caméra avant/arrière format carré strict 1080×1080 (1:1 DROP)
      constraintAttempts.push({
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1080 },
          height: { ideal: 1080 },
          aspectRatio: { ideal: 1 },
        },
        audio: false,
      });

      // Palier 2 : caméra avant/arrière HD (recadrée automatiquement en carré 1080×1080)
      constraintAttempts.push({
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1080 },
          height: { ideal: 1080 },
        },
        audio: false,
      });

      // Palier 3 : caméra avant/arrière simple (recadrée en 9:16 1080×1920)
      constraintAttempts.push({
        video: { facingMode: facing },
        audio: false,
      });

      // Palier 4 : toute caméra disponible sur l'appareil (PC / Mac / Tablette / Mobile)
      constraintAttempts.push({
        video: true,
        audio: false,
      });

      let acquiredStream: MediaStream | null = null;

      for (const constraints of constraintAttempts) {
        try {
          acquiredStream = await navigator.mediaDevices.getUserMedia(constraints);
          if (acquiredStream && acquiredStream.getVideoTracks().length > 0) {
            break;
          }
        } catch {
          // Essayer le palier suivant
        }
      }

      // Palier 4 : énumération directe des périphériques vidéo si les contraintes standard ont échoué
      if (!acquiredStream) {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const cams = devices.filter((d) => d.kind === 'videoinput');
          for (const cam of cams) {
            if (!cam.deviceId) continue;
            try {
              acquiredStream = await navigator.mediaDevices.getUserMedia({
                video: { deviceId: { exact: cam.deviceId } },
                audio: false,
              });
              if (acquiredStream) break;
            } catch {
              // Continuer
            }
          }
        } catch {
          // Ignore
        }
      }

      if (!acquiredStream) {
        setCameraError(true);
        setCameraReady(false);
        return;
      }

      cameraStreamRef.current = acquiredStream;

      // Mettre à jour la liste des caméras disponibles (utile sur PC multi-webcam ou mobile multi-capteur)
      try {
        const allDevices = await navigator.mediaDevices.enumerateDevices();
        const cams = allDevices.filter((d) => d.kind === 'videoinput');
        setVideoDevices(cams);
      } catch {
        // Ignore
      }

      // Élément vidéo offscreen pour le dessin Canvas 1080×1920
      const vid = document.createElement('video');
      vid.srcObject = acquiredStream;
      vid.muted = true;
      vid.playsInline = true;
      vid.setAttribute('playsinline', 'true');
      vid.setAttribute('webkit-playsinline', 'true');
      try {
        await vid.play();
      } catch {
        // Ignore
      }
      cameraOffscreenVideoRef.current = vid;

      // Attacher immédiatement au viseur plein écran
      if (liveViewfinderVideoRef.current) {
        liveViewfinderVideoRef.current.srcObject = acquiredStream;
        liveViewfinderVideoRef.current.play().catch(() => {});
      }

      setCameraFacing(facing);
      setCameraReady(true);
      setCameraError(false);
    },
    [stopCameraStream]
  );

  // S'assurer que le viseur vidéo plein écran reçoit toujours le MediaStream actif
  useEffect(() => {
    if (
      isOpen &&
      step === 'CAMERA_CAPTURE' &&
      cameraStreamRef.current &&
      liveViewfinderVideoRef.current
    ) {
      if (liveViewfinderVideoRef.current.srcObject !== cameraStreamRef.current) {
        liveViewfinderVideoRef.current.srcObject = cameraStreamRef.current;
      }
      liveViewfinderVideoRef.current.play().catch(() => {});
    }
  }, [isOpen, step, cameraReady]);

  // Initialisation à l'ouverture de l'interface Trend (sans dépendance instable qui couperait la caméra)
  useEffect(() => {
    if (isOpen) {
      onPauseMainPlayerRef.current();
      setStep('CAMERA_CAPTURE');
      setIsRecording(false);
      setIsPreviewPlaying(false);
      setRecordedSeconds(0);
      setSavedToGalleryDone(false);
      logoCycleStartRef.current = performance.now();
      logoCycleIndexRef.current = 0;
      logoPosRef.current = pickRandomDropLogoPosition();
      startLiveCamera('user');
    } else {
      stopDropAudioPlayback();
      stopCameraStream();
      setIsRecording(false);
      setIsPreviewPlaying(false);
    }
    return () => {
      stopDropAudioPlayback();
      stopCameraStream();
    };
  }, [isOpen, track.id, startLiveCamera, stopDropAudioPlayback, stopCameraStream]);

  // ==========================================================================
  // MOTEUR AUDIO BROADCAST RADIO (VOIX + MUSIQUE LIVE + AUTO-DUCK DYNAMIQUE)
  // ==========================================================================
  const startDropAudioStrict = useCallback(
    async (forceStartMusicOff = false): Promise<MediaStreamTrack | null> => {
      stopDropAudioPlayback();

      const mixer = await createStudioBroadcastAudioMixer({
        trackId: resolvedSelectedAudio.id,
        audioUrl: resolvedSelectedAudio.audioUrl,
        dropStartSec,
        dropEndSec,
        startWithMusicPlaying: forceStartMusicOff ? false : startWithMusicPlaying,
        duckPreset,
        manualVoiceGainPct,
        manualMusicGainPct,
        onTelemetry: (t) => {
          setMixerTelemetry(t);
          setMicLevel01(t.voiceLevel01);
        },
      });
      broadcastMixerRef.current = mixer;
      setMixerTelemetry(mixer.getTelemetry());
      return mixer.audioTrack;
    },
    [
      resolvedSelectedAudio.id,
      resolvedSelectedAudio.audioUrl,
      dropStartSec,
      dropEndSec,
      startWithMusicPlaying,
      duckPreset,
      manualVoiceGainPct,
      manualMusicGainPct,
      stopDropAudioPlayback,
    ]
  );

  const handleToggleLiveMusic = useCallback(() => {
    const mixer = broadcastMixerRef.current;
    if (!mixer) return;
    void mixer.toggleMusic().then(() => {
      setMixerTelemetry(mixer.getTelemetry());
    });
  }, []);

  const handleCueLiveDrop = useCallback(() => {
    const mixer = broadcastMixerRef.current;
    if (!mixer) return;
    void mixer.cueToDrop().then(() => {
      setMixerTelemetry(mixer.getTelemetry());
    });
  }, []);

  const handleToggleLiveMicMute = useCallback(() => {
    const mixer = broadcastMixerRef.current;
    if (!mixer) return;
    const nextMuted = !mixer.getTelemetry().isMicMuted;
    mixer.setMicMuted(nextMuted);
    setMixerTelemetry(mixer.getTelemetry());
  }, []);

  const handleChangeDuckPreset = useCallback((nextPreset: DuckPresetId) => {
    setDuckPreset(nextPreset);
    if (broadcastMixerRef.current) {
      broadcastMixerRef.current.setDuckPreset(nextPreset);
      setMixerTelemetry(broadcastMixerRef.current.getTelemetry());
    }
  }, []);

  const handleChangeManualVoiceGainPct = useCallback((pct: number) => {
    setManualVoiceGainPct(pct);
    broadcastMixerRef.current?.setManualMixLevels({ voiceGainPct: pct });
  }, []);

  const handleChangeManualMusicGainPct = useCallback((pct: number) => {
    setManualMusicGainPct(pct);
    broadcastMixerRef.current?.setManualMixLevels({ musicGainPct: pct });
  }, []);

  // Raccourci clavier [Espace] pendant l'enregistrement : Lancer / Couper la musique en direct sans couper la voix
  useEffect(() => {
    if (!isOpen || !isRecording || activeTarget.kind === 'TOPIC') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        handleToggleLiveMusic();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isRecording, activeTarget.kind, handleToggleLiveMusic]);

  // ==========================================================================
  // DESSIN DU NOUVEAU FILIGRANE DROP (1080×1920)
  // - UNIQUEMENT le logo officiel DROP (visible 2s / masqué 1/8s / aléatoire)
  // - ET le QR Code dynamique pointant vers la chanson sur le lecteur Drop
  // ==========================================================================
  const drawMandatoryDropWatermarkLayer = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      currentLogoState: { visible: boolean; x: number; y: number }
    ) => {
      ctx.save();

      // 1. Logo officiel "DROP" animé (opacité 31%, plus petit, visible 2s, disparaît 1/8s, réapparaît ailleurs aléatoirement)
      if (currentLogoState.visible) {
        ctx.save();
        ctx.globalAlpha = DROP_LOGO_OPACITY; // Opacité abaissée à 31%
        ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 2;

        const logoImg = officialLogoImgRef.current;
        if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
          const aspect = logoImg.naturalWidth / logoImg.naturalHeight;
          const drawW = DROP_LOGO_W;
          const drawH = Math.round(drawW / aspect);
          ctx.drawImage(
            logoImg,
            currentLogoState.x,
            currentLogoState.y,
            drawW,
            drawH
          );
        } else {
          drawFallbackOfficialDropLogo(
            ctx,
            currentLogoState.x,
            currentLogoState.y,
            DROP_LOGO_W,
            DROP_LOGO_H
          );
        }
        ctx.restore();
      }

      // 2. QR Code dynamique permettant de scanner et d'être redirigé vers la chanson sur le lecteur Drop
      if (qrCanvasRef.current) {
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
        ctx.shadowBlur = 14;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(QR_LEFT_X - 4, QR_TOP_Y - 4, QR_SIZE + 8, QR_SIZE + 8);
        ctx.drawImage(
          qrCanvasRef.current,
          QR_LEFT_X,
          QR_TOP_Y,
          QR_SIZE,
          QR_SIZE
        );
        ctx.restore();
      }

      ctx.restore();
    },
    []
  );

  // ==========================================================================
  // BOUCLE DE RENDU TEMPS RÉEL (POUR L'EXPORT VIDÉO + L'APERÇU INSTANTANÉ)
  // ==========================================================================
  useEffect(() => {
    if (!isOpen) return;

    const renderFrame = (now: number) => {
      // Cycle exact : 2 secondes visible (2000 ms) / 1/8 de seconde masqué (125 ms)
      const cycleElapsedMs = now - logoCycleStartRef.current;
      const currentCycleIdx = Math.floor(cycleElapsedMs / LOGO_CYCLE_MS);
      const msInCurrentCycle = cycleElapsedMs % LOGO_CYCLE_MS;

      if (currentCycleIdx !== logoCycleIndexRef.current) {
        logoCycleIndexRef.current = currentCycleIdx;
        logoPosRef.current = pickRandomDropLogoPosition(logoPosRef.current);
      }

      const isVisibleNow = msInCurrentCycle < LOGO_VISIBLE_MS;
      const logoStateNow = {
        visible: isVisibleNow,
        x: logoPosRef.current.x,
        y: logoPosRef.current.y,
      };

      // Dessin du flux caméra (ou scène Audio React.) sur canvas 1080×1080
      const drawCameraBase = (ctx: CanvasRenderingContext2D) => {
        const isAudioOnly = mediaFormatRef.current === 'AUDIO_ONLY';
        const sourceVideo =
          !isAudioOnly &&
          cameraOffscreenVideoRef.current &&
          cameraOffscreenVideoRef.current.readyState >= 2
            ? cameraOffscreenVideoRef.current
            : !isAudioOnly &&
                liveViewfinderVideoRef.current &&
                liveViewfinderVideoRef.current.readyState >= 2
              ? liveViewfinderVideoRef.current
              : null;

        if (isAudioOnly) {
          const grad = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
          grad.addColorStop(0, '#090C10');
          grad.addColorStop(0.5, '#0F1512');
          grad.addColorStop(1, '#07090C');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

          const coverImg = trackCoverImgRef.current;
          if (coverImg && coverImg.complete && coverImg.naturalWidth > 0) {
            ctx.save();
            ctx.globalAlpha = 0.24;
            ctx.filter = 'blur(36px)';
            ctx.drawImage(coverImg, -40, -40, CANVAS_W + 80, CANVAS_H + 80);
            ctx.restore();

            ctx.save();
            ctx.drawImage(coverImg, 360, 150, 360, 360);
            ctx.strokeStyle = 'rgba(34, 229, 69, 0.7)';
            ctx.lineWidth = 6;
            ctx.strokeRect(360, 150, 360, 360);
            ctx.restore();
          }

          // Titre morceau ou sujet centré
          ctx.save();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 44px "DM Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(activeTargetRef.current.title.slice(0, 28), CANVAS_W / 2, 590);
          ctx.fillStyle = '#22E545';
          ctx.font = '700 28px "DM Sans", sans-serif';
          ctx.fillText(activeTargetRef.current.entityName.slice(0, 32), CANVAS_W / 2, 636);

          // Barres d'onde réactives au micro
          const energy = Math.max(0.15, micLevelRef.current);
          const barCount = 24;
          const totalW = 680;
          const startX = (CANVAS_W - totalW) / 2;
          const baseY = 820;
          for (let i = 0; i < barCount; i += 1) {
            const wave = 0.35 + 0.65 * Math.abs(Math.sin(now * 0.008 + i * 0.6));
            const h = Math.round(32 + wave * energy * 165);
            ctx.fillStyle = i < 12 ? '#22E545' : i < 18 ? '#1AD1B8' : '#7B5CFF';
            ctx.fillRect(startX + i * 28, baseY - h / 2, 16, h);
          }
          ctx.restore();
          return;
        }

        if (sourceVideo) {
          const vw = sourceVideo.videoWidth || 1080;
          const vh = sourceVideo.videoHeight || 1080;
          const shouldMirror = cameraFacing === 'user' && mirrorFrontCameraRef.current;
          const liveFilter = activeVideoFilterCssRef.current;

          // Couche 1 : Fond vidéo en mode flou (zéro bordure noire)
          const coverScale = Math.max(CANVAS_W / vw, CANVAS_H / vh) * 1.12;
          const bgW = vw * coverScale;
          const bgH = vh * coverScale;
          const bgX = (CANVAS_W - bgW) / 2;
          const bgY = (CANVAS_H - bgH) / 2;

          ctx.save();
          ctx.filter = 'blur(32px) brightness(0.82)';
          if (shouldMirror) {
            ctx.translate(CANVAS_W, 0);
            ctx.scale(-1, 1);
            ctx.drawImage(sourceVideo, CANVAS_W - bgX - bgW, bgY, bgW, bgH);
          } else {
            ctx.drawImage(sourceVideo, bgX, bgY, bgW, bgH);
          }
          ctx.restore();

          // Couche 2 : Vidéo principale carré 1080×1080 plein cadre avec filtre sélectionné
          const scale = Math.max(CANVAS_W / vw, CANVAS_H / vh);
          const dw = vw * scale;
          const dh = vh * scale;
          const dx = (CANVAS_W - dw) / 2;
          const dy = (CANVAS_H - dh) / 2;

          ctx.save();
          if (liveFilter && liveFilter !== 'none') {
            ctx.filter = liveFilter;
          }
          if (shouldMirror) {
            ctx.translate(CANVAS_W, 0);
            ctx.scale(-1, 1);
            ctx.drawImage(sourceVideo, CANVAS_W - dx - dw, dy, dw, dh);
          } else {
            ctx.drawImage(sourceVideo, dx, dy, dw, dh);
          }
          ctx.restore();
        } else {
          // Mode visuel magazine Pop Star de secours (aucun écran noir, enregistrement toujours garanti)
          const coverImg = trackCoverImgRef.current;
          if (coverImg && coverImg.complete && coverImg.naturalWidth > 0) {
            ctx.save();
            ctx.filter = 'blur(44px) brightness(0.65)';
            ctx.drawImage(coverImg, -60, -60, CANVAS_W + 120, CANVAS_H + 120);
            ctx.restore();

            const cardW = 760;
            const cardH = 760;
            const cardX = (CANVAS_W - cardW) / 2;
            const cardY = (CANVAS_H - cardH) / 2 - 100;

            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0.7)';
            ctx.shadowBlur = 50;
            ctx.shadowOffsetY = 25;
            ctx.drawImage(coverImg, cardX, cardY, cardW, cardH);
            ctx.restore();
          } else {
            const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
            grad.addColorStop(0, '#1c080d');
            grad.addColorStop(0.5, '#0e0e14');
            grad.addColorStop(1, '#050508');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
          }
        }
      };

      // 1. Mise à jour des canvas d'enregistrement pendant la prise de vue
      if (step === 'CAMERA_CAPTURE') {
        const wmCanvas = exportWatermarkedCanvasRef.current;
        if (wmCanvas) {
          const wmCtx = wmCanvas.getContext('2d');
          if (wmCtx) {
            drawCameraBase(wmCtx);
            drawMandatoryDropWatermarkLayer(wmCtx, logoStateNow);
          }
        }

        const rawCanvas = exportRawCanvasRef.current;
        if (rawCanvas) {
          const rawCtx = rawCanvas.getContext('2d');
          if (rawCtx) {
            drawCameraBase(rawCtx);
          }
        }
      }

      // 2. Mise à jour du filigrane DROP en direct sur l'écran de prévisualisation instantanée
      if (step === 'INSTANT_PREVIEW') {
        const prevCanvas = previewWatermarkCanvasRef.current;
        if (prevCanvas) {
          const prevCtx = prevCanvas.getContext('2d');
          if (prevCtx) {
            prevCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
            drawMandatoryDropWatermarkLayer(prevCtx, logoStateNow);
          }
        }
      }

      animFrameRef.current = requestAnimationFrame(renderFrame);
    };

    animFrameRef.current = requestAnimationFrame(renderFrame);
    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [
    isOpen,
    step,
    cameraReady,
    cameraFacing,
    drawMandatoryDropWatermarkLayer,
  ]);

  // ==========================================================================
  // DÉMARRAGE & ARRÊT DE L'ENREGISTREMENT PLEIN ÉCRAN
  // (COUPURE IMMÉDIATE DE L'AUDIO DU DROP DÈS QUE L'ENREGISTREMENT EST COUPÉ)
  // ==========================================================================
  const stopTrendRecording = useCallback(() => {
    // 1. Couper immédiatement l'audio du Drop dès que l'enregistrement est coupé
    stopDropAudioPlayback();
    globalAudioCoordinator.release('STUDIO_RECORDING_DROP');
    setIsRecording(false);

    // 2. Arrêter les enregistreurs vidéo
    if (
      watermarkedRecorderRef.current &&
      watermarkedRecorderRef.current.state !== 'inactive'
    ) {
      try {
        watermarkedRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    if (
      rawRecorderRef.current &&
      rawRecorderRef.current.state !== 'inactive'
    ) {
      try {
        rawRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
  }, [stopDropAudioPlayback]);

  const startTrendRecording = async () => {
    const wmCanvas = exportWatermarkedCanvasRef.current;
    const rawCanvas = exportRawCanvasRef.current;
    if (!wmCanvas) return;

    if (watermarkedVideoUrl) {
      URL.revokeObjectURL(watermarkedVideoUrl);
      setWatermarkedVideoUrl(null);
      setWatermarkedVideoBlob(null);
    }
    if (rawPreviewVideoUrl) {
      URL.revokeObjectURL(rawPreviewVideoUrl);
      setRawPreviewVideoUrl(null);
    }

    watermarkedChunksRef.current = [];
    rawChunksRef.current = [];
    setRecordedSeconds(0);
    setSavedToGalleryDone(false);
    setIsPreviewPlaying(false);
    globalAudioCoordinator.claim('STUDIO_RECORDING_DROP');
    setIsRecording(true);
    recordingStartTimeRef.current = performance.now();

    // Réinitialiser le cycle 2s / 1/8s du logo DROP au début de la prise
    logoCycleStartRef.current = performance.now();
    logoCycleIndexRef.current = 0;
    logoPosRef.current = pickRandomDropLogoPosition();

    // Lancement de l'audio :
    // - Si un morceau est sélectionné : le Mixeur Broadcast est TOUJOURS armé pour que
    //   l'utilisateur puisse jouer OU couper la musique à volonté tout en continuant à parler !
    // - Si Sujet libre (TOPIC) sans morceau : micro studio pur.
    let audioTrack: MediaStreamTrack | null = null;
    if (activeTarget.kind === 'TOPIC') {
      const mic = await startVoiceOpinionMicrophone();
      micSessionRef.current = mic;
      audioTrack = mic.audioTrack;
    } else {
      audioTrack = await startDropAudioStrict(captureMode === 'VOICE_OPINION_NO_MUSIC');
    }

    let chosenMime = 'video/webm;codecs=vp9,opus';
    let ext: 'mp4' | 'webm' = 'webm';
    if (typeof MediaRecorder !== 'undefined') {
      const mp4Candidates = [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/mp4;codecs=avc1',
        'video/mp4',
      ];
      const supportedMp4 = mp4Candidates.find((m) => MediaRecorder.isTypeSupported(m));
      if (supportedMp4) {
        chosenMime = supportedMp4;
        ext = 'mp4';
      } else if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')) {
        chosenMime = 'video/webm;codecs=vp9,opus';
        ext = 'webm';
      } else if (MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')) {
        chosenMime = 'video/webm;codecs=vp8,opus';
        ext = 'webm';
      } else if (MediaRecorder.isTypeSupported('video/webm')) {
        chosenMime = 'video/webm';
        ext = 'webm';
      }
    }
    setRecordedMimeExtension(ext);

    try {
      // Flux 1 : Vidéo 1080×1920 avec filigrane DROP gravé + audio du Drop
      const wmStream = wmCanvas.captureStream(30);
      if (audioTrack) {
        wmStream.addTrack(audioTrack);
      }

      const wmRecorder = new MediaRecorder(wmStream, {
        mimeType: chosenMime,
        videoBitsPerSecond: activeVideoBitrate,
      });

      wmRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          watermarkedChunksRef.current.push(ev.data);
        }
      };

      wmRecorder.onstop = () => {
        // S'assurer que l'audio du Drop est bien coupé dès la fin de l'enregistrement
        stopDropAudioPlayback();

        const elapsed = Math.min(
          30,
          Math.max(
            1,
            Math.round(
              (performance.now() - recordingStartTimeRef.current) / 1000
            )
          )
        );
        setFinalRecordedDuration(elapsed);
        setPreviewCurrentTime(0);
        setPreviewDuration(elapsed);
        setTrimStartSec(0);
        setTrimEndSec(elapsed);
        const wmBlob = new Blob(watermarkedChunksRef.current, {
          type: chosenMime,
        });
        const wmUrl = URL.createObjectURL(wmBlob);
        setWatermarkedVideoBlob(wmBlob);
        setWatermarkedVideoUrl(wmUrl);
        setIsRecording(false);
        setIsPreviewPlaying(false);
        // Bascule automatique et instantanée vers la prévisualisation avec filigrane DROP
        setStep('INSTANT_PREVIEW');
      };

      watermarkedRecorderRef.current = wmRecorder;
      wmRecorder.start(150);

      // Flux 2 : Vidéo caméra nue + piste audio enregistrée pour l'aperçu avec bouton Play/Pause
      if (rawCanvas) {
        try {
          const rawStream = rawCanvas.captureStream(30);
          if (audioTrack) {
            try {
              rawStream.addTrack(audioTrack.clone());
            } catch {
              // Ignore si le clonage n'est pas supporté
            }
          }
          const rawRecorder = new MediaRecorder(rawStream, {
            mimeType: chosenMime,
            videoBitsPerSecond: Math.max(1_200_000, Math.round(activeVideoBitrate * 0.85)),
          });
          rawRecorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) {
              rawChunksRef.current.push(ev.data);
            }
          };
          rawRecorder.onstop = () => {
            if (rawChunksRef.current.length > 0) {
              const rawBlob = new Blob(rawChunksRef.current, {
                type: chosenMime,
              });
              setRawPreviewVideoUrl(URL.createObjectURL(rawBlob));
            }
          };
          rawRecorderRef.current = rawRecorder;
          rawRecorder.start(150);
        } catch {
          rawRecorderRef.current = null;
        }
      }
    } catch {
      setIsRecording(false);
      stopDropAudioPlayback();
    }
  };

  // Arrêt automatique à 30 secondes max (contrôle total en Studio Live)
  useEffect(() => {
    if (!isRecording) return;
    const hardCapSec = maxDurationChoice;
    const interval = window.setInterval(() => {
      if (captureMode === 'VOICE_OPINION_NO_MUSIC' && micSessionRef.current) {
        setMicLevel01(micSessionRef.current.readLevel());
      }
      const elapsed =
        (performance.now() - recordingStartTimeRef.current) / 1000;
      if (elapsed >= hardCapSec) {
        setRecordedSeconds(hardCapSec);
        stopTrendRecording();
      } else {
        setRecordedSeconds(Number(elapsed.toFixed(1)));
      }
    }, 100);

    return () => window.clearInterval(interval);
  }, [isRecording, captureMode, maxAllowedDropDuration, maxDurationChoice, stopTrendRecording]);

  useEffect(() => {
    return () => {
      if (countdownTimerRef.current) {
        window.clearInterval(countdownTimerRef.current);
      }
    };
  }, []);

  const triggerRecordingWithOptionalCountdown = () => {
    setVideoConfigOpen(false);
    if (countdownChoice === 0) {
      void startTrendRecording();
      return;
    }
    if (countdownTimerRef.current) {
      window.clearInterval(countdownTimerRef.current);
    }
    let remaining = countdownChoice;
    setCountdownRemaining(remaining);
    countdownTimerRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (countdownTimerRef.current) {
          window.clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        setCountdownRemaining(0);
        void startTrendRecording();
      } else {
        setCountdownRemaining(remaining);
      }
    }, 1000);
  };

  // ==========================================================================
  // LECTURE / PAUSE & BARRE DE LECTURE MANIPULABLE SUR LA PRÉVISUALISATION
  // ==========================================================================
  const handleTogglePreviewPlayPause = useCallback(() => {
    const vid = previewVideoRef.current;
    const blurVid = blurredPreviewVideoRef.current;
    if (!vid) return;

    if (vid.paused || vid.ended) {
      vid.muted = false;
      vid
        .play()
        .then(() => {
          setIsPreviewPlaying(true);
          if (blurVid) {
            blurVid.currentTime = vid.currentTime;
            blurVid.play().catch(() => {});
          }
        })
        .catch(() => {
          // Repli muet si le navigateur bloque l'audio
          vid.muted = true;
          vid
            .play()
            .then(() => {
              setIsPreviewPlaying(true);
              if (blurVid) {
                blurVid.currentTime = vid.currentTime;
                blurVid.play().catch(() => {});
              }
            })
            .catch(() => {});
        });
    } else {
      vid.pause();
      if (blurVid) {
        blurVid.pause();
      }
      setIsPreviewPlaying(false);
    }
  }, []);

  const formatPreviewTime = (sec: number): string => {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const totalSec = Math.floor(sec);
    const mins = Math.floor(totalSec / 60);
    const remSec = totalSec % 60;
    return `${mins}:${remSec.toString().padStart(2, '0')}`;
  };

  // ==========================================================================
  // BASCULE CAMÉRA FACECAM / CAMÉRA ARRIÈRE (MOBILE, TABLETTE, PC)
  // ==========================================================================
  const handleToggleCameraFacing = () => {
    if (isRecording) return;
    const nextFacing = cameraFacing === 'user' ? 'environment' : 'user';
    if (videoDevices.length > 1) {
      const nextIdx = (activeDeviceIndex + 1) % videoDevices.length;
      setActiveDeviceIndex(nextIdx);
      startLiveCamera(nextFacing, videoDevices[nextIdx]?.deviceId);
    } else {
      startLiveCamera(nextFacing);
    }
  };

  // Prise en charge de la caméra native du système si l'utilisateur l'ouvre via le capteur natif
  const handleNativeCameraFileCapture = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopDropAudioPlayback();
    const url = URL.createObjectURL(file);
    setRawPreviewVideoUrl(url);
    setWatermarkedVideoBlob(file);
    setWatermarkedVideoUrl(url);
    setFinalRecordedDuration(15);
    setIsPreviewPlaying(false);
    setStep('INSTANT_PREVIEW');
  };

  // ==========================================================================
  // ACTIONS RAPIDES : SAUVEGARDER DANS LA GALERIE, PARTAGER RÉSEAUX, RECOMMENCER
  // ==========================================================================
  const triggerSaveToGallery = useCallback(() => {
    const targetUrl = watermarkedVideoUrl || rawPreviewVideoUrl;
    if (!targetUrl) return;
    const a = document.createElement('a');
    a.href = targetUrl;
    const safeTitle = track.title.replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = `DROP_Trend_${safeTitle}_${finalRecordedDuration || Math.max(1, Math.round(recordedSeconds))}s.${recordedMimeExtension}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setSavedToGalleryDone(true);
    setTimeout(() => setSavedToGalleryDone(false), 2500);
  }, [
    watermarkedVideoUrl,
    rawPreviewVideoUrl,
    track.title,
    finalRecordedDuration,
    recordedSeconds,
    recordedMimeExtension,
  ]);

  const handleSocialQuickPublish = async (_networkId: string) => {
    if (navigator.share) {
      try {
        if (watermarkedVideoBlob && navigator.canShare) {
          const safeTitle = track.title.replace(/[^a-zA-Z0-9_-]/g, '_');
          const file = new File(
            [watermarkedVideoBlob],
            `DROP_Trend_${safeTitle}.${recordedMimeExtension}`,
            { type: watermarkedVideoBlob.type }
          );
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
            });
            return;
          }
        }
        await navigator.share({
          title: `${track.title} — ${track.artist}`,
          url: songDirectUrl,
        });
        return;
      } catch {
        // Repli sur sauvegarde galerie
      }
    }

    triggerSaveToGallery();
  };

  const handleRestartTrend = () => {
    stopDropAudioPlayback();
    if (previewVideoRef.current) {
      previewVideoRef.current.pause();
    }
    setIsPreviewPlaying(false);
    if (watermarkedVideoUrl) {
      URL.revokeObjectURL(watermarkedVideoUrl);
      setWatermarkedVideoUrl(null);
      setWatermarkedVideoBlob(null);
    }
    if (rawPreviewVideoUrl) {
      URL.revokeObjectURL(rawPreviewVideoUrl);
      setRawPreviewVideoUrl(null);
    }
    setRecordedSeconds(0);
    setSavedToGalleryDone(false);
    setStep('CAMERA_CAPTURE');
    if (!cameraReady || !cameraStreamRef.current) {
      startLiveCamera(cameraFacing);
    }
  };

  if (!isOpen) return null;

  const hardLimitSec = maxDurationChoice;
  const remainingSec = Math.max(0, Math.ceil(hardLimitSec - recordedSeconds));
  const progressPct = Math.min(100, (recordedSeconds / hardLimitSec) * 100);
  const ringCircumference = 2 * Math.PI * 52;
  const ringDashOffset = ringCircumference * (1 - progressPct / 100);
  const currentEpisodeNumber = activeSeriesContext?.nextEpisodeNumber ?? 1;

  const handleToggleSticker = (preset: Omit<ReactStickerOverlayItem, 'xPct' | 'yPct'>) => {
    setStickers((prev) => {
      if (prev.some((s) => s.id === preset.id)) {
        return prev.filter((s) => s.id !== preset.id);
      }
      if (prev.length >= 3) return prev;
      const positions = [
        { xPct: 16, yPct: 18 },
        { xPct: 76, yPct: 22 },
        { xPct: 50, yPct: 78 },
      ];
      const slot = positions[prev.length] || { xPct: 50, yPct: 20 };
      return [...prev, { ...preset, ...slot }];
    });
  };

  return (
    <div
      data-testid="react-studio-shell"
      className="fixed inset-0 z-[150] w-full h-[100dvh] max-h-[100dvh] bg-[#F7F4FF] text-[#120A2E] overflow-hidden select-none flex flex-col justify-between"
    >
      {/* Canvas 1080×1080 invisibles pour l'enregistrement temps réel */}
      <canvas ref={exportWatermarkedCanvasRef} width={CANVAS_W} height={CANVAS_H} className="hidden" />
      <canvas ref={exportRawCanvasRef} width={CANVAS_W} height={CANVAS_H} className="hidden" />

      {/* Capteur caméra natif mobile/tablette en secours direct */}
      <input
        ref={nativeFileInputRef}
        type="file"
        accept="video/*"
        capture={cameraFacing === 'user' ? 'user' : 'environment'}
        onChange={handleNativeCameraFileCapture}
        className="hidden"
      />

      {/* ====================================================================
          ÉTAPE 1 : STUDIO « REACT. » — CAMÉRA STRICTEMENT CADRÉE 1:1 (1080×1080)
          ==================================================================== */}
      {step === 'CAMERA_CAPTURE' && (
        <div className="relative w-full h-full bg-[#F7F4FF] overflow-y-auto flex flex-col justify-between">
          {/* BARRE SUPÉRIEURE HAUTE LISIBILITÉ (× | PILULE SON | MODE SÉRIE) */}
          <div className="shrink-0 w-full max-w-2xl mx-auto px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                stopTrendRecording();
                stopCameraStream();
                dropPreviewEngine.stopPreview();
                onClose();
              }}
              className="w-10 h-10 rounded-full bg-white hover:bg-[#EAE2FF] border border-[#DBD2FA] flex items-center justify-center text-[#120A2E] shadow-xs transition cursor-pointer shrink-0"
              aria-label="Fermer le studio React."
            >
              <X className="w-5 h-5" />
            </button>

            {/* Pilule Son / Sujet centrée (contraste garanti Clair & Sombre) */}
            {!isRecording ? (
              <button
                type="button"
                data-testid="react-open-track-picker-btn"
                onClick={() => setIsTrackPickerOpen(true)}
                className="max-w-[58%] min-h-[40px] px-3.5 rounded-full bg-white hover:bg-[#F2EEFF] border border-[#DBD2FA] flex items-center gap-2 shadow-xs transition cursor-pointer"
              >
                <Music2 className="w-3.5 h-3.5 text-[#681BFF] shrink-0" aria-hidden="true" />
                <span className="text-xs font-extrabold text-[#120A2E] truncate">
                  {activeTarget.title}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#4C22B8] shrink-0" aria-hidden="true" />
              </button>
            ) : (
              <div className="px-3.5 py-1.5 rounded-full bg-[#FF2D6B] text-white font-mono text-xs font-black flex items-center gap-2 shadow-md">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                <span>00:{Math.floor(recordedSeconds).toString().padStart(2, '0')} / {maxDurationChoice}s</span>
              </div>
            )}

            {/* Pilule Série Ép. X/5 ou Badge Réponse Vidéo */}
            {activeSeriesContext?.contributionType === 'COMMUNITY_REPLY' ? (
              <span className="min-h-[38px] px-3 rounded-full bg-[#681BFF] text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 shrink-0 shadow-sm">
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Réponse vidéo</span>
              </span>
            ) : (
              <button
                type="button"
                data-testid="react-open-series-drawer-btn"
                disabled={isRecording}
                onClick={() => setIsSeriesDrawerOpen(true)}
                className={`min-h-[40px] px-3 rounded-full border text-[11px] font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-45 shrink-0 shadow-xs ${
                  seriesDraftEnabled || activeSeriesContext
                    ? 'bg-[#681BFF] border-[#681BFF] text-white shadow-[0_6px_16px_-4px_rgba(104,27,255,0.45)]'
                    : 'bg-white border-[#DBD2FA] text-[#4C22B8] hover:bg-[#F2EEFF]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ép. {currentEpisodeNumber}/{seriesDraftEnabled ? seriesDraftPlanned : MAX_REACT_SERIES_EPISODES}</span>
              </button>
            )}
          </div>

          {/* BANNIÈRE D'ASSISTANCE CONTEXTUELLE (Série en cours ou Réponse Vidéo) */}
          {(activeSeriesContext || seriesBannerHint) && (
            <div className="shrink-0 w-full max-w-xl mx-auto px-3.5 pb-1.5">
              <div className="rounded-2xl bg-white border border-[#681BFF]/35 px-3.5 py-2 flex items-center justify-between gap-2 shadow-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#681BFF] shrink-0" aria-hidden="true" />
                  <p className="text-xs font-extrabold text-[#120A2E] truncate">
                    {seriesBannerHint
                      ? seriesBannerHint
                      : activeSeriesContext?.contributionType === 'COMMUNITY_REPLY'
                        ? `Réponse vidéo à ${activeSeriesContext.replyToAuthorName || 'la communauté'} · visible dans le même lecteur`
                        : `Série « ${activeSeriesContext?.seriesTitle} » · Enregistrement Ép. ${activeSeriesContext?.nextEpisodeNumber} / ${activeSeriesContext?.plannedTotalEpisodes || MAX_REACT_SERIES_EPISODES}`}
                  </p>
                </div>
                {!isRecording && activeSeriesContext?.contributionType !== 'COMMUNITY_REPLY' && (
                  <span className="px-2 py-0.5 rounded-full bg-[#F2EEFF] text-[10px] font-black text-[#681BFF] shrink-0">
                    Assisté
                  </span>
                )}
              </div>
            </div>
          )}

          {/* ZONE CENTRALE : CADRE CAMÉRA 1:1 STRICT + BARRE D'OUTILS HORS DU VISAGE */}
          <div className="flex-1 min-h-0 w-full max-w-2xl mx-auto px-3.5 py-1 flex flex-col sm:flex-row items-center justify-center gap-3">
            {/* CADRE CAMÉRA CARRÉ 1:1 STRICT (LA VIDÉO N'EST AFFICHÉE QUE DANS CE CADRE !) */}
            <div
              data-testid="studio-square-capture-frame"
              data-dark-surface="true"
              className="relative w-[min(86vw,340px)] sm:w-[min(45vh,390px)] aspect-square rounded-[26px] bg-[#0D0820] border-2 border-[#681BFF]/50 shadow-[0_20px_48px_-14px_rgba(76,29,149,0.34)] overflow-hidden shrink-0"
            >
              {mediaFormat === 'VIDEO_1_1' ? (
                <>
                  <video
                    ref={liveViewfinderVideoRef}
                    autoPlay
                    muted
                    playsInline
                    style={{ filter: activeVideoFilterCss === 'none' ? undefined : activeVideoFilterCss }}
                    className={`w-full h-full object-cover ${
                      cameraFacing === 'user' && mirrorFrontCamera ? '-scale-x-100' : ''
                    }`}
                  />
                  {/* Grille de cadrage 3×3 discrète à l'intérieur du cadre 1:1 */}
                  {showFramingGrid && (
                    <div className="pointer-events-none absolute inset-0 z-10 grid grid-cols-3 grid-rows-3">
                      <div className="border-r border-b border-white/20" />
                      <div className="border-r border-b border-white/20" />
                      <div className="border-b border-white/20" />
                      <div className="border-r border-b border-white/20" />
                      <div className="border-r border-b border-white/20" />
                      <div className="border-b border-white/20" />
                      <div className="border-r border-white/20" />
                      <div className="border-r border-white/20" />
                      <div />
                    </div>
                  )}

                  {/* Pastille format 1:1 HD en haut gauche du cadre caméra */}
                  <div className="pointer-events-none absolute top-2.5 left-2.5 z-20 px-2.5 py-0.5 rounded-full bg-black/65 backdrop-blur-md border border-white/20 text-[10px] font-mono font-bold text-white">
                    1080×1080 · 1:1
                  </div>

                  {cameraError && !cameraReady && (
                    <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-[#0D0820]/90 backdrop-blur-md">
                      <div className="w-full max-w-[260px] flex flex-col items-center gap-3 rounded-2xl bg-[#171033] border border-[#4C3A96] p-4 text-center">
                        <div className="w-11 h-11 rounded-full bg-[#681BFF]/25 border border-[#8B3DFF]/50 flex items-center justify-center text-[#FFD36E]">
                          <Camera className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-sm font-extrabold text-white">Caméra indisponible</p>
                          <p className="text-[11px] text-[#C9B5FF] mt-1">
                            Active ta caméra ou passe directement en mode Audio React.
                          </p>
                        </div>
                        <div className="flex flex-col gap-2 w-full">
                          <button
                            type="button"
                            onClick={() => startLiveCamera(cameraFacing)}
                            className="w-full min-h-[38px] rounded-full bg-[#681BFF] hover:bg-[#8B3DFF] text-white font-black text-xs cursor-pointer"
                          >
                            Activer la caméra
                          </button>
                          <button
                            type="button"
                            onClick={() => setMediaFormat('AUDIO_ONLY')}
                            className="w-full min-h-[36px] rounded-full bg-white/12 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
                          >
                            Continuer en mode Audio
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                /* Scène Audio React. dans le même cadre 1:1 */
                <div
                  data-testid="react-audio-only-stage"
                  className="w-full h-full bg-gradient-to-br from-[#1B0D42] via-[#120A2E] to-[#0A051A] flex flex-col items-center justify-center p-6 gap-4"
                >
                  <div className="relative w-36 h-36 flex items-center justify-center">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
                      <circle
                        cx="60"
                        cy="60"
                        r="52"
                        fill="none"
                        stroke="rgba(255,255,255,0.16)"
                        strokeWidth="4"
                      />
                      <circle
                        cx="60"
                        cy="60"
                        r="52"
                        fill="none"
                        stroke={isRecording ? '#FF2D6B' : '#8B3DFF'}
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={isRecording ? ringDashOffset : ringCircumference * 0.7}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-3xl font-black text-white font-mono tabular-nums">
                        00:{remainingSec.toString().padStart(2, '0')}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-[#FFE09E]">
                        {isRecording ? 'En direct' : 'Audio React.'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-1.5 h-9" aria-hidden="true">
                    {[0.3, 0.55, 0.4, 0.85, 0.65, 1, 0.75, 0.9, 0.5, 0.7, 0.45, 0.6, 0.35].map(
                      (base, idx) => {
                        const amp = isRecording
                          ? Math.max(0.22, Math.min(1, base * (0.4 + micLevel01 * 1.1)))
                          : base * 0.6;
                        return (
                          <span
                            key={idx}
                            className="w-1.5 rounded-full transition-all duration-100"
                            style={{
                              height: `${Math.round(amp * 34)}px`,
                              backgroundColor: idx % 3 === 0 ? '#FFD36E' : idx % 3 === 1 ? '#FFFFFF' : '#8B3DFF',
                            }}
                          />
                        );
                      }
                    )}
                  </div>

                  <p className="text-xs font-bold text-[#DFD9F4] text-center max-w-[260px] truncate">
                    {activeTarget.kind === 'TOPIC'
                      ? `Sujet · ${activeTarget.title}`
                      : `${activeTarget.title} — ${activeTarget.entityName}`}
                  </p>
                </div>
              )}

              {/* Barre de progression fine en haut du cadre 1:1 pendant la prise */}
              {isRecording && (
                <div className="absolute top-0 inset-x-0 h-1.5 bg-white/25 z-30">
                  <div
                    className="h-full bg-[#FF2D6B] transition-all duration-100"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              )}

              {/* Compte à rebours lisible à l'intérieur du cadre 1:1 */}
              {countdownRemaining > 0 && (
                <div className="absolute inset-0 z-40 bg-[#0D0820]/75 backdrop-blur-xs flex flex-col items-center justify-center gap-2">
                  <span className="text-7xl font-black text-white tabular-nums drop-shadow">
                    {countdownRemaining}
                  </span>
                  <span className="text-xs font-extrabold text-[#FFE09E]">Prépare ton React.…</span>
                </div>
              )}
            </div>

            {/* BARRE D'OUTILS STUDIO HORS DU CADRE CAMÉRA (NE CACHE JAMAIS LE VISAGE) */}
            {!isRecording && (
              <div className="flex sm:flex-col items-center justify-center gap-2.5 shrink-0">
                <button
                  type="button"
                  data-testid={mediaFormat === 'VIDEO_1_1' ? 'react-format-audio-btn' : 'react-format-video-btn'}
                  onClick={() => setMediaFormat((f) => (f === 'VIDEO_1_1' ? 'AUDIO_ONLY' : 'VIDEO_1_1'))}
                  className="flex flex-col items-center gap-1 cursor-pointer group"
                  aria-label="Basculer Vidéo ou Audio"
                >
                  <span className="w-11 h-11 rounded-full bg-white hover:bg-[#F2EEFF] border border-[#DBD2FA] text-[#681BFF] flex items-center justify-center shadow-xs transition">
                    {mediaFormat === 'VIDEO_1_1' ? (
                      <Headphones className="w-5 h-5" />
                    ) : (
                      <Video className="w-5 h-5 text-[#FF2D6B]" />
                    )}
                  </span>
                  <span className="text-[10.5px] font-bold text-[#120A2E]">
                    {mediaFormat === 'VIDEO_1_1' ? 'Audio' : 'Vidéo'}
                  </span>
                </button>

                {mediaFormat === 'VIDEO_1_1' && (
                  <button
                    type="button"
                    onClick={handleToggleCameraFacing}
                    className="flex flex-col items-center gap-1 cursor-pointer group"
                    aria-label="Basculer la caméra avant ou arrière"
                  >
                    <span className="w-11 h-11 rounded-full bg-white hover:bg-[#F2EEFF] border border-[#DBD2FA] text-[#120A2E] flex items-center justify-center shadow-xs transition">
                      <RefreshCw className="w-5 h-5" />
                    </span>
                    <span className="text-[10.5px] font-bold text-[#120A2E]">Caméra</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setVideoConfigOpen((o) => !o)}
                  aria-label="Ouvrir les réglages vidéo 1080×1080"
                  aria-expanded={videoConfigOpen}
                  className="flex flex-col items-center gap-1 cursor-pointer group"
                >
                  <span
                    className={`w-11 h-11 rounded-full border flex items-center justify-center shadow-xs transition ${
                      videoConfigOpen
                        ? 'bg-[#681BFF] border-[#681BFF] text-white'
                        : 'bg-white hover:bg-[#F2EEFF] border-[#DBD2FA] text-[#120A2E]'
                    }`}
                  >
                    <Settings className="w-5 h-5" />
                  </span>
                  <span className="text-[10.5px] font-bold text-[#120A2E]">Studio</span>
                </button>
              </div>
            )}
          </div>

          {/* Panneau Réglages Vidéo */}
          <ReactStudioVideoSettingsSheet
            isOpen={videoConfigOpen && !isRecording}
            onClose={() => setVideoConfigOpen(false)}
            videoFilterId={videoFilterId}
            onChangeVideoFilterId={setVideoFilterId}
            videoQualityId={videoQualityId}
            onChangeVideoQualityId={setVideoQualityId}
            maxDurationChoice={maxDurationChoice}
            onChangeMaxDurationChoice={setMaxDurationChoice}
            countdownChoice={countdownChoice}
            onChangeCountdownChoice={setCountdownChoice}
            mirrorFrontCamera={mirrorFrontCamera}
            onToggleMirrorFrontCamera={() => setMirrorFrontCamera((v) => !v)}
            showFramingGrid={showFramingGrid}
            onToggleShowFramingGrid={() => setShowFramingGrid((v) => !v)}
          />

          {/* DOCK INFÉRIEUR : PLATINE MUSIQUE LIVE ON/OFF + BOUTON REC/STOP */}
          <div className="shrink-0 w-full px-3.5 pb-[max(0.9rem,env(safe-area-inset-bottom))] pt-1 flex flex-col items-center gap-2.5">
            <StudioBroadcastDeckBar
              captureMode={captureMode}
              hasTrackAudio={activeTarget.kind !== 'TOPIC'}
              isRecording={isRecording}
              trackTitle={activeTarget.title}
              startWithMusicPlaying={startWithMusicPlaying}
              onChangeStartWithMusicPlaying={(playNow) => {
                setStartWithMusicPlaying(playNow);
                setCaptureMode('DROP_MUSIC_30S');
              }}
              duckPreset={duckPreset}
              onChangeDuckPreset={handleChangeDuckPreset}
              manualVoiceGainPct={manualVoiceGainPct}
              manualMusicGainPct={manualMusicGainPct}
              onChangeManualVoiceGainPct={handleChangeManualVoiceGainPct}
              onChangeManualMusicGainPct={handleChangeManualMusicGainPct}
              telemetry={mixerTelemetry}
              onToggleLiveMusic={handleToggleLiveMusic}
              onCueDrop={handleCueLiveDrop}
              onToggleMicMute={handleToggleLiveMicMute}
            />

            {/* Bouton REC / STOP haute visibilité */}
            <div className="flex items-center justify-center gap-5">
              <div className="hidden sm:flex items-center">
                <ReactBrandLogo size="sm" />
              </div>

              <button
                type="button"
                data-testid="react-studio-record-btn"
                onClick={() => {
                  dropPreviewEngine.stopPreview();
                  if (isRecording) {
                    stopTrendRecording();
                  } else {
                    triggerRecordingWithOptionalCountdown();
                  }
                }}
                className="relative w-[74px] h-[74px] rounded-full border-[4px] border-[#681BFF] bg-white shadow-[0_10px_28px_-6px_rgba(104,27,255,0.45)] flex items-center justify-center active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#681BFF]/40 cursor-pointer"
                aria-label={isRecording ? "Arrêter l'enregistrement" : "Lancer l'enregistrement 30 secondes"}
              >
                <span
                  className={`bg-[#FF2D6B] flex items-center justify-center transition-all duration-200 ${
                    isRecording ? 'w-7 h-7 rounded-lg' : 'w-[56px] h-[56px] rounded-full'
                  }`}
                />
              </button>

              <span className="hidden sm:inline-flex px-3 py-1 rounded-full bg-white border border-[#DBD2FA] text-[11px] font-mono font-bold text-[#4C22B8] shadow-xs">
                {maxDurationChoice}s · 1:1
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          ÉTAPE 2 : PRÉPARATION, ÉDITION & PUBLICATION DIRECTE
          ==================================================================== */}
      {step === 'INSTANT_PREVIEW' && (() => {
        const effectivePreviewDuration =
          previewDuration > 0 && Number.isFinite(previewDuration)
            ? previewDuration
            : finalRecordedDuration > 0
              ? finalRecordedDuration
              : Math.max(1, Math.round(recordedSeconds) || 15);

        const activeTrimEnd =
          trimEndSec > 0 ? Math.min(effectivePreviewDuration, trimEndSec) : effectivePreviewDuration;
        const activeTrimStart = Math.max(0, Math.min(trimStartSec, activeTrimEnd - 2));
        const effectiveTrimmedDuration = Math.max(
          2,
          Math.round((activeTrimEnd - activeTrimStart) * 10) / 10
        );
        const activeVideoSrc = rawPreviewVideoUrl || watermarkedVideoUrl || undefined;

        return (
          <div className="relative w-full h-full bg-[#F7F4FF] flex flex-col overflow-hidden">
            {/* Header éditeur contrasté */}
            <div className="shrink-0 px-3.5 py-2.5 border-b border-[#E6DFFF] bg-white flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleRestartTrend}
                className="min-h-[38px] px-3.5 rounded-full bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#DBD2FA] text-xs font-extrabold text-[#120A2E] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#681BFF]" aria-hidden="true" />
                <span>Refaire</span>
              </button>

              <ReactBrandLogo size="sm" />

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={triggerSaveToGallery}
                  aria-label="Télécharger le React"
                  title="Télécharger"
                  className="w-9 h-9 rounded-full bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#DBD2FA] text-[#120A2E] flex items-center justify-center cursor-pointer"
                >
                  {savedToGalleryDone ? (
                    <Check className="w-4 h-4 text-[#10B981]" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopDropAudioPlayback();
                    stopCameraStream();
                    previewVideoRef.current?.pause();
                    onClose();
                  }}
                  aria-label="Fermer"
                  className="w-9 h-9 rounded-full bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#DBD2FA] text-[#120A2E] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Zone scrollable propre : Aperçu 1:1 + Outils Édition + Publication directe */}
            <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3">
              <div className="max-w-md mx-auto space-y-3 pb-4">
                {/* Aperçu carré 1080×1080 */}
                <div
                  data-dark-surface="true"
                  className="relative w-full max-w-[340px] mx-auto aspect-square rounded-[22px] overflow-hidden border-2 border-[#681BFF]/40 bg-[#0D0820] shadow-lg flex items-center justify-center"
                >
                  <button
                    type="button"
                    onClick={handleTogglePreviewPlayPause}
                    aria-label={isPreviewPlaying ? 'Mettre en pause' : 'Lire le React'}
                    className="absolute inset-0 z-[15] bg-transparent cursor-pointer"
                  />

                  {activeVideoSrc && (
                    <video
                      ref={previewVideoRef}
                      src={activeVideoSrc}
                      loop
                      playsInline
                      onLoadedMetadata={(e) => {
                        e.currentTarget.volume = previewVolume;
                        const d = e.currentTarget.duration;
                        if (Number.isFinite(d) && d > 0) {
                          setPreviewDuration(d);
                          if (trimEndSec === 0) setTrimEndSec(d);
                        }
                      }}
                      onTimeUpdate={(e) => {
                        const ct = e.currentTarget.currentTime;
                        const curEnd = trimEndSec > 0 ? trimEndSec : effectivePreviewDuration;
                        const curStart = trimStartSec;
                        if (ct < curStart || ct >= curEnd) {
                          e.currentTarget.currentTime = curStart;
                          setPreviewCurrentTime(curStart);
                          return;
                        }
                        setPreviewCurrentTime(ct);
                      }}
                      onPlay={() => {
                        globalAudioCoordinator.claim('STUDIO_VIDEO_PREVIEW');
                        setIsPreviewPlaying(true);
                      }}
                      onPause={() => setIsPreviewPlaying(false)}
                      onEnded={() => setIsPreviewPlaying(false)}
                      className="relative z-[1] w-full h-full object-cover"
                    >
                      <track kind="captions" label="Aperçu vidéo React" />
                    </video>
                  )}

                  <canvas
                    ref={previewWatermarkCanvasRef}
                    width={CANVAS_W}
                    height={CANVAS_H}
                    className={`absolute inset-0 w-full h-full object-contain pointer-events-none z-10 ${
                      !rawPreviewVideoUrl && watermarkedVideoUrl ? 'hidden' : 'block'
                    }`}
                  />

                  {/* Surimpression Texte ajoutée via l'outil Texte (Aa) — toujours lisible sur fond sombre */}
                  {textOverlay && (
                    <div
                      className={`absolute inset-x-4 z-[16] pointer-events-none flex justify-center ${
                        textOverlay.position === 'TOP'
                          ? 'top-4'
                          : textOverlay.position === 'CENTER'
                            ? 'top-1/2 -translate-y-1/2'
                            : 'bottom-14'
                      }`}
                    >
                      <span
                        className={`px-3.5 py-1.5 rounded-xl bg-black/75 border border-white/25 text-sm font-black tracking-tight text-center ${
                          textOverlay.color === 'REACT_GREEN'
                            ? 'text-[#34D399]'
                            : textOverlay.color === 'GOLD'
                              ? 'text-[#FFE09E]'
                              : 'text-white'
                        }`}
                      >
                        {textOverlay.text}
                      </span>
                    </div>
                  )}

                  {/* Badges Stickers sélectionnés */}
                  {stickers.map((stk) => (
                    <span
                      key={stk.id}
                      style={{ left: `${stk.xPct}%`, top: `${stk.yPct}%` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 z-[16] pointer-events-none px-2.5 py-1 rounded-full text-[11px] font-black tracking-wider border ${
                        stk.style === 'GREEN'
                          ? 'bg-[#10B981] border-[#34D399] text-white'
                          : stk.style === 'GOLD'
                            ? 'bg-[#FFC15E] border-[#FFE6A8] text-[#3B1800]'
                            : stk.style === 'RED'
                              ? 'bg-[#FF2D6B] border-[#FF6B9D] text-white'
                              : 'bg-[#171033]/92 border-white/30 text-white'
                      }`}
                    >
                      {stk.label}
                    </span>
                  ))}

                  {!isPreviewPlaying && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTogglePreviewPlayPause();
                      }}
                      aria-label="Lire l'aperçu"
                      className="absolute z-20 w-14 h-14 rounded-full bg-[#681BFF]/90 border-2 border-white text-white flex items-center justify-center hover:scale-105 active:scale-95 shadow-lg transition cursor-pointer"
                    >
                      <Play className="w-6 h-6 fill-white ml-0.5" />
                    </button>
                  )}

                  {/* Barre de lecture intégrée (texte blanc net sur fond sombre) */}
                  <div className="absolute bottom-2 inset-x-2 z-20 flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-black/80 backdrop-blur-md border border-white/20">
                    <button
                      type="button"
                      onClick={handleTogglePreviewPlayPause}
                      aria-label={isPreviewPlaying ? 'Pause' : 'Lire'}
                      className="w-7 h-7 rounded-full bg-[#681BFF] text-white flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      {isPreviewPlaying ? (
                        <Pause className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={activeTrimStart}
                      max={activeTrimEnd}
                      step={0.05}
                      value={Math.min(Math.max(previewCurrentTime, activeTrimStart), activeTrimEnd)}
                      onChange={(e) => {
                        const newT = parseFloat(e.target.value);
                        setPreviewCurrentTime(newT);
                        if (previewVideoRef.current) previewVideoRef.current.currentTime = newT;
                      }}
                      aria-label="Barre de lecture React"
                      className="min-w-0 w-0 flex-1 h-1.5 rounded-full accent-[#8B3DFF] bg-white/30 cursor-pointer"
                    />
                    <span className="text-[10.5px] font-mono font-bold text-white tabular-nums shrink-0">
                      {formatPreviewTime(previewCurrentTime)}/{formatPreviewTime(activeTrimEnd)}
                    </span>
                  </div>
                </div>

                {/* Outils Éditer · Audio · Texte · Stickers */}
                <ReactStudioEditorToolbar
                  totalDuration={effectivePreviewDuration}
                  trimStartSec={activeTrimStart}
                  trimEndSec={activeTrimEnd}
                  onChangeTrim={(start, end) => {
                    setTrimStartSec(start);
                    setTrimEndSec(end);
                  }}
                  onPreviewSeek={(time) => {
                    setPreviewCurrentTime(time);
                    if (previewVideoRef.current) previewVideoRef.current.currentTime = time;
                  }}
                  previewVolume={previewVolume}
                  onChangePreviewVolume={(vol) => {
                    setPreviewVolume(vol);
                    if (previewVideoRef.current) previewVideoRef.current.volume = vol;
                  }}
                  textOverlay={textOverlay}
                  onChangeTextOverlay={setTextOverlay}
                  stickers={stickers}
                  onToggleSticker={handleToggleSticker}
                  onClearStickers={() => setStickers([])}
                />

                {/* Publication directe + Passage en série assisté */}
                {onPublishVideoToDrop && watermarkedVideoBlob && (
                  <TrendStudioInAppPublishPanel
                    activeTarget={activeTarget}
                    captureMode={captureMode}
                    durationSec={effectiveTrimmedDuration}
                    currentUserId={currentUserId}
                    activeSeriesContext={activeSeriesContext}
                    existingCreatorSeries={existingCreatorSeries}
                    initialSeriesEnabled={seriesDraftEnabled}
                    initialSeriesTitle={seriesDraftTitle}
                    initialPlannedTotal={seriesDraftPlanned}
                    onPublishToDrop={async ({
                      caption,
                      publishToStatus,
                      publishToFeed,
                      destination,
                      series,
                      continueNextEpisode,
                    }) => {
                      const enrichedCaption = [
                        textOverlay?.text ? textOverlay.text.trim() : '',
                        caption.trim(),
                      ]
                        .filter(Boolean)
                        .join(' — ');

                      const rawResult = await onPublishVideoToDrop({
                        blob: watermarkedVideoBlob,
                        durationSec: effectiveTrimmedDuration,
                        captureMode,
                        target: activeTarget,
                        caption: enrichedCaption,
                        publishToStatus,
                        publishToFeed,
                        series,
                        continueNextEpisode,
                      });
                      const publishOk =
                        typeof rawResult === 'object' && rawResult !== null
                          ? rawResult.ok
                          : rawResult !== false;
                      const publishedPostId =
                        typeof rawResult === 'object' && rawResult !== null
                          ? rawResult.postId
                          : undefined;
                      const publishedThreadRootId =
                        typeof rawResult === 'object' && rawResult !== null
                          ? rawResult.threadRootId
                          : series?.rootPostId;

                      if (publishOk) {
                        if (continueNextEpisode && series && series.episodeNumber < MAX_REACT_SERIES_EPISODES) {
                          const nextEp = series.episodeNumber + 1;
                          setActiveSeriesContext({
                            seriesId: series.seriesId,
                            seriesTitle: series.seriesTitle,
                            nextEpisodeNumber: nextEp,
                            plannedTotalEpisodes: series.plannedTotalEpisodes ?? MAX_REACT_SERIES_EPISODES,
                            contributionType: 'AUTHOR_EPISODE',
                            rootPostId: publishedThreadRootId || publishedPostId,
                          });
                          setSeriesDraftEnabled(true);
                          setSeriesDraftTitle(series.seriesTitle);
                          setSeriesBannerHint(
                            `Ép. ${series.episodeNumber} publié ✓ — Enregistrez maintenant la suite (Ép. ${nextEp}) !`
                          );
                          handleRestartTrend();
                        } else {
                          // Redirection DIRECTE sur la publication publiée dans React. (zéro écran noir bloquant)
                          stopDropAudioPlayback();
                          stopCameraStream();
                          previewVideoRef.current?.pause();
                          if (onNavigateToPublishedReact) {
                            onNavigateToPublishedReact({
                              postId: publishedPostId,
                              threadRootId: publishedThreadRootId,
                              publishToFeed,
                              series,
                            });
                          } else {
                            setPublishedResult({
                              destination,
                              publishToFeed,
                              series,
                            });
                            setStep('PUBLISHED_SUCCESS');
                          }
                        }
                      }
                      return publishOk;
                    }}
                  />
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ====================================================================
          ÉTAPE 3 : CONFIRMATION « REACT PUBLIÉ ! » & PARTAGE (PANNEAU 7)
          ==================================================================== */}
      {step === 'PUBLISHED_SUCCESS' && publishedResult && (
        <ReactPublishedSuccessScreen
          trackTitle={activeTarget.title}
          destination={publishedResult.destination}
          publishedSeries={publishedResult.series}
          shareUrl={songDirectUrl}
          onSharePrimary={() => void handleSocialQuickPublish('SHARE')}
          onSocialShare={(net) => void handleSocialQuickPublish(net)}
          onDownloadLocal={triggerSaveToGallery}
          onViewPublishedReact={() => {
            if (onNavigateToPublishedReact) {
              onNavigateToPublishedReact({
                publishToFeed: publishedResult.publishToFeed,
                series: publishedResult.series,
              });
            } else {
              onClose();
            }
          }}
          onRecordNextEpisode={
            publishedResult.series &&
            publishedResult.series.episodeNumber < MAX_REACT_SERIES_EPISODES
              ? () => {
                  const s = publishedResult.series!;
                  setActiveSeriesContext({
                    seriesId: s.seriesId,
                    seriesTitle: s.seriesTitle,
                    nextEpisodeNumber: s.episodeNumber + 1,
                    plannedTotalEpisodes: s.plannedTotalEpisodes ?? MAX_REACT_SERIES_EPISODES,
                  });
                  setSeriesDraftEnabled(true);
                  setSeriesDraftTitle(s.seriesTitle);
                  setPublishedResult(null);
                  handleRestartTrend();
                }
              : undefined
          }
          onClose={onClose}
        />
      )}

      {/* Panneau 3 : Sélecteur Morceau DROP ou Sujet libre */}
      <ReactStudioTrackAndTopicModal
        isOpen={isTrackPickerOpen}
        onClose={() => setIsTrackPickerOpen(false)}
        selectedTarget={activeTarget}
        availableTargets={availableTargets.length > 0 ? availableTargets : [activeTarget]}
        catalogueLookup={catalogueAudioLookup}
        previewingKey={dropPreviewEngine.previewingKey}
        onPreviewTargetDrop={(t) => {
          void dropPreviewEngine.togglePreview(t, catalogueAudioLookup);
        }}
        onSelectTarget={(chosen) => {
          dropPreviewEngine.stopPreview();
          setActiveTarget(chosen);
          if (chosen.kind === 'TOPIC') {
            setCaptureMode('VOICE_OPINION_NO_MUSIC');
          } else {
            setCaptureMode('DROP_MUSIC_30S');
          }
          if (!activeSeriesContext) {
            setSeriesDraftTitle(`Série ${chosen.title}`);
          }
        }}
      />

      {/* Panneau 5 : Gestionnaire Mes épisodes (1/5 -> 5/5) */}
      <ReactStudioSeriesDrawer
        isOpen={isSeriesDrawerOpen}
        onClose={() => setIsSeriesDrawerOpen(false)}
        seriesEnabled={seriesDraftEnabled || Boolean(activeSeriesContext)}
        onToggleSeriesEnabled={(enabled) => {
          setSeriesDraftEnabled(enabled);
          if (!enabled) setActiveSeriesContext(null);
        }}
        activeSeriesContext={activeSeriesContext}
        existingCreatorSeries={existingCreatorSeries}
        seriesTitle={activeSeriesContext?.seriesTitle || seriesDraftTitle}
        onChangeSeriesTitle={setSeriesDraftTitle}
        plannedEpisodes={seriesDraftPlanned}
        onChangePlannedEpisodes={setSeriesDraftPlanned}
        currentEpisodeNumber={currentEpisodeNumber}
        currentEpisodeRecorded={Boolean(watermarkedVideoBlob)}
        currentThumbnailUrl={resolvedSelectedAudio.cover}
        onSelectExistingSeries={(summary) => {
          setSeriesDraftEnabled(true);
          setSeriesDraftTitle(summary.seriesTitle);
          setSeriesDraftPlanned(
            Math.min(MAX_REACT_SERIES_EPISODES, summary.plannedTotalEpisodes ?? MAX_REACT_SERIES_EPISODES)
          );
          setActiveSeriesContext({
            seriesId: summary.seriesId,
            seriesTitle: summary.seriesTitle,
            nextEpisodeNumber: Math.min(MAX_REACT_SERIES_EPISODES, summary.nextEpisodeNumber),
            plannedTotalEpisodes: Math.min(
              MAX_REACT_SERIES_EPISODES,
              summary.plannedTotalEpisodes ?? MAX_REACT_SERIES_EPISODES
            ),
          });
          setIsSeriesDrawerOpen(false);
        }}
      />
    </div>
  );
};
