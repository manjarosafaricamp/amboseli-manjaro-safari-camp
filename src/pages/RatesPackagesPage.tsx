import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Compass, Tent, BedDouble } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { AccommodationItem, CampingRateItem, SafariPackageItem } from '../types/cms';
import { FloatingReveal, FloatingWords } from '../components/FloatingText';

function formatAccommodationRate(item: AccommodationItem): string {
  if (item.priceDisplay && item.priceDisplay.trim()) {
    return item.priceDisplay.trim();
  }
  if (typeof item.nightlyRate === 'number' && Number.isFinite(item.nightlyRate) && item.nightlyRate > 0) {
    return `${item.currency || 'USD'} ${item.nightlyRate.toLocaleString()} / night`;
  }
  return 'Rates on request';
}

function formatCampingRate(item: CampingRateItem): string {
  if (item.rateDisplay && item.rateDisplay.trim()) {
    return item.rateDisplay.trim();
  }
  if (typeof item.nightlyRate === 'number' && Number.isFinite(item.nightlyRate) && item.nightlyRate > 0) {
    return `${item.currency || 'USD'} ${item.nightlyRate.toLocaleString()} / night`;
  }
  return 'Rates on request';
}

function formatPackageRate(item: SafariPackageItem): string {
  if (item.rateDisplay && item.rateDisplay.trim()) {
    return item.rateDisplay.trim();
  }
  if (typeof item.packageRate === 'number' && Number.isFinite(item.packageRate) && item.packageRate > 0) {
    return `${item.currency || 'USD'} ${item.packageRate.toLocaleString()}`;
  }
  return 'Rates on request';
}

