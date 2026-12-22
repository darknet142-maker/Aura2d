import React, { Suspense, lazy } from 'react';
import { AdminOverviewDashboard } from '../overview/AdminOverviewDashboard';
import { AdminPanelSkeleton, DelayedSkeletonFallback } from '../../../../shared/ui/DropSkeleton';
import type { AdminSpaceId } from '../../types/admin-spaces.types';
import type { AdminInboxCountsState } from '../../hooks/useAdminInboxCounts';
import type { ReturnTypeUseDropPlatformController } from '../../../listener/hooks/useDropPlatformController';

const LazyAdminModerationWorkspace = lazy(() =>
  import('../spaces/moderation/AdminModerationWorkspace').then((m) => ({
    default: m.AdminModerationWorkspace,
  }))
);
const LazyAdminCatalogWorkspace = lazy(() =>
  import('../spaces/catalog/AdminCatalogWorkspace').then((m) => ({
    default: m.AdminCatalogWorkspace,
  }))
);
const LazyAdminStudioWorkspace = lazy(() =>
  import('../spaces/studio/AdminStudioWorkspace').then((m) => ({
    default: m.AdminStudioWorkspace,
  }))
);
const LazyAdminListenersWorkspace = lazy(() =>
  import('../spaces/listeners/AdminListenersWorkspace').then((m) => ({
    default: m.AdminListenersWorkspace,
  }))
);
const LazyAdminPartnersWorkspace = lazy(() =>
  import('../spaces/partners/AdminPartnersWorkspace').then((m) => ({
    default: m.AdminPartnersWorkspace,
  }))
);
const LazyAdminFinanceWorkspace = lazy(() =>
  import('../spaces/finance/AdminFinanceWorkspace').then((m) => ({
    default: m.AdminFinanceWorkspace,
  }))
);
const LazyAdminAdsWorkspace = lazy(() =>
  import('../spaces/ads/AdminAdsWorkspace').then((m) => ({
    default: m.AdminAdsWorkspace,
  }))
);
const LazyAdminInfrastructureWorkspace = lazy(() =>
  import('../spaces/infrastructure/AdminInfrastructureWorkspace').then((m) => ({
    default: m.AdminInfrastructureWorkspace,
  }))
);
const LazyAdminSecurityWorkspace = lazy(() =>
  import('../spaces/security/AdminSecurityWorkspace').then((m) => ({
    default: m.AdminSecurityWorkspace,
  }))
);

export interface AdminSpaceContentRouterProps {
  currentSpaceId: AdminSpaceId;
  ctrl: ReturnTypeUseDropPlatformController;
  inbox: AdminInboxCountsState;
  onNavigateToSpace: (spaceId: AdminSpaceId) => void;
  onSelectTrack?: (trackId: string) => void;
  onSelectArtist?: (artistName: string) => void;
  onSelectUser?: (userId: string) => void;
}

export const AdminSpaceContentRouter: React.FC<AdminSpaceContentRouterProps> = ({
  currentSpaceId,
  ctrl,
  inbox,
  onNavigateToSpace,
  onSelectTrack,
  onSelectArtist,
  onSelectUser,
}) => {
  if (currentSpaceId === '00_OVERVIEW') {
    return (
      <AdminOverviewDashboard
        users={ctrl.users}
        tracks={ctrl.allTracksFlat}
        syncSnapshot={ctrl.syncSnapshot}
        inbox={inbox}
        isRealtimeConnected={ctrl.isRealtimeConnected}
        onNavigateToSpace={onNavigateToSpace}
        onSelectTrack={onSelectTrack}
      />
    );
  }

  return (
    <Suspense
      fallback={
        <DelayedSkeletonFallback delayMs={80}>
          <AdminPanelSkeleton label="Chargement de l’espace d’administration..." />
        </DelayedSkeletonFallback>
      }
    >
      {currentSpaceId === '01_MODERATION' ? (
        <LazyAdminModerationWorkspace ctrl={ctrl} />
      ) : currentSpaceId === '01_CATALOGUE' ? (
        <LazyAdminCatalogWorkspace
          ctrl={ctrl}
          onNavigateToSpace={onNavigateToSpace}
          onSelectTrack={onSelectTrack}
          onSelectArtist={onSelectArtist}
        />
      ) : currentSpaceId === '02_STUDIO' ? (
        <LazyAdminStudioWorkspace ctrl={ctrl} />
      ) : currentSpaceId === '03_LISTENERS' ? (
        <LazyAdminListenersWorkspace ctrl={ctrl} onSelectUser={onSelectUser} />
      ) : currentSpaceId === '04_PARTNERS' ? (
        <LazyAdminPartnersWorkspace ctrl={ctrl} />
      ) : currentSpaceId === '05_FINANCE' ? (
        <LazyAdminFinanceWorkspace ctrl={ctrl} onSelectTrack={onSelectTrack} />
      ) : currentSpaceId === '06_ADS' ? (
        <LazyAdminAdsWorkspace ctrl={ctrl} />
      ) : currentSpaceId === '07_INFRASTRUCTURE' ? (
        <LazyAdminInfrastructureWorkspace ctrl={ctrl} />
      ) : currentSpaceId === '08_SECURITY' ? (
        <LazyAdminSecurityWorkspace ctrl={ctrl} />
      ) : null}
    </Suspense>
  );
};
