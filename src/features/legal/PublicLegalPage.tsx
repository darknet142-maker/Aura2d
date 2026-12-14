import React from 'react';
import { ArrowLeft, FileText, MessageCircle, Scale, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router';
import { DropOfficialLogo } from '../../components/CoverArtwork';
import { DropEntitySignature } from '../../shared/ui/DropEntitySignature';
import {
  DROP_FOUNDER_CEO,
  DROP_ORIGIN_DETAIL,
  DROP_WHATSAPP_SUPPORT_DISPLAY,
  DROP_WHATSAPP_SUPPORT_URL,
  LEGAL_DOCUMENTS,
  LEGAL_DOCUMENTS_LIST,
  type LegalDocumentId,
} from './legalDocuments.data';

export interface PublicLegalPageProps {
  docId: LegalDocumentId;
}

function getDocIcon(id: LegalDocumentId) {
  if (id === 'CONFIDENTIALITE') return ShieldCheck;
  if (id === 'MENTIONS_LEGALES') return Scale;
  return FileText;
}

export const PublicLegalPage: React.FC<PublicLegalPageProps> = ({ docId }) => {
  const doc = LEGAL_DOCUMENTS[docId];
  const Icon = getDocIcon(docId);

  return (
    <div className="min-h-[100dvh] w-full bg-[#F7F4FF] text-[#120A2E] flex flex-col">
      <header className="sticky top-0 z-20 border-b border-[#E6DFFF] bg-[#F7F4FF]/95 backdrop-blur-md">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/"
              aria-label="Retour à l'application Drop"
              className="min-h-[40px] px-3 rounded-xl bg-white hover:bg-[#F2EEFF] border border-[#DBD2FA] text-xs font-semibold text-[#120A2E] inline-flex items-center gap-1.5 shrink-0 transition"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Retour à Drop</span>
            </Link>
            <DropOfficialLogo className="h-[20px] w-auto max-w-[110px]" />
          </div>

          <nav aria-label="Documents légaux Drop" className="flex items-center gap-1.5">
            {LEGAL_DOCUMENTS_LIST.map((item) => {
              const active = item.id === docId;
              return (
                <Link
                  key={item.id}
                  to={item.slug}
                  aria-current={active ? 'page' : undefined}
                  className={`min-h-[36px] px-2.5 sm:px-3 rounded-xl text-xs font-bold inline-flex items-center transition ${
                    active
                      ? 'bg-[#681BFF] text-white'
                      : 'bg-white border border-[#E6DFFF] text-[#5E6582] hover:text-[#120A2E]'
                  }`}
                >
                  {item.shortTitle}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <div className="rounded-3xl bg-white border border-[#E6DFFF] p-5 sm:p-7 space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/12 border border-[#F59E0B]/40 text-[11px] font-bold text-[#B45309]">
            <Icon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Document officiel Drop • Mis à jour le {doc.lastUpdated}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-[#120A2E] tracking-tight">
            {doc.fullTitle}
          </h1>
          <p className="text-sm text-[#3F445C] leading-relaxed">{doc.subtitle}</p>
        </div>

        <article className="rounded-3xl bg-white border border-[#E6DFFF] p-5 sm:p-7 space-y-6">
          {doc.sections.map((sec) => (
            <section key={sec.heading} className="space-y-2">
              <h2 className="text-sm sm:text-base font-bold text-[#120A2E]">
                {sec.heading}
              </h2>
              {sec.paragraphs.map((p, idx) => (
                <p key={idx} className="text-sm text-[#3F445C] leading-relaxed">
                  {p}
                </p>
              ))}
            </section>
          ))}
        </article>

        <footer className="rounded-3xl bg-white border border-[#E6DFFF] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <DropEntitySignature className="text-[10px] font-medium text-[#4C22B8]" logoClassName="h-[9px] w-auto" />
            <p className="text-[11px] text-[#3F445C]">
              Co-fondateur &amp; PDG : {DROP_FOUNDER_CEO} • Développée à {DROP_ORIGIN_DETAIL}.
            </p>
          </div>
          <a
            href={DROP_WHATSAPP_SUPPORT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-4 rounded-xl bg-[#E9FBF7] hover:bg-[#D2F7EE] border border-[#0D9488]/30 text-xs font-bold text-[#0F766E] inline-flex items-center justify-center gap-2 shrink-0 transition"
          >
            <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Support WhatsApp · {DROP_WHATSAPP_SUPPORT_DISPLAY}</span>
          </a>
        </footer>
      </main>
    </div>
  );
};
