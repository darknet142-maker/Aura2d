import React, { useState } from 'react';
import { X, Video, Mic, Share2, Check } from 'lucide-react';
import { CoverArtwork, DropOfficialLogo } from '../../CoverArtwork';
import { CertificationBadgeSvg } from '../../ReusableAnalyticsSheets';
import { CertificationInfo } from '../../../utils/rankingEngine';
import { formatCompactPlays } from '../playerEngineHelpers';
import { PlayerTrackItem } from '../types';

export interface RecommendModalProps {
  isOpen: boolean;
  currentTrack: PlayerTrackItem;
  currentTrackCert: CertificationInfo;
  currentRecsCount: number;
  communityRecommendationsCount: number;
  onClose: () => void;
  onOpenTrendStudio: () => void;
  onOpenVoiceOpinionStudio?: () => void;
  onPublishRecommendation: (note: string) => void;
  onViewFeed: () => void;
  onOpenTrackSheet?: () => void;
  onOpenArtistProfile?: () => void;
}

export const RecommendModal: React.FC<RecommendModalProps> = ({
  isOpen,
  currentTrack,
  currentTrackCert,
  currentRecsCount,
  communityRecommendationsCount,
  onClose,
  onOpenTrendStudio,
  onOpenVoiceOpinionStudio,
  onPublishRecommendation,
  onViewFeed,
  onOpenTrackSheet,
  onOpenArtistProfile,
}) => {
  const [recommendNote, setRecommendNote] = useState('');
  const [linkCopied, setLinkCopied] = useState(false);

  if (!isOpen) return null;

  const handleShareTrackLink = async () => {
    const shareUrl = `${window.location.origin}/track/${encodeURIComponent(currentTrack.id)}`;
    const shareTitle = `${currentTrack.title} — ${currentTrack.artist} sur Drop`;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: shareTitle, url: shareUrl });
      } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
    } catch {
      // L'utilisateur peut avoir annulé la feuille native ; on tente le presse-papiers en secours
      try {
        await navigator.clipboard?.writeText(shareUrl);
      } catch {
        // Ignore
      }
    }
    setLinkCopied(true);
    window.setTimeout(() => setLinkCopied(false), 2500);
    onPublishRecommendation(
      recommendNote.trim() || `A partagé le lien de « ${currentTrack.title} » (${currentTrack.artist})`
    );
    setRecommendNote('');
  };

  return (
    <div
      onClick={onClose}
      className="absolute inset-0 z-40 bg-[#07090E]/80 backdrop-blur-md flex flex-col justify-end p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full bg-zinc-900/95 border border-white/15 rounded-3xl p-5 space-y-4 shadow-2xl animate-fade-in"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <DropOfficialLogo className="h-4 w-auto max-w-[80px]" />
              <h2 className="text-base font-bold text-white">
                Recommander à la communauté
              </h2>
            </div>
            <p className="text-xs text-zinc-400">
              Propulsez « {currentTrack.title} » dans le Fil Commun et boostez son score d&apos;explosion
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white/70 hover:text-white flex items-center justify-center transition active:scale-95"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/5 border border-white/10">
          <div
            onClick={onOpenTrackSheet}
            title="Ouvrir la fiche du titre"
            className="w-12 h-12 rounded-xl overflow-hidden shrink-0 cursor-pointer hover:ring-2 hover:ring-amber-400 transition"
          >
            <CoverArtwork
              artworkType={currentTrack.artworkType}
              coverUrl={currentTrack.cover}
              title={currentTrack.title}
              artist={currentTrack.artist}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p
              onClick={onOpenTrackSheet}
              className="text-sm font-bold text-white hover:text-amber-300 truncate cursor-pointer transition"
            >
              {currentTrack.title}
            </p>
            <p className="text-xs text-zinc-400 truncate">
              <span
                onClick={onOpenArtistProfile}
                className="hover:text-amber-300 hover:underline cursor-pointer transition"
              >
                {currentTrack.artist}
              </span>{' '}
              • {formatCompactPlays(currentRecsCount)} partages
            </p>
          </div>
          <CertificationBadgeSvg cert={currentTrackCert} compact />
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
            Message ou pourquoi écouter ce titre (optionnel)
          </label>
          <input
            type="text"
            value={recommendNote}
            onChange={(e) => setRecommendNote(e.target.value)}
            placeholder="Ex: Le drop à 1:16 et le mix sont incroyables..."
            className="w-full bg-[#07090E]/50 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
          />
        </div>

        {/* Partage direct du lien + Studio Vidéo 30s */}
        <button
          type="button"
          onClick={() => void handleShareTrackLink()}
          className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-white font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
        >
          {linkCopied ? (
            <>
              <Check className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Lien copié &amp; partage comptabilisé</span>
            </>
          ) : (
            <>
              <Share2 className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              <span>Partager le lien du titre</span>
            </>
          )}
        </button>

        {/* Studio Vidéo 30s 1080×1920 : Sur le Drop ou Avis Micro Sans Musique */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenTrendStudio();
            }}
            className="py-3 px-3.5 rounded-2xl bg-[#DE1B34] hover:bg-[#f02842] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(222,27,52,0.4)] transition active:scale-95 cursor-pointer"
          >
            <Video className="w-4 h-4 shrink-0" />
            <span>Drop Vidéo (30s)</span>
          </button>
          {onOpenVoiceOpinionStudio && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenVoiceOpinionStudio();
              }}
              className="py-3 px-3.5 rounded-2xl bg-[#131722] hover:bg-white/10 border border-white/15 text-[#F8FAFC] font-bold text-xs flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer"
            >
              <Mic className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Avis Micro (Sans Musique)</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              onPublishRecommendation(
                recommendNote.trim() || 'Recommande fortement ce titre à la communauté DROP !'
              );
              setRecommendNote('');
            }}
            className="py-3 px-4 rounded-2xl bg-amber-400 hover:bg-amber-300 text-black font-bold text-xs transition"
          >
            Publier dans le Fil DROP
          </button>
          <button
            type="button"
            onClick={onViewFeed}
            className="py-3 px-4 rounded-2xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs transition"
          >
            Voir le Fil Commun ({communityRecommendationsCount})
          </button>
        </div>
      </div>
    </div>
  );
};
