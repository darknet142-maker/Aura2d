import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import {
  SUPER_ADMIN_GOD_EMAIL,
  isUserSuspended,
  resetAuthRevocationsForTests,
  signServerSessionToken,
} from '../server/middleware/auth';
import {
  LOCKOUT_DURATIONS_MS,
  computeTotpCode,
  configureGuardiansAndRotateKey,
  confirmTotpForGod,
  enrollTotpForGod,
  getMyGuardianShard,
  resetSuperAdminVaultForTests,
  verifyAndPromoteNewAdmin,
} from '../server/services/superAdminGod.service';
import { searchUniversalActions } from '../src/features/search/universalSearchRegistry';

describe('1. Recherche Universelle Spotlight (trouver TOUT sur DROP)', () => {
  it('trouve immédiatement Mes Favoris, Avatar, Égaliseur, Suppression compte, PRO, Missions et masque Admin aux non-admins', () => {
    const favs = searchUniversalActions({
      query: 'favoris',
      isAdmin: false,
      enableAwardsCeremony: true,
    });
    expect(favs[0]?.action.id).toBe('OPEN_PROFILE_FAVORITES');

    const avatar = searchUniversalActions({
      query: 'avatar',
      isAdmin: false,
      enableAwardsCeremony: true,
    });
    expect(avatar[0]?.action.id).toBe('OPEN_PROFILE_AVATAR');

    const eq = searchUniversalActions({
      query: 'égaliseur',
      isAdmin: false,
      enableAwardsCeremony: true,
    });
    expect(eq[0]?.action.id).toBe('OPEN_EQUALIZER');

    const del = searchUniversalActions({
      query: 'supprimer',
      isAdmin: false,
      enableAwardsCeremony: true,
    });
    expect(del[0]?.action.id).toBe('OPEN_PROFILE_ACCOUNT');

    const adminAsListener = searchUniversalActions({
      query: 'super admin god',
      isAdmin: false,
      enableAwardsCeremony: true,
    });
    expect(adminAsListener.some((r) => r.action.id === 'OPEN_ADMIN_STUDIO')).toBe(false);

    const adminAsGod = searchUniversalActions({
      query: 'super admin god',
      isAdmin: true,
      enableAwardsCeremony: true,
    });
    expect(adminAsGod[0]?.action.id).toBe('OPEN_ADMIN_STUDIO');
  });
});

