import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Layers,
  Maximize2,
  PlusCircle,
  Users,
  Video,
} from 'lucide-react';
import type { SocialFeedPost } from '../types/social-feed.types';
import { FeedAvatar } from './FeedAvatar';
import { FeedVideoPlayer } from './FeedVideoPlayer';
import { CensoredSafeText } from '../../../shared/ui/CensoredSafeText';

export interface FeedCollaborativeVideoPlayerProps {
  /** Liste ordonnée des clips du fil (Ép. 1 / original + suites de l'auteur + réponses vidéo communautaires). */
  clips: SocialFeedPost[];
  /** Identifiant du clip à afficher initialement (ex: fraîchement publié). */
  initialClipId?: string;
  rootAuthorId: string;
  currentUserId: string;
  canAddAuthorEpisode: boolean;
  nextAuthorEpisodeNumber: number;
  onBeforePlay: () => void;
  onReportClip?: (clip: SocialFeedPost) => void;
  onOpenAuthorProfile: (userId: string) => void;
  /** Permet à l'auteur de passer un React simple en série ou d'ajouter l'épisode suivant. */
  onAddAuthorFollowUp?: () => void;
  /** Permet à n'importe quel utilisateur de répondre en vidéo directement dans ce même lecteur. */
  onReplyWithVideo?: () => void;
  onOpenFullSeriesViewer?: (clipIndex: number) => void;
}

/**
 * Lecteur Vidéo Collaboratif & Séries Unifié DROP (format carré 1:1) :
 * - Affiche l'épisode original, les suites de l'auteur ET les réponses vidéo des autres utilisateurs
 *   dans le MÊME lecteur avec barre de chapitres segmentée, attribution de l'intervenant et enchaînement fluide.
 * - Permet en 1 clic de transformer un React simple en série ou de contribuer par une réponse vidéo.
 */
