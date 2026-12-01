import {
  GuestReview,
  REVIEW_SOURCE_LABELS,
  ReviewSourcePlatform,
  VALIDATION_LIMITS,
} from '../types/cms';

export interface ReviewImportCandidate {
  sourcePlatform: ReviewSourcePlatform;
  sourcePlatformLabel: string;
  externalReviewId: string;
  dedupeKey: string;
  reviewerName: string;
  rating: number;
  originalReviewText: string;
  originalDate: string;
  originalUrl: string;
  replyText: string;
  replyDate: string;
}

export interface ReviewParseResult {
  candidates: ReviewImportCandidate[];
  errors: string[];
}

export function normalizeReviewDate(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const ymdMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymdMatch) {
    const y = ymdMatch[1];
    const m = ymdMatch[2].padStart(2, '0');
    const d = ymdMatch[3].padStart(2, '0');
    const candidate = `${y}-${m}-${d}`;
    return VALIDATION_LIMITS.DATE_REGEX.test(candidate) ? candidate : '';
  }
  const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, '0');
    const m = dmyMatch[2].padStart(2, '0');
    const y = dmyMatch[3];
    const candidate = `${y}-${m}-${d}`;
    return VALIDATION_LIMITS.DATE_REGEX.test(candidate) ? candidate : '';
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return '';
}

export function sanitizeHttpsLink(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (
    trimmed.length > VALIDATION_LIMITS.URL_MAX ||
    trimmed.includes('..') ||
    !/^https:\/\/[^\s<>"']+$/i.test(trimmed)
  ) {
    return '';
  }
  return trimmed;
}

export function validateResumeHttpsUrl(raw: string): {
  valid: boolean;
  normalizedUrl: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Please provide an HTTPS link to your CV or resume (e.g. Google Drive, Dropbox, or OneDrive).',
    };
  }
  if (
    trimmed.length < 10 ||
    trimmed.length > VALIDATION_LIMITS.URL_MAX ||
    trimmed.includes('..') ||
    !/^https:\/\/[^\s<>"']+$/i.test(trimmed)
  ) {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Your CV / resume link must start with https:// and contain no spaces or invalid characters.',
    };
  }
  return { valid: true, normalizedUrl: trimmed };
}

export function computeReviewDedupeKey(input: {
  sourcePlatform: ReviewSourcePlatform;
  externalReviewId?: string;
  reviewerName: string;
  originalDate?: string;
  originalReviewText: string;
}): string {
  const ext = (input.externalReviewId || '').trim().toLowerCase();
  if (ext) {
    return `${input.sourcePlatform}::ext::${ext}`.slice(0, 180);
  }
  const normName = input.reviewerName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .slice(0, 48);
  const normDate = (input.originalDate || '').trim().slice(0, 10);
  const normText = input.originalReviewText
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 80);
  return `${input.sourcePlatform}::${normName}::${normDate}::${normText}`.slice(0, 180);
}

export function normalizeReviewCandidate(
  raw: Record<string, unknown>,
  defaultPlatform: ReviewSourcePlatform,
  rowLabel: string
): { candidate?: ReviewImportCandidate; error?: string } {
  const rawName = String(
    raw.reviewerName ?? raw.author ?? raw.guestName ?? raw.name ?? raw.reviewer ?? ''
  ).trim();
  if (rawName.length < 2 || rawName.length > 120) {
    return { error: `${rowLabel}: Reviewer name must be between 2 and 120 characters.` };
  }

  const rawRating = Number(raw.rating ?? raw.stars ?? raw.score ?? 0);
  const rating = Math.round(rawRating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { error: `${rowLabel}: Rating must be a whole number from 1 to 5.` };
  }

  const rawText = String(
    raw.originalReviewText ??
      raw.reviewText ??
      raw.comment ??
      raw.review ??
      raw.text ??
      raw.body ??
      ''
  ).trim();
  if (rawText.length < 10 || rawText.length > 3000) {
    return { error: `${rowLabel}: Review text must be between 10 and 3000 characters.` };
  }

  const platform = defaultPlatform;
  const customLabel = String(raw.sourcePlatformLabel ?? raw.platformName ?? '').trim();
  const sourcePlatformLabel =
    platform === 'OTHER' && customLabel.length >= 2
      ? customLabel.slice(0, 60)
      : REVIEW_SOURCE_LABELS[platform];

  const externalReviewId = String(
    raw.externalReviewId ?? raw.reviewId ?? raw.id ?? raw.reference ?? ''
  )
    .trim()
    .slice(0, 160);

  const originalDate = normalizeReviewDate(
    raw.originalDate ?? raw.date ?? raw.visitDate ?? raw.createdAt ?? raw.publishedAt ?? ''
  );

  const rawUrl = String(raw.originalUrl ?? raw.url ?? raw.link ?? '').trim();
  const originalUrl = sanitizeHttpsLink(rawUrl);
  if (rawUrl && !originalUrl) {
    return { error: `${rowLabel}: Original review URL must be a valid https:// address.` };
  }

  const replyText = String(raw.replyText ?? raw.reply ?? '').trim().slice(0, 2000);
  const replyDate = normalizeReviewDate(raw.replyDate ?? '');

  const dedupeKey = computeReviewDedupeKey({
    sourcePlatform: platform,
    externalReviewId,
    reviewerName: rawName,
    originalDate,
    originalReviewText: rawText,
  });

  return {
    candidate: {
      sourcePlatform: platform,
      sourcePlatformLabel,
      externalReviewId,
      dedupeKey,
      reviewerName: rawName.slice(0, 120),
      rating,
      originalReviewText: rawText.slice(0, 3000),
      originalDate,
      originalUrl,
      replyText,
      replyDate,
    },
  };
}

