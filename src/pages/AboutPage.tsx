import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { mergeUniquePhotoUrls } from '../lib/imageUpload';
import { EditorialPhotoCard } from '../components/EditorialPhotoCard';
import { PhotoDetailItem, PhotoDetailModal } from '../components/PhotoDetailModal';
import { PremiumPhotoGallery } from '../components/PremiumPhotoGallery';
import { FloatingReveal, FloatingWords } from '../components/FloatingText';

export const AboutPage: React.FC = () => {
  const { about, location } = useCampData();
  const [activeDetail, setActiveDetail] = useState<PhotoDetailItem | null>(null);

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
    <div className="pt-16 md:pt-[72px] bg-[#F6F3EC] text-[#1D201D]">
      {/* Page Hero */}
      <section className="py-16 md:py-24 border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6">
            <FloatingReveal immediate delay={0}>
              <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-4">
                {about.eyebrowLabel || 'AMBOSELI MANJARO – GAME LODGE & CAMPING SITE'}
              </p>
            </FloatingReveal>
            <FloatingWords
              as="h1"
              immediate
              delay={0.07}
              text={about.storyTitle}
              className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] leading-[1.05] tracking-[0.02em] text-balance mb-5"
            />
            <div className="w-12 h-px bg-[#C5A267]/65 mb-5" aria-hidden="true" />
            <FloatingReveal immediate delay={0.18}>
              <p className="text-base md:text-lg text-[#1D201D]/80 leading-[1.7] max-w-xl">
                {about.storyBody}
              </p>
            </FloatingReveal>
          </div>
          <div className="lg:col-span-6">
            <PremiumPhotoGallery
              images={aboutHeroImages}
              title={about.heroImageAltText || about.storyTitle}
              categoryLabel="AMBOSELI MANJARO"
              aspectClass="aspect-[4/3]"
              loading="eager"
              showThumbnails={aboutHeroImages.length > 1}
              overlayKicker="AMBOSELI MANJARO"
              overlayTitle={about.storyTitle}
              overlayDescription={about.storyBody}
              onReadMore={() =>
                setActiveDetail({
                  title: about.storyTitle,
                  category: about.eyebrowLabel || 'AMBOSELI MANJARO',
                  imageUrl: aboutHeroImages[0] || about.heroImageUrl,
                  imageUrls: aboutHeroImages,
                  description: about.storyBody,
                  primaryAction: { label: 'Make an Enquiry', to: '/contact' },
                  secondaryAction: { label: 'Our Location', to: '/location' },
                })
              }
            />
          </div>
        </div>
      </section>

      {/* Kilimanjaro, Viewing Deck & Location Pillars */}
      <section className="py-20 md:py-28">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 md:grid-cols-3 gap-12">
          <FloatingReveal delay={0} className="border-t border-[#1D201D]/15 pt-6">
            <p className="text-xs font-medium tracking-[0.2em] uppercase text-[#6C523B] mb-3">
              {about.pillarOneLabel || '01 · Mount Kilimanjaro'}
            </p>
            <FloatingWords
              as="h2"
              delay={0.06}
              text={about.philosophyTitle}
              className="font-serif font-normal text-2xl md:text-3xl text-[#1B3328] leading-[1.15] mb-4"
            />
            <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.7]">
              {about.philosophyBody}
            </p>
          </FloatingReveal>

          <FloatingReveal delay={0.09} className="border-t border-[#1D201D]/15 pt-6">
            <p className="text-xs font-medium tracking-[0.2em] uppercase text-[#6C523B] mb-3">
              {about.pillarTwoLabel || '02 · Viewing Deck'}
            </p>
            <FloatingWords
              as="h2"
              delay={0.14}
              text={about.wildlifeSectionTitle}
              className="font-serif font-normal text-2xl md:text-3xl text-[#1B3328] leading-[1.15] mb-4"
            />
            <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.7]">
              {about.wildlifeSectionBody}
            </p>
          </FloatingReveal>

          <FloatingReveal delay={0.18} className="border-t border-[#1D201D]/15 pt-6">
            <p className="text-xs font-medium tracking-[0.2em] uppercase text-[#6C523B] mb-3">
              {about.pillarThreeLabel || '03 · Location'}
            </p>
            <FloatingWords
              as="h2"
              delay={0.22}
              text={about.regionTitle}
              className="font-serif font-normal text-2xl md:text-3xl text-[#1B3328] leading-[1.15] mb-4"
            />
            <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.7]">
              {about.regionBody}
            </p>
          </FloatingReveal>
        </div>
      </section>

      {/* Conservancy Multi-Photo Gallery (when uploaded by owner) */}
      {conservancyImages.length > 0 && (
        <section className="py-16 md:py-24 bg-[#FAF8F3] border-t border-[#1D201D]/10">
          <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-5">
              <FloatingReveal delay={0}>
                <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B] mb-3">
                  AMBOSELI NATIONAL PARK
                </p>
              </FloatingReveal>
              <FloatingWords
                as="h2"
                delay={0.07}
                text="Inside Amboseli National Park"
                className="font-serif font-normal text-3xl md:text-4xl text-[#1B3328] leading-[1.1] mb-4"
              />
              <FloatingReveal delay={0.16}>
                <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.7]">
                  Photographs of the landscape and surroundings at Amboseli Manjaro, approximately 7
                  minutes&apos; drive from Amboseli National Park Gate.
                </p>
              </FloatingReveal>
            </div>
            <div className="lg:col-span-7">
              <PremiumPhotoGallery
                images={conservancyImages}
                title="Amboseli National Park"
                categoryLabel="Amboseli"
                aspectClass="aspect-[16/10]"
                showThumbnails={conservancyImages.length > 1}
                overlayKicker="AMBOSELI NATIONAL PARK"
                overlayTitle="Inside Amboseli National Park"
                overlayDescription="Landscapes and surroundings approximately 7 minutes' drive from Amboseli National Park Gate, with Kilimanjaro views."
                onReadMore={() =>
                  setActiveDetail({
                    title: 'Inside Amboseli National Park',
                    category: 'Amboseli Surroundings',
                    imageUrl: conservancyImages[0],
                    imageUrls: conservancyImages,
                    description:
                      "Photographs of the landscape and surroundings at Amboseli Manjaro, positioned inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate.",
                    primaryAction: { label: 'Explore Location', to: '/location' },
                  })
                }
              />
            </div>
          </div>
        </section>
      )}

      {/* Editorial Feature & Stay Highlights */}
      <section className="py-20 md:py-28 bg-[#EFEAE0] border-t border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6">
            <EditorialPhotoCard
              imageUrl={about.editorialImageUrl}
              imageAlt={about.editorialImageAltText || 'AMBOSELI MANJARO camp grounds'}
              kicker={about.whyVisitEyebrow || 'MANJARO WILDLIFE ECO CAMP'}
              title={about.whyVisitTitle}
              description={about.whyVisitPoints.join(' · ')}
              aspectClass="aspect-[4/3] sm:aspect-[16/12]"
              onReadMore={() =>
                setActiveDetail({
                  title: about.whyVisitTitle,
                  category: about.whyVisitEyebrow || 'MANJARO WILDLIFE ECO CAMP',
                  imageUrl: about.editorialImageUrl,
                  imageUrls: aboutHeroImages,
                  description: about.storyBody,
                  highlights: [{ label: 'Camp Highlights', items: about.whyVisitPoints }],
                  primaryAction: { label: 'Make an Enquiry', to: '/contact' },
                  secondaryAction: { label: 'Our Location', to: '/location' },
                })
              }
            />
          </div>
          <div className="lg:col-span-6 flex flex-col justify-center lg:pl-6">
            <FloatingReveal delay={0}>
              <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B] mb-3">
                {about.whyVisitEyebrow || 'MANJARO WILDLIFE ECO CAMP'}
              </p>
            </FloatingReveal>
            <FloatingWords
              as="h2"
              delay={0.07}
              text={about.whyVisitTitle}
              className="font-serif font-normal text-3xl md:text-4xl text-[#1B3328] leading-[1.1] mb-6"
            />
            <ul className="space-y-4 mb-10">
              {about.whyVisitPoints.map((point, index) => (
                <FloatingReveal
                  as="li"
                  key={index}
                  delay={0.1 + index * 0.05}
                  yOffset={14}
                  className="flex items-start gap-4 pb-4 border-b border-[#1D201D]/10 text-sm md:text-base text-[#1D201D]/85 leading-[1.6]"
                >
                  <span className="font-mono text-xs text-[#6C523B] pt-1 tabular-nums">
                    0{index + 1}
                  </span>
                  <span>{point}</span>
                </FloatingReveal>
              ))}
            </ul>
            <FloatingReveal delay={0.22}>
              <div className="flex flex-wrap gap-4">
                <Link
                  to="/contact"
                  className="inline-flex items-center gap-3 px-7 py-3.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.18em] uppercase hover:bg-[#11211A] transition-colors"
                >
                  <span>Make an Enquiry</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/location"
                  className="inline-flex items-center gap-3 px-7 py-3.5 rounded-lg border border-[#1B3328]/30 text-[#1B3328] text-xs tracking-[0.18em] uppercase hover:border-[#1B3328] transition-colors"
                >
                  <span>Our Location</span>
                </Link>
              </div>
            </FloatingReveal>
          </div>
        </div>
      </section>

      <PhotoDetailModal item={activeDetail} onClose={() => setActiveDetail(null)} />
    </div>
  );
};
