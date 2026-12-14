// @vitest-environment jsdom
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import { resetAuthStoreForTests } from '../server/services/authStore.service';
import { resetAuthRevocationsForTests } from '../server/middleware/auth';
import { resetSocialFeedServerForTests } from '../server/services/socialFeedServer.service';
import { useThemeStore } from '../src/shared/stores/useThemeStore';
import { ThemeModeToggleButton } from '../src/shared/ui/ThemeModeToggleButton';
import {
  buildReactSeriesCatalog,
  findSeriesBundleForPost,
} from '../src/features/social-feed/services/react-series.service';
import { FeedCollaborativeVideoPlayer } from '../src/features/social-feed/components/FeedCollaborativeVideoPlayer';
import { TrendStudioInAppPublishPanel } from '../src/features/social-feed/components/TrendStudioModeAndPublishBar';
import { DropTrendMagazineStudio } from '../src/components/DropTrendMagazineStudio';
import type { SocialFeedPost, SocialTargetSubject } from '../src/features/social-feed/types/social-feed.types';

const TARGET: SocialTargetSubject = {
  kind: 'TRACK',
  trackId: 'trk-tcham',
  entityName: 'Khlavap Mawa',
  title: 'Tcham 4 Rythm B',
  subtitle: 'Khlavap Mawa',
  genre: 'Ntcham',
  cover: '/cover-tcham.webp',
};

function makeVideoPost(overrides: Partial<SocialFeedPost>): SocialFeedPost {
  return {
    id: 'post-root-1',
    archetype: 'VIDEO_OPINION',
    authorId: 'u-author',
    authorName: 'Ghislain',
    authorHandle: '@ghislain',
    authorAvatar: 'GH',
    caption: 'Mon premier React sur ce son !',
    createdAtIso: '2026-12-15T00:00:00.000Z',
    createdAtLabel: 'À l’instant',
    lastBoostedAtIso: '2026-12-15T00:00:00.000Z',
    target: TARGET,
    captureMode: 'DROP_MUSIC_30S',
    videoIdbKey: 'vid-root-1',
    videoDurationSec: 30,
    likedByUserIds: [],
    dislikedByUserIds: [],
    reDroppedByUserIds: [],
    reDropRelays: [],
    comments: [],
    discoveriesCount: 0,
    discovererUserIds: [],
    discovererInitials: [],
    totalPointsGenerated: 0,
    ...overrides,
  };
}

