import React, { Suspense, lazy, useState } from 'react';
import { Immersive3DPlayer } from '../../components/Immersive3DPlayer';
import { streamTracker } from '../../services/offlineStreamTracker';
import { getOrCreateUserWallet } from '../tokens/services/token-ledger.service';
import { useAuthStore } from '../auth/stores/useAuthStore';
import {
  AppScreenSkeleton,
  DelayedSkeletonFallback,
  ModalSheetSkeleton,
  SubscriptionCardSkeleton,
} from '../../shared/ui/DropSkeleton';
import type { ReturnTypeUseDropPlatformController } from './hooks/useDropPlatformController';

const LazyQrDownloadModal = lazy(() =>
  import('../downloads').then((m) => ({ default: m.QrDownloadModal }))
);
const LazySubscriptionCheckoutModal = lazy(() =>
  import('../payments').then((m) => ({ default: m.SubscriptionCheckoutModal }))
);
const LazySponsoredMissionsModal = lazy(() =>
  import('../tokens/components/SponsoredMissionsModal').then((m) => ({
    default: m.SponsoredMissionsModal,
  }))
);
const LazyUserTokenWalletModal = lazy(() =>
  import('../tokens/components/UserTokenWalletModal').then((m) => ({
    default: m.UserTokenWalletModal,
  }))
);

interface ImmersivePlayerScreenProps {
  ctrl: ReturnTypeUseDropPlatformController;
  isAdmin?: boolean;
  onGuardedSetAppView?: React.Dispatch<React.SetStateAction<'AUTH' | 'PLAYER' | 'ADMIN'>>;
}

