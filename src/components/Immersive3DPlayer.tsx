import React, { Suspense, lazy } from 'react';
import {
  SynchronizedMiniPlayer,
  ReusableTrackDetailSheet,
  ReusableArtistDetailSheet,
  ReusableUserProfileSheet,
} from './ReusableAnalyticsSheets';
import { PlayerHeader } from './player/PlayerHeader';
import { PlayerCoverFlow } from './player/PlayerCoverFlow';
import { PlayerLyricsPanel } from './player/PlayerLyricsPanel';
import { PlayerMetadataBar } from './player/PlayerMetadataBar';
import { PlayerPlaybackDock } from './player/PlayerPlaybackDock';
import { ProFeatureGateModal } from '../features/listener/components/ProFeatureGateModal';
import { AssistiveFloatingMenu } from '../features/listener/components/AssistiveFloatingMenu';
import { useMediaQuery } from '../shared/hooks/useMediaQuery';
import { validateSafeExternalUrl } from '../shared/utils/securitySanitizers';
import {
  DelayedSkeletonFallback,
  FullscreenLyricsSkeleton,
  ModalSheetSkeleton,
} from '../shared/ui/DropSkeleton';

const LazyPlaylistModal = lazy(() =>
  import('./player/modals/PlaylistModal').then((m) => ({ default: m.PlaylistModal }))
);
const LazyQueueModal = lazy(() =>
  import('./player/modals/QueueModal').then((m) => ({ default: m.QueueModal }))
);
const LazyOptionsMenuModal = lazy(() =>
  import('./player/modals/OptionsMenuModal').then((m) => ({ default: m.OptionsMenuModal }))
);
const LazyRecommendModal = lazy(() =>
  import('./player/modals/RecommendModal').then((m) => ({ default: m.RecommendModal }))
);
const LazyFullscreenLyricsModal = lazy(() =>
  import('./player/modals/FullscreenLyricsModal').then((m) => ({
    default: m.FullscreenLyricsModal,
  }))
);
const LazyProfileQuotaCleanupModal = lazy(() =>
  import('../features/social-feed').then((m) => ({ default: m.ProfileQuotaCleanupModal }))
);
const LazyDropTrendMagazineStudio = lazy(() =>
  import('./DropTrendMagazineStudio').then((m) => ({ default: m.DropTrendMagazineStudio }))
);
const LazyEqualizerModal = lazy(() =>
  import('./player/modals/EqualizerModal').then((m) => ({ default: m.EqualizerModal }))
);
import {
  formatTime,
  formatCompactPlays,
  type Immersive3DPlayerProps,
} from './player/playerEngineHelpers';
export {
  EQ_PRESETS,
  type LyricLine,
  type PlayerTrackItem,
  type PlayerAlbumNode,
  type EqPreset,
  type Immersive3DPlayerProps,
} from './player/playerEngineHelpers';
import { useImmersivePlayerState } from '../features/listener/hooks/useImmersivePlayerState';
import { CentralHubWorkspace } from '../features/listener/central/CentralHubWorkspace';
import { getSponsorCampaigns } from '../features/tokens/services/sponsor-campaign.service';
import { hasUserCompletedCampaign } from '../features/tokens/services/mission-execution.service';
import { useAuthStore } from '../features/auth/stores/useAuthStore';

