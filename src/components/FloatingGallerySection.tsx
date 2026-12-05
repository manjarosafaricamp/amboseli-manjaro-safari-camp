import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { isIllustrativeWildlifeAssetUrl } from '../lib/defaults';
import { GalleryItem } from '../types/cms';
import { EditorialPhotoCard } from './EditorialPhotoCard';
import { FloatingReveal, FloatingWords } from './FloatingText';
import { LightboxModal } from './LightboxModal';
import { PhotoDetailItem, PhotoDetailModal } from './PhotoDetailModal';

interface FloatingGallerySectionProps {
  items: GalleryItem[];
  eyebrow?: string;
  heading?: string;
  showQuickLinksFooter?: boolean;
}

export const FloatingGallerySection: React.FC<FloatingGallerySectionProps> = ({
  items,
  eyebrow,
  heading,
  showQuickLinksFooter = false,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const [detailIndex, setDetailIndex] = useState<number | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const featured = useMemo(
    () =>
      items
        .filter((item) => item.published && item.mediaType === 'image')
        .sort((a, b) => Number(b.floatingFeatured) - Number(a.floatingFeatured))
        .slice(0, 5),
    [items]
  );

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 65,
    damping: 24,
    restDelta: 0.001,
  });

  const ySlow = useTransform(smoothProgress, [0, 1], prefersReducedMotion ? [0, 0] : [20, -20]);
  const yFast = useTransform(smoothProgress, [0, 1], prefersReducedMotion ? [0, 0] : [-18, 22]);
  const xDrift = useTransform(smoothProgress, [0, 1], prefersReducedMotion ? [0, 0] : [-10, 10]);

  const formatCategory = (item: GalleryItem) =>
    isIllustrativeWildlifeAssetUrl(item.url) ? `Illustrative · ${item.category}` : item.category;

  const detailItems: PhotoDetailItem[] = useMemo(
    () =>
      featured.map((item, idx) => ({
        id: item.id,
        title: item.title,
        category: formatCategory(item),
        imageUrl: item.url,
        imageAlt: item.altText || item.title,
        description:
          item.caption ||
          'Captured at Amboseli Manjaro inside Amboseli National Park, with views across the savannah toward Mount Kilimanjaro.',
        primaryAction: { label: 'Explore Full Gallery', to: '/gallery' },
        secondaryAction: { label: 'Book Your Stay', to: '/contact' },
        onOpenFullscreen: () => {
          setDetailIndex(null);
          setLightboxIndex(idx);
        },
      })),
    [featured]
  );

  if (featured.length === 0) return null;

  return (
    <section
      ref={sectionRef}
      className="relative py-20 md:py-28 bg-[#11211A] text-[#F6F3EC] overflow-hidden border-b border-[#C5A267]/15"
    >
      <div className="max-w-[1440px] mx-auto px-6 md:px-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 mb-14 md:mb-18">
          <div className="max-w-2xl">
            <FloatingReveal
              as="p"
              delay={0}
              className="text-xs tracking-[0.24em] uppercase text-[#C5A267] mb-3"
            >
              {eyebrow || 'AMBOSELI MANJARO · GALLERY'}
            </FloatingReveal>
            <FloatingWords
              as="h2"
              text={heading || 'Photographs From Camp & Amboseli'}
              delay={0.07}
              className="font-serif font-normal text-3xl md:text-5xl text-[#F6F3EC] leading-[1.1] tracking-[0.015em] text-balance"
            />
          </div>
          <FloatingReveal delay={0.18}>
            <Link
              to="/gallery"
              className="inline-flex items-center gap-3 text-xs tracking-[0.18em] uppercase text-[#C5A267] hover:text-[#F6F3EC] transition-colors whitespace-nowrap shrink-0 group"
            >
              <span>Open Photo Gallery</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
          </FloatingReveal>
        </div>

        {/* Layered Asymmetric Floating Composition */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-7 md:gap-9 items-center">
          {featured[0] && (
            <motion.div style={{ y: ySlow }} className="md:col-span-5">
              <EditorialPhotoCard
                imageUrl={featured[0].url}
                imageAlt={featured[0].altText || featured[0].title}
                title={featured[0].title}
                kicker={formatCategory(featured[0])}
                description={
                  featured[0].caption ||
                  'Warm lodge spaces and savannah vistas inside Amboseli National Park.'
                }
                aspectClass="aspect-[4/3] md:aspect-[16/11]"
                floatingVariant="gentle"
                darkSurface
                onReadMore={() => setDetailIndex(0)}
              />
            </motion.div>
          )}

          {featured[1] && (
            <motion.div style={{ y: yFast }} className="md:col-span-3 md:-mt-10">
              <EditorialPhotoCard
                imageUrl={featured[1].url}
                imageAlt={featured[1].altText || featured[1].title}
                title={featured[1].title}
                kicker={formatCategory(featured[1])}
                description={
                  featured[1].caption ||
                  'Wildlife and golden light across Amboseli plains.'
                }
                aspectClass="aspect-[4/3] md:aspect-[3/4]"
                revealDelay={0.08}
                floatingVariant="gentle-alt"
                darkSurface
                onReadMore={() => setDetailIndex(1)}
              />
            </motion.div>
          )}

          {featured[2] && (
            <motion.div style={{ x: xDrift }} className="md:col-span-4 md:mt-10">
              <EditorialPhotoCard
                imageUrl={featured[2].url}
                imageAlt={featured[2].altText || featured[2].title}
                title={featured[2].title}
                kicker={formatCategory(featured[2])}
                description={
                  featured[2].caption ||
                  'Quiet twilight moments surrounded by Amboseli wilderness.'
                }
                aspectClass="aspect-[4/3] md:aspect-[3/4]"
                revealDelay={0.14}
                floatingVariant="gentle"
                darkSurface
                onReadMore={() => setDetailIndex(2)}
              />
            </motion.div>
          )}
        </div>

        {(featured[3] || featured[4]) && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-7 md:gap-10 mt-10 md:mt-16 items-start">
            {featured[3] && (
              <motion.div style={{ y: yFast }} className="md:col-span-4 md:col-start-2">
                <EditorialPhotoCard
                  imageUrl={featured[3].url}
                  imageAlt={featured[3].altText || featured[3].title}
                  title={featured[3].title}
                  kicker={formatCategory(featured[3])}
                  description={
                    featured[3].caption ||
                    'Acacia canopies framed beneath Mount Kilimanjaro.'
                  }
                  aspectClass="aspect-[4/3] md:aspect-[3/4]"
                  floatingVariant="gentle-alt"
                  darkSurface
                  onReadMore={() => setDetailIndex(3)}
                />
              </motion.div>
            )}

            {featured[4] && (
              <motion.div style={{ y: ySlow }} className="md:col-span-5 md:col-start-7 md:mt-8">
                <EditorialPhotoCard
                  imageUrl={featured[4].url}
                  imageAlt={featured[4].altText || featured[4].title}
                  title={featured[4].title}
                  kicker={formatCategory(featured[4])}
                  description={
                    featured[4].caption ||
                    'Open-air dining and viewing deck evenings overlooking Amboseli.'
                  }
                  aspectClass="aspect-[4/3]"
                  revealDelay={0.1}
                  floatingVariant="gentle"
                  darkSurface
                  onReadMore={() => setDetailIndex(4)}
                />
              </motion.div>
            )}
          </div>
        )}

        {showQuickLinksFooter && (
          <FloatingReveal
            delay={0.12}
            className="mt-14 pt-8 border-t border-[#F6F3EC]/12 flex flex-wrap items-center justify-between gap-4 text-xs uppercase tracking-[0.16em]"
          >
            <Link
              to="/gallery"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#C5A267]/50 text-[#F6F3EC] hover:border-[#C5A267] hover:text-[#C5A267] transition-colors"
            >
              <span>Browse All Photographs</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
            <div className="flex flex-wrap items-center gap-6">
              <Link
                to="/community"
                className="text-[#E8DFCE]/80 hover:text-[#C5A267] transition-colors"
              >
                Our Community
              </Link>
              <Link
                to="/careers"
                className="text-[#E8DFCE]/80 hover:text-[#C5A267] transition-colors"
              >
                Careers
              </Link>
            </div>
          </FloatingReveal>
        )}
      </div>

      {/* Modals kept outside transformed parallax wrappers so fixed positioning covers viewport */}
      <PhotoDetailModal
        items={detailItems}
        activeIndex={detailIndex}
        onClose={() => setDetailIndex(null)}
        onChangeIndex={setDetailIndex}
      />

      <LightboxModal
        items={featured}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
      />
    </section>
  );
};
