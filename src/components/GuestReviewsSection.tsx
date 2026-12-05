import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  ExternalLink,
  MessageSquarePlus,
  Star,
  X,
} from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { useTranslation } from '../contexts/TranslationContext';
import { sanitizeHttpsLink } from '../lib/mediaUrls';
import { computeSeparateSourceRatings } from '../lib/reviewsImport';
import {
  GuestReview,
  REVIEW_SOURCE_LABELS,
  ReviewSourcePlatform,
} from '../types/cms';
import { FloatingReveal, FloatingWords, LUXURY_EASE, SCROLL_VIEWPORT } from './FloatingText';

export const GOOGLE_BUSINESS_PROFILE_REVIEWS_URL =
  'https://maps.app.goo.gl/hSKULHebXmBGL5cx8';

interface GuestReviewsSectionProps {
  mode?: 'compact' | 'full';
}

const SOURCE_FILTER_ORDER: readonly ('ALL' | ReviewSourcePlatform)[] = [
  'ALL',
  'MANJARO_WEBSITE',
  'GOOGLE_BUSINESS_PROFILE',
  'PREVIOUS_WEBSITE',
  'FACEBOOK',
  'TRIPADVISOR',
  'OTHER',
];

function formatReviewDate(review: GuestReview): string {
  const raw = review.originalDate || review.visitDate || '';
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }
  return raw;
}

