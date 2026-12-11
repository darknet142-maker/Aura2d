import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Clapperboard,
  Copyright,
  Eye,
  Film,
  Heart,
  Lock,
  Play,
  Search,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import { formatCompactPlays } from '../../../components/player/playerEngineHelpers';
import { OvioFeedSkeleton } from '../../../shared/ui/DropSkeleton';
import { DropEntitySignature } from '../../../shared/ui/DropEntitySignature';
import type { PremiumFeatureId } from '../../../shared/config/premiumEntitlements';
import { fetchOvioVideos } from '../services/ovioClient.service';
import {
  OVIO_CATEGORY_LIST,
  OVIO_COPYRIGHT_BADGES,
  formatOvioDuration,
  type OvioVideoCategory,
  type OvioVideoItem,
} from '../types';
import { OvioLogo } from './OvioLogo';
import { OvioWatchModal } from './OvioWatchModal';

export interface OvioHubScreenProps {
  isPremium: boolean;
  isAdmin: boolean;
  onPauseDropAudio?: () => void;
  onPlayLinkedDropTrack?: (trackId: string) => void;
  onOpenAdminOvio?: () => void;
  onRequestPremium: (featureId: PremiumFeatureId) => boolean;
  onToast?: (msg: string, dotColor?: string) => void;
}

