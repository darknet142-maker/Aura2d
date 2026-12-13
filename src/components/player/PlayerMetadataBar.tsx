import React, { useState, useRef, useCallback } from 'react';
import {
  Heart,
  Info,
  Share2,
  Play,
  UserPlus,
  UserCheck,
  Flame,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  AutoMarqueeText,
  CertificationBadgeSvg,
  StudioEntityRole,
} from '../ReusableAnalyticsSheets';
import { RankMedalSvg } from '../CoverArtwork';
import { CertificationInfo } from '../../utils/rankingEngine';
import { SPRING_SNAPPY } from '../../shared/ui/springMotion';
import { formatDurationAccessibleText } from '../../shared/utils/formatters';
import { usePlaybackClockStore } from '../../features/player/stores/usePlaybackStores';
import { PlayerTrackItem } from './types';

export interface PlayerMetadataBarProps {
  currentTrack: PlayerTrackItem;
  currentTrackCert: CertificationInfo;
  isPro: boolean;
  currentArtistSubscribed: boolean;
  currentArtistSubscribersCount: number;
  onToggleSubscribeArtist?: (artist: string) => void;
  isCurrentRecommended: boolean;
  currentRecsCount: number;
  onOpenRecommendModal: () => void;
  isCurrentLiked: boolean;
  onToggleLike: (e: React.MouseEvent) => void;
  onOpenTrackSheet: () => void;
  onOpenArtistProfile: () => void;
  onOpenEntityProfile?: (name: string, role: StudioEntityRole) => void;
  safeRankInfo: { rank: number; delta: number };
  isDropMode: boolean;
  currentTime: number;
  onSeek: (seconds: number) => void;
  formatTime: (sec: number) => string;
  formatCompactPlays: (count: number, fallback?: string) => string;
  onToast: (msg: string, color?: string) => void;
  activeMission?: { rewardPerMission: number; isCompleted: boolean } | null;
}