export const ImmersivePlayerScreen: React.FC<ImmersivePlayerScreenProps> = ({
  ctrl,
  isAdmin = false,
  onGuardedSetAppView,
}) => {
  const [isMissionsModalOpen, setIsMissionsModalOpen] = useState(false);
  const [isTokenWalletOpen, setIsTokenWalletOpen] = useState(false);

  const authUser = useAuthStore((s) => s.user);
  const serverTokenBalance = useAuthStore((s) => s.tokenBalance);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);

  const navigateView = onGuardedSetAppView ?? ctrl.setAppView;

  const {
    catalogue, safeAlbumIdx, safeTrackIdx, currentTrack, isPlaying, isDropMode, currentTime,
    isShuffle, repeatMode, isCurrentLiked, likedTrackIds, recommendedTrackIds, subscribedArtists,
    artistSubscribers, communityRecommendations, currentRankInfo, trackRankMap, users, currentUser,
    categories, syncSnapshot, masterVolume, eqGains, eqQFactors, eqBypassed, preampDb, effectivePreampDb, eqQFactor,
    autoHeadroom, phaseInvert, spatialConfig, playbackPrefs,
    userPlan, navigateAlbum,
    handleSelectAlbumIndex, navigateTrack, handleSelectTrackIndex, handleCentralPlayToggle,
    setIsPlaying, handleSeekFromPlayer, setIsShuffle, setRepeatMode, toggleLike,
    handleRecommendTrack, handleToggleSubscribeArtist, handleRecordLyricsOpen,
    handleToggleOfflineDownload, unreadNotificationsCount, setShowNotificationsModal,
    handleChangeMasterVolume, handleChangeEqBand, handleChangeBandQ,
    handleApplyEqPreset, handleApplyPrecisionPreset,
    handleResetEq, handleToggleEqBypass, handleChangePreampDb, handleChangeEqQFactor,
    handleToggleAutoHeadroom, handleTogglePhaseInvert, handleChangeSpatialConfig, handleChangePlaybackPrefs,
    getAudioSpectrumData, subscriptionPass, setSubscriptionPass, networkOperator, setNetworkOperator,
    lastEcgValidationMsg, handleConfirmCreditHandshake, handleOpenCreditDispute,
    handleResolveCreditDispute, adBanners, adBannerSettings, enableAwardsCeremony,
    royaltyLedger, royaltyLedgerState,
    isSubscriptionCheckoutOpen, setIsSubscriptionCheckoutOpen,
  } = ctrl;

  const activeUserId = authUser?.id || currentUser?.id || 'usr-guest';
  const effectiveTokenBalance =
    authUser ? serverTokenBalance : getOrCreateUserWallet(activeUserId).availableBalanceTokens;

  // Filtrer strictement les pistes PENDING/DRAFT hors des vues auditeurs
  const publicCatalogue = React.useMemo(() => {
    const filtered = (catalogue || [])
      .map((alb) => ({
        ...alb,
        tracks: (alb.tracks || []).filter(
          (t) => t.releaseStatus !== 'PENDING' && t.releaseStatus !== 'DRAFT'
        ),
      }))
      .filter((alb) => alb.tracks.length > 0);
    return filtered.length > 0 ? filtered : catalogue;
  }, [catalogue]);

  if (!publicCatalogue || publicCatalogue.length === 0) {
    return (
      <main
        id="app-viewport"
        className="relative z-10 h-full w-full flex flex-col bg-transparent text-[#F5F2EB] overflow-hidden"
      >
        <AppScreenSkeleton label="Initialisation du catalogue DROP..." />
      </main>
    );
  }

  return (
    <div className="relative z-10 h-full w-full flex items-center justify-center bg-transparent overflow-hidden">
      <Immersive3DPlayer
        catalogue={publicCatalogue}
        albumIdx={safeAlbumIdx}
        trackIdx={safeTrackIdx}
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        isDropMode={isDropMode}
        currentTime={currentTime}
        isShuffle={isShuffle}
        repeatMode={repeatMode}
        isCurrentLiked={isCurrentLiked}
        likedTrackIds={likedTrackIds}
        recommendedTrackIds={recommendedTrackIds}
        subscribedArtists={subscribedArtists}
        artistSubscribers={artistSubscribers}
        communityRecommendations={communityRecommendations}
        rankInfo={currentRankInfo}
        currentRankInfo={currentRankInfo}
        trackRankMap={trackRankMap}
        users={users}
        currentUser={currentUser}
        categories={categories}
        syncSnapshot={syncSnapshot}
        masterVolume={masterVolume}
        eqGains={eqGains}
        userPlan={userPlan}
        isAdmin={isAdmin}
        onOpenAuth={() => navigateView('AUTH')}
        onToggleUserPlan={() => setIsSubscriptionCheckoutOpen(true)}
        onNavigateAlbum={navigateAlbum}
        onSelectAlbumIndex={handleSelectAlbumIndex}
        onNavigateTrack={navigateTrack}
        onSelectTrackIndex={handleSelectTrackIndex}
        onTogglePlay={handleCentralPlayToggle}
        onPlayFullTrack={ctrl.handlePlayFullTrackFromStart}
        onForceStopPlay={() => setIsPlaying(false)}
        onSeek={handleSeekFromPlayer}
        onToggleShuffle={() => setIsShuffle(!isShuffle)}
        onCycleRepeat={() => setRepeatMode((prev) => (prev + 1) % 3)}
        onToggleLike={(trackId, e) => toggleLike(trackId, e)}
        onRecommendTrack={handleRecommendTrack}
        onApplySocialPoints={ctrl.handleApplySocialPointsDelta}
        onToggleSubscribeArtist={handleToggleSubscribeArtist}
        onRecordLyricsOpen={handleRecordLyricsOpen}
        onToggleDownload={() => handleToggleOfflineDownload()}
        onOpenSubscriptionCheckout={() => setIsSubscriptionCheckoutOpen(true)}
        onOpenAdminStudio={() => {
          if (isAdmin) {
            navigateView('ADMIN');
          } else {
            navigateView('AUTH');
          }
        }}
        unreadNotificationsCount={unreadNotificationsCount}
        onOpenNotifications={() => {
          setShowNotificationsModal(true);
        }}
        onToggleOfflineSim={() =>
          streamTracker.setSimulatedOffline(!syncSnapshot.simulatedOffline)
        }
        onChangeMasterVolume={handleChangeMasterVolume}
        onChangeEqBand={handleChangeEqBand}
        onChangeBandQ={handleChangeBandQ}
        onApplyEqPreset={handleApplyEqPreset}
        onApplyPrecisionPreset={handleApplyPrecisionPreset}
        onResetEq={handleResetEq}
        eqQFactors={eqQFactors}
        eqBypassed={eqBypassed}
        preampDb={preampDb}
        effectivePreampDb={effectivePreampDb}
        eqQFactor={eqQFactor}
        autoHeadroom={autoHeadroom}
        phaseInvert={phaseInvert}
        spatialConfig={spatialConfig}
        playbackPrefs={playbackPrefs}
        onToggleEqBypass={handleToggleEqBypass}
        onChangePreampDb={handleChangePreampDb}
        onChangeEqQFactor={handleChangeEqQFactor}
        onToggleAutoHeadroom={handleToggleAutoHeadroom}
        onTogglePhaseInvert={handleTogglePhaseInvert}
        onChangeSpatialConfig={handleChangeSpatialConfig}
        onChangePlaybackPrefs={handleChangePlaybackPrefs}
        getAudioSpectrumData={getAudioSpectrumData}
        subscriptionPass={subscriptionPass}
        onChangeSubscriptionPass={() => setIsSubscriptionCheckoutOpen(true)}
        networkOperator={networkOperator}
        onChangeNetworkOperator={setNetworkOperator}
        lastEcgValidationMsg={lastEcgValidationMsg}
        onConfirmCreditHandshake={handleConfirmCreditHandshake}
        onOpenCreditDispute={handleOpenCreditDispute}
        onResolveCreditDispute={handleResolveCreditDispute}
        adBanners={adBanners}
        adBannerSettings={adBannerSettings}
        enableAwardsCeremony={enableAwardsCeremony}
        rightsLines={royaltyLedger.rightsLines}
        payoutStatements={royaltyLedger.statements}
        royaltySettings={royaltyLedgerState.settings}
      />

      {ctrl.isQrDownloadModalOpen && (
        <Suspense
          fallback={
            <DelayedSkeletonFallback delayMs={80}>
              <ModalSheetSkeleton label="Préparation du téléchargement hors-ligne..." rows={3} />
            </DelayedSkeletonFallback>
          }
        >
          <LazyQrDownloadModal
            isOpen={ctrl.isQrDownloadModalOpen}
            onClose={() => ctrl.setIsQrDownloadModalOpen(false)}
            track={currentTrack}
            currentUserId={activeUserId}
            onDownloadConfirmed={(ticket) => {
              ctrl.handleDownloadConfirmedByQr(ticket);
              ctrl.setIsQrDownloadModalOpen(false);
            }}
            onToast={(msg) => {
              ctrl.pushNotification('Téléchargement Hors-Ligne', msg, 'DOWNLOAD', currentTrack.id);
            }}
          />
        </Suspense>
      )}

      {isMissionsModalOpen && (
        <Suspense
          fallback={
            <DelayedSkeletonFallback delayMs={80}>
              <ModalSheetSkeleton label="Chargement des missions sponsorisées..." rows={4} />
            </DelayedSkeletonFallback>
          }
        >
          <LazySponsoredMissionsModal
            isOpen={isMissionsModalOpen}
            userId={activeUserId}
            onClose={() => setIsMissionsModalOpen(false)}
            onPlayTrackById={(targetTrackId) => {
              if (!targetTrackId) return;
              for (let aIdx = 0; aIdx < catalogue.length; aIdx++) {
                const tIdx = catalogue[aIdx].tracks.findIndex((t) => t.id === targetTrackId);
                if (tIdx !== -1) {
                  handleSelectAlbumIndex(aIdx, tIdx);
                  break;
                }
              }
            }}
            onOpenWalletModal={() => setIsTokenWalletOpen(true)}
          />
        </Suspense>
      )}

      {isTokenWalletOpen && (
        <Suspense
          fallback={
            <DelayedSkeletonFallback delayMs={80}>
              <ModalSheetSkeleton label="Ouverture du portefeuille jetons..." rows={3} />
            </DelayedSkeletonFallback>
          }
        >
          <LazyUserTokenWalletModal
            isOpen={isTokenWalletOpen}
            userId={activeUserId}
            currentActivePass={subscriptionPass}
            onClose={() => setIsTokenWalletOpen(false)}
            onPassRedeemed={(pass) => {
              setSubscriptionPass(pass);
              void refreshProfile();
            }}
            onToast={(msg, color) => {
              ctrl.pushNotification('Portefeuille Jetons', msg, color?.includes('rose') ? 'COMMUNITY' : 'CERTIFICATION');
            }}
          />
        </Suspense>
      )}

      {isSubscriptionCheckoutOpen && (
        <Suspense
          fallback={
            <DelayedSkeletonFallback delayMs={80}>
              <SubscriptionCardSkeleton label="Chargement des offres et abonnements DROP..." />
            </DelayedSkeletonFallback>
          }
        >
          <LazySubscriptionCheckoutModal
            isOpen={isSubscriptionCheckoutOpen}
            onClose={() => setIsSubscriptionCheckoutOpen(false)}
            userBalance={effectiveTokenBalance}
            onActivatePass={(tier, method, ref) => {
              const passToSet = tier === 'PREMIUM_MENSUEL' ? 'PASS_MENSUEL_HEBDO' : 'PASS_JOURNALIER';
              setSubscriptionPass(passToSet);
              void refreshProfile();
              ctrl.pushNotification(
                'Abonnement DROP Activé',
                `${tier === 'PREMIUM_MENSUEL' ? 'Pass Mensuel (1 500 FCFA)' : tier === 'PASS_7J' ? 'Pass Hebdo 7 Jours (500 FCFA)' : 'Pass 24 Heures (150 FCFA)'} activé via ${method === 'DIRECT_PAID' ? 'Mobile Money' : '100% Jetons Sponsorisés'} (Réf : ${ref}).`,
                'CERTIFICATION'
              );
            }}
            onGoToMissions={() => {
              setIsMissionsModalOpen(true);
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
