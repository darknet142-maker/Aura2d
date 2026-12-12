import { useEffect, useRef, useState } from 'react';

export interface PartnerLiveEvent {
  type:
    | 'CONNECTED'
    | 'COLLAB_MESSAGE'
    | 'COLLAB_STATUS'
    | 'DROP_MATCH'
    | 'ADMIN_MESSAGE'
    | 'CONTRACT_SHARED'
    | 'SECURITY_ALERT';
  portalId: string;
  title: string;
  preview?: string;
  refId?: string;
  lockedForFree?: boolean;
  timestampIso: string;
}

/**
 * Flux temps réel sans rechargement pour l'espace `/studio/:slug` :
 * - Ouvre une connexion SSE persistante vers `/api/partner/me/events` (latence < 100 ms)
 *   avec reconnexion exponentielle automatique en cas de coupure réseau ou rotation serverless.
 * - Déclenche `onEvent` instantanément et maintient un compteur `liveRefreshNonce` pour
 *   rafraîchir les chats et notifications à chaud, sans jamais recharger la page.
 */
export function usePartnerLiveStream(
  token: string | null,
  onEvent?: (event: PartnerLiveEvent) => void
) {
  const [isConnected, setIsConnected] = useState(false);
  const [liveRefreshNonce, setLiveRefreshNonce] = useState(0);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!token || typeof window === 'undefined' || typeof EventSource === 'undefined') {
      setIsConnected(false);
      return;
    }

    let closed = false;
    let source: EventSource | null = null;
    let reconnectTimer: number | null = null;
    let retryDelayMs = 1500;

    const connect = () => {
      if (closed) return;
      try {
        source = new EventSource(`/api/partner/me/events?token=${encodeURIComponent(token)}`);
        source.onopen = () => {
          retryDelayMs = 1500;
          setIsConnected(true);
        };
        source.onmessage = (ev) => {
          try {
            const parsed = JSON.parse(ev.data) as PartnerLiveEvent;
            if (parsed.type === 'CONNECTED') {
              setIsConnected(true);
              return;
            }
            setLiveRefreshNonce((n) => n + 1);
            onEventRef.current?.(parsed);
          } catch {
            // Ignore malformed SSE comment/payload
          }
        };
        source.onerror = () => {
          setIsConnected(false);
          source?.close();
          source = null;
          if (!closed) {
            reconnectTimer = window.setTimeout(() => {
              retryDelayMs = Math.min(15_000, Math.round(retryDelayMs * 1.6));
              connect();
            }, retryDelayMs);
          }
        };
      } catch {
        setIsConnected(false);
      }
    };

    connect();

    // Rafraîchissement léger de secours toutes les 6s si la page est visible (résilience multi-lambda Vercel)
    const fallbackPoll = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setLiveRefreshNonce((n) => n + 1);
      }
    }, 6_000);

    return () => {
      closed = true;
      setIsConnected(false);
      window.clearInterval(fallbackPoll);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      source?.close();
    };
  }, [token]);

  return { isConnected, liveRefreshNonce };
}
