import React, { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import {
  getUserPlaylistsFromCloud,
  syncUserPlaylistsToCloud,
} from '../src/services/cloud/catalogueAndEntitiesCloud.service';
import { ListenerProfileView } from '../src/features/listener/profile/ListenerProfileView';
import { AuthPortalView } from '../src/features/listener/AuthPortalView';
import { useDropPlatformController } from '../src/features/listener/hooks/useDropPlatformController';
import { useAuthStore } from '../src/features/auth/stores/useAuthStore';
import { REAL_CATALOGUE_SEED } from '../src/services/cloud/realCatalogueSeed';
import App from '../src/App';
import type {
  AnalyticsAppUser,
  AnalyticsTrackItem,
  UserPlaylist,
} from '../src/components/ReusableAnalyticsSheets';

const DEMO_USER: AnalyticsAppUser = {
  id: 'usr-ux-1',
  name: 'Auditeur Test',
  email: 'auditeur@gmail.com',
  role: 'USER',
  joinedAt: '2026-12-01T10:00:00.000Z',
  avatar: 'AT',
  totalLikes: 1,
  totalListenSeconds: 1800,
  totalValidatedPlays: 6,
  totalLoops: 1,
  trackStats: {},
};

const DEMO_TRACKS: {
  track: AnalyticsTrackItem;
  albumIndex: number;
  trackIndex: number;
}[] = [
  {
    albumIndex: 0,
    trackIndex: 0,
    track: {
      id: 'trk-alpha',
      title: 'Ntcham Libreville',
      artist: 'Khavap Mawa',
      album: 'Session 241',
      category: 'NTCHAM',
      labelName: 'Famous Records Island',
      beatmakerName: 'ISAMKB',
      soundEngineerName: 'Studio Drop',
      cover: '',
      duration: 195,
      dropStart: 48,
      dropDuration: 30,
      bpm: 112,
      realPlays: 450,
      lastActivityAgo: '2m',
      totalListenSeconds: 18000,
      listenSessions: 120,
      avgRetentionPct: 82,
      algoPoints: 140,
      likesCount: 95,
      loopPlaysCount: 14,
      consecutiveLoops: 2,
      baselineRank: 1,
    },
  },
  {
    albumIndex: 0,
    trackIndex: 1,
    track: {
      id: 'trk-beta',
      title: 'Nuit sur le Komo',
      artist: 'Emma’a',
      album: 'Session 241',
      category: 'AFROBEATS',
      labelName: 'Famous Records Island',
      beatmakerName: 'ISAMKB',
      soundEngineerName: 'Studio Drop',
      cover: '',
      duration: 210,
      dropStart: 54,
      dropDuration: 30,
      bpm: 104,
      realPlays: 310,
      lastActivityAgo: '5m',
      totalListenSeconds: 12400,
      listenSessions: 88,
      avgRetentionPct: 79,
      algoPoints: 112,
      likesCount: 74,
      loopPlaysCount: 9,
      consecutiveLoops: 1,
      baselineRank: 2,
    },
  },
];

const StatefulProfileHarness: React.FC<{ initialPlaylists?: UserPlaylist[] }> = ({
  initialPlaylists = [],
}) => {
  const [playlists, setPlaylists] = useState<UserPlaylist[]>(initialPlaylists);

  const handleCreate = (name: string, colorTheme = '#DE1B34', initialTrackId?: string) => {
    const id = `pl-test-${playlists.length + 1}`;
    const created: UserPlaylist = {
      id,
      name,
      colorTheme,
      iconType: 'sparkle',
      trackIds: initialTrackId ? [initialTrackId] : [],
      createdAt: '2026',
    };
    setPlaylists((prev) => [created, ...prev]);
    return id;
  };

  const handleDelete = (id: string) => {
    setPlaylists((prev) => prev.filter((p) => p.id !== id));
  };

  const handleToggleTrack = (playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        const exists = pl.trackIds.includes(trackId);
        return {
          ...pl,
          trackIds: exists
            ? pl.trackIds.filter((id) => id !== trackId)
            : [...pl.trackIds, trackId],
        };
      })
    );
  };

  return (
    <MemoryRouter>
      <ListenerProfileView
        user={DEMO_USER}
        allTracksFlat={DEMO_TRACKS}
        currentTrackId="trk-alpha"
        userPlaylists={playlists}
        onCreatePlaylist={handleCreate}
        onDeletePlaylist={handleDelete}
        onToggleTrackInPlaylist={handleToggleTrack}
        likedTrackIds={{ 'trk-alpha': true }}
        onToggleLike={() => {}}
        subscribedArtists={{}}
        onOpenEntityProfile={() => {}}
        onSelectTrackDetail={() => {}}
        onPlayOrToggleTrack={() => {}}
      />
    </MemoryRouter>
  );
};

