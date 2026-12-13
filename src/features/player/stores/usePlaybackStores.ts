import { create } from 'zustand';

/**
 * Store isolé à haute fréquence pour l'horloge de lecture (currentTime / duration / bufferedEnd).
 * Seuls les composants Scrubber, Timer et Paroles s'y abonnent -> ZÉRO re-render global à 1 Hz !
 */
export interface PlaybackClockState {
  currentTime: number;
  duration: number;
  bufferedEnd: number;
  isBuffering: boolean;
  /** Incrémenté à chaque mise à jour de l'horloge active (permet de distinguer un seek à 0s d'un store vierge). */
  clockVersion: number;
  setClock: (currentTime: number, duration?: number, bufferedEnd?: number) => void;
  setBuffering: (isBuffering: boolean) => void;
  resetClock: (duration?: number) => void;
}

export const usePlaybackClockStore = create<PlaybackClockState>((set) => ({
  currentTime: 0,
  duration: 0,
  bufferedEnd: 0,
  isBuffering: false,
  clockVersion: 0,
  setClock: (currentTime, duration, bufferedEnd) =>
    set((prev) => ({
      currentTime,
      duration: duration ?? prev.duration,
      bufferedEnd: bufferedEnd ?? prev.bufferedEnd,
      clockVersion: prev.clockVersion + 1,
    })),
  setBuffering: (isBuffering) =>
    set((prev) => (prev.isBuffering === isBuffering ? prev : { isBuffering })),
  resetClock: (duration = 0) =>
    set((prev) => ({
      currentTime: 0,
      duration,
      bufferedEnd: 0,
      isBuffering: false,
      clockVersion: prev.clockVersion + 1,
    })),
}));

/**
 * Moteur de File d'attente (Queue) de niveau Spotify / Deezer :
 * - File prioritaire utilisateur (« Lire ensuite » / « Ajouter à la file »)
 * - Contexte courant (Album, Playlist, Recherche, Catalogue)
 * - Shuffle Fisher-Yates déterministe avec sac sans répétition immédiate
 * - Historique Back réel + règle Spotify (> 3s => retour à 0:00)
 * - Repeat 3 états réels : 'OFF' | 'ALL' | 'ONE'
 */
export type RepeatModeState = 'OFF' | 'ALL' | 'ONE';

export interface QueueState {
  contextId: string;
  contextTrackIds: string[];
  /** Ordre effectif de lecture du contexte (identique ou mélangé par Fisher-Yates). */
  playOrderIds: string[];
  currentIndex: number;
  /** File prioritaire ajoutée manuellement par l'auditeur (« À suivre »). */
  userQueueIds: string[];
  /** Historique des pistes jouées précédemment pour un vrai retour en arrière. */
  historyIds: string[];
  activeTrackId: string | null;
  isShuffle: boolean;
  repeatMode: RepeatModeState;

  setContextAndPlay: (contextId: string, trackIds: string[], startTrackId?: string) => void;
  addToQueue: (trackId: string) => void;
  playNext: (trackId: string) => void;
  removeFromUserQueue: (index: number) => void;
  reorderUserQueue: (fromIndex: number, toIndex: number) => void;
  clearUserQueue: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  nextTrack: (fromAutoEnd?: boolean) => string | null;
  previousTrack: (currentTimeSec: number) => { action: 'RESTART' | 'SWITCH' | 'NONE'; trackId: string | null };
  getUpNextIds: () => string[];
}

export function fisherYatesShuffle(ids: string[], pinnedFirstId?: string | null): string[] {
  const pool = pinnedFirstId ? ids.filter((id) => id !== pinnedFirstId) : [...ids];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pinnedFirstId && ids.includes(pinnedFirstId) ? [pinnedFirstId, ...pool] : pool;
}

