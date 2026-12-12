import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../../auth/stores/useAuthStore';
import {
  subscribeAdminLivePresence,
  type AdminPresenceSnapshot,
} from '../../../shared/services/realtimePresence.service';

export function useAdminRealtimePresence(filterUserId?: string): AdminPresenceSnapshot & {
  loading: boolean;
} {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [loading, setLoading] = useState(true);
  const [state, setState] = useState<Omit<AdminPresenceSnapshot, 'refreshNow'>>({
    overview: null,
    onlineUserIds: new Set<string>(),
    onlineEmailsLower: new Set<string>(),
    byUserId: new Map(),
    byEmailLower: new Map(),
    onlineCount: 0,
    realtimeConnected: false,
    lastUpdatedIso: null,
  });

  const refreshRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    if (!accessToken) {
      setLoading(false);
      return;
    }

    const sub = subscribeAdminLivePresence({
      accessToken,
      filterUserId,
      onUpdate: (next) => {
        setState(next);
        if (next.overview !== null || next.realtimeConnected) {
          setLoading(false);
        }
      },
    });

    refreshRef.current = sub.refreshNow;
    return () => {
      sub.cleanup();
    };
  }, [accessToken, filterUserId]);

  const refreshNow = useCallback(async () => {
    await refreshRef.current();
  }, []);

  return {
    ...state,
    loading,
    refreshNow,
  };
}
