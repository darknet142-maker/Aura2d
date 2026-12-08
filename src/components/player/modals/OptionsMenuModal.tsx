import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Flame, Headphones, Lock, LogIn, Shield, UserRound, Volume2, X, Zap } from 'lucide-react';
import { DropOfficialLogo } from '../../CoverArtwork';
import { StudioLevelSlider } from '../../../shared/ui/StudioLevelSlider';
import { AccessibleModal } from '../../../shared/ui/AccessibleModal';
import { AudioQualitySettingsPanel } from '../../../features/listener/components/AudioQualitySettingsPanel';
import { useAudioQualityPreferences } from '../../../shared/constants/audioQuality.config';

export interface OptionsMenuModalProps {
  isOpen: boolean;
  isPro: boolean;
  isAdmin?: boolean;
  isAuthenticated?: boolean;
  dropStartEnabled?: boolean;
  masterVolume: number;
  currentTrackId: string;
  currentArtist: string;
  currentLyricist: string;
  onClose: () => void;
  onToggleUserPlan: () => void;
  onToggleDropStart?: (nextEnabled: boolean) => void;
  onChangeMasterVolume: (val: number) => void;
  onOpenTrackSheet: (trackId: string) => void;
  onOpenArtistProfile: (artist: string) => void;
  onOpenLyricistProfile: (lyricist: string) => void;
  onOpenAdminStudio: () => void;
  onOpenProfile?: () => void;
  onOpenAuth?: () => void;
  onNotifyProRequired: (feature: string, reason?: string) => void;
  onToast: (msg: string, color?: string) => void;
  onOpenMissions?: () => void;
  availableMissionsCount?: number;
  onOpenSubscriptionCheckout?: () => void;
}

