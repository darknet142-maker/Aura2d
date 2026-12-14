import React, { useRef, useState, useCallback, useEffect } from 'react';
import { CoverArtwork, ARTWORK_PALETTES } from '../CoverArtwork';
import { validateSafeExternalUrl } from '../../shared/utils/securitySanitizers';
import { PlayerAlbumNode, PlayerTrackItem } from './types';

export interface PlayerCoverFlowProps {
  catalogue: PlayerAlbumNode[];
  albumIdx: number;
  trackIdx: number;
  currentTrack: PlayerTrackItem;
  isPlaying?: boolean;
  onNavigateAlbum: (dir: 1 | -1) => void;
  onSelectAlbumIndex: (newAlbumIdx: number, newTrackIdx?: number, startFullPlay?: boolean) => void;
  onNavigateTrack: (dir: 1 | -1) => void;
  onSelectTrackIndex: (newTrackIdx: number) => void;
  onOpenActiveTrackSheet?: () => void;
  onToast?: (msg: string) => void;
  children?: React.ReactNode;
}

const preloadedCoverUrls = new Set<string>();

function projectAppleMomentum(velocityPxPerSec: number, decelerationRate = 0.992): number {
  return (velocityPxPerSec / 1000) * (decelerationRate / (1 - decelerationRate));
}

