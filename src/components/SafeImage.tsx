import React, { useEffect, useState } from 'react';
import { Mountain } from 'lucide-react';
import { sanitizeMediaUrl } from '../lib/firebase';

interface SafeImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  fallbackTitle?: string;
  loading?: 'lazy' | 'eager';
  fetchPriority?: 'high' | 'low' | 'auto';
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = '',
  style,
  fallbackTitle,
  loading = 'lazy',
  fetchPriority = 'auto',
}) => {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeMediaUrl(src);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  if (!safeSrc || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        style={style}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#1B3328] via-[#223B2F] to-[#3B3327] text-[#E8E1D3] p-6 text-center ${className}`}
      >
        <Mountain className="w-8 h-8 text-[#C5A267]/80 mb-3 stroke-[1.25]" aria-hidden="true" />
        <span className="font-serif text-lg tracking-wide text-[#F6F3EC]">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      loading={loading}
      decoding="async"
      fetchPriority={fetchPriority}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      style={style}
      className={className}
    />
  );
};
