import React from 'react';
import { Play, Pause } from 'lucide-react';
import { CoverArtwork } from '../../../components/CoverArtwork';
import { formatCompactPlays } from '../../../components/player/playerEngineHelpers';
import { CertificationBadgeSvg } from '../../../components/ReusableAnalyticsSheets';
import { getTrackCertification } from '../../../utils/rankingEngine';
import type { ReturnTypeUseImmersivePlayerState } from '../hooks/useImmersivePlayerState';

export interface CentralExplorerFullViewProps {
  state: ReturnTypeUseImmersivePlayerState;
}

export const CentralExplorerFullView: React.FC<CentralExplorerFullViewProps> = ({ state }) => {
  const {
    centralFullPageView,
    setCentralFullPageView,
    decoupledStudioRankings,
    allTracksFlat,
    currentTrack,
    isPlaying,
    openUserEntitySheet,
    openUserTrackSheet,
    handlePlayOrToggleSpecificTrack,
    catalogue,
    showToast,
  } = state;

  if (!centralFullPageView) return null;
  const onClose = () => setCentralFullPageView(null);
  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#E6DFFF]">
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-2 rounded-full bg-[#EFEAFF] hover:bg-[#E2D6FF] text-xs font-bold text-[#4C1D95] flex items-center gap-1.5 transition cursor-pointer"
        >
          <span>← Retour à Central</span>
        </button>
        <h3
          className="text-sm sm:text-base font-extrabold tracking-tight truncate"
          style={{ color: centralFullPageView.accentColor || '#681BFF' }}
        >
          {centralFullPageView.title}
        </h3>
      </div>

      {/* 1. Métiers Studio */}
      {centralFullPageView.type === 'ROLE' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {decoupledStudioRankings
            .filter((ent) => centralFullPageView.role === 'ALL' || ent.role === centralFullPageView.role)
            .map((ent) => (
              <div key={ent.key} className="depth-3d-parent">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => openUserEntitySheet(ent.name, ent.role)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openUserEntitySheet(ent.name, ent.role);
                    }
                  }}
                  style={{
                    '--card-glow': `${centralFullPageView.accentColor}44`,
                    '--circle-tint': `${centralFullPageView.accentColor}25`,
                  } as React.CSSProperties}
                  className="depth-3d-card group relative aspect-square rounded-2xl overflow-hidden border border-[#DBD2FA] text-left cursor-pointer bg-white select-none"
                >
                  <div className="absolute inset-0 group-hover:scale-105 transition-transform duration-300">
                    <CoverArtwork artworkType={ent.artworkType} coverUrl={ent.cover} title={ent.name} artist={ent.name} />
                  </div>
                  <div
                    className="absolute inset-0"
                    style={{
                      background: `linear-gradient(to top, rgba(16,8,40,0.92) 12%, ${centralFullPageView.accentColor}44 55%, rgba(16,8,40,0.16) 100%)`,
                    }}
                  />
                  <div className="depth-3d-glass" />
                  <div className="depth-3d-rings">
                    <span className="circle circle1" />
                    <span className="circle circle2" />
                    <span className="circle circle3" />
                  </div>
                  <div className="depth-3d-actions absolute top-2.5 right-2.5">
                    {ent.careerCertification && ent.careerCertification.level !== 'NONE' && (
                      <CertificationBadgeSvg cert={ent.careerCertification} compact entityTitle={ent.name} />
                    )}
                  </div>
                  <div className="depth-3d-content absolute bottom-3 left-3 right-3">
                    <p className="text-sm sm:text-base font-extrabold text-white truncate drop-shadow-sm">{ent.name}</p>
                    <span className="text-[11px] text-[#FFE09E] font-semibold block truncate tabular-nums">
                      {formatCompactPlays(ent.totalPlays)} {ent.totalPlays === 1 ? 'écoute' : 'écoutes'}
                    </span>
                  </div>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* 2. Genre Musical */}
      {centralFullPageView.type === 'GENRE' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {allTracksFlat
            .filter(
              ({ track }) =>
                !centralFullPageView.genre ||
                centralFullPageView.genre === 'ALL' ||
                track.category === centralFullPageView.genre
            )
            .map(({ track: t, albumIndex, trackIndex }) => {
              const isThisPlaying = currentTrack.id === t.id && isPlaying;
              const tCert = getTrackCertification(t.realPlays);
              return (
                <div key={t.id} className="depth-3d-parent">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => handlePlayOrToggleSpecificTrack(albumIndex, trackIndex)}
                    onKeyDown={(e) => {
                      if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        handlePlayOrToggleSpecificTrack(albumIndex, trackIndex);
                      }
                    }}
                    style={{
                      '--card-glow': `${t.ambientPrimary || '#f59e0b'}44`,
                      '--circle-tint': `${t.ambientPrimary || '#f59e0b'}25`,
                    } as React.CSSProperties}
                    className="depth-3d-card group relative aspect-square rounded-2xl overflow-hidden border border-[#DBD2FA] cursor-pointer bg-white select-none"
                  >
                    <div className="absolute inset-0 group-hover:scale-105 transition-transform duration-300">
                      <CoverArtwork artworkType={t.artworkType} coverUrl={t.cover} title={t.title} artist={t.artist} />
                    </div>
                    <div className="absolute inset-0 bg-gradient-to-t from-[#12092E]/92 via-[#12092E]/35 to-black/15" />
                    <div className="depth-3d-glass" />
                    <div className="depth-3d-rings">
                      <span className="circle circle1" />
                      <span className="circle circle2" />
                      <span className="circle circle3" />
                    </div>
                    <div className="depth-3d-actions absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between">
                      <CertificationBadgeSvg cert={tCert} compact entityTitle={t.title} entityArtist={t.artist} playsCount={t.realPlays} />
                      <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#8B3DFF] to-[#681BFF] text-white flex items-center justify-center font-bold text-xs shadow-lg">
                        {isThisPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                      </span>
                    </div>
                    <div className="depth-3d-content absolute bottom-3 left-3 right-3 space-y-1.5">
                      <div className="flex items-end justify-between gap-1.5">
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openUserTrackSheet(t.id);
                            }}
                            className="text-sm font-extrabold text-white hover:text-[#FFE09E] truncate drop-shadow-sm block max-w-full text-left transition-colors cursor-pointer"
                          >
                            {t.title}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openUserEntitySheet(t.artist, 'ARTIST');
                            }}
                            className="text-xs text-[#FFE09E] hover:underline font-semibold truncate block max-w-full text-left cursor-pointer"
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
                          className="px-2.5 py-1 rounded-full bg-white/90 hover:bg-[#FFE09E] text-[10px] font-extrabold text-[#120A2E] shrink-0 transition cursor-pointer shadow-sm"
                        >
                          Fiche
                        </button>
                      </div>
                      {(t.isInstrumental || t.category === 'Beats & Instrumentales') && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openUserTrackSheet(t.id);
                            showToast(
                              `Beat « ${t.title} » protégé DRP2 (écoute exclusivement dans DROP)`,
                              'bg-emerald-400'
                            );
                          }}
                          className="w-full py-1.5 px-2 rounded-xl bg-[#E9FBF7] hover:bg-emerald-500/30 border border-[#0D9488]/30 text-[#0F766E] font-bold text-[10px] flex items-center justify-center gap-1 transition cursor-pointer"
                        >
                          <span>Beat Protégé DROP</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      )}

      {/* 3. Tous les Drops Panoramiques */}
      {centralFullPageView.type === 'DROPS' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {allTracksFlat.map(({ track: t, albumIndex, trackIndex }) => {
            const isThisPlaying = currentTrack.id === t.id && isPlaying;
            const tCert = getTrackCertification(t.realPlays);
            return (
              <div key={t.id} className="depth-3d-parent">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => handlePlayOrToggleSpecificTrack(albumIndex, trackIndex)}
                  onKeyDown={(e) => {
                    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      handlePlayOrToggleSpecificTrack(albumIndex, trackIndex);
                    }
                  }}
                  style={{
                    '--card-glow': `${t.ambientPrimary || '#e11d38'}44`,
                    '--circle-tint': `${t.ambientPrimary || '#e11d38'}25`,
                  } as React.CSSProperties}
                  className="depth-3d-card group relative aspect-[16/9] rounded-2xl overflow-hidden border border-[#DBD2FA] cursor-pointer bg-white select-none"
                >
                  <div className="absolute inset-0 group-hover:scale-105 transition-transform duration-300">
                    <CoverArtwork artworkType={t.artworkType} coverUrl={t.cover} title={t.title} artist={t.artist} />
                  </div>
                  <div
                    className="absolute inset-0"
                    style={{
                      background: `linear-gradient(to top, rgba(16,8,40,0.92) 15%, ${t.ambientPrimary || '#681BFF'}44 60%, rgba(16,8,40,0.16) 100%)`,
                    }}
                  />
                  <div className="depth-3d-glass" />
                  <div className="depth-3d-rings">
                    <span className="circle circle1" />
                    <span className="circle circle2" />
                    <span className="circle circle3" />
                  </div>
                  <div className="depth-3d-actions absolute top-3 left-3 right-3 flex items-center justify-between">
                    <CertificationBadgeSvg cert={tCert} compact entityTitle={t.title} entityArtist={t.artist} playsCount={t.realPlays} />
                    <span className="w-9 h-9 rounded-full bg-gradient-to-br from-[#8B3DFF] to-[#681BFF] text-white flex items-center justify-center font-bold text-xs shadow-lg">
                      {isThisPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                    </span>
                  </div>
                  <div className="depth-3d-content absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openUserTrackSheet(t.id);
                        }}
                        className="text-base font-extrabold text-white hover:text-[#FFE09E] truncate drop-shadow-sm block max-w-full text-left transition-colors cursor-pointer"
                      >
                        {t.title}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openUserEntitySheet(t.artist, 'ARTIST');
                        }}
                        className="text-xs text-[#FFE09E] hover:underline font-bold truncate block max-w-full text-left cursor-pointer"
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
                      className="px-2.5 py-1 rounded-full bg-white/90 hover:bg-[#FFE09E] text-xs font-extrabold text-[#120A2E] shrink-0 transition cursor-pointer shadow-sm"
                    >
                      Fiche
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. Tous les Albums & Projets */}
      {centralFullPageView.type === 'ALBUMS' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {catalogue.map((alb, aIdx) => {
            const firstTrack = alb.tracks[0] || currentTrack;
            return (
              <div key={alb.id} className="depth-3d-parent">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => handlePlayOrToggleSpecificTrack(aIdx, 0)}
                  onKeyDown={(e) => {
                    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      handlePlayOrToggleSpecificTrack(aIdx, 0);
                    }
                  }}
                  style={{
                    '--card-glow': 'rgba(245, 158, 11, 0.4)',
                    '--circle-tint': 'rgba(245, 158, 11, 0.2)',
                  } as React.CSSProperties}
                  className="depth-3d-card group relative aspect-square rounded-2xl overflow-hidden border border-[#DBD2FA] cursor-pointer bg-white select-none"
                >
                  <div className="absolute inset-0 group-hover:scale-105 transition-transform duration-300">
                    <CoverArtwork artworkType={firstTrack.artworkType} coverUrl={firstTrack.cover} title={alb.albumTitle} artist={alb.artist} />
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-t from-[#12092E]/92 via-[#12092E]/32 to-[#12092E]/12" />
                  <div className="depth-3d-glass" />
                  <div className="depth-3d-rings">
                    <span className="circle circle1" />
                    <span className="circle circle2" />
                    <span className="circle circle3" />
                  </div>
                  <div className="depth-3d-actions absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between">
                    <span className="px-2.5 py-0.5 rounded-full bg-white/90 text-[10px] font-bold text-[#120A2E] shadow-sm">
                      {alb.tracks.length} titres
                    </span>
                    <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#8B3DFF] to-[#681BFF] text-white flex items-center justify-center font-bold text-xs shadow-lg">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </span>
                  </div>
                  <div className="depth-3d-content absolute bottom-3 left-3 right-3 space-y-0.5">
                    <p className="text-sm font-extrabold text-white truncate drop-shadow-sm">{alb.albumTitle}</p>
                    <p className="text-xs text-[#FFE09E] font-semibold truncate">{alb.artist}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {/* 5. Tous les Artistes (Vue Cercles — corrige l'écran blanc ARTISTS_CIRCLES) */}
      {centralFullPageView.type === 'ARTISTS_CIRCLES' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
          {decoupledStudioRankings
            .filter((ent) => ent.role === 'ARTIST')
            .map((artist) => (
              <button
                key={artist.key}
                type="button"
                onClick={() => openUserEntitySheet(artist.name, 'ARTIST')}
                className="group flex flex-col items-center gap-2.5 p-3.5 rounded-2xl bg-white hover:bg-[#F5F1FF] border border-[#E6DFFF] hover:border-[#681BFF]/50 transition text-center cursor-pointer shadow-sm"
              >
                <div className="relative w-24 h-24 rounded-full overflow-hidden border-2 border-[#DDD4FF] group-hover:border-[#681BFF] transition shrink-0">
                  <CoverArtwork
                    artworkType={artist.artworkType}
                    coverUrl={artist.cover}
                    title={artist.name}
                    artist={artist.name}
                  />
                </div>
                <div className="min-w-0 w-full space-y-0.5">
                  <p className="text-sm font-extrabold text-[#120A2E] truncate group-hover:text-[#681BFF] transition">
                    {artist.name}
                  </p>
                  <p className="text-xs text-[#6B6589] truncate">
                    {artist.tracksCount} titre{artist.tracksCount > 1 ? 's' : ''} •{' '}
                    {formatCompactPlays(artist.totalPlays)} {artist.totalPlays === 1 ? 'écoute' : 'écoutes'}
                  </p>
                </div>
              </button>
            ))}
        </div>
      )}
    </div>
  );
};
