import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { CatalogToolbar, type CatalogFilterTab, type CatalogViewMode, type CatalogSortKey } from './CatalogToolbar';
import { ReleaseCardGrid } from './ReleaseCardGrid';
import { ReleaseTableView } from './ReleaseTableView';
import { AdminCatalogueAlgo } from '../../AdminCatalogueAlgo';
import { CatalogueMusicAnalyticsPanel } from '../../../../music-intelligence';
import { useAuthStore } from '../../../../auth/stores/useAuthStore';
import type { AdminSpaceId } from '../../../types/admin-spaces.types';
import type { ReturnTypeUseDropPlatformController } from '../../../../listener/hooks/useDropPlatformController';
import type { Track } from '../../../../../shared/types/domain.types';

export interface AdminCatalogWorkspaceProps {
  ctrl: ReturnTypeUseDropPlatformController;
  onNavigateToSpace: (spaceId: AdminSpaceId) => void;
  onSelectTrack?: (trackId: string) => void;
  onSelectArtist?: (artistName: string) => void;
}

interface LaunchAuditReport {
  summary: {
    totalTracks: number;
    withCover: number;
    withTranscodedVariants: number;
    issuesCount: number;
  };
  issues: Array<{
    trackId: string;
    title: string;
    artist: string;
    problems: string[];
  }>;
}

const formatDuration = (sec: number) => {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
};

