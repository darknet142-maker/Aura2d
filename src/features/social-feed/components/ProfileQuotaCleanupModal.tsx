import React from 'react';
import { X, Trash2, Clock, Compass } from 'lucide-react';
import { CoverArtwork } from '../../../components/CoverArtwork';
import { AccessibleModal } from '../../../shared/ui/AccessibleModal';
import type { SocialFeedPost, UserStatusStory } from '../types/social-feed.types';

export interface ProfileQuotaCleanupModalProps {
  isOpen: boolean;
  maxItems: number;
  ownStatuses: UserStatusStory[];
  ownPosts: SocialFeedPost[];
  onDeleteStatus: (statusId: string) => void;
  onDeletePost: (postId: string) => void;
  onClose: () => void;
}

export function formatRemaining4hLabel(expiresAtIso: string, nowMs = Date.now()): string {
  const diffMs = Math.max(0, Date.parse(expiresAtIso) - nowMs);
  const totalMins = Math.ceil(diffMs / 60_000);
  if (totalMins <= 0) return 'Expiré';
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m restantes` : `${m} min restantes`;
}

export const ProfileQuotaCleanupModal: React.FC<ProfileQuotaCleanupModalProps> = ({
  isOpen, maxItems, ownStatuses, ownPosts, onDeleteStatus, onDeletePost, onClose,
}) => {
  const totalActive = ownStatuses.length + ownPosts.length;

  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={onClose}
      title="Gérer vos statuts et recommandations actifs"
      contentClassName="w-full max-w-md max-h-[84dvh] rounded-t-3xl sm:rounded-2xl bg-white border border-[#D5DAEE] flex flex-col overflow-hidden focus:outline-none"
    >
        <div className="px-4 py-3.5 border-b border-[#E2E5F1] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#2E2A68] truncate">
              Emplacements actifs ({totalActive} / {maxItems})
            </h3>
            <p className="text-[11px] text-[#3F445C] truncate">
              Maximum {maxItems} simultanément. Supprimez un statut pour libérer une place.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="w-8 h-8 rounded-full bg-[#EEF0F8] text-[#08051B] flex items-center justify-center shrink-0 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-2.5">
          {ownStatuses.map((st) => (
            <div key={st.id} className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-[#EEF0F8] border border-[#F59E0B]/40">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-xl overflow-hidden border border-[#E2E5F1] shrink-0">
                  <CoverArtwork artworkType={st.target.artworkType} coverUrl={st.target.cover} title={st.target.title} artist={st.target.entityName} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="px-1.5 py-0.5 rounded bg-[#FEF6E4] text-[#B45309] text-[9.5px] font-bold shrink-0">Statut 4h</span>
                    <span className="text-xs font-bold text-[#08051B] truncate">{st.target.title}</span>
                  </div>
                  <p className="text-[10.5px] text-[#3F445C] inline-flex items-center gap-1 truncate">
                    <Clock className="w-3 h-3 text-[#D97706] shrink-0" />
                    <span>{formatRemaining4hLabel(st.expiresAtIso)}</span>
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => onDeleteStatus(st.id)} className="px-2.5 py-1.5 rounded-xl bg-[#E4E0FC] hover:bg-[#5448EE] text-white text-xs font-bold flex items-center gap-1 shrink-0 transition cursor-pointer">
                <Trash2 className="w-3.5 h-3.5 shrink-0" /><span>Supprimer</span>
              </button>
            </div>
          ))}

          {ownPosts.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-[#EEF0F8] border border-[#E2E5F1]">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-xl overflow-hidden border border-[#E2E5F1] shrink-0">
                  <CoverArtwork artworkType={p.target.artworkType} coverUrl={p.target.cover} title={p.target.title} artist={p.target.entityName} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="px-1.5 py-0.5 rounded bg-[#E9FBF7] text-[#0F766E] text-[9.5px] font-bold shrink-0 inline-flex items-center gap-0.5">
                      <Compass className="w-2.5 h-2.5" />Recommandation
                    </span>
                    <span className="text-xs font-bold text-[#08051B] truncate">{p.target.title}</span>
                  </div>
                  <p className="text-[10.5px] text-[#3F445C] truncate">{p.caption}</p>
                </div>
              </div>
              <button type="button" onClick={() => onDeletePost(p.id)} className="px-2.5 py-1.5 rounded-xl bg-[#E4E0FC] hover:bg-[#5448EE] text-white text-xs font-bold flex items-center gap-1 shrink-0 transition cursor-pointer">
                <Trash2 className="w-3.5 h-3.5 shrink-0" /><span>Supprimer</span>
              </button>
            </div>
          ))}

          {totalActive === 0 && (
            <p className="text-xs text-[#3F445C] text-center py-6">Aucune publication active.</p>
          )}
        </div>

        <div className="p-3 border-t border-[#E2E5F1] bg-[#F4F5FA] shrink-0">
          <button type="button" onClick={onClose} className="w-full py-2.5 rounded-xl bg-amber-400 text-[#080A0F] text-xs font-extrabold cursor-pointer">
            {totalActive < maxItems ? `Continuer (${maxItems - totalActive} place${maxItems - totalActive > 1 ? 's' : ''} libre${maxItems - totalActive > 1 ? 's' : ''})` : 'Fermer'}
          </button>
        </div>
    </AccessibleModal>
  );
};

