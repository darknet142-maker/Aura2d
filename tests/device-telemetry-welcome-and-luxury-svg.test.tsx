import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import {
  resetAuthStoreForTests,
  seedPrivilegedAdminForServerOrTest,
} from '../server/services/authStore.service';
import { resetAuthRevocationsForTests } from '../server/middleware/auth';
import { resetDeviceTelemetryForTests } from '../server/services/deviceTelemetryServer.service';
import {
  cleanWebGlRendererString,
  inferIphoneModelFromGeometry,
  resolveAdvancedDeviceProfile,
} from '../src/shared/services/deviceTelemetry.service';
import {
  RETURN_BRIEFING_ABSENCE_MS,
  WelcomeBriefingStage,
  evaluateReturnBriefingEligibility,
  getTimeOfDayGreeting,
  markUserActiveVisit,
} from '../src/features/listener/components/WelcomeBriefingStage';
import { AVATAR_PRESETS } from '../src/shared/constants/avatarPresets';
import { DropAvatar } from '../src/shared/ui/DropAvatar';
import {
  DropCrownIcon,
  DropDeviceLaptopIcon,
  DropDevicePhoneIcon,
  DropFlameIcon,
  DropPlayIcon,
  DropVaultShieldIcon,
} from '../src/shared/ui/PremiumIcons';
import { REAL_CATALOGUE_SEED } from '../src/services/cloud/realCatalogueSeed';

