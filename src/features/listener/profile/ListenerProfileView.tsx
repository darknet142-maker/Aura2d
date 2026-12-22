import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  AlertTriangle,
  AtSign,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Copy,
  Crown,
  Eye,
  EyeOff,
  FileText,
  Heart,
  KeyRound,
  ListMusic,
  ListPlus,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MessageCircle,
  PauseCircle,
  Play,
  Plus,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  User,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import { CoverArtwork } from '../../../components/CoverArtwork';
import { formatCompactPlays } from '../../../components/player/playerEngineHelpers';
import type {
  AnalyticsAppUser,
  AnalyticsTrackItem,
  StudioEntityRole,
  UserPlaylist,
} from '../../../components/ReusableAnalyticsSheets';
import {
  AVATAR_PRESETS,
  DEFAULT_AVATAR_PRESET_ID,
  isValidAvatarPresetId,
} from '../../../shared/constants/avatarPresets';
import { UNIFIED_PLANS } from '../../../shared/constants/plans.config';
import { AccessibleModal } from '../../../shared/ui/AccessibleModal';
import { DropAvatar } from '../../../shared/ui/DropAvatar';
import { DropEntitySignature } from '../../../shared/ui/DropEntitySignature';
import { DropPointsAndBenefitsCard } from './DropPointsAndBenefitsCard';
import { AudioQualitySettingsPanel } from '../components/AudioQualitySettingsPanel';
import {
  DROP_AUDIO_QUALITY_TIERS,
  enforceAudioQualityForPlan,
  isAudioQualityAllowedForPlan,
  loadAudioQualityPrefs,
  normalizeAudioQualityTier,
  saveAudioQualityPrefs,
} from '../../../shared/constants/audioQuality.config';
import {
  DropVerifiedBlueBadge,
  hasDropBlueBadge,
} from '../../../shared/ui/PremiumIcons';
import { getOrCreateDeviceFingerprint } from '../../../shared/services/deviceTelemetry.service';
import { loadResumeState, patchResumeState } from '../../../shared/services/resumeState.service';
import { LegalDocumentModal } from '../../legal/LegalDocumentModal';
import {
  DROP_WHATSAPP_SUPPORT_DISPLAY,
  DROP_WHATSAPP_SUPPORT_URL,
  LEGAL_DOCUMENTS_LIST,
  type LegalDocumentId,
} from '../../legal/legalDocuments.data';
import {
  useAuthStore,
  type AcousticEnergyChoice,
  type AudioQualityChoice,
} from '../../auth/stores/useAuthStore';

export interface ListenerProfileViewProps {
  user: AnalyticsAppUser;
  allTracksFlat: {
    track: AnalyticsTrackItem;
    albumIndex: number;
    trackIndex: number;
  }[];
  currentTrackId: string;
  userPlaylists: UserPlaylist[];
  onCreatePlaylist: (name: string, colorTheme?: string, initialTrackId?: string) => string | void;
  onDeletePlaylist: (playlistId: string) => void;
  onToggleTrackInPlaylist: (playlistId: string, trackId: string) => void;
  likedTrackIds: Record<string, boolean>;
  onToggleLike: (trackId: string) => void;
  subscribedArtists: Record<string, boolean>;
  onToggleSubscribeArtist?: (artistName: string) => void;
  onOpenEntityProfile: (name: string, role: StudioEntityRole) => void;
  onSelectTrackDetail: (trackId: string) => void;
  onPlayOrToggleTrack: (albumIdx: number, trackIdx: number) => void;
  onToast?: (msg: string, dotColor?: string) => void;
  onOpenSubscriptionCheckout?: () => void;
  requestedTab?: 'BIBLIOTHEQUE' | 'PROFIL_AVATAR' | 'COMPTE';
  requestedLibraryFilter?: 'FAVORIS' | 'PLAYLISTS' | 'ARTISTES';
  navigationNonce?: number;
}

type ProfileMainTab = 'BIBLIOTHEQUE' | 'PROFIL_AVATAR' | 'COMPTE';
type LibraryFilter = 'FAVORIS' | 'PLAYLISTS' | 'ARTISTES';

function formatUnlockDateFr(iso?: string | null): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(new Date(iso));
  } catch {
    return '';
  }
}

const PLAYLIST_COLOR_SWATCHES = [
  { id: '#DE1B34', label: 'Rubis DROP' },
  { id: '#F59E0B', label: 'Or Studio' },
  { id: '#10B981', label: 'Émeraude' },
  { id: '#0EA5E9', label: 'Azur' },
  { id: '#6366F1', label: 'Indigo' },
  { id: '#EC4899', label: 'Fuchsia' },
] as const;

