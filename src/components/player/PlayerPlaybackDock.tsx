import React, { useRef } from 'react';
import { Volume2, VolumeX, Disc3 } from 'lucide-react';
import { PlayerUtilityDock, PlayerUtilityDockProps } from './PlayerUtilityDock';
import {
  DropPauseIcon,
  DropPlayIcon,
  DropRepeatIcon,
  DropShuffleIcon,
  DropSkipBackIcon,
  DropSkipForwardIcon,
} from '../../shared/ui/PremiumIcons';

export interface PlayerPlaybackDockProps extends PlayerUtilityDockProps {
  isPlaying: boolean;
  isDropMode: boolean;
  isShuffle: boolean;
  repeatMode: number; // 0: Off, 1: All, 2: One
  masterVolume?: number;
  onChangeMasterVolume?: (val: number) => void;
  onPlayFullTrack?: () => void;
  onTogglePlay: () => void;
  onNavigateTrack: (dir: 1 | -1) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToast: (msg: string) => void;
}

export const PlayerPlaybackDock: React.FC<PlayerPlaybackDockProps> = ({
  isPlaying,
  isDropMode,
  isShuffle,
  repeatMode,
  masterVolume = 85,
  onChangeMasterVolume,
  onPlayFullTrack,
  onTogglePlay,
  onNavigateTrack,
  onToggleShuffle,
  onCycleRepeat,
  onToast,
  ...utilityProps
}) => {
  const prevVolRef = useRef(85);
  const isMuted = masterVolume <= 0;

  return (
    <section className="relative z-20 px-4 sm:px-5 pb-1.5 shrink-0" aria-label="Commandes de lecture">
      <div className="glass-dock px-3.5 py-2.5 sm:px-4 sm:py-3 space-y-2">
        {/* Bandeau explicite Mode Drop : aperçu automatique en boucle (hors comptage stream) */}
        {isDropMode && onPlayFullTrack && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-amber-400/12 border border-amber-400/30">
            <span className="text-xs font-mono text-amber-200 flex items-center gap-1.5 truncate">
              <Disc3 className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
              <span className="sm:hidden truncate font-semibold">Drop · Aperçu</span>
              <span className="hidden sm:inline truncate">Aperçu Drop en boucle • Hors stream</span>
            </span>
            <button
              type="button"
              onClick={onPlayFullTrack}
              aria-label="Écouter la chanson entière dès 0:00"
              title="Écouter la chanson entière dès 0:00"
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#080A0F] text-xs font-extrabold shrink-0 transition cursor-pointer inline-flex items-center gap-1"
            >
              <DropPlayIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Écouter dès 0:00</span>
              <span className="sm:hidden">0:00</span>
            </button>
          </div>
        )}

        {/* Rangée 1 : Contrôles de transport principaux */}
        <div className="relative z-10 flex items-center justify-between px-1">
          <button
            type="button"
            onClick={() => {
              onToggleShuffle();
              onToast(!isShuffle ? 'Lecture aléatoire activée' : 'Lecture aléatoire désactivée');
            }}
            aria-pressed={isShuffle}
            className={`relative min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center hover:text-[#F5F2EB] active:scale-90 transition ${
              isShuffle ? 'text-amber-400' : 'text-[#F5F2EB]/85'
            }`}
            aria-label="Lecture aléatoire"
          >
            <DropShuffleIcon className="w-5 h-5" active={isShuffle} />
            {isShuffle && (
              <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-amber-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigateTrack(-1)}
            className="min-w-[48px] min-h-[48px] rounded-full flex items-center justify-center text-[#F5F2EB] hover:text-amber-200 active:scale-90 transition"
            aria-label="Titre précédent"
          >
            <DropSkipBackIcon className="w-6 h-6 sm:w-7 sm:h-7" />
          </button>

          {/* Bouton Play/Pause principal : en aperçu Drop affiche Play pour lancer la chanson entière dès 0:00 */}
          <button
            type="button"
            onClick={onTogglePlay}
            className="play-btn-main"
            aria-label={
              isDropMode
                ? 'Écouter la chanson entière depuis le début'
                : isPlaying
                  ? 'Mettre en pause'
                  : 'Lancer la lecture'
            }
            title={
              isDropMode
                ? 'Écouter la chanson entière dès 0:00 (Espace)'
                : isPlaying
                  ? 'Mettre en pause (Espace)'
                  : 'Lancer la lecture (Espace)'
            }
          >
            {isPlaying && !isDropMode ? (
              <DropPauseIcon className="w-7 h-7 sm:w-8 sm:h-8" />
            ) : (
              <DropPlayIcon className="w-7 h-7 sm:w-8 sm:h-8 ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigateTrack(1)}
            className="min-w-[48px] min-h-[48px] rounded-full flex items-center justify-center text-[#F5F2EB] hover:text-amber-200 active:scale-90 transition"
            aria-label="Titre suivant"
          >
            <DropSkipForwardIcon className="w-6 h-6 sm:w-7 sm:h-7" />
          </button>

          <button
            type="button"
            onClick={() => {
              const nextMode = (repeatMode + 1) % 3;
              onCycleRepeat();
              if (nextMode === 0) onToast('Répétition désactivée');
              else if (nextMode === 1) onToast('Répéter tout le projet');
              else onToast('Répéter ce titre en boucle');
            }}
            aria-pressed={repeatMode > 0}
            className={`relative min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center hover:text-[#F5F2EB] active:scale-90 transition ${
              repeatMode > 0 ? 'text-amber-400' : 'text-[#F5F2EB]/85'
            }`}
            aria-label={
              repeatMode === 0
                ? 'Activer la répétition'
                : repeatMode === 1
                  ? 'Répétition projet active — passer en répétition titre'
                  : 'Répétition titre active — désactiver'
            }
          >
            <DropRepeatIcon className="w-5 h-5" mode={repeatMode} />
            {repeatMode > 0 && (
              <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-amber-400" />
            )}
          </button>
        </div>

        {/* Contrôle Volume + Mute direct sur Desktop (fini le volume caché dans un sous-menu) */}
        {onChangeMasterVolume && (
          <div className="hidden sm:flex items-center gap-2 px-1.5">
            <button
              type="button"
              onClick={() => {
                if (isMuted) {
                  onChangeMasterVolume(prevVolRef.current || 85);
                } else {
                  prevVolRef.current = masterVolume;
                  onChangeMasterVolume(0);
                }
              }}
              aria-pressed={isMuted}
              aria-label={isMuted ? 'Réactiver le son' : 'Couper le son'}
              className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[#A3A9BA] hover:text-[#F5F2EB] hover:bg-white/[0.06] transition"
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4 text-[#DE1B34]" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(masterVolume)}
              onChange={(e) => onChangeMasterVolume(Number(e.target.value))}
              aria-label="Volume principal"
              aria-valuetext={`${Math.round(masterVolume)} pour cent`}
              className="flex-1 h-1.5 accent-[#DE1B34] cursor-pointer"
            />
            <span className="w-9 text-right text-xs font-mono text-[#A3A9BA] tabular-nums">
              {Math.round(masterVolume)}%
            </span>
          </div>
        )}

        {/* Rangée 2 : Boutons Utilitaires */}
        <PlayerUtilityDock {...utilityProps} />
      </div>
    </section>
  );
};
