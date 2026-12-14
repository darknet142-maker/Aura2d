// @vitest-environment jsdom
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import { resetAuthStoreForTests } from '../server/services/authStore.service';
import {
  resetAuthRevocationsForTests,
  signServerSessionToken,
  SUPER_ADMIN_GOD_EMAIL,
} from '../server/middleware/auth';
import { NetworkStatusBanner } from '../src/shared/ui/NetworkStatusBanner';
import { UserIdentityAndActionsCard } from '../src/features/backoffice/components/drilldowns/user/UserIdentityAndActionsCard';
import { useAuthStore } from '../src/features/auth/stores/useAuthStore';
import type { AppUser } from '../src/shared/types/domain.types';

describe('Résilience Hors-Ligne + Carte Hors-Connexion + Suppression Utilisateur Super Admin Uniquement', () => {
  beforeEach(() => {
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('ne déconnecte JAMAIS un utilisateur authentifié lorsque le réseau tombe (hydrateSession & refreshProfile hors-ligne)', async () => {
    const mockUser = {
      id: 'usr-offline-01',
      email: 'offline@drop.test',
      displayName: 'Auditeur Hors-Ligne',
      role: 'LISTENER' as const,
    };
    window.localStorage.setItem('drop_session_token_v1', 'fake-token-123');
    window.localStorage.setItem(
      'drop_cached_auth_profile_v1',
      JSON.stringify({
        user: mockUser,
        effectivePlanId: 'PREMIUM_MENSUEL',
        tokenBalance: 40,
        cachedAtMs: Date.now(),
      })
    );

    const origOnlineDescriptor = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      get: () => false,
    });

    try {
      await useAuthStore.getState().hydrateSession();
      expect(useAuthStore.getState().status).toBe('authenticated');
      expect(useAuthStore.getState().user?.id).toBe('usr-offline-01');
      expect(useAuthStore.getState().effectivePlanId).toBe('PREMIUM_MENSUEL');

      await useAuthStore.getState().refreshProfile();
      expect(useAuthStore.getState().status).toBe('authenticated');
      expect(useAuthStore.getState().user?.id).toBe('usr-offline-01');
    } finally {
      if (origOnlineDescriptor) {
        Object.defineProperty(Navigator.prototype, 'onLine', origOnlineDescriptor);
      } else {
        Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => true });
      }
    }
  });

  it('affiche la carte claire Hors-Connexion, rassure sur le maintien de session et permet de la réduire', () => {
    render(
      <NetworkStatusBanner
        offlineDownloadedCount={4}
        queuedOfflinePlaysCount={2}
        effectivelyOnline={false}
      />
    );

    const card = screen.getByTestId('network-status-offline');
    expect(card.textContent).toContain('Connexion internet interrompue');
    expect(card.textContent).toContain('Votre session DROP reste active');
    expect(card.textContent).toContain('4 titres déjà téléchargés');
    expect(card.textContent).toContain('2 écoutes hors-ligne en attente');

    // Réduction en pilule compacte puis réouverture
    fireEvent.click(screen.getByTestId('network-offline-minimize-btn'));
    expect(screen.getByTestId('network-status-offline-minimized')).toBeTruthy();
    fireEvent.click(screen.getByText(/Hors connexion · Session conservée/i));
    expect(screen.getByTestId('network-status-offline')).toBeTruthy();
  });

  it('réserve DELETE /api/admin/users/:userId EXCLUSIVEMENT au Super Administrateur (403 pour Admin classique, 200 pour Super Admin)', async () => {
    const app = createDropApiApp();

    // 1. Créer un utilisateur cible
    const regTarget = await request(app).post('/api/auth/register').send({
      email: 'target.delete@drop.test',
      password: 'Password123!',
      displayName: 'Cible Suppression',
    });
    expect(regTarget.status).toBe(201);
    const targetId = regTarget.body.user.id as string;
    const targetToken = regTarget.body.accessToken as string;

    // 2. Un utilisateur standard reçoit 403
    const userAttempt = await request(app)
      .delete(`/api/admin/users/${encodeURIComponent(targetId)}`)
      .set('Authorization', `Bearer ${targetToken}`);
    expect(userAttempt.status).toBe(403);

    // 3. Un Admin classique (NON Super Admin) reçoit 403 SUPER_ADMIN_ONLY
    const standardAdminToken = signServerSessionToken({
      id: 'adm-standard-01',
      email: 'admin.standard@drop.test',
      displayName: 'Admin Classique',
      role: 'ADMIN',
    });
    const adminAttempt = await request(app)
      .delete(`/api/admin/users/${encodeURIComponent(targetId)}`)
      .set('Authorization', `Bearer ${standardAdminToken}`);
    expect(adminAttempt.status).toBe(403);
    expect(adminAttempt.body.code).toBe('SUPER_ADMIN_ONLY');

    // 4. Le Super Administrateur supprime son propre compte -> 403 interdit
    const superAdminToken = signServerSessionToken({
      id: 'adm-god-001',
      email: SUPER_ADMIN_GOD_EMAIL,
      displayName: 'Ghislain Super Admin',
      role: 'ADMIN',
    });
    const selfDeleteAttempt = await request(app)
      .delete('/api/admin/users/adm-god-001')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(selfDeleteAttempt.status).toBe(403);
    expect(selfDeleteAttempt.body.code).toBe('CANNOT_DELETE_SUPER_ADMIN');

    // 5. Le Super Administrateur supprime l'utilisateur cible -> 200 + révocation immédiate
    const superAdminDelete = await request(app)
      .delete(`/api/admin/users/${encodeURIComponent(targetId)}`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(superAdminDelete.status).toBe(200);
    expect(superAdminDelete.body.deletedUserId).toBe(targetId);

    // L'ancien token de l'utilisateur supprimé est immédiatement rejeté
    const meAfterDelete = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${targetToken}`);
    expect([401, 403]).toContain(meAfterDelete.status);
  });

  it('masque le bouton Supprimer pour un Admin classique et l’affiche avec confirmation SUPPRIMER pour le Super Admin', () => {
    const targetUser: AppUser = {
      id: 'usr-ui-del-1',
      name: 'Test Auditeur',
      email: 'auditeur@drop.test',
      role: 'USER',
      plan: 'FREE',
      joinedAt: '2026-12-10',
      avatar: 'TA',
      totalLikes: 0,
      totalListenSeconds: 120,
      totalValidatedPlays: 2,
      totalLoops: 0,
      trackStats: {},
    };

    // Admin standard : bouton totalement absent
    useAuthStore.setState({
      status: 'authenticated',
      accessToken: 'tok-std',
      user: {
        id: 'adm-std',
        email: 'admin@drop.test',
        displayName: 'Admin Std',
        role: 'ADMIN',
        isSuperAdminGod: false,
      },
    });
    const { rerender } = render(<UserIdentityAndActionsCard user={targetUser} />);
    expect(screen.queryByTestId('superadmin-delete-user-btn')).toBeNull();

    // Super Admin : bouton visible + confirmation explicite "SUPPRIMER"
    useAuthStore.setState({
      status: 'authenticated',
      accessToken: 'tok-god',
      user: {
        id: 'adm-god',
        email: SUPER_ADMIN_GOD_EMAIL,
        displayName: 'Super Admin',
        role: 'ADMIN',
        isSuperAdminGod: true,
      },
    });
    rerender(<UserIdentityAndActionsCard user={targetUser} onUserDeleted={vi.fn()} />);
    const deleteBtn = screen.getByTestId('superadmin-delete-user-btn');
    fireEvent.click(deleteBtn);

    const submitBtn = screen.getByTestId('superadmin-delete-confirm-submit') as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);
    fireEvent.change(screen.getByTestId('superadmin-delete-confirm-input'), {
      target: { value: 'SUPPRIMER' },
    });
    expect(submitBtn.disabled).toBe(false);
  });
});