function rubberbandOffset(overshoot: number, dimension = 180, constant = 0.55): number {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

export const PlayerCoverFlow: React.FC<PlayerCoverFlowProps> = ({
  catalogue,
  albumIdx,
  trackIdx,
  currentTrack,
  isPlaying = false,
  onNavigateAlbum,
  onSelectAlbumIndex,
  onNavigateTrack,
  onSelectTrackIndex,
  onOpenActiveTrackSheet,
  onToast,
  children,
}) => {
  const currentAlbum = catalogue[albumIdx] || catalogue[0];

  const allCards = React.useMemo(() => {
    const list: {
      key: string;
      albumIndex: number;
      trackIndex: number;
      track: PlayerTrackItem;
      albumTitle: string;
    }[] = [];
    catalogue.forEach((alb, aIdx) => {
      alb.tracks.forEach((trk, tIdx) => {
        list.push({
          key: `${alb.id}-${trk.id}-${aIdx}-${tIdx}`,
          albumIndex: aIdx,
          trackIndex: tIdx,
          track: trk,
          albumTitle: alb.albumTitle,
        });
      });
    });
    return list;
  }, [catalogue]);

  const activeIndex = React.useMemo(() => {
    const found = allCards.findIndex((c) => c.track.id === currentTrack.id);
    if (found !== -1) return found;
    const byIndices = allCards.findIndex(
      (c) => c.albumIndex === albumIdx && c.trackIndex === trackIdx
    );
    return byIndices !== -1 ? byIndices : 0;
  }, [allCards, currentTrack.id, albumIdx, trackIdx]);

  // Préchargement anticipé des pochettes voisines (activeIndex - 2 .. + 2) pour un affichage instantané (0 ms) au swipe
  useEffect(() => {
    if (typeof window === 'undefined' || typeof Image === 'undefined' || allCards.length === 0) {
      return;
    }
    const len = allCards.length;
    for (let offset = -2; offset <= 2; offset += 1) {
      const idx = (activeIndex + offset + len) % len;
      const url = allCards[idx]?.track?.cover;
      if (url && !preloadedCoverUrls.has(url)) {
        preloadedCoverUrls.add(url);
        const img = new Image();
        img.decoding = 'async';
        img.src = url;
      }
    }
  }, [allCards, activeIndex]);

  // Drag / Swipe state
  const [isDragging, setIsDragging] = useState(false);
  const [dragAxis, setDragAxis] = useState<'NONE' | 'X' | 'Y'>('NONE');
  const [dragDeltaX, setDragDeltaX] = useState(0);
  const [dragDeltaY, setDragDeltaY] = useState(0);

  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const dragMovedRef = useRef<boolean>(false);
  const velocityHistoryRef = useRef<{ x: number; y: number; t: number }[]>([]);
  const rafIdRef = useRef<number | null>(null);
  const pendingDeltaRef = useRef<{ x: number; y: number } | null>(null);
  const lastWheelNavTsRef = useRef<number>(0);

  // Depth Map 3D hover tilt state (CSS vars updated via RAF — zero React re-renders)
  const activeCardInnerRef = useRef<HTMLDivElement | null>(null);
  const tiltRafRef = useRef<number | null>(null);
  const pendingTiltRef = useRef<{
    tiltX: number;
    tiltY: number;
    px: number;
    py: number;
    glareX: number;
    glareY: number;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);
      if (tiltRafRef.current !== null) cancelAnimationFrame(tiltRafRef.current);
    };
  }, []);

  const resetActiveTilt = useCallback(() => {
    if (tiltRafRef.current !== null) {
      cancelAnimationFrame(tiltRafRef.current);
      tiltRafRef.current = null;
    }
    pendingTiltRef.current = null;
    const el = activeCardInnerRef.current;
    if (!el) return;
    el.classList.remove('is-tilting');
    el.style.setProperty('--tilt-x', '0deg');
    el.style.setProperty('--tilt-y', '0deg');
    el.style.setProperty('--px', '0');
    el.style.setProperty('--py', '0');
    el.style.setProperty('--lift-z', '0px');
    el.style.setProperty('--glare-x', '30%');
    el.style.setProperty('--glare-y', '20%');
  }, []);

  useEffect(() => {
    resetActiveTilt();
  }, [activeIndex, resetActiveTilt]);

  const handleActiveCardPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (isDragging || e.pointerType !== 'mouse') return;
      const el = activeCardInnerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 2));

      pendingTiltRef.current = {
        tiltX: -ny * 7.5,
        tiltY: nx * 8.5,
        px: nx,
        py: ny,
        glareX: ((nx + 1) / 2) * 100,
        glareY: ((ny + 1) / 2) * 100,
      };

      if (tiltRafRef.current === null) {
        tiltRafRef.current = requestAnimationFrame(() => {
          tiltRafRef.current = null;
          const target = activeCardInnerRef.current;
          const v = pendingTiltRef.current;
          if (!target || !v) return;
          target.classList.add('is-tilting');
          target.style.setProperty('--tilt-x', `${v.tiltX.toFixed(2)}deg`);
          target.style.setProperty('--tilt-y', `${v.tiltY.toFixed(2)}deg`);
          target.style.setProperty('--px', v.px.toFixed(3));
          target.style.setProperty('--py', v.py.toFixed(3));
          target.style.setProperty('--lift-z', '12px');
          target.style.setProperty('--glare-x', `${v.glareX.toFixed(1)}%`);
          target.style.setProperty('--glare-y', `${v.glareY.toFixed(1)}%`);
        });
      }
    },
    [isDragging]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement).closest('button, a')) return;
      resetActiveTilt();
      setIsDragging(true);
      setDragAxis('NONE');
      setDragDeltaX(0);
      setDragDeltaY(0);
      dragMovedRef.current = false;
      const now = performance.now();
      dragStartRef.current = { x: e.clientX, y: e.clientY };
      velocityHistoryRef.current = [{ x: e.clientX, y: e.clientY, t: now }];
      pendingDeltaRef.current = null;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }
    },
    [resetActiveTilt]
  );

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const now = performance.now();

    const hist = velocityHistoryRef.current;
    hist.push({ x: e.clientX, y: e.clientY, t: now });
    if (hist.length > 5) hist.shift();

    pendingDeltaRef.current = { x: dx, y: dy };

    if (rafIdRef.current === null) {
      rafIdRef.current = requestAnimationFrame(() => {
        rafIdRef.current = null;
        if (!pendingDeltaRef.current) return;
        const curX = pendingDeltaRef.current.x;
        const curY = pendingDeltaRef.current.y;

        setDragAxis((prevAxis) => {
          let axis = prevAxis;
          if (axis === 'NONE') {
            if (Math.abs(curX) > 10 || Math.abs(curY) > 10) {
              axis = Math.abs(curX) >= Math.abs(curY) ? 'X' : 'Y';
              dragMovedRef.current = true;
            }
          }
          if (axis === 'X') {
            setDragDeltaX(curX);
          } else if (axis === 'Y') {
            setDragDeltaY(curY);
          }
          return axis;
        });
      });
    }
  }, []);

  const handlePointerUp = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    setIsDragging(false);

    let vx = 0;
    let vy = 0;
    const hist = velocityHistoryRef.current;
    if (hist.length >= 2) {
      const first = hist[0];
      const last = hist[hist.length - 1];
      const dtSec = Math.max(0.016, (last.t - first.t) / 1000);
      vx = (last.x - first.x) / dtSec;
      vy = (last.y - first.y) / dtSec;
    }

    const threshold = 42;
    if (dragAxis === 'X') {
      const projectedX = dragDeltaX + projectAppleMomentum(vx, 0.99) * 0.35;
      if (projectedX < -threshold) {
        if (allCards.length > 1) {
          const nextIdx = (activeIndex + 1) % allCards.length;
          const target = allCards[nextIdx];
          onSelectAlbumIndex(target.albumIndex, target.trackIndex);
        } else {
          onNavigateAlbum(1);
        }
      } else if (projectedX > threshold) {
        if (allCards.length > 1) {
          const prevIdx = (activeIndex - 1 + allCards.length) % allCards.length;
          const target = allCards[prevIdx];
          onSelectAlbumIndex(target.albumIndex, target.trackIndex);
        } else {
          onNavigateAlbum(-1);
        }
      }
    } else if (dragAxis === 'Y') {
      const projectedY = dragDeltaY + projectAppleMomentum(vy, 0.99) * 0.35;
      if (projectedY < -threshold) {
        onNavigateTrack(1);
        onToast?.('Titre suivant de l’album');
      } else if (projectedY > threshold) {
        onNavigateTrack(-1);
        onToast?.('Titre précédent de l’album');
      }
    }

    setDragAxis('NONE');
    setDragDeltaX(0);
    setDragDeltaY(0);
    dragStartRef.current = null;
    pendingDeltaRef.current = null;
    velocityHistoryRef.current = [];
  }, [
    dragAxis,
    dragDeltaX,
    dragDeltaY,
    allCards,
    activeIndex,
    onSelectAlbumIndex,
    onNavigateAlbum,
    onNavigateTrack,
    onToast,
  ]);

  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      const now = Date.now();
      if (now - lastWheelNavTsRef.current < 280) return;

      if (Math.abs(e.deltaX) > 28) {
        lastWheelNavTsRef.current = now;
        if (allCards.length > 1) {
          const dir = e.deltaX > 0 ? 1 : -1;
          const targetIdx = (activeIndex + dir + allCards.length) % allCards.length;
          const target = allCards[targetIdx];
          onSelectAlbumIndex(target.albumIndex, target.trackIndex);
        } else {
          onNavigateAlbum(e.deltaX > 0 ? 1 : -1);
        }
      } else if (Math.abs(e.deltaY) > 35) {
        lastWheelNavTsRef.current = now;
        onNavigateTrack(e.deltaY > 0 ? 1 : -1);
      }
    },
    [allCards, activeIndex, onSelectAlbumIndex, onNavigateAlbum, onNavigateTrack]
  );

  const handleCarouselKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'ArrowRight' && allCards.length > 1) {
        e.preventDefault();
        e.stopPropagation();
        const target = allCards[(activeIndex + 1) % allCards.length];
        onSelectAlbumIndex(target.albumIndex, target.trackIndex);
      } else if (e.key === 'ArrowLeft' && allCards.length > 1) {
        e.preventDefault();
        e.stopPropagation();
        const target = allCards[(activeIndex - 1 + allCards.length) % allCards.length];
        onSelectAlbumIndex(target.albumIndex, target.trackIndex);
      } else if (e.key === 'Enter' || e.key === ' ') {
        if ((e.target as HTMLElement).closest('button, a')) return;
        e.preventDefault();
        e.stopPropagation();
        onOpenActiveTrackSheet?.();
      }
    },
    [allCards, activeIndex, onSelectAlbumIndex, onOpenActiveTrackSheet]
  );

  const effectiveDragX =
    dragAxis === 'X'
      ? allCards.length <= 1
        ? rubberbandOffset(dragDeltaX)
        : dragDeltaX
      : 0;
  const dragOffsetRatio = effectiveDragX / 220;

  const activeAmbientPalette =
    (currentTrack.artworkType && ARTWORK_PALETTES[currentTrack.artworkType]) ||
    ARTWORK_PALETTES.creative_yellow;
  const ambientPrimary = currentTrack.ambientPrimary || activeAmbientPalette.primary;
  const ambientSecondary = currentTrack.ambientSecondary || activeAmbientPalette.secondary;

  return (
    <section
      className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center overflow-hidden"
      aria-label="Carrousel des pochettes DROP"
      aria-roledescription="carousel"
    >
      <div className="carousel-stage-container">
        <div
          role="listbox"
          aria-orientation="horizontal"
          tabIndex={0}
          onKeyDown={handleCarouselKeyDown}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          aria-label={`Pochette active : ${currentTrack.title} par ${currentTrack.artist}. Utilisez les flèches gauche et droite pour parcourir.`}
          className="carousel-stage touch-none focus-visible:outline-2 focus-visible:outline-[#DE1B34] focus-visible:outline-offset-[-4px] rounded-2xl"
          style={{ touchAction: 'none' }}
        >
          {allCards.map((card, idx) => {
            const isActiveCard = idx === activeIndex;
            const displayedTrack = isActiveCard ? currentTrack : card.track;

            const rawOffset = idx - activeIndex + dragOffsetRatio;
            const absOffset = Math.abs(rawOffset);
            const sign = rawOffset === 0 ? 0 : rawOffset > 0 ? 1 : -1;

            // Apple Cover Flow geometry: center focus + symmetric angled side wings
            const tFirst = Math.min(1, absOffset);
            const tBeyond = Math.max(0, absOffset - 1);

            const translateX = sign * (tFirst * 136 + tBeyond * 82);
            const translateY =
              isActiveCard && dragAxis === 'Y'
                ? dragDeltaY * 0.36
                : tFirst * 4 + tBeyond * 4;
            const translateZ = 24 - tFirst * 134 - tBeyond * 65;
            const rotateY = -sign * Math.min(48, tFirst * 38 + tBeyond * 10);
            const scale = Math.max(0.66, 1 - tFirst * 0.15 - tBeyond * 0.14);

            const opacity =
              absOffset > 2.15
                ? 0
                : absOffset < 0.05
                ? 1
                : Math.max(0.18, 0.78 - tBeyond * 0.5);
            const zIndex = Math.round(30 - absOffset * 10);

            return (
              <div
                key={card.key}
                role="option"
                aria-selected={isActiveCard}
                tabIndex={absOffset > 1.55 ? -1 : 0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    if ((e.target as HTMLElement).closest('button, a')) return;
                    e.preventDefault();
                    e.stopPropagation();
                    if (!isActiveCard) {
                      onSelectAlbumIndex(card.albumIndex, card.trackIndex);
                    } else {
                      onOpenActiveTrackSheet?.();
                    }
                  }
                }}
                onClick={() => {
                  if (dragMovedRef.current) return;
                  if (!isActiveCard) {
                    onSelectAlbumIndex(card.albumIndex, card.trackIndex);
                  } else {
                    onOpenActiveTrackSheet?.();
                  }
                }}
                title={
                  isActiveCard
                    ? `Inspecter « ${displayedTrack.title} » (Crédits Studio, Split Royalties & Paramètres)`
                    : `Écouter « ${card.track.title} » (${card.track.artist})`
                }
                style={{
                  zIndex,
                  opacity,
                  transform: `translate3d(${translateX}px, ${translateY}px, ${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`,
                  pointerEvents: absOffset > 1.55 ? 'none' : 'auto',
                }}
                className={`cover-card group cursor-pointer ${isDragging ? 'dragging' : ''}`}
              >
                {/* Halo lumineux ambiant uniquement sous la pochette centrale */}
                {isActiveCard && (
                  <div
                    aria-hidden="true"
                    className={`cover-depth-ambient ${isPlaying ? 'is-playing' : ''}`}
                    style={{
                      background: `radial-gradient(circle at 50% 45%, ${ambientPrimary}66 0%, ${ambientSecondary}36 52%, transparent 80%)`,
                    }}
                  />
                )}

                <div
                  ref={isActiveCard ? activeCardInnerRef : undefined}
                  onPointerMove={isActiveCard ? handleActiveCardPointerMove : undefined}
                  onPointerLeave={isActiveCard ? resetActiveTilt : undefined}
                  className="cover-card-inner"
                >
                  {displayedTrack.isSponsoredAnnouncement ? (
                    <div
                      data-dark-surface="true"
                      className="w-full h-full relative overflow-hidden bg-gradient-to-br from-[#230E52] via-[#120A2E] to-[#090518] p-4 flex flex-col justify-between text-left select-none border border-[#8B3DFF]/45 rounded-2xl"
                    >
                      <div className="flex items-center justify-between z-10">
                        <span className="px-2.5 py-1 rounded-full bg-gradient-to-r from-[#8B3DFF] to-[#681BFF] text-white text-[10px] font-black uppercase tracking-wider shadow-md">
                          ✦ Annonce Sponsorisée
                        </span>
                        <span className="text-[10px] font-mono text-white/65">
                          DROP Broadcast
                        </span>
                      </div>

                      {displayedTrack.cover ? (
                        <div className="relative my-2 flex-1 rounded-xl overflow-hidden border border-white/15">
                          <img
                            src={displayedTrack.cover}
                            alt={displayedTrack.title}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#120A2E] via-transparent to-transparent opacity-80" />
                        </div>
                      ) : (
                        <div className="my-2 flex-1 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center p-3 text-center">
                          <div className="space-y-1">
                            <p className="text-sm font-black text-[#FFE09E]">
                              {displayedTrack.sponsoredCampaign?.brandName || displayedTrack.artist}
                            </p>
                            <p className="text-xs text-white/85">
                              {displayedTrack.sponsoredCampaign?.tagline || displayedTrack.title}
                            </p>
                          </div>
                        </div>
                      )}

                      <div className="space-y-2 pt-1 z-10">
                        <div className="min-w-0">
                          <span className="text-[10px] uppercase font-bold text-[#FFE09E] block tracking-wider truncate">
                            {displayedTrack.sponsoredCampaign?.brandName || displayedTrack.artist}
                          </span>
                          <p className="text-xs font-bold text-white line-clamp-2">
                            {displayedTrack.sponsoredCampaign?.tagline || displayedTrack.title}
                          </p>
                        </div>

                        {(() => {
                          const rawCta = displayedTrack.sponsoredCampaign?.ctaUrl;
                          const safeCheck = rawCta
                            ? validateSafeExternalUrl(rawCta)
                            : { valid: false };
                          if (!safeCheck.valid || !safeCheck.normalizedUrl) {
                            return (
                              <span className="w-full py-2 px-3 rounded-xl bg-white/12 text-white/80 font-semibold text-xs text-center block">
                                Campagne partenaire DROP
                              </span>
                            );
                          }
                          return (
                            <a
                              href={safeCheck.normalizedUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="w-full min-h-[44px] py-2 px-3 rounded-xl bg-gradient-to-r from-[#8B3DFF] to-[#681BFF] hover:brightness-110 text-white font-extrabold text-xs text-center flex items-center justify-center gap-1.5 transition cursor-pointer"
                            >
                              <span>{displayedTrack.sponsoredCampaign?.ctaText || 'Découvrir'}</span>
                              <span aria-hidden="true">→</span>
                            </a>
                          );
                        })()}
                      </div>
                    </div>
                  ) : (
                    <CoverArtwork
                      variant="hero"
                      isPlaying={isActiveCard && isPlaying}
                      artworkType={displayedTrack.artworkType}
                      coverUrl={displayedTrack.cover}
                      title={displayedTrack.title}
                      artist={displayedTrack.artist}
                    />
                  )}
                  <div className={isActiveCard ? 'cover-depth-glare' : 'cover-glare'} />

                  {!isActiveCard && (
                    <div className="absolute inset-0 bg-[#F2EEFF]/45 pointer-events-none transition-opacity duration-300" />
                  )}
                </div>

                {/* Reflet de sol subtil façon Apple Cover Flow */}
                {isActiveCard && !displayedTrack.isSponsoredAnnouncement && (
                  <div aria-hidden="true" className="cover-depth-reflection">
                    <div
                      className="w-full h-full opacity-50"
                      style={{
                        background: displayedTrack.cover
                          ? `linear-gradient(to bottom, ${ambientPrimary}44, ${ambientSecondary}22)`
                          : `radial-gradient(circle at 50% 80%, ${ambientPrimary}66 0%, ${ambientSecondary}33 55%, transparent 100%)`,
                      }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Indicateur discret par points uniquement pour mini-EP (2 à 6 titres) — zéro compteur "2 / 15" */}
        {currentAlbum &&
          currentAlbum.tracks.length > 1 &&
          currentAlbum.tracks.length <= 6 && (
            <div className="relative z-20 h-5 mt-1 shrink-0 flex items-center justify-center">
              <div
                className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/90 border border-[#E6DFFF] shadow-xs"
                role="group"
                aria-label="Sélecteur de piste de l'album"
              >
                {currentAlbum.tracks.map((t, tIdx) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTrackIndex(tIdx)}
                    aria-label={`Piste ${tIdx + 1}: ${t.title}`}
                    aria-current={tIdx === trackIdx ? 'true' : undefined}
                    className="p-1.5 flex items-center justify-center rounded-full hover:bg-[#F1ECFF] transition"
                  >
                    <span
                      className={`h-1.5 rounded-full transition-all ${
                        tIdx === trackIdx
                          ? 'w-4 bg-[#681BFF]'
                          : 'w-1.5 bg-[#C8BAEE] hover:bg-[#8B3DFF]'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
      </div>

      {children}
    </section>
  );
};
