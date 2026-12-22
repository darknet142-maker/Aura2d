import React from 'react';
import {
  CoverArtwork,
} from '../../../components/CoverArtwork';
import { ListenerProfileView } from '../profile/ListenerProfileView';
import { SocialRecommendationsFeedView } from '../../social-feed';
import type { ReturnTypeUseImmersivePlayerState } from '../hooks/useImmersivePlayerState';

export const CentralRecosAndArtistsTabs: React.FC<{ state: ReturnTypeUseImmersivePlayerState }> = ({ state }) => {
  const { currentTrack, isPlaying, likedTrackIds, subscribedArtists, trackRankMap, currentUser, onTogglePlay, onForceStopPlay, onToggleLike, onToggleSubscribeArtist, hubTab, hubTeamRoleFilter, setHubTeamRoleFilter, showToast, openUserTrackSheet, openUserEntitySheet, openUserListenerSheet, handlePlayOrToggleSpecificTrack, allTracksFlat, decoupledStudioRankings, playlists, handleCreatePlaylist, handleDeletePlaylist, handleToggleTrackInPlaylist, socialFeedCtrl, openTrendStudioWithConfig, onOpenSubscriptionCheckout, profileDeepLink } = state;

  return (
    <>
      {hubTab === 'RECOS' && (
        <SocialRecommendationsFeedView
          feedCtrl={socialFeedCtrl}
          currentUser={{
            id: currentUser?.id || 'u-guest',
            name: currentUser?.name || 'Auditeur DROP',
            avatar: currentUser?.avatar || 'DR',
          }}
          currentTrack={{
            id: currentTrack.id,
            title: currentTrack.title,
            artist: currentTrack.artist,
            category: currentTrack.category,
            cover: currentTrack.cover,
            artworkType: currentTrack.artworkType,
            bpm: currentTrack.bpm,
          }}
          allTracksFlat={allTracksFlat}
          trackRankMap={trackRankMap}
          likedTrackIds={likedTrackIds}
          onToggleSaveTrack={onToggleLike}
          onPauseMainPlayer={() => {
            if (isPlaying) {
              if (onForceStopPlay) onForceStopPlay();
              else onTogglePlay();
            }
          }}
          onPlaySpecificTrack={handlePlayOrToggleSpecificTrack}
          onOpenTrackSheet={openUserTrackSheet}
          onOpenEntitySheet={openUserEntitySheet}
          onOpenUserProfile={openUserListenerSheet}
          onOpenCameraStudio={(mode, target, seriesContext) =>
            openTrendStudioWithConfig(mode, target, seriesContext)
          }
          onOpenScoutsRankings={() => {
            state.setHubRankDimension('ECLAIREURS');
            state.setHubTab('RANGS');
          }}
        />
      )}

      {/* ONGLET 5 : ARTISTES, PAROLIERS & ÉQUIPES STUDIO */}
      {hubTab === 'ARTISTES' && (
        <div className="space-y-3 animate-fade-in">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {(
              [
                { id: 'ALL', label: 'Tous les Métiers Studio' },
                { id: 'ARTIST', label: 'Artistes & Featurings' },
                { id: 'LYRICIST', label: 'Paroliers (Plumes)' },
                { id: 'BEATMAKER', label: 'Beatmakers' },
                { id: 'ENGINEER', label: 'Ingénieurs du Son' },
                { id: 'LABEL', label: 'Labels' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setHubTeamRoleFilter(f.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                  hubTeamRoleFilter === f.id
                    ? 'bg-amber-400 text-[#080A0F] font-bold'
                    : 'bg-[#F2EEFF] text-[#3F445C] hover:bg-[#EAE2FF]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {decoupledStudioRankings
              .filter((ent) => hubTeamRoleFilter === 'ALL' || ent.role === hubTeamRoleFilter)
              .map((ent) => (
                <div key={ent.key} className="depth-3d-parent py-1">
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
                    className="depth-3d-card relative flex items-center justify-between p-3 rounded-2xl border bg-white/95 hover:bg-[#EAE2FF] border-[#E6DFFF] text-left transition cursor-pointer select-none"
                  >
                    <div className="depth-3d-glass" />
                    <div className="depth-3d-content flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-[#E6DFFF]">
                        <CoverArtwork
                          artworkType={ent.artworkType}
                          coverUrl={ent.cover}
                          title={ent.name}
                          artist={ent.name}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-[#120A2E] truncate">{ent.name}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold shrink-0 ${
                              ent.role === 'ARTIST'
                                ? 'bg-[#FEF6E4] text-[#B45309]'
                                : ent.role === 'LABEL'
                                  ? 'bg-[#e11d38]/20 text-[#BE1847]'
                                  : ent.role === 'BEATMAKER'
                                    ? 'bg-[#E9FBF7] text-[#0F766E]'
                                    : 'bg-[#ECFAFE] text-[#0369A1]'
                            }`}
                          >
                            {ent.role === 'ARTIST'
                              ? 'ARTISTE'
                              : ent.role === 'LABEL'
                                ? 'LABEL'
                                : ent.role === 'BEATMAKER'
                                  ? 'BEATMAKER'
                                  : ent.role === 'LYRICIST'
                                    ? 'PAROLIER'
                                    : 'INGÉ SON'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#3F445C] truncate mt-0.5 tabular-nums">
                          {ent.primaryMetricLabel} : {ent.primaryMetricValue}
                        </p>
                      </div>
                    </div>
                    <div className="depth-3d-actions shrink-0 ml-2">
                      <span className="text-xs font-bold text-[#B45309]">Ouvrir →</span>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* ONGLET 6 : MON PROFIL ÉPURÉ (BIBLIOTHÈQUE • PROFIL & AVATAR • COMPTE) */}
      {hubTab === 'PROFIL' && currentUser && (
        <ListenerProfileView
          user={currentUser}
          allTracksFlat={allTracksFlat}
          currentTrackId={currentTrack.id}
          userPlaylists={playlists}
          onCreatePlaylist={handleCreatePlaylist}
          onDeletePlaylist={handleDeletePlaylist}
          onToggleTrackInPlaylist={handleToggleTrackInPlaylist}
          likedTrackIds={likedTrackIds}
          onToggleLike={onToggleLike}
          subscribedArtists={subscribedArtists}
          onToggleSubscribeArtist={onToggleSubscribeArtist}
          onOpenEntityProfile={(name, role) => openUserEntitySheet(name, role)}
          onSelectTrackDetail={(tId) => openUserTrackSheet(tId)}
          onPlayOrToggleTrack={handlePlayOrToggleSpecificTrack}
          onToast={showToast}
          onOpenSubscriptionCheckout={onOpenSubscriptionCheckout}
          requestedTab={profileDeepLink.tab}
          requestedLibraryFilter={profileDeepLink.libraryFilter}
          navigationNonce={profileDeepLink.nonce}
        />
      )}
    </>
  );
};
