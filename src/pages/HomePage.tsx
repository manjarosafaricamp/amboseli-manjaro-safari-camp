import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  MapPin,
  MessageCircle,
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
import { SafeImage } from '../components/SafeImage';
import { FloatingGallerySection } from '../components/FloatingGallerySection';
import { PremiumPhotoGallery } from '../components/PremiumPhotoGallery';
import { GuestReviewsSection } from '../components/GuestReviewsSection';
import { CommunitySection } from '../components/CommunitySection';
import { CareersSection } from '../components/CareersSection';

export const HomePage: React.FC = () => {
  const {
    hero,
    whoWeAre,
    whyStay,
    wildlife,
    welcome,
    dining,
    location,
    contact,
    pageCopy,
    accommodations,
    experiences,
    gallery,
  } = useCampData();

  const whatsappHref = buildWhatsAppUrl(contact.whatsappNumber);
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

  const welcomeVisualUrl = useMemo(() => {
    const clean = sanitizeMediaUrl(welcome.imageUrl);
    if (clean && clean !== CAMP_ASSETS.luxuryTent) return clean;
    return ownerUploadedCampPhoto || clean || CAMP_ASSETS.luxuryTent;
  }, [welcome.imageUrl, ownerUploadedCampPhoto]);

  const welcomeGallery = useMemo(
    () =>
      mergeUniquePhotoUrls(welcomeVisualUrl ? [welcomeVisualUrl] : [], welcome.imageUrls || []),
    [welcomeVisualUrl, welcome.imageUrls]
  );

  // Locate the real Viewing Deck with Mount Kilimanjaro photograph from existing site data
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

  const publishedAccommodations = accommodations.filter((a) => a.published);
  const featuredAccommodations = (
    publishedAccommodations.some((a) => a.featured)
      ? publishedAccommodations.filter((a) => a.featured)
      : publishedAccommodations
  ).slice(0, 3);

  const verifiedExperiences = experiences
    .filter((e) => e.published && e.verifiedByManagement)
    .slice(0, 3);

  const heroIsIllustrative = isIllustrativeWildlifeAssetUrl(activeHeroPhotoUrl);
  const welcomeIsIllustrative = isIllustrativeWildlifeAssetUrl(welcomeVisualUrl);
  const isUploadedHeroPhoto =
    !showVideo &&
    Boolean(activeHeroPhotoUrl) &&
    !activeHeroPhotoUrl.startsWith('/src/assets/');

  const heroAlt =
    hero.heroPhotoAltText ||
    'AMBOSELI MANJARO – Game Lodge & Camping Site inside Amboseli National Park';

  return (
    <div className="bg-[#F6F3EC] text-[#1D201D]">
      {/* 1. Full-Screen Atmospheric Hero */}
      <section
        onMouseEnter={() => setHeroHovered(true)}
        onMouseLeave={() => setHeroHovered(false)}
        className={`relative z-10 min-h-[92vh] md:min-h-screen flex items-end overflow-hidden bg-[#11211A] ${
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

          {/* Soft gradient scrim for clean editorial legibility */}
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

        {/* Hero Photo Gallery Controls */}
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

        <div className="relative z-10 w-full max-w-[1440px] mx-auto px-6 md:px-12 pb-16 md:pb-24 pt-32">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-4xl"
          >
            <p className="text-xs md:text-[13px] font-medium tracking-[0.28em] uppercase text-[#C5A267] mb-3.5">
              {hero.eyebrowLabel || 'GAME LODGE & CAMPING SITE'}
            </p>
            <h1 className="font-serif font-normal text-[clamp(2.55rem,5.8vw,4.9rem)] leading-[1.03] tracking-[0.04em] uppercase text-[#F6F3EC] text-balance mb-4">
              {hero.headline || 'AMBOSELI MANJARO'}
            </h1>
            <p className="font-serif text-xl md:text-[1.85rem] text-[#F6F3EC]/95 leading-[1.35] max-w-2xl mb-3">
              {hero.subheadline || 'Inside Amboseli. Kilimanjaro in view.'}
            </p>
            <p className="text-xs md:text-sm tracking-[0.18em] uppercase text-[#C5A267] mb-8">
              {hero.tagline || 'INSIDE AMBOSELI NATIONAL PARK · 3 KM FROM THE PARK MAIN GATE'}
            </p>

            <div className="flex flex-wrap items-center gap-3.5 md:gap-4">
              <Link
                to="/contact"
                className="px-7 py-3.5 bg-[#C5A267] text-[#11211A] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#D6B780] transition-colors whitespace-nowrap shrink-0"
              >
                {hero.primaryCtaLabel || 'Book Your Stay'}
              </Link>
              <Link
                to="/our-camp"
                className="px-6 py-3.5 border border-[#F6F3EC]/50 text-[#F6F3EC] text-xs font-medium tracking-[0.18em] uppercase hover:border-[#C5A267] hover:text-[#C5A267] transition-colors whitespace-nowrap shrink-0"
              >
                {hero.secondaryCtaLabel || 'Explore Our Camp'}
              </Link>
              <Link
                to="/experiences"
                className="inline-flex items-center gap-2 px-5 py-3.5 border border-[#C5A267]/45 text-[#E8DFCE] text-xs tracking-[0.16em] uppercase hover:border-[#C5A267] hover:text-[#F6F3EC] transition-colors whitespace-nowrap shrink-0"
              >
                <span>{hero.tertiaryCtaLabel || 'Wildlife & Experiences'}</span>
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
              <p className="mt-5 text-xs text-[#E8DFCE]/80">{hero.heroPhotoCaption}</p>
            )}
            {heroIsIllustrative && !showVideo && (
              <p className="mt-4 text-[11px] tracking-wide text-[#E8DFCE]/65">
                Illustrative Amboseli landscape imagery · Replace anytime with your camp photo in Management Portal.
              </p>
            )}
          </motion.div>
        </div>
      </section>

      {/* SECTION 1 (Immediately Below Hero): WHO WE ARE — Asymmetric Editorial Composition */}
      <section id="who-we-are" className="py-24 md:py-32 bg-[#FAF8F3] border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          {whoWeArePhoto ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-0 items-center">
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                className="lg:col-span-5 relative z-10"
              >
                <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-3.5">
                  {whoWeAre.kicker || 'AMBOSELI MANJARO'}
                </p>
                <h2 className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.02em] text-balance mb-6 lg:pr-8">
                  {whoWeAre.heading || 'WHO WE ARE'}
                </h2>
                <div className="bg-[#FAF8F3]/95 backdrop-blur-xs lg:-mr-14 lg:p-9 lg:shadow-[0_22px_52px_-20px_rgba(17,33,26,0.16)]">
                  <p className="text-lg md:text-xl text-[#1D201D]/85 leading-[1.68] mb-5">
                    {whoWeAre.body ||
                      "Amboseli Manjaro is a game lodge and camping site inside Amboseli National Park, just 3 km from the park's main gate."}
                  </p>
                  <p className="font-serif italic text-xl md:text-2xl text-[#6C523B] mb-7">
                    {whoWeAre.supportingLine || 'A place within the park, with Kilimanjaro in view.'}
                  </p>
                  {whoWeAre.ctaLabel && (
                    <Link
                      to={whoWeAre.ctaTo || '/about'}
                      className="inline-flex items-center gap-3 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B] transition-colors group"
                    >
                      <span>{whoWeAre.ctaLabel}</span>
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </Link>
                  )}
                </div>
              </motion.div>

              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                className="lg:col-span-7"
              >
                <figure>
                  <div className="aspect-[16/11] overflow-hidden bg-[#E8DFCE] shadow-[0_24px_60px_-20px_rgba(17,33,26,0.24)]">
                    <SafeImage
                      src={whoWeArePhoto}
                      alt={whoWeAre.imageAltText || whoWeAre.heading || 'AMBOSELI MANJARO'}
                      fallbackTitle={whoWeAre.heading || 'AMBOSELI MANJARO'}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  {whoWeAre.imageCaption && (
                    <figcaption className="mt-3 text-xs font-serif italic text-[#6C523B] lg:text-right">
                      {whoWeAre.imageCaption}
                    </figcaption>
                  )}
                </figure>
              </motion.div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">
              <div className="lg:col-span-5">
                <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-3.5">
                  {whoWeAre.kicker || 'AMBOSELI MANJARO'}
                </p>
                <h2 className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.02em] text-balance">
                  {whoWeAre.heading || 'WHO WE ARE'}
                </h2>
              </div>
              <div className="lg:col-span-7 lg:pl-8 lg:border-l lg:border-[#1D201D]/12">
                <p className="text-xl md:text-2xl text-[#1D201D]/88 leading-[1.6] max-w-2xl mb-5">
                  {whoWeAre.body ||
                    "Amboseli Manjaro is a game lodge and camping site inside Amboseli National Park, just 3 km from the park's main gate."}
                </p>
                <p className="font-serif italic text-xl md:text-2xl text-[#6C523B] mb-7">
                  {whoWeAre.supportingLine || 'A place within the park, with Kilimanjaro in view.'}
                </p>
                {whoWeAre.ctaLabel && (
                  <Link
                    to={whoWeAre.ctaTo || '/about'}
                    className="inline-flex items-center gap-3 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B] transition-colors group"
                  >
                    <span>{whoWeAre.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* SECTION C: Editorial Value Positioning Statement */}
      <section
        aria-labelledby="greater-value-heading"
        className="py-14 md:py-18 bg-[#EFEAE0] border-b border-[#1D201D]/10"
      >
        <div className="max-w-4xl mx-auto px-6 md:px-12 text-center space-y-3">
          <div className="w-12 h-px bg-[#C5A267] mx-auto mb-5" aria-hidden="true" />
          <h2
            id="greater-value-heading"
            className="font-serif font-normal text-2xl md:text-4xl text-[#1B3328] tracking-[0.04em] uppercase text-balance"
          >
            MORE AMBOSELI. GREATER VALUE.
          </h2>
          <p className="font-serif italic text-lg md:text-xl text-[#6C523B] leading-relaxed max-w-2xl mx-auto">
            A high-value stay, thoughtfully priced to make more of your Amboseli safari.
          </p>
        </div>
      </section>

      {/* SECTION 2: WHY STAY AT AMBOSELI MANJARO? — Alternating Editorial Rows & Compact Wildlife Ledger */}
      <section id="why-stay" className="py-24 md:py-32 bg-[#F6F3EC] border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end mb-14 md:mb-16">
            <div className="lg:col-span-7">
              <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-3">
                {whyStay.kicker || 'AMBOSELI MANJARO'}
              </p>
              <h2 className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.02em] text-balance">
                {whyStay.heading || 'WHY STAY AT AMBOSELI MANJARO?'}
              </h2>
            </div>
            {whyStay.intro && (
              <div className="lg:col-span-5">
                <p className="text-base md:text-lg text-[#1D201D]/78 leading-[1.65]">
                  {whyStay.intro}
                </p>
              </div>
            )}
          </div>

          {/* Alternating Image & Text Attractions (text left / photo right, alternating cleanly) */}
          <div className="divide-y divide-[#1D201D]/12 border-t border-b border-[#1D201D]/12">
            {whyStay.attractions.map((attraction, idx) => {
              const attractionImg = sanitizeMediaUrl(attraction.imageUrl);
              const photoFirst = idx % 2 === 1;

              return (
                <div
                  key={attraction.id || idx}
                  className="py-12 md:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center"
                >
                  {attractionImg ? (
                    <>
                      <div
                        className={`lg:col-span-5 ${
                          photoFirst ? 'lg:order-2 lg:pl-4' : 'lg:order-1 lg:pr-4'
                        }`}
                      >
                        <div className="flex items-baseline gap-4 mb-3.5">
                          <span className="font-mono text-xs text-[#6C523B] tabular-nums">
                            0{idx + 1}
                          </span>
                          <h3 className="font-serif font-normal text-2xl md:text-4xl text-[#1B3328] leading-[1.12] tracking-[0.015em] text-balance">
                            {attraction.title}
                          </h3>
                        </div>
                        <p className="text-base md:text-lg text-[#1D201D]/80 leading-[1.7] pl-8 max-w-xl">
                          {attraction.description}
                        </p>
                      </div>

                      <div
                        className={`lg:col-span-7 ${
                          photoFirst ? 'lg:order-1' : 'lg:order-2'
                        }`}
                      >
                        <figure>
                          <div className="aspect-[16/10] overflow-hidden bg-[#E8DFCE] shadow-[0_20px_50px_-18px_rgba(17,33,26,0.22)]">
                            <SafeImage
                              src={attractionImg}
                              alt={attraction.imageAltText || attraction.title}
                              fallbackTitle={attraction.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          {attraction.imageCaption && (
                            <figcaption className="mt-2.5 text-xs font-serif italic text-[#6C523B]">
                              {attraction.imageCaption}
                            </figcaption>
                          )}
                        </figure>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="lg:col-span-6 flex items-baseline gap-4">
                        <span className="font-mono text-xs text-[#6C523B] tabular-nums">
                          0{idx + 1}
                        </span>
                        <h3 className="font-serif font-normal text-2xl md:text-3xl text-[#1B3328] leading-[1.15] tracking-[0.015em]">
                          {attraction.title}
                        </h3>
                      </div>
                      <div className="lg:col-span-6">
                        <p className="text-base md:text-lg text-[#1D201D]/80 leading-[1.7] max-w-2xl">
                          {attraction.description}
                        </p>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* Compact Special Wildlife Around Camp Display */}
          {publishedWildlife.length > 0 && (
            <div className="pt-16 md:pt-20">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
                <div className="max-w-2xl">
                  <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-2.5">
                    {whyStay.wildlifeKicker || 'SPECIAL SIGHTINGS AROUND CAMP'}
                  </p>
                  <h3 className="font-serif font-normal text-2xl md:text-4xl text-[#1B3328] leading-[1.1] tracking-[0.015em] mb-3 text-balance">
                    {whyStay.wildlifeHeading || 'Less-Seen Wildlife Around Camp'}
                  </h3>
                  <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.65]">
                    {whyStay.wildlifeIntro ||
                      'Around 70% chance of spotting at least one of these special animals during your stay:'}
                  </p>
                </div>
                <Link
                  to="/our-camp"
                  className="inline-flex items-center gap-2.5 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-medium hover:text-[#6C523B] transition-colors whitespace-nowrap shrink-0 group"
                >
                  <span>{whyStay.wildlifeCtaLabel || 'Explore Our Camp'}</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-x-8 gap-y-10">
                {publishedWildlife.map((animal, idx) => {
                  const animalPhoto = sanitizeMediaUrl(animal.imageUrl);
                  return (
                    <article
                      key={animal.id}
                      className="border-t border-[#1D201D]/15 pt-5 flex flex-col"
                    >
                      {animalPhoto && (
                        <figure className="mb-4">
                          <div className="aspect-[4/3] overflow-hidden bg-[#E8DFCE]">
                            <SafeImage
                              src={animalPhoto}
                              alt={animal.altText || animal.name}
                              fallbackTitle={animal.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          {animal.caption && (
                            <figcaption className="pt-2 text-[11px] font-serif italic text-[#6C523B]">
                              {animal.caption}
                            </figcaption>
                          )}
                        </figure>
                      )}
                      <span className="font-mono text-xs text-[#6C523B] tabular-nums mb-2">
                        {idx < 9 ? `0${idx + 1}` : `${idx + 1}`}
                      </span>
                      <h4 className="font-serif text-xl text-[#1B3328] leading-snug mb-2">
                        {animal.name}
                      </h4>
                      {animal.description && (
                        <p className="text-xs text-[#1D201D]/75 leading-relaxed">
                          {animal.description}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 3. Mount Kilimanjaro From Camp — Centred Photograph Statement + Floating Text Panel */}
      <section id="welcome-section" className="py-24 md:py-36 bg-[#FAF8F3]">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-3xl mx-auto text-center mb-10 md:mb-14"
          >
            <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-4">
              {welcome.kicker || 'INSIDE AMBOSELI NATIONAL PARK · 3 KM FROM THE PARK MAIN GATE'}
            </p>
            <h2 className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.02em] text-balance">
              {welcome.title || 'MOUNT KILIMANJARO, FROM THE CAMP'}
            </h2>
          </motion.div>

          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-5xl mx-auto"
          >
            {welcomeGallery.length > 1 ? (
              <div className="shadow-[0_28px_64px_-22px_rgba(17,33,26,0.28)]">
                <PremiumPhotoGallery
                  images={welcomeGallery}
                  title={welcome.title || 'MOUNT KILIMANJARO, FROM THE CAMP'}
                  categoryLabel="AMBOSELI MANJARO"
                  aspectClass="aspect-[16/10]"
                  showThumbnails={false}
                />
              </div>
            ) : (
              <figure>
                <div className="overflow-hidden bg-[#E8DFCE] shadow-[0_28px_64px_-22px_rgba(17,33,26,0.28)]">
                  <SafeImage
                    src={welcomeVisualUrl}
                    alt={welcome.imageAltText || 'AMBOSELI MANJARO'}
                    fallbackTitle="AMBOSELI MANJARO"
                    className="w-full h-auto min-h-[280px] max-h-[72vh] object-cover block"
                  />
                </div>
                {(welcome.imageCaption || welcomeIsIllustrative) && (
                  <figcaption className="mt-3 text-center text-xs font-serif italic text-[#6C523B]">
                    {welcome.imageCaption ||
                      'Illustrative Amboseli landscape · Replace with camp photo in Management Portal.'}
                  </figcaption>
                )}
              </figure>
            )}

            {/* Elevated Floating Description Panel */}
            <div className="relative z-10 max-w-2xl mx-auto mt-6 md:-mt-14 bg-[#FAF8F3]/95 backdrop-blur-xs px-6 py-7 sm:px-10 md:px-12 md:py-9 shadow-[0_22px_52px_-18px_rgba(17,33,26,0.18)] text-center">
              <p className="text-base md:text-xl text-[#1D201D]/85 leading-[1.7] mb-6">
                {welcome.body || 'Mount Kilimanjaro is in full view from within the camp.'}
              </p>
              <Link
                to="/about"
                className="inline-flex items-center gap-3 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B] transition-colors group"
              >
                <span>{welcome.ctaLabel || 'About Manjaro Wildlife Eco Camp'}</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 4. Featured Accommodation */}
      <section className="py-24 md:py-32 bg-[#EFEAE0] border-t border-b border-[#1D201D]/8">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
            <div>
              <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-3">
                {pageCopy.homeAccommodationEyebrow || 'Accommodation'}
              </p>
              <h2 className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.015em] text-balance">
                {pageCopy.homeAccommodationHeading || 'Game Lodge & Camping Site'}
              </h2>
            </div>
            <Link
              to="/accommodation"
              className="inline-flex items-center gap-2.5 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-medium hover:text-[#6C523B] transition-colors whitespace-nowrap shrink-0 group"
            >
              <span>View Accommodation</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>

          {featuredAccommodations.length === 1 ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-0 items-center">
              <div className="lg:col-span-7 overflow-hidden bg-[#E8E1D3] aspect-[16/10] shadow-[0_24px_60px_-20px_rgba(17,33,26,0.22)]">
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
              <div className="lg:col-span-5 lg:-ml-14 relative z-10 bg-[#FAF8F3]/95 backdrop-blur-xs p-8 md:p-11 shadow-[0_22px_52px_-18px_rgba(17,33,26,0.18)]">
                <div className="flex items-center gap-2 text-xs text-[#6C523B] mb-3 tabular-nums">
                  <span>Up to {featuredAccommodations[0].capacityAdults} Adults</span>
                  {featuredAccommodations[0].capacityChildren > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{featuredAccommodations[0].capacityChildren} Children</span>
                    </>
                  )}
                  {featuredAccommodations[0].priceDisplay && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{featuredAccommodations[0].priceDisplay}</span>
                    </>
                  )}
                </div>
                <h3 className="font-serif text-2xl md:text-3xl text-[#1B3328] mb-3">
                  {featuredAccommodations[0].name}
                </h3>
                <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.7] mb-7">
                  {featuredAccommodations[0].description}
                </p>
                <Link
                  to={`/contact?suite=${encodeURIComponent(featuredAccommodations[0].name)}`}
                  className="inline-flex items-center gap-2 text-xs tracking-[0.16em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B]"
                >
                  <span>Check Availability</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ) : featuredAccommodations.length > 0 ? (
            <div
              className={`grid grid-cols-1 ${
                featuredAccommodations.length === 2
                  ? 'md:grid-cols-2 gap-12'
                  : 'md:grid-cols-3 gap-10'
              }`}
            >
              {featuredAccommodations.map((suite) => (
                <article key={suite.id} className="group flex flex-col">
                  <div className="aspect-[4/3] overflow-hidden bg-[#E8E1D3] mb-5 shadow-[0_16px_40px_-18px_rgba(17,33,26,0.2)]">
                    <SafeImage
                      src={
                        suite.imageUrls?.[0] ||
                        ownerUploadedCampPhoto ||
                        CAMP_ASSETS.luxuryTent
                      }
                      alt={suite.name}
                      fallbackTitle={suite.name}
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[#6C523B] mb-2 tabular-nums">
                    <span>Up to {suite.capacityAdults} Adults</span>
                    {suite.capacityChildren > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{suite.capacityChildren} Children</span>
                      </>
                    )}
                    {suite.priceDisplay && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{suite.priceDisplay}</span>
                      </>
                    )}
                  </div>
                  <h3 className="font-serif text-2xl text-[#1B3328] mb-2">{suite.name}</h3>
                  <p className="text-sm text-[#1D201D]/75 leading-relaxed line-clamp-3 mb-5">
                    {suite.description}
                  </p>
                  <Link
                    to={`/contact?suite=${encodeURIComponent(suite.name)}`}
                    className="mt-auto inline-flex items-center gap-2 text-xs tracking-[0.16em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B]"
                  >
                    <span>Check Availability</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </article>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-0 items-center">
              <div className="lg:col-span-7 aspect-[16/10] overflow-hidden bg-[#E8E1D3] shadow-[0_24px_60px_-20px_rgba(17,33,26,0.22)]">
                <SafeImage
                  src={ownerUploadedCampPhoto || CAMP_ASSETS.luxuryTent}
                  alt="AMBOSELI MANJARO accommodation inside Amboseli National Park"
                  fallbackTitle="AMBOSELI MANJARO Accommodation"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="lg:col-span-5 lg:-ml-14 relative z-10 bg-[#FAF8F3]/95 backdrop-blur-xs p-8 md:p-12 shadow-[0_22px_52px_-18px_rgba(17,33,26,0.18)] flex flex-col justify-center">
                <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B] mb-3">
                  AMBOSELI MANJARO
                </p>
                <h3 className="font-serif font-normal text-2xl md:text-3xl text-[#1B3328] leading-[1.15] mb-4">
                  {pageCopy.homeAccommodationEmptyTitle || 'Stay Inside Amboseli National Park'}
                </h3>
                <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.7] mb-7">
                  {pageCopy.homeAccommodationEmptyBody ||
                    'Lodge rooms and camping grounds inside Amboseli National Park, just 3 km from the park gate, with direct views of Mount Kilimanjaro from within the camp.'}
                </p>
                <div className="flex flex-wrap gap-4">
                  <Link
                    to="/contact"
                    className="px-6 py-3 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors whitespace-nowrap"
                  >
                    Book Your Stay
                  </Link>
                  <Link
                    to="/accommodation"
                    className="px-6 py-3 border border-[#1B3328]/30 text-[#1B3328] text-xs tracking-[0.16em] uppercase hover:border-[#1B3328] transition-colors whitespace-nowrap"
                  >
                    View Accommodation
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 5. Confirmed Safari Experiences (shown when published in Admin) */}
      {verifiedExperiences.length > 0 && (
        <section className="py-24 md:py-32 bg-[#F6F3EC]">
          <div className="max-w-[1440px] mx-auto px-6 md:px-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
              <div className="max-w-2xl">
                <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-3">
                  OUR CAMP · EXPERIENCES
                </p>
                <h2 className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.02em] text-balance">
                  Experiences Around Amboseli
                </h2>
              </div>
              <Link
                to="/our-camp"
                className="inline-flex items-center gap-2.5 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-medium hover:text-[#6C523B] transition-colors whitespace-nowrap shrink-0 group"
              >
                <span>Explore Our Camp</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
              {verifiedExperiences.map((exp, idx) => {
                const expImg = exp.imageUrl || CAMP_ASSETS.acaciaKilimanjaro;
                const expIllustrative = isIllustrativeWildlifeAssetUrl(expImg);
                return (
                  <article
                    key={exp.id}
                    className={`group border-t border-[#1D201D]/15 pt-6 ${
                      idx === 1 ? 'md:mt-8' : ''
                    }`}
                  >
                    <div className="aspect-[4/3] overflow-hidden bg-[#E8DFCE] mb-5 relative shadow-[0_14px_36px_-16px_rgba(17,33,26,0.2)]">
                      <SafeImage
                        src={expImg}
                        alt={exp.title}
                        fallbackTitle={exp.title}
                        className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                      />
                    </div>
                    <div className="text-xs text-[#6C523B] mb-2">
                      <span>{exp.category}</span>
                      {exp.duration && (
                        <>
                          <span aria-hidden="true" className="mx-2">
                            ·
                          </span>
                          <span>{exp.duration}</span>
                        </>
                      )}
                      {expIllustrative && (
                        <>
                          <span aria-hidden="true" className="mx-2">
                            ·
                          </span>
                          <span>Illustrative wildlife</span>
                        </>
                      )}
                    </div>
                    <h3 className="font-serif text-2xl text-[#1B3328] mb-2">{exp.title}</h3>
                    <p className="text-sm text-[#1D201D]/75 leading-relaxed line-clamp-3">
                      {exp.summary || exp.description}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 6. Floating Photographic Gallery */}
      <FloatingGallerySection
        items={gallery}
        eyebrow={pageCopy.homeGalleryEyebrow}
        heading={pageCopy.homeGalleryHeading}
      />

      {/* 7A. Viewing Deck & Dining Showcase — Photograph Left + Floating Editorial Text Panel Right */}
      <section className="py-24 md:py-32 bg-[#FAF8F3]">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-0 items-center">
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-7 overflow-hidden bg-[#E8DFCE] aspect-[16/11] shadow-[0_24px_60px_-20px_rgba(17,33,26,0.24)]"
            >
              <SafeImage
                src={viewingDeckPhotoUrl}
                alt={
                  dining.heroImageAltText ||
                  'Amboseli Manjaro viewing deck overlooking Mount Kilimanjaro at dusk'
                }
                fallbackTitle={dining.headline || 'EVENINGS AT THE VIEWING DECK'}
                className="w-full h-full object-cover"
              />
            </motion.div>

            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.7, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-5 lg:-ml-14 relative z-10 bg-[#FAF8F3]/95 backdrop-blur-xs p-8 sm:p-10 lg:p-12 shadow-[0_22px_52px_-18px_rgba(17,33,26,0.18)]"
            >
              <div className="flex items-center gap-2 text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-4">
                <Utensils className="w-3.5 h-3.5" aria-hidden="true" />
                <span>VIEWING DECK &amp; DINING</span>
              </div>
              <h2 className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.02em] text-balance mb-5">
                {dining.headline || 'EVENINGS AT THE VIEWING DECK'}
              </h2>
              <p className="text-base md:text-lg text-[#1D201D]/80 leading-[1.7] mb-8 max-w-xl">
                {dining.intro || 'Watch the sun set over Amboseli, with Mount Kilimanjaro in sight.'}
              </p>
              <Link
                to="/dining"
                className="inline-flex items-center gap-2.5 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B] transition-colors group"
              >
                <span>Viewing Deck &amp; Dining</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </Link>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 7B. Our Location Showcase — Alternating Text Left + Wide Natural-Proportion Photograph Right */}
      <section className="py-24 md:py-32 bg-[#F6F3EC] border-t border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
            <div className="lg:col-span-5 flex flex-col justify-center">
              <div className="flex items-center gap-2 text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-4">
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{pageCopy.homeLocationEyebrow || 'OUR LOCATION'}</span>
              </div>
              <h2 className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.02em] text-balance mb-5">
                {pageCopy.homeLocationHeading || 'Inside Amboseli National Park'}
              </h2>
              <p className="text-base md:text-lg text-[#1D201D]/80 leading-[1.7] mb-8 max-w-xl">
                {location.regionDescription}
              </p>
              <div>
                <Link
                  to="/location"
                  className="inline-flex items-center gap-2.5 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B] transition-colors group"
                >
                  <span>Location &amp; Directions</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7">
              <figure>
                <div className="aspect-[16/10] overflow-hidden bg-[#E8DFCE] shadow-[0_22px_54px_-18px_rgba(17,33,26,0.22)]">
                  <SafeImage
                    src={locationHomePhoto}
                    alt={location.homeImageAltText || 'Inside Amboseli National Park'}
                    fallbackTitle="Inside Amboseli National Park"
                    className="w-full h-full object-cover"
                  />
                </div>
                {(location.homeImageCaption ||
                  locationHomePhoto === CAMP_ASSETS.acaciaKilimanjaro) && (
                  <figcaption className="mt-3 text-xs font-serif italic text-[#6C523B]">
                    {location.homeImageCaption ||
                      'Illustrative Amboseli landscape · Replace with camp view in Management Portal.'}
                  </figcaption>
                )}
              </figure>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Guest Reviews */}
      <GuestReviewsSection mode="compact" />

      {/* 9. Our Community */}
      <CommunitySection mode="compact" />

      {/* 10. Careers at Amboseli Manjaro */}
      <CareersSection mode="compact" />

      {/* 11. Booking Enquiry Call to Action */}
      <section className="py-24 md:py-32 bg-[#1B3328] text-[#F6F3EC]">
        <div className="max-w-4xl mx-auto px-6 text-center">
          <div className="w-14 h-px bg-[#C5A267]/50 mx-auto mb-7" aria-hidden="true" />
          <p className="text-xs font-medium tracking-[0.26em] uppercase text-[#C5A267] mb-4">
            {pageCopy.homeCtaEyebrow || 'AMBOSELI MANJARO – GAME LODGE & CAMPING SITE'}
          </p>
          <h2 className="font-serif font-normal text-3xl md:text-5xl text-[#F6F3EC] leading-[1.1] tracking-[0.015em] mb-5 text-balance">
            {pageCopy.homeCtaHeading || 'Plan Your Stay at Amboseli Manjaro'}
          </h2>
          <p className="text-sm md:text-base text-[#E8DFCE]/85 leading-[1.7] max-w-2xl mx-auto mb-10">
            {pageCopy.homeCtaBody ||
              'Inside Amboseli National Park, 3 km from the park main gate. Send your preferred travel dates to enquire directly.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              to="/contact"
              className="inline-flex items-center justify-center px-8 py-4 bg-[#C5A267] text-[#11211A] text-xs font-semibold tracking-[0.2em] uppercase hover:bg-[#D7B882] transition-colors whitespace-nowrap"
            >
              {pageCopy.homeCtaButtonLabel || 'Book Your Stay'}
            </Link>
            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 px-8 py-4 border border-[#C5A267]/60 text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#C5A267] hover:text-[#11211A] transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>Enquire via WhatsApp</span>
              </a>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
