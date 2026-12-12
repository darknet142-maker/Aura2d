import React from 'react';
import { Mic, Music2, Plus, Video } from 'lucide-react';
import { CoverArtwork } from '../../../components/CoverArtwork';
import type { GroupedUserStatusRing } from '../hooks/useStatusStoriesState';
import type { StudioAudioCaptureMode } from '../types/social-feed.types';
import { formatRemaining4hLabel } from './ProfileQuotaCleanupModal';
import { FeedAvatar } from './FeedAvatar';

export interface WhatsAppStyleStatusRailProps {
  currentUserId: string;
  currentUserName: string;
  currentUserAvatar: string;
  groupedRings: GroupedUserStatusRing[];
  onOpenViewerForUser: (userId: string) => void;
  onOpenStudioCapture: (mode: StudioAudioCaptureMode) => void;
}

export const WhatsAppStyleStatusRail: React.FC<WhatsAppStyleStatusRailProps> = ({
  currentUserId,
  currentUserAvatar,
  groupedRings,
  onOpenViewerForUser,
  onOpenStudioCapture,
}) => {
  const ownRing = groupedRings.find((g) => g.userId === currentUserId);
  const communityRings = groupedRings.filter((g) => g.userId !== currentUserId);
  const totalUnseen = communityRings.reduce(
    (sum, ring) => sum + (ring.statuses.some((s) => !s.seenByUserIds.includes(currentUserId)) ? 1 : 0),
    0
  );

  return (
    <section aria-label="Statuts vidéo éphémères de la communauté" className="space-y-2">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-xs font-semibold text-[#C9CED9] truncate">Statuts · 4 h</h2>
          {totalUnseen > 0 && (
            <span className="text-[11px] font-medium text-[#DE1B34] tabular-nums">
              {totalUnseen} nouveau{totalUnseen > 1 ? 'x' : ''}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenStudioCapture('VOICE_OPINION_NO_MUSIC')}
            className="min-h-[32px] px-2.5 rounded-lg text-xs font-medium text-[#8F96A8] hover:text-[#F4F5F7] hover:bg-white/[0.05] inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#DE1B34]"
          >
            <Mic className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Avis micro</span>
          </button>
        </div>
      </div>

      <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 no-scrollbar">
        {/* Carte création / Mon statut */}
        {ownRing ? (
          <div className="relative w-[92px] h-[128px] shrink-0 rounded-2xl overflow-hidden bg-[#131722] border border-white/[0.1]">
            <button
              type="button"
              onClick={() => onOpenViewerForUser(currentUserId)}
              aria-label={`Voir mon statut (${ownRing.statuses.length})`}
              className="absolute inset-0 w-full h-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#DE1B34]"
            >
              <CoverArtwork
                artworkType={ownRing.statuses[ownRing.statuses.length - 1].target.artworkType}
                coverUrl={ownRing.statuses[ownRing.statuses.length - 1].target.cover}
                title={ownRing.statuses[ownRing.statuses.length - 1].target.title}
                artist={ownRing.statuses[ownRing.statuses.length - 1].target.entityName}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#07090F] via-[#07090F]/35 to-[#07090F]/20" />
              <div className="absolute top-2 left-2 rounded-full p-0.5 ring-2 ring-[#DE1B34] bg-[#0D1018]">
                <FeedAvatar initials={currentUserAvatar || 'DR'} size="sm" />
              </div>
              <div className="absolute inset-x-2 bottom-2">
                <p className="text-[11px] font-semibold text-[#F4F5F7] truncate">Mon statut</p>
                <p className="text-[10px] text-[#A3A9BA] tabular-nums">{ownRing.statuses.length} actif{ownRing.statuses.length > 1 ? 's' : ''}</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onOpenStudioCapture('DROP_MUSIC_30S')}
              aria-label="Ajouter un nouveau statut vidéo 30 secondes"
              className="absolute top-2 right-2 w-7 h-7 rounded-full bg-[#DE1B34] text-white flex items-center justify-center transition-transform duration-150 active:scale-95 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onOpenStudioCapture('DROP_MUSIC_30S')}
            className="w-[92px] h-[128px] shrink-0 rounded-2xl bg-[#0D1018] hover:bg-[#131722] border border-dashed border-white/[0.16] hover:border-[#DE1B34]/60 p-2.5 flex flex-col items-center justify-between text-center transition-colors duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#DE1B34]"
          >
            <div className="relative mt-1">
              <FeedAvatar initials={currentUserAvatar || 'DR'} size="md" />
              <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#DE1B34] text-white flex items-center justify-center border-2 border-[#0D1018]">
                <Plus className="w-3 h-3" strokeWidth={2.2} />
              </span>
            </div>
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-[#F4F5F7] leading-tight">Réact 30 s</p>
              <p className="text-[10px] text-[#6B7285] inline-flex items-center gap-0.5">
                <Video className="w-2.5 h-2.5" strokeWidth={1.5} />
                <span>Publier</span>
              </p>
            </div>
          </button>
        )}

        {/* Cartes statuts communauté */}
        {communityRings.map((ring) => {
          const latest = ring.statuses[ring.statuses.length - 1];
          const hasUnseen = ring.statuses.some((s) => !s.seenByUserIds.includes(currentUserId));
          const isVoiceOnly = latest.captureMode === 'VOICE_OPINION_NO_MUSIC';

          return (
            <button
              key={ring.userId}
              type="button"
              onClick={() => onOpenViewerForUser(ring.userId)}
              aria-label={`Voir le statut de ${ring.userName} sur ${latest.target.title}`}
              className="relative w-[92px] h-[128px] shrink-0 rounded-2xl overflow-hidden bg-[#131722] border border-white/[0.08] text-left transition-transform duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#DE1B34]"
            >
              <CoverArtwork
                artworkType={latest.target.artworkType}
                coverUrl={latest.target.cover}
                title={latest.target.title}
                artist={latest.target.entityName}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#07090F] via-[#07090F]/35 to-[#07090F]/15" />

              <div className="absolute top-2 inset-x-2 flex items-center justify-between">
                <span className={`rounded-full p-0.5 bg-[#0D1018] ${hasUnseen ? 'ring-2 ring-[#DE1B34]' : 'ring-1 ring-white/25'}`}>
                  <FeedAvatar initials={ring.userAvatar} size="sm" />
                </span>
                <span className="w-6 h-6 rounded-full bg-black/60 text-[#F4F5F7] flex items-center justify-center">
                  {isVoiceOnly ? <Mic className="w-3 h-3" strokeWidth={1.5} /> : <Music2 className="w-3 h-3" strokeWidth={1.5} />}
                </span>
              </div>

              <div className="absolute inset-x-2 bottom-2">
                <p className="text-[11px] font-semibold text-[#F4F5F7] truncate">{ring.userName}</p>
                <p className="text-[10px] text-[#A3A9BA] truncate tabular-nums">
                  {formatRemaining4hLabel(latest.expiresAtIso)}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
