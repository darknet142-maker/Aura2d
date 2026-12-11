import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  HeartHandshake,
  MessageSquareHeart,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  CoverArtwork,
  DropOfficialLogo,
  RankMedalSvg,
} from '../../../components/CoverArtwork';
import { formatCompactPlays } from '../../../components/player/playerEngineHelpers';
import type { AlbumNode } from '../../../shared/types/domain.types';
import { DropAvatar } from '../../../shared/ui/DropAvatar';
import {
  DropCrownIcon,
  DropFlameIcon,
  DropPlayIcon,
  DropTrophyCrestIcon,
  DropVerifiedBlueBadge,
  DropVideoStudioIcon,
  hasDropBlueBadge,
} from '../../../shared/ui/PremiumIcons';
import { SPRING_SNAPPY, SUBTLE_ENTRANCE_VARIANTS } from '../../../shared/ui/springMotion';
import { useAuthStore, type AuthSessionUser } from '../../auth/stores/useAuthStore';

export type WelcomeBriefingActionIntent =
  | 'ENTER_PLAYER'
  | 'LISTEN_FULL'
  | 'RECOMMEND'
  | 'COMMENT'
  | 'REACTION_VIDEO';

export interface WelcomeBriefingData {
  previousLastActiveAtIso: string | null;
  daysSinceLastVisit: number;
  inactivityPenaltyPoints: number;
  currentInfluencePoints: number;
  previousRank: number;
  currentRank: number;
  totalRankedMembers: number;
  tierLabel: string;
  nextTierLabel: string;
  pointsToNextTier: number;
  isFirstVisit: boolean;
}

export interface WelcomeBriefingStageProps {
  user: AuthSessionUser;
  accessToken: string | null;
  catalogue: AlbumNode[];
  onComplete: (intent: WelcomeBriefingActionIntent, selectTrackId?: string) => void;
}

interface TopArtistEntry {
  rank: number;
  artist: string;
  topTrackId: string;
  topTrackTitle: string;
  cover?: string;
  artworkType?: AlbumNode['tracks'][number]['artworkType'];
  totalPlays: number;
  tracksCount: number;
}

export const RETURN_BRIEFING_ABSENCE_MS = 48 * 60 * 60 * 1000; // 48 heures d'absence réelle

export function getReturnBriefingLastVisitKey(userId: string): string {
  return `drop_last_active_visit_ms_v1:${userId}`;
}

export function markUserActiveVisit(userId: string, nowMs = Date.now()): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getReturnBriefingLastVisitKey(userId), String(nowMs));
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

/**
 * Détermine si l'écran de retour (Briefing Acteur) doit s'afficher.
 * Règle produit : JAMAIS à chaque reconnexion — uniquement lorsque l'utilisateur
 * revient après une vraie période d'absence (>= 48 heures).
 */
export function evaluateReturnBriefingEligibility(
  userId: string,
  nowMs = Date.now(),
  absenceThresholdMs = RETURN_BRIEFING_ABSENCE_MS
): { shouldShow: boolean; elapsedMs: number } {
  if (!userId || typeof window === 'undefined') {
    return { shouldShow: false, elapsedMs: 0 };
  }
  try {
    const key = getReturnBriefingLastVisitKey(userId);
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      window.localStorage.setItem(key, String(nowMs));
      return { shouldShow: false, elapsedMs: 0 };
    }
    const lastVisitMs = Number(raw);
    if (!Number.isFinite(lastVisitMs) || lastVisitMs <= 0) {
      window.localStorage.setItem(key, String(nowMs));
      return { shouldShow: false, elapsedMs: 0 };
    }
    const elapsedMs = Math.max(0, nowMs - lastVisitMs);
    if (elapsedMs >= absenceThresholdMs) {
      return { shouldShow: true, elapsedMs };
    }
    window.localStorage.setItem(key, String(nowMs));
    return { shouldShow: false, elapsedMs };
  } catch {
    return { shouldShow: false, elapsedMs: 0 };
  }
}

export function getTimeOfDayGreeting(hour = new Date().getHours()): 'Bonjour' | 'Bonsoir' {
  return hour >= 5 && hour < 18 ? 'Bonjour' : 'Bonsoir';
}

export function extractFirstName(displayName?: string | null, username?: string | null): string {
  const clean = (displayName || '').trim();
  if (clean.length > 0) {
    return clean.split(/\s+/)[0];
  }
  return username ? `@${username}` : 'Membre DROP';
}