describe('2. Super Admin God — Pièges Honeypot Auto-Ban & Clé 32 Caractères sur 4 Sous-Comptes', () => {
  beforeEach(() => {
    resetAuthRevocationsForTests();
    resetSuperAdminVaultForTests();
  });

  it('bannit automatiquement tout attaquant touchant un piège Honeypot ou le coffre Super Admin God', async () => {
    const app = createDropApiApp();
    const attackerId = 'usr-attacker-999';
    const attackerToken = signServerSessionToken({
      id: attackerId,
      email: 'hacker@evil.test',
      displayName: 'Attaquant',
      role: 'ADMIN', // Même un admin ordinaire ne peut pas toucher au God Vault !
    });

    const trapRes = await request(app)
      .post('/api/admin/god/override')
      .set('Authorization', `Bearer ${attackerToken}`)
      .send({ force: true });

    expect(trapRes.status).toBe(403);
    expect(trapRes.body.code).toBe('ACCOUNT_BANNED_HONEYPOT');
    expect(isUserSuspended(attackerId)).toBe(true);

    // Toute requête ultérieure de l'attaquant est rejetée immédiatement
    const afterBanRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${attackerToken}`);
    expect([401, 403]).toContain(afterBanRes.status);
  });

  it('bannit un admin qui tente de suspendre le compte Super Admin God (enjoymegabon@gmail.com)', async () => {
    const app = createDropApiApp();
    const rogueAdminId = 'usr-rogue-admin-1';
    const rogueToken = signServerSessionToken({
      id: rogueAdminId,
      email: 'rogue@drop.test',
      displayName: 'Rogue Admin',
      role: 'ADMIN',
    });

    const res = await request(app)
      .post('/api/admin/users/5e9403ba-0aac-48e1-adf4-1ee26f500af0/suspend')
      .set('Authorization', `Bearer ${rogueToken}`);

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('ACCOUNT_BANNED_HONEYPOT');
    expect(isUserSuspended(rogueAdminId)).toBe(true);
  });

  it('fragmente la clé 32 caractères dans un ordre secret sur 4 sous-comptes et impose 2FA + escalade stricte 1h → 6h → 24h → 7j → 30j', async () => {
    const app = createDropApiApp();
    const godToken = signServerSessionToken({
      id: '5e9403ba-0aac-48e1-adf4-1ee26f500af0',
      email: SUPER_ADMIN_GOD_EMAIL,
      displayName: 'Hariana-Maica',
      role: 'ADMIN',
    });

    const guardians = [
      { email: 'gardien1@drop.test', label: 'G1' },
      { email: 'gardien2@drop.test', label: 'G2' },
      { email: 'gardien3@drop.test', label: 'G3' },
      { email: 'gardien4@drop.test', label: 'G4' },
    ];

    // 1. Distribution 4-shards via API (ne retourne jamais la clé assemblée)
    const distRes = await request(app)
      .post('/api/super-admin/guardians')
      .set('Authorization', `Bearer ${godToken}`)
      .send({ guardians });

    expect(distRes.status).toBe(200);
    expect(distRes.body.keyVersion).toBe(1);
    expect(distRes.body.deliveryStatus).toBe('DISTRIBUTED_TO_4_GUARDIANS');
    expect(JSON.stringify(distRes.body)).not.toContain('shardValue');

    // 2. Chaque sous-compte ne voit que son propre morceau de 8 caractères + sa position (1..4)
    const collectedByOrder = new Map<number, string>();
    for (let i = 0; i < guardians.length; i++) {
      const gToken = signServerSessionToken({
        id: `usr-g-${i + 1}`,
        email: guardians[i].email,
        displayName: `Gardien ${i + 1}`,
        role: 'LISTENER',
      });
      const shardRes = await request(app)
        .get('/api/super-admin/my-shard')
        .set('Authorization', `Bearer ${gToken}`);
      expect(shardRes.status).toBe(200);
      expect(shardRes.body.isGuardian).toBe(true);
      expect(shardRes.body.shardValue).toHaveLength(8);
      expect(shardRes.body.orderPosition).toBeGreaterThanOrEqual(1);
      expect(shardRes.body.orderPosition).toBeLessThanOrEqual(4);
      collectedByOrder.set(shardRes.body.orderPosition, shardRes.body.shardValue);
    }
    expect(collectedByOrder.size).toBe(4);
    const assembledMasterKey32 = [1, 2, 3, 4].map((pos) => collectedByOrder.get(pos)!).join('');
    expect(assembledMasterKey32).toHaveLength(32);

    // 3. Activation 2FA TOTP RFC 6238
    const totpSetup = await enrollTotpForGod();
    const nowStart = Date.now();
    const validTotp = computeTotpCode(totpSetup.secret, 0, nowStart);
    const confirmTotp = await confirmTotpForGod(validTotp);
    expect(confirmTotp.ok).toBe(true);

    // 4. Test complet de l'escalade des blocages : 3 essais -> 1h -> 6h -> 24h -> 1 semaine -> 1 mois
    let simulatedNow = nowStart + 1000;
    const expectedLabels = ['1 heure', '6 heures', '24 heures', '1 semaine', '1 mois'];

    for (let stage = 0; stage < expectedLabels.length; stage++) {
      // Essais 1 et 2 : 403 avec tentatives restantes
      const r1 = await verifyAndPromoteNewAdmin({
        targetEmail: 'nouveau-admin@drop.test',
        twoFactorCode: computeTotpCode(totpSetup.secret, 0, simulatedNow),
        masterKey32: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
        nowMs: simulatedNow,
      });
      expect(r1.ok).toBe(false);
      if (!r1.ok) {
        expect(r1.status).toBe(403);
        expect(r1.attemptsRemaining).toBe(2);
      }

      const r2 = await verifyAndPromoteNewAdmin({
        targetEmail: 'nouveau-admin@drop.test',
        twoFactorCode: computeTotpCode(totpSetup.secret, 0, simulatedNow),
        masterKey32: 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
        nowMs: simulatedNow,
      });
      expect(r2.ok).toBe(false);
      if (!r2.ok) {
        expect(r2.status).toBe(403);
        expect(r2.attemptsRemaining).toBe(1);
      }

      // Essai 3 : déclenche le verrouillage du palier exact
      const r3 = await verifyAndPromoteNewAdmin({
        targetEmail: 'nouveau-admin@drop.test',
        twoFactorCode: computeTotpCode(totpSetup.secret, 0, simulatedNow),
        masterKey32: 'CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC',
        nowMs: simulatedNow,
      });
      expect(r3.ok).toBe(false);
      if (!r3.ok) {
        expect(r3.status).toBe(423);
        expect(r3.code).toBe('VAULT_LOCKED');
        expect(r3.lockoutStage).toBe(stage + 1);
        expect(r3.lockoutLabel).toBe(expectedLabels[stage]);
      }

      // Pendant le verrouillage, même la BONNE clé est refusée (423) !
      const duringLock = await verifyAndPromoteNewAdmin({
        targetEmail: 'nouveau-admin@drop.test',
        twoFactorCode: computeTotpCode(totpSetup.secret, 0, simulatedNow + 10_000),
        masterKey32: assembledMasterKey32,
        nowMs: simulatedNow + 10_000,
      });
      expect(duringLock.ok).toBe(false);
      if (!duringLock.ok) {
        expect(duringLock.status).toBe(423);
      }

      // Avancer l'horloge juste après la fin du palier de blocage
      simulatedNow += LOCKOUT_DURATIONS_MS[stage] + 5_000;
    }

    // 5. Une fois le dernier palier expiré, la BONNE clé 32c + BON code 2FA TOTP réussit !
    // On re-vérifie aussi que le garde local renvoie bien le shard si on appelle directement
    const shardCheck = await getMyGuardianShard({ id: 'usr-g-1', email: 'gardien1@drop.test' });
    expect(shardCheck.isGuardian).toBe(true);

    const successRes = await verifyAndPromoteNewAdmin({
      targetEmail: 'nouveau-admin@drop.test',
      twoFactorCode: computeTotpCode(totpSetup.secret, 0, simulatedNow),
      masterKey32: assembledMasterKey32,
      nowMs: simulatedNow,
    });
    expect(successRes.ok).toBe(true);

    // 6. Rotation interdit au Super Admin God d'être l'un des 4 gardiens
    const badRotate = await configureGuardiansAndRotateKey({
      guardians: [
        { email: SUPER_ADMIN_GOD_EMAIL },
        { email: 'g2@drop.test' },
        { email: 'g3@drop.test' },
        { email: 'g4@drop.test' },
      ],
    });
    expect(badRotate.ok).toBe(false);
  });
});

describe('3. Endpoint /api/version (Live Auto-Update sans rafraîchissement manuel)', () => {
  it('retourne buildId avec Cache-Control no-store', async () => {
    const app = createDropApiApp();
    const res = await request(app).get('/api/version');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(typeof res.body.buildId).toBe('string');
    expect(res.body.buildId.length).toBeGreaterThan(3);
    expect(String(res.headers['cache-control'] || '')).toContain('no-store');
  });
});
