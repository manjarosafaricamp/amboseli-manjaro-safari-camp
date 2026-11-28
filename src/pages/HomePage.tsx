import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  MapPin,
  MessageCircle,
  Utensils,
} from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { CAMP_ASSETS, isIllustrativeWildlifeAssetUrl } from '../lib/defaults';
import { sanitizeMediaUrl } from '../lib/firebase';
import { mergeUniquePhotoUrls } from '../lib/imageUpload';
import { parseVideoSource } from '../lib/mediaUrls';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import { SafeImage } from '../components/SafeImage';
import { FloatingGallerySection } from '../components/FloatingGallerySection';
import { PremiumPhotoGallery } from '../components/PremiumPhotoGallery';

export const HomePage: React.FC = () => {
  const {
    hero,
    welcome,
    dining,
    location,
    contact,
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
        // Fall back gracefully to hero fallback photo if mobile low-power mode or policy blocks autoplay
        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          setVideoFailed(true);
        }
      });
    }
  }, [showVideo, parsedHeroVideo]);

  const ownerUploadedCampPhoto = useMemo(() => {
    const campImage = gallery.find(
      (item) =>
        !item.id.startsWith('default-') &&
        item.published &&
        item.mediaType === 'image' &&
        (item.category === 'Accommodation' ||
          item.category === 'Camp Environment' ||
          item.category === 'Dining')
    );
    return campImage?.url || '';
  }, [gallery]);

  const selectedHeroPhotoUrl =
    sanitizeMediaUrl(hero.fallbackImageUrl) ||
    ownerUploadedCampPhoto ||
    CAMP_ASSETS.luxuryTent;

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
      mergeUniquePhotoUrls(
        welcomeVisualUrl ? [welcomeVisualUrl] : [],
        welcome.imageUrls || []
      ),
    [welcomeVisualUrl, welcome.imageUrls]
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
  const isUploadedHeroPhoto =
    !showVideo &&
    Boolean(activeHeroPhotoUrl) &&
    !activeHeroPhotoUrl.startsWith('/src/assets/');

  return (
    <div className="bg-[#F6F3EC] text-[#1D201D]">
      {/* 1. Full-Screen Luxury Hero — Owner-Controlled Photograph & Responsive Framing */}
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
                title={hero.headline || 'Amboseli Manjaro Safari Camp'}
                allow="autoplay; fullscreen; picture-in-picture"
                onError={() => setVideoFailed(true)}
                className="w-full h-full border-0 pointer-events-none scale-110"
              />
            ) : (
              <>
                <SafeImage
                  src={selectedHeroPhotoUrl}
                  alt={
                    hero.heroPhotoLabel ||
                    'Amboseli Manjaro Safari Camp in Amboseli, Kenya'
                  }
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
                  alt={
                    hero.heroPhotoLabel ||
                    'Amboseli Manjaro Safari Camp in Amboseli, Kenya'
                  }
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
              alt={
                hero.heroPhotoLabel ||
                'Amboseli Manjaro Safari Camp in Amboseli, Kenya'
              }
              loading="eager"
              fetchPriority="high"
              style={heroFocalStyle}
              className={`hero-focal-image w-full h-full object-cover ${
                isUploadedHeroPhoto ? 'hero-uploaded-photo' : ''
              }`}
            />
          )}
          <div
            className={`absolute inset-0 ${
              showVideo
                ? 'bg-gradient-to-t from-[#11211A]/92 via-[#11211A]/48 to-[#11211A]/58'
                : 'bg-gradient-to-t from-[#11211A]/88 via-[#11211A]/38 to-[#11211A]/48'
            }`}
          />
          {isUploadedHeroPhoto && (
            <div className="absolute inset-0 shadow-[inset_0_0_80px_rgba(17,33,26,0.28)] pointer-events-none" />
          )}
        </div>

        {!showVideo && heroSlideUrls.length > 1 && (
          <div className="absolute right-6 md:right-12 bottom-6 md:bottom-8 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setActiveHeroSlide((prev) => (prev - 1 + heroSlideUrls.length) % heroSlideUrls.length)
              }
              aria-label="Previous hero photograph"
              className="w-9 h-9 border border-[#F6F3EC]/30 bg-[#11211A]/55 text-[#F6F3EC] flex items-center justify-center hover:border-[#C5A267] hover:text-[#C5A267] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 text-[11px] font-mono text-[#E8DFCE]/85 tabular-nums">
              {activeHeroSlide + 1} / {heroSlideUrls.length}
            </span>
            <button
              type="button"
              onClick={() => setActiveHeroSlide((prev) => (prev + 1) % heroSlideUrls.length)}
              aria-label="Next hero photograph"
              className="w-9 h-9 border border-[#F6F3EC]/30 bg-[#11211A]/55 text-[#F6F3EC] flex items-center justify-center hover:border-[#C5A267] hover:text-[#C5A267] transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="relative z-10 w-full max-w-[1440px] mx-auto px-6 md:px-12 pb-16 md:pb-24 pt-32">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-4xl"
          >
            <p className="text-xs md:text-sm tracking-[0.26em] uppercase text-[#C5A267] mb-4">
              Amboseli Manjaro Safari Camp · Amboseli, Kenya
            </p>
            <h1 className="font-serif text-[clamp(2.45rem,5.2vw,4.65rem)] leading-[1.05] tracking-[0.015em] text-[#F6F3EC] text-balance mb-5">
              {hero.headline || 'Discover Luxury in the Heart of Amboseli'}
            </h1>
            <p className="font-serif italic text-lg md:text-2xl text-[#E8DFCE] leading-relaxed max-w-2xl mb-4">
              {hero.subheadline ||
                'Experience exceptional safari hospitality, beautiful accommodation and the remarkable landscapes of Amboseli, Kenya, at Amboseli Manjaro Safari Camp.'}
            </p>
            <p className="text-xs md:text-sm tracking-[0.24em] uppercase text-[#C5A267]/95 mb-9">
              {hero.tagline || 'Where Luxury Meets the Wild.'}
            </p>

            <div className="flex flex-wrap items-center gap-3.5 md:gap-5">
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
                <span>{hero.tertiaryCtaLabel || 'Discover Safari Experiences'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3.5 bg-[#1B3328]/90 border border-[#C5A267]/45 text-[#F6F3EC] text-xs font-medium tracking-[0.16em] uppercase hover:bg-[#1B3328] hover:border-[#C5A267] transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="w-4 h-4 text-[#C5A267]" aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
              )}
            </div>

            {heroIsIllustrative && !showVideo && (
              <p className="mt-5 text-[11px] tracking-wide text-[#E8DFCE]/65">
                Illustrative Amboseli landscape imagery · Replace anytime with your camp photo in Management Portal.
              </p>
            )}
          </motion.div>
        </div>
      </section>

      {/* 2. Welcome & Introduction to the Camp */}
      <section id="welcome-section" className="py-24 md:py-32 bg-[#FAF8F3]">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-stretch">
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 flex flex-col justify-center"
            >
              <p className="text-xs tracking-[0.22em] uppercase text-[#6C523B] mb-4">
                {welcome.kicker}
              </p>
              <h2 className="font-serif text-3xl md:text-5xl text-[#1B3328] leading-[1.12] text-balance mb-6">
                {welcome.title}
              </h2>
              <p className="text-base md:text-lg text-[#1D201D]/80 leading-relaxed mb-8 max-w-xl">
                {welcome.body}
              </p>
              <p className="font-serif italic text-xl text-[#6C523B] border-t border-b border-[#1D201D]/12 py-5 mb-8 max-w-xl">
                “{welcome.highlightQuote}”
              </p>
              <div>
                <Link
                  to="/about"
                  className="inline-flex items-center gap-3 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B] transition-colors group"
                >
                  <span>Discover Our Story</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Link>
              </div>
            </motion.div>

            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6"
            >
              {welcomeGallery.length > 1 ? (
                <PremiumPhotoGallery
                  images={welcomeGallery}
                  title={welcome.title}
                  categoryLabel="Amboseli Manjaro Safari Camp"
                  aspectClass="h-[420px] lg:h-full min-h-[480px]"
                  showThumbnails={false}
                  className="h-full"
                />
              ) : (
                <div className="h-[420px] lg:h-full min-h-[480px] overflow-hidden bg-[#E8DFCE]">
                  <SafeImage
                    src={welcomeVisualUrl}
                    alt="Amboseli Manjaro Safari Camp veranda sanctuary"
                    fallbackTitle="Amboseli Manjaro Safari Camp"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </motion.div>
          </div>
        </div>
      </section>

      {/* 3. Featured Accommodation */}
      <section className="py-24 md:py-32 bg-[#EFEAE0] border-t border-b border-[#1D201D]/8">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
            <div>
              <p className="text-xs tracking-[0.22em] uppercase text-[#6C523B] mb-3">
                Private Safari Accommodation
              </p>
              <h2 className="font-serif text-3xl md:text-5xl text-[#1B3328] text-balance">
                Suites Crafted for Quiet Luxury
              </h2>
            </div>
            <Link
              to="/accommodation"
              className="inline-flex items-center gap-2.5 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-medium hover:text-[#6C523B] transition-colors whitespace-nowrap shrink-0"
            >
              <span>View Accommodation</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {featuredAccommodations.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
              {featuredAccommodations.map((suite) => (
                <article key={suite.id} className="group flex flex-col">
                  <div className="aspect-[4/3] overflow-hidden bg-[#E8E1D3] mb-5">
                    <SafeImage
                      src={suite.imageUrls?.[0] || ownerUploadedCampPhoto || CAMP_ASSETS.luxuryTent}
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
                    <span>Enquire Availability</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </article>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch bg-[#FAF8F3] border border-[#1D201D]/10">
              <div className="lg:col-span-7 min-h-[340px] overflow-hidden">
                <SafeImage
                  src={ownerUploadedCampPhoto || CAMP_ASSETS.luxuryTent}
                  alt="Amboseli Manjaro Safari Camp private accommodation"
                  fallbackTitle="Amboseli Manjaro Suites"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="lg:col-span-5 p-8 md:p-12 flex flex-col justify-center">
                <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B] mb-3">
                  Amboseli Manjaro Safari Camp
                </p>
                <h3 className="font-serif text-2xl md:text-3xl text-[#1B3328] mb-4">
                  Refined Accommodation Overlooking the Plains
                </h3>
                <p className="text-sm text-[#1D201D]/75 leading-relaxed mb-6">
                  Thoughtfully appointed canvas suites with en-suite comforts, shaded private
                  verandas, and tranquil vistas across Amboseli. Contact us directly for suite
                  details and seasonal availability.
                </p>
                <div className="flex flex-wrap gap-4">
                  <Link
                    to="/contact"
                    className="px-6 py-3 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors"
                  >
                    Book Your Stay
                  </Link>
                  <Link
                    to="/accommodation"
                    className="px-6 py-3 border border-[#1B3328]/30 text-[#1B3328] text-xs tracking-[0.16em] uppercase hover:border-[#1B3328] transition-colors"
                  >
                    View Accommodation
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 4. Our Camp: Facilities & Safari Experiences */}
      <section className="py-24 md:py-32 bg-[#F6F3EC]">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
            <div className="max-w-2xl">
              <p className="text-xs tracking-[0.22em] uppercase text-[#6C523B] mb-3">
                Our Camp · Safari Experiences &amp; Hospitality
              </p>
              <h2 className="font-serif text-3xl md:text-5xl text-[#1B3328] text-balance">
                Discover Safari Experiences in Amboseli
              </h2>
            </div>
            <Link
              to="/our-camp"
              className="inline-flex items-center gap-2.5 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-medium hover:text-[#6C523B] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Explore Our Camp</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {verifiedExperiences.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
              {verifiedExperiences.map((exp) => {
                const expImg = exp.imageUrl || CAMP_ASSETS.lionessDusk;
                const expIllustrative = isIllustrativeWildlifeAssetUrl(expImg);
                return (
                  <article key={exp.id} className="group border-t border-[#1D201D]/15 pt-6">
                    <div className="aspect-[4/3] overflow-hidden bg-[#E8DFCE] mb-5 relative">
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
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-5">
                <div className="aspect-[3/4] lg:min-h-[420px] overflow-hidden bg-[#E8DFCE]">
                  <SafeImage
                    src={CAMP_ASSETS.lionessDusk}
                    alt="Illustrative African wildlife scene in Amboseli grasslands"
                    fallbackTitle="Amboseli Safari Experiences"
                    className="w-full h-full object-cover"
                  />
                </div>
                <p className="mt-2.5 text-[11px] text-[#6C523B]">
                  Illustrative safari wildlife imagery · Experiences tailored seasonally.
                </p>
              </div>
              <div className="lg:col-span-7 flex flex-col justify-center lg:pl-8">
                <Compass className="w-6 h-6 text-[#6C523B] mb-4 stroke-[1.5]" />
                <h3 className="font-serif text-3xl text-[#1B3328] mb-4">
                  Camp Comforts &amp; Guided Safari Experiences
                </h3>
                <p className="text-base text-[#1D201D]/80 leading-relaxed mb-8 max-w-xl">
                  Relax within serene camp grounds, enjoy warm open-air dining, and set out for
                  sunrise and golden-hour safari drives across the remarkable plains of Amboseli.
                </p>
                <div>
                  <Link
                    to="/our-camp"
                    className="inline-flex items-center gap-3 px-6 py-3 border border-[#1B3328] text-xs tracking-[0.16em] uppercase text-[#1B3328] hover:bg-[#1B3328] hover:text-[#F6F3EC] transition-colors"
                  >
                    <span>Explore Our Camp &amp; Experiences</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 5. Floating Photographic Gallery */}
      <FloatingGallerySection items={gallery} />

      {/* 6. Dining & Location Editorial Dual Showcase */}
      <section className="py-24 md:py-32 bg-[#FAF8F3]">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16">
          {/* Dining Intro */}
          <div className="flex flex-col">
            <div className="aspect-[4/3] overflow-hidden bg-[#E8DFCE] mb-7">
              <SafeImage
                src={dining.heroImageUrl}
                alt={dining.headline}
                fallbackTitle="Dining at Amboseli Manjaro"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex items-center gap-2 text-xs tracking-[0.2em] uppercase text-[#6C523B] mb-3">
              <Utensils className="w-3.5 h-3.5" />
              <span>Culinary Hospitality</span>
            </div>
            <h2 className="font-serif text-3xl text-[#1B3328] mb-3">{dining.headline}</h2>
            <p className="text-sm md:text-base text-[#1D201D]/75 leading-relaxed mb-6">
              {dining.intro}
            </p>
            <Link
              to="/dining"
              className="mt-auto inline-flex items-center gap-2.5 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B]"
            >
              <span>Discover Dining</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Location Intro */}
          <div className="flex flex-col">
            <div className="aspect-[4/3] overflow-hidden bg-[#E8DFCE] mb-2.5">
              <SafeImage
                src={CAMP_ASSETS.acaciaKilimanjaro}
                alt={location.regionName}
                fallbackTitle="Amboseli, Kenya"
                className="w-full h-full object-cover"
              />
            </div>
            <p className="text-[11px] text-[#6C523B] mb-5">
              Illustrative Amboseli landscape view toward Mount Kilimanjaro.
            </p>
            <div className="flex items-center gap-2 text-xs tracking-[0.2em] uppercase text-[#6C523B] mb-3">
              <MapPin className="w-3.5 h-3.5" />
              <span>{location.regionName}</span>
            </div>
            <h2 className="font-serif text-3xl text-[#1B3328] mb-3">
              Where Kilimanjaro Watches Over the Plains
            </h2>
            <p className="text-sm md:text-base text-[#1D201D]/75 leading-relaxed mb-6">
              {location.regionDescription}
            </p>
            <Link
              to="/location"
              className="mt-auto inline-flex items-center gap-2.5 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B]"
            >
              <span>Location &amp; Travel Information</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* 7. Booking Enquiry Call to Action */}
      <section className="py-20 md:py-28 bg-[#1B3328] text-[#F6F3EC]">
        <div className="max-w-4xl mx-auto px-6 text-center">
          <p className="text-xs tracking-[0.24em] uppercase text-[#C5A267] mb-4">
            Amboseli Manjaro Safari Camp · Where Luxury Meets the Wild.
          </p>
          <h2 className="font-serif text-3xl md:text-5xl text-[#F6F3EC] mb-5 text-balance">
            Begin Planning Your Stay in Amboseli
          </h2>
          <p className="text-sm md:text-base text-[#E8DFCE]/85 leading-relaxed max-w-2xl mx-auto mb-9">
            Share your preferred travel dates and stay requirements. Every enquiry is personally
            reviewed by Amboseli Manjaro Safari Camp management before availability and itinerary confirmation.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              to="/contact"
              className="inline-flex items-center justify-center px-8 py-4 bg-[#C5A267] text-[#11211A] text-xs font-semibold tracking-[0.2em] uppercase hover:bg-[#D7B882] transition-colors"
            >
              Book Your Stay
            </Link>
            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 px-8 py-4 border border-[#C5A267]/60 text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#C5A267] hover:text-[#11211A] transition-colors"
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