export const useQueueStore = create<QueueState>((set, get) => ({
  contextId: 'catalogue',
  contextTrackIds: [],
  playOrderIds: [],
  currentIndex: -1,
  userQueueIds: [],
  historyIds: [],
  activeTrackId: null,
  isShuffle: false,
  repeatMode: 'OFF',

  setContextAndPlay: (contextId, trackIds, startTrackId) => {
    const uniqueIds = Array.from(new Set(trackIds));
    if (uniqueIds.length === 0) return;
    const chosenId = startTrackId && uniqueIds.includes(startTrackId) ? startTrackId : uniqueIds[0];
    const { isShuffle, activeTrackId, historyIds } = get();
    const order = isShuffle ? fisherYatesShuffle(uniqueIds, chosenId) : [...uniqueIds];
    const idx = Math.max(0, order.indexOf(chosenId));
    const nextHistory =
      activeTrackId && activeTrackId !== chosenId
        ? [...historyIds.slice(-49), activeTrackId]
        : historyIds;

    set({
      contextId,
      contextTrackIds: uniqueIds,
      playOrderIds: order,
      currentIndex: idx,
      activeTrackId: chosenId,
      historyIds: nextHistory,
    });
  },

  addToQueue: (trackId) =>
    set((s) => ({ userQueueIds: [...s.userQueueIds, trackId] })),

  playNext: (trackId) =>
    set((s) => ({ userQueueIds: [trackId, ...s.userQueueIds] })),

  removeFromUserQueue: (index) =>
    set((s) => ({
      userQueueIds: s.userQueueIds.filter((_, i) => i !== index),
    })),

  reorderUserQueue: (fromIndex, toIndex) =>
    set((s) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= s.userQueueIds.length ||
        toIndex >= s.userQueueIds.length
      ) {
        return s;
      }
      const next = [...s.userQueueIds];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return { userQueueIds: next };
    }),

  clearUserQueue: () => set({ userQueueIds: [] }),

  toggleShuffle: () =>
    set((s) => {
      const nextShuffle = !s.isShuffle;
      const order = nextShuffle
        ? fisherYatesShuffle(s.contextTrackIds, s.activeTrackId)
        : [...s.contextTrackIds];
      const idx = s.activeTrackId ? Math.max(0, order.indexOf(s.activeTrackId)) : 0;
      return {
        isShuffle: nextShuffle,
        playOrderIds: order,
        currentIndex: idx,
      };
    }),

  cycleRepeat: () =>
    set((s) => ({
      repeatMode: s.repeatMode === 'OFF' ? 'ALL' : s.repeatMode === 'ALL' ? 'ONE' : 'OFF',
    })),

  nextTrack: (fromAutoEnd = false) => {
    const s = get();
    if (s.playOrderIds.length === 0 && s.userQueueIds.length === 0) return null;

    // Repeat ONE uniquement sur fin automatique du morceau (un clic manuel Suivant passe bien au titre suivant !)
    if (fromAutoEnd && s.repeatMode === 'ONE' && s.activeTrackId) {
      return s.activeTrackId;
    }

    const pushHistory = (prevId: string | null) =>
      prevId ? [...s.historyIds.slice(-49), prevId] : s.historyIds;

    // 1. Priorité absolue à la file utilisateur (« À suivre »)
    if (s.userQueueIds.length > 0) {
      const [nextId, ...rest] = s.userQueueIds;
      set({
        userQueueIds: rest,
        activeTrackId: nextId,
        historyIds: pushHistory(s.activeTrackId),
      });
      return nextId;
    }

    // 2. Titre suivant dans le contexte courant
    const nextIdx = s.currentIndex + 1;
    if (nextIdx < s.playOrderIds.length) {
      const nextId = s.playOrderIds[nextIdx];
      set({
        currentIndex: nextIdx,
        activeTrackId: nextId,
        historyIds: pushHistory(s.activeTrackId),
      });
      return nextId;
    }

    // 3. Fin du contexte : Repeat ALL boucle au début (re-mélange si Shuffle actif)
    if (s.repeatMode === 'ALL' && s.playOrderIds.length > 0) {
      const nextOrder = s.isShuffle
        ? fisherYatesShuffle(s.contextTrackIds, null)
        : s.playOrderIds;
      const firstId = nextOrder[0];
      set({
        playOrderIds: nextOrder,
        currentIndex: 0,
        activeTrackId: firstId,
        historyIds: pushHistory(s.activeTrackId),
      });
      return firstId;
    }

    return null;
  },

  previousTrack: (currentTimeSec) => {
    const s = get();
    if (!s.activeTrackId) return { action: 'NONE', trackId: null };

    // Standard Spotify / Deezer : si > 3s écoulées, Précédent ramène au début (0:00)
    if (currentTimeSec > 3) {
      return { action: 'RESTART', trackId: s.activeTrackId };
    }

    // Sinon remonter réellement dans l'historique (fonctionne même en Shuffle !)
    if (s.historyIds.length > 0) {
      const prevId = s.historyIds[s.historyIds.length - 1];
      const idx = s.playOrderIds.indexOf(prevId);
      set({
        activeTrackId: prevId,
        currentIndex: idx >= 0 ? idx : s.currentIndex,
        historyIds: s.historyIds.slice(0, -1),
      });
      return { action: 'SWITCH', trackId: prevId };
    }

    // Repli sur l'index précédent du contexte
    if (s.currentIndex > 0) {
      const prevIdx = s.currentIndex - 1;
      const prevId = s.playOrderIds[prevIdx];
      set({ currentIndex: prevIdx, activeTrackId: prevId });
      return { action: 'SWITCH', trackId: prevId };
    }

    return { action: 'RESTART', trackId: s.activeTrackId };
  },

  getUpNextIds: () => {
    const s = get();
    const restContext =
      s.currentIndex >= 0 ? s.playOrderIds.slice(s.currentIndex + 1) : s.playOrderIds;
    return [...s.userQueueIds, ...restContext];
  },
}));
