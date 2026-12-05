import React, { useEffect, useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check, ChevronLeft, ChevronRight, ExternalLink, Maximize2, X } from 'lucide-react';
import { SafeImage } from './SafeImage';

export interface PhotoDetailAction {
  label: string;
  to?: string;
  href?: string;
  external?: boolean;
}

export interface PhotoDetailHighlightGroup {
  label: string;
  items: string[];
}

export interface PhotoDetailItem {
  id?: string;
  title: string;
  subtitle?: string;
  category?: string;
  meta?: string;
  priceLabel?: string;
  imageUrl: string;
  imageUrls?: string[];
  imageAlt?: string;
  caption?: string;
  description: string;
  highlights?: PhotoDetailHighlightGroup[];
  primaryAction?: PhotoDetailAction;
  secondaryAction?: PhotoDetailAction;
  onOpenFullscreen?: () => void;
}

interface PhotoDetailModalProps {
  items?: PhotoDetailItem[];
  activeIndex?: number | null;
  item?: PhotoDetailItem | null;
  onClose: () => void;
  onChangeIndex?: (nextIndex: number) => void;
}

export const PhotoDetailModal: React.FC<PhotoDetailModalProps> = ({
  items,
  activeIndex,
  item: singleItem,
  onClose,
  onChangeIndex,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const titleId = useId();
  const [selectedSlideIndex, setSelectedSlideIndex] = useState(0);

  const currentItem: PhotoDetailItem | null = useMemo(() => {
    if (items && typeof activeIndex === 'number' && items[activeIndex]) {
      return items[activeIndex];
    }
    return singleItem || null;
  }, [items, activeIndex, singleItem]);

  const isOpen = Boolean(currentItem);
  const canNavigateCollection = Boolean(items && items.length > 1 && onChangeIndex && typeof activeIndex === 'number');

  const gallerySlides = useMemo(() => {
    if (!currentItem) return [];
    const seen = new Set<string>();
    const combined: string[] = [];
    const pushUrl = (url?: string) => {
      const clean = (url || '').trim();
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      combined.push(clean);
    };
    pushUrl(currentItem.imageUrl);
    for (const extra of currentItem.imageUrls || []) {
      pushUrl(extra);
    }
    return combined;
  }, [currentItem]);

  useEffect(() => {
    setSelectedSlideIndex(0);
  }, [currentItem?.id, currentItem?.title, currentItem?.imageUrl]);

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (canNavigateCollection && items && typeof activeIndex === 'number' && onChangeIndex) {
        if (e.key === 'ArrowRight') {
          onChangeIndex((activeIndex + 1) % items.length);
        } else if (e.key === 'ArrowLeft') {
          onChangeIndex((activeIndex - 1 + items.length) % items.length);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, canNavigateCollection, items, activeIndex, onChangeIndex]);

  const activePhotoUrl = gallerySlides[selectedSlideIndex] || currentItem?.imageUrl || '';

  return (
    <AnimatePresence>
      {isOpen && currentItem && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              onClose();
            }
          }}
          className="fixed inset-0 z-50 bg-[#0B1611]/82 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 md:p-8 overflow-y-auto"
        >
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.965, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 12 }}
            transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-5xl max-h-[92vh] bg-[#FAF8F3] text-[#1D201D] rounded-2xl overflow-hidden shadow-[0_32px_90px_-16px_rgba(0,0,0,0.65)] ring-1 ring-[#C5A267]/25 flex flex-col lg:grid lg:grid-cols-12 my-auto"
          >
            {/* Prominent Close Button (>= 44px touch target) */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close detail view"
              className="absolute top-3.5 right-3.5 z-30 min-w-[44px] min-h-[44px] rounded-full bg-[#11211A]/85 hover:bg-[#11211A] text-[#F6F3EC] border border-[#F6F3EC]/25 hover:border-[#C5A267] flex items-center justify-center shadow-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Left / Top Complete Photograph Showcase */}
            <div className="lg:col-span-7 bg-[#11211A] relative flex flex-col justify-between min-h-[240px] sm:min-h-[320px] lg:min-h-[460px]">
              <div className="relative flex-1 overflow-hidden flex items-center justify-center bg-[#0D1A14]">
                <SafeImage
                  key={activePhotoUrl}
                  src={activePhotoUrl}
                  alt={currentItem.imageAlt || currentItem.title}
                  fallbackTitle={currentItem.title}
                  loading="eager"
                  className="w-full h-full max-h-[46vh] lg:max-h-[78vh] object-cover"
                />

                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0D1A14]/75 to-transparent"
                  aria-hidden="true"
                />

                {/* Optional Collection Prev/Next + Fullscreen Expand */}
                <div className="absolute bottom-3.5 left-4 right-4 z-10 flex items-center justify-between gap-3">
                  {currentItem.caption ? (
                    <p className="text-xs font-serif italic text-[#E8DFCE]/90 line-clamp-2 max-w-md drop-shadow">
                      {currentItem.caption}
                    </p>
                  ) : (
                    <span />
                  )}

                  <div className="flex items-center gap-2 shrink-0">
                    {canNavigateCollection && items && typeof activeIndex === 'number' && onChangeIndex && (
                      <>
                        <button
                          type="button"
                          onClick={() => onChangeIndex((activeIndex - 1 + items.length) % items.length)}
                          aria-label="Previous item"
                          className="min-w-[40px] min-h-[40px] rounded-full bg-[#11211A]/80 hover:bg-[#1B3328] text-[#F6F3EC] border border-[#F6F3EC]/25 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeIndex((activeIndex + 1) % items.length)}
                          aria-label="Next item"
                          className="min-w-[40px] min-h-[40px] rounded-full bg-[#11211A]/80 hover:bg-[#1B3328] text-[#F6F3EC] border border-[#F6F3EC]/25 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    {currentItem.onOpenFullscreen && (
                      <button
                        type="button"
                        onClick={currentItem.onOpenFullscreen}
                        aria-label="Open photograph in full screen"
                        className="min-w-[40px] min-h-[40px] rounded-full bg-[#11211A]/80 hover:bg-[#1B3328] text-[#C5A267] border border-[#C5A267]/40 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Maximize2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Multi-Photo Thumbnail Switcher when multiple photos exist */}
              {gallerySlides.length > 1 && (
                <div className="px-4 py-3 bg-[#11211A] border-t border-[#F6F3EC]/10 flex items-center gap-2 overflow-x-auto">
                  {gallerySlides.map((slideUrl, slideIdx) => {
                    const active = slideIdx === selectedSlideIndex;
                    return (
                      <button
                        key={`${slideUrl}-${slideIdx}`}
                        type="button"
                        onClick={() => setSelectedSlideIndex(slideIdx)}
                        aria-label={`View photo ${slideIdx + 1}`}
                        className={`w-16 h-11 rounded-lg overflow-hidden shrink-0 border transition-all cursor-pointer ${
                          active
                            ? 'border-[#C5A267] opacity-100 ring-1 ring-[#C5A267]/60'
                            : 'border-transparent opacity-60 hover:opacity-100'
                        }`}
                      >
                        <SafeImage
                          src={slideUrl}
                          alt={`${currentItem.title} preview ${slideIdx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right / Bottom Scrollable Editorial Details */}
            <div className="lg:col-span-5 p-6 sm:p-8 lg:p-9 overflow-y-auto max-h-[50vh] lg:max-h-[90vh] flex flex-col justify-between gap-6">
              <div className="space-y-4 pr-8 lg:pr-10">
                {(currentItem.category || currentItem.meta || currentItem.priceLabel) && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] uppercase tracking-[0.18em] text-[#6C523B]">
                    {currentItem.category && (
                      <span className="font-semibold text-[#6C523B]">{currentItem.category}</span>
                    )}
                    {currentItem.meta && (
                      <>
                        {currentItem.category && <span aria-hidden="true">·</span>}
                        <span className="tabular-nums">{currentItem.meta}</span>
                      </>
                    )}
                    {currentItem.priceLabel && (
                      <>
                        {(currentItem.category || currentItem.meta) && <span aria-hidden="true">·</span>}
                        <span
                          translate="no"
                          className="notranslate font-mono font-semibold text-[#1B3328] tabular-nums"
                        >
                          {currentItem.priceLabel}
                        </span>
                      </>
                    )}
                  </div>
                )}

                <div>
                  <h2
                    id={titleId}
                    className="font-serif font-normal text-2xl sm:text-3xl md:text-[2rem] text-[#1B3328] leading-[1.12] tracking-[0.01em] text-balance"
                  >
                    {currentItem.title}
                  </h2>
                  {currentItem.subtitle && (
                    <p className="font-serif italic text-base sm:text-lg text-[#6C523B] mt-1.5">
                      {currentItem.subtitle}
                    </p>
                  )}
                </div>

                <div className="w-10 h-px bg-[#C5A267]/65" aria-hidden="true" />

                <p className="text-sm sm:text-[15px] text-[#1D201D]/85 leading-[1.75] whitespace-pre-line">
                  {currentItem.description}
                </p>

                {currentItem.highlights && currentItem.highlights.length > 0 && (
                  <div className="pt-4 border-t border-[#1D201D]/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
                    {currentItem.highlights.map(
                      (group) =>
                        group.items.length > 0 && (
                          <div key={group.label}>
                            <h3 className="text-[11px] font-semibold tracking-[0.18em] uppercase text-[#6C523B] mb-2">
                              {group.label}
                            </h3>
                            <ul className="space-y-1.5 text-xs sm:text-sm text-[#1D201D]/80">
                              {group.items.map((entry, idx) => (
                                <li key={`${group.label}-${idx}`} className="flex items-start gap-2">
                                  <Check className="w-3.5 h-3.5 text-[#1B3328] shrink-0 mt-0.5" aria-hidden="true" />
                                  <span>{entry}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )
                    )}
                  </div>
                )}
              </div>

              {(currentItem.primaryAction || currentItem.secondaryAction) && (
                <div className="pt-4 border-t border-[#1D201D]/10 flex flex-wrap items-center gap-3">
                  {currentItem.primaryAction &&
                    (currentItem.primaryAction.to ? (
                      <Link
                        to={currentItem.primaryAction.to}
                        onClick={onClose}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors"
                      >
                        <span>{currentItem.primaryAction.label}</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                    ) : currentItem.primaryAction.href ? (
                      <a
                        href={currentItem.primaryAction.href}
                        target={currentItem.primaryAction.external ? '_blank' : undefined}
                        rel={currentItem.primaryAction.external ? 'noopener noreferrer' : undefined}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors"
                      >
                        <span>{currentItem.primaryAction.label}</span>
                        {currentItem.primaryAction.external ? (
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </a>
                    ) : null)}

                  {currentItem.secondaryAction &&
                    (currentItem.secondaryAction.to ? (
                      <Link
                        to={currentItem.secondaryAction.to}
                        onClick={onClose}
                        className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-[#1B3328]/30 text-[#1B3328] text-xs font-semibold tracking-[0.15em] uppercase hover:border-[#1B3328] transition-colors"
                      >
                        <span>{currentItem.secondaryAction.label}</span>
                      </Link>
                    ) : currentItem.secondaryAction.href ? (
                      <a
                        href={currentItem.secondaryAction.href}
                        target={currentItem.secondaryAction.external ? '_blank' : undefined}
                        rel={currentItem.secondaryAction.external ? 'noopener noreferrer' : undefined}
                        className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-[#1B3328]/30 text-[#1B3328] text-xs font-semibold tracking-[0.15em] uppercase hover:border-[#1B3328] transition-colors"
                      >
                        <span>{currentItem.secondaryAction.label}</span>
                        {currentItem.secondaryAction.external && (
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </a>
                    ) : null)}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
