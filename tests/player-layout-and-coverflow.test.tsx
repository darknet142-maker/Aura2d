import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PlayerCoverFlow } from '../src/components/player/PlayerCoverFlow';
import { PlayerMetadataBar } from '../src/components/player/PlayerMetadataBar';
import { getTrackCertification } from '../src/utils/rankingEngine';
import type { PlayerAlbumNode, PlayerTrackItem } from '../src/components/player/types';

function makeTrack(id: string, title: string, overrides: Partial<PlayerTrackItem> = {}): PlayerTrackItem {
  return {
    id,
    title,
    artist: 'Khavap Mawa',
    featuringArtists: ['Lova'],
    album: 'Famous Tape',
    category: 'Beats & Instrumentales',
    labelName: 'Famous Records Island',
    beatmakerName: 'ISAMKB',
    isInstrumental: true,
    cover: '',
    artworkType: 'creative_yellow',
    duration: 188,
    dropStart: 120,
    dropDuration: 24,
    bpm: 122,
    realPlays: 4200,
    lastActivityAgo: '2h',
    recommendationsCount: 3,
    ...overrides,
  };
}

describe('Carrousel 3D Apple Depth Map & Zéro chevauchement', () => {
  it('rend le mode hero sans stickers superposés ni texte MASTER BROADCAST, avec indicateur sous la pochette et interactions clavier/clic', () => {
    const tracks = Array.from({ length: 8 }, (_, idx) =>
      makeTrack(`trk-${idx + 1}`, `Tcham ${idx + 1}`)
    );
    const catalogue: PlayerAlbumNode[] = [
      {
        id: 'alb-1',
        albumTitle: 'Famous Tape',
        artist: 'Khavap Mawa',
        category: 'Beats & Instrumentales',
        year: '2026',
        tracks,
      },
    ];

    const onSelectAlbumIndex = vi.fn();
    const onOpenActiveTrackSheet = vi.fn();

    const { container } = render(
      <PlayerCoverFlow
        catalogue={catalogue}
        albumIdx={0}
        trackIdx={0}
        currentTrack={tracks[0]}
        isPlaying={true}
        onNavigateAlbum={vi.fn()}
        onSelectAlbumIndex={onSelectAlbumIndex}
        onNavigateTrack={vi.fn()}
        onSelectTrackIndex={vi.fn()}
        onOpenActiveTrackSheet={onOpenActiveTrackSheet}
        onToast={vi.fn()}
      />
    );

    // Zéro sticker ni texte redondant sur la pochette hero
    expect(screen.queryByText(/Fiche & Crédits/i)).toBeNull();
    expect(screen.queryByText(/MASTER BROADCAST/i)).toBeNull();
    expect(screen.queryByText(/^HD$/)).toBeNull();

    // Couches Apple Depth Map 3D présentes
    expect(container.querySelector('.carousel-stage-container')).not.toBeNull();
    expect(container.querySelector('.cover-depth-ambient.is-playing')).not.toBeNull();
    expect(container.querySelector('.cover-depth-reflection')).not.toBeNull();
    expect(container.querySelector('.cover-depth-glare')).not.toBeNull();
    expect(container.querySelector('.cover-depth-bg')).not.toBeNull();
    expect(container.querySelector('.cover-depth-fg')).not.toBeNull();

    // Zéro compteur "1 / 8" ni "2 / 15" sous la pochette
    expect(screen.queryByTestId('carousel-position-indicator')).toBeNull();
    expect(screen.queryByText('1 / 8')).toBeNull();

    // Interactions clavier du carrousel (sans forcer startFullPlay afin de respecter le mode Drop)
    const stage = screen.getByLabelText(/Pochette active : Tcham 1 par Khavap Mawa/i);
    fireEvent.keyDown(stage, { key: 'ArrowRight' });
    expect(onSelectAlbumIndex).toHaveBeenCalledWith(0, 1);

    fireEvent.keyDown(stage, { key: 'Enter' });
    expect(onOpenActiveTrackSheet).toHaveBeenCalledTimes(1);

    // Clic sur la pochette active -> Fiche du titre
    const activeCard = screen.getByTitle(/Inspecter « Tcham 1 »/i);
    fireEvent.click(activeCard);
    expect(onOpenActiveTrackSheet).toHaveBeenCalledTimes(2);

    // Clic sur la pochette adjacente -> Lecture de la piste adjacente (mode Drop respecté)
    const nextCard = screen.getByTitle(/Écouter « Tcham 2 »/i);
    fireEvent.click(nextCard);
    expect(onSelectAlbumIndex).toHaveBeenLastCalledWith(0, 1);
  });

  it('affiche des points cliquables sous la pochette pour les projets de 2 à 6 pistes', () => {
    const tracks = [makeTrack('t-a', 'Intro'), makeTrack('t-b', 'Outro')];
    const catalogue: PlayerAlbumNode[] = [
      {
        id: 'ep-1',
        albumTitle: 'Mini EP',
        artist: 'Khavap Mawa',
        category: 'Beats & Instrumentales',
        year: '2026',
        tracks,
      },
    ];
    const onSelectTrackIndex = vi.fn();

    render(
      <PlayerCoverFlow
        catalogue={catalogue}
        albumIdx={0}
        trackIdx={0}
        currentTrack={tracks[0]}
        isPlaying={false}
        onNavigateAlbum={vi.fn()}
        onSelectAlbumIndex={vi.fn()}
        onNavigateTrack={vi.fn()}
        onSelectTrackIndex={onSelectTrackIndex}
      />
    );

    const secondDot = screen.getByLabelText('Piste 2: Outro');
    fireEvent.click(secondDot);
    expect(onSelectTrackIndex).toHaveBeenCalledWith(1);
  });
});

