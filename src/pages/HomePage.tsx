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
import { EditorialPhotoCard } from '../components/EditorialPhotoCard';
import { PhotoDetailItem, PhotoDetailModal } from '../components/PhotoDetailModal';
import { FloatingGallerySection } from '../components/FloatingGallerySection';
import { TravelPartnersSection } from '../components/TravelPartnersSection';
import { GuestReviewsSection } from '../components/GuestReviewsSection';
import { FloatingReveal, FloatingWords } from '../components/FloatingText';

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
  const [activeDetail, setActiveDetail] = useState<PhotoDetailItem | null>(null);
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
      {/* 1. Atmospheric Editorial Hero */}
      <section
        onMouseEnter={() => setHeroHovered(true)}
        onMouseLeave={() => setHeroHovered(false)}
        className={`relative z-10 min-h-[84vh] md:min-h-[92vh] flex items-end overflow-hidden bg-[#11211A] ${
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
                initial={{ opacity: 0, scale: 1.028 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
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
                ? 'bg-gradient-to-t from-[#0D1A14]/94 via-[#0D1A14]/45 to-[#0D1A14]/52'
                : 'bg-gradient-to-t from-[#0D1A14]/90 via-[#0D1A14]/35 to-[#0D1A14]/45'
            }`}
          />
          <div
            className="absolute inset-0 pointer-events-none bg-gradient-to-r from-[#0D1A14]/55 via-transparent to-transparent"
            aria-hidden="true"
          />
        </div>

        {!showVideo && heroSlideUrls.length > 1 && (
          <div className="absolute right-6 md:right-12 bottom-6 md:bottom-10 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setActiveHeroSlide(
                  (prev) => (prev - 1 + heroSlideUrls.length) % heroSlideUrls.length
                )
              }
              aria-label="Previous hero photograph"
              className="w-10 h-10 rounded-lg border border-[#F6F3EC]/30 bg-[#11211A]/70 text-[#F6F3EC] flex items-center justify-center hover:border-[#C5A267] hover:text-[#C5A267] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono text-[#E8DFCE]/85 px-2 tabular-nums">
              {activeHeroSlide + 1} / {heroSlideUrls.length}
            </span>
            <button
              type="button"
              onClick={() =>
                setActiveHeroSlide((prev) => (prev + 1) % heroSlideUrls.length)
              }
              aria-label="Next hero photograph"
              className="w-10 h-10 rounded-lg border border-[#F6F3EC]/30 bg-[#11211A]/70 text-[#F6F3EC] flex items-center justify-center hover:border-[#C5A267] hover:text-[#C5A267] transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="relative z-10 w-full max-w-[1440px] mx-auto px-6 md:px-12 pb-14 md:pb-24 pt-32">
          <div className="max-w-3xl">
            <FloatingReveal immediate delay={0.04} yOffset={16}>
              <p className="text-[11px] md:text-xs font-medium tracking-[0.28em] uppercase text-[#C5A267] mb-3.5">
                {hero.eyebrowLabel || 'GAME LODGE & CAMPING SITE'}
              </p>
            </FloatingReveal>
            <FloatingWords
              as="h1"
              immediate
              noTranslate
              delay={0.1}
              stagger={0.055}
              text={hero.headline || 'AMBOSELI MANJARO'}
              className="font-serif font-normal text-[clamp(2.55rem,5.3vw,4.65rem)] leading-[1.03] tracking-[0.04em] uppercase text-[#F6F3EC] text-balance"
            />
            <FloatingReveal immediate delay={0.18} yOffset={14}>
              <div className="w-14 h-px bg-[#C5A267]/80 my-4" aria-hidden="true" />
              <p className="font-serif italic text-xl md:text-[1.75rem] text-[#F6F3EC]/95 leading-[1.35] max-w-2xl mb-2">
                {hero.subheadline || 'Inside Amboseli. Kilimanjaro in view.'}
              </p>
            </FloatingReveal>
            <FloatingReveal immediate delay={0.24} yOffset={14}>
              <p className="text-xs md:text-[13px] tracking-[0.18em] uppercase text-[#E8DFCE]/85 mb-8">
                {hero.tagline || "INSIDE AMBOSELI NATIONAL PARK · APPROXIMATELY 7 MINUTES' DRIVE FROM AMBOSELI NATIONAL PARK GATE"}
              </p>
            </FloatingReveal>

            <FloatingReveal immediate delay={0.3} yOffset={16}>
              <div className="flex flex-wrap items-center gap-3.5">
                <Link
                  to="/contact"
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-[#C5A267] text-[#11211A] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#D6B780] transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{hero.primaryCtaLabel || 'Book Your Stay'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/our-camp"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg border border-[#F6F3EC]/50 text-[#F6F3EC] text-xs font-medium tracking-[0.16em] uppercase hover:border-[#C5A267] hover:text-[#C5A267] transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{hero.secondaryCtaLabel || 'Explore Our Camp'}</span>
                </Link>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] font-medium tracking-[0.16em] uppercase text-[#E8DFCE]/85">
                <Link to="/reserve" className="hover:text-[#C5A267] transition-colors underline underline-offset-4 decoration-[#C5A267]/50">
                  Reserve &amp; Pay Online
                </Link>
                <span aria-hidden="true" className="text-[#C5A267]/50">·</span>
                <Link to="/rates" className="hover:text-[#C5A267] transition-colors">
                  Rates &amp; Packages
                </Link>
                {whatsappHref && (
                  <>
                    <span aria-hidden="true" className="text-[#C5A267]/50">·</span>
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 hover:text-[#C5A267] transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-[#C5A267]" aria-hidden="true" />
                      <span>WhatsApp Desk</span>
                    </a>
                  </>
                )}
              </div>

              {hero.heroPhotoCaption && (
                <p className="mt-4 text-xs text-[#E8DFCE]/75">{hero.heroPhotoCaption}</p>
              )}
              {heroIsIllustrative && !showVideo && (
                <p className="mt-3 text-[11px] tracking-wide text-[#E8DFCE]/60">
                  Illustrative Amboseli landscape imagery · Replace anytime with your camp photo in
                  Management Portal.
                </p>
              )}
            </FloatingReveal>
          </div>
        </div>
      </section>

      {/* 1b. Architectural Destination Highlights Index */}
      <section
        aria-label="Camp highlights"
        className="bg-[#1B3328] text-[#F6F3EC] border-b border-[#C5A267]/20"
      >
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 py-5 md:py-6">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 lg:divide-x divide-[#C5A267]/18">
            <a
              href={campMapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="group py-3 px-2 lg:px-5 lg:first:pl-0 flex items-start gap-3 hover:text-[#C5A267] transition-colors"
            >
              <MapPin className="w-4 h-4 text-[#C5A267] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#C5A267]">
                  Inside Amboseli
                </p>
                <p className="text-xs text-[#E8DFCE]/80 mt-0.5 leading-snug">
                  Approx. 7 minutes&apos; drive from Park Gate · Map
                </p>
              </div>
            </a>

            <Link
              to="/accommodation"
              className="group py-3 px-2 lg:px-5 flex items-start gap-3 hover:text-[#C5A267] transition-colors"
            >
              <BedDouble className="w-4 h-4 text-[#C5A267] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#F6F3EC] group-hover:text-[#C5A267] transition-colors">
                  Game Lodge
                </p>
                <p className="text-xs text-[#E8DFCE]/75 mt-0.5 leading-snug">
                  Rooms &amp; tented suites
                </p>
              </div>
            </Link>

            <Link
              to="/camping"
              className="group py-3 px-2 lg:px-5 flex items-start gap-3 hover:text-[#C5A267] transition-colors"
            >
              <Tent className="w-4 h-4 text-[#C5A267] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#F6F3EC] group-hover:text-[#C5A267] transition-colors">
                  Camping Site
                </p>
                <p className="text-xs text-[#E8DFCE]/75 mt-0.5 leading-snug">
                  Pitches &amp; overland grounds
                </p>
              </div>
            </Link>

            <Link
              to="/dining"
              className="group py-3 px-2 lg:px-5 flex items-start gap-3 hover:text-[#C5A267] transition-colors"
            >
              <Utensils className="w-4 h-4 text-[#C5A267] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#F6F3EC] group-hover:text-[#C5A267] transition-colors">
                  Viewing Deck
                </p>
                <p className="text-xs text-[#E8DFCE]/75 mt-0.5 leading-snug">
                  Camp dining &amp; sunset views
                </p>
              </div>
            </Link>

            <Link
              to="/location"
              className="group py-3 px-2 lg:px-5 flex items-start gap-3 hover:text-[#C5A267] transition-colors"
            >
              <Mountain className="w-4 h-4 text-[#C5A267] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#F6F3EC] group-hover:text-[#C5A267] transition-colors">
                  Kilimanjaro Views
                </p>
                <p className="text-xs text-[#E8DFCE]/75 mt-0.5 leading-snug">
                  Mountain backdrop in camp
                </p>
              </div>
            </Link>

            <Link
              to="/experiences"
              className="group py-3 px-2 lg:px-5 lg:last:pr-0 flex items-start gap-3 hover:text-[#C5A267] transition-colors"
            >
              <Compass className="w-4 h-4 text-[#C5A267] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#F6F3EC] group-hover:text-[#C5A267] transition-colors">
                  Wildlife &amp; Safaris
                </p>
                <p className="text-xs text-[#E8DFCE]/75 mt-0.5 leading-snug">
                  Game drives &amp; sightings
                </p>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* 2. Editorial Destination Introduction — Who We Are */}
      <section
        id="who-we-are"
        className="py-20 md:py-28 bg-[#FAF8F3] border-b border-[#1D201D]/10"
      >
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-5 space-y-5">
              <FloatingReveal delay={0}>
                <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B]">
                  {whoWeAre.kicker || 'AMBOSELI MANJARO'}
                </p>
              </FloatingReveal>
              <FloatingWords
                as="h2"
                delay={0.07}
                text={whoWeAre.heading || 'WHO WE ARE'}
                className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.015em] text-balance"
              />
              <FloatingReveal delay={0.14}>
                <div className="w-12 h-px bg-[#C5A267]/75" aria-hidden="true" />
              </FloatingReveal>
              <FloatingReveal delay={0.18}>
                <p className="text-base md:text-lg text-[#1D201D]/85 leading-[1.72] max-w-xl">
                  {whoWeAre.body ||
                    "Amboseli Manjaro is a game lodge and camping site inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate."}
                </p>
              </FloatingReveal>
              <FloatingReveal delay={0.23}>
                <p className="font-serif italic text-xl md:text-2xl text-[#6C523B] leading-snug">
                  {whoWeAre.supportingLine || 'A place within the park, with Kilimanjaro in view.'}
                </p>
              </FloatingReveal>
              <FloatingReveal delay={0.28}>
                <div className="pt-3 flex flex-wrap items-center gap-6">
                  {whoWeAre.ctaLabel && (
                    <Link
                      to={whoWeAre.ctaTo || '/about'}
                      className="inline-flex items-center gap-2.5 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B] transition-colors group"
                    >
                      <span className="border-b border-[#1B3328]/35 group-hover:border-[#6C523B] pb-0.5">
                        {whoWeAre.ctaLabel}
                      </span>
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </Link>
                  )}
                  <Link
                    to="/location"
                    className="inline-flex items-center gap-2 text-xs tracking-[0.16em] uppercase text-[#6C523B] hover:text-[#1B3328] transition-colors"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#C5A267]" aria-hidden="true" />
                    <span>Location &amp; Directions</span>
                  </Link>
                </div>
              </FloatingReveal>
            </div>

            {whoWeArePhoto ? (
              <div className="lg:col-span-7">
                <EditorialPhotoCard
                  imageUrl={whoWeArePhoto}
                  imageAlt={whoWeAre.imageAltText || whoWeAre.heading || 'AMBOSELI MANJARO'}
                  kicker={whoWeAre.kicker || 'AMBOSELI MANJARO'}
                  title={whoWeAre.heading || 'Amboseli Manjaro'}
                  description={
                    whoWeAre.imageCaption ||
                    whoWeAre.supportingLine ||
                    whoWeAre.body
                  }
                  aspectClass="aspect-[16/10]"
                  onReadMore={() =>
                    setActiveDetail({
                      title: whoWeAre.heading || 'WHO WE ARE',
                      subtitle: whoWeAre.supportingLine,
                      category: whoWeAre.kicker || 'AMBOSELI MANJARO',
                      imageUrl: whoWeArePhoto,
                      imageAlt: whoWeAre.imageAltText || whoWeAre.heading || 'AMBOSELI MANJARO',
                      caption: whoWeAre.imageCaption,
                      description:
                        whoWeAre.body ||
                        "Amboseli Manjaro is a game lodge and camping site inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate.",
                      primaryAction: {
                        label: whoWeAre.ctaLabel || 'About Our Camp',
                        to: whoWeAre.ctaTo || '/about',
                      },
                      secondaryAction: { label: 'Location & Directions', to: '/location' },
                    })
                  }
                />
              </div>
            ) : (
              <FloatingReveal delay={0.14} className="lg:col-span-7">
                <div className="rounded-2xl bg-[#EFEAE0] border border-[#1D201D]/10 p-8 md:p-12 space-y-4">
                  <div className="w-12 h-px bg-[#C5A267]" aria-hidden="true" />
                  <p className="font-serif text-3xl text-[#1B3328] leading-snug">
                    More Amboseli. Greater Value.
                  </p>
                  <p className="font-serif italic text-lg md:text-xl text-[#6C523B] leading-relaxed max-w-xl">
                    A high-value stay inside Amboseli National Park, thoughtfully structured for lodge
                    guests, campers, and safari groups.
                  </p>
                </div>
              </FloatingReveal>
            )}
          </div>
        </div>
      </section>

      {/* 3. Rates & Packages Preview — Asymmetric Editorial Composition */}
      <section
        id="rates-preview"
        className="py-20 md:py-26 bg-[#EFEAE0] border-b border-[#1D201D]/10"
      >
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div>
              <FloatingReveal delay={0}>
                <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-2.5">
                  STAY OPTIONS · AMBOSELI NATIONAL PARK
                </p>
              </FloatingReveal>
              <FloatingWords
                as="h2"
                delay={0.07}
                text="Rates & Packages"
                className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.015em]"
              />
            </div>
            <FloatingReveal delay={0.14}>
              <Link
                to="/rates"
                className="inline-flex items-center gap-2.5 px-6 py-3 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#11211A] transition-colors whitespace-nowrap shrink-0"
              >
                <span>View All Rates</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </FloatingReveal>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-8 items-stretch">
            {/* A. Signature Left Column: Accommodation Feature */}
            <div className="lg:col-span-6 flex">
              <EditorialPhotoCard
                className="w-full"
                imageUrl={
                  featuredAccommodations[0]?.imageUrls?.[0] ||
                  ownerUploadedCampPhoto ||
                  CAMP_ASSETS.luxuryTent
                }
                imageAlt="Accommodation suites at AMBOSELI MANJARO"
                kicker="01 · Lodge & Suites"
                priceLabel={accommodationPreviewRate}
                title="Accommodation"
                description="Lodge rooms and tented accommodation inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate."
                aspectClass="aspect-[16/10]"
                onReadMore={() =>
                  setActiveDetail({
                    title: 'Accommodation',
                    category: '01 · Lodge & Suites',
                    priceLabel: accommodationPreviewRate,
                    imageUrl:
                      featuredAccommodations[0]?.imageUrls?.[0] ||
                      ownerUploadedCampPhoto ||
                      CAMP_ASSETS.luxuryTent,
                    imageUrls: featuredAccommodations[0]?.imageUrls,
                    description:
                      "Lodge rooms and tented accommodation inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate, with direct views toward Mount Kilimanjaro and daily camp hospitality.",
                    highlights:
                      publishedAccommodations.length > 0
                        ? [
                            {
                              label: 'Published Suites & Rates',
                              items: publishedAccommodations.map((suite) => {
                                const label =
                                  typeof suite.nightlyRate === 'number' && suite.nightlyRate > 0
                                    ? `${suite.currency || 'USD'} ${suite.nightlyRate.toLocaleString()}/night`
                                    : suite.priceDisplay?.trim() || 'Rates on request';
                                return `${suite.name} — ${label}`;
                              }),
                            },
                          ]
                        : undefined,
                    primaryAction: { label: 'Accommodation Rates', to: '/rates#accommodation-rates' },
                    secondaryAction: { label: 'Book Now', to: '/reserve' },
                  })
                }
                footerSlot={
                  <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between gap-4 bg-[#FAF8F3]">
                    {publishedAccommodations.length > 0 ? (
                      <ul className="space-y-2 text-xs sm:text-[13px]">
                        {publishedAccommodations.slice(0, 3).map((suite) => {
                          const label =
                            typeof suite.nightlyRate === 'number' && suite.nightlyRate > 0
                              ? `${suite.currency || 'USD'} ${suite.nightlyRate.toLocaleString()}/night`
                              : suite.priceDisplay?.trim() || 'Rates on request';
                          return (
                            <li
                              key={suite.id}
                              className="flex items-center justify-between gap-3 text-[#1D201D]/82 pb-1.5 border-b border-[#1D201D]/6 last:border-b-0 last:pb-0"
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
                    ) : (
                      <p className="text-xs text-[#6C523B]">En-suite lodge rooms &amp; tented stays.</p>
                    )}
                    <div className="pt-3 border-t border-[#1D201D]/10 flex items-center justify-between gap-3">
                      <Link
                        to="/rates#accommodation-rates"
                        className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] uppercase text-[#1B3328] hover:text-[#6C523B] transition-colors"
                      >
                        <span>Accommodation Rates</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                      <Link
                        to="/reserve"
                        className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#6C523B] hover:text-[#1B3328]"
                      >
                        Book Now
                      </Link>
                    </div>
                  </div>
                }
              />
            </div>

            {/* B & C. Right Column: Stacked Horizontal Split Cards (Camping & Safari Packages) */}
            <div className="lg:col-span-6 flex flex-col justify-between gap-6">
              {/* Camping Horizontal Split */}
              <FloatingReveal delay={0.07} className="flex-1 flex">
                <article className="w-full rounded-2xl overflow-hidden bg-[#FAF8F3] border border-[#1D201D]/10 shadow-[0_14px_38px_-18px_rgba(17,33,26,0.16)] grid grid-cols-1 sm:grid-cols-12 items-stretch">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveDetail({
                        title: 'Camping',
                        category: '02 · Camping Site',
                        priceLabel: campingPreviewRate,
                        imageUrl:
                          sanitizeMediaUrl(location.facilitiesImageUrls?.[0]) || viewingDeckPhotoUrl,
                        imageUrls: location.facilitiesImageUrls,
                        description:
                          'Designated camp pitches and overland site facilities inside Amboseli National Park with Mount Kilimanjaro views, early-morning game drive access, and access to the Viewing Deck.',
                        highlights:
                          publishedCampingRates.length > 0
                            ? [
                                {
                                  label: 'Camping Tariffs',
                                  items: publishedCampingRates.map((camp) => {
                                    const label =
                                      camp.rateDisplay?.trim() ||
                                      (typeof camp.nightlyRate === 'number' && camp.nightlyRate > 0
                                        ? `${camp.currency || 'USD'} ${camp.nightlyRate.toLocaleString()}/night`
                                        : 'Rates on request');
                                    return `${camp.name} — ${label}`;
                                  }),
                                },
                              ]
                            : undefined,
                        primaryAction: { label: 'Camping Rates', to: '/rates#camping-rates' },
                        secondaryAction: { label: 'Enquire', to: '/contact?suite=Camping' },
                      })
                    }
                    aria-label="Camping — Read More"
                    className="group relative sm:col-span-5 min-h-[210px] overflow-hidden bg-[#11211A] text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A267]"
                  >
                    <SafeImage
                      src={sanitizeMediaUrl(location.facilitiesImageUrls?.[0]) || viewingDeckPhotoUrl}
                      alt="Camping grounds inside Amboseli National Park at AMBOSELI MANJARO"
                      fallbackTitle="Camping"
                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.045]"
                    />
                    <div
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1712]/92 via-[#0B1712]/42 to-transparent"
                      aria-hidden="true"
                    />
                    <div className="relative z-10 h-full flex flex-col justify-end p-5">
                      <span className="text-[10px] tracking-[0.2em] uppercase text-[#C5A267] font-medium">
                        02 · Camping Site
                      </span>
                      <h3 className="font-serif text-2xl text-[#F6F3EC] leading-tight mt-0.5">
                        Camping
                      </h3>
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.18em] uppercase text-[#C5A267] group-hover:text-[#F6F3EC] mt-2">
                        <span className="border-b border-[#C5A267]/50 pb-0.5">Read More</span>
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </span>
                    </div>
                  </button>

                  <div className="sm:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[11px] uppercase tracking-[0.16em] text-[#6C523B] font-medium">
                          Camping Grounds
                        </span>
                        <span
                          translate="no"
                          className="notranslate font-mono text-xs font-semibold text-[#1B3328] tabular-nums"
                        >
                          {campingPreviewRate}
                        </span>
                      </div>
                      <p className="text-xs sm:text-[13px] text-[#1D201D]/78 leading-relaxed line-clamp-2">
                        Designated camp pitches and overland grounds inside the park with Mount
                        Kilimanjaro views.
                      </p>
                      {publishedCampingRates.length > 0 && (
                        <ul className="space-y-1 text-xs">
                          {publishedCampingRates.slice(0, 2).map((camp) => {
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

                    <div className="pt-3 border-t border-[#1D201D]/10 flex items-center justify-between gap-3">
                      <Link
                        to="/rates#camping-rates"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.16em] uppercase text-[#1B3328] hover:text-[#6C523B]"
                      >
                        <span>Camping Rates</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                      <Link
                        to="/contact?suite=Camping"
                        className="text-[11px] font-medium tracking-[0.14em] uppercase text-[#6C523B] hover:text-[#1B3328]"
                      >
                        Enquire
                      </Link>
                    </div>
                  </div>
                </article>
              </FloatingReveal>

              {/* Safari Packages Horizontal Split */}
              <FloatingReveal delay={0.14} className="flex-1 flex">
                <article className="w-full rounded-2xl overflow-hidden bg-[#FAF8F3] border border-[#1D201D]/10 shadow-[0_14px_38px_-18px_rgba(17,33,26,0.16)] grid grid-cols-1 sm:grid-cols-12 items-stretch">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveDetail({
                        title: 'Safari Packages',
                        category: '03 · Game Drives',
                        priceLabel: packagePreviewRate,
                        imageUrl: verifiedExperiences[0]?.imageUrl || locationHomePhoto,
                        description:
                          'Multi-day stays, guided Amboseli National Park wildlife drives, and birdwatching excursions arranged directly with our camp team.',
                        highlights:
                          publishedSafariPackages.length > 0
                            ? [
                                {
                                  label: 'Available Safari Packages',
                                  items: publishedSafariPackages.map((pkg) => {
                                    const label =
                                      pkg.rateDisplay?.trim() ||
                                      (typeof pkg.packageRate === 'number' && pkg.packageRate > 0
                                        ? `${pkg.currency || 'USD'} ${pkg.packageRate.toLocaleString()}`
                                        : 'Rates on request');
                                    return `${pkg.name} (${pkg.duration}) — ${label}`;
                                  }),
                                },
                              ]
                            : undefined,
                        primaryAction: { label: 'Safari Packages', to: '/rates#safari-packages' },
                        secondaryAction: { label: 'Request Quote', to: '/contact?suite=Safari+Package' },
                      })
                    }
                    aria-label="Safari Packages — Read More"
                    className="group relative sm:col-span-5 min-h-[210px] overflow-hidden bg-[#11211A] text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A267]"
                  >
                    <SafeImage
                      src={verifiedExperiences[0]?.imageUrl || locationHomePhoto}
                      alt="Safari packages and wildlife game drives in Amboseli"
                      fallbackTitle="Safari Packages"
                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.045]"
                    />
                    <div
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1712]/92 via-[#0B1712]/42 to-transparent"
                      aria-hidden="true"
                    />
                    <div className="relative z-10 h-full flex flex-col justify-end p-5">
                      <span className="text-[10px] tracking-[0.2em] uppercase text-[#C5A267] font-medium">
                        03 · Game Drives
                      </span>
                      <h3 className="font-serif text-2xl text-[#F6F3EC] leading-tight mt-0.5">
                        Safari Packages
                      </h3>
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.18em] uppercase text-[#C5A267] group-hover:text-[#F6F3EC] mt-2">
                        <span className="border-b border-[#C5A267]/50 pb-0.5">Read More</span>
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </span>
                    </div>
                  </button>

                  <div className="sm:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[11px] uppercase tracking-[0.16em] text-[#6C523B] font-medium">
                          Guided Excursions
                        </span>
                        <span
                          translate="no"
                          className="notranslate font-mono text-xs font-semibold text-[#1B3328] tabular-nums"
                        >
                          {packagePreviewRate}
                        </span>
                      </div>
                      <p className="text-xs sm:text-[13px] text-[#1D201D]/78 leading-relaxed line-clamp-2">
                        Multi-day stays, Amboseli wildlife drives, and birdwatching excursions arranged
                        from camp.
                      </p>
                      {publishedSafariPackages.length > 0 && (
                        <ul className="space-y-1 text-xs">
                          {publishedSafariPackages.slice(0, 2).map((pkg) => {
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

                    <div className="pt-3 border-t border-[#1D201D]/10 flex items-center justify-between gap-3">
                      <Link
                        to="/rates#safari-packages"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.16em] uppercase text-[#1B3328] hover:text-[#6C523B]"
                      >
                        <span>Safari Packages</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                      <Link
                        to="/contact?suite=Safari+Package"
                        className="text-[11px] font-medium tracking-[0.14em] uppercase text-[#6C523B] hover:text-[#1B3328]"
                      >
                        Request Quote
                      </Link>
                    </div>
                  </div>
                </article>
              </FloatingReveal>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Sanctuary Accommodation Showcase */}
      <section className="py-20 md:py-28 bg-[#F6F3EC] border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div>
              <FloatingReveal delay={0}>
                <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-2.5">
                  {pageCopy.homeAccommodationEyebrow || 'Accommodation'}
                </p>
              </FloatingReveal>
              <FloatingWords
                as="h2"
                delay={0.07}
                text={pageCopy.homeAccommodationHeading || 'Game Lodge & Camping Site'}
                className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.015em] text-balance"
              />
            </div>
            <FloatingReveal delay={0.14}>
              <div className="flex flex-wrap items-center gap-4">
                <Link
                  to="/reserve"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors whitespace-nowrap"
                >
                  <span>Reserve Online</span>
                </Link>
                <Link
                  to="/accommodation"
                  className="inline-flex items-center gap-2 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B] whitespace-nowrap shrink-0 group"
                >
                  <span>View All Suites</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Link>
              </div>
            </FloatingReveal>
          </div>

          {featuredAccommodations.length > 0 ? (
            <div className="space-y-8">
              {/* Lead Suite Feature Split (Image Left + Editorial Specification Right) */}
              {(() => {
                const leadSuite = featuredAccommodations[0];
                const leadRateLabel =
                  typeof leadSuite.nightlyRate === 'number' && leadSuite.nightlyRate > 0
                    ? `${leadSuite.currency || 'USD'} ${leadSuite.nightlyRate.toLocaleString()} / night`
                    : leadSuite.priceDisplay || undefined;
                const leadHasRate =
                  typeof leadSuite.nightlyRate === 'number' && leadSuite.nightlyRate > 0;
                const leadAmenities = [
                  ...(leadSuite.facilities || []),
                  ...(leadSuite.amenities || []),
                ].slice(0, 4);

                return (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center rounded-2xl bg-[#FAF8F3] border border-[#1D201D]/10 p-4 sm:p-6 md:p-7 shadow-[0_16px_44px_-20px_rgba(17,33,26,0.16)]">
                    <div className="lg:col-span-7">
                      <EditorialPhotoCard
                        imageUrl={
                          leadSuite.imageUrls?.[0] || ownerUploadedCampPhoto || CAMP_ASSETS.luxuryTent
                        }
                        imageAlt={leadSuite.name}
                        kicker={`Up to ${leadSuite.capacityAdults} Adults${
                          leadSuite.capacityChildren > 0
                            ? ` · ${leadSuite.capacityChildren} Children`
                            : ''
                        }`}
                        priceLabel={leadRateLabel}
                        title={leadSuite.name}
                        description={leadSuite.description}
                        aspectClass="aspect-[16/10]"
                        onReadMore={() =>
                          setActiveDetail({
                            id: leadSuite.id,
                            title: leadSuite.name,
                            subtitle: leadSuite.subtitle,
                            category: 'Accommodation Suite',
                            meta: `Up to ${leadSuite.capacityAdults} Adults${
                              leadSuite.capacityChildren > 0
                                ? ` · ${leadSuite.capacityChildren} Children`
                                : ''
                            }`,
                            priceLabel: leadRateLabel,
                            imageUrl:
                              leadSuite.imageUrls?.[0] ||
                              ownerUploadedCampPhoto ||
                              CAMP_ASSETS.luxuryTent,
                            imageUrls: leadSuite.imageUrls,
                            description: leadSuite.description,
                            highlights: [
                              ...(leadSuite.facilities.length > 0
                                ? [{ label: 'Facilities', items: leadSuite.facilities }]
                                : []),
                              ...(leadSuite.amenities.length > 0
                                ? [{ label: 'Amenities', items: leadSuite.amenities }]
                                : []),
                            ],
                            primaryAction: leadHasRate
                              ? {
                                  label: 'Reserve Suite',
                                  to: `/reserve?suite=${encodeURIComponent(leadSuite.id)}`,
                                }
                              : {
                                  label: 'Check Availability',
                                  to: `/contact?suite=${encodeURIComponent(leadSuite.name)}`,
                                },
                            secondaryAction: { label: 'View All Suites', to: '/accommodation' },
                          })
                        }
                      />
                    </div>

                    <FloatingReveal delay={0.12} className="lg:col-span-5 px-2 sm:px-4 space-y-4">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6C523B] tabular-nums">
                        <span>Up to {leadSuite.capacityAdults} Adults</span>
                        {leadSuite.capacityChildren > 0 && (
                          <span>· {leadSuite.capacityChildren} Children</span>
                        )}
                        {leadRateLabel && (
                          <span
                            translate="no"
                            className="notranslate font-mono font-semibold text-[#1B3328]"
                          >
                            · {leadRateLabel}
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="font-serif text-2xl md:text-3xl text-[#1B3328] leading-snug">
                          {leadSuite.name}
                        </h3>
                        {leadSuite.subtitle && (
                          <p className="font-serif italic text-base text-[#6C523B] mt-1">
                            {leadSuite.subtitle}
                          </p>
                        )}
                      </div>

                      <div className="w-10 h-px bg-[#C5A267]/70" aria-hidden="true" />

                      <p className="text-sm text-[#1D201D]/82 leading-[1.7] line-clamp-3">
                        {leadSuite.description}
                      </p>

                      {leadAmenities.length > 0 && (
                        <p className="text-xs text-[#6C523B] leading-relaxed">
                          {leadAmenities.join(' · ')}
                        </p>
                      )}

                      <div className="pt-2 flex flex-wrap items-center gap-4">
                        <Link
                          to={
                            leadHasRate
                              ? `/reserve?suite=${encodeURIComponent(leadSuite.id)}`
                              : `/contact?suite=${encodeURIComponent(leadSuite.name)}`
                          }
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors"
                        >
                          <span>{leadHasRate ? 'Reserve Suite' : 'Check Availability'}</span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </Link>
                        <Link
                          to="/accommodation"
                          className="text-xs tracking-[0.16em] uppercase text-[#6C523B] hover:text-[#1B3328] font-medium"
                        >
                          Suite Details
                        </Link>
                      </div>
                    </FloatingReveal>
                  </div>
                );
              })()}

              {/* Additional Suites in Clean Paired Layout */}
              {featuredAccommodations.length > 1 && (
                <div
                  className={`grid grid-cols-1 ${
                    featuredAccommodations.length === 2 ? 'md:grid-cols-1 max-w-4xl' : 'md:grid-cols-2'
                  } gap-8`}
                >
                  {featuredAccommodations.slice(1).map((suite, idx) => {
                    const suiteRateLabel =
                      typeof suite.nightlyRate === 'number' && suite.nightlyRate > 0
                        ? `${suite.currency || 'USD'} ${suite.nightlyRate.toLocaleString()} / night`
                        : suite.priceDisplay || undefined;
                    const hasNumericRate =
                      typeof suite.nightlyRate === 'number' && suite.nightlyRate > 0;

                    return (
                      <EditorialPhotoCard
                        key={suite.id}
                        imageUrl={
                          suite.imageUrls?.[0] ||
                          ownerUploadedCampPhoto ||
                          CAMP_ASSETS.luxuryTent
                        }
                        imageAlt={suite.name}
                        kicker={`Up to ${suite.capacityAdults} Adults${
                          suite.capacityChildren > 0 ? ` · ${suite.capacityChildren} Children` : ''
                        }`}
                        priceLabel={suiteRateLabel}
                        title={suite.name}
                        description={suite.description}
                        aspectClass="aspect-[16/10]"
                        revealDelay={idx * 0.08}
                        onReadMore={() =>
                          setActiveDetail({
                            id: suite.id,
                            title: suite.name,
                            subtitle: suite.subtitle,
                            category: 'Accommodation Suite',
                            meta: `Up to ${suite.capacityAdults} Adults${
                              suite.capacityChildren > 0 ? ` · ${suite.capacityChildren} Children` : ''
                            }`,
                            priceLabel: suiteRateLabel,
                            imageUrl:
                              suite.imageUrls?.[0] || ownerUploadedCampPhoto || CAMP_ASSETS.luxuryTent,
                            imageUrls: suite.imageUrls,
                            description: suite.description,
                            highlights: [
                              ...(suite.facilities.length > 0
                                ? [{ label: 'Facilities', items: suite.facilities }]
                                : []),
                              ...(suite.amenities.length > 0
                                ? [{ label: 'Amenities', items: suite.amenities }]
                                : []),
                            ],
                            primaryAction: hasNumericRate
                              ? {
                                  label: 'Reserve Suite',
                                  to: `/reserve?suite=${encodeURIComponent(suite.id)}`,
                                }
                              : {
                                  label: 'Check Availability',
                                  to: `/contact?suite=${encodeURIComponent(suite.name)}`,
                                },
                            secondaryAction: { label: 'All Suites', to: '/accommodation' },
                          })
                        }
                        footerSlot={
                          <div className="px-6 py-4 bg-[#FAF8F3] border-t border-[#1D201D]/10 flex items-center justify-between gap-3">
                            <Link
                              to={
                                hasNumericRate
                                  ? `/reserve?suite=${encodeURIComponent(suite.id)}`
                                  : `/contact?suite=${encodeURIComponent(suite.name)}`
                              }
                              className="inline-flex items-center gap-2 text-xs tracking-[0.16em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B]"
                            >
                              <span>{hasNumericRate ? 'Reserve Suite' : 'Check Availability'}</span>
                              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                            </Link>
                            <Link
                              to="/accommodation"
                              className="text-[11px] uppercase tracking-[0.14em] text-[#6C523B] hover:text-[#1B3328]"
                            >
                              Details
                            </Link>
                          </div>
                        }
                      />
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center rounded-2xl bg-[#FAF8F3] border border-[#1D201D]/12 overflow-hidden p-4 md:p-6">
              <div className="lg:col-span-6">
                <EditorialPhotoCard
                  imageUrl={ownerUploadedCampPhoto || CAMP_ASSETS.luxuryTent}
                  imageAlt="AMBOSELI MANJARO accommodation inside Amboseli National Park"
                  kicker="AMBOSELI MANJARO"
                  title={pageCopy.homeAccommodationEmptyTitle || 'Stay Inside Amboseli National Park'}
                  description={
                    pageCopy.homeAccommodationEmptyBody ||
                    "Lodge rooms and camping grounds inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate, with direct views of Mount Kilimanjaro from within the camp."
                  }
                  aspectClass="aspect-[16/10]"
                  onReadMore={() =>
                    setActiveDetail({
                      title: pageCopy.homeAccommodationEmptyTitle || 'Stay Inside Amboseli National Park',
                      category: 'AMBOSELI MANJARO',
                      imageUrl: ownerUploadedCampPhoto || CAMP_ASSETS.luxuryTent,
                      description:
                        pageCopy.homeAccommodationEmptyBody ||
                        "Lodge rooms and camping grounds inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate, with direct views of Mount Kilimanjaro from within the camp.",
                      primaryAction: { label: 'Book Your Stay', to: '/contact' },
                      secondaryAction: { label: 'Explore Camping', to: '/camping' },
                    })
                  }
                />
              </div>
              <FloatingReveal delay={0.12} className="lg:col-span-6 p-4 md:p-8 space-y-4">
                <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B]">
                  AMBOSELI MANJARO
                </p>
                <h3 className="font-serif font-normal text-2xl md:text-3xl text-[#1B3328] leading-[1.15]">
                  {pageCopy.homeAccommodationEmptyTitle || 'Stay Inside Amboseli National Park'}
                </h3>
                <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.7]">
                  {pageCopy.homeAccommodationEmptyBody ||
                    "Lodge rooms and camping grounds inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate, with direct views of Mount Kilimanjaro from within the camp."}
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <Link
                    to="/contact"
                    className="px-6 py-3 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors"
                  >
                    Book Your Stay
                  </Link>
                  <Link
                    to="/camping"
                    className="px-6 py-3 rounded-lg border border-[#1B3328]/35 text-[#1B3328] text-xs tracking-[0.16em] uppercase hover:border-[#1B3328] transition-colors"
                  >
                    Explore Camping
                  </Link>
                </div>
              </FloatingReveal>
            </div>
          )}
        </div>
      </section>

      {/* 5. Destination Experiences — Alternating Lead Visual + Two-Column Showcase */}
      <section className="py-20 md:py-28 bg-[#FAF8F3] border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <FloatingReveal delay={0}>
                <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-2.5">
                  {whyStay.kicker || 'AMBOSELI MANJARO'} · SAFARI HIGHLIGHTS
                </p>
              </FloatingReveal>
              <FloatingWords
                as="h2"
                delay={0.07}
                text={whyStay.heading || 'Why Stay at Amboseli Manjaro'}
                className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.015em] text-balance"
              />
            </div>
            <FloatingReveal delay={0.14}>
              <div className="flex flex-wrap items-center gap-5 text-xs tracking-[0.16em] uppercase">
                <Link
                  to="/experiences"
                  className="inline-flex items-center gap-2 font-semibold text-[#1B3328] hover:text-[#6C523B] transition-colors"
                >
                  <span>Safari Experiences</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
                <Link
                  to="/dining"
                  className="inline-flex items-center gap-2 text-[#6C523B] hover:text-[#1B3328] transition-colors"
                >
                  <Utensils className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Dining &amp; Deck</span>
                </Link>
              </div>
            </FloatingReveal>
          </div>

          {/* 01. Panoramic Viewing Deck & Dining Feature (Image Left + Editorial Prose Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center pb-8 border-b border-[#1D201D]/10">
            <div className="lg:col-span-7">
              <EditorialPhotoCard
                imageUrl={viewingDeckPhotoUrl}
                imageAlt={
                  dining.heroImageAltText ||
                  'Evenings at the Viewing Deck overlooking Mount Kilimanjaro'
                }
                kicker="01 · Viewing Deck & Dining"
                title={dining.headline || 'Evenings at the Viewing Deck'}
                description={
                  dining.intro ||
                  'Watch the sun set over Amboseli, with Mount Kilimanjaro in sight and daily camp dining.'
                }
                aspectClass="aspect-[16/10]"
                onReadMore={() =>
                  setActiveDetail({
                    title: dining.headline || 'Evenings at the Viewing Deck',
                    category: '01 · Viewing Deck & Dining',
                    imageUrl: viewingDeckPhotoUrl,
                    imageUrls: dining.imageUrls,
                    description:
                      dining.intro ||
                      'Watch the sun set over Amboseli, with Mount Kilimanjaro in sight and daily camp dining.',
                    primaryAction: { label: 'Dining & Viewing Deck', to: '/dining' },
                    secondaryAction: { label: 'Book Your Stay', to: '/contact' },
                  })
                }
              />
            </div>

            <div className="lg:col-span-5 space-y-4">
              <FloatingReveal delay={0}>
                <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B]">
                  01 · Viewing Deck &amp; Dining
                </p>
              </FloatingReveal>
              <FloatingWords
                as="h3"
                delay={0.07}
                text={dining.headline || 'Evenings at the Viewing Deck'}
                className="font-serif font-normal text-2xl md:text-4xl text-[#1B3328] leading-[1.12]"
              />
              <FloatingReveal delay={0.14}>
                <div className="w-10 h-px bg-[#C5A267]/75" aria-hidden="true" />
              </FloatingReveal>
              <FloatingReveal delay={0.18}>
                <p className="text-sm md:text-base text-[#1D201D]/82 leading-[1.72]">
                  {dining.intro ||
                    'Watch the sun set over Amboseli, with Mount Kilimanjaro in sight and daily camp dining.'}
                </p>
              </FloatingReveal>
              <FloatingReveal delay={0.24}>
                <div className="pt-2 flex flex-wrap items-center gap-5">
                  <Link
                    to="/dining"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors"
                  >
                    <span>Explore Dining &amp; Deck</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                  <Link
                    to="/contact"
                    className="text-xs tracking-[0.16em] uppercase text-[#6C523B] hover:text-[#1B3328] font-medium"
                  >
                    Reserve Dinner &amp; Stay
                  </Link>
                </div>
              </FloatingReveal>
            </div>
          </div>

          {/* 02 & 03. Paired Horizon Highlights (Kilimanjaro From Camp + Wildlife Around Camp) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <EditorialPhotoCard
              imageUrl={locationHomePhoto}
              imageAlt={location.homeImageAltText || 'Inside Amboseli National Park'}
              kicker="02 · Inside the Park"
              title="Kilimanjaro From Camp"
              description={
                location.regionDescription ||
                "Inside Amboseli National Park · Approximately 7 minutes' drive from Amboseli National Park Gate with direct mountain views."
              }
              aspectClass="aspect-[16/10]"
              revealDelay={0.05}
              onReadMore={() =>
                setActiveDetail({
                  title: 'Kilimanjaro From Camp',
                  category: '02 · Inside Amboseli National Park',
                  imageUrl: locationHomePhoto,
                  imageUrls: location.viewpointsImageUrls,
                  description:
                    location.regionDescription ||
                    "Inside Amboseli National Park · Approximately 7 minutes' drive from Amboseli National Park Gate with direct mountain views.",
                  primaryAction: { label: 'Explore Camp Location', to: '/location' },
                  secondaryAction: { label: 'Get Directions', href: campMapsHref, external: true },
                })
              }
            />

            <EditorialPhotoCard
              imageUrl={verifiedExperiences[0]?.imageUrl || CAMP_ASSETS.heroElephants}
              imageAlt="Rare and iconic wildlife sightings around Amboseli Manjaro"
              kicker="03 · Special Sightings"
              title={whyStay.wildlifeHeading || 'Wildlife Around Camp'}
              description={
                publishedWildlife.length > 0
                  ? `${whyStay.wildlifeIntro} ${publishedWildlife
                      .slice(0, 4)
                      .map((w) => w.name)
                      .join(', ')}.`
                  : whyStay.wildlifeIntro
              }
              aspectClass="aspect-[16/10]"
              revealDelay={0.12}
              onReadMore={() =>
                setActiveDetail({
                  title: whyStay.wildlifeHeading || 'Wildlife Around Camp',
                  category: '03 · Special Sightings',
                  imageUrl: verifiedExperiences[0]?.imageUrl || CAMP_ASSETS.heroElephants,
                  description: whyStay.wildlifeIntro,
                  highlights:
                    publishedWildlife.length > 0
                      ? [
                          {
                            label: 'Notable Sightings Around Camp',
                            items: publishedWildlife.map((w) =>
                              w.description ? `${w.name} — ${w.description}` : w.name
                            ),
                          },
                        ]
                      : undefined,
                  primaryAction: { label: 'Safari Experiences', to: '/experiences' },
                  secondaryAction: { label: 'Enquire for Stay', to: '/contact' },
                })
              }
            />
          </div>
        </div>
      </section>

      {/* 5b. Layered Floating Gallery Showcase (driven by Admin "Homepage Floating Gallery") */}
      <FloatingGallerySection items={gallery} showQuickLinksFooter />

      {/* 6. Travel Partners Preview */}
      <TravelPartnersSection mode="compact" />

      {/* 7. Guest Reviews Preview (with Read More / Read Less) */}
      <GuestReviewsSection mode="compact" />

      {/* 8. Direct Booking, Contact Channels & Directions */}
      <section className="py-20 md:py-26 bg-[#1B3328] text-[#F6F3EC]">
        <div className="max-w-5xl mx-auto px-6 text-center">
          <FloatingReveal delay={0}>
            <div className="w-12 h-px bg-[#C5A267]/60 mx-auto mb-6" aria-hidden="true" />
            <p className="text-xs font-medium tracking-[0.26em] uppercase text-[#C5A267] mb-3">
              {pageCopy.homeCtaEyebrow || 'AMBOSELI MANJARO – GAME LODGE & CAMPING SITE'}
            </p>
          </FloatingReveal>
          <FloatingWords
            as="h2"
            delay={0.07}
            text={pageCopy.homeCtaHeading || 'Plan Your Stay at Amboseli Manjaro'}
            className="font-serif font-normal text-3xl md:text-5xl text-[#F6F3EC] leading-[1.1] tracking-[0.015em] mb-4 text-balance"
          />
          <FloatingReveal delay={0.16}>
            <p className="text-sm md:text-base text-[#E8DFCE]/85 leading-[1.7] max-w-2xl mx-auto mb-9">
              {pageCopy.homeCtaBody ||
                "Inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate. Send your preferred travel dates to enquire directly."}
            </p>
          </FloatingReveal>

          <FloatingReveal delay={0.22}>
            <div className="flex flex-wrap items-center justify-center gap-4 mb-12">
              <Link
                to="/reserve"
                className="inline-flex items-center justify-center px-7 py-3.5 rounded-lg bg-[#C5A267] text-[#11211A] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#D7B882] transition-colors whitespace-nowrap"
              >
                Reserve Accommodation Online
              </Link>
              <Link
                to="/contact"
                className="inline-flex items-center justify-center px-7 py-3.5 rounded-lg border border-[#F6F3EC]/50 text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:border-[#C5A267] hover:text-[#C5A267] transition-colors whitespace-nowrap"
              >
                {pageCopy.homeCtaButtonLabel || 'Send Stay Enquiry'}
              </Link>
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-lg border border-[#C5A267]/55 text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#C5A267] hover:text-[#11211A] transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
              )}
            </div>
          </FloatingReveal>

          {/* Direct Channels Bar: Email, Phone, Official Location & Google Maps Directions */}
          <FloatingReveal delay={0.28}>
            <div className="pt-8 border-t border-[#C5A267]/25 grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
              <a
                href={`mailto:${contact.officialEmail}`}
                className="p-4 rounded-xl bg-[#11211A]/60 border border-[#F6F3EC]/12 hover:border-[#C5A267] transition-colors flex items-start gap-3"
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

              <div className="p-4 rounded-xl bg-[#11211A]/60 border border-[#F6F3EC]/12 flex items-start gap-3">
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
                className="p-4 rounded-xl bg-[#11211A]/60 border border-[#C5A267]/35 hover:border-[#C5A267] transition-colors flex items-start justify-between gap-3 group"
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
          </FloatingReveal>
        </div>
      </section>

      <PhotoDetailModal item={activeDetail} onClose={() => setActiveDetail(null)} />
    </div>
  );
};
