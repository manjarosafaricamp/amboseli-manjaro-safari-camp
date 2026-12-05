import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';
import { GalleryItem } from '../types/cms';
import { LUXURY_EASE, SCROLL_VIEWPORT } from './FloatingText';
import { LightboxModal } from './LightboxModal';
import { SafeImage } from './SafeImage';

interface PremiumPhotoGalleryProps {
  images: string[];
  title: string;
  categoryLabel?: string;
  aspectClass?: string;
  autoPlayIntervalMs?: number;
  loading?: 'lazy' | 'eager';
  showThumbnails?: boolean;
  enableLightbox?: boolean;
  className?: string;
  /** Optional bottom overlay text rendered inside the photograph frame */
  overlayKicker?: string;
  overlayTitle?: string;
  overlayDescription?: string;
  onReadMore?: () => void;
  readMoreLabel?: string;
}

export const PremiumPhotoGallery: React.FC<PremiumPhotoGalleryProps> = ({
  images,
  title,
  categoryLabel = 'Camp Gallery',
  aspectClass = 'aspect-[16/10]',
  autoPlayIntervalMs = 5500,
  loading = 'lazy',
  showThumbnails = true,
  enableLightbox = true,
  className = '',
  overlayKicker,
  overlayTitle,
  overlayDescription,
  onReadMore,
  readMoreLabel = 'Read More',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const cleanImages = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const url of images) {
      const clean = (url || '').trim();
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      out.push(clean);
    }
    return out;
  }, [images]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [userInteractedPauseUntil, setUserInteractedPauseUntil] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setActiveIndex((prev) => {
      if (cleanImages.length === 0) return 0;
      return prev >= cleanImages.length ? 0 : prev;
    });
  }, [cleanImages.length]);

  const pauseBrieflyAfterInteraction = useCallback(() => {
    setUserInteractedPauseUntil(Date.now() + 9000);
  }, []);

  const goNext = useCallback(() => {
    if (cleanImages.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % cleanImages.length);
  }, [cleanImages.length]);

  const goPrev = useCallback(() => {
    if (cleanImages.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + cleanImages.length) % cleanImages.length);
  }, [cleanImages.length]);

  useEffect(() => {
    if (
      prefersReducedMotion ||
      cleanImages.length <= 1 ||
      isHovered ||
      isFocused ||
      lightboxIndex !== null
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      if (Date.now() < userInteractedPauseUntil) return;
      setActiveIndex((prev) => (prev + 1) % cleanImages.length);
    }, autoPlayIntervalMs);

    return () => window.clearInterval(interval);
  }, [
    prefersReducedMotion,
    cleanImages.length,
    isHovered,
    isFocused,
    lightboxIndex,
    userInteractedPauseUntil,
    autoPlayIntervalMs,
  ]);

  const lightboxItems: GalleryItem[] = useMemo(
    () =>
      cleanImages.map((url, idx) => ({
        id: `${title}-${idx}`,
        title: cleanImages.length > 1 ? `${title} (${idx + 1} / ${cleanImages.length})` : title,
        altText: `${title} photograph ${idx + 1}`,
        category: 'Accommodation',
        mediaType: 'image',
        url,
        aspectRatio: 'landscape',
        floatingFeatured: false,
        published: true,
        sortOrder: idx + 1,
      })),
    [cleanImages, title]
  );

  const lightboxDisplayItems = useMemo(
    () =>
      lightboxItems.map((item) => ({
        ...item,
        caption: categoryLabel,
      })),
    [lightboxItems, categoryLabel]
  );

  if (cleanImages.length === 0) return null;

  const currentUrl = cleanImages[activeIndex] || cleanImages[0];
  const hasMultiple = cleanImages.length > 1;
  const hasOverlayContent = Boolean(overlayTitle || overlayDescription || onReadMore);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    pauseBrieflyAfterInteraction();
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = e.changedTouches[0];
    if (!start || !touch || !hasMultiple) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) {
        goNext();
      } else {
        goPrev();
      }
    }
  };

  const makeOverlayVariant = (offsetSec: number, yStart: number) =>
    prefersReducedMotion
      ? undefined
      : {
          hidden: { opacity: 0, y: yStart },
          visible: {
            opacity: 1,
            y: 0,
            transition: { duration: 0.62, delay: offsetSec, ease: LUXURY_EASE },
          },
        };

  return (
    <motion.div
      initial={prefersReducedMotion ? false : 'hidden'}
      whileInView={prefersReducedMotion ? undefined : 'visible'}
      viewport={prefersReducedMotion ? undefined : SCROLL_VIEWPORT}
      variants={
        prefersReducedMotion
          ? undefined
          : {
              hidden: { opacity: 0, y: 22 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { duration: 0.7, ease: LUXURY_EASE },
              },
            }
      }
      className={className}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocusCapture={() => setIsFocused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsFocused(false);
        }
      }}
    >
      <div
        role={hasMultiple || enableLightbox ? 'region' : undefined}
        aria-label={`${title} photograph gallery`}
        tabIndex={hasMultiple ? 0 : undefined}
        onKeyDown={(e) => {
          if (!hasMultiple) return;
          if (e.key === 'ArrowRight') {
            pauseBrieflyAfterInteraction();
            goNext();
          } else if (e.key === 'ArrowLeft') {
            pauseBrieflyAfterInteraction();
            goPrev();
          }
        }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`relative rounded-2xl overflow-hidden bg-[#E8E1D3] shadow-[0_20px_50px_-18px_rgba(17,33,26,0.22)] group select-none ${aspectClass}`}
      >
        {prefersReducedMotion ? (
          <SafeImage
            key={currentUrl}
            src={currentUrl}
            alt={`${title}${hasMultiple ? ` — view ${activeIndex + 1} of ${cleanImages.length}` : ''}`}
            fallbackTitle={title}
            loading={loading}
            className="w-full h-full object-cover"
          />
        ) : (
          <AnimatePresence initial={false} mode="sync">
            <motion.div
              key={currentUrl}
              initial={{ opacity: 0, scale: 1.02 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.7, ease: LUXURY_EASE }}
              className="absolute inset-0"
            >
              <SafeImage
                src={currentUrl}
                alt={`${title}${hasMultiple ? ` — view ${activeIndex + 1} of ${cleanImages.length}` : ''}`}
                fallbackTitle={title}
                loading={loading}
                className="w-full h-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.035]"
              />
            </motion.div>
          </AnimatePresence>
        )}

        {/* Click target to open Read More or Lightbox */}
        {(enableLightbox || onReadMore) && (
          <button
            type="button"
            onClick={() => {
              pauseBrieflyAfterInteraction();
              if (onReadMore) {
                onReadMore();
              } else {
                setLightboxIndex(activeIndex);
              }
            }}
            aria-label={
              onReadMore
                ? `${overlayTitle || title} — ${readMoreLabel}`
                : `View ${title} photograph in full screen`
            }
            className={`absolute inset-0 z-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A267] ${
              onReadMore ? 'cursor-pointer' : 'cursor-zoom-in'
            }`}
          />
        )}

        {/* Bottom Scrim & Coordinated Rising Overlaid Title/Preview when provided */}
        {hasOverlayContent && (
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1712]/94 via-[#0B1712]/48 via-42% to-transparent flex flex-col justify-end p-5 sm:p-7">
            <div className="space-y-1.5 min-w-0">
              {overlayKicker && (
                <motion.p
                  variants={makeOverlayVariant(0.08, 12)}
                  className="text-[10px] sm:text-[11px] uppercase tracking-[0.2em] text-[#C5A267] font-medium truncate"
                >
                  {overlayKicker}
                </motion.p>
              )}
              {overlayTitle && (
                <motion.h3
                  variants={makeOverlayVariant(0.14, 16)}
                  className="font-serif font-normal text-xl sm:text-[1.6rem] text-[#F6F3EC] leading-[1.14] line-clamp-2 drop-shadow-sm"
                >
                  {overlayTitle}
                </motion.h3>
              )}
              {overlayDescription && (
                <motion.p
                  variants={makeOverlayVariant(0.21, 14)}
                  className="text-xs sm:text-[13px] text-[#E8DFCE]/90 leading-[1.58] line-clamp-2"
                >
                  {overlayDescription}
                </motion.p>
              )}
              {onReadMore && (
                <motion.div
                  variants={makeOverlayVariant(0.27, 10)}
                  className="pt-1.5 flex items-center"
                >
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.18em] uppercase text-[#C5A267] group-hover:text-[#F6F3EC] transition-colors">
                    <span className="border-b border-[#C5A267]/50 group-hover:border-[#F6F3EC] pb-0.5 transition-colors">
                      {readMoreLabel}
                    </span>
                    <ArrowRight
                      className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </span>
                </motion.div>
              )}
            </div>
          </div>
        )}

        {/* Top-right expand indicator & slide count */}
        {(enableLightbox || hasMultiple) && (
          <div className="absolute top-3.5 right-3.5 z-10 flex items-center gap-2 pointer-events-none">
            {hasMultiple && (
              <span className="px-2.5 py-1 rounded-lg bg-[#11211A]/75 backdrop-blur-xs text-[#F6F3EC] text-[11px] font-mono tabular-nums tracking-wider">
                {activeIndex + 1} / {cleanImages.length}
              </span>
            )}
            {enableLightbox && !onReadMore && (
              <span className="w-8 h-8 rounded-lg bg-[#11211A]/75 text-[#F6F3EC] flex items-center justify-center opacity-85 group-hover:opacity-100 transition-opacity">
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            )}
          </div>
        )}

        {/* Fullscreen button when onReadMore handles main card click */}
        {enableLightbox && onReadMore && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              pauseBrieflyAfterInteraction();
              setLightboxIndex(activeIndex);
            }}
            aria-label={`View ${title} in full screen`}
            className="absolute top-3.5 left-3.5 z-10 w-9 h-9 rounded-lg bg-[#11211A]/75 hover:bg-[#11211A] text-[#F6F3EC] hover:text-[#C5A267] flex items-center justify-center opacity-85 group-hover:opacity-100 transition-all cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}

        {/* Prev / Next Navigation Arrows */}
        {hasMultiple && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                pauseBrieflyAfterInteraction();
                goPrev();
              }}
              aria-label={`Previous ${title} photograph`}
              className="absolute left-3 top-1/2 -translate-y-1/2 z-10 min-w-[40px] min-h-[40px] rounded-full bg-[#11211A]/65 hover:bg-[#11211A]/90 text-[#F6F3EC] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                pauseBrieflyAfterInteraction();
                goNext();
              }}
              aria-label={`Next ${title} photograph`}
              className="absolute right-3 top-1/2 -translate-y-1/2 z-10 min-w-[40px] min-h-[40px] rounded-full bg-[#11211A]/65 hover:bg-[#11211A]/90 text-[#F6F3EC] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      {/* Supporting Thumbnail Strip */}
      {hasMultiple && showThumbnails && (
        <div className="flex gap-2.5 overflow-x-auto pt-3 pb-1">
          {cleanImages.map((url, imgIdx) => {
            const isCurrent = imgIdx === activeIndex;
            return (
              <button
                key={`${url}-${imgIdx}`}
                type="button"
                onClick={() => {
                  pauseBrieflyAfterInteraction();
                  setActiveIndex(imgIdx);
                }}
                aria-label={`Show ${title} photograph ${imgIdx + 1}`}
                aria-current={isCurrent ? 'true' : undefined}
                className={`w-20 h-14 sm:w-24 sm:h-16 rounded-xl overflow-hidden border transition-all cursor-pointer shrink-0 ${
                  isCurrent
                    ? 'border-[#1B3328] ring-2 ring-[#C5A267] opacity-100'
                    : 'border-transparent opacity-65 hover:opacity-100'
                }`}
              >
                <SafeImage
                  src={url}
                  alt={`${title} thumbnail ${imgIdx + 1}`}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </button>
            );
          })}
        </div>
      )}

      {enableLightbox && (
        <LightboxModal
          items={lightboxDisplayItems}
          activeIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onChangeIndex={setLightboxIndex}
        />
      )}
    </motion.div>
  );
};