export function buildTop10ArtistsFromCatalogue(catalogue: AlbumNode[]): TopArtistEntry[] {
  const map = new Map<
    string,
    {
      artist: string;
      topTrackId: string;
      topTrackTitle: string;
      topTrackPlays: number;
      cover?: string;
      artworkType?: AlbumNode['tracks'][number]['artworkType'];
      totalPlays: number;
      tracksCount: number;
    }
  >();

  for (const album of catalogue) {
    for (const track of album.tracks || []) {
      const artistName = (track.artist || album.artist || 'Artiste DROP').trim();
      const key = artistName.toLowerCase();
      const plays = Math.max(0, Math.floor(Number(track.realPlays || 0)));
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          artist: artistName,
          topTrackId: track.id,
          topTrackTitle: track.title,
          topTrackPlays: plays,
          cover: track.cover,
          artworkType: track.artworkType,
          totalPlays: plays,
          tracksCount: 1,
        });
      } else {
        existing.totalPlays += plays;
        existing.tracksCount += 1;
        if (plays > existing.topTrackPlays) {
          existing.topTrackId = track.id;
          existing.topTrackTitle = track.title;
          existing.topTrackPlays = plays;
          existing.cover = track.cover || existing.cover;
          existing.artworkType = track.artworkType || existing.artworkType;
        }
      }
    }
  }

  return Array.from(map.values())
    .sort((a, b) => b.totalPlays - a.totalPlays)
    .slice(0, 10)
    .map((entry, idx) => ({
      rank: idx + 1,
      artist: entry.artist,
      topTrackId: entry.topTrackId,
      topTrackTitle: entry.topTrackTitle,
      cover: entry.cover,
      artworkType: entry.artworkType,
      totalPlays: entry.totalPlays,
      tracksCount: entry.tracksCount,
    }));
}

const DEFAULT_BRIEFING_FALLBACK: WelcomeBriefingData = {
  previousLastActiveAtIso: null,
  daysSinceLastVisit: 0,
  inactivityPenaltyPoints: 0,
  currentInfluencePoints: 180,
  previousRank: 412,
  currentRank: 412,
  totalRankedMembers: 1248,
  tierLabel: 'Membre Émergent',
  nextTierLabel: 'Découvreur Actif',
  pointsToNextTier: 20,
  isFirstVisit: true,
};