export const FeedCollaborativeVideoPlayer: React.FC<FeedCollaborativeVideoPlayerProps> = ({
  clips,
  initialClipId,
  rootAuthorId,
  currentUserId,
  canAddAuthorEpisode,
  nextAuthorEpisodeNumber,
  onBeforePlay,
  onReportClip,
  onOpenAuthorProfile,
  onAddAuthorFollowUp,
  onReplyWithVideo,
  onOpenFullSeriesViewer,
}) => {
  const videoClips = clips.filter((c) => Boolean(c.videoIdbKey));
  const [activeIdx, setActiveIdx] = useState<number>(() => {
    if (!initialClipId) return 0;
    const found = videoClips.findIndex((c) => c.id === initialClipId);
    return found >= 0 ? found : 0;
  });

  useEffect(() => {
    if (!initialClipId) return;
    const found = videoClips.findIndex((c) => c.id === initialClipId);
    if (found >= 0) setActiveIdx(found);
  }, [initialClipId, videoClips.length]);

  if (videoClips.length === 0) return null;

  const safeIdx = Math.max(0, Math.min(videoClips.length - 1, activeIdx));
  const activeClip = videoClips[safeIdx];
  const isMultiClip = videoClips.length > 1;
  const isCommunityReply =
    activeClip.series?.contributionType === 'COMMUNITY_REPLY' ||
    activeClip.authorId !== rootAuthorId;
  const isAuthor = currentUserId === rootAuthorId;
  const communityCount = videoClips.filter(
    (c) => c.series?.contributionType === 'COMMUNITY_REPLY' || c.authorId !== rootAuthorId
  ).length;

  const handleNext = () => {
    setActiveIdx((prev) => (prev + 1) % videoClips.length);
  };

  const handlePrev = () => {
    setActiveIdx((prev) => (prev - 1 + videoClips.length) % videoClips.length);
  };

  return (
    <div
      data-testid="feed-collaborative-video-player"
      className="space-y-2.5 w-full max-w-[460px] mx-auto"
    >
      {/* En-tête multi-clips : barre de progression par chapitre + intervenant actif */}
      {isMultiClip && (
        <div className="rounded-2xl bg-[#F7F4FF] border border-[#DBD2FA] p-2.5 space-y-2">
          {/* Barre de chapitres segmentée cliquable */}
          <div className="flex items-center gap-1" aria-label="Chapitres et contributions vidéo">
            {videoClips.map((clip, idx) => {
              const clipIsReply =
                clip.series?.contributionType === 'COMMUNITY_REPLY' ||
                clip.authorId !== rootAuthorId;
              const isCurrent = idx === safeIdx;
              return (
                <button
                  key={clip.id}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  aria-label={
                    clipIsReply
                      ? `Réponse vidéo de ${clip.authorName}`
                      : `Épisode ${clip.series?.episodeNumber ?? idx + 1}`
                  }
                  className={`h-1.5 flex-1 rounded-full transition-all cursor-pointer ${
                    isCurrent
                      ? clipIsReply
                        ? 'bg-[#FF2D6B]'
                        : 'bg-[#681BFF]'
                      : idx < safeIdx
                        ? 'bg-[#8B3DFF]/55'
                        : 'bg-[#DBD2FA]'
                  }`}
                />
              );
            })}
          </div>

          {/* Intervenant actif dans le lecteur + boutons Précédent / Suivant / Cinéma */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onOpenAuthorProfile(activeClip.authorId)}
              className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
            >
              <FeedAvatar initials={activeClip.authorAvatar} size="sm" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-extrabold text-[#120A2E] group-hover:text-[#681BFF] truncate">
                    {activeClip.authorName}
                  </span>
                  <span
                    data-testid="collab-player-active-role-badge"
                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-black shrink-0 ${
                      isCommunityReply
                        ? 'bg-[#FF2D6B] text-white'
                        : 'bg-[#681BFF] text-white'
                    }`}
                  >
                    {isCommunityReply
                      ? 'Réponse vidéo'
                      : `Ép. ${activeClip.series?.episodeNumber ?? safeIdx + 1}`}
                  </span>
                </div>
                {activeClip.caption && safeIdx > 0 && (
                  <p className="text-[11px] text-[#3A3556] truncate max-w-[230px]">
                    <CensoredSafeText
                      text={activeClip.caption}
                      approvedByAdmin={Boolean(activeClip.censorApprovedByAdmin)}
                    />
                  </p>
                )}
              </div>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-testid="collab-player-prev-btn"
                onClick={handlePrev}
                aria-label="Vidéo précédente du fil"
                className="w-7 h-7 rounded-full bg-white hover:bg-[#EAE2FF] border border-[#DBD2FA] text-[#120A2E] flex items-center justify-center cursor-pointer transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-[10.5px] font-mono font-bold text-[#4C22B8] tabular-nums px-0.5">
                {safeIdx + 1}/{videoClips.length}
              </span>
              <button
                type="button"
                data-testid="collab-player-next-btn"
                onClick={handleNext}
                aria-label="Vidéo suivante du fil"
                className="w-7 h-7 rounded-full bg-white hover:bg-[#EAE2FF] border border-[#DBD2FA] text-[#120A2E] flex items-center justify-center cursor-pointer transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              {onOpenFullSeriesViewer && (
                <button
                  type="button"
                  onClick={() => onOpenFullSeriesViewer(safeIdx)}
                  aria-label="Ouvrir le lecteur série plein format"
                  title="Lecteur complet"
                  className="w-7 h-7 rounded-full bg-white hover:bg-[#EAE2FF] border border-[#DBD2FA] text-[#681BFF] flex items-center justify-center cursor-pointer transition"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lecteur carré 1:1 unifié (bascule instantanément entre épisodes et réponses vidéo) */}
      <FeedVideoPlayer
        key={activeClip.id}
        videoIdbKey={activeClip.videoIdbKey!}
        durationSec={activeClip.videoDurationSec || 30}
        captureMode={activeClip.captureMode}
        title={activeClip.target.title}
        onBeforePlay={onBeforePlay}
        onReportVideo={onReportClip ? () => onReportClip(activeClip) : undefined}
        autoAdvanceNext={isMultiClip}
        onEnded={() => {
          if (safeIdx + 1 < videoClips.length) {
            setActiveIdx(safeIdx + 1);
          }
        }}
      />

      {/* Rail interactif de contributions + Boutons 1 clic : Passer en série & Répondre en vidéo */}
      <div className="rounded-2xl bg-[#F7F4FF] border border-[#E6DFFF] p-2 space-y-2">
        {isMultiClip && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {videoClips.map((clip, idx) => {
              const clipIsReply =
                clip.series?.contributionType === 'COMMUNITY_REPLY' ||
                clip.authorId !== rootAuthorId;
              const isSelected = idx === safeIdx;
              return (
                <button
                  key={clip.id}
                  type="button"
                  data-testid={`collab-clip-chip-${idx}`}
                  onClick={() => setActiveIdx(idx)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
                    isSelected
                      ? clipIsReply
                        ? 'bg-[#FF2D6B] border-[#FF2D6B] text-white shadow-sm'
                        : 'bg-[#681BFF] border-[#681BFF] text-white shadow-sm'
                      : 'bg-white hover:bg-[#EAE2FF] border-[#DBD2FA] text-[#4C22B8]'
                  }`}
                >
                  {clipIsReply ? (
                    <>
                      <Video className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>{clip.authorName}</span>
                    </>
                  ) : (
                    <>
                      <Layers className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Ép. {clip.series?.episodeNumber ?? idx + 1}</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[11px] font-semibold text-[#6B6589] inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#681BFF] shrink-0" aria-hidden="true" />
            <span>
              {isMultiClip
                ? `${videoClips.length} vidéos dans ce lecteur${
                    communityCount > 0
                      ? ` · ${communityCount} réponse${communityCount > 1 ? 's' : ''} vidéo`
                      : ''
                  }`
                : 'Enrichis ce lecteur avec une suite ou une réponse vidéo'}
            </span>
          </span>

          <div className="flex items-center gap-1.5 flex-wrap">
            {isAuthor && canAddAuthorEpisode && onAddAuthorFollowUp && (
              <button
                type="button"
                data-testid="feed-upgrade-to-series-btn"
                onClick={onAddAuthorFollowUp}
                className="px-3 py-1.5 rounded-full bg-[#681BFF] hover:bg-[#5510E0] text-white text-[11px] font-extrabold inline-flex items-center gap-1 shadow-xs transition cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {isMultiClip
                    ? `+ Suite (Ép. ${nextAuthorEpisodeNumber})`
                    : '+ Passer en série (Ép. 2)'}
                </span>
              </button>
            )}

            {onReplyWithVideo && (
              <button
                type="button"
                data-testid="feed-reply-video-in-player-btn"
                onClick={onReplyWithVideo}
                className="px-3 py-1.5 rounded-full bg-white hover:bg-[#EAE2FF] border border-[#681BFF]/45 text-[#4C22B8] text-[11px] font-extrabold inline-flex items-center gap-1 transition cursor-pointer"
              >
                <Video className="w-3.5 h-3.5 text-[#FF2D6B] shrink-0" aria-hidden="true" />
                <span>Répondre en vidéo</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
