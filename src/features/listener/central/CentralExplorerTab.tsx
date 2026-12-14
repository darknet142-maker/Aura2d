import React from 'react';
import { ChevronRight, X, Plus, Play, Pause } from 'lucide-react';
import { CoverArtwork } from '../../../components/CoverArtwork';
import {
  StudioEntityRole,
  CertificationBadgeSvg,
} from '../../../components/ReusableAnalyticsSheets';
import {
  getTrackCertification,
  getAlbumCertification,
} from '../../../utils/rankingEngine';
import {
  CentralAdSlideshowBanner,
  formatCompactPlays,
} from '../../../components/player/playerEngineHelpers';
import {
  MusicIntelligenceSearchBanner,
  SmartPlaylistExplorerBar,
} from '../../music-intelligence';
import { CentralExplorerFullView } from './CentralExplorerFullView';
import { ListenerProAdsStrip } from './ListenerProAdsStrip';
import type { ReturnTypeUseImmersivePlayerState } from '../hooks/useImmersivePlayerState';

export const CentralExplorerTab: React.FC<{ state: ReturnTypeUseImmersivePlayerState }> = ({ state }) => {
  const {
    currentTrack,
    isPlaying,
    isPro,
    likedTrackIds,
    adBanners,
    adBannerSettings,
    onSelectAlbumIndex,
    setActiveModal,
    hubTab,
    setHubTab,
    centralFullPageView,
    setCentralFullPageView,
    hubGenreFilter,
    setHubGenreFilter,
    hubSearchQuery,
    setHubSearchQuery,
    showToast,
    openUserTrackSheet,
    openUserEntitySheet,
    handlePlayOrToggleSpecificTrack,
    analyticsCatalogue,
    allTracksFlat,
    availableGenres,
    decoupledStudioRankings,
    playlists,
  } = state;
  return (
    <>
                  {hubTab === 'EXPLORER' && (
                    <div className="space-y-5 animate-fade-in">
                      {centralFullPageView ? (
                        <CentralExplorerFullView state={state} />
                      ) : (
                        /* =========================================================== */
                        /* FLUX PRINCIPAL AÉRÉ « CENTRAL » (GÉOMÉTRIES ALTERNÉES)      */
                        /* =========================================================== */
                        <>
                          {/* BANNIÈRE SLIDESHOW PUBLICITAIRE HAUT + ANNONCES PRO AUDITEURS — MASQUÉES POUR PREMIUM / ADMIN */}
                          {!isPro && (
                            <>
                              <CentralAdSlideshowBanner
                                position="TOP"
                                slides={adBanners}
                                settings={adBannerSettings}
                                onSelectTrackId={(tId) => {
                                  const found = allTracksFlat.find(
                                    (m) => m.track.id === tId
                                  );
                                  if (found) {
                                    handlePlayOrToggleSpecificTrack(
                                      found.albumIndex,
                                      found.trackIndex
                                    );
                                  }
                                }}
                                onSelectAlbumId={(albId) => {
                                  const albIdx = analyticsCatalogue.findIndex(
                                    (a) => a.id === albId
                                  );
                                  if (albIdx >= 0) {
                                    onSelectAlbumIndex(albIdx, 0, false);
                                    setActiveModal('NONE');
                                  }
                                }}
                              />
                              <ListenerProAdsStrip />
                            </>
                          )}

                          {/* RECHERCHE LANGAGE NATUREL MUSIC INTELLIGENCE (Section 6.C) */}
                          <MusicIntelligenceSearchBanner
                            query={hubSearchQuery}
                            onChangeQuery={setHubSearchQuery}
                          />

                          {/* BARRE D'INTELLIGENCE MUSICALE : SMART PLAYLISTS & DJ MODE (+241) */}
                          <SmartPlaylistExplorerBar
                            entries={allTracksFlat}
                            currentTrack={currentTrack}
                            isPlaying={isPlaying}
                            onPlayTrack={handlePlayOrToggleSpecificTrack}
                            onOpenTrackDetail={openUserTrackSheet}
                          />

                          {/* 1. RANGÉE CARRÉE DÉFILANTE : CATÉGORIES MÉTIERS & GENRES */}
                          <section className="space-y-2.5">
                            <div className="flex items-center justify-between px-0.5">
                              <h3 className="text-sm font-extrabold text-[#2E2A68] tracking-tight text-balance">
                                Catégories &amp; Métiers
                              </h3>
                              <button
                                type="button"
                                onClick={() =>
                                  setCentralFullPageView({
                                    type: 'ROLE',
                                    role: 'ALL',
                                    title: 'Toutes les Catégories & Métiers',
                                    accentColor: '#f59e0b',
                                  })
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EEF0F8] hover:bg-[#E4E7F4] text-xs font-semibold text-[#3F445C] hover:text-[#08051B] transition"
                              >
                                <span>Tout voir</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="flex items-center gap-3 overflow-x-auto pb-1.5 no-scrollbar">
                              {(
                                [
                                  {
                                    id: 'ARTIST' as StudioEntityRole,
                                    title: 'Artistes & Feats',
                                    color: '#f59e0b',
                                    cover:
                                      allTracksFlat[0]?.track.cover || '',
                                    artworkType:
                                      allTracksFlat[0]?.track.artworkType,
                                  },
                                  {
                                    id: 'BEATMAKER' as StudioEntityRole,
                                    title: 'Beatmakers',
                                    color: '#10b981',
                                    cover:
                                      allTracksFlat[1]?.track.cover ||
                                      allTracksFlat[0]?.track.cover ||
                                      '',
                                    artworkType:
                                      allTracksFlat[1]?.track.artworkType,
                                  },
                                  {
                                    id: 'LYRICIST' as StudioEntityRole,
                                    title: 'Paroliers',
                                    color: '#0ea5e9',
                                    cover:
                                      allTracksFlat[2]?.track.cover ||
                                      allTracksFlat[0]?.track.cover ||
                                      '',
                                    artworkType:
                                      allTracksFlat[2]?.track.artworkType,
                                  },
                                  {
                                    id: 'ENGINEER' as StudioEntityRole,
                                    title: 'Ingés du Son',
                                    color: '#06b6d4',
                                    cover:
                                      allTracksFlat[3]?.track.cover ||
                                      allTracksFlat[0]?.track.cover ||
                                      '',
                                    artworkType:
                                      allTracksFlat[3]?.track.artworkType,
                                  },
                                  {
                                    id: 'LABEL' as StudioEntityRole,
                                    title: 'Labels',
                                    color: '#e11d38',
                                    cover:
                                      allTracksFlat[4]?.track.cover ||
                                      allTracksFlat[0]?.track.cover ||
                                      '',
                                    artworkType:
                                      allTracksFlat[4]?.track.artworkType,
                                  },
                                ] as const
                              ).map((catCard) => (
                                <div key={catCard.id} className="depth-3d-parent shrink-0 py-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCentralFullPageView({
                                        type: 'ROLE',
                                        role: catCard.id,
                                        title: catCard.title,
                                        accentColor: catCard.color,
                                      })
                                    }
                                    style={{
                                      '--card-glow': `${catCard.color}44`,
                                      '--circle-tint': `${catCard.color}25`,
                                    } as React.CSSProperties}
                                    className="depth-3d-card group relative w-32 h-32 sm:w-36 sm:h-36 aspect-square rounded-2xl overflow-hidden border border-[#D5DAEE] text-left shadow-lg cursor-pointer bg-white select-none block"
                                  >
                                    {/* Base Artwork */}
                                    <div className="absolute inset-0 group-hover:scale-105 transition-transform duration-300">
                                      <CoverArtwork
                                        artworkType={catCard.artworkType}
                                        coverUrl={catCard.cover}
                                        title={catCard.title}
                                        artist={catCard.title}
                                      />
                                    </div>
                                    <div
                                      className="absolute inset-0"
                                      style={{
                                        background: `linear-gradient(145deg, ${catCard.color}66 0%, rgba(8,10,15,0.92) 90%)`,
                                      }}
                                    />

                                    {/* Couche 1 : Vitre & Halo spéculaire 3D */}
                                    <div className="depth-3d-glass" />

                                    {/* Couche 2 : Anneaux orbitaux 3D */}
                                    <div className="depth-3d-rings">
                                      <span className="circle circle1" />
                                      <span className="circle circle2" />
                                      <span className="circle circle3" />
                                    </div>

                                    {/* Couche 4 : Bouton d'action flottant au 1er plan */}
                                    <div className="depth-3d-actions absolute top-2.5 right-2.5">
                                      <span
                                        className="w-6 h-6 rounded-full flex items-center justify-center text-black font-extrabold text-xs shadow-md"
                                        style={{ backgroundColor: catCard.color }}
                                      >
                                        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                                      </span>
                                    </div>

                                    {/* Couche 3 : Titre flottant en 3D */}
                                    <div className="depth-3d-content absolute bottom-3 left-3 right-3">
                                      <span className="text-sm sm:text-base font-extrabold text-[#08051B] leading-tight block drop-shadow">
                                        {catCard.title}
                                      </span>
                                    </div>
                                  </button>
                                </div>
                              ))}

                              {/* Cartes carrées des Genres musicaux à la suite dans le défilement */}
                              {availableGenres.map((genre, gIdx) => {
                                const genreTrack =
                                  allTracksFlat.find(
                                    (m) => m.track.category === genre
                                  )?.track || allTracksFlat[0]?.track;
                                const palette = [
                                  '#e11d38',
                                  '#f59e0b',
                                  '#10b981',
                                  '#0ea5e9',
                                  '#06b6d4',
                                ];
                                const gColor = palette[gIdx % palette.length];
                                return (
                                  <div key={genre} className="depth-3d-parent shrink-0 py-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setCentralFullPageView({
                                          type: 'GENRE',
                                          genre,
                                          title: genre,
                                          accentColor: gColor,
                                        })
                                      }
                                      style={{
                                        '--card-glow': `${gColor}44`,
                                        '--circle-tint': `${gColor}25`,
                                      } as React.CSSProperties}
                                      className="depth-3d-card group relative w-32 h-32 sm:w-36 sm:h-36 aspect-square rounded-2xl overflow-hidden border border-[#D5DAEE] text-left shadow-lg cursor-pointer bg-white select-none block"
                                    >
                                      {genreTrack && (
                                        <div className="absolute inset-0 group-hover:scale-105 transition-transform duration-300">
                                          <CoverArtwork
                                            artworkType={genreTrack.artworkType}
                                            coverUrl={genreTrack.cover}
                                            title={genre}
                                            artist={genreTrack.artist}
                                          />
                                        </div>
                                      )}
                                      <div
                                        className="absolute inset-0"
                                        style={{
                                          background: `linear-gradient(145deg, ${gColor}66 0%, rgba(8,10,15,0.92) 90%)`,
                                        }}
                                      />

                                      {/* Couche 1 : Vitre & Halo spéculaire 3D */}
                                      <div className="depth-3d-glass" />

                                      {/* Couche 2 : Anneaux orbitaux 3D */}
                                      <div className="depth-3d-rings">
                                        <span className="circle circle1" />
                                        <span className="circle circle2" />
                                        <span className="circle circle3" />
                                      </div>

                                      {/* Couche 4 : Bouton d'action flottant au 1er plan */}
                                      <div className="depth-3d-actions absolute top-2.5 right-2.5">
                                        <span
                                          className="w-6 h-6 rounded-full flex items-center justify-center text-black font-extrabold text-xs shadow-md"
                                          style={{ backgroundColor: gColor }}
                                        >
                                          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                                        </span>
                                      </div>

                                      {/* Couche 3 : Titre flottant en 3D */}
                                      <div className="depth-3d-content absolute bottom-3 left-3 right-3">
                                        <span className="text-sm sm:text-base font-extrabold text-[#08051B] leading-tight block drop-shadow">
                                          {genre}
                                        </span>
                                      </div>
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </section>

                          {/* 2. RANGÉE RECTANGULAIRE PANORAMIQUE (16:9) : DROPS EN VEDETTE */}
                          <section className="space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                              <div className="flex items-center gap-2">
                                <h3 className="text-sm font-extrabold text-[#2E2A68] tracking-tight text-balance">
                                  Drops en Vedette
                                </h3>
                                {hubGenreFilter && hubGenreFilter !== 'ALL' && (
                                  <button
                                    type="button"
                                    onClick={() => setHubGenreFilter('ALL')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E4E0FC] border border-[#5448EE]/45 text-xs font-bold text-[#08051B] hover:bg-[#D8D2FA] transition cursor-pointer"
                                    aria-label={`Réinitialiser le filtre de genre ${hubGenreFilter}`}
                                  >
                                    <span>{hubGenreFilter}</span>
                                    <X className="w-3 h-3" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setCentralFullPageView({
                                    type: 'DROPS',
                                    title: 'Tous les Drops en Vedette',
                                    accentColor: '#DE1B34',
                                  })
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EEF0F8] hover:bg-[#E4E7F4] text-xs font-semibold text-[#5E6582] hover:text-[#08051B] transition"
                              >
                                <span>Tout voir</span>
                                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>

                            <div className="flex items-center gap-3.5 overflow-x-auto pb-1.5 no-scrollbar">
                              {(hubGenreFilter && hubGenreFilter !== 'ALL'
                                ? allTracksFlat.filter(({ track }) => track.category === hubGenreFilter)
                                : allTracksFlat
                              ).map(
                                ({ track: t, albumIndex, trackIndex }, idx) => {
                                  const isThisPlaying =
                                    currentTrack.id === t.id && isPlaying;
                                  const tCert = getTrackCertification(
                                    t.realPlays
                                  );
                                  const accentColors = [
                                    '#DE1B34',
                                    '#F59E0B',
                                    '#38BDF8',
                                    '#10B981',
                                    '#06B6D4',
                                  ];
                                  const cardColor =
                                    t.ambientPrimary ||
                                    accentColors[idx % accentColors.length];

                                  return (
                                    <div key={t.id} className="depth-3d-parent shrink-0 py-2">
                                      <div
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
                                        style={{
                                          '--card-glow': `${cardColor}44`,
                                          '--circle-tint': `${cardColor}25`,
                                        } as React.CSSProperties}
                                        className="depth-3d-card group relative w-64 sm:w-72 aspect-[16/9] rounded-2xl overflow-hidden border border-[#D5DAEE] text-left cursor-pointer shadow-xl bg-white select-none"
                                      >
                                        <div className="absolute inset-0 group-hover:scale-105 transition-transform duration-300">
                                          <CoverArtwork
                                            artworkType={t.artworkType}
                                            coverUrl={t.cover}
                                            title={t.title}
                                            artist={t.artist}
                                          />
                                        </div>
                                        <div
                                          className="absolute inset-0"
                                          style={{
                                            background: `linear-gradient(to top, rgba(8,10,15,0.94) 14%, ${cardColor}55 58%, rgba(8,10,15,0.2) 100%)`,
                                          }}
                                        />

                                        {/* Couche 1 : Vitre & Halo spéculaire 3D */}
                                        <div className="depth-3d-glass" />

                                        {/* Couche 2 : Anneaux orbitaux 3D */}
                                        <div className="depth-3d-rings">
                                          <span className="circle circle1" />
                                          <span className="circle circle2" />
                                          <span className="circle circle3" />
                                        </div>

                                        {/* Couche 4 : Badges & Bouton Play au 1er plan */}
                                        <div className="depth-3d-actions absolute top-2.5 left-3 right-3 flex items-center justify-between">
                                          <CertificationBadgeSvg
                                            cert={tCert}
                                            compact
                                            entityTitle={t.title}
                                            entityArtist={t.artist}
                                            playsCount={t.realPlays}
                                          />
                                          <span className="w-8 h-8 rounded-full bg-[#e11d38] text-[#08051B] flex items-center justify-center font-bold text-xs shadow-lg">
                                            {isThisPlaying ? (
                                              <Pause className="w-4 h-4 fill-current" />
                                            ) : (
                                              <Play className="w-4 h-4 fill-current ml-0.5" />
                                            )}
                                          </span>
                                        </div>

                                        {/* Couche 3 : Titre & artiste cliquables directement */}
                                        <div className="depth-3d-content absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-2">
                                          <div className="min-w-0 flex-1">
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                openUserTrackSheet(t.id);
                                              }}
                                              className="text-sm sm:text-base font-extrabold text-[#08051B] hover:text-[#B45309] truncate drop-shadow block max-w-full text-left transition-colors"
                                            >
                                              {t.title}
                                            </button>
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                openUserEntitySheet(t.artist, 'ARTIST');
                                              }}
                                              className="text-xs font-bold text-[#B45309] hover:underline truncate block max-w-full text-left"
                                            >
                                              {t.artist}
                                            </button>
                                          </div>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openUserTrackSheet(t.id);
                                            }}
                                            className="px-2 py-1 rounded-lg bg-[#08051B]/55 hover:bg-amber-400 hover:text-[#080A0F] border border-[#CBD0E4] text-[10px] font-bold text-white shrink-0 transition"
                                          >
                                            Fiche
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                }
                              )}
                            </div>
                          </section>

                          {/* 2-BIS. RANGÉE SPÉCIALE : BEATS & INSTRUMENTALES TÉLÉCHARGEABLES */}
                          {allTracksFlat.some(
                            ({ track }) =>
                              track.isInstrumental ||
                              track.category === 'Beats & Instrumentales'
                          ) && (
                            <section className="space-y-2.5">
                              <div className="flex items-center justify-between px-0.5">
                                <div className="flex items-center gap-2">
                                  <h3 className="text-sm font-extrabold text-[#0284C7] tracking-tight text-balance">
                                    Beats &amp; Instrumentales
                                  </h3>
                                  <span className="px-2 py-0.5 rounded-full bg-[#ECFAFE] border border-cyan-400/35 text-[#0284C7] text-[9px] font-mono font-bold">
                                    Téléchargement Direct
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCentralFullPageView({
                                      type: 'GENRE',
                                      genre: 'Beats & Instrumentales',
                                      title: 'Beats & Instrumentales',
                                      accentColor: '#06b6d4',
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-full bg-[#ECFAFE] hover:bg-cyan-400 hover:text-black text-[11px] font-bold text-[#0284C7] transition"
                                >
                                  + Voir tous les Beats
                                </button>
                              </div>

                              <div className="flex items-center gap-3.5 overflow-x-auto pb-1.5 no-scrollbar">
                                {allTracksFlat
                                  .filter(
                                    ({ track }) =>
                                      track.isInstrumental ||
                                      track.category ===
                                        'Beats & Instrumentales'
                                  )
                                  .map(({ track: t, albumIndex, trackIndex }) => {
                                    const isThisPlaying =
                                      currentTrack.id === t.id && isPlaying;
                                    return (
                                      <div key={t.id} className="depth-3d-parent shrink-0 py-2">
                                        <div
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
                                          style={{
                                            '--card-glow': 'rgba(6, 182, 212, 0.4)',
                                            '--circle-tint': 'rgba(6, 182, 212, 0.2)',
                                          } as React.CSSProperties}
                                          className="depth-3d-card group relative w-64 sm:w-72 rounded-2xl overflow-hidden border border-cyan-400/35 hover:border-cyan-300 bg-zinc-900/90 p-3 cursor-pointer shadow-xl flex flex-col justify-between gap-2.5 select-none"
                                        >
                                          {/* Couche 1 : Vitre & Halo spéculaire 3D */}
                                          <div className="depth-3d-glass" />

                                          {/* Couche 2 : Anneaux orbitaux 3D */}
                                          <div className="depth-3d-rings">
                                            <span className="circle circle1" />
                                            <span className="circle circle2" />
                                            <span className="circle circle3" />
                                          </div>

                                          {/* Couche 3 : Contenu & métadonnées */}
                                          <div className="depth-3d-content flex items-center gap-3">
                                            <div className="relative w-14 h-14 rounded-xl overflow-hidden border border-[#D5DAEE] shrink-0">
                                              <CoverArtwork
                                                artworkType={t.artworkType}
                                                coverUrl={t.cover}
                                                title={t.title}
                                                artist={t.artist}
                                              />
                                              <span className="absolute inset-0 bg-[#EEF0F8]/45 flex items-center justify-center text-[#08051B] font-bold text-xs">
                                                {isThisPlaying ? (
                                                  <Pause className="w-4 h-4 fill-current" />
                                                ) : (
                                                  <Play className="w-4 h-4 fill-current ml-0.5" />
                                                )}
                                              </span>
                                            </div>
                                            <div className="min-w-0 flex-1">
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  openUserTrackSheet(t.id);
                                                }}
                                                className="text-xs sm:text-sm font-extrabold text-[#08051B] hover:text-[#B45309] truncate block max-w-full text-left transition-colors"
                                              >
                                                {t.title}
                                              </button>
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  openUserEntitySheet(
                                                    t.beatmakerName || t.artist,
                                                    'BEATMAKER'
                                                  );
                                                }}
                                                className="text-[11px] text-[#0284C7] hover:underline font-bold truncate block max-w-full text-left"
                                              >
                                                Prod. {t.beatmakerName || t.artist}
                                              </button>
                                              <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                                                <span className="px-1.5 py-0.5 rounded bg-[#ECFAFE] text-[#0284C7] text-[9px] font-mono font-bold">
                                                  {t.bpm || 120} BPM
                                                </span>
                                                {t.musicalKey && (
                                                  <span className="px-1.5 py-0.5 rounded bg-[#EEF0F8] text-[#3F445C] text-[9px] font-mono font-bold">
                                                    {t.musicalKey}
                                                  </span>
                                                )}
                                                <span className="text-[9px] font-mono text-[#0F766E]/90 truncate">
                                                  {t.dropContentId}
                                                </span>
                                              </div>
                                            </div>
                                          </div>

                                          {/* Couche 4 : Boutons d'actions au 1er plan */}
                                          <div className="depth-3d-actions flex items-center gap-2 pt-1 border-t border-[#E2E5F1]">
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                openUserTrackSheet(t.id);
                                                showToast(
                                                  `Beat « ${t.title} » protégé DRP2 : écoute in-app & Coffre PRO`,
                                                  'bg-emerald-400'
                                                );
                                              }}
                                              className="flex-1 py-1.5 px-3 rounded-xl bg-[#E9FBF7] hover:bg-emerald-500/30 border border-[#0D9488]/30 text-[#0F766E] font-bold text-[11px] flex items-center justify-center gap-1.5 transition"
                                            >
                                              <span>Beat Protégé DRP2</span>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                openUserTrackSheet(t.id);
                                              }}
                                              className="px-2.5 py-1.5 rounded-xl bg-[#EEF0F8] hover:bg-[#E4E7F4] text-[10px] font-bold text-[#08051B] transition"
                                            >
                                              Fiche
                                            </button>
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                              </div>
                            </section>
                          )}

                          {/* 3. RANGÉE CIRCULAIRE : ARTISTES & TALENTS */}
                          <section className="space-y-2.5">
                            <div className="flex items-center justify-between px-0.5">
                              <h3 className="text-sm font-extrabold text-[#2E2A68] tracking-tight">
                                Artistes &amp; Talents
                              </h3>
                              <button
                                type="button"
                                onClick={() =>
                                  setCentralFullPageView({
                                    type: 'ARTISTS_CIRCLES',
                                    title: 'Tous les Artistes & Talents',
                                    accentColor: '#f59e0b',
                                  })
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EEF0F8] hover:bg-[#E4E7F4] text-xs font-semibold text-[#3F445C] hover:text-[#08051B] transition"
                              >
                                <span>Tout voir</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="flex items-center gap-4 overflow-x-auto pb-1.5 no-scrollbar">
                              {decoupledStudioRankings
                                .filter((ent) => ent.role === 'ARTIST')
                                .map((ent, idx) => {
                                  const ringColors = [
                                    'border-amber-400',
                                    'border-[#e11d38]',
                                    'border-emerald-400',
                                    'border-sky-400',
                                    'border-cyan-400',
                                  ];
                                  return (
                                    <button
                                      key={ent.key}
                                      type="button"
                                      onClick={() =>
                                        openUserEntitySheet(ent.name, 'ARTIST')
                                      }
                                      className="flex flex-col items-center gap-1.5 shrink-0 w-24 group"
                                    >
                                      <div
                                        className={`relative w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden border-2 transition-transform group-hover:scale-105 ${
                                          ringColors[idx % ringColors.length]
                                        }`}
                                      >
                                        <CoverArtwork
                                          artworkType={ent.artworkType}
                                          coverUrl={ent.cover}
                                          title={ent.name}
                                          artist={ent.name}
                                        />
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                                      </div>
                                      <span className="text-xs font-extrabold text-[#08051B] truncate max-w-full">
                                        {ent.name}
                                      </span>
                                      <span className="text-[10.5px] font-mono text-[#5E6582] truncate max-w-full tabular-nums">
                                        {formatCompactPlays(ent.totalPlays)}{' '}
                                        {ent.totalPlays === 1 ? 'écoute' : 'écoutes'}
                                      </span>
                                    </button>
                                  );
                                })}
                            </div>
                          </section>

                          {/* 4. RANGÉE CARRÉE COLORÉE : MES PLAYLISTS & FAVORIS */}
                          <section className="space-y-2.5">
                            <div className="flex items-center justify-between px-0.5">
                              <h3 className="text-sm font-extrabold text-[#2E2A68] tracking-tight">
                                Mes Playlists &amp; Favoris
                              </h3>
                              <button
                                type="button"
                                onClick={() => setHubTab('PROFIL')}
                                className="px-2.5 py-1 rounded-full bg-[#EEF0F8] hover:bg-emerald-400 hover:text-black text-[11px] font-bold text-[#0F766E] transition"
                              >
                                + Gérer dans Mon Profil
                              </button>
                            </div>

                            <div className="flex items-center gap-3 overflow-x-auto pb-1.5 no-scrollbar">
                              {/* Carte Carrée Spéciale : Mes Likes ♥ */}
                              <button
                                type="button"
                                onClick={() => setHubTab('PROFIL')}
                                className="group relative w-32 h-32 sm:w-36 sm:h-36 aspect-square rounded-2xl overflow-hidden border border-[#FF4775]/40 shrink-0 text-left transition-transform active:scale-95 shadow-lg"
                                style={{
                                  background:
                                    'linear-gradient(135deg, #e11d38 0%, #4c0519 100%)',
                                }}
                              >
                                <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-[#DCE0F2] text-[#08051B] flex items-center justify-center text-xs font-bold">
                                  ♥
                                </span>
                                <div className="absolute bottom-3 left-3 right-3">
                                  <span className="text-sm sm:text-base font-extrabold text-[#08051B] block leading-tight">
                                    Mes Likes
                                  </span>
                                  <span className="text-[11px] text-rose-100/90 font-mono">
                                    {
                                      Object.values(likedTrackIds).filter(
                                        Boolean
                                      ).length
                                    }{' '}
                                    titres
                                  </span>
                                </div>
                              </button>

                              {/* Cartes Carrées des Playlists de l'utilisateur */}
                              {playlists.map((pl) => {
                                const firstMatch = allTracksFlat.find((m) =>
                                  pl.trackIds.includes(m.track.id)
                                );
                                return (
                                  <button
                                    key={pl.id}
                                    type="button"
                                    onClick={() => {
                                      if (firstMatch) {
                                        handlePlayOrToggleSpecificTrack(
                                          firstMatch.albumIndex,
                                          firstMatch.trackIndex
                                        );
                                      } else {
                                        setHubTab('PROFIL');
                                      }
                                    }}
                                    className="group relative w-32 h-32 sm:w-36 sm:h-36 aspect-square rounded-2xl overflow-hidden border border-[#D5DAEE] hover:border-amber-400 shrink-0 text-left transition-transform active:scale-95 shadow-lg"
                                    style={{
                                      background: `linear-gradient(135deg, ${
                                        pl.colorTheme || '#f59e0b'
                                      } 0%, #090b10 95%)`,
                                    }}
                                  >
                                    {firstMatch && (
                                      <div className="absolute inset-0 opacity-65 group-hover:scale-110 transition-transform duration-300">
                                        <CoverArtwork
                                          artworkType={
                                            firstMatch.track.artworkType
                                          }
                                          coverUrl={firstMatch.track.cover}
                                          title={pl.name}
                                          artist={firstMatch.track.artist}
                                        />
                                      </div>
                                    )}
                                    <div
                                      className="absolute inset-0"
                                      style={{
                                        background: `linear-gradient(to top, rgba(0,0,0,0.9) 12%, ${
                                          pl.colorTheme || '#f59e0b'
                                        }55 55%, rgba(0,0,0,0.2) 100%)`,
                                      }}
                                    />
                                    <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-amber-400 text-black flex items-center justify-center text-xs font-bold shadow">
                                      <Play className="w-3 h-3 fill-current ml-0.5" />
                                    </span>
                                    <div className="absolute bottom-3 left-3 right-3">
                                      <span className="text-sm font-extrabold text-[#08051B] truncate block drop-shadow">
                                        {pl.name}
                                      </span>
                                      <span className="text-[10px] text-[#08051B]/80 font-mono">
                                        {pl.trackIds.length} titre
                                        {pl.trackIds.length > 1 ? 's' : ''}
                                      </span>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </section>

                          {/* 5. RANGÉE PROJETS & ALBUMS EN CARTES COLORÉES */}
                          <section className="space-y-2.5">
                            <div className="flex items-center justify-between px-0.5">
                              <h3 className="text-sm font-extrabold text-[#2E2A68] tracking-tight">
                                Projets &amp; Albums
                              </h3>
                              <button
                                type="button"
                                onClick={() =>
                                  setCentralFullPageView({
                                    type: 'ALBUMS',
                                    title: 'Tous les Projets & Albums',
                                    accentColor: '#06b6d4',
                                  })
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EEF0F8] hover:bg-[#E4E7F4] text-xs font-semibold text-[#3F445C] hover:text-[#08051B] transition"
                              >
                                <span>Tout voir</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                              {analyticsCatalogue.map((alb, aIdx) => {
                                const firstTrack = alb.tracks[0];
                                const albPlays = alb.tracks.reduce(
                                  (acc, t) => acc + t.realPlays,
                                  0
                                );
                                const albCert = getAlbumCertification(albPlays);
                                return (
                                  <div
                                    key={alb.id}
                                    role="button"
                                    tabIndex={0}
                                    onClick={() =>
                                      handlePlayOrToggleSpecificTrack(aIdx, 0)
                                    }
                                    onKeyDown={(e) => {
                                      if (
                                        e.target === e.currentTarget &&
                                        (e.key === 'Enter' || e.key === ' ')
                                      ) {
                                        e.preventDefault();
                                        handlePlayOrToggleSpecificTrack(aIdx, 0);
                                      }
                                    }}
                                    className="group relative aspect-square rounded-2xl overflow-hidden border border-[#D5DAEE] hover:border-amber-400 cursor-pointer transition-transform active:scale-[0.98] shadow-lg"
                                  >
                                    <div className="absolute inset-0 group-hover:scale-105 transition-transform duration-300">
                                      <CoverArtwork
                                        artworkType={firstTrack.artworkType}
                                        coverUrl={firstTrack.cover}
                                        title={alb.albumTitle}
                                        artist={alb.artist}
                                      />
                                    </div>
                                    <div className="absolute inset-0 bg-gradient-to-t from-[#07090E]/92 via-[#07090E]/35 to-black/10" />
                                    <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between">
                                      <CertificationBadgeSvg
                                        cert={albCert}
                                        compact
                                        entityTitle={alb.albumTitle}
                                        entityArtist={alb.artist}
                                        playsCount={albPlays}
                                      />
                                      <span className="w-7 h-7 rounded-full bg-amber-400 text-black flex items-center justify-center text-xs font-bold shadow">
                                        <Play className="w-3 h-3 fill-current ml-0.5" />
                                      </span>
                                    </div>
                                    <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-1.5">
                                      <div className="min-w-0 flex-1">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            openUserTrackSheet(firstTrack.id);
                                          }}
                                          className="text-sm font-extrabold text-[#08051B] hover:text-[#B45309] truncate drop-shadow block max-w-full text-left transition-colors"
                                        >
                                          {alb.albumTitle}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            openUserEntitySheet(alb.artist, 'ARTIST');
                                          }}
                                          className="text-xs text-[#B45309] hover:underline font-semibold truncate block max-w-full text-left"
                                        >
                                          {alb.artist}
                                        </button>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openUserTrackSheet(firstTrack.id);
                                        }}
                                        className="px-2 py-1 rounded-lg bg-[#08051B]/55 hover:bg-amber-400 hover:text-[#080A0F] border border-[#CBD0E4] text-[10px] font-bold text-white shrink-0 transition"
                                      >
                                        Album
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </section>

                          {/* BANNIÈRE SLIDESHOW PUBLICITAIRE BAS — MASQUÉE POUR PREMIUM / ADMIN */}
                          {!isPro && (
                            <CentralAdSlideshowBanner
                              position="BOTTOM"
                              slides={adBanners}
                              settings={adBannerSettings}
                              onSelectTrackId={(tId) => {
                                const found = allTracksFlat.find(
                                  (m) => m.track.id === tId
                                );
                                if (found) {
                                  handlePlayOrToggleSpecificTrack(
                                    found.albumIndex,
                                    found.trackIndex
                                  );
                                }
                              }}
                              onSelectAlbumId={(albId) => {
                                const albIdx = analyticsCatalogue.findIndex(
                                  (a) => a.id === albId
                                );
                                if (albIdx >= 0) {
                                  onSelectAlbumIndex(albIdx, 0, false);
                                  setActiveModal('NONE');
                                }
                              }}
                            />
                          )}
                        </>
                      )}
                    </div>
                  )}


    </>
  );
};
