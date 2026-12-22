import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuthStore } from '../../../../auth/stores/useAuthStore';

interface VaultGuardianSummary {
  slotIndex: number;
  guardianEmail: string;
  guardianLabel: string | null;
  hasLinkedAccount: boolean;
  deliveredAtIso: string;
}

interface SecurityIncidentItem {
  id: string;
  attackerEmail: string | null;
  attackerIp: string | null;
  trapCode: string;
  routePath: string;
  autoBanned: boolean;
  createdAtIso: string;
}

interface VaultOverview {
  godEmail: string;
  keyConfigured: boolean;
  keyVersion: number;
  lastRotatedAtIso: string | null;
  totpEnabled: boolean;
  failedAttempts: number;
  maxAttempts: number;
  lockoutStage: number;
  lockedUntilIso: string | null;
  lockoutScheduleLabels: string[];
  guardians: VaultGuardianSummary[];
  recentIncidents: SecurityIncidentItem[];
}

export const SuperAdminGodVaultPanel: React.FC = () => {
  const authUser = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);

  const isGod = Boolean(
    authUser?.role === 'ADMIN' &&
      (authUser?.isSuperAdminGod ||
        authUser?.email?.trim().toLowerCase() === 'enjoymegabon@gmail.com')
  );

  const [vault, setVault] = useState<VaultOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);

  // 4 Sous-comptes gardiens
  const [guardianEmails, setGuardianEmails] = useState<[string, string, string, string]>([
    '',
    '',
    '',
    '',
  ]);
  const [isRotating, setIsRotating] = useState(false);

  // 2FA TOTP setup
  const [totpSetup, setTotpSetup] = useState<{ secret: string; otpAuthUri: string } | null>(null);
  const [totpVerifyCode, setTotpVerifyCode] = useState('');
  const totpCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Promotion d'un nouvel admin (2FA + 4 fragments de 8 caractères = 32 chars)
  const [targetAdminEmail, setTargetAdminEmail] = useState('');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [ephemeralCodeHint, setEphemeralCodeHint] = useState<string | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [shardInputs, setShardInputs] = useState<[string, string, string, string]>([
    '',
    '',
    '',
    '',
  ]);
  const [isPromoting, setIsPromoting] = useState(false);

  const loadVault = useCallback(async () => {
    if (!isGod || !accessToken) return;
    setLoading(true);
    try {
      const res = await fetch('/api/super-admin/vault', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { vault?: VaultOverview };
      if (data.vault) {
        setVault(data.vault);
        if (data.vault.guardians.length === 4) {
          setGuardianEmails([
            data.vault.guardians[0].guardianEmail,
            data.vault.guardians[1].guardianEmail,
            data.vault.guardians[2].guardianEmail,
            data.vault.guardians[3].guardianEmail,
          ]);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [isGod, accessToken]);

  useEffect(() => {
    void loadVault();
  }, [loadVault]);

  useEffect(() => {
    if (!totpSetup?.otpAuthUri || !totpCanvasRef.current) return;
    QRCode.toCanvas(totpCanvasRef.current, totpSetup.otpAuthUri, {
      width: 150,
      margin: 1,
      color: { dark: '#F5F2EB', light: '#0D1017' },
    }).catch((err: unknown) => {
      console.warn('[SuperAdminGodVaultPanel] Échec du rendu QR TOTP:', err);
    });
  }, [totpSetup]);

  if (!isGod) return null;

  const handleConfigureAndRotate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setStatusBanner(null);
    setIsRotating(true);
    try {
      const res = await fetch('/api/super-admin/guardians', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          guardians: guardianEmails.map((email, idx) => ({
            email: email.trim(),
            label: `Gardien #${idx + 1}`,
          })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        status?: string;
        keyVersion?: number;
        message?: string;
      };
      if (!res.ok) {
        setStatusBanner({
          kind: 'err',
          text: data.message || 'Impossible de distribuer les 4 fragments.',
        });
        return;
      }
      setStatusBanner({
        kind: 'ok',
        text: `Clé 32 caractères (v${data.keyVersion}) générée et fragmentée dans un ordre secret vers les 4 sous-comptes gardiens.`,
      });
      await loadVault();
    } finally {
      setIsRotating(false);
    }
  };

  const handleStartTotpSetup = async () => {
    if (!accessToken) return;
    setStatusBanner(null);
    const res = await fetch('/api/super-admin/totp/setup', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({}),
    });
    const data = (await res.json().catch(() => ({}))) as {
      secret?: string;
      otpAuthUri?: string;
      message?: string;
    };
    if (res.ok && data.secret && data.otpAuthUri) {
      setTotpSetup({ secret: data.secret, otpAuthUri: data.otpAuthUri });
    } else {
      setStatusBanner({ kind: 'err', text: data.message || 'Erreur initialisation 2FA TOTP.' });
    }
  };

  const handleConfirmTotp = async () => {
    if (!accessToken) return;
    const res = await fetch('/api/super-admin/totp/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ code: totpVerifyCode.trim() }),
    });
    const data = (await res.json().catch(() => ({}))) as { message?: string };
    if (!res.ok) {
      setStatusBanner({ kind: 'err', text: data.message || 'Code TOTP invalide.' });
      return;
    }
    setTotpSetup(null);
    setTotpVerifyCode('');
    setStatusBanner({
      kind: 'ok',
      text: data.message || 'Double authentification TOTP activée.',
    });
    await loadVault();
  };

  const handleRequestPromotionChallenge = async () => {
    if (!accessToken || !targetAdminEmail.trim()) return;
    setStatusBanner(null);
    const res = await fetch('/api/super-admin/admin-promotion/challenge', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ targetEmail: targetAdminEmail.trim() }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      challengeId?: string;
      ephemeral2faCode?: string;
      message?: string;
    };
    if (!res.ok || !data.challengeId) {
      setStatusBanner({
        kind: 'err',
        text: data.message || 'Impossible d’ouvrir le défi 2FA.',
      });
      await loadVault();
      return;
    }
    setChallengeId(data.challengeId);
    setEphemeralCodeHint(data.ephemeral2faCode || null);
    setStatusBanner({
      kind: 'ok',
      text: data.ephemeral2faCode
        ? 'Défi 2FA ouvert (5 min). Saisissez le code 2FA et les 4 fragments de 8 caractères dans l’ordre indiqué par vos 4 gardiens.'
        : 'Défi 2FA ouvert : saisissez votre code Google Authenticator (6 chiffres) et les 4 fragments (32 caractères).',
    });
  };

  const assembledKey32 = shardInputs.map((s) => s.replace(/[\s-]+/g, '').toUpperCase()).join('');

  const handleConfirmPromoteAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setStatusBanner(null);
    setIsPromoting(true);
    try {
      const res = await fetch('/api/super-admin/admin-promotion/confirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          targetEmail: targetAdminEmail.trim(),
          challengeId: challengeId ?? undefined,
          twoFactorCode: twoFactorCode.trim(),
          masterKey32: assembledKey32,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setStatusBanner({
          kind: 'err',
          text: data.message || 'Validation refusée.',
        });
        await loadVault();
        return;
      }
      setTargetAdminEmail('');
      setChallengeId(null);
      setEphemeralCodeHint(null);
      setTwoFactorCode('');
      setShardInputs(['', '', '', '']);
      setStatusBanner({
        kind: 'ok',
        text: data.message || 'Nouvel administrateur validé avec succès.',
      });
      await loadVault();
    } finally {
      setIsPromoting(false);
    }
  };

  const isLocked = Boolean(vault?.lockedUntilIso && Date.parse(vault.lockedUntilIso) > Date.now());

  return (
    <section
      aria-label="Coffre Super Admin God"
      className="rounded-3xl bg-white border border-[#F59E0B]/40 p-5 space-y-5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)]"
    >
      {/* En-tête Super Admin God */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6DFFF] pb-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#FEF6E4] border border-amber-400/45 flex items-center justify-center text-[#B45309] shrink-0">
            <Crown className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-extrabold text-[#120A2E]">
                Super Admin God — Coffre 4-Clés &amp; Sentinelle
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-[#E9FBF7] border border-[#0D9488]/30 text-[#0F766E] text-[10px] font-bold">
                Pièges Auto-Ban Actifs
              </span>
            </div>
            <p className="text-xs text-[#3F445C]">
              Compte fondateur protégé : <strong className="text-[#120A2E]">{vault?.godEmail || authUser?.email}</strong>
              {vault ? ` • Clé v${vault.keyVersion} • Escalade : ${vault.lockoutScheduleLabels.join(' → ')}` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadVault()}
          disabled={loading}
          className="min-h-[40px] px-3 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#E6DFFF] text-xs font-semibold text-[#120A2E] flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Actualiser</span>
        </button>
      </div>

      {statusBanner && (
        <div
          role="alert"
          className={`p-3 rounded-2xl border text-xs font-semibold flex items-start gap-2 ${
            statusBanner.kind === 'ok'
              ? 'bg-emerald-500/12 border-[#0D9488]/30 text-[#0F766E]'
              : 'bg-rose-500/12 border-[#FF4775]/40 text-[#BE1847]'
          }`}
        >
          {statusBanner.kind === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <span>{statusBanner.text}</span>
        </div>
      )}

      {isLocked && vault?.lockedUntilIso && (
        <div className="p-3.5 rounded-2xl bg-[#FFF0F4] border border-rose-500/45 text-[#BE1847] text-xs flex items-center gap-2.5">
          <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            <strong>Coffre verrouillé (palier {vault.lockoutStage}/5)</strong> jusqu’au{' '}
            {new Intl.DateTimeFormat('fr-FR', {
              dateStyle: 'medium',
              timeStyle: 'short',
            }).format(new Date(vault.lockedUntilIso))}
            .
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Distribution 4 sous-comptes gardiens */}
        <form
          onSubmit={handleConfigureAndRotate}
          className="p-4 rounded-2xl bg-[#F7F4FF] border border-[#E6DFFF] space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-[#4C22B8] flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#D97706]" aria-hidden="true" />
              <span>1. Les 4 Sous-Comptes Gardiens (Clé 32 car. = 4 × 8)</span>
            </h3>
            <span className="text-[10px] font-mono text-[#5E6582]">Ordre permuté à chaque rotation</span>
          </div>

          <p className="text-[11px] text-[#3F445C] leading-relaxed">
            Chaque modification génère une nouvelle clé de 32 caractères et envoie automatiquement un morceau distinct de 8 caractères avec son rang d’ordre secret à chacun des 4 comptes ci-dessous. La clé n’est jamais affichée ici.
          </p>

          <div className="space-y-2">
            {([0, 1, 2, 3] as const).map((idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="w-20 text-[11px] font-mono text-[#5E6582] shrink-0">
                  Gardien #{idx + 1}
                </span>
                <input
                  type="email"
                  required
                  value={guardianEmails[idx]}
                  onChange={(e) => {
                    const next: [string, string, string, string] = [...guardianEmails];
                    next[idx] = e.target.value;
                    setGuardianEmails(next);
                  }}
                  placeholder={`sous-compte-${idx + 1}@domaine.com`}
                  className="field min-h-[40px] text-xs"
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={isRotating}
            className="w-full min-h-[44px] rounded-xl bg-amber-400 hover:bg-amber-300 text-[#080A0F] font-extrabold text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
          >
            {isRotating ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <KeyRound className="w-4 h-4" aria-hidden="true" />
            )}
            <span>Générer / Pivoter la clé 32 caractères vers les 4 gardiens</span>
          </button>
        </form>

        {/* 2. Double Authentification 2FA (TOTP) */}
        <div className="p-4 rounded-2xl bg-[#F7F4FF] border border-[#E6DFFF] space-y-3 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold text-[#4C22B8] flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
                <span>2. Double Authentification (2FA TOTP)</span>
              </h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  vault?.totpEnabled
                    ? 'bg-[#E9FBF7] border-[#0D9488]/30 text-[#0F766E]'
                    : 'bg-[#FEF6E4] border-[#F59E0B]/40 text-[#B45309]'
                }`}
              >
                {vault?.totpEnabled ? 'TOTP Actif' : 'Défi session actif'}
              </span>
            </div>
            <p className="text-[11px] text-[#3F445C] leading-relaxed">
              Associez Google Authenticator ou Authy pour verrouiller chaque ajout d’administrateur avec un code dynamique 6 chiffres en plus de la clé 32 caractères.
            </p>

            {totpSetup ? (
              <div className="p-3 rounded-xl bg-white border border-[#E6DFFF] space-y-2.5">
                <div className="flex items-center gap-3">
                  <canvas ref={totpCanvasRef} className="rounded-lg shrink-0" />
                  <div className="min-w-0 space-y-1">
                    <span className="text-[10px] uppercase text-[#5E6582] block">
                      Clé secrète manuelle Base32
                    </span>
                    <code className="text-[11px] font-code text-[#B45309] break-all block">
                      {totpSetup.secret}
                    </code>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={totpVerifyCode}
                    onChange={(e) => setTotpVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Code 6 chiffres"
                    className="field min-h-[40px] text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => void handleConfirmTotp()}
                    className="min-h-[40px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#080A0F] font-bold text-xs shrink-0 cursor-pointer"
                  >
                    Activer
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleStartTotpSetup()}
                className="min-h-[42px] px-4 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#E6DFFF] text-xs font-bold text-[#120A2E] flex items-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
                <span>
                  {vault?.totpEnabled ? 'Voir / Re-scanner QR TOTP' : 'Configurer Google Authenticator (2FA)'}
                </span>
              </button>
            )}
          </div>

          <div className="pt-2 border-t border-[#E6DFFF] text-[11px] text-[#5E6582] flex items-center justify-between">
            <span>Tentatives ratées dans la fenêtre</span>
            <strong className="font-mono text-[#120A2E]">
              {vault?.failedAttempts ?? 0} / {vault?.maxAttempts ?? 3}
            </strong>
          </div>
        </div>
      </div>

      {/* 3. Promouvoir un nouvel Administrateur (2FA + 32 chars manuels) */}
      <form
        onSubmit={handleConfirmPromoteAdmin}
        className="p-4 rounded-2xl bg-[#F7F4FF] border border-[#E6DFFF] space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold text-[#4C22B8] flex items-center gap-1.5">
            <UserPlus className="w-4 h-4 text-[#681BFF]" aria-hidden="true" />
            <span>3. Ajouter un Nouvel Administrateur (2FA + 4 Fragments = 32 Caractères)</span>
          </h3>
          <span className="text-[11px] font-mono text-[#B45309]">
            {assembledKey32.length} / 32 caractères
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="email"
            required
            value={targetAdminEmail}
            onChange={(e) => setTargetAdminEmail(e.target.value)}
            placeholder="Email du compte DROP à nommer Administrateur"
            className="field min-h-[44px] text-xs flex-1"
          />
          <button
            type="button"
            disabled={isLocked || !targetAdminEmail.trim()}
            onClick={() => void handleRequestPromotionChallenge()}
            className="min-h-[44px] px-4 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#DBD2FA] text-xs font-bold text-[#120A2E] shrink-0 cursor-pointer disabled:opacity-45"
          >
            1. Lancer Défi 2FA
          </button>
        </div>

        {ephemeralCodeHint && (
          <div className="p-2.5 rounded-xl bg-[#FEF6E4] border border-[#F59E0B]/40 text-xs text-[#B45309] font-mono">
            Code de défi 2FA de session (usage unique 5 min) : <strong>{ephemeralCodeHint}</strong>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <div className="sm:col-span-1">
            <label htmlFor="god-2fa-code-input" className="text-[10px] font-mono text-[#5E6582] block mb-1">
              Code 2FA (6 ch.)
            </label>
            <input
              id="god-2fa-code-input"
              type="text"
              inputMode="numeric"
              required
              maxLength={6}
              value={twoFactorCode}
              onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="field min-h-[42px] text-xs font-mono text-center tracking-widest"
            />
          </div>

          {([0, 1, 2, 3] as const).map((idx) => (
            <div key={idx}>
              <label htmlFor={`god-shard-input-${idx}`} className="text-[10px] font-mono text-[#5E6582] block mb-1">
                Position #{idx + 1}/4 (8 car.)
              </label>
              <input
                id={`god-shard-input-${idx}`}
                type="text"
                required
                maxLength={10}
                value={shardInputs[idx]}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
                  const next: [string, string, string, string] = [...shardInputs];
                  next[idx] = val.slice(0, 8);
                  setShardInputs(next);
                }}
                placeholder="XXXXXXXX"
                className="field min-h-[42px] text-xs font-code text-center tracking-wider uppercase"
              />
            </div>
          ))}
        </div>

        <button
          type="submit"
          disabled={isLocked || isPromoting || assembledKey32.length !== 32 || twoFactorCode.length !== 6}
          className="w-full min-h-[44px] rounded-xl bg-[#681BFF] hover:bg-[#c0172c] text-white font-extrabold text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-40"
        >
          {isPromoting ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          )}
          <span>Valider 2FA + Clé 32 caractères et Promouvoir Administrateur</span>
        </button>
      </form>

      {/* 4. Journal des Pièges Honeypot & Bans Automatiques */}
      <div className="p-4 rounded-2xl bg-[#F7F4FF] border border-[#E6DFFF] space-y-2.5">
        <h3 className="text-xs font-extrabold text-[#4C22B8] flex items-center gap-1.5">
          <ShieldAlert className="w-4 h-4 text-[#E0285A]" aria-hidden="true" />
          <span>4. Sentinelle Anti-Détournement &amp; Attaquants Auto-Bannis ({vault?.recentIncidents.length ?? 0})</span>
        </h3>
        {!vault || vault.recentIncidents.length === 0 ? (
          <p className="text-[11px] text-[#3F445C]">
            Aucune tentative d’intrusion enregistrée. Les pièges Honeypot et gardes SQL/API autour de {authUser?.email} sont actifs.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {vault.recentIncidents.map((inc) => (
              <div
                key={inc.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-[#FF4775]/40 text-[11px]"
              >
                <div className="min-w-0">
                  <span className="font-mono font-bold text-[#BE1847] block truncate">
                    {inc.trapCode} • {inc.routePath}
                  </span>
                  <span className="text-[#5E6582] truncate block">
                    {inc.attackerEmail || 'Anonyme'} • IP {inc.attackerIp || '—'}
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-[#FFF0F4] text-[#BE1847] font-bold text-[10px] shrink-0">
                  {inc.autoBanned ? 'AUTO-BANNI' : 'BLOQUÉ'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
