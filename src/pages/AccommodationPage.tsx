import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { CAMP_ASSETS } from '../lib/defaults';
import { SafeImage } from '../components/SafeImage';
import { PremiumPhotoGallery } from '../components/PremiumPhotoGallery';

export const AccommodationPage: React.FC = () => {
  const { accommodations, gallery } = useCampData();

  const publishedSuites = accommodations.filter((item) => item.published);
  const ownerCampFallback = useMemo(() => {
    const match = gallery.find(
      (item) =>
        !item.id.startsWith('default-') &&
        item.published &&
        item.mediaType === 'image' &&
        (item.category === 'Accommodation' || item.category === 'Camp Environment')
    );
    return match?.url || CAMP_ASSETS.luxuryTent;
  }, [gallery]);

  return (
    <div className="pt-20 bg-[#F6F3EC] text-[#1D201D]">
      <section className="py-16 md:py-24 border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <p className="text-xs tracking-[0.22em] uppercase text-[#6C523B] mb-4">
            Accommodation in Amboseli
          </p>
          <h1 className="font-serif text-4xl md:text-6xl text-[#1B3328] max-w-3xl leading-[1.08] text-balance mb-5">
            Tented Suites &amp; Safari Accommodation
          </h1>
          <p className="text-base md:text-lg text-[#1D201D]/75 max-w-2xl leading-relaxed">
            Spacious canvas residences designed for comfort, privacy, and sweeping views across the
            Amboseli plains at Amboseli Manjaro Safari Camp.
          </p>
        </div>
      </section>

      <section className="py-16 md:py-24">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          {publishedSuites.length === 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch bg-white border border-[#1D201D]/10">
              <div className="lg:col-span-6 min-h-[360px] overflow-hidden">
                <SafeImage
                  src={ownerCampFallback}
                  alt="Amboseli Manjaro Safari Camp tented accommodation in Amboseli"
                  fallbackTitle="Amboseli Manjaro Accommodation"
                  loading="eager"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="lg:col-span-6 p-8 md:p-14 flex flex-col justify-center">
                <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B] mb-3">
                  Amboseli Manjaro Safari Camp
                </p>
                <h2 className="font-serif text-3xl md:text-4xl text-[#1B3328] mb-4">
                  Canvas Suites Crafted for Quiet Comfort
                </h2>
                <p className="text-sm md:text-base text-[#1D201D]/75 leading-relaxed mb-8">
                  Each tented suite features shaded private verandas, en-suite bathrooms, and
                  serene comfort amid Amboseli’s natural calm. Contact our team for current suite
                  availability, family configurations, and seasonal rates.
                </p>
                <div>
                  <Link
                    to="/contact"
                    className="inline-flex items-center gap-3 px-7 py-3.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.18em] uppercase hover:bg-[#11211A] transition-colors"
                  >
                    <span>Enquire About Accommodation</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-24">
              {publishedSuites.map((suite, idx) => {
                const imgs = suite.imageUrls.length > 0 ? suite.imageUrls : [CAMP_ASSETS.luxuryTent];

                return (
                  <article
                    key={suite.id}
                    className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 pb-20 border-b border-[#1D201D]/12 last:border-b-0 last:pb-0"
                  >
                    <div className={`lg:col-span-7 ${idx % 2 === 1 ? 'lg:order-2' : ''}`}>
                      <PremiumPhotoGallery
                        images={imgs}
                        title={suite.name}
                        categoryLabel="Accommodation Suite"
                        aspectClass="aspect-[16/10]"
                        loading={idx === 0 ? 'eager' : 'lazy'}
                      />
                    </div>

                    <div className="lg:col-span-5 flex flex-col justify-center">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6C523B] mb-3 tabular-nums">
                        <span>
                          {suite.capacityAdults} {suite.capacityAdults === 1 ? 'Adult' : 'Adults'}
                        </span>
                        {suite.capacityChildren > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              {suite.capacityChildren}{' '}
                              {suite.capacityChildren === 1 ? 'Child' : 'Children'}
                            </span>
                          </>
                        )}
                        {suite.priceDisplay && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-[#1B3328]">{suite.priceDisplay}</span>
                          </>
                        )}
                      </div>

                      <h2 className="font-serif text-3xl md:text-4xl text-[#1B3328] mb-2">
                        {suite.name}
                      </h2>
                      {suite.subtitle && (
                        <p className="font-serif italic text-lg text-[#6C523B] mb-4">
                          {suite.subtitle}
                        </p>
                      )}
                      <p className="text-sm md:text-base text-[#1D201D]/80 leading-relaxed mb-7">
                        {suite.description}
                      </p>

                      {(suite.facilities.length > 0 || suite.amenities.length > 0) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-8 pt-6 border-t border-[#1D201D]/10">
                          {suite.facilities.length > 0 && (
                            <div>
                              <h3 className="text-xs tracking-[0.16em] uppercase text-[#6C523B] mb-3">
                                Facilities
                              </h3>
                              <ul className="space-y-2 text-sm text-[#1D201D]/80">
                                {suite.facilities.map((fac, fIdx) => (
                                  <li key={fIdx} className="flex items-start gap-2">
                                    <Check className="w-3.5 h-3.5 text-[#1B3328] mt-1 shrink-0" />
                                    <span>{fac}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {suite.amenities.length > 0 && (
                            <div>
                              <h3 className="text-xs tracking-[0.16em] uppercase text-[#6C523B] mb-3">
                                Amenities
                              </h3>
                              <ul className="space-y-2 text-sm text-[#1D201D]/80">
                                {suite.amenities.map((am, aIdx) => (
                                  <li key={aIdx} className="flex items-start gap-2">
                                    <Check className="w-3.5 h-3.5 text-[#1B3328] mt-1 shrink-0" />
                                    <span>{am}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-4">
                        <Link
                          to={`/contact?suite=${encodeURIComponent(suite.name)}`}
                          className="inline-flex items-center gap-2.5 px-6 py-3.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors"
                        >
                          <span>Check Availability &amp; Enquire</span>
                          <ArrowRight className="w-4 h-4" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
