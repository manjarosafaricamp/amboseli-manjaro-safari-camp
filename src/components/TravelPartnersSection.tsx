import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ExternalLink, Globe2 } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { sanitizeHttpsLink } from '../lib/mediaUrls';
import { TravelPartnerItem } from '../types/cms';

interface TravelPartnersSectionProps {
  mode?: 'compact' | 'full';
}

function extractDomainLabel(websiteUrl: string): string {
  try {
    return new URL(websiteUrl).hostname.replace(/^www\./i, '');
  } catch {
    return websiteUrl;
  }
}

const PartnerCard: React.FC<{ partner: TravelPartnerItem }> = ({ partner }) => {
  const safeHref = sanitizeHttpsLink(partner.websiteUrl);
  const logoSrc = sanitizeHttpsLink(partner.logoUrl);
  const previewSrc = sanitizeHttpsLink(partner.previewImageUrl);
  const [logoFailed, setLogoFailed] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);

  const showPreviewBanner = Boolean(previewSrc && !previewFailed);
  const showLogo = Boolean(logoSrc && !logoFailed);
  const domainLabel = extractDomainLabel(partner.websiteUrl);

  return (
    <article className="bg-[#FAF8F3] border border-[#1D201D]/12 flex flex-col justify-between transition-colors hover:border-[#C5A267]/70">
      <div>
        <div className="h-36 bg-[#EFEAE0] border-b border-[#1D201D]/10 relative overflow-hidden flex items-center justify-center p-5">
          {showPreviewBanner ? (
            <>
              <img
                src={previewSrc}
                alt={`${partner.companyName} preview`}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setPreviewFailed(true)}
                className="w-full h-full object-cover"
              />
              {showLogo && (
                <div className="absolute bottom-2.5 left-2.5 w-10 h-10 bg-white/95 border border-[#1D201D]/10 p-1.5 flex items-center justify-center shadow-sm">
                  <img
                    src={logoSrc}
                    alt={`${partner.companyName} emblem`}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setLogoFailed(true)}
                    className="max-w-full max-h-full object-contain"
                  />
                </div>
              )}
            </>
          ) : showLogo ? (
            <div className="w-full h-full bg-white/80 border border-[#1D201D]/8 flex items-center justify-center p-4">
              <img
                src={logoSrc}
                alt={`${partner.companyName} logo`}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="max-h-20 max-w-[180px] object-contain"
              />
            </div>
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#1B3328] via-[#223B2F] to-[#3B3327] text-[#F6F3EC] flex flex-col items-center justify-center p-4 text-center">
              <Globe2 className="w-7 h-7 text-[#C5A267] mb-2 stroke-[1.35]" aria-hidden="true" />
              <span className="font-mono text-[11px] tracking-[0.12em] uppercase text-[#E8DFCE]/85 truncate max-w-full">
                {domainLabel}
              </span>
            </div>
          )}
        </div>

        <div className="p-5 space-y-1.5">
          <h3 className="font-serif text-xl md:text-2xl text-[#1B3328] leading-snug">
            {partner.companyName}
          </h3>
          <p className="font-mono text-[11px] text-[#6C523B] truncate">{domainLabel}</p>
        </div>
      </div>

      {safeHref && (
        <div className="px-5 pb-5 pt-2">
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] uppercase text-[#1B3328] hover:text-[#6C523B] underline decoration-[#C5A267]/50 underline-offset-4"
          >
            <span>VISIT WEBSITE</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      )}
    </article>
  );
};

export const TravelPartnersSection: React.FC<TravelPartnersSectionProps> = ({
  mode = 'compact',
}) => {
  const { travelPartners } = useCampData();

  const publishedPartners = useMemo(
    () => travelPartners.filter((p) => p.published),
    [travelPartners]
  );

  const displayed = mode === 'compact' ? publishedPartners.slice(0, 6) : publishedPartners;

  return (
    <section
      id="travel-partners"
      className={`${
        mode === 'compact' ? 'py-16 md:py-20 bg-[#F6F3EC]' : 'py-14 md:py-20 bg-[#F6F3EC]'
      } border-t border-[#1D201D]/10`}
    >
      <div className="max-w-[1440px] mx-auto px-6 md:px-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-2.5">
              AMBOSELI MANJARO · ACCREDITED COLLABORATIONS
            </p>
            {mode === 'full' ? (
              <h1 className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] leading-[1.06] tracking-[0.02em] text-balance mb-3">
                OUR TRUSTED TRAVEL PARTNERS
              </h1>
            ) : (
              <h2 className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.02em] text-balance mb-3">
                OUR TRUSTED TRAVEL PARTNERS
              </h2>
            )}
            <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.65]">
              Safari specialists, destination management companies, and tour operators partnering
              with AMBOSELI MANJARO inside Amboseli National Park.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {mode === 'compact' && (
              <Link
                to="/partners"
                className="inline-flex items-center gap-2 px-5 py-2.5 border border-[#1B3328]/35 text-[#1B3328] text-xs font-medium tracking-[0.16em] uppercase hover:border-[#1B3328] transition-colors"
              >
                <span>All Partners</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            )}
            <Link
              to="/contact"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors"
            >
              <span>Partner With Us</span>
            </Link>
          </div>
        </div>

        {displayed.length === 0 ? (
          <div className="bg-[#FAF8F3] border border-[#1D201D]/12 p-8 md:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-2xl space-y-2">
              <p className="font-serif text-2xl text-[#1B3328]">
                Partnering With Accredited Safari Operators
              </p>
              <p className="text-sm text-[#1D201D]/75 leading-relaxed">
                AMBOSELI MANJARO welcomes collaborations with Kenyan and international travel
                agents, tour operators, and safari planners. Approved partner profiles added by
                camp management are displayed here with direct links.
              </p>
            </div>
            <Link
              to="/contact"
              className="inline-flex items-center gap-2 px-6 py-3 border border-[#1B3328] text-[#1B3328] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#1B3328] hover:text-[#F6F3EC] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Trade Enquiries</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayed.map((partner) => (
              <PartnerCard key={partner.id} partner={partner} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
