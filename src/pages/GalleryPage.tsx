import React, { useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { GALLERY_CATEGORIES, GalleryCategory } from '../types/cms';
import { isIllustrativeWildlifeAssetUrl } from '../lib/defaults';
import { SafeImage } from '../components/SafeImage';
import { LightboxModal } from '../components/LightboxModal';
import { parseVideoSource } from '../lib/mediaUrls';

export const GalleryPage: React.FC = () => {
  const { gallery } = useCampData();
  const [activeCategory, setActiveCategory] = useState<'All' | GalleryCategory>('All');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const publishedItems = useMemo(
    () => gallery.filter((item) => item.published),
    [gallery]
  );

  const filteredItems = useMemo(() => {
    if (activeCategory === 'All') return publishedItems;
    return publishedItems.filter((item) => item.category === activeCategory);
  }, [publishedItems, activeCategory]);

  return (
    <div className="pt-20 bg-[#F6F3EC] text-[#1D201D]">
      <section className="py-16 md:py-24 border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          <p className="text-xs tracking-[0.22em] uppercase text-[#6C523B] mb-4">
            Amboseli Manjaro Safari Camp · Amboseli, Kenya
          </p>
          <h1 className="font-serif text-4xl md:text-6xl text-[#1B3328] max-w-3xl leading-[1.08] text-balance mb-6">
            Photographic &amp; Motion Gallery
          </h1>
          <p className="text-base md:text-lg text-[#1D201D]/75 max-w-2xl leading-relaxed mb-10">
            Explore authentic camp photographs and motion moments across Amboseli Manjaro Safari Camp,
            our accommodation suites, dining spaces, and the surrounding Amboseli region.
          </p>

          {/* Interactive Category Filter Bar */}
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
                  }}
                  className={`px-4 py-2 text-xs tracking-[0.12em] uppercase transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selected
                      ? 'bg-[#1B3328] text-[#F6F3EC]'
                      : 'bg-[#EFEAE0] text-[#1D201D]/75 hover:bg-[#E4DDD0] hover:text-[#1B3328]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="py-16 md:py-24">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          {filteredItems.length === 0 ? (
            <div className="border border-[#1D201D]/12 bg-white p-12 text-center">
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
                className="px-6 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase cursor-pointer"
              >
                View All Media
              </button>
            </div>
          ) : (
            <div className="columns-1 sm:columns-2 lg:columns-3 gap-8 space-y-8">
              {filteredItems.map((item, idx) => {
                const parsedVideo =
                  item.mediaType === 'video' ? parseVideoSource(item.url) : null;
                const aspectClass =
                  item.aspectRatio === 'portrait'
                    ? 'aspect-[3/4]'
                    : item.aspectRatio === 'square'
                    ? 'aspect-square'
                    : 'aspect-[4/3]';
                const isIllustrative = isIllustrativeWildlifeAssetUrl(item.url);

                return (
                  <figure
                    key={item.id}
                    onClick={() => setLightboxIndex(idx)}
                    className="break-inside-avoid group cursor-pointer"
                  >
                    <div className={`relative overflow-hidden bg-[#E8E1D3] ${aspectClass}`}>
                      {item.mediaType === 'video' && parsedVideo && parsedVideo.kind !== 'invalid' ? (
                        <>
                          {parsedVideo.kind === 'embed' ? (
                            <div className="w-full h-full bg-[#11211A] flex flex-col items-center justify-end p-5 text-center">
                              <span className="text-[11px] uppercase tracking-[0.2em] text-[#C5A267]/90">
                                {parsedVideo.provider.toUpperCase()} Film
                              </span>
                            </div>
                          ) : (
                            <video
                              src={parsedVideo.src}
                              muted
                              playsInline
                              className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                            />
                          )}
                          <div className="absolute inset-0 bg-[#11211A]/25 flex items-center justify-center">
                            <span className="w-12 h-12 rounded-full bg-[#F6F3EC]/90 text-[#1B3328] flex items-center justify-center">
                              <Play className="w-5 h-5 ml-0.5" />
                            </span>
                          </div>
                        </>
                      ) : (
                        <SafeImage
                          src={item.url}
                          alt={item.altText || item.title}
                          fallbackTitle={item.title}
                          className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                        />
                      )}
                    </div>
                    <figcaption className="mt-3 flex items-baseline justify-between gap-4">
                      <div>
                        <h2 className="font-serif text-xl text-[#1B3328]">{item.title}</h2>
                        {item.caption && (
                          <p className="text-xs text-[#1D201D]/65 mt-0.5 line-clamp-2">
                            {item.caption}
                          </p>
                        )}
                      </div>
                      <span className="text-xs text-[#6C523B] whitespace-nowrap shrink-0">
                        {isIllustrative ? `Illustrative · ${item.category}` : item.category}
                      </span>
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <LightboxModal
        items={filteredItems}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
      />
    </div>
  );
};
