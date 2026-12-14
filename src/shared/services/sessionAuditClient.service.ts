/**
 * Client léger de journalisation 24/7 des connexions et déconnexions utilisateurs.
 * Enregistre :
 * - l'heure exacte de connexion dès l'authentification
 * - un heartbeat régulier (60s) quand l'onglet est actif (présence réelle + pistes/vidéos)
 * - l'heure exacte de déconnexion au logout OU à la fermeture d'onglet via navigator.sendBeacon
 */
import { collectCurrentDeviceProfile } from './deviceTelemetry.service';
import { setCurrentAuditSessionId } from './userActivityTracker.service';
import type {
  AdminSessionAudit24x7Overview,
  SessionDisconnectReason,
  UserRewardActivitySummary,
} from '../../../server/services/sessionAudit24x7.service';

export type {
  AdminSessionAudit24x7Overview,
  SessionDisconnectReason,
  UserRewardActivitySummary,
};

declare const __DROP_BUILD_ID__: string | undefined;

function getBuildVersionSafe(): string {
  try {
    return typeof __DROP_BUILD_ID__ === 'string' ? __DROP_BUILD_ID__.slice(0, 12) : 'dev';
  } catch {
    return 'dev';
  }
}

export async function startSessionAudit24x7(params: {
  accessToken: string;
  sessionId: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !params.accessToken || !params.sessionId) return false;
  setCurrentAuditSessionId(params.sessionId);
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  try {
    const profile = await collectCurrentDeviceProfile();
    const res = await fetch('/api/sessions/connect', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.accessToken}`,
      },
      body: JSON.stringify({
        sessionId: params.sessionId,
        deviceId: profile.deviceFingerprint,
        deviceLabel: profile.deviceLabel,
        deviceType: profile.deviceType,
        osName: profile.osName,
        browserName: profile.browserName,
        networkType: profile.connectionType ?? null,
        appVersion: getBuildVersionSafe(),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendSessionAuditHeartbeat(params: {
  accessToken: string;
  sessionId: string;
  tracksPlayedDelta?: number;
  videosWatchedDelta?: number;
  offlineSyncDelta?: number;
  currentTrackId?: string | null;
  currentTrackTitle?: string | null;
  currentArtistName?: string | null;
  isPlaying?: boolean;
  audioQuality?: string | null;
  isSponsored?: boolean;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !params.accessToken || !params.sessionId) return false;
  setCurrentAuditSessionId(params.sessionId);
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  try {
    const conn = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection;
    const res = await fetch('/api/sessions/heartbeat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.accessToken}`,
      },
      body: JSON.stringify({
        sessionId: params.sessionId,
        tracksPlayedDelta: params.tracksPlayedDelta,
        videosWatchedDelta: params.videosWatchedDelta,
        offlineSyncDelta: params.offlineSyncDelta,
        networkType: conn?.effectiveType ?? null,
        currentTrackId: params.currentTrackId ?? null,
        currentTrackTitle: params.currentTrackTitle ?? null,
        currentArtistName: params.currentArtistName ?? null,
        isPlaying: typeof params.isPlaying === 'boolean' ? params.isPlaying : undefined,
        audioQuality: params.audioQuality ?? null,
        isSponsored: typeof params.isSponsored === 'boolean' ? params.isSponsored : undefined,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function sendSessionAuditDisconnect(params: {
  accessToken?: string | null;
  sessionId: string;
  userId?: string;
  reason?: Exclude<SessionDisconnectReason, 'ACTIVE'>;
  useBeacon?: boolean;
}): void {
  if (typeof window === 'undefined' || !params.sessionId) return;
  const payload = JSON.stringify({
    sessionId: params.sessionId,
    userId: params.userId,
    reason: params.reason || 'LOGOUT',
  });

  if (params.useBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    try {
      const blob = new Blob([payload], { type: 'application/json' });
      const sent = navigator.sendBeacon('/api/sessions/disconnect', blob);
      if (sent) return;
    } catch {
      // Fallback fetch keepalive
    }
  }

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.accessToken) {
      headers.Authorization = `Bearer ${params.accessToken}`;
    }
    void fetch('/api/sessions/disconnect', {
      method: 'POST',
      headers,
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Ignore disconnect errors on unload
  }
}

export async function fetchAdminSessionAudit24x7(
  accessToken: string,
  userId?: string
): Promise<AdminSessionAudit24x7Overview | null> {
  if (!accessToken) return null;
  try {
    const qs = new URLSearchParams();
    if (userId) qs.set('userId', userId);
    const url = `/api/admin/sessions/audit${qs.toString() ? `?${qs.toString()}` : ''}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { status?: string; overview?: AdminSessionAudit24x7Overview };
    return data.status === 'ok' && data.overview ? data.overview : null;
  } catch {
    return null;
  }
}
