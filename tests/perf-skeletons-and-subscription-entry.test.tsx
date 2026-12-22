import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import {
  AdminPanelSkeleton,
  AppScreenSkeleton,
  AuthPortalSkeleton,
  CardsGridSkeleton,
  CentralArtistsSkeleton,
  CentralAwardsSkeleton,
  CentralFilSkeleton,
  CentralMissionsSkeleton,
  CentralProfileSkeleton,
  CentralRankingsSkeleton,
  CentralTabSkeleton,
  ChatThreadSkeleton,
  FullscreenLyricsSkeleton,
  LegalDocumentSkeleton,
  ListRowsSkeleton,
  ModalSheetSkeleton,
  ProProfileModalSkeleton,
  RealtimeAnalyticsSkeleton,
  StudioPortalSkeleton,
  SubscriptionCardSkeleton,
} from '../src/shared/ui/DropSkeleton';
import { AuthPortalView } from '../src/features/listener/AuthPortalView';
import { useAuthStore } from '../src/features/auth/stores/useAuthStore';
import { PlayerHeader } from '../src/components/player/PlayerHeader';
import { PlayerMetadataBar } from '../src/components/player/PlayerMetadataBar';
import { usePlaybackClockStore } from '../src/features/player/stores/usePlaybackStores';
import { getTrackCertification } from '../src/utils/rankingEngine';
import { ListenerProfileView } from '../src/features/listener/profile/ListenerProfileView';

