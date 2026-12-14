// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  MAX_REACT_SERIES_EPISODES,
  ReactPublishedSuccessScreen,
  ReactStudioEditorToolbar,
  ReactStudioSeriesDrawer,
  ReactStudioTrackAndTopicModal,
  StudioBroadcastDeckBar,
  TrendStudioInAppPublishPanel,
  type SocialTargetSubject,
} from '../src/features/social-feed';

const TRACK_A: SocialTargetSubject = {
  kind: 'TRACK',
  trackId: 'trk-mon-ambiance',
  entityName: 'ChoRéA',
  title: 'Mon Ambiance',
  subtitle: 'ChoRéA',
  genre: 'Afro',
  cover: '/cover-a.webp',
};

const TRACK_B: SocialTargetSubject = {
  kind: 'TRACK',
  trackId: 'trk-ensemble',
  entityName: 'Koba',
  title: 'Ensemble',
  subtitle: 'Koba',
  genre: 'Rap',
  cover: '/cover-b.webp',
};

describe('Refonte complète « React. » — Publication React seul, 4 modes Audio, Séries 5 ép. max, Éditeur & Partage', () => {
  it('permet de publier UNIQUEMENT dans React (publishToFeed=true, publishToStatus=false), React+Statut ou Statut seul', async () => {
    const onPublish = vi.fn().mockResolvedValue(true);

    const { rerender } = render(
      <TrendStudioInAppPublishPanel
        activeTarget={TRACK_A}
        captureMode="DROP_MUSIC_30S"
        durationSec={30}
        currentUserId="usr-1"
        onPublishToDrop={onPublish}
      />
    );

    // Par défaut : "React uniquement" sélectionné
    const reactOnlyRadio = screen.getByTestId('studio-dest-react-only');
    expect(reactOnlyRadio.getAttribute('aria-checked')).toBe('true');

    fireEvent.click(screen.getByTestId('studio-publish-react-primary-btn'));
    expect(onPublish).toHaveBeenCalledTimes(1);
    expect(onPublish.mock.calls[0][0]).toMatchObject({
      publishToFeed: true,
      publishToStatus: false,
      destination: 'REACT_ONLY',
    });

    // Test destination "React + Statut 4h"
    const onPublishBoth = vi.fn().mockResolvedValue(true);
    rerender(
      <TrendStudioInAppPublishPanel
        key="both"
        activeTarget={TRACK_A}
        captureMode="DROP_MUSIC_30S"
        durationSec={30}
        currentUserId="usr-1"
        onPublishToDrop={onPublishBoth}
      />
    );
    fireEvent.click(screen.getByTestId('studio-dest-react-and-status'));
    fireEvent.click(screen.getByTestId('studio-publish-react-primary-btn'));
    expect(onPublishBoth).toHaveBeenCalledTimes(1);
    expect(onPublishBoth.mock.calls[0][0]).toMatchObject({
      publishToFeed: true,
      publishToStatus: true,
      destination: 'REACT_AND_STATUS',
    });

    // Test destination "Statut 4h seul"
    const onPublishStatus = vi.fn().mockResolvedValue(true);
    rerender(
      <TrendStudioInAppPublishPanel
        key="status"
        activeTarget={TRACK_A}
        captureMode="DROP_MUSIC_30S"
        durationSec={30}
        currentUserId="usr-1"
        onPublishToDrop={onPublishStatus}
      />
    );
    fireEvent.click(screen.getByTestId('studio-dest-status-only'));
    fireEvent.click(screen.getByTestId('studio-publish-react-primary-btn'));
    expect(onPublishStatus).toHaveBeenCalledTimes(1);
    expect(onPublishStatus.mock.calls[0][0]).toMatchObject({
      publishToFeed: false,
      publishToStatus: true,
      destination: 'STATUS_ONLY',
    });
  });

  it('propose les 4 réglages audio exacts (Radio, Doux, Fort, Manuel) et révèle les curseurs Voix/Musique en mode Manuel', () => {
    const onChangeDuck = vi.fn();
    const onVoiceGain = vi.fn();
    const onMusicGain = vi.fn();

    const baseTelemetry = {
      voiceLevel01: 0.4,
      musicLevel01: 0.5,
      isVoiceDucking: false,
      musicReductionDb: 0,
      isMusicPlaying: false,
      isMicMuted: false,
      micAvailable: true,
      musicAvailable: true,
      musicPositionSec: 0,
      duckPreset: 'OFF' as const,
    };

    render(
      <StudioBroadcastDeckBar
        captureMode="DROP_MUSIC_30S"
        isRecording={false}
        trackTitle="Mon Ambiance"
        startWithMusicPlaying={false}
        onChangeStartWithMusicPlaying={vi.fn()}
        duckPreset="OFF"
        onChangeDuckPreset={onChangeDuck}
        manualVoiceGainPct={110}
        manualMusicGainPct={75}
        onChangeManualVoiceGainPct={onVoiceGain}
        onChangeManualMusicGainPct={onMusicGain}
        telemetry={baseTelemetry}
        onToggleLiveMusic={vi.fn()}
        onCueDrop={vi.fn()}
        onToggleMicMute={vi.fn()}
      />
    );

    expect(screen.getByTestId('studio-audio-preset-RADIO').textContent).toContain('Radio');
    expect(screen.getByTestId('studio-audio-preset-SOFT').textContent).toContain('Doux');
    expect(screen.getByTestId('studio-audio-preset-STRONG').textContent).toContain('Fort');
    expect(screen.getByTestId('studio-audio-preset-OFF').textContent).toContain('Manuel');

    expect(screen.getByTestId('studio-manual-mix-panel')).toBeTruthy();
    fireEvent.change(screen.getByTestId('studio-manual-voice-slider'), { target: { value: '130' } });
    expect(onVoiceGain).toHaveBeenCalledWith(130);

    fireEvent.change(screen.getByTestId('studio-manual-music-slider'), { target: { value: '60' } });
    expect(onMusicGain).toHaveBeenCalledWith(60);

    fireEvent.click(screen.getByTestId('studio-audio-preset-STRONG'));
    expect(onChangeDuck).toHaveBeenCalledWith('STRONG');
  });

  it('permet de rechercher un morceau OU de créer un Sujet libre dans ReactStudioTrackAndTopicModal', () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();

    render(
      <ReactStudioTrackAndTopicModal
        isOpen={true}
        onClose={onClose}
        selectedTarget={TRACK_A}
        availableTargets={[TRACK_A, TRACK_B]}
        onSelectTarget={onSelect}
      />
    );

    // Recherche morceau
    fireEvent.change(screen.getByTestId('react-track-search-input'), { target: { value: 'Ensemble' } });
    expect(screen.queryByTestId('react-track-option-trk-mon-ambiance')).toBeNull();
    expect(screen.getByTestId('react-track-option-trk-ensemble')).toBeTruthy();

    // Bascule Sujet libre
    fireEvent.click(screen.getByTestId('react-picker-tab-topic'));
    fireEvent.change(screen.getByTestId('react-topic-title-input'), {
      target: { value: 'Top 3 des albums africains 2026' },
    });
    fireEvent.click(screen.getByTestId('react-topic-confirm-btn'));

    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'TOPIC',
        title: 'Top 3 des albums africains 2026',
      })
    );
  });

  it('gère les React en série jusqu’à 5 épisodes max dans ReactStudioSeriesDrawer', () => {
    const onChangePlanned = vi.fn();
    const onToggle = vi.fn();

    render(
      <ReactStudioSeriesDrawer
        isOpen={true}
        onClose={vi.fn()}
        seriesEnabled={true}
        onToggleSeriesEnabled={onToggle}
        activeSeriesContext={null}
        existingCreatorSeries={[]}
        seriesTitle="Mon décryptage"
        onChangeSeriesTitle={vi.fn()}
        plannedEpisodes={3}
        onChangePlannedEpisodes={onChangePlanned}
        currentEpisodeNumber={1}
        currentEpisodeRecorded={true}
        onSelectExistingSeries={vi.fn()}
      />
    );

    expect(MAX_REACT_SERIES_EPISODES).toBe(5);
    expect(screen.getByTestId('react-series-slot-1')).toBeTruthy();
    expect(screen.getByTestId('react-series-slot-5')).toBeTruthy();

    fireEvent.click(screen.getByTestId('react-series-add-episode-btn'));
    expect(onChangePlanned).toHaveBeenCalledWith(4);
  });

  it('permet d’éditer Texte, Stickers et d’afficher l’écran « React publié ! » avec Partager & Voir mon React', () => {
    const onText = vi.fn();
    const onSticker = vi.fn();

    render(
      <ReactStudioEditorToolbar
        totalDuration={30}
        trimStartSec={0}
        trimEndSec={30}
        onChangeTrim={vi.fn()}
        onPreviewSeek={vi.fn()}
        previewVolume={1}
        onChangePreviewVolume={vi.fn()}
        textOverlay={null}
        onChangeTextOverlay={onText}
        stickers={[]}
        onToggleSticker={onSticker}
        onClearStickers={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('react-editor-tool-text'));
    fireEvent.change(screen.getByTestId('react-editor-text-input'), {
      target: { value: 'Incroyable ce refrain !' },
    });
    expect(onText).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'Incroyable ce refrain !' })
    );

    const onShare = vi.fn();
    const onView = vi.fn();
    render(
      <ReactPublishedSuccessScreen
        trackTitle="Mon Ambiance"
        destination="REACT_ONLY"
        shareUrl="https://aura2d.vercel.app/?track=trk-mon-ambiance"
        onSharePrimary={onShare}
        onSocialShare={vi.fn()}
        onDownloadLocal={vi.fn()}
        onViewPublishedReact={onView}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByTestId('react-published-success-screen')).toBeTruthy();
    expect(screen.getByTestId('react-published-destination-badge').textContent).toContain(
      'Publié uniquement dans React'
    );
    fireEvent.click(screen.getByTestId('react-published-share-btn'));
    expect(onShare).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('react-published-view-btn'));
    expect(onView).toHaveBeenCalledTimes(1);
  });
});
