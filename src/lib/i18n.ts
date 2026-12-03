export type LanguageDirection = 'ltr' | 'rtl';

export interface SiteLanguageOption {
  code: string;
  label: string;
  nativeLabel: string;
  shortCode: string;
  dir: LanguageDirection;
}

export const SUPPORTED_SITE_LANGUAGES: readonly SiteLanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', shortCode: 'EN', dir: 'ltr' },
  { code: 'fr', label: 'French', nativeLabel: 'Français', shortCode: 'FR', dir: 'ltr' },
  { code: 'de', label: 'German', nativeLabel: 'Deutsch', shortCode: 'DE', dir: 'ltr' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español', shortCode: 'ES', dir: 'ltr' },
  { code: 'it', label: 'Italian', nativeLabel: 'Italiano', shortCode: 'IT', dir: 'ltr' },
  { code: 'zh-CN', label: 'Chinese', nativeLabel: '中文', shortCode: '中文', dir: 'ltr' },
  { code: 'pl', label: 'Polish', nativeLabel: 'Polski', shortCode: 'PL', dir: 'ltr' },
  { code: 'nl', label: 'Dutch', nativeLabel: 'Nederlands', shortCode: 'NL', dir: 'ltr' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', shortCode: 'AR', dir: 'rtl' },
  { code: 'sw', label: 'Swahili', nativeLabel: 'Kiswahili', shortCode: 'SW', dir: 'ltr' },
  { code: 'pt', label: 'Portuguese', nativeLabel: 'Português', shortCode: 'PT', dir: 'ltr' },
];

export const SITE_LANGUAGE_STORAGE_KEY = 'manjaro_site_language';

const LANGUAGE_BY_CODE = new Map<string, SiteLanguageOption>(
  SUPPORTED_SITE_LANGUAGES.map((entry) => [entry.code.toLowerCase(), entry])
);

export function getSiteLanguageMeta(code: string | null | undefined): SiteLanguageOption {
  if (!code) return SUPPORTED_SITE_LANGUAGES[0];
  const matched = LANGUAGE_BY_CODE.get(code.trim().toLowerCase());
  return matched || SUPPORTED_SITE_LANGUAGES[0];
}

export function isRtlLanguageCode(code: string | null | undefined): boolean {
  return getSiteLanguageMeta(code).dir === 'rtl';
}

export function loadSavedSiteLanguage(): string {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'en';
    const raw = window.localStorage.getItem(SITE_LANGUAGE_STORAGE_KEY);
    return getSiteLanguageMeta(raw).code;
  } catch {
    return 'en';
  }
}

export function persistSiteLanguage(code: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const normalized = getSiteLanguageMeta(code).code;
    window.localStorage.setItem(SITE_LANGUAGE_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage failures in privacy-restricted browsers
  }
}

export function isProtectedNonTranslatableText(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (!/\p{L}/u.test(trimmed)) return true;

  const exactBrands = [
    /^AMBOSELI\s+MANJARO$/i,
    /^AMBOSELI\s+MANJARO\s*[—–-]\s*GAME LODGE\s*(?:&|&amp;)\s*CAMPING SITE$/i,
    /^AMBOSELI\s+MANJARO\s+GAME LODGE\s*(?:&|&amp;)\s*CAMPING SITE$/i,
    /^Manjaro Wildlife Eco Camp$/i,
  ];
  if (exactBrands.some((rx) => rx.test(trimmed))) return true;

  if (/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(trimmed)) return true;
  if (/^https?:\/\/\S+$/i.test(trimmed)) return true;
  if (/^(?:AMJ|RES)-[A-Z0-9-]+$/i.test(trimmed)) return true;
  if (/^(?:USD|KES|EUR|GBP|[$€£])\s*[\d,.]+(?:\s*\/\s*(?:night|stay|person))?$/i.test(trimmed)) {
    return true;
  }
  if (/^-?\d{1,3}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}$/.test(trimmed)) return true;

  return false;
}

export class TranslationUnavailableError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'TranslationUnavailableError';
    this.status = status;
    this.code = code;
  }
}

export interface TranslationStatusResponse {
  configured: boolean;
  provider: 'gemini' | 'none';
}