describe('Skeletons structurels, accès direct Abonnements & horloge sans re-render racine', () => {
  afterEach(() => {
    usePlaybackClockStore.setState({
      currentTime: 0,
      duration: 0,
      bufferedEnd: 0,
      clockVersion: 0,
    });
    vi.restoreAllMocks();
  });

  it('rend tous les squelettes structurels avec rôles accessibles dédiés', () => {
    const { rerender } = render(<AppScreenSkeleton label="Chargement lecteur DROP" />);
    expect(screen.getByRole('status', { name: /Chargement lecteur DROP/i })).toBeTruthy();

    rerender(<AuthPortalSkeleton label="Chargement authentification DROP" />);
    expect(screen.getByRole('status', { name: /Chargement authentification DROP/i })).toBeTruthy();

    rerender(<StudioPortalSkeleton label="Chargement Drop Business" />);
    expect(screen.getByRole('status', { name: /Chargement Drop Business/i })).toBeTruthy();

    rerender(<CentralTabSkeleton />);
    expect(screen.getByRole('status', { name: /Chargement de la section/i })).toBeTruthy();

    rerender(<AdminPanelSkeleton label="Chargement Admin DROP" />);
    expect(screen.getByRole('status', { name: /Chargement Admin DROP/i })).toBeTruthy();

    rerender(<CentralRankingsSkeleton />);
    expect(screen.getByRole('status', { name: /Chargement des classements/i })).toBeTruthy();

    rerender(<CentralAwardsSkeleton />);
    expect(screen.getByRole('status', { name: /Chargement des Awards/i })).toBeTruthy();

    rerender(<CentralFilSkeleton />);
    expect(screen.getByRole('status', { name: /Chargement de React/i })).toBeTruthy();

    rerender(<CentralMissionsSkeleton />);
    expect(screen.getByRole('status', { name: /Chargement des missions/i })).toBeTruthy();

    rerender(<CentralProfileSkeleton />);
    expect(screen.getByRole('status', { name: /Chargement du profil/i })).toBeTruthy();

    rerender(<CentralArtistsSkeleton />);
    expect(screen.getByRole('status', { name: /Chargement des artistes/i })).toBeTruthy();

    rerender(<LegalDocumentSkeleton />);
    expect(screen.getByRole('status', { name: /Chargement du document légal/i })).toBeTruthy();

    rerender(<ModalSheetSkeleton label="Chargement modale test" />);
    expect(screen.getByRole('status', { name: /Chargement modale test/i })).toBeTruthy();

    rerender(<SubscriptionCardSkeleton />);
    expect(screen.getByRole('status', { name: /Chargement des offres DROP/i })).toBeTruthy();

    rerender(<FullscreenLyricsSkeleton />);
    expect(screen.getByRole('status', { name: /Chargement des paroles/i })).toBeTruthy();

    rerender(<ListRowsSkeleton label="Chargement liste test" />);
    expect(screen.getByRole('status', { name: /Chargement liste test/i })).toBeTruthy();

    rerender(<CardsGridSkeleton label="Chargement grille test" />);
    expect(screen.getByRole('status', { name: /Chargement grille test/i })).toBeTruthy();

    rerender(<ChatThreadSkeleton />);
    expect(screen.getByRole('status', { name: /Chargement de la conversation/i })).toBeTruthy();

    rerender(<RealtimeAnalyticsSkeleton />);
    expect(screen.getByRole('status', { name: /Chargement de la télémétrie temps réel/i })).toBeTruthy();

    rerender(<ProProfileModalSkeleton />);
    expect(screen.getByRole('status', { name: /Chargement du profil professionnel/i })).toBeTruthy();
  });

  it('rend la nouvelle carte luxe d’authentification fidèle au visuel et son skeleton miroir en chargement', () => {
    useAuthStore.setState({
      status: 'guest',
      user: null,
      accessToken: null,
      errorMessage: null,
      isSubmitting: false,
    });

    const { container, rerender } = render(
      <AuthPortalView
        authMode="LOGIN"
        setAuthMode={vi.fn()}
        authName=""
        setAuthName={vi.fn()}
        authEmail=""
        setAuthEmail={vi.fn()}
        setUserPlan={vi.fn()}
        onQuickEnter={vi.fn()}
      />
    );

    expect(screen.getByText(/Connectez-vous/i)).toBeTruthy();
    expect(screen.getByText(/^univers$/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Continuer avec Google/i })).toBeTruthy();
    expect(screen.getByText(/Accès instantané/i)).toBeTruthy();
    expect(screen.getByText(/Playlists illimitées/i)).toBeTruthy();
    expect(screen.getByText(/Mode hors-ligne/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /S'inscrire avec Google/i })).toBeTruthy();
    expect(container.querySelector('img[src="/auth-hero-portrait.png"]')).toBeTruthy();

    useAuthStore.setState({ status: 'loading' });
    rerender(
      <AuthPortalView
        authMode="LOGIN"
        setAuthMode={vi.fn()}
        authName=""
        setAuthName={vi.fn()}
        authEmail=""
        setAuthEmail={vi.fn()}
        setUserPlan={vi.fn()}
        onQuickEnter={vi.fn()}
      />
    );
    expect(screen.getByRole('status', { name: /Vérification de votre session Google/i })).toBeTruthy();
  });

  it('expose un accès direct en 1 clic à la carte des abonnements depuis PlayerHeader et ListenerProfileView', () => {
    const onOpenSub = vi.fn();

    render(
      <PlayerHeader
        onOpenCentral={vi.fn()}
        onOpenQueue={vi.fn()}
        onOpenOptions={vi.fn()}
        onOpenSubscriptionCheckout={onOpenSub}
      />
    );

    const headerBtn = screen.getByRole('button', {
      name: /Ouvrir les offres et abonnements DROP/i,
    });
    fireEvent.click(headerBtn);
    expect(onOpenSub).toHaveBeenCalledTimes(1);

    const onOpenSubFromProfile = vi.fn();
    render(
      <MemoryRouter>
        <ListenerProfileView
          user={{
            id: 'u-1',
            name: 'Ghislain',
            email: 'admin@drop.ga',
            avatar: 'GH',
            role: 'ADMIN',
            joinedAt: '2026-01-01',
            totalLikes: 5,
            totalListenSeconds: 7200,
            totalValidatedPlays: 42,
            totalLoops: 10,
            trackStats: {},
          }}
          allTracksFlat={[]}
          currentTrackId="t-1"
          userPlaylists={[]}
          onCreatePlaylist={vi.fn()}
          onDeletePlaylist={vi.fn()}
          onToggleTrackInPlaylist={vi.fn()}
          likedTrackIds={{}}
          onToggleLike={vi.fn()}
          subscribedArtists={{}}
          onOpenEntityProfile={vi.fn()}
          onSelectTrackDetail={vi.fn()}
          onPlayOrToggleTrack={vi.fn()}
          onOpenSubscriptionCheckout={onOpenSubFromProfile}
          requestedTab="COMPTE"
        />
      </MemoryRouter>
    );

    const profileSubBtn = screen.getByRole('button', {
      name: /Ouvrir la carte des abonnements et jetons DROP/i,
    });
    fireEvent.click(profileSubBtn);
    expect(onOpenSubFromProfile).toHaveBeenCalledTimes(1);
  });

  it('met à jour le timer et le scrubber de PlayerMetadataBar via usePlaybackClockStore sans prop update', () => {
    const track = {
      id: 'trk-perf-1',
      title: 'Libreville Nights',
      artist: 'Koba Studio',
      album: 'Session 01',
      labelName: 'Mmedia Universe',
      lastActivityAgo: 'à l’instant',
      category: 'Afrobeat',
      cover: '',
      duration: 200,
      dropStart: 40,
      dropDuration: 30,
      realPlays: 120,
      realLikes: 15,
      realComments: 3,
      bpm: 112,
    };

    render(
      <PlayerMetadataBar
        currentTrack={track}
        currentTrackCert={getTrackCertification(120)}
        isPro={true}
        currentArtistSubscribed={false}
        currentArtistSubscribersCount={12}
        isCurrentRecommended={false}
        currentRecsCount={0}
        onOpenRecommendModal={vi.fn()}
        isCurrentLiked={false}
        onToggleLike={vi.fn()}
        onOpenTrackSheet={vi.fn()}
        onOpenArtistProfile={vi.fn()}
        safeRankInfo={{ rank: 1, delta: 0 }}
        isDropMode={false}
        currentTime={0}
        onSeek={vi.fn()}
        formatTime={(s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`}
        formatCompactPlays={(n) => String(n)}
        onToast={vi.fn()}
      />
    );

    expect(screen.getByText('0:00')).toBeTruthy();

    act(() => {
      usePlaybackClockStore.getState().setClock(65, 200);
    });

    expect(screen.getByText('1:05')).toBeTruthy();
    expect(screen.getByRole('slider').getAttribute('aria-valuenow')).toBe('65');
  });
});
