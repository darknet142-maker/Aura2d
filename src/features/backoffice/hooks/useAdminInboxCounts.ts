import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuthStore } from '../../auth/stores/useAuthStore';
import type { AdminSpaceId } from '../types/admin-spaces.types';
import type { ReturnTypeUseDropPlatformController } from '../../listener/hooks/useDropPlatformController';

export interface AdminInboxBreakdown {
  openFeedReports: number;
  openCommentReports: number;
  openProReports: number;
  openCreditDisputes: number;
  pendingSubmissions: number;
  pendingPasswordResets: number;
  pendingBlueBadges: number;
  suspendedPortals: number;
  recentCriticalSecurity: number;
  pendingSyncOps: number;
  incompleteTracksCount: number;
}

export interface AdminInboxCountsState {
  loading: boolean;
  computedAtIso: string | null;
  totalPending: number;
  bySpace: Record<AdminSpaceId, number>;
  tooltipsBySpace: Partial<Record<AdminSpaceId, string>>;
  breakdown: AdminInboxBreakdown;
  refresh: () => Promise<void>;
}

export const DROP_ADMIN_INBOX_REFRESH_EVENT = 'drop:admin-inbox-refresh';

export function triggerAdminInboxRefresh(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DROP_ADMIN_INBOX_REFRESH_EVENT));
  }
}

interface ServerInboxCountsPayload {
  status?: string;
  computedAtIso?: string;
  breakdown?: {
    openFeedReports?: number;
    openCommentReports?: number;
    openProReports?: number;
    pendingSubmissions?: number;
    pendingPasswordResets?: number;
    pendingBlueBadges?: number;
    suspendedPortals?: number;
    recentCriticalSecurity?: number;
  };
}

/**
 * Agrégateur temps réel des pastilles intelligentes Admin.
 * Fusionne la vérité serveur (/api/admin/inbox-counts) et les signaux temps réel du contrôleur
 * (contestations de crédits, file offline, qualité pistes) pour que chaque menu affiche
 * exactement le nombre d'éléments non traités.
 */
