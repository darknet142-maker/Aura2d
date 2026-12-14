/**
 * Tracker client léger & batché de l'activité utilisateur DROP.
 * Alimente le journal temps réel `POST /api/activity/events` (Supabase + Admin 24/7)
 * sans jamais bloquer l'UI ni émettre de données sensibles.
 */
import { useAuthStore } from '../../features/auth/stores/useAuthStore';
import { collectCurrentDeviceProfile } from './deviceTelemetry.service';

export type ClientActivityCategory =
  | 'AUTH'
  | 'NAVIGATION'
  | 'AUDIO'
  | 'REACT'
  | 'ECONOMY'
  | 'SECURITY';

export interface ClientActivityEventInput {
  category: ClientActivityCategory;
  eventType: string;
  label: string;
  screenName?: string;
  targetId?: string;
  targetLabel?: string;
  metadata?: Record<string, string | number | boolean>;
}

interface QueuedEvent extends ClientActivityEventInput {
  sessionId?: string | null;
  deviceLabel?: string;
  createdAtIso: string;
}

const pendingQueue: QueuedEvent[] = [];
let flushTimer: number | null = null;
let cachedDeviceLabel: string | null = null;
const FLUSH_DELAY_MS = 2500;
const MAX_BATCH = 20;

async function resolveDeviceLabelOnce(): Promise<string> {
  if (cachedDeviceLabel) return cachedDeviceLabel;
  try {
    const profile = await collectCurrentDeviceProfile();
    cachedDeviceLabel = profile.deviceLabel || 'Navigateur web';
  } catch {
    cachedDeviceLabel = 'Navigateur web';
  }
  return cachedDeviceLabel;
}

function getCurrentAuditSessionId(): string | null {
  try {
    return window.sessionStorage.getItem('drop_active_audit_session_id_v1');
  } catch {
    return null;
  }
}

export function setCurrentAuditSessionId(sessionId: string | null): void {
  try {
    if (sessionId) {
      window.sessionStorage.setItem('drop_active_audit_session_id_v1', sessionId);
    } else {
      window.sessionStorage.removeItem('drop_active_audit_session_id_v1');
    }
  } catch {
    // Ignore
  }
}

async function flushActivityQueue(): Promise<void> {
  if (typeof window === 'undefined' || pendingQueue.length === 0) return;
  const accessToken = useAuthStore.getState().accessToken;
  if (!accessToken) {
    pendingQueue.length = 0;
    return;
  }

  const deviceLabel = await resolveDeviceLabelOnce();
  const batch = pendingQueue.splice(0, MAX_BATCH).map((ev) => ({
    ...ev,
    deviceLabel: ev.deviceLabel || deviceLabel,
  }));

  try {
    await fetch('/api/activity/events', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ events: batch }),
      keepalive: true,
    });
  } catch {
    // Hors-ligne ou réseau transitoire : ne jamais perturber l'expérience
  }
}

export function trackUserAppActivity(input: ClientActivityEventInput): void {
  if (typeof window === 'undefined') return;
  const accessToken = useAuthStore.getState().accessToken;
  if (!accessToken) return;

  pendingQueue.push({
    ...input,
    sessionId: getCurrentAuditSessionId(),
    deviceLabel: cachedDeviceLabel || undefined,
    createdAtIso: new Date().toISOString(),
  });

  if (pendingQueue.length >= 6) {
    if (flushTimer) {
      window.clearTimeout(flushTimer);
      flushTimer = null;
    }
    void flushActivityQueue();
    return;
  }

  if (!flushTimer) {
    flushTimer = window.setTimeout(() => {
      flushTimer = null;
      void flushActivityQueue();
    }, FLUSH_DELAY_MS);
  }
}

export function flushUserAppActivityNow(): void {
  if (flushTimer) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
  void flushActivityQueue();
}
