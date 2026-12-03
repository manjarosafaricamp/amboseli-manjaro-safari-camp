import { MediaTargetSection, VALIDATION_LIMITS } from '../types/cms';

export interface MediaUrlValidationResult {
  valid: boolean;
  normalizedUrl: string;
  mediaType?: 'image' | 'video';
  isEmbedVideo?: boolean;
  error?: string;
}

export type ParsedVideoSource =
  | {
      kind: 'direct';
      src: string;
      provider: 'direct';
    }
  | {
      kind: 'embed';
      src: string;
      backgroundSrc: string;
      provider: 'youtube' | 'vimeo';
    }
  | {
      kind: 'invalid';
      src: '';
    };

export const CAMP_SECTION_OPTIONS: Array<{
  value: MediaTargetSection;
  label: string;
  supportedKinds: 'image' | 'video' | 'both';
}> = [
  { value: 'gallery', label: 'Gallery & Floating Showcase', supportedKinds: 'both' },
  { value: 'hero-primary', label: 'Homepage Hero Primary Image', supportedKinds: 'image' },
  { value: 'hero-secondary', label: 'Homepage Hero Secondary Frame', supportedKinds: 'image' },
  { value: 'hero-video', label: 'Homepage Full-Screen Hero Video', supportedKinds: 'video' },
  { value: 'welcome', label: 'Homepage Welcome Feature Image', supportedKinds: 'image' },
  { value: 'accommodation', label: 'Accommodation Suites', supportedKinds: 'image' },
  { value: 'experiences', label: 'Safari Experiences', supportedKinds: 'image' },
  { value: 'dining-hero', label: 'Dining Page Hero Image', supportedKinds: 'image' },
  { value: 'dining-secondary', label: 'Dining Page Secondary Image', supportedKinds: 'image' },
  { value: 'about-hero', label: 'About Page Hero Image', supportedKinds: 'image' },
  { value: 'about-editorial', label: 'About Page Editorial Image', supportedKinds: 'image' },
  { value: 'content', label: 'General Website Content', supportedKinds: 'both' },
];

export const CAMP_SECTION_LABELS: Record<MediaTargetSection, string> = CAMP_SECTION_OPTIONS.reduce(
  (acc, item) => {
    acc[item.value] = item.label;
    return acc;
  },
  {} as Record<MediaTargetSection, string>
);

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const VIMEO_ID_REGEX = /^\d{4,15}$/;
const DIRECT_VIDEO_EXT_REGEX = /\.(mp4|webm|ogg|mov)(\?.*)?$/i;
const DIRECT_IMAGE_EXT_REGEX = /\.(jpg|jpeg|png|webp|avif)(\?.*)?$/i;

export function extractYouTubeVideoId(parsed: URL): string | null {
  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0] || '';
    return YOUTUBE_ID_REGEX.test(id) ? id : null;
  }
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    const vParam = parsed.searchParams.get('v') || '';
    if (YOUTUBE_ID_REGEX.test(vParam)) return vParam;
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (
      segments.length >= 2 &&
      (segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'live')
    ) {
      const candidate = segments[1] || '';
      return YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
    }
  }
  return null;
}

export function extractVimeoVideoId(parsed: URL): string | null {
  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  if (host !== 'vimeo.com' && host !== 'player.vimeo.com') return null;
  const segments = parsed.pathname.split('/').filter(Boolean);
  for (let i = segments.length - 1; i >= 0; i--) {
    if (VIMEO_ID_REGEX.test(segments[i])) {
      return segments[i];
    }
  }
  return null;
}

