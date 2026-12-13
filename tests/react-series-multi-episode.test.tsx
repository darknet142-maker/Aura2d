// @vitest-environment jsdom
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import { resetAuthStoreForTests } from '../server/services/authStore.service';
import { resetAuthRevocationsForTests } from '../server/middleware/auth';
import { resetSocialFeedServerForTests } from '../server/services/socialFeedServer.service';
import {
  buildReactSeriesCatalog,
  listCreatorOwnSeries,
} from '../src/features/social-feed/services/react-series.service';
import { TrendStudioInAppPublishPanel } from '../src/features/social-feed/components/TrendStudioModeAndPublishBar';
import { ReactSeriesBingeViewerModal } from '../src/features/social-feed/components/ReactSeriesBingeViewerModal';
import type { SocialFeedPost, SocialTargetSubject } from '../src/features/social-feed/types/social-feed.types';

const TEST_TARGET: SocialTargetSubject = {
  kind: 'TRACK',
  trackId: 'trk-akaleze',
  entityName: 'ChoRéA',
  title: 'AKALEZE',
  subtitle: 'Trad/moderne',
  genre: 'Afro',
  cover: '/cover.webp',
};

function makeSeriesPost(epNum: number, id: string, createdIso: string): SocialFeedPost {
  return {
    id,
    archetype: 'VIDEO_OPINION',
    authorId: 'u-creator',
    authorName: 'Ghislain',
    authorHandle: '@ghislain',
    authorAvatar: 'GH',
    caption: `Épisode ${epNum} de mon décryptage`,
    createdAtIso: createdIso,
    createdAtLabel: 'À l’instant',
    lastBoostedAtIso: createdIso,
    target: TEST_TARGET,
    captureMode: 'DROP_MUSIC_30S',
    videoDurationSec: 30,
    series: {
      seriesId: 'ser-akaleze-01',
      seriesTitle: 'Décryptage AKALEZE',
      episodeNumber: epNum,
      plannedTotalEpisodes: 3,
      episodeTitle: epNum === 1 ? 'L’intro qui choque' : 'Le Drop final',
    },
    likedByUserIds: [],
    dislikedByUserIds: [],
    reDroppedByUserIds: [],
    reDropRelays: [],
    comments: [],
    discoveriesCount: 0,
    discovererUserIds: [],
    discovererInitials: [],
    totalPointsGenerated: 0,
  };
}