export const AdminCatalogWorkspace: React.FC<AdminCatalogWorkspaceProps> = ({
  ctrl,
  onNavigateToSpace,
  onSelectTrack,
  onSelectArtist,
}) => {
  const [subTab, setSubTab] = useState<'RELEASES' | 'AUDIT' | 'ALGO' | 'INTEL'>('RELEASES');
  const [activeFilter, setActiveFilter] = useState<CatalogFilterTab>('ALL');
  const [viewMode, setViewMode] = useState<CatalogViewMode>('GRID');
  const [sortKey, setSortKey] = useState<CatalogSortKey>('DATE');
  const [launchAudit, setLaunchAudit] = useState<LaunchAuditReport | null>(null);
  const [loadingAudit, setLoadingAudit] = useState(false);

  const fetchLaunchAudit = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const token = useAuthStore.getState().accessToken;
      const res = await fetch('/api/admin/catalogue/launch-audit', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (res.ok) {
        const data = (await res.json()) as LaunchAuditReport;
        if (data.summary) setLaunchAudit(data);
      }
    } catch {
      // Silencieux en mode hors-ligne
    } finally {
      setLoadingAudit(false);
    }
  }, []);

  useEffect(() => {
    void fetchLaunchAudit();
  }, [fetchLaunchAudit]);

  const filterCounts = useMemo(() => {
    const all = ctrl.allTracksFlat;
    return {
      ALL: all.length,
      OUT_NOW: all.filter((t) => t.releaseStatus === 'PUBLISHED' || (!t.releaseStatus && !t.isInstrumental)).length,
      PENDING: all.filter((t) => t.releaseStatus === 'PENDING' || t.releaseStatus === 'SCHEDULED' || Boolean(t.scheduledPublishDate && new Date(t.scheduledPublishDate).getTime() > Date.now())).length,
      IMMERSIVE: all.filter((t) => Boolean(t.isSpatialAudio || t.category === 'Immersif 3D')).length,
      BEATS: all.filter((t) => Boolean(t.isInstrumental || t.category === 'Beats & Instrumentales')).length,
      DRAFTS: all.filter((t) => t.releaseStatus === 'DRAFT').length,
    };
  }, [ctrl.allTracksFlat]);

  const filteredTracks = useMemo(() => {
    let list = [...ctrl.allTracksFlat];

    if (ctrl.searchQuery.trim()) {
      const q = ctrl.searchQuery.toLowerCase();
      list = list.filter((t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q)
      );
    }

    if (activeFilter === 'OUT_NOW') {
      list = list.filter((t) => t.releaseStatus === 'PUBLISHED' || (!t.releaseStatus && !t.isInstrumental));
    } else if (activeFilter === 'PENDING') {
      list = list.filter((t) => t.releaseStatus === 'PENDING' || t.releaseStatus === 'SCHEDULED' || Boolean(t.scheduledPublishDate && new Date(t.scheduledPublishDate).getTime() > Date.now()));
    } else if (activeFilter === 'IMMERSIVE') {
      list = list.filter((t) => Boolean(t.isSpatialAudio || t.category === 'Immersif 3D'));
    } else if (activeFilter === 'BEATS') {
      list = list.filter((t) => Boolean(t.isInstrumental || t.category === 'Beats & Instrumentales'));
    } else if (activeFilter === 'DRAFTS') {
      list = list.filter((t) => t.releaseStatus === 'DRAFT');
    }

    if (sortKey === 'TITLE') {
      list.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortKey === 'ARTIST') {
      list.sort((a, b) => a.artist.localeCompare(b.artist));
    } else if (sortKey === 'RANK') {
      list.sort((a, b) => (ctrl.trackRankMap[a.id]?.rank ?? 999) - (ctrl.trackRankMap[b.id]?.rank ?? 999));
    }

    return list;
  }, [ctrl.allTracksFlat, ctrl.searchQuery, activeFilter, sortKey, ctrl.trackRankMap]);

  const handleEditTrack = (track: Track) => {
    ctrl.setEditingTrack({
      albumId: track.album || 'default',
      track: { ...track },
      durationFormatted: formatDuration(track.duration || 0),
      featuringInput: (track.featuringArtists || []).join(', '),
    });
  };

  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="flex flex-wrap items-center gap-2 p-1 rounded-xl bg-[#0D1017] border border-white/10 w-fit text-xs">
        <button
          type="button"
          onClick={() => setSubTab('RELEASES')}
          className={`px-3.5 py-1.5 rounded-lg font-bold cursor-pointer transition ${subTab === 'RELEASES' ? 'bg-[#DE1B34] text-white shadow-sm' : 'text-[#A3A9BA] hover:text-white'}`}
        >
          Releases &amp; Catalogue ({ctrl.allTracksFlat.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('AUDIT')}
          className={`px-3.5 py-1.5 rounded-lg font-bold cursor-pointer transition flex items-center gap-1.5 ${subTab === 'AUDIT' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'text-[#A3A9BA] hover:text-white'}`}
        >
          <span>Audit Qualité &amp; OPUS</span>
          {launchAudit && launchAudit.summary.issuesCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-amber-500 text-[#080A0F] tabular-nums">
              {launchAudit.summary.issuesCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('ALGO')}
          className={`px-3.5 py-1.5 rounded-lg font-bold cursor-pointer transition ${subTab === 'ALGO' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'text-[#A3A9BA] hover:text-white'}`}
        >
          Rangs Anti-Halo &amp; Awards
        </button>
        <button
          type="button"
          onClick={() => setSubTab('INTEL')}
          className={`px-3.5 py-1.5 rounded-lg font-bold cursor-pointer transition ${subTab === 'INTEL' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-[#A3A9BA] hover:text-white'}`}
        >
          Intelligence &amp; Benchmark
        </button>
      </div>

      {subTab === 'RELEASES' && (
        <div className="flex flex-col gap-4 w-full">
          <CatalogToolbar
            searchQuery={ctrl.searchQuery}
            onSearchChange={ctrl.setSearchQuery}
            activeFilter={activeFilter}
            onFilterChange={setActiveFilter}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            sortKey={sortKey}
            onSortChange={setSortKey}
            totalCount={ctrl.allTracksFlat.length}
            filteredCount={filteredTracks.length}
            filterCounts={filterCounts}
            onCreateRelease={() => onNavigateToSpace('02_STUDIO')}
          />

          {viewMode === 'GRID' ? (
            <ReleaseCardGrid
              tracks={filteredTracks}
              trackRankMap={ctrl.trackRankMap}
              onSelectTrack={(tid: string) => (onSelectTrack ? onSelectTrack(tid) : ctrl.setSelectedTrackId(tid))}
              onEditTrack={handleEditTrack}
              onResetFilters={() => {
                setActiveFilter('ALL');
                ctrl.setSearchQuery('');
              }}
            />
          ) : (
            <ReleaseTableView
              tracks={filteredTracks}
              trackRankMap={ctrl.trackRankMap}
              onSelectTrack={(tid: string) => (onSelectTrack ? onSelectTrack(tid) : ctrl.setSelectedTrackId(tid))}
              onEditTrack={handleEditTrack}
            />
          )}
        </div>
      )}

      {subTab === 'AUDIT' && (
        <section className="p-4 rounded-2xl bg-[#0D1017] border border-white/[0.08] space-y-4 font-mono">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Audit Serveur du Catalogue &amp; Transcodage OPUS (192 / 128 / 64)
              </h3>
              <p className="text-[11px] text-[#94A3B8]">
                Vérification en temps réel des fichiers audio, pochettes, fenêtres Drop et doublons.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void fetchLaunchAudit()}
              className="px-3 py-1.5 rounded-xl bg-[#07090E] border border-white/10 text-xs font-bold text-[#CBD5E1] hover:text-white flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingAudit ? 'animate-spin' : ''}`} />
              <span>Relancer l&apos;audit</span>
            </button>
          </div>

          {launchAudit ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-[#07090E] border border-white/[0.06]">
                  <span className="text-[10px] text-[#94A3B8] uppercase">Titres serveur</span>
                  <div className="text-lg font-black text-white tabular-nums">
                    {launchAudit.summary.totalTracks}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#07090E] border border-white/[0.06]">
                  <span className="text-[10px] text-[#94A3B8] uppercase">Avec pochette</span>
                  <div className="text-lg font-black text-emerald-400 tabular-nums">
                    {launchAudit.summary.withCover} / {launchAudit.summary.totalTracks}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#07090E] border border-white/[0.06]">
                  <span className="text-[10px] text-[#94A3B8] uppercase">Variantes OPUS OK</span>
                  <div className="text-lg font-black text-cyan-300 tabular-nums">
                    {launchAudit.summary.withTranscodedVariants} / {launchAudit.summary.totalTracks}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#07090E] border border-white/[0.06]">
                  <span className="text-[10px] text-[#94A3B8] uppercase">Anomalies</span>
                  <div
                    className={`text-lg font-black tabular-nums ${
                      launchAudit.summary.issuesCount > 0 ? 'text-amber-400' : 'text-emerald-400'
                    }`}
                  >
                    {launchAudit.summary.issuesCount}
                  </div>
                </div>
              </div>

              {launchAudit.issues.length === 0 ? (
                <div className="p-5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center gap-2 text-emerald-300 text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Catalogue 100% conforme : audio, pochettes, Drop et variantes OPUS prêts.</span>
                </div>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-0.5">
                  {launchAudit.issues.map((issue) => (
                    <button
                      key={issue.trackId}
                      type="button"
                      onClick={() =>
                        onSelectTrack ? onSelectTrack(issue.trackId) : ctrl.setSelectedTrackId(issue.trackId)
                      }
                      className="w-full p-3 rounded-xl bg-[#07090E] border border-amber-500/20 hover:border-amber-400/50 flex flex-wrap items-center justify-between gap-2 text-left transition"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{issue.title}</div>
                          <div className="text-[10px] text-[#94A3B8] truncate">{issue.artist}</div>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {issue.problems.map((p) => (
                          <span
                            key={p}
                            className="px-2 py-0.5 rounded text-[9.5px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30"
                          >
                            {p}
                          </span>
                        ))}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="p-6 text-center text-xs text-[#94A3B8]">
              {loadingAudit ? 'Analyse du catalogue serveur...' : 'Audit indisponible hors-ligne.'}
            </div>
          )}
        </section>
      )}

      {subTab === 'ALGO' && (
        <AdminCatalogueAlgo
          algoDimension={ctrl.algoDimension} setAlgoDimension={ctrl.setAlgoDimension}
          algoFilterValue={ctrl.algoFilterValue} setAlgoFilterValue={ctrl.setAlgoFilterValue}
          algoFilterOptions={ctrl.algoFilterOptions} dropAwardsList={ctrl.dropAwardsList}
          groupedDimensionRankings={ctrl.groupedDimensionRankings} rankedFilteredTracks={ctrl.rankedFilteredTracks}
          trackRankMap={ctrl.trackRankMap} onSelectArtist={(name: string) => (onSelectArtist ? onSelectArtist(name) : ctrl.setSelectedArtistName(name))}
          onSelectTrack={(tid: string) => (onSelectTrack ? onSelectTrack(tid) : ctrl.setSelectedTrackId(tid))} onSaveAndSyncAll={ctrl.handleSaveAndSyncAllAdmin}
        />
      )}

      {subTab === 'INTEL' && (
        <CatalogueMusicAnalyticsPanel
          tracks={ctrl.allTracksFlat}
          onSelectTrack={(tid: string) => (onSelectTrack ? onSelectTrack(tid) : ctrl.setSelectedTrackId(tid))}
          onSelectArtist={(name: string) => (onSelectArtist ? onSelectArtist(name) : ctrl.setSelectedArtistName(name))}
        />
      )}
    </div>
  );
};
