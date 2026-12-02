import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Check,
  CheckCircle2,
  ExternalLink,
  EyeOff,
  FileSpreadsheet,
  Globe,
  History,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useCampData } from '../../contexts/CampDataContext';
import {
  computeSeparateSourceRatings,
  normalizeReviewCandidate,
  parseCsvReviews,
  parseJsonReviews,
  ReviewImportCandidate,
} from '../../lib/reviewsImport';
import {
  GoogleBusinessConnectionStatus,
  GuestReview,
  REVIEW_SOURCE_LABELS,
  ReviewSourcePlatform,
  ReviewStatus,
} from '../../types/cms';

type ReviewFilterTab =
  | 'all'
  | 'website'
  | 'previous'
  | 'google'
  | 'facebook'
  | 'tripadvisor'
  | 'other'
  | 'pending'
  | 'published'
  | 'rejected_hidden';

type ConnectorDrawer = 'none' | 'gbp' | 'previous' | 'other_platforms' | 'logs';

interface GbpLocationSummary {
  name: string;
  title: string;
  accountName: string;
  accountDisplayName: string;
  storeCode?: string;
  mapsUri?: string;
}

interface GbpSyncApiResult {
  locationName: string;
  locationTitle: string;
  googleAverageRating: number | null;
  googleTotalReviewCount: number | null;
  reviews: Array<{
    externalReviewId: string;
    reviewerName: string;
    rating: number;
    originalReviewText: string;
    originalDate: string;
    originalUrl: string;
    replyText: string;
    replyDate: string;
  }>;
  fetchedAt: string;
}

function getStatusBadgeClass(status: ReviewStatus): string {
  switch (status) {
    case 'published':
      return 'bg-[#1B3328]/10 text-[#1B3328] border-[#1B3328]/25';
    case 'pending':
    case 'imported':
      return 'bg-amber-50 text-amber-900 border-amber-300';
    case 'hidden':
    case 'rejected':
    case 'archived':
    default:
      return 'bg-[#1D201D]/10 text-[#1D201D]/70 border-[#1D201D]/20';
  }
}

