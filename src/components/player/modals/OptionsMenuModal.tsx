import React from 'react';
import { LogIn, Shield, Volume2, X, Zap } from 'lucide-react';
import { ProLockBadgeSvg } from '../PlayerIcons';
import { DropOfficialLogo } from '../../CoverArtwork';
import { StudioLevelSlider } from '../../../shared/ui/StudioLevelSlider';
import { AccessibleModal } from '../../../shared/ui/AccessibleModal';

export interface OptionsMenuModalProps {
  isOpen: boolean;
  isPro: boolean;
  isAdmin?: boolean;
  masterVolume: number;
  currentTrackId: string;
  currentArtist: string;
  currentLyricist: string;
  onClose: () => void;
  onToggleUserPlan: () => void;
  onChangeMasterVolume: (val: number) => void;
  onOpenTrackSheet: (trackId: string) => void;
  onOpenArtistProfile: (artist: string) => void;
  onOpenLyricistProfile: (lyricist: string) => void;
  onOpenAdminStudio: () => void;
  onOpenAuth?: () => void;
  onNotifyProRequired: (feature: string) => void;
  onToast: (msg: string, color?: string) => void;
  onOpenMissions?: () => void;
  availableMissionsCount?: number;
  onOpenSubscriptionCheckout?: () => void;
}

export const OptionsMenuModal: React.FC<OptionsMenuModalProps> = ({
  isOpen,
  isPro,
  isAdmin = false,
  masterVolume,
  currentTrackId,
  currentArtist,
  currentLyricist,
  onClose,
  onChangeMasterVolume,
  onOpenTrackSheet,
  onOpenArtistProfile,
  onOpenLyricistProfile,
  onOpenAdminStudio,
  onOpenAuth,
  onNotifyProRequired,
  onOpenMissions,
  availableMissionsCount = 0,
  onOpenSubscriptionCheckout,
}) => {
  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={onClose}
      title="Contrôles Audio et Compte DROP"
      overlayClassName="fixed inset-0 z-50 bg-[#080A0F]/80 backdrop-blur-md flex flex-col justify-end sm:items-center sm:justify-center p-0 sm:p-4"
      contentClassName="w-full sm:max-w-md bg-[#0D1017] border border-white/[0.12] rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 shadow-2xl max-h-[88dvh] overflow-y-auto focus:outline-none"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <DropOfficialLogo className="h-[18px] w-auto max-w-[90px]" />
          <h2 className="text-base font-bold text-[#F5F2EB]">Contrôles Audio &amp; Compte</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 text-[#F5F2EB] flex items-center justify-center transition active:scale-95"
          aria-label="Fermer le menu options"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-between gap-3">
        <div>
          <span className="text-xs font-bold text-[#F5F2EB] block">Formule d&apos;Abonnement DROP</span>
          <span className="text-xs text-[#A3A9BA]">
            {isPro
              ? 'Pass Actif (Qualité Studio & Cache Hors-Ligne)'
              : 'Mobile Money Gabon (+241) ou 100 % Jetons'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenSubscriptionCheckout?.();
          }}
          className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold transition shrink-0 bg-[#DE1B34] hover:bg-[#c0172c] text-[#F5F2EB] shadow-sm cursor-pointer"
        >
          {isPro ? 'Gérer le Pass' : "S'abonner"}
        </button>
      </div>

      <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex flex-col items-center">
        <StudioLevelSlider
          value={masterVolume}
          min={0}
          max={100}
          step={1}
          onChange={onChangeMasterVolume}
          label="Volume Master Temps Réel"
          variant="master"
          icon={<Volume2 className="w-4 h-4 text-amber-400" aria-hidden="true" />}
          aria-label="Volume Master"
        />
      </div>

      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => {
            if (!isPro) {
              onNotifyProRequired('Fiche détaillée du titre');
              return;
            }
            onClose();
            onOpenTrackSheet(currentTrackId);
          }}
          className={`relative min-h-[48px] p-3 rounded-2xl border text-xs font-semibold text-center transition ${
            isPro
              ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.12] text-[#F5F2EB]'
              : 'bg-white/[0.03] border-white/[0.08] text-[#A3A9BA]'
          }`}
        >
          <span>Fiche Titre</span>
          {!isPro && <ProLockBadgeSvg />}
        </button>
        <button
          type="button"
          onClick={() => {
            if (!isPro) {
              onNotifyProRequired('Profil Artiste');
              return;
            }
            onClose();
            onOpenArtistProfile(currentArtist);
          }}
          className={`relative min-h-[48px] p-3 rounded-2xl border text-xs font-semibold text-center transition ${
            isPro
              ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.12] text-[#F5F2EB]'
              : 'bg-white/[0.03] border-white/[0.08] text-[#A3A9BA]'
          }`}
        >
          <span>Profil Artiste</span>
          {!isPro && <ProLockBadgeSvg />}
        </button>
        <button
          type="button"
          onClick={() => {
            if (!isPro) {
              onNotifyProRequired('Profil Parolier');
              return;
            }
            onClose();
            onOpenLyricistProfile(currentLyricist);
          }}
          className={`relative min-h-[48px] p-3 rounded-2xl border text-xs font-semibold text-center transition ${
            isPro
              ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.12] text-[#F5F2EB]'
              : 'bg-white/[0.03] border-white/[0.08] text-[#A3A9BA]'
          }`}
        >
          <span>Parolier</span>
          {!isPro && <ProLockBadgeSvg />}
        </button>
      </div>

      {onOpenMissions && (
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenMissions();
          }}
          className="w-full min-h-[48px] flex items-center justify-between p-3.5 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 font-semibold text-sm transition cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 fill-amber-400 text-amber-400" aria-hidden="true" />
            <span>Missions Sponsorisées</span>
          </div>
          {availableMissionsCount > 0 && (
            <span className="px-2.5 py-0.5 rounded-full bg-[#DE1B34] text-[#F5F2EB] text-xs font-mono font-bold">
              {availableMissionsCount}
            </span>
          )}
        </button>
      )}

      {onOpenAuth && (
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenAuth();
          }}
          className="w-full min-h-[48px] flex items-center justify-between p-3.5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-[#F5F2EB] font-semibold text-sm transition cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <LogIn className="w-4 h-4 text-[#A3A9BA]" aria-hidden="true" />
            <span>Compte &amp; Connexion DROP</span>
          </span>
          <span className="text-xs text-[#A3A9BA]">Ouvrir →</span>
        </button>
      )}

      {/* Accès Studio Admin strictement réservé aux sessions vérifiées role === ADMIN */}
      {isAdmin && (
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenAdminStudio();
          }}
          className="w-full min-h-[48px] flex items-center justify-between p-3.5 rounded-2xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-200 font-semibold text-sm transition cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Shield className="w-4 h-4" aria-hidden="true" />
            <span>Studio Admin (Catalogue &amp; Royalties)</span>
          </span>
          <span className="text-xs">Ouvrir →</span>
        </button>
      )}
    </AccessibleModal>
  );
};
