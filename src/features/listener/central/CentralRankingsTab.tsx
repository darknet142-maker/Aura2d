import React from 'react';
import { ChevronRight, Play, Pause } from 'lucide-react';
import { CoverArtwork } from '../../../components/CoverArtwork';
import {
  RankBadgeSvg,
  CertificationBadgeSvg,
} from '../../../components/ReusableAnalyticsSheets';
import {
  ChartTimeframe,
  computeTrackExplosionScore,
  getTrackCertification,
} from '../../../utils/rankingEngine';
import { formatCompactPlays } from '../../../components/player/playerEngineHelpers';
import { ScoutsLeaderboardPanel } from '../../social-feed';
import type { ReturnTypeUseImmersivePlayerState } from '../hooks/useImmersivePlayerState';

export const CentralRankingsTab: React.FC<{ state: ReturnTypeUseImmersivePlayerState }> = ({ state }) => {
  const {
    currentTrack,
    isPlaying,
    trackRankMap,
    currentUser,
    hubTab,
    setHubTab,
    setHubGenreFilter,
    hubRankDimension,
    setHubRankDimension,
    chartTimeframe,
    setChartTimeframe,
    openUserTrackSheet,
    openUserEntitySheet,
    openUserListenerSheet,
    handlePlayOrToggleSpecificTrack,
    allTracksFlat,
    availableGenres,
    decoupledStudioRankings,
  } = state;
  return (
    <>
                  {hubTab === 'RANGS' && (
                    <div className="space-y-3.5 animate-fade-in">
                      {/* Sélecteur de Période (7j / 30j / Annuel) */}
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#07090E]/85 border border-white/10 rounded-2xl p-2.5">
                        <span className="text-xs font-bold text-white px-1">
                          Classements Officiels
                        </span>
                        <div className="flex items-center gap-1">
                          {(
                            [
                              { id: 'WEEKLY_7D', label: '7 Jours' },
                              { id: 'MONTHLY_30D', label: '30 Jours' },
                              { id: 'ANNUAL_365D', label: 'Annuel' },
                            ] as { id: ChartTimeframe; label: string }[]
                          ).map((tf) => (
                            <button
                              key={tf.id}
                              type="button"
                              onClick={() => setChartTimeframe(tf.id)}
                              className={`px-3 py-1 rounded-xl text-[11px] font-bold transition ${
                                chartTimeframe === tf.id
                                  ? 'bg-[#e11d38] text-white'
                                  : 'bg-white/5 text-[#A3A9BA] hover:text-white'
                              }`}
                            >
                              {tf.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Onglets par catégorie de classement (libellés simples pour les utilisateurs) */}
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                        {(
                          [
                            { id: 'ALL', label: 'Top Chansons' },
                            { id: 'ECLAIREURS', label: 'Top Éclaireurs' },
                            { id: 'ARTIST', label: 'Top Artistes' },
                            { id: 'BEATMAKER', label: 'Top Beatmakers' },
                            { id: 'ENGINEER', label: 'Top Ingénieurs Son' },
                            { id: 'LYRICIST', label: 'Top Auteurs' },
                            { id: 'LABEL', label: 'Top Labels' },
                            { id: 'CATEGORY', label: 'Par Genre' },
                          ] as const
                        ).map((dim) => (
                          <button
                            key={dim.id}
                            type="button"
                            onClick={() => setHubRankDimension(dim.id)}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                              hubRankDimension === dim.id
                                ? 'bg-amber-400 text-black font-bold'
                                : 'bg-white/[0.06] text-zinc-300 hover:bg-white/10'
                            }`}
                          >
                            {dim.label}
                          </button>
                        ))}
                      </div>

                      {hubRankDimension === 'ECLAIREURS' ? (
                        <ScoutsLeaderboardPanel
                          members={state.communityLeaderboard}
                          currentUserId={currentUser?.id}
                          onOpenUserProfile={openUserListenerSheet}
                        />
                      ) : hubRankDimension === 'ALL' ? (
                        <div className="space-y-2">
                          {[...allTracksFlat]
                            .map((item) => ({
                              ...item,
                              explosion: computeTrackExplosionScore(
                                item.track,
                                chartTimeframe
                              ),
                              cert: getTrackCertification(
                                item.track.realPlays,
                                item.track.gabonTerritoryPct ?? 86,
                                item.track.id
                              ),
                            }))
                            .sort(
                              (a, b) =>
                                b.explosion.explosionScore -
                                a.explosion.explosionScore
                            )
                            .map(
                              (
                                {
                                  track: t,
                                  albumIndex,
                                  trackIndex,
                                  cert,
                                },
                                idx
                              ) => {
                                const rInfo = trackRankMap[t.id] || {
                                  rank: idx + 1,
                                  delta: 0,
                                };
                                const isThisPlaying =
                                  currentTrack.id === t.id && isPlaying;
                                return (
                                  <div
                                    key={t.id}
                                    role="button"
                                    tabIndex={0}
                                    onClick={() =>
                                      handlePlayOrToggleSpecificTrack(
                                        albumIndex,
                                        trackIndex
                                      )
                                    }
                                    onKeyDown={(e) => {
                                      if (
                                        e.target === e.currentTarget &&
                                        (e.key === 'Enter' || e.key === ' ')
                                      ) {
                                        e.preventDefault();
                                        handlePlayOrToggleSpecificTrack(
                                          albumIndex,
                                          trackIndex
                                        );
                                      }
                                    }}
                                    className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-[#07090E]/90 hover:bg-white/[0.08] border border-white/10 cursor-pointer transition"
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                      <RankBadgeSvg
                                        rank={idx + 1}
                                        delta={rInfo.delta}
                                      />
                                      <div className="relative w-10 h-10 rounded-xl overflow-hidden shrink-0">
                                        <CoverArtwork
                                          artworkType={t.artworkType}
                                          coverUrl={t.cover}
                                          title={t.title}
                                          artist={t.artist}
                                        />
                                        <span className="absolute inset-0 bg-[#07090E]/45 flex items-center justify-center text-white text-xs">
                                          {isThisPlaying ? (
                                            <Pause className="w-3.5 h-3.5 fill-current" />
                                          ) : (
                                            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                                          )}
                                        </span>
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openUserTrackSheet(t.id);
                                            }}
                                            className="text-xs font-bold text-white hover:text-amber-300 truncate text-left transition-colors"
                                          >
                                            {t.title}
                                          </button>
                                          <CertificationBadgeSvg
                                            cert={cert}
                                            compact
                                          />
                                        </div>
                                        <p className="text-[11px] text-[#A3A9BA] truncate flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openUserEntitySheet(t.artist, 'ARTIST');
                                            }}
                                            className="hover:text-amber-300 hover:underline truncate text-left"
                                          >
                                            {t.artist}
                                            {t.featuringArtists &&
                                            t.featuringArtists.length > 0
                                              ? ` feat. ${t.featuringArtists.join(', ')}`
                                              : ''}
                                          </button>
                                          <span className="shrink-0">
                                            • {formatCompactPlays(t.realPlays)} écoutes
                                          </span>
                                        </p>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openUserTrackSheet(t.id);
                                        }}
                                        className="w-7 h-7 rounded-lg text-[#A3A9BA] hover:text-amber-300 hover:bg-white/10 flex items-center justify-center transition"
                                        title="Ouvrir la fiche analytique"
                                        aria-label={`Ouvrir la fiche analytique de ${t.title}`}
                                      >
                                        <ChevronRight className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              }
                            )}
                        </div>
                      ) : hubRankDimension === 'CATEGORY' ? (
                        <div className="space-y-2">
                          {availableGenres.map((genre, idx) => {
                            const tracksInGenre = allTracksFlat.filter(
                              (m) => m.track.category === genre
                            );
                            const totalPlays = tracksInGenre.reduce(
                              (acc, m) => acc + m.track.realPlays,
                              0
                            );
                            return (
                              <button
                                key={genre}
                                type="button"
                                onClick={() => {
                                  setHubGenreFilter(genre);
                                  setHubTab('EXPLORER');
                                }}
                                className="w-full text-left flex items-center justify-between p-3 rounded-2xl bg-[#080A0F]/90 hover:bg-white/[0.08] border border-white/10 cursor-pointer transition"
                              >
                                <div className="flex items-center gap-3">
                                  <RankBadgeSvg rank={idx + 1} delta={0} />
                                  <div>
                                    <p className="text-xs font-bold text-[#F5F2EB]">
                                      {genre}
                                    </p>
                                    <p className="text-xs text-[#A3A9BA]">
                                      {tracksInGenre.length} titre(s) •{' '}
                                      {formatCompactPlays(totalPlays)} écoutes
                                    </p>
                                  </div>
                                </div>
                                <span className="text-xs text-amber-300 font-semibold">
                                  Explorer →
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {decoupledStudioRankings
                            .filter((ent) => ent.role === hubRankDimension)
                            .map((ent, idx) => (
                              <button
                                key={ent.key}
                                type="button"
                                onClick={() =>
                                  openUserEntitySheet(ent.name, ent.role)
                                }
                                className="w-full text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-2xl bg-[#080A0F]/90 hover:bg-white/[0.08] border border-white/10 cursor-pointer transition"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <RankBadgeSvg rank={idx + 1} delta={0} />
                                  <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-white/10">
                                    <CoverArtwork
                                      artworkType={ent.artworkType}
                                      coverUrl={ent.cover}
                                      title={ent.name}
                                      artist={ent.name}
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <p className="text-xs sm:text-sm font-bold text-white truncate">
                                        {ent.name}
                                      </p>
                                      {ent.careerCertification &&
                                        ent.careerCertification.level !==
                                          'NONE' && (
                                          <CertificationBadgeSvg
                                            cert={ent.careerCertification}
                                            compact
                                          />
                                        )}
                                      {ent.labelDivision && (
                                        <span
                                          className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                                            ent.labelDivision ===
                                            'LABEL_OFFICIEL'
                                              ? 'bg-emerald-500/20 text-emerald-300'
                                              : 'bg-amber-500/20 text-amber-300'
                                          }`}
                                        >
                                          {ent.labelDivision ===
                                          'LABEL_OFFICIEL'
                                            ? 'Label Officiel (≥3 art.)'
                                            : 'Écurie Indé (<3 art.)'}
                                        </span>
                                      )}
                                      {ent.hasEscrowDispute && (
                                        <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[9px] font-mono font-bold">
                                          Litige Séquestre
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-zinc-300 truncate mt-0.5 tabular-nums">
                                      <span className="text-amber-300 font-semibold">
                                        {formatCompactPlays(ent.totalPlays)}{' '}
                                        {ent.totalPlays === 1 ? 'écoute' : 'écoutes'}
                                      </span>{' '}
                                      • {ent.tracksCount} titre{ent.tracksCount > 1 ? 's' : ''}
                                      {ent.role === 'ARTIST' && ent.subscribersCount !== undefined
                                        ? ` • ${formatCompactPlays(ent.subscribersCount)} abonnés`
                                        : ''}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pt-1.5 sm:pt-0 border-t sm:border-t-0 border-white/10">
                                  <span className="text-xs text-[#F5F2EB] font-semibold">
                                    Détails →
                                  </span>
                                </div>
                              </button>
                            ))}
                        </div>
                      )}
                    </div>
                  )}


    </>
  );
};