export const PlayerMetadataBar: React.FC<PlayerMetadataBarProps> = React.memo(({
  currentTrack,
  currentTrackCert,
  isPro,
  currentArtistSubscribed,
  currentArtistSubscribersCount,
  onToggleSubscribeArtist,
  isCurrentRecommended,
  currentRecsCount,
  onOpenRecommendModal,
  isCurrentLiked,
  onToggleLike,
  onOpenTrackSheet,
  onOpenArtistProfile,
  onOpenEntityProfile,
  safeRankInfo,
  isDropMode,
  currentTime,
  onSeek,
  formatTime,
  formatCompactPlays,
  onToast,
  activeMission,
}) => {
  const [heartAnimKey, setHeartAnimKey] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const scrubberRef = useRef<HTMLDivElement | null>(null);
  const liveClockTime = usePlaybackClockStore((s) => s.currentTime);
  const bufferedEnd = usePlaybackClockStore((s) => s.bufferedEnd);
  const isBuffering = usePlaybackClockStore((s) => s.isBuffering);
  const clockVersion = usePlaybackClockStore((s) => s.clockVersion);
  const effectiveCurrentTime = clockVersion > 0 ? liveClockTime : currentTime;

  // Scrubber geometry
  const duration = Math.max(1, currentTrack.duration);
  const progressPct = Math.min(100, Math.max(0, (effectiveCurrentTime / duration) * 100));
  const bufferedPct = Math.min(100, Math.max(progressPct, (bufferedEnd / duration) * 100));
  const dropStartPct = Math.min(100, Math.max(0, (currentTrack.dropStart / duration) * 100));
  const dropWidthPct = Math.min(
    100 - dropStartPct,
    Math.max(4, (currentTrack.dropDuration / duration) * 100)
  );
  const isInsideDropZone =
    effectiveCurrentTime >= currentTrack.dropStart &&
    effectiveCurrentTime <= currentTrack.dropStart + currentTrack.dropDuration;

  const calculateScrubPosition = useCallback(
    (clientX: number) => {
      const el = scrubberRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const clickX = Math.max(0, Math.min(rect.width, clientX - rect.left));
      const ratio = clickX / rect.width;
      const targetSec = ratio * duration;
      onSeek(targetSec);
    },
    [duration, onSeek]
  );

  const handleScrubberPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsScrubbing(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    calculateScrubPosition(e.clientX);
  };

  const handleScrubberPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return;
    calculateScrubPosition(e.clientX);
  };

  const handleScrubberPointerUp = () => {
    setIsScrubbing(false);
  };

  const handleScrubberKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let nextSec: number | null = null;
    if (e.key === 'ArrowRight') nextSec = Math.min(duration, currentTime + 5);
    else if (e.key === 'ArrowLeft') nextSec = Math.max(0, currentTime - 5);
    else if (e.key === 'PageUp') nextSec = Math.min(duration, currentTime + 15);
    else if (e.key === 'PageDown') nextSec = Math.max(0, currentTime - 15);
    else if (e.key === 'Home') nextSec = 0;
    else if (e.key === 'End') nextSec = duration;
    if (nextSec !== null) {
      e.preventDefault();
      e.stopPropagation();
      onSeek(nextSec);
    }
  };

  return (
    <section className="relative z-20 px-4 sm:px-5 pt-1 pb-1 shrink-0">
      {/* 1. Ligne Principale : Titre + Actions Directes */}
      <div className="flex items-center justify-between gap-2.5">
        <div className="min-w-0 flex-1 flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenTrackSheet}
            title="Inspecter la fiche analytique, les crédits studio et les paramètres du titre"
            className="min-w-0 flex-1 text-left text-[18px] sm:text-[20px] leading-tight font-extrabold text-[#F8FAFC] hover:text-amber-300 tracking-[-0.02em] transition-colors cursor-pointer"
          >
            <AutoMarqueeText text={currentTrack.title} />
          </button>
          <CertificationBadgeSvg
            cert={currentTrackCert}
            compact
            entityTitle={currentTrack.title}
            entityArtist={currentTrack.artist}
            playsCount={currentTrack.realPlays}
            isPro={isPro}
          />
        </div>

        {/* Actions Directes : Fiche & Crédits + Partager + Favori (zéro export audio hors-app) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.92 }}
            transition={SPRING_SNAPPY}
            onClick={onOpenTrackSheet}
            aria-label="Fiche, crédits et analyse du titre"
            title="Fiche, crédits studio, BPM et split royalties"
            className="relative w-9 h-9 rounded-full bg-[#0C0F17]/90 hover:bg-[#131824] border border-white/[0.1] text-[#CBD5E1] hover:text-amber-300 flex items-center justify-center shrink-0 transition cursor-pointer after:content-[''] after:absolute after:-inset-1"
          >
            <Info className="w-4 h-4 stroke-[2]" aria-hidden="true" />
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.94 }}
            transition={SPRING_SNAPPY}
            onClick={onOpenRecommendModal}
            className={`h-9 px-2.5 sm:px-3 rounded-full border flex items-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] cursor-pointer ${
              isCurrentRecommended
                ? 'bg-amber-400/20 border-amber-400/50 text-amber-300'
                : 'bg-[#0C0F17]/90 hover:bg-[#131824] border-white/[0.1] text-[#F8FAFC]'
            }`}
            aria-label="Partager ou recommander ce titre"
            title="Partager en vidéo Trend 30s ou recommander dans le Fil DROP"
          >
            <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 stroke-[2.1]" aria-hidden="true" />
            <span
              data-testid="player-shares-counter"
              className="text-xs font-mono font-bold tabular-nums"
            >
              {formatCompactPlays(currentRecsCount)}
            </span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.92 }}
            transition={SPRING_SNAPPY}
            onClick={(e) => {
              setHeartAnimKey((prev) => prev + 1);
              onToggleLike(e);
              onToast(
                !isCurrentLiked ? 'Ajouté aux titres aimés' : 'Retiré des titres aimés',
                !isCurrentLiked ? 'bg-rose-500' : 'bg-zinc-400'
              );
            }}
            className="min-w-[44px] min-h-[44px] px-2.5 rounded-full bg-[#0D1017]/90 hover:bg-[#131824] border border-white/[0.1] flex items-center justify-center gap-1.5 relative shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] cursor-pointer"
            aria-label={isCurrentLiked ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            aria-pressed={isCurrentLiked}
          >
            <Heart
              key={heartAnimKey}
              className={`w-4.5 h-4.5 sm:w-5 sm:h-5 transition-all ${
                heartAnimKey > 0 ? 'heart-animate' : ''
              } ${
                isCurrentLiked
                  ? 'text-[#DE1B34] fill-[#DE1B34]'
                  : 'text-[#CBD5E1] stroke-[2]'
              }`}
            />
            <span
              data-testid="player-likes-counter"
              className="text-xs font-mono font-bold text-[#F8FAFC] tabular-nums"
            >
              {formatCompactPlays(currentTrack.likesCount ?? 0)}
            </span>
          </motion.button>
        </div>
      </div>

      {/* 2. Ligne Artiste, Suivi & Crédits typographiques (zéro boîte ni barre de scroll) */}
      <div className="flex items-center gap-1.5 mt-0.5 min-w-0 overflow-hidden">
        <button
          type="button"
          onClick={onOpenArtistProfile}
          title={`Ouvrir le profil artiste de ${currentTrack.artist}`}
          className="text-[13px] sm:text-[14px] leading-snug font-bold text-[#CBD5E1] hover:text-amber-300 transition-colors cursor-pointer truncate max-w-[160px] sm:max-w-[200px] shrink-0"
        >
          {currentTrack.artist}
        </button>

        <motion.button
          type="button"
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.92 }}
          transition={SPRING_SNAPPY}
          onClick={() => {
            onToggleSubscribeArtist?.(currentTrack.artist);
            onToast(
              !currentArtistSubscribed
                ? `Abonné à ${currentTrack.artist}`
                : `Abonnement retiré pour ${currentTrack.artist}`,
              !currentArtistSubscribed ? 'bg-emerald-400' : 'bg-zinc-400'
            );
          }}
          className={`relative w-6 h-6 rounded-full text-[10px] font-bold border shrink-0 flex items-center justify-center cursor-pointer after:content-[''] after:absolute after:-inset-2 ${
            currentArtistSubscribed
              ? 'bg-emerald-500/20 border-emerald-500/45 text-emerald-300'
              : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-[#F8FAFC]'
          }`}
          aria-label={
            currentArtistSubscribed
              ? `Abonné à ${currentTrack.artist}`
              : `S’abonner à ${currentTrack.artist}`
          }
          title={
            currentArtistSubscribed
              ? `Abonné à ${currentTrack.artist} (${formatCompactPlays(currentArtistSubscribersCount)})`
              : `S’abonner à ${currentTrack.artist}`
          }
        >
          {currentArtistSubscribed ? (
            <UserCheck className="w-3 h-3 shrink-0 stroke-[1.9]" />
          ) : (
            <UserPlus className="w-3 h-3 shrink-0 stroke-[1.9]" />
          )}
        </motion.button>

        {(Boolean(currentTrack.featuringArtists?.length) ||
          Boolean(currentTrack.beatmakerName) ||
          Boolean(currentTrack.labelName)) && (
          <div className="min-w-0 flex-1 flex items-center gap-1.5 text-[11.5px] text-[#A3A9BA] truncate">
            {currentTrack.featuringArtists && currentTrack.featuringArtists.length > 0 && (
              <>
                <span aria-hidden="true" className="text-[#8A93A8] shrink-0">
                  ·
                </span>
                <span className="truncate flex items-center gap-1 min-w-0">
                  <span className="text-[#8A93A8] shrink-0">feat.</span>
                  {currentTrack.featuringArtists.map((feat, idx) => (
                    <React.Fragment key={feat}>
                      {idx > 0 && <span aria-hidden="true">,</span>}
                      <button
                        type="button"
                        onClick={() =>
                          onOpenEntityProfile
                            ? onOpenEntityProfile(feat, 'ARTIST')
                            : onOpenArtistProfile()
                        }
                        title={`Ouvrir le profil de ${feat}`}
                        className="font-semibold text-amber-300/90 hover:text-amber-300 hover:underline transition cursor-pointer truncate"
                      >
                        {feat}
                      </button>
                    </React.Fragment>
                  ))}
                </span>
              </>
            )}

            {currentTrack.beatmakerName && (
              <>
                <span aria-hidden="true" className="text-[#8A93A8] shrink-0">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onOpenEntityProfile?.(currentTrack.beatmakerName!, 'BEATMAKER')
                  }
                  title={`Ouvrir le profil Beatmaker de ${currentTrack.beatmakerName}`}
                  className="font-medium text-emerald-300/90 hover:text-emerald-300 hover:underline transition cursor-pointer truncate"
                >
                  Prod. {currentTrack.beatmakerName}
                </button>
              </>
            )}

            {currentTrack.labelName && (
              <>
                <span aria-hidden="true" className="text-[#8A93A8] shrink-0">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => onOpenEntityProfile?.(currentTrack.labelName, 'LABEL')}
                  title={`Ouvrir le profil Label de ${currentTrack.labelName}`}
                  className="font-medium text-[#A3A9BA] hover:text-[#F8FAFC] hover:underline transition cursor-pointer truncate"
                >
                  {currentTrack.labelName}
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* 3. Ligne Classement, Bouton Tactile [CUE DROP] & Lectures Certifiées */}
      <div className="flex items-center justify-between mt-1.5 text-[12px] tabular-nums gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-bold text-[#F8FAFC] tracking-tight inline-flex items-center gap-1 shrink-0">
            <span>#{safeRankInfo.rank}</span>
            <RankMedalSvg rank={safeRankInfo.rank} className="w-3.5 h-3.5" />
          </span>
          {safeRankInfo.delta !== 0 && (
            <span
              className={`text-[11px] font-mono font-bold flex items-center gap-0.5 shrink-0 ${
                safeRankInfo.delta > 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              <svg
                className={`w-2.5 h-2.5 fill-current ${
                  safeRankInfo.delta < 0 ? 'rotate-180' : ''
                }`}
                viewBox="0 0 12 12"
              >
                <path d="M6 2L11 10H1L6 2Z" />
              </svg>
              <span>{safeRankInfo.delta > 0 ? `+${safeRankInfo.delta}` : `${safeRankInfo.delta}`}</span>
            </span>
          )}

          {/* Bouton CUE DROP : Saut instantané vers le refrain / Drop ambré */}
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.95 }}
            transition={SPRING_SNAPPY}
            onClick={() => {
              onSeek(currentTrack.dropStart);
              onToast(`Saut direct au Drop (${formatTime(currentTrack.dropStart)})`, 'bg-amber-400');
            }}
            className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold inline-flex items-center gap-1 border shrink-0 cursor-pointer ${
              isDropMode || isInsideDropZone
                ? 'bg-amber-400 text-[#080A0F] border-amber-300'
                : 'bg-amber-400/12 hover:bg-amber-400/22 border-amber-400/35 text-amber-300'
            }`}
            title="Aller directement au segment Drop de ce titre"
          >
            <Flame className="w-2.5 h-2.5 fill-current shrink-0" />
            <span>DROP {formatTime(currentTrack.dropStart)}</span>
          </motion.button>

          {/* Badge Mission 30s affiché UNIQUEMENT sur un contenu sponsorisé en écoute réelle */}
          {activeMission && !isDropMode && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold inline-flex items-center gap-1 border shrink-0 transition ${
                activeMission.isCompleted || currentTime >= 30
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-sm'
                  : 'bg-amber-400/15 text-amber-300 border-amber-400/35'
              }`}
              title={`Contenu sponsorisé : Écoutez 30s complètes pour remporter +${activeMission.rewardPerMission} Jetons`}
            >
              <Zap className="w-2.5 h-2.5 fill-current shrink-0" />
              <span>
                {activeMission.isCompleted || currentTime >= 30
                  ? `+${activeMission.rewardPerMission} JTN Gagnés ✅`
                  : `Mission 30s (${Math.min(30, Math.floor(effectiveCurrentTime))}s/30s)`}
              </span>
            </span>
          )}
        </div>

        <div
          data-testid="player-plays-counter"
          title={`${Math.max(0, Math.floor(currentTrack.realPlays || 0)).toLocaleString('fr-FR')} écoutes réelles validées`}
          className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08] text-[#E2E8F0] shrink-0"
        >
          <Play className="w-3 h-3 text-[#F8FAFC] fill-current shrink-0" aria-hidden="true" />
          <span className="font-bold text-[#F8FAFC] font-mono text-xs tabular-nums">
            {formatCompactPlays(currentTrack.realPlays)}
          </span>
          <span className="text-[11px] text-[#A3A9BA] font-medium">
            {Math.floor(currentTrack.realPlays || 0) === 1 ? 'écoute' : 'écoutes'}
          </span>
        </div>
      </div>

      {/* 3. Barre de Progression Interactive WCAG 2.2 AA avec Segment Drop Ambré */}
      <div className="mt-1.5 sm:mt-2">
        <div
          ref={scrubberRef}
          tabIndex={0}
          onKeyDown={handleScrubberKeyDown}
          onPointerDown={handleScrubberPointerDown}
          onPointerMove={handleScrubberPointerMove}
          onPointerUp={handleScrubberPointerUp}
          onPointerCancel={handleScrubberPointerUp}
          className={`scrubber-container ${isScrubbing ? 'dragging' : ''} focus-visible:outline-2 focus-visible:outline-[#DE1B34] focus-visible:outline-offset-2 rounded-full`}
          role="slider"
          aria-label="Progression du titre et zone de Drop"
          aria-valuenow={Math.round(effectiveCurrentTime)}
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuetext={formatDurationAccessibleText(effectiveCurrentTime, duration)}
        >
          <div className="scrubber-track">
            {/* Zone déjà mise en mémoire tampon (lecture fluide garantie) */}
            {bufferedPct > progressPct && (
              <div
                style={{ width: `${bufferedPct}%` }}
                className="absolute inset-y-0 left-0 rounded-full bg-white/15 pointer-events-none transition-[width] duration-300"
              />
            )}

            {/* Segment Drop */}
            <div
              style={{
                left: `${dropStartPct}%`,
                width: `${dropWidthPct}%`,
              }}
              className={`absolute -top-[1.5px] -bottom-[1.5px] rounded-full transition-all pointer-events-none ${
                isDropMode || isInsideDropZone
                  ? 'bg-amber-400/75 ring-1 ring-amber-300/90'
                  : 'bg-amber-400/40 border-x border-amber-300/75'
              }`}
            />

            {/* Remplissage de progression */}
            <div className="scrubber-fill" style={{ width: `${progressPct}%` }}>
              <div className="scrubber-thumb" />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11.5px] font-mono text-[#A3A9BA] mt-0.5 tabular-nums">
          <span>{formatTime(effectiveCurrentTime)}</span>
          {isBuffering && (
            <span
              role="status"
              aria-live="polite"
              className="text-[10px] font-sans font-semibold text-amber-300 animate-pulse motion-reduce:animate-none"
            >
              Mise en mémoire tampon…
            </span>
          )}
          <span>{formatTime(currentTrack.duration)}</span>
        </div>
      </div>
    </section>
  );
});
