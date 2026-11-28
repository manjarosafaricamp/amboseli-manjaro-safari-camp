import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { mergeUniquePhotoUrls } from '../lib/imageUpload';
import { SafeImage } from '../components/SafeImage';
import { PremiumPhotoGallery } from '../components/PremiumPhotoGallery';

export const DiningPage: React.FC = () => {
  const { dining } = useCampData();

  const diningHeroGallery = useMemo(
    () =>
      mergeUniquePhotoUrls(
        dining.heroImageUrl ? [dining.heroImageUrl] : [],
        dining.imageUrls || []
      ),
    [dining.heroImageUrl, dining.imageUrls]
  );

  return (
    <div className="pt-20 bg-[#F6F3EC] text-[#1D201D]">
      <section className="py-16 md:py-24 border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5">
            <p className="text-xs tracking-[0.22em] uppercase text-[#6C523B] mb-4">
              Culinary &amp; Bush Hospitality
            </p>
            <h1 className="font-serif text-4xl md:text-6xl text-[#1B3328] leading-[1.08] text-balance mb-6">
              {dining.headline}
            </h1>
            <p className="text-base md:text-lg text-[#1D201D]/80 leading-relaxed mb-8">
              {dining.intro}
            </p>
            <Link
              to="/contact"
              className="inline-flex items-center gap-3 px-7 py-3.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.18em] uppercase hover:bg-[#11211A] transition-colors"
            >
              <span>Share Dietary Preferences</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="lg:col-span-7">
            <PremiumPhotoGallery
              images={diningHeroGallery}
              title={dining.headline}
              categoryLabel="Dining at Amboseli Manjaro"
              aspectClass="aspect-[4/3]"
              loading="eager"
              showThumbnails={diningHeroGallery.length > 1}
            />
          </div>
        </div>
      </section>

      <section className="py-20 md:py-28">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6 min-h-[380px] overflow-hidden bg-[#E8E1D3]">
            <SafeImage
              src={dining.secondaryImageUrl}
              alt="Amboseli Manjaro Safari Camp dining atmosphere"
              fallbackTitle="Camp Dining Sanctuary"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="lg:col-span-6 flex flex-col justify-center space-y-10 lg:pl-6">
            <div className="border-t border-[#1D201D]/15 pt-6">
              <p className="text-xs tracking-[0.18em] uppercase text-[#6C523B] mb-2">
                01 · Atmosphere
              </p>
              <h2 className="font-serif text-2xl md:text-3xl text-[#1B3328] mb-3">
                {dining.environmentTitle}
              </h2>
              <p className="text-sm md:text-base text-[#1D201D]/80 leading-relaxed">
                {dining.environmentDescription}
              </p>
            </div>

            <div className="border-t border-[#1D201D]/15 pt-6">
              <p className="text-xs tracking-[0.18em] uppercase text-[#6C523B] mb-2">
                02 · Cuisine &amp; Meals
              </p>
              <h2 className="font-serif text-2xl md:text-3xl text-[#1B3328] mb-3">
                {dining.mealInformationTitle}
              </h2>
              <p className="text-sm md:text-base text-[#1D201D]/80 leading-relaxed">
                {dining.mealInformation}
              </p>
            </div>

            <div className="border-t border-[#1D201D]/15 pt-6">
              <p className="text-xs tracking-[0.18em] uppercase text-[#6C523B] mb-2">
                03 · Private Tables
              </p>
              <h2 className="font-serif text-2xl md:text-3xl text-[#1B3328] mb-3">
                {dining.arrangementsTitle}
              </h2>
              <p className="text-sm md:text-base text-[#1D201D]/80 leading-relaxed">
                {dining.arrangementsNote}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
