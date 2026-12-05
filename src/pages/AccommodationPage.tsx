import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { CAMP_ASSETS } from '../lib/defaults';
import { EditorialPhotoCard } from '../components/EditorialPhotoCard';
import { PhotoDetailItem, PhotoDetailModal } from '../components/PhotoDetailModal';
import { PremiumPhotoGallery } from '../components/PremiumPhotoGallery';
import { FloatingReveal, FloatingWords } from '../components/FloatingText';

export const AccommodationPage: React.FC = () => {
  const { accommodations, gallery, pageCopy } = useCampData();
  const [activeDetail, setActiveDetail] = useState<PhotoDetailItem | null>(null);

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
    <div className="pt-16 md:pt-[72px] bg-[#F6F3EC] text-[#1D201D]">
      <section className="py-16 md:py-24 border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <FloatingReveal immediate delay={0}>
            <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-4">
              {pageCopy.accommodationEyebrow || 'AMBOSELI MANJARO – GAME LODGE & CAMPING SITE'}
            </p>
          </FloatingReveal>
          <FloatingWords
            as="h1"
            immediate
            delay={0.07}
            text={pageCopy.accommodationHeadline || 'Lodge Rooms & Camping Site'}
            className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] max-w-3xl leading-[1.06] tracking-[0.02em] text-balance mb-5"
          />
          <div className="w-12 h-px bg-[#C5A267]/65 mb-5" aria-hidden="true" />
          <FloatingReveal immediate delay={0.18}>
            <p className="text-base md:text-lg text-[#1D201D]/80 max-w-2xl leading-[1.7]">
              {pageCopy.accommodationIntro ||
                "Inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate, with Mount Kilimanjaro in full view from within the camp."}
            </p>
          </FloatingReveal>
        </div>
      </section>

      <section className="py-16 md:py-24">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          {publishedSuites.length === 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center rounded-2xl bg-white border border-[#1D201D]/10 p-5 md:p-8 shadow-[0_18px_46px_-18px_rgba(17,33,26,0.16)]">
              <div className="lg:col-span-6">
                <EditorialPhotoCard
                  imageUrl={ownerCampFallback}
                  imageAlt="AMBOSELI MANJARO accommodation inside Amboseli National Park"
                  kicker="AMBOSELI MANJARO"
                  title={pageCopy.accommodationEmptyTitle || 'Game Lodge & Camping Site'}
                  description={
                    pageCopy.accommodationEmptyBody ||
                    "Stay inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate with Mount Kilimanjaro in full view."
                  }
                  aspectClass="aspect-[16/11]"
                  loading="eager"
                  onReadMore={() =>
                    setActiveDetail({
                      title: pageCopy.accommodationEmptyTitle || 'Game Lodge & Camping Site',
                      category: 'AMBOSELI MANJARO',
                      imageUrl: ownerCampFallback,
                      description:
                        pageCopy.accommodationEmptyBody ||
                        "Stay inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate. Mount Kilimanjaro is in full view from within the camp, with evenings at the Viewing Deck. Contact us for current availability and rates.",
                      primaryAction: { label: 'Enquire About Accommodation', to: '/contact' },
                      secondaryAction: { label: 'Explore Camping', to: '/camping' },
                    })
                  }
                />
              </div>
              <FloatingReveal delay={0.12} className="lg:col-span-6 p-3 md:p-6 flex flex-col justify-center">
                <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B] mb-3">
                  AMBOSELI MANJARO
                </p>
                <FloatingWords
                  as="h2"
                  delay={0.06}
                  text={pageCopy.accommodationEmptyTitle || 'Game Lodge & Camping Site'}
                  className="font-serif font-normal text-3xl md:text-4xl text-[#1B3328] leading-[1.1] mb-4"
                />
                <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.7] mb-8">
                  {pageCopy.accommodationEmptyBody ||
                    "Stay inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate. Mount Kilimanjaro is in full view from within the camp, with evenings at the Viewing Deck. Contact us for current availability and rates."}
                </p>
                <div>
                  <Link
                    to="/contact"
                    className="inline-flex items-center gap-3 px-7 py-3.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.18em] uppercase hover:bg-[#11211A] transition-colors"
                  >
                    <span>Enquire About Accommodation</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </FloatingReveal>
            </div>
          ) : (
            <div className="space-y-24">
              {publishedSuites.map((suite, idx) => {
                const imgs = suite.imageUrls.length > 0 ? suite.imageUrls : [CAMP_ASSETS.luxuryTent];
                const capacityMeta = `${suite.capacityAdults} ${
                  suite.capacityAdults === 1 ? 'Adult' : 'Adults'
                }${
                  suite.capacityChildren > 0
                    ? ` · ${suite.capacityChildren} ${
                        suite.capacityChildren === 1 ? 'Child' : 'Children'
                      }`
                    : ''
                }`;
                const priceLabel =
                  typeof suite.nightlyRate === 'number' && suite.nightlyRate > 0
                    ? `${suite.currency || 'USD'} ${suite.nightlyRate.toLocaleString()} / night`
                    : suite.priceDisplay || undefined;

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
                        aspectClass="aspect-[4/3] sm:aspect-[16/10]"
                        loading={idx === 0 ? 'eager' : 'lazy'}
                        overlayKicker={capacityMeta}
                        overlayTitle={suite.name}
                        overlayDescription={suite.description}
                        onReadMore={() =>
                          setActiveDetail({
                            id: suite.id,
                            title: suite.name,
                            subtitle: suite.subtitle,
                            category: 'Accommodation Suite',
                            meta: capacityMeta,
                            priceLabel,
                            imageUrl: imgs[0],
                            imageUrls: imgs,
                            description: suite.description,
                            highlights: [
                              ...(suite.facilities.length > 0
                                ? [{ label: 'Facilities', items: suite.facilities }]
                                : []),
                              ...(suite.amenities.length > 0
                                ? [{ label: 'Amenities', items: suite.amenities }]
                                : []),
                            ],
                            primaryAction:
                              typeof suite.nightlyRate === 'number' && suite.nightlyRate > 0
                                ? {
                                    label: 'Reserve & Pay Online',
                                    to: `/reserve?suite=${encodeURIComponent(suite.id)}`,
                                  }
                                : {
                                    label: 'Check Availability & Enquire',
                                    to: `/contact?suite=${encodeURIComponent(suite.name)}`,
                                  },
                            secondaryAction: { label: 'View Rates', to: '/rates#accommodation-rates' },
                          })
                        }
                      />
                    </div>

                    <div className="lg:col-span-5 flex flex-col justify-center">
                      <FloatingReveal delay={0}>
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
                          {typeof suite.nightlyRate === 'number' && suite.nightlyRate > 0 ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span translate="no" className="notranslate font-medium text-[#1B3328]">
                                {suite.currency || 'USD'} {suite.nightlyRate.toLocaleString()} / night
                              </span>
                            </>
                          ) : suite.priceDisplay ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span translate="no" className="notranslate font-medium text-[#1B3328]">
                                {suite.priceDisplay}
                              </span>
                            </>
                          ) : null}
                        </div>
                      </FloatingReveal>

                      <FloatingWords
                        as="h2"
                        delay={0.07}
                        text={suite.name}
                        className="font-serif text-3xl md:text-4xl text-[#1B3328] mb-2"
                      />
                      {suite.subtitle && (
                        <FloatingReveal delay={0.14}>
                          <p className="font-serif italic text-lg text-[#6C523B] mb-4">
                            {suite.subtitle}
                          </p>
                        </FloatingReveal>
                      )}
                      <FloatingReveal delay={0.18}>
                        <p className="text-sm md:text-base text-[#1D201D]/80 leading-relaxed mb-7">
                          {suite.description}
                        </p>
                      </FloatingReveal>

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

                      <div className="flex flex-wrap gap-3">
                        {typeof suite.nightlyRate === 'number' && suite.nightlyRate > 0 ? (
                          <>
                            <Link
                              to={`/reserve?suite=${encodeURIComponent(suite.id)}`}
                              className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors"
                            >
                              <span>Reserve &amp; Pay Online</span>
                              <ArrowRight className="w-4 h-4" />
                            </Link>
                            <Link
                              to={`/contact?suite=${encodeURIComponent(suite.name)}`}
                              className="inline-flex items-center gap-2 px-5 py-3.5 rounded-lg border border-[#1B3328]/35 text-[#1B3328] text-xs tracking-[0.16em] uppercase hover:border-[#1B3328] transition-colors"
                            >
                              <span>Enquire</span>
                            </Link>
                          </>
                        ) : (
                          <>
                            <Link
                              to={`/contact?suite=${encodeURIComponent(suite.name)}`}
                              className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors"
                            >
                              <span>Check Availability &amp; Enquire</span>
                              <ArrowRight className="w-4 h-4" />
                            </Link>
                            <Link
                              to="/reserve"
                              className="inline-flex items-center gap-2 px-5 py-3.5 rounded-lg border border-[#1B3328]/35 text-[#1B3328] text-xs tracking-[0.16em] uppercase hover:border-[#1B3328] transition-colors"
                            >
                              <span>Reservations</span>
                            </Link>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <PhotoDetailModal item={activeDetail} onClose={() => setActiveDetail(null)} />
    </div>
  );
};
