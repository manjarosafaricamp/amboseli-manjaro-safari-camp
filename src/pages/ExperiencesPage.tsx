import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Compass, Eye, MapPin, Mountain } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { CAMP_ASSETS, EXPERIENCE_CATEGORIES, VIEWING_DECK_KILIMANJARO_URL } from '../lib/defaults';
import { sanitizeMediaUrl } from '../lib/firebase';
import { mergeUniquePhotoUrls } from '../lib/imageUpload';
import { EditorialPhotoCard } from '../components/EditorialPhotoCard';
import { PhotoDetailItem, PhotoDetailModal } from '../components/PhotoDetailModal';
import { PremiumPhotoGallery } from '../components/PremiumPhotoGallery';
import { FloatingReveal, FloatingWords } from '../components/FloatingText';

function getFacilityIcon(iconKey?: string) {
  switch (iconKey) {
    case 'eye':
      return Eye;
    case 'mountain':
      return Mountain;
    case 'mapPin':
      return MapPin;
    default:
      return Compass;
  }
}

export const ExperiencesPage: React.FC = () => {
  const { ourCamp, wildlife, experiences, gallery, location } = useCampData();
  const [activeDetail, setActiveDetail] = useState<PhotoDetailItem | null>(null);

  const verifiedList = experiences.filter((exp) => exp.published && exp.verifiedByManagement);
  const publishedWildlife = wildlife.filter((w) => w.published);

  const photosByExperienceId = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const exp of verifiedList) {
      const linked = gallery
        .filter(
          (g) =>
            !g.id.startsWith('default-') &&
            g.published &&
            g.mediaType === 'image' &&
            g.storagePath === `experience:${exp.id}`
        )
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        .map((g) => g.url);

      const merged = mergeUniquePhotoUrls(exp.imageUrl ? [exp.imageUrl] : [], linked);
      map.set(exp.id, merged.length > 0 ? merged : [CAMP_ASSETS.acaciaKilimanjaro]);
    }
    return map;
  }, [verifiedList, gallery]);

  const facilitiesPhotos = location.facilitiesImageUrls || [];
  const viewpointsPhotos = location.viewpointsImageUrls || [];
  const fallbackDeckPhoto =
    viewpointsPhotos.find(
      (u) => u.includes('t6lpvc1vrscxippxxdiz') || u.includes('c5tjqmnogz10gjc3qj9o')
    ) || VIEWING_DECK_KILIMANJARO_URL;

  return (
    <div className="pt-16 md:pt-[72px] bg-[#F6F3EC] text-[#1D201D]">
      <section className="py-16 md:py-24 border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <FloatingReveal immediate delay={0}>
            <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-4">
              {ourCamp.eyebrowLabel || 'OUR CAMP · AMBOSELI MANJARO'}
            </p>
          </FloatingReveal>
          <FloatingWords
            as="h1"
            immediate
            delay={0.07}
            text={ourCamp.headline || 'Game Lodge, Camping Site & Wildlife'}
            className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] max-w-3xl leading-[1.06] tracking-[0.02em] text-balance mb-5"
          />
          <div className="w-12 h-px bg-[#C5A267]/65 mb-5" aria-hidden="true" />
          <FloatingReveal immediate delay={0.18}>
            <p className="text-base md:text-lg text-[#1D201D]/80 max-w-2xl leading-[1.7]">
              {ourCamp.intro ||
                "Inside Amboseli. Kilimanjaro in view. Inside Amboseli National Park · Approximately 7 minutes' drive from Amboseli National Park Gate."}
            </p>
          </FloatingReveal>
        </div>
      </section>

      {/* Camp Highlights */}
      <section className="py-16 md:py-20 bg-[#EFEAE0] border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <FloatingReveal delay={0}>
                <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B] mb-2">
                  {ourCamp.highlightsEyebrow || 'AMBOSELI MANJARO'}
                </p>
              </FloatingReveal>
              <FloatingWords
                as="h2"
                delay={0.07}
                text={ourCamp.highlightsHeadline || 'Inside Amboseli. Kilimanjaro in View.'}
                className="font-serif font-normal text-3xl md:text-4xl text-[#1B3328] leading-[1.1]"
              />
            </div>
            <FloatingReveal delay={0.14}>
              <Link
                to="/dining"
                className="inline-flex items-center gap-2 text-xs tracking-[0.16em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B]"
              >
                <span>Viewing Deck &amp; Dining</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </FloatingReveal>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 md:gap-8">
            {ourCamp.facilities.map((facility, idx) => {
              const Icon = getFacilityIcon(facility.iconKey);
              return (
                <FloatingReveal
                  key={facility.id || facility.title}
                  delay={Math.min(idx * 0.06, 0.18)}
                  yOffset={16}
                  className="rounded-2xl bg-[#F6F3EC] border border-[#1D201D]/10 p-6 space-y-3"
                >
                  <Icon className="w-5 h-5 text-[#6C523B] stroke-[1.5]" aria-hidden="true" />
                  <h3 className="font-serif text-xl text-[#1B3328]">{facility.title}</h3>
                  <p className="text-sm text-[#1D201D]/75 leading-relaxed">
                    {facility.description}
                  </p>
                </FloatingReveal>
              );
            })}
          </div>

          {(facilitiesPhotos.length > 0 || viewpointsPhotos.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 mt-12 pt-12 border-t border-[#1D201D]/10">
              {facilitiesPhotos.length > 0 && (
                <div>
                  <PremiumPhotoGallery
                    images={facilitiesPhotos}
                    title="Camp Lounge & Facilities"
                    categoryLabel="Camp Facilities"
                    aspectClass="aspect-[16/10]"
                    overlayKicker="AMBOSELI MANJARO · GROUNDS"
                    overlayTitle="Camp Lounge & Facilities"
                    overlayDescription="Quiet savannah grounds, outdoor seating, and main camp facilities inside Amboseli National Park."
                    onReadMore={() =>
                      setActiveDetail({
                        title: 'Camp Lounge & Facilities',
                        category: 'Camp Facilities',
                        imageUrl: facilitiesPhotos[0],
                        imageUrls: facilitiesPhotos,
                        description:
                          'Shared camp lounges, shaded savannah seating, and guest amenities crafted for relaxation between game drives inside Amboseli National Park.',
                        primaryAction: { label: 'Book Your Stay', to: '/contact' },
                      })
                    }
                  />
                </div>
              )}
              {viewpointsPhotos.length > 0 && (
                <div>
                  <PremiumPhotoGallery
                    images={viewpointsPhotos}
                    title="Viewing Tower & Scenic Viewpoints"
                    categoryLabel="Viewing Tower & Viewpoints"
                    aspectClass="aspect-[16/10]"
                    overlayKicker="KILIMANJARO VISTAS"
                    overlayTitle="Viewing Tower & Scenic Viewpoints"
                    overlayDescription="Elevated panoramas over Amboseli plains with direct sightlines toward snow-capped Mount Kilimanjaro."
                    onReadMore={() =>
                      setActiveDetail({
                        title: 'Viewing Tower & Scenic Viewpoints',
                        category: 'Scenic Viewpoints',
                        imageUrl: viewpointsPhotos[0],
                        imageUrls: viewpointsPhotos,
                        description:
                          'Evenings and early mornings from our elevated camp viewing deck offer clear horizons across Amboseli and Mount Kilimanjaro.',
                        primaryAction: { label: 'Dining & Viewing Deck', to: '/dining' },
                      })
                    }
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Special Wildlife Around Camp & Available Experiences */}
      <section className="py-16 md:py-24">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="mb-10">
            <FloatingReveal delay={0}>
              <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-2">
                {ourCamp.wildlifeEyebrow || 'WILDLIFE AROUND THE CAMP'}
              </p>
            </FloatingReveal>
            <FloatingWords
              as="h2"
              delay={0.07}
              text={ourCamp.wildlifeHeadline || 'RARE WILDLIFE AROUND CAMP'}
              className="font-serif font-normal text-3xl md:text-4xl text-[#1B3328] leading-[1.1] tracking-[0.02em] mb-3"
            />
            <FloatingReveal delay={0.16}>
              <p className="text-base md:text-lg text-[#1D201D]/80 leading-[1.6] max-w-2xl">
                {ourCamp.wildlifeIntro ||
                  'Around 70% chance of spotting at least one of these less-seen animals during your stay:'}
              </p>
            </FloatingReveal>
          </div>

          {publishedWildlife.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5 border-t border-b border-[#1D201D]/12 py-8 mb-14">
              {publishedWildlife.map((animal, idx) => {
                const animalImg = sanitizeMediaUrl(animal.imageUrl);
                const indexLabel = idx < 9 ? `0${idx + 1}` : `${idx + 1}`;
                if (animalImg) {
                  return (
                    <EditorialPhotoCard
                      key={animal.id}
                      imageUrl={animalImg}
                      imageAlt={animal.altText || animal.name}
                      kicker={`${indexLabel} · Around Camp`}
                      title={animal.name}
                      description={
                        animal.description ||
                        'Observed across the grasslands and acacia groves surrounding Amboseli Manjaro.'
                      }
                      aspectClass="aspect-[4/3] sm:aspect-[4/4]"
                      revealDelay={Math.min(idx * 0.05, 0.2)}
                      onReadMore={() =>
                        setActiveDetail({
                          id: animal.id,
                          title: animal.name,
                          category: `Wildlife Around Camp · ${indexLabel}`,
                          imageUrl: animalImg,
                          imageAlt: animal.altText || animal.name,
                          description:
                            animal.description ||
                            'Observed across the grasslands and acacia groves surrounding Amboseli Manjaro inside Amboseli National Park.',
                          primaryAction: { label: 'Plan Your Stay', to: '/contact' },
                        })
                      }
                    />
                  );
                }
                return (
                  <div
                    key={animal.id}
                    className="rounded-2xl bg-[#FAF8F3] border border-[#1D201D]/10 p-5 flex flex-col gap-2"
                  >
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-mono text-xs text-[#6C523B] tabular-nums">
                        {indexLabel}
                      </span>
                      <span className="font-serif text-xl text-[#1B3328] leading-snug">
                        {animal.name}
                      </span>
                    </div>
                    {animal.description && (
                      <p className="text-xs text-[#1D201D]/70 leading-relaxed pl-6">
                        {animal.description}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {verifiedList.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {verifiedList.map((exp) => {
                const expImages =
                  photosByExperienceId.get(exp.id) || [CAMP_ASSETS.acaciaKilimanjaro];
                const expMeta = [exp.category, exp.duration, exp.bestTime].filter(Boolean).join(' · ');

                return (
                  <article
                    key={exp.id}
                    className="rounded-2xl bg-[#FAF8F3] border border-[#1D201D]/10 overflow-hidden shadow-[0_18px_46px_-18px_rgba(17,33,26,0.18)] flex flex-col justify-between"
                  >
                    <div>
                      <PremiumPhotoGallery
                        images={expImages}
                        title={exp.title}
                        categoryLabel={exp.category}
                        aspectClass="aspect-[4/3]"
                        showThumbnails={expImages.length > 1}
                        overlayKicker={expMeta}
                        overlayTitle={exp.title}
                        overlayDescription={exp.description}
                        onReadMore={() =>
                          setActiveDetail({
                            id: exp.id,
                            title: exp.title,
                            category: exp.category,
                            meta: [exp.duration, exp.bestTime].filter(Boolean).join(' · '),
                            imageUrl: expImages[0],
                            imageUrls: expImages,
                            description: exp.description,
                            primaryAction: {
                              label: 'Enquire for Your Stay',
                              to: `/contact?suite=${encodeURIComponent(exp.title)}`,
                            },
                            secondaryAction: { label: 'Safari Rates', to: '/rates#safari-packages' },
                          })
                        }
                      />
                    </div>
                    <div className="px-6 py-4 flex items-center justify-between gap-3">
                      <Link
                        to={`/contact?suite=${encodeURIComponent(exp.title)}`}
                        className="inline-flex items-center gap-2 text-xs tracking-[0.16em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B]"
                      >
                        <span>Enquire for Your Stay</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveDetail({
                            id: exp.id,
                            title: exp.title,
                            category: exp.category,
                            meta: [exp.duration, exp.bestTime].filter(Boolean).join(' · '),
                            imageUrl: expImages[0],
                            imageUrls: expImages,
                            description: exp.description,
                            primaryAction: {
                              label: 'Enquire for Your Stay',
                              to: `/contact?suite=${encodeURIComponent(exp.title)}`,
                            },
                            secondaryAction: { label: 'Safari Rates', to: '/rates#safari-packages' },
                          })
                        }
                        className="text-[11px] uppercase tracking-[0.15em] text-[#6C523B] hover:text-[#1B3328] cursor-pointer"
                      >
                        Details
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="space-y-16">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center rounded-2xl bg-white border border-[#1D201D]/10 p-5 md:p-8 shadow-[0_18px_46px_-18px_rgba(17,33,26,0.16)]">
                <div className="lg:col-span-6">
                  <EditorialPhotoCard
                    imageUrl={fallbackDeckPhoto}
                    imageAlt="Viewing deck at Amboseli Manjaro with Mount Kilimanjaro in sight"
                    kicker="VIEWING DECK"
                    title="EVENINGS AT THE VIEWING DECK"
                    description="Watch the sun set over Amboseli, with Mount Kilimanjaro in sight."
                    aspectClass="aspect-[4/3]"
                    loading="eager"
                    onReadMore={() =>
                      setActiveDetail({
                        title: 'EVENINGS AT THE VIEWING DECK',
                        category: 'VIEWING DECK',
                        imageUrl: fallbackDeckPhoto,
                        description:
                          'Watch the sun set over Amboseli, with Mount Kilimanjaro in sight, enjoying calm camp hospitality and open savannah vistas.',
                        primaryAction: { label: 'Plan Your Stay', to: '/contact' },
                        secondaryAction: { label: 'Dining & Deck', to: '/dining' },
                      })
                    }
                  />
                </div>
                <FloatingReveal delay={0.12} className="lg:col-span-6 p-3 md:p-8 flex flex-col justify-center">
                  <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B] mb-3">
                    VIEWING DECK
                  </p>
                  <FloatingWords
                    as="h3"
                    delay={0.06}
                    text="EVENINGS AT THE VIEWING DECK"
                    className="font-serif font-normal text-3xl md:text-4xl text-[#1B3328] leading-[1.1] mb-4"
                  />
                  <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.7] mb-8">
                    Watch the sun set over Amboseli, with Mount Kilimanjaro in sight.
                  </p>
                  <div>
                    <Link
                      to="/contact"
                      className="inline-flex items-center gap-3 px-7 py-3.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.18em] uppercase hover:bg-[#11211A] transition-colors"
                    >
                      <span>Plan Your Stay</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </FloatingReveal>
              </div>

              <div>
                <h3 className="font-serif text-2xl text-[#1B3328] mb-6">
                  Experience Highlights Available Upon Enquiry
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {EXPERIENCE_CATEGORIES.map((cat, idx) => (
                    <div key={cat} className="border-t border-[#1D201D]/15 pt-4">
                      <p className="font-mono text-xs text-[#6C523B] mb-1 tabular-nums">
                        0{idx + 1}
                      </p>
                      <h4 className="font-serif text-xl text-[#1B3328] mb-1">{cat}</h4>
                      <p className="text-xs text-[#1D201D]/65">
                        Arranged seasonally with our camp team to match your itinerary.
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      <PhotoDetailModal item={activeDetail} onClose={() => setActiveDetail(null)} />
    </div>
  );
};
