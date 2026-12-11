import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flame,
  Gift,
  History,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useAuthStore } from '../../auth/stores/useAuthStore';
import {
  DROP_POINTS_UPDATED_EVENT,
  fetchAdminUserDropPoints,
  fetchMyDropPoints,
  redeemDropPointsBenefit,
  type DropPointsBenefitId,
  type UserDropPointsSnapshot,
} from '../../../shared/services/dropPointsClient.service';

export interface DropPointsAndBenefitsCardProps {
  /** Si fourni (mode Admin 360°), consulte le compte points de cet utilisateur en lecture seule. */
  adminInspectUserId?: string;
  onSubscriptionGranted?: () => void;
}

export const DropPointsAndBenefitsCard: React.FC<DropPointsAndBenefitsCardProps> = ({
  adminInspectUserId,
  onSubscriptionGranted,
}) => {
  const accessToken = useAuthStore((s) => s.accessToken);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const [snapshot, setSnapshot] = useState<UserDropPointsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [redeemingId, setRedeemingId] = useState<DropPointsBenefitId | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string; voucher?: string | null } | null>(
    null
  );
  const [showRules, setShowRules] = useState(false);
  const [showLedger, setShowLedger] = useState(false);

  const isAdminInspect = Boolean(adminInspectUserId);

  const loadSnapshot = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    try {
      const res = adminInspectUserId
        ? await fetchAdminUserDropPoints(accessToken, adminInspectUserId)
        : await fetchMyDropPoints(accessToken);
      if (res) setSnapshot(res);
    } finally {
      setLoading(false);
    }
  }, [accessToken, adminInspectUserId]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  useEffect(() => {
    if (isAdminInspect) return;
    const onUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<UserDropPointsSnapshot>).detail;
      if (detail) setSnapshot(detail);
    };
    window.addEventListener(DROP_POINTS_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(DROP_POINTS_UPDATED_EVENT, onUpdated);
  }, [isAdminInspect]);

  const handleRedeem = async (benefitId: DropPointsBenefitId) => {
    if (!accessToken || isAdminInspect) return;
    setRedeemingId(benefitId);
    setFeedback(null);
    try {
      const res = await redeemDropPointsBenefit({ accessToken, benefitId });
      if (res.ok) {
        if (res.snapshot) setSnapshot(res.snapshot);
        setFeedback({
          ok: true,
          text: res.message || 'Avantage activé sur votre compte DROP.',
          voucher: res.voucherCode,
        });
        void refreshProfile();
        onSubscriptionGranted?.();
      } else {
        setFeedback({ ok: false, text: res.error || 'Échange impossible.' });
      }
    } finally {
      setRedeemingId(null);
    }
  };

  if (loading && !snapshot) {
    return (
      <div className="rounded-2xl bg-[#0D1017] border border-white/[0.08] p-4 space-y-3">
        <div className="drop-skeleton-shimmer h-5 w-44 rounded-lg bg-white/[0.06]" />
        <div className="drop-skeleton-shimmer h-16 w-full rounded-xl bg-white/[0.05]" />
      </div>
    );
  }

  if (!snapshot) return null;

  const { account, tier, nextTier, pointsToNextTier, progressToNextTierPct } = snapshot;

  return (
    <section
      aria-label="Points d'utilisation DROP et avantages"
      className="rounded-2xl bg-[#0D1017] border border-white/[0.09] p-4 sm:p-5 space-y-4"
    >
      {/* En-tête Solde & Palier */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
              {isAdminInspect ? 'Points d’utilisation DROP (Audit réel)' : 'Mes Points & Avantages DROP'}
            </h3>
          </div>
          <p className="text-xs text-[#9AA2B5]">
            Calculés uniquement sur votre activité réelle (écoutes validées, découvertes, clips OVIO, régularité).
          </p>
        </div>

        <div className="text-right">
          <span className="text-2xl font-black text-amber-300 tabular-nums block leading-none">
            {account.availablePoints.toLocaleString('fr-FR')} pts
          </span>
          <span className="text-[10.5px] font-mono text-[#9AA2B5] tabular-nums">
            {account.lifetimeEarnedPoints.toLocaleString('fr-FR')} pts cumulés à vie
          </span>
        </div>
      </div>

      {/* Statut Palier + Série + Multiplicateur + Plafond jour */}
      <div className="rounded-xl bg-[#07090E] border border-white/[0.07] p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-200 font-bold">
              Palier : {tier.label}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-[#CBD5E1] font-mono text-[11px] tabular-nums">
              Multiplicateur ×{snapshot.effectiveMultiplier.toFixed(2)}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-300 tabular-nums">
              <Flame className="w-3.5 h-3.5" aria-hidden="true" />
              Série : {account.currentStreakDays}j (record {account.bestStreakDays}j)
            </span>
          </div>

          <span className="text-[11px] font-mono text-[#9AA2B5] tabular-nums">
            Aujourd’hui : {snapshot.earnedTodayPoints} / {snapshot.dailyGlobalCapPoints} pts
          </span>
        </div>

        <div className="space-y-1">
          <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#DE1B34] to-amber-400 transition-all duration-300"
              style={{ width: `${progressToNextTierPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#9AA2B5]">
            <span>{tier.perks.join(' · ')}</span>
            {nextTier ? (
              <span className="font-mono text-amber-300 shrink-0 ml-2 tabular-nums">
                +{pointsToNextTier.toLocaleString('fr-FR')} pts → {nextTier.label}
              </span>
            ) : (
              <span className="font-mono text-emerald-300 shrink-0 ml-2">Palier maximal atteint</span>
            )}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`p-3 rounded-xl border text-xs font-semibold space-y-1 ${
            feedback.ok
              ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-200'
              : 'bg-rose-500/10 border-rose-400/35 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-1.5">
            {feedback.ok && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
          {feedback.voucher && (
            <p className="font-mono text-amber-200">
              Code personnel : <strong>{feedback.voucher}</strong>
            </p>
          )}
        </div>
      )}

      {/* Catalogue des Avantages Concrets Échangeables */}
      {!isAdminInspect && (
        <div className="space-y-2">
          <h4 className="text-xs font-extrabold text-[#F8FAFC] flex items-center gap-1.5">
            <Gift className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            <span>Convertir mes points en avantages réels</span>
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {snapshot.benefitsCatalog.map((benefit) => {
              const canAfford = account.availablePoints >= benefit.pointsCost;
              const tierOrder = ['AUDITEUR', 'DECOUVREUR', 'AMBASSADEUR', 'CERCLE_OR', 'LEGENDE_DROP'];
              const tierUnlocked =
                tierOrder.indexOf(tier.id) >= tierOrder.indexOf(benefit.minTier);
              const eligible = canAfford && tierUnlocked;

              return (
                <div
                  key={benefit.id}
                  className="p-3 rounded-xl bg-[#07090E] border border-white/[0.08] flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <strong className="text-xs font-extrabold text-white leading-snug">
                        {benefit.title}
                      </strong>
                      <span className="px-2 py-0.5 rounded-md bg-amber-400/15 text-amber-300 font-mono text-[10.5px] font-bold shrink-0 tabular-nums">
                        {benefit.pointsCost.toLocaleString('fr-FR')} pts
                      </span>
                    </div>
                    <p className="text-[11px] text-[#9AA2B5] leading-relaxed">
                      {benefit.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={!eligible || redeemingId === benefit.id}
                    onClick={() => void handleRedeem(benefit.id)}
                    className={`min-h-[38px] w-full px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                      eligible
                        ? 'bg-amber-400 hover:bg-amber-300 text-[#080A0F] cursor-pointer'
                        : 'bg-white/[0.05] text-[#7D8597] cursor-not-allowed'
                    }`}
                  >
                    {!tierUnlocked && <Lock className="w-3.5 h-3.5" aria-hidden="true" />}
                    <span>
                      {redeemingId === benefit.id
                        ? 'Activation...'
                        : !tierUnlocked
                          ? `Palier ${benefit.minTier.replace('_', ' ')} requis`
                          : canAfford
                            ? 'Débloquer maintenant'
                            : `Manque ${(benefit.pointsCost - account.availablePoints).toLocaleString('fr-FR')} pts`}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Barème Transparent & Historique Grand Livre */}
      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/[0.07]">
        <button
          type="button"
          onClick={() => setShowRules((prev) => !prev)}
          className="px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-[11px] font-bold text-[#CBD5E1] inline-flex items-center gap-1.5 cursor-pointer transition"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>Barème &amp; règles anti-fraude</span>
          {showRules ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={() => setShowLedger((prev) => !prev)}
          className="px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-[11px] font-bold text-[#CBD5E1] inline-flex items-center gap-1.5 cursor-pointer transition"
        >
          <History className="w-3.5 h-3.5 text-amber-400" />
          <span>Historique ({snapshot.recentLedger.length})</span>
          {showLedger ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {showRules && (
        <div className="rounded-xl bg-[#07090E] border border-white/[0.07] p-3 space-y-1.5 text-[11px] font-mono">
          {snapshot.actionRules.map((rule) => (
            <div key={rule.code} className="flex items-center justify-between gap-2 text-[#CBD5E1]">
              <span>{rule.label}</span>
              <span className="text-amber-300 font-bold shrink-0 tabular-nums">
                +{rule.basePoints} pts (max {rule.dailyCountCap}/j)
              </span>
            </div>
          ))}
          <p className="text-[10.5px] text-[#8E96A8] pt-1.5 border-t border-white/[0.06]">
            Plafond journalier global : {snapshot.dailyGlobalCapPoints} pts/j · Bonus série : +50 pts (7j), +200 pts (30j) · Séparé comptablement des Jetons Sponsors B2B.
          </p>
        </div>
      )}

      {showLedger && (
        <div className="rounded-xl bg-[#07090E] border border-white/[0.07] divide-y divide-white/[0.06] max-h-56 overflow-y-auto text-[11px] font-mono">
          {snapshot.recentLedger.length === 0 ? (
            <p className="p-3 text-[#9AA2B5]">
              Aucune opération enregistrée. Écoutez des titres ou regardez des clips OVIO pour cumuler vos premiers points.
            </p>
          ) : (
            snapshot.recentLedger.map((entry) => (
              <div key={entry.id} className="p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-white truncate">{entry.label}</p>
                  <span className="text-[10px] text-[#8E96A8]">
                    {new Date(entry.createdAtIso).toLocaleString('fr-FR')}
                    {entry.rewardVoucherCode ? ` · Code : ${entry.rewardVoucherCode}` : ''}
                  </span>
                </div>
                <span
                  className={`font-bold shrink-0 tabular-nums ${
                    entry.finalPoints >= 0 ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {entry.finalPoints >= 0 ? `+${entry.finalPoints}` : entry.finalPoints} pts
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
};
