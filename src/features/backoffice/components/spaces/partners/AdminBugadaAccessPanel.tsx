import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Landmark,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useAuthStore } from '../../../../../features/auth/stores/useAuthStore';

interface BugadaAccountItem {
  id: string;
  accessCode: string;
  officerName: string;
  officerRole: string;
  isActive: boolean;
  lastLoginAtIso: string | null;
  createdAtIso: string;
}

interface BugadaLiaisonItem {
  id: string;
  senderRole: 'BUGADA' | 'DROP_ADMIN';
  senderName: string;
  subject: string;
  body: string;
  createdAtIso: string;
}

export interface AdminBugadaAccessPanelProps {
  onToast: (title: string, message: string) => void;
}

function generateBugadaPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#';
  const bytes = new Uint8Array(12);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  }
  let out = 'BGD-';
  for (let i = 0; i < bytes.length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export const AdminBugadaAccessPanel: React.FC<AdminBugadaAccessPanelProps> = ({ onToast }) => {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [accounts, setAccounts] = useState<BugadaAccountItem[]>([]);
  const [messages, setMessages] = useState<BugadaLiaisonItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [accessCode, setAccessCode] = useState('BUGADA-DIR-01');
  const [officerName, setOfficerName] = useState('');
  const [officerRole, setOfficerRole] = useState('Direction de la Répartition & Audit');
  const [password, setPassword] = useState(() => generateBugadaPassword());
  const [creating, setCreating] = useState(false);
  const [createdPack, setCreatedPack] = useState<{
    accessCode: string;
    password: string;
    url: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const [replySubject, setReplySubject] = useState('Réponse Direction DROP');
  const [replyBody, setReplyBody] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  const bugadaUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/bugada`
      : 'https://aura2d.vercel.app/bugada';

  const loadAll = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const [accRes, msgRes] = await Promise.all([
        fetch('/api/admin/bugada/accounts', {
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
        fetch('/api/admin/bugada/liaison', {
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
      ]);
      if (accRes.ok) {
        const a = (await accRes.json()) as { accounts?: BugadaAccountItem[] };
        setAccounts(a.accounts || []);
      }
      if (msgRes.ok) {
        const m = (await msgRes.json()) as { messages?: BugadaLiaisonItem[] };
        setMessages(m.messages || []);
      }
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !accessCode.trim() || !officerName.trim() || !password.trim()) return;
    setCreating(true);
    try {
      const res = await fetch('/api/admin/bugada/accounts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          accessCode: accessCode.trim().toUpperCase(),
          officerName: officerName.trim(),
          officerRole: officerRole.trim(),
          password,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        account?: BugadaAccountItem;
        message?: string;
      };
      if (!res.ok || !data.account) {
        onToast('Erreur BUGADA', data.message || 'Impossible de créer cet accès BUGADA.');
        return;
      }
      setCreatedPack({
        accessCode: data.account.accessCode,
        password,
        url: bugadaUrl,
      });
      setOfficerName('');
      setPassword(generateBugadaPassword());
      onToast('Accès BUGADA créé', `Accès ${data.account.accessCode} prêt pour /bugada.`);
      await loadAll();
    } finally {
      setCreating(false);
    }
  };

  const handleSendLiaison = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !replyBody.trim()) return;
    setSendingMsg(true);
    try {
      const res = await fetch('/api/admin/bugada/liaison', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          subject: replySubject.trim(),
          body: replyBody.trim(),
        }),
      });
      if (res.ok) {
        setReplyBody('');
        onToast('Liaison BUGADA', 'Message officiel envoyé sur le canal BUGADA.');
        await loadAll();
      }
    } finally {
      setSendingMsg(false);
    }
  };

  const handleCopyPack = async () => {
    if (!createdPack) return;
    const text = `Portail Exclusif BUGADA × DROP\nLien sécurisé : ${createdPack.url}\nCode d’accès : ${createdPack.accessCode}\nMot de passe : ${createdPack.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4 font-mono text-xs">
      <div className="p-4 rounded-2xl bg-[#0D1017] border border-emerald-400/25 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-emerald-300 flex items-center gap-2">
            <Landmark className="w-4 h-4" />
            <span>Portail Exclusif BUGADA ({bugadaUrl})</span>
          </h3>
          <p className="text-[11px] text-[#A3A9BA] mt-0.5">
            Interface dédiée aux inspecteurs &amp; agents de répartition du BUGADA (100 % anonymisée, zéro exposition de compte auditeur).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/bugada"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 font-bold inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Ouvrir /bugada</span>
          </a>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="px-3 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
        </div>
      </div>

      {createdPack && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-400/40 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <strong className="text-emerald-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" /> Accès officiel BUGADA prêt à transmettre
            </strong>
            <p className="text-white">
              Lien : <span className="text-sky-300">{createdPack.url}</span> · Code :{' '}
              <strong className="text-amber-300">{createdPack.accessCode}</strong> · Mot de passe :{' '}
              <strong className="text-amber-300">{createdPack.password}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyPack()}
            className="px-3 py-2 rounded-xl bg-emerald-500 text-[#07090F] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copié' : 'Copier les accès'}</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 space-y-4">
          <form
            onSubmit={handleCreateAccount}
            className="p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08] space-y-3"
          >
            <h4 className="font-extrabold text-white flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-amber-400" />
              Créer un Accès Inspecteur / Agent BUGADA
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                placeholder="Code accès (ex. BUGADA-DIR-01)"
                className="px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-white uppercase outline-none"
              />
              <input
                type="text"
                required
                value={officerName}
                onChange={(e) => setOfficerName(e.target.value)}
                placeholder="Nom de l’agent ou direction BUGADA"
                className="px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-white outline-none"
              />
              <input
                type="text"
                value={officerRole}
                onChange={(e) => setOfficerRole(e.target.value)}
                placeholder="Fonction (ex. Direction de la Répartition)"
                className="px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-white outline-none"
              />
              <input
                type="text"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mot de passe robuste"
                className="px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-amber-300 font-bold outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#07090F] font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{creating ? 'Création...' : 'Créer l’accès BUGADA'}</span>
            </button>
          </form>

          <div className="rounded-2xl bg-[#0D1017] border border-white/[0.08] divide-y divide-white/[0.06]">
            <div className="p-3 font-extrabold text-white">
              Comptes d’accès BUGADA actifs ({accounts.length})
            </div>
            {accounts.length === 0 ? (
              <p className="p-4 text-[#9AA2B5]">Aucun compte BUGADA créé pour le moment.</p>
            ) : (
              accounts.map((a) => (
                <div key={a.id} className="p-3 flex items-center justify-between gap-2">
                  <div>
                    <strong className="text-emerald-300">{a.accessCode}</strong>{' '}
                    <span className="text-white font-bold">— {a.officerName}</span>
                    <span className="block text-[10.5px] text-[#9AA2B5]">{a.officerRole}</span>
                  </div>
                  <span className="text-[10.5px] text-[#8C93A6]">
                    {a.lastLoginAtIso
                      ? `Dernière connexion : ${new Date(a.lastLoginAtIso).toLocaleString('fr-FR')}`
                      : 'Jamais connecté'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-[#0D1017] border border-white/[0.08] flex flex-col min-h-[360px]">
          <div className="p-3.5 border-b border-white/[0.08] font-extrabold text-white flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4 text-emerald-400" />
            <span>Liaison Officielle BUGADA ↔ DROP ({messages.length})</span>
          </div>
          <div className="flex-1 p-3.5 space-y-2 max-h-[260px] overflow-y-auto">
            {messages.length === 0 ? (
              <p className="text-[#9AA2B5]">Aucune correspondance BUGADA pour le moment.</p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`p-2.5 rounded-xl space-y-0.5 ${
                    m.senderRole === 'DROP_ADMIN'
                      ? 'bg-sky-500/15 border border-sky-400/30'
                      : 'bg-[#07090E] border border-white/10'
                  }`}
                >
                  <strong className="text-white block">{m.senderName}</strong>
                  <span className="text-amber-300 text-[10.5px] block">{m.subject}</span>
                  <p className="text-[#CBD5E1]">{m.body}</p>
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleSendLiaison} className="p-3 border-t border-white/[0.08] space-y-2">
            <input
              type="text"
              value={replySubject}
              onChange={(e) => setReplySubject(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl bg-[#07090E] border border-white/10 text-white outline-none"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder="Répondre au BUGADA..."
                className="flex-1 px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-white outline-none"
              />
              <button
                type="submit"
                disabled={sendingMsg || !replyBody.trim()}
                className="px-3 py-2 rounded-xl bg-[#DE1B34] text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Envoyer</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
