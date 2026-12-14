import React, { useEffect, useState } from 'react';
import { Check, Layers, ShieldAlert, X } from 'lucide-react';
import { AccessibleModal } from '../../../shared/ui/AccessibleModal';
import type { ReactSeriesMetadata } from '../types/social-feed.types';

export const REPORT_REASONS = [
  { id: 'INAPPROPRIATE', label: 'Contenu inapproprié ou choquant' },
  { id: 'HARASSMENT', label: 'Harcèlement, menaces ou diffamation' },
  { id: 'HATE_SPEECH', label: 'Discours haineux ou discrimination' },
  { id: 'COPYRIGHT', label: 'Violation de droits d’auteur / plagiat' },
  { id: 'SPAM', label: 'Spam, arnaque ou lien suspect' },
  { id: 'OTHER', label: 'Autre motif (précisez ci-dessous)' },
] as const;

export interface ReportConfirmOptions {
  reporterExplanation?: string;
  reportScope?: 'POST' | 'SERIES';
  seriesId?: string;
}

export interface ReportContentModalProps {
  isOpen: boolean;
  postId: string;
  authorName: string;
  seriesMeta?: ReactSeriesMetadata | null;
  onConfirmReport: (
    postId: string,
    reasonId: string,
    options?: ReportConfirmOptions
  ) => void;
  onClose: () => void;
}

const MAX_EXPLANATION_CHARS = 500;

export const ReportContentModal: React.FC<ReportContentModalProps> = ({
  isOpen,
  postId,
  authorName,
  seriesMeta = null,
  onConfirmReport,
  onClose,
}) => {
  const [selectedReason, setSelectedReason] = useState<string>('INAPPROPRIATE');
  const [reportScope, setReportScope] = useState<'POST' | 'SERIES'>('POST');
  const [explanation, setExplanation] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      setSelectedReason('INAPPROPRIATE');
      setReportScope('POST');
      setExplanation('');
    }
  }, [isOpen, postId]);

  const trimmedExplanation = explanation.trim();
  const requiresExplanation = selectedReason === 'OTHER' && trimmedExplanation.length < 6;

  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={onClose}
      title="Signaler cette publication"
      description="Sélectionnez le motif et expliquez précisément le problème à l’équipe de modération DROP"
      contentClassName="w-full max-w-md max-h-[90dvh] rounded-t-3xl sm:rounded-2xl bg-[#0D1018] border border-white/[0.12] flex flex-col overflow-hidden focus:outline-none"
    >
      <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center text-rose-400 shrink-0">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-[#F8FAFC] truncate">
              Signaler un contenu
            </h3>
            <p className="text-[11px] text-[#94A3B8] truncate">
              Publication de {authorName}
              {seriesMeta ? ` · Série « ${seriesMeta.seriesTitle} »` : ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-[#A3A9BA] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
        {/* Portée du signalement si la publication appartient à une Série */}
        {seriesMeta && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#C8AE74] inline-flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Portée du signalement</span>
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="report-scope-post-btn"
                onClick={() => setReportScope('POST')}
                className={`p-2.5 rounded-xl border text-left text-[11.5px] font-bold transition cursor-pointer ${
                  reportScope === 'POST'
                    ? 'bg-[#DE1B34]/18 border-[#DE1B34]/55 text-white'
                    : 'bg-[#131722] border-white/10 text-[#94A3B8] hover:text-white'
                }`}
              >
                Uniquement Ép. {seriesMeta.episodeNumber}
              </button>
              <button
                type="button"
                data-testid="report-scope-series-btn"
                onClick={() => setReportScope('SERIES')}
                className={`p-2.5 rounded-xl border text-left text-[11.5px] font-bold transition cursor-pointer ${
                  reportScope === 'SERIES'
                    ? 'bg-[#DE1B34]/18 border-[#DE1B34]/55 text-white'
                    : 'bg-[#131722] border-white/10 text-[#94A3B8] hover:text-white'
                }`}
              >
                Toute la série
              </button>
            </div>
          </div>
        )}

        {/* Motif du signalement */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#CBD5E1]">
            1. Choisissez le motif principal :
          </p>
          <div className="space-y-1.5">
            {REPORT_REASONS.map((reason) => {
              const isSelected = selectedReason === reason.id;
              return (
                <button
                  key={reason.id}
                  type="button"
                  onClick={() => setSelectedReason(reason.id)}
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-left text-xs transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#DE1B34]/18 border-[#DE1B34]/55 text-[#F8FAFC] font-bold'
                      : 'bg-[#131722] border-white/10 text-[#A3A9BA] hover:text-[#F8FAFC]'
                  }`}
                >
                  <span>{reason.label}</span>
                  {isSelected && <Check className="w-4 h-4 text-rose-400 shrink-0 ml-2" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Explication libre pour la modération */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="report-explanation-input"
              className="text-xs font-semibold text-[#CBD5E1]"
            >
              2. Expliquez le problème{' '}
              <span className="text-[#8E95A8] font-normal">
                {selectedReason === 'OTHER' ? '(obligatoire)' : '(recommandé)'}
              </span>
            </label>
            <span className="text-[10.5px] text-[#8E95A8] tabular-nums">
              {explanation.length}/{MAX_EXPLANATION_CHARS}
            </span>
          </div>
          <textarea
            id="report-explanation-input"
            data-testid="report-explanation-textarea"
            rows={3}
            maxLength={MAX_EXPLANATION_CHARS}
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            placeholder="Décrivez précisément ce qui pose problème (passage précis, usurpation, lien frauduleux, propos…) afin que la modération DROP agisse rapidement."
            className="w-full rounded-xl bg-[#090B12] border border-white/[0.12] px-3 py-2.5 text-xs text-white placeholder-[#6B7285] focus:outline-none focus:border-[#DE1B34] resize-none leading-relaxed"
          />
          {requiresExplanation && (
            <p className="text-[11px] text-amber-300">
              Précisez brièvement le motif (au moins 6 caractères) pour envoyer ce signalement.
            </p>
          )}
        </div>
      </div>

      <div className="px-4 sm:px-5 py-3.5 border-t border-white/10 bg-[#090B11] flex items-center justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-[#CBD5E1] hover:text-white cursor-pointer"
        >
          Annuler
        </button>
        <button
          type="button"
          data-testid="report-submit-btn"
          disabled={requiresExplanation}
          onClick={() => {
            onConfirmReport(postId, selectedReason, {
              reporterExplanation: trimmedExplanation || undefined,
              reportScope: seriesMeta ? reportScope : 'POST',
              seriesId: seriesMeta?.seriesId,
            });
            onClose();
          }}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] disabled:opacity-45 text-xs font-extrabold text-white cursor-pointer active:scale-95 transition"
        >
          Envoyer le signalement
        </button>
      </div>
    </AccessibleModal>
  );
};
