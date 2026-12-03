import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ExternalLink,
  MessageSquarePlus,
  Star,
  X,
} from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { computeSeparateSourceRatings } from '../lib/reviewsImport';
import {
  GuestReview,
  REVIEW_SOURCE_LABELS,
  ReviewSourcePlatform,
} from '../types/cms';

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
  return review.originalDate || review.visitDate || '';
}

function renderStars(rating: number) {
  return (
    <div className="inline-flex items-center gap-1.5" aria-label={`${rating} out of 5 stars`}>
      <span className="inline-flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((value) => (
          <Star
            key={value}
            className={`w-3.5 h-3.5 ${
              value <= rating
                ? 'fill-[#C5A267] text-[#C5A267]'
                : 'fill-transparent text-[#1D201D]/20'
            }`}
            aria-hidden="true"
          />
        ))}
      </span>
      <span className="font-mono text-[11px] font-semibold text-[#1B3328] tabular-nums">
        {rating}/5
      </span>
    </div>
  );
}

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
    return publishedReviews.slice(0, 6);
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

  const renderReviewCard = (review: GuestReview) => {
    const sourceLabel =
      review.sourcePlatformLabel || REVIEW_SOURCE_LABELS[review.sourcePlatform];
    const dateLabel = formatReviewDate(review);
    const fullText = review.originalReviewText || review.reviewText || '';
    const isLongText = fullText.length > 175 || fullText.split('\n').length > 3;
    const isExpanded = Boolean(expandedIds[review.id]);

    return (
      <article
        key={review.id}
        className="bg-[#FAF8F3] border border-[#1D201D]/12 p-6 md:p-7 flex flex-col justify-between gap-4"
      >
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {renderStars(review.rating)}
            <span className="text-[11px] font-medium tracking-[0.14em] uppercase text-[#6C523B] border-b border-[#C5A267]/40 pb-0.5">
              {sourceLabel}
            </span>
          </div>

          <div className="space-y-2">
            <p
              className={`text-sm md:text-base text-[#1D201D]/85 leading-[1.7] whitespace-pre-line ${
                isLongText && !isExpanded ? 'line-clamp-4' : ''
              }`}
            >
              “{fullText}”
            </p>

            {isLongText && (
              <button
                type="button"
                onClick={() => toggleReviewExpand(review.id)}
                aria-expanded={isExpanded}
                className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#1B3328] hover:text-[#6C523B] underline decoration-[#C5A267]/60 underline-offset-4 cursor-pointer"
              >
                {isExpanded ? 'READ LESS' : 'READ MORE'}
              </button>
            )}
          </div>

          {review.replyText && (
            <div className="border-t border-[#1D201D]/10 pt-3.5 text-xs text-[#1D201D]/75">
              <p className="uppercase tracking-[0.14em] text-[#6C523B] mb-1">
                Response from Amboseli Manjaro
                {review.replyDate ? ` · ${review.replyDate}` : ''}
              </p>
              <p className="leading-relaxed">{review.replyText}</p>
            </div>
          )}
        </div>

        <footer className="pt-4 border-t border-[#1D201D]/10 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <p className="font-serif text-lg text-[#1B3328]">{review.reviewerName}</p>
            {dateLabel && (
              <p className="text-[#1D201D]/55 font-mono text-[11px] tabular-nums">
                {dateLabel}
              </p>
            )}
          </div>

          {review.originalUrl && (
            <a
              href={review.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-[#1B3328] hover:text-[#6C523B] transition-colors"
            >
              <span>Original</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          )}
        </footer>
      </article>
    );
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
        mode === 'compact' ? 'py-16 md:py-22' : 'py-20 md:py-28'
      } bg-[#EFEAE0] border-t border-[#1D201D]/10`}
    >
      <div className="max-w-[1440px] mx-auto px-6 md:px-12">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-3">
              AMBOSELI MANJARO · EXPERIENCES SHARED
            </p>
            {mode === 'full' ? (
              <h1 className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] leading-[1.06] tracking-[0.02em] text-balance mb-4">
                GUEST REVIEWS
              </h1>
            ) : (
              <h2 className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.02em] text-balance mb-4">
                GUEST REVIEWS
              </h2>
            )}
            <p className="text-base md:text-lg text-[#1D201D]/80 leading-[1.65]">
              Experiences shared by guests who have visited Manjaro.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowReviewForm((prev) => !prev)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors cursor-pointer"
            >
              <MessageSquarePlus className="w-4 h-4 text-[#C5A267]" aria-hidden="true" />
              <span>LEAVE A REVIEW</span>
            </button>

            {mode === 'compact' && (
              <>
                {publishedReviews.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAllModal(true)}
                    className="inline-flex items-center gap-2 px-6 py-3 border border-[#1B3328]/35 text-[#1B3328] text-xs font-medium tracking-[0.16em] uppercase hover:border-[#1B3328] transition-colors cursor-pointer"
                  >
                    <span>VIEW ALL REVIEWS ({publishedReviews.length})</span>
                  </button>
                )}
                <Link
                  to="/reviews"
                  className="inline-flex items-center gap-1.5 text-xs tracking-[0.16em] uppercase text-[#6C523B] hover:text-[#1B3328] px-2 py-2"
                >
                  <span>Reviews Page</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Separate Authentic Source Summaries (Never combines Google & website into one blended score) */}
        {sourceSummaries.length > 0 && (
          <div className="flex flex-wrap gap-x-8 gap-y-3 pb-8 mb-10 border-b border-[#1D201D]/12 text-xs text-[#1D201D]/80">
            {sourceSummaries.map((stat) => (
              <div key={stat.platform} className="flex items-center gap-2 tabular-nums">
                <span className="uppercase tracking-[0.14em] text-[#6C523B] font-medium">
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

        {/* Source filter tabs when on full page or when modal is open */}
        {mode === 'full' && publishedReviews.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-10">
            {availableSources.map((src) => {
              const active = sourceFilter === src;
              const label = src === 'ALL' ? 'All Sources' : REVIEW_SOURCE_LABELS[src];
              return (
                <button
                  key={src}
                  type="button"
                  onClick={() => setSourceFilter(src)}
                  className={`px-4 py-2 text-xs tracking-[0.14em] uppercase border transition-colors cursor-pointer ${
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
            className="mb-14 bg-[#FAF8F3] border border-[#1D201D]/15 p-7 md:p-10 max-w-3xl"
          >
            <div className="flex items-start justify-between gap-4 mb-6">
              <div>
                <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B] mb-1">
                  Share Your Visit
                </p>
                <h3 className="font-serif text-2xl md:text-3xl text-[#1B3328]">
                  Leave a Guest Review
                </h3>
              </div>
              {mode === 'compact' && (
                <button
                  type="button"
                  onClick={() => setShowReviewForm(false)}
                  aria-label="Close review form"
                  className="p-2 text-[#1D201D]/60 hover:text-[#1B3328] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {submitSuccess && (
              <div
                role="status"
                className="mb-6 p-4 bg-[#1B3328]/10 border border-[#1B3328]/25 text-sm text-[#1B3328]"
              >
                Thank you for sharing your experience. Your review has been received and awaits
                camp team verification before appearing on the website.
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                className="mb-6 p-4 bg-red-50 border border-red-200 text-sm text-red-900"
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

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">
              <div>
                <label
                  htmlFor="guest-review-name"
                  className="block text-xs tracking-[0.14em] uppercase text-[#6C523B] mb-2"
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
                  className="w-full px-3.5 py-2.5 bg-white border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
                />
              </div>

              <div>
                <label
                  htmlFor="guest-review-visit-date"
                  className="block text-xs tracking-[0.14em] uppercase text-[#6C523B] mb-2"
                >
                  Date of Stay (Optional)
                </label>
                <input
                  id="guest-review-visit-date"
                  type="date"
                  max={todayIso}
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
                />
              </div>
            </div>

            <div className="mb-5">
              <span className="block text-xs tracking-[0.14em] uppercase text-[#6C523B] mb-2">
                Star Rating *
              </span>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((starVal) => (
                  <button
                    key={starVal}
                    type="button"
                    onClick={() => setRating(starVal)}
                    aria-label={`Rate ${starVal} out of 5 stars`}
                    className={`inline-flex items-center gap-1 px-3 py-2 border text-xs transition-colors cursor-pointer ${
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

            <div className="mb-6">
              <label
                htmlFor="guest-review-text"
                className="block text-xs tracking-[0.14em] uppercase text-[#6C523B] mb-2"
              >
                Your Review *
              </label>
              <textarea
                id="guest-review-text"
                required
                rows={4}
                minLength={10}
                maxLength={3000}
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                placeholder="Tell future guests about your stay, the viewing deck, wildlife around camp, or our team..."
                className="w-full px-3.5 py-2.5 bg-white border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs text-[#1D201D]/60">
                No account is required. Submitted reviews are checked by camp management before publishing.
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="px-7 py-3 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#11211A] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'SUBMIT REVIEW'}
              </button>
            </div>
          </form>
        )}

        {/* Published Reviews Grid */}
        {displayedReviews.length === 0 ? (
          <div className="bg-[#FAF8F3] border border-[#1D201D]/12 p-10 md:p-12 text-center max-w-2xl mx-auto space-y-4">
            <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#6C523B]">
              AMBOSELI MANJARO · GUEST IMPRESSIONS
            </p>
            <h3 className="font-serif text-2xl md:text-3xl text-[#1B3328]">
              Share Your Amboseli Experience
            </h3>
            <p className="text-sm md:text-base text-[#1D201D]/75 leading-relaxed">
              Approved guest reviews from stays at Amboseli Manjaro will appear here once reviewed by
              camp management. Stayed with us? We welcome your genuine feedback.
            </p>
            {!showReviewForm && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowReviewForm(true)}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors cursor-pointer"
                >
                  <MessageSquarePlus className="w-4 h-4 text-[#C5A267]" aria-hidden="true" />
                  <span>LEAVE A REVIEW</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
            {displayedReviews.map((review) => renderReviewCard(review))}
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
          <div className="bg-[#EFEAE0] text-[#1D201D] w-full max-w-5xl max-h-[90vh] flex flex-col border border-[#C5A267]/30 shadow-2xl">
            <div className="px-6 md:px-8 py-5 bg-[#FAF8F3] border-b border-[#1D201D]/10 flex items-center justify-between gap-4">
              <div>
                <p className="text-[11px] tracking-[0.2em] uppercase text-[#6C523B]">
                  AMBOSELI MANJARO
                </p>
                <h3 id="all-reviews-modal-title" className="font-serif text-2xl md:text-3xl text-[#1B3328]">
                  All Published Guest Reviews ({publishedReviews.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAllModal(false)}
                aria-label="Close all reviews dialog"
                className="p-2 text-[#1D201D]/65 hover:text-[#1B3328] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 md:px-8 pt-4 pb-3 bg-[#FAF8F3] border-b border-[#1D201D]/10 flex flex-wrap gap-2">
              {availableSources.map((src) => {
                const active = sourceFilter === src;
                const label = src === 'ALL' ? 'All Sources' : REVIEW_SOURCE_LABELS[src];
                return (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setSourceFilter(src)}
                    className={`px-3.5 py-1.5 text-[11px] tracking-[0.14em] uppercase border transition-colors cursor-pointer ${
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

            <div className="p-6 md:p-8 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-6">
              {filteredPublished.map((review) => renderReviewCard(review))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
