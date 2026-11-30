import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { isIllustrativeWildlifeAssetUrl } from '../lib/defaults';
import { GalleryItem } from '../types/cms';
import { SafeImage } from './SafeImage';
import { LightboxModal } from './LightboxModal';

interface FloatingGallerySectionProps {
  items: GalleryItem[];
  eyebrow?: string;
  heading?: string;
}

export const FloatingGallerySection: React.FC<FloatingGallerySectionProps> = ({
  items,
  eyebrow,
  heading,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const featured = items
    .filter((item) => item.published && item.mediaType === 'image')
    .sort((a, b) => Number(b.floatingFeatured) - Number(a.floatingFeatured))
    .slice(0, 5);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  const ySlow = useTransform(scrollYProgress, [0, 1], prefersReducedMotion ? [0, 0] : [28, -28]);
  const yFast = useTransform(scrollYProgress, [0, 1], prefersReducedMotion ? [0, 0] : [-24, 32]);
  const xDrift = useTransform(scrollYProgress, [0, 1], prefersReducedMotion ? [0, 0] : [-14, 14]);

  if (featured.length === 0) return null;

  const formatCategory = (item: GalleryItem) =>
    isIllustrativeWildlifeAssetUrl(item.url) ? `Illustrative · ${item.category}` : item.category;

  return (
    <section
      ref={sectionRef}
      className="relative py-24 md:py-36 bg-[#11211A] text-[#F6F3EC] overflow-hidden"
    >
      <div className="max-w-[1440px] mx-auto px-6 md:px-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 mb-16 md:mb-24">
          <div className="max-w-2xl">
            <p className="text-xs tracking-[0.24em] uppercase text-[#C5A267] mb-4">
              {eyebrow || 'AMBOSELI MANJARO · GALLERY'}
            </p>
            <h2 className="font-serif text-3xl md:text-5xl text-[#F6F3EC] leading-[1.1] tracking-[0.015em] text-balance">
              {heading || 'Photographs From Camp & Amboseli'}
            </h2>
          </div>
          <Link
            to="/gallery"
            className="inline-flex items-center gap-3 text-xs tracking-[0.18em] uppercase text-[#C5A267] hover:text-[#F6F3EC] transition-colors whitespace-nowrap shrink-0 group"
          >
            <span>View Full Gallery</span>
            <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
          </Link>
        </div>

        {/* Layered Asymmetric Floating Composition */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-10 items-center">
          {/* Frame 0: Dominant Portrait / Editorial Left */}
          {featured[0] && (
            <motion.figure
              style={{ y: ySlow }}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
              className="md:col-span-5 group cursor-pointer"
              onClick={() => setLightboxIndex(0)}
            >
              <div className="overflow-hidden bg-[#1B3328] aspect-[4/3] md:aspect-[16/11] animate-float-gentle">
                <SafeImage
                  src={featured[0].url}
                  alt={featured[0].altText || featured[0].title}
                  fallbackTitle={featured[0].title}
                  className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                />
              </div>
              <figcaption className="mt-4 flex items-baseline justify-between gap-4">
                <span className="font-serif text-xl text-[#F6F3EC]">{featured[0].title}</span>
                <span className="text-xs text-[#C5A267] tracking-wider uppercase whitespace-nowrap">
                  {formatCategory(featured[0])}
                </span>
              </figcaption>
            </motion.figure>
          )}

          {/* Frame 1: Elevated Center Vertical */}
          {featured[1] && (
            <motion.figure
              style={{ y: yFast }}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 32 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.8, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="md:col-span-3 md:-mt-16 group cursor-pointer"
              onClick={() => setLightboxIndex(1)}
            >
              <div className="overflow-hidden bg-[#1B3328] aspect-[3/4] animate-float-gentle-alt">
                <SafeImage
                  src={featured[1].url}
                  alt={featured[1].altText || featured[1].title}
                  fallbackTitle={featured[1].title}
                  className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                />
              </div>
              <figcaption className="mt-3 text-sm text-[#E8E1D3]/80">
                <span className="font-serif text-lg text-[#F6F3EC] block">{featured[1].title}</span>
                <span className="text-xs text-[#E8E1D3]/55">{formatCategory(featured[1])}</span>
              </figcaption>
            </motion.figure>
          )}

          {/* Frame 2: Right Offset */}
          {featured[2] && (
            <motion.figure
              style={{ x: xDrift }}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.8, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
              className="md:col-span-4 md:mt-16 group cursor-pointer"
              onClick={() => setLightboxIndex(2)}
            >
              <div className="overflow-hidden bg-[#1B3328] aspect-[3/4] animate-float-gentle">
                <SafeImage
                  src={featured[2].url}
                  alt={featured[2].altText || featured[2].title}
                  fallbackTitle={featured[2].title}
                  className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                />
              </div>
              <figcaption className="mt-4 flex items-baseline justify-between gap-4">
                <span className="font-serif text-xl text-[#F6F3EC]">{featured[2].title}</span>
                <span className="text-xs text-[#C5A267] tracking-wider uppercase whitespace-nowrap">
                  {formatCategory(featured[2])}
                </span>
              </figcaption>
            </motion.figure>
          )}
        </div>

        {/* Lower Floating Layer */}
        {(featured[3] || featured[4]) && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-12 mt-14 md:mt-20 items-start">
            {featured[3] && (
              <motion.figure
                style={{ y: yFast }}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                className="md:col-span-4 md:col-start-2 group cursor-pointer"
                onClick={() => setLightboxIndex(3)}
              >
                <div className="overflow-hidden bg-[#1B3328] aspect-[3/4] animate-float-gentle-alt">
                  <SafeImage
                    src={featured[3].url}
                    alt={featured[3].altText || featured[3].title}
                    fallbackTitle={featured[3].title}
                    className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                  />
                </div>
                <figcaption className="mt-3">
                  <span className="font-serif text-lg text-[#F6F3EC] block">
                    {featured[3].title}
                  </span>
                  <span className="text-xs text-[#E8E1D3]/55">{formatCategory(featured[3])}</span>
                </figcaption>
              </motion.figure>
            )}

            {featured[4] && (
              <motion.figure
                style={{ y: ySlow }}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.75, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
                className="md:col-span-5 md:col-start-7 md:mt-10 group cursor-pointer"
                onClick={() => setLightboxIndex(4)}
              >
                <div className="overflow-hidden bg-[#1B3328] aspect-[4/3] animate-float-gentle">
                  <SafeImage
                    src={featured[4].url}
                    alt={featured[4].altText || featured[4].title}
                    fallbackTitle={featured[4].title}
                    className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                  />
                </div>
                <figcaption className="mt-4 flex items-baseline justify-between gap-4">
                  <span className="font-serif text-xl text-[#F6F3EC]">{featured[4].title}</span>
                  <span className="text-xs text-[#C5A267] tracking-wider uppercase whitespace-nowrap">
                    {formatCategory(featured[4])}
                  </span>
                </figcaption>
              </motion.figure>
            )}
          </div>
        )}
      </div>

      <LightboxModal
        items={featured}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
      />
    </section>
  );
};
