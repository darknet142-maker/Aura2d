import React, { useState, useEffect } from 'react';
import { AdminSidebar } from './AdminSidebar';
import { AdminHeader } from './AdminHeader';
import { AdminSpaceContentRouter } from './AdminSpaceContentRouter';
import { AdminCommandPaletteModal } from './AdminCommandPaletteModal';
import { AdminTrackDrilldownView } from '../drilldowns/AdminTrackDrilldownView';
import { AdminArtistDrilldownView } from '../drilldowns/AdminArtistDrilldownView';
import { AdminConsumerUserDrilldownView } from '../drilldowns/AdminConsumerUserDrilldownView';
import { ADMIN_SPACES_REGISTRY, type AdminSpaceId } from '../../types/admin-spaces.types';
import { useAdminInboxCounts } from '../../hooks/useAdminInboxCounts';
import type { UseAdminNavigationHistoryReturn } from '../../hooks/useAdminNavigationHistory';
import type { ReturnTypeUseDropPlatformController } from '../../../listener/hooks/useDropPlatformController';
import type { ConsumerAnalyticsData } from '../drilldowns/drilldown.types';
import type { Track, UserTrackStat } from '../../../../shared/types/domain.types';

export interface AdminStudio2LayoutProps {
  ctrl: ReturnTypeUseDropPlatformController;
  nav: UseAdminNavigationHistoryReturn;
}

