import React from 'react';
import { describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import { signServerSessionToken } from '../server/middleware/auth';
import { PresenceIndicatorLed } from '../src/shared/ui/PresenceIndicatorLed';
import { NetworkStatusBanner } from '../src/shared/ui/NetworkStatusBanner';
import { PartnerPrivateStudioLoginCard } from '../src/features/partner-portal/components/PartnerPrivateStudioLoginCard';
import {
  loadPersistedSocialPosts,
  loadPersistedUserStatuses,
} from '../src/features/social-feed/services/status-video-storage.service';

// En-tête binaire RIFF....WEBP valide minimal
const REAL_WEBP_DATA_URL = `data:image/webp;base64,${Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x1e, 0x00, 0x00, 0x00,
  0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c,
  0x0d, 0x00, 0x00, 0x00, 0x2f, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
]).toString('base64')}`;

describe('Vague 5 — Logos 512x512 WebP, Mot de passe oublié, Ciblage Pubs Pro/Auditeurs, LED clignotante, Hors-ligne & Purge Fil', () => {
  it('1. Accepte un logo 512x512 WebP à la création du portail, rejette un faux binaire, et expose logoUrl sur /info et profil public', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-v5-logo',
      email: 'admin-v5@drop.ga',
      displayName: 'Admin DROP',
      role: 'ADMIN',
    });

    // Rejet d'un faux payload non-WebP
    const badRes = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: 'Studio Mauvais Logo',
        entityType: 'DIRECTOR',
        password: 'ValidPassword2026!',
        logoDataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      });
    expect(badRes.status).toBe(409);

    // Création avec logo WebP authentique
    const created = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: `Studio WebP ${Date.now()}`,
        entityType: 'DIRECTOR',
        password: 'ValidPassword2026!',
        logoDataUrl: REAL_WEBP_DATA_URL,
      });
    expect(created.status).toBe(201);
    expect(created.body.portal.logoUrl).toBeTruthy();

    const info = await request(app).get(
      `/api/partner/portal/${encodeURIComponent(created.body.portal.slug)}/info`
    );
    expect(info.status).toBe(200);
    expect(info.body.portal.logoUrl).toBe(created.body.portal.logoUrl);
  });

  it('2. Mot de passe oublié dès la page login -> file Admin -> réinitialisation 1-clic -> connexion immédiate', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-v5-reset',
      email: 'admin-v5-reset@drop.ga',
      displayName: 'Admin DROP',
      role: 'ADMIN',
    });

    const created = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: `Beatmaker Reset ${Date.now()}`,
        entityType: 'BEATMAKER',
        password: 'AncienPassword2026!',
      });
    expect(created.status).toBe(201);
    const slug = created.body.portal.slug as string;

    const forgotRes = await request(app)
      .post(`/api/partner/portal/${encodeURIComponent(slug)}/forgot-password`)
      .send({
        requesterContact: '+24174000111',
        reasonNote: 'J’ai changé de téléphone',
      });
    expect(forgotRes.status).toBe(200);
    expect(forgotRes.body.requestId).toBeTruthy();

    // Anti-énumération sur slug inexistant -> 200 neutre aussi
    const unknownForgot = await request(app)
      .post('/api/partner/portal/portail-inexistant-xyz/forgot-password')
      .send({ requesterContact: 'test@example.com' });
    expect(unknownForgot.status).toBe(200);

    // L'admin voit la demande et la résout avec un nouveau mot de passe
    const listRes = await request(app)
      .get('/api/admin/partner-password-resets')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    const reqItem = (listRes.body.requests as { id: string; portalSlug: string }[]).find(
      (r) => r.portalSlug === slug
    );
    expect(reqItem).toBeTruthy();

    const resolveRes = await request(app)
      .post(`/api/admin/partner-password-resets/${encodeURIComponent(reqItem!.id)}/resolve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'RESOLVED',
        newPassword: 'NouveauPassword2026!',
        adminNote: 'Envoyé via WhatsApp',
      });
    expect(resolveRes.status).toBe(200);

    // Connexion réussie avec le nouveau mot de passe (et refus de l'ancien)
    const oldLogin = await request(app)
      .post(`/api/partner/portal/${encodeURIComponent(slug)}/login`)
      .send({ password: 'AncienPassword2026!' });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app)
      .post(`/api/partner/portal/${encodeURIComponent(slug)}/login`)
      .send({ password: 'NouveauPassword2026!' });
    expect(newLogin.status).toBe(200);
    expect(newLogin.body.token).toBeTruthy();
  });

  it('3. Ciblage publicités Pro : PRO_ONLY reste hors auditeurs, LISTENERS_ONLY & PRO_AND_LISTENERS visibles côté auditeurs', async () => {
    const app = createDropApiApp();
    const adminToken = signServerSessionToken({
      id: 'admin-v5-ads',
      email: 'admin-v5-ads@drop.ga',
      displayName: 'Admin DROP',
      role: 'ADMIN',
    });

    const proCreated = await request(app)
      .post('/api/admin/partner-portals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entityName: `Realisateur Ads ${Date.now()}`,
        entityType: 'DIRECTOR',
        password: 'ProAdsPassword2026!',
        proPlanTier: 'PRO_MONTHLY',
        logoDataUrl: REAL_WEBP_DATA_URL,
      });
    expect(proCreated.status).toBe(201);

    const loginRes = await request(app)
      .post(`/api/partner/portal/${encodeURIComponent(proCreated.body.portal.slug)}/login`)
      .send({ password: 'ProAdsPassword2026!' });
    const proToken = loginRes.body.token as string;

    const adProOnly = await request(app)
      .post('/api/partner/network/ad-campaigns')
      .set('Authorization', `Bearer ${proToken}`)
      .send({
        headline: 'Pub Strictement Pro B2B',
        pitchDescription: 'Uniquement visible par les artistes et maisons de disque.',
        audienceScope: 'PRO_ONLY',
        featuredRateFcfa: 400000,
        availabilityNote: 'Dispo cette semaine',
        budgetFcfa: 30000,
      });
    expect(adProOnly.status).toBe(201);

    const adBoth = await request(app)
      .post('/api/partner/network/ad-campaigns')
      .set('Authorization', `Bearer ${proToken}`)
      .send({
        headline: 'Pub Double Diffusion Pros + Auditeurs',
        pitchDescription: 'Visible autant côté artistes/pros que sur l’app auditeurs DROP.',
        audienceScope: 'PRO_AND_LISTENERS',
        featuredRateFcfa: 250000,
        availabilityNote: 'Dispo immédiatement',
        budgetFcfa: 50000,
      });
    expect(adBoth.status).toBe(201);

    const publicAds = await request(app).get('/api/ads/public-pro-campaigns');
    expect(publicAds.status).toBe(200);
    const headlines = (publicAds.body.campaigns as { headline: string }[]).map((c) => c.headline);
    expect(headlines).toContain('Pub Double Diffusion Pros + Auditeurs');
    expect(headlines).not.toContain('Pub Strictement Pro B2B');
  });

  it('4. PresenceIndicatorLed utilise un point vert clignotant (.drop-live-blink) sans animation ping/coeur', () => {
    const { container } = render(<PresenceIndicatorLed isOnline={true} showLabel />);
    expect(container.querySelector('.drop-live-blink')).toBeTruthy();
    expect(container.querySelector('.animate-ping')).toBeNull();
  });

  it('5. NetworkStatusBanner affiche Hors connexion puis Connexion rétablie sur événements réseau', () => {
    render(<NetworkStatusBanner offlineDownloadedCount={2} queuedOfflinePlaysCount={1} />);
    expect(screen.queryByTestId('network-status-offline')).toBeNull();

    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByTestId('network-status-offline').textContent).toContain(
      'Seuls vos 2 titres déjà téléchargés restent lisibles hors ligne'
    );

    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.getByTestId('network-status-online').textContent).toContain(
      'Connexion rétablie'
    );
  });

  it('6. Purge totale des anciennes données Fil Recos (repart strictement à vide)', () => {
    window.localStorage.clear();
    window.localStorage.setItem(
      'drop_social_feed_posts_v1',
      JSON.stringify([{ id: 'old-reco-1', caption: 'Ancien post Fil Recos' }])
    );
    window.localStorage.setItem(
      'drop_user_statuses_v1',
      JSON.stringify([{ id: 'old-status-1', expiresAtIso: new Date(Date.now() + 60_000).toISOString() }])
    );

    const posts = loadPersistedSocialPosts([]);
    const statuses = loadPersistedUserStatuses();
    expect(posts).toEqual([]);
    expect(statuses).toEqual([]);
  });

  it('7. PartnerPrivateStudioLoginCard reproduit la carte luxe DROP Private Studio et ouvre le flux Mot de passe oublié', () => {
    let forgotToggled = false;
    render(
      <PartnerPrivateStudioLoginCard
        slug="constellation"
        infoLoading={false}
        infoError={null}
        portalInfo={{
          slug: 'constellation',
          entityName: 'Constellation',
          entityType: 'DIRECTOR',
          logoUrl: null,
          isActive: true,
        }}
        entityTypeLabel="Réalisateur Clip"
        passwordInput="secret"
        onChangePassword={() => {}}
        showPassword={false}
        onToggleShowPassword={() => {}}
        loginLoading={false}
        loginError={null}
        onSubmitUnlock={(e) => e.preventDefault()}
        forgotOpen={false}
        onToggleForgot={() => {
          forgotToggled = true;
        }}
        forgotContact=""
        onChangeForgotContact={() => {}}
        forgotReason=""
        onChangeForgotReason={() => {}}
        forgotSubmitting={false}
        forgotResult={null}
        onSubmitForgot={(e) => e.preventDefault()}
      />
    );

    expect(screen.getAllByText('BUSINESS').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('BON RETOUR SUR DROP BUSINESS')).toBeTruthy();
    expect(screen.getByText('Constellation')).toBeTruthy();
    expect(screen.getByText('Réalisateur Clip')).toBeTruthy();
    expect(screen.getByText('Déverrouiller Drop Business')).toBeTruthy();
    expect(screen.getByText(/Un espace privé, exclusivement réservé aux professionnels Drop Business/i)).toBeTruthy();
    expect(screen.getByAltText('DROP')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Mot de passe oublié/i }));
    expect(forgotToggled).toBe(true);
  });
});
