import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Compass, MapPin, Navigation, Plane } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { mergeUniquePhotoUrls } from '../lib/imageUpload';
import { AmboseliMap, resolveCampCoordinates, resolveCampMapsHref } from '../components/AmboseliMap';
import { PhotoDetailItem, PhotoDetailModal } from '../components/PhotoDetailModal';
import { PremiumPhotoGallery } from '../components/PremiumPhotoGallery';
import { FloatingReveal, FloatingWords } from '../components/FloatingText';

export const LocationPage: React.FC = () => {
  const { location } = useCampData();
  const [activeDetail, setActiveDetail] = useState<PhotoDetailItem | null>(null);
  const directionsHref = resolveCampMapsHref(location);
  const coords = resolveCampCoordinates(location);

  const viewpointsImages = useMemo(
    () => mergeUniquePhotoUrls(location.viewpointsImageUrls || [], []),
    [location.viewpointsImageUrls]
  );

  const conservancyImages = useMemo(
    () => mergeUniquePhotoUrls(location.conservancyImageUrls || [], []),
    [location.conservancyImageUrls]
  );

  const facilitiesImages = useMemo(
    () => mergeUniquePhotoUrls(location.facilitiesImageUrls || [], []),
    [location.facilitiesImageUrls]
  );

  const hasLocationGalleries =
    viewpointsImages.length > 0 || conservancyImages.length > 0 || facilitiesImages.length > 0;

  return (
    <div className="pt-16 md:pt-[72px] bg-[#F6F3EC] text-[#1D201D]">
      <section className="py-16 md:py-24 border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <FloatingReveal immediate delay={0}>
            <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-4">
              {location.eyebrowLabel || 'OUR LOCATION · AMBOSELI MANJARO'}
            </p>
          </FloatingReveal>
          <FloatingWords
            as="h1"
            immediate
            delay={0.07}
            text={location.regionName}
            className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] max-w-3xl leading-[1.06] tracking-[0.02em] text-balance mb-5"
          />
          <div className="w-12 h-px bg-[#C5A267]/65 mb-5" aria-hidden="true" />
          <FloatingReveal immediate delay={0.16}>
            <p className="text-base md:text-lg text-[#1D201D]/80 max-w-2xl leading-[1.7] mb-7">
              {location.regionDescription}
            </p>
          </FloatingReveal>
          <FloatingReveal immediate delay={0.22}>
            <a
              href={directionsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#11211A] transition-colors"
            >
              <Navigation className="w-4 h-4 text-[#C5A267]" aria-hidden="true" />
              <span>Get Directions in Google Maps</span>
            </a>
          </FloatingReveal>
        </div>
      </section>

      <section className="py-16 md:py-24">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-7">
            <AmboseliMap location={location} heightClass="h-[440px] md:h-[520px]" />
          </div>

          <div className="lg:col-span-5 space-y-10">
            <FloatingReveal delay={0} className="border-t border-[#1D201D]/15 pt-6">
              <div className="flex items-center gap-2 text-xs tracking-[0.18em] uppercase text-[#6C523B] mb-3">
                <MapPin className="w-3.5 h-3.5" />
                <span>OUR LOCATION</span>
              </div>
              <div className="space-y-2 text-sm md:text-base text-[#1D201D]/80">
                {location.verifiedAddress && <p>{location.verifiedAddress}</p>}
                <p className="font-mono text-xs text-[#6C523B] tabular-nums notranslate" translate="no">
                  {coords.lat.toFixed(6)}, {coords.lng.toFixed(6)}
                </p>
                <a
                  href={directionsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.14em] uppercase text-[#1B3328] underline underline-offset-4 hover:text-[#6C523B] pt-1"
                >
                  <Navigation className="w-3.5 h-3.5 text-[#C5A267]" aria-hidden="true" />
                  <span>Open Exact Pin in Google Maps</span>
                </a>
              </div>
            </FloatingReveal>

            <FloatingReveal delay={0.07} className="border-t border-[#1D201D]/15 pt-6">
              <div className="flex items-center gap-2 text-xs tracking-[0.18em] uppercase text-[#6C523B] mb-3">
                <Compass className="w-3.5 h-3.5" />
                <span>Directions</span>
              </div>
              <p className="text-sm md:text-base text-[#1D201D]/80 leading-relaxed">
                {location.directionsText}
              </p>
            </FloatingReveal>

            <FloatingReveal delay={0.14} className="border-t border-[#1D201D]/15 pt-6">
              <div className="flex items-center gap-2 text-xs tracking-[0.18em] uppercase text-[#6C523B] mb-3">
                <Plane className="w-3.5 h-3.5" />
                <span>Travel &amp; Access</span>
              </div>
              <p className="text-sm md:text-base text-[#1D201D]/80 leading-relaxed">
                {location.travelInfo}
              </p>
            </FloatingReveal>

            {location.nearbyAttractions.length > 0 && (
              <FloatingReveal delay={0.2} className="border-t border-[#1D201D]/15 pt-6">
                <h2 className="text-xs tracking-[0.18em] uppercase text-[#6C523B] mb-3">
                  Surrounding Highlights
                </h2>
                <ul className="space-y-2 text-sm text-[#1D201D]/80">
                  {location.nearbyAttractions.map((item, idx) => (
                    <li key={idx} className="pb-2 border-b border-[#1D201D]/8 last:border-b-0">
                      {item}
                    </li>
                  ))}
                </ul>
              </FloatingReveal>
            )}

            <FloatingReveal delay={0.24} className="pt-2">
              <Link
                to="/contact"
                className="inline-flex items-center gap-3 px-7 py-3.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.18em] uppercase hover:bg-[#11211A] transition-colors"
              >
                <span>Request Transfer &amp; Stay Briefing</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </FloatingReveal>
          </div>
        </div>
      </section>

      {hasLocationGalleries && (
        <section className="py-16 md:py-24 bg-[#EFEAE0] border-t border-[#1D201D]/10">
          <div className="max-w-[1440px] mx-auto px-6 md:px-12 space-y-16">
            <div>
              <FloatingReveal delay={0}>
                <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B] mb-3">
                  Vistas &amp; Camp Grounds
                </p>
              </FloatingReveal>
              <FloatingWords
                as="h2"
                delay={0.07}
                text="Views Around Amboseli Manjaro"
                className="font-serif text-3xl md:text-4xl text-[#1B3328]"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
              {viewpointsImages.length > 0 && (
                <div>
                  <PremiumPhotoGallery
                    images={viewpointsImages}
                    title="Viewing Tower & Viewpoints"
                    categoryLabel="Viewpoints"
                    aspectClass="aspect-[4/3]"
                    showThumbnails={viewpointsImages.length > 1}
                    overlayKicker="VISTAS & VIEWPOINTS"
                    overlayTitle="Viewing Tower & Viewpoints"
                    overlayDescription="Open horizon sightlines across Amboseli plains toward Mount Kilimanjaro."
                    onReadMore={() =>
                      setActiveDetail({
                        title: 'Viewing Tower & Viewpoints',
                        category: 'Vistas & Camp Grounds',
                        imageUrl: viewpointsImages[0],
                        imageUrls: viewpointsImages,
                        description:
                          'Elevated viewing tower and scenic camp viewpoints overlooking Amboseli National Park and Mount Kilimanjaro.',
                        primaryAction: { label: 'Open Google Maps', href: directionsHref, external: true },
                      })
                    }
                  />
                </div>
              )}

              {conservancyImages.length > 0 && (
                <div>
                  <PremiumPhotoGallery
                    images={conservancyImages}
                    title="Amboseli Conservancy"
                    categoryLabel="Conservancy"
                    aspectClass="aspect-[4/3]"
                    showThumbnails={conservancyImages.length > 1}
                    overlayKicker="AMBOSELI CONSERVANCY"
                    overlayTitle="Amboseli Conservancy"
                    overlayDescription="Wildlife corridors and open savannah surrounding the camp inside Amboseli National Park."
                    onReadMore={() =>
                      setActiveDetail({
                        title: 'Amboseli Conservancy',
                        category: 'Amboseli National Park',
                        imageUrl: conservancyImages[0],
                        imageUrls: conservancyImages,
                        description: location.regionDescription,
                        primaryAction: { label: 'Explore Wildlife', to: '/experiences' },
                      })
                    }
                  />
                </div>
              )}

              {facilitiesImages.length > 0 && (
                <div>
                  <PremiumPhotoGallery
                    images={facilitiesImages}
                    title="Camp Facilities"
                    categoryLabel="Camp Facilities"
                    aspectClass="aspect-[4/3]"
                    showThumbnails={facilitiesImages.length > 1}
                    overlayKicker="CAMP GROUNDS"
                    overlayTitle="Camp Facilities & Lounges"
                    overlayDescription="Main lounge, camping facilities, and quiet shaded areas approximately 7 minutes' drive from Amboseli National Park Gate."
                    onReadMore={() =>
                      setActiveDetail({
                        title: 'Camp Facilities & Lounges',
                        category: 'Camp Grounds',
                        imageUrl: facilitiesImages[0],
                        imageUrls: facilitiesImages,
                        description:
                          "Shaded camp lounges, dining areas, and camping facilities approximately 7 minutes' drive from Amboseli National Park Gate.",
                        primaryAction: { label: 'Book Your Stay', to: '/contact' },
                      })
                    }
                  />
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      <PhotoDetailModal item={activeDetail} onClose={() => setActiveDetail(null)} />
    </div>
  );
};
