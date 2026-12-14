import React, { useState } from 'react';
import { Check, Copy, Download, PlusCircle, Share2, X } from 'lucide-react';
import { ReactBrandLogo } from '../ReactBrandLogo';
import { MAX_REACT_SERIES_EPISODES } from '../../services/react-series.service';
import type { ReactPublishDestination, ReactSeriesMetadata } from '../../types/social-feed.types';

export interface ReactPublishedSuccessScreenProps {
  trackTitle: string;
  destination: ReactPublishDestination;
  publishedSeries?: ReactSeriesMetadata;
  shareUrl: string;
  onSharePrimary: () => void;
  onSocialShare: (network: 'WHATSAPP' | 'FACEBOOK' | 'INSTAGRAM') => void;
  onDownloadLocal: () => void;
  onViewPublishedReact: () => void;
  onRecordNextEpisode?: () => void;
  onClose: () => void;
}

/**
 * Panneau 7 de la D.A « React. » :
 * Écran de confirmation sobre et haut de gamme :
 * « React publié ! Ta réaction est maintenant en ligne. »
 * + CTA vert vibrant « Partager » + bouton « Voir mon React » + partage social rapide.
 */
export const ReactPublishedSuccessScreen: React.FC<ReactPublishedSuccessScreenProps> = ({
  trackTitle,
  destination,
  publishedSeries,
  shareUrl,
  onSharePrimary,
  onSocialShare,
  onDownloadLocal,
  onViewPublishedReact,
  onRecordNextEpisode,
  onClose,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);

  const destinationLabel =
    destination === 'REACT_ONLY'
      ? 'Publié uniquement dans React.'
      : destination === 'STATUS_ONLY'
        ? 'Publié uniquement en Statut 4h'
        : 'Publié dans React. + Statut 4h';

  const canChainEpisode = Boolean(
    publishedSeries &&
      publishedSeries.episodeNumber < MAX_REACT_SERIES_EPISODES &&
      onRecordNextEpisode
  );

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <div
      data-testid="react-published-success-screen"
      className="relative w-full h-full bg-[#090B0E] flex flex-col items-center justify-center p-5 overflow-y-auto"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Fermer le studio React"
        className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white flex items-center justify-center cursor-pointer"
      >
        <X className="w-5 h-5" />
      </button>

      <div className="mb-6">
        <ReactBrandLogo size="lg" showByDrop />
      </div>

      {/* Carte principale sobre DROP Noir × Pure White × Or */}
      <div className="drop-luxury-sheen w-full max-w-sm rounded-[28px] bg-[#0D1016] border border-white/[0.12] p-6 text-center space-y-5 shadow-2xl">
        <div className="flex flex-col items-center gap-3">
          <div className="w-16 h-16 rounded-full bg-white text-[#080A0F] flex items-center justify-center">
            <Check className="w-9 h-9 stroke-[3] text-[#EF233C]" aria-hidden="true" />
          </div>

          <div className="space-y-1">
            <h2 className="text-2xl font-black tracking-tight text-white">
              React<span className="text-[#EF233C]">.</span> publié !
            </h2>
            <p className="text-sm text-[#A3A9BA]">
              Ta réaction sur <strong className="text-white">{trackTitle}</strong> est maintenant en ligne.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <span
              data-testid="react-published-destination-badge"
              className="px-3 py-1 rounded-full bg-[#E5B857]/15 border border-[#E5B857]/40 text-[11px] font-extrabold text-[#F5DA8D]"
            >
              {destinationLabel}
            </span>
            {publishedSeries && (
              <span className="px-3 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-bold text-[#E6E8EE]">
                {publishedSeries.seriesTitle} · Ép. {publishedSeries.episodeNumber}
                {publishedSeries.plannedTotalEpisodes
                  ? `/${publishedSeries.plannedTotalEpisodes}`
                  : ''}
              </span>
            )}
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            data-testid="react-published-share-btn"
            onClick={onSharePrimary}
            className="w-full min-h-[48px] rounded-full bg-white hover:bg-[#ECEFF5] text-[#080A0F] text-sm font-black inline-flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer"
          >
            <Share2 className="w-4 h-4 text-[#EF233C] stroke-[2.4]" aria-hidden="true" />
            <span>Partager</span>
          </button>

          <button
            type="button"
            data-testid="react-published-view-btn"
            onClick={onViewPublishedReact}
            className="w-full min-h-[46px] rounded-full bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.12] text-white text-sm font-extrabold transition active:scale-[0.98] cursor-pointer"
          >
            Voir mon React.
          </button>

          {canChainEpisode && publishedSeries && (
            <button
              type="button"
              data-testid="react-published-next-ep-btn"
              onClick={onRecordNextEpisode}
              className="w-full min-h-[42px] rounded-full bg-[#E5B857]/12 hover:bg-[#E5B857]/20 border border-[#E5B857]/40 text-[#F5DA8D] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" aria-hidden="true" />
              <span>
                Enchaîner avec l&apos;épisode {publishedSeries.episodeNumber + 1} /{' '}
                {publishedSeries.plannedTotalEpisodes || MAX_REACT_SERIES_EPISODES}
              </span>
            </button>
          )}
        </div>

        {/* Partage rapide externe & sauvegarde locale */}
        <div className="pt-3 border-t border-white/[0.08] grid grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => onSocialShare('WHATSAPP')}
            className="py-2 rounded-xl bg-[#181C24] hover:bg-[#25D366]/20 border border-white/[0.07] text-[11px] font-bold text-[#CBD5E1] hover:text-white transition cursor-pointer"
          >
            WhatsApp
          </button>
          <button
            type="button"
            onClick={() => onSocialShare('FACEBOOK')}
            className="py-2 rounded-xl bg-[#181C24] hover:bg-[#1877F2]/20 border border-white/[0.07] text-[11px] font-bold text-[#CBD5E1] hover:text-white transition cursor-pointer"
          >
            Facebook
          </button>
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="py-2 rounded-xl bg-[#181C24] hover:bg-white/[0.1] border border-white/[0.07] text-[11px] font-bold text-[#CBD5E1] hover:text-white inline-flex items-center justify-center gap-1 transition cursor-pointer"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-[#22E545]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedLink ? 'Copié' : 'Lien'}</span>
          </button>
          <button
            type="button"
            onClick={onDownloadLocal}
            className="py-2 rounded-xl bg-[#181C24] hover:bg-white/[0.1] border border-white/[0.07] text-[11px] font-bold text-[#CBD5E1] hover:text-white inline-flex items-center justify-center gap-1 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Vidéo</span>
          </button>
        </div>
      </div>

      <p className="mt-5 text-xs font-semibold text-[#7C8496]">
        React, la voix de ta passion.
      </p>
    </div>
  );
};
