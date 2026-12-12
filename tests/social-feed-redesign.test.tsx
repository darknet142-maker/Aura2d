import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  buildSeedSocialPosts,
  buildSeedUserStatuses,
  createManualFeedPost,
  mutateCommentToggleLike,
  mutatePostAddComment,
  mutatePostToggleDislike,
  mutatePostToggleLike,
  FeedPostCard,
  FeedInlineComposer,
  RecoCommentsDrawer,
  StatusFullscreenViewerModal,
  type SocialTargetSubject,
  type UserStatusStory,
} from '../src/features/social-feed';
import { FeedVideoPlayer } from '../src/features/social-feed/components/FeedVideoPlayer';
import { FilDiscoverySidebar } from '../src/features/social-feed/components/FilDiscoverySidebar';

const SAMPLE_TARGET: SocialTargetSubject = {
  kind: 'TRACK',
  trackId: 'tr-real-1',
  entityName: 'Khavap Mawa',
  title: 'Tcham 4',
  subtitle: 'Khavap Mawa',
  genre: 'Ntcham',
  cover: '',
  artworkType: 'creative_yellow',
  audioUrl: 'https://cdn.example.com/tcham4.opus',
  dropStart: 20,
  dropDuration: 30,
};

const ACTOR = { id: 'u-alice', name: 'Alice Ndong', avatar: 'AN' };
const OTHER = { id: 'u-bruno', name: 'Bruno Mba', avatar: 'BM' };

describe('Fil DROP — logique métier et zéro faux compteur', () => {
  it('ne génère aucun faux post ni faux statut par défaut', () => {
    expect(buildSeedSocialPosts([])).toEqual([]);
    expect(buildSeedUserStatuses()).toEqual([]);
  });

  it('rend J’aime et Je n’aime pas mutuellement exclusifs et annule le point lors du passage en Dislike', () => {
    const post = createManualFeedPost({
      archetype: 'TRACK_VINYL',
      actor: OTHER,
      caption: 'Super prod sur le refrain.',
      target: SAMPLE_TARGET,
      initialPoints: 0.35,
    });

    const liked = mutatePostToggleLike(post, ACTOR);
    expect(liked.updated.likedByUserIds).toContain(ACTOR.id);
    expect(liked.updated.dislikedByUserIds).not.toContain(ACTOR.id);
    expect(liked.pointsDelta).toBeGreaterThan(0);

    const disliked = mutatePostToggleDislike(liked.updated, ACTOR);
    expect(disliked.updated.dislikedByUserIds).toContain(ACTOR.id);
    expect(disliked.updated.likedByUserIds).not.toContain(ACTOR.id);
    expect(disliked.pointsDelta).toBe(-liked.pointsDelta);

    const unDisliked = mutatePostToggleDislike(disliked.updated, ACTOR);
    expect(unDisliked.updated.dislikedByUserIds).not.toContain(ACTOR.id);
    expect(unDisliked.pointsDelta).toBe(0);
  });

  it('gère les réponses à 1 niveau et les likes sur commentaires', () => {
    const post = createManualFeedPost({
      archetype: 'TRACK_VINYL',
      actor: OTHER,
      caption: 'Gros morceau',
      target: SAMPLE_TARGET,
      initialPoints: 0.35,
    });

    const addedRoot = mutatePostAddComment(post, ACTOR, 'Le couplet 2 est incroyable.');
    expect(addedRoot).not.toBeNull();
    const rootId = addedRoot!.updated.comments[0].id;
    expect(addedRoot!.updated.comments[0].parentId).toBeNull();

    const addedReply = mutatePostAddComment(addedRoot!.updated, OTHER, 'Entièrement d’accord !', rootId);
    expect(addedReply).not.toBeNull();
    expect(addedReply!.updated.comments[1].parentId).toBe(rootId);

    const likedComment = mutateCommentToggleLike(addedReply!.updated, rootId, OTHER);
    expect(likedComment.comments[0].likedByUserIds).toContain(OTHER.id);
    const unlikedComment = mutateCommentToggleLike(likedComment, rootId, OTHER);
    expect(unlikedComment.comments[0].likedByUserIds).not.toContain(OTHER.id);
  });
});

