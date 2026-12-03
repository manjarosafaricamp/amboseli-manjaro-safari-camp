import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  BedDouble,
  ChevronLeft,
  ChevronRight,
  Compass,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Mountain,
  Phone,
  Tent,
  Utensils,
} from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import {
  CAMP_ASSETS,
  VIEWING_DECK_KILIMANJARO_URL,
  isIllustrativeWildlifeAssetUrl,
} from '../lib/defaults';
import { sanitizeMediaUrl } from '../lib/firebase';
import { mergeUniquePhotoUrls } from '../lib/imageUpload';
import { parseVideoSource } from '../lib/mediaUrls';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import { resolveCampMapsHref } from '../components/AmboseliMap';
import { SafeImage } from '../components/SafeImage';
import { TravelPartnersSection } from '../components/TravelPartnersSection';
import { GuestReviewsSection } from '../components/GuestReviewsSection';

export const HomePage: React.FC = () => {
  const {
    hero,
    whoWeAre,
    whyStay,
    wildlife,
    dining,
    location,
    contact,
    pageCopy,
    accommodations,
    campingRates,
    safariPackages,
    experiences,
    gallery,
  } = useCampData();

  const whatsappHref = buildWhatsAppUrl(contact.whatsappNumber);
  const campMapsHref = resolveCampMapsHref(location);
  const prefersReducedMotion = useReducedMotion();
  const [videoFailed, setVideoFailed] = useState(false);
  const heroVideoRef = useRef<HTMLVideoElement>(null);

  const safeVideoUrl = sanitizeMediaUrl(hero.videoUrl);
  const parsedHeroVideo = parseVideoSource(safeVideoUrl);
  const showVideo =
    parsedHeroVideo.kind !== 'invalid' && !videoFailed && !prefersReducedMotion;

  useEffect(() => {
    setVideoFailed(false);
  }, [safeVideoUrl]);

  useEffect(() => {
    if (!showVideo || parsedHeroVideo.kind !== 'direct') return;
    const videoEl = heroVideoRef.current;
    if (!videoEl) return;

    videoEl.muted = true;
    videoEl.defaultMuted = true;
    videoEl.playsInline = true;

    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          setVideoFailed(true);
        }
      });
    }
  }, [showVideo, parsedHeroVideo]);

  const ownerUploadedCampPhoto = useMemo(() => {
    return (
      gallery.find(
        (item) =>
          !item.id.startsWith('default-') &&
          item.published &&
          item.mediaType === 'image' &&
          (item.category === 'Accommodation' ||
            item.category === 'Camp Environment' ||
            item.category === 'Dining')
      )?.url || ''
    );
  }, [gallery]);

  const selectedHeroPhotoUrl =
    sanitizeMediaUrl(hero.fallbackImageUrl) || ownerUploadedCampPhoto || CAMP_ASSETS.luxuryTent;

  const heroSlideUrls = useMemo(
    () =>
      mergeUniquePhotoUrls(
        selectedHeroPhotoUrl ? [selectedHeroPhotoUrl] : [],
        hero.imageUrls || []
      ),
    [selectedHeroPhotoUrl, hero.imageUrls]
  );

  const [activeHeroSlide, setActiveHeroSlide] = useState(0);
  const [heroHovered, setHeroHovered] = useState(false);

  useEffect(() => {
    setActiveHeroSlide((prev) =>
      heroSlideUrls.length === 0 ? 0 : prev >= heroSlideUrls.length ? 0 : prev
    );
  }, [heroSlideUrls.length]);

  useEffect(() => {
    if (showVideo || prefersReducedMotion || heroHovered || heroSlideUrls.length <= 1) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveHeroSlide((prev) => (prev + 1) % heroSlideUrls.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [showVideo, prefersReducedMotion, heroHovered, heroSlideUrls.length]);

  const activeHeroPhotoUrl = heroSlideUrls[activeHeroSlide] || selectedHeroPhotoUrl;

  const desktopFocalX = hero.desktopFocalX ?? 50;
  const desktopFocalY = hero.desktopFocalY ?? 50;
  const mobileFocalX = hero.mobileFocalX ?? 50;
  const mobileFocalY = hero.mobileFocalY ?? 50;

  const heroFocalStyle = {
    '--hero-focal-desktop': `${desktopFocalX}% ${desktopFocalY}%`,
    '--hero-focal-mobile': `${mobileFocalX}% ${mobileFocalY}%`,
  } as React.CSSProperties;

  const viewingDeckPhotoUrl = useMemo(() => {
    const viewpointMatch = (location.viewpointsImageUrls || []).find((url) =>
      url.includes('t6lpvc1vrscxippxxdiz') || url.includes('c5tjqmnogz10gjc3qj9o')
    );
    if (viewpointMatch) return sanitizeMediaUrl(viewpointMatch);

    const galleryMatch = gallery.find(
      (item) =>
        item.url.includes('t6lpvc1vrscxippxxdiz') ||
        item.url.includes('c5tjqmnogz10gjc3qj9o') ||
        item.title.toLowerCase().includes('viewing tower')
    );
    if (galleryMatch) return sanitizeMediaUrl(galleryMatch.url);

    const diningUrl = sanitizeMediaUrl(dining.heroImageUrl);
    if (diningUrl && diningUrl !== CAMP_ASSETS.bushDining) {
      return diningUrl;
    }

    return VIEWING_DECK_KILIMANJARO_URL;
  }, [location.viewpointsImageUrls, gallery, dining.heroImageUrl]);

  const whoWeArePhoto = sanitizeMediaUrl(whoWeAre.imageUrl);
  const locationHomePhoto =
    sanitizeMediaUrl(location.homeImageUrl) || CAMP_ASSETS.acaciaKilimanjaro;

  const publishedWildlife = useMemo(
    () => wildlife.filter((item) => item.published),
    [wildlife]
  );

  const publishedAccommodations = useMemo(
    () => accommodations.filter((a) => a.published),
    [accommodations]
  );

  const featuredAccommodations = useMemo(() => {
    const base = publishedAccommodations.some((a) => a.featured)
      ? publishedAccommodations.filter((a) => a.featured)
      : publishedAccommodations;
    return base.slice(0, 3);
  }, [publishedAccommodations]);

  const publishedCampingRates = useMemo(
    () => campingRates.filter((c) => c.published),
    [campingRates]
  );

  const publishedSafariPackages = useMemo(
    () => safariPackages.filter((s) => s.published),
    [safariPackages]
  );

  const verifiedExperiences = useMemo(
    () => experiences.filter((e) => e.published && e.verifiedByManagement).slice(0, 3),
    [experiences]
  );

  const previewGalleryPhotos = useMemo(
    () =>
      gallery
        .filter((item) => item.published && item.mediaType === 'image')
        .slice(0, 4),
    [gallery]
  );

  // Derive strictly from CMS data (never invent unapproved prices)
  const accommodationPreviewRate = useMemo(() => {
    const priced = publishedAccommodations.filter(
      (a) => typeof a.nightlyRate === 'number' && a.nightlyRate > 0
    );
    if (priced.length > 0) {
      const lowest = priced.reduce((min, cur) =>
        (cur.nightlyRate ?? Infinity) < (min.nightlyRate ?? Infinity) ? cur : min
      );
      return `From ${lowest.currency || 'USD'} ${lowest.nightlyRate!.toLocaleString()} / night`;
    }
    const textDisplay = publishedAccommodations.find((a) => a.priceDisplay?.trim());
    return textDisplay?.priceDisplay?.trim() || 'Rates on request';
  }, [publishedAccommodations]);

  const campingPreviewRate = useMemo(() => {
    const priced = publishedCampingRates.filter(
      (c) => typeof c.nightlyRate === 'number' && c.nightlyRate > 0
    );
    if (priced.length > 0) {
      const lowest = priced.reduce((min, cur) =>
        (cur.nightlyRate ?? Infinity) < (min.nightlyRate ?? Infinity) ? cur : min
      );
      return `From ${lowest.currency || 'USD'} ${lowest.nightlyRate!.toLocaleString()} / night`;
    }
    const textDisplay = publishedCampingRates.find((c) => c.rateDisplay?.trim());
    return textDisplay?.rateDisplay?.trim() || 'Rates on request';
  }, [publishedCampingRates]);

  const packagePreviewRate = useMemo(() => {
    const priced = publishedSafariPackages.filter(
      (s) => typeof s.packageRate === 'number' && s.packageRate > 0
    );
    if (priced.length > 0) {
      const lowest = priced.reduce((min, cur) =>
        (cur.packageRate ?? Infinity) < (min.packageRate ?? Infinity) ? cur : min
      );
      return `From ${lowest.currency || 'USD'} ${lowest.packageRate!.toLocaleString()}`;
    }
    const textDisplay = publishedSafariPackages.find((s) => s.rateDisplay?.trim());
    return textDisplay?.rateDisplay?.trim() || 'Rates on request';
  }, [publishedSafariPackages]);

  const isUploadedHeroPhoto =
    !showVideo &&
    Boolean(activeHeroPhotoUrl) &&
    !activeHeroPhotoUrl.startsWith('/src/assets/');

  const heroAlt =
    hero.heroPhotoAltText ||
    'AMBOSELI MANJARO – Game Lodge & Camping Site inside Amboseli National Park';

  const heroIsIllustrative = isIllustrativeWildlifeAssetUrl(activeHeroPhotoUrl);

  return (
    <div className="bg-[#F6F3EC] text-[#1D201D]">
      {/* 1. Atmospheric Hero */}
      <section
        onMouseEnter={() => setHeroHovered(true)}
        onMouseLeave={() => setHeroHovered(false)}
        className={`relative z-10 min-h-[82vh] md:min-h-[88vh] flex items-end overflow-hidden bg-[#11211A] ${
          isUploadedHeroPhoto ? 'hero-section-floating' : ''
        }`}
      >
        <div className="absolute inset-0">
          {showVideo ? (
            parsedHeroVideo.kind === 'embed' ? (
              <iframe
                key={parsedHeroVideo.backgroundSrc}
                src={parsedHeroVideo.backgroundSrc}
                title={hero.headline || 'AMBOSELI MANJARO'}
                allow="autoplay; fullscreen; picture-in-picture"
                onError={() => setVideoFailed(true)}
                className="w-full h-full border-0 pointer-events-none scale-105"
              />
            ) : (
              <>
                <SafeImage
                  src={selectedHeroPhotoUrl}
                  alt={heroAlt}
                  loading="eager"
                  fetchPriority="high"
                  style={heroFocalStyle}
                  className="hero-focal-image absolute inset-0 w-full h-full object-cover"
                />
                <video
                  ref={heroVideoRef}
                  key={parsedHeroVideo.src}
                  src={parsedHeroVideo.src}
                  poster={selectedHeroPhotoUrl}
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  style={heroFocalStyle}
                  onError={() => setVideoFailed(true)}
                  className="hero-focal-image absolute inset-0 w-full h-full object-cover"
                />
              </>
            )
          ) : heroSlideUrls.length > 1 && !prefersReducedMotion ? (
            <AnimatePresence initial={false} mode="sync">
              <motion.div
                key={activeHeroPhotoUrl}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-0"
              >
                <SafeImage
                  src={activeHeroPhotoUrl}
                  alt={heroAlt}
                  loading="eager"
                  fetchPriority="high"
                  style={heroFocalStyle}
                  className={`hero-focal-image w-full h-full object-cover ${
                    isUploadedHeroPhoto ? 'hero-uploaded-photo' : ''
                  }`}
                />
              </motion.div>
            </AnimatePresence>
          ) : (
            <SafeImage
              src={activeHeroPhotoUrl}
              alt={heroAlt}
              loading="eager"
              fetchPriority="high"
              style={heroFocalStyle}
              className={`hero-focal-image w-full h-full object-cover ${
                isUploadedHeroPhoto ? 'hero-uploaded-photo' : ''
              }`}
            />
          )}

          <div
            className={`absolute inset-0 pointer-events-none ${
              showVideo
                ? 'bg-gradient-to-t from-[#11211A]/92 via-[#11211A]/48 to-[#11211A]/58'
                : 'bg-gradient-to-t from-[#11211A]/88 via-[#11211A]/38 to-[#11211A]/48'
            }`}
          />
          <div
            className="absolute inset-0 pointer-events-none shadow-[inset_0_0_80px_rgba(17,33,26,0.28)]"
            aria-hidden="true"
          />
        </div>

        {!showVideo && heroSlideUrls.length > 1 && (
          <div className="absolute right-6 md:right-12 bottom-6 md:bottom-8 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setActiveHeroSlide(
                  (prev) => (prev - 1 + heroSlideUrls.length) % heroSlideUrls.length
                )
              }
              aria-label="Previous hero photograph"
              className="w-9 h-9 border border-[#F6F3EC]/35 bg-[#11211A]/70 text-[#F6F3EC] flex items-center justify-center hover:border-[#C5A267] hover:text-[#C5A267] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono text-[#E8DFCE]/85 px-1.5 tabular-nums">
              {activeHeroSlide + 1} / {heroSlideUrls.length}
            </span>
            <button
              type="button"
              onClick={() =>
                setActiveHeroSlide((prev) => (prev + 1) % heroSlideUrls.length)
              }
              aria-label="Next hero photograph"
              className="w-9 h-9 border border-[#F6F3EC]/35 bg-[#11211A]/70 text-[#F6F3EC] flex items-center justify-center hover:border-[#C5A267] hover:text-[#C5A267] transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="relative z-10 w-full max-w-[1440px] mx-auto px-6 md:px-12 pb-14 md:pb-20 pt-28">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-4xl"
          >
            <p className="text-xs md:text-[13px] font-medium tracking-[0.26em] uppercase text-[#C5A267] mb-3">
              {hero.eyebrowLabel || 'GAME LODGE & CAMPING SITE'}
            </p>
            <h1
              translate="no"
              className="notranslate font-serif font-normal text-[clamp(2.5rem,5.5vw,4.6rem)] leading-[1.03] tracking-[0.04em] uppercase text-[#F6F3EC] text-balance mb-3.5"
            >
              {hero.headline || 'AMBOSELI MANJARO'}
            </h1>
            <p className="font-serif text-xl md:text-[1.75rem] text-[#F6F3EC]/95 leading-[1.35] max-w-2xl mb-2.5">
              {hero.subheadline || 'Inside Amboseli. Kilimanjaro in view.'}
            </p>
            <p className="text-xs md:text-sm tracking-[0.18em] uppercase text-[#C5A267] mb-7">
              {hero.tagline || 'INSIDE AMBOSELI NATIONAL PARK · 3 KM FROM THE PARK MAIN GATE'}
            </p>

            <div className="flex flex-wrap items-center gap-3 md:gap-4">
              <Link
                to="/contact"
                className="px-6 py-3.5 bg-[#C5A267] text-[#11211A] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#D6B780] transition-colors whitespace-nowrap shrink-0"
              >
                {hero.primaryCtaLabel || 'Book Your Stay'}
              </Link>
              <Link
                to="/rates"
                className="px-6 py-3.5 border border-[#F6F3EC]/55 text-[#F6F3EC] text-xs font-medium tracking-[0.18em] uppercase hover:border-[#C5A267] hover:text-[#C5A267] transition-colors whitespace-nowrap shrink-0"
              >
                Rates &amp; Packages
              </Link>
              <Link
                to="/our-camp"
                className="inline-flex items-center gap-2 px-5 py-3.5 border border-[#C5A267]/45 text-[#E8DFCE] text-xs tracking-[0.16em] uppercase hover:border-[#C5A267] hover:text-[#F6F3EC] transition-colors whitespace-nowrap shrink-0"
              >
                <span>{hero.secondaryCtaLabel || 'Explore Our Camp'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3.5 bg-[#1B3328]/85 border border-[#C5A267]/45 text-[#F6F3EC] text-xs font-medium tracking-[0.16em] uppercase hover:bg-[#1B3328] hover:border-[#C5A267] transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="w-4 h-4 text-[#C5A267]" aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
              )}
            </div>

            {hero.heroPhotoCaption && (
              <p className="mt-4 text-xs text-[#E8DFCE]/80">{hero.heroPhotoCaption}</p>
            )}
            {heroIsIllustrative && !showVideo && (
              <p className="mt-3 text-[11px] tracking-wide text-[#E8DFCE]/65">
                Illustrative Amboseli landscape imagery · Replace anytime with your camp photo in
                Management Portal.
              </p>
            )}
          </motion.div>
        </div>
      </section>

      {/* 1b. Concise Camp Highlights Strip */}
      <section
        aria-label="Camp highlights"
        className="bg-[#1B3328] text-[#F6F3EC] border-b border-[#C5A267]/25"
      >
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 py-6 md:py-7">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <a
              href={campMapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="group p-3.5 bg-[#11211A]/55 border border-[#C5A267]/25 hover:border-[#C5A267] transition-colors flex items-start gap-3"
            >
              <MapPin className="w-4 h-4 text-[#C5A267] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C5A267]">
                  Inside Amboseli
                </p>
                <p className="text-xs text-[#E8DFCE]/85 mt-0.5 leading-snug">
                  3 km from main gate · Open Google Maps
                </p>
              </div>
            </a>

            <Link
              to="/accommodation"
              className="group p-3.5 bg-[#11211A]/40 border border-[#F6F3EC]/12 hover:border-[#C5A267]/70 transition-colors flex items-start gap-3"
            >
              <BedDouble className="w-4 h-4 text-[#C5A267] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F6F3EC]">
                  Game Lodge
                </p>
                <p className="text-xs text-[#E8DFCE]/80 mt-0.5 leading-snug">
                  En-suite rooms &amp; tented suites
                </p>
              </div>
            </Link>

            <Link
              to="/camping"
              className="group p-3.5 bg-[#11211A]/40 border border-[#F6F3EC]/12 hover:border-[#C5A267]/70 transition-colors flex items-start gap-3"
            >
              <Tent className="w-4 h-4 text-[#C5A267] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F6F3EC]">
                  Camping Site
                </p>
                <p className="text-xs text-[#E8DFCE]/80 mt-0.5 leading-snug">
                  Designated pitches &amp; overland grounds
                </p>
              </div>
            </Link>

            <Link
              to="/dining"
              className="group p-3.5 bg-[#11211A]/40 border border-[#F6F3EC]/12 hover:border-[#C5A267]/70 transition-colors flex items-start gap-3"
            >
              <Utensils className="w-4 h-4 text-[#C5A267] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F6F3EC]">
                  Viewing Deck
                </p>
                <p className="text-xs text-[#E8DFCE]/80 mt-0.5 leading-snug">
                  Camp dining &amp; sunset deck evenings
                </p>
              </div>
            </Link>

            <Link
              to="/location"
              className="group p-3.5 bg-[#11211A]/40 border border-[#F6F3EC]/12 hover:border-[#C5A267]/70 transition-colors flex items-start gap-3"
            >
              <Mountain className="w-4 h-4 text-[#C5A267] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F6F3EC]">
                  Kilimanjaro Views
                </p>
                <p className="text-xs text-[#E8DFCE]/80 mt-0.5 leading-snug">
                  Mountain backdrop from within camp
                </p>
              </div>
            </Link>

            <Link
              to="/experiences"
              className="group p-3.5 bg-[#11211A]/40 border border-[#F6F3EC]/12 hover:border-[#C5A267]/70 transition-colors flex items-start gap-3"
            >
              <Compass className="w-4 h-4 text-[#C5A267] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F6F3EC]">
                  Wildlife &amp; Safaris
                </p>
                <p className="text-xs text-[#E8DFCE]/80 mt-0.5 leading-snug">
                  Guided drives &amp; sightings near camp
                </p>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* 2. Short Intro — Who We Are */}
      <section
        id="who-we-are"
        className="py-14 md:py-20 bg-[#FAF8F3] border-b border-[#1D201D]/10"
      >
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className={whoWeArePhoto ? 'lg:col-span-6 space-y-4' : 'lg:col-span-7 space-y-4'}>
              <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B]">
                {whoWeAre.kicker || 'AMBOSELI MANJARO'}
              </p>
              <h2 className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.02em] text-balance">
                {whoWeAre.heading || 'WHO WE ARE'}
              </h2>
              <p className="text-base md:text-lg text-[#1D201D]/85 leading-[1.68] max-w-2xl">
                {whoWeAre.body ||
                  "Amboseli Manjaro is a game lodge and camping site inside Amboseli National Park, just 3 km from the park's main gate."}
              </p>
              <p className="font-serif italic text-xl text-[#6C523B]">
                {whoWeAre.supportingLine || 'A place within the park, with Kilimanjaro in view.'}
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-6">
                {whoWeAre.ctaLabel && (
                  <Link
                    to={whoWeAre.ctaTo || '/about'}
                    className="inline-flex items-center gap-2.5 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B] transition-colors group"
                  >
                    <span>{whoWeAre.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                  </Link>
                )}
                <Link
                  to="/location"
                  className="inline-flex items-center gap-2 text-xs tracking-[0.16em] uppercase text-[#6C523B] hover:text-[#1B3328]"
                >
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Location &amp; Directions</span>
                </Link>
              </div>
            </div>

            {whoWeArePhoto ? (
              <div className="lg:col-span-6">
                <div className="aspect-[16/10] overflow-hidden bg-[#E8DFCE] shadow-[0_20px_50px_-18px_rgba(17,33,26,0.2)]">
                  <SafeImage
                    src={whoWeArePhoto}
                    alt={whoWeAre.imageAltText || whoWeAre.heading || 'AMBOSELI MANJARO'}
                    fallbackTitle={whoWeAre.heading || 'AMBOSELI MANJARO'}
                    className="w-full h-full object-cover"
                  />
                </div>
                {whoWeAre.imageCaption && (
                  <p className="mt-2.5 text-xs font-serif italic text-[#6C523B] lg:text-right">
                    {whoWeAre.imageCaption}
                  </p>
                )}
              </div>
            ) : (
              <div className="lg:col-span-5 bg-[#EFEAE0] border border-[#1D201D]/10 p-7 md:p-9 space-y-3">
                <div className="w-10 h-px bg-[#C5A267]" aria-hidden="true" />
                <p className="font-serif text-2xl text-[#1B3328] uppercase tracking-[0.04em]">
                  More Amboseli. Greater Value.
                </p>
                <p className="font-serif italic text-lg text-[#6C523B] leading-relaxed">
                  A high-value stay inside Amboseli National Park, thoughtfully structured for lodge
                  guests, campers, and safari groups.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 3. Rates & Packages Preview */}
      <section
        id="rates-preview"
        className="py-14 md:py-20 bg-[#EFEAE0] border-b border-[#1D201D]/10"
      >
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-2.5">
                STAY OPTIONS · AMBOSELI NATIONAL PARK
              </p>
              <h2 className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.02em]">
                Rates &amp; Packages
              </h2>
            </div>
            <Link
              to="/rates"
              className="inline-flex items-center gap-2.5 px-6 py-3 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#11211A] transition-colors whitespace-nowrap shrink-0"
            >
              <span>VIEW ALL RATES</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8">
            {/* A. Accommodation */}
            <article className="bg-[#FAF8F3] border border-[#1D201D]/12 flex flex-col justify-between">
              <div>
                <div className="aspect-[16/10] overflow-hidden bg-[#E8DFCE]">
                  <SafeImage
                    src={
                      featuredAccommodations[0]?.imageUrls?.[0] ||
                      ownerUploadedCampPhoto ||
                      CAMP_ASSETS.luxuryTent
                    }
                    alt="Accommodation suites at AMBOSELI MANJARO"
                    fallbackTitle="Accommodation"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#6C523B]">
                    <span className="inline-flex items-center gap-1.5 uppercase tracking-[0.16em]">
                      <BedDouble className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>01 · Lodge &amp; Suites</span>
                    </span>
                    <span
                      translate="no"
                      className="notranslate font-mono font-semibold text-[#1B3328] tabular-nums"
                    >
                      {accommodationPreviewRate}
                    </span>
                  </div>
                  <h3 className="font-serif text-2xl text-[#1B3328]">Accommodation</h3>
                  <p className="text-sm text-[#1D201D]/75 leading-relaxed">
                    Lodge rooms and tented accommodation inside Amboseli National Park, 3 km from
                    the main gate.
                  </p>
                  {publishedAccommodations.length > 0 && (
                    <ul className="pt-2 border-t border-[#1D201D]/8 space-y-1.5 text-xs">
                      {publishedAccommodations.slice(0, 3).map((suite) => {
                        const label =
                          typeof suite.nightlyRate === 'number' && suite.nightlyRate > 0
                            ? `${suite.currency || 'USD'} ${suite.nightlyRate.toLocaleString()}/night`
                            : suite.priceDisplay?.trim() || 'Rates on request';
                        return (
                          <li
                            key={suite.id}
                            className="flex items-center justify-between gap-2 text-[#1D201D]/80"
                          >
                            <span className="truncate">{suite.name}</span>
                            <span
                              translate="no"
                              className="notranslate font-mono font-semibold text-[#1B3328] shrink-0 tabular-nums"
                            >
                              {label}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
              <div className="px-6 pb-6 pt-2 flex items-center justify-between gap-3 border-t border-[#1D201D]/8 mx-6 px-0 mt-2">
                <Link
                  to="/rates#accommodation-rates"
                  className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] uppercase text-[#1B3328] hover:text-[#6C523B] pt-3"
                >
                  <span>Accommodation Rates</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
                <Link
                  to="/reserve"
                  className="text-[11px] font-medium tracking-[0.14em] uppercase text-[#6C523B] hover:text-[#1B3328] pt-3"
                >
                  Book Now
                </Link>
              </div>
            </article>

            {/* B. Camping */}
            <article className="bg-[#FAF8F3] border border-[#1D201D]/12 flex flex-col justify-between">
              <div>
                <div className="aspect-[16/10] overflow-hidden bg-[#E8DFCE]">
                  <SafeImage
                    src={sanitizeMediaUrl(location.facilitiesImageUrls?.[0]) || viewingDeckPhotoUrl}
                    alt="Camping grounds inside Amboseli National Park at AMBOSELI MANJARO"
                    fallbackTitle="Camping Site"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#6C523B]">
                    <span className="inline-flex items-center gap-1.5 uppercase tracking-[0.16em]">
                      <Tent className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>02 · Camping Site</span>
                    </span>
                    <span
                      translate="no"
                      className="notranslate font-mono font-semibold text-[#1B3328] tabular-nums"
                    >
                      {campingPreviewRate}
                    </span>
                  </div>
                  <h3 className="font-serif text-2xl text-[#1B3328]">Camping</h3>
                  <p className="text-sm text-[#1D201D]/75 leading-relaxed">
                    Designated camp pitches and overland site facilities inside the park with Mount
                    Kilimanjaro views.
                  </p>
                  {publishedCampingRates.length > 0 && (
                    <ul className="pt-2 border-t border-[#1D201D]/8 space-y-1.5 text-xs">
                      {publishedCampingRates.slice(0, 3).map((camp) => {
                        const label =
                          camp.rateDisplay?.trim() ||
                          (typeof camp.nightlyRate === 'number' && camp.nightlyRate > 0
                            ? `${camp.currency || 'USD'} ${camp.nightlyRate.toLocaleString()}/night`
                            : 'Rates on request');
                        return (
                          <li
                            key={camp.id}
                            className="flex items-center justify-between gap-2 text-[#1D201D]/80"
                          >
                            <span className="truncate">{camp.name}</span>
                            <span
                              translate="no"
                              className="notranslate font-mono font-semibold text-[#1B3328] shrink-0 tabular-nums"
                            >
                              {label}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
              <div className="px-6 pb-6 pt-2 flex items-center justify-between gap-3 border-t border-[#1D201D]/8 mx-6 px-0 mt-2">
                <Link
                  to="/rates#camping-rates"
                  className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] uppercase text-[#1B3328] hover:text-[#6C523B] pt-3"
                >
                  <span>Camping Rates</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
                <Link
                  to="/contact?suite=Camping"
                  className="text-[11px] font-medium tracking-[0.14em] uppercase text-[#6C523B] hover:text-[#1B3328] pt-3"
                >
                  Enquire
                </Link>
              </div>
            </article>

            {/* C. Safari Packages */}
            <article className="bg-[#FAF8F3] border border-[#1D201D]/12 flex flex-col justify-between">
              <div>
                <div className="aspect-[16/10] overflow-hidden bg-[#E8DFCE]">
                  <SafeImage
                    src={verifiedExperiences[0]?.imageUrl || locationHomePhoto}
                    alt="Safari packages and wildlife game drives in Amboseli"
                    fallbackTitle="Safari Packages"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#6C523B]">
                    <span className="inline-flex items-center gap-1.5 uppercase tracking-[0.16em]">
                      <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>03 · Game Drives</span>
                    </span>
                    <span
                      translate="no"
                      className="notranslate font-mono font-semibold text-[#1B3328] tabular-nums"
                    >
                      {packagePreviewRate}
                    </span>
                  </div>
                  <h3 className="font-serif text-2xl text-[#1B3328]">Safari Packages</h3>
                  <p className="text-sm text-[#1D201D]/75 leading-relaxed">
                    Multi-day stays, guided Amboseli wildlife drives, and birdwatching excursions
                    arranged from camp.
                  </p>
                  {publishedSafariPackages.length > 0 && (
                    <ul className="pt-2 border-t border-[#1D201D]/8 space-y-1.5 text-xs">
                      {publishedSafariPackages.slice(0, 3).map((pkg) => {
                        const label =
                          pkg.rateDisplay?.trim() ||
                          (typeof pkg.packageRate === 'number' && pkg.packageRate > 0
                            ? `${pkg.currency || 'USD'} ${pkg.packageRate.toLocaleString()}`
                            : 'Rates on request');
                        return (
                          <li
                            key={pkg.id}
                            className="flex items-center justify-between gap-2 text-[#1D201D]/80"
                          >
                            <span className="truncate">{pkg.name}</span>
                            <span
                              translate="no"
                              className="notranslate font-mono font-semibold text-[#1B3328] shrink-0 tabular-nums"
                            >
                              {label}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
              <div className="px-6 pb-6 pt-2 flex items-center justify-between gap-3 border-t border-[#1D201D]/8 mx-6 px-0 mt-2">
                <Link
                  to="/rates#safari-packages"
                  className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] uppercase text-[#1B3328] hover:text-[#6C523B] pt-3"
                >
                  <span>Safari Packages</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
                <Link
                  to="/contact?suite=Safari+Package"
                  className="text-[11px] font-medium tracking-[0.14em] uppercase text-[#6C523B] hover:text-[#1B3328] pt-3"
                >
                  Request Quote
                </Link>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* 4. Compact Accommodation Highlights */}
      <section className="py-14 md:py-20 bg-[#F6F3EC] border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-2.5">
                {pageCopy.homeAccommodationEyebrow || 'Accommodation'}
              </p>
              <h2 className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.015em] text-balance">
                {pageCopy.homeAccommodationHeading || 'Game Lodge & Camping Site'}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <Link
                to="/reserve"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A]"
              >
                <span>Reserve Online</span>
              </Link>
              <Link
                to="/accommodation"
                className="inline-flex items-center gap-2 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-medium hover:text-[#6C523B] whitespace-nowrap shrink-0 group"
              >
                <span>View All Suites</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </Link>
            </div>
          </div>

          {featuredAccommodations.length > 0 ? (
            <div
              className={`grid grid-cols-1 ${
                featuredAccommodations.length === 1
                  ? 'lg:grid-cols-12 gap-8 items-center'
                  : featuredAccommodations.length === 2
                  ? 'md:grid-cols-2 gap-8'
                  : 'md:grid-cols-3 gap-8'
              }`}
            >
              {featuredAccommodations.length === 1 ? (
                <>
                  <div className="lg:col-span-7 overflow-hidden bg-[#E8E1D3] aspect-[16/10] shadow-[0_20px_50px_-18px_rgba(17,33,26,0.2)]">
                    <SafeImage
                      src={
                        featuredAccommodations[0].imageUrls?.[0] ||
                        ownerUploadedCampPhoto ||
                        CAMP_ASSETS.luxuryTent
                      }
                      alt={featuredAccommodations[0].name}
                      fallbackTitle={featuredAccommodations[0].name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="lg:col-span-5 bg-[#FAF8F3] border border-[#1D201D]/12 p-7 md:p-9 space-y-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6C523B] tabular-nums">
                      <span>Up to {featuredAccommodations[0].capacityAdults} Adults</span>
                      {featuredAccommodations[0].capacityChildren > 0 && (
                        <span>· {featuredAccommodations[0].capacityChildren} Children</span>
                      )}
                      {featuredAccommodations[0].priceDisplay && (
                        <span
                          translate="no"
                          className="notranslate font-mono font-semibold text-[#1B3328]"
                        >
                          · {featuredAccommodations[0].priceDisplay}
                        </span>
                      )}
                    </div>
                    <h3 className="font-serif text-2xl md:text-3xl text-[#1B3328]">
                      {featuredAccommodations[0].name}
                    </h3>
                    <p className="text-sm text-[#1D201D]/80 leading-relaxed line-clamp-3">
                      {featuredAccommodations[0].description}
                    </p>
                    <div className="pt-2 flex flex-wrap gap-3">
                      <Link
                        to={`/contact?suite=${encodeURIComponent(featuredAccommodations[0].name)}`}
                        className="inline-flex items-center gap-2 text-xs tracking-[0.16em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B]"
                      >
                        <span>Check Availability</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </>
              ) : (
                featuredAccommodations.map((suite) => (
                  <article
                    key={suite.id}
                    className="group bg-[#FAF8F3] border border-[#1D201D]/12 flex flex-col"
                  >
                    <div className="aspect-[16/10] overflow-hidden bg-[#E8E1D3]">
                      <SafeImage
                        src={
                          suite.imageUrls?.[0] ||
                          ownerUploadedCampPhoto ||
                          CAMP_ASSETS.luxuryTent
                        }
                        alt={suite.name}
                        fallbackTitle={suite.name}
                        className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                      />
                    </div>
                    <div className="p-6 flex flex-col flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6C523B] mb-2 tabular-nums">
                        <span>Up to {suite.capacityAdults} Adults</span>
                        {suite.capacityChildren > 0 && (
                          <span>· {suite.capacityChildren} Children</span>
                        )}
                        {suite.priceDisplay && (
                          <span
                            translate="no"
                            className="notranslate font-mono font-semibold text-[#1B3328]"
                          >
                            · {suite.priceDisplay}
                          </span>
                        )}
                      </div>
                      <h3 className="font-serif text-2xl text-[#1B3328] mb-2">{suite.name}</h3>
                      <p className="text-sm text-[#1D201D]/75 leading-relaxed line-clamp-2 mb-5">
                        {suite.description}
                      </p>
                      <Link
                        to={
                          typeof suite.nightlyRate === 'number' && suite.nightlyRate > 0
                            ? `/reserve?suite=${encodeURIComponent(suite.id)}`
                            : `/contact?suite=${encodeURIComponent(suite.name)}`
                        }
                        className="mt-auto inline-flex items-center gap-2 text-xs tracking-[0.16em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B]"
                      >
                        <span>
                          {typeof suite.nightlyRate === 'number' && suite.nightlyRate > 0
                            ? 'Reserve Suite'
                            : 'Check Availability'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </article>
                ))
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center bg-[#FAF8F3] border border-[#1D201D]/12">
              <div className="lg:col-span-6 aspect-[16/10] overflow-hidden bg-[#E8E1D3]">
                <SafeImage
                  src={ownerUploadedCampPhoto || CAMP_ASSETS.luxuryTent}
                  alt="AMBOSELI MANJARO accommodation inside Amboseli National Park"
                  fallbackTitle="AMBOSELI MANJARO Accommodation"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="lg:col-span-6 p-7 md:p-10 space-y-4">
                <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B]">
                  AMBOSELI MANJARO
                </p>
                <h3 className="font-serif font-normal text-2xl md:text-3xl text-[#1B3328] leading-[1.15]">
                  {pageCopy.homeAccommodationEmptyTitle || 'Stay Inside Amboseli National Park'}
                </h3>
                <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.7]">
                  {pageCopy.homeAccommodationEmptyBody ||
                    'Lodge rooms and camping grounds inside Amboseli National Park, just 3 km from the park gate, with direct views of Mount Kilimanjaro from within the camp.'}
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <Link
                    to="/contact"
                    className="px-6 py-3 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase hover:bg-[#11211A]"
                  >
                    Book Your Stay
                  </Link>
                  <Link
                    to="/camping"
                    className="px-6 py-3 border border-[#1B3328]/35 text-[#1B3328] text-xs tracking-[0.16em] uppercase hover:border-[#1B3328]"
                  >
                    Explore Camping
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 5. Compact Safari Experience Highlights (Viewing Deck, Kilimanjaro & Rare Wildlife) */}
      <section className="py-14 md:py-20 bg-[#FAF8F3] border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-2.5">
                {whyStay.kicker || 'AMBOSELI MANJARO'} · SAFARI HIGHLIGHTS
              </p>
              <h2 className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.02em] text-balance">
                {whyStay.heading || 'Why Stay at Amboseli Manjaro'}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs tracking-[0.16em] uppercase">
              <Link
                to="/experiences"
                className="inline-flex items-center gap-2 font-semibold text-[#1B3328] hover:text-[#6C523B]"
              >
                <span>Safari Experiences</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
              <Link
                to="/dining"
                className="inline-flex items-center gap-2 text-[#6C523B] hover:text-[#1B3328]"
              >
                <Utensils className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Dining &amp; Deck</span>
              </Link>
            </div>
          </div>

          {/* 3-Card Highlights Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8">
            <article className="bg-[#F6F3EC] border border-[#1D201D]/10 flex flex-col">
              <div className="aspect-[16/10] overflow-hidden bg-[#E8DFCE]">
                <SafeImage
                  src={viewingDeckPhotoUrl}
                  alt={
                    dining.heroImageAltText ||
                    'Evenings at the Viewing Deck overlooking Mount Kilimanjaro'
                  }
                  fallbackTitle="Viewing Deck"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 space-y-2">
                <p className="font-mono text-[11px] text-[#6C523B]">01 · VIEWING DECK &amp; DINING</p>
                <h3 className="font-serif text-2xl text-[#1B3328]">
                  {dining.headline || 'Evenings at the Viewing Deck'}
                </h3>
                <p className="text-sm text-[#1D201D]/75 leading-relaxed">
                  {dining.intro ||
                    'Watch the sun set over Amboseli, with Mount Kilimanjaro in sight and daily camp dining.'}
                </p>
              </div>
            </article>

            <article className="bg-[#F6F3EC] border border-[#1D201D]/10 flex flex-col">
              <div className="aspect-[16/10] overflow-hidden bg-[#E8DFCE]">
                <SafeImage
                  src={locationHomePhoto}
                  alt={location.homeImageAltText || 'Inside Amboseli National Park'}
                  fallbackTitle="Amboseli Park"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 space-y-2">
                <p className="font-mono text-[11px] text-[#6C523B]">02 · INSIDE THE PARK</p>
                <h3 className="font-serif text-2xl text-[#1B3328]">
                  Kilimanjaro From Camp
                </h3>
                <p className="text-sm text-[#1D201D]/75 leading-relaxed">
                  {location.regionDescription ||
                    'Inside Amboseli National Park · 3 km from the park main gate with direct mountain views.'}
                </p>
              </div>
            </article>

            <article className="bg-[#F6F3EC] border border-[#1D201D]/10 flex flex-col">
              <div className="aspect-[16/10] overflow-hidden bg-[#E8DFCE]">
                <SafeImage
                  src={verifiedExperiences[0]?.imageUrl || CAMP_ASSETS.heroElephants}
                  alt="Rare and iconic wildlife sightings around Amboseli Manjaro"
                  fallbackTitle="Wildlife Around Camp"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 space-y-2">
                <p className="font-mono text-[11px] text-[#6C523B]">03 · SPECIAL SIGHTINGS</p>
                <h3 className="font-serif text-2xl text-[#1B3328]">
                  {whyStay.wildlifeHeading || 'Wildlife Around Camp'}
                </h3>
                <p className="text-sm text-[#1D201D]/75 leading-relaxed">
                  {publishedWildlife.length > 0
                    ? `${whyStay.wildlifeIntro} ${publishedWildlife
                        .slice(0, 4)
                        .map((w) => w.name)
                        .join(', ')}.`
                    : whyStay.wildlifeIntro}
                </p>
              </div>
            </article>
          </div>

          {/* Compact Photographic Strip Linking to Gallery, Community & Careers */}
          <div className="pt-4 border-t border-[#1D201D]/10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="grid grid-cols-4 gap-3 max-w-md w-full">
              {previewGalleryPhotos.map((item) => (
                <Link
                  key={item.id}
                  to="/gallery"
                  className="aspect-[4/3] overflow-hidden bg-[#E8DFCE] block group"
                  aria-label={`View ${item.title} in gallery`}
                >
                  <SafeImage
                    src={item.url}
                    alt={item.altText || item.title}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </Link>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs uppercase tracking-[0.16em]">
              <Link
                to="/gallery"
                className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#1B3328]/30 text-[#1B3328] hover:border-[#1B3328]"
              >
                <span>Open Photo Gallery</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
              <Link
                to="/community"
                className="text-[#6C523B] hover:text-[#1B3328] px-2 py-2"
              >
                Our Community
              </Link>
              <Link
                to="/careers"
                className="text-[#6C523B] hover:text-[#1B3328] px-2 py-2"
              >
                Careers
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Travel Partners Preview */}
      <TravelPartnersSection mode="compact" />

      {/* 7. Guest Reviews Preview (with Read More / Read Less) */}
      <GuestReviewsSection mode="compact" />

      {/* 8. Direct Booking, Contact Channels & Directions */}
      <section className="py-16 md:py-22 bg-[#1B3328] text-[#F6F3EC]">
        <div className="max-w-5xl mx-auto px-6 text-center">
          <div className="w-12 h-px bg-[#C5A267]/50 mx-auto mb-6" aria-hidden="true" />
          <p className="text-xs font-medium tracking-[0.26em] uppercase text-[#C5A267] mb-3">
            {pageCopy.homeCtaEyebrow || 'AMBOSELI MANJARO – GAME LODGE & CAMPING SITE'}
          </p>
          <h2 className="font-serif font-normal text-3xl md:text-5xl text-[#F6F3EC] leading-[1.1] tracking-[0.015em] mb-4 text-balance">
            {pageCopy.homeCtaHeading || 'Plan Your Stay at Amboseli Manjaro'}
          </h2>
          <p className="text-sm md:text-base text-[#E8DFCE]/85 leading-[1.7] max-w-2xl mx-auto mb-8">
            {pageCopy.homeCtaBody ||
              'Inside Amboseli National Park, 3 km from the park main gate. Send your preferred travel dates to enquire directly.'}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4 mb-10">
            <Link
              to="/reserve"
              className="inline-flex items-center justify-center px-7 py-3.5 bg-[#C5A267] text-[#11211A] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#D7B882] transition-colors whitespace-nowrap"
            >
              Reserve Accommodation Online
            </Link>
            <Link
              to="/contact"
              className="inline-flex items-center justify-center px-7 py-3.5 border border-[#F6F3EC]/50 text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:border-[#C5A267] hover:text-[#C5A267] transition-colors whitespace-nowrap"
            >
              {pageCopy.homeCtaButtonLabel || 'Send Stay Enquiry'}
            </Link>
            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-7 py-3.5 border border-[#C5A267]/60 text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#C5A267] hover:text-[#11211A] transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
            )}
          </div>

          {/* Direct Channels Bar: Email, Phone, Official Location & Google Maps Directions */}
          <div className="pt-8 border-t border-[#C5A267]/25 grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
            <a
              href={`mailto:${contact.officialEmail}`}
              className="p-4 bg-[#11211A]/60 border border-[#F6F3EC]/12 hover:border-[#C5A267] transition-colors flex items-start gap-3"
            >
              <Mail className="w-4 h-4 text-[#C5A267] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[10px] tracking-[0.18em] uppercase text-[#C5A267] mb-0.5">
                  Official Contact Email
                </p>
                <p
                  translate="no"
                  className="notranslate text-xs sm:text-sm text-[#F6F3EC] font-medium truncate"
                >
                  {contact.officialEmail}
                </p>
              </div>
            </a>

            <div className="p-4 bg-[#11211A]/60 border border-[#F6F3EC]/12 flex items-start gap-3">
              <Phone className="w-4 h-4 text-[#C5A267] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[10px] tracking-[0.18em] uppercase text-[#C5A267] mb-0.5">
                  Camp Desk &amp; Booking Check
                </p>
                {contact.officialPhone ? (
                  <a
                    href={`tel:${contact.officialPhone.replace(/\s+/g, '')}`}
                    translate="no"
                    className="notranslate text-xs sm:text-sm text-[#F6F3EC] font-medium hover:text-[#C5A267]"
                  >
                    {contact.officialPhone}
                  </a>
                ) : (
                  <Link
                    to="/booking/track"
                    className="text-xs sm:text-sm text-[#E8DFCE]/90 hover:text-[#C5A267] underline underline-offset-4"
                  >
                    Check Reservation Status
                  </Link>
                )}
              </div>
            </div>

            <a
              href={campMapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="p-4 bg-[#11211A]/60 border border-[#C5A267]/35 hover:border-[#C5A267] transition-colors flex items-start justify-between gap-3 group"
            >
              <div className="flex items-start gap-3 min-w-0">
                <MapPin className="w-4 h-4 text-[#C5A267] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[10px] tracking-[0.18em] uppercase text-[#C5A267] mb-0.5">
                    Exact Camp Location
                  </p>
                  <p className="text-xs sm:text-sm text-[#F6F3EC] font-medium">
                    Get Directions in Google Maps
                  </p>
                </div>
              </div>
              <ExternalLink
                className="w-4 h-4 text-[#C5A267] shrink-0 mt-0.5 group-hover:translate-x-0.5 transition-transform"
                aria-hidden="true"
              />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
};