export function parseVideoSource(rawUrl: string | undefined | null): ParsedVideoSource {
  if (!rawUrl || typeof rawUrl !== 'string') return { kind: 'invalid', src: '' };
  const trimmed = rawUrl.trim();
  if (
    !trimmed ||
    trimmed.length > VALIDATION_LIMITS.URL_MAX ||
    trimmed.includes('..') ||
    /[\s<>"']/.test(trimmed)
  ) {
    return { kind: 'invalid', src: '' };
  }

  if (trimmed.startsWith('/src/assets/')) {
    return { kind: 'direct', src: trimmed, provider: 'direct' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { kind: 'invalid', src: '' };
  }

  if (parsed.protocol !== 'https:') {
    return { kind: 'invalid', src: '' };
  }

  const ytId = extractYouTubeVideoId(parsed);
  if (ytId) {
    return {
      kind: 'embed',
      provider: 'youtube',
      src: `https://www.youtube-nocookie.com/embed/${ytId}?rel=0`,
      backgroundSrc: `https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&mute=1&loop=1&playlist=${ytId}&controls=0&rel=0&playsinline=1`,
    };
  }

  const vimeoId = extractVimeoVideoId(parsed);
  if (vimeoId) {
    return {
      kind: 'embed',
      provider: 'vimeo',
      src: `https://player.vimeo.com/video/${vimeoId}`,
      backgroundSrc: `https://player.vimeo.com/video/${vimeoId}?background=1&autoplay=1&loop=1&muted=1`,
    };
  }

  return {
    kind: 'direct',
    provider: 'direct',
    src: trimmed,
  };
}

export function inferMediaTypeFromUrl(
  rawUrl: string,
  fallback: 'image' | 'video' = 'image'
): 'image' | 'video' {
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;
  const parsedVideo = parseVideoSource(trimmed);
  if (parsedVideo.kind === 'embed') return 'video';
  if (DIRECT_VIDEO_EXT_REGEX.test(trimmed)) return 'video';
  if (DIRECT_IMAGE_EXT_REGEX.test(trimmed)) return 'image';
  return fallback;
}

export function validateMediaUrl(
  rawUrl: string | undefined | null,
  acceptedKinds: 'image' | 'video' | 'both' = 'both'
): MediaUrlValidationResult {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Please enter a publicly accessible HTTPS image or video URL.',
    };
  }

  if (trimmed.length > VALIDATION_LIMITS.URL_MAX) {
    return {
      valid: false,
      normalizedUrl: '',
      error: `Media URL cannot exceed ${VALIDATION_LIMITS.URL_MAX} characters.`,
    };
  }

  if (trimmed.includes('..') || /[\s<>"']/.test(trimmed)) {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Media URL contains unsupported characters or path segments.',
    };
  }

  if (trimmed.startsWith('/src/assets/')) {
    const inferred = inferMediaTypeFromUrl(trimmed, acceptedKinds === 'video' ? 'video' : 'image');
    if (acceptedKinds !== 'both' && inferred !== acceptedKinds) {
      return {
        valid: false,
        normalizedUrl: '',
        error: `This field requires a ${acceptedKinds} URL.`,
      };
    }
    return { valid: true, normalizedUrl: trimmed, mediaType: inferred };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Enter a valid web URL starting with https:// (for example https://cdn.example.com/photo.jpg).',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Only https:// media URLs are permitted.',
    };
  }

  const videoInfo = parseVideoSource(trimmed);
  const isEmbed = videoInfo.kind === 'embed';
  const inferred = inferMediaTypeFromUrl(
    trimmed,
    acceptedKinds === 'video' ? 'video' : 'image'
  );

  if (acceptedKinds === 'image' && (isEmbed || DIRECT_VIDEO_EXT_REGEX.test(trimmed))) {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'This section requires an image URL rather than a video link.',
    };
  }

  if (acceptedKinds === 'video' && DIRECT_IMAGE_EXT_REGEX.test(trimmed)) {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'This section requires a direct HTTPS MP4/WebM video URL or a YouTube/Vimeo link.',
    };
  }

  return {
    valid: true,
    normalizedUrl: trimmed,
    mediaType: acceptedKinds === 'both' ? inferred : acceptedKinds,
    isEmbedVideo: isEmbed,
  };
}

export function validateOptionalMediaUrl(
  rawUrl: string | undefined | null,
  acceptedKinds: 'image' | 'video' | 'both' = 'both'
): MediaUrlValidationResult {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return {
      valid: true,
      normalizedUrl: '',
      mediaType: acceptedKinds === 'video' ? 'video' : 'image',
    };
  }
  return validateMediaUrl(trimmed, acceptedKinds);
}

export function validateCanonicalUrl(rawUrl: string | undefined | null): {
  valid: boolean;
  normalizedUrl: string;
  error?: string;
} {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: true, normalizedUrl: '' };
  }
  if (trimmed.length > VALIDATION_LIMITS.URL_MAX) {
    return {
      valid: false,
      normalizedUrl: '',
      error: `Canonical URL cannot exceed ${VALIDATION_LIMITS.URL_MAX} characters.`,
    };
  }
  if (trimmed.includes('..') || /[\s<>"']/.test(trimmed)) {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Canonical URL contains unsupported characters.',
    };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Canonical URL must be a valid https:// domain URL (for example https://manjarowildlife.com).',
    };
  }
  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Canonical URL must use https://.',
    };
  }
  return { valid: true, normalizedUrl: trimmed };
}

export function sanitizeHttpsLink(rawUrl: string | undefined | null): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || trimmed.length > VALIDATION_LIMITS.URL_MAX) {
    return '';
  }
  if (trimmed.includes('..') || /[\s<>"'`]/.test(trimmed)) {
    return '';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

export function sanitizeImageUrlList(rawList: unknown, maxItems = 40): string[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of rawList) {
    if (typeof item !== 'string') continue;
    const res = validateMediaUrl(item, 'image');
    if (!res.valid || !res.normalizedUrl || seen.has(res.normalizedUrl)) continue;
    seen.add(res.normalizedUrl);
    clean.push(res.normalizedUrl);
    if (clean.length >= maxItems) break;
  }
  return clean;
}

export function validateImageUrlArray(
  rawList: unknown,
  fieldLabel = 'Photographs',
  maxItems = 40
): string[] {
  if (rawList === undefined || rawList === null) return [];
  if (!Array.isArray(rawList)) {
    throw new Error(`${fieldLabel} must be a list of valid HTTPS image URLs.`);
  }
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const entry of rawList.slice(0, maxItems)) {
    const raw = typeof entry === 'string' ? entry.trim() : '';
    if (!raw) continue;
    const check = validateMediaUrl(raw, 'image');
    if (!check.valid) {
      throw new Error(check.error || `${fieldLabel} contains an invalid image URL.`);
    }
    if (!seen.has(check.normalizedUrl)) {
      seen.add(check.normalizedUrl);
      normalized.push(check.normalizedUrl);
    }
  }
  return normalized;
}