export const OptionsMenuModal: React.FC<OptionsMenuModalProps> = ({
  isOpen,
  isPro,
  isAdmin = false,
  isAuthenticated = false,
  dropStartEnabled = true,
  masterVolume,
  currentTrackId,
  currentArtist,
  currentLyricist,
  onClose,
  onToggleDropStart,
  onChangeMasterVolume,
  onOpenTrackSheet,
  onOpenArtistProfile,
  onOpenLyricistProfile,
  onOpenAdminStudio,
  onOpenProfile,
  onOpenAuth,
  onNotifyProRequired,
  onToast,
  onOpenMissions,
  availableMissionsCount = 0,
  onOpenSubscriptionCheckout,
}) => {
  const effectiveDropStart = !(isPro || isAdmin) || dropStartEnabled;
  const [showAudioQualityPanel, setShowAudioQualityPanel] = useState(false);
  const { streamingSpec, downloadSpec } = useAudioQualityPreferences(isPro || isAdmin);

  const handleToggleDropSwitch = () => {
    if (effectiveDropStart) {
      if (!isPro) {
        onClose();
        onNotifyProRequired(
          'Désactiver le démarrage sur le Drop',
          'Par défaut, chaque titre se lance automatiquement sur son Drop. Passez à DROP PRO pour désactiver cette règle et démarrer à 0:00.'
        );
        return;
      }
      onToggleDropStart?.(false);
      onToast('Démarrage sur le Drop désactivé : lecture dès 0:00 (PRO)', 'bg-emerald-400');
      return;
    }

    onToggleDropStart?.(true);
    onToast('Démarrage automatique sur le Drop activé', 'bg-amber-400');
  };

  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={onClose}
      title="Options et Compte DROP"
      overlayClassName="fixed inset-0 z-[140] bg-[#080A0F]/80 backdrop-blur-md flex flex-col justify-end sm:items-center sm:justify-center p-0 sm:p-4"
      contentClassName="w-full sm:max-w-md bg-[#0D1017] border border-white/[0.12] rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3.5 shadow-2xl max-h-[88dvh] overflow-y-auto focus:outline-none"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <DropOfficialLogo className="h-[18px] w-auto max-w-[90px]" />
          <h2 className="text-base font-bold text-[#F5F2EB]">Options &amp; Compte</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 text-[#F5F2EB] flex items-center justify-center transition active:scale-95 cursor-pointer"
          aria-label="Fermer le menu options"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Formule d'abonnement */}
      <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-xs font-bold text-[#F5F2EB] block">Formule d&apos;Abonnement DROP</span>
          <span className="text-xs text-[#A3A9BA]">
            {isPro
              ? 'Pass PRO Actif (Drop libre, Qualité Studio & Coffre DRP2)'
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

      {/* Règle Fondamentale : Démarrage sur le Drop (Activé par défaut, désactivation PRO) */}
      <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
            <span className="text-xs font-bold text-[#F5F2EB] truncate">
              Démarrage sur le Drop
            </span>
            {!isPro && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-400/15 border border-amber-400/35 text-[9.5px] font-bold text-amber-300 shrink-0">
                <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                <span>OFF = PRO</span>
              </span>
            )}
          </div>
          <p className="text-[11px] text-[#A3A9BA] mt-0.5 leading-snug">
            {effectiveDropStart
              ? 'Activé : chaque titre démarre automatiquement sur son Drop.'
              : 'Désactivé (PRO) : chaque titre démarre à 0:00.'}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={effectiveDropStart}
          aria-label="Basculer le démarrage automatique sur le Drop"
          onClick={handleToggleDropSwitch}
          className={`relative w-12 h-7 rounded-full border transition shrink-0 cursor-pointer flex items-center px-0.5 ${
            effectiveDropStart
              ? 'bg-amber-400/90 border-amber-300 justify-end'
              : 'bg-white/10 border-white/20 justify-start'
          }`}
        >
          <span className="w-5.5 h-5.5 rounded-full bg-[#080A0F] shadow-md block" />
        </button>
      </div>

      {/* Qualité Audio (Streaming vs Téléchargements séparés — Contrôle utilisateur total) */}
      <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] overflow-hidden">
        <button
          type="button"
          aria-expanded={showAudioQualityPanel}
          onClick={() => setShowAudioQualityPanel((v) => !v)}
          className="w-full min-h-[54px] p-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.03] transition cursor-pointer"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Headphones className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
              <span className="text-xs font-bold text-[#F5F2EB]">Qualité audio (Streaming &amp; Hors-ligne)</span>
            </div>
            <p className="text-[11px] text-[#A3A9BA] mt-0.5 truncate">
              Stream : <strong className="text-white">{streamingSpec.codecLabel}</strong> • Téléch. :{' '}
              <strong className="text-sky-300">{downloadSpec.codecLabel}</strong>
            </p>
          </div>
          {showAudioQualityPanel ? (
            <ChevronUp className="w-4 h-4 text-[#A3A9BA] shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#A3A9BA] shrink-0" aria-hidden="true" />
          )}
        </button>
        {showAudioQualityPanel && (
          <div className="p-3 pt-0">
            <AudioQualitySettingsPanel
              compact
              isPremiumOverride={isPro || isAdmin}
              onRequirePremium={(tierTitle) => {
                onClose();
                onNotifyProRequired(
                  tierTitle,
                  'Les hautes qualités audio (OPUS 192 kbps et FLAC Lossless) sont réservées aux comptes DROP Premium.'
                );
              }}
              onQualityChanged={(scope, tier) => {
                onToast(
                  scope === 'STREAMING'
                    ? `Qualité streaming réglée sur ${tier.replace('_', ' ')}`
                    : `Qualité téléchargements réglée sur ${tier.replace('_', ' ')}`,
                  'bg-sky-400'
                );
              }}
            />
          </div>
        )}
      </div>

      {/* Volume Master */}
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

      {/* Accès directs aux Fiches Studio */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenTrackSheet(currentTrackId);
          }}
          className="min-h-[44px] p-2.5 rounded-2xl border bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.12] text-[#F5F2EB] text-xs font-semibold text-center transition cursor-pointer"
        >
          Fiche Titre
        </button>
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenArtistProfile(currentArtist);
          }}
          className="min-h-[44px] p-2.5 rounded-2xl border bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.12] text-[#F5F2EB] text-xs font-semibold text-center transition cursor-pointer"
        >
          Profil Artiste
        </button>
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenLyricistProfile(currentLyricist);
          }}
          className="min-h-[44px] p-2.5 rounded-2xl border bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.12] text-[#F5F2EB] text-xs font-semibold text-center transition cursor-pointer"
        >
          Parolier
        </button>
      </div>

      {/* Missions Sponsorisées */}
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

      {/* Gestion du Compte / Profil ou Connexion Google */}
      {isAuthenticated && onOpenProfile ? (
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenProfile();
          }}
          className="w-full min-h-[48px] flex items-center justify-between p-3.5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-[#F5F2EB] font-semibold text-sm transition cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <UserRound className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <span>Mon Profil &amp; Gestion du Compte</span>
          </span>
          <span className="text-xs text-[#A3A9BA]">Ouvrir →</span>
        </button>
      ) : onOpenAuth ? (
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
            <span>Connexion Google DROP</span>
          </span>
          <span className="text-xs text-[#A3A9BA]">Ouvrir →</span>
        </button>
      ) : null}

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
