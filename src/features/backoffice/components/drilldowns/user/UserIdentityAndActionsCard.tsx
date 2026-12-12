import React, { useState } from 'react';
import { Ban, Calendar, CheckCircle, Loader2, MapPin, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { AppUser } from '../../../../../shared/types/domain.types';
import {
  DropVerifiedBlueBadge,
  hasDropBlueBadge,
} from '../../../../../shared/ui/PremiumIcons';
import { useAuthStore } from '../../../../auth/stores/useAuthStore';
import { PresenceIndicatorLed } from '../../../../../shared/ui/PresenceIndicatorLed';

export interface UserIdentityAndActionsCardProps {
  user: AppUser;
  isOnlineNow?: boolean;
  onStatusChange?: (newStatus: 'ACTIVE' | 'RESTRICTED' | 'SUSPENDED') => void;
  onToast?: (msg: string) => void;
}

export const UserIdentityAndActionsCard: React.FC<UserIdentityAndActionsCardProps> = ({
  user,
  isOnlineNow = false,
  onStatusChange,
  onToast,
}) => {
  const [accountStatus, setAccountStatus] = useState<'ACTIVE' | 'RESTRICTED' | 'SUSPENDED'>('ACTIVE');
  const [confirmingSuspend, setConfirmingSuspend] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [blueBadgeActive, setBlueBadgeActive] = useState(Boolean(user.blueBadgeVerified));
  const [togglingBadge, setTogglingBadge] = useState(false);
  const accessToken = useAuthStore((s) => s.accessToken);

  const handleToggleBlueBadge = async () => {
    if (!accessToken || togglingBadge || user.role === 'ADMIN') return;
    setTogglingBadge(true);
    try {
      const nextVerified = !blueBadgeActive;
      const res = await fetch(
        `/api/admin/users/${encodeURIComponent(user.id)}/blue-badge`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ verified: nextVerified }),
        }
      );
      if (!res.ok) {
        onToast?.(`Impossible de modifier le Badge Bleu (HTTP ${res.status}).`);
        return;
      }
      setBlueBadgeActive(nextVerified);
      onToast?.(
        nextVerified
          ? `Badge Bleu Vérifié activé pour ${user.name}.`
          : `Badge Bleu Vérifié retiré pour ${user.name}.`
      );
    } catch {
      onToast?.('Serveur d’administration inaccessible.');
    } finally {
      setTogglingBadge(false);
    }
  };

  const handleServerStatusAction = async (nextStatus: 'ACTIVE' | 'RESTRICTED' | 'SUSPENDED') => {
    if (submitting) return;
    setSubmitting(true);
    try {
      if (accessToken && (nextStatus === 'SUSPENDED' || nextStatus === 'ACTIVE')) {
        const endpoint =
          nextStatus === 'SUSPENDED'
            ? `/api/admin/users/${encodeURIComponent(user.id)}/suspend`
            : `/api/admin/users/${encodeURIComponent(user.id)}/reactivate`;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            reason: nextStatus === 'SUSPENDED' ? 'Décision modération Admin DROP' : undefined,
          }),
        });
        if (!res.ok) {
          onToast?.(`Action serveur refusée (HTTP ${res.status}). Vérifiez votre session Admin.`);
          return;
        }
      }

      setAccountStatus(nextStatus);
      setConfirmingSuspend(false);
      onStatusChange?.(nextStatus);
      onToast?.(
        nextStatus === 'SUSPENDED'
          ? `Compte ${user.name} suspendu et sessions JWT révoquées immédiatement.`
          : nextStatus === 'ACTIVE'
            ? `Compte ${user.name} réactivé.`
            : `Compte ${user.name} passé en mode restreint.`
      );
    } catch {
      onToast?.('Serveur d’administration inaccessible. Statut non modifié.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08] space-y-3 font-mono">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-sm font-bold text-[#F5F2EB] shrink-0">
            {user.avatar || user.name.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <PresenceIndicatorLed isOnline={isOnlineNow} showLabel />
              <h3 className="text-sm font-black text-[#F5F2EB]">{user.name}</h3>
              {hasDropBlueBadge({ role: user.role, blueBadgeVerified: blueBadgeActive }) && (
                <DropVerifiedBlueBadge
                  className="w-4 h-4"
                  label={
                    user.role === 'ADMIN'
                      ? 'Compte Administrateur Certifié Drop'
                      : 'Compte Certifié Drop'
                  }
                />
              )}
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-bold border ${
                  accountStatus === 'ACTIVE'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : accountStatus === 'RESTRICTED'
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                }`}
              >
                {accountStatus === 'ACTIVE'
                  ? 'Actif'
                  : accountStatus === 'RESTRICTED'
                    ? 'Restreint'
                    : 'Suspendu'}
              </span>
            </div>
            <p className="text-xs text-[#A3A9BA]">
              ID: {user.id} • {user.email}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {user.role !== 'ADMIN' && (
            <button
              type="button"
              disabled={togglingBadge}
              onClick={() => void handleToggleBlueBadge()}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50 ${
                blueBadgeActive
                  ? 'bg-sky-500/20 hover:bg-sky-500/30 border-sky-400/40 text-sky-200'
                  : 'bg-white/5 hover:bg-white/10 border-white/15 text-[#D3D8E6]'
              }`}
            >
              {togglingBadge ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <DropVerifiedBlueBadge className="w-3.5 h-3.5" />
              )}
              <span>{blueBadgeActive ? 'Retirer Badge Bleu' : 'Activer Badge Bleu'}</span>
            </button>
          )}
          {accountStatus !== 'ACTIVE' && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleServerStatusAction('ACTIVE')}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
              <span>Réactiver</span>
            </button>
          )}

          {accountStatus === 'ACTIVE' && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleServerStatusAction('RESTRICTED')}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
            >
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Restreindre</span>
            </button>
          )}

          {accountStatus !== 'SUSPENDED' && !confirmingSuspend && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => setConfirmingSuspend(true)}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
            >
              <Ban className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Suspendre</span>
            </button>
          )}
        </div>
      </div>

      {confirmingSuspend && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <span className="text-rose-200 font-semibold">
            Confirmer la suspension immédiate et la révocation de tous les jetons JWT de {user.name} ?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmingSuspend(false)}
              className="min-h-[36px] px-3 py-1 rounded-lg bg-white/10 text-[#F5F2EB] font-bold"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleServerStatusAction('SUSPENDED')}
              className="min-h-[36px] px-3 py-1 rounded-lg bg-[#DE1B34] text-[#F5F2EB] font-bold"
            >
              Confirmer la suspension
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="p-2.5 rounded-xl bg-[#080A0F] border border-white/[0.05] flex items-center gap-2.5">
          <MapPin className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="text-xs text-[#A3A9BA] uppercase block">Rôle Compte</span>
            <span className="font-bold text-[#F5F2EB] truncate block">{user.role}</span>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-[#080A0F] border border-white/[0.05] flex items-center gap-2.5">
          <Calendar className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="text-xs text-[#A3A9BA] uppercase block">Inscription</span>
            <span className="font-bold text-[#F5F2EB] truncate block">
              {user.joinedAt || 'Non renseignée'}
            </span>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-[#080A0F] border border-white/[0.05] flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="text-xs text-[#A3A9BA] uppercase block">Écoutes Validées</span>
            <span className="font-bold text-emerald-400 tabular-nums block">
              {(user.totalValidatedPlays || 0).toLocaleString('fr-FR')} ECG
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
