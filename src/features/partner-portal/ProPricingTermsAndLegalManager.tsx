import React, { useState } from 'react';
import {
  Check,
  Coins,
  FileCheck2,
  Loader2,
  Plus,
  Scale,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  ASSISTED_COMMERCIAL_PRESETS,
  EMPTY_COMMERCIAL_TERMS,
  EMPTY_LEGAL_PROFILE,
  formatPricingPackageBadge,
  generateAssistedProLegalTemplates,
  PRO_LEGAL_STATUS_OPTIONS,
  type ProCommercialTermsConfig,
  type ProLegalProfile,
  type ProPricingMode,
  type ProPricingPackageItem,
} from '../../shared/constants/proCommercialAndLegal.config';

export interface ProPricingTermsAndLegalManagerProps {
  token: string;
  entityName: string;
  professionLabel: string;
  city?: string;
  initialPackages?: ProPricingPackageItem[];
  initialCommercialTerms?: ProCommercialTermsConfig;
  initialLegalProfile?: ProLegalProfile;
  onSaved: () => Promise<void>;
  onNotice: (msg: string) => void;
}

export const ProPricingTermsAndLegalManager: React.FC<ProPricingTermsAndLegalManagerProps> = ({
  token,
  entityName,
  professionLabel,
  city = 'Libreville, Gabon',
  initialPackages = [],
  initialCommercialTerms,
  initialLegalProfile,
  onSaved,
  onNotice,
}) => {
  const [section, setSection] = useState<'PRICING' | 'CLAUSES' | 'LEGAL'>('PRICING');
  const [packages, setPackages] = useState<ProPricingPackageItem[]>(initialPackages);
  const [commercialTerms, setCommercialTerms] = useState<ProCommercialTermsConfig>({
    ...EMPTY_COMMERCIAL_TERMS,
    ...(initialCommercialTerms || {}),
  });
  const [legalProfile, setLegalProfile] = useState<ProLegalProfile>({
    ...EMPTY_LEGAL_PROFILE,
    companyOrTradeName: initialLegalProfile?.companyOrTradeName || entityName,
    businessAddress: initialLegalProfile?.businessAddress || city,
    ...(initialLegalProfile || {}),
  });

  // Ajout rapide d'une prestation tarifaire
  const [pkgTitle, setPkgTitle] = useState('');
  const [pkgMode, setPkgMode] = useState<ProPricingMode>('FIXED');
  const [pkgPrice, setPkgPrice] = useState('150000');
  const [pkgMaxPrice, setPkgMaxPrice] = useState('350000');
  const [pkgUnit, setPkgUnit] = useState('par projet');
  const [pkgDays, setPkgDays] = useState('7');
  const [pkgNegotiable, setPkgNegotiable] = useState(true);
  const [pkgDetails, setPkgDetails] = useState('');

  const [saving, setSaving] = useState(false);

  const handleAddPackage = () => {
    if (pkgTitle.trim().length < 2) return;
    const minVal = Math.max(0, Math.floor(Number(pkgPrice) || 0));
    const maxVal =
      pkgMode === 'RANGE' ? Math.max(minVal, Math.floor(Number(pkgMaxPrice) || minVal)) : null;

    const item: ProPricingPackageItem = {
      id: `pkg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      title: pkgTitle.trim(),
      pricingMode: pkgMode,
      priceFcfa: pkgMode === 'ON_QUOTE' ? Math.max(0, Math.floor(Number(pkgPrice) || 0)) : minVal,
      maxPriceFcfa: maxVal,
      unitLabel: pkgUnit.trim() || 'par projet',
      deliveryDays: Math.max(0, Math.min(365, Math.floor(Number(pkgDays) || 0))),
      negotiable: pkgNegotiable,
      details: pkgDetails.trim(),
    };

    setPackages((prev) => [...prev, item].slice(0, 20));
    setPkgTitle('');
    setPkgDetails('');
  };

  const toggleClauseOption = (
    field: Exclude<keyof ProCommercialTermsConfig, 'customNegotiationNote'>,
    option: string
  ) => {
    setCommercialTerms((prev) => {
      const current = prev[field];
      const next = current.includes(option)
        ? current.filter((x) => x !== option)
        : [...current, option];
      return { ...prev, [field]: next };
    });
  };

  const handleGenerateLegalDraft = () => {
    const generated = generateAssistedProLegalTemplates({
      entityName,
      professionLabel,
      city,
      legalProfile,
      commercialTerms,
    });
    setLegalProfile((prev) => ({
      ...prev,
      cguText: generated.cguText,
      mentionsLegalesText: generated.mentionsLegalesText,
      privacyAndRightsNotice: generated.privacyAndRightsNotice,
    }));
    onNotice(
      'Modèle complet CGU & Mentions légales généré à partir de vos clauses. Relisez, personnalisez puis enregistrez.'
    );
  };

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      const fixedOrRangeMin = packages
        .filter((p) => p.priceFcfa > 0)
        .map((p) => p.priceFcfa);
      const fixedOrRangeMax = packages
        .map((p) => p.maxPriceFcfa || p.priceFcfa)
        .filter((v) => v > 0);
      const computedMin = fixedOrRangeMin.length > 0 ? Math.min(...fixedOrRangeMin) : undefined;
      const computedMax = fixedOrRangeMax.length > 0 ? Math.max(...fixedOrRangeMax) : undefined;

      const summaryClauses = [
        ...commercialTerms.paymentDelayOptions,
        ...commercialTerms.volumeDiscountOptions,
        ...commercialTerms.cancellationClauses,
        ...commercialTerms.latePenaltyClauses,
      ]
        .slice(0, 4)
        .join(' · ');

      const res = await fetch('/api/partner/me/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          pricingPackages: packages,
          commercialTerms,
          legalProfile: {
            legalStatus: legalProfile.legalStatus,
            companyOrTradeName: legalProfile.companyOrTradeName,
            registrationNumber: legalProfile.registrationNumber,
            businessAddress: legalProfile.businessAddress,
            professionalContact: legalProfile.professionalContact,
            cguText: legalProfile.cguText,
            mentionsLegalesText: legalProfile.mentionsLegalesText,
            privacyAndRightsNotice: legalProfile.privacyAndRightsNotice,
          },
          ...(computedMin !== undefined ? { minRateFcfa: computedMin } : {}),
          ...(computedMax !== undefined ? { maxRateFcfa: computedMax } : {}),
          ...(summaryClauses ? { termsAndConditions: summaryClauses } : {}),
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        onNotice(err.message || 'Impossible d’enregistrer vos tarifs et mentions légales.');
        return;
      }
      onNotice('Tarifs, clauses commerciales, CGU & mentions légales publiés sur votre profil public !');
      await onSaved();
    } finally {
      setSaving(false);
    }
  };

  const selectedClausesTotal =
    commercialTerms.paymentDelayOptions.length +
    commercialTerms.volumeDiscountOptions.length +
    commercialTerms.cancellationClauses.length +
    commercialTerms.latePenaltyClauses.length +
    commercialTerms.deliverablesAndRightsClauses.length;

  return (
    <section className="rounded-2xl bg-white border border-[#E2E5F1] p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h3 className="text-sm sm:text-base font-black text-[#2E2A68] flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#0284C7]" aria-hidden="true" />
            <span>Tarifs &amp; Devis, Clauses Assistées &amp; CGU / Mentions Légales</span>
          </h3>
          <p className="text-xs text-[#3F445C] max-w-2xl">
            Configurez vos différents prix (fixe, fourchette ou sur devis), sélectionnez vos clauses négociables (délais de paiement, tarifs dégressifs, résiliation, pénalités) et publiez vos propres CGU &amp; mentions légales consultables publiquement.
          </p>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSaveAll()}
          className="min-h-[42px] px-4 rounded-xl bg-[#5448EE] hover:bg-[#4336DF] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition disabled:opacity-50 shrink-0"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileCheck2 className="w-4 h-4" />}
          <span>Enregistrer &amp; Publier</span>
        </button>
      </div>

      {/* Onglets internes du configurateur */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-[#EEF0F8] border border-[#E2E5F1] w-fit">
        {(
          [
            { id: 'PRICING', label: 'Grille Tarifaire & Sur Devis', count: packages.length, icon: Coins },
            {
              id: 'CLAUSES',
              label: 'Clauses Commerciales Assistées',
              count: selectedClausesTotal,
              icon: SlidersHorizontal,
            },
            {
              id: 'LEGAL',
              label: 'Mes CGU & Mentions Légales',
              count: legalProfile.cguText.trim() || legalProfile.mentionsLegalesText.trim() ? 1 : 0,
              icon: Scale,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                section === tab.id
                  ? 'bg-[#5448EE] text-white'
                  : 'text-[#5E6582] hover:text-[#08051B] hover:bg-[#E4E7F4]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
              {tab.count > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-black/30 text-[10px] font-black tabular-nums">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* SECTION 1 : GRILLE TARIFAIRE MULTI-PRESTATIONS + SUR DEVIS */}
      {section === 'PRICING' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-[#EEF0F8] border border-[#E2E5F1] space-y-3">
            <h4 className="text-xs font-extrabold text-[#B45309] flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter un tarif ou une prestation sur devis</span>
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="space-y-1 text-[11px]">
                <span className="text-[#2E2A68] font-semibold">Nom de la prestation</span>
                <input
                  type="text"
                  value={pkgTitle}
                  onChange={(e) => setPkgTitle(e.target.value)}
                  placeholder="Ex : Clip 4K + Drone, Mixage Mastering, Beat Exclusif…"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-white border border-[#D5DAEE] text-xs text-[#08051B]"
                />
              </label>

              <label className="space-y-1 text-[11px]">
                <span className="text-[#2E2A68] font-semibold">Mode de tarification</span>
                <select
                  value={pkgMode}
                  onChange={(e) => setPkgMode(e.target.value as ProPricingMode)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-white border border-[#D5DAEE] text-xs text-[#08051B]"
                >
                  <option value="FIXED">Prix fixe (FCFA)</option>
                  <option value="RANGE">Fourchette Min – Max (FCFA)</option>
                  <option value="ON_QUOTE">Sur devis (prix modulable selon le client)</option>
                </select>
              </label>

              <label className="space-y-1 text-[11px]">
                <span className="text-[#2E2A68] font-semibold">Unité</span>
                <select
                  value={pkgUnit}
                  onChange={(e) => setPkgUnit(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-white border border-[#D5DAEE] text-xs text-[#08051B]"
                >
                  <option value="par projet">par projet</option>
                  <option value="par titre">par titre</option>
                  <option value="par clip">par clip</option>
                  <option value="par journée">par journée</option>
                  <option value="par heure">par heure</option>
                  <option value="par pack">par pack</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1 text-[11px]">
                <span className="text-[#2E2A68] font-semibold">
                  {pkgMode === 'ON_QUOTE'
                    ? 'Prix indicatif minimum FCFA (0 = 100 % sur devis)'
                    : pkgMode === 'RANGE'
                      ? 'Prix minimum (FCFA)'
                      : 'Prix (FCFA)'}
                </span>
                <input
                  type="number"
                  min={0}
                  value={pkgPrice}
                  onChange={(e) => setPkgPrice(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-white border border-[#D5DAEE] text-xs text-[#08051B]"
                />
              </label>

              {pkgMode === 'RANGE' && (
                <label className="space-y-1 text-[11px]">
                  <span className="text-[#2E2A68] font-semibold">Prix maximum (FCFA)</span>
                  <input
                    type="number"
                    min={0}
                    value={pkgMaxPrice}
                    onChange={(e) => setPkgMaxPrice(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-white border border-[#D5DAEE] text-xs text-[#08051B]"
                  />
                </label>
              )}

              <label className="space-y-1 text-[11px]">
                <span className="text-[#2E2A68] font-semibold">Délai indicatif (jours)</span>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={pkgDays}
                  onChange={(e) => setPkgDays(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-white border border-[#D5DAEE] text-xs text-[#08051B]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              <input
                type="text"
                value={pkgDetails}
                onChange={(e) => setPkgDetails(e.target.value)}
                placeholder="Ce qui est inclus (ex : 1 journée tournage + montage + étalonnage, options en supplément sur devis…)"
                className="md:col-span-7 min-h-[40px] px-3 rounded-xl bg-white border border-[#D5DAEE] text-xs text-[#08051B]"
              />
              <label className="md:col-span-3 inline-flex items-center gap-2 text-xs text-[#2E2A68] cursor-pointer">
                <input
                  type="checkbox"
                  checked={pkgNegotiable}
                  onChange={(e) => setPkgNegotiable(e.target.checked)}
                  className="accent-[#DE1B34]"
                />
                <span>Tarif négociable</span>
              </label>
              <button
                type="button"
                disabled={pkgTitle.trim().length < 2}
                onClick={handleAddPackage}
                className="md:col-span-2 min-h-[40px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#07090F] text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter</span>
              </button>
            </div>
          </div>

          {packages.length === 0 ? (
            <p className="text-xs text-[#3F445C]">
              Aucune prestation ajoutée. Ajoutez vos tarifs fixes, fourchettes ou offres « Sur devis » ci-dessus, puis cliquez sur « Enregistrer &amp; Publier ».
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {packages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="p-3.5 rounded-xl bg-[#EEF0F8] border border-[#E2E5F1] flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="text-xs text-[#08051B]">{pkg.title}</strong>
                      {pkg.negotiable && (
                        <span className="px-2 py-0.5 rounded-full bg-[#E9FBF7] text-[#0F766E] text-[9.5px] font-bold">
                          Négociable
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-black text-[#B45309] tabular-nums">
                      {formatPricingPackageBadge(pkg)}
                    </p>
                    {pkg.details && <p className="text-[11px] text-[#3F445C]">{pkg.details}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPackages((prev) => prev.filter((x) => x.id !== pkg.id))}
                    aria-label={`Supprimer le tarif ${pkg.title}`}
                    className="p-2 rounded-lg text-[#5E6582] hover:text-[#BE1847] hover:bg-[#FFF0F4] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2 : CONFIGURATION ASSISTÉE DES CLAUSES COMMERCIALES (TOUT SE DISCUTE) */}
      {section === 'CLAUSES' && (
        <div className="space-y-4">
          {(
            [
              {
                key: 'paymentDelayOptions',
                title: 'Délais & échéancier de paiement',
                options: ASSISTED_COMMERCIAL_PRESETS.paymentDelayOptions,
              },
              {
                key: 'volumeDiscountOptions',
                title: 'Tarifs dégressifs & packs',
                options: ASSISTED_COMMERCIAL_PRESETS.volumeDiscountOptions,
              },
              {
                key: 'cancellationClauses',
                title: 'Clauses de résiliation & report',
                options: ASSISTED_COMMERCIAL_PRESETS.cancellationClauses,
              },
              {
                key: 'latePenaltyClauses',
                title: 'Pénalités de retard & gestion d’imprévus',
                options: ASSISTED_COMMERCIAL_PRESETS.latePenaltyClauses,
              },
              {
                key: 'deliverablesAndRightsClauses',
                title: 'Livrables, révisions & cession de droits',
                options: ASSISTED_COMMERCIAL_PRESETS.deliverablesAndRightsClauses,
              },
            ] as const
          ).map((group) => (
            <div
              key={group.key}
              className="p-4 rounded-2xl bg-[#EEF0F8] border border-[#E2E5F1] space-y-2.5"
            >
              <h4 className="text-xs font-extrabold text-[#0369A1]">{group.title}</h4>
              <div className="flex flex-wrap gap-2">
                {group.options.map((opt) => {
                  const selected = commercialTerms[group.key].includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => toggleClauseOption(group.key, opt)}
                      aria-pressed={selected}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border inline-flex items-center gap-1.5 cursor-pointer transition text-left ${
                        selected
                          ? 'bg-[#E9FBF7] border-emerald-400/45 text-[#0F766E]'
                          : 'bg-white border-[#E2E5F1] text-[#5E6582] hover:text-[#08051B] hover:border-[#5448EE]/45'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3 text-[#0D9488] shrink-0" />}
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <label className="block space-y-1.5 text-xs">
            <span className="font-bold text-[#2E2A68]">
              Note complémentaire de négociation (affichée sur votre profil)
            </span>
            <textarea
              rows={2}
              value={commercialTerms.customNegotiationNote}
              onChange={(e) =>
                setCommercialTerms((prev) => ({ ...prev, customNegotiationNote: e.target.value }))
              }
              maxLength={800}
              placeholder="Ex : Tout se discute librement selon votre projet, votre budget et les délais souhaités."
              className="w-full p-3 rounded-xl bg-[#EEF0F8] border border-[#D5DAEE] text-xs text-[#08051B]"
            />
          </label>
        </div>
      )}

      {/* SECTION 3 : CGU & MENTIONS LÉGALES PROPRES AU PROFESSIONNEL (CONSULTABLES PUBLIQUEMENT) */}
      {section === 'LEGAL' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-[#EEF0F8] border border-[#35CCF0]/55 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-extrabold text-[#3F445C]">
                Assistant CGU &amp; Mentions Légales Pro
              </p>
              <p className="text-[11px] text-[#3F445C]">
                Générez automatiquement vos CGU et mentions légales à partir de vos clauses commerciales ci-dessus, puis ajustez librement.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGenerateLegalDraft}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#ECFAFE] hover:bg-[#D5F3FC] border border-[#35CCF0]/55 text-[#0369A1] text-xs font-extrabold cursor-pointer transition"
            >
              Pré-remplir mes CGU &amp; Mentions légales
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="space-y-1 text-[11px]">
              <span className="text-[#2E2A68] font-semibold">Statut juridique</span>
              <select
                value={legalProfile.legalStatus}
                onChange={(e) =>
                  setLegalProfile((prev) => ({ ...prev, legalStatus: e.target.value }))
                }
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#EEF0F8] border border-[#D5DAEE] text-xs text-[#08051B]"
              >
                <option value="">Sélectionner un statut…</option>
                {PRO_LEGAL_STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-[11px]">
              <span className="text-[#2E2A68] font-semibold">Raison sociale / Nom commercial</span>
              <input
                type="text"
                value={legalProfile.companyOrTradeName}
                onChange={(e) =>
                  setLegalProfile((prev) => ({ ...prev, companyOrTradeName: e.target.value }))
                }
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#EEF0F8] border border-[#D5DAEE] text-xs text-[#08051B]"
              />
            </label>

            <label className="space-y-1 text-[11px]">
              <span className="text-[#2E2A68] font-semibold">
                RCCM / NIF / N° BUGADA (optionnel)
              </span>
              <input
                type="text"
                value={legalProfile.registrationNumber}
                onChange={(e) =>
                  setLegalProfile((prev) => ({ ...prev, registrationNumber: e.target.value }))
                }
                placeholder="Ex : GA-LBV-2026-B-00142"
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#EEF0F8] border border-[#D5DAEE] text-xs text-[#08051B]"
              />
            </label>

            <label className="space-y-1 text-[11px]">
              <span className="text-[#2E2A68] font-semibold">Domiciliation / Ville</span>
              <input
                type="text"
                value={legalProfile.businessAddress}
                onChange={(e) =>
                  setLegalProfile((prev) => ({ ...prev, businessAddress: e.target.value }))
                }
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#EEF0F8] border border-[#D5DAEE] text-xs text-[#08051B]"
              />
            </label>

            <label className="space-y-1 text-[11px] sm:col-span-2">
              <span className="text-[#2E2A68] font-semibold">
                Contact professionnel public (Email / WhatsApp Pro)
              </span>
              <input
                type="text"
                value={legalProfile.professionalContact}
                onChange={(e) =>
                  setLegalProfile((prev) => ({ ...prev, professionalContact: e.target.value }))
                }
                placeholder="Ex : booking@monstudio.ga ou messagerie DROP"
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#EEF0F8] border border-[#D5DAEE] text-xs text-[#08051B]"
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-bold text-[#B45309]">
              Mes Conditions Générales d’Utilisation &amp; de Prestation (CGU)
            </span>
            <textarea
              rows={5}
              value={legalProfile.cguText}
              onChange={(e) => setLegalProfile((prev) => ({ ...prev, cguText: e.target.value }))}
              maxLength={8000}
              placeholder="Décrivez vos conditions générales de collaboration, devis, paiements et livrables…"
              className="w-full p-3 rounded-xl bg-[#EEF0F8] border border-[#D5DAEE] text-xs text-[#08051B] leading-relaxed"
            />
          </label>

          <label className="block space-y-1 text-xs">
            <span className="font-bold text-[#0369A1]">Mes Mentions Légales Publiques</span>
            <textarea
              rows={4}
              value={legalProfile.mentionsLegalesText}
              onChange={(e) =>
                setLegalProfile((prev) => ({ ...prev, mentionsLegalesText: e.target.value }))
              }
              maxLength={6000}
              placeholder="Identité professionnelle, statut, immatriculation, responsabilité…"
              className="w-full p-3 rounded-xl bg-[#EEF0F8] border border-[#D5DAEE] text-xs text-[#08051B] leading-relaxed"
            />
          </label>

          <label className="block space-y-1 text-xs">
            <span className="font-bold text-[#0F766E]">
              Clause Confidentialité &amp; Droits d’Auteur
            </span>
            <textarea
              rows={2}
              value={legalProfile.privacyAndRightsNotice}
              onChange={(e) =>
                setLegalProfile((prev) => ({ ...prev, privacyAndRightsNotice: e.target.value }))
              }
              maxLength={4000}
              placeholder="Confidentialité des rushs, maquettes, stems et respect des droits d’auteur…"
              className="w-full p-3 rounded-xl bg-[#EEF0F8] border border-[#D5DAEE] text-xs text-[#08051B] leading-relaxed"
            />
          </label>
        </div>
      )}
    </section>
  );
};
