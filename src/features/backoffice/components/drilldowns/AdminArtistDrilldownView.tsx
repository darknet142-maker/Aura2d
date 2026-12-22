import React from 'react';
import { Building2, Check, ChevronLeft, ChevronRight, Edit3, Mic2, Play, Repeat, Sliders, Users, Zap } from 'lucide-react';
import { CoverArtwork } from '../../../../components/CoverArtwork';
import { CertificationBadgeSvg } from '../../../../components/ReusableAnalyticsSheets';
import { ArtistRoyaltyAndTipCard } from '../../../royalties/ArtistRoyaltyAndTipCard';
import { getAlbumCertification, getTrackCertification } from '../../../../utils/rankingEngine';
import type { RoyaltyLedger } from '../../../royalties/royaltyLedger';
import type { RoyaltySettings } from '../../../economics/economicConfig';
import { RankBadge } from '../../../../shared/ui/RankBadge';
import { formatCompactCount, formatLongDuration, formatTime } from '../../../../shared/utils/mediaFormatters';
import { ensureTrackSurgicalAnalysis } from '../../../music-intelligence';
import type { SelectedArtistAnalyticsData } from './drilldown.types';

interface AdminArtistDrilldownProps {
  selectedArtistAnalytics: SelectedArtistAnalyticsData;
  artistSubscribers: Record<string, number>;
  subscribedArtists: Record<string, boolean>;
  onToggleSubscribeArtist: (artistName: string) => void;
  royaltyLedger: RoyaltyLedger;
  royaltySettings: RoyaltySettings;
  trackRankMap: Record<string, { rank: number; delta: number }>;
  onClose: () => void;
  onSelectTrack: (trackId: string) => void;
  onSelectConsumerUser: (userId: string) => void;
}

