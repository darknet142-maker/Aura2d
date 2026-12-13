import React, { useMemo } from 'react';
import {
  Flame,
  Hash,
  Layers,
  Mic,
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Trophy,
  Video,
} from 'lucide-react';
import { CoverArtwork } from '../../../components/CoverArtwork';
import { formatCompactPlays } from '../../../components/player/playerEngineHelpers';
import type { AnalyticsTrackItem } from '../../../components/ReusableAnalyticsSheets';
import type { ReactSeriesBundle } from '../services/react-series.service';
import type {
  SocialFeedPost,
  SocialTargetSubject,
  StudioAudioCaptureMode,
  StudioSeriesLaunchContext,
} from '../types/social-feed.types';

export interface FilDiscoverySidebarProps {
  currentTrackTarget: SocialTargetSubject;
  posts: SocialFeedPost[];
  seriesCatalog?: ReactSeriesBundle[];
  allTracksFlat: {
    track: AnalyticsTrackItem;
    albumIndex: number;
    trackIndex: number;
  }[];
  activeHashtag: string | null;
  activeTrackFilterId: string | null;
  onSelectHashtag: (tag: string | null) => void;
  onSelectTrackFilter: (trackId: string | null) => void;
  onPlaySpecificTrack: (albumIdx: number, trackIdx: number) => void;
  onOpenTrackSheet: (trackId: string) => void;
  onOpenUserProfile: (userId: string) => void;
  onOpenCameraStudio: (
    mode: StudioAudioCaptureMode,
    target: SocialTargetSubject,
    seriesContext?: StudioSeriesLaunchContext
  ) => void;
  onOpenSeriesViewer?: (series: ReactSeriesBundle, episodeIndex?: number) => void;
  onOpenScoutsRankings?: () => void;
  onOpenTasteModal: () => void;
}

function toSafeHashtag(rawTitle: string): string {
  const cleaned = rawTitle
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 18);
  return cleaned ? `#${cleaned}` : '#DROP';
}

