import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import {
  adminSuspendUser,
  resetAuthStoreForTests,
} from '../server/services/authStore.service';
import { resetAuthRevocationsForTests } from '../server/middleware/auth';
import { AVATAR_PRESETS } from '../src/shared/constants/avatarPresets';
import { DropAvatar } from '../src/shared/ui/DropAvatar';
import { useAuthStore } from '../src/features/auth/stores/useAuthStore';
import { ListenerProfileView } from '../src/features/listener/profile/ListenerProfileView';
import type { AnalyticsAppUser } from '../src/components/ReusableAnalyticsSheets';

const TEST_ANALYTICS_USER: AnalyticsAppUser = {
  id: 'usr-test-profile',
  name: 'Kévin Mba',
  email: 'kevin@gmail.com',
  role: 'USER',
  joinedAt: '2026-12-01T10:00:00.000Z',
  avatar: 'KM',
  totalLikes: 0,
  totalListenSeconds: 3600,
  totalValidatedPlays: 12,
  totalLoops: 2,
  trackStats: {},
};

describe('Cycle de vie du compte, avatars SVG hors-ligne, verrou pseudo 6 mois & Profil épuré', () => {
  beforeEach(() => {
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    useAuthStore.setState({
      status: 'guest',
      user: null,
      accessToken: null,
      effectivePlanId: 'FREE',
      tokenBalance: 0,
      errorMessage: null,
      isSubmitting: false,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('rend tous les 12 avatars pré-enregistrés en SVG inline sans aucune requête réseau <img>', () => {
    expect(AVATAR_PRESETS).toHaveLength(12);
    for (const preset of AVATAR_PRESETS) {
      const { container, unmount } = render(
        <DropAvatar avatarId={preset.id} displayName={preset.label} size="md" />
      );
      expect(container.querySelector('svg')).not.toBeNull();
      expect(container.querySelector('img')).toBeNull();
      unmount();
    }
  });

  it('rejette un avatar externe hors-preset (400) et applique le verrou strict de 6 mois (180 jours) sur username', async () => {
    const app = createDropApiApp();
    vi.useFakeTimers();
    const t0 = new Date('2026-12-07T12:00:00.000Z');
    vi.setSystemTime(t0);

    const reg = await request(app).post('/api/auth/register').send({
      displayName: 'Kévin Mba',
      email: 'cooldown@drop.ga',
      password: 'Password241!',
    });
    expect(reg.status).toBe(201);
    const token = reg.body.accessToken as string;

    // Onboarding initial avec preset valide
    const onboard = await request(app)
      .post('/api/auth/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .send({
        displayName: 'Kévin Mba',
        username: 'kevin_initial',
        avatarUrl: 'preset:wave-gold',
        preferredGenres: ['NTCHAM', 'AFROBEATS'],
        favoriteArtists: [],
        acousticEnergy: 'BALANCED',
        preferredAudioQuality: 'STANDARD_128K',
        discoveryMode: 'BALANCED',
      });
    expect(onboard.status).toBe(200);
    expect(onboard.body.user.avatarUrl).toBe('preset:wave-gold');
    expect(onboard.body.user.canChangeUsername).toBe(false);
    expect(onboard.body.user.nextUsernameChangeAtIso).toBeTruthy();

    // Tentative de passer une URL externe au lieu d'un preset → 400
    const badAvatar = await request(app)
      .patch('/api/auth/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ avatarUrl: 'https://evil.example/avatar.svg' });
    expect(badAvatar.status).toBe(400);

    // Changement immédiat de displayName + avatar sans toucher au pseudo → 200 OK
    const updateAvatar = await request(app)
      .patch('/api/auth/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        displayName: 'Kévin Studio',
        avatarUrl: 'preset:crown-gold',
      });
    expect(updateAvatar.status).toBe(200);
    expect(updateAvatar.body.user.displayName).toBe('Kévin Studio');
    expect(updateAvatar.body.user.avatarUrl).toBe('preset:crown-gold');

    // Changement immédiat de username → bloqué 429 USERNAME_COOLDOWN_ACTIVE
    const blockedChange = await request(app)
      .patch('/api/auth/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ username: 'kevin_nouveau' });
    expect(blockedChange.status).toBe(429);
    expect(blockedChange.body.code).toBe('USERNAME_COOLDOWN_ACTIVE');
    expect(blockedChange.body.daysRemaining).toBeGreaterThanOrEqual(179);
    expect(blockedChange.body.nextUsernameChangeAtIso).toBeTruthy();

    // Avance temporelle de 181 jours (> 6 mois) + réauthentification avec jeton frais
    vi.setSystemTime(new Date(t0.getTime() + 181 * 86_400_000));
    const reLogin = await request(app).post('/api/auth/login').send({
      email: 'cooldown@drop.ga',
      password: 'Password241!',
    });
    expect(reLogin.status).toBe(200);
    const freshToken = reLogin.body.accessToken as string;

    const allowedChange = await request(app)
      .patch('/api/auth/profile')
      .set('Authorization', `Bearer ${freshToken}`)
      .send({ username: 'kevin_libreville' });
    expect(allowedChange.status).toBe(200);
    expect(allowedChange.body.user.username).toBe('kevin_libreville');
    expect(allowedChange.body.user.canChangeUsername).toBe(false);
  });

  it('gère la désactivation temporaire réversible et empêche l’auto-réactivation d’un compte suspendu par un admin', async () => {
    const app = createDropApiApp();
    const reg = await request(app).post('/api/auth/register').send({
      displayName: 'Pause User',
      email: 'pause@drop.ga',
      password: 'Password241!',
    });
    const token = reg.body.accessToken as string;
    const userId = reg.body.user.id as string;

    // Désactivation temporaire
    const deactRes = await request(app)
      .post('/api/auth/account/deactivate')
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'Pause examens' });
    expect(deactRes.status).toBe(200);
    expect(deactRes.body.accountStatus).toBe('DEACTIVATED');

    // Routes métier bloquées en 403 ACCOUNT_DEACTIVATED
    const blockedWallet = await request(app)
      .get('/api/tokens/wallet')
      .set('Authorization', `Bearer ${token}`);
    expect(blockedWallet.status).toBe(403);
    expect(blockedWallet.body.code).toBe('ACCOUNT_DEACTIVATED');

    // GET /api/auth/me reste autorisé pour afficher l'écran de réactivation
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.accountStatus).toBe('DEACTIVATED');

    // Réactivation volontaire réussie
    const reactRes = await request(app)
      .post('/api/auth/account/reactivate')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(reactRes.status).toBe(200);
    expect(reactRes.body.accountStatus).toBe('ACTIVE');

    // Le portefeuille fonctionne de nouveau
    const okWallet = await request(app)
      .get('/api/tokens/wallet')
      .set('Authorization', `Bearer ${token}`);
    expect(okWallet.status).toBe(200);

    // Un compte suspendu par l'administration NE PEUT PAS s'auto-réactiver (403)
    adminSuspendUser(userId);
    const adminBlocked = await request(app)
      .post('/api/auth/account/reactivate')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(adminBlocked.status).toBe(403);
  });

  it('exige une confirmation explicite et invalide immédiatement toute session après DELETE /api/auth/account', async () => {
    const app = createDropApiApp();
    const reg = await request(app).post('/api/auth/register').send({
      displayName: 'Delete User',
      email: 'delete@drop.ga',
      password: 'Password241!',
    });
    const token = reg.body.accessToken as string;

    const badConfirm = await request(app)
      .delete('/api/auth/account')
      .set('Authorization', `Bearer ${token}`)
      .send({ confirmation: 'OUI' });
    expect(badConfirm.status).toBe(400);
    expect(badConfirm.body.code).toBe('CONFIRMATION_REQUIRED');

    const delOk = await request(app)
      .delete('/api/auth/account')
      .set('Authorization', `Bearer ${token}`)
      .send({ confirmation: 'SUPPRIMER' });
    expect(delOk.status).toBe(200);
    expect(delOk.body.deleted).toBe(true);

    const afterMe = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(afterMe.status).toBe(401);
  });

  it('affiche la section Profil épurée à 3 onglets, le verrou 6 mois et les modales accessibles pause/suppression', async () => {
    const unlockDate = new Date(Date.now() + 180 * 86_400_000).toISOString();
    useAuthStore.setState({
      status: 'authenticated',
      user: {
        id: 'usr-test-profile',
        email: 'kevin@gmail.com',
        displayName: 'Kévin Mba',
        username: 'kevin_241',
        avatarUrl: 'preset:vinyl-ruby',
        onboardingCompleted: true,
        accountStatus: 'ACTIVE',
        canChangeUsername: false,
        nextUsernameChangeAtIso: unlockDate,
        role: 'LISTENER',
        preferences: {
          preferredGenres: ['NTCHAM', 'AFROBEATS'],
          favoriteArtists: [],
          acousticEnergy: 'BALANCED',
          preferredAudioQuality: 'STANDARD_128K',
          discoveryMode: 'BALANCED',
        },
      },
      accessToken: 'v1.fake',
      tokenBalance: 120,
    });

    render(
      <MemoryRouter>
        <ListenerProfileView
          user={TEST_ANALYTICS_USER}
          allTracksFlat={[]}
          currentTrackId="t-1"
          userPlaylists={[]}
          onCreatePlaylist={() => {}}
          onDeletePlaylist={() => {}}
          onToggleTrackInPlaylist={() => {}}
          likedTrackIds={{}}
          onToggleLike={() => {}}
          subscribedArtists={{}}
          onToggleSubscribeArtist={() => {}}
          onOpenEntityProfile={() => {}}
          onSelectTrackDetail={() => {}}
          onPlayOrToggleTrack={() => {}}
        />
      </MemoryRouter>
    );

    // 3 onglets épurés présents
    expect(screen.getByRole('tab', { name: /Bibliothèque/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Profil & Avatar/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Compte/i })).toBeTruthy();

    // Aller sur Profil & Avatar -> vérifier les 12 avatars et le champ @pseudo verrouillé 6 mois
    fireEvent.click(screen.getByRole('tab', { name: /Profil & Avatar/i }));
    expect(screen.getAllByRole('radio')).toHaveLength(12);
    const usernameInput = screen.getByLabelText(/Nom d'utilisateur/i) as HTMLInputElement;
    expect(usernameInput.disabled).toBe(true);
    expect(screen.getByText(/Verrouillé pendant 6 mois \(180 jours\)/i)).toBeTruthy();

    // Aller sur Compte -> vérifier que Pause & Suppression sont protégées et masquées par défaut
    fireEvent.click(screen.getByRole('tab', { name: /Compte/i }));
    expect(screen.queryByRole('button', { name: /Mettre en pause/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Supprimer le compte/i })).toBeNull();

    // Déplier la zone sensible -> boutons présents mais verrouillés tant que la case de sécurité n'est pas cochée
    fireEvent.click(screen.getByRole('button', { name: /Paramètres avancés & Zone sensible/i }));
    const pauseBtn = screen.getByRole('button', { name: /Mettre en pause/i }) as HTMLButtonElement;
    const deleteBtn = screen.getByRole('button', { name: /Supprimer le compte/i }) as HTMLButtonElement;
    expect(pauseBtn.disabled).toBe(true);
    expect(deleteBtn.disabled).toBe(true);

    // Cocher la case d'engagement -> les boutons se déverrouillent
    fireEvent.click(screen.getByRole('checkbox'));
    expect(pauseBtn.disabled).toBe(false);
    expect(deleteBtn.disabled).toBe(false);

    // Ouvrir la modale de désactivation puis la modale de suppression
    fireEvent.click(pauseBtn);
    expect(await screen.findByText(/Mettre votre compte en pause \?/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Annuler/i }));

    fireEvent.click(deleteBtn);
    expect(await screen.findByText(/Suppression définitive du compte/i)).toBeTruthy();

    const confirmBtn = screen.getByRole('button', {
      name: /Supprimer définitivement/i,
    }) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);

    const confirmInput = screen.getByPlaceholderText(/Saisissez SUPPRIMER/i);
    fireEvent.change(confirmInput, { target: { value: 'SUPPRIMER' } });
    expect(confirmBtn.disabled).toBe(false);
  });
});
