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
                              <h3 className="text-sm font-extrabold text-[#4C22B8] tracking-tight text-balance">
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
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EFEAFF] hover:bg-[#E2D6FF] text-xs font-bold text-[#4C1D95] transition cursor-pointer"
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
                                    subtitle: 'ARTISTES & FEATS',
                                    monogram: 'AR',
                                    color: '#F59E0B',
                                    gradient: 'linear-gradient(145deg, #FBBF24 0%, #D97706 54%, #92400E 100%)',
                                    cover: allTracksFlat[0]?.track.cover || '',
                                    artworkType: allTracksFlat[0]?.track.artworkType,
                                  },
                                  {
                                    id: 'BEATMAKER' as StudioEntityRole,
                                    title: 'Beatmakers',
                                    subtitle: 'BEATMAKERS',
                                    monogram: 'BE',
                                    color: '#10B981',
                                    gradient: 'linear-gradient(145deg, #34D399 0%, #059669 54%, #065F46 100%)',
                                    cover:
                                      allTracksFlat[1]?.track.cover ||
                                      allTracksFlat[0]?.track.cover ||
                                      '',
                                    artworkType: allTracksFlat[1]?.track.artworkType,
                                  },
                                  {
                                    id: 'LYRICIST' as StudioEntityRole,
                                    title: 'Paroliers',
                                    subtitle: 'PAROLIERS',
                                    monogram: 'PA',
                                    color: '#2563EB',
                                    gradient: 'linear-gradient(145deg, #3B82F6 0%, #1D4ED8 54%, #1E3A8A 100%)',
                                    cover:
                                      allTracksFlat[2]?.track.cover ||
                                      allTracksFlat[0]?.track.cover ||
                                      '',
                                    artworkType: allTracksFlat[2]?.track.artworkType,
                                  },
                                  {
                                    id: 'ENGINEER' as StudioEntityRole,
                                    title: 'Ingés du Son',
                                    subtitle: 'INGÉS DU SON',
                                    monogram: 'IN',
                                    color: '#06B6D4',
                                    gradient: 'linear-gradient(145deg, #22D3EE 0%, #0284C7 54%, #0C4A6E 100%)',
                                    cover:
                                      allTracksFlat[3]?.track.cover ||
                                      allTracksFlat[0]?.track.cover ||
                                      '',
                                    artworkType: allTracksFlat[3]?.track.artworkType,
                                  },
                                  {
                                    id: 'LABEL' as StudioEntityRole,
                                    title: 'Labels',
                                    subtitle: 'LABELS',
                                    monogram: 'LA',
                                    color: '#EC4899',
                                    gradient: 'linear-gradient(145deg, #F472B6 0%, #DB2777 54%, #831843 100%)',
                                    cover:
                                      allTracksFlat[4]?.track.cover ||
                                      allTracksFlat[0]?.track.cover ||
                                      '',
                                    artworkType: allTracksFlat[4]?.track.artworkType,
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
                                      '--card-glow': `${catCard.color}55`,
                                      '--circle-tint': `${catCard.color}30`,
                                    } as React.CSSProperties}
                                    className="depth-3d-card group relative w-32 h-36 sm:w-36 sm:h-40 rounded-2xl overflow-hidden border border-white/80 text-left shadow-[0_14px_28px_-10px_rgba(18,10,46,0.28)] cursor-pointer select-none block"
                                  >
                                    {/* Base Artwork subtile sous le dégradé bijou éclatant */}
                                    <div className="absolute inset-0 opacity-30 mix-blend-luminosity group-hover:scale-105 transition-transform duration-300">
                                      <CoverArtwork
                                        artworkType={catCard.artworkType}
                                        coverUrl={catCard.cover}
                                        title={catCard.title}
                                        artist={catCard.title}
                                      />
                                    </div>
                                    <div
                                      className="absolute inset-0"
                                      style={{ background: catCard.gradient }}
                                    />

                                    {/* Couche 1 : Vitre & Halo spéculaire 3D */}
                                    <div className="depth-3d-glass" />

                                    {/* Couche 2 : Anneaux orbitaux 3D */}
                                    <div className="depth-3d-rings">
                                      <span className="circle circle1" />
                                      <span className="circle circle2" />
                                      <span className="circle circle3" />
                                    </div>

                                    {/* Couche 4 : Pastille catégorie + Bouton + au 1er plan */}
                                    <div
                                      data-preserve-light="true"
                                      className="depth-3d-actions absolute top-2 inset-x-2 flex items-center justify-between gap-1"
                                    >
                                      <span className="px-2 py-0.5 rounded-full bg-white/90 text-[#120A2E] text-[8.5px] font-extrabold tracking-wide uppercase truncate shadow-sm">
                                        DROP PRO
                                      </span>
                                      <span
                                        className="w-6 h-6 rounded-full bg-white/95 flex items-center justify-center font-extrabold text-xs shadow-sm shrink-0"
                                        style={{ color: catCard.color }}
                                      >
                                        <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
                                      </span>
                                    </div>

                                    {/* Médaillon monogramme blanc pur centré */}
                                    <div
                                      data-preserve-light="true"
                                      className="relative z-10 flex items-center justify-center pt-9 pb-2"
                                    >
                                      <span className="w-11 h-11 rounded-full bg-white text-[#120A2E] text-sm font-black tracking-tight flex items-center justify-center shadow-[0_8px_18px_rgba(0,0,0,0.22)]">
                                        {catCard.monogram}
                                      </span>
                                    </div>

                                    {/* Couche 3 : Cartouche blanc net en bas (contraste 18:1) */}
                                    <div
                                      data-preserve-light="true"
                                      className="depth-3d-content absolute bottom-2 inset-x-2"
                                    >
                                      <div className="rounded-xl bg-white/95 backdrop-blur-sm px-2.5 py-1.5 text-center shadow-sm">
                                        <span className="text-[12px] sm:text-[12.5px] font-extrabold text-[#120A2E] leading-tight block truncate">
                                          {catCard.title}
                                        </span>
                                        <span className="text-[8.5px] font-bold tracking-wider text-[#584E82] block truncate uppercase">
                                          {catCard.subtitle}
                                        </span>
                                      </div>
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
                                      className="depth-3d-card group relative w-32 h-32 sm:w-36 sm:h-36 aspect-square rounded-2xl overflow-hidden border border-[#DBD2FA] text-left shadow-lg cursor-pointer bg-white select-none block"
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

                                      {/* Couche 3 : Titre flottant en 3D (blanc net sur voile sombre) */}
                                      <div className="depth-3d-content absolute bottom-3 left-3 right-3">
                                        <span className="text-sm sm:text-base font-extrabold text-white leading-tight block drop-shadow-sm">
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
                                <h3 className="text-sm font-extrabold text-[#4C22B8] tracking-tight text-balance">
                                  Drops en Vedette
                                </h3>
                                {hubGenreFilter && hubGenreFilter !== 'ALL' && (
                                  <button
                                    type="button"
                                    onClick={() => setHubGenreFilter('ALL')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E6DCFF] border border-[#681BFF]/45 text-xs font-bold text-[#120A2E] hover:bg-[#D8D2FA] transition cursor-pointer"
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
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EFEAFF] hover:bg-[#E2D6FF] text-xs font-bold text-[#4C1D95] transition cursor-pointer"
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
                                    '#681BFF',
                                    '#F59E0B',
                                    '#0EA5E9',
                                    '#10B981',
                                    '#EC4899',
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
                                          '--card-glow': `${cardColor}55`,
                                          '--circle-tint': `${cardColor}28`,
                                        } as React.CSSProperties}
                                        className="depth-3d-card group relative w-64 sm:w-72 aspect-[16/9] rounded-2xl overflow-hidden border border-white/80 text-left cursor-pointer shadow-[0_14px_30px_-10px_rgba(18,10,46,0.28)] bg-[#120A2E] select-none"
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
                                            background: `linear-gradient(to top, rgba(18,10,46,0.92) 12%, ${cardColor}44 58%, rgba(18,10,46,0.16) 100%)`,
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
                                          <span className="w-8 h-8 rounded-full bg-[linear-gradient(135deg,#8B3DFF_0%,#681BFF_100%)] text-white flex items-center justify-center font-bold text-xs shadow-lg">
                                            {isThisPlaying ? (
                                              <Pause className="w-4 h-4 fill-current" />
                                            ) : (
                                              <Play className="w-4 h-4 fill-current ml-0.5" />
                                            )}
                                          </span>
                                        </div>

                                        {/* Couche 3 : Titre & artiste blancs éclatants sur voile sombre de pochette */}
                                        <div className="depth-3d-content absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-2">
                                          <div className="min-w-0 flex-1">
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                openUserTrackSheet(t.id);
                                              }}
                                              className="text-sm sm:text-base font-extrabold text-white hover:text-[#FFE09E] truncate drop-shadow block max-w-full text-left transition-colors"
                                            >
                                              {t.title}
                                            </button>
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                openUserEntitySheet(t.artist, 'ARTIST');
                                              }}
                                              className="text-xs font-bold text-[#FFE09E] hover:underline truncate block max-w-full text-left"
                                            >
                                              {t.artist}
                                            </button>
                                          </div>
                                          <button
                                            type="button"
                                            data-preserve-light="true"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openUserTrackSheet(t.id);
                                            }}
                                            className="px-2.5 py-1 rounded-full bg-white/90 hover:bg-[#FFE09E] text-[10px] font-extrabold text-[#120A2E] shrink-0 transition shadow-sm"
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
                                  <h3 className="text-sm font-extrabold text-[#120A2E] tracking-tight text-balance">
                                    Beats &amp; Instrumentales
                                  </h3>
                                  <span className="px-2 py-0.5 rounded-full bg-[#E6FAFF] border border-cyan-400/45 text-[#0284C7] text-[10px] font-bold">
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
                                      accentColor: '#0284C7',
                                    })
                                  }
                                  className="px-3 py-1 rounded-full bg-[#E6FAFF] hover:bg-[#0284C7] hover:text-white text-[11px] font-bold text-[#0284C7] transition"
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
                                            '--card-glow': 'rgba(2, 132, 199, 0.25)',
                                            '--circle-tint': 'rgba(6, 182, 212, 0.14)',
                                          } as React.CSSProperties}
                                          className="depth-3d-card group relative w-64 sm:w-72 rounded-2xl overflow-hidden border border-[#BAE6FD] hover:border-[#0284C7] bg-white/95 p-3 cursor-pointer shadow-[0_8px_22px_rgba(2,132,199,0.1)] flex flex-col justify-between gap-2.5 select-none"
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
                                            <div className="relative w-14 h-14 rounded-xl overflow-hidden border border-[#BAE6FD] shrink-0">
                                              <CoverArtwork
                                                artworkType={t.artworkType}
                                                coverUrl={t.cover}
                                                title={t.title}
                                                artist={t.artist}
                                              />
                                              <span className="absolute inset-0 bg-[#120A2E]/35 group-hover:bg-[#681BFF]/75 flex items-center justify-center text-white font-bold text-xs transition-colors">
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
                                                className="text-xs sm:text-sm font-extrabold text-[#120A2E] hover:text-[#681BFF] truncate block max-w-full text-left transition-colors"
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
                                                <span className="px-1.5 py-0.5 rounded bg-[#E6FAFF] text-[#0284C7] text-[9px] font-mono font-bold">
                                                  {t.bpm || 120} BPM
                                                </span>
                                                {t.musicalKey && (
                                                  <span className="px-1.5 py-0.5 rounded bg-[#F1ECFF] text-[#4C22B8] text-[9px] font-mono font-bold">
                                                    {t.musicalKey}
                                                  </span>
                                                )}
                                                <span className="text-[9px] font-mono text-[#047857] truncate">
                                                  {t.dropContentId}
                                                </span>
                                              </div>
                                            </div>
                                          </div>

                                          {/* Couche 4 : Boutons d'actions au 1er plan */}
                                          <div className="depth-3d-actions flex items-center gap-2 pt-1 border-t border-[#E6DFFF]">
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
                                              className="flex-1 py-1.5 px-3 rounded-xl bg-[#E8FBF3] hover:bg-[#10B981] hover:text-white border border-[#10B981]/35 text-[#047857] font-bold text-[11px] flex items-center justify-center gap-1.5 transition"
                                            >
                                              <span>Beat Protégé DRP2</span>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                openUserTrackSheet(t.id);
                                              }}
                                              className="px-2.5 py-1.5 rounded-xl bg-[#F1ECFF] hover:bg-[#681BFF] hover:text-white text-[10px] font-bold text-[#4C1D95] transition"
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
                              <h3 className="text-[15px] font-extrabold text-[#120A2E] tracking-tight">
                                Artistes &amp; Talents
                              </h3>
                              <button
                                type="button"
                                onClick={() =>
                                  setCentralFullPageView({
                                    type: 'ARTISTS_CIRCLES',
                                    title: 'Tous les Artistes & Talents',
                                    accentColor: '#681BFF',
                                  })
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EFEAFF] hover:bg-[#E2D6FF] text-xs font-bold text-[#4C1D95] transition"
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
                                    'border-[#F59E0B]',
                                    'border-[#681BFF]',
                                    'border-[#10B981]',
                                    'border-[#0099CC]',
                                    'border-[#EC186B]',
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
                                        className={`relative w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden border-2 shadow-md transition-transform group-hover:scale-105 ${
                                          ringColors[idx % ringColors.length]
                                        }`}
                                      >
                                        <CoverArtwork
                                          artworkType={ent.artworkType}
                                          coverUrl={ent.cover}
                                          title={ent.name}
                                          artist={ent.name}
                                        />
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
                                      </div>
                                      <span className="text-xs font-extrabold text-[#120A2E] group-hover:text-[#681BFF] truncate max-w-full transition-colors">
                                        {ent.name}
                                      </span>
                                      <span className="text-[10.5px] font-mono text-[#6B6589] truncate max-w-full tabular-nums">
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
                              <h3 className="text-[15px] font-extrabold text-[#120A2E] tracking-tight">
                                Mes Playlists &amp; Favoris
                              </h3>
                              <button
                                type="button"
                                onClick={() => setHubTab('PROFIL')}
                                className="px-3 py-1 rounded-full bg-[#EFEAFF] hover:bg-[#681BFF] hover:text-white text-[11px] font-bold text-[#4C1D95] transition"
                              >
                                + Gérer dans Mon Profil
                              </button>
                            </div>

                            <div className="flex items-center gap-3 overflow-x-auto pb-1.5 no-scrollbar">
                              {/* Carte Carrée Spéciale : Mes Likes ♥ */}
                              <button
                                type="button"
                                onClick={() => setHubTab('PROFIL')}
                                className="group relative w-32 h-32 sm:w-36 sm:h-36 aspect-square rounded-2xl overflow-hidden border border-white/50 shrink-0 text-left transition-transform active:scale-95 shadow-[0_10px_24px_rgba(236,24,107,0.28)]"
                                style={{
                                  background:
                                    'linear-gradient(145deg, #FF3B7F 0%, #D9115A 55%, #8D073E 100%)',
                                }}
                              >
                                <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-white/95 text-[#D9115A] flex items-center justify-center text-xs font-bold shadow-sm">
                                  ♥
                                </span>
                                <div className="absolute bottom-3 left-3 right-3">
                                  <span className="text-sm sm:text-base font-extrabold text-white block leading-tight drop-shadow-sm">
                                    Mes Likes
                                  </span>
                                  <span className="text-[11px] text-white/90 font-semibold">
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
                                    className="group relative w-32 h-32 sm:w-36 sm:h-36 aspect-square rounded-2xl overflow-hidden border border-white/75 hover:border-[#681BFF] shrink-0 text-left transition-transform active:scale-95 shadow-[0_10px_24px_rgba(32,14,84,0.16)]"
                                    style={{
                                      background: `linear-gradient(145deg, ${
                                        pl.colorTheme || '#681BFF'
                                      } 0%, #241054 95%)`,
                                    }}
                                  >
                                    {firstMatch && (
                                      <div className="absolute inset-0 opacity-75 group-hover:scale-110 transition-transform duration-300">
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
                                        background: `linear-gradient(to top, rgba(16,8,40,0.88) 12%, ${
                                          pl.colorTheme || '#681BFF'
                                        }44 55%, rgba(16,8,40,0.14) 100%)`,
                                      }}
                                    />
                                    <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-gradient-to-br from-[#8B3DFF] to-[#681BFF] text-white flex items-center justify-center text-xs font-bold shadow-md">
                                      <Play className="w-3 h-3 fill-current ml-0.5" />
                                    </span>
                                    <div className="absolute bottom-3 left-3 right-3">
                                      <span className="text-sm font-extrabold text-white truncate block drop-shadow-sm">
                                        {pl.name}
                                      </span>
                                      <span className="text-[10.5px] text-white/85 font-semibold">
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
                              <h3 className="text-[15px] font-extrabold text-[#120A2E] tracking-tight">
                                Projets &amp; Albums
                              </h3>
                              <button
                                type="button"
                                onClick={() =>
                                  setCentralFullPageView({
                                    type: 'ALBUMS',
                                    title: 'Tous les Projets & Albums',
                                    accentColor: '#681BFF',
                                  })
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EFEAFF] hover:bg-[#E2D6FF] text-xs font-bold text-[#4C1D95] transition"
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
                                    className="group relative aspect-square rounded-2xl overflow-hidden border border-white/80 hover:border-[#681BFF] cursor-pointer transition-transform active:scale-[0.98] shadow-[0_10px_24px_rgba(32,14,84,0.16)]"
                                  >
                                    <div className="absolute inset-0 group-hover:scale-105 transition-transform duration-300">
                                      <CoverArtwork
                                        artworkType={firstTrack.artworkType}
                                        coverUrl={firstTrack.cover}
                                        title={alb.albumTitle}
                                        artist={alb.artist}
                                      />
                                    </div>
                                    <div className="absolute inset-0 bg-gradient-to-t from-[#12092E]/90 via-[#12092E]/30 to-black/10" />
                                    <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between">
                                      <CertificationBadgeSvg
                                        cert={albCert}
                                        compact
                                        entityTitle={alb.albumTitle}
                                        entityArtist={alb.artist}
                                        playsCount={albPlays}
                                      />
                                      <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#8B3DFF] to-[#681BFF] text-white flex items-center justify-center text-xs font-bold shadow-[0_4px_12px_rgba(104,27,255,0.45)]">
                                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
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
                                          className="text-sm font-extrabold text-white hover:text-[#FFE09E] truncate drop-shadow-sm block max-w-full text-left transition-colors"
                                        >
                                          {alb.albumTitle}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            openUserEntitySheet(alb.artist, 'ARTIST');
                                          }}
                                          className="text-xs text-[#FFE09E] hover:underline font-semibold truncate block max-w-full text-left"
                                        >
                                          {alb.artist}
                                        </button>
                                      </div>
                                      <button
                                        type="button"
                                        data-preserve-light="true"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openUserTrackSheet(firstTrack.id);
                                        }}
                                        className="px-2.5 py-1 rounded-full bg-white/90 hover:bg-[#FFE09E] text-[10px] font-extrabold text-[#120A2E] shrink-0 transition shadow-sm"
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
