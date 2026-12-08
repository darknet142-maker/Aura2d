import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { SPRING_DRAWER } from './springMotion';
import { DropEntitySignature } from './DropEntitySignature';

export interface MandatoryAppUpdateModalProps {
  isOpen: boolean;
  isApplying: boolean;
  staleChunkDetected?: boolean;
  onConfirmUpdate: () => void;
}

const LOADING_STEPS = [
  'Sauvegarde de votre lecture et de votre position…',
  'Chargement de la nouvelle version…',
  'Synchronisation du moteur audio…',
  'Finalisation et ouverture de Drop…',
] as const;

/**
 * Carte modale de mise à jour OBLIGATOIRE centrée à l'écran :
 * - Rendue dans un portail `document.body` avec `pointer-events-auto` et `z-[9999]`
 *   (jamais bloquée par un Dialog Radix ou un overlay sous-jacent)
 * - Cover promo WebP ultra-légère (8,5 Ko) préchargée pour affichage instantané même en faible connexion
 * - Zéro icône générique/IA, zéro bouton fermer / Plus tard, clic extérieur et Escape neutralisés
 * - Animation de chargement fluide pendant la mise à jour
 */
export const MandatoryAppUpdateModal: React.FC<MandatoryAppUpdateModalProps> = ({
  isOpen,
  isApplying,
  staleChunkDetected = false,
  onConfirmUpdate,
}) => {
  const [progressPct, setProgressPct] = useState(0);

  // Bloque explicitement la touche Escape tant que la modale obligatoire est ouverte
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

  // Animation de progression fluide dès que l'utilisateur lance la mise à jour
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
      className="fixed inset-0 z-[9999] pointer-events-auto bg-[#06080D]/88 backdrop-blur-md flex items-center justify-center p-4"
    >
      <motion.div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="drop-mandatory-update-title"
        aria-describedby="drop-mandatory-update-desc"
        data-testid="drop-mandatory-update-modal"
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={SPRING_DRAWER}
        className="w-full max-w-[408px] pointer-events-auto rounded-[28px] overflow-hidden bg-[#0D1017] border border-white/[0.12] shadow-[0_28px_80px_rgba(0,0,0,0.92)] text-[#F5F2EB]"
      >
        {/* Cover promo ultra-légère (8,5 Ko WebP + fallback 12 Ko JPG) avec fond dégradé instantané */}
        <div
          className="relative aspect-[16/9] w-full overflow-hidden"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, #241914 0%, #0D1017 72%, #080A0F 100%)',
          }}
        >
          <picture>
            <source srcSet="/drop-update-cover.webp" type="image/webp" />
            <img
              src="/drop-update-cover.jpg"
              alt="Nouvelle mise à jour Drop"
              loading="eager"
              decoding="sync"
              fetchPriority="high"
              draggable={false}
              className={`w-full h-full object-cover transition-transform duration-700 ${
                isApplying ? 'scale-105' : 'scale-100'
              }`}
            />
          </picture>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D1017] via-[#0D1017]/20 to-black/15"
          />

          {/* Logo Drop + pastille texte pure (zéro icône inutile) */}
          <div className="pointer-events-none absolute top-3.5 left-4 right-4 flex items-center justify-between gap-2">
            <picture>
              <source srcSet="/drop-logo.webp" type="image/webp" />
              <img
                src="/drop-logo.png"
                alt="DROP"
                draggable={false}
                className="h-[22px] w-auto max-w-[105px] object-contain"
              />
            </picture>
            <span className="px-2.5 py-1 rounded-full bg-[#080A0F]/82 backdrop-blur-md border border-white/[0.14] text-[11px] font-semibold tracking-wide text-[#F5E6C8]">
              Mise à jour
            </span>
          </div>

          {/* Ondes audio minimalistes animées uniquement pendant le chargement */}
          {isApplying && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 flex items-end gap-1.5 h-6"
            >
              {[0, 1, 2, 3, 4].map((bar) => (
                <motion.span
                  key={bar}
                  className="w-1 rounded-full bg-gradient-to-t from-[#DE1B34] to-[#F4C97A]"
                  animate={{
                    height: ['8px', '22px', '10px', '18px', '8px'],
                  }}
                  transition={{
                    duration: 0.9,
                    repeat: Infinity,
                    delay: bar * 0.12,
                    ease: 'easeInOut',
                  }}
                />
              ))}
            </div>
          )}
        </div>

        {/* Contenu centré et épuré */}
        <div className="px-6 pt-3 pb-6 text-center space-y-4">
          <div className="space-y-1.5">
            <h2
              id="drop-mandatory-update-title"
              className="text-lg sm:text-xl font-extrabold tracking-tight text-white"
            >
              {isApplying
                ? 'Mise à jour en cours'
                : 'Une nouvelle version est disponible'}
            </h2>
            <p
              id="drop-mandatory-update-desc"
              className="text-xs sm:text-[13px] text-[#A3A9BA] leading-relaxed"
            >
              {isApplying
                ? LOADING_STEPS[activeStepIndex]
                : staleChunkDetected
                  ? 'Installez cette mise à jour maintenant pour continuer sans interruption.'
                  : 'Profitez des dernières améliorations. Votre lecture et votre position seront restaurées automatiquement.'}
            </p>
          </div>

          {isApplying ? (
            <div
              role="progressbar"
              aria-label="Progression de la mise à jour Drop"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPct}
              data-testid="drop-update-progress-bar"
              className="space-y-2 pt-1"
            >
              <div className="h-2.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-[#DE1B34] via-[#F59E0B] to-[#F4C97A]"
                  initial={{ width: '10%' }}
                  animate={{ width: `${Math.max(12, progressPct)}%` }}
                  transition={{ duration: 0.35, ease: 'easeOut' }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#CBD5E1] tabular-nums">
                <span>Installation sécurisée</span>
                <span className="text-[#F4C97A]">{progressPct}%</span>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onConfirmUpdate()}
              className="w-full min-h-[50px] px-5 rounded-2xl bg-[#DE1B34] hover:bg-[#c5172e] active:scale-[0.985] text-white text-sm font-extrabold flex items-center justify-center transition cursor-pointer touch-manipulation"
            >
              Mettre à jour maintenant
            </button>
          )}

          <div className="pt-0.5 flex justify-center">
            <DropEntitySignature className="text-[10.5px] text-[#7E869B]" logoClassName="h-[10px] w-auto" />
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
