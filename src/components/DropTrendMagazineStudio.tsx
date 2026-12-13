import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Download,
  X,
  RefreshCw,
  Check,
  Plus,
  MoreHorizontal,
  Camera,
  Play,
  Pause,
  Settings,
  Grid3x3,
  Timer,
  Sliders,
  FlipHorizontal2,
} from 'lucide-react';
import QRCode from 'qrcode';
import { ArtworkType, DropOfficialLogo } from './CoverArtwork';
import { FeaturingSplitMode } from '../utils/rankingEngine';
import { globalAudioCoordinator } from '../services/globalAudioCoordinator';
import {
  StudioBroadcastDeckBar,
  TrendStudioCaptureModeSelector,
  TrendStudioInAppPublishPanel,
  TrendStudioVideoTrimmer,
  buildDynamicTargetQrUrl,
  createStudioBroadcastAudioMixer,
  startVoiceOpinionMicrophone,
  useTargetDropAudioPreview,
  type BroadcastMixerTelemetry,
  type CreatorSeriesSummary,
  type DuckPresetId,
  type ReactSeriesMetadata,
  type SocialTargetSubject,
  type StudioAudioCaptureMode,
  type StudioBroadcastAudioMixer,
  type StudioSeriesLaunchContext,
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
  }) => Promise<boolean | void> | boolean | void;
}

type FullscreenStep = 'CAMERA_CAPTURE' | 'INSTANT_PREVIEW';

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

type StudioVideoFilterId = 'NATUREL' | 'STUDIO_OR' | 'NUIT_VIOLET' | 'CINEMA' | 'NOIR_OR';
type StudioVideoQualityId = 'HD_1080' | 'ECO_4G' | 'COMPACT';

const STUDIO_VIDEO_FILTERS: { id: StudioVideoFilterId; label: string; cssFilter: string }[] = [
  { id: 'NATUREL', label: 'Naturel', cssFilter: 'none' },
  { id: 'STUDIO_OR', label: 'Studio Or', cssFilter: 'contrast(1.08) saturate(1.16) sepia(0.14) brightness(1.03)' },
  { id: 'NUIT_VIOLET', label: 'Nuit Violet', cssFilter: 'contrast(1.12) saturate(1.22) hue-rotate(-10deg)' },
  { id: 'CINEMA', label: 'Cinéma', cssFilter: 'contrast(1.18) saturate(0.92) brightness(0.98)' },
  { id: 'NOIR_OR', label: 'Noir & Or', cssFilter: 'grayscale(0.75) contrast(1.22) sepia(0.18)' },
];

