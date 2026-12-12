export type StreamActionType = 'play' | 'like' | 'unlike' | 'loop' | 'complete' | 'skip' | 'recommend';

export type GabonSubscriptionPass =
  | 'PASS_MENSUEL_HEBDO'
  | 'PASS_JOURNALIER'
  | 'FREEMIUM_PUB'
  | 'ESSAI_GRATUIT';

export type GabonNetworkOperator =
  | 'AIRTEL_GABON'
  | 'MOOV_AFRICA'
  | 'GABON_TELECOM'
  | 'AIRTEL_GABON_4G'
  | 'AIRTEL_CGNAT'
  | 'MOOV_CGNAT'
  | 'GABON_TELECOM_CGNAT'
  | 'WIFI_DOMESTIQUE';

export interface OfflineStreamEvent {
  eventId: string;
  action: StreamActionType;
  trackId: string;
  userId?: string;
  timestamp: string;
  durationPlayedSeconds?: number;
  loopCount?: number;
  pointsDelta?: number;
  retentionPct?: number;
  ecgValue?: number;
  subscriptionPass?: GabonSubscriptionPass;
  masterVolumePct?: number;
  rejectedMute?: boolean;
  exceededDailyCap?: boolean;
  deviceHardwareId?: string;
  deviceFingerprint?: string;
  listenedOffline?: boolean;
  verifiedPhoneGabon?: string;
  networkOperator?: GabonNetworkOperator;
  offlineCacheAgeDays?: number;
  streamCategory?: 'ORGANIC_STREAM' | 'SPONSORED_STREAM';
  campaignId?: string;
}

export interface SyncStatusSnapshot {
  queue: OfflineStreamEvent[];
  isOnline: boolean;
  offlineCountingActive: boolean;
  offlineSinceIso: string | null;
  simulatedOffline: boolean;
  isSyncing: boolean;
  totalSyncedCount: number;
  lastSyncedAt: string | null;
  lastSyncedBatchSize: number;
  lastValidatedPlaysCount: number;
  syncedHistory: OfflineStreamEvent[];
  expiredOfflineDroppedCount: number;
  lastSyncError: string | null;
}

const IDB_NAME = 'Aura2dOfflineDB';
const IDB_STORE = 'streaming_offline_queue';
const MAX_OFFLINE_WINDOW_DAYS = 14;
const MAX_QUEUE_LENGTH = 500;

function generateEventUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isWithin14DaysWindow(isoTimestamp: string, overrideAgeDays?: number): boolean {
  if (typeof overrideAgeDays === 'number') {
    return overrideAgeDays <= MAX_OFFLINE_WINDOW_DAYS;
  }
  const timeMs = Date.parse(isoTimestamp);
  if (Number.isNaN(timeMs)) return false;
  const ageDays = (Date.now() - timeMs) / 86_400_000;
  return ageDays >= -0.01 && ageDays <= MAX_OFFLINE_WINDOW_DAYS;
}

/**
 * Tracker hors-ligne Store-and-Forward durci :
 * - ZÉRO identité matérielle/téléphone hardcodée
 * - NE VIDE JAMAIS la file en cas d'erreur réseau ou de réponse HTML non-JSON (ex. rewrite SPA)
 * - Backoff exponentiel + vérification stricte `content-type: application/json` + `processedIds` serveur
 */
export class OfflineStreamTracker {
  private apiEndpoint: string;
  private storageKey = 'streaming_offline_queue_v2';
  private historyKey = 'streaming_synced_history_v2';
  private authTokenProvider: (() => string | null) | null = null;
  private isSyncing = false;
  private simulatedOffline = false;
  private probeOffline = false;
  private offlineSinceIso: string | null = null;
  private lastKnownOnline = true;
  private totalSyncedCount = 0;
  private lastSyncedAt: string | null = null;
  private lastSyncedBatchSize = 0;
  private lastValidatedPlaysCount = 0;
  private expiredOfflineDroppedCount = 0;
  private lastSyncError: string | null = null;
  private consecutiveFailures = 0;
  private retryTimerId: number | null = null;
  private watchdogIntervalId: number | null = null;
  private listeners = new Set<(snapshot: SyncStatusSnapshot) => void>();

