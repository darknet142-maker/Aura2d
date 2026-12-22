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
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      className="absolute inset-0 z-40 bg-[#F2EEFF]/80 backdrop-blur-md flex flex-col justify-end p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Recommander à la communauté"
        className="w-full bg-white border border-[#DBD2FA] rounded-3xl p-5 space-y-4 shadow-2xl animate-fade-in"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <DropOfficialLogo className="h-4 w-auto max-w-[80px]" />
              <h2 className="text-base font-bold text-[#120A2E]">
                Recommander à la communauté
              </h2>
            </div>
            <p className="text-xs text-[#5E6582]">
              Propulsez « {currentTrack.title} » dans React. et boostez son score d&apos;explosion
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#F2EEFF] hover:bg-[#EAE2FF] text-[#120A2E]/70 hover:text-[#120A2E] flex items-center justify-center transition active:scale-95"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#F7F4FF] border border-[#E6DFFF]">
          <button
            type="button"
            onClick={onOpenTrackSheet}
            aria-label={`Ouvrir la fiche de ${currentTrack.title}`}
            className="w-12 h-12 rounded-xl overflow-hidden shrink-0 cursor-pointer hover:ring-2 hover:ring-amber-400 transition"
          >
            <CoverArtwork
              artworkType={currentTrack.artworkType}
              coverUrl={currentTrack.cover}
              title={currentTrack.title}
              artist={currentTrack.artist}
            />
          </button>
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={onOpenTrackSheet}
              className="block max-w-full text-left text-sm font-bold text-[#3F445C] hover:text-[#B45309] truncate cursor-pointer transition"
            >
              {currentTrack.title}
            </button>
            <p className="text-xs text-[#5E6582] truncate">
              <button
                type="button"
                onClick={onOpenArtistProfile}
                className="hover:text-[#B45309] hover:underline cursor-pointer transition"
              >
                {currentTrack.artist}
              </button>{' '}
              • {formatCompactPlays(currentRecsCount)} partages
            </p>
          </div>
          <CertificationBadgeSvg cert={currentTrackCert} compact />
        </div>

        <div>
          <label
            htmlFor="recommend-track-note-input"
            className="block text-xs font-semibold text-[#3F445C] mb-1.5"
          >
            Message ou pourquoi écouter ce titre (optionnel)
          </label>
          <input
            id="recommend-track-note-input"
            type="text"
            value={recommendNote}
            onChange={(e) => setRecommendNote(e.target.value)}
            placeholder="Ex: Le drop à 1:16 et le mix sont incroyables..."
            className="w-full bg-[#F2EEFF] border border-[#DBD2FA] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-[#120A2E] placeholder-[#7A829E] focus:outline-none focus:border-[#681BFF]"
          />
        </div>

        {/* Partage direct du lien + Studio Vidéo 30s */}
        <button
          type="button"
          onClick={() => void handleShareTrackLink()}
          className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#DBD2FA] text-[#120A2E] font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
        >
          {linkCopied ? (
            <>
              <Check className="w-4 h-4 text-[#0D9488] shrink-0" aria-hidden="true" />
              <span>Lien copié &amp; partage comptabilisé</span>
            </>
          ) : (
            <>
              <Share2 className="w-4 h-4 text-[#B45309] shrink-0" aria-hidden="true" />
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
            className="py-3 px-3.5 rounded-2xl bg-[#22E545] hover:bg-[#32EE54] text-[#051808] font-black text-xs flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer"
          >
            <Video className="w-4 h-4 shrink-0" />
            <span>Studio React. (30s)</span>
          </button>
          {onOpenVoiceOpinionStudio && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenVoiceOpinionStudio();
              }}
              className="py-3 px-3.5 rounded-2xl bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#DBD2FA] text-[#120A2E] font-bold text-xs flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer"
            >
              <Mic className="w-4 h-4 text-[#D97706] shrink-0" />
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
            Publier dans React.
          </button>
          <button
            type="button"
            onClick={onViewFeed}
            className="py-3 px-4 rounded-2xl bg-[#F2EEFF] hover:bg-[#EAE2FF] text-[#120A2E] font-semibold text-xs transition"
          >
            Voir React. ({communityRecommendationsCount})
          </button>
        </div>
      </div>
    </div>
  );
};