const STUDIO_VIDEO_QUALITIES: { id: StudioVideoQualityId; label: string; bitrate: number; detail: string }[] = [
  { id: 'HD_1080', label: '1080×1080 HD', bitrate: 6_000_000, detail: '6 Mbps • Netteté studio' },
  { id: 'ECO_4G', label: '1080×1080 Éco 4G', bitrate: 2_500_000, detail: '2,5 Mbps • Envoi rapide' },
  { id: 'COMPACT', label: '1080×1080 Léger', bitrate: 1_400_000, detail: '1,4 Mbps • Économie data' },
];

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
  const [activeTarget, setActiveTarget] = useState<SocialTargetSubject>(
    initialTargetSubject || defaultTrackTarget
  );
  const [activeSeriesContext, setActiveSeriesContext] =
    useState<StudioSeriesLaunchContext | null>(initialSeriesContext);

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
  const [statusQuickPublished, setStatusQuickPublished] = useState<boolean>(false);
  const micSessionRef = useRef<VoiceMicSession | null>(null);

  // Console Broadcast Radio Live (Voix + Musique + Auto-Duck dynamique)
  const [startWithMusicPlaying, setStartWithMusicPlaying] = useState<boolean>(false);
  const [duckPreset, setDuckPreset] = useState<DuckPresetId>('RADIO');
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
  });
  const broadcastMixerRef = useRef<StudioBroadcastAudioMixer | null>(null);

  useEffect(() => {
    if (isOpen) {
      onPauseMainPlayer?.();
      globalAudioCoordinator.forceStopAll();
      setCaptureMode(initialCaptureMode);
      setActiveTarget(initialTargetSubject || defaultTrackTarget);
      setActiveSeriesContext(initialSeriesContext ?? null);
      setStatusQuickPublished(false);
    }
  }, [
    isOpen,
    initialCaptureMode,
    initialTargetSubject,
    initialSeriesContext,
    defaultTrackTarget,
    onPauseMainPlayer,
  ]);

  const [step, setStep] = useState<FullscreenStep>('CAMERA_CAPTURE');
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
  const [activeSocialShareId, setActiveSocialShareId] = useState<string | null>(null);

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
  const startDropAudioStrict = useCallback(async (): Promise<MediaStreamTrack | null> => {
    stopDropAudioPlayback();

    const mixer = await createStudioBroadcastAudioMixer({
      trackId: resolvedSelectedAudio.id,
      audioUrl: resolvedSelectedAudio.audioUrl,
      dropStartSec,
      dropEndSec,
      startWithMusicPlaying,
      duckPreset,
      onTelemetry: (t) => {
        setMixerTelemetry(t);
        setMicLevel01(t.voiceLevel01);
      },
    });
    broadcastMixerRef.current = mixer;
    setMixerTelemetry(mixer.getTelemetry());
    return mixer.audioTrack;
  }, [
    resolvedSelectedAudio.id,
    resolvedSelectedAudio.audioUrl,
    dropStartSec,
    dropEndSec,
    startWithMusicPlaying,
    duckPreset,
    stopDropAudioPlayback,
  ]);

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

  // Raccourci clavier [Espace] pendant l'enregistrement : Lancer / Couper la musique en direct
  useEffect(() => {
    if (!isOpen || !isRecording || captureMode !== 'DROP_MUSIC_30S') return;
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
  }, [isOpen, isRecording, captureMode, handleToggleLiveMusic]);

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

      // Dessin du flux caméra actif sur un canvas 1080×1920 avec fond vidéo flou (zéro bordure noire)
      const drawCameraBase = (ctx: CanvasRenderingContext2D) => {
        const sourceVideo =
          cameraOffscreenVideoRef.current &&
          cameraOffscreenVideoRef.current.readyState >= 2
            ? cameraOffscreenVideoRef.current
            : liveViewfinderVideoRef.current &&
              liveViewfinderVideoRef.current.readyState >= 2
            ? liveViewfinderVideoRef.current
            : null;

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

    // Lancement de l'audio : Mode A (Drop Musical 30s) ou Mode B (Avis Micro Sans Musique 30s)
    let audioTrack: MediaStreamTrack | null = null;
    if (captureMode === 'VOICE_OPINION_NO_MUSIC') {
      const mic = await startVoiceOpinionMicrophone();
      micSessionRef.current = mic;
      audioTrack = mic.audioTrack;
    } else {
      audioTrack = await startDropAudioStrict();
    }

    let chosenMime = 'video/webm;codecs=vp9,opus';
    let ext: 'mp4' | 'webm' = 'webm';
    if (typeof MediaRecorder !== 'undefined') {
      if (MediaRecorder.isTypeSupported('video/mp4')) {
        chosenMime = 'video/mp4';
        ext = 'mp4';
      } else if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')) {
        chosenMime = 'video/webm;codecs=vp9,opus';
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

  const handleSocialQuickPublish = async (networkId: string) => {
    setActiveSocialShareId(networkId);
    setTimeout(() => setActiveSocialShareId(null), 2000);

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
  const progressPct = Math.min(100, (recordedSeconds / hardLimitSec) * 100);

  return (
    <div className="fixed inset-0 z-[150] w-full h-[100dvh] max-h-[100dvh] bg-[#07090E] overflow-hidden select-none flex flex-col justify-between">
      {/* Canvas haute définition 1080×1920 invisibles servant à l'enregistrement temps réel */}
      <canvas
        ref={exportWatermarkedCanvasRef}
        width={CANVAS_W}
        height={CANVAS_H}
        className="hidden"
      />
      <canvas
        ref={exportRawCanvasRef}
        width={CANVAS_W}
        height={CANVAS_H}
        className="hidden"
      />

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
          ÉTAPE 1 : CAMÉRA STRICTEMENT CARRÉE 1:1 (1080×1080 DROP) SUR TOUT ÉCRAN
          ==================================================================== */}
      {step === 'CAMERA_CAPTURE' && (
        <div className="relative w-full h-full bg-[#07090E] flex flex-col items-center justify-center p-3 sm:p-5 overflow-y-auto gap-3">
          {/* Châssis Carré Strict 1:1 (1080×1080) identique au rendu sur le Fil */}
          <div
            data-testid="studio-square-capture-frame"
            className="relative w-full max-w-[min(94vw,540px)] aspect-square mx-auto bg-[#080A0F] rounded-[24px] border border-[#E5B857]/45 shadow-[0_24px_70px_rgba(6,8,14,0.95)] overflow-hidden shrink-0"
          >
            {/* Flux vidéo caméra recadré plein cadre carré 1:1 (1080×1080) */}
            <video
              ref={liveViewfinderVideoRef}
              autoPlay
              muted
              playsInline
              style={{ filter: activeVideoFilterCss === 'none' ? undefined : activeVideoFilterCss }}
              className={`absolute inset-0 w-full h-full object-cover ${
                cameraFacing === 'user' && mirrorFrontCamera ? '-scale-x-100' : ''
              }`}
            />

            {/* Compte à rebours visuel avant démarrage (3s / 5s) */}
            {countdownRemaining > 0 && (
              <div className="absolute inset-0 z-50 bg-black/55 backdrop-blur-xs flex flex-col items-center justify-center gap-2">
                <span className="text-7xl font-extrabold text-[#F2C45A] tabular-nums">
                  {countdownRemaining}
                </span>
                <span className="text-xs font-bold text-white/90">Préparez votre Réact 1080×1080…</span>
              </div>
            )}

            {/* Si le navigateur demande une action manuelle pour autoriser la caméra web ou native */}
            {cameraError && !cameraReady && (
              <div className="absolute inset-x-4 top-20 bottom-36 z-20 flex flex-col items-center justify-center gap-3.5 bg-[#080A0F]/95 backdrop-blur-xl rounded-3xl border border-white/10 px-6 text-center max-w-sm mx-auto shadow-2xl">
                <div className="w-14 h-14 rounded-full bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
                  <Camera className="w-7 h-7" />
                </div>
                <div>
                  <p className="text-sm font-bold text-white">Caméra non détectée</p>
                  <p className="text-xs text-[#A3A9BA] mt-1">
                    Activez votre caméra ou enregistrez directement votre vidéo avec le visuel officiel.
                  </p>
                </div>
                <div className="flex flex-col gap-2 w-full pt-1">
                  <button
                    type="button"
                    onClick={() => startLiveCamera(cameraFacing)}
                    className="w-full px-4 py-2.5 rounded-full bg-white text-[#080A0F] font-semibold text-xs flex items-center justify-center gap-2 shadow-xl active:scale-95 transition"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Activer la caméra</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => nativeFileInputRef.current?.click()}
                    className="w-full px-4 py-2 rounded-full bg-[#121622] border border-white/15 text-white/90 text-xs font-medium active:scale-95 transition"
                  >
                    Ouvrir l&apos;appareil photo natif
                  </button>
                </div>
              </div>
            )}

            {/* Grille de cadrage 3×3 carré 1:1 activable dans les réglages */}
            {showFramingGrid && (
              <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3 z-10">
                <div className="border-r border-b border-white/15" />
                <div className="border-r border-b border-white/15" />
                <div className="border-b border-white/15" />
                <div className="border-r border-b border-white/15" />
                <div className="border-r border-b border-white/15" />
                <div className="border-b border-white/15" />
                <div className="border-r border-white/15" />
                <div className="border-r border-white/15" />
                <div />
              </div>
            )}

            {/* Barre de progression fine en haut de l'écran 9:16 pendant l'enregistrement */}
            {isRecording && (
              <div className="absolute top-0 inset-x-0 h-1.5 bg-white/15 z-30">
                <div
                  className="h-full bg-[#ff3b30] transition-all duration-100"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}

            {/* En-tête épuré du châssis vertical 9:16 : bouton Fermer, logo/chrono centré et badge durée */}
            <div className="absolute top-3 inset-x-3 sm:top-4 sm:inset-x-4 flex items-center justify-between z-30">
              <button
                type="button"
                onClick={() => {
                  stopTrendRecording();
                  dropPreviewEngine.stopPreview();
                  onClose();
                }}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#07090E]/65 backdrop-blur-md border border-white/15 flex items-center justify-center text-white/90 hover:text-white active:scale-95 transition"
                aria-label="Fermer"
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>

              {/* Symétrie absolue au centre : le logo DROP ou le chrono est verrouillé au milieu parfait */}
              <div className="absolute left-1/2 -translate-x-1/2 pointer-events-auto">
                {isRecording ? (
                  <div className="px-3 py-1 sm:px-3.5 rounded-full bg-[#ff3b30] text-white font-mono text-[11px] sm:text-xs font-bold tracking-wider flex items-center gap-1.5 sm:gap-2 shadow-lg">
                    <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-white animate-ping" />
                    <span>
                      00:{Math.floor(recordedSeconds).toString().padStart(2, '0')}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center px-3.5 py-1.5 rounded-full bg-[#07090E]/65 backdrop-blur-md border border-white/15">
                    <DropOfficialLogo className="h-4 sm:h-5 w-auto max-w-[90px]" />
                  </div>
                )}
              </div>

              <span className="px-2.5 py-1 rounded-full bg-[#07090E]/75 backdrop-blur-md border border-[#E5B857]/45 text-[10px] font-mono font-bold text-[#F2C45A]">
                1080×1080 · {maxDurationChoice}s
              </span>
            </div>

            {/* Panneau Réglages Vidéo Studio (Étalonnage, Qualité, Durée, Minuteur, Miroir, Grille) */}
            {videoConfigOpen && !isRecording && (
              <div
                role="dialog"
                aria-label="Réglages caméra et export 1080×1080"
                className="absolute inset-x-3 bottom-24 z-40 rounded-2xl bg-[#0B0C14]/95 backdrop-blur-xl border border-[#E5B857]/40 p-3.5 shadow-2xl space-y-3 text-xs"
              >
                <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                  <span className="font-extrabold text-white inline-flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-[#F2C45A]" aria-hidden="true" />
                    <span>Réglages Vidéo Carré 1080×1080</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setVideoConfigOpen(false)}
                    aria-label="Fermer les réglages vidéo"
                    className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Étalonnage couleur */}
                <div className="space-y-1">
                  <span className="text-[10.5px] font-semibold text-[#8E95A8]">Étalonnage couleur (live &amp; export)</span>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {STUDIO_VIDEO_FILTERS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setVideoFilterId(f.id)}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition ${
                          videoFilterId === f.id
                            ? 'bg-[#F2C45A] text-[#141008]'
                            : 'bg-white/[0.06] text-[#D4D8E3] hover:bg-white/[0.12]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Qualité / Débit */}
                <div className="space-y-1">
                  <span className="text-[10.5px] font-semibold text-[#8E95A8]">Qualité d&apos;encodage 1:1</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {STUDIO_VIDEO_QUALITIES.map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setVideoQualityId(q.id)}
                        className={`p-2 rounded-xl text-left border transition cursor-pointer ${
                          videoQualityId === q.id
                            ? 'bg-[#F2C45A]/15 border-[#F2C45A] text-white'
                            : 'bg-white/[0.04] border-white/[0.08] text-[#A3A9BA] hover:text-white'
                        }`}
                      >
                        <span className="block text-[10.5px] font-extrabold truncate">{q.label.replace('1080×1080 ', '')}</span>
                        <span className="block text-[9.5px] opacity-80 truncate">{q.detail.split(' • ')[0]}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Durée max + Minuteur + Miroir + Grille */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex items-center justify-between gap-1.5 rounded-xl bg-white/[0.04] border border-white/[0.08] px-2.5 py-1.5">
                    <span className="text-[10.5px] text-[#A3A9BA] font-semibold">Durée</span>
                    <div className="flex items-center gap-1">
                      {([15, 30] as const).map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setMaxDurationChoice(sec)}
                          className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold cursor-pointer ${
                            maxDurationChoice === sec ? 'bg-[#F2C45A] text-[#141008]' : 'bg-white/10 text-white'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1.5 rounded-xl bg-white/[0.04] border border-white/[0.08] px-2.5 py-1.5">
                    <span className="text-[10.5px] text-[#A3A9BA] font-semibold inline-flex items-center gap-1">
                      <Timer className="w-3 h-3 text-[#F2C45A]" />
                      <span>Départ</span>
                    </span>
                    <div className="flex items-center gap-1">
                      {([0, 3, 5] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setCountdownChoice(t)}
                          className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-bold cursor-pointer ${
                            countdownChoice === t ? 'bg-[#F2C45A] text-[#141008]' : 'bg-white/10 text-white'
                          }`}
                        >
                          {t === 0 ? '0s' : `${t}s`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setMirrorFrontCamera((v) => !v)}
                    className="flex items-center justify-between rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] px-2.5 py-1.5 cursor-pointer"
                  >
                    <span className="text-[10.5px] font-semibold text-[#D4D8E3] inline-flex items-center gap-1">
                      <FlipHorizontal2 className="w-3 h-3 text-[#F2C45A]" />
                      <span>Miroir</span>
                    </span>
                    <span className={`text-[10px] font-bold ${mirrorFrontCamera ? 'text-emerald-400' : 'text-[#7D8498]'}`}>
                      {mirrorFrontCamera ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowFramingGrid((v) => !v)}
                    className="flex items-center justify-between rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] px-2.5 py-1.5 cursor-pointer"
                  >
                    <span className="text-[10.5px] font-semibold text-[#D4D8E3] inline-flex items-center gap-1">
                      <Grid3x3 className="w-3 h-3 text-[#F2C45A]" />
                      <span>Grille 3×3</span>
                    </span>
                    <span className={`text-[10px] font-bold ${showFramingGrid ? 'text-emerald-400' : 'text-[#7D8498]'}`}>
                      {showFramingGrid ? 'ON' : 'OFF'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Sélecteur Bi-Mode : Drop Musical 30s vs Avis Micro Sans Musique 30s + Cible */}
            <TrendStudioCaptureModeSelector
              captureMode={captureMode}
              onChangeCaptureMode={(m) => {
                dropPreviewEngine.stopPreview();
                setCaptureMode(m);
              }}
              activeTarget={activeTarget}
              availableTargets={availableTargets}
              onChangeTarget={(t) => {
                dropPreviewEngine.stopPreview();
                setActiveTarget(t);
              }}
              onPreviewTargetDrop={(t) => {
                void dropPreviewEngine.togglePreview(t, catalogueAudioLookup);
              }}
              previewingKey={dropPreviewEngine.previewingKey}
              isRecording={isRecording}
              micLevel01={micLevel01}
              catalogueLookup={catalogueAudioLookup}
              activeSeriesContext={activeSeriesContext}
            />

            {/* Zone basse du châssis carré 1080×1080 : Réglages vidéo + Bouton REC + Bascule caméra */}
            <div className="absolute inset-x-0 bottom-0 pb-4 flex items-center justify-center z-40 pointer-events-none">
              <div className="w-full px-5 flex items-center justify-between pointer-events-auto">
                <button
                  type="button"
                  onClick={() => setVideoConfigOpen((o) => !o)}
                  disabled={isRecording}
                  aria-label="Ouvrir les réglages vidéo 1080×1080"
                  aria-expanded={videoConfigOpen}
                  className={`w-12 h-12 rounded-full backdrop-blur-md border flex items-center justify-center active:scale-95 transition disabled:opacity-30 shadow-lg cursor-pointer ${
                    videoConfigOpen
                      ? 'bg-[#F2C45A] border-[#FFE8A3] text-[#141008]'
                      : 'bg-[#121622]/90 border-[#E5B857]/45 text-[#F2C45A] hover:text-white'
                  }`}
                >
                  <Settings className="w-5 h-5" />
                </button>

                {/* BOUTON D'ENREGISTREMENT ROUGE UNIQUE (Clic 1 = Enregistrer, Clic 2 = Couper l'enregistrement) */}
                <button
                  type="button"
                  onClick={() => {
                    dropPreviewEngine.stopPreview();
                    if (isRecording) {
                      stopTrendRecording();
                    } else {
                      triggerRecordingWithOptionalCountdown();
                    }
                  }}
                  className="relative w-20 h-20 rounded-full border-[5px] border-white/90 bg-[#07090E]/40 flex items-center justify-center active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-400 cursor-pointer"
                  aria-label={
                    isRecording
                      ? "Couper l'enregistrement"
                      : "Lancer l'enregistrement"
                  }
                >
                  <span
                    className={`bg-[#ff3b30] flex items-center justify-center transition-all duration-200 ${
                      isRecording
                        ? 'w-8 h-8 rounded-lg ring-4 ring-white/60'
                        : 'w-[64px] h-[64px] rounded-full'
                    }`}
                  >
                    {!isRecording && (
                      <span className="w-3.5 h-3.5 rounded-full bg-white/40 shadow-sm" />
                    )}
                  </span>
                </button>

                {/* Bascule Caméra Facecam (Avant) / Caméra Arrière */}
                <button
                  type="button"
                  onClick={handleToggleCameraFacing}
                  disabled={isRecording}
                  className="w-12 h-12 rounded-full bg-[#121622]/90 backdrop-blur-md border border-white/20 flex items-center justify-center text-white/90 hover:text-white active:scale-95 transition disabled:opacity-30 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                  aria-label="Basculer la caméra avant ou arrière"
                >
                  <RefreshCw className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          {/* Console Broadcast Live sous le cadre 1080×1080 : Contrôle total Voix + Musique + Auto-Duck Radio */}
          <StudioBroadcastDeckBar
            captureMode={captureMode}
            isRecording={isRecording}
            trackTitle={activeTarget.title}
            startWithMusicPlaying={startWithMusicPlaying}
            onChangeStartWithMusicPlaying={setStartWithMusicPlaying}
            duckPreset={duckPreset}
            onChangeDuckPreset={handleChangeDuckPreset}
            telemetry={mixerTelemetry}
            onToggleLiveMusic={handleToggleLiveMusic}
            onCueDrop={handleCueLiveDrop}
            onToggleMicMute={handleToggleLiveMicMute}
          />
        </div>
      )}

      {/* ====================================================================
          ÉTAPE 2 : PRÉVISUALISATION & ACTIONS RAPIDES
          - FOND EN VIDÉO FLOU (AUCUNE BORDURE NOIRE)
          - BARRE DE LECTURE INTERACTIVE (REVENIR EN ARRIÈRE / AVANCER) + BOUTON PLAY/PAUSE
          - FILIGRANE DROP ÉPURÉ (LOGO OFFICIEL 31% OPACITÉ, PLUS PETIT, 2S / 1/8S + QR CODE)
          - BOUTONS EN COULEURS VIVES (STORIES GRISÉ)
          ==================================================================== */}
      {step === 'INSTANT_PREVIEW' && (() => {
        const effectivePreviewDuration =
          previewDuration > 0 && Number.isFinite(previewDuration)
            ? previewDuration
            : finalRecordedDuration > 0
            ? finalRecordedDuration
            : Math.max(1, Math.round(recordedSeconds) || 15);

        const activeTrimEnd = trimEndSec > 0 ? Math.min(effectivePreviewDuration, trimEndSec) : effectivePreviewDuration;
        const activeTrimStart = Math.max(0, Math.min(trimStartSec, activeTrimEnd - 2));
        const effectiveTrimmedDuration = Math.max(2, Math.round((activeTrimEnd - activeTrimStart) * 10) / 10);

        const activeVideoSrc = rawPreviewVideoUrl || watermarkedVideoUrl || undefined;

        return (
          <div className="relative w-full h-full flex flex-col overflow-hidden">
            {/* FOND GLOBAL EN MODE VIDÉO FLOU (REMPLACE TOUTE BORDURE NOIRE) */}
            {activeVideoSrc && (
              <video
                ref={blurredPreviewVideoRef}
                src={activeVideoSrc}
                muted
                loop
                playsInline
                className="absolute inset-0 w-full h-full object-cover scale-125 blur-3xl opacity-85 pointer-events-none select-none z-0"
              />
            )}
            <div className="absolute inset-0 bg-white/[0.02] backdrop-blur-2xl pointer-events-none z-0" />

            {/* ZONE 1 (PRIORITAIRE) : ESPACE DÉDIÉ À LA VIDÉO EN GRAND SANS BORDURE NOIRE */}
            <div className="relative flex-1 min-h-0 w-full flex items-center justify-center p-2 sm:p-3 overflow-hidden z-10">
              {/* Logo DROP parfaitement centré au sommet avec symétrie absolue */}
              <div className="absolute top-2.5 sm:top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#07090E]/65 backdrop-blur-xl border border-white/20">
                <DropOfficialLogo className="h-4 sm:h-[18px] w-auto max-w-[80px]" />
                <span className="text-[11px] font-mono text-zinc-300 font-semibold tracking-wider">Trend</span>
              </div>

              {/* Bouton Fermer dans le coin supérieur droit */}
              <button
                type="button"
                onClick={() => {
                  stopDropAudioPlayback();
                  if (previewVideoRef.current) {
                    previewVideoRef.current.pause();
                  }
                  if (blurredPreviewVideoRef.current) {
                    blurredPreviewVideoRef.current.pause();
                  }
                  onClose();
                }}
                className="absolute top-2.5 right-2.5 sm:top-3 sm:right-3 z-30 w-7 h-7 sm:w-10 sm:h-10 rounded-full bg-[#07090E]/45 hover:bg-[#07090E]/60 backdrop-blur-xl border border-white/25 flex items-center justify-center text-white shadow-lg active:scale-95 transition"
                aria-label="Fermer"
              >
                <X className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
              </button>

              {/* Conteneur carré 1:1 (1080×1080) strictement identique au rendu sur le Fil */}
              <div className="relative w-full max-w-[min(88vw,460px)] aspect-square rounded-[24px] overflow-hidden shadow-[0_20px_60px_rgba(0,0,0,0.45)] ring-1 ring-[#E5B857]/45 flex items-center justify-center group">
                <button
                  type="button"
                  onClick={handleTogglePreviewPlayPause}
                  aria-label={isPreviewPlaying ? 'Mettre l’aperçu en pause' : 'Lire l’aperçu vidéo'}
                  className="absolute inset-0 z-[15] bg-transparent cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C45A]"
                />
                {/* Sous-couche vidéo floue interne pour éviter toute bande noire si le ratio caméra diffère */}
                {activeVideoSrc && (
                  <video
                    src={activeVideoSrc}
                    muted
                    loop
                    playsInline
                    className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-90 pointer-events-none"
                  />
                )}

                {/* Vidéo principale */}
                {activeVideoSrc && (
                  <video
                    ref={previewVideoRef}
                    src={activeVideoSrc}
                    loop
                    playsInline
                    onLoadedMetadata={(e) => {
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
                      const d = e.currentTarget.duration;
                      if (Number.isFinite(d) && d > 0 && d !== previewDuration) {
                        setPreviewDuration(d);
                      }
                      if (
                        blurredPreviewVideoRef.current &&
                        Math.abs(blurredPreviewVideoRef.current.currentTime - ct) > 0.25
                      ) {
                        blurredPreviewVideoRef.current.currentTime = ct;
                      }
                    }}
                    onPlay={() => {
                      globalAudioCoordinator.claim('STUDIO_VIDEO_PREVIEW');
                      setIsPreviewPlaying(true);
                      blurredPreviewVideoRef.current?.play().catch(() => {});
                    }}
                    onPause={() => {
                      setIsPreviewPlaying(false);
                      blurredPreviewVideoRef.current?.pause();
                    }}
                    onEnded={() => {
                      setIsPreviewPlaying(false);
                      blurredPreviewVideoRef.current?.pause();
                    }}
                    className="relative z-[1] w-full h-full object-cover"
                  >
                    <track kind="captions" label="Aperçu vidéo Réact" />
                  </video>
                )}

                {/* FILIGRANE OBLIGATOIRE DROP (LOGO OFFICIEL 31% OPACITÉ + QR CODE) POSÉ SUR LA VIDÉO */}
                <canvas
                  ref={previewWatermarkCanvasRef}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  className={`absolute inset-0 w-full h-full object-contain pointer-events-none z-10 ${
                    !rawPreviewVideoUrl && watermarkedVideoUrl ? 'hidden' : 'block'
                  }`}
                />

                {/* BOUTON PLAY CENTRAL QUAND LA VIDÉO EST EN PAUSE */}
                {!isPreviewPlaying && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleTogglePreviewPlayPause();
                    }}
                    aria-label="Lire la vidéo"
                    className="absolute z-20 w-16 h-16 flex items-center justify-center rounded-full bg-gradient-to-tr from-[#ff3b30] to-pink-500 text-white border border-white/40 shadow-[0_10px_35px_rgba(255,59,48,0.55)] hover:scale-105 active:scale-95 transition-all"
                  >
                    <Play className="w-7 h-7 fill-white ml-0.5" />
                  </button>
                )}

                {/* BARRE DE LECTURE INTERACTIVE (PLAY/PAUSE + CURSEUR POUR REVENIR EN ARRIÈRE / AVANCER) */}
                <div className="absolute bottom-2 inset-x-2 sm:bottom-2.5 sm:inset-x-2.5 z-20 flex items-center gap-1.5 sm:gap-2.5 px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl sm:rounded-2xl bg-[#07090E]/45 backdrop-blur-xl border border-white/25 shadow-lg overflow-hidden max-w-full">
                  <button
                    type="button"
                    onClick={handleTogglePreviewPlayPause}
                    aria-label={
                      isPreviewPlaying
                        ? 'Mettre la vidéo en pause'
                        : 'Lire la vidéo'
                    }
                    className="w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-gradient-to-tr from-[#ff3b30] to-orange-500 text-white flex items-center justify-center shrink-0 shadow-md active:scale-90 transition"
                  >
                    {isPreviewPlaying ? (
                      <Pause className="w-3 h-3 sm:w-4 sm:h-4 fill-white" />
                    ) : (
                      <Play className="w-3 h-3 sm:w-4 sm:h-4 fill-white ml-0.5" />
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
                      if (blurredPreviewVideoRef.current) blurredPreviewVideoRef.current.currentTime = newT;
                    }}
                    aria-label="Barre de lecture vidéo"
                    className="min-w-0 w-0 flex-1 h-1 sm:h-1.5 rounded-full accent-[#ff3b30] bg-white/30 cursor-pointer"
                  />

                  <span className="text-[9px] sm:text-[11px] font-mono font-semibold text-white drop-shadow shrink-0 whitespace-nowrap tabular-nums leading-none">
                    {formatPreviewTime(previewCurrentTime)}/{formatPreviewTime(activeTrimEnd)}
                  </span>
                </div>
              </div>
            </div>

            {/* ZONE 2 (SÉPARÉE) : PUBLICATION SUR DROP (STATUT 24H / FIL RECOS) & EXPORT HORS-PLATEFORME */}
            <div className="relative shrink-0 w-full bg-[#0D1017]/95 backdrop-blur-2xl border-t border-white/20 px-4 py-2.5 z-20">
              <div className="max-w-md mx-auto space-y-2">
                {/* Trimmer / Réduction interactive de la portion vidéo à publier */}
                <TrendStudioVideoTrimmer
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
                    if (blurredPreviewVideoRef.current) blurredPreviewVideoRef.current.currentTime = time;
                  }}
                />

                {onPublishVideoToDrop && watermarkedVideoBlob && (
                  <TrendStudioInAppPublishPanel
                    activeTarget={activeTarget}
                    captureMode={captureMode}
                    durationSec={effectiveTrimmedDuration}
                    currentUserId={currentUserId}
                    activeSeriesContext={activeSeriesContext}
                    existingCreatorSeries={existingCreatorSeries}
                    onPublishToDrop={async ({
                      caption,
                      publishToStatus,
                      publishToFeed,
                      series,
                      continueNextEpisode,
                    }) => {
                      const ok = await onPublishVideoToDrop({
                        blob: watermarkedVideoBlob,
                        durationSec: effectiveTrimmedDuration,
                        captureMode,
                        target: activeTarget,
                        caption,
                        publishToStatus,
                        publishToFeed,
                        series,
                        continueNextEpisode,
                      });
                      if (ok !== false) {
                        if (continueNextEpisode && series) {
                          setActiveSeriesContext({
                            seriesId: series.seriesId,
                            seriesTitle: series.seriesTitle,
                            nextEpisodeNumber: series.episodeNumber + 1,
                            plannedTotalEpisodes: series.plannedTotalEpisodes ?? null,
                          });
                          handleRestartTrend();
                        } else {
                          setStatusQuickPublished(true);
                        }
                      }
                      return ok;
                    }}
                  />
                )}

                {/* Barre de publication rapide sur les réseaux sociaux en couleurs */}
                <div className="rounded-2xl bg-white/10 backdrop-blur-xl border border-white/20 px-3 py-2 shadow-lg">
                  <div className="grid grid-cols-5 gap-1">
                    {/* WhatsApp (Vert officiel) */}
                    <button
                      type="button"
                      onClick={() => handleSocialQuickPublish('WHATSAPP')}
                      className="flex flex-col items-center gap-1 group active:scale-95 transition"
                    >
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center text-white shadow-lg transition ${
                          activeSocialShareId === 'WHATSAPP'
                            ? 'bg-emerald-400 scale-105 shadow-emerald-400/40'
                            : 'bg-[#25D366] shadow-[#25D366]/35 group-hover:scale-105'
                        }`}
                      >
                        {activeSocialShareId === 'WHATSAPP' ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <svg
                            viewBox="0 0 24 24"
                            className="w-5 h-5 fill-current"
                          >
                            <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 9.27 20.92 6.78 19.05 4.91C17.18 3.03 14.69 2 12.04 2M12.05 3.67C14.25 3.67 16.31 4.53 17.87 6.09C19.42 7.65 20.28 9.72 20.28 11.92C20.28 16.46 16.58 20.15 12.04 20.15C10.56 20.15 9.11 19.76 7.85 19L7.55 18.83L4.43 19.65L5.26 16.61L5.06 16.29C4.24 15 3.8 13.47 3.8 11.91C3.81 7.37 7.5 3.67 12.05 3.67M8.53 7.33C8.37 7.33 8.1 7.39 7.87 7.64C7.65 7.89 7 8.5 7 9.71C7 10.93 7.89 12.1 8 12.27C8.14 12.44 9.76 14.94 12.25 16C12.84 16.27 13.3 16.42 13.66 16.53C14.25 16.72 14.79 16.69 15.22 16.63C15.7 16.56 16.68 16.03 16.89 15.45C17.1 14.87 17.1 14.38 17.04 14.27C16.97 14.17 16.81 14.11 16.56 14C16.31 13.86 15.09 13.26 14.87 13.18C14.64 13.1 14.5 13.06 14.31 13.3C14.15 13.55 13.67 14.11 13.53 14.27C13.38 14.44 13.24 14.46 13 14.34C12.74 14.21 11.94 13.95 11 13.11C10.26 12.45 9.77 11.64 9.62 11.39C9.5 11.15 9.61 11 9.73 10.89C9.84 10.78 10 10.6 10.1 10.45C10.23 10.31 10.27 10.2 10.35 10.04C10.43 9.87 10.39 9.73 10.33 9.61C10.27 9.5 9.77 8.26 9.56 7.77C9.36 7.29 9.16 7.35 9 7.34C8.86 7.34 8.7 7.33 8.53 7.33Z" />
                          </svg>
                        )}
                      </div>
                      <span className="text-[11px] text-white font-semibold drop-shadow">
                        WhatsApp
                      </span>
                    </button>

                    {/* Facebook (Bleu officiel) */}
                    <button
                      type="button"
                      onClick={() => handleSocialQuickPublish('FACEBOOK')}
                      className="flex flex-col items-center gap-1 group active:scale-95 transition"
                    >
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center text-white shadow-lg transition ${
                          activeSocialShareId === 'FACEBOOK'
                            ? 'bg-emerald-500 scale-105 shadow-emerald-500/40'
                            : 'bg-[#1877F2] shadow-[#1877F2]/35 group-hover:scale-105'
                        }`}
                      >
                        {activeSocialShareId === 'FACEBOOK' ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <svg
                            viewBox="0 0 24 24"
                            className="w-5 h-5 fill-current"
                          >
                            <path d="M14 13.5H16.5L17.5 9.5H14V7.5C14 6.47 14 5.5 16 5.5H17.5V2.14C17.174 2.097 15.943 2 14.643 2C11.928 2 10 3.657 10 6.7V9.5H7V13.5H10V22H14V13.5Z" />
                          </svg>
                        )}
                      </div>
                      <span className="text-[11px] text-white font-semibold drop-shadow">
                        Facebook
                      </span>
                    </button>

                    {/* Instagram (Dégradé officiel orange/rose/violet) */}
                    <button
                      type="button"
                      onClick={() => handleSocialQuickPublish('INSTAGRAM')}
                      className="flex flex-col items-center gap-1 group active:scale-95 transition"
                    >
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center text-white shadow-lg transition ${
                          activeSocialShareId === 'INSTAGRAM'
                            ? 'bg-emerald-500 scale-105 shadow-emerald-500/40'
                            : 'bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888] shadow-[#dc2743]/35 group-hover:scale-105'
                        }`}
                      >
                        {activeSocialShareId === 'INSTAGRAM' ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <svg
                            viewBox="0 0 24 24"
                            className="w-5 h-5 fill-current"
                          >
                            <path d="M7.8,2H16.2C19.4,2 22,4.6 22,7.8V16.2A5.8,5.8 0 0,1 16.2,22H7.8C4.6,22 2,19.4 2,16.2V7.8A5.8,5.8 0 0,1 7.8,2M7.6,4A3.6,3.6 0 0,0 4,7.6V16.4C4,18.39 5.61,20 7.6,20H16.4A3.6,3.6 0 0,0 20,16.4V7.6C20,5.61 18.39,4 16.4,4H7.6M17.25,5.5A1.25,1.25 0 0,1 18.5,6.75A1.25,1.25 0 0,1 17.25,8A1.25,1.25 0 0,1 16,6.75A1.25,1.25 0 0,1 17.25,5.5M12,7A5,5 0 0,1 17,12A5,5 0 0,1 12,17A5,5 0 0,1 7,12A5,5 0 0,1 12,7M12,9A3,3 0 0,0 9,12A3,3 0 0,0 12,15A3,3 0 0,0 15,12A3,3 0 0,0 12,9Z" />
                          </svg>
                        )}
                      </div>
                      <span className="text-[11px] text-white font-semibold drop-shadow">
                        Instagram
                      </span>
                    </button>

                    {/* Statut DROP 24h (Déverrouillé et actif !) */}
                    <button
                      type="button"
                      disabled={!onPublishVideoToDrop || !watermarkedVideoBlob || statusQuickPublished}
                      onClick={async () => {
                        if (!onPublishVideoToDrop || !watermarkedVideoBlob || statusQuickPublished) return;
                        const ok = await onPublishVideoToDrop({
                          blob: watermarkedVideoBlob,
                          durationSec: effectiveTrimmedDuration,
                          captureMode,
                          target: activeTarget,
                          caption: '',
                          publishToStatus: true,
                          publishToFeed: true,
                        });
                        if (ok !== false) setStatusQuickPublished(true);
                      }}
                      className="relative flex flex-col items-center gap-1 group active:scale-95 transition cursor-pointer disabled:opacity-70"
                    >
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center text-white shadow-lg transition ${
                          statusQuickPublished
                            ? 'bg-emerald-500 scale-105 shadow-emerald-500/40'
                            : 'bg-[#DE1B34] shadow-[#DE1B34]/40 group-hover:scale-105'
                        }`}
                      >
                        {statusQuickPublished ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <Plus className="w-4 h-4" />
                        )}
                      </div>
                      <span className="text-[11px] text-white font-semibold drop-shadow">
                        {statusQuickPublished ? 'Publié' : 'Mon Statut'}
                      </span>
                    </button>

                    {/* Autre (Dégradé Violet / Indigo) */}
                    <button
                      type="button"
                      onClick={() => handleSocialQuickPublish('AUTRE')}
                      className="flex flex-col items-center gap-1 group active:scale-95 transition"
                    >
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center text-white shadow-lg transition ${
                          activeSocialShareId === 'AUTRE'
                            ? 'bg-emerald-500 scale-105 shadow-emerald-500/40'
                            : 'bg-gradient-to-tr from-sky-600 to-sky-500 shadow-sky-600/35 group-hover:scale-105'
                        }`}
                      >
                        {activeSocialShareId === 'AUTRE' ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <MoreHorizontal className="w-4 h-4" />
                        )}
                      </div>
                      <span className="text-[11px] text-white font-semibold drop-shadow">
                        Autre
                      </span>
                    </button>
                  </div>
                </div>

                {/* Boutons d'actions rapides en couleurs : Sauvegarder dans la galerie + Recommencer la Trend */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={triggerSaveToGallery}
                    className="flex items-center justify-center gap-2.5 py-3 px-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white border border-white/25 shadow-lg shadow-emerald-600/30 active:scale-95 transition"
                  >
                    <div className="w-7 h-7 rounded-lg bg-white/20 border border-white/40 flex items-center justify-center text-white shrink-0">
                      {savedToGalleryDone ? (
                        <Check className="w-4 h-4 text-white" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                    </div>
                    <span className="text-xs font-bold text-white leading-tight text-left drop-shadow-sm">
                      {savedToGalleryDone
                        ? 'Sauvegardé !'
                        : 'Sauvegarder dans la galerie'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleRestartTrend}
                    className="flex items-center justify-center gap-2.5 py-3 px-3.5 rounded-2xl bg-gradient-to-r from-[#ff3b30] to-rose-600 hover:from-[#ff5247] hover:to-rose-500 text-white border border-white/25 shadow-lg shadow-[#ff3b30]/30 active:scale-95 transition"
                  >
                    <div className="w-7 h-7 rounded-lg bg-white/20 border border-white/40 flex items-center justify-center text-white shrink-0">
                      <RefreshCw className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-bold text-white leading-tight text-left drop-shadow-sm">
                      Recommencer la Trend
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