  constructor(apiEndpoint: string) {
    this.apiEndpoint = apiEndpoint;

    if (typeof window !== 'undefined') {
      this.lastKnownOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
      if (!this.lastKnownOnline) {
        this.offlineSinceIso = new Date().toISOString();
      }
      window.addEventListener('online', this.handleOnline);
      window.addEventListener('offline', this.handleOffline);
      const navConn = (
        navigator as Navigator & {
          connection?: EventTarget;
        }
      ).connection;
      navConn?.addEventListener?.('change', this.handleConnectionChange);
      // Détection à la seconde (1000 ms) de toute perte ou reprise de connectivité
      this.watchdogIntervalId = window.setInterval(() => {
        this.checkConnectivityTick();
      }, 1000);
      void this.hydrateFromIndexedDB();
    }
  }

  private handleConnectionChange = (): void => {
    this.checkConnectivityTick();
  };

  private checkConnectivityTick(): void {
    const browserOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const nowOnline = !this.simulatedOffline && !this.probeOffline && browserOnline;
    if (nowOnline !== this.lastKnownOnline) {
      this.lastKnownOnline = nowOnline;
      if (!nowOnline) {
        this.offlineSinceIso = this.offlineSinceIso || new Date().toISOString();
        this.notify();
      } else {
        this.offlineSinceIso = null;
        this.consecutiveFailures = 0;
        this.notify();
        if (this.getQueue().length > 0) {
          void this.sync();
        }
      }
    } else if (!nowOnline && !this.offlineSinceIso) {
      this.offlineSinceIso = new Date().toISOString();
      this.notify();
    } else if (nowOnline && this.getQueue().length > 0 && !this.isSyncing && this.consecutiveFailures === 0) {
      void this.sync();
    }
  }

  public setAuthTokenProvider(provider: () => string | null): void {
    this.authTokenProvider = provider;
  }

  private handleOnline = (): void => {
    this.probeOffline = false;
    this.offlineSinceIso = null;
    this.lastKnownOnline = !this.simulatedOffline;
    this.consecutiveFailures = 0;
    this.notify();
    if (!this.simulatedOffline) {
      void this.sync();
    }
  };

  private handleOffline = (): void => {
    this.offlineSinceIso = this.offlineSinceIso || new Date().toISOString();
    this.lastKnownOnline = false;
    this.notify();
  };

