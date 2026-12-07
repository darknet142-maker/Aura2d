import React from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import { resetAuthStoreForTests } from '../server/services/authStore.service';
import { resetAuthRevocationsForTests } from '../server/middleware/auth';
import { AuthPortalView } from '../src/features/listener/AuthPortalView';
import { useAuthStore } from '../src/features/auth/stores/useAuthStore';
import { REAL_CATALOGUE_SEED } from '../src/services/cloud/realCatalogueSeed';

describe('Connexion exclusive Google + Onboarding 3 étapes', () => {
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

  it('affiche exclusivement le bouton Google sur /auth (aucun champ mot de passe)', () => {
    render(
      <AuthPortalView
        authMode="LOGIN"
        setAuthMode={() => {}}
        authName=""
        setAuthName={() => {}}
        authEmail=""
        setAuthEmail={() => {}}
        setUserPlan={() => {}}
        catalogue={REAL_CATALOGUE_SEED}
        onQuickEnter={() => {}}
      />
    );

    expect(screen.getByRole('button', { name: /Continuer avec Google/i })).toBeTruthy();
    expect(screen.queryByPlaceholderText(/••••••••/i)).toBeNull();
    expect(screen.queryByLabelText(/Mot de passe/i)).toBeNull();
  });

  it('affiche le parcours de finalisation 3 étapes dès que Google est connecté sans onboarding', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      user: {
        id: 'usr-google-1',
        email: 'kevin@gmail.com',
        displayName: 'Kévin Mba',
        avatarUrl: null,
        username: null,
        onboardingCompleted: false,
        role: 'LISTENER',
      },
      accessToken: 'v1.test',
      checkUsernameAvailability: async (raw) => ({
        valid: true,
        available: true,
        normalized: raw.trim().toLowerCase(),
      }),
    });

    render(
      <AuthPortalView
        authMode="LOGIN"
        setAuthMode={() => {}}
        authName=""
        setAuthName={() => {}}
        authEmail=""
        setAuthEmail={() => {}}
        setUserPlan={() => {}}
        catalogue={REAL_CATALOGUE_SEED}
        onQuickEnter={() => {}}
      />
    );

    expect(screen.getByText(/Finalisez votre profil DROP/i)).toBeTruthy();
    expect(screen.getByText(/Compte Google vérifié/i)).toBeTruthy();
    expect(screen.getByDisplayValue('Kévin Mba')).toBeTruthy();

    // Attendre la validation temps réel du @pseudo disponible (debounce 280ms)
    expect(await screen.findByText(/disponible/i)).toBeTruthy();

    // Passer à l'étape 2 (Genres)
    fireEvent.click(screen.getByRole('button', { name: /Continuer/i }));
    expect(await screen.findByText(/Qu'aimez-vous écouter/i)).toBeTruthy();

    // Passer à l'étape 3 (Artistes & Signature audio)
    fireEvent.click(screen.getByRole('button', { name: /Continuer/i }));
    expect(await screen.findByText(/Calibrez votre studio/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Lancer mon expérience DROP/i })).toBeTruthy();
  });

  it('valide les endpoints /api/auth/username-available et /api/auth/onboarding (unicité + anti Mass Assignment)', async () => {
    const app = createDropApiApp();

    const regA = await request(app).post('/api/auth/register').send({
      displayName: 'Auditeur A',
      email: 'onboard-a@drop.ga',
      password: 'Password241!',
    });
    const regB = await request(app).post('/api/auth/register').send({
      displayName: 'Auditeur B',
      email: 'onboard-b@drop.ga',
      password: 'Password241!',
    });

    const tokenA = regA.body.accessToken as string;
    const tokenB = regB.body.accessToken as string;

    // Pseudo réservé refusé
    const reservedRes = await request(app)
      .get('/api/auth/username-available?username=admin')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(reservedRes.status).toBe(200);
    expect(reservedRes.body.available).toBe(false);

    // Pseudo valide disponible
    const availRes = await request(app)
      .get('/api/auth/username-available?username=kevin_241')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(availRes.status).toBe(200);
    expect(availRes.body.available).toBe(true);

    // Tentative de Mass Assignment (role: ADMIN) bloquée par Zod .strict()
    const attackRes = await request(app)
      .post('/api/auth/onboarding')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        displayName: 'Kévin Mba',
        username: 'kevin_241',
        preferredGenres: ['NTCHAM', 'AFROBEATS'],
        favoriteArtists: ['Khavap Mawa'],
        acousticEnergy: 'EXPLOSIVE',
        preferredAudioQuality: 'HIRES_256K',
        discoveryMode: 'LOCAL_SCENE',
        role: 'ADMIN',
      });
    expect(attackRes.status).toBe(400);

    // Finalisation légitime réussie
    const okRes = await request(app)
      .post('/api/auth/onboarding')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        displayName: 'Kévin Mba',
        username: 'kevin_241',
        preferredGenres: ['NTCHAM', 'AFROBEATS'],
        favoriteArtists: ['Khavap Mawa'],
        acousticEnergy: 'EXPLOSIVE',
        preferredAudioQuality: 'HIRES_256K',
        discoveryMode: 'LOCAL_SCENE',
      });
    expect(okRes.status).toBe(200);
    expect(okRes.body.user.username).toBe('kevin_241');
    expect(okRes.body.user.onboardingCompleted).toBe(true);
    expect(okRes.body.user.role).toBe('LISTENER');

    // User B ne peut pas reprendre le même pseudo (409)
    const dupRes = await request(app)
      .post('/api/auth/onboarding')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        displayName: 'Autre',
        username: 'kevin_241',
        preferredGenres: ['NTCHAM', 'RAP_DRILL'],
        favoriteArtists: [],
        acousticEnergy: 'BALANCED',
        preferredAudioQuality: 'STANDARD_128K',
        discoveryMode: 'BALANCED',
      });
    expect(dupRes.status).toBe(409);

    // Vérifier /api/auth/me retourne bien le profil finalisé
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.username).toBe('kevin_241');
    expect(meRes.body.user.onboardingCompleted).toBe(true);
  });
});
