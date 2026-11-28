import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Compass, Sun, Utensils, Wifi } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { CAMP_ASSETS, EXPERIENCE_CATEGORIES } from '../lib/defaults';
import { mergeUniquePhotoUrls } from '../lib/imageUpload';
import { SafeImage } from '../components/SafeImage';
import { PremiumPhotoGallery } from '../components/PremiumPhotoGallery';

const CAMP_FACILITIES = [
  {
    icon: Compass,
    title: 'Savannah Viewing Verandas',
    description:
      'Shaded private decks and open lounge spaces oriented toward Mount Kilimanjaro and the plains.',
  },
  {
    icon: Utensils,
    title: 'Open-Air Bush Dining',
    description:
      'Fresh regional meals served beneath acacia trees or in our lantern-lit dining sanctuary.',
  },
  {
    icon: Sun,
    title: 'Solar-Powered Eco Design',
    description:
      'Low-impact off-grid solar energy, natural ventilation, and sustainable water stewardship.',
  },
  {
    icon: Wifi,
    title: 'Thoughtful Guest Essentials',
    description:
      'En-suite hot showers, daily housekeeping, charging stations, and attentive Kenyan hospitality.',
  },
] as const;

export const ExperiencesPage: React.FC = () => {
  const { experiences, gallery, location } = useCampData();

  const verifiedList = experiences.filter((exp) => exp.published && exp.verifiedByManagement);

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

      const merged = mergeUniquePhotoUrls(
        exp.imageUrl ? [exp.imageUrl] : [],
        linked
      );
      map.set(exp.id, merged.length > 0 ? merged : [CAMP_ASSETS.heroElephants]);
    }
    return map;
  }, [verifiedList, gallery]);

  const facilitiesPhotos = location.facilitiesImageUrls || [];
  const viewpointsPhotos = location.viewpointsImageUrls || [];

  return (
    <div className="pt-20 bg-[#F6F3EC] text-[#1D201D]">
      <section className="py-16 md:py-24 border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <p className="text-xs tracking-[0.22em] uppercase text-[#6C523B] mb-4">
            Our Camp · Amboseli, Kenya
          </p>
          <h1 className="font-serif text-4xl md:text-6xl text-[#1B3328] max-w-3xl leading-[1.08] text-balance mb-5">
            Camp Facilities &amp; Safari Experiences
          </h1>
          <p className="text-base md:text-lg text-[#1D201D]/75 max-w-2xl leading-relaxed">
            Amboseli Manjaro Safari Camp pairs serene camp hospitality with unforgettable wildlife
            and landscape experiences across the Amboseli ecosystem.
          </p>
        </div>
      </section>

      {/* Simple Camp Facilities Overview */}
      <section className="py-16 md:py-20 bg-[#EFEAE0] border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B] mb-2">
                Camp Facilities
              </p>
              <h2 className="font-serif text-3xl md:text-4xl text-[#1B3328]">
                Designed for Quiet Comfort in the Bush
              </h2>
            </div>
            <Link
              to="/dining"
              className="inline-flex items-center gap-2 text-xs tracking-[0.16em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B]"
            >
              <span>Explore Dining Details</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {CAMP_FACILITIES.map((facility) => {
              const Icon = facility.icon;
              return (
                <div
                  key={facility.title}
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

      {/* Available Experiences */}
      <section className="py-16 md:py-24">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="mb-12">
            <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B] mb-2">
              Available Experiences
            </p>
            <h2 className="font-serif text-3xl md:text-4xl text-[#1B3328]">
              Wildlife &amp; Savannah Encounters
            </h2>
          </div>

          {verifiedList.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-12">
              {verifiedList.map((exp) => {
                const expImages =
                  photosByExperienceId.get(exp.id) || [CAMP_ASSETS.heroElephants];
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
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch bg-white border border-[#1D201D]/10">
                <div className="lg:col-span-6 min-h-[360px] flex flex-col">
                  <div className="flex-1 overflow-hidden">
                    <SafeImage
                      src={CAMP_ASSETS.heroElephants}
                      alt="Illustrative Amboseli elephant herd beneath Mount Kilimanjaro"
                      fallbackTitle="Amboseli Safari Experiences"
                      loading="eager"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <p className="px-4 py-2 text-[11px] text-[#6C523B] bg-[#FAF8F3] border-t border-[#1D201D]/8">
                    Illustrative Amboseli wildlife landscape photography.
                  </p>
                </div>
                <div className="lg:col-span-6 p-8 md:p-14 flex flex-col justify-center">
                  <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B] mb-3">
                    Tailored Safari Rhythm
                  </p>
                  <h3 className="font-serif text-3xl md:text-4xl text-[#1B3328] mb-4">
                    Curated Amboseli Excursions
                  </h3>
                  <p className="text-sm md:text-base text-[#1D201D]/75 leading-relaxed mb-8">
                    From early-morning game drives with clear Kilimanjaro vistas to quiet sundowners
                    and birding walks, excursions are arranged around your travel dates and seasonal
                    wildlife movements.
                  </p>
                  <div>
                    <Link
                      to="/contact"
                      className="inline-flex items-center gap-3 px-7 py-3.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.18em] uppercase hover:bg-[#11211A] transition-colors"
                    >
                      <span>Plan Your Safari Experiences</span>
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
