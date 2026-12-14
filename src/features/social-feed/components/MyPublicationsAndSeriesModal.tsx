import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Flag,
  Heart,
  Layers,
  MessageCircle,
  Mic,
  Play,
  PlusCircle,
  Repeat2,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { AccessibleModal } from '../../../shared/ui/AccessibleModal';
import {
  fetchMySubmittedReportsRemote,
  type UserSubmittedReportSummary,
} from '../../../services/remoteServerSync';
import type { ReactSeriesBundle } from '../services/react-series.service';
import type {
  SocialFeedPost,
  SocialTargetSubject,
  StudioAudioCaptureMode,
  StudioSeriesLaunchContext,
} from '../types/social-feed.types';
import { formatRelativeTimeFr } from '../services/feed-format.service';

export interface MyPublicationsAndSeriesModalProps {
  isOpen: boolean;
  currentUserId: string;
  posts: SocialFeedPost[];
  seriesCatalog: ReactSeriesBundle[];
  onClose: () => void;
  onEditPost: (
    postId: string,
    patch: { caption?: string; episodeTitle?: string | null }
  ) => Promise<boolean>;
  onDeletePost: (postId: string) => void;
  onUpdateSeriesMeta: (
    seriesId: string,
    patch: { seriesTitle?: string; plannedTotalEpisodes?: number | null }
  ) => Promise<boolean>;
  onDeleteSeries: (seriesId: string) => Promise<boolean>;
  onOpenSeriesViewer: (series: ReactSeriesBundle, episodeIndex?: number) => void;
  onRecordNextEpisode: (
    mode: StudioAudioCaptureMode,
    target: SocialTargetSubject,
    seriesContext: StudioSeriesLaunchContext
  ) => void;
}

type ManagerTab = 'SERIES' | 'POSTS' | 'REPORTS';

const STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  OPEN: { label: 'En cours d’examen', cls: 'bg-amber-500/15 text-amber-300 border-amber-400/35' },
  POST_REMOVED: { label: 'Contenu retiré', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35' },
  COMMENT_REMOVED: { label: 'Commentaire retiré', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35' },
  KEEP_CENSORED: { label: 'Censure maintenue', cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/35' },
  APPROVED_RESTORED: { label: 'Vérifié & maintenu', cls: 'bg-white/10 text-[#CBD5E1] border-white/15' },
  DISMISSED: { label: 'Classé sans suite', cls: 'bg-white/10 text-[#94A3B8] border-white/15' },
};

/**
 * Centre de Gestion Personnel des Publications, Séries Réact & Signalements :
 * - Renommer une série, ajuster le nombre d'épisodes prévus, tourner l'épisode suivant ou supprimer la série
 * - Modifier la légende / le titre d'épisode ou supprimer une publication
 * - Suivre l'état réel en base de données de ses signalements soumis
 */
export const MyPublicationsAndSeriesModal: React.FC<MyPublicationsAndSeriesModalProps> = ({
  isOpen,
  currentUserId,
  posts,
  seriesCatalog,
  onClose,
  onEditPost,
  onDeletePost,
  onUpdateSeriesMeta,
  onDeleteSeries,
  onOpenSeriesViewer,
  onRecordNextEpisode,
}) => {
  const [activeTab, setActiveTab] = useState<ManagerTab>('SERIES');
  const [editingSeriesId, setEditingSeriesId] = useState<string | null>(null);
  const [seriesTitleDraft, setSeriesTitleDraft] = useState('');
  const [seriesPlannedDraft, setSeriesPlannedDraft] = useState<number | null>(null);
  const [confirmDeleteSeriesId, setConfirmDeleteSeriesId] = useState<string | null>(null);

  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [postCaptionDraft, setPostCaptionDraft] = useState('');
  const [postEpTitleDraft, setPostEpTitleDraft] = useState('');
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<string | null>(null);

  const [myReports, setMyReports] = useState<UserSubmittedReportSummary[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);

  const mySeries = useMemo(
    () => seriesCatalog.filter((s) => s.authorId === currentUserId),
    [seriesCatalog, currentUserId]
  );

  const myPosts = useMemo(
    () =>
      posts
        .filter((p) => p.authorId === currentUserId)
        .sort((a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso)),
    [posts, currentUserId]
  );

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(mySeries.length > 0 ? 'SERIES' : 'POSTS');
    setEditingSeriesId(null);
    setEditingPostId(null);
    setConfirmDeleteSeriesId(null);
    setConfirmDeletePostId(null);
    setLoadingReports(true);
    void fetchMySubmittedReportsRemote()
      .then((list) => setMyReports(list))
      .finally(() => setLoadingReports(false));
  }, [isOpen, mySeries.length]);

  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={onClose}
      title="Gestion de mes publications, séries et signalements"
      description="Modifiez vos séries Réact, éditez ou supprimez vos publications et suivez vos signalements"
      overlayClassName="fixed inset-0 flex items-center justify-center p-2.5 sm:p-5 bg-black/82 backdrop-blur-md overflow-y-auto"
      zIndex={205}
      contentClassName="w-full max-w-2xl max-h-[88dvh] rounded-[24px] bg-[#0B0D14] border border-white/[0.12] shadow-2xl flex flex-col overflow-hidden text-white focus:outline-none my-auto"
    >
      {/* En-tête */}
      <div className="px-5 py-4 border-b border-white/[0.08] bg-[#0E111B] flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
            Gestion des Publications &amp; Séries
          </h3>
          <p className="text-[11.5px] text-[#94A3B8] truncate">
            {mySeries.length} série{mySeries.length > 1 ? 's' : ''} · {myPosts.length} publication
            {myPosts.length > 1 ? 's' : ''} · {myReports.length} signalement
            {myReports.length > 1 ? 's' : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le gestionnaire"
          className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-[#CBD5E1] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Onglets */}
      <div className="px-5 py-2.5 border-b border-white/[0.07] bg-[#090B11] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        {(
          [
            { id: 'SERIES', label: `Mes Séries (${mySeries.length})`, icon: Layers },
            { id: 'POSTS', label: `Mes Publications (${myPosts.length})`, icon: Video },
            { id: 'REPORTS', label: `Mes Signalements (${myReports.length})`, icon: Flag },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              data-testid={`my-manager-tab-${id.toLowerCase()}`}
              onClick={() => setActiveTab(id)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                active
                  ? 'bg-[#E5B857] text-[#090A0E]'
                  : 'bg-white/[0.04] text-[#94A3B8] hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Contenu */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3">
        {activeTab === 'SERIES' && (
          <>
            {mySeries.length === 0 ? (
              <div className="rounded-2xl bg-[#10131C] border border-white/[0.07] p-8 text-center space-y-2">
                <Layers className="w-6 h-6 text-[#E5B857] mx-auto" />
                <p className="text-sm font-bold text-white">Aucune Série Réact créée</p>
                <p className="text-xs text-[#8E95A8] max-w-sm mx-auto">
                  Ouvrez le Studio Réact 1080×1080 et activez « Mode Série (Épisodes 30s) » pour
                  publier plusieurs épisodes qui s’enchaînent automatiquement.
                </p>
              </div>
            ) : (
              mySeries.map((series) => {
                const isEditing = editingSeriesId === series.seriesId;
                const isConfirmDelete = confirmDeleteSeriesId === series.seriesId;
                return (
                  <div
                    key={series.seriesId}
                    data-testid={`manager-series-card-${series.seriesId}`}
                    className="rounded-2xl bg-[#10131C] border border-[#E5B857]/30 p-4 space-y-3"
                  >
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <input
                          type="text"
                          maxLength={80}
                          value={seriesTitleDraft}
                          onChange={(e) => setSeriesTitleDraft(e.target.value)}
                          aria-label="Nouveau titre de la série"
                          className="w-full rounded-xl bg-[#080A10] border border-[#E5B857]/50 px-3 py-2 text-xs font-bold text-white focus:outline-none"
                        />
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[11px] text-[#94A3B8]">Épisodes prévus :</span>
                          <div className="flex items-center gap-1">
                            {([null, 2, 3, 4, 5, 6] as const).map((n) => (
                              <button
                                key={String(n)}
                                type="button"
                                onClick={() => setSeriesPlannedDraft(n)}
                                className={`px-2 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer ${
                                  seriesPlannedDraft === n
                                    ? 'bg-[#E5B857] text-[#090A0E]'
                                    : 'bg-white/[0.08] text-[#CBD5E1]'
                                }`}
                              >
                                {n === null ? 'Libre' : n}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingSeriesId(null)}
                            className="px-3 py-1.5 rounded-lg bg-white/[0.08] text-xs font-semibold text-[#CBD5E1] cursor-pointer"
                          >
                            Annuler
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await onUpdateSeriesMeta(series.seriesId, {
                                seriesTitle: seriesTitleDraft,
                                plannedTotalEpisodes: seriesPlannedDraft,
                              });
                              setEditingSeriesId(null);
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#07090E] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Enregistrer</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="text-sm font-extrabold text-white truncate">
                                {series.seriesTitle}
                              </h4>
                              <span className="px-2 py-0.5 rounded-full bg-[#E5B857]/20 text-[#F5DA8D] text-[10px] font-black">
                                {series.totalPublished}
                                {series.plannedTotal ? ` / ${series.plannedTotal}` : ''} ép.
                              </span>
                            </div>
                            <p className="text-[11px] text-[#94A3B8] mt-0.5">
                              Sur « {series.target.title} » · {series.totalLikes} j’aime ·{' '}
                              {series.totalComments} commentaires
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSeriesId(series.seriesId);
                                setSeriesTitleDraft(series.seriesTitle);
                                setSeriesPlannedDraft(series.plannedTotal);
                              }}
                              aria-label={`Renommer la série ${series.seriesTitle}`}
                              className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#CBD5E1] hover:text-white flex items-center justify-center cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteSeriesId(isConfirmDelete ? null : series.seriesId)
                              }
                              aria-label={`Supprimer la série ${series.seriesTitle}`}
                              className="w-8 h-8 rounded-lg bg-rose-500/12 hover:bg-rose-500/25 text-rose-300 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Liste compacte des épisodes */}
                        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                          {series.episodes.map((ep, idx) => (
                            <button
                              key={ep.id}
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenSeriesViewer(series, idx);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#080A10] hover:bg-white/[0.08] border border-white/10 text-[11px] font-semibold text-[#E2E8F0] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              <Play className="w-3 h-3 text-[#E5B857] fill-current" />
                              <span>
                                Ép. {ep.series?.episodeNumber ?? idx + 1}
                                {ep.series?.episodeTitle ? ` · ${ep.series.episodeTitle}` : ''}
                              </span>
                            </button>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onRecordNextEpisode('DROP_MUSIC_30S', series.target, {
                                seriesId: series.seriesId,
                                seriesTitle: series.seriesTitle,
                                nextEpisodeNumber: series.nextEpisodeNumber,
                                plannedTotalEpisodes: series.plannedTotal,
                              });
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#E5B857] hover:brightness-105 text-[#090A0E] text-[11.5px] font-black inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <PlusCircle className="w-3.5 h-3.5" />
                            <span>Tourner Ép. {series.nextEpisodeNumber}</span>
                          </button>

                          {isConfirmDelete && (
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] text-rose-300 font-semibold">
                                Supprimer les {series.totalPublished} épisodes ?
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteSeries(series.seriesId);
                                  setConfirmDeleteSeriesId(null);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#DE1B34] text-white text-[11px] font-bold cursor-pointer"
                              >
                                Confirmer
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })
            )}
          </>
        )}

        {activeTab === 'POSTS' && (
          <>
            {myPosts.length === 0 ? (
              <div className="rounded-2xl bg-[#10131C] border border-white/[0.07] p-8 text-center text-xs text-[#8E95A8]">
                Vous n’avez pas encore publié sur le Fil DROP.
              </div>
            ) : (
              myPosts.map((post) => {
                const isEditing = editingPostId === post.id;
                const isConfirmDelete = confirmDeletePostId === post.id;
                const voiceNotesCount = post.comments.filter((c) => Boolean(c.voiceNoteUrl)).length;
                return (
                  <div
                    key={post.id}
                    className="rounded-2xl bg-[#10131C] border border-white/[0.08] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-extrabold text-white truncate">
                            {post.target.title}
                          </span>
                          {post.series && (
                            <span className="px-1.5 py-0.5 rounded bg-[#E5B857]/18 text-[#F5DA8D] text-[10px] font-bold">
                              {post.series.seriesTitle} · Ép. {post.series.episodeNumber}
                            </span>
                          )}
                          <span className="text-[10.5px] text-[#6B7285]">
                            · {formatRelativeTimeFr(post.createdAtIso)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPostId(post.id);
                            setPostCaptionDraft(post.caption);
                            setPostEpTitleDraft(post.series?.episodeTitle || '');
                          }}
                          aria-label="Modifier cette publication"
                          className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#CBD5E1] hover:text-white flex items-center justify-center cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDeletePostId(isConfirmDelete ? null : post.id)
                          }
                          aria-label="Supprimer cette publication"
                          className="w-8 h-8 rounded-lg bg-rose-500/12 hover:bg-rose-500/25 text-rose-300 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2">
                        {post.series && (
                          <input
                            type="text"
                            maxLength={72}
                            value={postEpTitleDraft}
                            onChange={(e) => setPostEpTitleDraft(e.target.value)}
                            placeholder="Titre de l’épisode (optionnel)"
                            className="w-full rounded-lg bg-[#080A10] border border-white/15 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#E5B857]"
                          />
                        )}
                        <textarea
                          rows={2}
                          maxLength={400}
                          value={postCaptionDraft}
                          onChange={(e) => setPostCaptionDraft(e.target.value)}
                          className="w-full rounded-lg bg-[#080A10] border border-[#E5B857]/45 px-2.5 py-1.5 text-xs text-white focus:outline-none resize-none"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingPostId(null)}
                            className="px-2.5 py-1 rounded-lg bg-white/[0.08] text-[11px] font-semibold text-[#CBD5E1] cursor-pointer"
                          >
                            Annuler
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await onEditPost(post.id, {
                                caption: postCaptionDraft,
                                ...(post.series
                                  ? { episodeTitle: postEpTitleDraft.trim() || null }
                                  : {}),
                              });
                              setEditingPostId(null);
                            }}
                            className="px-3 py-1 rounded-lg bg-emerald-500 text-[#07090E] text-[11px] font-extrabold cursor-pointer"
                          >
                            Enregistrer
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-[#D4D8E3] line-clamp-2">{post.caption}</p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/[0.06] text-[11px] text-[#94A3B8]">
                      <div className="flex items-center gap-3 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Heart className="w-3 h-3 text-rose-400" />
                          {post.likedByUserIds.length}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageCircle className="w-3 h-3" />
                          {post.comments.length}
                        </span>
                        {voiceNotesCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-[#E5B857]">
                            <Mic className="w-3 h-3" />
                            {voiceNotesCount} voc.
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Repeat2 className="w-3 h-3" />
                          {post.reDroppedByUserIds.length}
                        </span>
                      </div>

                      {isConfirmDelete && (
                        <button
                          type="button"
                          onClick={() => {
                            onDeletePost(post.id);
                            setConfirmDeletePostId(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#DE1B34] text-white text-[11px] font-bold cursor-pointer"
                        >
                          Confirmer la suppression
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}

        {activeTab === 'REPORTS' && (
          <>
            {loadingReports ? (
              <p className="text-xs text-[#8E95A8] text-center py-8">
                Chargement de vos signalements depuis la base de données…
              </p>
            ) : myReports.length === 0 ? (
              <div className="rounded-2xl bg-[#10131C] border border-white/[0.07] p-8 text-center space-y-1.5">
                <Flag className="w-5 h-5 text-[#94A3B8] mx-auto" />
                <p className="text-sm font-bold text-white">Aucun signalement soumis</p>
                <p className="text-xs text-[#8E95A8]">
                  Tous vos signalements de publications, séries, commentaires ou notes vocales
                  apparaîtront ici avec leur statut en temps réel.
                </p>
              </div>
            ) : (
              myReports.map((rep) => {
                const st = STATUS_LABELS[rep.status] || STATUS_LABELS.OPEN;
                return (
                  <div
                    key={rep.id}
                    className="rounded-2xl bg-[#10131C] border border-white/[0.08] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-extrabold text-white truncate">
                        {rep.label}{' '}
                        <span className="text-[10.5px] font-mono text-[#6B7285]">
                          #{rep.id.slice(-6).toUpperCase()}
                        </span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.cls}`}
                      >
                        {st.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#94A3B8]">
                      Motif : <strong className="text-[#E2E8F0]">{rep.reasonId}</strong> ·{' '}
                      {formatRelativeTimeFr(rep.createdAtIso)}
                    </p>
                    {rep.reporterExplanation && (
                      <p className="text-[11.5px] text-[#CBD5E1] bg-[#080A10] border border-white/[0.07] rounded-lg px-2.5 py-2">
                        « {rep.reporterExplanation} »
                      </p>
                    )}
                    {rep.adminNote && (
                      <p className="text-[11px] text-emerald-300">
                        Réponse modération : {rep.adminNote}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </>
        )}
      </div>
    </AccessibleModal>
  );
};
