import React, { useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, RefreshCw } from 'lucide-react';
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
 * - Rendue dans un portail `document.body` avec `pointer-events-auto` et `z-[9999]`
 * - Casque studio 3D noir & or sur socle en PNG 100 % transparent (`/drop-update-headphones.png`)
 * - Logo officiel DROP uniquement, police unique Plus Jakarta Sans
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
  const uid = useId().replace(/:/g, '');
  const randomizedReleaseNotes = useMemo(
    () => (isOpen ? buildRandomizedUpdateChangelog(changelog) : []),
    [isOpen, changelog]
  );

  useEffect(() => {
    if (!isOpen) return;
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
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={SPRING_DRAWER}
        className="relative w-full max-w-[398px] pt-2 pointer-events-auto text-[#F5F2EB] my-auto"
      >
        {/* ENSEMBLE MULTI-COQUES SCULPTÉES : LOGO & TEXTES TOUJOURS AU PREMIER PLAN */}
        <div className="relative w-full">
          {/* COUCHE 1 (z-40) : EN-TÊTE LOGO OFFICIEL DROP + BADGE MISE À JOUR (JAMAIS DERRIÈRE UNE CARTE) */}
          <div className="drop-luxury-sheen relative z-40 mx-3 rounded-t-[26px] border-t border-x border-[#E5B84B]/65 bg-gradient-to-br from-[#1B1612] via-[#0B0C11] to-[#1D0B11] px-4 pt-3.5 pb-4">
            <div className="relative z-50 flex items-center justify-between gap-2">
              <picture className="inline-flex items-center">
                <source srcSet="/drop-logo.webp" type="image/webp" />
                <img
                  src="/drop-logo.png"
                  alt="DROP"
                  draggable={false}
                  decoding="async"
                  className="h-[22px] sm:h-[24px] w-auto object-contain select-none"
                />
              </picture>
              <span className="px-3 py-1 rounded-full bg-[#090A0F]/95 border border-[#E5B84B]/70 text-[10.5px] font-bold tracking-wide text-[#F5E7C4]">
                Mise à jour
              </span>
            </div>
          </div>

          {/* COUCHE 2 (z-20) : SCÈNE VISUELLE CASQUE STUDIO + ÉGALISEUR LED ROUGE (SANS CHEVAUCHER LE LOGO NI LE TITRE) */}
          <div className="relative z-20 -mt-2 rounded-t-[24px] border-t border-x border-[#E5B84B]/60 bg-gradient-to-b from-[#110D12] via-[#0A0A0F] to-[#08090D] pt-3 pb-4 px-4 overflow-hidden shadow-[0_-8px_28px_rgba(0,0,0,0.65)]">
            {/* Halos latéraux or à gauche et carmin à droite */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_12%_35%,rgba(235,178,52,0.16)_0%,transparent_48%),radial-gradient(ellipse_at_88%_42%,rgba(222,27,52,0.28)_0%,transparent_52%)]"
            />

            {/* Casque studio 3D centré dans sa propre zone visuelle */}
            <div className="relative z-20 flex items-center justify-center py-1">
              <img
                src="/drop-update-headphones.png"
                alt="Nouvelle mise à jour Drop"
                width={420}
                height={386}
                loading="eager"
                decoding="sync"
                fetchPriority="high"
                draggable={false}
                className={`pointer-events-none select-none w-[176px] sm:w-[196px] h-auto transition-transform duration-700 ${
                  isApplying ? 'scale-[1.03]' : 'scale-100'
                }`}
              />
            </div>

            {/* Barres LED rouge carmin gauche & droite */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 bottom-5 flex items-end justify-between gap-6 h-[52px] z-10"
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
                          opacity: 0.28 + (segIdx / Math.max(1, segs)) * 0.65,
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
                          opacity: 0.28 + (segIdx / Math.max(1, segs)) * 0.65,
                        }}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* COUCHE 3 (z-30) : COQUE PRINCIPALE SCULPTÉE INFÉRIEURE (TITRE + CTA CARMIN/OR + SIGNATURE) */}
          <div className="relative z-30 -mt-2 rounded-[28px] overflow-hidden">
            {/* Cadre vectoriel net à dégradé champagne-or gauche & carmin-or droite */}
            <svg
              aria-hidden="true"
              viewBox="0 0 398 290"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 w-full h-full"
            >
              <defs>
                <linearGradient id={`upd-bg-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#141318" />
                  <stop offset="48%" stopColor="#090A0F" />
                  <stop offset="100%" stopColor="#12090D" />
                </linearGradient>
                <linearGradient id={`upd-rim-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FFF5C4" />
                  <stop offset="28%" stopColor="#EBB946" />
                  <stop offset="56%" stopColor="#C81E37" />
                  <stop offset="80%" stopColor="#E6B240" />
                  <stop offset="100%" stopColor="#FFF0B2" />
                </linearGradient>
              </defs>
              <rect
                x="1.5"
                y="1.5"
                width="395"
                height="287"
                rx="27"
                fill={`url(#upd-bg-${uid})`}
                stroke={`url(#upd-rim-${uid})`}
                strokeWidth="2"
              />
            </svg>

            <div className="relative z-10 px-5 sm:px-6 pt-5 pb-5 text-center space-y-3.5">
              {/* Titre bicolore fidèle à la maquette (Blanc pur + Or métallisé) */}
              <h2
                id="drop-mandatory-update-title"
                className="text-[22px] sm:text-[24px] font-extrabold tracking-tight leading-[1.12]"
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
                className="mx-auto h-[1px] w-full bg-gradient-to-r from-transparent via-[#F5CA5C]/75 to-transparent"
              />

              {/* Description courte et nette */}
              <p
                id="drop-mandatory-update-desc"
                className="text-[12px] sm:text-[12.5px] text-[#C5CBD8] leading-relaxed px-1"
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

              {/* Liste aléatoire des nouveautés (inclut systématiquement « Correctifs de sécurité ») */}
              {!isApplying && randomizedReleaseNotes.length > 0 && (
                <div
                  data-testid="drop-update-changelog-box"
                  className="rounded-2xl bg-white/[0.03] border border-white/[0.08] px-3.5 py-2.5 text-left space-y-1.5"
                >
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#E5B84B]">
                    Nouveautés de cette version
                  </p>
                  <ul
                    data-testid="drop-update-changelog-list"
                    className="space-y-1 text-[11.5px] text-[#DCE1EC] leading-snug"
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

              {/* Bouton Carmin-Or sculpté OU barre de progression fluide pendant le chargement */}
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
                  <div className="p-[2px] rounded-full bg-gradient-to-b from-[#FFE69A]/45 via-[#DE1B34]/35 to-[#8B5D10]/45">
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

              {/* Pied de carte : filets horizontaux + signature officielle DROP · une entité de Mmedia Universe */}
              <div className="pt-1.5 flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-white/30 to-[#E5B84B]/65"
                />
                <DropEntitySignature className="shrink-0" />
                <span
                  aria-hidden="true"
                  className="h-[1px] flex-1 bg-gradient-to-l from-transparent via-white/30 to-[#E5B84B]/65"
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
