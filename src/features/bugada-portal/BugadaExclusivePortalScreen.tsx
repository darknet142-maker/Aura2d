import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  FileSpreadsheet,
  Globe,
  Headphones,
  Landmark,
  Lock,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { DropOfficialLogo } from '../../components/CoverArtwork';
import { PresenceIndicatorLed } from '../../shared/ui/PresenceIndicatorLed';
import { formatCompactCount } from '../partner-portal/PartnerRealtimeAnalyticsPanel';

type BugadaTab = 'EXECUTIVE' | 'MEMBERS' | 'WORKS' | 'TERRITORIES' | 'STATEMENTS_LIAISON';

interface BugadaDashboardData {
  generatedAtIso: string;
  legalFramework: string;
  anonymizationGuarantee: 'AGGREGATED_ZERO_PII';
  officer: {
    officerName: string;
    officerRole: string;
    accessCode: string;
  };
  executiveKpis: {
    totalWorksMonitored: number;
    verifiedAffiliatedWorksCount: number;
    pendingAffiliationWorksCount: number;
    totalRightsHoldersTracked: number;
    officiallyAffiliatedMembersCount: number;
    currentLiveListenersTotal: number;
    peakConcurrentListeners: number;
    peakTrackTitle: string | null;
    organicPlaysToday: number;
    organicPlaysWeek: number;
    organicPlaysMonth: number;
    organicPlaysYear: number;
    organicPlaysAllTime: number;
    sponsoredPlaysExcludedAllTime: number;
    grossOrganicRevenueFcfa: number;
    bugadaRatePct: number;
    bugadaProvisionTotalFcfa: number;
    dgiProvisionTotalFcfa: number;
    fcfaPerOrganicStream: number;
  };
  realtimeBehavior: {
    completionRatePct: number;
    engagementRatePct: number;
    replayRatePct: number;
    avgListenSeconds: number;
    deviceBreakdown: { deviceType: string; count: number; pct: number }[];
    audioQualityBreakdown: { quality: string; count: number; pct: number }[];
    geoBreakdown: { cityLabel: string; countryCode: string; count: number; pct: number }[];
    hourlyDistribution: { hour: number; plays: number }[];
    last14DaysTrend: { dateKey: string; label: string; plays: number }[];
  };
  membersDirectory: {
    id: string;
    memberName: string;
    affiliationNumber: string;
    ipiCode: string;
    roles: ('AUTEUR' | 'COMPOSITEUR' | 'INTERPRETE' | 'PRODUCTEUR' | 'EDITEUR')[];
    verificationStatus: 'VERIFIED' | 'PENDING' | 'SUSPENDED';
    city: string;
    worksCount: number;
    currentListeners: number;
    organicPlaysAllTime: number;
    sponsoredExcluded: number;
    estimatedBugadaRightsFcfa: number;
    isOfficiallyRegistered: boolean;
  }[];
  worksAudit: {
    trackId: string;
    dropContentId: string;
    title: string;
    artist: string;
    lyricistName: string;
    beatmakerName: string;
    soundEngineerName: string;
    labelName: string;
    album: string;
    category: string;
    durationSeconds: number;
    copyrightText: string;
    affiliationNumber: string;
    ipiCode: string;
    declarationStatus: string;
    currentListeners: number;
    peakConcurrentListeners: number;
    playsToday: number;
    playsWeek: number;
    playsMonth: number;
    playsYear: number;
    organicPlaysAllTime: number;
    sponsoredPlaysExcluded: number;
    grossOrganicFcfa: number;
    bugadaRatePct: number;
    bugadaDueFcfa: number;
    masterShareFcfa: number;
    dgiWithholdingFcfa: number;
    completionRatePct: number;
  }[];
  statements: {
    id: string;
    periodLabel: string;
    organicStreamsCount: number;
    sponsoredStreamsExcluded: number;
    grossPoolFcfa: number;
    bugadaDueFcfa: number;
    status: 'EN_PREPARATION' | 'VALIDE_DROP' | 'CERTIFIE_BUGADA' | 'VERSE';
    integritySha256: string;
    createdBy: string;
    certifiedBy: string | null;
    certifiedAtIso: string | null;
    createdAtIso: string;
  }[];
  liaisonMessages: {
    id: string;
    senderRole: 'BUGADA' | 'DROP_ADMIN';
    senderName: string;
    subject: string;
    body: string;
    createdAtIso: string;
  }[];
}