export const Immersive3DPlayer: React.FC<Immersive3DPlayerProps> = (props) => {
  const state = useImmersivePlayerState(props);
  const {
    catalogue,
    albumIdx,
    trackIdx,
    currentTrack,
    currentTime,
    isPlaying,
    isDropMode,
    isShuffle,
    repeatMode,
    isCurrentLiked,
    likedTrackIds,
    recommendedTrackIds,
    subscribedArtists,
    artistSubscribers,
    trackRankMap,
    currentUser,
    masterVolume,
    eqGains,
    userPlan,
    onToggleUserPlan,
    onTogglePlay,
    onForceStopPlay,
    onNavigateAlbum,
    onSelectAlbumIndex,
    onNavigateTrack,
    onSelectTrackIndex,
    onSeek,
    onToggleShuffle,
    onCycleRepeat,
    onToggleLike,
    onRecommendTrack,
    onToggleSubscribeArtist,
    onRecordLyricsOpen,
    onToggleDownload,
    onChangeMasterVolume,
    onChangeEqBand,
    onApplyEqPreset,
    onResetEq,
    eqBypassed,
    preampDb,
    eqQFactor,
    onToggleEqBypass,
    onChangePreampDb,
    onChangeEqQFactor,
    getAudioSpectrumData,
    onOpenAdminStudio,
    subscriptionPass,
    onChangeSubscriptionPass,
    networkOperator,
    onChangeNetworkOperator,
    lastEcgValidationMsg,
    onConfirmCreditHandshake,
    onOpenCreditDispute,
    onResolveCreditDispute,
    unreadNotificationsCount,
    onOpenNotifications,
    rightsLines,
    payoutStatements,
    royaltySettings,
    safeRankInfo,
    isPro,
    proGateFeature,
    setProGateFeature,
    requestPremiumFeature,
    fullBleed,
    desktopSplitMode,
    lyricsOpen,
    setLyricsOpen,
    activeModal,
    setActiveModal,
    showTrendStudioModal,
    setShowTrendStudioModal,
    trendStudioLaunchConfig,
    openTrendStudioWithConfig,
    studioSelectableTargets,
    socialFeedCtrl,
    setHubTab,
    setHubRankDimension,
    toastMsg,
    toastDotColor,
    showToast,
    openUserTrackSheet,
    openUserEntitySheet,
    openUserListenerSheet,
    closeAllAnalyticsSheets,
    handlePlayOrToggleSpecificTrack,
    allTracksFlat,
    activeTrackSheetData,
    activeEntitySheetData,
    activeUserSheetData,
    playlists,
    handleCreatePlaylist,
    handleDeletePlaylist,
    handleToggleTrackInPlaylist,
    isEqCustomOrActive,
    currentAlbum,
    activeLyricIdx,
    hasOpenAnalyticsSheet,
    currentTrackCert,
    currentArtistSubscribed,
    currentArtistSubscribersCount,
    currentRecsCount,
    isCurrentRecommended,
    currentLyricist,
    onOpenSubscriptionCheckout,
  } = state;

  const isDesktopViewport = useMediaQuery('(min-width: 1024px)');
  const authStatus = useAuthStore((s) => s.status);
  const authUser = useAuthStore((s) => s.user);
  const isAuthenticated = authStatus === 'authenticated' && Boolean(authUser);
  const isAdmin = Boolean(props.isAdmin);
  const dropStartEnabled = !isPro || props.playbackPrefs?.defaultStartMode !== 'FULL_NONSTOP';

  const openCentralTab = (
    tab?: 'EXPLORER' | 'RANGS' | 'AWARDS' | 'RECOS' | 'ARTISTES' | 'PROFIL' | 'MISSIONS'
  ) => {
    closeAllAnalyticsSheets();
    if (tab) {
      setHubTab(tab);
    }
    if (desktopSplitMode && isDesktopViewport) {
      setActiveModal('NONE');
      showToast(`Console Central — ${tab || 'Explorer'} affichée à droite`, 'bg-amber-400');
    } else {
      setActiveModal('MINI');
    }
  };

  // Raccourci universel Ctrl+K / Cmd+K -> ouvre la recherche Spotlight depuis n'importe quel écran
  React.useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        closeAllAnalyticsSheets();
        if (!(desktopSplitMode && isDesktopViewport)) {
          setActiveModal('MINI');
        }
        window.setTimeout(() => {
          state.searchInputRef.current?.focus();
          state.searchInputRef.current?.select();
        }, 60);
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [desktopSplitMode, isDesktopViewport, closeAllAnalyticsSheets, setActiveModal, state.searchInputRef]);
  const safeSponsoredCtaUrl = React.useMemo(() => {
    const raw = currentTrack.sponsoredCampaign?.ctaUrl;
    if (!raw) return null;
    const check = validateSafeExternalUrl(raw);
    return check.valid ? check.normalizedUrl ?? null : null;
  }, [currentTrack.sponsoredCampaign?.ctaUrl]);

  const availableMissionsCount = React.useMemo(() => {
    return getSponsorCampaigns('ACTIVE').filter(
      (c) => !hasUserCompletedCampaign(currentUser?.id || 'usr-default', c.id)
    ).length;
  }, [currentUser?.id]);

  const activeMission = React.useMemo(() => {
    // La Mission 30s s'affiche UNIQUEMENT sur un contenu réellement sponsorisé
    // (campagne active ciblant explicitement ce titre).
    const campaigns = getSponsorCampaigns('ACTIVE');
    const target = campaigns.find(
      (c) => c.status === 'ACTIVE' && c.targetTrackId === currentTrack.id
    );
    if (!target) return null;
    const isDone = hasUserCompletedCampaign(currentUser?.id || 'usr-default', target.id);
    return {
      rewardPerMission: target.rewardPerMission,
      isCompleted: isDone,
    };
  }, [currentTrack.id, currentUser?.id]);

  return (
    <div className="relative h-[100dvh] w-screen bg-transparent flex items-center justify-center overflow-hidden">
      {/* CONTENEUR ARCHITECTURAL ADAPTATIF : MOBILE 100dvh OU STATION STUDIO SPLIT-DECK SUR DESKTOP */}
      <div
        className={
          desktopSplitMode
            ? 'w-full h-full lg:max-w-[1460px] lg:h-[94dvh] lg:px-6 flex items-center justify-center lg:gap-5'
            : 'w-full h-full flex items-center justify-center'
        }
      >
        {/* DECK GAUCHE / PLATINE PRINCIPALE 3D DROP */}
        <main
          id="app-viewport"
          className={`${!desktopSplitMode && fullBleed ? 'full-bleed' : ''} ${
            desktopSplitMode ? 'lg:shrink-0 lg:w-[435px] xl:w-[450px] lg:h-full' : ''
          }`}
        >
          {/* Notification Toast Interactive */}
          <div
            role="status"
            aria-live="polite"
            className={`pointer-events-none fixed top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-2xl bg-[#0D1017]/95 border border-white/20 text-[#F5F2EB] text-xs font-medium shadow-2xl flex items-center gap-2.5 transition-all duration-200 backdrop-blur-xl whitespace-nowrap ${
              toastMsg ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-3'
            }`}
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${toastDotColor}`} aria-hidden="true" />
            <span>{toastMsg || 'Action effectuée'}</span>
          </div>

          {/* 1. EN-TÊTE STUDIO & TÉLÉMÉTRIE MATÉRIELLE 2D */}
          <PlayerHeader
            onOpenCentral={() => openCentralTab()}
            onOpenQueue={() => setActiveModal('QUEUE')}
            onOpenOptions={() => setActiveModal('OPTIONS')}
            onOpenNotifications={onOpenNotifications}
            onOpenSubscriptionCheckout={onOpenSubscriptionCheckout}
            unreadNotificationsCount={unreadNotificationsCount}
            availableMissionsCount={availableMissionsCount}
            albumIdx={albumIdx}
            albumsTotal={catalogue.length}
            trackIdx={trackIdx}
            tracksTotal={currentAlbum?.tracks?.length || 1}
            lufsLevel={currentTrack?.lufsMasterLevel ?? -14.0}
          />

          {/* 2. CARROUSEL 3D COVERFLOW & PAROLES SYNCHRONISÉES */}
          <PlayerCoverFlow
            catalogue={catalogue}
            albumIdx={albumIdx}
            trackIdx={trackIdx}
            currentTrack={currentTrack}
            isPlaying={isPlaying}
            onNavigateAlbum={onNavigateAlbum}
            onSelectAlbumIndex={onSelectAlbumIndex}
            onNavigateTrack={onNavigateTrack}
            onSelectTrackIndex={onSelectTrackIndex}
            onOpenActiveTrackSheet={() => openUserTrackSheet(currentTrack.id)}
            onToast={showToast}
          >
            {/* Un seul composant de paroles actif à la fois : aperçu PRO-gate si !isPro, plein écran si isPro */}
            <PlayerLyricsPanel
              isOpen={lyricsOpen && !isPro}
              isPro={isPro}
              currentTrack={currentTrack}
              currentTime={currentTime}
              activeLyricIdx={activeLyricIdx}
              currentLyricist={currentLyricist}
              onClose={() => setLyricsOpen(false)}
              onSeek={onSeek}
              onOpenLyricistProfile={(lyricist) => openUserEntitySheet(lyricist, 'LYRICIST')}
              onShareExcerpt={(cleanExcerpt) => {
                onRecommendTrack?.(currentTrack.id, cleanExcerpt, true);
                socialFeedCtrl.handleCreateFeedPost(
                  'LYRIC_EXCERPT',
                  {
                    kind: 'TRACK',
                    trackId: currentTrack.id,
                    entityName: currentTrack.artist,
                    title: currentTrack.title,
                    subtitle: currentTrack.artist,
                    genre: currentTrack.category,
                    cover: currentTrack.cover,
                    artworkType: currentTrack.artworkType,
                    bpm: currentTrack.bpm,
                    lyricistName: currentLyricist,
                  },
                  cleanExcerpt
                );
                showToast(
                  `Extrait partagé sur React (+Score Parolier : ${currentLyricist})`,
                  'bg-sky-400'
                );
              }}
              formatTime={formatTime}
            />
          </PlayerCoverFlow>

          {/* 3 & 4. PANNEAU ANNONCE SPONSORISÉE — COMMANDES DU LECTEUR MASQUÉES */}
          {currentTrack.isSponsoredAnnouncement ? (
            <div className="mx-4 my-3 p-4 rounded-2xl bg-[#0D1017]/90 border border-[#DE1B34]/30 backdrop-blur-xl shadow-[0_14px_34px_-12px_rgba(6,8,14,0.88)] flex flex-col gap-3 font-mono">
              <div className="flex items-center justify-between border-b border-white/[0.06] pb-2">
                <span className="text-[11px] font-bold text-rose-300 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#DE1B34]" />
                  ✦ Annonce Sponsorisée Broadcast
                </span>
                <span className="text-[10px] text-[#A3A9BA]">
                  {currentTrack.sponsoredCampaign?.brandName || currentTrack.artist}
                </span>
              </div>

              <div className="space-y-1">
                <h3 className="text-sm font-black text-[#F8FAFC]">
                  {currentTrack.sponsoredCampaign?.tagline || currentTrack.title}
                </h3>
                <p className="text-[11px] text-[#A3A9BA]">
                  Contenu publicitaire officiel • Les commandes de lecture sont momentanément masquées.
                </p>
              </div>

              <div className="flex items-center gap-2 pt-1">
                {safeSponsoredCtaUrl ? (
                  <a
                    href={safeSponsoredCtaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-[#DE1B34] hover:bg-[#c0172c] text-[#F5F2EB] font-extrabold text-xs text-center flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <span>{currentTrack.sponsoredCampaign?.ctaText || "Profiter de l'offre"}</span>
                    <span aria-hidden="true">→</span>
                  </a>
                ) : (
                  <span className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-white/5 border border-white/10 text-[#A3A9BA] font-semibold text-xs flex items-center justify-center">
                    Offre partenaire DROP
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => onNavigateAlbum(1)}
                  className="py-2.5 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs flex items-center gap-1.5 border border-white/10 transition cursor-pointer shrink-0"
                  title="Passer à la musique suivante"
                >
                  <span>Passer</span>
                  <span>⏭</span>
                </button>
              </div>

              <p className="text-[10px] text-center text-[#A3A9BA]/70">
                Balayez vers la gauche pour continuer l&apos;écoute
              </p>
            </div>
          ) : (
            <>
              {/* 3. MÉTADONNÉES, BOUTON CUE [DROP] & SCRUBBER */}
              <PlayerMetadataBar
                currentTrack={currentTrack}
                currentTrackCert={currentTrackCert}
                isPro={isPro}
                currentArtistSubscribed={currentArtistSubscribed}
                currentArtistSubscribersCount={currentArtistSubscribersCount}
                onToggleSubscribeArtist={onToggleSubscribeArtist}
                isCurrentRecommended={isCurrentRecommended}
                currentRecsCount={currentRecsCount}
                onOpenRecommendModal={() => setActiveModal('RECOMMEND')}
                isCurrentLiked={isCurrentLiked}
                onToggleLike={(e) => onToggleLike(currentTrack.id, e)}
                onOpenTrackSheet={() => openUserTrackSheet(currentTrack.id)}
                onOpenArtistProfile={() => openUserEntitySheet(currentTrack.artist, 'ARTIST')}
                onOpenEntityProfile={(name, role) => openUserEntitySheet(name, role)}
                safeRankInfo={safeRankInfo}
                isDropMode={isDropMode}
                currentTime={currentTime}
                onSeek={onSeek}
                formatTime={formatTime}
                formatCompactPlays={formatCompactPlays}
                onToast={showToast}
                activeMission={activeMission}
              />

              {/* 4. DOCK DE CONTRÔLE GLASSMORPHIQUE & REC TREND 30S */}
              <PlayerPlaybackDock
                isPlaying={isPlaying}
                isDropMode={isDropMode}
                isShuffle={isShuffle}
                repeatMode={repeatMode}
                masterVolume={masterVolume}
                onChangeMasterVolume={onChangeMasterVolume}
                onPlayFullTrack={props.onPlayFullTrack}
                onTogglePlay={onTogglePlay}
                onNavigateTrack={onNavigateTrack}
                onToggleShuffle={onToggleShuffle}
                onCycleRepeat={onCycleRepeat}
                onToast={showToast}
                isPro={isPro}
                lyricsOpen={lyricsOpen}
                onToggleLyrics={() => {
                  if (!requestPremiumFeature('FULLSCREEN_LYRICS_KARAOKE')) return;
                  const nextOpen = !lyricsOpen;
                  setLyricsOpen(nextOpen);
                  if (nextOpen) {
                    onRecordLyricsOpen?.(currentTrack.id);
                  }
                }}
                onOpenPlaylistModal={() => setActiveModal('PLAYLIST')}
                onOpenTrendStudio={() => openTrendStudioWithConfig('DROP_MUSIC_30S')}
                isTrendStudioOpen={showTrendStudioModal}
                onOpenEqModal={() => {
                  if (!requestPremiumFeature('DSP_EQUALIZER_STUDIO')) return;
                  setActiveModal('EQ');
                }}
                isEqCustomOrActive={isEqCustomOrActive}
                isDownloadedOffline={Boolean(currentTrack.downloadedOffline)}
                onToggleDownload={() => {
                  if (!requestPremiumFeature('OFFLINE_DOWNLOAD_DRP2')) return;
                  onToggleDownload(currentTrack.id);
                }}
                onNotifyProRequired={(feat) => {
                  setProGateFeature({
                    title: feat,
                    reason: `${feat} est une fonctionnalité avancée réservée aux membres DROP PRO (Airtel & Moov Money).`,
                  });
                }}
              />
            </>
          )}

          {/* 5. PIED DE PAGE STUDIO */}
          <footer className="relative z-20 pb-[max(0.4rem,env(safe-area-inset-bottom))] pt-0.5 text-center shrink-0">
            <p className="text-[11px] font-mono text-[#8A93A8] tracking-tight truncate px-4">
              {currentTrack.copyrightText ||
                (currentTrack.labelName ? `© 2026 ${currentTrack.labelName}. Tous droits réservés.` : '© DROP. Tous droits réservés.')}
            </p>
          </footer>

          {/* MODALES DÉCOUPLÉES EN LAZY LOADING */}
          {activeModal === 'RECOMMEND' && (
            <Suspense
              fallback={
                <DelayedSkeletonFallback delayMs={80}>
                  <ModalSheetSkeleton label="Ouverture des recommandations..." rows={3} />
                </DelayedSkeletonFallback>
              }
            >
              <LazyRecommendModal
                isOpen={true}
                currentTrack={currentTrack}
                currentTrackCert={currentTrackCert}
                currentRecsCount={currentRecsCount}
                communityRecommendationsCount={socialFeedCtrl.posts.length}
                onClose={() => setActiveModal('NONE')}
                onOpenTrendStudio={() => {
                  setActiveModal('NONE');
                  openTrendStudioWithConfig('DROP_MUSIC_30S');
                }}
                onOpenVoiceOpinionStudio={() => {
                  setActiveModal('NONE');
                  openTrendStudioWithConfig('VOICE_OPINION_NO_MUSIC');
                }}
                onPublishRecommendation={(note) => {
                  onRecommendTrack?.(currentTrack.id, note, false);
                  socialFeedCtrl.handleCreateFeedPost(
                    'TRACK_VINYL',
                    {
                      kind: 'TRACK',
                      trackId: currentTrack.id,
                      entityName: currentTrack.artist,
                      title: currentTrack.title,
                      subtitle: currentTrack.artist,
                      genre: currentTrack.category,
                      cover: currentTrack.cover,
                      artworkType: currentTrack.artworkType,
                      bpm: currentTrack.bpm,
                    },
                    note
                  );
                  if (!desktopSplitMode) setActiveModal('MINI');
                  setHubTab('RECOS');
                }}
                onViewFeed={() => {
                  if (!desktopSplitMode) setActiveModal('MINI');
                  setHubTab('RECOS');
                }}
                onOpenTrackSheet={() => openUserTrackSheet(currentTrack.id)}
                onOpenArtistProfile={() => openUserEntitySheet(currentTrack.artist, 'ARTIST')}
              />
            </Suspense>
          )}

          {activeModal === 'PLAYLIST' && (
            <Suspense
              fallback={
                <DelayedSkeletonFallback delayMs={80}>
                  <ModalSheetSkeleton label="Chargement de vos playlists..." rows={4} />
                </DelayedSkeletonFallback>
              }
            >
              <LazyPlaylistModal
                isOpen={true}
                currentTrackId={currentTrack.id}
                playlists={playlists}
                onClose={() => setActiveModal('NONE')}
                onToggleTrackInPlaylist={handleToggleTrackInPlaylist}
                onCreatePlaylist={handleCreatePlaylist}
              />
            </Suspense>
          )}

          {activeModal === 'EQ' && (
            <Suspense
              fallback={
                <DelayedSkeletonFallback delayMs={80}>
                  <ModalSheetSkeleton label="Chargement de l'égaliseur audio..." rows={5} />
                </DelayedSkeletonFallback>
              }
            >
              <LazyEqualizerModal
                isOpen={true}
                isPro={isPro}
                isPlaying={isPlaying}
                isDropMode={isDropMode}
                eqGains={eqGains}
                eqQFactors={props.eqQFactors}
                eqBypassed={eqBypassed}
                preampDb={preampDb}
                effectivePreampDb={props.effectivePreampDb}
                eqQFactor={eqQFactor}
                autoHeadroom={props.autoHeadroom}
                phaseInvert={props.phaseInvert}
                spatialConfig={props.spatialConfig}
                playbackPrefs={props.playbackPrefs}
                masterVolume={masterVolume}
                onClose={() => setActiveModal('NONE')}
                onResetEq={onResetEq}
                onApplyEqPreset={onApplyEqPreset}
                onApplyPrecisionPreset={props.onApplyPrecisionPreset}
                onChangeEqBand={onChangeEqBand}
                onChangeBandQ={props.onChangeBandQ}
                onToggleEqBypass={onToggleEqBypass}
                onChangePreampDb={onChangePreampDb}
                onChangeEqQFactor={onChangeEqQFactor}
                onToggleAutoHeadroom={props.onToggleAutoHeadroom}
                onTogglePhaseInvert={props.onTogglePhaseInvert}
                onChangeSpatialConfig={props.onChangeSpatialConfig}
                onChangePlaybackPrefs={props.onChangePlaybackPrefs}
                onChangeMasterVolume={onChangeMasterVolume}
                getAudioSpectrumData={getAudioSpectrumData}
                onRequirePro={(title, reason) => {
                  setActiveModal('NONE');
                  setProGateFeature({ title, reason });
                }}
                onToast={showToast}
              />
            </Suspense>
          )}

          {activeModal === 'QUEUE' && (
            <Suspense
              fallback={
                <DelayedSkeletonFallback delayMs={80}>
                  <ModalSheetSkeleton label="Chargement de la file d'attente..." rows={5} />
                </DelayedSkeletonFallback>
              }
            >
              <LazyQueueModal
                isOpen={true}
                catalogue={catalogue}
                albumIdx={albumIdx}
                trackIdx={trackIdx}
                isPlaying={isPlaying}
                onClose={() => setActiveModal('NONE')}
                onSelectTrack={handlePlayOrToggleSpecificTrack}
                onOpenTrackSheet={openUserTrackSheet}
                onOpenArtistProfile={(art) => openUserEntitySheet(art, 'ARTIST')}
                formatCompactPlays={formatCompactPlays}
                formatTime={formatTime}
              />
            </Suspense>
          )}

          {activeModal === 'OPTIONS' && (
            <Suspense
              fallback={
                <DelayedSkeletonFallback delayMs={80}>
                  <ModalSheetSkeleton label="Chargement des options audio..." rows={4} />
                </DelayedSkeletonFallback>
              }
            >
              <LazyOptionsMenuModal
                isOpen={true}
                isPro={isPro}
                isAdmin={isAdmin}
                isAuthenticated={isAuthenticated}
                dropStartEnabled={dropStartEnabled}
                masterVolume={masterVolume}
                currentTrackId={currentTrack.id}
                currentArtist={currentTrack.artist}
                currentLyricist={currentLyricist}
                onClose={() => setActiveModal('NONE')}
                onToggleUserPlan={onToggleUserPlan}
                onToggleDropStart={(nextEnabled) => {
                  if (!nextEnabled && !requestPremiumFeature('FULL_NONSTOP_DEFAULT')) return;
                  if (!props.onChangePlaybackPrefs || !props.playbackPrefs) return;
                  props.onChangePlaybackPrefs({
                    ...props.playbackPrefs,
                    defaultStartMode: nextEnabled ? 'DROP_30S' : 'FULL_NONSTOP',
                  });
                }}
                onChangeMasterVolume={onChangeMasterVolume}
                onOpenTrackSheet={openUserTrackSheet}
                onOpenArtistProfile={(art) => openUserEntitySheet(art, 'ARTIST')}
                onOpenLyricistProfile={(lyr) => openUserEntitySheet(lyr, 'LYRICIST')}
                onOpenAdminStudio={onOpenAdminStudio}
                onOpenProfile={() => openCentralTab('PROFIL')}
                onOpenAuth={props.onOpenAuth}
                onNotifyProRequired={(feat, reason) =>
                  setProGateFeature({
                    title: feat,
                    reason:
                      reason ||
                      `${feat} est une fonctionnalité avancée réservée aux membres DROP.`,
                  })
                }
                onToast={showToast}
                onOpenMissions={() => openCentralTab('MISSIONS')}
                availableMissionsCount={availableMissionsCount}
                onOpenSubscriptionCheckout={onOpenSubscriptionCheckout}
              />
            </Suspense>
          )}

          {/* TIROIR CENTRAL SUR MOBILE / TABLETTE (OU DESKTOP HORS MODE SPLIT) — Zéro double montage DOM */}
          {activeModal === 'MINI' && !(desktopSplitMode && isDesktopViewport) && (
            <CentralHubWorkspace state={state} isEmbeddedDesktopConsole={false} />
          )}

          {/* OVERLAY ANALYTIQUE DIRECT (SUR MOBILE OU HORS SPLIT DESKTOP) */}
          {activeModal === 'NONE' && hasOpenAnalyticsSheet && (
            <div
              className={`absolute inset-0 z-40 bg-[#080A0F]/96 backdrop-blur-2xl flex flex-col justify-between p-3.5 sm:p-5 animate-fade-in overflow-hidden ${
                desktopSplitMode ? 'lg:hidden' : ''
              }`}
            >
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                {activeTrackSheetData ? (
                  <ReusableTrackDetailSheet
                    track={activeTrackSheetData.track}
                    album={activeTrackSheetData.album}
                    albumIndex={activeTrackSheetData.albumIndex}
                    trackIndex={activeTrackSheetData.trackIndex}
                    rankInfo={activeTrackSheetData.rankInfo}
                    isCurrentTrack={activeTrackSheetData.track.id === currentTrack.id}
                    isPlaying={isPlaying}
                    isLiked={!!likedTrackIds[activeTrackSheetData.track.id]}
                    isRecommended={!!recommendedTrackIds[activeTrackSheetData.track.id]}
                    isArtistSubscribed={
                      !!subscribedArtists[activeTrackSheetData.track.artist] ||
                      !!subscribedArtists[activeTrackSheetData.track.artist.toLowerCase()]
                    }
                    artistSubscribersCount={
                      artistSubscribers[activeTrackSheetData.track.artist] ??
                      artistSubscribers[activeTrackSheetData.track.artist.toLowerCase()]
                    }
                    isAdminView={false}
                    onClose={closeAllAnalyticsSheets}
                    onPlayOrToggleTrack={handlePlayOrToggleSpecificTrack}
                    onToggleLike={onToggleLike}
                    onRecommendTrack={(tId) => {
                      onRecommendTrack?.(tId, 'Recommandé depuis la fiche analytique du titre', false);
                      socialFeedCtrl.handleCreateFeedPost(
                        'TRACK_VINYL',
                        {
                          kind: 'TRACK',
                          trackId: activeTrackSheetData.track.id,
                          entityName: activeTrackSheetData.track.artist,
                          title: activeTrackSheetData.track.title,
                          subtitle: activeTrackSheetData.track.artist,
                          genre: activeTrackSheetData.track.category,
                          cover: activeTrackSheetData.track.cover,
                          artworkType: activeTrackSheetData.track.artworkType,
                          bpm: activeTrackSheetData.track.bpm,
                        },
                        'Recommandé depuis la fiche Studio du titre'
                      );
                    }}
                    onToggleSubscribeArtist={(artName) => onToggleSubscribeArtist?.(artName)}
                    onOpenEntityProfile={(name, role) => openUserEntitySheet(name, role)}
                    onSelectTrackDetail={(tId) => openUserTrackSheet(tId)}
                    onOpenEqModal={() => {
                      closeAllAnalyticsSheets();
                      setActiveModal('EQ');
                    }}
                    onOpenTrendStudio={() => {
                      const sheetTrack = activeTrackSheetData.track;
                      closeAllAnalyticsSheets();
                      openTrendStudioWithConfig('DROP_MUSIC_30S', {
                        kind: 'TRACK',
                        trackId: sheetTrack.id,
                        entityName: sheetTrack.artist,
                        title: sheetTrack.title,
                        subtitle: sheetTrack.artist,
                        genre: sheetTrack.category,
                        cover: sheetTrack.cover,
                        artworkType: sheetTrack.artworkType,
                        bpm: sheetTrack.bpm,
                      });
                    }}
                    onConfirmCreditHandshake={onConfirmCreditHandshake}
                    onOpenCreditDispute={onOpenCreditDispute}
                    onResolveCreditDispute={onResolveCreditDispute}
                  />
                ) : activeEntitySheetData ? (
                  <ReusableArtistDetailSheet
                    analytics={activeEntitySheetData}
                    trackRankMap={trackRankMap}
                    currentTrackId={currentTrack.id}
                    isPlaying={isPlaying}
                    rightsLines={rightsLines}
                    payoutStatement={payoutStatements.find(
                      (s) =>
                        s.holderName.trim().toLowerCase() ===
                        activeEntitySheetData.entityName.trim().toLowerCase()
                    )}
                    royaltySettings={royaltySettings}
                    onClose={closeAllAnalyticsSheets}
                    onSelectTrackDetail={(tId) => openUserTrackSheet(tId)}
                    onPlayOrToggleTrack={handlePlayOrToggleSpecificTrack}
                    onOpenEntityProfile={(name, role) => openUserEntitySheet(name, role)}
                    onOpenUserProfile={(uId) => openUserListenerSheet(uId)}
                    onToggleSubscribeArtist={(artName) => onToggleSubscribeArtist?.(artName)}
                  />
                ) : activeUserSheetData ? (
                  <ReusableUserProfileSheet
                    user={activeUserSheetData.user}
                    userRank={activeUserSheetData.rank}
                    isOwnProfile={currentUser?.id === activeUserSheetData.user.id}
                    userPlan={userPlan}
                    onToggleUserPlan={onToggleUserPlan}
                    subscriptionPass={subscriptionPass}
                    onChangeSubscriptionPass={onChangeSubscriptionPass}
                    networkOperator={networkOperator}
                    onChangeNetworkOperator={onChangeNetworkOperator}
                    lastEcgValidationMsg={lastEcgValidationMsg}
                    allTracksFlat={allTracksFlat}
                    trackRankMap={trackRankMap}
                    currentTrackId={currentTrack.id}
                    isPlaying={isPlaying}
                    userPlaylists={playlists}
                    onCreatePlaylist={handleCreatePlaylist}
                    onDeletePlaylist={handleDeletePlaylist}
                    onToggleTrackInPlaylist={handleToggleTrackInPlaylist}
                    likedTrackIds={likedTrackIds}
                    onToggleLike={onToggleLike}
                    subscribedArtists={subscribedArtists}
                    onToggleSubscribeArtist={onToggleSubscribeArtist}
                    onOpenEntityProfile={(name, role) => openUserEntitySheet(name, role)}
                    onClose={closeAllAnalyticsSheets}
                    onSelectTrackDetail={(tId) => openUserTrackSheet(tId)}
                    onPlayOrToggleTrack={handlePlayOrToggleSpecificTrack}
                    memberSocialStats={activeUserSheetData.memberStats}
                    maxProfileItems={socialFeedCtrl.maxProfileItems}
                    onDeleteOwnStatus={socialFeedCtrl.handleDeleteStatus}
                    onDeleteOwnPost={socialFeedCtrl.handleDeletePost}
                    onOpenSocialTarget={(target) => {
                      if (target.trackId) {
                        openUserTrackSheet(target.trackId);
                      } else if (target.kind === 'ARTIST') {
                        openUserEntitySheet(target.entityName, 'ARTIST');
                      }
                    }}
                    onOpenScoutsLeaderboard={() => {
                      closeAllAnalyticsSheets();
                      setHubRankDimension('ECLAIREURS');
                      setHubTab('RANGS');
                    }}
                  />
                ) : null}
              </div>
              <div className="pt-2.5 shrink-0">
                <SynchronizedMiniPlayer
                  currentTrack={currentTrack}
                  currentTime={currentTime}
                  isPlaying={isPlaying}
                  isDropMode={isDropMode}
                  rankInfo={safeRankInfo}
                  onTogglePlay={onTogglePlay}
                  onNavigateTrack={onNavigateTrack}
                  onExpandPlayer={closeAllAnalyticsSheets}
                  onOpenTrackSheet={() => openUserTrackSheet(currentTrack.id)}
                  onOpenArtistProfile={() => openUserEntitySheet(currentTrack.artist, 'ARTIST')}
                />
              </div>
            </div>
          )}
        </main>

        {/* DECK DROIT (STATION STUDIO DESKTOP >= 1024px) : CONSOLE CENTRAL EN DIRECT (Montage unique) */}
        {desktopSplitMode && isDesktopViewport && (
          <aside
            aria-label="Console Central Studio"
            className="flex flex-1 min-w-0 h-full"
          >
            <CentralHubWorkspace state={state} isEmbeddedDesktopConsole={true} />
          </aside>
        )}
      </div>

      {/* STUDIO TREND VIDÉO 30S — Chargé en lazy uniquement à l'ouverture */}
      {showTrendStudioModal && (() => {
        const targetTrack =
          allTracksFlat.find((m) => m.track.id === trendStudioLaunchConfig.targetSubject?.trackId)?.track ||
          currentTrack;
        return (
          <Suspense
            fallback={
              <DelayedSkeletonFallback delayMs={80}>
                <ModalSheetSkeleton label="Ouverture du Studio Vidéo Réact..." rows={4} />
              </DelayedSkeletonFallback>
            }
          >
            <LazyDropTrendMagazineStudio
              track={{
                id: targetTrack.id,
                title: targetTrack.title,
                artist: targetTrack.artist,
                featuring: targetTrack.featuringArtists,
                featuringSplitMode: targetTrack.featuringSplitMode,
                album: targetTrack.album,
                category: targetTrack.category,
                labelName: targetTrack.labelName,
                copyrightText: targetTrack.copyrightText,
                beatmakerName: targetTrack.beatmakerName || 'Beatmaker',
                soundEngineerName: targetTrack.soundEngineerName || 'Ingénieur du son',
                lyricistName: targetTrack.lyricistName,
                isInstrumental: targetTrack.isInstrumental,
                audioCodec: targetTrack.audioCodec || 'OPUS',
                audioUrl: targetTrack.audioUrl,
                cover: targetTrack.cover,
                artworkType: targetTrack.artworkType,
                ambientPrimary: targetTrack.ambientPrimary || '#DE1B34',
                ambientSecondary: targetTrack.ambientSecondary || '#f59e0b',
                duration: targetTrack.duration,
                dropStart: targetTrack.dropStart,
                dropDuration: targetTrack.dropDuration,
                bpm: targetTrack.bpm || 124,
                synthNotes: ('synthNotes' in targetTrack && targetTrack.synthNotes) || [110, 146.83, 164.81, 196, 220],
                realPlays: targetTrack.realPlays,
                lastActivityAgo: targetTrack.lastActivityAgo,
                totalListenSeconds: targetTrack.totalListenSeconds || 0,
                listenSessions: targetTrack.listenSessions || 0,
                avgRetentionPct: targetTrack.avgRetentionPct || 85,
                algoPoints: targetTrack.algoPoints || 0,
                likesCount: targetTrack.likesCount || 0,
                loopPlaysCount: targetTrack.loopPlaysCount || 0,
                longevityDays: targetTrack.longevityDays || 1,
                consecutiveLoops: targetTrack.consecutiveLoops || 0,
                baselineRank: targetTrack.baselineRank || 1,
              }}
              isOpen={true}
              initialCaptureMode={trendStudioLaunchConfig.captureMode}
              initialTargetSubject={trendStudioLaunchConfig.targetSubject}
              initialSeriesContext={trendStudioLaunchConfig.seriesContext ?? null}
              existingCreatorSeries={socialFeedCtrl.creatorOwnSeries}
              currentUserId={currentUser?.id || 'u-guest'}
              availableTargets={studioSelectableTargets}
              catalogueAudioLookup={allTracksFlat.map((m) => ({
                id: m.track.id,
                title: m.track.title,
                artist: m.track.artist,
                audioUrl: m.track.audioUrl,
                dropStart: m.track.dropStart,
                dropDuration: m.track.dropDuration,
                cover: m.track.cover,
                notes: m.track.notes,
                bpm: m.track.bpm,
                baseFreq: m.track.baseFreq,
              }))}
              onPublishVideoToDrop={async (payload) => {
                const success = await socialFeedCtrl.handlePublishStudioVideo(payload);
                if (success && payload.publishToFeed) {
                  socialFeedCtrl.setActiveLens(payload.series ? 'REACT_SERIES' : 'FOR_YOU_VIRAL');
                }
                return success;
              }}
              onNavigateToPublishedReact={({ publishToFeed, series }) => {
                if (!desktopSplitMode) setActiveModal('MINI');
                if (publishToFeed) {
                  socialFeedCtrl.setActiveLens(series ? 'REACT_SERIES' : 'FOR_YOU_VIRAL');
                }
                setHubTab('RECOS');
                setShowTrendStudioModal(false);
              }}
              onClose={() => setShowTrendStudioModal(false)}
              onPauseMainPlayer={() => {
                if (isPlaying) {
                  if (onForceStopPlay) {
                    onForceStopPlay();
                  } else {
                    onTogglePlay();
                  }
                }
              }}
            />
          </Suspense>
        );
      })()}

      {/* Modal de nettoyage des 10 quotas de statuts/recommandations par profil */}
      {socialFeedCtrl.isQuotaCleanupOpen && (
        <Suspense
          fallback={
            <DelayedSkeletonFallback delayMs={80}>
              <ModalSheetSkeleton label="Chargement de vos publications..." rows={4} />
            </DelayedSkeletonFallback>
          }
        >
          <LazyProfileQuotaCleanupModal
            isOpen={true}
            maxItems={socialFeedCtrl.maxProfileItems}
            ownStatuses={socialFeedCtrl.activeStatuses.filter(
              (s) => s.userId === (currentUser?.id || 'u-guest')
            )}
            ownPosts={socialFeedCtrl.posts.filter(
              (p) => p.authorId === (currentUser?.id || 'u-guest')
            )}
            onDeleteStatus={socialFeedCtrl.handleDeleteStatus}
            onDeletePost={socialFeedCtrl.handleDeletePost}
            onClose={() => socialFeedCtrl.setIsQuotaCleanupOpen(false)}
          />
        </Suspense>
      )}

      {/* Modal Paroles Plein Écran synchronisées avec audio en continu */}
      {lyricsOpen && isPro && (
        <Suspense
          fallback={
            <DelayedSkeletonFallback delayMs={80}>
              <FullscreenLyricsSkeleton label="Chargement des paroles plein écran..." />
            </DelayedSkeletonFallback>
          }
        >
          <LazyFullscreenLyricsModal
            isOpen={true}
            currentTrack={currentTrack}
            currentTime={currentTime}
            isPlaying={isPlaying}
            activeLyricIdx={activeLyricIdx}
            currentLyricist={currentLyricist}
            onClose={() => setLyricsOpen(false)}
            onTogglePlay={onTogglePlay}
            onSeek={onSeek}
            onOpenLyricistProfile={(lyricist) => openUserEntitySheet(lyricist, 'LYRICIST')}
            onShareExcerpt={(cleanExcerpt) => {
              onRecommendTrack?.(currentTrack.id, cleanExcerpt, true);
              socialFeedCtrl.handleCreateFeedPost(
                'LYRIC_EXCERPT',
                {
                  kind: 'TRACK',
                  trackId: currentTrack.id,
                  entityName: currentTrack.artist,
                  title: currentTrack.title,
                  subtitle: currentTrack.artist,
                  genre: currentTrack.category,
                  cover: currentTrack.cover,
                  artworkType: currentTrack.artworkType,
                  bpm: currentTrack.bpm,
                  lyricistName: currentLyricist,
                },
                `« ${cleanExcerpt} » — Extrait de ${currentTrack.artist}`
              );
              setLyricsOpen(false);
              setHubTab('RECOS');
              showToast('Extrait partagé sur React !', 'bg-emerald-400');
            }}
          />
        </Suspense>
      )}

      {/* Modal de conversion DROP PRO — ouvre le vrai checkout serveur (zéro bypass gratuit) */}
      <ProFeatureGateModal
        isOpen={Boolean(proGateFeature)}
        featureTitle={proGateFeature?.title || 'Compte DROP PRO'}
        featureReason={proGateFeature?.reason}
        onClose={() => setProGateFeature(null)}
        onUpgradeSuccess={() => {
          setProGateFeature(null);
          onOpenSubscriptionCheckout?.();
        }}
      />

      {/* Bouton Flottant Déplaçable AssistiveTouch avec menu radial (Admin masqué si non-Admin) */}
      <AssistiveFloatingMenu
        isAdmin={isAdmin}
        onNavigateCoverFlow={() => {
          setActiveModal('NONE');
          setLyricsOpen(false);
          closeAllAnalyticsSheets();
          showToast('Lecteur CoverFlow 3D actif', 'bg-[#DE1B34]');
        }}
        onNavigateCentral={() => {
          setLyricsOpen(false);
          openCentralTab('EXPLORER');
        }}
        onOpenQueue={() => {
          setActiveModal('QUEUE');
          setLyricsOpen(false);
          closeAllAnalyticsSheets();
        }}
        onOpenLyrics={() => {
          if (!requestPremiumFeature('FULLSCREEN_LYRICS_KARAOKE')) return;
          setLyricsOpen(true);
          closeAllAnalyticsSheets();
        }}
        onNavigateMissions={() => {
          setLyricsOpen(false);
          openCentralTab('MISSIONS');
        }}
        onOpenTrendStudio={() => {
          openTrendStudioWithConfig('DROP_MUSIC_30S');
        }}
        onOpenEq={() => {
          if (!requestPremiumFeature('DSP_EQUALIZER_STUDIO')) return;
          setActiveModal('EQ');
          closeAllAnalyticsSheets();
        }}
        onOpenAdmin={isAdmin ? () => onOpenAdminStudio?.() : undefined}
        isPlaying={isPlaying}
      />
    </div>
  );
};
