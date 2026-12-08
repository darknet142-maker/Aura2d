import React, { useEffect, useState } from 'react';
import { DownloadCloud, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { SPRING_DRAWER, SPRING_SNAPPY } from './springMotion';

export interface MandatoryAppUpdateModalProps {
  isOpen: boolean;
  isApplying: boolean;
  staleChunkDetected?: boolean;
  signatureText?: string;
  onConfirmUpdate: () => void;
}

const LOADING_STEPS = [
  'Sauvegarde de votre lecture et de votre position…',
  'Téléchargement des nouveautés Drop…',
  'Synchronisation du moteur audio haute fidélité…',
  'Finalisation et lancement de la nouvelle version…',
] as const;

/**
 * Carte modale de mise à jour OBLIGATOIRE centrée à l'écran :
 * - Cover promotionnelle Drop (studio casque + ondes or & rubis)
 * - Impossible à fermer, ignorer ou contourner (aucun bouton fermer, clic extérieur bloqué, Escape bloqué)
 * - Animation de chargement fluide et agréable pendant l'installation de la mise à jour
 */
export const MandatoryAppUpdateModal: React.FC<MandatoryAppUpdateModalProps> = ({
  isOpen,
  isApplying,
  staleChunkDetected = false,
  signatureText = 'Drop, une entité de Mmedia Universe',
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

    setProgressPct(14);
    const t1 = window.setTimeout(() => setProgressPct(42), 340);
    const t2 = window.setTimeout(() => setProgressPct(74), 760);
    const t3 = window.setTimeout(() => setProgressPct(94), 1200);
    const t4 = window.setTimeout(() => setProgressPct(100), 1520);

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

  return (
    <div
      role="presentation"
      data-testid="drop-mandatory-update-backdrop"
      onClick={(e) => {
        // Impossible d'ignorer la mise à jour en cliquant en dehors
        e.preventDefault();
        e.stopPropagation();
      }}
      className="fixed inset-0 z-[220] bg-[#06080D]/88 backdrop-blur-md flex items-center justify-center p-4"
    >
      <motion.div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="drop-mandatory-update-title"
        aria-describedby="drop-mandatory-update-desc"
        data-testid="drop-mandatory-update-modal"
        initial={{ opacity: 0, scale: 0.94, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={SPRING_DRAWER}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[420px] rounded-[28px] overflow-hidden bg-[#0D1017] border border-white/[0.12] shadow-[0_28px_80px_rgba(0,0,0,0.9)] text-[#F5F2EB]"
      >
        {/* Cover éditoriale promo Drop */}
        <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#080A0F]">
          <img
            src="/drop-update-cover.jpg"
            alt="Nouvelle mise à jour Drop"
            loading="eager"
            decoding="async"
            draggable={false}
            className={`w-full h-full object-cover transition-transform duration-700 ${
              isApplying ? 'scale-105' : 'scale-100'
            }`}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0D1017] via-[#0D1017]/25 to-black/20"
          />

          {/* Logo Drop + pastille mise à jour */}
          <div className="absolute top-3.5 left-4 right-4 flex items-center justify-between gap-2">
            <img
              src="/drop-logo.png"
              alt="Drop"
              draggable={false}
              className="h-[24px] w-auto max-w-[110px] object-contain"
            />
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#080A0F]/80 backdrop-blur-md border border-amber-400/35 text-[11px] font-bold text-[#FDE68A]">
              <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Mise à jour</span>
            </span>
          </div>

          {/* Ondes audio subtiles animées uniquement pendant le chargement */}
          {isApplying && (
            <div
              aria-hidden="true"
              className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-end gap-1.5 h-6"
            >
              {[0, 1, 2, 3, 4].map((bar) => (
                <motion.span
                  key={bar}
                  className="w-1 rounded-full bg-gradient-to-t from-[#DE1B34] to-[#F59E0B]"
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
                ? 'Mise à jour de Drop en cours'
                : 'Une nouvelle version de Drop est prête'}
            </h2>
            <p
              id="drop-mandatory-update-desc"
              className="text-xs sm:text-[13px] text-[#A3A9BA] leading-relaxed"
            >
              {isApplying
                ? LOADING_STEPS[activeStepIndex]
                : staleChunkDetected
                  ? 'Installez cette mise à jour maintenant pour profiter de la dernière version et continuer sans interruption.'
                  : 'Profitez des dernières améliorations audio et nouveautés. Votre position et votre lecture seront restaurées automatiquement.'}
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
                  className="h-full rounded-full bg-gradient-to-r from-[#DE1B34] via-[#F59E0B] to-[#FDE68A]"
                  initial={{ width: '8%' }}
                  animate={{ width: `${Math.max(12, progressPct)}%` }}
                  transition={{ duration: 0.38, ease: 'easeOut' }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#CBD5E1] tabular-nums">
                <span>Installation sécurisée</span>
                <span className="text-[#FDE68A]">{progressPct}%</span>
              </div>
            </div>
          ) : (
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              transition={SPRING_SNAPPY}
              onClick={onConfirmUpdate}
              className="w-full min-h-[50px] px-5 rounded-2xl bg-[#DE1B34] hover:bg-[#c5172e] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <DownloadCloud className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Mettre à jour maintenant</span>
            </motion.button>
          )}

          <p className="text-[10px] text-[#7A8399] pt-0.5">
            {signatureText}
          </p>
        </div>
      </motion.div>
    </div>
  );
};
