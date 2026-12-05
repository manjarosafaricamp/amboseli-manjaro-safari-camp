import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { LUXURY_EASE, SCROLL_VIEWPORT } from './FloatingText';
import { SafeImage } from './SafeImage';

interface EditorialPhotoCardProps {
  imageUrl: string;
  imageAlt: string;
  title: string;
  kicker?: string;
  priceLabel?: string;
  description?: string;
  readMoreLabel?: string;
  onReadMore: () => void;
  aspectClass?: string;
  loading?: 'lazy' | 'eager';
  revealDelay?: number;
  floatingVariant?: 'none' | 'gentle' | 'gentle-alt';
  footerSlot?: React.ReactNode;
  className?: string;
  darkSurface?: boolean;
}

export const EditorialPhotoCard: React.FC<EditorialPhotoCardProps> = ({
  imageUrl,
  imageAlt,
  title,
  kicker,
  priceLabel,
  description,
  readMoreLabel = 'Read More',
  onReadMore,
  aspectClass = 'aspect-[16/11]',
  loading = 'lazy',
  revealDelay = 0,
  floatingVariant = 'none',
  footerSlot,
  className = '',
  darkSurface = false,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const floatClass =
    prefersReducedMotion || floatingVariant === 'none'
      ? ''
      : floatingVariant === 'gentle-alt'
      ? 'animate-float-gentle-alt'
      : 'animate-float-gentle';

  const cardVariants = prefersReducedMotion
    ? undefined
    : {
        hidden: { opacity: 0, y: 24 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.7, delay: revealDelay, ease: LUXURY_EASE },
        },
      };

  const makeOverlayVariant = (offsetSec: number, yStart: number) =>
    prefersReducedMotion
      ? undefined
      : {
          hidden: { opacity: 0, y: yStart },
          visible: {
            opacity: 1,
            y: 0,
            transition: {
              duration: 0.62,
              delay: revealDelay + offsetSec,
              ease: LUXURY_EASE,
            },
          },
        };

  return (
    <motion.article
      variants={cardVariants}
      initial={prefersReducedMotion ? false : 'hidden'}
      whileInView={prefersReducedMotion ? undefined : 'visible'}
      viewport={prefersReducedMotion ? undefined : SCROLL_VIEWPORT}
      className={`group rounded-2xl overflow-hidden flex flex-col transition-all duration-500 ${
        darkSurface
          ? 'bg-[#172B22] ring-1 ring-[#F6F3EC]/12 shadow-[0_22px_54px_-20px_rgba(0,0,0,0.5)] hover:shadow-[0_28px_64px_-18px_rgba(0,0,0,0.62)]'
          : 'bg-[#FAF8F3] border border-[#1D201D]/10 shadow-[0_16px_44px_-20px_rgba(17,33,26,0.18)] hover:shadow-[0_24px_56px_-18px_rgba(17,33,26,0.26)]'
      } ${floatClass} ${className}`}
    >
      <button
        type="button"
        onClick={onReadMore}
        aria-label={`${title} — ${readMoreLabel}`}
        className={`relative w-full text-left overflow-hidden bg-[#11211A] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A267] focus-visible:ring-inset ${aspectClass} ${
          footerSlot ? 'rounded-t-2xl' : 'rounded-2xl flex-1'
        }`}
      >
        <SafeImage
          src={imageUrl}
          alt={imageAlt}
          fallbackTitle={title}
          loading={loading}
          className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.045]"
        />

        {/* Subtle Top Vignette & Measured Bottom Gradient Scrim for Guaranteed Contrast */}
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1712]/95 via-[#0B1712]/50 via-44% to-[#0B1712]/8 transition-opacity duration-500"
          aria-hidden="true"
        />

        {/* Coordinated Rising Text Directly Inside Bottom of Photograph */}
        <div className="relative z-10 h-full w-full flex flex-col justify-end p-5 sm:p-7">
          <div className="space-y-1.5 min-w-0">
            {(kicker || priceLabel) && (
              <motion.div
                variants={makeOverlayVariant(0.09, 12)}
                className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] sm:text-[11px] uppercase tracking-[0.2em] text-[#C5A267] min-w-0"
              >
                {kicker && <span className="truncate font-medium">{kicker}</span>}
                {priceLabel && (
                  <>
                    {kicker && <span aria-hidden="true" className="text-[#E8DFCE]/45">·</span>}
                    <span
                      translate="no"
                      className="notranslate font-mono font-semibold text-[#F6F3EC] tabular-nums"
                    >
                      {priceLabel}
                    </span>
                  </>
                )}
              </motion.div>
            )}

            <motion.h3
              variants={makeOverlayVariant(0.15, 16)}
              className="font-serif font-normal text-xl sm:text-[1.6rem] text-[#F6F3EC] leading-[1.14] tracking-[0.01em] line-clamp-2 drop-shadow-sm"
            >
              {title}
            </motion.h3>

            {description && (
              <motion.p
                variants={makeOverlayVariant(0.22, 14)}
                className="text-xs sm:text-[13px] text-[#E8DFCE]/90 leading-[1.58] line-clamp-2"
              >
                {description}
              </motion.p>
            )}

            <motion.div
              variants={makeOverlayVariant(0.28, 10)}
              className="pt-2 flex items-center"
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
          </div>
        </div>
      </button>

      {footerSlot && <div className="flex-1 flex flex-col justify-between">{footerSlot}</div>}
    </motion.article>
  );
};