describe('Persistance playlists, création/ajout facile, zone sensible & Auth redesign', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useAuthStore.setState({
      status: 'guest',
      user: null,
      accessToken: null,
      effectivePlanId: 'FREE',
      tokenBalance: 0,
      errorMessage: null,
      isSubmitting: false,
    });
  });

  it('persiste réellement un tableau vide [] après suppression de toutes les playlists sans ressusciter les défauts', async () => {
    await syncUserPlaylistsToCloud(
      [
        {
          id: 'pl-1',
          name: 'Hits Gabon 241',
          colorTheme: '#e11d38',
          trackIds: ['trk-alpha'],
        },
      ],
      'usr-persist-test'
    );

    // Suppression de toutes les playlists -> [] doit être enregistré et relu tel quel
    await syncUserPlaylistsToCloud([], 'usr-persist-test');
    expect(window.localStorage.getItem('drop_user_playlists_v1')).toBe('[]');

    const reloaded = await getUserPlaylistsFromCloud('usr-persist-test');
    expect(reloaded).toEqual([]);
  }, 15000);

  it('permet de créer une playlist, y ajouter puis retirer une chanson en 1 clic dans Mon Profil', () => {
    render(<StatefulProfileHarness />);

    fireEvent.click(screen.getByRole('button', { name: /Playlists \(0\)/i }));
    const nameInput = screen.getByPlaceholderText(/Nom de votre nouvelle playlist/i);
    fireEvent.change(nameInput, { target: { value: 'Soirée Libreville' } });
    fireEvent.click(screen.getByRole('button', { name: /^Créer$/i }));

    // La playlist créée s'ouvre immédiatement avec le sélecteur de chansons
    expect(screen.getByText('Soirée Libreville')).toBeTruthy();
    expect(screen.getByText(/Ajouter des chansons à « Soirée Libreville »/i)).toBeTruthy();

    // Filtrer et ajouter "Nuit sur le Komo"
    const searchInput = screen.getByLabelText(/Rechercher une chanson à ajouter à Soirée Libreville/i);
    fireEvent.change(searchInput, { target: { value: 'Komo' } });
    const addButtons = screen.getAllByRole('button', { name: /^Ajouter$/i });
    fireEvent.click(addButtons[addButtons.length - 1]);

    // Compteur mis à jour à 1 titre + bouton "Ajouté"
    expect(screen.getByText('1 titre')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Ajouté$/i })).toBeTruthy();

    // Retirer le morceau de la playlist
    fireEvent.click(
      screen.getByRole('button', { name: /Retirer Nuit sur le Komo de Soirée Libreville/i })
    );
    expect(screen.getByText('0 titre')).toBeTruthy();
  });

  it('permet d’ajouter un titre favori directement à une playlist via le bouton rapide', () => {
    render(
      <StatefulProfileHarness
        initialPlaylists={[
          {
            id: 'pl-chill',
            name: 'Chill +241',
            colorTheme: '#0EA5E9',
            iconType: 'moon',
            trackIds: [],
            createdAt: '2026',
          },
        ]}
      />
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Ajouter Ntcham Libreville à une playlist/i })
    );
    fireEvent.click(screen.getByRole('button', { name: /Chill \+241/i }));

    // Vérifier dans l'onglet Playlists que le titre a bien été ajouté
    fireEvent.click(screen.getByRole('button', { name: /Playlists \(1\)/i }));
    expect(screen.getByText('1 titre')).toBeTruthy();
  });

  it('rend la page d’authentification Google rayonnante avec le visuel dame au casque SANS aucun contournement invité', () => {
    const onQuickEnter = vi.fn();
    const { container } = render(
      <AuthPortalView
        authMode="LOGIN"
        setAuthMode={() => {}}
        authName=""
        setAuthName={() => {}}
        authEmail=""
        setAuthEmail={() => {}}
        setUserPlan={() => {}}
        catalogue={REAL_CATALOGUE_SEED}
        onQuickEnter={onQuickEnter}
      />
    );

    const backdropImg = container.querySelector('img[src="/auth-hero-drop.jpg"]');
    expect(backdropImg).not.toBeNull();
    const cardPortraitImg = container.querySelector('img[src="/auth-hero-portrait.png"]');
    expect(cardPortraitImg).not.toBeNull();
    expect(screen.getByText(/Connectez-vous/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Continuer avec Google/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /S'inscrire avec Google/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Tester le lecteur/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /sans compte/i })).toBeNull();
    expect(screen.getByText(/Accès instantané/i)).toBeTruthy();
    expect(screen.getByText(/Playlists illimitées/i)).toBeTruthy();
    expect(screen.getByText(/Mode hors-ligne/i)).toBeTruthy();
  });

  it('verrouille strictement l’accès à l’application tant que non authentifié et redirige sur /auth après déconnexion', async () => {
    window.matchMedia = (query: string) =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList;

    const LocationProbe: React.FC = () => {
      const loc = useLocation();
      return <output data-testid="current-path">{loc.pathname}</output>;
    };

    useAuthStore.setState({
      status: 'guest',
      user: null,
      accessToken: null,
      hydrateSession: async () => {},
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MotionConfig reducedMotion="user">
          <MemoryRouter initialEntries={['/']}>
            <LocationProbe />
            <App />
          </MemoryRouter>
        </MotionConfig>
      </QueryClientProvider>
    );

    // Sans authentification, redirection forcée sur /auth et portail Google affiché (aucun accès lecteur)
    expect(await screen.findByRole('button', { name: /Continuer avec Google/i })).toBeTruthy();
    expect(screen.getByTestId('current-path').textContent).toBe('/auth');
    expect(screen.queryByLabelText(/Commandes de lecture/i)).toBeNull();

    // Une fois authentifié + onboarding complété (sans longue absence >= 48h), accès direct au lecteur
    await act(async () => {
      useAuthStore.setState({
        status: 'authenticated',
        user: {
          id: 'usr-auth-ok',
          email: 'membre@gmail.com',
          displayName: 'Membre Drop',
          username: 'membre_drop',
          avatarUrl: 'preset:vinyl-ruby',
          onboardingCompleted: true,
          accountStatus: 'ACTIVE',
          role: 'LISTENER',
        },
        accessToken: 'v1.token',
      });
    });

    expect(await screen.findByLabelText(/Commandes de lecture/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Entrer sur la scène Drop/i })).toBeNull();

    await act(async () => {
      await useAuthStore.getState().logout();
    });

    expect(await screen.findByRole('button', { name: /Continuer avec Google/i })).toBeTruthy();
    expect(screen.getByTestId('current-path').textContent).toBe('/auth');
  });

  it('lance le Drop en boucle aperçu hors-stream puis passe en lecture entière dès 0:00 au clic sur Play', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      user: {
        id: 'usr-drop-play',
        email: 'drop@gmail.com',
        displayName: 'Drop Fan',
        username: 'drop_fan',
        avatarUrl: 'preset:vinyl-ruby',
        onboardingCompleted: true,
        accountStatus: 'ACTIVE',
        role: 'LISTENER',
      },
      accessToken: 'v1.token',
    });

    const { result } = renderHook(() => useDropPlatformController());

    // Activer la vue PLAYER (simule l'entrée authentifiée dans l'app)
    await act(async () => {
      result.current.setAppView('PLAYER');
    });

    // Le Drop s'est lancé automatiquement en mode aperçu (isDropMode=true, currentTime=dropStart, hors stream)
    expect(result.current.isDropMode).toBe(true);
    expect(result.current.isPlaying).toBe(true);
    expect(result.current.currentTime).toBe(result.current.currentTrack.dropStart);
    expect(result.current.lastEcgValidationMsg).toContain('hors stream');

    // Au clic sur Play central -> sortie du mode Drop, lecture entière depuis 0:00 !
    await act(async () => {
      result.current.handleCentralPlayToggle();
    });

    expect(result.current.isDropMode).toBe(false);
    expect(result.current.isPlaying).toBe(true);
    expect(result.current.currentTime).toBe(0);

    // Un second clic sur Play/Pause met en pause la lecture entière sans retourner au Drop
    await act(async () => {
      result.current.handleCentralPlayToggle();
    });

    expect(result.current.isDropMode).toBe(false);
    expect(result.current.isPlaying).toBe(false);
  });
});
