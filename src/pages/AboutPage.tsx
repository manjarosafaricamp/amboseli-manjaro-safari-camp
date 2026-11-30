import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { mergeUniquePhotoUrls } from '../lib/imageUpload';
import { PremiumPhotoGallery } from '../components/PremiumPhotoGallery';
import { SafeImage } from '../components/SafeImage';

export const AboutPage: React.FC = () => {
  const { about, location } = useCampData();

  const aboutHeroImages = useMemo(
    () =>
      mergeUniquePhotoUrls(
        about.heroImageUrl ? [about.heroImageUrl] : [],
        about.imageUrls || []
      ),
    [about.heroImageUrl, about.imageUrls]
  );

  const conservancyImages = useMemo(
    () => mergeUniquePhotoUrls(location.conservancyImageUrls || [], []),
    [location.conservancyImageUrls]
  );

  return (
    <div className="pt-20 bg-[#F6F3EC] text-[#1D201D]">
      {/* Page Hero */}
      <section className="py-16 md:py-24 border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6">
            <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-4">
              {about.eyebrowLabel || 'AMBOSELI MANJARO – GAME LODGE & CAMPING SITE'}
            </p>
            <h1 className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] leading-[1.05] tracking-[0.02em] text-balance mb-6">
              {about.storyTitle}
            </h1>
            <p className="text-base md:text-lg text-[#1D201D]/80 leading-[1.7] max-w-xl">
              {about.storyBody}
            </p>
          </div>
          <div className="lg:col-span-6">
            <PremiumPhotoGallery
              images={aboutHeroImages}
              title={about.heroImageAltText || about.storyTitle}
              categoryLabel="AMBOSELI MANJARO"
              aspectClass="aspect-[4/3]"
              loading="eager"
              showThumbnails={aboutHeroImages.length > 1}
            />
          </div>
        </div>
      </section>

      {/* Kilimanjaro, Viewing Deck & Location Pillars */}
      <section className="py-20 md:py-28">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 md:grid-cols-3 gap-12">
          <div className="border-t border-[#1D201D]/15 pt-6">
            <p className="text-xs font-medium tracking-[0.2em] uppercase text-[#6C523B] mb-3">
              {about.pillarOneLabel || '01 · Mount Kilimanjaro'}
            </p>
            <h2 className="font-serif font-normal text-2xl md:text-3xl text-[#1B3328] leading-[1.15] mb-4">
              {about.philosophyTitle}
            </h2>
            <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.7]">
              {about.philosophyBody}
            </p>
          </div>

          <div className="border-t border-[#1D201D]/15 pt-6">
            <p className="text-xs font-medium tracking-[0.2em] uppercase text-[#6C523B] mb-3">
              {about.pillarTwoLabel || '02 · Viewing Deck'}
            </p>
            <h2 className="font-serif font-normal text-2xl md:text-3xl text-[#1B3328] leading-[1.15] mb-4">
              {about.wildlifeSectionTitle}
            </h2>
            <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.7]">
              {about.wildlifeSectionBody}
            </p>
          </div>

          <div className="border-t border-[#1D201D]/15 pt-6">
            <p className="text-xs font-medium tracking-[0.2em] uppercase text-[#6C523B] mb-3">
              {about.pillarThreeLabel || '03 · Location'}
            </p>
            <h2 className="font-serif font-normal text-2xl md:text-3xl text-[#1B3328] leading-[1.15] mb-4">
              {about.regionTitle}
            </h2>
            <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.7]">
              {about.regionBody}
            </p>
          </div>
        </div>
      </section>

      {/* Conservancy Multi-Photo Gallery (when uploaded by owner) */}
      {conservancyImages.length > 0 && (
        <section className="py-16 md:py-24 bg-[#FAF8F3] border-t border-[#1D201D]/10">
          <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-5">
              <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B] mb-3">
                AMBOSELI NATIONAL PARK
              </p>
              <h2 className="font-serif font-normal text-3xl md:text-4xl text-[#1B3328] leading-[1.1] mb-4">
                Inside Amboseli National Park
              </h2>
              <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.7]">
                Photographs of the landscape and surroundings at Amboseli Manjaro, 3 km from the
                park main gate.
              </p>
            </div>
            <div className="lg:col-span-7">
              <PremiumPhotoGallery
                images={conservancyImages}
                title="Amboseli National Park"
                categoryLabel="Amboseli"
                aspectClass="aspect-[16/10]"
                showThumbnails={conservancyImages.length > 1}
              />
            </div>
          </div>
        </section>
      )}

      {/* Editorial Feature & Stay Highlights */}
      <section className="py-20 md:py-28 bg-[#EFEAE0] border-t border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6 min-h-[380px] overflow-hidden bg-[#E8E1D3]">
            <SafeImage
              src={about.editorialImageUrl}
              alt={about.editorialImageAltText || 'AMBOSELI MANJARO camp grounds'}
              fallbackTitle="AMBOSELI MANJARO"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-6 flex flex-col justify-center lg:pl-6">
            <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B] mb-3">
              {about.whyVisitEyebrow || 'MANJARO WILDLIFE ECO CAMP'}
            </p>
            <h2 className="font-serif font-normal text-3xl md:text-4xl text-[#1B3328] leading-[1.1] mb-6">
              {about.whyVisitTitle}
            </h2>
            <ul className="space-y-4 mb-10">
              {about.whyVisitPoints.map((point, index) => (
                <li
                  key={index}
                  className="flex items-start gap-4 pb-4 border-b border-[#1D201D]/10 text-sm md:text-base text-[#1D201D]/85 leading-[1.6]"
                >
                  <span className="font-mono text-xs text-[#6C523B] pt-1 tabular-nums">
                    0{index + 1}
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-4">
              <Link
                to="/contact"
                className="inline-flex items-center gap-3 px-7 py-3.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.18em] uppercase hover:bg-[#11211A] transition-colors"
              >
                <span>Make an Enquiry</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/location"
                className="inline-flex items-center gap-3 px-7 py-3.5 border border-[#1B3328]/30 text-[#1B3328] text-xs tracking-[0.18em] uppercase hover:border-[#1B3328] transition-colors"
              >
                <span>Our Location</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