export const AdminStudio2Layout: React.FC<AdminStudio2LayoutProps> = ({
  ctrl, nav,
}) => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  const inbox = useAdminInboxCounts(ctrl);

  const currentSpaceId: AdminSpaceId = nav.activeSpaceId;
  const currentSpace =
    ADMIN_SPACES_REGISTRY.find((s) => s.id === currentSpaceId) || ADMIN_SPACES_REGISTRY[0];

  // Raccourci global Ctrl+K / Cmd+K pour la palette de commandes + Escape pour fermer le drawer mobile
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
      } else if (e.key === 'Escape' && mobileSidebarOpen) {
        setMobileSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSidebarOpen]);

  // Synchronisation réactive bidirectionnelle : nav.current pilote les identifiants sélectionnés
  useEffect(() => {
    if (nav.current.type === 'USER_DRILLDOWN') {
      if (ctrl.selectedConsumerUserId !== nav.current.userId) {
        ctrl.setSelectedConsumerUserId(nav.current.userId);
      }
    } else if (nav.current.type === 'TRACK_DRILLDOWN') {
      if (ctrl.selectedTrackId !== nav.current.trackId) {
        ctrl.setSelectedTrackId(nav.current.trackId);
      }
    } else if (nav.current.type === 'ARTIST_DRILLDOWN') {
      if (ctrl.selectedArtistName !== nav.current.artistName) {
        ctrl.setSelectedArtistName(nav.current.artistName);
      }
    } else if (nav.current.type === 'SPACE') {
      if (ctrl.selectedTrackId) ctrl.setSelectedTrackId(null);
      if (ctrl.selectedArtistName) ctrl.setSelectedArtistName(null);
      if (ctrl.selectedConsumerUserId) ctrl.setSelectedConsumerUserId(null);
    }
  }, [nav.current]);

  const handleSelectTrack = (tid: string) => {
    ctrl.setSelectedTrackId(tid);
    nav.navigateToTrack(tid, tid, nav.activeSpaceId);
  };

  const handleSelectArtist = (artistName: string) => {
    ctrl.setSelectedArtistName(artistName);
    nav.navigateToArtist(artistName, artistName, nav.activeSpaceId);
  };

  const handleSelectUser = (uid: string) => {
    ctrl.setSelectedConsumerUserId(uid);
    nav.navigateToUser(uid, uid, nav.activeSpaceId);
  };

  const currentNav = nav.current;

  // Résolution résiliente immédiate pour éviter tout drop à zéro au retour arrière
  const resolvedUser = ctrl.selectedConsumerUser || (
    currentNav.type === 'USER_DRILLDOWN'
      ? ctrl.users.find((u) => u.id === currentNav.userId) || null
      : null
  );

  const resolvedTrackDetail = ctrl.selectedTrackDetail || (
    currentNav.type === 'TRACK_DRILLDOWN'
      ? (() => {
          const tr = ctrl.allTracksFlat.find((t) => t.id === currentNav.trackId);
          if (!tr) return null;
          const alb = ctrl.catalogue.find((a) => a.tracks.some((x) => x.id === tr.id)) || ctrl.catalogue[0];
          return {
            track: tr,
            album: alb,
            albumIndex: 0,
            trackIndex: 0,
            rankInfo: ctrl.trackRankMap[tr.id] || { rank: 1, delta: 0 },
          };
        })()
      : null
  );

  const resolvedArtistAnalytics = ctrl.selectedArtistAnalytics || (
    currentNav.type === 'ARTIST_DRILLDOWN'
      ? (() => {
          const tracks = ctrl.allTracksFlat.filter((t) => t.artist === currentNav.artistName);
          const first = tracks[0];
          return {
            artistName: currentNav.artistName,
            primaryCategory: first?.category || 'Hip-Hop Broadcast',
            cover: first?.cover,
            artworkType: first?.artworkType,
            tracks,
            totalPlays: tracks.reduce((sum, t) => sum + (t.realPlays || 0), 0),
            totalLoops: tracks.reduce((sum, t) => sum + (t.consecutiveLoops || 0), 0),
            totalLikes: tracks.reduce((sum, t) => sum + (t.likesCount || 0), 0),
            totalListenSeconds: tracks.reduce((sum, t) => sum + (t.totalListenSeconds || 0), 0),
            avgRetention: tracks.length > 0
              ? Number(
                  (
                    tracks.reduce((sum, t) => sum + (t.avgRetentionPct || 0), 0) / tracks.length
                  ).toFixed(1)
                )
              : 0,
            studioTeam: {
              labels: [],
              beatmakers: [],
              engineers: [],
              lyricists: [],
            },
            topListeners: [],
          };
        })()
      : null
  );

  const resolvedConsumerAnalytics: ConsumerAnalyticsData = ctrl.consumerAnalytics || {
    byListenTime: Object.values(resolvedUser?.trackStats || {}).map((stat) => ({
      stat,
      track: ctrl.allTracksFlat.find((t) => t.id === stat.trackId) || ctrl.allTracksFlat[0],
    })).filter((x): x is { stat: UserTrackStat; track: Track } => Boolean(x.track)),
    topLoopedItem: null,
    favoriteGenres: [],
  };

  const handleSelectSpace = (s: AdminSpaceId) => {
    ctrl.setSelectedTrackId(null);
    ctrl.setSelectedArtistName(null);
    ctrl.setSelectedConsumerUserId(null);
    nav.navigate({ type: 'SPACE', spaceId: s });
    setMobileSidebarOpen(false);
  };

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#080A0F] text-[#F8FAFC]">
      {/* Barre latérale Desktop */}
      <div className="hidden md:flex h-full shrink-0">
        <AdminSidebar
          currentSpaceId={currentSpaceId}
          onSelectSpace={handleSelectSpace}
          isRealtimeConnected={ctrl.isRealtimeConnected}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed((v) => !v)}
          inboxCountsBySpace={inbox.bySpace}
          inboxTooltipsBySpace={inbox.tooltipsBySpace}
          totalPending={inbox.totalPending}
        />
      </div>

      {/* Tiroir de navigation Mobile */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu Administration"
        >
          <button
            type="button"
            aria-label="Fermer le menu Administration"
            onClick={() => setMobileSidebarOpen(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm cursor-default"
          />
          <div className="relative z-10 h-full shrink-0">
            <AdminSidebar
              currentSpaceId={currentSpaceId}
              onSelectSpace={handleSelectSpace}
              isRealtimeConnected={ctrl.isRealtimeConnected}
              isCollapsed={false}
              onToggleCollapse={() => setMobileSidebarOpen(false)}
              onCloseMobileDrawer={() => setMobileSidebarOpen(false)}
              inboxCountsBySpace={inbox.bySpace}
              inboxTooltipsBySpace={inbox.tooltipsBySpace}
              totalPending={inbox.totalPending}
            />
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden">
        <AdminHeader
          currentSpace={currentSpace}
          subSection={nav.current.type !== 'SPACE' ? nav.current.label : undefined}
          isRealtimeConnected={ctrl.isRealtimeConnected}
          lastAdminSavedAt={ctrl.lastAdminSavedAt}
          isSavingAdmin={ctrl.isSavingAdmin}
          onSaveAndSyncAll={ctrl.handleSaveAndSyncAllAdmin}
          onExitToPlayer={() => ctrl.setAppView('PLAYER')}
          onToggleMobileSidebar={() => setMobileSidebarOpen(true)}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          totalPending={inbox.totalPending}
          canGoBack={nav.canGoBack}
          previousLabel={nav.previousLabel}
          onGoBack={() => {
            nav.goBack();
          }}
        />

        <main className="flex-1 p-3.5 sm:p-5 overflow-y-auto min-w-0">
          {nav.current.type === 'TRACK_DRILLDOWN' && resolvedTrackDetail ? (
            <AdminTrackDrilldownView
              selectedTrackDetail={resolvedTrackDetail}
              onClose={() => {
                nav.goBack();
              }}
              onSelectArtist={handleSelectArtist}
              onPlayTrackInPlayer={(detail) => {
                ctrl.finalizeListeningSessionOnZap();
                ctrl.setAlbumIdx(detail.albumIndex);
                ctrl.setTrackIdx(detail.trackIndex);
                ctrl.setIsDropMode(false);
                ctrl.seekAllEngines(0);
                ctrl.setIsPlaying(true);
                ctrl.setAppView('PLAYER');
              }}
              onEditTrack={(editing) => ctrl.setEditingTrack(editing)}
              onDeleteTrack={ctrl.handleDeleteTrack}
            />
          ) : nav.current.type === 'ARTIST_DRILLDOWN' && resolvedArtistAnalytics ? (
            <AdminArtistDrilldownView
              selectedArtistAnalytics={resolvedArtistAnalytics}
              artistSubscribers={ctrl.artistSubscribers}
              subscribedArtists={ctrl.subscribedArtists}
              onToggleSubscribeArtist={ctrl.handleToggleSubscribeArtist}
              royaltyLedger={ctrl.royaltyLedger}
              royaltySettings={ctrl.royaltyLedgerState.settings}
              trackRankMap={ctrl.trackRankMap}
              onClose={() => {
                nav.goBack();
              }}
              onSelectTrack={handleSelectTrack}
              onSelectConsumerUser={handleSelectUser}
            />
          ) : nav.current.type === 'USER_DRILLDOWN' && resolvedUser ? (
            <AdminConsumerUserDrilldownView
              selectedConsumerUser={resolvedUser}
              consumerAnalytics={resolvedConsumerAnalytics}
              users={ctrl.users}
              trackRankMap={ctrl.trackRankMap}
              initialTab={currentNav.type === 'USER_DRILLDOWN' ? currentNav.userTab || 'SYNTHESE' : 'SYNTHESE'}
              onTabChange={(t) => nav.updateCurrentSubTab(t)}
              onClose={() => {
                nav.goBack();
              }}
              onSelectTrack={handleSelectTrack}
              onUserDeleted={(deletedUserId) => {
                ctrl.setUsers((prev) => prev.filter((u) => u.id !== deletedUserId));
                ctrl.setSelectedConsumerUserId(null);
                nav.goBack();
              }}
              onToast={(msg) => ctrl.pushNotification('Auditeur 360°', msg, 'COMMUNITY')}
            />
          ) : (
            <AdminSpaceContentRouter
              currentSpaceId={currentSpaceId}
              ctrl={ctrl}
              inbox={inbox}
              onNavigateToSpace={(s) => {
                ctrl.setSelectedTrackId(null);
                ctrl.setSelectedArtistName(null);
                ctrl.setSelectedConsumerUserId(null);
                nav.navigateToSpace(s);
              }}
              onSelectTrack={handleSelectTrack}
              onSelectArtist={handleSelectArtist}
              onSelectUser={handleSelectUser}
            />
          )}
        </main>
      </div>

      <AdminCommandPaletteModal
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        inbox={inbox}
        users={ctrl.users}
        tracks={ctrl.allTracksFlat}
        onNavigateToSpace={handleSelectSpace}
        onSelectUser={handleSelectUser}
        onSelectTrack={handleSelectTrack}
      />
    </div>
  );
};
