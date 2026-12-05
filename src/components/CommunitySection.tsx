import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { CAMP_ASSETS } from '../lib/defaults';
import { sanitizeMediaUrl } from '../lib/firebase';
import { EditorialPhotoCard } from './EditorialPhotoCard';
import { PhotoDetailItem, PhotoDetailModal } from './PhotoDetailModal';
import { FloatingReveal, FloatingWords, LUXURY_EASE, SCROLL_VIEWPORT } from './FloatingText';

interface CommunitySectionProps {
  mode?: 'compact' | 'full';
}

export const CommunitySection: React.FC<CommunitySectionProps> = ({
  mode = 'compact',
}) => {
  const {
    communityPosts,
    communityPostsLoaded,
    communityPostsError,
    previewMode,
    isActiveStaff,
  } = useCampData();

  const prefersReducedMotion = useReducedMotion();
  const [activePostIndex, setActivePostIndex] = useState<number | null>(null);

  const visiblePosts = useMemo(() => {
    const filtered = communityPosts.filter((post) => {
      if (post.published && post.status === 'published') return true;
      if (previewMode && isActiveStaff && post.status === 'draft') return true;
      return false;
    });
    return mode === 'compact' ? filtered.slice(0, 3) : filtered;
  }, [communityPosts, previewMode, isActiveStaff, mode]);

  const modalItems: PhotoDetailItem[] = useMemo(
    () =>
      visiblePosts.map((post) => {
        const photoUrl = sanitizeMediaUrl(post.imageUrl) || CAMP_ASSETS.acaciaKilimanjaro;
        const metaParts = [post.publishedDate, post.status === 'draft' ? 'Draft Preview' : ''].filter(
          Boolean
        );
        return {
          id: post.id,
          title: post.title,
          category: 'Our Community',
          meta: metaParts.join(' · '),
          imageUrl: photoUrl,
          imageAlt: post.imageAltText || post.title,
          caption: post.caption,
          description: post.description,
          primaryAction: post.externalLinkUrl
            ? {
                label: post.externalLinkLabel || 'Read Full Story',
                href: post.externalLinkUrl,
                external: true,
              }
            : {
                label: 'Contact Our Team',
                to: '/contact',
              },
        };
      }),
    [visiblePosts]
  );

  return (
    <section
      id="our-community"
      className="py-24 md:py-32 bg-[#FAF8F3] border-t border-[#1D201D]/10"
    >
      <div className="max-w-[1440px] mx-auto px-6 md:px-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
          <div className="max-w-2xl">
            <FloatingReveal immediate={mode === 'full'} delay={0}>
              <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-3">
                AMBOSELI MANJARO · PEOPLE &amp; STEWARDSHIP
              </p>
            </FloatingReveal>
            {mode === 'full' ? (
              <FloatingWords
                as="h1"
                immediate
                delay={0.07}
                text="OUR COMMUNITY"
                className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] leading-[1.06] tracking-[0.02em] text-balance mb-4"
              />
            ) : (
              <FloatingWords
                as="h2"
                delay={0.07}
                text="OUR COMMUNITY"
                className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.02em] text-balance mb-4"
              />
            )}
            {mode === 'full' && <div className="w-12 h-px bg-[#C5A267]/65 mb-4" aria-hidden="true" />}
            <FloatingReveal immediate={mode === 'full'} delay={0.16}>
              <p className="text-base md:text-lg text-[#1D201D]/80 leading-[1.65]">
                Stories, people and activities connected to Amboseli.
              </p>
            </FloatingReveal>
          </div>

          {mode === 'compact' && visiblePosts.length > 0 && (
            <FloatingReveal delay={0.14}>
              <Link
                to="/community"
                className="inline-flex items-center gap-2.5 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-medium hover:text-[#6C523B] transition-colors whitespace-nowrap shrink-0 group"
              >
                <span>View Community Stories</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </Link>
            </FloatingReveal>
          )}
        </div>

        {!communityPostsLoaded ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl border border-[#1D201D]/12 bg-white p-10 md:p-12 text-center max-w-2xl mx-auto"
          >
            <p className="font-serif text-2xl text-[#1B3328] mb-2">
              Loading Community Updates
            </p>
            <p className="text-sm text-[#1D201D]/75 leading-relaxed">
              Retrieving published stories from Amboseli Manjaro...
            </p>
          </div>
        ) : communityPostsError ? (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-white p-10 md:p-12 text-center max-w-2xl mx-auto"
          >
            <p className="font-serif text-2xl text-[#1B3328] mb-2">
              Unable to Load Community Stories
            </p>
            <p className="text-sm text-[#1D201D]/75 leading-relaxed">
              {communityPostsError}
            </p>
          </div>
        ) : visiblePosts.length === 0 ? (
          <div className="rounded-2xl border border-[#1D201D]/12 bg-white p-10 md:p-12 text-center max-w-2xl mx-auto shadow-[0_12px_32px_-20px_rgba(17,33,26,0.18)]">
            <div className="w-10 h-px bg-[#C5A267]/65 mx-auto mb-4" aria-hidden="true" />
            <p className="font-serif text-2xl text-[#1B3328] mb-2">
              Community Updates Coming Soon
            </p>
            <p className="text-sm text-[#1D201D]/75 leading-relaxed">
              Stories, people and local activities connected to Amboseli Manjaro will appear here as
              they are published by our camp team.
            </p>
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 ${
              visiblePosts.length === 1
                ? 'max-w-4xl mx-auto'
                : visiblePosts.length === 2
                ? 'md:grid-cols-2 gap-8 md:gap-10'
                : 'md:grid-cols-3 gap-7 md:gap-8'
            }`}
          >
            {visiblePosts.map((post, idx) => {
              const photoUrl = sanitizeMediaUrl(post.imageUrl);
              const kickerParts = [
                post.publishedDate,
                post.status === 'draft' ? 'Draft Preview' : '',
              ].filter(Boolean);

              if (photoUrl) {
                return (
                  <EditorialPhotoCard
                    key={post.id}
                    imageUrl={photoUrl}
                    imageAlt={post.imageAltText || post.title}
                    title={post.title}
                    kicker={kickerParts.join(' · ') || 'Community Story'}
                    description={post.description}
                    aspectClass={visiblePosts.length === 1 ? 'aspect-[16/10]' : 'aspect-[4/3] sm:aspect-[16/12]'}
                    revealDelay={idx * 0.07}
                    onReadMore={() => setActivePostIndex(idx)}
                    footerSlot={
                      post.externalLinkUrl ? (
                        <div className="px-5 py-3.5 bg-white border-t border-[#1D201D]/10 flex items-center justify-between gap-3">
                          <span className="text-[11px] font-serif italic text-[#6C523B] truncate">
                            {post.caption || 'External feature'}
                          </span>
                          <a
                            href={post.externalLinkUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-[11px] tracking-[0.15em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B] transition-colors shrink-0"
                          >
                            <span>{post.externalLinkLabel || 'Read Article'}</span>
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          </a>
                        </div>
                      ) : undefined
                    }
                  />
                );
              }

              return (
                <motion.article
                  key={post.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={SCROLL_VIEWPORT}
                  transition={{
                    duration: 0.65,
                    delay: Math.min(idx * 0.07, 0.21),
                    ease: LUXURY_EASE,
                  }}
                  className="rounded-2xl bg-white border border-[#1D201D]/12 shadow-[0_14px_38px_-16px_rgba(17,33,26,0.16)] p-6 md:p-8 flex flex-col justify-between"
                >
                  <div>
                    {kickerParts.length > 0 && (
                      <p className="text-xs font-mono text-[#6C523B] mb-2.5 tabular-nums">
                        {kickerParts.join(' · ')}
                      </p>
                    )}
                    <h3 className="font-serif text-2xl md:text-3xl text-[#1B3328] leading-snug mb-3 text-balance">
                      {post.title}
                    </h3>
                    <p className="text-sm text-[#1D201D]/80 leading-[1.72] line-clamp-3 mb-5">
                      {post.description}
                    </p>
                  </div>
                  <div className="pt-4 border-t border-[#1D201D]/10 flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => setActivePostIndex(idx)}
                      className="inline-flex items-center gap-1.5 text-xs tracking-[0.16em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B] transition-colors cursor-pointer"
                    >
                      <span>Read More</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    {post.externalLinkUrl && (
                      <a
                        href={post.externalLinkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs tracking-[0.14em] uppercase text-[#6C523B] hover:text-[#1B3328] transition-colors"
                      >
                        <span>{post.externalLinkLabel || 'External Link'}</span>
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </div>

      <PhotoDetailModal
        items={modalItems}
        activeIndex={activePostIndex}
        onClose={() => setActivePostIndex(null)}
        onChangeIndex={setActivePostIndex}
      />
    </section>
  );
};
