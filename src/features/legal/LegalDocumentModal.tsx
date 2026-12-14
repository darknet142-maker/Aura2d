import React, { useEffect, useState } from 'react';
import { FileText, MessageCircle, Scale, ShieldCheck, X } from 'lucide-react';
import { AccessibleModal } from '../../shared/ui/AccessibleModal';
import { DropEntitySignature } from '../../shared/ui/DropEntitySignature';
import {
  DROP_ORIGIN_SHORT,
  DROP_WHATSAPP_SUPPORT_DISPLAY,
  DROP_WHATSAPP_SUPPORT_URL,
  LEGAL_DOCUMENTS,
  LEGAL_DOCUMENTS_LIST,
  type LegalDocumentId,
} from './legalDocuments.data';

export interface LegalDocumentModalProps {
  isOpen: boolean;
  initialDocId: LegalDocumentId;
  onClose: () => void;
}

function getDocIcon(id: LegalDocumentId) {
  if (id === 'CONFIDENTIALITE') return ShieldCheck;
  if (id === 'MENTIONS_LEGALES') return Scale;
  return FileText;
}

export const LegalDocumentModal: React.FC<LegalDocumentModalProps> = ({
  isOpen,
  initialDocId,
  onClose,
}) => {
  const [activeDocId, setActiveDocId] = useState<LegalDocumentId>(initialDocId);

  useEffect(() => {
    if (isOpen) {
      setActiveDocId(initialDocId);
    }
  }, [isOpen, initialDocId]);

  const doc = LEGAL_DOCUMENTS[activeDocId];
  const ActiveIcon = getDocIcon(activeDocId);

  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={onClose}
      title={doc.fullTitle}
      overlayClassName="fixed inset-0 z-[165] bg-[#120A2E]/55 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
      contentClassName="w-full max-w-2xl max-h-[88dvh] bg-white border border-[#DBD2FA] rounded-3xl flex flex-col overflow-hidden shadow-[0_24px_64px_-12px_rgba(6,8,14,0.95)] focus:outline-none"
    >
      {/* En-tête */}
      <div className="px-5 py-4 border-b border-[#E6DFFF] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#FEF6E4] border border-[#F59E0B]/40 text-[#B45309] flex items-center justify-center shrink-0">
            <ActiveIcon className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-[#120A2E] truncate">
              {doc.fullTitle}
            </h2>
            <p className="text-[11px] text-[#5E6582]">
              Dernière mise à jour : {doc.lastUpdated}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le document légal"
          className="w-9 h-9 rounded-full bg-[#F2EEFF] hover:bg-[#EAE2FF] text-[#120A2E] flex items-center justify-center shrink-0 cursor-pointer transition"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Onglets 3 documents */}
      <div
        role="tablist"
        aria-label="Choisir un document légal"
        className="px-5 py-2.5 border-b border-[#E6DFFF] bg-white flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0"
      >
        {LEGAL_DOCUMENTS_LIST.map((item) => {
          const active = item.id === activeDocId;
          const TabIcon = getDocIcon(item.id);
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveDocId(item.id)}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap border transition cursor-pointer ${
                active
                  ? 'bg-[#681BFF] border-[#681BFF] text-white'
                  : 'bg-[#F7F4FF] border-[#E6DFFF] text-[#5E6582] hover:text-[#120A2E]'
              }`}
            >
              <TabIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{item.shortTitle}</span>
            </button>
          );
        })}
      </div>

      {/* Corps scrollable */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
        <p className="text-xs text-[#3F445C] bg-[#F2EEFF] border border-[#E6DFFF] rounded-xl p-3 leading-relaxed">
          {doc.subtitle}
        </p>

        {doc.sections.map((section) => (
          <section key={section.heading} className="space-y-1.5">
            <h3 className="text-xs sm:text-sm font-bold text-[#4C22B8]">
              {section.heading}
            </h3>
            {section.paragraphs.map((p, idx) => (
              <p
                key={idx}
                className="text-xs text-[#3F445C] leading-relaxed"
              >
                {p}
              </p>
            ))}
          </section>
        ))}
        <div className="pt-2 border-t border-[#E6DFFF] text-[11px] text-[#5E6582] flex flex-wrap items-center justify-between gap-2">
          <DropEntitySignature className="text-[9.5px] text-[#5E6582]" logoClassName="h-[8.5px] w-auto" />
          <span>Développée à {DROP_ORIGIN_SHORT}</span>
        </div>
      </div>

      {/* Pied de modale — 100 % interne avec accès direct support WhatsApp */}
      <div className="px-5 py-3 border-t border-[#E6DFFF] bg-white flex flex-wrap items-center justify-between gap-2 shrink-0">
        <a
          href={DROP_WHATSAPP_SUPPORT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[38px] px-3.5 rounded-xl bg-[#E9FBF7] hover:bg-[#D2F7EE] border border-[#0D9488]/30 text-xs font-bold text-[#0F766E] inline-flex items-center gap-2 transition"
        >
          <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Support WhatsApp · {DROP_WHATSAPP_SUPPORT_DISPLAY}</span>
        </a>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[38px] px-4 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE2FF] text-xs font-bold text-[#120A2E] cursor-pointer transition"
        >
          Fermer
        </button>
      </div>
    </AccessibleModal>
  );
};
