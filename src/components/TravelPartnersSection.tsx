import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { sanitizeHttpsLink } from '../lib/mediaUrls';
import { TravelPartnerItem } from '../types/cms';
import { FloatingReveal, FloatingWords, LUXURY_EASE, SCROLL_VIEWPORT } from './FloatingText';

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

function getCompanyInitials(companyName: string): string {
  const words = companyName
    .trim()
    .split(/[\s&\-/]+/)
    .filter(Boolean);
  if (words.length === 0) return 'TP';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
}

const PartnerCard: React.FC<{ partner: TravelPartnerItem; index?: number }> = ({
  partner,
  index = 0,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const safeHref = sanitizeHttpsLink(partner.websiteUrl);
  const logoSrc = sanitizeHttpsLink(partner.logoUrl);
  const previewSrc = sanitizeHttpsLink(partner.previewImageUrl);
  const [logoFailed, setLogoFailed] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);

  const showLogo = Boolean(logoSrc && !logoFailed);
  const showPreview = Boolean(previewSrc && !previewFailed);
  const showMiniPreviewBesideCta = Boolean(showLogo && showPreview && previewSrc !== logoSrc);
  const domainLabel = extractDomainLabel(partner.websiteUrl);
  const initials = getCompanyInitials(partner.companyName);

  return (
    <motion.article
      initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={SCROLL_VIEWPORT}
      transition={{
        duration: 0.6,
        delay: Math.min(index * 0.06, 0.24),
        ease: LUXURY_EASE,
      }}
      className="group bg-[#FAF8F3] border border-[#1D201D]/10 rounded-2xl p-4 shadow-[0_6px_20px_-14px_rgba(17,33,26,0.22)] hover:shadow-[0_12px_28px_-14px_rgba(17,33,26,0.28)] hover:border-[#C5A267]/60 transition-all duration-200 flex flex-col justify-between gap-3"
    >
      <div className="space-y-2.5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-white border border-[#1D201D]/10 flex items-center justify-center shrink-0 overflow-hidden p-1.5">
            {showLogo ? (
              <img
                src={logoSrc}
                alt={`${partner.companyName} logo`}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="max-w-full max-h-full object-contain"
              />
            ) : showPreview ? (
              <img
                src={previewSrc}
                alt={`${partner.companyName} preview`}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setPreviewFailed(true)}
                className="w-full h-full object-cover rounded-lg"
              />
            ) : (
              <span
                aria-hidden="true"
                className="w-full h-full rounded-lg bg-[#1B3328] text-[#C5A267] flex items-center justify-center font-serif text-sm font-semibold tracking-wider select-none"
              >
                {initials}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h3
              className="font-serif text-lg text-[#1B3328] leading-tight font-medium truncate"
              title={partner.companyName}
            >
              {partner.companyName}
            </h3>
            <p className="text-[11px] text-[#6C523B]/85 truncate mt-0.5">{domainLabel}</p>
          </div>
        </div>

        <p className="text-xs text-[#1D201D]/72 leading-relaxed line-clamp-2">
          Trusted tour operator arranging Kenya safari itineraries and stays at Amboseli Manjaro.
        </p>
      </div>

      <div className="pt-2.5 border-t border-[#1D201D]/8 flex items-center justify-between gap-2">
        {safeHref ? (
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Visit ${partner.companyName} to arrange your safari`}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] uppercase text-[#1B3328] hover:text-[#6C523B] transition-colors whitespace-nowrap"
          >
            <span>Visit Partner</span>
            <ExternalLink className="w-3 h-3 text-[#C5A267]" aria-hidden="true" />
          </a>
        ) : (
          <span className="text-[11px] text-[#6C523B]/75">Accredited Safari Partner</span>
        )}

        {showMiniPreviewBesideCta ? (
          <div className="w-11 h-7 rounded-lg overflow-hidden border border-[#1D201D]/10 bg-[#EFEAE0] shrink-0">
            <img
              src={previewSrc}
              alt={`${partner.companyName} safari preview`}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setPreviewFailed(true)}
              className="w-full h-full object-cover"
            />
          </div>
        ) : (
          <span className="text-[11px] text-[#6C523B]/70 whitespace-nowrap">Book Safari</span>
        )}
      </div>
    </motion.article>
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

  const displayed = mode === 'compact' ? publishedPartners.slice(0, 4) : publishedPartners;

  const gridColumnsClass =
    displayed.length > 0 && displayed.length <= 3
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

  return (
    <section
      id="travel-partners"
      className={`${
        mode === 'compact' ? 'py-10 md:py-12' : 'py-12 md:py-16'
      } bg-[#F6F3EC] border-t border-[#1D201D]/10`}
    >
      <div className="max-w-[1440px] mx-auto px-6 md:px-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div className="max-w-2xl">
            <FloatingReveal immediate={mode === 'full'} delay={0}>
              <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#6C523B] mb-1">
                Accredited Tour Collaborations
              </p>
            </FloatingReveal>
            {mode === 'full' ? (
              <FloatingWords
                as="h1"
                immediate
                delay={0.07}
                text="Our Trusted Travel Partners"
                className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.015em] text-balance mb-1.5"
              />
            ) : (
              <FloatingWords
                as="h2"
                delay={0.07}
                text="Our Trusted Travel Partners"
                className="font-serif font-normal text-2xl md:text-3xl text-[#1B3328] leading-[1.12] tracking-[0.01em] text-balance mb-1"
              />
            )}
            {mode === 'full' && <div className="w-12 h-px bg-[#C5A267]/65 mb-3" aria-hidden="true" />}
            <FloatingReveal immediate={mode === 'full'} delay={0.16}>
              <p className="text-sm text-[#1D201D]/75 leading-relaxed">
                Explore vetted tour operators and safari planners through whom you can arrange your
                safari and visit Amboseli Manjaro.
              </p>
            </FloatingReveal>
          </div>

          <FloatingReveal immediate={mode === 'full'} delay={0.14}>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {mode === 'compact' && (
                <Link
                  to="/partners"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#1B3328]/25 text-[#1B3328] text-[11px] font-medium tracking-[0.14em] uppercase hover:border-[#1B3328] transition-colors whitespace-nowrap shrink-0"
                >
                  <span>
                    {publishedPartners.length > 4
                      ? `All Partners (${publishedPartners.length})`
                      : 'All Partners'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              )}
              <Link
                to="/contact"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-[11px] font-semibold tracking-[0.14em] uppercase hover:bg-[#11211A] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Partner With Us</span>
              </Link>
            </div>
          </FloatingReveal>
        </div>

        {displayed.length === 0 ? (
          <FloatingReveal delay={0.1}>
            <div className="bg-[#FAF8F3] border border-[#1D201D]/10 rounded-2xl p-6 md:p-7 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-[0_6px_20px_-14px_rgba(17,33,26,0.18)]">
              <div className="max-w-2xl space-y-1">
                <p className="font-serif text-xl md:text-2xl text-[#1B3328]">
                  Partnering With Accredited Safari Operators
                </p>
                <p className="text-sm text-[#1D201D]/75 leading-relaxed">
                  AMBOSELI MANJARO collaborates with Kenyan and international travel agents and tour
                  operators. Approved partner profiles appear here with direct booking links.
                </p>
              </div>
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#1B3328] text-[#1B3328] text-[11px] font-semibold tracking-[0.14em] uppercase hover:bg-[#1B3328] hover:text-[#F6F3EC] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Trade Enquiries</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          </FloatingReveal>
        ) : (
          <div className={`grid ${gridColumnsClass} gap-4`}>
            {displayed.map((partner, idx) => (
              <PartnerCard key={partner.id} partner={partner} index={idx} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
