import React, { useEffect, useState } from 'react';
import { ExternalLink, MapPin } from 'lucide-react';
import { PartnerLogoAvatar } from '../../partner-portal/components/PartnerLogoAvatar';

interface PublicListenerProAd {
  id: string;
  headline: string;
  pitchDescription: string;
  featuredRateFcfa: number;
  availabilityNote: string;
  proName: string;
  proSlug: string;
  proLogoUrl: string | null;
  professionLabel: string;
  city: string;
}

export const ListenerProAdsStrip: React.FC = () => {
  const [campaigns, setCampaigns] = useState<PublicListenerProAd[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/ads/public-pro-campaigns', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { campaigns?: PublicListenerProAd[] } | null) => {
        if (data?.campaigns && Array.isArray(data.campaigns)) {
          setCampaigns(data.campaigns);
        }
      })
      .catch(() => {
        // Silencieux hors-ligne
      });
    return () => controller.abort();
  }, []);

  if (campaigns.length === 0) return null;

  const trackClick = (id: string) => {
    void fetch(`/api/ads/public-pro-campaigns/${encodeURIComponent(id)}/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ metric: 'CLICK' }),
    }).catch(() => {});
  };

  return (
    <section aria-label="Annonces partenaires professionnels DROP" className="space-y-2.5">
      <div className="flex items-center justify-between px-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#5E6582]">
          Annonces Drop Business
        </span>
        <span className="text-[10px] font-semibold text-[#B45309]/90">Sponsorisé</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {campaigns.slice(0, 4).map((ad) => (
          <div
            key={ad.id}
            className="rounded-2xl bg-white border border-[#E6DFFF] p-3.5 flex items-start gap-3"
          >
            <PartnerLogoAvatar
              logoUrl={ad.proLogoUrl}
              entityName={ad.proName}
              size="md"
              className="mt-0.5"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <strong className="text-xs font-extrabold text-[#120A2E] truncate">
                  {ad.headline}
                </strong>
              </div>
              <p className="text-[11px] text-[#3F445C] line-clamp-2 leading-relaxed">
                {ad.pitchDescription}
              </p>
              <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                <span className="text-[10.5px] text-[#5E6582] inline-flex items-center gap-1 truncate">
                  <span className="font-bold text-[#B45309]">{ad.proName}</span>
                  <span>· {ad.professionLabel}</span>
                  <MapPin className="w-3 h-3 shrink-0 text-[#0284C7]" aria-hidden="true" />
                  <span>{ad.city}</span>
                </span>
                <a
                  href={`/studio/${encodeURIComponent(ad.proSlug)}`}
                  onClick={() => trackClick(ad.id)}
                  className="min-h-[32px] px-2.5 rounded-lg bg-[#F2EEFF] hover:bg-[#EAE2FF] border border-[#DBD2FA] text-[10.5px] font-bold text-[#120A2E] inline-flex items-center gap-1 shrink-0"
                >
                  <span>Voir</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