function getReviewerInitials(reviewerName: string): string {
  const words = reviewerName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'G';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || ''}${words[words.length - 1][0] || ''}`.toUpperCase();
}

function renderStars(rating: number) {
  return (
    <div
      className="inline-flex items-center gap-1 shrink-0"
      aria-label={`${rating} out of 5 stars`}
    >
      <span className="inline-flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((value) => (
          <Star
            key={value}
            className={`w-3 h-3 ${
              value <= rating
                ? 'fill-[#C5A267] text-[#C5A267]'
                : 'fill-transparent text-[#1D201D]/20'
            }`}
            aria-hidden="true"
          />
        ))}
      </span>
      <span
        translate="no"
        className="notranslate font-mono text-[11px] font-semibold text-[#1B3328] tabular-nums"
      >
        {rating.toFixed(1)}
      </span>
    </div>
  );
}

const GoogleBrandMark: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    aria-hidden="true"
    focusable="false"
  >
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.88-3.01c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.26v3.1A12 12 0 0 0 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.27A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.27v-3.1H1.26A12 12 0 0 0 0 12c0 1.93.46 3.76 1.26 5.37l4.01-3.1Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.26 6.63l4.01 3.1c.95-2.85 3.6-4.96 6.73-4.96Z"
    />
  </svg>
);

const ReviewerAvatar: React.FC<{ reviewerName: string; photoUrl?: string }> = ({
  reviewerName,
  photoUrl,
}) => {
  const [photoFailed, setPhotoFailed] = useState(false);
  const safePhoto = sanitizeHttpsLink(photoUrl);
  const initials = getReviewerInitials(reviewerName);

  if (safePhoto && !photoFailed) {
    return (
      <img
        src={safePhoto}
        alt={reviewerName}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setPhotoFailed(true)}
        className="w-10 h-10 rounded-full object-cover border border-[#C5A267]/45 shrink-0"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="w-10 h-10 rounded-full bg-[#1B3328] text-[#F6F3EC] border border-[#C5A267]/45 flex items-center justify-center shrink-0 font-serif text-sm font-semibold tracking-wider select-none"
    >
      {initials}
    </div>
  );
};

interface ReviewCardProps {
  review: GuestReview;
  isExpanded: boolean;
  onToggleExpand: (id: string) => void;
  index?: number;
  animateOnScroll?: boolean;
}

const ReviewCard: React.FC<ReviewCardProps> = ({
  review,
  isExpanded,
  onToggleExpand,
  index = 0,
  animateOnScroll = true,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const { language, status: translationStatus } = useTranslation();
  const [showOriginalText, setShowOriginalText] = useState(false);

  const sourceLabel =
    review.sourcePlatformLabel || REVIEW_SOURCE_LABELS[review.sourcePlatform];
  const dateLabel = formatReviewDate(review);
  const fullText = review.originalReviewText || review.reviewText || '';
  const isLongText = fullText.length > 135 || fullText.split('\n').length > 3;
  const safeOriginalUrl = sanitizeHttpsLink(review.originalUrl);
  const canInspectOriginal = language !== 'en' && translationStatus === 'active';

  const shouldAnimate = animateOnScroll && !prefersReducedMotion;

  return (
    <motion.article
      initial={shouldAnimate ? { opacity: 0, y: 18 } : false}
      whileInView={shouldAnimate ? { opacity: 1, y: 0 } : undefined}
      viewport={shouldAnimate ? SCROLL_VIEWPORT : undefined}
      transition={
        shouldAnimate
          ? {
              duration: 0.6,
              delay: Math.min((index % 3) * 0.06, 0.2),
              ease: LUXURY_EASE,
            }
          : undefined
      }
      className="bg-[#FAF8F3] border border-[#1D201D]/10 rounded-2xl p-4 md:p-5 shadow-[0_6px_20px_-14px_rgba(17,33,26,0.2)] hover:shadow-[0_12px_28px_-14px_rgba(17,33,26,0.26)] transition-all duration-200 flex flex-col justify-between gap-3"
    >
      <div className="space-y-3">
        <header className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <ReviewerAvatar
              reviewerName={review.reviewerName}
              photoUrl={review.reviewerPhotoUrl}
            />
            <div className="min-w-0">
              <h3
                translate="no"
                className="notranslate font-serif text-base md:text-lg text-[#1B3328] leading-tight font-medium truncate"
                title={review.reviewerName}
              >
                {review.reviewerName}
              </h3>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#6C523B]/85 mt-0.5 tabular-nums">
                {dateLabel && (
                  <span translate="no" className="notranslate">
                    {dateLabel}
                  </span>
                )}
                {dateLabel && <span aria-hidden="true">·</span>}
                <span className="truncate">{sourceLabel}</span>
              </div>
            </div>
          </div>

          <div className="pt-0.5">{renderStars(review.rating)}</div>
        </header>

        <div className="space-y-1.5">
          <p
            className={`text-[13px] md:text-sm text-[#1D201D]/82 leading-[1.6] whitespace-pre-line ${
              isLongText && !isExpanded ? 'line-clamp-3' : ''
            }`}
          >
            “{fullText}”
          </p>

          <div className="flex flex-wrap items-center gap-3">
            {isLongText && (
              <button
                type="button"
                onClick={() => onToggleExpand(review.id)}
                aria-expanded={isExpanded}
                className="inline-flex items-center text-[11px] font-semibold tracking-[0.12em] uppercase text-[#1B3328] hover:text-[#6C523B] underline decoration-[#C5A267]/60 underline-offset-4 cursor-pointer"
              >
                {isExpanded ? 'Read less' : 'Read more'}
              </button>
            )}

            {canInspectOriginal && (
              <button
                type="button"
                onClick={() => setShowOriginalText((prev) => !prev)}
                aria-expanded={showOriginalText}
                className="inline-flex items-center text-[11px] font-medium tracking-[0.1em] uppercase text-[#6C523B] hover:text-[#1B3328] underline decoration-[#C5A267]/50 underline-offset-4 cursor-pointer"
              >
                {showOriginalText ? 'Hide original text' : 'View original text'}
              </button>
            )}
          </div>

          {canInspectOriginal && showOriginalText && (
            <div
              translate="no"
              className="notranslate mt-2 p-3 rounded-xl bg-white/85 border border-[#1D201D]/10 text-xs text-[#1D201D]/78 leading-relaxed whitespace-pre-line"
            >
              <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6C523B] mb-1">
                Original Review
              </span>
              “{fullText}”
            </div>
          )}
        </div>

        {review.replyText && (
          <div className="border-t border-[#1D201D]/8 pt-2.5 text-xs text-[#1D201D]/72">
            <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#6C523B] mb-0.5">
              Amboseli Manjaro Team
              {review.replyDate && (
                <span translate="no" className="notranslate">
                  {' '}
                  · {review.replyDate}
                </span>
              )}
            </p>
            <p className="leading-relaxed line-clamp-2">{review.replyText}</p>
          </div>
        )}
      </div>

      {safeOriginalUrl && (
        <footer className="pt-2 border-t border-[#1D201D]/8 flex items-center justify-end">
          <a
            href={safeOriginalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.12em] text-[#1B3328] hover:text-[#6C523B] transition-colors"
          >
            <span>View Original</span>
            <ExternalLink className="w-3 h-3 text-[#C5A267]" aria-hidden="true" />
          </a>
        </footer>
      )}
    </motion.article>
  );
};

export const GuestReviewsSection: React.FC<GuestReviewsSectionProps> = ({
  mode = 'compact',
}) => {
  const { reviews, submitGuestReview } = useCampData();

  const publishedReviews = useMemo(
    () => reviews.filter((r) => r.status === 'published'),
    [reviews]
  );

  const [sourceFilter, setSourceFilter] = useState<'ALL' | ReviewSourcePlatform>('ALL');
  const [showAllModal, setShowAllModal] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(mode === 'full');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const toggleReviewExpand = (reviewId: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [reviewId]: !prev[reviewId],
    }));
  };

  // Leave a review form state
  const [reviewerName, setReviewerName] = useState('');
  const [rating, setRating] = useState<number>(5);
  const [reviewText, setReviewText] = useState('');
  const [visitDate, setVisitDate] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  const sourceStats = useMemo(
    () => computeSeparateSourceRatings(publishedReviews),
    [publishedReviews]
  );

  const availableSources = useMemo(() => {
    return SOURCE_FILTER_ORDER.filter((src) => {
      if (src === 'ALL') return true;
      return publishedReviews.some((r) => r.sourcePlatform === src);
    });
  }, [publishedReviews]);

  const filteredPublished = useMemo(() => {
    if (sourceFilter === 'ALL') return publishedReviews;
    return publishedReviews.filter((r) => r.sourcePlatform === sourceFilter);
  }, [publishedReviews, sourceFilter]);

  const displayedReviews = useMemo(() => {
    if (mode === 'full') return filteredPublished;
    return publishedReviews.slice(0, 3);
  }, [mode, filteredPublished, publishedReviews]);

  const todayIso = new Date().toISOString().slice(0, 10);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(false);

    // Silent spam trap
    if (honeypot.trim().length > 0) {
      setSubmitSuccess(true);
      setReviewerName('');
      setReviewText('');
      setVisitDate('');
      return;
    }

    if (reviewerName.trim().length < 2) {
      setSubmitError('Please enter your name.');
      return;
    }
    if (reviewText.trim().length < 10) {
      setSubmitError('Please write at least 10 characters describing your stay.');
      return;
    }

    setSubmitting(true);
    try {
      await submitGuestReview({
        reviewerName,
        rating,
        reviewText,
        visitDate,
      });
      setSubmitSuccess(true);
      setReviewerName('');
      setRating(5);
      setReviewText('');
      setVisitDate('');
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to submit your review right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const sourceSummaries = (
    [
      'MANJARO_WEBSITE',
      'GOOGLE_BUSINESS_PROFILE',
      'PREVIOUS_WEBSITE',
      'FACEBOOK',
      'TRIPADVISOR',
      'OTHER',
    ] as ReviewSourcePlatform[]
  )
    .map((p) => sourceStats[p])
    .filter((s) => s.publishedCount > 0);

  return (
    <section
      id="guest-reviews"
      className={`${
        mode === 'compact' ? 'py-10 md:py-12' : 'py-12 md:py-16'
      } bg-[#EFEAE0] border-t border-[#1D201D]/10`}
    >
      <div className="max-w-[1440px] mx-auto px-6 md:px-12">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-5">
          <div className="max-w-2xl">
            <FloatingReveal immediate={mode === 'full'} delay={0}>
              <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#6C523B] mb-1">
                Experiences Shared
              </p>
            </FloatingReveal>
            {mode === 'full' ? (
              <FloatingWords
                as="h1"
                immediate
                delay={0.07}
                text="Guest Reviews"
                className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.015em] text-balance mb-1.5"
              />
            ) : (
              <FloatingWords
                as="h2"
                delay={0.07}
                text="Guest Reviews"
                className="font-serif font-normal text-2xl md:text-3xl text-[#1B3328] leading-[1.12] tracking-[0.01em] text-balance mb-1"
              />
            )}
            <FloatingReveal immediate={mode === 'full'} delay={0.16}>
              <p className="text-sm text-[#1D201D]/75 leading-relaxed">
                Read what our guests say about their experience at Amboseli Manjaro.
              </p>
            </FloatingReveal>
          </div>

          <FloatingReveal immediate={mode === 'full'} delay={0.14}>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <a
                href={GOOGLE_BUSINESS_PROFILE_REVIEWS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-[11px] font-semibold tracking-[0.14em] uppercase hover:bg-[#11211A] transition-colors whitespace-nowrap shrink-0"
              >
                <span className="inline-flex items-center justify-center w-4 h-4 rounded-sm bg-white p-0.5 shrink-0">
                  <GoogleBrandMark className="w-3 h-3" />
                </span>
                <span>Read Our Google Reviews</span>
                <ExternalLink className="w-3 h-3 text-[#C5A267]" aria-hidden="true" />
              </a>

              <button
                type="button"
                onClick={() => setShowReviewForm((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#1B3328]/25 text-[#1B3328] text-[11px] font-medium tracking-[0.14em] uppercase hover:border-[#1B3328] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <MessageSquarePlus className="w-3.5 h-3.5 text-[#C5A267]" aria-hidden="true" />
                <span>Leave a Review</span>
              </button>

              {mode === 'compact' && (
                <>
                  {publishedReviews.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAllModal(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#1B3328]/25 text-[#1B3328] text-[11px] font-medium tracking-[0.14em] uppercase hover:border-[#1B3328] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>View All ({publishedReviews.length})</span>
                    </button>
                  )}
                  <Link
                    to="/reviews"
                    className="inline-flex items-center gap-1 text-[11px] tracking-[0.14em] uppercase text-[#6C523B] hover:text-[#1B3328] px-2 py-1.5 whitespace-nowrap shrink-0"
                  >
                    <span>Reviews Page</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </>
              )}
            </div>
          </FloatingReveal>
        </div>

        {/* Compact Google Attribution Line */}
        <div className="flex flex-wrap items-center gap-2 pb-4 mb-6 border-b border-[#1D201D]/10 text-xs text-[#6C523B]">
          <GoogleBrandMark className="w-3.5 h-3.5 shrink-0" />
          <span>
            Business profile &amp; verified reviews hosted on{' '}
            <span translate="no" className="notranslate font-medium text-[#1D201D]">
              Google
            </span>
          </span>
        </div>

        {/* Separate Authentic Source Summaries (Never combines Google & website into one blended score) */}
        {sourceSummaries.length > 0 && (
          <div className="flex flex-wrap gap-x-6 gap-y-2 pb-4 mb-6 border-b border-[#1D201D]/10 text-xs text-[#1D201D]/80">
            {sourceSummaries.map((stat) => (
              <div key={stat.platform} className="flex items-center gap-1.5 tabular-nums">
                <span className="uppercase tracking-[0.12em] text-[#6C523B] font-medium text-[11px]">
                  {stat.label}:
                </span>
                <span className="font-semibold text-[#1B3328]">
                  {stat.averagePublishedRating?.toFixed(1)} / 5
                </span>
                <span className="text-[#1D201D]/60">
                  ({stat.publishedCount} {stat.publishedCount === 1 ? 'review' : 'reviews'})
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Source filter tabs when on full page */}
        {mode === 'full' && publishedReviews.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-6">
            {availableSources.map((src) => {
              const active = sourceFilter === src;
              const label = src === 'ALL' ? 'All Sources' : REVIEW_SOURCE_LABELS[src];
              return (
                <button
                  key={src}
                  type="button"
                  onClick={() => setSourceFilter(src)}
                  className={`px-3.5 py-1.5 rounded-lg text-[11px] tracking-[0.12em] uppercase border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]'
                      : 'bg-[#FAF8F3] text-[#1D201D]/75 border-[#1D201D]/15 hover:border-[#1B3328]/40'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {/* Review Submission Form */}
        {showReviewForm && (
          <form
            onSubmit={handleReviewSubmit}
            className="mb-8 bg-[#FAF8F3] border border-[#1D201D]/12 rounded-2xl p-6 md:p-8 max-w-3xl shadow-[0_10px_28px_-16px_rgba(17,33,26,0.2)]"
          >
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <p className="text-[11px] tracking-[0.2em] uppercase text-[#6C523B] mb-1">
                  Share Your Visit
                </p>
                <h3 className="font-serif text-2xl text-[#1B3328]">
                  Leave a Guest Review
                </h3>
              </div>
              {mode === 'compact' && (
                <button
                  type="button"
                  onClick={() => setShowReviewForm(false)}
                  aria-label="Close review form"
                  className="p-2 rounded-lg text-[#1D201D]/60 hover:text-[#1B3328] hover:bg-[#1D201D]/5 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {submitSuccess && (
              <div
                role="status"
                className="mb-5 p-4 rounded-xl bg-[#1B3328]/10 border border-[#1B3328]/25 text-sm text-[#1B3328]"
              >
                Thank you for sharing your experience. Your review has been received and awaits
                camp team verification before appearing on the website.
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                className="mb-5 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900"
              >
                {submitError}
              </div>
            )}

            {/* Honeypot spam trap */}
            <div className="sr-only" aria-hidden="true">
              <label htmlFor="review-website-field">Website</label>
              <input
                id="review-website-field"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <div>
                <label
                  htmlFor="guest-review-name"
                  className="block text-[11px] tracking-[0.14em] uppercase text-[#6C523B] mb-1.5"
                >
                  Guest Name *
                </label>
                <input
                  id="guest-review-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={reviewerName}
                  onChange={(e) => setReviewerName(e.target.value)}
                  placeholder="Your full name or initials"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
                />
              </div>

              <div>
                <label
                  htmlFor="guest-review-visit-date"
                  className="block text-[11px] tracking-[0.14em] uppercase text-[#6C523B] mb-1.5"
                >
                  Date of Stay (Optional)
                </label>
                <input
                  id="guest-review-visit-date"
                  type="date"
                  max={todayIso}
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
                />
              </div>
            </div>

            <div className="mb-4">
              <span className="block text-[11px] tracking-[0.14em] uppercase text-[#6C523B] mb-1.5">
                Star Rating *
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {[1, 2, 3, 4, 5].map((starVal) => (
                  <button
                    key={starVal}
                    type="button"
                    onClick={() => setRating(starVal)}
                    aria-label={`Rate ${starVal} out of 5 stars`}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                      starVal <= rating
                        ? 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]'
                        : 'bg-white text-[#1D201D]/70 border-[#1D201D]/15 hover:border-[#1B3328]/40'
                    }`}
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${
                        starVal <= rating ? 'fill-[#C5A267] text-[#C5A267]' : 'text-[#1D201D]/40'
                      }`}
                    />
                    <span>{starVal}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-5">
              <label
                htmlFor="guest-review-text"
                className="block text-[11px] tracking-[0.14em] uppercase text-[#6C523B] mb-1.5"
              >
                Your Review *
              </label>
              <textarea
                id="guest-review-text"
                required
                rows={3}
                minLength={10}
                maxLength={3000}
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                placeholder="Tell future guests about your stay, the viewing deck, wildlife around camp, or our team..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs text-[#1D201D]/60">
                No account is required. Submitted reviews are checked by camp management before publishing.
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-[11px] font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Submit Review'}
              </button>
            </div>
          </form>
        )}

        {/* Published Reviews Grid */}
        {displayedReviews.length === 0 ? (
          <div className="bg-[#FAF8F3] border border-[#1D201D]/10 rounded-2xl p-6 md:p-7 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-[0_6px_20px_-14px_rgba(17,33,26,0.18)]">
            <div className="max-w-2xl space-y-1">
              <p className="font-serif text-xl md:text-2xl text-[#1B3328]">
                Share Your Amboseli Experience
              </p>
              <p className="text-sm text-[#1D201D]/75 leading-relaxed">
                Approved guest reviews from stays at Amboseli Manjaro appear here once verified by
                camp management.
              </p>
            </div>
            {!showReviewForm && (
              <button
                type="button"
                onClick={() => setShowReviewForm(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-[11px] font-semibold tracking-[0.14em] uppercase hover:bg-[#11211A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <MessageSquarePlus className="w-3.5 h-3.5 text-[#C5A267]" aria-hidden="true" />
                <span>Leave a Review</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayedReviews.map((review, idx) => (
              <ReviewCard
                key={review.id}
                review={review}
                index={idx}
                isExpanded={Boolean(expandedIds[review.id])}
                onToggleExpand={toggleReviewExpand}
              />
            ))}
          </div>
        )}
      </div>

      {/* View All Reviews Modal (when triggered from Homepage) */}
      {showAllModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="all-reviews-modal-title"
          className="fixed inset-0 z-50 bg-[#11211A]/80 backdrop-blur-xs flex items-center justify-center p-4 md:p-8"
        >
          <div className="bg-[#EFEAE0] text-[#1D201D] w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl overflow-hidden border border-[#C5A267]/30 shadow-2xl">
            <div className="px-6 md:px-7 py-4 bg-[#FAF8F3] border-b border-[#1D201D]/10 flex items-center justify-between gap-4">
              <div>
                <p className="text-[11px] tracking-[0.2em] uppercase text-[#6C523B]">
                  Amboseli Manjaro
                </p>
                <h3 id="all-reviews-modal-title" className="font-serif text-2xl text-[#1B3328]">
                  All Published Guest Reviews ({publishedReviews.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAllModal(false)}
                aria-label="Close all reviews dialog"
                className="p-2 rounded-lg text-[#1D201D]/65 hover:text-[#1B3328] hover:bg-[#1D201D]/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 md:px-7 py-3 bg-[#FAF8F3] border-b border-[#1D201D]/10 flex flex-wrap gap-2">
              {availableSources.map((src) => {
                const active = sourceFilter === src;
                const label = src === 'ALL' ? 'All Sources' : REVIEW_SOURCE_LABELS[src];
                return (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setSourceFilter(src)}
                    className={`px-3.5 py-1.5 rounded-lg text-[11px] tracking-[0.12em] uppercase border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]'
                        : 'bg-white text-[#1D201D]/75 border-[#1D201D]/15'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="p-5 md:p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredPublished.map((review) => (
                <ReviewCard
                  key={review.id}
                  review={review}
                  animateOnScroll={false}
                  isExpanded={Boolean(expandedIds[review.id])}
                  onToggleExpand={toggleReviewExpand}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
