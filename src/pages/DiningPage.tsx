import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { mergeUniquePhotoUrls } from '../lib/imageUpload';
import { EditorialPhotoCard } from '../components/EditorialPhotoCard';
import { PhotoDetailItem, PhotoDetailModal } from '../components/PhotoDetailModal';
import { PremiumPhotoGallery } from '../components/PremiumPhotoGallery';
import { FloatingReveal, FloatingWords } from '../components/FloatingText';

export const DiningPage: React.FC = () => {
  const { dining } = useCampData();
  const [activeDetail, setActiveDetail] = useState<PhotoDetailItem | null>(null);

  const diningHeroGallery = useMemo(
    () =>
      mergeUniquePhotoUrls(
        dining.heroImageUrl ? [dining.heroImageUrl] : [],
        dining.imageUrls || []
      ),
    [dining.heroImageUrl, dining.imageUrls]
  );

  return (
    <div className="pt-16 md:pt-[72px] bg-[#F6F3EC] text-[#1D201D]">
      <section className="py-16 md:py-24 border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5">
            <FloatingReveal immediate delay={0}>
              <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-4">
                {dining.eyebrowLabel || 'VIEWING DECK & DINING · AMBOSELI MANJARO'}
              </p>
            </FloatingReveal>
            <FloatingWords
              as="h1"
              immediate
              delay={0.07}
              text={dining.headline}
              className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] leading-[1.06] tracking-[0.02em] text-balance mb-5"
            />
            <div className="w-12 h-px bg-[#C5A267]/65 mb-5" aria-hidden="true" />
            <FloatingReveal immediate delay={0.16}>
              <p className="text-base md:text-lg text-[#1D201D]/80 leading-[1.7] mb-8">
                {dining.intro}
              </p>
            </FloatingReveal>
            <FloatingReveal immediate delay={0.22}>
              <Link
                to="/contact"
                className="inline-flex items-center gap-3 px-7 py-3.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.18em] uppercase hover:bg-[#11211A] transition-colors"
              >
                <span>Share Dietary Preferences</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </FloatingReveal>
          </div>
          <div className="lg:col-span-7">
            <PremiumPhotoGallery
              images={diningHeroGallery}
              title={dining.heroImageAltText || dining.headline}
              categoryLabel="AMBOSELI MANJARO"
              aspectClass="aspect-[4/3]"
              loading="eager"
              showThumbnails={diningHeroGallery.length > 1}
              overlayKicker={dining.eyebrowLabel || 'VIEWING DECK & DINING'}
              overlayTitle={dining.headline}
              overlayDescription={dining.intro}
              onReadMore={() =>
                setActiveDetail({
                  title: dining.headline,
                  category: dining.eyebrowLabel || 'VIEWING DECK & DINING',
                  imageUrl: diningHeroGallery[0] || dining.heroImageUrl,
                  imageUrls: diningHeroGallery,
                  description: dining.intro,
                  primaryAction: { label: 'Share Dietary Preferences', to: '/contact' },
                })
              }
            />
          </div>
        </div>
      </section>

      <section className="py-20 md:py-28">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6">
            <EditorialPhotoCard
              imageUrl={dining.secondaryImageUrl}
              imageAlt={dining.secondaryImageAltText || 'AMBOSELI MANJARO dining and camp grounds'}
              kicker={dining.environmentLabel || '01 · Atmosphere'}
              title={dining.environmentTitle}
              description={dining.environmentDescription}
              aspectClass="aspect-[4/3] sm:aspect-[16/12]"
              onReadMore={() =>
                setActiveDetail({
                  title: dining.environmentTitle,
                  category: dining.environmentLabel || 'Camp Dining & Deck',
                  imageUrl: dining.secondaryImageUrl,
                  imageUrls: diningHeroGallery,
                  description: `${dining.environmentDescription}\n\n${dining.mealInformation}\n\n${dining.arrangementsNote}`,
                  primaryAction: { label: 'Book Dinner & Stay', to: '/contact' },
                })
              }
            />
          </div>

          <div className="lg:col-span-6 flex flex-col justify-center space-y-10 lg:pl-6">
            <FloatingReveal delay={0} className="border-t border-[#1D201D]/15 pt-6">
              <p className="text-xs tracking-[0.18em] uppercase text-[#6C523B] mb-2">
                {dining.environmentLabel || '01 · Atmosphere'}
              </p>
              <FloatingWords
                as="h2"
                delay={0.05}
                text={dining.environmentTitle}
                className="font-serif text-2xl md:text-3xl text-[#1B3328] mb-3"
              />
              <p className="text-sm md:text-base text-[#1D201D]/80 leading-relaxed">
                {dining.environmentDescription}
              </p>
            </FloatingReveal>

            <FloatingReveal delay={0.08} className="border-t border-[#1D201D]/15 pt-6">
              <p className="text-xs tracking-[0.18em] uppercase text-[#6C523B] mb-2">
                {dining.mealInformationLabel || '02 · Cuisine & Meals'}
              </p>
              <FloatingWords
                as="h2"
                delay={0.12}
                text={dining.mealInformationTitle}
                className="font-serif text-2xl md:text-3xl text-[#1B3328] mb-3"
              />
              <p className="text-sm md:text-base text-[#1D201D]/80 leading-relaxed">
                {dining.mealInformation}
              </p>
            </FloatingReveal>

            <FloatingReveal delay={0.16} className="border-t border-[#1D201D]/15 pt-6">
              <p className="text-xs tracking-[0.18em] uppercase text-[#6C523B] mb-2">
                {dining.arrangementsLabel || '03 · Private Tables'}
              </p>
              <FloatingWords
                as="h2"
                delay={0.2}
                text={dining.arrangementsTitle}
                className="font-serif text-2xl md:text-3xl text-[#1B3328] mb-3"
              />
              <p className="text-sm md:text-base text-[#1D201D]/80 leading-relaxed">
                {dining.arrangementsNote}
              </p>
            </FloatingReveal>
          </div>
        </div>
      </section>

      <PhotoDetailModal item={activeDetail} onClose={() => setActiveDetail(null)} />
    </div>
  );
};