describe('Télémétrie matérielle réelle, Briefing de Bienvenue Acteur & Avatars SVG Luxe', () => {
  beforeEach(() => {
    resetAuthStoreForTests();
    resetAuthRevocationsForTests();
    resetDeviceTelemetryForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('détecte fidèlement un iPhone 13 simple (390×844 @3x) et un PC Portable Windows 11 GPU NVIDIA (sans jamais inventer iPhone 15 ni MacBook)', () => {
    // 1. iPhone 13 simple
    const iphone13 = resolveAdvancedDeviceProfile({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
      platform: 'iPhone',
      maxTouchPoints: 5,
      screenWidth: 390,
      screenHeight: 844,
      devicePixelRatio: 3,
      gpuRenderer: 'Apple GPU',
      isPwa: false,
      timezone: 'Africa/Libreville',
      language: 'fr-FR',
      deviceFingerprint: 'fp-iphone13-test',
    });

    expect(iphone13.deviceType).toBe('MOBILE');
    expect(iphone13.deviceBrand).toBe('Apple');
    expect(iphone13.deviceModel).toContain('iPhone 13');
    expect(iphone13.deviceModel).not.toContain('iPhone 15');
    expect(iphone13.osName).toBe('iOS');
    expect(iphone13.osVersion).toBe('18.2');
    expect(iphone13.browserName).toBe('Safari');
    expect(inferIphoneModelFromGeometry(390, 844, 3)).toBe('iPhone 13 / 12 / 14');

    // 2. PC Portable Windows 11 (type HP Victus avec RTX Laptop GPU)
    const cleanedGpu = cleanWebGlRendererString(
      'ANGLE (NVIDIA, NVIDIA GeForce RTX 3050 Laptop GPU (0x000025A2) Direct3D11 vs_5_0 ps_5_0, D3D11)'
    );
    expect(cleanedGpu).toBe('NVIDIA GeForce RTX 3050 Laptop GPU');

    const victusWin11 = resolveAdvancedDeviceProfile({
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      platform: 'Win32',
      maxTouchPoints: 0,
      screenWidth: 1920,
      screenHeight: 1080,
      devicePixelRatio: 1.25,
      hardwareConcurrency: 12,
      deviceMemory: 16,
      gpuRenderer: cleanedGpu,
      uaHints: {
        platform: 'Windows',
        platformVersion: '15.0.0',
        architecture: 'x86',
        bitness: '64',
        fullVersionList: [{ brand: 'Google Chrome', version: '131.0.6778.86' }],
        mobile: false,
      },
      isPwa: false,
      timezone: 'Africa/Libreville',
      language: 'fr-FR',
      deviceFingerprint: 'fp-victus-test',
    });

    expect(victusWin11.deviceType).toBe('DESKTOP');
    expect(victusWin11.osName).toBe('Windows');
    expect(victusWin11.osVersion).toBe('11');
    expect(victusWin11.deviceModel).toContain('PC Portable Windows 11');
    expect(victusWin11.deviceLabel).toContain('NVIDIA RTX 3050 Laptop');
    expect(victusWin11.deviceLabel).not.toContain('macOS');
    expect(victusWin11.deviceLabel).not.toContain('MacBook');
    expect(victusWin11.cpuCores).toBe(12);
    expect(victusWin11.memoryGb).toBe(16);
  });

  it('enregistre et retourne les vrais appareils via /api/auth/device-heartbeat et /api/admin/devices/:userId', async () => {
    const app = createDropApiApp();

    const listenerReg = await request(app).post('/api/auth/register').send({
      displayName: 'Chloe Nze',
      email: 'chloe@drop.ga',
      password: 'Password241!',
    });
    const listenerToken = listenerReg.body.accessToken as string;
    const listenerId = listenerReg.body.user.id as string;

    seedPrivilegedAdminForServerOrTest({
      email: 'admin@drop.ga',
      password: 'DropAdmin!241',
      displayName: 'Admin DROP',
    });
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@drop.ga',
      password: 'DropAdmin!241',
    });
    expect(adminLogin.status).toBe(200);
    const adminToken = adminLogin.body.accessToken as string;

    const hbRes = await request(app)
      .post('/api/auth/device-heartbeat')
      .set('Authorization', `Bearer ${listenerToken}`)
      .set('x-vercel-ip-city', 'Libreville')
      .set('x-vercel-ip-country', 'GA')
      .send({
        deviceFingerprint: 'fp-iphone-13-chloe',
        deviceLabel: 'iPhone 13 / 12 / 14 (Safari 18)',
        deviceType: 'MOBILE',
        deviceBrand: 'Apple',
        deviceModel: 'iPhone 13 / 12 / 14',
        osName: 'iOS',
        osVersion: '18.2',
        browserName: 'Safari',
        browserVersion: '18',
        gpuRenderer: 'Apple GPU',
        screenResolution: '390×844 @3x',
        isPwa: false,
      });
    expect(hbRes.status).toBe(200);
    expect(hbRes.body.device.geoLabel).toBe('Libreville, GA');

    const listRes = await request(app)
      .get(`/api/admin/devices/${encodeURIComponent(listenerId)}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.devices).toHaveLength(1);
    expect(listRes.body.devices[0].deviceModel).toBe('iPhone 13 / 12 / 14');

    // Révocation réelle
    const revokeRes = await request(app)
      .post(`/api/admin/devices/${encodeURIComponent(listRes.body.devices[0].id)}/revoke`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.device.status).toBe('REVOKED');
  });

  it('affiche le Briefing de Bienvenue Acteur avec salutation horaire, perte d’inactivité, Top 10 Artistes et 4 missions interactives', async () => {
    expect(getTimeOfDayGreeting(9)).toBe('Bonjour');
    expect(getTimeOfDayGreeting(21)).toBe('Bonsoir');

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 'ok',
          briefing: {
            previousLastActiveAtIso: '2026-09-01T10:00:00.000Z',
            daysSinceLastVisit: 97,
            inactivityPenaltyPoints: 358,
            currentInfluencePoints: 142,
            previousRank: 1143,
            currentRank: 1203,
            totalRankedMembers: 2400,
            tierLabel: 'Membre Émergent',
            nextTierLabel: 'Découvreur Actif',
            pointsToNextTier: 58,
            isFirstVisit: false,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const onComplete = vi.fn();
    render(
      <WelcomeBriefingStage
        user={{
          id: 'usr-chloe',
          email: 'chloe@gmail.com',
          displayName: 'Chloe Nze',
          username: 'chloe_241',
          avatarUrl: 'preset:crown-gold',
          onboardingCompleted: true,
          accountStatus: 'ACTIVE',
          role: 'LISTENER',
        }}
        accessToken="v1.fake"
        catalogue={REAL_CATALOGUE_SEED}
        onComplete={onComplete}
      />
    );

    expect(screen.getByText(/(Bonjour|Bonsoir) Chloe\./i)).toBeTruthy();
    expect(screen.getByText(/Nous espérons que vous avez la bonne santé/i)).toBeTruthy();
    expect(await screen.findByText(/358 points/i)).toBeTruthy();
    expect(screen.getByText(/97 jours/i)).toBeTruthy();
    expect(screen.getByText(/Top 10 des meilleurs artistes DROP/i)).toBeTruthy();
    expect(screen.getByText(/Filmer une vidéo réaction 30s/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Entrer sur la scène DROP/i }));
    expect(onComplete).toHaveBeenCalledWith('ENTER_PLAYER', undefined);
    expect(fetchMock).toHaveBeenCalled();

    // Règle d'absence >= 48h : ne s'affiche JAMAIS à chaque reconnexion
    window.localStorage.clear();
    const t0 = 1_800_000_000_000;
    expect(evaluateReturnBriefingEligibility('usr-chloe', t0).shouldShow).toBe(false);
    // Retour après 6 heures -> pas affiché
    expect(
      evaluateReturnBriefingEligibility('usr-chloe', t0 + 6 * 60 * 60 * 1000).shouldShow
    ).toBe(false);
    // Retour après 47 heures -> pas affiché
    markUserActiveVisit('usr-chloe', t0);
    expect(
      evaluateReturnBriefingEligibility('usr-chloe', t0 + 47 * 60 * 60 * 1000).shouldShow
    ).toBe(false);
    // Retour après >= 48 heures -> affiché !
    markUserActiveVisit('usr-chloe', t0);
    expect(
      evaluateReturnBriefingEligibility('usr-chloe', t0 + RETURN_BRIEFING_ABSENCE_MS + 1000)
        .shouldShow
    ).toBe(true);
  });

  it('rend les 12 avatars médaillons SVG haute définition (viewBox 96×96, dégradés) et les icônes premium sans image externe', () => {
    expect(AVATAR_PRESETS).toHaveLength(12);
    for (const preset of AVATAR_PRESETS) {
      const { container, unmount } = render(
        <DropAvatar avatarId={preset.id} displayName={preset.label} size="lg" />
      );
      const svg = container.querySelector('svg');
      expect(svg).not.toBeNull();
      expect(svg?.getAttribute('viewBox')).toBe('0 0 96 96');
      expect(container.querySelector('radialGradient')).not.toBeNull();
      expect(container.querySelector('img')).toBeNull();
      unmount();
    }

    const { container } = render(
      <div>
        <DropPlayIcon />
        <DropCrownIcon />
        <DropFlameIcon />
        <DropVaultShieldIcon active={true} />
        <DropDeviceLaptopIcon />
        <DropDevicePhoneIcon />
      </div>
    );
    expect(container.querySelectorAll('svg')).toHaveLength(6);
  });
});