export const FilDiscoverySidebar: React.FC<FilDiscoverySidebarProps> = ({
  currentTrackTarget,
  posts,
  seriesCatalog = [],
  allTracksFlat,
  activeHashtag,
  activeTrackFilterId,
  onSelectHashtag,
  onSelectTrackFilter,
  onPlaySpecificTrack,
  onOpenTrackSheet,
  onOpenUserProfile,
  onOpenCameraStudio,
  onOpenSeriesViewer,
  onOpenScoutsRankings,
  onOpenTasteModal,
}) => {
  // 1. Extraction 100 % réelle des #hashtags du Fil + propositions issues du catalogue réel
  const trendingHashtags = useMemo(() => {
    const counts = new Map<string, number>();
    posts.forEach((p) => {
      const matches: string[] = p.caption.match(/#[A-Za-zÀ-ÖØ-öø-ÿ0-9_-]+/g) ?? [];
      const seenInPost = new Set<string>();
      matches.forEach((raw) => {
        const normalized = raw.toUpperCase();
        if (seenInPost.has(normalized)) return;
        seenInPost.add(normalized);
        counts.set(normalized, (counts.get(normalized) || 0) + 1);
      });
    });

    const fromPosts = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([tag, count]) => ({ tag, count }));

    if (fromPosts.length >= 4) return fromPosts;

    // Complète avec les titres réels du catalogue (compteur strictement 0 : zéro faux chiffre)
    const existingSet = new Set(fromPosts.map((x) => x.tag));
    const suggested = allTracksFlat
      .slice(0, 6)
      .map((item) => toSafeHashtag(item.track.title))
      .filter((tag) => !existingSet.has(tag))
      .slice(0, Math.max(0, 5 - fromPosts.length))
      .map((tag) => ({ tag, count: 0 }));

    return [...fromPosts, ...suggested];
  }, [posts, allTracksFlat]);

  // 2. Sons les plus actifs (vrais compteurs d'écoutes & vraies réactions)
  const debatedTracks = useMemo(() => {
    const postCountByTrackId = new Map<string, number>();
    posts.forEach((p) => {
      if (p.target.trackId) {
        postCountByTrackId.set(
          p.target.trackId,
          (postCountByTrackId.get(p.target.trackId) || 0) + 1
        );
      }
    });

    return [...allTracksFlat]
      .sort((a, b) => {
        const reactsDiff =
          (postCountByTrackId.get(b.track.id) || 0) -
          (postCountByTrackId.get(a.track.id) || 0);
        if (reactsDiff !== 0) return reactsDiff;
        return (b.track.realPlays || 0) - (a.track.realPlays || 0);
      })
      .slice(0, 4)
      .map((item) => ({
        ...item,
        reactionsCount: postCountByTrackId.get(item.track.id) || 0,
      }));
  }, [allTracksFlat, posts]);

  // 3. Top Éclaireurs 100 % calculé sur les vraies publications du Fil
  const activeScouts = useMemo(() => {
    const byUser = new Map<
      string,
      { id: string; name: string; handle: string; avatar: string; postsCount: number; likesCount: number }
    >();
    posts.forEach((p) => {
      const prev = byUser.get(p.authorId) || {
        id: p.authorId,
        name: p.authorName,
        handle: p.authorHandle,
        avatar: p.authorAvatar,
        postsCount: 0,
        likesCount: 0,
      };
      prev.postsCount += 1;
      prev.likesCount += p.likedByUserIds.length;
      byUser.set(p.authorId, prev);
    });
    return Array.from(byUser.values())
      .sort((a, b) => b.likesCount - a.likesCount || b.postsCount - a.postsCount)
      .slice(0, 3);
  }, [posts]);

  return (
    <aside
      aria-label="Découverte, tendances et studio du Fil DROP"
      className="space-y-3.5"
    >
      {/* 1. Studio Réact Carré 1080×1080 lié au titre en cours */}
      <section className="rounded-[22px] p-[1px] bg-gradient-to-b from-[#E5B857]/55 via-[#E5B857]/18 to-[#E5B857]/30">
        <div className="rounded-[21px] bg-[#0B0C12] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#F2C45A]">
              Studio Réact 1:1
            </span>
            <span className="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[10px] font-mono font-bold text-[#E6E8EE]">
              1080×1080
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              if (currentTrackTarget.trackId) onOpenTrackSheet(currentTrackTarget.trackId);
            }}
            className="w-full flex items-center gap-3 text-left rounded-xl hover:bg-white/[0.04] p-1 -m-1 transition cursor-pointer"
          >
            <div className="w-12 h-12 rounded-xl overflow-hidden border border-white/15 shrink-0">
              <CoverArtwork
                artworkType={currentTrackTarget.artworkType}
                coverUrl={currentTrackTarget.cover}
                title={currentTrackTarget.title}
                artist={currentTrackTarget.entityName}
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold text-white truncate">
                {currentTrackTarget.title}
              </p>
              <p className="text-[11px] text-[#8E95A8] truncate">
                {currentTrackTarget.entityName}
                {currentTrackTarget.genre ? ` · ${currentTrackTarget.genre}` : ''}
              </p>
            </div>
          </button>

          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => onOpenCameraStudio('DROP_MUSIC_30S', currentTrackTarget)}
              className="w-full min-h-[42px] px-3.5 rounded-full bg-[#13100B] hover:bg-[#1C170F] border border-[#F2C45A]/80 text-xs font-extrabold text-white inline-flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer"
            >
              <Video className="w-4 h-4 text-[#DE1B34] fill-[#DE1B34] shrink-0" aria-hidden="true" />
              <span>Filmer Réact 1080×1080</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenCameraStudio('VOICE_OPINION_NO_MUSIC', currentTrackTarget)}
              className="w-full min-h-[38px] px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-semibold text-[#D4D8E3] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5 text-[#F2C45A] shrink-0" aria-hidden="true" />
              <span>Avis micro sans musique</span>
            </button>
          </div>
        </div>
      </section>

      {/* 1b. Séries Réact Multi-Épisodes en cours */}
      {seriesCatalog.length > 0 && (
        <section
          data-testid="sidebar-react-series-section"
          className="rounded-[22px] bg-[#0B0C12] border border-[#E5B857]/25 p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-white inline-flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#F2C45A]" aria-hidden="true" />
              <span>Séries Réact ({seriesCatalog.length})</span>
            </h3>
            <span className="text-[10px] font-bold text-[#F2C45A]">30s / ép.</span>
          </div>

          <div className="space-y-2">
            {seriesCatalog.slice(0, 4).map((series) => {
              const resumeEpNum =
                series.episodes[series.resumeEpisodeIndex]?.series?.episodeNumber ?? 1;
              const pct = Math.min(
                100,
                Math.round((series.watchedCount / Math.max(1, series.totalPublished)) * 100)
              );
              return (
                <button
                  key={series.seriesId}
                  type="button"
                  onClick={() => onOpenSeriesViewer?.(series, series.resumeEpisodeIndex)}
                  className="w-full text-left p-2.5 rounded-xl bg-[#11131D] hover:bg-[#171A28] border border-white/[0.07] hover:border-[#E5B857]/45 transition space-y-1.5 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-white truncate">
                      {series.seriesTitle}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#E5B857]/20 text-[#F5DA8D] text-[9.5px] font-black shrink-0 tabular-nums">
                      {series.totalPublished} ép.
                    </span>
                  </div>
                  <p className="text-[10.5px] text-[#8E95A8] truncate">
                    {series.authorName} · {series.target.title}
                  </p>
                  <div className="flex items-center justify-between gap-2 text-[10px] font-semibold">
                    <span className="text-[#F2C45A]">
                      {series.watchedCount > 0 ? `Reprendre Ép. ${resumeEpNum}` : 'Regarder Ép. 1'}
                    </span>
                    <span className="text-[#94A3B8] tabular-nums">
                      {series.watchedCount}/{series.totalPublished}
                    </span>
                  </div>
                  <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#E5B857] rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. Tendances & Hashtags en direct (cliquables pour filtrer le Fil) */}
      <section className="rounded-[22px] bg-[#0B0C12] border border-white/[0.08] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold text-white inline-flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-[#F2C45A]" aria-hidden="true" />
            <span>Sujets &amp; #Hashtags</span>
          </h3>
          {activeHashtag && (
            <button
              type="button"
              onClick={() => onSelectHashtag(null)}
              className="text-[10.5px] font-bold text-[#F2C45A] hover:underline cursor-pointer"
            >
              Effacer
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {trendingHashtags.map(({ tag, count }) => {
            const isSelected = activeHashtag?.toUpperCase() === tag.toUpperCase();
            return (
              <button
                key={tag}
                type="button"
                onClick={() => onSelectHashtag(isSelected ? null : tag)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 border transition cursor-pointer ${
                  isSelected
                    ? 'bg-[#F2C45A] border-[#FFE8A3] text-[#141008]'
                    : 'bg-[#10121A] hover:bg-[#161925] border-white/[0.07] text-[#E6E8EE]'
                }`}
              >
                <Hash className="w-3 h-3 opacity-75 shrink-0" aria-hidden="true" />
                <span>{tag.replace(/^#/, '')}</span>
                {count > 0 && (
                  <span className="text-[10px] font-mono opacity-80 tabular-nums">{count}</span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Sons du catalogue à débattre & réagir */}
      {debatedTracks.length > 0 && (
        <section className="rounded-[22px] bg-[#0B0C12] border border-white/[0.08] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-white">Sons à réagir</h3>
            {activeTrackFilterId && (
              <button
                type="button"
                onClick={() => onSelectTrackFilter(null)}
                className="text-[10.5px] font-bold text-[#F2C45A] hover:underline cursor-pointer"
              >
                Tous
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {debatedTracks.map(({ track, albumIndex, trackIndex, reactionsCount }) => {
              const isFiltered = activeTrackFilterId === track.id;
              const target: SocialTargetSubject = {
                kind: 'TRACK',
                trackId: track.id,
                entityName: track.artist,
                title: track.title,
                subtitle: track.artist,
                genre: track.category,
                cover: track.cover,
                artworkType: track.artworkType,
                bpm: track.bpm,
                audioUrl: track.audioUrl,
                dropStart: track.dropStart,
                dropDuration: track.dropDuration,
              };

              return (
                <div
                  key={track.id}
                  className={`rounded-2xl p-2 border transition flex items-center gap-2.5 ${
                    isFiltered
                      ? 'bg-[#F2C45A]/10 border-[#F2C45A]/50'
                      : 'bg-[#10121A] border-white/[0.05] hover:border-white/[0.12]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onPlaySpecificTrack(albumIndex, trackIndex)}
                    aria-label={`Écouter ${track.title}`}
                    className="relative w-10 h-10 rounded-lg overflow-hidden border border-white/10 shrink-0 group cursor-pointer"
                  >
                    <CoverArtwork
                      artworkType={track.artworkType}
                      coverUrl={track.cover}
                      title={track.title}
                      artist={track.artist}
                    />
                    <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                      <Play className="w-3.5 h-3.5 text-white fill-current ml-0.5" />
                    </span>
                  </button>

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() =>
                        onSelectTrackFilter(isFiltered ? null : track.id)
                      }
                      className="block max-w-full truncate text-left text-xs font-bold text-white hover:text-[#F2C45A] cursor-pointer"
                    >
                      {track.title}
                    </button>
                    <p className="text-[10.5px] text-[#8E95A8] truncate tabular-nums">
                      {track.artist} · {formatCompactPlays(track.realPlays || 0)} écoutes
                      {reactionsCount > 0 ? ` · ${reactionsCount} réact` : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenCameraStudio('DROP_MUSIC_30S', target)}
                    aria-label={`Filmer un Réact 1080×1080 sur ${track.title}`}
                    title="Réact 1080×1080"
                    className="w-8 h-8 rounded-full bg-[#13100B] hover:bg-[#1E180F] border border-[#E5B857]/60 flex items-center justify-center text-[#DE1B34] shrink-0 cursor-pointer transition"
                  >
                    <Video className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. Top Éclaireurs réels & Transparence du Fil */}
      <section className="rounded-[22px] bg-[#0B0C12] border border-white/[0.08] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold text-white inline-flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-[#F2C45A]" aria-hidden="true" />
            <span>Éclaireurs actifs</span>
          </h3>
          {onOpenScoutsRankings && (
            <button
              type="button"
              onClick={onOpenScoutsRankings}
              className="text-[10.5px] font-bold text-[#F2C45A] hover:underline cursor-pointer"
            >
              Classement
            </button>
          )}
        </div>

        {activeScouts.length === 0 ? (
          <p className="text-[11px] text-[#8E95A8] leading-relaxed">
            Aucun compteur gonflé : publiez le premier avis ou Réact 1080×1080 pour apparaître en tête des Éclaireurs DROP.
          </p>
        ) : (
          <div className="space-y-2">
            {activeScouts.map((scout, index) => (
              <button
                key={scout.id}
                type="button"
                onClick={() => onOpenUserProfile(scout.id)}
                className="w-full rounded-xl bg-[#10121A] hover:bg-[#161925] border border-white/[0.05] px-2.5 py-2 flex items-center justify-between gap-2 text-left transition cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-5 text-[11px] font-mono font-bold text-[#F2C45A] shrink-0">
                    #{index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{scout.name}</p>
                    <p className="text-[10px] text-[#7D8498] truncate">{scout.handle}</p>
                  </div>
                </div>
                <span className="text-[10.5px] font-mono font-bold text-[#C9CED9] shrink-0 tabular-nums">
                  {scout.postsCount} post{scout.postsCount > 1 ? 's' : ''}
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2">
          <span className="text-[10.5px] text-[#8E95A8] inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>Fil 100 % humain • Zéro bot</span>
          </span>
          <button
            type="button"
            onClick={onOpenTasteModal}
            className="text-[10.5px] font-bold text-[#C9CED9] hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
            <span>Goûts</span>
          </button>
        </div>
      </section>
    </aside>
  );
};
