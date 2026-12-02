import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, ExternalLink } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { sanitizeMediaUrl } from '../lib/firebase';
import { SafeImage } from './SafeImage';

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

  const visiblePosts = useMemo(() => {
    const filtered = communityPosts.filter((post) => {
      if (post.published && post.status === 'published') return true;
      if (previewMode && isActiveStaff && post.status === 'draft') return true;
      return false;
    });
    return mode === 'compact' ? filtered.slice(0, 3) : filtered;
  }, [communityPosts, previewMode, isActiveStaff, mode]);

  return (
    <section
      id="our-community"
      className="py-24 md:py-32 bg-[#FAF8F3] border-t border-[#1D201D]/10"
    >
      <div className="max-w-[1440px] mx-auto px-6 md:px-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-3">
              AMBOSELI MANJARO · PEOPLE &amp; STEWARDSHIP
            </p>
            {mode === 'full' ? (
              <h1 className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] leading-[1.06] tracking-[0.02em] text-balance mb-4">
                OUR COMMUNITY
              </h1>
            ) : (
              <h2 className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.02em] text-balance mb-4">
                OUR COMMUNITY
              </h2>
            )}
            <p className="text-base md:text-lg text-[#1D201D]/80 leading-[1.65]">
              Stories, people and activities connected to Amboseli.
            </p>
          </div>

          {mode === 'compact' && visiblePosts.length > 0 && (
            <Link
              to="/community"
              className="inline-flex items-center gap-2.5 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-medium hover:text-[#6C523B] transition-colors whitespace-nowrap shrink-0 group"
            >
              <span>View Community Stories</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </Link>
          )}
        </div>

        {!communityPostsLoaded ? (
          <div
            role="status"
            aria-live="polite"
            className="border border-[#1D201D]/12 bg-white p-10 md:p-12 text-center max-w-2xl mx-auto"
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
            className="border border-red-200 bg-white p-10 md:p-12 text-center max-w-2xl mx-auto"
          >
            <p className="font-serif text-2xl text-[#1B3328] mb-2">
              Unable to Load Community Stories
            </p>
            <p className="text-sm text-[#1D201D]/75 leading-relaxed">
              {communityPostsError}
            </p>
          </div>
        ) : visiblePosts.length === 0 ? (
          <div className="border border-[#1D201D]/12 bg-white p-10 md:p-12 text-center max-w-2xl mx-auto">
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
                ? 'md:grid-cols-2 gap-10'
                : 'md:grid-cols-3 gap-9'
            }`}
          >
            {visiblePosts.map((post) => {
              const photoUrl = sanitizeMediaUrl(post.imageUrl);
              return (
                <article
                  key={post.id}
                  className="bg-white border border-[#1D201D]/12 flex flex-col"
                >
                  {photoUrl && (
                    <figure>
                      <div className="aspect-[16/10] overflow-hidden bg-[#E8DFCE]">
                        <SafeImage
                          src={photoUrl}
                          alt={post.imageAltText || post.title}
                          fallbackTitle={post.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      {post.caption && (
                        <figcaption className="px-6 pt-3 text-[11px] font-serif italic text-[#6C523B]">
                          {post.caption}
                        </figcaption>
                      )}
                    </figure>
                  )}

                  <div className="p-6 md:p-8 flex-1 flex flex-col">
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#6C523B] mb-3 font-mono tabular-nums">
                      {post.publishedDate && (
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{post.publishedDate}</span>
                        </span>
                      )}
                      {post.status === 'draft' && (
                        <span className="uppercase tracking-[0.14em] text-[#1B3328] font-semibold">
                          · Draft Preview
                        </span>
                      )}
                    </div>

                    <h3 className="font-serif text-2xl md:text-3xl text-[#1B3328] leading-snug mb-3 text-balance">
                      {post.title}
                    </h3>

                    <p className="text-sm text-[#1D201D]/80 leading-[1.72] whitespace-pre-line flex-1 mb-5">
                      {post.description}
                    </p>

                    {post.externalLinkUrl && (
                      <div className="pt-4 border-t border-[#1D201D]/10">
                        <a
                          href={post.externalLinkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 text-xs tracking-[0.16em] uppercase text-[#1B3328] font-semibold hover:text-[#6C523B] transition-colors"
                        >
                          <span>{post.externalLinkLabel || 'Read Full Story'}</span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
