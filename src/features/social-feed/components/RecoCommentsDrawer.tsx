import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CornerDownRight,
  Flag,
  Mic,
  Send,
  ShieldAlert,
  Square,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { AccessibleModal } from '../../../shared/ui/AccessibleModal';
import { CensoredSafeText } from '../../../shared/ui/CensoredSafeText';
import { VoiceNotePlayer } from '../../../shared/ui/VoiceNotePlayer';
import { detectLinksOrScriptsPreview } from '../../../shared/security/contentSanitizerAndCensor';
import {
  reportSharedFeedCommentRemote,
  uploadVoiceNoteAudioRemote,
} from '../../../services/remoteServerSync';
import { encodeBlobToUniversalVoiceAudio } from '../../../shared/utils/universalVoiceEncoder';
import { globalAudioCoordinator } from '../../../services/globalAudioCoordinator';
import type { FeedCommentItem, SocialFeedPost } from '../types/social-feed.types';
import type { VoiceNoteCommentPayload } from '../services/social-feed-mutations.service';
import { formatExactDateTimeFr, formatRelativeTimeFr } from '../services/feed-format.service';
import { FeedAvatar } from './FeedAvatar';

const MAX_COMMENT_LENGTH = 400;
const MAX_VOICE_NOTE_SECONDS = 30;

const COMMENT_REPORT_REASONS: Array<{ id: string; label: string }> = [
  { id: 'ABUSIVE_COMMENT', label: 'Commentaire abusif / insultes' },
  { id: 'INAPPROPRIATE_AUDIO', label: 'Note vocale inappropriée' },
  { id: 'HARASSMENT', label: 'Harcèlement / menaces' },
  { id: 'HATE_SPEECH', label: 'Discours haineux' },
  { id: 'SPAM', label: 'Spam / lien suspect' },
  { id: 'OTHER', label: 'Autre motif' },
];

function pickVoiceMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  // Préférence audio/mp4 (universel iOS + Android + Desktop), puis WebM/Ogg (converti en WAV 16kHz universel)
  const candidates = [
    'audio/mp4',
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime)) ?? '';
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Impossible de lire la note vocale.'));
    };
    reader.onerror = () => reject(new Error('Impossible de lire la note vocale.'));
    reader.readAsDataURL(blob);
  });
}

function formatRecordingTimer(sec: number): string {
  const safe = Math.max(0, Math.min(MAX_VOICE_NOTE_SECONDS, Math.floor(sec)));
  return `0:${safe.toString().padStart(2, '0')}`;
}

export interface RecoCommentsDrawerProps {
  post: SocialFeedPost | null;
  currentUserId: string;
  onClose: () => void;
  onSubmitComment: (
    postId: string,
    body: string,
    parentId?: string | null,
    voiceNote?: VoiceNoteCommentPayload | null
  ) => void;
  onToggleCommentLike?: (postId: string, commentId: string) => void;
  onOpenUserProfile: (userId: string) => void;
}