export const RatesPackagesPage: React.FC = () => {
  const { accommodations, campingRates, safariPackages } = useCampData();

  const publishedAccommodations = useMemo(
    () => accommodations.filter((item) => item.published),
    [accommodations]
  );
  const publishedCampingRates = useMemo(
    () => campingRates.filter((item) => item.published),
    [campingRates]
  );
  const publishedPackages = useMemo(
    () => safariPackages.filter((item) => item.published),
    [safariPackages]
  );

  return (
    <div className="pt-16 md:pt-[72px] bg-[#F6F3EC] text-[#1D201D]">
      {/* Page Header */}
      <section className="py-14 md:py-20 bg-[#FAF8F3] border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <FloatingReveal immediate delay={0}>
            <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-3">
              AMBOSELI MANJARO · TARIFFS &amp; PACKAGES
            </p>
          </FloatingReveal>
          <FloatingWords
            as="h1"
            immediate
            delay={0.07}
            text="Rates & Safari Packages"
            className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] max-w-3xl leading-[1.06] tracking-[0.02em] text-balance mb-4"
          />
          <div className="w-12 h-px bg-[#C5A267]/65 mb-4" aria-hidden="true" />
          <FloatingReveal immediate delay={0.16}>
            <p className="text-base md:text-lg text-[#1D201D]/80 max-w-2xl leading-[1.65] mb-8">
              Published lodge accommodation tariffs, Amboseli National Park camping rates, and
              curated safari packages directly from AMBOSELI MANJARO.
            </p>
          </FloatingReveal>

          <FloatingReveal immediate delay={0.22}>
            <div className="flex flex-wrap items-center gap-3 border-t border-[#1D201D]/10 pt-5 text-xs uppercase tracking-[0.16em]">
              <a
                href="#accommodation-rates"
                className="inline-flex items-center gap-2 py-2 px-4 rounded-lg border border-[#1B3328]/25 bg-white text-[#1B3328] hover:border-[#1B3328] transition-colors"
              >
                <BedDouble className="w-3.5 h-3.5 text-[#6C523B]" aria-hidden="true" />
                <span>Accommodation Rates</span>
              </a>
              <a
                href="#camping-rates"
                className="inline-flex items-center gap-2 py-2 px-4 rounded-lg border border-[#1B3328]/25 bg-white text-[#1B3328] hover:border-[#1B3328] transition-colors"
              >
                <Tent className="w-3.5 h-3.5 text-[#6C523B]" aria-hidden="true" />
                <span>Camping Rates</span>
              </a>
              <a
                href="#safari-packages"
                className="inline-flex items-center gap-2 py-2 px-4 rounded-lg border border-[#1B3328]/25 bg-white text-[#1B3328] hover:border-[#1B3328] transition-colors"
              >
                <Compass className="w-3.5 h-3.5 text-[#6C523B]" aria-hidden="true" />
                <span>Safari Packages</span>
              </a>
            </div>
          </FloatingReveal>
        </div>
      </section>

      {/* A. Accommodation Rates */}
      <section
        id="accommodation-rates"
        className="py-14 md:py-20 bg-[#F6F3EC] border-b border-[#1D201D]/10"
      >
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <FloatingReveal delay={0}>
                <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B] mb-2">
                  01 · GAME LODGE &amp; TENTED SUITES
                </p>
              </FloatingReveal>
              <FloatingWords
                as="h2"
                delay={0.07}
                text="Accommodation Rates"
                className="font-serif text-3xl md:text-4xl text-[#1B3328]"
              />
            </div>
            <FloatingReveal delay={0.14}>
              <Link
                to="/accommodation"
                className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] uppercase text-[#1B3328] hover:text-[#6C523B]"
              >
                <span>View Suites &amp; Photos</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </FloatingReveal>
          </div>

          {publishedAccommodations.length === 0 ? (
            <div className="rounded-2xl bg-[#FAF8F3] border border-[#1D201D]/12 p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-[0_10px_28px_-18px_rgba(17,33,26,0.16)]">
              <div className="max-w-2xl space-y-1.5">
                <p className="font-serif text-2xl text-[#1B3328]">Rates on Request</p>
                <p className="text-sm text-[#1D201D]/75 leading-relaxed">
                  Lodge rooms and tented suites are available inside Amboseli National Park. Please
                  contact camp management with your travel dates and group size for current rates.
                </p>
              </div>
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] whitespace-nowrap shrink-0"
              >
                <span>Enquire for Rates</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block rounded-2xl overflow-hidden bg-[#FAF8F3] border border-[#1D201D]/12 shadow-[0_10px_28px_-18px_rgba(17,33,26,0.16)]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#1D201D]/12 bg-[#EFEAE0]/70 text-[11px] uppercase tracking-[0.16em] text-[#6C523B]">
                      <th className="py-4 px-6 font-medium">Room / Suite</th>
                      <th className="py-4 px-6 font-medium">Capacity</th>
                      <th className="py-4 px-6 font-medium">Key Highlights</th>
                      <th className="py-4 px-6 font-medium">Rate</th>
                      <th className="py-4 px-6 font-medium text-right">Booking</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1D201D]/10 text-sm">
                    {publishedAccommodations.map((suite) => {
                      const rateText = formatAccommodationRate(suite);
                      const hasNumericRate =
                        typeof suite.nightlyRate === 'number' && suite.nightlyRate > 0;
                      const highlights = [...(suite.facilities || []), ...(suite.amenities || [])]
                        .slice(0, 3)
                        .join(' · ');

                      return (
                        <tr key={suite.id} className="hover:bg-white/60 transition-colors">
                          <td className="py-5 px-6 align-top">
                            <p className="font-serif text-xl text-[#1B3328]">{suite.name}</p>
                            {suite.subtitle && (
                              <p className="text-xs text-[#6C523B] mt-0.5">{suite.subtitle}</p>
                            )}
                          </td>
                          <td className="py-5 px-6 align-top text-xs text-[#1D201D]/80 tabular-nums whitespace-nowrap">
                            {suite.capacityAdults}{' '}
                            {suite.capacityAdults === 1 ? 'Adult' : 'Adults'}
                            {suite.capacityChildren > 0
                              ? ` · ${suite.capacityChildren} ${
                                  suite.capacityChildren === 1 ? 'Child' : 'Children'
                                }`
                              : ''}
                          </td>
                          <td className="py-5 px-6 align-top text-xs text-[#1D201D]/75 max-w-sm">
                            {highlights || suite.description}
                          </td>
                          <td
                            translate="no"
                            className="notranslate py-5 px-6 align-top font-mono text-sm font-semibold text-[#1B3328] tabular-nums whitespace-nowrap"
                          >
                            {rateText}
                          </td>
                          <td className="py-5 px-6 align-top text-right whitespace-nowrap">
                            {hasNumericRate ? (
                              <Link
                                to={`/reserve?suite=${encodeURIComponent(suite.id)}`}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-[11px] font-semibold tracking-[0.14em] uppercase hover:bg-[#11211A]"
                              >
                                <span>Reserve</span>
                                <ArrowRight className="w-3 h-3" aria-hidden="true" />
                              </Link>
                            ) : (
                              <Link
                                to={`/contact?suite=${encodeURIComponent(suite.name)}`}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#1B3328]/35 text-[#1B3328] text-[11px] font-semibold tracking-[0.14em] uppercase hover:border-[#1B3328]"
                              >
                                <span>Enquire</span>
                                <ArrowRight className="w-3 h-3" aria-hidden="true" />
                              </Link>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="md:hidden space-y-4">
                {publishedAccommodations.map((suite) => {
                  const rateText = formatAccommodationRate(suite);
                  const hasNumericRate =
                    typeof suite.nightlyRate === 'number' && suite.nightlyRate > 0;
                  return (
                    <article
                      key={suite.id}
                      className="rounded-2xl bg-[#FAF8F3] border border-[#1D201D]/12 p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-serif text-2xl text-[#1B3328]">{suite.name}</h3>
                          {suite.subtitle && (
                            <p className="text-xs text-[#6C523B]">{suite.subtitle}</p>
                          )}
                        </div>
                        <span
                          translate="no"
                          className="notranslate font-mono text-xs font-semibold text-[#1B3328] tabular-nums shrink-0"
                        >
                          {rateText}
                        </span>
                      </div>
                      <p className="text-xs text-[#6C523B] tabular-nums">
                        Up to {suite.capacityAdults} Adults
                        {suite.capacityChildren > 0 ? ` · ${suite.capacityChildren} Children` : ''}
                      </p>
                      <p className="text-sm text-[#1D201D]/75 line-clamp-2">{suite.description}</p>
                      <div className="pt-1">
                        <Link
                          to={
                            hasNumericRate
                              ? `/reserve?suite=${encodeURIComponent(suite.id)}`
                              : `/contact?suite=${encodeURIComponent(suite.name)}`
                          }
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.15em] uppercase"
                        >
                          <span>{hasNumericRate ? 'Reserve Online' : 'Enquire'}</span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </section>

      {/* B. Camping Rates */}
      <section
        id="camping-rates"
        className="py-14 md:py-20 bg-[#EFEAE0] border-b border-[#1D201D]/10"
      >
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <FloatingReveal delay={0}>
                <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B] mb-2">
                  02 · INSIDE AMBOSELI NATIONAL PARK
                </p>
              </FloatingReveal>
              <FloatingWords
                as="h2"
                delay={0.07}
                text="Camping Rates"
                className="font-serif text-3xl md:text-4xl text-[#1B3328]"
              />
            </div>
            <FloatingReveal delay={0.14}>
              <Link
                to="/camping"
                className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] uppercase text-[#1B3328] hover:text-[#6C523B]"
              >
                <span>Explore Camping Grounds</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </FloatingReveal>
          </div>

          {publishedCampingRates.length === 0 ? (
            <div className="rounded-2xl bg-[#FAF8F3] border border-[#1D201D]/12 p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-[0_10px_28px_-18px_rgba(17,33,26,0.16)]">
              <div className="max-w-2xl space-y-1.5">
                <p className="font-serif text-2xl text-[#1B3328]">Camping Rates on Request</p>
                <p className="text-sm text-[#1D201D]/75 leading-relaxed">
                  We host pitched tents and overland campers inside Amboseli National Park,
                  approximately 7 minutes&apos; drive from Amboseli National Park Gate. Contact our
                  team with your arrival dates and number of campers for current camping site rates.
                </p>
              </div>
              <Link
                to="/contact?suite=Camping"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] whitespace-nowrap shrink-0"
              >
                <span>Enquire for Camping</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <>
              <div className="hidden md:block rounded-2xl overflow-hidden bg-[#FAF8F3] border border-[#1D201D]/12 shadow-[0_10px_28px_-18px_rgba(17,33,26,0.16)]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#1D201D]/12 bg-[#F6F3EC] text-[11px] uppercase tracking-[0.16em] text-[#6C523B]">
                      <th className="py-4 px-6 font-medium">Camping Option</th>
                      <th className="py-4 px-6 font-medium">Included</th>
                      <th className="py-4 px-6 font-medium">Rate</th>
                      <th className="py-4 px-6 font-medium">Notes</th>
                      <th className="py-4 px-6 font-medium text-right">Booking</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1D201D]/10 text-sm">
                    {publishedCampingRates.map((item) => (
                      <tr key={item.id} className="hover:bg-white/60 transition-colors">
                        <td className="py-5 px-6 align-top font-serif text-xl text-[#1B3328]">
                          {item.name}
                        </td>
                        <td className="py-5 px-6 align-top text-xs text-[#1D201D]/80 max-w-sm">
                          {item.included || 'Designated camp pitch with access to camp grounds'}
                        </td>
                        <td
                          translate="no"
                          className="notranslate py-5 px-6 align-top font-mono text-sm font-semibold text-[#1B3328] tabular-nums whitespace-nowrap"
                        >
                          {formatCampingRate(item)}
                        </td>
                        <td className="py-5 px-6 align-top text-xs text-[#1D201D]/70 max-w-xs">
                          {item.notes || '—'}
                        </td>
                        <td className="py-5 px-6 align-top text-right whitespace-nowrap">
                          <Link
                            to={`/contact?suite=${encodeURIComponent(item.name)}`}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-[11px] font-semibold tracking-[0.14em] uppercase hover:bg-[#11211A]"
                          >
                            <span>Enquire</span>
                            <ArrowRight className="w-3 h-3" aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="md:hidden space-y-4">
                {publishedCampingRates.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-2xl bg-[#FAF8F3] border border-[#1D201D]/12 p-5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-serif text-2xl text-[#1B3328]">{item.name}</h3>
                      <span
                        translate="no"
                        className="notranslate font-mono text-xs font-semibold text-[#1B3328] tabular-nums shrink-0"
                      >
                        {formatCampingRate(item)}
                      </span>
                    </div>
                    {item.included && (
                      <p className="text-sm text-[#1D201D]/80">{item.included}</p>
                    )}
                    {item.notes && <p className="text-xs text-[#6C523B]">{item.notes}</p>}
                    <div className="pt-1">
                      <Link
                        to={`/contact?suite=${encodeURIComponent(item.name)}`}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.15em] uppercase"
                      >
                        <span>Enquire</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      {/* C. Safari Packages */}
      <section
        id="safari-packages"
        className="py-14 md:py-20 bg-[#F6F3EC] border-b border-[#1D201D]/10"
      >
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <FloatingReveal delay={0}>
                <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B] mb-2">
                  03 · CURATED GAME DRIVES &amp; EXCURSIONS
                </p>
              </FloatingReveal>
              <FloatingWords
                as="h2"
                delay={0.07}
                text="Safari Packages"
                className="font-serif text-3xl md:text-4xl text-[#1B3328]"
              />
            </div>
            <FloatingReveal delay={0.14}>
              <Link
                to="/experiences"
                className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] uppercase text-[#1B3328] hover:text-[#6C523B]"
              >
                <span>Explore Wildlife Experiences</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </FloatingReveal>
          </div>

          {publishedPackages.length === 0 ? (
            <div className="rounded-2xl bg-[#FAF8F3] border border-[#1D201D]/12 p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-[0_10px_28px_-18px_rgba(17,33,26,0.16)]">
              <div className="max-w-2xl space-y-1.5">
                <p className="font-serif text-2xl text-[#1B3328]">Custom Safari Packages on Request</p>
                <p className="text-sm text-[#1D201D]/75 leading-relaxed">
                  Guided Amboseli National Park game drives, birdwatching outings, and multi-day
                  camp stays are arranged directly with our team. Send your dates and group details
                  for a tailored package quote.
                </p>
              </div>
              <Link
                to="/contact?suite=Safari+Package"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] whitespace-nowrap shrink-0"
              >
                <span>Request Safari Quote</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <>
              <div className="hidden md:block rounded-2xl overflow-hidden bg-[#FAF8F3] border border-[#1D201D]/12 shadow-[0_10px_28px_-18px_rgba(17,33,26,0.16)]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#1D201D]/12 bg-[#EFEAE0]/70 text-[11px] uppercase tracking-[0.16em] text-[#6C523B]">
                      <th className="py-4 px-6 font-medium">Package Name</th>
                      <th className="py-4 px-6 font-medium">Duration</th>
                      <th className="py-4 px-6 font-medium">Inclusions</th>
                      <th className="py-4 px-6 font-medium">Package Rate</th>
                      <th className="py-4 px-6 font-medium text-right">Enquire</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1D201D]/10 text-sm">
                    {publishedPackages.map((pkg) => (
                      <tr key={pkg.id} className="hover:bg-white/60 transition-colors">
                        <td className="py-5 px-6 align-top">
                          <p className="font-serif text-xl text-[#1B3328]">{pkg.name}</p>
                          {pkg.notes && (
                            <p className="text-xs text-[#6C523B] mt-0.5">{pkg.notes}</p>
                          )}
                        </td>
                        <td className="py-5 px-6 align-top text-xs text-[#6C523B] uppercase tracking-wider whitespace-nowrap">
                          {pkg.duration}
                        </td>
                        <td className="py-5 px-6 align-top text-xs text-[#1D201D]/80 max-w-md">
                          {pkg.inclusions || 'Direct enquiry details provided upon request'}
                        </td>
                        <td
                          translate="no"
                          className="notranslate py-5 px-6 align-top font-mono text-sm font-semibold text-[#1B3328] tabular-nums whitespace-nowrap"
                        >
                          {formatPackageRate(pkg)}
                        </td>
                        <td className="py-5 px-6 align-top text-right whitespace-nowrap">
                          <Link
                            to={`/contact?suite=${encodeURIComponent(pkg.name)}`}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-[11px] font-semibold tracking-[0.14em] uppercase hover:bg-[#11211A]"
                          >
                            <span>Enquire</span>
                            <ArrowRight className="w-3 h-3" aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="md:hidden space-y-4">
                {publishedPackages.map((pkg) => (
                  <article
                    key={pkg.id}
                    className="rounded-2xl bg-[#FAF8F3] border border-[#1D201D]/12 p-5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-serif text-2xl text-[#1B3328]">{pkg.name}</h3>
                        <p className="text-xs uppercase tracking-wider text-[#6C523B]">
                          {pkg.duration}
                        </p>
                      </div>
                      <span
                        translate="no"
                        className="notranslate font-mono text-xs font-semibold text-[#1B3328] tabular-nums shrink-0"
                      >
                        {formatPackageRate(pkg)}
                      </span>
                    </div>
                    {pkg.inclusions && (
                      <p className="text-sm text-[#1D201D]/80">{pkg.inclusions}</p>
                    )}
                    {pkg.notes && <p className="text-xs text-[#6C523B]">{pkg.notes}</p>}
                    <div className="pt-1">
                      <Link
                        to={`/contact?suite=${encodeURIComponent(pkg.name)}`}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.15em] uppercase"
                      >
                        <span>Enquire</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      {/* Direct Booking & Enquiry Footer Strip */}
      <section className="py-14 md:py-16 bg-[#1B3328] text-[#F6F3EC]">
        <div className="max-w-4xl mx-auto px-6 text-center space-y-5">
          <FloatingWords
            as="h2"
            delay={0.05}
            text="Ready to Plan Your Stay?"
            className="font-serif text-3xl md:text-4xl"
          />
          <FloatingReveal delay={0.14}>
            <p className="text-sm md:text-base text-[#E8DFCE]/80 max-w-2xl mx-auto leading-relaxed">
              Reserve priced lodge accommodation online with full-payment confirmation, or send our
              team a direct enquiry for custom group, camping, and safari arrangements.
            </p>
          </FloatingReveal>
          <FloatingReveal delay={0.2}>
            <div className="flex flex-wrap items-center justify-center gap-4 pt-1">
              <Link
                to="/reserve"
                className="px-7 py-3.5 rounded-lg bg-[#C5A267] text-[#11211A] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#D7B882] transition-colors"
              >
                Reserve Accommodation Online
              </Link>
              <Link
                to="/contact"
                className="px-7 py-3.5 rounded-lg border border-[#F6F3EC]/50 text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:border-[#C5A267] hover:text-[#C5A267] transition-colors"
              >
                Send Booking Enquiry
              </Link>
            </div>
          </FloatingReveal>
        </div>
      </section>
    </div>
  );
};
