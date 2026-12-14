import React from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Eye,
  EyeOff,
  Flag,
  Lock,
  MessageSquare,
  Music,
  ShieldAlert,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { AccessibleModal } from '../../../../../shared/ui/AccessibleModal';
import { CensoredSafeText } from '../../../../../shared/ui/CensoredSafeText';
import { VoiceNotePlayer } from '../../../../../shared/ui/VoiceNotePlayer';
import { formatPlainTextForAdminInspection } from '../../../../../shared/security/contentSanitizerAndCensor';
import { FeedVideoPlayer } from '../../../../social-feed/components/FeedVideoPlayer';

export interface ModerationDetectedViolation {
  kind: 'LINK' | 'SCRIPT';
  original: string;
  cipher: string;
}

export interface InspectableFeedReport {
  id: string;
  postId: string;
  reporterUserId: string;
  reporterName: string;
  reasonId: string;
  reporterExplanation?: string | null;
  reportScope?: 'POST' | 'SERIES';
  seriesId?: string | null;
  status: 'OPEN' | 'DISMISSED' | 'POST_REMOVED' | 'APPROVED_RESTORED' | 'KEEP_CENSORED';
  adminNote: string | null;
  createdAtIso: string;
  reviewedAtIso: string | null;
  distinctReportersCount?: number;
  authorStrikesCount?: number;
  postSnapshot?: {
    authorId: string;
    authorName: string;
    authorHandle: string;
    caption: string;
    rawUncensoredCaption?: string | null;
    detectedViolations?: ModerationDetectedViolation[];
    censorStatus?: 'CENSORED_PENDING_ADMIN' | 'APPROVED_BY_ADMIN' | 'LOCKED_CENSORED' | null;
    archetype: string;
    createdAtIso?: string;
    likesCount?: number;
    dislikesCount?: number;
    commentsCount?: number;
    reDropsCount?: number;
    recentComments?: Array<{
      id: string;
      authorName: string;
      body: string;
      createdAtIso: string;
    }>;
    videoIdbKey?: string;
    videoDurationSec?: number;
    targetTitle: string;
    targetArtist: string;
    hiddenByModeration: boolean;
    allReportsSummary?: Array<{
      id: string;
      reporterName: string;
      reasonId: string;
      status: string;
      createdAtIso: string;
    }>;
  } | null;
}

export interface InspectableCommentReport {
  id: string;
  postId: string;
  commentId: string;
  commentAuthorId: string;
  commentAuthorName: string;
  commentBody: string;
  voiceNoteUrl?: string | null;
  voiceDurationSec?: number | null;
  rawUncensoredBody?: string | null;
  detectedViolations?: ModerationDetectedViolation[];
  postTitle: string;
  reporterUserId: string;
  reporterName: string;
  reasonId: string;
  reporterExplanation?: string | null;
  status: 'OPEN' | 'DISMISSED' | 'COMMENT_REMOVED' | 'APPROVED_RESTORED' | 'KEEP_CENSORED';
  adminNote: string | null;
  createdAtIso: string;
}

export type InspectedModerationTarget =
  | { kind: 'FEED'; report: InspectableFeedReport }
  | { kind: 'COMMENT'; report: InspectableCommentReport }
  | null;

export interface ModerationInspectionModalProps {
  target: InspectedModerationTarget;
  busy: boolean;
  reasonLabels: Record<string, string>;
  onClose: () => void;
  onResolveFeed: (
    reportId: string,
    decision: 'DISMISSED' | 'POST_REMOVED' | 'APPROVED_RESTORED' | 'KEEP_CENSORED',
    suspendAuthor?: boolean
  ) => void;
  onResolveComment: (
    reportId: string,
    decision: 'DISMISSED' | 'COMMENT_REMOVED' | 'APPROVED_RESTORED' | 'KEEP_CENSORED'
  ) => void;
}

