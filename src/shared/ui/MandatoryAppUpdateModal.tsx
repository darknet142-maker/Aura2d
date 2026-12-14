import React, { useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import { motion } from 'motion/react';
import { SPRING_DRAWER } from './springMotion';
import { DropEntitySignature } from './DropEntitySignature';
import { buildRandomizedUpdateChangelog } from '../utils/releaseNotesRandomizer';

export interface MandatoryAppUpdateModalProps {
  isOpen: boolean;
  isApplying: boolean;
  staleChunkDetected?: boolean;
  changelog?: string[];
  onConfirmUpdate: () => void;
}

const LOADING_STEPS = [
  'Sauvegarde de votre lecture et de votre position…',
  'Chargement de la nouvelle version…',
  'Synchronisation du moteur audio…',
  'Finalisation et ouverture de Drop…',
] as const;

const LEFT_EQ_COLUMNS = [4, 7, 10, 6, 12, 9, 5, 8, 4];
const RIGHT_EQ_COLUMNS = [5, 8, 11, 7, 10, 6, 4];

/**
 * Carte modale de mise à jour OBLIGATOIRE centrée à l'écran (D.A. luxe obsidienne, or & carmin) :
 * - Logo officiel DROP (haut gauche) + pilule « Mise à jour » (haut droite, sans icône) intégrés
 *   directement sur le bloc visuel du casque studio 3D (`/drop-update-headphones.png`)
 * - Liste aléatoire des nouveautés (incluant toujours « Correctifs de sécurité ») accessible via
 *   un bouton déroulant dédié, SANS animation sur les textes pour une lecture immédiate
 * - Signature discrète DROP, une entité de Mmedia Universe en pied de carte
 * - Zéro bouton fermer / Plus tard, clic extérieur et Escape neutralisés
 */
export const MandatoryAppUpdateModal: React.FC<MandatoryAppUpdateModalProps> = ({
  isOpen,
  isApplying,
  staleChunkDetected = false,
  changelog,
  onConfirmUpdate,
}) => {
  const [progressPct, setProgressPct] = useState(0);
  const [isChangelogExpanded, setIsChangelogExpanded] = useState(false);
  const uid = useId().replace(/:/g, '');

  const randomizedReleaseNotes = useMemo(
    () => (isOpen ? buildRandomizedUpdateChangelog(changelog) : []),
    [isOpen, changelog]
  );

  useEffect(() => {
    if (!isOpen) {
      setIsChangelogExpanded(false);
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [isOpen]);

  useEffect(() => {
    if (!isApplying) {
      setProgressPct(0);
      return;
    }
    setIsChangelogExpanded(false);
    setProgressPct(16);
    const t1 = window.setTimeout(() => setProgressPct(44), 320);
    const t2 = window.setTimeout(() => setProgressPct(76), 720);
    const t3 = window.setTimeout(() => setProgressPct(95), 1120);
    const t4 = window.setTimeout(() => setProgressPct(100), 1450);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, [isApplying]);

  if (!isOpen) return null;

  const activeStepIndex =
    progressPct >= 90 ? 3 : progressPct >= 65 ? 2 : progressPct >= 35 ? 1 : 0;

  const modalContent = (
    <div
      role="presentation"
      data-testid="drop-mandatory-update-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      className="font-sans fixed inset-0 z-[9999] pointer-events-auto bg-black/88 backdrop-blur-md flex items-center justify-center px-3.5 py-5 overflow-y-auto"
    >
      <motion.div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="drop-mandatory-update-title"
        aria-describedby="drop-mandatory-update-desc"
        data-testid="drop-mandatory-update-modal"
        data-dark-surface="true"
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={SPRING_DRAWER}
        className="relative w-full max-w-[392px] pointer-events-auto text-[#F5F2EB] my-auto"
      >
        {/* COQUE LUXE UNIFIÉE : BORDURE MÉTALLIQUE OR / CARMIN + ÉPURES SCULPTÉES */}
        <div className="relative w-full rounded-[30px] p-[1.5px] bg-[linear-gradient(155deg,#FFF4BE_0%,#E4B03C_24%,#4B2714_48%,#C91D37_72%,#E6B240_92%,#FFF0B2_100%)] shadow-[0_28px_80px_rgba(0,0,0,0.85)]">
          <div className="relative w-full rounded-[28.5px] bg-[#08090E] overflow-hidden">
            {/* BLOC SUPÉRIEUR HERO CASQUE : LOGO DROP (GAUCHE) + PILULE « MISE À JOUR » (DROITE) SUR LA MÊME SECTION */}
            <div
              data-testid="drop-update-headphones-hero"
              className="drop-luxury-sheen relative px-4 sm:px-5 pt-4 pb-5 bg-[linear-gradient(180deg,#161116_0%,#0B0A10_62%,#07080D_100%)] overflow-hidden"
            >
              {/* Éclairage ambiant studio : or chaleureux gauche, carmin subtil droite */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_14%_22%,rgba(235,178,52,0.20)_0%,transparent_52%),radial-gradient(ellipse_at_88%_38%,rgba(222,27,52,0.32)_0%,transparent_54%),radial-gradient(ellipse_at_50%_92%,rgba(235,178,52,0.14)_0%,transparent_48%)]"
              />

              {/* Arches sculptées métalliques en arrière-plan du bloc casque */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-3 top-14 bottom-0 rounded-t-[26px] border-t border-x border-[#E5B84B]/22 bg-gradient-to-b from-white/[0.025] to-transparent"
              />

              {/* En-tête intégré directement sur le bloc casque (toujours au premier plan z-30) */}
              <div className="relative z-30 flex items-center justify-between gap-3">
                <picture className="inline-flex items-center">
                  <source srcSet="/drop-logo.webp" type="image/webp" />
                  <img
                    src="/drop-logo.png"
                    alt="DROP"
                    draggable={false}
                    decoding="async"
                    className="h-[21px] sm:h-[23px] w-auto object-contain select-none"
                  />
                </picture>
                <span
                  data-testid="drop-update-pill"
                  className="px-3.5 py-1 rounded-full bg-[#090A10]/92 border border-[#E5B84B]/70 text-[10.5px] font-bold tracking-wide text-[#F6E8C6] shadow-[inset_0_1px_0_rgba(255,244,190,0.25)]"
                >
                  Mise à jour
                </span>
              </div>

              {/* Scène Casque Studio 3D sur socle + Égaliseur LED carmin flanqué à gauche et à droite */}
              <div className="relative z-20 mt-1.5 flex items-center justify-center min-h-[168px] sm:min-h-[184px]">
                {/* Barres LED rouge carmin gauche & droite */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-3 flex items-end justify-between gap-4 h-[60px] z-10"
                >
                  <div className="flex items-end gap-[3.5px]">
                    {LEFT_EQ_COLUMNS.map((segs, colIdx) => (
                      <div key={`l-${colIdx}`} className="flex flex-col-reverse gap-[2px]">
                        {Array.from({ length: segs }).map((_, segIdx) => (
                          <span
                            key={segIdx}
                            className={`w-[4px] h-[2.5px] rounded-[1px] bg-[#DE1B34] ${
                              isApplying ? 'animate-pulse motion-reduce:animate-none' : ''
                            }`}
                            style={{
                              opacity: 0.3 + (segIdx / Math.max(1, segs)) * 0.65,
                            }}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                  <div className="flex items-end gap-[3.5px]">
                    {RIGHT_EQ_COLUMNS.map((segs, colIdx) => (
                      <div key={`r-${colIdx}`} className="flex flex-col-reverse gap-[2px]">
                        {Array.from({ length: segs }).map((_, segIdx) => (
                          <span
                            key={segIdx}
                            className={`w-[4px] h-[2.5px] rounded-[1px] bg-[#DE1B34] ${
                              isApplying ? 'animate-pulse motion-reduce:animate-none' : ''
                            }`}
                            style={{
                              opacity: 0.3 + (segIdx / Math.max(1, segs)) * 0.65,
                            }}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Casque Studio 3D noir & or */}
                <img
                  src="/drop-update-headphones.png"
                  alt="Nouvelle mise à jour Drop"
                  width={420}
                  height={386}
                  loading="eager"
                  decoding="sync"
                  fetchPriority="high"
                  draggable={false}
                  className={`relative z-20 pointer-events-none select-none w-[184px] sm:w-[206px] h-auto transition-transform duration-500 ${
                    isApplying ? 'scale-[1.03]' : 'scale-100'
                  }`}
                />
              </div>
            </div>

            {/* BLOC INFÉRIEUR SCULPTÉ : TITRE BICOLORE, BOUTON DÉROULANT NOUVEAUTÉS (SANS ANIMATION), CTA CARMIN-OR & PETITE SIGNATURE */}
            <div className="relative z-30 -mt-3 rounded-t-[26px] border-t border-[#E5B84B]/60 bg-[linear-gradient(180deg,#121017_0%,#0A0A10_45%,#0D080C_100%)] px-5 sm:px-6 pt-5 pb-4 text-center space-y-3.5 shadow-[0_-12px_32px_rgba(0,0,0,0.82)]">
              {/* Liseré supérieur champagne-or subtil */}
              <svg
                aria-hidden="true"
                viewBox="0 0 360 4"
                preserveAspectRatio="none"
                className="pointer-events-none absolute top-0 inset-x-6 h-[2px] w-[calc(100%-3rem)]"
              >
                <defs>
                  <linearGradient id={`upd-top-rim-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="rgba(245,202,92,0)" />
                    <stop offset="35%" stopColor="rgba(255,244,190,0.85)" />
                    <stop offset="65%" stopColor="rgba(222,27,52,0.65)" />
                    <stop offset="100%" stopColor="rgba(245,202,92,0)" />
                  </linearGradient>
                </defs>
                <rect x="0" y="0" width="360" height="2" fill={`url(#upd-top-rim-${uid})`} />
              </svg>

              {/* Titre bicolore fidèle à la maquette */}
              <h2
                id="drop-mandatory-update-title"
                className="text-[23px] sm:text-[25px] font-extrabold tracking-tight leading-[1.12]"
              >
                {isApplying ? (
                  <span className="block bg-gradient-to-b from-[#FFF3BC] via-[#F5C245] to-[#D4921A] bg-clip-text text-transparent">
                    Mise à jour en cours
                  </span>
                ) : (
                  <>
                    <span className="block text-white">Une nouvelle version</span>
                    <span className="block bg-gradient-to-b from-[#FFF3BC] via-[#F5C245] to-[#D4921A] bg-clip-text text-transparent">
                      est disponible
                    </span>
                  </>
                )}
              </h2>

              {/* Filet lumineux horizontal champagne-or */}
              <div
                aria-hidden="true"
                className="mx-auto h-[1px] w-full bg-gradient-to-r from-transparent via-[#F5CA5C]/70 to-transparent"
              />

              {/* Description courte */}
              <p
                id="drop-mandatory-update-desc"
                className="text-[12px] sm:text-[12.5px] text-[#C8CEDB] leading-relaxed px-1"
              >
                {isApplying ? (
                  LOADING_STEPS[activeStepIndex]
                ) : staleChunkDetected ? (
                  <>
                    Une mise à jour vient d&apos;être déployée. <strong className="text-white">Votre</strong> lecture et votre position seront restaurées automatiquement.
                  </>
                ) : (
                  <>
                    <strong className="text-white">Profitez</strong> des dernières améliorations. <strong className="text-white">Votre</strong> lecture et votre position seront restaurées automatiquement.
                  </>
                )}
              </p>

              {/* Bouton déroulant des nouveautés (ordre aléatoire + « Correctifs de sécurité », ZERO animation sur le texte) */}
              {!isApplying && randomizedReleaseNotes.length > 0 && (
                <div className="text-left">
                  <button
                    type="button"
                    data-testid="drop-update-changelog-toggle"
                    aria-expanded={isChangelogExpanded}
                    aria-controls={`drop-update-changelog-panel-${uid}`}
                    onClick={() => setIsChangelogExpanded((prev) => !prev)}
                    className="w-full min-h-[38px] px-3.5 py-2 rounded-xl bg-white/[0.035] hover:bg-white/[0.06] border border-[#E5B84B]/28 text-[11.5px] font-bold text-[#F3E2B6] flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span>
                      {isChangelogExpanded
                        ? 'Masquer les nouveautés'
                        : `Voir les nouveautés (${randomizedReleaseNotes.length})`}
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className={`w-4 h-4 text-[#E5B84B] shrink-0 ${
                        isChangelogExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isChangelogExpanded && (
                    <div
                      id={`drop-update-changelog-panel-${uid}`}
                      data-testid="drop-update-changelog-box"
                      className="mt-2 rounded-xl bg-[#0D0F16] border border-white/[0.09] px-3.5 py-3 max-h-[180px] overflow-y-auto"
                    >
                      <ul
                        data-testid="drop-update-changelog-list"
                        className="space-y-2 text-[12px] text-[#E6EAF2] leading-snug"
                      >
                        {randomizedReleaseNotes.map((note, idx) => (
                          <li key={`${idx}-${note}`} className="flex items-start gap-2">
                            <span
                              aria-hidden="true"
                              className="mt-[6px] w-1.5 h-1.5 rounded-full bg-[#E5B84B] shrink-0"
                            />
                            <span>{note}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Bouton Carmin-Or sculpté OU barre de progression fluide pendant l'installation */}
              {isApplying ? (
                <div className="space-y-2 pt-1">
                  <div
                    role="progressbar"
                    aria-valuenow={progressPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Progression de la mise à jour Drop"
                    className="h-2.5 w-full rounded-full bg-white/[0.08] border border-[#E5B84B]/30 overflow-hidden"
                  >
                    <motion.div
                      className="h-full rounded-full bg-gradient-to-r from-[#DE1B34] via-[#F26545] to-[#F5CA5C]"
                      initial={{ width: '8%' }}
                      animate={{ width: `${progressPct}%` }}
                      transition={{ duration: 0.35, ease: 'easeOut' }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#C8BEAA] tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <RefreshCw className="w-3.5 h-3.5 text-[#F5C245] animate-spin" aria-hidden="true" />
                      <span>Installation de la mise à jour</span>
                    </span>
                    <span className="text-[#F5D276]">{progressPct} %</span>
                  </div>
                </div>
              ) : (
                <div className="pt-0.5">
                  <div className="p-[2px] rounded-full bg-gradient-to-b from-[#FFE69A]/50 via-[#DE1B34]/40 to-[#8B5D10]/50">
                    <button
                      type="button"
                      onClick={onConfirmUpdate}
                      className="w-full min-h-[48px] px-4 sm:px-5 rounded-full bg-[linear-gradient(180deg,#FF3B4E_0%,#DE1B34_44%,#A40E21_100%)] hover:brightness-110 active:scale-[0.99] border border-[#F5C856] text-white text-[13.5px] sm:text-[14px] font-extrabold tracking-tight shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.48),inset_0_-2px_5px_rgba(84,4,14,0.55)] flex items-center justify-between cursor-pointer transition"
                    >
                      <span className="w-4 shrink-0" aria-hidden="true" />
                      <span className="inline-flex items-center gap-2.5">
                        <RefreshCw className="w-4 h-4 stroke-[2.4]" aria-hidden="true" />
                        <span aria-hidden="true" className="w-[1px] h-4 bg-white/40" />
                        <span>Mettre à jour maintenant</span>
                      </span>
                      <ChevronRight className="w-4 h-4 stroke-[2.6] shrink-0" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {/* Pied de carte : filets horizontaux + petite signature officielle DROP, une entité de Mmedia Universe */}
              <div className="pt-1 flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-white/25 to-[#E5B84B]/55"
                />
                <DropEntitySignature
                  className="shrink-0 text-[9.5px] text-[#9EA6B8]"
                  logoClassName="h-[8.5px] w-auto"
                />
                <span
                  aria-hidden="true"
                  className="h-[1px] flex-1 bg-gradient-to-l from-transparent via-white/25 to-[#E5B84B]/55"
                />
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalContent, document.body);
  }

  return modalContent;
};