describe('PlayerMetadataBar épuré & interactions complètes', () => {
  it('déclenche chaque action attendue sans badges redondants ni surcharge visuelle', () => {
    const track = makeTrack('t-meta', 'Tcham 4 rhythm (4)');
    const cert = getTrackCertification(track.realPlays, 84, track.id);

    const onOpenTrackSheet = vi.fn();
    const onOpenArtistProfile = vi.fn();
    const onOpenEntityProfile = vi.fn();
    const onToggleSubscribeArtist = vi.fn();
    const onOpenRecommendModal = vi.fn();
    const onToggleLike = vi.fn();
    const onSeek = vi.fn();
    const onToast = vi.fn();

    render(
      <PlayerMetadataBar
        currentTrack={track}
        currentTrackCert={cert}
        isPro={false}
        currentArtistSubscribed={false}
        currentArtistSubscribersCount={140}
        onToggleSubscribeArtist={onToggleSubscribeArtist}
        isCurrentRecommended={false}
        currentRecsCount={0}
        onOpenRecommendModal={onOpenRecommendModal}
        isCurrentLiked={false}
        onToggleLike={onToggleLike}
        onOpenTrackSheet={onOpenTrackSheet}
        onOpenArtistProfile={onOpenArtistProfile}
        onOpenEntityProfile={onOpenEntityProfile}
        safeRankInfo={{ rank: 1, delta: 2 }}
        isDropMode={false}
        currentTime={10}
        onSeek={onSeek}
        formatTime={(s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`}
        formatCompactPlays={(n) => String(n)}
        onToast={onToast}
        activeMission={{ rewardPerMission: 25, isCompleted: false }}
      />
    );

    // Anciennes puces redondantes supprimées
    expect(screen.queryByText(/Crédits & Split/i)).toBeNull();
    expect(screen.queryByText(/122 BPM/)).toBeNull();

    // Titre & bouton Info -> Fiche du titre
    fireEvent.click(screen.getByTitle(/Inspecter la fiche analytique/i));
    fireEvent.click(screen.getByLabelText('Fiche, crédits et analyse du titre'));
    expect(onOpenTrackSheet).toHaveBeenCalledTimes(2);

    // Artiste, Suivi, Featuring, Beatmaker & Label
    fireEvent.click(screen.getByText('Khavap Mawa'));
    expect(onOpenArtistProfile).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByLabelText('S’abonner à Khavap Mawa'));
    expect(onToggleSubscribeArtist).toHaveBeenCalledWith('Khavap Mawa');

    fireEvent.click(screen.getByText('Lova'));
    expect(onOpenEntityProfile).toHaveBeenCalledWith('Lova', 'ARTIST');

    fireEvent.click(screen.getByText('Prod. ISAMKB'));
    expect(onOpenEntityProfile).toHaveBeenCalledWith('ISAMKB', 'BEATMAKER');

    fireEvent.click(screen.getByText('Famous Records Island'));
    expect(onOpenEntityProfile).toHaveBeenCalledWith('Famous Records Island', 'LABEL');

    // Compteurs réels toujours visibles sur le lecteur (écoutes, likes, partages)
    expect(screen.getByTestId('player-plays-counter').textContent).toMatch(/4200\s*écoutes/i);
    expect(screen.getByTestId('player-likes-counter').textContent).toBe('0');
    expect(screen.getByTestId('player-shares-counter').textContent).toBe('0');

    // Partage, Favori, Cue DROP & Scrubber clavier
    fireEvent.click(screen.getByLabelText('Partager ou recommander ce titre'));
    expect(onOpenRecommendModal).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByLabelText('Ajouter aux favoris'));
    expect(onToggleLike).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('DROP 2:00'));
    expect(onSeek).toHaveBeenCalledWith(120);

    const scrubber = screen.getByRole('slider', { name: /Progression du titre/i });
    fireEvent.keyDown(scrubber, { key: 'ArrowRight' });
    expect(onSeek).toHaveBeenCalledWith(15);
  });
});
