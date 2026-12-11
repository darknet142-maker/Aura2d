/**
 * Client léger du moteur de Points d'Utilisation DROP.
 * Synchronise les gains réels (écoutes validées, découvertes, clips OVIO, likes, partages,
 * playlists, présence quotidienne) et les échanges d'avantages concrets.
 */
import type {
  DropPointsActionCode,
  DropPointsBenefitId,
  UserDropPointsSnapshot,
} from '../../../server/services/dropPointsEngine.service';

export type { DropPointsActionCode, DropPointsBenefitId, UserDropPointsSnapshot };

export const DROP_POINTS_UPDATED_EVENT = 'drop:points-snapshot-updated';
const BONUS_PLAYLIST_STORAGE_KEY = 'drop_points_bonus_playlists_v1';

export function getCachedBonusPlaylistSlots(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(BONUS_PLAYLIST_STORAGE_KEY);
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
  } catch {
    return 0;
  }
}

function broadcastSnapshotUpdate(snapshot: UserDropPointsSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      BONUS_PLAYLIST_STORAGE_KEY,
      String(snapshot.totalBonusPlaylistSlots || 0)
    );
    window.dispatchEvent(new CustomEvent(DROP_POINTS_UPDATED_EVENT, { detail: snapshot }));
  } catch {
    // Ignore storage/event errors
  }
}

export async function fetchMyDropPoints(
  accessToken: string
): Promise<UserDropPointsSnapshot | null> {
  if (!accessToken) return null;
  try {
    const res = await fetch('/api/points/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { status?: string; snapshot?: UserDropPointsSnapshot };
    if (data.status === 'ok' && data.snapshot) {
      broadcastSnapshotUpdate(data.snapshot);
      return data.snapshot;
    }
    return null;
  } catch {
    return null;
  }
}

export async function earnDropPoints(params: {
  accessToken: string | null | undefined;
  actionCode: DropPointsActionCode;
  targetId?: string | null;
  detailLabel?: string;
  listenSeconds?: number;
  commentLength?: number;
}): Promise<{ awarded: boolean; pointsAdded: number; bonusPointsAdded: number; snapshot?: UserDropPointsSnapshot }> {
  if (!params.accessToken) {
    return { awarded: false, pointsAdded: 0, bonusPointsAdded: 0 };
  }
  try {
    const res = await fetch('/api/points/earn', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.accessToken}`,
      },
      body: JSON.stringify({
        actionCode: params.actionCode,
        targetId: params.targetId ?? null,
        detailLabel: params.detailLabel,
        listenSeconds: params.listenSeconds,
        commentLength: params.commentLength,
      }),
    });
    if (!res.ok) {
      return { awarded: false, pointsAdded: 0, bonusPointsAdded: 0 };
    }
    const data = (await res.json()) as {
      awarded?: boolean;
      pointsAdded?: number;
      bonusPointsAdded?: number;
      snapshot?: UserDropPointsSnapshot;
    };
    if (data.snapshot) {
      broadcastSnapshotUpdate(data.snapshot);
    }
    return {
      awarded: Boolean(data.awarded),
      pointsAdded: Number(data.pointsAdded) || 0,
      bonusPointsAdded: Number(data.bonusPointsAdded) || 0,
      snapshot: data.snapshot,
    };
  } catch {
    return { awarded: false, pointsAdded: 0, bonusPointsAdded: 0 };
  }
}

export async function redeemDropPointsBenefit(params: {
  accessToken: string;
  benefitId: DropPointsBenefitId;
}): Promise<{
  ok: boolean;
  message?: string;
  voucherCode?: string | null;
  snapshot?: UserDropPointsSnapshot;
  error?: string;
}> {
  try {
    const res = await fetch('/api/points/redeem', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.accessToken}`,
      },
      body: JSON.stringify({ benefitId: params.benefitId }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      status?: string;
      message?: string;
      voucherCode?: string | null;
      snapshot?: UserDropPointsSnapshot;
    };
    if (!res.ok || data.status !== 'ok') {
      return { ok: false, error: data.message || 'Impossible de débloquer cet avantage.' };
    }
    if (data.snapshot) {
      broadcastSnapshotUpdate(data.snapshot);
    }
    return {
      ok: true,
      message: data.message,
      voucherCode: data.voucherCode ?? null,
      snapshot: data.snapshot,
    };
  } catch {
    return { ok: false, error: 'Erreur réseau lors de l’échange.' };
  }
}

export async function fetchAdminUserDropPoints(
  accessToken: string,
  userId: string
): Promise<UserDropPointsSnapshot | null> {
  if (!accessToken || !userId) return null;
  try {
    const res = await fetch(`/api/admin/points/user/${encodeURIComponent(userId)}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { status?: string; snapshot?: UserDropPointsSnapshot };
    return data.status === 'ok' && data.snapshot ? data.snapshot : null;
  } catch {
    return null;
  }
}
