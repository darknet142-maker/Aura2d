import { useState, useMemo, useCallback, useEffect } from 'react';
import type { SocialTargetSubject, UserStatusStory } from '../types/social-feed.types';
import { computePostLikePointDelta, computeReDropPointDelta, LIKE_RECO_QUARTER_POINT } from '../services/social-points-ledger.service';
import { normalizeStatus } from '../services/social-feed-normalize.service';
import {
  deleteSocialVideoBlob,
  loadPersistedUserStatuses,
  purgeExpiredStatusesIrreversibly,
  savePersistedUserStatuses,
} from '../services/status-video-storage.service';
import {
  deleteSharedStatusRemote,
  fetchSharedStatuses,
  publishSharedStatus,
  reactSharedStatusRemote,
  subscribeToRemoteLiveEvents,
} from '../../../services/remoteServerSync';
import type { LegacyUserStatusStory } from '../services/social-feed-normalize.service';

export interface GroupedUserStatusRing {
  userId: string;
  userName: string;
  userHandle: string;
  userAvatar: string;
  statuses: UserStatusStory[];
  hasUnseen: boolean;
}

export function useStatusStoriesState(params: {
  actorId: string;
  creditPointsToTarget: (target: SocialTargetSubject, delta: number, recDelta?: number) => void;
  onToast: (msg: string, dotColor?: string) => void;
}) {
  const { actorId, creditPointsToTarget, onToast } = params;
  const [statuses, setStatuses] = useState<UserStatusStory[]>(() => loadPersistedUserStatuses());
  const [activeStatusUserId, setActiveStatusUserId] = useState<string | null>(null);

  useEffect(() => savePersistedUserStatuses(statuses), [statuses]);

  useEffect(() => {
    fetchSharedStatuses().then((r) => { if (r.length > 0) setStatuses((p) => { const ids = new Set(p.map((x) => x.id)); const add = r.filter((x) => !ids.has(x.id)).map(normalizeStatus); return add.length > 0 ? [...add, ...p] : p; }); });
    return subscribeToRemoteLiveEvents((ev) => {
      if (ev.type === 'STATUS_CREATED' && ev.payload && typeof ev.payload === 'object') {
        const incoming = normalizeStatus(ev.payload as LegacyUserStatusStory);
        setStatuses((p) => (p.some((x) => x.id === incoming.id) ? p : [incoming, ...p]));
      }
    });
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setStatuses((prev) => {
        const { active, purgedIds } = purgeExpiredStatusesIrreversibly(prev);
        return purgedIds.length > 0 ? active : prev;
      });
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const activeStatuses = useMemo(
    () => purgeExpiredStatusesIrreversibly(statuses).active,
    [statuses]
  );

  const groupedStatusRings = useMemo<GroupedUserStatusRing[]>(() => {
    const map = new Map<string, UserStatusStory[]>();
    for (const st of activeStatuses) {
      const list = map.get(st.userId) ?? [];
      list.push(st);
      map.set(st.userId, list);
    }
    return Array.from(map.entries()).map(([userId, userStatuses]) => {
      const ordered = [...userStatuses].sort((a, b) => Date.parse(a.createdAtIso) - Date.parse(b.createdAtIso));
      const latest = ordered[ordered.length - 1];
      return {
        userId,
        userName: latest.userName,
        userHandle: latest.userHandle,
        userAvatar: latest.userAvatar,
        statuses: ordered,
        hasUnseen: ordered.some((s) => !s.seenByUserIds.includes(actorId)),
      };
    });
  }, [activeStatuses, actorId]);

  const prependStatus = useCallback((story: UserStatusStory) => {
    void publishSharedStatus(story);
    setStatuses((prev) => [story, ...purgeExpiredStatusesIrreversibly(prev).active]);
  }, []);

  const handleDeleteStatus = useCallback((statusId: string) => {
    void deleteSharedStatusRemote(statusId);
    setStatuses((prev) => {
      const target = prev.find((st) => st.id === statusId && st.userId === actorId);
      if (!target) return prev;
      if (target.videoIdbKey) void deleteSocialVideoBlob(target.videoIdbKey);
      return prev.filter((st) => st.id !== statusId);
    });
    onToast('Statut supprimé pour libérer de la place', 'bg-amber-400');
  }, [actorId, onToast]);

  const handleMarkStatusSeen = useCallback((statusId: string) => {
    void reactSharedStatusRemote(statusId, 'SEEN');
    setStatuses((prev) => prev.map((st) => (
      st.id === statusId && !st.seenByUserIds.includes(actorId)
        ? { ...st, seenByUserIds: [...st.seenByUserIds, actorId] }
        : st
    )));
  }, [actorId]);

  const handleToggleStatusLike = useCallback((statusId: string) => {
    void reactSharedStatusRemote(statusId, 'LIKE');
    setStatuses((prev) => prev.map((st) => {
      if (st.id !== statusId) return st;
      const { nextLiked, pointsDelta } = computePostLikePointDelta(st, actorId);
      creditPointsToTarget(st.target, pointsDelta);
      return {
        ...st,
        likedByUserIds: nextLiked ? [...st.likedByUserIds, actorId] : st.likedByUserIds.filter((id) => id !== actorId),
        dislikedByUserIds: nextLiked ? st.dislikedByUserIds.filter((id) => id !== actorId) : st.dislikedByUserIds,
      };
    }));
  }, [actorId, creditPointsToTarget]);

  const handleToggleStatusDislike = useCallback((statusId: string) => {
    void reactSharedStatusRemote(statusId, 'DISLIKE');
    setStatuses((prev) => prev.map((st) => {
      if (st.id !== statusId) return st;
      if (st.dislikedByUserIds.includes(actorId)) {
        return { ...st, dislikedByUserIds: st.dislikedByUserIds.filter((id) => id !== actorId) };
      }
      if (st.likedByUserIds.includes(actorId) && st.userId !== actorId) {
        creditPointsToTarget(st.target, -LIKE_RECO_QUARTER_POINT);
      }
      return {
        ...st,
        dislikedByUserIds: [...st.dislikedByUserIds, actorId],
        likedByUserIds: st.likedByUserIds.filter((id) => id !== actorId),
      };
    }));
  }, [actorId, creditPointsToTarget]);

  const handleToggleStatusReDrop = useCallback((statusId: string) => {
    void reactSharedStatusRemote(statusId, 'REDROP');
    setStatuses((prev) => prev.map((st) => {
      if (st.id !== statusId) return st;
      const { nextReDropped, pointsDelta, recommendationsDelta } = computeReDropPointDelta(st, actorId);
      creditPointsToTarget(st.target, pointsDelta, recommendationsDelta);
      if (nextReDropped) onToast('Statut republié auprès de la communauté', 'bg-emerald-400');
      return {
        ...st,
        reDroppedByUserIds: nextReDropped ? [...st.reDroppedByUserIds, actorId] : st.reDroppedByUserIds.filter((id) => id !== actorId),
      };
    }));
  }, [actorId, creditPointsToTarget, onToast]);

  return {
    activeStatuses, groupedStatusRings, activeStatusUserId, setActiveStatusUserId,
    prependStatus, handleDeleteStatus, handleMarkStatusSeen, handleToggleStatusLike, handleToggleStatusDislike, handleToggleStatusReDrop,
  };
}