export const RecoCommentsDrawer: React.FC<RecoCommentsDrawerProps> = ({
  post,
  currentUserId,
  onClose,
  onSubmitComment,
  onToggleCommentLike,
  onOpenUserProfile,
}) => {
  const [draft, setDraft] = useState('');
  const [policyConfirmedForDraft, setPolicyConfirmedForDraft] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<{ id: string; authorName: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reportedCommentIds, setReportedCommentIds] = useState<Record<string, boolean>>({});
  const [reportingCommentId, setReportingCommentId] = useState<string | null>(null);
  const [selectedReportReason, setSelectedReportReason] = useState<string>('ABUSIVE_COMMENT');
  const [reportExplanation, setReportExplanation] = useState<string>('');
  const [uploadingVoice, setUploadingVoice] = useState(false);

  // Enregistrement note vocale (100 % gratuit, 30s max)
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceElapsedSec, setVoiceElapsedSec] = useState(0);
  const [liveBars, setLiveBars] = useState<number[]>(() => Array.from({ length: 18 }, () => 0.25));
  const [recordedVoice, setRecordedVoice] = useState<VoiceNoteCommentPayload | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const sampledPeaksRef = useRef<number[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);

  const draftPolicyCheck = useMemo(() => detectLinksOrScriptsPreview(draft), [draft]);
  const needsDraftPolicyConfirm =
    draftPolicyCheck.hasViolation && policyConfirmedForDraft !== draft.trim();

  const cleanupRecordingHardware = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    mediaRecorderRef.current = null;
  }, []);

  const cancelVoiceRecording = useCallback(() => {
    cancelledRef.current = true;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // Ignore stop errors
      }
    }
    cleanupRecordingHardware();
    setIsRecordingVoice(false);
    setVoiceElapsedSec(0);
  }, [cleanupRecordingHardware]);

  const stopVoiceRecording = useCallback(() => {
    cancelledRef.current = false;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        cleanupRecordingHardware();
        setIsRecordingVoice(false);
      }
    } else {
      cleanupRecordingHardware();
      setIsRecordingVoice(false);
    }
  }, [cleanupRecordingHardware]);

  const startVoiceRecording = useCallback(async () => {
    setVoiceError(null);
    setRecordedVoice(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceError('Votre navigateur ne permet pas encore l’enregistrement vocal.');
      return;
    }

    globalAudioCoordinator.forceStopAll();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];
      sampledPeaksRef.current = [];
      cancelledRef.current = false;

      const mimeType = pickVoiceMimeType();
      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 24_000,
      });
      mediaRecorderRef.current = recorder;

      // Capture de la forme d'onde en direct si WebAudio est disponible
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const srcNode = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          srcNode.connect(analyser);
          const dataArr = new Uint8Array(analyser.frequencyBinCount);
          const tickLevel = () => {
            analyser.getByteFrequencyData(dataArr);
            let sum = 0;
            for (let i = 0; i < dataArr.length; i += 1) sum += dataArr[i];
            const avg = sum / Math.max(1, dataArr.length) / 255;
            const amp = Math.max(0.18, Math.min(1, Number((0.18 + avg * 1.45).toFixed(2))));
            sampledPeaksRef.current.push(amp);
            if (sampledPeaksRef.current.length > 260) {
              sampledPeaksRef.current.shift();
            }
            setLiveBars((prev) => [...prev.slice(1), amp]);
            rafRef.current = window.requestAnimationFrame(tickLevel);
          };
          rafRef.current = window.requestAnimationFrame(tickLevel);
        }
      } catch {
        // Fallback silencieux si AudioContext indisponible
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const elapsed = Math.max(
          1,
          Math.min(MAX_VOICE_NOTE_SECONDS, Math.round((Date.now() - startedAtRef.current) / 1000))
        );
        const wasCancelled = cancelledRef.current;
        const collectedChunks = [...chunksRef.current];
        const rawPeaks = [...sampledPeaksRef.current];
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        cleanupRecordingHardware();
        setIsRecordingVoice(false);

        if (wasCancelled || collectedChunks.length === 0) return;

        const blob = new Blob(collectedChunks, { type: finalMime });
        if (blob.size > 1_800_000) {
          setVoiceError('Note vocale trop lourde. Essayez un message plus court (max 30 s).');
          return;
        }
        // Échantillonnage propre en 24 barres
        const targetBars = 24;
        const waveformPeaks: number[] = [];
        if (rawPeaks.length >= 4) {
          for (let i = 0; i < targetBars; i += 1) {
            const idx = Math.min(
              rawPeaks.length - 1,
              Math.floor((i / targetBars) * rawPeaks.length)
            );
            waveformPeaks.push(rawPeaks[idx]);
          }
        }
        setUploadingVoice(true);
        void (async () => {
          try {
            // Encodage universel (MP4 ou WAV 16 kHz Mono lisible sur iOS Safari, Android & PC)
            const universal = await encodeBlobToUniversalVoiceAudio(blob);
            // Upload direct sur Supabase Storage (/api/feed/voice-notes/<key>) pour lecture par TOUS les utilisateurs
            const hostedUrl = await uploadVoiceNoteAudioRemote(universal.blob, universal.extension);
            const resolvedAudioUrl = hostedUrl || (await blobToDataUrl(universal.blob));
            setRecordedVoice({
              url: resolvedAudioUrl,
              durationSec: elapsed,
              waveformPeaks: waveformPeaks.length >= 8 ? waveformPeaks : undefined,
            });
          } catch {
            setVoiceError('Impossible de finaliser l’audio. Réessayez.');
          } finally {
            setUploadingVoice(false);
          }
        })();
      };

      startedAtRef.current = Date.now();
      setVoiceElapsedSec(0);
      setIsRecordingVoice(true);
      recorder.start(200);

      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setVoiceElapsedSec(secs);
        if (secs >= MAX_VOICE_NOTE_SECONDS) {
          stopVoiceRecording();
        }
      }, 250);
    } catch {
      cleanupRecordingHardware();
      setIsRecordingVoice(false);
      setVoiceError('Accès au microphone refusé. Autorisez le micro pour envoyer une note vocale.');
    }
  }, [cleanupRecordingHardware, stopVoiceRecording]);

  useEffect(() => {
    if (!post) {
      cancelVoiceRecording();
      setRecordedVoice(null);
      setVoiceError(null);
      setReplyingTo(null);
      setReportingCommentId(null);
      setDraft('');
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [post?.id, cancelVoiceRecording]);

  useEffect(() => () => cleanupRecordingHardware(), [cleanupRecordingHardware]);

  const { rootComments, repliesByParentId } = useMemo(() => {
    const roots: FeedCommentItem[] = [];
    const byParent = new Map<string, FeedCommentItem[]>();
    if (!post) return { rootComments: roots, repliesByParentId: byParent };
    for (const item of post.comments) {
      if (!item.parentId) {
        roots.push(item);
      } else {
        const list = byParent.get(item.parentId) ?? [];
        list.push(item);
        byParent.set(item.parentId, list);
      }
    }
    return { rootComments: roots, repliesByParentId: byParent };
  }, [post]);

  const canPublish = Boolean(
    (draft.trim() || recordedVoice) && !isRecordingVoice && !uploadingVoice && !submitting
  );

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!post || (!trimmed && !recordedVoice) || submitting || isRecordingVoice) return;
    if (trimmed && draftPolicyCheck.hasViolation && policyConfirmedForDraft !== trimmed) {
      setPolicyConfirmedForDraft(trimmed);
      return;
    }
    setSubmitting(true);
    onSubmitComment(post.id, draft, replyingTo?.id ?? null, recordedVoice);
    setDraft('');
    setRecordedVoice(null);
    setVoiceError(null);
    setPolicyConfirmedForDraft(null);
    setReplyingTo(null);
    window.setTimeout(() => setSubmitting(false), 160);
  };

  const startReply = (targetComment: FeedCommentItem) => {
    setReplyingTo({ id: targetComment.id, authorName: targetComment.authorName });
    window.setTimeout(() => inputRef.current?.focus(), 30);
  };

  const handleSubmitCommentReport = (comment: FeedCommentItem) => {
    if (!post) return;
    setReportedCommentIds((prev) => ({ ...prev, [comment.id]: true }));
    setReportingCommentId(null);
    const trimmedExplanation = reportExplanation.trim().slice(0, 400);
    setReportExplanation('');
    void reportSharedFeedCommentRemote({
      postId: post.id,
      commentId: comment.id,
      reasonId: selectedReportReason,
      reporterExplanation: trimmedExplanation || undefined,
      commentAuthorId: comment.authorId,
      commentAuthorName: comment.authorName,
      commentBody: comment.body || (comment.voiceNoteUrl ? '[Note vocale]' : ''),
      voiceNoteUrl: comment.voiceNoteUrl,
      voiceDurationSec: comment.voiceDurationSec,
      postTitle: post.target.title,
    });
  };

  const renderCommentRow = (c: FeedCommentItem) => {
    const liked = c.likedByUserIds.includes(currentUserId);
    const relTime = formatRelativeTimeFr(c.createdAtIso) || c.createdAtLabel;
    const exactTime = formatExactDateTimeFr(c.createdAtIso);
    const isReportingThis = reportingCommentId === c.id;

    return (
      <div key={c.id} className="flex items-start gap-2.5">
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenUserProfile(c.authorId);
          }}
          aria-label={`Voir le profil de ${c.authorName}`}
          className="shrink-0 mt-0.5 rounded-full focus-visible:outline-2 focus-visible:outline-[#DE1B34] cursor-pointer"
        >
          <FeedAvatar initials={c.authorAvatar} size="sm" />
        </button>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenUserProfile(c.authorId);
              }}
              className="text-xs font-semibold text-[#120A2E] hover:underline truncate cursor-pointer"
            >
              {c.authorName}
            </button>
            <span className="text-[11px] text-[#5E6582]" aria-hidden="true">
              ·
            </span>
            <time
              dateTime={c.createdAtIso}
              title={exactTime}
              className="text-[11px] text-[#5E6582] shrink-0 tabular-nums"
            >
              {relTime}
            </time>
          </div>

          {c.voiceNoteUrl && (
            <VoiceNotePlayer
              src={c.voiceNoteUrl}
              durationSec={c.voiceDurationSec}
              waveformPeaks={c.voiceWaveformPeaks}
              compact
              label={c.parentId ? 'Réponse vocale' : 'Note vocale'}
            />
          )}

          {c.body ? (
            <p className="text-[13.5px] leading-relaxed text-[#3F445C] break-words">
              <CensoredSafeText text={c.body} approvedByAdmin={Boolean(c.censorApprovedByAdmin)} />
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3 pt-0.5">
            {onToggleCommentLike && post && (
              <button
                type="button"
                onClick={() => onToggleCommentLike(post.id, c.id)}
                aria-pressed={liked}
                aria-label={`Aimer le commentaire de ${c.authorName} (${c.likedByUserIds.length})`}
                className={`inline-flex items-center gap-1 text-xs py-1 transition-colors duration-150 cursor-pointer ${
                  liked ? 'text-[#681BFF] font-medium' : 'text-[#5E6582] hover:text-[#120A2E]'
                }`}
              >
                <ThumbsUp className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} strokeWidth={1.5} />
                <span className="tabular-nums">{c.likedByUserIds.length}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => startReply(c)}
              className="inline-flex items-center gap-1 text-xs py-1 text-[#5E6582] hover:text-[#120A2E] transition-colors duration-150 cursor-pointer"
            >
              <CornerDownRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Répondre</span>
            </button>

            {post && c.authorId !== currentUserId && (
              <button
                type="button"
                disabled={Boolean(reportedCommentIds[c.id])}
                onClick={() => {
                  if (isReportingThis) {
                    setReportingCommentId(null);
                  } else {
                    setSelectedReportReason(
                      c.voiceNoteUrl ? 'INAPPROPRIATE_AUDIO' : 'ABUSIVE_COMMENT'
                    );
                    setReportingCommentId(c.id);
                  }
                }}
                aria-expanded={isReportingThis}
                aria-label={`Signaler le commentaire de ${c.authorName}`}
                className={`inline-flex items-center gap-1 text-xs py-1 transition-colors duration-150 ${
                  reportedCommentIds[c.id]
                    ? 'text-[#B45309] cursor-default'
                    : isReportingThis
                      ? 'text-[#BE1847] font-semibold cursor-pointer'
                      : 'text-[#5E6582] hover:text-[#F87171] cursor-pointer'
                }`}
              >
                <Flag className="w-3 h-3" strokeWidth={1.6} aria-hidden="true" />
                <span>{reportedCommentIds[c.id] ? 'Signalé' : 'Signaler'}</span>
              </button>
            )}
          </div>

          {isReportingThis && !reportedCommentIds[c.id] && (
            <div
              data-testid={`comment-report-picker-${c.id}`}
              className="mt-1.5 rounded-xl bg-[#F2EEFF] border border-[#FF4775]/40 p-2.5 space-y-2"
            >
              <p className="text-[11px] font-bold text-[#BE1847]">
                Motif du signalement à la modération DROP :
              </p>
              <div className="flex flex-wrap gap-1.5">
                {COMMENT_REPORT_REASONS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedReportReason(r.id)}
                    className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold border transition cursor-pointer ${
                      selectedReportReason === r.id
                        ? 'bg-[#FFF0F4] border-rose-400 text-[#120A2E]'
                        : 'bg-[#F7F4FF] border-[#E6DFFF] text-[#5E6582] hover:text-[#120A2E]'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                maxLength={400}
                value={reportExplanation}
                onChange={(e) => setReportExplanation(e.target.value)}
                placeholder="Expliquez brièvement le problème pour la modération (optionnel)…"
                aria-label="Explication du signalement"
                className="w-full rounded-lg bg-[#F7F4FF] border border-[#DBD2FA] px-2.5 py-1.5 text-[11px] text-[#120A2E] placeholder-[#6B7285] focus:outline-none focus:border-rose-400 resize-none"
              />
              <div className="flex items-center justify-end gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => setReportingCommentId(null)}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] text-[#5E6582] hover:text-[#120A2E] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => handleSubmitCommentReport(c)}
                  className="px-3 py-1.5 rounded-lg bg-[#681BFF] hover:bg-[#5510E0] text-white text-[11px] font-bold cursor-pointer"
                >
                  Confirmer le signalement
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <AccessibleModal
      isOpen={Boolean(post)}
      onClose={onClose}
      title={post ? `Commentaires sur ${post.target.title}` : 'Commentaires'}
      description="Discussion écrite et notes vocales de la communauté autour de la publication"
      contentClassName="w-full max-w-lg max-h-[86dvh] rounded-t-3xl sm:rounded-2xl bg-white border border-[#DBD2FA] flex flex-col overflow-hidden focus:outline-none"
    >
      {post && (
        <>
          <div className="px-4 py-3.5 border-b border-[#E6DFFF] flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[#4C22B8] truncate tabular-nums">
                Commentaires ({post.comments.length})
              </h3>
              <p className="text-xs text-[#5E6582] truncate">
                Autour de « {post.target.title} » · Texte &amp; notes vocales
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer les commentaires"
              className="w-10 h-10 rounded-xl text-[#5E6582] hover:text-[#120A2E] hover:bg-[#EAE2FF] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
            {rootComments.length === 0 ? (
              <p className="text-xs text-[#5E6582] text-center py-10">
                Aucun commentaire pour le moment. Écrivez ou enregistrez une note vocale sur «{' '}
                {post.target.title} ».
              </p>
            ) : (
              rootComments.map((root) => {
                const replies = repliesByParentId.get(root.id) ?? [];
                return (
                  <div key={root.id} className="space-y-3">
                    {renderCommentRow(root)}
                    {replies.length > 0 && (
                      <div className="ml-4 pl-3 border-l border-[#E6DFFF] space-y-3">
                        {replies.map((reply) => renderCommentRow(reply))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <form
            onSubmit={handleSend}
            className="p-3.5 border-t border-[#E6DFFF] bg-white space-y-2 shrink-0"
          >
            {replyingTo && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#F2EEFF] text-xs text-[#5E6582]">
                <span className="truncate">
                  Réponse à{' '}
                  <strong className="font-semibold text-[#120A2E]">{replyingTo.authorName}</strong>
                  <span className="text-[#5E6582]"> (texte ou note vocale)</span>
                </span>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  aria-label="Annuler la réponse"
                  className="text-[#5E6582] hover:text-[#120A2E] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              </div>
            )}

            {voiceError && (
              <div
                role="alert"
                className="rounded-xl border border-[#FF4775]/40 bg-[#FFF0F4] px-3 py-2 text-[11px] text-[#BE1847] flex items-center justify-between gap-2"
              >
                <span>{voiceError}</span>
                <button
                  type="button"
                  onClick={() => setVoiceError(null)}
                  aria-label="Fermer l’erreur micro"
                  className="text-[#BE1847] hover:text-[#120A2E] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Barre d'enregistrement en cours */}
            {isRecordingVoice && (
              <div
                data-testid="voice-note-recording-bar"
                className="rounded-xl border border-[#681BFF]/50 bg-[#F2EEFF] px-3 py-2.5 flex items-center gap-2.5"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-[#681BFF] animate-pulse shrink-0" />
                <span className="text-xs font-extrabold text-[#120A2E] tabular-nums shrink-0">
                  {formatRecordingTimer(voiceElapsedSec)} / 0:{MAX_VOICE_NOTE_SECONDS}
                </span>
                <div className="flex-1 h-5 flex items-center gap-[2px] overflow-hidden" aria-hidden="true">
                  {liveBars.map((amp, i) => (
                    <span
                      key={i}
                      style={{ height: `${Math.max(20, Math.round(amp * 100))}%` }}
                      className="flex-1 rounded-full bg-[#F2C45A]/85"
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={cancelVoiceRecording}
                  aria-label="Annuler la note vocale"
                  className="w-9 h-9 rounded-lg bg-[#F2EEFF] hover:bg-[#EAE2FF] text-[#5E6582] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={stopVoiceRecording}
                  aria-label="Arrêter l’enregistrement vocal"
                  className="min-h-[36px] px-3 rounded-lg bg-[#681BFF] hover:bg-[#5510E0] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop</span>
                </button>
              </div>
            )}

            {uploadingVoice && (
              <p className="text-[11px] text-[#B45309] font-semibold px-1">
                Préparation et sauvegarde cloud de la note vocale…
              </p>
            )}

            {/* Prévisualisation de la note vocale enregistrée avant envoi */}
            {!isRecordingVoice && recordedVoice && (
              <div
                data-testid="voice-note-preview-ready"
                className="flex items-center gap-2"
              >
                <div className="flex-1 min-w-0">
                  <VoiceNotePlayer
                    src={recordedVoice.url}
                    durationSec={recordedVoice.durationSec}
                    waveformPeaks={recordedVoice.waveformPeaks}
                    compact
                    label={replyingTo ? 'Réponse vocale prête' : 'Note vocale prête'}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setRecordedVoice(null)}
                  aria-label="Supprimer cette note vocale"
                  className="w-10 h-10 rounded-xl bg-[#F2EEFF] hover:bg-[#FFF0F4] text-[#5E6582] hover:text-[#BE1847] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}

            {draftPolicyCheck.hasViolation && (
              <div
                role="alert"
                data-testid="comment-policy-warning"
                className={`rounded-xl border px-3 py-2 text-[11px] space-y-0.5 ${
                  draftPolicyCheck.hasScripts
                    ? 'bg-[#FFF0F4] border-rose-500/45 text-rose-100'
                    : 'bg-amber-500/12 border-amber-400/45 text-amber-100'
                }`}
              >
                <div className="flex items-center gap-1.5 font-extrabold">
                  {draftPolicyCheck.hasScripts ? (
                    <ShieldAlert className="w-3.5 h-3.5 text-[#E0285A] shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-[#B45309] shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {draftPolicyCheck.hasScripts
                      ? 'Interdit : script/code détecté'
                      : 'Interdit : lien externe détecté'}
                  </span>
                </div>
                <p className="opacity-90 leading-snug">
                  Non conforme à notre politique. Si vous publiez quand même, il sera chiffré/flouté
                  (non cliquable) et signalé automatiquement aux administrateurs.
                </p>
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="voice-note-record-btn"
                onClick={() => {
                  if (isRecordingVoice) stopVoiceRecording();
                  else void startVoiceRecording();
                }}
                aria-label={
                  isRecordingVoice
                    ? 'Arrêter la note vocale'
                    : replyingTo
                      ? `Répondre en note vocale à ${replyingTo.authorName}`
                      : 'Enregistrer une note vocale (30 s max)'
                }
                title="Note vocale (30 s max, gratuit)"
                className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C45A] ${
                  isRecordingVoice
                    ? 'bg-[#681BFF] border-[#681BFF] text-white'
                    : recordedVoice
                      ? 'bg-[#E5B857]/15 border-[#E5B857]/45 text-[#B45309]'
                      : 'bg-[#F2EEFF] border-[#DBD2FA] text-[#B45309] hover:bg-[#EAE2FF] hover:border-[#E5B857]/40'
                }`}
              >
                {isRecordingVoice ? (
                  <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                ) : (
                  <Mic className="w-4 h-4" strokeWidth={1.9} aria-hidden="true" />
                )}
              </button>

              <input
                ref={inputRef}
                type="text"
                maxLength={MAX_COMMENT_LENGTH}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (policyConfirmedForDraft) setPolicyConfirmedForDraft(null);
                }}
                placeholder={
                  recordedVoice
                    ? 'Ajouter un mot à votre note vocale (optionnel)…'
                    : replyingTo
                      ? `Répondre à ${replyingTo.authorName}…`
                      : `Écrire ou envoyer une note vocale…`
                }
                className="flex-1 min-w-0 min-h-[44px] bg-[#F2EEFF] border border-[#DBD2FA] rounded-xl px-3.5 text-sm text-[#120A2E] placeholder-[#6B7285] focus:outline-none focus:border-[#681BFF]"
              />

              <button
                type="submit"
                disabled={!canPublish}
                aria-label={recordedVoice ? 'Publier la note vocale' : 'Publier le commentaire'}
                className={`min-h-[44px] px-4 rounded-xl disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors duration-150 cursor-pointer ${
                  draftPolicyCheck.hasViolation
                    ? needsDraftPolicyConfirm
                      ? 'bg-amber-500 hover:bg-amber-400 text-[#080A0F] font-extrabold'
                      : 'bg-rose-600 hover:bg-rose-500 text-white font-extrabold'
                    : 'bg-[#681BFF] hover:bg-[#c8182f] text-white'
                }`}
              >
                <Send className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>
                  {draftPolicyCheck.hasViolation
                    ? needsDraftPolicyConfirm
                      ? 'Continuer ?'
                      : 'Publier (censuré)'
                    : 'Publier'}
                </span>
              </button>
            </div>

            {draft.length > 320 && (
              <p className="text-[11px] text-[#5E6582] text-right tabular-nums">
                {draft.length} / {MAX_COMMENT_LENGTH}
              </p>
            )}
          </form>
        </>
      )}
    </AccessibleModal>
  );
};