const BUGADA_TOKEN_KEY = 'drop_bugada_session_token_v1';

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  const guarded = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${guarded.replace(/"/g, '""')}"`;
}

export const BugadaExclusivePortalScreen: React.FC = () => {
  const [token, setToken] = useState<string | null>(() => {
    try {
      return window.sessionStorage.getItem(BUGADA_TOKEN_KEY);
    } catch {
      return null;
    }
  });
  const [accessCode, setAccessCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [dashboard, setDashboard] = useState<BugadaDashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<BugadaTab>('EXECUTIVE');
  const [notice, setNotice] = useState<string | null>(null);

  // Filtres membres & œuvres
  const [memberSearch, setMemberSearch] = useState('');
  const [memberRoleFilter, setMemberRoleFilter] = useState<string>('ALL');
  const [workSearch, setWorkSearch] = useState('');

  // Enregistrement d'un membre BUGADA
  const [newMemberName, setNewMemberName] = useState('');
  const [newAffilNum, setNewAffilNum] = useState('');
  const [newIpi, setNewIpi] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<
    'AUTEUR' | 'COMPOSITEUR' | 'INTERPRETE' | 'PRODUCTEUR' | 'EDITEUR'
  >('AUTEUR');
  const [savingMember, setSavingMember] = useState(false);

  // Génération de bordereau & liaison
  const [statementPeriod, setStatementPeriod] = useState(
    `Mois ${new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}`
  );
  const [creatingStatement, setCreatingStatement] = useState(false);
  const [liaisonSubject, setLiaisonSubject] = useState('Validation bordereau & ayants droit');
  const [liaisonBody, setLiaisonBody] = useState('');
  const [sendingLiaison, setSendingLiaison] = useState(false);

  const loadDashboard = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (!silent) setLoading(true);
      try {
        const res = await fetch('/api/bugada/me/dashboard', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401 || res.status === 403) {
          setToken(null);
          setDashboard(null);
          try {
            window.sessionStorage.removeItem(BUGADA_TOKEN_KEY);
          } catch {
            // ignore
          }
          return;
        }
        if (res.ok) {
          const data = (await res.json()) as { dashboard?: BugadaDashboardData };
          if (data.dashboard) setDashboard(data.dashboard);
        }
      } finally {
        setLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    if (!token) return;
    void loadDashboard(false);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadDashboard(true);
      }
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [token, loadDashboard]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await fetch('/api/bugada/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accessCode: accessCode.trim().toUpperCase(),
          password,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        message?: string;
      };
      if (!res.ok || !data.token) {
        setLoginError(data.message || 'Identifiants BUGADA refusés.');
        return;
      }
      try {
        window.sessionStorage.setItem(BUGADA_TOKEN_KEY, data.token);
      } catch {
        // ignore
      }
      setToken(data.token);
      setPassword('');
    } catch {
      setLoginError('Impossible de joindre le serveur DROP.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = () => {
    setToken(null);
    setDashboard(null);
    try {
      window.sessionStorage.removeItem(BUGADA_TOKEN_KEY);
    } catch {
      // ignore
    }
  };

  const handleRegisterMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newMemberName.trim() || !newAffilNum.trim()) return;
    setSavingMember(true);
    try {
      const res = await fetch('/api/bugada/me/members', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          memberName: newMemberName.trim(),
          affiliationNumber: newAffilNum.trim().toUpperCase(),
          ipiCode: newIpi.trim(),
          memberRoles: [newMemberRole],
          verificationStatus: 'VERIFIED',
        }),
      });
      if (res.ok) {
        setNewMemberName('');
        setNewAffilNum('');
        setNewIpi('');
        setNotice('Membre affilié BUGADA certifié et lié au catalogue DROP.');
        await loadDashboard(false);
      }
    } finally {
      setSavingMember(false);
    }
  };

  const handleCreateStatement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !statementPeriod.trim()) return;
    setCreatingStatement(true);
    try {
      const res = await fetch('/api/bugada/me/statements', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ periodLabel: statementPeriod.trim() }),
      });
      if (res.ok) {
        setNotice('Bordereau officiel de répartition généré avec empreinte SHA-256.');
        await loadDashboard(false);
      }
    } finally {
      setCreatingStatement(false);
    }
  };

  const handleCertifyStatement = async (statementId: string) => {
    if (!token) return;
    const res = await fetch(
      `/api/bugada/me/statements/${encodeURIComponent(statementId)}/certify`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (res.ok) {
      setNotice(`Bordereau ${statementId} certifié par le BUGADA.`);
      await loadDashboard(false);
    }
  };

  const handleSendLiaison = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !liaisonBody.trim()) return;
    setSendingLiaison(true);
    try {
      const res = await fetch('/api/bugada/me/liaison', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          subject: liaisonSubject.trim(),
          body: liaisonBody.trim(),
        }),
      });
      if (res.ok) {
        setLiaisonBody('');
        setNotice('Message transmis à la Direction DROP.');
        await loadDashboard(false);
      }
    } finally {
      setSendingLiaison(false);
    }
  };

  const handleExportWorksCsv = () => {
    if (!dashboard) return;
    const headers = [
      'DROP Content ID',
      'Titre',
      'Artiste Principal',
      'Parolier/Auteur',
      'Beatmaker/Compositeur',
      'Label/Producteur',
      'N° Affiliation BUGADA',
      'Code IPI',
      'Statut Déclaration',
      'Écoutes En Direct',
      'Écoutes Jour',
      'Écoutes Semaine',
      'Écoutes Mois',
      'Écoutes Année',
      'Écoutes Organiques Total (Éligibles)',
      'Écoutes Sponsorisées (Exclues)',
      'Assiette Brute (FCFA)',
      'Provision BUGADA 12% (FCFA)',
      'Part Master 48% (FCFA)',
      'Retenue DGI 9.5% (FCFA)',
    ];
    const rows = dashboard.worksAudit.map((w) => [
      w.dropContentId,
      w.title,
      w.artist,
      w.lyricistName,
      w.beatmakerName,
      w.labelName,
      w.affiliationNumber,
      w.ipiCode,
      w.declarationStatus,
      w.currentListeners,
      w.playsToday,
      w.playsWeek,
      w.playsMonth,
      w.playsYear,
      w.organicPlaysAllTime,
      w.sponsoredPlaysExcluded,
      w.grossOrganicFcfa,
      w.bugadaDueFcfa,
      w.masterShareFcfa,
      w.dgiWithholdingFcfa,
    ]);
    const csv = [headers, ...rows].map((r) => r.map(escapeCsvCell).join(';')).join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BUGADA-DROP-feuille-repartition-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredMembers = useMemo(() => {
    if (!dashboard) return [];
    const q = memberSearch.trim().toLowerCase();
    return dashboard.membersDirectory.filter((m) => {
      if (memberRoleFilter !== 'ALL' && !m.roles.includes(memberRoleFilter as never)) return false;
      if (!q) return true;
      return (
        m.memberName.toLowerCase().includes(q) ||
        m.affiliationNumber.toLowerCase().includes(q) ||
        m.ipiCode.toLowerCase().includes(q)
      );
    });
  }, [dashboard, memberSearch, memberRoleFilter]);

  const filteredWorks = useMemo(() => {
    if (!dashboard) return [];
    const q = workSearch.trim().toLowerCase();
    if (!q) return dashboard.worksAudit;
    return dashboard.worksAudit.filter((w) =>
      `${w.title} ${w.artist} ${w.labelName} ${w.dropContentId} ${w.affiliationNumber}`
        .toLowerCase()
        .includes(q)
    );
  }, [dashboard, workSearch]);

  // 1. ÉCRAN DE CONNEXION SÉCURISÉ BUGADA
  if (!token || !dashboard) {
    return (
      <main className="min-h-[100dvh] w-full bg-[#07090F] text-[#F5F2EB] flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md rounded-[28px] bg-[#0D1018] border border-emerald-400/25 shadow-[0_24px_60px_rgba(3,5,12,0.88)] p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Landmark className="w-5 h-5 text-emerald-400" aria-hidden="true" />
              <span className="text-xs font-black tracking-wider uppercase text-emerald-300">
                BUGADA × DROP
              </span>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[10.5px] font-bold text-emerald-300">
              <Lock className="w-3 h-3" /> Accès Institutionnel
            </span>
          </div>

          <div className="space-y-1.5">
            <h1 className="text-2xl font-black text-white">Portail Exclusif BUGADA</h1>
            <p className="text-xs text-[#A3A9BA] leading-relaxed">
              Bureau Gabonais du Droit d’Auteur et des Droits Voisins · Conformité Ordonnance n°0011/PR/2024. Supervision certifiée des œuvres, membres affiliés, répartitions et bordereaux (données 100 % anonymisées).
            </p>
          </div>

          {loginError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200 font-semibold"
            >
              {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#CBD5E1]">Code d’accès BUGADA</span>
              <input
                type="text"
                required
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                placeholder="ex. BUGADA-DIR-01"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#080B12] border border-white/15 focus:border-emerald-400 text-sm text-white uppercase outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#CBD5E1]">Mot de passe sécurisé</span>
              <div className="relative">
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mot de passe fourni par la Direction DROP"
                  className="w-full min-h-[46px] pl-3.5 pr-11 rounded-xl bg-[#080B12] border border-white/15 focus:border-emerald-400 text-sm text-white outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-label={showPwd ? 'Masquer' : 'Afficher'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg text-[#9AA2B5] hover:text-white flex items-center justify-center cursor-pointer"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full min-h-[50px] rounded-full bg-emerald-500 hover:bg-emerald-400 text-[#07090F] text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{loggingIn ? 'Authentification...' : 'Ouvrir l’Espace Officiel BUGADA'}</span>
            </button>
          </form>

          <div className="pt-3 border-t border-white/[0.08] flex items-center justify-center gap-2 text-[11px] text-[#8C93A6]">
            <DropOfficialLogo className="h-3.5 w-auto" />
            <span>une entité de Mmedia Universe</span>
          </div>
        </div>
      </main>
    );
  }

  // 2. TABLEAU DE BORD INSTITUTIONNEL ULTRA-DÉTAILLÉ BUGADA
  const { executiveKpis: kpi } = dashboard;

  return (
    <div className="min-h-[100dvh] h-[100dvh] w-full bg-[#07090F] text-[#F5F2EB] flex flex-col overflow-hidden">
      {/* En-tête Institutionnel */}
      <header className="shrink-0 border-b border-white/[0.08] bg-[#0B0E17] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center shrink-0">
            <Landmark className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-sm sm:text-base font-black text-white">
                Portail Institutionnel BUGADA × DROP
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[10px] font-bold text-emerald-300">
                100 % Anonymisé · Zéro compte auditeur exposé
              </span>
            </div>
            <p className="text-[11px] text-[#9AA2B5] truncate">
              {dashboard.officer.officerName} · {dashboard.officer.officerRole} · {dashboard.legalFramework}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadDashboard(false)}
            disabled={loading}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
          <button
            type="button"
            onClick={handleExportWorksCsv}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-xs font-bold text-amber-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Feuille CSV</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-xs font-bold text-rose-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Quitter</span>
          </button>
        </div>
      </header>

      {/* Navigation 5 Onglets */}
      <nav
        aria-label="Navigation portail BUGADA"
        className="shrink-0 border-b border-white/[0.08] bg-[#090C14] px-4 sm:px-6 py-2 flex items-center gap-1.5 overflow-x-auto"
      >
        {(
          [
            { id: 'EXECUTIVE', label: 'Vue Exécutive & Live', icon: Activity },
            {
              id: 'MEMBERS',
              label: `Membres & Ayants Droit (${dashboard.membersDirectory.length})`,
              icon: Users,
            },
            {
              id: 'WORKS',
              label: `Audit Œuvres & Splits (${dashboard.worksAudit.length})`,
              icon: FileSpreadsheet,
            },
            { id: 'TERRITORIES', label: 'Territoires & Qualité Audio', icon: Globe },
            {
              id: 'STATEMENTS_LIAISON',
              label: `Bordereaux SHA-256 & Liaison (${dashboard.statements.length})`,
              icon: FileCheck2,
            },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 shrink-0 cursor-pointer transition ${
                active
                  ? 'bg-emerald-500 text-[#07090F]'
                  : 'bg-white/[0.04] hover:bg-white/[0.09] text-[#A3A9BA] hover:text-white border border-white/[0.06]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Contenu Principal */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="max-w-7xl mx-auto space-y-6 pb-12">
          {notice && (
            <div
              role="status"
              aria-live="polite"
              className="px-4 py-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200 flex items-center justify-between gap-2"
            >
              <span>{notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="font-bold text-emerald-300 hover:text-white cursor-pointer"
              >
                Fermer
              </button>
            </div>
          )}

          {/* 1. VUE EXÉCUTIVE & LIVE */}
          {activeTab === 'EXECUTIVE' && (
            <div className="space-y-5">
              <section className="p-5 rounded-3xl bg-[#0D1017] border border-emerald-500/25 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <PresenceIndicatorLed isOnline={kpi.currentLiveListenersTotal > 0} showLabel />
                    <span className="text-[11px] font-mono text-emerald-300">
                      Diffusion en direct sur le répertoire suivi BUGADA
                    </span>
                  </div>
                  <div className="flex items-baseline gap-3">
                    <strong className="text-4xl font-black text-white tabular-nums">
                      {formatCompactCount(kpi.currentLiveListenersTotal)}
                    </strong>
                    <span className="text-sm font-bold text-[#CBD5E1]">
                      écoutes simultanées en cours (pic record : {formatCompactCount(kpi.peakConcurrentListeners)}
                      {kpi.peakTrackTitle ? ` sur « ${kpi.peakTrackTitle} »` : ''})
                    </span>
                  </div>
                </div>
                <div className="text-right font-mono text-xs space-y-1">
                  <span className="text-[#9AA2B5] block">Provision BUGADA ({kpi.bugadaRatePct}%)</span>
                  <strong className="text-2xl font-black text-amber-300 tabular-nums block">
                    {kpi.bugadaProvisionTotalFcfa.toLocaleString('fr-FR')} FCFA
                  </strong>
                  <span className="text-[10.5px] text-emerald-300">
                    Assiette organique : {kpi.grossOrganicRevenueFcfa.toLocaleString('fr-FR')} FCFA
                  </span>
                </div>
              </section>

              <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {[
                  { label: 'Organique Jour', value: kpi.organicPlaysToday, cls: 'text-emerald-300' },
                  { label: 'Organique Semaine', value: kpi.organicPlaysWeek, cls: 'text-sky-300' },
                  { label: 'Organique Mois', value: kpi.organicPlaysMonth, cls: 'text-amber-300' },
                  { label: 'Organique Année', value: kpi.organicPlaysYear, cls: 'text-white' },
                  { label: 'Organique Total', value: kpi.organicPlaysAllTime, cls: 'text-emerald-400' },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08]"
                  >
                    <span className="text-[10.5px] uppercase text-[#9AA2B5] block">{item.label}</span>
                    <strong className={`text-2xl font-black tabular-nums block mt-1 ${item.cls}`}>
                      {formatCompactCount(item.value)}
                    </strong>
                    <span className="text-[10px] font-mono text-[#7C8498]">
                      {item.value.toLocaleString('fr-FR')} streams éligibles
                    </span>
                  </div>
                ))}
              </section>

              <section className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
                <div className="p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08]">
                  <span className="text-[10.5px] uppercase text-[#9AA2B5]">Œuvres suivies</span>
                  <strong className="text-2xl font-black text-white block mt-1 tabular-nums">
                    {kpi.totalWorksMonitored}
                  </strong>
                  <span className="text-[11px] text-emerald-300">
                    {kpi.verifiedAffiliatedWorksCount} affiliées vérifiées ·{' '}
                    {kpi.pendingAffiliationWorksCount} à immatriculer
                  </span>
                </div>
                <div className="p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08]">
                  <span className="text-[10.5px] uppercase text-[#9AA2B5]">Ayants droit suivis</span>
                  <strong className="text-2xl font-black text-white block mt-1 tabular-nums">
                    {kpi.totalRightsHoldersTracked}
                  </strong>
                  <span className="text-[11px] text-sky-300">
                    {kpi.officiallyAffiliatedMembersCount} membres immatriculés BUGADA
                  </span>
                </div>
                <div className="p-4 rounded-2xl bg-[#0D1017] border border-rose-500/20">
                  <span className="text-[10.5px] uppercase text-rose-300">
                    Streams Sponsorisés (Exclus)
                  </span>
                  <strong className="text-2xl font-black text-rose-200 block mt-1 tabular-nums">
                    {kpi.sponsoredPlaysExcludedAllTime.toLocaleString('fr-FR')}
                  </strong>
                  <span className="text-[10.5px] text-[#9AA2B5]">
                    Séparation comptable stricte : 0 FCFA de redevance artificielle
                  </span>
                </div>
                <div className="p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08]">
                  <span className="text-[10.5px] uppercase text-[#9AA2B5]">
                    Provision DGI (9,5 %)
                  </span>
                  <strong className="text-2xl font-black text-white block mt-1 tabular-nums">
                    {kpi.dgiProvisionTotalFcfa.toLocaleString('fr-FR')} F
                  </strong>
                  <span className="text-[10.5px] text-[#9AA2B5]">
                    Base tarifaire : {kpi.fcfaPerOrganicStream} FCFA / stream organique
                  </span>
                </div>
              </section>
            </div>
          )}

          {/* 2. MEMBRES & AYANTS DROIT BUGADA */}
          {activeTab === 'MEMBERS' && (
            <div className="space-y-5">
              <form
                onSubmit={handleRegisterMember}
                className="p-4 rounded-2xl bg-[#0D1017] border border-emerald-400/25 grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end"
              >
                <label className="space-y-1 text-[11px]">
                  <span className="text-[#CBD5E1] font-semibold">Nom du membre / ayant droit</span>
                  <input
                    type="text"
                    required
                    value={newMemberName}
                    onChange={(e) => setNewMemberName(e.target.value)}
                    placeholder="Nom artiste / auteur / label"
                    className="w-full px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-xs text-white outline-none"
                  />
                </label>
                <label className="space-y-1 text-[11px]">
                  <span className="text-[#CBD5E1] font-semibold">N° Affiliation BUGADA</span>
                  <input
                    type="text"
                    required
                    value={newAffilNum}
                    onChange={(e) => setNewAffilNum(e.target.value)}
                    placeholder="BGD-GA-2026-001"
                    className="w-full px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-xs text-white uppercase outline-none"
                  />
                </label>
                <label className="space-y-1 text-[11px]">
                  <span className="text-[#CBD5E1] font-semibold">Code IPI (optionnel)</span>
                  <input
                    type="text"
                    value={newIpi}
                    onChange={(e) => setNewIpi(e.target.value)}
                    placeholder="00123456789"
                    className="w-full px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-xs text-white outline-none"
                  />
                </label>
                <label className="space-y-1 text-[11px]">
                  <span className="text-[#CBD5E1] font-semibold">Qualité</span>
                  <select
                    value={newMemberRole}
                    onChange={(e) => setNewMemberRole(e.target.value as typeof newMemberRole)}
                    className="w-full px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-xs text-white outline-none"
                  >
                    <option value="AUTEUR">Auteur</option>
                    <option value="COMPOSITEUR">Compositeur</option>
                    <option value="INTERPRETE">Artiste Interprète</option>
                    <option value="PRODUCTEUR">Producteur / Label</option>
                    <option value="EDITEUR">Éditeur</option>
                  </select>
                </label>
                <button
                  type="submit"
                  disabled={savingMember}
                  className="min-h-[38px] px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#07090F] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{savingMember ? 'Enregistrement...' : 'Immatriculer'}</span>
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-[#9AA2B5] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Rechercher un membre, n° affiliation ou code IPI..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0D1017] border border-white/10 text-xs text-white outline-none"
                  />
                </div>
                <select
                  value={memberRoleFilter}
                  onChange={(e) => setMemberRoleFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[#0D1017] border border-white/10 text-xs text-white outline-none"
                >
                  <option value="ALL">Toutes qualités</option>
                  <option value="AUTEUR">Auteurs</option>
                  <option value="COMPOSITEUR">Compositeurs</option>
                  <option value="INTERPRETE">Interprètes</option>
                  <option value="PRODUCTEUR">Producteurs / Labels</option>
                  <option value="EDITEUR">Éditeurs</option>
                </select>
              </div>

              <div className="rounded-2xl bg-[#0D1017] border border-white/[0.08] overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[10px] uppercase text-[#9AA2B5] bg-[#07090E]/80">
                      <th className="py-2.5 px-3">Membre / Ayant Droit</th>
                      <th className="py-2.5 px-3">N° Affiliation &amp; IPI</th>
                      <th className="py-2.5 px-3">Qualités</th>
                      <th className="py-2.5 px-3">Œuvres</th>
                      <th className="py-2.5 px-3">En direct</th>
                      <th className="py-2.5 px-3">Streams Organiques</th>
                      <th className="py-2.5 px-3 text-right">Droits Estimés BUGADA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredMembers.map((m) => (
                      <tr key={m.id} className="hover:bg-white/[0.02]">
                        <td className="py-3 px-3">
                          <strong className="text-white block">{m.memberName}</strong>
                          <span className="text-[10.5px] text-[#8C93A6]">{m.city}</span>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px]">
                          <span
                            className={
                              m.isOfficiallyRegistered
                                ? 'text-emerald-300 font-bold block'
                                : 'text-amber-300 block'
                            }
                          >
                            {m.affiliationNumber}
                          </span>
                          <span className="text-[10px] text-[#8C93A6]">IPI : {m.ipiCode}</span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-1">
                            {m.roles.map((r) => (
                              <span
                                key={r}
                                className="px-1.5 py-0.5 rounded bg-white/[0.07] text-[10px] font-semibold text-[#CBD5E1]"
                              >
                                {r}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-white">{m.worksCount}</td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5">
                            <PresenceIndicatorLed isOnline={m.currentListeners > 0} size="sm" />
                            <span className="font-mono text-white">{m.currentListeners}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-emerald-300 font-bold">
                          {m.organicPlaysAllTime.toLocaleString('fr-FR')}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-black text-amber-300">
                          {m.estimatedBugadaRightsFcfa.toLocaleString('fr-FR')} FCFA
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. AUDIT EXHAUSTIF DES ŒUVRES & SPLITS */}
          {activeTab === 'WORKS' && (
            <div className="space-y-4">
              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-[#9AA2B5] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={workSearch}
                  onChange={(e) => setWorkSearch(e.target.value)}
                  placeholder="Filtrer par titre, artiste, label, Content ID..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0D1017] border border-white/10 text-xs text-white outline-none"
                />
              </div>

              <div className="rounded-2xl bg-[#0D1017] border border-white/[0.08] overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[10px] uppercase text-[#9AA2B5] bg-[#07090E]/80">
                      <th className="py-2.5 px-3">Œuvre &amp; Identifiant DROP</th>
                      <th className="py-2.5 px-3">Crédits Ayants Droit</th>
                      <th className="py-2.5 px-3">Direct / Pic</th>
                      <th className="py-2.5 px-3">J / S / M / Total Org.</th>
                      <th className="py-2.5 px-3">Sponsorisé (Exclu)</th>
                      <th className="py-2.5 px-3 text-right">BUGADA (12 %)</th>
                      <th className="py-2.5 px-3 text-right">Master (48 %) / DGI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredWorks.map((w) => (
                      <tr key={w.trackId} className="hover:bg-white/[0.02]">
                        <td className="py-3 px-3">
                          <strong className="text-white block">{w.title}</strong>
                          <span className="text-[10.5px] text-emerald-300 font-mono block">
                            {w.dropContentId} · {w.affiliationNumber}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-[11px] text-[#CBD5E1]">
                          <span className="block">Interprète : {w.artist}</span>
                          <span className="text-[10px] text-[#8C93A6] block">
                            Auteur : {w.lyricistName} · Comp. : {w.beatmakerName} · Prod. : {w.labelName}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px]">
                          <span className="text-emerald-300 font-bold">{w.currentListeners}</span> /{' '}
                          <span className="text-amber-300">{w.peakConcurrentListeners}</span>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] tabular-nums">
                          {w.playsToday} / {w.playsWeek} / {w.playsMonth} /{' '}
                          <strong className="text-white">{w.organicPlaysAllTime}</strong>
                        </td>
                        <td className="py-3 px-3 font-mono text-rose-300">
                          {w.sponsoredPlaysExcluded}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-black text-amber-300">
                          {w.bugadaDueFcfa.toLocaleString('fr-FR')} F
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-[11px] text-[#A3A9BA]">
                          {w.masterShareFcfa.toLocaleString('fr-FR')} F / {w.dgiWithholdingFcfa.toLocaleString('fr-FR')} F
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. TERRITOIRES & QUALITÉ AUDIO (100 % ANONYMISÉ) */}
          {activeTab === 'TERRITORIES' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-[#0D1017] border border-white/[0.08] space-y-3">
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <Globe className="w-4 h-4 text-emerald-400" />
                  Répartition Territoriale des Diffusions (Agrégée)
                </h3>
                {dashboard.realtimeBehavior.geoBreakdown.length === 0 ? (
                  <p className="text-xs text-[#9AA2B5]">
                    Les volumes agrégés par ville/pays s’enrichissent automatiquement à chaque écoute validée.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {dashboard.realtimeBehavior.geoBreakdown.map((g) => (
                      <div key={`${g.cityLabel}-${g.countryCode}`} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-white">
                            {g.cityLabel} ({g.countryCode})
                          </span>
                          <span className="font-mono text-emerald-300">
                            {g.pct}% ({g.count} diffusions)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-white/[0.07] overflow-hidden">
                          <div
                            className="h-full bg-emerald-400 rounded-full"
                            style={{ width: `${g.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-5 rounded-2xl bg-[#0D1017] border border-white/[0.08] space-y-3">
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <Headphones className="w-4 h-4 text-amber-400" />
                  Formats Audio &amp; Complétion Moyenne
                </h3>
                <p className="text-xs text-[#A3A9BA]">
                  Taux moyen de complétion des œuvres :{' '}
                  <strong className="text-emerald-300">
                    {dashboard.realtimeBehavior.completionRatePct}%
                  </strong>{' '}
                  · Réécoute :{' '}
                  <strong className="text-sky-300">
                    {dashboard.realtimeBehavior.replayRatePct}%
                  </strong>
                </p>
                <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                  {dashboard.realtimeBehavior.audioQualityBreakdown.length === 0 ? (
                    <span className="text-xs text-[#8C93A6]">
                      FLAC Lossless / OPUS 192 / 128 / 64 en attente de sessions enregistrées.
                    </span>
                  ) : (
                    dashboard.realtimeBehavior.audioQualityBreakdown.map((q) => (
                      <div key={q.quality} className="flex items-center justify-between text-xs font-mono">
                        <span className="text-amber-200">{q.quality}</span>
                        <span className="text-white">
                          {q.pct}% ({q.count})
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 5. BORDEREAUX SHA-256 & LIAISON DIRECTION DROP */}
          {activeTab === 'STATEMENTS_LIAISON' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 space-y-4">
                <form
                  onSubmit={handleCreateStatement}
                  className="p-4 rounded-2xl bg-[#0D1017] border border-amber-400/25 flex flex-wrap items-end gap-2.5"
                >
                  <label className="flex-1 min-w-[200px] space-y-1 text-[11px]">
                    <span className="text-amber-200 font-bold">
                      Générer un Bordereau Officiel de Répartition (SHA-256)
                    </span>
                    <input
                      type="text"
                      required
                      value={statementPeriod}
                      onChange={(e) => setStatementPeriod(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-xs text-white outline-none"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={creatingStatement}
                    className="min-h-[38px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#07090F] text-xs font-extrabold cursor-pointer"
                  >
                    {creatingStatement ? 'Génération...' : 'Générer le bordereau'}
                  </button>
                </form>

                <div className="space-y-3">
                  {dashboard.statements.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-[#0D1017] border border-white/[0.08] text-xs text-[#9AA2B5]">
                      Aucun bordereau figé pour l’instant. Générez un bordereau de période pour sceller les compteurs avec une empreinte SHA-256 vérifiable.
                    </div>
                  ) : (
                    dashboard.statements.map((st) => (
                      <div
                        key={st.id}
                        className="p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08] space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <strong className="text-sm text-white block">
                              {st.id} — {st.periodLabel}
                            </strong>
                            <span className="text-[10.5px] font-mono text-[#8C93A6]">
                              SHA-256 : {st.integritySha256.slice(0, 24)}…
                            </span>
                          </div>
                          {st.status !== 'CERTIFIE_BUGADA' && st.status !== 'VERSE' ? (
                            <button
                              type="button"
                              onClick={() => void handleCertifyStatement(st.id)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Certifier BUGADA</span>
                            </button>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[10.5px] font-bold">
                              Certifié par {st.certifiedBy || 'BUGADA'}
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.06] text-xs font-mono">
                          <div>
                            <span className="text-[10px] text-[#9AA2B5] block">Organique éligible</span>
                            <strong className="text-white">
                              {st.organicStreamsCount.toLocaleString('fr-FR')}
                            </strong>
                          </div>
                          <div>
                            <span className="text-[10px] text-[#9AA2B5] block">Sponsorisé exclu</span>
                            <strong className="text-rose-300">
                              {st.sponsoredStreamsExcluded.toLocaleString('fr-FR')}
                            </strong>
                          </div>
                          <div>
                            <span className="text-[10px] text-[#9AA2B5] block">Dû BUGADA (12 %)</span>
                            <strong className="text-amber-300">
                              {st.bugadaDueFcfa.toLocaleString('fr-FR')} FCFA
                            </strong>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Liaison Officielle BUGADA <-> Direction DROP */}
              <div className="lg:col-span-5 rounded-2xl bg-[#0D1017] border border-white/[0.08] flex flex-col min-h-[420px]">
                <div className="p-4 border-b border-white/[0.08] flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-xs font-extrabold text-white">
                    Canal Officiel BUGADA ↔ Direction DROP
                  </h3>
                </div>
                <div className="flex-1 p-4 space-y-2.5 max-h-[320px] overflow-y-auto">
                  {dashboard.liaisonMessages.length === 0 ? (
                    <p className="text-xs text-[#9AA2B5]">
                      Utilisez ce canal dédié pour les demandes de justificatifs ISRC, contestations d’ayants droit ou validations de reversement.
                    </p>
                  ) : (
                    dashboard.liaisonMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-3 rounded-xl text-xs space-y-1 ${
                          m.senderRole === 'BUGADA'
                            ? 'bg-emerald-500/15 border border-emerald-400/30'
                            : 'bg-[#07090E] border border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] text-[#9AA2B5]">
                          <strong className="text-white">{m.senderName}</strong>
                          <span>{new Date(m.createdAtIso).toLocaleString('fr-FR')}</span>
                        </div>
                        <p className="font-bold text-amber-200 text-[11px]">{m.subject}</p>
                        <p className="text-[#E2E8F0] whitespace-pre-wrap">{m.body}</p>
                      </div>
                    ))
                  )}
                </div>
                <form
                  onSubmit={handleSendLiaison}
                  className="p-3 border-t border-white/[0.08] space-y-2"
                >
                  <input
                    type="text"
                    value={liaisonSubject}
                    onChange={(e) => setLiaisonSubject(e.target.value)}
                    placeholder="Objet de la correspondance"
                    className="w-full px-3 py-1.5 rounded-xl bg-[#07090E] border border-white/10 text-xs text-white outline-none"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={liaisonBody}
                      onChange={(e) => setLiaisonBody(e.target.value)}
                      placeholder="Message officiel à la Direction DROP..."
                      className="flex-1 px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-xs text-white outline-none"
                    />
                    <button
                      type="submit"
                      disabled={sendingLiaison || !liaisonBody.trim()}
                      className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#07090F] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Envoyer</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