describe('DROP Séries Réact (Multi-épisodes 30s) — Backend, Regroupement, Studio & Lecteur Enchaîné', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    resetSocialFeedServerForTests();
  });

  it('persiste les épisodes d’une Série Réact côté serveur et renvoie les métadonnées sur GET /api/feed/posts', async () => {
    const app = createDropApiApp();
    const reg = await request(app).post('/api/auth/register').send({
      email: 'series-creator@drop.test',
      password: 'Password123!',
      displayName: 'Creator Series',
    });
    expect(reg.status).toBe(201);
    const token = reg.body.accessToken as string;

    const ep1Res = await request(app)
      .post('/api/feed/posts')
      .set('Authorization', `Bearer ${token}`)
      .send({
        post: {
          archetype: 'VIDEO_OPINION',
          caption: 'Partie 1 : on écoute l’intro',
          videoDurationSec: 30,
          target: TEST_TARGET,
          series: {
            seriesId: 'ser-test-1',
            seriesTitle: 'Analyse AKALEZE',
            episodeNumber: 1,
            plannedTotalEpisodes: 3,
            episodeTitle: 'L’intro',
          },
        },
      });
    expect(ep1Res.status).toBe(201);
    expect(ep1Res.body.post.series.seriesId).toBe('ser-test-1');
    expect(ep1Res.body.post.series.episodeNumber).toBe(1);

    const ep2Res = await request(app)
      .post('/api/feed/posts')
      .set('Authorization', `Bearer ${token}`)
      .send({
        post: {
          archetype: 'VIDEO_OPINION',
          caption: 'Partie 2 : le Drop',
          videoDurationSec: 28,
          target: TEST_TARGET,
          series: {
            seriesId: 'ser-test-1',
            seriesTitle: 'Analyse AKALEZE',
            episodeNumber: 2,
            plannedTotalEpisodes: 3,
            episodeTitle: 'Le Drop',
          },
        },
      });
    expect(ep2Res.status).toBe(201);
    expect(ep2Res.body.post.series.episodeNumber).toBe(2);

    const feedRes = await request(app).get('/api/feed/posts');
    expect(feedRes.status).toBe(200);
    const seriesPosts = (feedRes.body.posts as SocialFeedPost[]).filter(
      (p) => p.series?.seriesId === 'ser-test-1'
    );
    expect(seriesPosts).toHaveLength(2);
  });

  it('trie les épisodes par numéro, calcule le prochain épisode et reprend exactement sur le 1er épisode non vu', () => {
    const ep2 = makeSeriesPost(2, 'p-ep-2', '2026-12-13T09:10:00.000Z');
    const ep1 = makeSeriesPost(1, 'p-ep-1', '2026-12-13T09:05:00.000Z');

    // En entrée volontairement dans le désordre [ep2, ep1] + ep1 déjà vu
    const catalog = buildReactSeriesCatalog([ep2, ep1], ['p-ep-1'], ['ser-akaleze-01']);
    expect(catalog).toHaveLength(1);

    const s = catalog[0];
    expect(s.episodes.map((e) => e.id)).toEqual(['p-ep-1', 'p-ep-2']);
    expect(s.totalPublished).toBe(2);
    expect(s.plannedTotal).toBe(3);
    expect(s.nextEpisodeNumber).toBe(3);
    expect(s.watchedCount).toBe(1);
    expect(s.resumeEpisodeIndex).toBe(1); // Reprend sur Ép. 2 !
    expect(s.isFollowed).toBe(true);

    const own = listCreatorOwnSeries([ep2, ep1], 'u-creator');
    expect(own).toHaveLength(1);
    expect(own[0].nextEpisodeNumber).toBe(3);
  });

  it('permet d’activer le Mode Série dans le Studio et d’enchaîner directement sur Ép. 2', async () => {
    const onPublish = vi.fn().mockResolvedValue(true);

    render(
      <TrendStudioInAppPublishPanel
        activeTarget={TEST_TARGET}
        captureMode="DROP_MUSIC_30S"
        durationSec={30}
        currentUserId="u-creator"
        onPublishToDrop={onPublish}
      />
    );

    fireEvent.click(screen.getByTestId('studio-series-mode-toggle'));
    expect(screen.getByTestId('studio-series-config-panel')).toBeTruthy();
    expect(screen.getByTestId('studio-series-episode-badge').textContent).toContain('ÉP. 1 / 3');

    fireEvent.click(screen.getByTestId('studio-publish-and-next-episode-btn'));
    expect(onPublish).toHaveBeenCalledTimes(1);
    const arg = onPublish.mock.calls[0][0];
    expect(arg.continueNextEpisode).toBe(true);
    expect(arg.publishToFeed).toBe(true);
    expect(arg.series.episodeNumber).toBe(1);
    expect(arg.series.plannedTotalEpisodes).toBe(3);
  });

  it('navigue entre les épisodes dans ReactSeriesBingeViewerModal, marque Vu et propose Tourner Ép. 3 à l’auteur', () => {
    const ep1 = makeSeriesPost(1, 'p-ep-1', '2026-12-13T09:05:00.000Z');
    const ep2 = makeSeriesPost(2, 'p-ep-2', '2026-12-13T09:10:00.000Z');
    const [bundle] = buildReactSeriesCatalog([ep1, ep2], [], []);

    const onMarkWatched = vi.fn();
    const onToggleFollow = vi.fn();
    const onRecordNext = vi.fn();

    render(
      <ReactSeriesBingeViewerModal
        series={bundle}
        initialEpisodeIndex={0}
        currentUserId="u-creator"
        watchedEpisodeIds={[]}
        onClose={vi.fn()}
        onMarkEpisodeWatched={onMarkWatched}
        onToggleFollowSeries={onToggleFollow}
        onToggleLikeEpisode={vi.fn()}
        onOpenComments={vi.fn()}
        onReportEpisode={vi.fn()}
        onOpenAuthorProfile={vi.fn()}
        onRecordNextEpisode={onRecordNext}
      />
    );

    expect(onMarkWatched).toHaveBeenCalledWith('p-ep-1');
    expect(screen.getByTestId('series-episode-row-1')).toBeTruthy();
    expect(screen.getByTestId('series-episode-row-2')).toBeTruthy();

    // Passer à l'épisode 2
    fireEvent.click(screen.getByTestId('series-viewer-next-btn'));
    expect(onMarkWatched).toHaveBeenCalledWith('p-ep-2');

    // Suivre la série
    fireEvent.click(screen.getByTestId('series-viewer-follow-btn'));
    expect(onToggleFollow).toHaveBeenCalledWith('ser-akaleze-01', 'Décryptage AKALEZE');

    // L'auteur peut tourner l'épisode 3 directement
    fireEvent.click(screen.getByTestId('series-viewer-add-next-episode-btn'));
    expect(onRecordNext).toHaveBeenCalledWith(
      'DROP_MUSIC_30S',
      TEST_TARGET,
      expect.objectContaining({
        seriesId: 'ser-akaleze-01',
        nextEpisodeNumber: 3,
      })
    );
  });
});