export interface TranslateBatchResponse {
  targetLanguage: string;
  dir: LanguageDirection;
  provider: 'gemini' | 'none';
  translations: string[];
  cacheHits: number;
}

const CLIENT_TRANSLATION_CACHE = new Map<string, string>();
const MAX_CLIENT_CACHE_ENTRIES = 6000;

export function getCachedClientTranslation(lang: string, originalText: string): string | undefined {
  return CLIENT_TRANSLATION_CACHE.get(`${lang}::${originalText}`);
}

export function setCachedClientTranslation(
  lang: string,
  originalText: string,
  translatedText: string
): void {
  if (CLIENT_TRANSLATION_CACHE.size >= MAX_CLIENT_CACHE_ENTRIES) {
    const firstKey = CLIENT_TRANSLATION_CACHE.keys().next().value;
    if (typeof firstKey === 'string') CLIENT_TRANSLATION_CACHE.delete(firstKey);
  }
  CLIENT_TRANSLATION_CACHE.set(`${lang}::${originalText}`, translatedText);
}

export async function fetchTranslationStatus(): Promise<TranslationStatusResponse> {
  const res = await fetch('/api/translate/status', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    return { configured: false, provider: 'none' };
  }
  const data = (await res.json().catch(() => null)) as TranslationStatusResponse | null;
  if (!data || typeof data.configured !== 'boolean') {
    return { configured: false, provider: 'none' };
  }
  return data;
}

export async function requestTranslationBatch(
  texts: string[],
  targetLanguage: string
): Promise<string[]> {
  if (targetLanguage === 'en' || texts.length === 0) {
    return texts;
  }

  const results = new Array<string>(texts.length);
  const missingTexts: string[] = [];
  const missingIndexMap = new Map<string, number[]>();

  for (let i = 0; i < texts.length; i += 1) {
    const source = texts[i];
    if (isProtectedNonTranslatableText(source)) {
      results[i] = source;
      continue;
    }
    const cached = getCachedClientTranslation(targetLanguage, source);
    if (cached !== undefined) {
      results[i] = cached;
      continue;
    }
    const bucket = missingIndexMap.get(source);
    if (bucket) {
      bucket.push(i);
    } else {
      missingIndexMap.set(source, [i]);
      missingTexts.push(source);
    }
  }

  if (missingTexts.length === 0) {
    return results;
  }

  // Chunk into batches respecting server limit (max 50 items and <= 12,000 chars per request)
  let cursor = 0;
  while (cursor < missingTexts.length) {
    const chunk: string[] = [];
    let chunkChars = 0;
    while (
      cursor < missingTexts.length &&
      chunk.length < 45 &&
      chunkChars + missingTexts[cursor].length <= 12000
    ) {
      chunk.push(missingTexts[cursor]);
      chunkChars += missingTexts[cursor].length;
      cursor += 1;
    }
    if (chunk.length === 0 && cursor < missingTexts.length) {
      // Single exceptionally long string capped to 1200 chars safety
      chunk.push(missingTexts[cursor].slice(0, 1200));
      cursor += 1;
    }

    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        targetLanguage,
        texts: chunk,
      }),
    });

    const payload = (await res.json().catch(() => null)) as
      | (TranslateBatchResponse & { error?: string; code?: string })
      | null;

    if (!res.ok) {
      const code = payload?.code || (res.status === 503 ? 'TRANSLATION_UNCONFIGURED' : 'TRANSLATION_ERROR');
      const message =
        payload?.error ||
        (res.status === 503
          ? 'Live website translation service is not configured on this server.'
          : `Translation failed (${res.status}).`);
      throw new TranslationUnavailableError(res.status, code, message);
    }

    const translatedChunk = Array.isArray(payload?.translations) ? payload.translations : [];
    if (translatedChunk.length !== chunk.length) {
      throw new TranslationUnavailableError(
        502,
        'TRANSLATION_INCOMPLETE',
        'Incomplete translation response received from server.'
      );
    }

    for (let j = 0; j < chunk.length; j += 1) {
      const source = chunk[j];
      const translated = typeof translatedChunk[j] === 'string' ? translatedChunk[j] : source;
      setCachedClientTranslation(targetLanguage, source, translated);
      const indexes = missingIndexMap.get(source) || [];
      for (const idx of indexes) {
        results[idx] = translated;
      }
    }
  }

  return results;
}
