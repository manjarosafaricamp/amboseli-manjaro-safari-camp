import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Compass, MapPin, Navigation, Plane } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { mergeUniquePhotoUrls } from '../lib/imageUpload';
import { AmboseliMap } from '../components/AmboseliMap';
import { PremiumPhotoGallery } from '../components/PremiumPhotoGallery';

export const LocationPage: React.FC = () => {
  const { location } = useCampData();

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
    <div className="pt-20 bg-[#F6F3EC] text-[#1D201D]">
      <section className="py-16 md:py-24 border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-4">
            {location.eyebrowLabel || 'OUR LOCATION · AMBOSELI MANJARO'}
          </p>
          <h1 className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] max-w-3xl leading-[1.06] tracking-[0.02em] text-balance mb-5">
            {location.regionName}
          </h1>
          <p className="text-base md:text-lg text-[#1D201D]/80 max-w-2xl leading-[1.7]">
            {location.regionDescription}
          </p>
        </div>
      </section>

      <section className="py-16 md:py-24">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-7">
            <AmboseliMap location={location} heightClass="h-[460px] md:h-[540px]" />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 text-xs text-[#6C523B]">
              <span>
                {location.coordinatesVerified &&
                location.latitude !== null &&
                location.longitude !== null
                  ? `Verified Coordinates: ${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`
                  : 'Amboseli National Park · Exact camp coordinates shared upon enquiry'}
              </span>
              {location.coordinatesVerified &&
                location.latitude !== null &&
                location.longitude !== null && (
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${location.latitude},${location.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[#1B3328] font-medium underline underline-offset-4"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Open in Google Maps</span>
                  </a>
                )}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-10">
            <div className="border-t border-[#1D201D]/15 pt-6">
              <div className="flex items-center gap-2 text-xs tracking-[0.18em] uppercase text-[#6C523B] mb-3">
                <MapPin className="w-3.5 h-3.5" />
                <span>OUR LOCATION</span>
              </div>
              {location.coordinatesVerified ? (
                <div className="space-y-2 text-sm md:text-base text-[#1D201D]/80">
                  {location.verifiedAddress && <p>{location.verifiedAddress}</p>}
                  {location.latitude !== null && location.longitude !== null && (
                    <p className="font-mono text-xs text-[#6C523B] tabular-nums">
                      {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-[#1D201D]/80 leading-[1.7]">
                  Inside Amboseli National Park, 3 km from the park main gate. Exact camp pin and
                  gate directions are shared directly when you enquire.
                </p>
              )}
            </div>

            <div className="border-t border-[#1D201D]/15 pt-6">
              <div className="flex items-center gap-2 text-xs tracking-[0.18em] uppercase text-[#6C523B] mb-3">
                <Compass className="w-3.5 h-3.5" />
                <span>Directions</span>
              </div>
              <p className="text-sm md:text-base text-[#1D201D]/80 leading-relaxed">
                {location.directionsText}
              </p>
            </div>

            <div className="border-t border-[#1D201D]/15 pt-6">
              <div className="flex items-center gap-2 text-xs tracking-[0.18em] uppercase text-[#6C523B] mb-3">
                <Plane className="w-3.5 h-3.5" />
                <span>Travel &amp; Access</span>
              </div>
              <p className="text-sm md:text-base text-[#1D201D]/80 leading-relaxed">
                {location.travelInfo}
              </p>
            </div>

            {location.nearbyAttractions.length > 0 && (
              <div className="border-t border-[#1D201D]/15 pt-6">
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
              </div>
            )}

            <div className="pt-2">
              <Link
                to="/contact"
                className="inline-flex items-center gap-3 px-7 py-3.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.18em] uppercase hover:bg-[#11211A] transition-colors"
              >
                <span>Request Transfer &amp; Stay Briefing</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {hasLocationGalleries && (
        <section className="py-16 md:py-24 bg-[#EFEAE0] border-t border-[#1D201D]/10">
          <div className="max-w-[1440px] mx-auto px-6 md:px-12 space-y-16">
            <div>
              <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B] mb-3">
                Vistas &amp; Camp Grounds
              </p>
              <h2 className="font-serif text-3xl md:text-4xl text-[#1B3328]">
                Views Around Amboseli Manjaro
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
              {viewpointsImages.length > 0 && (
                <div>
                  <h3 className="font-serif text-2xl text-[#1B3328] mb-4">
                    Viewing Tower &amp; Viewpoints
                  </h3>
                  <PremiumPhotoGallery
                    images={viewpointsImages}
                    title="Viewing Tower & Viewpoints"
                    categoryLabel="Viewpoints"
                    aspectClass="aspect-[4/3]"
                    showThumbnails={viewpointsImages.length > 1}
                  />
                </div>
              )}

              {conservancyImages.length > 0 && (
                <div>
                  <h3 className="font-serif text-2xl text-[#1B3328] mb-4">
                    Amboseli Conservancy
                  </h3>
                  <PremiumPhotoGallery
                    images={conservancyImages}
                    title="Amboseli Conservancy"
                    categoryLabel="Conservancy"
                    aspectClass="aspect-[4/3]"
                    showThumbnails={conservancyImages.length > 1}
                  />
                </div>
              )}

              {facilitiesImages.length > 0 && (
                <div>
                  <h3 className="font-serif text-2xl text-[#1B3328] mb-4">
                    Camp Facilities &amp; Lounges
                  </h3>
                  <PremiumPhotoGallery
                    images={facilitiesImages}
                    title="Camp Facilities"
                    categoryLabel="Camp Facilities"
                    aspectClass="aspect-[4/3]"
                    showThumbnails={facilitiesImages.length > 1}
                  />
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
