import React, { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { GalleryItem } from '../types/cms';
import { SafeImage } from './SafeImage';
import { parseVideoSource } from '../lib/mediaUrls';

interface LightboxModalProps {
  items: GalleryItem[];
  activeIndex: number | null;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
}

export const LightboxModal: React.FC<LightboxModalProps> = ({
  items,
  activeIndex,
  onClose,
  onChangeIndex,
}) => {
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const isOpen = activeIndex !== null && items[activeIndex] !== undefined;

  useEffect(() => {
    if (!isOpen || activeIndex === null) return;

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        onChangeIndex((activeIndex + 1) % items.length);
      } else if (e.key === 'ArrowLeft') {
        onChangeIndex((activeIndex - 1 + items.length) % items.length);
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, activeIndex, items.length, onClose, onChangeIndex]);

  if (!isOpen || activeIndex === null) return null;

  const item = items[activeIndex];
  const parsedVideo = item.mediaType === 'video' ? parseVideoSource(item.url) : null;

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = e.changedTouches[0];
    if (!start || !touch || items.length <= 1) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) {
        onChangeIndex((activeIndex + 1) % items.length);
      } else {
        onChangeIndex((activeIndex - 1 + items.length) % items.length);
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="fixed inset-0 z-50 bg-[#11211A]/95 backdrop-blur-sm text-[#F6F3EC] flex flex-col justify-between p-4 md:p-8"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="text-xs tracking-[0.16em] uppercase text-[#C5A267]">
          <span>{item.category}</span>
          <span aria-hidden="true" className="mx-2 text-[#E8E1D3]/40">
            ·
          </span>
          <span className="tabular-nums text-[#E8E1D3]/75">
            {activeIndex + 1} / {items.length}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close lightbox"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center border border-[#E8E1D3]/25 hover:border-[#C5A267] hover:text-[#C5A267] transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="relative flex-1 flex items-center justify-center my-4 min-h-0">
        {items.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((activeIndex - 1 + items.length) % items.length)}
            aria-label="Previous media"
            className="hidden sm:flex min-w-[44px] min-h-[44px] items-center justify-center border border-[#E8E1D3]/20 hover:border-[#C5A267] hover:text-[#C5A267] transition-colors mr-4 cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        <div className="max-w-5xl max-h-full w-full h-full flex items-center justify-center overflow-hidden">
          {item.mediaType === 'video' && parsedVideo && parsedVideo.kind !== 'invalid' ? (
            parsedVideo.kind === 'embed' ? (
              <div className="w-full max-w-4xl aspect-video max-h-[75vh] bg-black">
                <iframe
                  key={parsedVideo.src}
                  src={parsedVideo.src}
                  title={item.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              </div>
            ) : (
              <video
                src={parsedVideo.src}
                controls
                autoPlay
                playsInline
                className="max-h-[75vh] max-w-full object-contain"
              />
            )
          ) : (
            <SafeImage
              src={item.url}
              alt={item.altText || item.title}
              fallbackTitle={item.title}
              loading="eager"
              className="max-h-[75vh] max-w-full object-contain"
            />
          )}
        </div>

        {items.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((activeIndex + 1) % items.length)}
            aria-label="Next media"
            className="hidden sm:flex min-w-[44px] min-h-[44px] items-center justify-center border border-[#E8E1D3]/20 hover:border-[#C5A267] hover:text-[#C5A267] transition-colors ml-4 cursor-pointer shrink-0"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="max-w-2xl mx-auto text-center space-y-2">
        {items.length > 1 && (
          <div className="flex sm:hidden items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => onChangeIndex((activeIndex - 1 + items.length) % items.length)}
              aria-label="Previous media"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center border border-[#E8E1D3]/25 hover:border-[#C5A267] cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="text-[11px] uppercase tracking-widest text-[#E8E1D3]/60">
              Swipe or tap
            </span>
            <button
              type="button"
              onClick={() => onChangeIndex((activeIndex + 1) % items.length)}
              aria-label="Next media"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center border border-[#E8E1D3]/25 hover:border-[#C5A267] cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        )}
        <h2 className="font-serif text-xl md:text-2xl text-[#F6F3EC]">{item.title}</h2>
        {item.caption && (
          <p className="text-sm text-[#E8E1D3]/75 mt-1 leading-relaxed">{item.caption}</p>
        )}
      </div>
    </div>
  );
};