function parseCsvRows(csvText: string): string[][] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim().length > 0));
}

export function parseCsvReviews(
  csvText: string,
  defaultPlatform: ReviewSourcePlatform = 'PREVIOUS_WEBSITE'
): ReviewParseResult {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return {
      candidates: [],
      errors: ['CSV must include a header row and at least one review row.'],
    };
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]/g, ''));
  const findCol = (aliases: string[]): number =>
    headers.findIndex((h) => aliases.includes(h));

  const nameIdx = findCol(['reviewername', 'author', 'guestname', 'name', 'reviewer', 'guest']);
  const ratingIdx = findCol(['rating', 'stars', 'score', 'starrating']);
  const textIdx = findCol([
    'originalreviewtext',
    'reviewtext',
    'review',
    'comment',
    'text',
    'body',
    'message',
  ]);
  const dateIdx = findCol(['originaldate', 'date', 'visitdate', 'reviewdate', 'createdat']);
  const urlIdx = findCol(['originalurl', 'url', 'link', 'reviewurl']);
  const idIdx = findCol(['externalreviewid', 'reviewid', 'id', 'reference']);
  const replyIdx = findCol(['replytext', 'reply', 'response']);
  const platformNameIdx = findCol(['sourceplatformlabel', 'platform', 'platformname']);

  if (nameIdx === -1 || ratingIdx === -1 || textIdx === -1) {
    return {
      candidates: [],
      errors: [
        'CSV headers must include columns for reviewer name (name/author), rating (rating/stars), and review text (review/comment/text).',
      ],
    };
  }

  const candidates: ReviewImportCandidate[] = [];
  const errors: string[] = [];

  for (let i = 1; i < rows.length; i += 1) {
    const r = rows[i];
    const obj: Record<string, unknown> = {
      reviewerName: r[nameIdx] ?? '',
      rating: r[ratingIdx] ?? '',
      originalReviewText: r[textIdx] ?? '',
      originalDate: dateIdx >= 0 ? (r[dateIdx] ?? '') : '',
      originalUrl: urlIdx >= 0 ? (r[urlIdx] ?? '') : '',
      externalReviewId: idIdx >= 0 ? (r[idIdx] ?? '') : '',
      replyText: replyIdx >= 0 ? (r[replyIdx] ?? '') : '',
      sourcePlatformLabel: platformNameIdx >= 0 ? (r[platformNameIdx] ?? '') : '',
    };
    const res = normalizeReviewCandidate(obj, defaultPlatform, `Row ${i + 1}`);
    if (res.candidate) {
      candidates.push(res.candidate);
    } else if (res.error) {
      errors.push(res.error);
    }
  }

  return { candidates, errors };
}

export function parseJsonReviews(
  jsonText: string,
  defaultPlatform: ReviewSourcePlatform = 'PREVIOUS_WEBSITE'
): ReviewParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return {
      candidates: [],
      errors: ['Invalid JSON syntax. Please check the exported file format.'],
    };
  }

  let items: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.reviews)) items = obj.reviews;
    else if (Array.isArray(obj.items)) items = obj.items;
    else if (Array.isArray(obj.data)) items = obj.data;
  }

  if (!items || items.length === 0) {
    return {
      candidates: [],
      errors: ['JSON export must contain an array of review objects (or { "reviews": [...] }).'],
    };
  }

  const candidates: ReviewImportCandidate[] = [];
  const errors: string[] = [];

  items.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') {
      errors.push(`Entry #${idx + 1}: Expected a review object.`);
      return;
    }
    const res = normalizeReviewCandidate(
      entry as Record<string, unknown>,
      defaultPlatform,
      `Entry #${idx + 1}`
    );
    if (res.candidate) {
      candidates.push(res.candidate);
    } else if (res.error) {
      errors.push(res.error);
    }
  });

  return { candidates, errors };
}

export interface PlatformRatingStats {
  platform: ReviewSourcePlatform;
  label: string;
  totalCount: number;
  publishedCount: number;
  averagePublishedRating: number | null;
  averageAllRating: number | null;
}

export function computeSeparateSourceRatings(
  reviews: GuestReview[]
): Record<ReviewSourcePlatform, PlatformRatingStats> {
  const platforms: ReviewSourcePlatform[] = [
    'MANJARO_WEBSITE',
    'PREVIOUS_WEBSITE',
    'GOOGLE_BUSINESS_PROFILE',
    'FACEBOOK',
    'TRIPADVISOR',
    'OTHER',
  ];

  const result = {} as Record<ReviewSourcePlatform, PlatformRatingStats>;

  for (const platform of platforms) {
    const matching = reviews.filter((r) => r.sourcePlatform === platform);
    const published = matching.filter((r) => r.status === 'published');
    const sumAll = matching.reduce((acc, r) => acc + r.rating, 0);
    const sumPub = published.reduce((acc, r) => acc + r.rating, 0);

    result[platform] = {
      platform,
      label: REVIEW_SOURCE_LABELS[platform],
      totalCount: matching.length,
      publishedCount: published.length,
      averagePublishedRating:
        published.length > 0 ? Number((sumPub / published.length).toFixed(1)) : null,
      averageAllRating:
        matching.length > 0 ? Number((sumAll / matching.length).toFixed(1)) : null,
    };
  }

  return result;
}