describe('Fil DROP — composants reconstruits', () => {
  it('FeedPostCard n’affiche jamais de faux compteurs (48,5K / 104,5K) et déclenche Like/Dislike', () => {
    const post = createManualFeedPost({
      archetype: 'TRACK_VINYL',
      actor: OTHER,
      caption: 'À écouter au casque absolument.',
      target: SAMPLE_TARGET,
      initialPoints: 0.35,
    });
    const onToggleLike = vi.fn();
    const onToggleDislike = vi.fn();

    const { rerender } = render(
      <FeedPostCard
        post={post}
        currentUserId={ACTOR.id}
        trackPlays={null}
        canPreviewAudio={true}
        isInlinePlaying={false}
        inlineElapsedSec={0}
        inlineMaxSec={30}
        onToggleInlinePreview={vi.fn()}
        onSeekInlinePreview={vi.fn()}
        onPlayFullTrack={vi.fn()}
        onBeforePlayVideo={vi.fn()}
        onOpenAuthorProfile={vi.fn()}
        onOpenTargetSheet={vi.fn()}
        onOpenArtistProfile={vi.fn()}
        onToggleLike={onToggleLike}
        onToggleDislike={onToggleDislike}
        onOpenComments={vi.fn()}
        onToggleReDrop={vi.fn()}
        onOpenStudioReaction={vi.fn()}
      />
    );

    expect(screen.queryByText(/48[.,]5K|104[.,]5K/i)).toBeNull();
    expect(screen.queryByText(/\d+\s+écoute/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /J’aime/i }));
    expect(onToggleLike).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Je n’aime pas/i }));
    expect(onToggleDislike).toHaveBeenCalledTimes(1);

    rerender(
      <FeedPostCard
        post={post}
        currentUserId={ACTOR.id}
        trackPlays={12}
        canPreviewAudio={true}
        isInlinePlaying={false}
        inlineElapsedSec={0}
        inlineMaxSec={30}
        onToggleInlinePreview={vi.fn()}
        onSeekInlinePreview={vi.fn()}
        onPlayFullTrack={vi.fn()}
        onBeforePlayVideo={vi.fn()}
        onOpenAuthorProfile={vi.fn()}
        onOpenTargetSheet={vi.fn()}
        onOpenArtistProfile={vi.fn()}
        onToggleLike={onToggleLike}
        onToggleDislike={onToggleDislike}
        onOpenComments={vi.fn()}
        onToggleReDrop={vi.fn()}
        onOpenStudioReaction={vi.fn()}
      />
    );
    expect(screen.getByText(/12 écoutes/i)).toBeTruthy();
  });

  it('FeedPostCard luxe met en valeur les #hashtags, gère l’ajout rapide (+), le partage et la pilule Réact 30s', () => {
    const post = createManualFeedPost({
      actor: ACTOR,
      archetype: 'TRACK_VINYL',
      target: SAMPLE_TARGET,
      caption: 'Statut Drop 30s sur #AKALEZE',
      initialPoints: 0.35,
    });
    const onToggleSave = vi.fn();
    const onOpenStudio = vi.fn();

    render(
      <FeedPostCard
        post={post}
        currentUserId={ACTOR.id}
        trackPlays={245}
        canPreviewAudio={true}
        isInlinePlaying={false}
        inlineElapsedSec={0}
        inlineMaxSec={30}
        isTrackSaved={false}
        onToggleSaveTrack={onToggleSave}
        onToggleInlinePreview={vi.fn()}
        onSeekInlinePreview={vi.fn()}
        onPlayFullTrack={vi.fn()}
        onBeforePlayVideo={vi.fn()}
        onOpenAuthorProfile={vi.fn()}
        onOpenTargetSheet={vi.fn()}
        onOpenArtistProfile={vi.fn()}
        onToggleLike={vi.fn()}
        onToggleDislike={vi.fn()}
        onOpenComments={vi.fn()}
        onToggleReDrop={vi.fn()}
        onOpenStudioReaction={onOpenStudio}
      />
    );

    const hashSpan = screen.getByText('#AKALEZE');
    expect(hashSpan.className).toContain('#F2C45A');

    fireEvent.click(screen.getByRole('button', { name: /Ajouter .* à vos favoris/i }));
    expect(onToggleSave).toHaveBeenCalledTimes(1);

    expect(screen.getByRole('button', { name: /Partager la publication/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Réagir en vidéo 30 secondes/i }));
    expect(onOpenStudio).toHaveBeenCalledWith('DROP_MUSIC_30S');
  });

  it('FeedInlineComposer s’ouvre en ligne et publie directement un avis', () => {
    const onPublishCard = vi.fn(() => true);
    render(
      <FeedInlineComposer
        currentUserAvatar="AN"
        currentUserName="Alice Ndong"
        defaultTrackTarget={SAMPLE_TARGET}
        trackOptions={[{ key: 'tr-real-1', target: SAMPLE_TARGET }]}
        albumOptions={[]}
        artistOptions={[]}
        onPublishCard={onPublishCard}
        onOpenCameraStudio={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Donner votre avis sur/i }));
    const textarea = screen.getByPlaceholderText(/Qu’avez-vous pensé de/i);
    fireEvent.change(textarea, { target: { value: 'Le refrain tourne en boucle depuis ce matin.' } });
    fireEvent.click(screen.getByRole('button', { name: /Publier/i }));

    expect(onPublishCard).toHaveBeenCalledWith(
      'TRACK_VINYL',
      SAMPLE_TARGET,
      'Le refrain tourne en boucle depuis ce matin.'
    );
  });

  it('RecoCommentsDrawer permet de liker un commentaire et de répondre en 1 niveau', () => {
    const base = createManualFeedPost({
      archetype: 'TRACK_VINYL',
      actor: OTHER,
      caption: 'Débat ouvert',
      target: SAMPLE_TARGET,
      initialPoints: 0.35,
    });
    const withRoot = mutatePostAddComment(base, OTHER, 'Premier avis à chaud')!.updated;
    const rootId = withRoot.comments[0].id;
    const onSubmitComment = vi.fn();
    const onToggleCommentLike = vi.fn();

    render(
      <RecoCommentsDrawer
        post={withRoot}
        currentUserId={ACTOR.id}
        onClose={vi.fn()}
        onSubmitComment={onSubmitComment}
        onToggleCommentLike={onToggleCommentLike}
        onOpenUserProfile={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Aimer le commentaire/i }));
    expect(onToggleCommentLike).toHaveBeenCalledWith(withRoot.id, rootId);

    fireEvent.click(screen.getByRole('button', { name: /Répondre/i }));
    const input = screen.getByPlaceholderText(/Répondre à Bruno Mba/i);
    fireEvent.change(input, { target: { value: 'Bien vu !' } });
    fireEvent.click(screen.getByRole('button', { name: /Publier le commentaire/i }));
    expect(onSubmitComment).toHaveBeenCalledWith(withRoot.id, 'Bien vu !', rootId);
  });

  it('StatusFullscreenViewerModal affiche les vues réelles et déclenche Like et Dislike', () => {
    const now = Date.now();
    const story: UserStatusStory = {
      id: 'st-real-1',
      userId: OTHER.id,
      userName: OTHER.name,
      userHandle: '@brunomba',
      userAvatar: OTHER.avatar,
      captureMode: 'DROP_MUSIC_30S',
      caption: 'Réaction 30 s en direct',
      durationSec: 20,
      target: SAMPLE_TARGET,
      createdAtIso: new Date(now - 60_000).toISOString(),
      expiresAtIso: new Date(now + 3 * 3_600_000).toISOString(),
      seenByUserIds: [OTHER.id, ACTOR.id],
      likedByUserIds: [OTHER.id],
      dislikedByUserIds: [],
      reDroppedByUserIds: [],
    };
    const onToggleLike = vi.fn();
    const onToggleDislike = vi.fn();

    render(
      <StatusFullscreenViewerModal
        activeUserId={OTHER.id}
        currentUserId={ACTOR.id}
        groupedRings={[
          {
            userId: OTHER.id,
            userName: OTHER.name,
            userHandle: '@brunomba',
            userAvatar: OTHER.avatar,
            hasUnseen: true,
            statuses: [story],
          },
        ]}
        onClose={vi.fn()}
        onSelectUser={vi.fn()}
        onMarkSeen={vi.fn()}
        onToggleLike={onToggleLike}
        onToggleDislike={onToggleDislike}
        onToggleReDrop={vi.fn()}
        onOpenUserProfile={vi.fn()}
        onOpenTarget={vi.fn()}
        onReplyWithVideo={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /J’aime \(1\)/i }));
    expect(onToggleLike).toHaveBeenCalledWith('st-real-1');

    fireEvent.click(screen.getByRole('button', { name: /Je n’aime pas \(0\)/i }));
    expect(onToggleDislike).toHaveBeenCalledWith('st-real-1');
  });

  it('FeedVideoPlayer impose le carré 1:1 (1080×1080), ouvre les réglages vidéo (vitesse/boucle) et le signalement direct', () => {
    const onReport = vi.fn();
    render(
      <FeedVideoPlayer
        videoIdbKey="vid-square-test"
        durationSec={30}
        captureMode="DROP_MUSIC_30S"
        title="Tcham 4"
        onBeforePlay={vi.fn()}
        onReportVideo={onReport}
      />
    );

    const frame = screen.getByTestId('feed-square-video-player');
    expect(frame.className).toContain('aspect-square');
    expect(screen.getByText('1080×1080')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: /Configurer la lecture ou signaler la vidéo/i })
    );
    expect(screen.getByText(/Réglages vidéo/i)).toBeTruthy();
    expect(screen.getByText('1.25×')).toBeTruthy();
    expect(screen.getByText(/Boucle auto/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Signaler cette vidéo/i }));
    expect(onReport).toHaveBeenCalledTimes(1);
  });

  it('FilDiscoverySidebar propose le studio 1080×1080, filtre par #hashtag réel et n’affiche aucun faux score', () => {
    const post = createManualFeedPost({
      actor: ACTOR,
      archetype: 'TRACK_VINYL',
      target: SAMPLE_TARGET,
      caption: 'Écoute obligatoire #AKALEZE',
      initialPoints: 0.35,
    });
    const onSelectHashtag = vi.fn();
    const onOpenStudio = vi.fn();

    render(
      <FilDiscoverySidebar
        currentTrackTarget={SAMPLE_TARGET}
        posts={[post]}
        allTracksFlat={[]}
        activeHashtag={null}
        activeTrackFilterId={null}
        onSelectHashtag={onSelectHashtag}
        onSelectTrackFilter={vi.fn()}
        onPlaySpecificTrack={vi.fn()}
        onOpenTrackSheet={vi.fn()}
        onOpenUserProfile={vi.fn()}
        onOpenCameraStudio={onOpenStudio}
        onOpenTasteModal={vi.fn()}
      />
    );

    expect(screen.getByText('1080×1080')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Filmer Réact 1080×1080/i }));
    expect(onOpenStudio).toHaveBeenCalledWith('DROP_MUSIC_30S', SAMPLE_TARGET);

    fireEvent.click(screen.getByRole('button', { name: /AKALEZE/i }));
    expect(onSelectHashtag).toHaveBeenCalledWith('#AKALEZE');
  });
});
