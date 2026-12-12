import React, { useId, useState } from 'react';
import { AlertTriangle, CheckCircle2, Flag, Loader2, ShieldAlert, X } from 'lucide-react';
import { AccessibleModal } from '../../shared/ui/AccessibleModal';

export type ProAbuseCategory =
  | 'ARNAQUE_PAIEMENT'
  | 'USURPATION_IDENTITE'
  | 'VOL_OEUVRE_DROITS'
  | 'HARCELEMENT_PROPOS'
  | 'CONTENU_INAPPROPRIE'
  | 'SPAM_DEMARCHAGE';

export interface ProAbuseReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  token: string;
  reportedPortalId: string;
  reportedName: string;
  targetKind: 'PROFILE' | 'DEMO' | 'COLLABORATION_CHAT' | 'REVIEW';
  targetRefId?: string | null;
  targetLabel?: string;
  onSubmitted?: (msg: string) => void;
}

const CATEGORIES: { value: ProAbuseCategory; label: string; desc: string }[] = [
  {
    value: 'ARNAQUE_PAIEMENT',
    label: 'Tentative d’arnaque / paiement abusif',
    desc: 'Demande de fonds frauduleuse, non-livraison après acompte ou faux tarifs.',
  },
  {
    value: 'USURPATION_IDENTITE',
    label: 'Usurpation d’identité / faux profil',
    desc: 'Se fait passer pour un réalisateur, artiste, studio ou label officiel.',
  },
  {
    value: 'VOL_OEUVRE_DROITS',
    label: 'Vol de beat, clip ou démo sans droits',
    desc: 'Publie une démo volée ou utilise une œuvre sans autorisation ni crédit.',
  },
  {
    value: 'HARCELEMENT_PROPOS',
    label: 'Harcèlement / propos déplacés',
    desc: 'Menaces, insultes ou comportement non professionnel dans les échanges.',
  },
  {
    value: 'CONTENU_INAPPROPRIE',
    label: 'Contenu inapproprié ou trompeur',
    desc: 'Démo choquante, hors-sujet ou ne correspondant pas à la prestation.',
  },
  {
    value: 'SPAM_DEMARCHAGE',
    label: 'Spam / démarchage massif',
    desc: 'Envoi répété de messages ou campagnes abusives.',
  },
];

export const ProAbuseReportModal: React.FC<ProAbuseReportModalProps> = ({
  isOpen,
  onClose,
  token,
  reportedPortalId,
  reportedName,
  targetKind,
  targetRefId = null,
  targetLabel,
  onSubmitted,
}) => {
  const [category, setCategory] = useState<ProAbuseCategory>('ARNAQUE_PAIEMENT');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const detailsId = useId();

  const handleClose = () => {
    setErrorMsg(null);
    setDone(false);
    setDetails('');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (details.trim().length < 10) {
      setErrorMsg('Décrivez précisément les faits (au moins 10 caractères) pour aider la modération.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/partner/network/reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          reportedPortalId,
          targetKind,
          targetRefId,
          category,
          details: details.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setErrorMsg(data.message || 'Impossible d’envoyer ce signalement.');
        return;
      }
      setDone(true);
      onSubmitted?.(`Signalement transmis de manière confidentielle à la modération DROP (${reportedName}).`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={handleClose}
      title={`Signaler ${reportedName}`}
      overlayClassName="fixed inset-0 z-[210] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-md"
      contentClassName="relative w-full max-w-lg rounded-t-[26px] sm:rounded-[26px] bg-[#0B0E17] border border-white/[0.12] shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] text-[#F5F2EB] focus:outline-none"
    >
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.08]">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
          <h3 className="text-sm font-extrabold text-white truncate">
            Signaler un abus — {reportedName}
          </h3>
        </div>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Fermer la fenêtre de signalement"
          className="w-9 h-9 rounded-full text-[#94A3B8] hover:text-white hover:bg-white/[0.08] flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-5 overflow-y-auto space-y-4">
        {done ? (
          <div className="py-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center mx-auto text-emerald-300">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-extrabold text-white">Signalement enregistré</h4>
            <p className="text-xs text-[#A3A9BA] leading-relaxed">
              L’équipe de modération DROP va examiner ce dossier de façon confidentielle et prendre les mesures nécessaires (retrait de démo ou suspension du portail si l’abus est avéré).
            </p>
            <button
              type="button"
              onClick={handleClose}
              className="min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
            >
              Fermer
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {targetLabel && (
              <div className="px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs text-[#CBD5E1]">
                Élément ciblé : <strong className="text-white">{targetLabel}</strong>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="space-y-2">
              <span className="block text-xs font-bold text-[#CBD5E1]">Motif du signalement</span>
              <div className="space-y-1.5">
                {CATEGORIES.map((c) => {
                  const selected = category === c.value;
                  return (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setCategory(c.value)}
                      aria-pressed={selected}
                      className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                        selected
                          ? 'bg-rose-500/15 border-rose-400/50'
                          : 'bg-[#07090F] border-white/[0.08] hover:border-white/20'
                      }`}
                    >
                      <span className="block text-xs font-bold text-white">{c.label}</span>
                      <span className="block text-[11px] text-[#94A3B8] mt-0.5">{c.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor={detailsId} className="block text-xs font-bold text-[#CBD5E1]">
                Détails et contexte (strictement confidentiel pour l’Admin DROP)
              </label>
              <textarea
                id={detailsId}
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                maxLength={1200}
                required
                placeholder="Décrivez précisément ce qui s’est passé (date, prestation concernée, comportement constaté)..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#07090F] border border-white/15 text-xs text-white placeholder:text-[#64748B] focus:outline-none focus:border-rose-400 resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleClose}
                className="min-h-[44px] px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-semibold text-[#CBD5E1] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Envoyer le signalement</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </AccessibleModal>
  );
};