describe('Mode Sombre/Clair, Caméra 1:1 cadrée, Passage en Série & Réponses Vidéo dans le même lecteur', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useThemeStore.getState().setTheme('light');
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    resetSocialFeedServerForTests();
  });

  it('bascule proprement entre Mode Clair et Mode Sombre et persiste le choix dans localStorage', () => {
    render(<ThemeModeToggleButton variant="pill" />);
    const btn = screen.getByTestId('theme-mode-toggle-pill');

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(btn.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(btn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(window.localStorage.getItem('drop_theme_mode_v1')).toBe('dark');
    expect(btn.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(btn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(window.localStorage.getItem('drop_theme_mode_v1')).toBe('light');
  });

  it('rattache automatiquement un React simple transformé en série et les réponses vidéo communautaires dans un même bundle + API', async () => {
    const standaloneRoot = makeVideoPost({
      id: 'post-single-root',
      series: undefined,
    });
    const authorEp2 = makeVideoPost({
      id: 'post-author-ep2',
      videoIdbKey: 'vid-ep2',
      createdAtIso: '2026-12-15T00:05:00.000Z',
      series: {
        seriesId: 'thread-post-single-root',
        seriesTitle: 'Série Tcham 4 Rythm B',
        episodeNumber: 2,
        plannedTotalEpisodes: 3,
        contributionType: 'AUTHOR_EPISODE',
        rootPostId: 'post-single-root',
      },
    });
    const communityReply = makeVideoPost({
      id: 'post-reply-amina',
      authorId: 'u-amina',
      authorName: 'Amina',
      authorHandle: '@amina',
      authorAvatar: 'AM',
      caption: 'Je réponds en vidéo : le refrain est fou !',
      videoIdbKey: 'vid-reply-amina',
      createdAtIso: '2026-12-15T00:10:00.000Z',
      series: {
        seriesId: 'thread-post-single-root',
        seriesTitle: 'Série Tcham 4 Rythm B',
        episodeNumber: 3,
        contributionType: 'COMMUNITY_REPLY',
        rootPostId: 'post-single-root',
        replyToAuthorName: 'Ghislain',
      },
    });

    const catalog = buildReactSeriesCatalog([standaloneRoot, authorEp2, communityReply]);
    expect(catalog).toHaveLength(1);
    const bundle = findSeriesBundleForPost(standaloneRoot, catalog);
    expect(bundle).not.toBeNull();
    expect(bundle!.episodes.map((e) => e.id)).toEqual([
      'post-single-root',
      'post-author-ep2',
      'post-reply-amina',
    ]);
    expect(bundle!.communityRepliesCount).toBe(1);
    expect(bundle!.nextEpisodeNumber).toBe(3);

    // Vérification de la persistance côté API Express
    const app = createDropApiApp();
    const reg = await request(app).post('/api/auth/register').send({
      email: 'collab-reply@drop.test',
      password: 'Password123!',
      displayName: 'Amina',
    });
    const token = reg.body.accessToken as string;

    const replyRes = await request(app)
      .post('/api/feed/posts')
      .set('Authorization', `Bearer ${token}`)
      .send({
        post: {
          archetype: 'VIDEO_OPINION',
          caption: 'Ma réponse vidéo communautaire',
          videoDurationSec: 25,
          target: TARGET,
          series: {
            seriesId: 'thread-post-single-root',
            seriesTitle: 'Série Tcham 4 Rythm B',
            episodeNumber: 2,
            contributionType: 'COMMUNITY_REPLY',
            rootPostId: 'post-single-root',
            replyToAuthorName: 'Ghislain',
          },
        },
      });
    expect(replyRes.status).toBe(201);
    expect(replyRes.body.post.series.contributionType).toBe('COMMUNITY_REPLY');
    expect(replyRes.body.post.series.rootPostId).toBe('post-single-root');
    expect(replyRes.body.post.series.replyToAuthorName).toBe('Ghislain');
  });

  it('permet de naviguer entre épisodes auteur et réponses vidéo communautaires dans le même lecteur collaboratif', () => {
    const ep1 = makeVideoPost({ id: 'clip-1', videoIdbKey: 'v1' });
    const reply = makeVideoPost({
      id: 'clip-2',
      authorId: 'u-amina',
      authorName: 'Amina',
      authorHandle: '@amina',
      authorAvatar: 'AM',
      videoIdbKey: 'v2',
      series: {
        seriesId: 'thread-clip-1',
        seriesTitle: 'Série Tcham 4 Rythm B',
        episodeNumber: 2,
        contributionType: 'COMMUNITY_REPLY',
        rootPostId: 'clip-1',
        replyToAuthorName: 'Ghislain',
      },
    });

    const onAddFollowUp = vi.fn();
    const onReplyVideo = vi.fn();

    render(
      <FeedCollaborativeVideoPlayer
        clips={[ep1, reply]}
        rootAuthorId="u-author"
        currentUserId="u-author"
        canAddAuthorEpisode={true}
        nextAuthorEpisodeNumber={2}
        onBeforePlay={vi.fn()}
        onOpenAuthorProfile={vi.fn()}
        onAddAuthorFollowUp={onAddFollowUp}
        onReplyWithVideo={onReplyVideo}
      />
    );

    expect(screen.getByTestId('collab-player-active-role-badge').textContent).toContain('Ép. 1');

    // Bascule vers la réponse vidéo de la communauté dans le même lecteur
    fireEvent.click(screen.getByTestId('collab-clip-chip-1'));
    expect(screen.getByTestId('collab-player-active-role-badge').textContent).toContain('Réponse vidéo');

    // Boutons d'action directe
    fireEvent.click(screen.getByTestId('feed-upgrade-to-series-btn'));
    expect(onAddFollowUp).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('feed-reply-video-in-player-btn'));
    expect(onReplyVideo).toHaveBeenCalledTimes(1);
  });

  it('propose le passage assisté en série en 1 clic et affiche la bannière collaborative pour une réponse vidéo', () => {
    const onPublish = vi.fn().mockResolvedValue(true);
    const { rerender } = render(
      <TrendStudioInAppPublishPanel
        activeTarget={TARGET}
        captureMode="DROP_MUSIC_30S"
        durationSec={30}
        currentUserId="u-author"
        onPublishToDrop={onPublish}
      />
    );

    fireEvent.click(screen.getByTestId('studio-upgrade-single-to-series-btn'));
    expect(onPublish).toHaveBeenCalledWith(
      expect.objectContaining({
        continueNextEpisode: true,
        publishToFeed: true,
        series: expect.objectContaining({
          episodeNumber: 1,
          contributionType: 'AUTHOR_EPISODE',
        }),
      })
    );

    const onReplyPublish = vi.fn().mockResolvedValue(true);
    rerender(
      <TrendStudioInAppPublishPanel
        key="reply"
        activeTarget={TARGET}
        captureMode="DROP_MUSIC_30S"
        durationSec={20}
        currentUserId="u-amina"
        activeSeriesContext={{
          seriesId: 'thread-post-root',
          seriesTitle: 'Série Tcham 4 Rythm B',
          nextEpisodeNumber: 2,
          contributionType: 'COMMUNITY_REPLY',
          rootPostId: 'post-root',
          replyToAuthorName: 'Ghislain',
        }}
        onPublishToDrop={onReplyPublish}
      />
    );

    expect(screen.getByTestId('studio-community-reply-banner')).toBeTruthy();
    fireEvent.click(screen.getByTestId('studio-publish-react-primary-btn'));
    expect(onReplyPublish).toHaveBeenCalledWith(
      expect.objectContaining({
        series: expect.objectContaining({
          contributionType: 'COMMUNITY_REPLY',
          rootPostId: 'post-root',
        }),
      })
    );
  });

  it('cadre strictement la caméra React. dans son conteneur carré 1:1 (jamais en plein écran)', () => {
    render(
      <DropTrendMagazineStudio
        track={{
          id: 'trk-tcham',
          title: 'Tcham 4 Rythm B',
          artist: 'Khlavap Mawa',
          album: 'Single',
          category: 'Ntcham',
          labelName: 'DROP',
          beatmakerName: 'Prod',
          soundEngineerName: 'Mix',
          audioCodec: 'OPUS',
          cover: '/cover.webp',
          ambientPrimary: '#681BFF',
          ambientSecondary: '#FFC15E',
          duration: 180,
          dropStart: 40,
          dropDuration: 30,
          bpm: 126,
          synthNotes: [220, 330],
          realPlays: 10,
          lastActivityAgo: '1m',
          totalListenSeconds: 300,
          listenSessions: 5,
          avgRetentionPct: 90,
          algoPoints: 10,
          likesCount: 2,
          loopPlaysCount: 1,
          longevityDays: 1,
          consecutiveLoops: 0,
          baselineRank: 1,
        }}
        isOpen={true}
        onClose={vi.fn()}
        onPauseMainPlayer={vi.fn()}
      />
    );

    const frame = screen.getByTestId('studio-square-capture-frame');
    expect(frame.className).toContain('aspect-square');
    expect(frame.className).not.toContain('inset-0');
  });
});