export const AdminReviewsTab: React.FC = () => {
  const {
    reviews,
    reviewSyncLogs,
    importReviewsBatch,
    moderateReview,
    deleteReview,
    user,
    isOwner,
    canManageContent,
  } = useCampData();

  const [activeFilterTab, setActiveFilterTab] = useState<ReviewFilterTab>('all');
  const [search, setSearch] = useState('');
  const [ratingFilter, setRatingFilter] = useState<number>(0);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Moderation drafts
  const [reviewTextDraft, setReviewTextDraft] = useState('');
  const [moderationNoteDraft, setModerationNoteDraft] = useState('');
  const [replyTextDraft, setReplyTextDraft] = useState('');
  const [replyDateDraft, setReplyDateDraft] = useState('');
  const [originalUrlDraft, setOriginalUrlDraft] = useState('');
  const [sourceLabelDraft, setSourceLabelDraft] = useState('');
  const [savingMod, setSavingMod] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<ConnectorDrawer>('none');

  // GBP OAuth & Sync State
  const [gbpStatus, setGbpStatus] = useState<GoogleBusinessConnectionStatus | null>(null);
  const [gbpLoading, setGbpLoading] = useState(false);
  const [gbpLocations, setGbpLocations] = useState<GbpLocationSummary[]>([]);
  const [selectedLocationName, setSelectedLocationName] = useState('');
  const [gbpError, setGbpError] = useState<string | null>(null);
  const [gbpNotice, setGbpNotice] = useState<string | null>(null);

  // Previous Website Migration State
  const [prevMode, setPrevMode] = useState<'csv' | 'json' | 'manual'>('csv');
  const [prevRawText, setPrevRawText] = useState('');
  const [prevPreview, setPrevPreview] = useState<{
    candidates: ReviewImportCandidate[];
    errors: string[];
  } | null>(null);
  const [prevImporting, setPrevImporting] = useState(false);

  // Manual entry (Previous Website or Other Platforms)
  const [manualPlatform, setManualPlatform] = useState<ReviewSourcePlatform>('FACEBOOK');
  const [manualCustomLabel, setManualCustomLabel] = useState('');
  const [manualReviewerName, setManualReviewerName] = useState('');
  const [manualRating, setManualRating] = useState(5);
  const [manualDate, setManualDate] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [manualExternalId, setManualExternalId] = useState('');
  const [manualText, setManualText] = useState('');
  const [manualReply, setManualReply] = useState('');
  const [manualSubmitting, setManualSubmitting] = useState(false);

  const sourceRatings = useMemo(() => computeSeparateSourceRatings(reviews), [reviews]);

  const latestGbpLog = useMemo(
    () =>
      reviewSyncLogs.find(
        (log) =>
          log.sourcePlatform === 'GOOGLE_BUSINESS_PROFILE' &&
          typeof log.googleAverageRating === 'number'
      ),
    [reviewSyncLogs]
  );

  const countsByTab = useMemo(() => {
    return {
      all: reviews.length,
      website: reviews.filter((r) => r.sourcePlatform === 'MANJARO_WEBSITE').length,
      previous: reviews.filter((r) => r.sourcePlatform === 'PREVIOUS_WEBSITE').length,
      google: reviews.filter((r) => r.sourcePlatform === 'GOOGLE_BUSINESS_PROFILE').length,
      facebook: reviews.filter((r) => r.sourcePlatform === 'FACEBOOK').length,
      tripadvisor: reviews.filter((r) => r.sourcePlatform === 'TRIPADVISOR').length,
      other: reviews.filter((r) => r.sourcePlatform === 'OTHER').length,
      pending: reviews.filter((r) => r.status === 'pending' || r.status === 'imported').length,
      published: reviews.filter((r) => r.status === 'published').length,
      rejected_hidden: reviews.filter(
        (r) => r.status === 'rejected' || r.status === 'hidden' || r.status === 'archived'
      ).length,
    };
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews.filter((item) => {
      switch (activeFilterTab) {
        case 'website':
          if (item.sourcePlatform !== 'MANJARO_WEBSITE') return false;
          break;
        case 'previous':
          if (item.sourcePlatform !== 'PREVIOUS_WEBSITE') return false;
          break;
        case 'google':
          if (item.sourcePlatform !== 'GOOGLE_BUSINESS_PROFILE') return false;
          break;
        case 'facebook':
          if (item.sourcePlatform !== 'FACEBOOK') return false;
          break;
        case 'tripadvisor':
          if (item.sourcePlatform !== 'TRIPADVISOR') return false;
          break;
        case 'other':
          if (item.sourcePlatform !== 'OTHER') return false;
          break;
        case 'pending':
          if (item.status !== 'pending' && item.status !== 'imported') return false;
          break;
        case 'published':
          if (item.status !== 'published') return false;
          break;
        case 'rejected_hidden':
          if (
            item.status !== 'rejected' &&
            item.status !== 'hidden' &&
            item.status !== 'archived'
          ) {
            return false;
          }
          break;
        case 'all':
        default:
          break;
      }

      if (ratingFilter > 0 && item.rating !== ratingFilter) return false;
      const itemDate = item.originalDate || item.visitDate || '';
      if (dateFrom && (!itemDate || itemDate < dateFrom)) return false;
      if (dateTo && (!itemDate || itemDate > dateTo)) return false;

      if (!q) return true;
      return (
        item.reviewerName.toLowerCase().includes(q) ||
        item.reviewText.toLowerCase().includes(q) ||
        item.originalReviewText.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        (item.sourcePlatformLabel || '').toLowerCase().includes(q)
      );
    });
  }, [reviews, activeFilterTab, ratingFilter, dateFrom, dateTo, search]);

  const selectedReview: GuestReview | undefined = useMemo(
    () =>
      filteredReviews.find((r) => r.id === selectedId) ||
      filteredReviews[0] ||
      undefined,
    [filteredReviews, selectedId]
  );

  useEffect(() => {
    if (selectedReview) {
      if (selectedReview.id !== selectedId) {
        setSelectedId(selectedReview.id);
      }
      setReviewTextDraft(selectedReview.reviewText || selectedReview.originalReviewText || '');
      setModerationNoteDraft(selectedReview.moderationNote || '');
      setReplyTextDraft(selectedReview.replyText || '');
      setReplyDateDraft(selectedReview.replyDate || '');
      setOriginalUrlDraft(selectedReview.originalUrl || '');
      setSourceLabelDraft(selectedReview.sourcePlatformLabel || '');
      setConfirmDeleteId(null);
    }
  }, [selectedReview, selectedId]);

  const callGbpApi = useCallback(
    async <T,>(path: string, method: 'GET' | 'POST' = 'GET', body?: unknown): Promise<T> => {
      if (!user) {
        throw new Error('Management sign-in required.');
      }
      const token = await user.getIdToken();
      const resp = await fetch(path, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const json = (await resp.json().catch(() => ({}))) as T & { error?: string };
      if (!resp.ok) {
        throw new Error(json.error || `Request failed (${resp.status}).`);
      }
      return json;
    },
    [user]
  );

  const loadGbpStatus = useCallback(async () => {
    setGbpLoading(true);
    setGbpError(null);
    try {
      const data = await callGbpApi<GoogleBusinessConnectionStatus>('/api/gbp/status', 'GET');
      setGbpStatus(data);
      if (data.selectedLocationName && !selectedLocationName) {
        setSelectedLocationName(data.selectedLocationName);
      }
    } catch (err) {
      setGbpError(
        err instanceof Error
          ? err.message
          : 'Unable to check Google Business Profile connection status.'
      );
    } finally {
      setGbpLoading(false);
    }
  }, [callGbpApi, selectedLocationName]);

  useEffect(() => {
    if (activeDrawer === 'gbp') {
      void loadGbpStatus();
    }
  }, [activeDrawer, loadGbpStatus]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; email?: string; error?: string } | null;
      if (!data || typeof data.type !== 'string') return;
      if (data.type === 'GBP_OAUTH_SUCCESS') {
        setGbpError(null);
        setGbpNotice(
          `Connected to Google Business Profile${data.email ? ` (${data.email})` : ''}. Load your locations below to sync reviews.`
        );
        void loadGbpStatus();
      } else if (data.type === 'GBP_OAUTH_ERROR') {
        setGbpNotice(null);
        setGbpError(data.error || 'Google Business Profile authorization did not complete.');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [loadGbpStatus]);

  const handleConnectGbp = async () => {
    setGbpError(null);
    setGbpNotice(null);
    setGbpLoading(true);
    try {
      const res = await callGbpApi<{ authUrl: string; callbackUrl: string }>(
        '/api/gbp/auth-url',
        'GET'
      );
      const popup = window.open(
        res.authUrl,
        'manjaro_gbp_oauth',
        'width=560,height=720,noopener=no'
      );
      if (!popup) {
        setGbpError(
          'Your browser blocked the Google sign-in popup. Please allow popups for this site and click Connect again.'
        );
      }
    } catch (err) {
      setGbpError(
        err instanceof Error ? err.message : 'Unable to start Google Business Profile sign-in.'
      );
    } finally {
      setGbpLoading(false);
    }
  };

  const handleLoadGbpLocations = async () => {
    setGbpError(null);
    setGbpNotice(null);
    setGbpLoading(true);
    try {
      const res = await callGbpApi<{ locations: GbpLocationSummary[] }>(
        '/api/gbp/locations',
        'GET'
      );
      setGbpLocations(res.locations);
      if (res.locations.length > 0) {
        setSelectedLocationName(res.locations[0].name);
        setGbpNotice(`Loaded ${res.locations.length} Google Business Profile location(s).`);
      } else {
        setGbpError(
          'No Business Profile locations were returned for the connected Google account.'
        );
      }
    } catch (err) {
      setGbpError(
        err instanceof Error ? err.message : 'Unable to load Google Business Profile locations.'
      );
    } finally {
      setGbpLoading(false);
    }
  };

  const handleSyncGbpReviews = async () => {
    if (!selectedLocationName) {
      setGbpError('Please load and choose a Google Business Profile location first.');
      return;
    }
    setGbpError(null);
    setGbpNotice(null);
    setGbpLoading(true);
    try {
      const chosen = gbpLocations.find((l) => l.name === selectedLocationName);
      const syncResult = await callGbpApi<GbpSyncApiResult>('/api/gbp/sync-reviews', 'POST', {
        locationName: selectedLocationName,
        locationTitle: chosen?.title || '',
        locationMapsUri: chosen?.mapsUri || '',
      });

      const candidates: ReviewImportCandidate[] = [];
      for (const r of syncResult.reviews) {
        const res = normalizeReviewCandidate(
          r as unknown as Record<string, unknown>,
          'GOOGLE_BUSINESS_PROFILE',
          r.reviewerName || 'Google review'
        );
        if (res.candidate) candidates.push(res.candidate);
      }

      const batchOutcome = await importReviewsBatch({
        candidates,
        sourcePlatform: 'GOOGLE_BUSINESS_PROFILE',
        action: 'gbp_sync',
        summary: `Synced ${syncResult.locationTitle}: ${candidates.length} fetched.`,
        locationName: syncResult.locationTitle,
        googleAverageRating: syncResult.googleAverageRating,
        googleTotalReviewCount: syncResult.googleTotalReviewCount,
      });

      setGbpNotice(
        `Google Business sync complete for ${syncResult.locationTitle}: ${batchOutcome.importedCount} new review(s) imported to Pending Approval, ${batchOutcome.skippedDuplicatesCount} duplicate(s) skipped.`
      );
    } catch (err) {
      setGbpError(
        err instanceof Error ? err.message : 'Unable to sync reviews from Google Business Profile.'
      );
    } finally {
      setGbpLoading(false);
    }
  };

  const handleDisconnectGbp = async () => {
    setGbpLoading(true);
    setGbpError(null);
    setGbpNotice(null);
    try {
      await callGbpApi('/api/gbp/disconnect', 'POST', {});
      setGbpLocations([]);
      setSelectedLocationName('');
      await loadGbpStatus();
      setGbpNotice('Disconnected Google Business Profile session.');
    } catch (err) {
      setGbpError(err instanceof Error ? err.message : 'Unable to disconnect.');
    } finally {
      setGbpLoading(false);
    }
  };

  const handleParsePreviousFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    setPrevRawText(text);
    const parsed =
      prevMode === 'json'
        ? parseJsonReviews(text, 'PREVIOUS_WEBSITE')
        : parseCsvReviews(text, 'PREVIOUS_WEBSITE');
    setPrevPreview(parsed);
  };

  const handlePreviewPreviousText = () => {
    const parsed =
      prevMode === 'json'
        ? parseJsonReviews(prevRawText, 'PREVIOUS_WEBSITE')
        : parseCsvReviews(prevRawText, 'PREVIOUS_WEBSITE');
    setPrevPreview(parsed);
  };

  const handleConfirmPreviousImport = async () => {
    if (!prevPreview || prevPreview.candidates.length === 0) return;
    setPrevImporting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await importReviewsBatch({
        candidates: prevPreview.candidates,
        sourcePlatform: 'PREVIOUS_WEBSITE',
        action: prevMode === 'json' ? 'json_import' : 'csv_import',
      });
      setNotice(
        `Previous Website migration finished: ${res.importedCount} review(s) imported for approval, ${res.skippedDuplicatesCount} duplicate(s) skipped.`
      );
      setPrevRawText('');
      setPrevPreview(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to import reviews.');
    } finally {
      setPrevImporting(false);
    }
  };

  const handleManualCaptureSubmit = async (
    e: React.FormEvent,
    targetPlatform: ReviewSourcePlatform
  ) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (targetPlatform === 'OTHER' && manualCustomLabel.trim().length < 2) {
      setError('Please enter the source platform name (e.g., SafariBookings or Booking.com).');
      return;
    }

    const res = normalizeReviewCandidate(
      {
        reviewerName: manualReviewerName,
        rating: manualRating,
        originalReviewText: manualText,
        originalDate: manualDate,
        originalUrl: manualUrl,
        externalReviewId: manualExternalId,
        replyText: manualReply,
        sourcePlatformLabel: targetPlatform === 'OTHER' ? manualCustomLabel.trim() : undefined,
      },
      targetPlatform,
      'Manual review entry'
    );

    if (res.error || !res.candidate) {
      setError(res.error || 'Please check the review fields.');
      return;
    }

    setManualSubmitting(true);
    try {
      const outcome = await importReviewsBatch({
        candidates: [res.candidate],
        sourcePlatform: targetPlatform,
        action: 'manual_import',
        summary: `Manual entry (${res.candidate.sourcePlatformLabel}) for ${res.candidate.reviewerName}.`,
      });
      if (outcome.skippedDuplicatesCount > 0 && outcome.importedCount === 0) {
        setError('A review with this exact guest, date, text, or reference ID already exists.');
      } else {
        setNotice(
          `Saved "${res.candidate.reviewerName}" under ${res.candidate.sourcePlatformLabel} in Pending Approval.`
        );
        setManualCustomLabel('');
        setManualReviewerName('');
        setManualRating(5);
        setManualDate('');
        setManualUrl('');
        setManualExternalId('');
        setManualText('');
        setManualReply('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save imported review.');
    } finally {
      setManualSubmitting(false);
    }
  };

  const handleModerate = async (nextStatus: ReviewStatus) => {
    if (!selectedReview) return;
    setError(null);
    setNotice(null);
    setSavingMod(true);
    try {
      await moderateReview(selectedReview.id, {
        status: nextStatus,
        reviewText: reviewTextDraft,
        moderationNote: moderationNoteDraft,
        replyText: replyTextDraft,
        replyDate: replyDateDraft,
        originalUrl: originalUrlDraft,
        sourcePlatformLabel:
          selectedReview.sourcePlatform === 'OTHER' ? sourceLabelDraft : undefined,
      });
      const verb =
        nextStatus === 'published'
          ? 'published to the public website'
          : nextStatus === 'hidden'
          ? 'hidden from public view'
          : nextStatus === 'rejected'
          ? 'rejected'
          : nextStatus === 'archived'
          ? 'archived'
          : 'updated';
      setNotice(`Review by "${selectedReview.reviewerName}" ${verb}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update review.');
    } finally {
      setSavingMod(false);
    }
  };

  const handleConfirmDelete = async (id: string) => {
    setError(null);
    setNotice(null);
    setSavingMod(true);
    try {
      await deleteReview(id);
      setConfirmDeleteId(null);
      setSelectedId(null);
      setNotice('Review permanently removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete review.');
    } finally {
      setSavingMod(false);
    }
  };

  const FILTER_TABS: { id: ReviewFilterTab; label: string; count: number }[] = [
    { id: 'all', label: 'All Reviews', count: countsByTab.all },
    { id: 'website', label: 'Website Reviews', count: countsByTab.website },
    { id: 'previous', label: 'Previous Website', count: countsByTab.previous },
    { id: 'google', label: 'Google Reviews', count: countsByTab.google },
    { id: 'facebook', label: 'Facebook Reviews', count: countsByTab.facebook },
    { id: 'tripadvisor', label: 'TripAdvisor Reviews', count: countsByTab.tripadvisor },
    { id: 'other', label: 'Other Platforms', count: countsByTab.other },
    { id: 'pending', label: 'Pending Approval', count: countsByTab.pending },
    { id: 'published', label: 'Published Reviews', count: countsByTab.published },
    { id: 'rejected_hidden', label: 'Rejected or Hidden Reviews', count: countsByTab.rejected_hidden },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Source-Separated Summary Strip */}
      <div className="bg-white border border-[#1D201D]/12 p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B]">
              Guest Reviews &amp; Reputation Management
            </p>
            <h2 className="font-serif text-2xl md:text-3xl text-[#1B3328] mt-1">
              Authentic Reviews Across Sources
            </h2>
            <p className="text-xs text-[#1D201D]/70 mt-1">
              Collect guest reviews directly from the camp website, migrate historical website
              records, connect Google Business Profile, and capture verified social or travel
              reviews. Each source keeps its own rating and attribution.
            </p>
          </div>

          {canManageContent && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveDrawer(activeDrawer === 'gbp' ? 'none' : 'gbp')}
                className={`px-3.5 py-2 text-xs uppercase tracking-wider border cursor-pointer inline-flex items-center gap-1.5 ${
                  activeDrawer === 'gbp'
                    ? 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]'
                    : 'border-[#1B3328]/30 text-[#1B3328] hover:bg-[#EFEAE0]'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Google Business Sync</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveDrawer(activeDrawer === 'previous' ? 'none' : 'previous')}
                className={`px-3.5 py-2 text-xs uppercase tracking-wider border cursor-pointer inline-flex items-center gap-1.5 ${
                  activeDrawer === 'previous'
                    ? 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]'
                    : 'border-[#1D201D]/20 text-[#1B3328] hover:bg-[#EFEAE0]'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Previous Website Migration</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveDrawer(activeDrawer === 'other_platforms' ? 'none' : 'other_platforms')
                }
                className={`px-3.5 py-2 text-xs uppercase tracking-wider border cursor-pointer inline-flex items-center gap-1.5 ${
                  activeDrawer === 'other_platforms'
                    ? 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]'
                    : 'border-[#1D201D]/20 text-[#1B3328] hover:bg-[#EFEAE0]'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Social / Travel Review</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveDrawer(activeDrawer === 'logs' ? 'none' : 'logs')}
                className={`px-3.5 py-2 text-xs uppercase tracking-wider border cursor-pointer inline-flex items-center gap-1.5 ${
                  activeDrawer === 'logs'
                    ? 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]'
                    : 'border-[#1D201D]/20 text-[#6C523B] hover:bg-[#EFEAE0]'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Sync Logs ({reviewSyncLogs.length})</span>
              </button>
            </div>
          )}
        </div>

        {/* Separate Source Ratings Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-[#1D201D]/10">
          <div className="bg-[#F6F3EC] border border-[#1D201D]/10 p-4">
            <p className="text-[11px] uppercase tracking-wider text-[#6C523B]">
              Manjaro Website Rating
            </p>
            <p className="font-mono text-2xl text-[#1B3328] mt-1 tabular-nums">
              {sourceRatings.MANJARO_WEBSITE.averagePublishedRating !== null
                ? `${sourceRatings.MANJARO_WEBSITE.averagePublishedRating} / 5`
                : '—'}
            </p>
            <p className="text-[11px] text-[#1D201D]/65 mt-0.5 tabular-nums">
              {sourceRatings.MANJARO_WEBSITE.publishedCount} published ·{' '}
              {sourceRatings.MANJARO_WEBSITE.totalCount} total
            </p>
          </div>

          <div className="bg-[#F6F3EC] border border-[#1D201D]/10 p-4">
            <p className="text-[11px] uppercase tracking-wider text-[#6C523B]">
              Google Reviews Rating
            </p>
            <p className="font-mono text-2xl text-[#1B3328] mt-1 tabular-nums">
              {latestGbpLog?.googleAverageRating != null
                ? `${latestGbpLog.googleAverageRating.toFixed(1)} / 5`
                : sourceRatings.GOOGLE_BUSINESS_PROFILE.averagePublishedRating !== null
                ? `${sourceRatings.GOOGLE_BUSINESS_PROFILE.averagePublishedRating} / 5`
                : '—'}
            </p>
            <p className="text-[11px] text-[#1D201D]/65 mt-0.5 tabular-nums">
              {sourceRatings.GOOGLE_BUSINESS_PROFILE.publishedCount} published ·{' '}
              {sourceRatings.GOOGLE_BUSINESS_PROFILE.totalCount} synced
              {latestGbpLog?.googleTotalReviewCount != null
                ? ` (${latestGbpLog.googleTotalReviewCount} on Google)`
                : ''}
            </p>
          </div>

          <div className="bg-[#F6F3EC] border border-[#1D201D]/10 p-4">
            <p className="text-[11px] uppercase tracking-wider text-[#6C523B]">
              External &amp; Migrated Sources
            </p>
            <p className="font-mono text-2xl text-[#1B3328] mt-1 tabular-nums">
              {countsByTab.previous +
                countsByTab.facebook +
                countsByTab.tripadvisor +
                countsByTab.other}
            </p>
            <p className="text-[11px] text-[#1D201D]/65 mt-0.5 tabular-nums">
              Prev {countsByTab.previous} · FB {countsByTab.facebook} · TA {countsByTab.tripadvisor} ·
              Other {countsByTab.other}
            </p>
          </div>

          <div className="bg-[#F6F3EC] border border-[#1D201D]/10 p-4">
            <p className="text-[11px] uppercase tracking-wider text-[#6C523B]">
              Moderation Queue
            </p>
            <p className="font-mono text-2xl text-[#1B3328] mt-1 tabular-nums">
              {countsByTab.pending}
            </p>
            <p className="text-[11px] text-[#1D201D]/65 mt-0.5 tabular-nums">
              Awaiting approval · {countsByTab.published} live · {countsByTab.rejected_hidden} hidden
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 bg-red-50 border border-red-200 text-xs font-medium text-red-900 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="p-3.5 bg-[#1B3328]/10 border border-[#1B3328]/25 text-xs font-medium text-[#1B3328] flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {/* Drawer 1: Google Business Profile Connection & Sync */}
      {activeDrawer === 'gbp' && canManageContent && (
        <div className="bg-white border border-[#1B3328]/25 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1D201D]/10 pb-3">
            <div>
              <p className="text-xs uppercase tracking-wider text-[#6C523B]">
                Google Business Profile Integration
              </p>
              <h3 className="font-serif text-2xl text-[#1B3328]">
                Connect &amp; Sync Authentic Google Reviews
              </h3>
            </div>
            <div className="flex items-center gap-3">
              {gbpStatus && (
                <span
                  className={`px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider border ${
                    !gbpStatus.configured
                      ? 'bg-amber-50 text-amber-950 border-amber-300'
                      : gbpStatus.connected
                      ? 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]'
                      : 'bg-[#FAF8F3] text-[#1B3328] border-[#1B3328]/30'
                  }`}
                >
                  {!gbpStatus.configured
                    ? 'NOT CONFIGURED'
                    : gbpStatus.connected
                    ? 'CONNECTED'
                    : 'READY'}
                </span>
              )}
              <button
                type="button"
                onClick={() => void loadGbpStatus()}
                disabled={gbpLoading}
                className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-[#6C523B] hover:text-[#1B3328] cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${gbpLoading ? 'animate-spin' : ''}`} />
                <span>Refresh Status</span>
              </button>
            </div>
          </div>

          {gbpError && (
            <div className="p-3.5 bg-red-50 border border-red-200 text-xs text-red-900 space-y-1">
              <p className="font-semibold">Google Business Sync Notice</p>
              <p>{gbpError}</p>
            </div>
          )}

          {gbpNotice && (
            <div className="p-3.5 bg-[#1B3328]/10 border border-[#1B3328]/25 text-xs text-[#1B3328]">
              {gbpNotice}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs bg-[#F6F3EC] p-4 border border-[#1D201D]/10">
            <div>
              <p className="uppercase tracking-wider text-[#6C523B] mb-1">Server OAuth Status</p>
              <p className="font-medium text-[#1B3328]">
                {gbpStatus
                  ? gbpStatus.configured
                    ? gbpStatus.connected
                      ? `Connected as ${gbpStatus.connectedEmail}`
                      : 'Server credentials configured · Account not yet connected'
                    : 'NOT CONFIGURED — Optional Google Business Profile OAuth credentials are not set on the server.'
                  : 'Checking server configuration...'}
              </p>
              {gbpStatus?.connectedAt && (
                <p className="text-[#1D201D]/60 mt-1">
                  Connected since {gbpStatus.connectedAt.slice(0, 10)}
                </p>
              )}
            </div>
            <div>
              <p className="uppercase tracking-wider text-[#6C523B] mb-1">
                Authorized Redirect URI (Google Cloud Console)
              </p>
              <code className="block bg-white px-2.5 py-1.5 border border-[#1D201D]/15 text-[11px] break-all">
                {gbpStatus?.callbackUrl || `${window.location.origin}/auth/google-gbp/callback`}
              </code>
              <p className="text-[11px] text-[#1D201D]/65 mt-1">
                Optional integration: requires Google Cloud OAuth 2.0 credentials and Google Business
                Profile API access only when automated Google review sync is activated.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={gbpLoading || !gbpStatus?.configured}
              onClick={() => void handleConnectGbp()}
              className="px-4 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs uppercase tracking-wider hover:bg-[#11211A] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer inline-flex items-center gap-2"
            >
              {gbpLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {gbpStatus?.connected
                  ? 'Reconnect Google Account'
                  : 'Connect Google Business Profile'}
              </span>
            </button>

            {gbpStatus?.connected && (
              <>
                <button
                  type="button"
                  disabled={gbpLoading}
                  onClick={() => void handleLoadGbpLocations()}
                  className="px-4 py-2.5 border border-[#1B3328] text-[#1B3328] text-xs uppercase tracking-wider hover:bg-[#EFEAE0] disabled:opacity-50 cursor-pointer"
                >
                  Load Locations
                </button>
                <button
                  type="button"
                  disabled={gbpLoading}
                  onClick={() => void handleDisconnectGbp()}
                  className="px-4 py-2.5 border border-red-700/30 text-red-800 text-xs uppercase tracking-wider hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                >
                  Disconnect
                </button>
              </>
            )}
          </div>

          {gbpLocations.length > 0 && (
            <div className="border-t border-[#1D201D]/10 pt-4 space-y-3">
              <label className="block text-xs uppercase tracking-wider text-[#6C523B]">
                Select Business Profile Location
              </label>
              <div className="flex flex-col sm:flex-row gap-3">
                <select
                  value={selectedLocationName}
                  onChange={(e) => setSelectedLocationName(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                >
                  {gbpLocations.map((loc) => (
                    <option key={loc.name} value={loc.name}>
                      {loc.title} ({loc.accountDisplayName})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={gbpLoading || !selectedLocationName}
                  onClick={() => void handleSyncGbpReviews()}
                  className="px-5 py-2.5 bg-[#C5A267] text-[#11211A] font-semibold text-xs uppercase tracking-wider hover:bg-[#D7B882] disabled:opacity-50 cursor-pointer"
                >
                  {gbpLoading ? 'Syncing...' : 'Sync Google Reviews'}
                </button>
              </div>
            </div>
          )}

          <p className="text-[11px] text-[#1D201D]/65 leading-relaxed">
            If Google Business Profile API approval is still pending on your Google Cloud project,
            you can export verified Google reviews via Google Takeout / CSV or capture individual
            reviews below without waiting. Synced reviews always enter Pending Approval first.
          </p>
        </div>
      )}

      {/* Drawer 2: Previous Website Migration */}
      {activeDrawer === 'previous' && canManageContent && (
        <div className="bg-white border border-[#1B3328]/25 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1D201D]/10 pb-3">
            <div>
              <p className="text-xs uppercase tracking-wider text-[#6C523B]">
                Previous Website Archive Import
              </p>
              <h3 className="font-serif text-2xl text-[#1B3328]">
                Migrate Historical Manjaro Website Reviews
              </h3>
            </div>
            <div className="flex gap-1 bg-[#EFEAE0] p-1">
              {(['csv', 'json', 'manual'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setPrevMode(m);
                    setPrevPreview(null);
                  }}
                  className={`px-3 py-1.5 text-xs uppercase tracking-wider cursor-pointer ${
                    prevMode === m
                      ? 'bg-[#1B3328] text-[#F6F3EC]'
                      : 'text-[#1D201D]/70 hover:text-[#1B3328]'
                  }`}
                >
                  {m === 'csv' ? 'CSV Upload' : m === 'json' ? 'JSON Export' : 'Manual Entry'}
                </button>
              ))}
            </div>
          </div>

          {prevMode === 'manual' ? (
            <form
              onSubmit={(e) => void handleManualCaptureSubmit(e, 'PREVIOUS_WEBSITE')}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                    Guest Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={manualReviewerName}
                    onChange={(e) => setManualReviewerName(e.target.value)}
                    placeholder="Guest full name"
                    className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                    Star Rating *
                  </label>
                  <select
                    value={manualRating}
                    onChange={(e) => setManualRating(Number(e.target.value))}
                    className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} Star{n > 1 ? 's' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                    Original Date (YYYY-MM-DD)
                  </label>
                  <input
                    type="date"
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Original Review Text *
                </label>
                <textarea
                  rows={3}
                  required
                  value={manualText}
                  onChange={(e) => setManualText(e.target.value)}
                  placeholder="Exact guest review text from the previous Manjaro website..."
                  className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                    Original Page URL (optional, https://)
                  </label>
                  <input
                    type="url"
                    value={manualUrl}
                    onChange={(e) => setManualUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                    Legacy Review ID (optional)
                  </label>
                  <input
                    type="text"
                    value={manualExternalId}
                    onChange={(e) => setManualExternalId(e.target.value)}
                    placeholder="Used for duplicate protection"
                    className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={manualSubmitting}
                  className="px-5 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs uppercase tracking-wider hover:bg-[#11211A] disabled:opacity-50 cursor-pointer"
                >
                  {manualSubmitting ? 'Saving...' : 'Import to Pending Approval'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-[#1D201D]/75">
                {prevMode === 'csv'
                  ? 'Upload a CSV file or paste rows with headers such as reviewerName (or name/author), rating (1-5), reviewText (or comment/review), date, url, and id.'
                  : 'Upload a JSON array (or { "reviews": [...] }) exported from your previous website.'}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 px-4 py-2 bg-[#1B3328] text-[#F6F3EC] text-xs uppercase tracking-wider cursor-pointer hover:bg-[#11211A]">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Select {prevMode.toUpperCase()} File</span>
                  <input
                    type="file"
                    accept={prevMode === 'json' ? '.json,application/json' : '.csv,text/csv'}
                    onChange={(e) => void handleParsePreviousFile(e)}
                    className="sr-only"
                  />
                </label>
                <button
                  type="button"
                  onClick={handlePreviewPreviousText}
                  disabled={!prevRawText.trim()}
                  className="px-4 py-2 border border-[#1B3328] text-[#1B3328] text-xs uppercase tracking-wider disabled:opacity-45 cursor-pointer"
                >
                  Validate &amp; Preview Rows
                </button>
              </div>

              <textarea
                rows={5}
                value={prevRawText}
                onChange={(e) => {
                  setPrevRawText(e.target.value);
                  setPrevPreview(null);
                }}
                placeholder={
                  prevMode === 'csv'
                    ? 'reviewerName,rating,reviewText,originalDate,originalUrl\n"Elena K.",5,"Unforgettable views of Kilimanjaro from camp.",2024-08-14,https://...'
                    : '[\n  { "reviewerName": "Elena K.", "rating": 5, "reviewText": "...", "originalDate": "2024-08-14" }\n]'
                }
                className="w-full p-3 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs font-mono"
              />

              {prevPreview && (
                <div className="border border-[#1D201D]/15 bg-[#FAF8F3] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs font-medium text-[#1B3328]">
                      Ready to import: <strong>{prevPreview.candidates.length}</strong> valid
                      review(s) · <strong>{prevPreview.errors.length}</strong> row warning(s)
                    </p>
                    {prevPreview.candidates.length > 0 && (
                      <button
                        type="button"
                        disabled={prevImporting}
                        onClick={() => void handleConfirmPreviousImport()}
                        className="px-4 py-2 bg-[#1B3328] text-[#F6F3EC] text-xs uppercase tracking-wider hover:bg-[#11211A] disabled:opacity-50 cursor-pointer"
                      >
                        {prevImporting
                          ? 'Importing...'
                          : `Import ${prevPreview.candidates.length} Valid Review(s)`}
                      </button>
                    )}
                  </div>
                  {prevPreview.errors.length > 0 && (
                    <ul className="text-[11px] text-red-800 space-y-1 max-h-28 overflow-y-auto">
                      {prevPreview.errors.map((errMsg, idx) => (
                        <li key={idx}>• {errMsg}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Drawer 3: Other Social Media & Travel Platforms */}
      {activeDrawer === 'other_platforms' && canManageContent && (
        <form
          onSubmit={(e) => void handleManualCaptureSubmit(e, manualPlatform)}
          className="bg-white border border-[#1B3328]/25 p-6 space-y-4"
        >
          <div className="border-b border-[#1D201D]/10 pb-3">
            <p className="text-xs uppercase tracking-wider text-[#6C523B]">
              Facebook, TripAdvisor &amp; Verified Travel Platforms
            </p>
            <h3 className="font-serif text-2xl text-[#1B3328]">
              Record Verified External Platform Review
            </h3>
            <p className="text-xs text-[#1D201D]/70 mt-1">
              Social and travel networks such as Facebook and TripAdvisor restrict automated public
              scraping without official platform API partnerships. Capture genuine reviews here with
              their original date and public link so guests can verify the source.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Source Platform *
              </label>
              <select
                value={manualPlatform}
                onChange={(e) => setManualPlatform(e.target.value as ReviewSourcePlatform)}
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              >
                <option value="FACEBOOK">Facebook</option>
                <option value="TRIPADVISOR">TripAdvisor</option>
                <option value="GOOGLE_BUSINESS_PROFILE">Google Reviews (Manual Entry)</option>
                <option value="OTHER">Other verified source</option>
              </select>
            </div>

            {manualPlatform === 'OTHER' && (
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                  Platform Name *
                </label>
                <input
                  type="text"
                  required
                  value={manualCustomLabel}
                  onChange={(e) => setManualCustomLabel(e.target.value)}
                  placeholder="e.g., SafariBookings or Booking.com"
                  className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Reviewer Name *
              </label>
              <input
                type="text"
                required
                value={manualReviewerName}
                onChange={(e) => setManualReviewerName(e.target.value)}
                placeholder="Guest name as published"
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Star Rating *
              </label>
              <select
                value={manualRating}
                onChange={(e) => setManualRating(Number(e.target.value))}
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} Star{n > 1 ? 's' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Original Date
              </label>
              <input
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Original Public URL (https://)
              </label>
              <input
                type="url"
                value={manualUrl}
                onChange={(e) => setManualUrl(e.target.value)}
                placeholder="https://www.tripadvisor.com/..."
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
              Original Review Text *
            </label>
            <textarea
              rows={3}
              required
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="Paste the authentic guest review..."
              className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                Camp Reply (optional)
              </label>
              <input
                type="text"
                value={manualReply}
                onChange={(e) => setManualReply(e.target.value)}
                placeholder="Optional response posted on that platform"
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                External Review ID (optional)
              </label>
              <input
                type="text"
                value={manualExternalId}
                onChange={(e) => setManualExternalId(e.target.value)}
                placeholder="Prevents duplicate imports"
                className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={manualSubmitting}
              className="px-5 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs uppercase tracking-wider hover:bg-[#11211A] disabled:opacity-50 cursor-pointer"
            >
              {manualSubmitting ? 'Saving...' : 'Save to Pending Approval'}
            </button>
          </div>
        </form>
      )}

      {/* Drawer 4: Sync & Import Logs */}
      {activeDrawer === 'logs' && (
        <div className="bg-white border border-[#1D201D]/15 p-6 space-y-4">
          <h3 className="font-serif text-xl text-[#1B3328]">Import &amp; Sync Activity Log</h3>
          {reviewSyncLogs.length === 0 ? (
            <p className="text-xs text-[#1D201D]/65">
              No imports or Google Business sync events recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#1D201D]/15 text-[#6C523B] uppercase tracking-wider">
                    <th className="py-2 pr-4">Action</th>
                    <th className="py-2 pr-4">Source</th>
                    <th className="py-2 pr-4">Summary</th>
                    <th className="py-2 pr-4 tabular-nums">Imported / Skipped</th>
                    <th className="py-2">Performed By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1D201D]/10">
                  {reviewSyncLogs.slice(0, 25).map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 pr-4 font-mono uppercase">{log.action}</td>
                      <td className="py-2.5 pr-4">{REVIEW_SOURCE_LABELS[log.sourcePlatform]}</td>
                      <td className="py-2.5 pr-4 text-[#1D201D]/80">{log.summary}</td>
                      <td className="py-2.5 pr-4 font-mono tabular-nums">
                        +{log.importedCount} / {log.skippedDuplicatesCount} dup
                      </td>
                      <td className="py-2.5 text-[#6C523B]">{log.performedBy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 10 Filter Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#1D201D]/12 pb-3">
        {FILTER_TABS.map((tab) => {
          const active = activeFilterTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilterTab(tab.id)}
              className={`px-3 py-1.5 text-[11px] uppercase tracking-wider border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]'
                  : 'bg-white border-[#1D201D]/15 text-[#1D201D]/75 hover:border-[#1B3328]/40'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          );
        })}
      </div>

      {/* Search & Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
        <div className="relative lg:col-span-5">
          <Search className="w-4 h-4 text-[#1D201D]/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reviewer name, review wording, source, or ID..."
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
          />
        </div>

        <select
          value={ratingFilter}
          onChange={(e) => setRatingFilter(Number(e.target.value))}
          aria-label="Filter by star rating"
          className="lg:col-span-3 px-3.5 py-2.5 bg-white border border-[#1D201D]/15 text-sm"
        >
          <option value={0}>All Star Ratings</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n} Star{n > 1 ? 's' : ''} Only
            </option>
          ))}
        </select>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          aria-label="Filter from date"
          className="lg:col-span-2 px-3 py-2.5 bg-white border border-[#1D201D]/15 text-xs"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          aria-label="Filter to date"
          className="lg:col-span-2 px-3 py-2.5 bg-white border border-[#1D201D]/15 text-xs"
        />
      </div>

      {/* Split-View List + Moderation Inspector */}
      {filteredReviews.length === 0 ? (
        <div className="bg-white border border-[#1D201D]/12 p-12 text-center space-y-2">
          <p className="font-serif text-2xl text-[#1B3328]">No matching reviews</p>
          <p className="text-sm text-[#1D201D]/65">
            Guest submissions and imported platform reviews matching your active filter will appear
            here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Review Queue List */}
          <div className="lg:col-span-5 bg-white border border-[#1D201D]/12 divide-y divide-[#1D201D]/10 max-h-[760px] overflow-y-auto">
            {filteredReviews.map((item) => {
              const active = selectedReview?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    active ? 'bg-[#EFEAE0]' : 'hover:bg-[#F6F3EC]/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div>
                      <p className="font-medium text-sm text-[#1B3328]">{item.reviewerName}</p>
                      <p className="text-[11px] uppercase tracking-wider text-[#6C523B]">
                        {item.sourcePlatformLabel || REVIEW_SOURCE_LABELS[item.sourcePlatform]}
                      </p>
                    </div>
                    <span
                      className={`text-[10px] uppercase tracking-wider px-2 py-0.5 border shrink-0 ${getStatusBadgeClass(
                        item.status
                      )}`}
                    >
                      {item.status}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="inline-flex items-center gap-0.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3 h-3 ${
                            i < item.rating
                              ? 'fill-[#C5A267] text-[#C5A267]'
                              : 'text-[#1D201D]/20'
                          }`}
                        />
                      ))}
                    </span>
                    <span className="text-[11px] text-[#1D201D]/60 tabular-nums">
                      {item.originalDate || item.visitDate || 'Date unrecorded'}
                    </span>
                  </div>

                  <p className="text-xs text-[#1D201D]/75 line-clamp-2 leading-relaxed">
                    {item.reviewText || item.originalReviewText}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Moderation Inspector */}
          {selectedReview && (
            <div className="lg:col-span-7 bg-white border border-[#1D201D]/12 p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#1D201D]/10">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-xs uppercase tracking-wider text-[#6C523B] font-medium">
                      {selectedReview.sourcePlatformLabel ||
                        REVIEW_SOURCE_LABELS[selectedReview.sourcePlatform]}
                    </span>
                    <span
                      className={`text-[10px] uppercase tracking-wider px-2 py-0.5 border ${getStatusBadgeClass(
                        selectedReview.status
                      )}`}
                    >
                      {selectedReview.status}
                    </span>
                  </div>
                  <h3 className="font-serif text-2xl text-[#1B3328]">
                    {selectedReview.reviewerName}
                  </h3>
                  <p className="text-xs text-[#1D201D]/60 mt-0.5 tabular-nums">
                    Rating: {selectedReview.rating} / 5 · Date:{' '}
                    {selectedReview.originalDate || selectedReview.visitDate || 'Not recorded'}
                    {selectedReview.externalReviewId
                      ? ` · Ref: ${selectedReview.externalReviewId}`
                      : ''}
                  </p>
                </div>

                {(isOwner || canManageContent) && (
                  <div className="flex items-center gap-2">
                    {confirmDeleteId === selectedReview.id ? (
                      <div className="flex items-center gap-2 bg-red-50 border border-red-200 px-3 py-1.5">
                        <span className="text-[11px] text-red-900 font-medium">
                          Delete permanently?
                        </span>
                        <button
                          type="button"
                          disabled={savingMod}
                          onClick={() => void handleConfirmDelete(selectedReview.id)}
                          className="text-[11px] font-semibold text-red-700 hover:underline cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-[11px] text-[#6C523B] hover:underline cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(selectedReview.id)}
                        aria-label="Delete review"
                        className="p-2 text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Immutable Original Text */}
              <div className="bg-[#F6F3EC] border border-[#1D201D]/10 p-4 space-y-1.5">
                <p className="text-[11px] uppercase tracking-wider text-[#6C523B]">
                  Original Unedited Submission / Import Record (Preserved)
                </p>
                <p className="text-sm text-[#1D201D]/85 leading-relaxed whitespace-pre-line">
                  {selectedReview.originalReviewText}
                </p>
                {selectedReview.originalUrl && (
                  <a
                    href={selectedReview.originalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-[#1B3328] underline pt-1"
                  >
                    <span>View Original Source Link</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              {/* Editable Moderation Fields */}
              <div className="space-y-4">
                {selectedReview.sourcePlatform === 'OTHER' && (
                  <div>
                    <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                      Verified Source Label
                    </label>
                    <input
                      type="text"
                      value={sourceLabelDraft}
                      onChange={(e) => setSourceLabelDraft(e.target.value)}
                      className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                    Public Display Wording (Formatting / Moderation Copy)
                  </label>
                  <textarea
                    rows={4}
                    maxLength={3000}
                    value={reviewTextDraft}
                    onChange={(e) => setReviewTextDraft(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                      Original Source URL (https://)
                    </label>
                    <div className="relative">
                      <Link2 className="w-3.5 h-3.5 text-[#6C523B] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="url"
                        value={originalUrlDraft}
                        onChange={(e) => setOriginalUrlDraft(e.target.value)}
                        placeholder="https://..."
                        className="w-full pl-8 pr-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                      Camp Reply Date
                    </label>
                    <input
                      type="date"
                      value={replyDateDraft}
                      onChange={(e) => setReplyDateDraft(e.target.value)}
                      className="w-full px-3 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                    Public Management Reply (optional)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={2000}
                    value={replyTextDraft}
                    onChange={(e) => setReplyTextDraft(e.target.value)}
                    placeholder="Official camp response displayed alongside the published review..."
                    className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                    Internal Moderation Note (Private)
                  </label>
                  <input
                    type="text"
                    maxLength={1000}
                    value={moderationNoteDraft}
                    onChange={(e) => setModerationNoteDraft(e.target.value)}
                    placeholder="Verification reference or internal reason for hide/reject..."
                    className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                  />
                </div>
              </div>

              {/* Moderation Action Bar */}
              {canManageContent && (
                <div className="pt-3 border-t border-[#1D201D]/10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={savingMod}
                      onClick={() => void handleModerate('published')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1B3328] text-[#F6F3EC] text-xs uppercase tracking-wider hover:bg-[#11211A] disabled:opacity-50 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve &amp; Publish</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingMod}
                      onClick={() => void handleModerate('hidden')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#1D201D]/25 text-xs uppercase tracking-wider text-[#1B3328] hover:bg-[#EFEAE0] disabled:opacity-50 cursor-pointer"
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Hide</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingMod}
                      onClick={() => void handleModerate('rejected')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-red-700/30 text-xs uppercase tracking-wider text-red-800 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingMod}
                      onClick={() => void handleModerate('archived')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#1D201D]/20 text-xs uppercase tracking-wider text-[#6C523B] hover:bg-[#EFEAE0] disabled:opacity-50 cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archive</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={savingMod}
                    onClick={() => void handleModerate(selectedReview.status)}
                    className="px-4 py-2 border border-[#1B3328] text-[#1B3328] text-xs uppercase tracking-wider hover:bg-[#EFEAE0] disabled:opacity-50 cursor-pointer"
                  >
                    {savingMod ? 'Saving...' : 'Save Edits'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
