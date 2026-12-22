import crypto from 'node:crypto';
import { UNIFIED_PLANS } from '../../src/shared/constants/plans.config.js';
import { getUserEffectivePlanId, withExclusiveLock } from './acidTokenEconomy.service.js';
import {
  loadDownloadTicketFromSupabase,
  persistDownloadTicketToSupabase,
} from './betaCloudPersistence.service.js';
import { enqueueCriticalServerlessWrite } from './serverlessWriteDrain.service.js';

export type DownloadQualityTier =
  | 'FLAC_LOSSLESS'
  | 'OPUS_192'
  | 'OPUS_128'
  | 'OPUS_64'
  | 'DATA_SAVER_64K'
  | 'STANDARD_128K'
  | 'HIRES_256K';

export interface SecureDownloadTicket {
  ticketId: string;
  userId: string;
  trackId: string;
  quality: DownloadQualityTier;
  status: 'PENDING' | 'CONFIRMED' | 'EXPIRED' | 'REJECTED';
  createdAtIso: string;
  expiresAtIso: string;
  downloadAuthToken?: string;
}

const MAX_TICKETS = 5_000;
const TICKET_TTL_MS = 120_000;
const tickets = new Map<string, SecureDownloadTicket>();
const userDownloadedTracks = new Map<string, Set<string>>();

function evictExpiredTickets(nowMs: number) {
  if (tickets.size < MAX_TICKETS) return;
  for (const [id, tk] of tickets) {
    if (Date.parse(tk.expiresAtIso) <= nowMs) {
      tickets.delete(id);
    }
  }
}

export function createSecureDownloadTicket(params: {
  userId: string;
  trackId: string;
  quality?: DownloadQualityTier;
  role?: string;
  nowMs?: number;
}): { success: true; ticket: SecureDownloadTicket } | { success: false; statusCode: number; error: string } {
  const nowMs = params.nowMs ?? Date.now();
  evictExpiredTickets(nowMs);

  const planId = getUserEffectivePlanId(params.userId, nowMs, params.role);
  const spec = UNIFIED_PLANS[planId];

  if (spec.offlineTrackCap === 0) {
    return {
      success: false,
      statusCode: 403,
      error: 'Le téléchargement hors-ligne requiert un Pass actif (24H, 7J ou Premium).',
    };
  }

  const downloaded = userDownloadedTracks.get(params.userId) ?? new Set<string>();
  if (
    spec.offlineTrackCap !== null &&
    !downloaded.has(params.trackId) &&
    downloaded.size >= spec.offlineTrackCap
  ) {
    return {
      success: false,
      statusCode: 403,
      error: `Quota hors-ligne atteint (${spec.offlineTrackCap} titres max pour ${spec.label}).`,
    };
  }

  const ticketId = crypto.randomUUID();
  const ticket: SecureDownloadTicket = {
    ticketId,
    userId: params.userId,
    trackId: params.trackId,
    quality: params.quality ?? spec.audioProfile,
    status: 'PENDING',
    createdAtIso: new Date(nowMs).toISOString(),
    expiresAtIso: new Date(nowMs + TICKET_TTL_MS).toISOString(),
  };

  tickets.set(ticketId, ticket);
  enqueueCriticalServerlessWrite('qrDownload.create_ticket', persistDownloadTicketToSupabase(ticket));
  return { success: true, ticket: { ...ticket } };
}

export async function flushDownloadTicketPersistence(ticketId: string): Promise<void> {
  const ticket = tickets.get(ticketId);
  if (ticket) {
    await persistDownloadTicketToSupabase(ticket);
  }
}

/**
 * Confirmation atomique usage unique liée à `authUser.id` (anti-IDOR, anti-replay, anti-TTL expiré).
 */
export async function confirmSecureDownloadTicket(params: {
  ticketId: string;
  authenticatedUserId: string;
  nowMs?: number;
}): Promise<
  | { success: true; downloadAuthToken: string; ticket: SecureDownloadTicket }
  | { success: false; statusCode: number; error: string }
> {
  return withExclusiveLock(`dl-ticket:${params.ticketId}`, async () => {
    const nowMs = params.nowMs ?? Date.now();
    let ticket = tickets.get(params.ticketId);
    if (!ticket) {
      const loaded = await loadDownloadTicketFromSupabase(params.ticketId);
      if (loaded) {
        ticket = {
          ...loaded,
          quality: loaded.quality as DownloadQualityTier,
        };
        tickets.set(ticket.ticketId, ticket);
      }
    }
    if (!ticket) {
      return { success: false, statusCode: 404, error: 'Ticket de téléchargement introuvable.' };
    }
    if (ticket.userId !== params.authenticatedUserId) {
      ticket.status = 'REJECTED';
      return {
        success: false,
        statusCode: 403,
        error: 'Accès refusé : ce ticket appartient à un autre compte.',
      };
    }
    if (ticket.status === 'CONFIRMED') {
      return {
        success: false,
        statusCode: 409,
        error: 'Ce ticket à usage unique a déjà été consommé (anti-rejeu).',
      };
    }
    if (ticket.status === 'REJECTED') {
      return { success: false, statusCode: 403, error: 'Ticket révoqué.' };
    }
    if (nowMs > Date.parse(ticket.expiresAtIso)) {
      ticket.status = 'EXPIRED';
      return {
        success: false,
        statusCode: 410,
        error: 'Ticket expiré (validité maximale de 120 secondes dépassée).',
      };
    }

    const token = crypto.randomBytes(32).toString('base64url');
    const confirmedAtIso = new Date(nowMs).toISOString();
    ticket.status = 'CONFIRMED';
    ticket.downloadAuthToken = token;

    const downloaded = userDownloadedTracks.get(ticket.userId) ?? new Set<string>();
    downloaded.add(ticket.trackId);
    userDownloadedTracks.set(ticket.userId, downloaded);

    await persistDownloadTicketToSupabase({
      ...ticket,
      confirmedAtIso,
    });

    return {
      success: true,
      downloadAuthToken: token,
      ticket: { ...ticket },
    };
  });
}

export function resetDownloadTicketsForTests(): void {
  tickets.clear();
  userDownloadedTracks.clear();
}