export const WelcomeBriefingStage: React.FC<WelcomeBriefingStageProps> = ({
  user,
  accessToken,
  catalogue,
  onComplete,
}) => {
  const [briefing, setBriefing] = useState<WelcomeBriefingData>(DEFAULT_BRIEFING_FALLBACK);
  const [isLoaded, setIsLoaded] = useState(false);
  const effectivePlanId = useAuthStore((s) => s.effectivePlanId);
  const isCertifiedBlue = hasDropBlueBadge({ role: user.role, effectivePlanId });

  const greeting = useMemo(() => getTimeOfDayGreeting(), []);
  const firstName = useMemo(
    () => extractFirstName(user.displayName, user.username),
    [user.displayName, user.username]
  );
  const top10Artists = useMemo(() => buildTop10ArtistsFromCatalogue(catalogue), [catalogue]);

  useEffect(() => {
    let cancelled = false;
    if (!accessToken) {
      setIsLoaded(true);
      return;
    }

    fetch('/api/auth/welcome-briefing', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { briefing?: WelcomeBriefingData } | null) => {
        if (!cancelled && data?.briefing) {
          setBriefing(data.briefing);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  const handleProceed = (intent: WelcomeBriefingActionIntent, trackId?: string) => {
    if (accessToken) {
      fetch('/api/auth/welcome-briefing/ack', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          appliedPoints: briefing.currentInfluencePoints,
          currentRank: briefing.currentRank,
        }),
      }).catch(() => {});
    }
    onComplete(intent, trackId);
  };

  const hasInactivityLoss =
    briefing.daysSinceLastVisit >= 3 && briefing.inactivityPenaltyPoints > 0;
  const tierProgressPct = Math.max(
    8,
    Math.min(
      100,
      briefing.pointsToNextTier === 0
        ? 100
        : Math.round(
            (briefing.currentInfluencePoints /
              Math.max(1, briefing.currentInfluencePoints + briefing.pointsToNextTier)) *
              100
          )
    )
  );

  const actorMissions: {
    id: WelcomeBriefingActionIntent;
    points: string;
    title: string;
    desc: string;
    icon: React.ReactNode;
    accentClass: string;
  }[] = [
    {
      id: 'LISTEN_FULL',
      points: '+15 pts',
      title: 'Écouter les titres en entier',
      desc: 'Chaque écoute complète valide un stream ECG qui propulse l’artiste dans les certifications.',
      icon: <DropPlayIcon className="w-5 h-5" />,
      accentClass: 'from-[#DE1B34]/25 to-[#DE1B34]/5 border-[#DE1B34]/35',
    },
    {
      id: 'RECOMMEND',
      points: '+25 pts',
      title: 'Recommander un talent',
      desc: 'Votre recommandation fait grimper un morceau dans la découverte de toute la communauté.',
      icon: <HeartHandshake className="w-5 h-5 text-[#FB923C]" aria-hidden="true" />,
      accentClass: 'from-[#F59E0B]/20 to-[#F59E0B]/5 border-[#F59E0B]/35',
    },
    {
      id: 'COMMENT',
      points: '+20 pts',
      title: 'Commenter & donner votre avis',
      desc: 'Vos retours constructifs éclairent les artistes, les labels et les autres auditeurs.',
      icon: <MessageSquareHeart className="w-5 h-5 text-[#C084FC]" aria-hidden="true" />,
      accentClass: 'from-purple-500/20 to-purple-500/5 border-purple-400/35',
    },
    {
      id: 'REACTION_VIDEO',
      points: '+50 pts',
      title: 'Filmer une vidéo réaction 30s',
      desc: 'Donnez votre avis face caméra sur un Drop et influencez directement la tendance.',
      icon: <DropVideoStudioIcon className="w-5 h-5" />,
      accentClass: 'from-rose-500/25 to-amber-500/10 border-rose-400/40',
    },
  ];

  return (
    <main
      aria-label="Étape de bienvenue DROP"
      className="relative z-30 flex-1 w-full h-[100dvh] overflow-y-auto bg-[#07090F] text-[#F5F2EB]"
    >
      <motion.div
        variants={SUBTLE_ENTRANCE_VARIANTS}
        initial="hidden"
        animate="visible"
        className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6 pb-12"
      >
        {/* Barre supérieure épurée */}
        <header className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <DropOfficialLogo className="h-[22px] sm:h-[26px] w-auto max-w-[120px] shrink-0" />
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.05] border border-white/[0.1] text-[11px] font-semibold text-[#FDE68A]">
              <DropFlameIcon className="w-3.5 h-3.5" />
              <span>Bon retour sur Drop</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => handleProceed('ENTER_PLAYER')}
            className="min-h-[40px] px-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-xs font-semibold text-[#CBD5E1] hover:text-white inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
          >
            <span>Accéder au lecteur</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </header>

        {/* Carte Hero : Salutation chaleureuse & Statut d'Acteur (100 % fluide mobile 320px+ -> desktop) */}
        <section
          aria-label="Votre résumé personnel"
          className="rounded-3xl p-[1px]"
          style={{
            background:
              'linear-gradient(135deg, rgba(222,27,52,0.5) 0%, rgba(255,255,255,0.12) 48%, rgba(245,158,11,0.5) 100%)',
          }}
        >
          <div className="rounded-[23px] bg-[#0D111B] p-4 sm:p-6 md:p-7 space-y-4 sm:space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-4">
              <DropAvatar
                avatarId={user.avatarUrl}
                displayName={user.displayName}
                size="lg"
                className="ring-1 ring-[#F59E0B]/40 shrink-0"
              />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[11px] font-bold text-[#FDE68A]">
                    <DropCrownIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{briefing.tierLabel}</span>
                  </span>
                  {user.username && (
                    <span className="text-xs font-mono text-[#A3A9BA]">@{user.username}</span>
                  )}
                </div>
                <h1 className="text-xl sm:text-3xl font-black tracking-tight text-white leading-tight flex items-center gap-2 flex-wrap">
                  <span>{greeting} {firstName}.</span>
                  {isCertifiedBlue && (
                    <DropVerifiedBlueBadge
                      className="w-5 h-5 sm:w-6 sm:h-6 shrink-0"
                      label={
                        user.role === 'ADMIN'
                          ? 'Compte Administrateur Certifié Drop'
                          : 'Compte Certifié Drop'
                      }
                    />
                  )}
                </h1>
                <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
                  Nous espérons que vous avez la bonne santé. Voici le résumé de ce qui s’est passé sur Drop depuis votre dernière visite.
                </p>
              </div>
            </div>

            {/* Encadré Classement & Évolution des points (pile verticale mobile -> ligne desktop, zéro compression de texte) */}
            <div
              className={`rounded-2xl p-4 sm:p-5 border space-y-4 ${
                hasInactivityLoss
                  ? 'bg-[#DE1B34]/10 border-[#DE1B34]/35'
                  : 'bg-[#121826] border-white/[0.09]'
              }`}
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="flex items-start gap-3 w-full md:flex-1 min-w-0">
                  <div
                    className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                      hasInactivityLoss
                        ? 'bg-[#DE1B34]/20 border-[#DE1B34]/45 text-[#FF8A9A]'
                        : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                    }`}
                  >
                    {hasInactivityLoss ? (
                      <TrendingDown className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
                    ) : (
                      <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
                    )}
                  </div>
                  <div className="space-y-1.5 min-w-0 flex-1 break-words">
                    {hasInactivityLoss ? (
                      <p className="text-sm sm:text-[15px] text-[#F5F2EB] leading-relaxed">
                        Vous occupez désormais la place{' '}
                        <strong className="text-[#FDE68A] tabular-nums">
                          n° {briefing.currentRank.toLocaleString('fr-FR')}
                        </strong>{' '}
                        et vous avez perdu{' '}
                        <strong className="text-[#FF7A8A] tabular-nums">
                          {briefing.inactivityPenaltyPoints} points
                        </strong>{' '}
                        car vous n’avez plus interagi depuis{' '}
                        <strong className="text-white tabular-nums">
                          {briefing.daysSinceLastVisit} jours
                        </strong>
                        .
                      </p>
                    ) : (
                      <p className="text-sm sm:text-[15px] text-[#F5F2EB] leading-relaxed">
                        Vous occupez actuellement la place{' '}
                        <strong className="text-[#FDE68A] tabular-nums">
                          n° {briefing.currentRank.toLocaleString('fr-FR')}
                        </strong>{' '}
                        sur {briefing.totalRankedMembers.toLocaleString('fr-FR')} membres avec{' '}
                        <strong className="text-emerald-300 tabular-nums">
                          {briefing.currentInfluencePoints} points d’influence
                        </strong>
                        .
                      </p>
                    )}
                    <p className="text-xs sm:text-[13px] text-[#A3A9BA] leading-relaxed">
                      Sur Drop, vous n’êtes pas un simple consommateur : vos écoutes complètes, recommandations, commentaires et vidéos de réaction font grandir ou basculer la carrière des artistes.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 w-full md:w-auto shrink-0">
                  <div className="px-3.5 py-2.5 rounded-xl bg-[#080A10] border border-white/[0.08] text-left sm:text-right">
                    <span className="block text-[10px] uppercase tracking-wider text-[#8A93A8]">
                      Votre Rang
                    </span>
                    <span className="text-lg font-black text-[#F59E0B] tabular-nums">
                      #{briefing.currentRank}
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 rounded-xl bg-[#080A10] border border-white/[0.08] text-left sm:text-right">
                    <span className="block text-[10px] uppercase tracking-wider text-[#8A93A8]">
                      Points Acteur
                    </span>
                    <span className="text-lg font-black text-[#F5F2EB] tabular-nums">
                      {isLoaded ? briefing.currentInfluencePoints : '…'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Jauge vers le palier d'influence suivant */}
              <div className="space-y-1.5 pt-1">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] text-[#CBD5E1]">
                  <span>Palier actuel : {briefing.tierLabel}</span>
                  <span className="text-[#FDE68A] font-semibold">
                    {briefing.pointsToNextTier > 0
                      ? `+${briefing.pointsToNextTier} pts → ${briefing.nextTierLabel}`
                      : briefing.nextTierLabel}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#DE1B34] via-[#F59E0B] to-[#FEF08A] transition-all duration-500"
                    style={{ width: `${tierProgressPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Grille Principale : Top 10 Artistes (Gauche) + Leviers d'Action (Droite) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Top 10 des Meilleurs Artistes de la plateforme */}
          <section
            aria-label="Top 10 des meilleurs artistes"
            className="lg:col-span-7 rounded-[24px] bg-[#0D1018]/95 border border-white/[0.09] p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <DropTrophyCrestIcon className="w-5 h-5 shrink-0" />
                <div>
                  <h2 className="text-base font-extrabold text-white">
                    Top 10 des meilleurs artistes Drop
                  </h2>
                  <p className="text-xs text-[#A3A9BA]">
                    Classement temps réel façonné par la communauté — cliquez pour écouter un Drop
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/35 text-[11px] font-bold text-[#FDE68A] shrink-0">
                Live
              </span>
            </div>

            {top10Artists.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#A3A9BA]">
                Le classement des artistes se charge...
              </p>
            ) : (
              <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {top10Artists.map((artist) => {
                  const isPodium = artist.rank <= 3;
                  return (
                    <li key={artist.artist}>
                      <button
                        type="button"
                        onClick={() => handleProceed('ENTER_PLAYER', artist.topTrackId)}
                        className={`group w-full p-2.5 rounded-2xl border text-left flex items-center justify-between gap-2.5 transition cursor-pointer ${
                          isPodium
                            ? 'bg-gradient-to-r from-[#171422] to-[#111520] border-[#F59E0B]/30 hover:border-[#F59E0B]/60'
                            : 'bg-[#10141F] border-white/[0.07] hover:border-white/[0.2]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-6 flex items-center justify-center shrink-0">
                            {isPodium ? (
                              <RankMedalSvg rank={artist.rank} className="w-5 h-5" />
                            ) : (
                              <span className="text-xs font-black text-[#8A93A8] tabular-nums">
                                #{artist.rank}
                              </span>
                            )}
                          </span>
                          <CoverArtwork
                            coverUrl={artist.cover}
                            artworkType={artist.artworkType}
                            title={artist.topTrackTitle}
                            artist={artist.artist}
                            className="w-10 h-10 rounded-xl shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs sm:text-[13px] font-bold text-[#F5F2EB] truncate group-hover:text-[#FDE68A] transition-colors">
                              {artist.artist}
                            </p>
                            <p className="text-[11px] text-[#A3A9BA] truncate tabular-nums">
                              {artist.topTrackTitle} • {formatCompactPlays(artist.totalPlays)}{' '}
                              {artist.totalPlays === 1 ? 'écoute' : 'écoutes'}
                            </p>
                          </div>
                        </div>

                        <span className="w-8 h-8 rounded-full bg-white/[0.07] group-hover:bg-[#DE1B34] text-white flex items-center justify-center shrink-0 transition">
                          <DropPlayIcon className="w-4 h-4 ml-0.5" />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          {/* Comment remonter au classement & influencer les carrières */}
          <section
            aria-label="Comment remonter au classement"
            className="lg:col-span-5 rounded-[24px] bg-[#0D1018]/95 border border-white/[0.09] p-5 space-y-4"
          >
            <div className="space-y-1">
              <h2 className="text-base font-extrabold text-white">
                Comment remonter &amp; peser sur les carrières
              </h2>
              <p className="text-xs text-[#A3A9BA] leading-relaxed">
                Choisissez votre première action maintenant pour gagner des points et booster vos artistes favoris :
              </p>
            </div>

            <div className="space-y-2.5">
              {actorMissions.map((mission) => (
                <motion.button
                  key={mission.id}
                  type="button"
                  whileTap={{ scale: 0.985 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => handleProceed(mission.id)}
                  className={`w-full p-3.5 rounded-2xl bg-gradient-to-r ${mission.accentClass} border text-left flex items-start gap-3 hover:brightness-110 transition cursor-pointer`}
                >
                  <span className="w-10 h-10 rounded-xl bg-[#090C14]/85 border border-white/10 flex items-center justify-center shrink-0 mt-0.5">
                    {mission.icon}
                  </span>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-[13px] font-bold text-white">
                        {mission.title}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#080A10]/85 border border-[#F59E0B]/40 text-[10px] font-extrabold text-[#FDE68A] shrink-0 tabular-nums">
                        {mission.points}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#CBD5E1] leading-snug">{mission.desc}</p>
                  </div>
                </motion.button>
              ))}
            </div>
          </section>
        </div>

        {/* Bouton d'entrée principal propre (déverrouille également l'Autoplay Drop navigateur) */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
          <motion.button
            type="button"
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            transition={SPRING_SNAPPY}
            onClick={() => handleProceed('ENTER_PLAYER')}
            className="w-full sm:w-auto sm:min-w-[280px] min-h-[52px] px-7 py-3 rounded-full bg-[#DE1B34] hover:bg-[#c5172e] text-white text-sm sm:text-[15px] font-extrabold flex items-center justify-center gap-2.5 transition cursor-pointer"
          >
            <span>Entrer sur la scène Drop</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </motion.button>
        </div>
      </motion.div>
    </main>
  );
};