export function useAdminInboxCounts(
  ctrl: Pick<ReturnTypeUseDropPlatformController, 'allTracksFlat' | 'syncSnapshot'>
): AdminInboxCountsState {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [loading, setLoading] = useState(true);
  const [computedAtIso, setComputedAtIso] = useState<string | null>(null);
  const [serverBreakdown, setServerBreakdown] = useState({
    openFeedReports: 0,
    openCommentReports: 0,
    openProReports: 0,
    pendingSubmissions: 0,
    pendingPasswordResets: 0,
    pendingBlueBadges: 0,
    suspendedPortals: 0,
    recentCriticalSecurity: 0,
  });

  const refresh = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetch('/api/admin/inbox-counts', {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = (await res.json()) as ServerInboxCountsPayload;
      if (data.breakdown) {
        setServerBreakdown({
          openFeedReports: Number(data.breakdown.openFeedReports) || 0,
          openCommentReports: Number(data.breakdown.openCommentReports) || 0,
          openProReports: Number(data.breakdown.openProReports) || 0,
          pendingSubmissions: Number(data.breakdown.pendingSubmissions) || 0,
          pendingPasswordResets: Number(data.breakdown.pendingPasswordResets) || 0,
          pendingBlueBadges: Number(data.breakdown.pendingBlueBadges) || 0,
          suspendedPortals: Number(data.breakdown.suspendedPortals) || 0,
          recentCriticalSecurity: Number(data.breakdown.recentCriticalSecurity) || 0,
        });
      }
      if (data.computedAtIso) setComputedAtIso(data.computedAtIso);
    } catch {
      // Garde les dernières valeurs connues en cas d'erreur réseau passagère
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void refresh();
    const intervalId = window.setInterval(() => {
      void refresh();
    }, 15_000);
    const onRefreshEvent = () => {
      void refresh();
    };
    window.addEventListener(DROP_ADMIN_INBOX_REFRESH_EVENT, onRefreshEvent);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener(DROP_ADMIN_INBOX_REFRESH_EVENT, onRefreshEvent);
    };
  }, [refresh]);

  // Signaux locaux réels : contestations de crédits non résolues + file sync + pistes incomplètes
  const openCreditDisputes = useMemo(() => {
    let count = 0;
    for (const track of ctrl.allTracksFlat || []) {
      if (track.creditHandshake?.status === 'DISPUTED') {
        count += 1;
      }
    }
    return count;
  }, [ctrl.allTracksFlat]);

  const incompleteTracksCount = useMemo(() => {
    let count = 0;
    for (const track of ctrl.allTracksFlat || []) {
      if (!track.audioUrl || !track.cover) count += 1;
    }
    return count;
  }, [ctrl.allTracksFlat]);

  const pendingSyncOps = ctrl.syncSnapshot?.queue?.length ?? 0;

  const breakdown: AdminInboxBreakdown = useMemo(
    () => ({
      ...serverBreakdown,
      openCreditDisputes,
      pendingSyncOps,
      incompleteTracksCount,
    }),
    [serverBreakdown, openCreditDisputes, pendingSyncOps, incompleteTracksCount]
  );

  const bySpace: Record<AdminSpaceId, number> = useMemo(() => {
    const modCount =
      breakdown.openFeedReports +
      breakdown.openCommentReports +
      breakdown.openProReports +
      breakdown.openCreditDisputes;
    const partnersCount = breakdown.pendingSubmissions + breakdown.pendingPasswordResets;
    const listenersCount = breakdown.pendingBlueBadges;
    const securityCount = breakdown.suspendedPortals + breakdown.recentCriticalSecurity;
    const total =
      modCount +
      partnersCount +
      listenersCount +
      securityCount +
      breakdown.pendingSyncOps +
      breakdown.incompleteTracksCount;

    return {
      '00_OVERVIEW': total,
      '01_MODERATION': modCount,
      '01_CATALOGUE': breakdown.incompleteTracksCount,
      '02_STUDIO': breakdown.pendingSubmissions,
      '03_LISTENERS': listenersCount,
      '04_PARTNERS': partnersCount,
      '05_FINANCE': 0,
      '06_ADS': 0,
      '07_INFRASTRUCTURE': breakdown.pendingSyncOps,
      '08_SECURITY': securityCount,
    };
  }, [breakdown]);

  const tooltipsBySpace: Partial<Record<AdminSpaceId, string>> = useMemo(() => {
    const modParts: string[] = [];
    if (breakdown.openFeedReports > 0) modParts.push(`${breakdown.openFeedReports} Fil/Vidéos`);
    if (breakdown.openCommentReports > 0) modParts.push(`${breakdown.openCommentReports} commentaires`);
    if (breakdown.openProReports > 0) modParts.push(`${breakdown.openProReports} Pros/Avis`);
    if (breakdown.openCreditDisputes > 0) modParts.push(`${breakdown.openCreditDisputes} litiges crédits`);

    const partParts: string[] = [];
    if (breakdown.pendingSubmissions > 0) partParts.push(`${breakdown.pendingSubmissions} soumission(s)`);
    if (breakdown.pendingPasswordResets > 0) partParts.push(`${breakdown.pendingPasswordResets} reset(s) MDP`);

    const secParts: string[] = [];
    if (breakdown.suspendedPortals > 0) secParts.push(`${breakdown.suspendedPortals} portail(s) suspendu(s)`);
    if (breakdown.recentCriticalSecurity > 0) secParts.push(`${breakdown.recentCriticalSecurity} alerte(s) sécurité 24h`);

    return {
      '00_OVERVIEW':
        bySpace['00_OVERVIEW'] > 0
          ? `${bySpace['00_OVERVIEW']} élément(s) en attente au total`
          : 'Tout est traité',
      '01_MODERATION': modParts.join(' · ') || 'Aucun signalement en attente',
      '01_CATALOGUE':
        breakdown.incompleteTracksCount > 0
          ? `${breakdown.incompleteTracksCount} piste(s) sans audio ou pochette`
          : 'Catalogue complet',
      '02_STUDIO':
        breakdown.pendingSubmissions > 0
          ? `${breakdown.pendingSubmissions} soumission(s) à valider/publier`
          : 'Aucune soumission en attente',
      '03_LISTENERS':
        breakdown.pendingBlueBadges > 0
          ? `${breakdown.pendingBlueBadges} demande(s) de Badge Bleu`
          : 'Aucune demande en attente',
      '04_PARTNERS': partParts.join(' · ') || 'Aucune action partenaire en attente',
      '07_INFRASTRUCTURE':
        breakdown.pendingSyncOps > 0
          ? `${breakdown.pendingSyncOps} opération(s) offline en file`
          : 'Synchro à jour',
      '08_SECURITY': secParts.join(' · ') || 'Aucune alerte critique',
    };
  }, [breakdown, bySpace]);

  return {
    loading,
    computedAtIso,
    totalPending: bySpace['00_OVERVIEW'],
    bySpace,
    tooltipsBySpace,
    breakdown,
    refresh,
  };
}
