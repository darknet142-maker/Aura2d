import type { FeedCommentItem, SocialFeedPost, UserStatusStory } from '../types/social-feed.types';

/**
 * Anciennes publications (localStorage, seeds, serveur) créées avant l'ajout des dislikes,
 * des réponses et des likes de commentaires : on les remet au contrat actuel sans perte de données.
 */
type LegacyComment = Omit<FeedCommentItem, 'createdAtIso' | 'parentId' | 'likedByUserIds'> &
  Partial<Pick<FeedCommentItem, 'createdAtIso' | 'parentId' | 'likedByUserIds'>>;

export type LegacySocialFeedPost = Omit<SocialFeedPost, 'dislikedByUserIds' | 'comments'> & {
  dislikedByUserIds?: string[];
  comments: LegacyComment[];
};

export type LegacyUserStatusStory = Omit<UserStatusStory, 'dislikedByUserIds'> & {
  dislikedByUserIds?: string[];
};

export function normalizeComment(c: LegacyComment, fallbackIso: string): FeedCommentItem {
  return {
    ...c,
    createdAtIso: c.createdAtIso || fallbackIso,
    parentId: c.parentId ?? null,
    likedByUserIds: c.likedByUserIds ?? [],
  };
}

export function normalizePost(p: LegacySocialFeedPost): SocialFeedPost {
  return {
    ...p,
    dislikedByUserIds: p.dislikedByUserIds ?? [],
    comments: p.comments.map((c) => normalizeComment(c, p.createdAtIso)),
  };
}

export function normalizeStatus(s: LegacyUserStatusStory): UserStatusStory {
  return { ...s, dislikedByUserIds: s.dislikedByUserIds ?? [] };
}
