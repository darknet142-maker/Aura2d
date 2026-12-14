import React, { useState } from 'react';
import { Ban, Calendar, CheckCircle, Loader2, MapPin, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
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
  onUserDeleted?: (userId: string) => void;
  onToast?: (msg: string) => void;
}

export const UserIdentityAndActionsCard: React.FC<UserIdentityAndActionsCardProps> = ({
  user,
  isOnlineNow = false,
  onStatusChange,
  onUserDeleted,
  onToast,
}) => {
  const [accountStatus, setAccountStatus] = useState<'ACTIVE' | 'RESTRICTED' | 'SUSPENDED'>('ACTIVE');
  const [confirmingSuspend, setConfirmingSuspend] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingUser, setDeletingUser] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [blueBadgeActive, setBlueBadgeActive] = useState(Boolean(user.blueBadgeVerified));
  const [togglingBadge, setTogglingBadge] = useState(false);
  const accessToken = useAuthStore((s) => s.accessToken);
  const currentAuthUser = useAuthStore((s) => s.user);
  const isCurrentUserSuperAdmin = Boolean(currentAuthUser?.isSuperAdminGod);
  const canSuperAdminDelete =
    isCurrentUserSuperAdmin &&
    user.id !== currentAuthUser?.id &&
    user.email?.toLowerCase() !== currentAuthUser?.email?.toLowerCase();

  const handleSuperAdminDeleteUser = async () => {
    if (!canSuperAdminDelete || !accessToken || deletingUser) return;
    if (deleteConfirmText.trim().toUpperCase() !== 'SUPPRIMER') return;
    setDeletingUser(true);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        onToast?.(data.message || `Suppression refusée (HTTP ${res.status}).`);
        return;
      }
      setConfirmingDelete(false);
      setDeleteConfirmText('');
      onToast?.(`Utilisateur ${user.name} supprimé définitivement par le Super Administrateur.`);
      onUserDeleted?.(user.id);
    } catch {
      onToast?.('Serveur d’administration inaccessible. Suppression non exécutée.');
    } finally {
      setDeletingUser(false);
    }
  };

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
    <div className="p-4 rounded-2xl bg-white border border-[#E6DFFF] space-y-3 font-mono">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6DFFF] pb-3">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] flex items-center justify-center text-sm font-bold text-[#120A2E] shrink-0">
            {user.avatar || user.name.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <PresenceIndicatorLed isOnline={isOnlineNow} showLabel />
              <h3 className="text-sm font-black text-[#4C22B8]">{user.name}</h3>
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
                    ? 'bg-[#E9FBF7] text-[#0F766E] border-[#0D9488]/30'
                    : accountStatus === 'RESTRICTED'
                      ? 'bg-[#FEF6E4] text-[#B45309] border-[#F59E0B]/40'
                      : 'bg-[#FFF0F4] text-[#BE1847] border-[#FF4775]/40'
                }`}
              >
                {accountStatus === 'ACTIVE'
                  ? 'Actif'
                  : accountStatus === 'RESTRICTED'
                    ? 'Restreint'
                    : 'Suspendu'}
              </span>
            </div>
            <p className="text-xs text-[#3F445C]">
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
                  ? 'bg-[#ECFAFE] hover:bg-[#D5F3FC] border-[#35CCF0]/55 text-[#0369A1]'
                  : 'bg-[#F7F4FF] hover:bg-[#EAE2FF] border-[#DBD2FA] text-[#4C22B8]'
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
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#E9FBF7] hover:bg-[#D2F7EE] border border-[#0D9488]/30 text-[#0F766E] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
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
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FEF6E4] hover:bg-[#FDEBC2] border border-[#F59E0B]/45 text-[#B45309] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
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
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FFF0F4] hover:bg-[#FFE0E9] border border-[#FF4775]/40 text-[#BE1847] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
            >
              <Ban className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Suspendre</span>
            </button>
          )}

          {canSuperAdminDelete && !confirmingDelete && (
            <button
              type="button"
              data-testid="superadmin-delete-user-btn"
              disabled={deletingUser}
              onClick={() => {
                setConfirmingSuspend(false);
                setConfirmingDelete(true);
              }}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#E6DCFF] hover:bg-[#D8D2FA] border border-[#681BFF]/60 text-[#BE1847] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Supprimer (Super Admin)</span>
            </button>
          )}
        </div>
      </div>

      {canSuperAdminDelete && confirmingDelete && (
        <div
          role="alertdialog"
          aria-label="Confirmer la suppression définitive de l'utilisateur"
          data-testid="superadmin-delete-user-confirm-box"
          className="p-3.5 rounded-xl bg-[#FFF0F4] border border-[#681BFF]/65 space-y-2.5 text-xs"
        >
          <div className="space-y-1">
            <p className="text-[#BE1847] font-extrabold">
              Suppression définitive (Super Administrateur uniquement)
            </p>
            <p className="text-[#BE1847] leading-relaxed">
              Le compte <strong className="text-[#120A2E]">{user.name}</strong> ({user.email}) sera définitivement supprimé et toutes ses sessions seront révoquées. Son historique d&apos;audit reste archivé pour la conformité Admin.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              data-testid="superadmin-delete-confirm-input"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="Tapez SUPPRIMER pour confirmer"
              aria-label="Tapez SUPPRIMER pour confirmer la suppression définitive"
              className="flex-1 min-w-[210px] min-h-[38px] px-3 rounded-lg bg-[#F7F4FF] border border-[#DBD2FA] text-[#120A2E] text-xs placeholder-[#7A829E] focus:outline-none focus:border-[#681BFF]"
            />
            <button
              type="button"
              onClick={() => {
                setConfirmingDelete(false);
                setDeleteConfirmText('');
              }}
              className="min-h-[38px] px-3 rounded-lg bg-[#F2EEFF] hover:bg-[#EAE2FF] text-[#120A2E] font-bold cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              data-testid="superadmin-delete-confirm-submit"
              disabled={deletingUser || deleteConfirmText.trim().toUpperCase() !== 'SUPPRIMER'}
              onClick={() => void handleSuperAdminDeleteUser()}
              className="min-h-[38px] px-3.5 rounded-lg bg-[#681BFF] hover:bg-[#5510E0] disabled:opacity-40 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {deletingUser ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              <span>Confirmer la suppression</span>
            </button>
          </div>
        </div>
      )}

      {confirmingSuspend && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-[#FFF0F4] border border-[#FF4775]/40 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <span className="text-[#BE1847] font-semibold">
            Confirmer la suspension immédiate et la révocation de tous les jetons JWT de {user.name} ?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmingSuspend(false)}
              className="min-h-[36px] px-3 py-1 rounded-lg bg-[#F2EEFF] text-[#120A2E] font-bold"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleServerStatusAction('SUSPENDED')}
              className="min-h-[36px] px-3 py-1 rounded-lg bg-[#681BFF] text-white font-bold"
            >
              Confirmer la suspension
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="p-2.5 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] flex items-center gap-2.5">
          <MapPin className="w-4 h-4 text-[#0284C7] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="text-xs text-[#5E6582] uppercase block">Rôle Compte</span>
            <span className="font-bold text-[#120A2E] truncate block">{user.role}</span>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] flex items-center gap-2.5">
          <Calendar className="w-4 h-4 text-[#0D9488] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="text-xs text-[#5E6582] uppercase block">Inscription</span>
            <span className="font-bold text-[#120A2E] truncate block">
              {user.joinedAt || 'Non renseignée'}
            </span>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-[#F7F4FF] border border-[#E6DFFF] flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 text-[#D97706] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="text-xs text-[#5E6582] uppercase block">Écoutes Validées</span>
            <span className="font-bold text-[#0D9488] tabular-nums block">
              {(user.totalValidatedPlays || 0).toLocaleString('fr-FR')} ECG
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