function formatFullDateFr(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const ModerationInspectionModal: React.FC<ModerationInspectionModalProps> = ({
  target,
  busy,
  reasonLabels,
  onClose,
  onResolveFeed,
  onResolveComment,
}) => {
  if (!target) return null;

  const isFeed = target.kind === 'FEED';
  const report = target.report;
  const reasonLabel = reasonLabels[report.reasonId] || report.reasonId;

  const hasCensoredContent = isFeed
    ? Boolean(
        target.report.postSnapshot?.rawUncensoredCaption ||
          (target.report.postSnapshot?.detectedViolations?.length ?? 0) > 0 ||
          report.reasonId === 'LINK_DETECTED' ||
          report.reasonId === 'SCRIPT_DETECTED'
      )
    : Boolean(
        target.report.rawUncensoredBody ||
          (target.report.detectedViolations?.length ?? 0) > 0 ||
          report.reasonId === 'LINK_DETECTED' ||
          report.reasonId === 'SCRIPT_DETECTED'
      );

  const detectedViolations = isFeed
    ? target.report.postSnapshot?.detectedViolations ?? []
    : target.report.detectedViolations ?? [];

  const rawInspectableText = isFeed
    ? target.report.postSnapshot?.rawUncensoredCaption || target.report.postSnapshot?.caption || ''
    : target.report.rawUncensoredBody || target.report.commentBody;

  return (
    <AccessibleModal
      isOpen={Boolean(target)}
      onClose={onClose}
      title="Inspection complète avant décision de modération"
      description="Examen intégral de la publication, du motif, des liens/scripts neutralisés et de l'historique"
      overlayClassName="fixed inset-0 flex items-center justify-center p-2.5 sm:p-5 bg-black/85 backdrop-blur-md overflow-y-auto"
      zIndex={220}
      contentClassName="w-full max-w-2xl max-h-[90dvh] rounded-2xl bg-white border border-[#DBD2FA] shadow-2xl flex flex-col overflow-hidden text-[#120A2E] focus:outline-none my-auto"
    >
      {/* En-tête fixe toujours au premier plan */}
      <div className="relative z-20 px-5 py-4 border-b border-[#E6DFFF] bg-[#F2EEFF] flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-[#E6DCFF] border border-[#681BFF]/45 text-[#BE1847]">
              {reasonLabel}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F2EEFF] text-[#4C22B8] font-mono">
              {isFeed ? 'Publication Fil' : 'Commentaire Fil'} · #{report.id.slice(-8)}
            </span>
            {report.status !== 'OPEN' && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#E9FBF7] text-[#0F766E]">
                Statut : {report.status}
              </span>
            )}
          </div>
          <h3 className="text-sm sm:text-base font-extrabold text-[#4C22B8] truncate">
            Dossier complet avant décision
          </h3>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer l'inspection détaillée"
          className="w-10 h-10 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] text-[#4C22B8] hover:text-[#120A2E] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Corps scrollable ultra-détaillé */}
      <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 text-xs">
        {/* 1. Métadonnées Signalement & Auteur */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#5E6582]">
              <User className="w-3.5 h-3.5 text-[#B45309]" />
              <span>Auteur du contenu</span>
            </div>
            {isFeed ? (
              <>
                <p className="text-sm font-extrabold text-[#3F445C]">
                  {target.report.postSnapshot?.authorName || 'Auteur inconnu'}{' '}
                  <span className="text-xs font-normal text-[#5E6582]">
                    {target.report.postSnapshot?.authorHandle || ''}
                  </span>
                </p>
                <p className="text-[11px] font-mono text-[#64748B]">
                  ID : {target.report.postSnapshot?.authorId || '—'} · Récidives (strikes) :{' '}
                  <strong className="text-[#B45309]">{target.report.authorStrikesCount ?? 0}</strong>
                </p>
                <p className="text-[11px] text-[#3F445C]">
                  Publié le : {formatFullDateFr(target.report.postSnapshot?.createdAtIso)}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-extrabold text-[#3F445C]">
                  {target.report.commentAuthorName}
                </p>
                <p className="text-[11px] font-mono text-[#64748B]">
                  ID auteur : {target.report.commentAuthorId}
                </p>
                <p className="text-[11px] text-[#3F445C]">
                  Post lié : « {target.report.postTitle} »
                </p>
              </>
            )}
          </div>

          <div className="rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#5E6582]">
              <Flag className="w-3.5 h-3.5 text-[#E0285A]" />
              <span>Origine &amp; Motif du signalement</span>
            </div>
            <p className="text-sm font-extrabold text-[#BE1847]">
              {reasonLabel}
              {isFeed && target.report.reportScope === 'SERIES' && (
                <span className="ml-2 px-1.5 py-0.5 rounded bg-[#E5B857]/20 text-[#B45309] text-[10px] font-black uppercase align-middle">
                  Série entière
                </span>
              )}
            </p>
            <p className="text-[11px] text-[#3F445C]">
              Signalé par : <strong className="text-[#120A2E]">{report.reporterName}</strong>
            </p>
            <p className="text-[11px] text-[#3F445C]">
              Horodatage : {formatFullDateFr(report.createdAtIso)}
            </p>
            {report.reporterExplanation && (
              <div
                data-testid="moderation-reporter-explanation"
                className="mt-1.5 rounded-lg bg-[#F2EEFF] border border-[#F59E0B]/40 px-2.5 py-2 text-[11.5px] text-amber-100 leading-relaxed"
              >
                <span className="block text-[9.5px] font-extrabold uppercase tracking-wider text-[#B45309] mb-0.5">
                  Explication du signaleur :
                </span>
                « {report.reporterExplanation} »
              </div>
            )}
            {isFeed && (
              <p className="text-[11px] text-[#3F445C]">
                Signaleurs distincts ouverts :{' '}
                <strong className="text-[#120A2E]">{target.report.distinctReportersCount ?? 1}</strong>
                {target.report.postSnapshot?.hiddenByModeration && (
                  <span className="ml-2 px-1.5 py-0.5 rounded bg-[#FEF6E4] text-[#B45309] font-bold text-[10px]">
                    Masqué préventivement
                  </span>
                )}
              </p>
            )}
          </div>
        </div>

        {/* 2. Version PUBLIQUE actuellement visible par les utilisateurs */}
        <div className="rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#5E6582] inline-flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-[#0284C7]" />
              <span>Rendu public actuel (ce que voient les auditeurs)</span>
            </span>
            {isFeed && target.report.postSnapshot && (
              <span className="text-[10.5px] text-[#5E6582] inline-flex items-center gap-1">
                <Music className="w-3 h-3 text-[#B45309]" />
                {target.report.postSnapshot.targetTitle} — {target.report.postSnapshot.targetArtist}
              </span>
            )}
          </div>
          <div className="p-3 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] text-sm text-[#120A2E] leading-relaxed whitespace-pre-wrap break-words space-y-2.5">
            {!isFeed && target.report.voiceNoteUrl && (
              <VoiceNotePlayer
                src={target.report.voiceNoteUrl}
                durationSec={target.report.voiceDurationSec ?? undefined}
                label="Note vocale signalée"
              />
            )}
            <CensoredSafeText
              text={
                isFeed
                  ? target.report.postSnapshot?.caption || '(Aucun texte)'
                  : target.report.commentBody || '(Note vocale sans texte)'
              }
            />
          </div>

          {isFeed && target.report.postSnapshot && (
            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[#5E6582] font-mono">
              <span>J&apos;aime : {target.report.postSnapshot.likesCount ?? 0}</span>
              <span>Je n&apos;aime pas : {target.report.postSnapshot.dislikesCount ?? 0}</span>
              <span>ReDrops : {target.report.postSnapshot.reDropsCount ?? 0}</span>
              <span>Commentaires : {target.report.postSnapshot.commentsCount ?? 0}</span>
            </div>
          )}
        </div>

        {/* 3. Zone Sécurité Admin — Inspection texte brut des liens/scripts interceptés (NON EXÉCUTABLE) */}
        {hasCensoredContent && (
          <div
            data-testid="admin-raw-security-inspection"
            className="rounded-xl bg-rose-950/25 border border-[#FF4775]/40 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#BE1847] inline-flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-[#E0285A]" />
                <span>Contenu brut intercepté (Texte inerte — Non cliquable · Non exécutable)</span>
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#FFF0F4] text-[#BE1847] text-[10px] font-bold">
                Examen Admin uniquement
              </span>
            </div>

            <pre className="p-3 rounded-xl bg-[#F2EEFF] border border-[#FF4775]/40 text-xs font-mono text-amber-100 whitespace-pre-wrap break-all select-text">
              {formatPlainTextForAdminInspection(rawInspectableText)}
            </pre>

            {detectedViolations.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10.5px] font-bold uppercase text-[#3F445C]">
                  Éléments détectés et chiffrés ({detectedViolations.length}) :
                </p>
                <div className="space-y-1">
                  {detectedViolations.map((v, i) => (
                    <div
                      key={`${v.cipher}-${i}`}
                      className="p-2 rounded-lg bg-[#F2EEFF] border border-[#E6DFFF] flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-black shrink-0 ${
                            v.kind === 'SCRIPT'
                              ? 'bg-rose-500/25 text-[#BE1847]'
                              : 'bg-amber-500/25 text-[#B45309]'
                          }`}
                        >
                          {v.kind === 'SCRIPT' ? 'SCRIPT' : 'LIEN'}
                        </span>
                        <span className="text-[#120A2E] break-all">{v.original}</span>
                      </div>
                      <span className="text-[10px] text-[#5E6582] shrink-0">
                        Chiffrement public : <span className="text-[#B45309]">{v.cipher}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="text-[11px] text-[#BE1847]/90 leading-relaxed flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-[#B45309] shrink-0 mt-0.5" />
              <span>
                Vous pouvez décider d&apos;<strong>Afficher tel quel</strong> si l&apos;adresse est légitime et utile,
                de <strong>Laisser masqué</strong> pour garder la censure chiffrée tout en conservant le message,
                ou de <strong>Supprimer</strong> définitivement le contenu.
              </span>
            </p>
          </div>
        )}

        {/* 4. Lecteur Vidéo 1:1 1080×1080 complet si présent */}
        {isFeed && target.report.postSnapshot?.videoIdbKey && (
          <div className="rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] p-4 space-y-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#5E6582]">
              Aperçu intégral de la vidéo réact 1080×1080
            </span>
            <div className="max-w-[320px] mx-auto">
              <FeedVideoPlayer
                videoIdbKey={target.report.postSnapshot.videoIdbKey}
                durationSec={target.report.postSnapshot.videoDurationSec || 30}
                title={target.report.postSnapshot.targetTitle}
                onBeforePlay={() => {}}
              />
            </div>
          </div>
        )}

        {/* 5. Historique des signalements sur cette publication */}
        {isFeed && (target.report.postSnapshot?.allReportsSummary?.length ?? 0) > 1 && (
          <div className="rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] p-3.5 space-y-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#5E6582]">
              Tous les signalements sur cette publication (
              {target.report.postSnapshot?.allReportsSummary?.length})
            </span>
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {target.report.postSnapshot?.allReportsSummary?.map((item) => (
                <div
                  key={item.id}
                  className="px-2.5 py-1.5 rounded-lg bg-[#F2EEFF] flex items-center justify-between gap-2 text-[11px]"
                >
                  <span className="text-[#120A2E] truncate">
                    <strong>{item.reporterName}</strong> ·{' '}
                    <span className="text-[#BE1847]">
                      {reasonLabels[item.reasonId] || item.reasonId}
                    </span>
                  </span>
                  <span className="text-[10px] text-[#64748B] font-mono shrink-0">
                    {formatFullDateFr(item.createdAtIso)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 6. Commentaires récents de la publication */}
        {isFeed && (target.report.postSnapshot?.recentComments?.length ?? 0) > 0 && (
          <div className="rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] p-3.5 space-y-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#5E6582] inline-flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Derniers commentaires associés</span>
            </span>
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {target.report.postSnapshot?.recentComments?.map((c) => (
                <div key={c.id} className="px-2.5 py-1.5 rounded-lg bg-[#F2EEFF] text-[11px]">
                  <strong className="text-[#120A2E]">{c.authorName}</strong> :{' '}
                  <CensoredSafeText text={c.body} className="text-[#4C22B8]" />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Barre de décisions claire & non ambiguë en pied de modale */}
      <div className="relative z-20 px-5 py-3.5 border-t border-[#E6DFFF] bg-[#F2EEFF] flex flex-wrap items-center justify-between gap-2 shrink-0">
        {report.status === 'OPEN' ? (
          isFeed ? (
            <div className="flex flex-wrap items-center gap-2 w-full justify-end">
              {hasCensoredContent ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onResolveFeed(report.id, 'APPROVED_RESTORED', false)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#080A0F] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Afficher tel quel</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onResolveFeed(report.id, 'KEEP_CENSORED', false)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#FEF6E4] hover:bg-amber-500/30 border border-amber-400/45 text-[#B45309] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Laisser masqué</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onResolveFeed(report.id, 'DISMISSED', false)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] text-[#120A2E] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Classer sans suite</span>
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => onResolveFeed(report.id, 'POST_REMOVED', false)}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#681BFF] hover:bg-[#5510E0] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Supprimer publication</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onResolveFeed(report.id, 'POST_REMOVED', true)}
                className="min-h-[40px] px-3.5 rounded-xl bg-rose-950 hover:bg-rose-900 border border-rose-500/45 text-[#BE1847] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Supprimer + Suspendre</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 w-full justify-end">
              {hasCensoredContent ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onResolveComment(report.id, 'APPROVED_RESTORED')}
                    className="min-h-[40px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#080A0F] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Afficher tel quel</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onResolveComment(report.id, 'KEEP_CENSORED')}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#FEF6E4] hover:bg-amber-500/30 border border-amber-400/45 text-[#B45309] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Laisser masqué</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onResolveComment(report.id, 'DISMISSED')}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] text-[#120A2E] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Classer sans suite
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => onResolveComment(report.id, 'COMMENT_REMOVED')}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#681BFF] hover:bg-[#5510E0] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Supprimer commentaire</span>
              </button>
            </div>
          )
        ) : (
          <div className="w-full flex items-center justify-between gap-2 text-xs text-[#5E6582]">
            <span>Décision déjà appliquée : <strong className="text-[#120A2E]">{report.status}</strong></span>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-4 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] text-[#120A2E] font-bold cursor-pointer"
            >
              Fermer
            </button>
          </div>
        )}
      </div>
    </AccessibleModal>
  );
};
