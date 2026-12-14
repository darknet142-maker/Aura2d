import React, { Suspense, lazy, useState, useEffect } from 'react';
import {
  Search,
  X,
  Compass,
  ChartNoAxesColumn,
  Trophy,
  UserRound,
  Bell,
  Shield,
  Coins,
  Crown,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import { DropOfficialLogo } from '../../../components/CoverArtwork';
import {
  SynchronizedMiniPlayer,
  ReusableTrackDetailSheet,
  ReusableArtistDetailSheet,
  ReusableUserProfileSheet,
} from '../../../components/ReusableAnalyticsSheets';
import { SPRING_SNAPPY, SUBTLE_ENTRANCE_VARIANTS } from '../../../shared/ui/springMotion';
import {
  CentralArtistsSkeleton,
  CentralAwardsSkeleton,
  CentralFilSkeleton,
  CentralMissionsSkeleton,
  CentralProfileSkeleton,
  CentralRankingsSkeleton,
  DelayedSkeletonFallback,
  ModalSheetSkeleton,
} from '../../../shared/ui/DropSkeleton';
import { scheduleIdlePrefetch } from '../../../shared/utils/idlePrefetch';
import type { ReturnTypeUseImmersivePlayerState } from '../hooks/useImmersivePlayerState';
import { CentralInstantSearchView } from './CentralInstantSearchView';
import { CentralExplorerTab } from './CentralExplorerTab';
import { RecurringRewardTriggerBadge } from '../../tokens/components/RecurringRewardTriggerBadge';
import { getOrCreateUserWallet } from '../../tokens/services/token-ledger.service';
import { ReactBrandMark } from '../../social-feed/components/ReactBrandLogo';
import { trackUserAppActivity } from '../../../shared/services/userActivityTracker.service';
import { getSponsorCampaigns } from '../../tokens/services/sponsor-campaign.service';
import { hasUserCompletedCampaign } from '../../tokens/services/mission-execution.service';
import { useAuthStore } from '../../auth/stores/useAuthStore';
import { ThemeModeToggleButton } from '../../../shared/ui/ThemeModeToggleButton';

const LazyCentralRankingsTab = lazy(() =>
  import('./CentralRankingsTab').then((m) => ({ default: m.CentralRankingsTab }))
);
const LazyCentralAwardsTab = lazy(() =>
  import('./CentralAwardsTab').then((m) => ({ default: m.CentralAwardsTab }))
);
const LazyCentralRecosAndArtistsTabs = lazy(() =>
  import('./CentralRecosAndArtistsTabs').then((m) => ({
    default: m.CentralRecosAndArtistsTabs,
  }))
);
const LazyCentralMissionsTab = lazy(() =>
  import('./CentralMissionsTab').then((m) => ({ default: m.CentralMissionsTab }))
);
const LazyUserTokenWalletModal = lazy(() =>
  import('../../tokens/components/UserTokenWalletModal').then((m) => ({
    default: m.UserTokenWalletModal,
  }))
);
const LazyRecurringRewardModal = lazy(() =>
  import('../../tokens/components/RecurringRewardModal').then((m) => ({
    default: m.RecurringRewardModal,
  }))
);

export interface CentralHubWorkspaceProps {
  state: ReturnTypeUseImmersivePlayerState;
  isEmbeddedDesktopConsole?: boolean;
}

export const CentralHubWorkspace: React.FC<CentralHubWorkspaceProps> = ({
  state,
  isEmbeddedDesktopConsole = false,
}) => {
  const {
    currentTrack,
    currentTime,
    isPlaying,
    isDropMode,
    likedTrackIds,
    recommendedTrackIds,
    subscribedArtists,
    artistSubscribers,
    trackRankMap,
    currentUser,
    userPlan,
    onToggleUserPlan,
    subscriptionPass,
    onChangeSubscriptionPass,
    networkOperator,
    onChangeNetworkOperator,
    lastEcgValidationMsg,
    allTracksFlat,
    playlists,
    handleCreatePlaylist,
    handleDeletePlaylist,
    handleToggleTrackInPlaylist,
    rightsLines,
    payoutStatements,
    royaltySettings,
    unreadNotificationsCount,
    onOpenNotifications,
    onOpenSubscriptionCheckout,
    onOpenAdminStudio,
    onTogglePlay,
    onNavigateTrack,
    onToggleLike,
    onRecommendTrack,
    onToggleSubscribeArtist,
    onConfirmCreditHandshake,
    onOpenCreditDispute,
    onResolveCreditDispute,
    safeRankInfo,
    setActiveModal,
    openTrendStudioWithConfig,
    socialFeedCtrl,
    hubTab,
    setHubTab,
    setCentralFullPageView,
    hubSearchQuery,
    setHubSearchQuery,
    searchInputRef,
    showToast,
    openUserTrackSheet,
    openUserEntitySheet,
    openUserListenerSheet,
    closeAllAnalyticsSheets,
    handlePlayOrToggleSpecificTrack,
    activeTrackSheetData,
    activeEntitySheetData,
    activeUserSheetData,
    instantSearchResults,
    hasOpenAnalyticsSheet,
    enableAwardsCeremony,
  } = state;

  const [isTokenWalletOpen, setIsTokenWalletOpen] = useState(false);
  const [isRecurringRewardOpen, setIsRecurringRewardOpen] = useState(false);
  const [tokenBalanceRefreshKey, setTokenBalanceRefreshKey] = useState(0);
  const authUser = useAuthStore((s) => s.user);
  const isAdminSession = authUser?.role === 'ADMIN';

  useEffect(() => {
    scheduleIdlePrefetch('central-rankings', () => import('./CentralRankingsTab'));
  }, []);

  useEffect(() => {
    const handleBalanceUpdate = () => {
      setTokenBalanceRefreshKey((k) => k + 1);
    };
    window.addEventListener('drop:token-balance-updated', handleBalanceUpdate);
    return () => window.removeEventListener('drop:token-balance-updated', handleBalanceUpdate);
  }, []);

  const activeCampaigns = getSponsorCampaigns('ACTIVE');
  const availableMissionsCount = activeCampaigns.filter(
    (c) => !hasUserCompletedCampaign(currentUser?.id || 'usr-default', c.id)
  ).length;

  return (
    <motion.div
      variants={SUBTLE_ENTRANCE_VARIANTS}
      initial="hidden"
      animate="visible"
      className={isEmbeddedDesktopConsole
          ? 'w-full h-full rounded-[28px] bg-white/90 border border-white/85 shadow-[0_24px_64px_-14px_rgba(76,29,149,0.22)] backdrop-blur-2xl flex flex-col justify-between p-4 sm:p-5 overflow-hidden'
          : 'absolute inset-0 z-40 bg-white/92 backdrop-blur-2xl flex flex-col justify-between p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] sm:p-5 overflow-hidden'}
    >
      {/* En-tête de la Console "Central" */}
      <div className="flex items-center justify-between gap-2 shrink-0 pb-3 border-b border-[#E6DFFF]">
        <div className="flex items-center gap-2.5 min-w-0">
          <DropOfficialLogo className="h-[18px] w-auto shrink-0 max-w-[90px]" />
          <span className="hidden sm:inline text-sm sm:text-base font-extrabold text-[#120A2E] tracking-tight truncate">
            Central
          </span>
        </div>

        {/* Actions rapides épurées en haut de l'écran Central */}
        <div className="flex items-center gap-1.5 shrink-0">
          <ThemeModeToggleButton variant="icon" />
          {onOpenNotifications && (
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.94 }}
              transition={SPRING_SNAPPY}
              onClick={onOpenNotifications}
              aria-label={
                unreadNotificationsCount > 0
                  ? `Notifications (${unreadNotificationsCount} non lues)`
                  : 'Notifications'
              }
              className="relative w-11 h-11 rounded-full bg-white hover:bg-[#F2ECFF] border border-[#E6DFFF] flex items-center justify-center text-[#120A2E] shadow-sm cursor-pointer"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#681BFF] text-white text-[9.5px] font-mono font-extrabold tabular-nums flex items-center justify-center shadow-sm">
                  {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                </span>
              )}
            </motion.button>
          )}

          {onOpenSubscriptionCheckout && (
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.95 }}
              transition={SPRING_SNAPPY}
              onClick={onOpenSubscriptionCheckout}
              aria-label="Ouvrir les offres et abonnements DROP"
              title="Offres & Abonnements DROP"
              className="min-w-[40px] min-h-[40px] px-3 sm:px-3.5 py-1.5 rounded-full bg-[linear-gradient(135deg,#8B3DFF_0%,#681BFF_56%,#4F10E8_100%)] hover:brightness-110 text-white text-[11.5px] font-extrabold shadow-[0_6px_18px_-4px_rgba(104,27,255,0.52)] flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <Crown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Offres</span>
            </motion.button>
          )}

          <motion.button
            key={tokenBalanceRefreshKey}
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.95 }}
            transition={SPRING_SNAPPY}
            onClick={() => setIsTokenWalletOpen(true)}
            className="px-2.5 py-1.5 rounded-full bg-[#FEF6E4] hover:bg-[#FDEBC2] border border-[#F59E0B]/45 text-[#B45309] text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
            title="Mon Portefeuille de Jetons Sponsorisés"
          >
            <Coins className="w-3.5 h-3.5 shrink-0" />
            <span className="font-mono tabular-nums">{getOrCreateUserWallet(currentUser?.id || 'usr-default').availableBalanceTokens.toLocaleString()}</span>
          </motion.button>

          <RecurringRewardTriggerBadge
            userId={currentUser?.id || 'usr-default'}
            onClick={() => setIsRecurringRewardOpen(true)}
          />


          {/* Bouton Studio Admin strictement réservé aux sessions serveur authentifiées ADMIN */}
          {isAdminSession && (
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.95 }}
              transition={SPRING_SNAPPY}
              onClick={() => {
                setActiveModal('NONE');
                onOpenAdminStudio();
              }}
              aria-label="Ouvrir l'espace Studio Admin"
              className="min-w-[40px] min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-full bg-[#F2ECFF] hover:bg-[#E5DBFF] border border-[#D4C4FF] text-[#4C1D95] text-xs font-extrabold flex items-center justify-center gap-1.5"
              title="Ouvrir l'espace Studio Admin & BUGADA"
            >
              <Shield className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Admin</span>
            </motion.button>
          )}

          {!isEmbeddedDesktopConsole && (
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.95 }}
              transition={SPRING_SNAPPY}
              onClick={() => {
                closeAllAnalyticsSheets();
                setActiveModal('NONE');
              }}
              aria-label="Revenir au lecteur"
              title="Revenir au lecteur"
              className="min-w-[40px] min-h-[40px] px-2 sm:px-3 py-1.5 rounded-full bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#E6DFFF] text-xs font-semibold text-[#120A2E] flex items-center justify-center gap-1 shrink-0"
            >
              <span className="hidden sm:inline">Lecteur</span>
              <svg
                className="w-4 h-4 sm:w-3.5 sm:h-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
              </svg>
            </motion.button>
          )}
        </div>
      </div>

      {/* Zone Centrale Défilante */}
      <div className="flex-1 min-h-0 overflow-y-auto py-3 pr-0.5 flex flex-col gap-4">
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
              onRecommendTrack?.(
                tId,
                'Recommandé depuis la fiche analytique du titre',
                false
              );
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
            onToggleSubscribeArtist={(artName) => {
              onToggleSubscribeArtist?.(artName);
            }}
            onOpenEntityProfile={(name, role) => openUserEntitySheet(name, role)}
            onSelectTrackDetail={(tId) => openUserTrackSheet(tId)}
            onOpenEqModal={() => setActiveModal('EQ')}
            onOpenTrendStudio={() => {
              const sheetTrack = activeTrackSheetData.track;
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
          />
        ) : instantSearchResults ? (
          <CentralInstantSearchView state={state} />
        ) : (
          <>
            {hubTab === 'EXPLORER' && <CentralExplorerTab state={state} />}

            {hubTab === 'RANGS' && (
              <Suspense
                fallback={
                  <DelayedSkeletonFallback delayMs={80}>
                    <CentralRankingsSkeleton />
                  </DelayedSkeletonFallback>
                }
              >
                <LazyCentralRankingsTab state={state} />
              </Suspense>
            )}

            {hubTab === 'AWARDS' && (
              <Suspense
                fallback={
                  <DelayedSkeletonFallback delayMs={80}>
                    <CentralAwardsSkeleton />
                  </DelayedSkeletonFallback>
                }
              >
                <LazyCentralAwardsTab state={state} />
              </Suspense>
            )}

            {(hubTab === 'RECOS' || hubTab === 'ARTISTES' || hubTab === 'PROFIL') && (
              <Suspense
                fallback={
                  <DelayedSkeletonFallback delayMs={80}>
                    {hubTab === 'PROFIL' ? (
                      <CentralProfileSkeleton />
                    ) : hubTab === 'ARTISTES' ? (
                      <CentralArtistsSkeleton />
                    ) : (
                      <CentralFilSkeleton />
                    )}
                  </DelayedSkeletonFallback>
                }
              >
                <LazyCentralRecosAndArtistsTabs state={state} />
              </Suspense>
            )}

            {hubTab === 'MISSIONS' && (
              <Suspense
                fallback={
                  <DelayedSkeletonFallback delayMs={80}>
                    <CentralMissionsSkeleton />
                  </DelayedSkeletonFallback>
                }
              >
                <LazyCentralMissionsTab
                  currentUser={currentUser}
                  catalogue={state.catalogue}
                  onPlayOrToggleTrack={handlePlayOrToggleSpecificTrack}
                  onOpenWalletModal={() => setIsTokenWalletOpen(true)}
                  onCloseCentral={() => {
                    closeAllAnalyticsSheets();
                    setActiveModal('NONE');
                  }}
                />
              </Suspense>
            )}
          </>
        )}
      </div>

      {/* Pile Fixe en Bas : Mini-Lecteur (sur Mobile/Drawer) + Recherche Instantanée + Navigation */}
      <div className="pt-2.5 space-y-2.5 shrink-0 border-t border-[#E6DFFF]">
        {!isEmbeddedDesktopConsole && (
          <SynchronizedMiniPlayer
            currentTrack={currentTrack}
            currentTime={currentTime}
            isPlaying={isPlaying}
            isDropMode={isDropMode}
            rankInfo={safeRankInfo}
            onTogglePlay={onTogglePlay}
            onNavigateTrack={onNavigateTrack}
            onExpandPlayer={() => {
              closeAllAnalyticsSheets();
              setActiveModal('NONE');
            }}
            onOpenTrackSheet={() => openUserTrackSheet(currentTrack.id)}
            onOpenArtistProfile={() => openUserEntitySheet(currentTrack.artist, 'ARTIST')}
          />
        )}

        {/* Barre de Recherche Universelle (Titres, Artistes, Fonctionnalités, Profil, Réglages) */}
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-[#D97706] absolute left-3.5 pointer-events-none stroke-[2.4]" />
          <input
            ref={searchInputRef}
            type="text"
            value={hubSearchQuery}
            onChange={(e) => {
              if (hasOpenAnalyticsSheet) {
                closeAllAnalyticsSheets();
              }
              setHubSearchQuery(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && instantSearchResults?.actions?.[0]) {
                e.preventDefault();
                state.executeUniversalAction(instantSearchResults.actions[0].action.id);
              }
            }}
            placeholder="Tout rechercher : titres, artistes, favoris, avatar, égaliseur, PRO..."
            aria-label="Recherche universelle DROP"
            className="w-full pl-10 pr-24 py-2.5 rounded-2xl bg-[#F2EEFF] hover:bg-white focus:bg-[#F2EEFF] border border-[#DBD2FA] focus:border-[#681BFF] text-xs sm:text-sm text-[#120A2E] placeholder-[#7A829E]/75 focus:outline-none shadow-lg transition"
          />
          {hubSearchQuery.trim().length === 0 && (
            <kbd className="hidden sm:inline-flex items-center gap-0.5 absolute right-3 px-1.5 py-0.5 rounded-md bg-[#F2EEFF] border border-[#E6DFFF] text-[10px] font-mono text-[#5E6582] pointer-events-none">
              Ctrl K
            </kbd>
          )}
          {hubSearchQuery.trim().length > 0 && (
            <div className="absolute right-2.5 flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-full bg-[#FEF6E4] text-[#B45309] text-[10px] font-mono font-bold">
                {instantSearchResults?.totalCount ?? 0}
              </span>
              <button
                type="button"
                onClick={() => {
                  setHubSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                className="w-6 h-6 rounded-full bg-[#EAE2FF] hover:bg-white/25 text-[#120A2E] flex items-center justify-center transition"
                aria-label="Effacer la recherche"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Navigation Principale Central (Capsule Pill Glassmorphic conforme Uiverse.io mymiamo) */}
        <div className="pt-2 pb-1 flex justify-center w-full">
          <nav
            aria-label="Navigation principale Central"
            className="bottom-pill-menu"
          >
            {(
              [
                {
                  id: 'EXPLORER',
                  label: 'Explorer',
                  icon: <Compass className="w-5 h-5 stroke-[2]" />,
                },
                {
                  id: 'RANGS',
                  label: 'Classements',
                  icon: <ChartNoAxesColumn className="w-5 h-5 stroke-[2]" />,
                },
                {
                  id: 'MISSIONS' as const,
                  label: 'Missions',
                  icon: <Zap className="w-5 h-5 stroke-[2]" />,
                  badgeCount: availableMissionsCount,
                },
                ...(enableAwardsCeremony
                  ? [
                      {
                        id: 'AWARDS' as const,
                        label: 'Awards',
                        icon: <Trophy className="w-5 h-5 stroke-[2]" />,
                      },
                    ]
                  : []),
                {
                  id: 'RECOS',
                  label: 'React.',
                  icon: <ReactBrandMark className="w-5 h-5" />,
                },
                {
                  id: 'PROFIL',
                  label: 'Mon Profil',
                  icon: <UserRound className="w-5 h-5 stroke-[2]" />,
                },
              ] as const
            ).map((item) => {
              const isActive =
                hubTab === item.id &&
                !instantSearchResults &&
                !hasOpenAnalyticsSheet;
              const isGold = isActive && item.id === 'MISSIONS';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    closeAllAnalyticsSheets();
                    setCentralFullPageView(null);
                    setHubSearchQuery('');
                    setHubTab(item.id);
                    trackUserAppActivity({
                      category: 'NAVIGATION',
                      eventType: 'HUB_TAB_OPENED',
                      label: `Ouverture de l'onglet ${item.label}`,
                      screenName: item.label,
                      targetId: item.id,
                    });
                  }}
                  className={`bottom-pill-item ${
                    isActive ? (isGold ? 'active-gold' : 'active') : ''
                  }`}
                  aria-label={item.label}
                  title={item.label}
                >
                  <div className="relative flex items-center justify-center">
                    {item.icon}
                    {'badgeCount' in item && typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                      <span className="bottom-pill-badge absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#681BFF] text-white text-[8.5px] font-mono font-black tabular-nums flex items-center justify-center border border-[#080A0F]">
                        {item.badgeCount}
                      </span>
                    )}
                  </div>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {isTokenWalletOpen && (
        <Suspense
          fallback={
            <DelayedSkeletonFallback delayMs={80}>
              <ModalSheetSkeleton label="Ouverture du portefeuille jetons..." rows={3} />
            </DelayedSkeletonFallback>
          }
        >
          <LazyUserTokenWalletModal
            isOpen={true}
            onClose={() => setIsTokenWalletOpen(false)}
            userId={currentUser?.id || 'usr-default'}
            currentActivePass={subscriptionPass}
            onPassRedeemed={(newPass) => {
              if (onChangeSubscriptionPass) onChangeSubscriptionPass(newPass);
            }}
            onToast={showToast}
          />
        </Suspense>
      )}

      {isRecurringRewardOpen && (
        <Suspense
          fallback={
            <DelayedSkeletonFallback delayMs={80}>
              <ModalSheetSkeleton label="Ouverture des récompenses..." rows={3} />
            </DelayedSkeletonFallback>
          }
        >
          <LazyRecurringRewardModal
            isOpen={true}
            onClose={() => setIsRecurringRewardOpen(false)}
            userId={currentUser?.id || 'usr-default'}
            onToast={showToast}
          />
        </Suspense>
      )}
    </motion.div>
  );
};
