import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import { signServerSessionToken } from '../server/middleware/auth';
import { QueueModal } from '../src/components/player/modals/QueueModal';
import { FullscreenLyricsModal } from '../src/components/player/modals/FullscreenLyricsModal';
import type { PlayerTrackItem } from '../src/components/player/types';

const SAMPLE_TRACK: PlayerTrackItem = {
  id: 'tr-v4-1',
  title: 'Nuit à Épamboa',
  artist: 'Khavap Mawa',
  album: 'Single',
  category: 'Ntcham',
  cover: '',
  duration: 195,
  dropStart: 30,
  dropDuration: 30,
  realPlays: 42,
  likesCount: 5,
  labelName: 'Indépendant',
  lastActivityAgo: 'maintenant',
  lyrics: [],
};

describe('Vague 4 — Déduplication Match Mutuel, Zéro effet de bord DELIVERED & WCAG Modales Lecteur', () => {
  it('1. Déduplique strictement les Matchs Mutuels (A <-> B = 1 seul match, jamais 2 doublons)', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-v4-match',
      email: 'admin-v4@drop.ga',
      displayName: 'Admin DROP',
      role: 'ADMIN',
    });

    const pA = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: `Artiste V4 ${Date.now()}`,
        entityType: 'ARTIST',
        proPlanTier: 'PRO_MONTHLY',
        password: 'MatchPass2026!',
      });
    const pB = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: `Real V4 ${Date.now()}`,
        entityType: 'DIRECTOR',
        proPlanTier: 'PRO_MONTHLY',
        password: 'MatchPass2026!',
      });

    const tokenA = (
      await request(app)
        .post(`/api/partner/portal/${pA.body.portal.slug}/login`)
        .send({ password: 'MatchPass2026!' })
    ).body.token as string;
    const tokenB = (
      await request(app)
        .post(`/api/partner/portal/${pB.body.portal.slug}/login`)
        .send({ password: 'MatchPass2026!' })
    ).body.token as string;

    const wishA = await request(app)
      .post('/api/partner/network/matches')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        targetPortalId: pB.body.portal.id,
        targetName: pB.body.portal.entityName,
        projectScope: 'FUTURE_PROJECT',
        desiredRole: 'CLIP_DIRECTION',
        visibilityMode: 'NOTIFY_DIRECT',
      });
    expect(wishA.status).toBe(201);

    const wishB = await request(app)
      .post('/api/partner/network/matches')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        targetPortalId: pA.body.portal.id,
        targetName: pA.body.portal.entityName,
        projectScope: 'FUTURE_PROJECT',
        desiredRole: 'CLIP_DIRECTION',
        visibilityMode: 'NOTIFY_DIRECT',
      });
    expect(wishB.status).toBe(201);
    expect(wishB.body.isMutualMatch).toBe(true);

    const ovA = await request(app)
      .get('/api/partner/network/matches')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(ovA.status).toBe(200);
    expect(ovA.body.mutualMatches).toHaveLength(1);

    const ovB = await request(app)
      .get('/api/partner/network/matches')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(ovB.status).toBe(200);
    expect(ovB.body.mutualMatches).toHaveLength(1);
  });

  it('2. Consulter un profil Pro public NE marque PAS ses messages privés comme DELIVERED', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-v4-deliv',
      email: 'admin-v4-deliv@drop.ga',
      displayName: 'Admin DROP',
      role: 'ADMIN',
    });

    const pSender = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: `Sender V4 ${Date.now()}`,
        entityType: 'ARTIST',
        proPlanTier: 'PRO_MONTHLY',
        password: 'DelivPass2026!',
      });
    const pTarget = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: `Target V4 ${Date.now()}`,
        entityType: 'BEATMAKER',
        proPlanTier: 'PRO_MONTHLY',
        password: 'DelivPass2026!',
      });
    const pVisitor = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: `Visitor V4 ${Date.now()}`,
        entityType: 'DIRECTOR',
        proPlanTier: 'PRO_MONTHLY',
        password: 'DelivPass2026!',
      });

    const senderToken = (
      await request(app)
        .post(`/api/partner/portal/${pSender.body.portal.slug}/login`)
        .send({ password: 'DelivPass2026!' })
    ).body.token as string;
    const visitorToken = (
      await request(app)
        .post(`/api/partner/portal/${pVisitor.body.portal.slug}/login`)
        .send({ password: 'DelivPass2026!' })
    ).body.token as string;

    const openRes = await request(app)
      .post('/api/partner/network/collaborations/instant-open')
      .set('Authorization', `Bearer ${senderToken}`)
      .send({ targetPortalId: pTarget.body.portal.id });
    const collabId = openRes.body.collaborationId as string;

    await request(app)
      .post(`/api/partner/network/collaborations/${encodeURIComponent(collabId)}/messages`)
      .set('Authorization', `Bearer ${senderToken}`)
      .send({ body: 'Dispo pour une prod cette semaine ?' });

    // Un visiteur tiers consulte le profil public de Target (Target ne s'est jamais connecté)
    const profRes = await request(app)
      .get(`/api/partner/network/profiles/${encodeURIComponent(pTarget.body.portal.id)}`)
      .set('Authorization', `Bearer ${visitorToken}`);
    expect(profRes.status).toBe(200);

    // Le message de Sender doit toujours être 'SENT' (jamais 'DELIVERED') !
    const senderCollabs = await request(app)
      .get('/api/partner/network/collaborations')
      .set('Authorization', `Bearer ${senderToken}`);
    const thread = senderCollabs.body.collaborations.find(
      (c: { id: string }) => c.id === collabId
    );
    const lastMsg = thread.messages[thread.messages.length - 1];
    expect(lastMsg.deliveryStatus).toBe('SENT');
  });

  it('3. QueueModal WCAG 2.2 AA & FullscreenLyricsModal sans paroles inventées', () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();

    render(
      <QueueModal
        isOpen={true}
        catalogue={[
          {
            id: 'a1',
            albumTitle: 'Single',
            artist: 'Khavap Mawa',
            category: 'Ntcham',
            year: '2026',
            tracks: [SAMPLE_TRACK],
          },
        ]}
        albumIdx={0}
        trackIdx={0}
        isPlaying={true}
        onClose={onClose}
        onSelectTrack={onSelect}
        formatCompactPlays={(n) => String(n)}
        formatTime={(s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`}
      />
    );

    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Écouter Nuit à Épamboa/i }));
    expect(onSelect).toHaveBeenCalledWith(0, 0);

    render(
      <FullscreenLyricsModal
        isOpen={true}
        currentTrack={SAMPLE_TRACK}
        currentTime={10}
        isPlaying={false}
        activeLyricIdx={0}
        onClose={vi.fn()}
        onTogglePlay={vi.fn()}
        onSeek={vi.fn()}
      />
    );

    expect(screen.queryByText(/Rythme & Groove du titre/i)).toBeNull();
    expect(screen.queryByText(/Puissance maximale DROP/i)).toBeNull();
    expect(screen.getByText(/Paroles non encore publiées/i)).toBeTruthy();
  });
});
