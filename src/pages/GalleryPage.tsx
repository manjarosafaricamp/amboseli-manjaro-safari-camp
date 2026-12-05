import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Play } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { GALLERY_CATEGORIES, GalleryCategory } from '../types/cms';
import { isIllustrativeWildlifeAssetUrl } from '../lib/defaults';
import { SafeImage } from '../components/SafeImage';
import { LightboxModal } from '../components/LightboxModal';
import { PhotoDetailItem, PhotoDetailModal } from '../components/PhotoDetailModal';
import { parseVideoSource } from '../lib/mediaUrls';
import {
  FloatingReveal,
  FloatingWords,
  LUXURY_EASE,
  SCROLL_VIEWPORT,
} from '../components/FloatingText';

export const GalleryPage: React.FC = () => {
  const { gallery, pageCopy } = useCampData();
  const prefersReducedMotion = useReducedMotion();
  const [activeCategory, setActiveCategory] = useState<'All' | GalleryCategory>('All');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [detailIndex, setDetailIndex] = useState<number | null>(null);

  const publishedItems = useMemo(
    () => gallery.filter((item) => item.published),
    [gallery]
  );

  const filteredItems = useMemo(() => {
    if (activeCategory === 'All') return publishedItems;
    return publishedItems.filter((item) => item.category === activeCategory);
  }, [publishedItems, activeCategory]);

  const detailItems: PhotoDetailItem[] = useMemo(
    () =>
      filteredItems.map((item, idx) => {
        const isIllustrative = isIllustrativeWildlifeAssetUrl(item.url);
        return {
          id: item.id,
          title: item.title,
          category: isIllustrative ? `Illustrative · ${item.category}` : item.category,
          imageUrl: item.url,
          imageAlt: item.altText || item.title,
          description:
            item.caption ||
            "Photographed at Amboseli Manjaro inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate.",
          primaryAction: { label: 'Book Your Stay', to: '/contact' },
          onOpenFullscreen: () => {
            setDetailIndex(null);
            setLightboxIndex(idx);
          },
        };
      }),
    [filteredItems]
  );

  return (
    <div className="pt-16 md:pt-[72px] bg-[#F6F3EC] text-[#1D201D]">
      <section className="py-16 md:py-24 border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <FloatingReveal immediate delay={0}>
            <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-4">
              {pageCopy.galleryEyebrow}
            </p>
          </FloatingReveal>
          <FloatingWords
            as="h1"
            immediate
            delay={0.07}
            text={pageCopy.galleryHeadline}
            className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] max-w-3xl leading-[1.06] tracking-[0.02em] text-balance mb-5"
          />
          <div className="w-12 h-px bg-[#C5A267]/65 mb-5" aria-hidden="true" />
          <FloatingReveal immediate delay={0.16}>
            <p className="text-base md:text-lg text-[#1D201D]/80 max-w-2xl leading-[1.7] mb-9">
              {pageCopy.galleryIntro}
            </p>
          </FloatingReveal>

          {/* Interactive Category Filter Bar */}
          <FloatingReveal immediate delay={0.22}>
            <div
              role="tablist"
              aria-label="Gallery category filter"
              className="flex flex-wrap items-center gap-2"
            >
              {(['All', ...GALLERY_CATEGORIES] as const).map((cat) => {
                const selected = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => {
                      setActiveCategory(cat);
                      setLightboxIndex(null);
                      setDetailIndex(null);
                    }}
                    className={`px-4 py-2 rounded-lg border text-xs tracking-[0.12em] uppercase transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selected
                        ? 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]'
                        : 'bg-[#FAF8F3] text-[#1D201D]/75 border-[#1D201D]/12 hover:border-[#1B3328]/40 hover:text-[#1B3328]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </FloatingReveal>
        </div>
      </section>

      <section className="py-16 md:py-24">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          {filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-[#1D201D]/12 bg-white p-12 text-center shadow-[0_12px_32px_-20px_rgba(17,33,26,0.16)]">
              <p className="font-serif text-2xl text-[#1B3328] mb-2">
                No media published in {activeCategory} yet
              </p>
              <p className="text-sm text-[#1D201D]/70 mb-6">
                Browse the full camp gallery to view our latest camp, suite, and Amboseli
                landscape photographs.
              </p>
              <button
                type="button"
                onClick={() => setActiveCategory('All')}
                className="px-6 py-2.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase cursor-pointer"
              >
                View All Media
              </button>
            </div>
          ) : (
            <div className="columns-1 sm:columns-2 lg:columns-3 gap-7 space-y-7">
              {filteredItems.map((item, idx) => {
                const parsedVideo =
                  item.mediaType === 'video' ? parseVideoSource(item.url) : null;
                const isVideo = Boolean(
                  item.mediaType === 'video' && parsedVideo && parsedVideo.kind !== 'invalid'
                );
                const aspectClass =
                  item.aspectRatio === 'portrait'
                    ? 'aspect-[4/3] sm:aspect-[3/4]'
                    : item.aspectRatio === 'square'
                    ? 'aspect-[4/3] sm:aspect-square'
                    : 'aspect-[4/3]';
                const isIllustrative = isIllustrativeWildlifeAssetUrl(item.url);
                const categoryLabel = isIllustrative
                  ? `Illustrative · ${item.category}`
                  : item.category;

                const baseDelay = Math.min((idx % 3) * 0.06, 0.18);

                return (
                  <motion.figure
                    key={item.id}
                    initial={prefersReducedMotion ? false : 'hidden'}
                    whileInView="visible"
                    viewport={SCROLL_VIEWPORT}
                    variants={{
                      hidden: { opacity: 0, y: 20 },
                      visible: {
                        opacity: 1,
                        y: 0,
                        transition: {
                          duration: 0.65,
                          delay: baseDelay,
                          ease: LUXURY_EASE,
                        },
                      },
                    }}
                    className="break-inside-avoid group"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (isVideo) {
                          setLightboxIndex(idx);
                        } else {
                          setDetailIndex(idx);
                        }
                      }}
                      aria-label={`${item.title} — ${isVideo ? 'Play film' : 'Read More'}`}
                      className={`relative w-full text-left block rounded-2xl overflow-hidden bg-[#11211A] shadow-[0_18px_46px_-18px_rgba(17,33,26,0.28)] hover:shadow-[0_26px_60px_-16px_rgba(17,33,26,0.38)] transition-shadow duration-500 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A267] ${aspectClass}`}
                    >
                      {isVideo && parsedVideo ? (
                        <>
                          {parsedVideo.kind === 'embed' ? (
                            <div className="w-full h-full bg-[#11211A] flex flex-col items-center justify-center p-5 text-center">
                              <span className="text-[11px] uppercase tracking-[0.2em] text-[#C5A267]/90">
                                {parsedVideo.provider.toUpperCase()} Film
                              </span>
                            </div>
                          ) : (
                            <video
                              src={parsedVideo.src}
                              muted
                              playsInline
                              className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.045]"
                            />
                          )}
                          <div className="absolute inset-0 bg-[#11211A]/20 flex items-center justify-center pb-16">
                            <span className="w-12 h-12 rounded-full bg-[#F6F3EC]/92 text-[#1B3328] flex items-center justify-center shadow-lg transition-transform duration-300 group-hover:scale-110">
                              <Play className="w-5 h-5 ml-0.5" />
                            </span>
                          </div>
                        </>
                      ) : (
                        <SafeImage
                          src={item.url}
                          alt={item.altText || item.title}
                          fallbackTitle={item.title}
                          className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.045]"
                        />
                      )}

                      {/* Dark Bottom Scrim Overlay */}
                      <div
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1712]/95 via-[#0B1712]/55 via-45% to-[#0B1712]/10"
                        aria-hidden="true"
                      />

                      {/* Title, Caption Preview & READ MORE Inside Bottom of Photograph */}
                      <figcaption className="relative z-10 h-full w-full flex flex-col justify-end p-5 sm:p-6">
                        <div className="space-y-1.5 min-w-0">
                          <motion.span
                            variants={{
                              hidden: { opacity: 0, y: 12 },
                              visible: {
                                opacity: 1,
                                y: 0,
                                transition: {
                                  duration: 0.54,
                                  delay: baseDelay + 0.08,
                                  ease: LUXURY_EASE,
                                },
                              },
                            }}
                            className="block text-[10px] sm:text-[11px] uppercase tracking-[0.18em] text-[#C5A267] font-medium truncate"
                          >
                            {categoryLabel}
                          </motion.span>
                          <motion.h2
                            variants={{
                              hidden: { opacity: 0, y: 16 },
                              visible: {
                                opacity: 1,
                                y: 0,
                                transition: {
                                  duration: 0.6,
                                  delay: baseDelay + 0.14,
                                  ease: LUXURY_EASE,
                                },
                              },
                            }}
                            className="font-serif font-normal text-xl sm:text-2xl text-[#F6F3EC] leading-[1.15] line-clamp-2 drop-shadow-sm"
                          >
                            {item.title}
                          </motion.h2>
                          {item.caption && (
                            <motion.p
                              variants={{
                                hidden: { opacity: 0, y: 14 },
                                visible: {
                                  opacity: 1,
                                  y: 0,
                                  transition: {
                                    duration: 0.58,
                                    delay: baseDelay + 0.21,
                                    ease: LUXURY_EASE,
                                  },
                                },
                              }}
                              className="text-xs sm:text-[13px] text-[#E8DFCE]/90 leading-[1.55] line-clamp-2"
                            >
                              {item.caption}
                            </motion.p>
                          )}
                          <motion.div
                            variants={{
                              hidden: { opacity: 0, y: 10 },
                              visible: {
                                opacity: 1,
                                y: 0,
                                transition: {
                                  duration: 0.54,
                                  delay: baseDelay + 0.27,
                                  ease: LUXURY_EASE,
                                },
                              },
                            }}
                            className="pt-1 flex items-center"
                          >
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.18em] uppercase text-[#C5A267] group-hover:text-[#F6F3EC] transition-colors">
                              <span className="border-b border-[#C5A267]/50 group-hover:border-[#F6F3EC] pb-0.5 transition-colors">
                                {isVideo ? 'Watch Film' : 'Read More'}
                              </span>
                              <ArrowRight
                                className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1"
                                aria-hidden="true"
                              />
                            </span>
                          </motion.div>
                        </div>
                      </figcaption>
                    </button>
                  </motion.figure>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <PhotoDetailModal
        items={detailItems}
        activeIndex={detailIndex}
        onClose={() => setDetailIndex(null)}
        onChangeIndex={setDetailIndex}
      />

      <LightboxModal
        items={filteredItems}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
      />
    </div>
  );
};