export const ListenerProfileView: React.FC<ListenerProfileViewProps> = ({
  user,
  allTracksFlat,
  currentTrackId,
  userPlaylists,
  onCreatePlaylist,
  onDeletePlaylist,
  onToggleTrackInPlaylist,
  likedTrackIds,
  onToggleLike,
  subscribedArtists,
  onToggleSubscribeArtist,
  onOpenEntityProfile,
  onSelectTrackDetail,
  onPlayOrToggleTrack,
  onToast,
  onOpenSubscriptionCheckout,
  requestedTab,
  requestedLibraryFilter,
  navigationNonce,
}) => {
  const navigate = useNavigate();
  const {
    status: authStatus,
    user: authUser,
    accessToken,
    effectivePlanId,
    tokenBalance,
    isSubmitting,
    checkUsernameAvailability,
    updateProfile,
    requestBlueBadge,
    deactivateAccount,
    deleteAccount,
    logout,
  } = useAuthStore(
    useShallow((s) => ({
      user: s.user,
      status: s.status,
      accessToken: s.accessToken,
      effectivePlanId: s.effectivePlanId,
      tokenBalance: s.tokenBalance,
      isSubmitting: s.isSubmitting,
      checkUsernameAvailability: s.checkUsernameAvailability,
      updateProfile: s.updateProfile,
      requestBlueBadge: s.requestBlueBadge,
      deactivateAccount: s.deactivateAccount,
      deleteAccount: s.deleteAccount,
      logout: s.logout,
    }))
  );

  const isAuthenticated = authStatus === 'authenticated' && Boolean(authUser);

  const [mainTab, setMainTab] = useState<ProfileMainTab>(
    () => requestedTab ?? loadResumeState()?.profileTab ?? 'BIBLIOTHEQUE'
  );
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>(
    () => requestedLibraryFilter ?? loadResumeState()?.profileLibraryFilter ?? 'FAVORIS'
  );

  useEffect(() => {
    patchResumeState({
      profileTab: mainTab,
      profileLibraryFilter: libraryFilter,
    });
  }, [mainTab, libraryFilter]);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistColor, setNewPlaylistColor] = useState<string>('#DE1B34');
  const [expandedPlaylistId, setExpandedPlaylistId] = useState<string | null>(null);
  const [songPickerPlaylistId, setSongPickerPlaylistId] = useState<string | null>(null);
  const [playlistSongQuery, setPlaylistSongQuery] = useState('');
  const [favoriteQuickAddTrackId, setFavoriteQuickAddTrackId] = useState<string | null>(null);

  // Protection anti-manipulation accidentelle pour Pause & Suppression
  const [showSensitiveAccountZone, setShowSensitiveAccountZone] = useState(false);
  const [acknowledgeSensitiveAction, setAcknowledgeSensitiveAction] = useState(false);
  const [legalModalDocId, setLegalModalDocId] = useState<LegalDocumentId | null>(null);
  const sensitiveZoneId = useId();
  const sensitiveAckCheckboxId = useId();

  // Fragment gardien furtif (visible UNIQUEMENT si ce compte est l'un des 4 sous-comptes gardiens)
  const [guardianShard, setGuardianShard] = useState<{
    orderPosition: number;
    totalShards: number;
    shardValue: string;
    keyVersion: number;
    deliveredAtIso: string;
  } | null>(null);
  const [showGuardianShard, setShowGuardianShard] = useState(false);

  useEffect(() => {
    if (requestedTab) setMainTab(requestedTab);
    if (requestedLibraryFilter) setLibraryFilter(requestedLibraryFilter);
  }, [requestedTab, requestedLibraryFilter, navigationNonce]);

  useEffect(() => {
    if (mainTab !== 'COMPTE') {
      setShowSensitiveAccountZone(false);
      setAcknowledgeSensitiveAction(false);
    }
  }, [mainTab]);

  useEffect(() => {
    if (!isAuthenticated || !accessToken) {
      setGuardianShard(null);
      return;
    }
    let cancelled = false;
    fetch('/api/super-admin/my-shard', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.isGuardian && typeof data.shardValue === 'string') {
          setGuardianShard({
            orderPosition: Number(data.orderPosition),
            totalShards: Number(data.totalShards || 4),
            shardValue: data.shardValue,
            keyVersion: Number(data.keyVersion || 1),
            deliveredAtIso: String(data.deliveredAtIso || ''),
          });
        } else {
          setGuardianShard(null);
        }
      })
      .catch(() => {
        if (!cancelled) setGuardianShard(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, accessToken]);

  // Champs édition Profil & Avatar
  const [draftDisplayName, setDraftDisplayName] = useState(
    authUser?.displayName || user?.name || ''
  );
  const [draftUsername, setDraftUsername] = useState(authUser?.username || '');
  const [draftAvatarId, setDraftAvatarId] = useState<string>(
    isValidAvatarPresetId(authUser?.avatarUrl)
      ? authUser.avatarUrl
      : DEFAULT_AVATAR_PRESET_ID
  );
  const [draftEnergy, setDraftEnergy] = useState<AcousticEnergyChoice>(
    authUser?.preferences?.acousticEnergy ?? 'BALANCED'
  );
  const [draftQuality, setDraftQuality] = useState<AudioQualityChoice>(
    authUser?.preferences?.preferredAudioQuality ?? 'STANDARD_128K'
  );
  const [usernameStatus, setUsernameStatus] = useState<
    | { state: 'idle' }
    | { state: 'checking' }
    | { state: 'available'; normalized: string }
    | { state: 'unavailable'; reason: string }
  >({ state: 'idle' });
  const [saveFeedback, setSaveFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  // Modales cycle de vie compte
  const [showDeactivateModal, setShowDeactivateModal] = useState(false);
  const [deactivateReason, setDeactivateReason] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);

  const displayNameInputId = useId();
  const usernameInputId = useId();
  const playlistInputId = useId();
  const deleteInputId = useId();
  const checkSeqRef = useRef(0);

  // Synchroniser le formulaire quand authUser se met à jour
  useEffect(() => {
    if (authUser) {
      setDraftDisplayName(authUser.displayName || '');
      setDraftUsername(authUser.username || '');
      setDraftAvatarId(
        isValidAvatarPresetId(authUser.avatarUrl)
          ? authUser.avatarUrl
          : DEFAULT_AVATAR_PRESET_ID
      );
      setDraftEnergy(authUser.preferences?.acousticEnergy ?? 'BALANCED');
      setDraftQuality(authUser.preferences?.preferredAudioQuality ?? 'STANDARD_128K');
    }
  }, [authUser]);

  const canChangeUsername = authUser?.canChangeUsername !== false;
  const unlockDateLabel = formatUnlockDateFr(authUser?.nextUsernameChangeAtIso);

  // Vérification temps réel @pseudo uniquement si modifiable et différent de l'actuel
  useEffect(() => {
    if (!isAuthenticated || !canChangeUsername) {
      setUsernameStatus({ state: 'idle' });
      return;
    }
    const normalized = draftUsername.trim().toLowerCase().replace(/^@+/, '');
    if (!normalized || normalized === (authUser?.username || '').toLowerCase()) {
      setUsernameStatus({ state: 'idle' });
      return;
    }
    if (!/^[a-z0-9_.]{3,24}$/.test(normalized)) {
      setUsernameStatus({
        state: 'unavailable',
        reason: '3 à 24 caractères : minuscules, chiffres, points ou _.',
      });
      return;
    }

    const seq = ++checkSeqRef.current;
    setUsernameStatus({ state: 'checking' });

    const timer = window.setTimeout(async () => {
      const res = await checkUsernameAvailability(normalized);
      if (checkSeqRef.current !== seq) return;
      if (res.valid && res.available) {
        setUsernameStatus({ state: 'available', normalized: res.normalized });
      } else {
        setUsernameStatus({
          state: 'unavailable',
          reason: res.reason || 'Ce nom d’utilisateur est déjà utilisé.',
        });
      }
    }, 280);

    return () => window.clearTimeout(timer);
  }, [draftUsername, isAuthenticated, canChangeUsername, authUser?.username, checkUsernameAvailability]);

  const likedTracksList = useMemo(
    () =>
      (allTracksFlat || []).filter(
        (item) =>
          likedTrackIds[item.track.id] ||
          Boolean(user?.trackStats?.[item.track.id]?.liked)
      ),
    [allTracksFlat, likedTrackIds, user?.trackStats]
  );

  const followedArtists = useMemo(
    () =>
      Array.from(
        new Set(
          Object.entries(subscribedArtists)
            .filter(([, isSub]) => isSub)
            .map(([key]) => {
              const matched = allTracksFlat.find(
                (m) => m.track.artist.toLowerCase() === key.toLowerCase()
              );
              return matched ? matched.track.artist : key;
            })
        )
      ),
    [subscribedArtists, allTracksFlat]
  );

  const isAdminAccount = authUser?.role === 'ADMIN' || user?.role === 'ADMIN';
  const isPremiumOrAdmin = isAdminAccount || effectivePlanId !== 'FREE';
  const planSpec = isAdminAccount
    ? UNIFIED_PLANS.PREMIUM_MENSUEL
    : UNIFIED_PLANS[effectivePlanId] ?? UNIFIED_PLANS.FREE;
  const shownName = authUser?.displayName || user?.name || 'Auditeur DROP';
  const shownHandle = authUser?.username ? `@${authUser.username}` : null;
  const isCertifiedBlue = hasDropBlueBadge({
    role: authUser?.role || user?.role,
    blueBadgeVerified: authUser?.blueBadgeVerified || user?.blueBadgeVerified,
  });
  const isArtistOrAdminDefaultBlue =
    isAdminAccount || authUser?.role === 'ARTIST' || user?.role === 'ARTIST';

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveFeedback(null);

    if (draftDisplayName.trim().length < 2) {
      setSaveFeedback({
        kind: 'error',
        text: 'Votre nom affiché doit contenir au moins 2 caractères.',
      });
      return;
    }

    const normalizedDraftUsername = draftUsername.trim().toLowerCase().replace(/^@+/, '');
    const usernameChanged =
      canChangeUsername &&
      normalizedDraftUsername.length > 0 &&
      normalizedDraftUsername !== (authUser?.username || '').toLowerCase();

    const res = await updateProfile({
      displayName: draftDisplayName.trim(),
      ...(usernameChanged ? { username: normalizedDraftUsername } : {}),
      avatarUrl: draftAvatarId,
      preferences: {
        acousticEnergy: draftEnergy,
        preferredAudioQuality: draftQuality,
      },
    });

    if (res.ok) {
      setSaveFeedback({ kind: 'success', text: 'Profil enregistré et synchronisé.' });
      onToast?.('Profil et avatar mis à jour', '#10b981');
    } else {
      setSaveFeedback({
        kind: 'error',
        text: res.error || 'Impossible de sauvegarder vos modifications.',
      });
    }
  };

  const tracksById = useMemo(() => {
    const map = new Map<
      string,
      { track: AnalyticsTrackItem; albumIndex: number; trackIndex: number }
    >();
    allTracksFlat.forEach((item) => {
      map.set(item.track.id, item);
    });
    return map;
  }, [allTracksFlat]);

  const artistStatsByLowerName = useMemo(() => {
    const map = new Map<string, { plays: number; tracks: number }>();
    for (const { track } of allTracksFlat) {
      const key = (track.artist || '').trim().toLowerCase();
      if (!key) continue;
      const prev = map.get(key) || { plays: 0, tracks: 0 };
      prev.plays += Math.max(0, Math.floor(track.realPlays || 0));
      prev.tracks += 1;
      map.set(key, prev);
    }
    return map;
  }, [allTracksFlat]);

  const filteredCatalogueForPicker = useMemo(() => {
    const q = playlistSongQuery.trim().toLowerCase();
    if (!q) return allTracksFlat.slice(0, 12);
    return allTracksFlat
      .filter(({ track }) => {
        const hay = `${track.title} ${track.artist} ${track.category || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 20);
  }, [allTracksFlat, playlistSongQuery]);

  const handleCreateQuickPlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newPlaylistName.trim();
    if (!clean) return;
    const createdId = onCreatePlaylist(clean, newPlaylistColor);
    setNewPlaylistName('');
    setPlaylistSongQuery('');
    if (typeof createdId === 'string' && createdId.length > 0) {
      setExpandedPlaylistId(createdId);
      setSongPickerPlaylistId(createdId);
    }
    onToast?.(`Playlist « ${clean} » créée`, '#f59e0b');
  };

  const deleteConfirmMatches =
    deleteConfirmInput.trim().toUpperCase() === 'SUPPRIMER' ||
    (Boolean(authUser?.username) &&
      deleteConfirmInput.trim().toLowerCase() === `@${authUser!.username!.toLowerCase()}`);

  return (
    <section
      aria-label="Espace Profil Auditeur"
      className="flex-1 w-full flex flex-col gap-4 overflow-y-auto pr-0.5"
    >
      {/* 1. BANDEAU IDENTITÉ COMPACT */}
      <header className="rounded-2xl bg-white border border-[#E6DFFF] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <DropAvatar
            avatarId={isAuthenticated ? draftAvatarId : null}
            displayName={shownName}
            size="lg"
          />
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-[#120A2E] truncate">
                {shownName}
              </h2>
              {isCertifiedBlue ? (
                <DropVerifiedBlueBadge
                  className="w-4 h-4 sm:w-[18px] sm:h-[18px]"
                  label={
                    authUser?.role === 'ADMIN' || user?.role === 'ADMIN'
                      ? 'Compte Administrateur Certifié Drop'
                      : 'Compte Certifié Drop'
                  }
                />
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F2EEFF] border border-[#DBD2FA] text-[11px] font-semibold text-[#5E6582]">
                  <Crown className="w-3 h-3 text-[#5E6582]" aria-hidden="true" />
                  {planSpec.shortLabel}
                </span>
              )}
            </div>
            <p className="text-xs text-[#3F445C] truncate">
              {shownHandle ? `${shownHandle} • ` : ''}
              {isAuthenticated
                ? authUser?.email
                : 'Mode découverte invité (données locales)'}
            </p>
          </div>
        </div>

        {/* 3 Compteurs sobres alignés */}
        <div className="flex items-center gap-4 text-center shrink-0">
          <div>
            <p className="text-sm font-bold text-[#3F445C] tabular-nums">
              {likedTracksList.length}
            </p>
            <p className="text-[11px] text-[#5E6582]">Favoris</p>
          </div>
          <div className="w-px h-7 bg-[#F2EEFF]" aria-hidden="true" />
          <div>
            <p className="text-sm font-bold text-[#3F445C] tabular-nums">
              {userPlaylists.length}
            </p>
            <p className="text-[11px] text-[#5E6582]">Playlists</p>
          </div>
          <div className="w-px h-7 bg-[#F2EEFF]" aria-hidden="true" />
          <div>
            <p className="text-sm font-bold text-[#3F445C] tabular-nums">
              {followedArtists.length}
            </p>
            <p className="text-[11px] text-[#5E6582]">Artistes</p>
          </div>
        </div>
      </header>

      {/* Bannière discrète pour invité */}
      {!isAuthenticated && (
        <div className="rounded-2xl bg-[#F2EEFF] border border-[#E6DFFF] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-semibold text-[#3F445C]">
              Connectez-vous avec Google
            </p>
            <p className="text-xs text-[#3F445C]">
              Choisissez votre avatar DROP, votre @pseudo et synchronisez votre profil.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/auth')}
            className="min-h-[44px] px-4 rounded-xl bg-[#681BFF] hover:bg-[#5510E0] text-xs font-bold text-white inline-flex items-center gap-2 transition shrink-0"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>Continuer avec Google</span>
          </button>
        </div>
      )}

      {/* 2. BARRE SEGMENTÉE 3 ONGLETS ÉPURÉS */}
      <div
        role="tablist"
        aria-label="Sections de votre profil"
        className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-white border border-[#E6DFFF]"
      >
        {(
          [
            { id: 'BIBLIOTHEQUE', label: 'Bibliothèque', icon: ListMusic },
            { id: 'PROFIL_AVATAR', label: 'Profil & Avatar', icon: User },
            { id: 'COMPTE', label: 'Compte', icon: ShieldAlert },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = mainTab === id;
          return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={label}
                title={label}
                onClick={() => setMainTab(id)}
                className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                  active
                    ? 'bg-[#681BFF] text-white'
                    : 'text-[#5E6582] hover:text-[#120A2E]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline truncate">{label}</span>
              </button>
          );
        })}
      </div>

      {/* 3. CONTENU DES 3 ONGLETS */}
      {mainTab === 'BIBLIOTHEQUE' && (
        <div role="tabpanel" aria-label="Bibliothèque" className="space-y-3">
          <div className="flex items-center gap-2">
            {(
              [
                { id: 'FAVORIS', label: `Favoris (${likedTracksList.length})` },
                { id: 'PLAYLISTS', label: `Playlists (${userPlaylists.length})` },
                { id: 'ARTISTES', label: `Artistes (${followedArtists.length})` },
              ] as const
            ).map((pill) => {
              const active = libraryFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setLibraryFilter(pill.id)}
                  className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold border transition ${
                    active
                      ? 'bg-[#F2EEFF] border-[#F59E0B] text-[#FCD34D]'
                      : 'bg-white border-[#E6DFFF] text-[#5E6582] hover:text-[#120A2E]'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          {libraryFilter === 'FAVORIS' && (
            <div className="rounded-2xl bg-white border border-[#E6DFFF] divide-y divide-[#E8EBF5]">
              {likedTracksList.length === 0 ? (
                <p className="p-6 text-center text-xs text-[#3F445C]">
                  Aucun titre favori pour le moment. Touchez le cœur sur un morceau pour le retrouver ici.
                </p>
              ) : (
                likedTracksList.map(({ track, albumIndex, trackIndex }) => {
                  const isCurrent = track.id === currentTrackId;
                  const isQuickAddOpen = favoriteQuickAddTrackId === track.id;
                  return (
                    <div key={track.id} className="p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => onPlayOrToggleTrack(albumIndex, trackIndex)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left"
                        >
                          <CoverArtwork
                            coverUrl={track.cover}
                            artworkType={track.artworkType}
                            title={track.title}
                            artist={track.artist}
                            className="w-11 h-11 rounded-xl shrink-0"
                          />
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-semibold truncate ${
                                isCurrent ? 'text-[#F59E0B]' : 'text-[#3F445C]'
                              }`}
                            >
                              {track.title}
                            </p>
                            <p className="text-xs text-[#3F445C] truncate">
                              {track.artist}
                            </p>
                          </div>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setFavoriteQuickAddTrackId((prev) =>
                                prev === track.id ? null : track.id
                              )
                            }
                            aria-expanded={isQuickAddOpen}
                            aria-label={`Ajouter ${track.title} à une playlist`}
                            className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition ${
                              isQuickAddOpen
                                ? 'bg-[#F59E0B]/20 text-[#FCD34D] border border-[#F59E0B]/40'
                                : 'bg-[#F2EEFF] hover:bg-[#EAE2FF] text-[#4C22B8]'
                            }`}
                          >
                            <ListPlus className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectTrackDetail(track.id)}
                            aria-label={`Détails de ${track.title}`}
                            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] text-[#4C22B8] flex items-center justify-center transition"
                          >
                            <Play className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleLike(track.id)}
                            aria-label={`Retirer ${track.title} des favoris`}
                            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F1ECFF] text-[#681BFF] hover:bg-[#E6DCFF] flex items-center justify-center transition"
                          >
                            <Heart className="w-4 h-4 fill-current" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {isQuickAddOpen && (
                        <div className="rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] p-2.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#5E6582]">
                              Ajouter « {track.title} » à une playlist :
                            </span>
                            <button
                              type="button"
                              onClick={() => setFavoriteQuickAddTrackId(null)}
                              aria-label="Fermer la sélection de playlist"
                              className="w-6 h-6 rounded-lg text-[#5E6582] hover:text-[#120A2E] flex items-center justify-center"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                          {userPlaylists.length === 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                const createdId = onCreatePlaylist(
                                  `Mix ${track.artist}`,
                                  '#DE1B34',
                                  track.id
                                );
                                setFavoriteQuickAddTrackId(null);
                                setLibraryFilter('PLAYLISTS');
                                if (typeof createdId === 'string') {
                                  setExpandedPlaylistId(createdId);
                                }
                              }}
                              className="w-full min-h-[38px] px-3 rounded-lg bg-[#E6DCFF] hover:bg-[#D8D2FA] border border-[#681BFF]/40 text-xs font-semibold text-[#120A2E] inline-flex items-center justify-center gap-1.5 transition"
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Créer « Mix {track.artist} » avec ce titre</span>
                            </button>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {userPlaylists.map((pl) => {
                                const inPl = pl.trackIds.includes(track.id);
                                return (
                                  <button
                                    key={pl.id}
                                    type="button"
                                    onClick={() => onToggleTrackInPlaylist(pl.id, track.id)}
                                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 transition ${
                                      inPl
                                        ? 'bg-[#E9FBF7] border-emerald-400/45 text-[#0F766E]'
                                        : 'bg-white border-[#DBD2FA] text-[#4C22B8] hover:border-[#F59E0B]/50'
                                    }`}
                                  >
                                    {inPl ? (
                                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                    ) : (
                                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                    )}
                                    <span className="truncate max-w-[140px]">{pl.name}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {libraryFilter === 'PLAYLISTS' && (
            <div className="space-y-3">
              <form
                onSubmit={handleCreateQuickPlaylist}
                className="rounded-2xl bg-white border border-[#E6DFFF] p-3.5 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <label htmlFor={playlistInputId} className="sr-only">
                    Nom de la nouvelle playlist
                  </label>
                  <input
                    id={playlistInputId}
                    type="text"
                    maxLength={60}
                    value={newPlaylistName}
                    onChange={(e) => setNewPlaylistName(e.target.value)}
                    placeholder="Nom de votre nouvelle playlist..."
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#F2EEFF] border border-[#DBD2FA] text-sm text-[#120A2E] placeholder:text-[#5E6582] focus:border-[#F59E0B]"
                  />
                  <button
                    type="submit"
                    disabled={!newPlaylistName.trim()}
                    className="min-h-[44px] px-4 rounded-xl bg-[#681BFF] hover:bg-[#5510E0] disabled:opacity-45 text-xs font-bold text-white inline-flex items-center gap-1.5 transition shrink-0"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Créer</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-[#5E6582]">Couleur de la pochette</span>
                  <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Couleur de la playlist">
                    {PLAYLIST_COLOR_SWATCHES.map((swatch) => {
                      const selected = newPlaylistColor === swatch.id;
                      return (
                        <button
                          key={swatch.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          aria-label={swatch.label}
                          onClick={() => setNewPlaylistColor(swatch.id)}
                          className={`w-6 h-6 rounded-full border-2 transition ${
                            selected ? 'border-white scale-110' : 'border-transparent opacity-75 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: swatch.id }}
                        />
                      );
                    })}
                  </div>
                </div>
              </form>

              <div className="rounded-2xl bg-white border border-[#E6DFFF] divide-y divide-[#E8EBF5]">
                {userPlaylists.length === 0 ? (
                  <div className="p-6 text-center space-y-1.5">
                    <p className="text-sm font-semibold text-[#3F445C]">
                      Aucune playlist personnelle pour l’instant
                    </p>
                    <p className="text-xs text-[#3F445C]">
                      Créez votre première playlist ci-dessus et ajoutez-y vos morceaux préférés en un clic.
                    </p>
                  </div>
                ) : (
                  userPlaylists.map((pl) => {
                    const isExpanded = expandedPlaylistId === pl.id;
                    const isPickerOpen = songPickerPlaylistId === pl.id;
                    const resolvedTracks = pl.trackIds
                      .map((id) => tracksById.get(id))
                      .filter(
                        (
                          entry
                        ): entry is {
                          track: AnalyticsTrackItem;
                          albumIndex: number;
                          trackIndex: number;
                        } => Boolean(entry)
                      );
                    const firstTrackEntry = resolvedTracks[0];

                    return (
                      <div key={pl.id} className="p-3.5 space-y-3">
                        <div className="flex items-center justify-between gap-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedPlaylistId((prev) => (prev === pl.id ? null : pl.id))
                            }
                            aria-expanded={isExpanded}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left"
                          >
                            <div
                              className="w-11 h-11 rounded-xl border border-[#DBD2FA] flex items-center justify-center shrink-0 text-[#120A2E] font-black text-xs shadow-inner"
                              style={{ backgroundColor: pl.colorTheme || '#DE1B34' }}
                            >
                              {pl.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[#3F445C] truncate">
                                {pl.name}
                              </p>
                              <p className="text-xs text-[#3F445C]">
                                {pl.trackIds.length} titre{pl.trackIds.length > 1 ? 's' : ''}
                              </p>
                            </div>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {firstTrackEntry && (
                              <button
                                type="button"
                                onClick={() =>
                                  onPlayOrToggleTrack(
                                    firstTrackEntry.albumIndex,
                                    firstTrackEntry.trackIndex
                                  )
                                }
                                aria-label={`Lire la playlist ${pl.name}`}
                                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F1ECFF] hover:bg-[#D8D2FA] text-[#120A2E] flex items-center justify-center transition"
                              >
                                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setExpandedPlaylistId(pl.id);
                                setSongPickerPlaylistId((prev) =>
                                  prev === pl.id ? null : pl.id
                                );
                                setPlaylistSongQuery('');
                              }}
                              aria-label={`Ajouter des chansons à ${pl.name}`}
                              className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 transition ${
                                isPickerOpen
                                  ? 'bg-[#F59E0B]/20 border-[#F59E0B]/50 text-[#FCD34D]'
                                  : 'bg-[#F2EEFF] border-[#E6DFFF] text-[#120A2E] hover:border-[#F59E0B]/40'
                              }`}
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              <span className="hidden sm:inline">Ajouter</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedPlaylistId((prev) => (prev === pl.id ? null : pl.id))
                              }
                              aria-label={
                                isExpanded
                                  ? `Replier la playlist ${pl.name}`
                                  : `Ouvrir la playlist ${pl.name}`
                              }
                              className="min-h-[44px] min-w-[44px] rounded-xl text-[#5E6582] hover:text-[#120A2E] hover:bg-[#EAE2FF] flex items-center justify-center transition"
                            >
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="w-4 h-4" aria-hidden="true" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (expandedPlaylistId === pl.id) setExpandedPlaylistId(null);
                                if (songPickerPlaylistId === pl.id) setSongPickerPlaylistId(null);
                                onDeletePlaylist(pl.id);
                              }}
                              aria-label={`Supprimer la playlist ${pl.name}`}
                              className="min-h-[44px] min-w-[44px] rounded-xl text-[#5E6582] hover:text-[#F43F5E] hover:bg-[#EAE2FF] flex items-center justify-center transition"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="pt-2 border-t border-[#E6DFFF] space-y-3">
                            {/* Liste des titres dans la playlist */}
                            {resolvedTracks.length === 0 ? (
                              <p className="text-xs text-[#3F445C] py-1">
                                Cette playlist est vide. Utilisez « + Ajouter » pour choisir vos chansons.
                              </p>
                            ) : (
                              <div className="space-y-1.5">
                                {resolvedTracks.map(({ track, albumIndex, trackIndex }) => (
                                  <div
                                    key={track.id}
                                    className="flex items-center justify-between gap-2.5 p-2 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF]"
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onPlayOrToggleTrack(albumIndex, trackIndex)
                                      }
                                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                                    >
                                      <CoverArtwork
                                        coverUrl={track.cover}
                                        artworkType={track.artworkType}
                                        title={track.title}
                                        artist={track.artist}
                                        className="w-9 h-9 rounded-lg shrink-0"
                                      />
                                      <div className="min-w-0">
                                        <p className="text-xs font-semibold text-[#3F445C] truncate">
                                          {track.title}
                                        </p>
                                        <p className="text-[11px] text-[#3F445C] truncate">
                                          {track.artist}
                                        </p>
                                      </div>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onToggleTrackInPlaylist(pl.id, track.id)
                                      }
                                      aria-label={`Retirer ${track.title} de ${pl.name}`}
                                      className="min-h-[36px] min-w-[36px] rounded-lg text-[#5E6582] hover:text-[#F43F5E] hover:bg-[#EAE2FF] flex items-center justify-center transition"
                                    >
                                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Sélecteur rapide de chansons du catalogue */}
                            {isPickerOpen && (
                              <div className="rounded-xl bg-white border border-[#F59E0B]/30 p-3 space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-bold text-[#FCD34D]">
                                    Ajouter des chansons à « {pl.name} »
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => setSongPickerPlaylistId(null)}
                                    aria-label="Fermer l'ajout de chansons"
                                    className="text-xs text-[#5E6582] hover:text-[#120A2E]"
                                  >
                                    Terminer
                                  </button>
                                </div>
                                <div className="relative">
                                  <Search
                                    className="w-4 h-4 text-[#5E6582] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                                    aria-hidden="true"
                                  />
                                  <input
                                    type="search"
                                    value={playlistSongQuery}
                                    onChange={(e) => setPlaylistSongQuery(e.target.value)}
                                    placeholder="Rechercher un titre ou un artiste..."
                                    aria-label={`Rechercher une chanson à ajouter à ${pl.name}`}
                                    className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-[#F2EEFF] border border-[#DBD2FA] text-xs text-[#120A2E] placeholder:text-[#5E6582] focus:border-[#F59E0B]"
                                  />
                                </div>
                                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                                  {filteredCatalogueForPicker.length === 0 ? (
                                    <p className="text-xs text-[#3F445C] text-center py-3">
                                      Aucun morceau trouvé pour cette recherche.
                                    </p>
                                  ) : (
                                    filteredCatalogueForPicker.map(({ track }) => {
                                      const added = pl.trackIds.includes(track.id);
                                      return (
                                        <div
                                          key={track.id}
                                          className="flex items-center justify-between gap-2.5 p-2 rounded-xl bg-[#F2EEFF]/90 border border-[#E6DFFF]"
                                        >
                                          <div className="flex items-center gap-2.5 min-w-0">
                                            <CoverArtwork
                                              coverUrl={track.cover}
                                              artworkType={track.artworkType}
                                              title={track.title}
                                              artist={track.artist}
                                              className="w-8 h-8 rounded-lg shrink-0"
                                            />
                                            <div className="min-w-0">
                                              <p className="text-xs font-semibold text-[#3F445C] truncate">
                                                {track.title}
                                              </p>
                                              <p className="text-[11px] text-[#3F445C] truncate">
                                                {track.artist}
                                              </p>
                                            </div>
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onToggleTrackInPlaylist(pl.id, track.id)
                                            }
                                            className={`min-h-[36px] px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition shrink-0 ${
                                              added
                                                ? 'bg-[#E9FBF7] border border-emerald-400/45 text-[#0F766E]'
                                                : 'bg-[#681BFF] hover:bg-[#5510E0] text-white'
                                            }`}
                                          >
                                            {added ? (
                                              <>
                                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                                <span>Ajouté</span>
                                              </>
                                            ) : (
                                              <>
                                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                                <span>Ajouter</span>
                                              </>
                                            )}
                                          </button>
                                        </div>
                                      );
                                    })
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {libraryFilter === 'ARTISTES' && (
            <div className="rounded-2xl bg-white border border-[#E6DFFF] divide-y divide-[#E8EBF5]">
              {followedArtists.length === 0 ? (
                <p className="p-6 text-center text-xs text-[#3F445C]">
                  Vous ne suivez encore aucun artiste sur DROP.
                </p>
              ) : (
                followedArtists.map((artistName) => {
                  const stats = artistStatsByLowerName.get(artistName.trim().toLowerCase()) || {
                    plays: 0,
                    tracks: 0,
                  };
                  return (
                    <div
                      key={artistName}
                      className="p-3.5 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenEntityProfile(artistName, 'ARTIST')}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <DropAvatar displayName={artistName} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#3F445C] truncate">
                            {artistName}
                          </p>
                          <p className="text-xs text-[#3F445C] tabular-nums">
                            {formatCompactPlays(stats.plays)}{' '}
                            {stats.plays === 1 ? 'écoute' : 'écoutes'}
                            {stats.tracks > 0
                              ? ` • ${stats.tracks} titre${stats.tracks > 1 ? 's' : ''}`
                              : ''}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleSubscribeArtist?.(artistName)}
                        className="min-h-[40px] px-3 rounded-xl bg-[#F2EEFF] border border-[#DBD2FA] text-xs font-semibold text-[#4C22B8] hover:text-[#120A2E] inline-flex items-center gap-1.5 transition shrink-0"
                      >
                        <UserCheck className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
                        <span>Suivi</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {mainTab === 'PROFIL_AVATAR' && (
        <form
          role="tabpanel"
          aria-label="Profil et Avatar"
          onSubmit={handleSaveProfile}
          className="space-y-4"
        >
          {/* Galerie Avatars pré-enregistrés */}
          <div className="rounded-2xl bg-white border border-[#E6DFFF] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#4C22B8]">
                  Avatar pré-enregistré
                </h3>
                <p className="text-xs text-[#3F445C]">
                  Vectoriels SVG • Chargement instantané 0 ms et 100 % hors-ligne
                </p>
              </div>
              <DropAvatar avatarId={draftAvatarId} displayName={draftDisplayName} size="md" />
            </div>

            <div
              role="radiogroup"
              aria-label="Sélectionner un avatar pré-enregistré"
              className="grid grid-cols-4 sm:grid-cols-6 gap-2.5"
            >
              {AVATAR_PRESETS.map((preset) => {
                const selected = draftAvatarId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={preset.label}
                    title={preset.label}
                    disabled={!isAuthenticated}
                    onClick={() => setDraftAvatarId(preset.id)}
                    className={`min-h-[48px] p-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition disabled:opacity-50 ${
                      selected
                        ? 'bg-[#F2EEFF] border-[#F59E0B] ring-1 ring-[#F59E0B]/50'
                        : 'bg-[#F2EEFF] border-[#E6DFFF] hover:border-[#681BFF]/45'
                    }`}
                  >
                    <DropAvatar avatarId={preset.id} displayName={preset.label} size="sm" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Identité & verrouillage strict 6 mois sur @username */}
          <div className="rounded-2xl bg-white border border-[#E6DFFF] p-4 space-y-4">
            <div>
              <label
                htmlFor={displayNameInputId}
                className="block text-xs font-semibold text-[#4C22B8] mb-1.5"
              >
                Nom affiché
              </label>
              <input
                id={displayNameInputId}
                type="text"
                maxLength={80}
                disabled={!isAuthenticated}
                value={draftDisplayName}
                onChange={(e) => setDraftDisplayName(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#F2EEFF] border border-[#DBD2FA] text-sm text-[#120A2E] focus:border-[#F59E0B] disabled:opacity-55"
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor={usernameInputId}
                  className="text-xs font-semibold text-[#4C22B8] inline-flex items-center gap-1.5"
                >
                  <span>Nom d&apos;utilisateur (@pseudo)</span>
                  {!canChangeUsername && (
                    <Lock className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                  )}
                </label>
                {usernameStatus.state === 'checking' && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#5E6582]">
                    <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                    Vérification...
                  </span>
                )}
                {usernameStatus.state === 'available' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D9488]">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    @{usernameStatus.normalized} disponible
                  </span>
                )}
                {usernameStatus.state === 'unavailable' && (
                  <span className="text-[11px] font-medium text-[#F43F5E]">
                    {usernameStatus.reason}
                  </span>
                )}
              </div>

              <div className="relative">
                <AtSign
                  className="w-4 h-4 text-[#F59E0B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id={usernameInputId}
                  type="text"
                  maxLength={24}
                  disabled={!isAuthenticated || !canChangeUsername}
                  value={draftUsername}
                  onChange={(e) =>
                    setDraftUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))
                  }
                  className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[#F2EEFF] border border-[#DBD2FA] text-sm font-medium text-[#120A2E] focus:border-[#F59E0B] disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>

              {!canChangeUsername && (
                <p className="mt-2 text-xs text-[#B45309]/90 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Verrouillé pendant 6 mois (180 jours)
                    {unlockDateLabel ? ` — modifiable le ${unlockDateLabel}` : ''}.
                  </span>
                </p>
              )}
              {canChangeUsername && (
                <p className="mt-2 text-[11px] text-[#5E6582]">
                  Une fois modifié, votre nom d&apos;utilisateur est verrouillé pendant 6 mois.
                </p>
              )}
            </div>
          </div>

          {/* Signature audio rapide */}
          <div className="rounded-2xl bg-white border border-[#E6DFFF] p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#4C22B8]">Préférences audio</h3>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'CALM', label: 'Calme' },
                  { id: 'BALANCED', label: 'Équilibré' },
                  { id: 'EXPLOSIVE', label: 'Club / Drop' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={!isAuthenticated}
                  onClick={() => setDraftEnergy(opt.id)}
                  aria-pressed={draftEnergy === opt.id}
                  className={`min-h-[42px] px-2 rounded-xl border text-xs font-semibold transition ${
                    draftEnergy === opt.id
                      ? 'bg-[#F1ECFF] border-[#681BFF] text-[#120A2E]'
                      : 'bg-[#F2EEFF] border-[#E6DFFF] text-[#5E6582]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {DROP_AUDIO_QUALITY_TIERS.map((q) => {
                const normalizedCurrent = enforceAudioQualityForPlan(
                  normalizeAudioQualityTier(draftQuality, 'OPUS_128'),
                  isPremiumOrAdmin
                );
                const locked = !isAudioQualityAllowedForPlan(q.id, isPremiumOrAdmin);
                const active = normalizedCurrent === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    disabled={!isAuthenticated}
                    onClick={() => {
                      if (locked) {
                        onToast?.(
                          'FLAC Lossless et OPUS 192 kbps sont réservés aux comptes DROP Premium.',
                          'bg-amber-400'
                        );
                        return;
                      }
                      setDraftQuality(q.id);
                      const currentPrefs = loadAudioQualityPrefs();
                      saveAudioQualityPrefs({
                        ...currentPrefs,
                        streamingQuality: q.id,
                      });
                    }}
                    aria-pressed={active}
                    aria-disabled={locked}
                    className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-left transition flex items-center justify-between gap-1.5 ${
                      active
                        ? 'bg-[#F2EEFF] border-[#F59E0B] text-[#FCD34D]'
                        : locked
                          ? 'bg-[#F2EEFF] border-[#E6DFFF] text-[#5E6582] opacity-75'
                          : 'bg-[#F2EEFF] border-[#E6DFFF] text-[#5E6582]'
                    }`}
                  >
                    <span className="text-[11px] font-semibold truncate">{q.title}</span>
                    {q.requiresPremium && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#FEF6E4] border border-[#F59E0B]/40 text-[9px] font-bold text-[#B45309] shrink-0">
                        {locked && <Lock className="w-2.5 h-2.5" aria-hidden="true" />}
                        Pro
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {saveFeedback && (
            <div
              role={saveFeedback.kind === 'error' ? 'alert' : 'status'}
              aria-live="polite"
              className={`p-3 rounded-xl border text-xs font-medium ${
                saveFeedback.kind === 'success'
                  ? 'bg-[#E9FBF7] border-[#0D9488]/30 text-[#0F766E]'
                  : 'bg-[#F1ECFF] border-[#681BFF]/45 text-[#120A2E]'
              }`}
            >
              {saveFeedback.text}
            </div>
          )}

          {isAuthenticated && (
            <button
              type="submit"
              disabled={isSubmitting || usernameStatus.state === 'unavailable'}
              className="w-full min-h-[48px] px-5 rounded-xl bg-[#681BFF] hover:bg-[#5510E0] disabled:opacity-55 text-sm font-bold text-white inline-flex items-center justify-center gap-2 transition"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Enregistrement...</span>
                </>
              ) : (
                <span>Enregistrer les modifications</span>
              )}
            </button>
          )}
        </form>
      )}

      {mainTab === 'COMPTE' && (
        <div role="tabpanel" aria-label="Gestion du compte" className="space-y-3.5">
          {/* Points d'utilisation DROP réels & avantages échangeables */}
          {isAuthenticated && (
            <DropPointsAndBenefitsCard
              onSubscriptionGranted={() => {
                onToast?.('Avantage activé avec succès sur votre compte DROP.', 'bg-emerald-400');
              }}
            />
          )}

          {/* Coffre Fragment Gardien furtif : affiché UNIQUEMENT aux 4 sous-comptes dépositaires */}
          {guardianShard && (
            <div className="rounded-2xl bg-white border border-[#F59E0B]/40 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <KeyRound className="w-4 h-4 text-[#D97706] shrink-0" aria-hidden="true" />
                  <span className="text-xs font-extrabold text-[#120A2E] truncate">
                    Fragment de Clé Gardien (Position #{guardianShard.orderPosition}/{guardianShard.totalShards})
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-[#FEF6E4] border border-[#F59E0B]/40 text-[#B45309] text-[10px] font-mono font-bold shrink-0">
                  v{guardianShard.keyVersion}
                </span>
              </div>
              <p className="text-[11px] text-[#3F445C] leading-relaxed">
                Transmettez uniquement ce morceau (avec sa position #{guardianShard.orderPosition}) au Super Admin God lorsqu’il vous le demande.
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] font-code text-sm font-bold text-[#B45309] tracking-widest flex items-center justify-center select-all">
                  {showGuardianShard ? guardianShard.shardValue : '••••••••'}
                </code>
                <button
                  type="button"
                  onClick={() => setShowGuardianShard((v) => !v)}
                  aria-label={showGuardianShard ? 'Masquer le fragment' : 'Afficher le fragment'}
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#E6DFFF] text-[#120A2E] flex items-center justify-center cursor-pointer"
                >
                  {showGuardianShard ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard
                      ?.writeText(`Position #${guardianShard.orderPosition}/4 : ${guardianShard.shardValue}`)
                      .catch(() => {});
                    onToast?.(
                      `Fragment #${guardianShard.orderPosition}/4 copié dans le presse-papiers`,
                      'bg-amber-400'
                    );
                  }}
                  aria-label="Copier mon fragment"
                  className="min-h-[44px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#080A0F] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copier</span>
                </button>
              </div>
            </div>
          )}

          {/* Offre & Jetons */}
          <div className="rounded-2xl bg-white border border-[#E6DFFF] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs text-[#3F445C]">Statut du compte</p>
                <div className="flex items-center gap-1.5 min-w-0">
                  <p className="text-sm font-bold text-[#3F445C] truncate">
                    {isCertifiedBlue
                      ? isAdminAccount
                        ? 'Compte Administrateur Certifié'
                        : 'Compte Certifié Drop'
                      : planSpec.label}
                  </p>
                  {isCertifiedBlue && (
                    <DropVerifiedBlueBadge
                      className="w-4 h-4 shrink-0"
                      label={
                        isAdminAccount
                          ? 'Compte Administrateur Certifié Drop'
                          : 'Compte Certifié Drop'
                      }
                    />
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F2EEFF] border border-[#F59E0B]/30 shrink-0">
                <Coins className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
                <span className="text-xs font-bold text-[#120A2E] tabular-nums">
                  {tokenBalance} jetons
                </span>
              </div>
            </div>

            {onOpenSubscriptionCheckout && (
              <div className="pt-2.5 border-t border-[#E6DFFF] flex flex-wrap items-center justify-between gap-2.5">
                <p className="text-xs text-[#3F445C] leading-snug">
                  Pass Mensuel, Hebdo, Journalier &amp; recharges Jetons DROP.
                </p>
                <button
                  type="button"
                  onClick={onOpenSubscriptionCheckout}
                  aria-label="Ouvrir la carte des abonnements et jetons DROP"
                  className="min-h-[44px] px-4 rounded-xl bg-gradient-to-b from-[#FFE6A1] via-[#E5B857] to-[#BE8428] hover:brightness-105 text-[#171104] font-extrabold text-xs inline-flex items-center gap-1.5 transition active:scale-[0.98] cursor-pointer shrink-0"
                >
                  <Crown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{effectivePlanId === 'FREE' ? "S'abonner" : 'Voir les offres & Pass'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Badge Bleu Vérifié (activation séparée de l'abonnement Premium classique) */}
          {isAuthenticated && !isArtistOrAdminDefaultBlue && (
            <div className="rounded-2xl bg-white border border-sky-400/20 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <DropVerifiedBlueBadge className="w-4 h-4 shrink-0" />
                  <p className="text-sm font-bold text-[#3F445C]">Badge Bleu Vérifié DROP</p>
                </div>
                <p className="text-xs text-[#3F445C]">
                  {isCertifiedBlue
                    ? 'Activé et visible à côté de votre nom pour tous les auditeurs et utilisateurs DROP.'
                    : 'Option distincte de l’abonnement classique : certifiez votre identité pour afficher le badge bleu publiquement.'}
                </p>
              </div>
              {isCertifiedBlue ? (
                <span className="px-3 py-1.5 rounded-xl bg-[#ECFAFE] border border-[#35CCF0]/55 text-xs font-bold text-[#0369A1] shrink-0">
                  Badge actif
                </span>
              ) : (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={async () => {
                    const res = await requestBlueBadge(true);
                    if (res.ok) {
                      onToast?.('Badge Bleu Vérifié activé sur votre profil DROP.', '#0ea5e9');
                    } else {
                      onToast?.(res.error || 'Impossible d’activer le Badge Bleu.', '#ef4444');
                    }
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#07090F] text-xs font-extrabold cursor-pointer transition shrink-0 disabled:opacity-50"
                >
                  Activer le Badge Bleu
                </button>
              )}
            </div>
          )}

          {/* Paramètres complets de Qualité Audio (Streaming vs Téléchargements séparés) */}
          <AudioQualitySettingsPanel
            isPremiumOverride={isPremiumOrAdmin}
            onRequirePremium={(featureLabel) => {
              onToast?.(
                `« ${featureLabel} » est réservé aux comptes DROP Premium.`,
                'bg-amber-400'
              );
            }}
            onQualityChanged={(scope, tier) => {
              onToast?.(
                scope === 'STREAMING'
                  ? `Qualité streaming appliquée (${tier.replace('_', ' ')})`
                  : `Qualité téléchargement enregistrée (${tier.replace('_', ' ')})`,
                'bg-sky-400'
              );
            }}
          />

          {/* Session Google */}
          <div className="rounded-2xl bg-white border border-[#E6DFFF] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-sm font-semibold text-[#3F445C]">Session Google</p>
              <p className="text-xs text-[#3F445C] truncate">
                {isAuthenticated
                  ? `Connecté avec ${authUser?.email}`
                  : 'Aucune session active'}
              </p>
            </div>
            {isAuthenticated ? (
              <button
                type="button"
                onClick={async () => {
                  await logout({ deviceFingerprint: getOrCreateDeviceFingerprint() });
                  navigate('/auth', { replace: true });
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#DBD2FA] text-xs font-semibold text-[#120A2E] inline-flex items-center gap-2 transition"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Se déconnecter</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/auth')}
                className="min-h-[44px] px-4 rounded-xl bg-[#681BFF] hover:bg-[#5510E0] text-xs font-bold text-white inline-flex items-center gap-2 transition"
              >
                <Users className="w-4 h-4" aria-hidden="true" />
                <span>Connexion Google</span>
              </button>
            )}
          </div>

          {/* Documents légaux obligatoires accessibles directement depuis Mon Profil */}
          <div className="rounded-2xl bg-white border border-[#E6DFFF] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#3F445C]">
                  Documents légaux &amp; Conformité
                </p>
                <p className="text-xs text-[#3F445C]">
                  CGU, confidentialité, protection des données et droits d’auteur BUGADA
                </p>
              </div>
              <Scale className="w-4 h-4 text-[#B45309] shrink-0" aria-hidden="true" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {LEGAL_DOCUMENTS_LIST.map((doc) => {
                const DocIcon =
                  doc.id === 'CONFIDENTIALITE'
                    ? ShieldCheck
                    : doc.id === 'MENTIONS_LEGALES'
                      ? Scale
                      : FileText;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setLegalModalDocId(doc.id)}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#F2EEFF] hover:bg-[#F2EEFF] border border-[#E6DFFF] hover:border-[#681BFF]/45 text-left flex items-center gap-2 transition cursor-pointer"
                  >
                    <DocIcon className="w-4 h-4 text-[#B45309] shrink-0" aria-hidden="true" />
                    <span className="text-xs font-semibold text-[#120A2E] truncate">
                      {doc.shortTitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Support & Assistance WhatsApp exclusif */}
          <div className="rounded-2xl bg-white border border-[#E6DFFF] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#3F445C]">
                Support &amp; Assistance
              </p>
              <p className="text-xs text-[#3F445C]">
                Besoin d&apos;aide ? Contactez directement l&apos;équipe Drop sur WhatsApp ({DROP_WHATSAPP_SUPPORT_DISPLAY}).
              </p>
            </div>
            <a
              href={DROP_WHATSAPP_SUPPORT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 rounded-xl bg-[#E9FBF7] hover:bg-[#D2F7EE] border border-[#0D9488]/30 text-xs font-bold text-[#0F766E] inline-flex items-center gap-2 transition shrink-0"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Contacter sur WhatsApp</span>
            </a>
          </div>

          {isAuthenticated && (
            <div className="rounded-2xl bg-white border border-[#E6DFFF] overflow-hidden">
              <button
                type="button"
                aria-expanded={showSensitiveAccountZone}
                aria-controls={sensitiveZoneId}
                onClick={() => {
                  setShowSensitiveAccountZone((prev) => {
                    const next = !prev;
                    if (!next) setAcknowledgeSensitiveAction(false);
                    return next;
                  });
                }}
                className="w-full min-h-[56px] px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F7F4FF] transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#F2EEFF] border border-[#E6DFFF] text-[#5E6582] flex items-center justify-center shrink-0">
                    <Lock className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#3F445C]">
                      Paramètres avancés &amp; Zone sensible
                    </p>
                    <p className="text-xs text-[#3F445C] truncate">
                      Mise en pause ou suppression définitive — protégées contre les fausses manipulations
                    </p>
                  </div>
                </div>
                {showSensitiveAccountZone ? (
                  <ChevronUp className="w-4 h-4 text-[#5E6582] shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#5E6582] shrink-0" aria-hidden="true" />
                )}
              </button>

              {showSensitiveAccountZone && (
                <div
                  id={sensitiveZoneId}
                  className="px-4 pb-4 pt-3 border-t border-[#E6DFFF] space-y-3 bg-white"
                >
                  <div className="rounded-xl bg-[#FEF6E4] border border-[#F59E0B]/40 p-3 flex items-start gap-2.5">
                    <ShieldAlert
                      className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <p className="text-xs text-amber-100/90 leading-relaxed">
                      Ces actions affectent l’accès à votre compte DROP. Cochez la confirmation de sécurité ci-dessous pour déverrouiller les boutons.
                    </p>
                  </div>

                  <label
                    htmlFor={sensitiveAckCheckboxId}
                    className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-[#E6DFFF] cursor-pointer select-none"
                  >
                    <input
                      id={sensitiveAckCheckboxId}
                      type="checkbox"
                      checked={acknowledgeSensitiveAction}
                      onChange={(e) => setAcknowledgeSensitiveAction(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-[#DE1B34] rounded shrink-0"
                    />
                    <span className="text-xs text-[#4C22B8] leading-relaxed">
                      Je comprends que ces options modifient ou suppriment l’accès à mon compte DROP et je souhaite les déverrouiller.
                    </span>
                  </label>

                  {/* Désactivation momentanée */}
                  <div className="rounded-xl bg-white border border-amber-400/20 p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <h3 className="text-sm font-bold text-[#4C22B8]">
                        Désactiver momentanément le compte
                      </h3>
                      <p className="text-xs text-[#3F445C]">
                        Met votre profil en pause. Réactivable en 1 clic à votre prochaine connexion Google.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!acknowledgeSensitiveAction}
                      onClick={() => {
                        setLifecycleError(null);
                        setShowDeactivateModal(true);
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-[#FEF6E4] hover:bg-[#FDEBC2] disabled:opacity-40 disabled:cursor-not-allowed border border-[#F59E0B]/45 text-xs font-bold text-[#B45309] inline-flex items-center gap-2 transition shrink-0"
                    >
                      <PauseCircle className="w-4 h-4" aria-hidden="true" />
                      <span>Mettre en pause</span>
                    </button>
                  </div>

                  {/* Suppression définitive */}
                  <div className="rounded-xl bg-white border border-[#681BFF]/35 p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <h3 className="text-sm font-bold text-[#4C22B8]">
                        Supprimer définitivement mon compte
                      </h3>
                      <p className="text-xs text-[#3F445C]">
                        Efface votre profil, vos playlists et votre historique. Action irréversible.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!acknowledgeSensitiveAction}
                      onClick={() => {
                        setLifecycleError(null);
                        setDeleteConfirmInput('');
                        setShowDeleteModal(true);
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-[#F1ECFF] hover:bg-[#E6DCFF] disabled:opacity-40 disabled:cursor-not-allowed border border-[#681BFF]/45 text-xs font-bold text-[#FF7A8A] inline-flex items-center gap-2 transition shrink-0"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                      <span>Supprimer le compte</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Signature officielle de l'application */}
          <footer className="rounded-2xl bg-white border border-[#E6DFFF] px-4 py-3 text-center flex items-center justify-center">
            <DropEntitySignature
              className="text-[10px] font-medium text-[#5E6582]"
              logoClassName="h-[9px] w-auto"
            />
          </footer>
        </div>
      )}

      {/* MODALE : DÉSACTIVATION TEMPORAIRE */}
      <AccessibleModal
        isOpen={showDeactivateModal}
        onClose={() => setShowDeactivateModal(false)}
        title="Désactiver momentanément votre compte DROP"
      >
        <div className="p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FEF6E4] border border-[#F59E0B]/40 text-[#B45309] flex items-center justify-center shrink-0">
              <PauseCircle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#120A2E]">
                Mettre votre compte en pause ?
              </h2>
              <p className="text-xs text-[#3F445C] leading-relaxed">
                Votre profil sera masqué temporairement et vous serez déconnecté. Vos playlists, favoris et votre @pseudo restent réservés et réactivables à tout moment via Google.
              </p>
            </div>
          </div>

          <input
            type="text"
            maxLength={240}
            value={deactivateReason}
            onChange={(e) => setDeactivateReason(e.target.value)}
            placeholder="Raison (optionnel)"
            aria-label="Raison de la désactivation temporaire"
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F2EEFF] border border-[#DBD2FA] text-sm text-[#120A2E] placeholder:text-[#5E6582]"
          />

          {lifecycleError && (
            <p role="alert" className="text-xs text-[#F43F5E] font-medium">
              {lifecycleError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowDeactivateModal(false)}
              className="min-h-[44px] px-4 rounded-xl bg-[#F2EEFF] border border-[#DBD2FA] text-xs font-semibold text-[#120A2E]"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={async () => {
                setLifecycleError(null);
                const res = await deactivateAccount(deactivateReason.trim() || undefined);
                if (!res.ok) {
                  setLifecycleError(res.error || 'Échec de la mise en pause.');
                  return;
                }
                setShowDeactivateModal(false);
                navigate('/auth', { replace: true });
              }}
              className="min-h-[44px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-xs font-bold text-[#080A0F]"
            >
              Confirmer la pause
            </button>
          </div>
        </div>
      </AccessibleModal>

      {/* MODALE : SUPPRESSION DÉFINITIVE (CONFIRMATION STRICTE) */}
      <AccessibleModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title="Supprimer définitivement votre compte DROP"
      >
        <div className="p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F1ECFF] border border-[#681BFF]/45 text-[#681BFF] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#120A2E]">
                Suppression définitive du compte
              </h2>
              <p className="text-xs text-[#3F445C] leading-relaxed">
                Cette action supprime irréversiblement votre compte, votre profil et vos playlists. Pour confirmer, saisissez{' '}
                <strong className="text-[#120A2E]">SUPPRIMER</strong>
                {authUser?.username ? (
                  <>
                    {' '}
                    ou <strong className="text-[#120A2E]">@{authUser.username}</strong>
                  </>
                ) : null}
                .
              </p>
            </div>
          </div>

          <div>
            <label htmlFor={deleteInputId} className="sr-only">
              Saisir SUPPRIMER pour confirmer
            </label>
            <input
              id={deleteInputId}
              type="text"
              value={deleteConfirmInput}
              onChange={(e) => setDeleteConfirmInput(e.target.value)}
              placeholder="Saisissez SUPPRIMER"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F2EEFF] border border-[#681BFF]/40 text-sm text-[#120A2E] placeholder:text-[#5E6582] focus:border-[#681BFF]"
            />
          </div>

          {lifecycleError && (
            <p role="alert" className="text-xs text-[#F43F5E] font-medium">
              {lifecycleError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowDeleteModal(false)}
              className="min-h-[44px] px-4 rounded-xl bg-[#F2EEFF] border border-[#DBD2FA] text-xs font-semibold text-[#120A2E]"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={!deleteConfirmMatches || isSubmitting}
              onClick={async () => {
                setLifecycleError(null);
                const res = await deleteAccount(deleteConfirmInput.trim());
                if (!res.ok) {
                  setLifecycleError(res.error || 'Échec de la suppression.');
                  return;
                }
                setShowDeleteModal(false);
                onToast?.('Compte supprimé définitivement', '#de1b34');
                navigate('/auth', { replace: true });
              }}
              className="min-h-[44px] px-4 rounded-xl bg-[#681BFF] hover:bg-[#5510E0] disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold text-white"
            >
              Supprimer définitivement
            </button>
          </div>
        </div>
      </AccessibleModal>
      <LegalDocumentModal
        isOpen={legalModalDocId !== null}
        initialDocId={legalModalDocId ?? 'CGU'}
        onClose={() => setLegalModalDocId(null)}
      />
    </section>
  );
};
