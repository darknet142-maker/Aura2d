/**
 * Bus Temps Réel Server-Sent Events (SSE) pour les espaces dédiés (/studio/:slug).
 * Permet de recevoir instantanément les messages Pro <-> Pro, Drop Matchs, contrats PDF
 * et réponses Admin SANS JAMAIS avoir à recharger la page.
 */
import { EventEmitter } from 'node:events';

export type PartnerLiveEventType =
  | 'CONNECTED'
  | 'COLLAB_MESSAGE'
  | 'COLLAB_STATUS'
  | 'DROP_MATCH'
  | 'ADMIN_MESSAGE'
  | 'CONTRACT_SHARED'
  | 'SECURITY_ALERT';

export interface PartnerLiveEventPayload {
  type: PartnerLiveEventType;
  portalId: string;
  title: string;
  preview?: string;
  refId?: string;
  lockedForFree?: boolean;
  timestampIso: string;
}

const bus = new EventEmitter();
bus.setMaxListeners(200);

function channelName(portalId: string): string {
  return `partner_live:${portalId}`;
}

export function publishPartnerLiveEvent(
  portalId: string,
  event: Omit<PartnerLiveEventPayload, 'portalId' | 'timestampIso'>
): void {
  if (!portalId) return;
  const payload: PartnerLiveEventPayload = {
    ...event,
    portalId,
    timestampIso: new Date().toISOString(),
  };
  bus.emit(channelName(portalId), payload);
}

export function subscribePartnerLiveEvents(
  portalId: string,
  listener: (event: PartnerLiveEventPayload) => void
): () => void {
  const ch = channelName(portalId);
  bus.on(ch, listener);
  return () => {
    bus.off(ch, listener);
  };
}