  public destroy(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline);
      window.removeEventListener('offline', this.handleOffline);
      const navConn = (
        navigator as Navigator & {
          connection?: EventTarget;
        }
      ).connection;
      navConn?.removeEventListener?.('change', this.handleConnectionChange);
      if (this.watchdogIntervalId !== null) {
        window.clearInterval(this.watchdogIntervalId);
        this.watchdogIntervalId = null;
      }
      if (this.retryTimerId !== null) {
        window.clearTimeout(this.retryTimerId);
        this.retryTimerId = null;
      }
    }
  }

  private openIDB(): Promise<IDBDatabase | null> {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      try {
        const request = window.indexedDB.open(IDB_NAME, 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE, { keyPath: 'eventId' });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  private async hydrateFromIndexedDB(): Promise<void> {
    const db = await this.openIDB();
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => {
        const idbEvents = ((req.result || []) as OfflineStreamEvent[]).filter((e) =>
          isWithin14DaysWindow(e.timestamp, e.offlineCacheAgeDays)
        );
        const localEvents = this.getQueue();
        if (idbEvents.length > localEvents.length) {
          this.saveQueue(idbEvents);
        }
        db.close();
      };
      req.onerror = () => db.close();
    } catch {
      db.close();
    }
  }

  private async persistToIndexedDB(queue: OfflineStreamEvent[]): Promise<void> {
    const db = await this.openIDB();
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.clear();
      for (const evt of queue) {
        store.put(evt);
      }
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    } catch {
      db.close();
    }
  }

  /** Lecture pure sans effet de bord sur l'état interne. */
  public getQueue(): OfflineStreamEvent[] {
    try {
      const data = localStorage.getItem(this.storageKey);
      const parsed: OfflineStreamEvent[] = data ? JSON.parse(data) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((e) => isWithin14DaysWindow(e.timestamp, e.offlineCacheAgeDays));
    } catch {
      return [];
    }
  }

  public purgeExpiredEvents(): number {
    try {
      const data = localStorage.getItem(this.storageKey);
      const parsed: OfflineStreamEvent[] = data ? JSON.parse(data) : [];
      if (!Array.isArray(parsed)) return 0;
      const valid = parsed.filter((e) => isWithin14DaysWindow(e.timestamp, e.offlineCacheAgeDays));
      const dropped = parsed.length - valid.length;
      if (dropped > 0) {
        this.expiredOfflineDroppedCount += dropped;
        this.saveQueue(valid);
      }
      return dropped;
    } catch {
      return 0;
    }
  }

  public saveQueue(queue: OfflineStreamEvent[]): void {
    const bounded = queue.slice(-MAX_QUEUE_LENGTH);
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(bounded));
    } catch {
      // IndexedDB prend le relais si localStorage est plein
    }
    void this.persistToIndexedDB(bounded);
    this.notify();
  }

  public getSyncedHistory(): OfflineStreamEvent[] {
    try {
      const data = localStorage.getItem(this.historyKey);
      const parsed = data ? JSON.parse(data) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private appendSyncedHistory(syncedEvents: OfflineStreamEvent[]): void {
    try {
      const existing = this.getSyncedHistory();
      const combined = [...syncedEvents, ...existing].slice(0, 40);
      localStorage.setItem(this.historyKey, JSON.stringify(combined));
    } catch {
      // Non bloquant
    }
  }

  public isEffectivelyOnline(): boolean {
    if (this.simulatedOffline || this.probeOffline) return false;
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  }

  public setSimulatedOffline(offline: boolean): void {
    this.simulatedOffline = offline;
    if (offline) {
      this.offlineSinceIso = this.offlineSinceIso || new Date().toISOString();
      this.lastKnownOnline = false;
    } else {
      this.probeOffline = false;
      this.offlineSinceIso = null;
      this.lastKnownOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    }
    this.notify();
    if (!offline && this.isEffectivelyOnline()) {
      void this.sync();
    }
  }

  public trackAction(
    actionType: StreamActionType,
    trackId: string,
    extraData: Partial<Omit<OfflineStreamEvent, 'eventId' | 'action' | 'trackId' | 'timestamp'>> = {}
  ): OfflineStreamEvent {
    this.purgeExpiredEvents();
    const queue = this.getQueue();

    const event: OfflineStreamEvent = {
      eventId: generateEventUUID(),
      action: actionType,
      trackId,
      timestamp: new Date().toISOString(),
      streamCategory: extraData.streamCategory || 'ORGANIC_STREAM',
      listenedOffline: extraData.listenedOffline ?? !this.isEffectivelyOnline(),
      ...extraData,
    };

    if (isWithin14DaysWindow(event.timestamp, event.offlineCacheAgeDays)) {
      queue.push(event);
      this.saveQueue(queue);
    } else {
      this.expiredOfflineDroppedCount += 1;
      this.notify();
    }

    if (this.isEffectivelyOnline()) {
      void this.sync();
    }

    return event;
  }

  private scheduleRetry(): void {
    if (typeof window === 'undefined' || this.retryTimerId !== null) return;
    const baseMs = Math.min(60_000, 2000 * Math.pow(2, this.consecutiveFailures));
    const jitter = Math.floor(Math.random() * 1000);
    this.retryTimerId = window.setTimeout(() => {
      this.retryTimerId = null;
      const browserOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
      // Permet de sonder le retour du serveur même quand probeOffline === true (évite le deadlock permanent)
      if (!this.simulatedOffline && browserOnline && this.getQueue().length > 0) {
        void this.sync({ allowOfflineProbe: true });
      }
    }, baseMs + jitter);
  }

  /**
   * Synchronisation fiable avec le serveur :
   * - Vérifie strictement `response.ok`, `content-type: application/json`, et `Array.isArray(result.processedIds)`.
   * - Conserve INTÉGRALEMENT la file en cas d'échec réseau ou d'erreur serveur (zéro perte silencieuse !).
   */
  public async sync(options?: { allowOfflineProbe?: boolean }): Promise<boolean> {
    const browserOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const canAttemptNetwork =
      this.isEffectivelyOnline() ||
      (Boolean(options?.allowOfflineProbe) && !this.simulatedOffline && browserOnline);
    if (this.isSyncing || !canAttemptNetwork) return false;

    this.purgeExpiredEvents();
    const queue = this.getQueue();
    if (queue.length === 0) return true;

    this.isSyncing = true;
    this.lastSyncError = null;
    this.notify();

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const token = this.authTokenProvider?.();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const payloadEvents = queue.slice(0, 100).map((e) => ({
        eventId: e.eventId,
        action: e.action,
        trackId: e.trackId,
        timestamp: e.timestamp,
        ...(typeof e.durationPlayedSeconds === 'number'
          ? { durationPlayedSeconds: e.durationPlayedSeconds }
          : {}),
        ...(typeof e.masterVolumePct === 'number'
          ? { masterVolumePct: e.masterVolumePct }
          : {}),
        ...(typeof e.ecgValue === 'number' ? { ecgValue: e.ecgValue } : {}),
        ...(typeof e.deviceFingerprint === 'string' && e.deviceFingerprint.length > 0
          ? { deviceFingerprint: e.deviceFingerprint }
          : {}),
        ...(typeof e.listenedOffline === 'boolean'
          ? { listenedOffline: e.listenedOffline }
          : {}),
        ...(e.streamCategory ? { streamCategory: e.streamCategory } : {}),
      }));

      const response = await fetch(this.apiEndpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({ events: payloadEvents }),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.includes('application/json')) {
        this.consecutiveFailures += 1;
        this.lastSyncError =
          response.status === 401
            ? 'Session requise pour synchroniser les écoutes hors-ligne.'
            : `Synchronisation différée (HTTP ${response.status}). File préservée localement.`;
        this.scheduleRetry();
        return false;
      }

      const result = (await response.json()) as {
        processedIds?: unknown;
        validatedPlays?: unknown;
      };
      if (!Array.isArray(result.processedIds)) {
        this.consecutiveFailures += 1;
        this.lastSyncError = 'Réponse serveur incomplète — file hors-ligne conservée.';
        this.scheduleRetry();
        return false;
      }

      const syncedIds = new Set<string>(
        result.processedIds.filter((id): id is string => typeof id === 'string')
      );
      const currentQueue = this.getQueue();
      const syncedItems = currentQueue.filter((e) => syncedIds.has(e.eventId));
      const remainingQueue = currentQueue.filter((e) => !syncedIds.has(e.eventId));

      this.probeOffline = false;
      this.offlineSinceIso = null;
      this.consecutiveFailures = 0;
      this.totalSyncedCount += syncedItems.length;
      this.lastSyncedBatchSize = syncedItems.length;
      this.lastValidatedPlaysCount =
        typeof result.validatedPlays === 'number'
          ? result.validatedPlays
          : syncedItems.filter((e) => e.action === 'play' || e.action === 'complete' || e.action === 'loop').length;
      this.lastSyncedAt = new Date().toISOString();
      this.appendSyncedHistory(syncedItems);
      this.saveQueue(remainingQueue);
      return true;
    } catch {
      // Perte réseau détectée sur appel réel : activer immédiatement le mode comptage hors-ligne !
      this.probeOffline = true;
      this.offlineSinceIso = this.offlineSinceIso || new Date().toISOString();
      this.consecutiveFailures += 1;
      this.lastSyncError = 'Connexion perdue — comptage hors-ligne activé, file préservée pour synchronisation.';
      this.scheduleRetry();
      return false;
    } finally {
      this.isSyncing = false;
      this.notify();
    }
  }

  public getSnapshot(): SyncStatusSnapshot {
    const isOnline = this.isEffectivelyOnline();
    return {
      queue: this.getQueue(),
      isOnline,
      offlineCountingActive: !isOnline,
      offlineSinceIso: isOnline ? null : this.offlineSinceIso,
      simulatedOffline: this.simulatedOffline,
      isSyncing: this.isSyncing,
      totalSyncedCount: this.totalSyncedCount,
      lastSyncedAt: this.lastSyncedAt,
      lastSyncedBatchSize: this.lastSyncedBatchSize,
      lastValidatedPlaysCount: this.lastValidatedPlaysCount,
      syncedHistory: this.getSyncedHistory(),
      expiredOfflineDroppedCount: this.expiredOfflineDroppedCount,
      lastSyncError: this.lastSyncError,
    };
  }

  public subscribe(listener: (snapshot: SyncStatusSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }
}

export const streamTracker = new OfflineStreamTracker('/api/sync-metrics');
