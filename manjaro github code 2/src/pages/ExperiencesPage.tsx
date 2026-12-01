import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Compass, Eye, MapPin, Mountain } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { CAMP_ASSETS, EXPERIENCE_CATEGORIES, VIEWING_DECK_KILIMANJARO_URL } from '../lib/defaults';
import { sanitizeMediaUrl } from '../lib/firebase';
import { mergeUniquePhotoUrls } from '../lib/imageUpload';
import { SafeImage } from '../components/SafeImage';
import { PremiumPhotoGallery } from '../components/PremiumPhotoGallery';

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

  return (
    <div className="pt-20 bg-[#F6F3EC] text-[#1D201D]">
      <section className="py-16 md:py-24 border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-4">
            {ourCamp.eyebrowLabel || 'OUR CAMP · AMBOSELI MANJARO'}
          </p>
          <h1 className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] max-w-3xl leading-[1.06] tracking-[0.02em] text-balance mb-5">
            {ourCamp.headline || 'Game Lodge, Camping Site & Wildlife'}
          </h1>
          <p className="text-base md:text-lg text-[#1D201D]/80 max-w-2xl leading-[1.7]">
            {ourCamp.intro ||
              'Inside Amboseli. Kilimanjaro in view. Inside Amboseli National Park · 3 km from the park main gate.'}
          </p>
        </div>
      </section>

      {/* Camp Highlights */}
      <section className="py-16 md:py-20 bg-[#EFEAE0] border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B] mb-2">
                {ourCamp.highlightsEyebrow || 'AMBOSELI MANJARO'}
              </p>
              <h2 className="font-serif font-normal text-3xl md:text-4xl text-[#1B3328] leading-[1.1]">
                {ourCamp.highlightsHeadline || 'Inside Amboseli. Kilimanjaro in View.'}
              </h2>
            </div>
            <Link
              to="/dining"
              className="inline-flex items-center gap-2 text-xs tracking-[0.16em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B]"
            >
              <span>Viewing Deck &amp; Dining</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {ourCamp.facilities.map((facility) => {
              const Icon = getFacilityIcon(facility.iconKey);
              return (
                <div
                  key={facility.id || facility.title}
                  className="bg-[#F6F3EC] border border-[#1D201D]/10 p-6 space-y-3"
                >
                  <Icon className="w-5 h-5 text-[#6C523B] stroke-[1.5]" aria-hidden="true" />
                  <h3 className="font-serif text-xl text-[#1B3328]">{facility.title}</h3>
                  <p className="text-sm text-[#1D201D]/75 leading-relaxed">
                    {facility.description}
                  </p>
                </div>
              );
            })}
          </div>

          {(facilitiesPhotos.length > 0 || viewpointsPhotos.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 mt-12 pt-12 border-t border-[#1D201D]/10">
              {facilitiesPhotos.length > 0 && (
                <div>
                  <p className="text-xs tracking-[0.18em] uppercase text-[#6C523B] mb-3">
                    Camp Lounge &amp; Facilities
                  </p>
                  <PremiumPhotoGallery
                    images={facilitiesPhotos}
                    title="Camp Facilities"
                    categoryLabel="Camp Facilities"
                    aspectClass="aspect-[16/10]"
                  />
                </div>
              )}
              {viewpointsPhotos.length > 0 && (
                <div>
                  <p className="text-xs tracking-[0.18em] uppercase text-[#6C523B] mb-3">
                    Viewing Tower &amp; Scenic Viewpoints
                  </p>
                  <PremiumPhotoGallery
                    images={viewpointsPhotos}
                    title="Viewing Tower & Viewpoints"
                    categoryLabel="Viewing Tower & Viewpoints"
                    aspectClass="aspect-[16/10]"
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
            <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-2">
              {ourCamp.wildlifeEyebrow || 'WILDLIFE AROUND THE CAMP'}
            </p>
            <h2 className="font-serif font-normal text-3xl md:text-4xl text-[#1B3328] leading-[1.1] tracking-[0.02em] mb-3">
              {ourCamp.wildlifeHeadline || 'RARE WILDLIFE AROUND CAMP'}
            </h2>
            <p className="text-base md:text-lg text-[#1D201D]/80 leading-[1.6] max-w-2xl">
              {ourCamp.wildlifeIntro ||
                'Around 70% chance of spotting at least one of these less-seen animals during your stay:'}
            </p>
          </div>

          {publishedWildlife.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6 border-t border-b border-[#1D201D]/12 py-8 mb-14">
              {publishedWildlife.map((animal, idx) => {
                const animalImg = sanitizeMediaUrl(animal.imageUrl);
                return (
                  <div key={animal.id} className="flex flex-col gap-2">
                    {animalImg && (
                      <div className="aspect-[4/3] overflow-hidden bg-[#E8DFCE] mb-1">
                        <SafeImage
                          src={animalImg}
                          alt={animal.altText || animal.name}
                          fallbackTitle={animal.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-mono text-xs text-[#6C523B] tabular-nums">
                        {idx < 9 ? `0${idx + 1}` : `${idx + 1}`}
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
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-12">
              {verifiedList.map((exp) => {
                const expImages =
                  photosByExperienceId.get(exp.id) || [CAMP_ASSETS.acaciaKilimanjaro];
                return (
                  <article key={exp.id} className="flex flex-col border-t border-[#1D201D]/15 pt-6">
                    <PremiumPhotoGallery
                      images={expImages}
                      title={exp.title}
                      categoryLabel={exp.category}
                      aspectClass="aspect-[4/3]"
                      showThumbnails={expImages.length > 1}
                      className="mb-6"
                    />
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6C523B] mb-2">
                      <span>{exp.category}</span>
                      {exp.duration && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{exp.duration}</span>
                        </>
                      )}
                      {exp.bestTime && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{exp.bestTime}</span>
                        </>
                      )}
                    </div>
                    <h3 className="font-serif text-2xl md:text-3xl text-[#1B3328] mb-3">
                      {exp.title}
                    </h3>
                    <p className="text-sm md:text-base text-[#1D201D]/75 leading-relaxed mb-6">
                      {exp.description}
                    </p>
                    <Link
                      to="/contact"
                      className="mt-auto inline-flex items-center gap-2 text-xs tracking-[0.16em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B]"
                    >
                      <span>Enquire for Your Stay</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="space-y-16">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center bg-white border border-[#1D201D]/10">
                <div className="lg:col-span-6 aspect-[4/3] overflow-hidden bg-[#E8DFCE]">
                  <SafeImage
                    src={
                      viewpointsPhotos.find(
                        (u) => u.includes('t6lpvc1vrscxippxxdiz') || u.includes('c5tjqmnogz10gjc3qj9o')
                      ) || VIEWING_DECK_KILIMANJARO_URL
                    }
                    alt="Viewing deck at Amboseli Manjaro with Mount Kilimanjaro in sight"
                    fallbackTitle="EVENINGS AT THE VIEWING DECK"
                    loading="eager"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="lg:col-span-6 p-8 md:p-14 flex flex-col justify-center">
                  <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B] mb-3">
                    VIEWING DECK
                  </p>
                  <h3 className="font-serif font-normal text-3xl md:text-4xl text-[#1B3328] leading-[1.1] mb-4">
                    EVENINGS AT THE VIEWING DECK
                  </h3>
                  <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.7] mb-8">
                    Watch the sun set over Amboseli, with Mount Kilimanjaro in sight.
                  </p>
                  <div>
                    <Link
                      to="/contact"
                      className="inline-flex items-center gap-3 px-7 py-3.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.18em] uppercase hover:bg-[#11211A] transition-colors"
                    >
                      <span>Plan Your Stay</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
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
    </div>
  );
};