export const AdminArtistDrilldownView: React.FC<AdminArtistDrilldownProps> = ({
  selectedArtistAnalytics,
  artistSubscribers,
  subscribedArtists,
  onToggleSubscribeArtist,
  royaltyLedger,
  royaltySettings,
  trackRankMap,
  onClose,
  onSelectTrack,
  onSelectConsumerUser,
}) => {
  return (
    <div className="flex-1 w-full flex flex-col bg-white border border-[#E6DFFF] rounded-2xl p-4 overflow-hidden gap-4">
      <div className="w-full flex items-center justify-between gap-2 pb-3 border-b border-[#E6DFFF] shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#E6DFFF] text-xs font-medium text-[#120A2E] flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Retour</span>
        </button>
        <div className="flex items-center gap-2">
          <CertificationBadgeSvg
            cert={getAlbumCertification(selectedArtistAnalytics.totalPlays)}
          />
          <span className="px-2.5 py-1 rounded-lg text-xs font-mono bg-[#F1ECFF] text-[#681BFF] border border-[#681BFF]/30 truncate">
            {selectedArtistAnalytics.primaryCategory}
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto flex flex-col gap-4 pr-0.5">
        <div className="flex flex-wrap items-center justify-between gap-3.5 bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl p-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 rounded-xl overflow-hidden cover-card-bevel cover-gloss-sheen shrink-0">
              <CoverArtwork
                artworkType={selectedArtistAnalytics.artworkType}
                coverUrl={selectedArtistAnalytics.cover}
                title={selectedArtistAnalytics.artistName}
                artist={selectedArtistAnalytics.artistName}
              />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-bold text-[#120A2E] truncate">
                {selectedArtistAnalytics.artistName}
              </h2>
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-[#5E6582] mt-1">
                <span className="flex items-center gap-1 text-[#120A2E]">
                  <Play className="w-3 h-3 fill-current text-[#681BFF]" />
                  {formatCompactCount(selectedArtistAnalytics.totalPlays)}
                </span>
                <span className="flex items-center gap-1 text-[#0369A1]">
                  <Users className="w-3 h-3" />
                  {formatCompactCount(
                    artistSubscribers[selectedArtistAnalytics.artistName] ?? 0
                  )}{' '}
                  fans
                </span>
                <span className="flex items-center gap-1 text-[#B45309]">
                  <Repeat className="w-3 h-3" />
                  {selectedArtistAnalytics.totalLoops}
                </span>
                <span className="flex items-center gap-1 text-[#0D9488]">
                  <Zap className="w-3 h-3" />
                  {selectedArtistAnalytics.avgRetention}%
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleSubscribeArtist(selectedArtistAnalytics.artistName)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors border shrink-0 cursor-pointer ${
              subscribedArtists[selectedArtistAnalytics.artistName]
                ? 'bg-[#E9FBF7] border-[#0D9488]/30 text-[#0F766E]'
                : 'bg-[#681BFF] border-[#681BFF] text-white'
            }`}
          >
            {subscribedArtists[selectedArtistAnalytics.artistName] ? (
              <span className="inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                <span>Abonné</span>
              </span>
            ) : (
              "+ S'abonner"
            )}
          </button>
        </div>

        <ArtistRoyaltyAndTipCard
          entityName={selectedArtistAnalytics.artistName}
          entityRole="ARTIST"
          rightsLines={royaltyLedger.rightsLines}
          statement={royaltyLedger.statements.find(
            (s) =>
              s.holderName.trim().toLowerCase() ===
              selectedArtistAnalytics.artistName.trim().toLowerCase()
          )}
          settings={royaltySettings}
        />

        <div className="bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl p-3.5 flex flex-col gap-2.5">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#5E6582]">
            Discographie &amp; Featurings ({selectedArtistAnalytics.tracks.length})
          </span>
          {selectedArtistAnalytics.tracks.map((t) => {
            const rInfo = trackRankMap[t.id] || { rank: 1, delta: 0 };
            const cert = getTrackCertification(t.realPlays);
            const tAnalysis = ensureTrackSurgicalAnalysis(t);
            const effBpm = tAnalysis.confirmedBpm ?? tAnalysis.detectedBpm;
            return (
              <div
                key={t.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectTrack(t.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectTrack(t.id);
                  }
                }}
                className="w-full flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-white border border-[#E6DFFF] hover:border-[#681BFF]/45 cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-lg overflow-hidden cover-card-bevel shrink-0">
                    <CoverArtwork
                      artworkType={t.artworkType}
                      coverUrl={t.cover}
                      title={t.title}
                      artist={t.artist}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-[#120A2E] truncate">{t.title}</span>
                      <CertificationBadgeSvg cert={cert} compact />
                    </div>
                    <div className="text-[11px] font-mono text-[#5E6582] truncate">
                      {t.artist}
                      {t.featuringArtists && t.featuringArtists.length > 0
                        ? ` feat. ${t.featuringArtists.join(', ')}`
                        : ''}{' '}
                      • {formatTime(t.duration)}
                      {effBpm ? ` • ${effBpm} BPM` : ''} • {tAnalysis.camelotKey || '8A'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <RankBadge rank={rInfo.rank} delta={rInfo.delta} />
                  <ChevronRight className="w-4 h-4 text-[#5E6582]" />
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl p-3.5 flex flex-col gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#5E6582]">
              Équipe Studio &amp; Plumes
            </span>
            {[
              ...selectedArtistAnalytics.studioTeam.labels,
              ...selectedArtistAnalytics.studioTeam.beatmakers,
              ...selectedArtistAnalytics.studioTeam.engineers,
              ...selectedArtistAnalytics.studioTeam.lyricists,
            ].map((member) => (
              <div
                key={`${member.role}-${member.name}`}
                className="flex items-center justify-between p-2 rounded-lg bg-white border border-[#E6DFFF] text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {member.role === 'LABEL' && (
                    <Building2 className="w-3.5 h-3.5 text-[#681BFF] shrink-0" />
                  )}
                  {member.role === 'BEATMAKER' && (
                    <Sliders className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                  )}
                  {member.role === 'ENGINEER' && (
                    <Mic2 className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                  )}
                  {member.role === 'LYRICIST' && (
                    <Edit3 className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                  )}
                  <span className="font-semibold text-[#120A2E] truncate">{member.name}</span>
                </div>
                <span className="text-[10px] font-mono text-[#5E6582] shrink-0">
                  {member.tracksCount} titre(s)
                </span>
              </div>
            ))}
          </div>

          <div className="bg-[#F7F4FF] border border-[#E6DFFF] rounded-xl p-3.5 flex flex-col gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#5E6582]">
              Top Auditeurs Fidèles
            </span>
            {selectedArtistAnalytics.topListeners.map((listener, idx) => (
              <div
                key={listener.user.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectConsumerUser(listener.user.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectConsumerUser(listener.user.id);
                  }
                }}
                className="flex items-center justify-between p-2 rounded-lg bg-white border border-[#E6DFFF] hover:border-[#0D9488]/30 cursor-pointer text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <RankBadge rank={idx + 1} delta={0} />
                  <span className="font-semibold text-[#120A2E] truncate">
                    {listener.user.name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 font-mono text-[11px] text-[#5E6582] shrink-0">
                  <span>{formatLongDuration(listener.listenSeconds)}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