export const OvioHubScreen: React.FC<OvioHubScreenProps> = ({
  isPremium,
  isAdmin,
  onPauseDropAudio,
  onPlayLinkedDropTrack,
  onOpenAdminOvio,
  onRequestPremium,
  onToast,
}) => {
  const [videos, setVideos] = useState<OvioVideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<'ALL' | OvioVideoCategory>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeVideo, setActiveVideo] = useState<OvioVideoItem | null>(null);

  const loadVideos = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchOvioVideos('ALL');
      setVideos(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVideos();
  }, [loadVideos]);

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return videos.filter((v) => {
      if (category !== 'ALL' && v.category !== category) return false;
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        v.artistName.toLowerCase().includes(q) ||
        v.directorName.toLowerCase().includes(q) ||
        v.labelName.toLowerCase().includes(q) ||
        v.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [videos, category, searchQuery]);

  const handleOpenVideo = (video: OvioVideoItem) => {
    if (video.isPremiumOnly && !onRequestPremium('OVIO_EXCLUSIVE_CLIPS')) {
      return;
    }
    onPauseDropAudio?.();
    setActiveVideo(video);
  };

  const handleVideoUpdated = (updated: OvioVideoItem) => {
    setVideos((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
    setActiveVideo((prev) => (prev && prev.id === updated.id ? updated : prev));
  };

  if (loading) {
    return <OvioFeedSkeleton />;
  }

  return (
    <div className="space-y-4 animate-fade-in">
      {/* En-tête éditorial OVIO */}
      <div className="rounded-2xl bg-[#0D1017] border border-white/[0.08] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <OvioLogo showTagline />
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-white/[0.05] border border-white/10 text-[10.5px] font-mono text-[#CBD5E1] inline-flex items-center gap-1.5">
              <Copyright className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              <span>Droits &amp; ISRC protégés</span>
            </span>
            {isAdmin && onOpenAdminOvio && (
              <button
                type="button"
                onClick={onOpenAdminOvio}
                className="min-h-[36px] px-3 py-1 rounded-full bg-[#DE1B34]/20 hover:bg-[#DE1B34]/30 border border-[#DE1B34]/45 text-rose-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Studio OVIO</span>
              </button>
            )}
          </div>
        </div>

        {/* Recherche dédiée OVIO */}
        <div className="relative flex items-center">
          <Search
            className="w-4 h-4 text-[#9AA2B5] absolute left-3 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher un clip, artiste, réalisateur ou label sur OVIO..."
            aria-label="Rechercher sur OVIO"
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#07090E] border border-white/10 text-xs sm:text-sm text-white placeholder-[#9AA2B5]/75 focus:outline-none focus:border-amber-400"
          />
        </div>

        {/* Filtres catégories */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {OVIO_CATEGORY_LIST.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition ${
                category === cat.id
                  ? 'bg-[#DE1B34] text-white'
                  : 'bg-white/[0.05] text-[#CBD5E1] hover:bg-white/[0.1]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Catalogue OVIO — 100 % données réelles (zéro faux clip) */}
      {filteredVideos.length === 0 ? (
        <div className="rounded-2xl bg-[#0D1017] border border-white/[0.08] p-6 sm:p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-white/[0.05] border border-white/10 mx-auto flex items-center justify-center text-[#DE1B34]">
            <Film className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-sm sm:text-base font-extrabold text-white">
              {videos.length === 0
                ? 'OVIO est prêt pour les premiers clips officiels'
                : 'Aucune vidéo ne correspond à ce filtre'}
            </h3>
            <p className="text-xs text-[#9AA2B5] leading-relaxed">
              {videos.length === 0
                ? 'Tous les compteurs OVIO démarrent à zéro et n’affichent que des clips réellement publiés avec leurs ayants droit (Artiste, Réalisateur, Label, BUGADA).'
                : 'Essayez une autre catégorie ou réinitialisez votre recherche.'}
            </p>
          </div>
          {isAdmin && onOpenAdminOvio && videos.length === 0 && (
            <button
              type="button"
              onClick={onOpenAdminOvio}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#DE1B34] hover:bg-[#c0172c] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition"
            >
              <Clapperboard className="w-4 h-4" aria-hidden="true" />
              <span>Publier le premier clip dans Studio OVIO</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {filteredVideos.map((vid) => {
            const badge = OVIO_COPYRIGHT_BADGES[vid.copyrightStatus];
            return (
              <button
                key={vid.id}
                type="button"
                onClick={() => handleOpenVideo(vid)}
                className="cv-auto-card group text-left rounded-2xl overflow-hidden bg-[#0D1017] border border-white/[0.08] hover:border-white/25 transition cursor-pointer flex flex-col"
              >
                <div className="relative w-full aspect-video bg-[#07090E] overflow-hidden">
                  {vid.thumbnailUrl ? (
                    <img
                      src={vid.thumbnailUrl}
                      alt={`${vid.title} — ${vid.artistName}`}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[#9AA2B5]">
                      <Clapperboard className="w-8 h-8 text-[#DE1B34]" aria-hidden="true" />
                      <span className="text-[10px] font-mono uppercase">Clip OVIO</span>
                    </div>
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25" />

                  <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[9.5px] font-mono font-bold inline-flex items-center gap-1 ${badge.cls}`}
                    >
                      <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                      <span>{badge.label}</span>
                    </span>
                    {vid.isPremiumOnly && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/45 text-amber-200 text-[9.5px] font-mono font-bold inline-flex items-center gap-1">
                        {!isPremium && <Lock className="w-3 h-3" aria-hidden="true" />}
                        <span>Exclusif</span>
                      </span>
                    )}
                  </div>

                  <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between">
                    <span className="w-9 h-9 rounded-full bg-[#DE1B34] text-white flex items-center justify-center shadow-lg">
                      <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
                    </span>
                    {vid.durationSeconds > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-black/80 text-[10.5px] font-mono font-bold text-white tabular-nums">
                        {formatOvioDuration(vid.durationSeconds)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-3 space-y-1.5 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="text-sm font-extrabold text-white line-clamp-1 group-hover:text-amber-300 transition-colors">
                      {vid.title}
                    </h3>
                    <p className="text-xs text-amber-300 font-semibold truncate">
                      {vid.artistName}
                      {vid.directorName ? ` · Réal. ${vid.directorName}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 text-[11px] font-mono text-[#9AA2B5] tabular-nums">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Eye className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                        {formatCompactPlays(vid.realViews)}{' '}
                        {vid.realViews === 1 ? 'vue' : 'vues'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Heart className="w-3.5 h-3.5 text-rose-400" aria-hidden="true" />
                        {formatCompactPlays(vid.realLikes)}
                      </span>
                    </div>
                    <span className="text-[10px] truncate max-w-[120px]">{vid.copyrightHolder}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <footer className="pt-2 pb-1 text-center">
        <DropEntitySignature />
      </footer>

      {activeVideo && (
        <OvioWatchModal
          video={activeVideo}
          upNextVideos={videos.filter((v) => v.id !== activeVideo.id)}
          isPremium={isPremium}
          onClose={() => setActiveVideo(null)}
          onSelectVideo={(next) => handleOpenVideo(next)}
          onVideoUpdated={handleVideoUpdated}
          onPauseDropAudio={onPauseDropAudio}
          onPlayLinkedDropTrack={onPlayLinkedDropTrack}
          onRequestPremium={onRequestPremium}
          onToast={onToast}
        />
      )}
    </div>
  );
};
