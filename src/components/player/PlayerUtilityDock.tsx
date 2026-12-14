import React from 'react';
import { ProLockBadgeSvg } from './PlayerIcons';
import {
  DropEqualizerIcon,
  DropLyricsIcon,
  DropPlaylistIcon,
  DropVaultShieldIcon,
  DropVideoStudioIcon,
} from '../../shared/ui/PremiumIcons';

export interface PlayerUtilityDockProps {
  isPro: boolean;
  lyricsOpen: boolean;
  onToggleLyrics: () => void;
  onOpenPlaylistModal: () => void;
  onOpenTrendStudio: () => void;
  isTrendStudioOpen: boolean;
  onOpenEqModal: () => void;
  isEqCustomOrActive: boolean;
  isDownloadedOffline: boolean;
  onToggleDownload: () => void;
  onNotifyProRequired: (featureName: string) => void;
}

export const PlayerUtilityDock: React.FC<PlayerUtilityDockProps> = ({
  isPro,
  lyricsOpen,
  onToggleLyrics,
  onOpenPlaylistModal,
  onOpenTrendStudio,
  onOpenEqModal,
  isEqCustomOrActive,
  isDownloadedOffline,
  onToggleDownload,
  onNotifyProRequired,
}) => {
  return (
    <div className="relative z-10 flex items-center justify-between gap-2 px-1 sm:px-1.5 mt-1 pt-1.5 border-t border-[#E6DFFF]">
      {/* 1. Ajouter à une sélection / Playlist */}
      <button
        type="button"
        onClick={onOpenPlaylistModal}
        className="utility-pill"
        aria-label="Ajouter à une sélection"
        title="Ajouter à une sélection"
      >
        <DropPlaylistIcon className="w-5 h-5" />
      </button>

      {/* 2. Paroles Synchronisées & Score Parolier en Direct */}
      <button
        type="button"
        onClick={() => {
          onToggleLyrics();
        }}
        className={`utility-pill ${
          lyricsOpen ? 'active-pill' : ''
        }`}
        aria-label="Paroles synchronisées"
        title="Paroles synchronisées & Partage d’extrait"
      >
        <DropLyricsIcon className="w-5 h-5" active={lyricsOpen} />
      </button>

      {/* 3. BOUTON ROUGE PHARE D'ENREGISTREMENT VIDÉO TREND 30S (Sobre, sans lueur parasite) */}
      <button
        type="button"
        onClick={onOpenTrendStudio}
        className="relative flex items-center justify-center w-12 h-12 rounded-2xl bg-[linear-gradient(135deg,#8B3DFF_0%,#681BFF_56%,#4F10E8_100%)] hover:brightness-110 text-white shadow-[0_8px_18px_-4px_rgba(104,27,255,0.52)] active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#681BFF]"
        aria-label="Lancer l'enregistrement d'une vidéo Trend 30s"
        title="Créer une vidéo Trend de 30 secondes"
      >
        <span className="relative flex items-center justify-center">
          <DropVideoStudioIcon className="w-5 h-5" />
          <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#FFE09E]" />
        </span>
        <span className="absolute -bottom-1.5 px-1.5 py-[2px] rounded-full bg-[linear-gradient(90deg,#FFD36E_0%,#FF9F1C_100%)] text-[#3B1800] text-[8.5px] font-mono font-extrabold leading-none shadow-sm">
          30s
        </span>
      </button>

      {/* 4. Égaliseur Paramétrique 5 Bandes & Analyseur Spectral */}
      <button
        type="button"
        onClick={() => {
          onOpenEqModal();
        }}
        className={`utility-pill ${
          isEqCustomOrActive ? 'active-pill' : ''
        }`}
        aria-label="Console"
        title="Console"
      >
        <DropEqualizerIcon className="w-5 h-5" active={isEqCustomOrActive} />
      </button>

      {/* 5. Téléchargement Hors-Ligne */}
      <button
        type="button"
        onClick={() => {
          if (!isPro) {
            onNotifyProRequired('Téléchargement hors-ligne');
            return;
          }
          onToggleDownload();
        }}
        className={`utility-pill relative ${
          !isPro ? 'opacity-40 grayscale cursor-not-allowed' : ''
        } ${isDownloadedOffline ? 'text-[#0D9488]' : ''}`}
        aria-label="Télécharger pour écoute hors-ligne"
        title={
          isPro
            ? isDownloadedOffline
              ? 'Titre disponible hors-ligne'
              : 'Télécharger pour écoute hors-ligne'
            : 'Téléchargement hors-ligne (Réservé DROP Pro)'
        }
      >
        <DropVaultShieldIcon className="w-5 h-5" active={isDownloadedOffline} />
        {!isPro && <ProLockBadgeSvg />}
      </button>
    </div>
  );
};
