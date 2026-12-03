import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { AuthorizationError } from './staffAuthService.ts';

export type TranslationDirection = 'ltr' | 'rtl';

export interface SupportedLanguageMeta {
  code: string;
  label: string;
  nativeLabel: string;
  shortCode: string;
  dir: TranslationDirection;
}

export const SUPPORTED_LANGUAGES: readonly SupportedLanguageMeta[] = [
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

const LANGUAGE_MAP = new Map<string, SupportedLanguageMeta>(
  SUPPORTED_LANGUAGES.map((entry) => [entry.code.toLowerCase(), entry])
);

const LANGUAGE_ALIASES: Record<string, string> = {
  zh: 'zh-CN',
  'zh-hans': 'zh-CN',
  zh_cn: 'zh-CN',
  polish: 'pl',
  pollard: 'pl',
  polski: 'pl',
  french: 'fr',
  german: 'de',
  spanish: 'es',
  italian: 'it',
  dutch: 'nl',
  arabic: 'ar',
  swahili: 'sw',
  kiswahili: 'sw',
  portuguese: 'pt',
  english: 'en',
};

export function normalizeSupportedLanguage(raw: unknown): SupportedLanguageMeta | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const aliasTarget = LANGUAGE_ALIASES[lower];
  if (aliasTarget) {
    return LANGUAGE_MAP.get(aliasTarget.toLowerCase()) || null;
  }
  return LANGUAGE_MAP.get(lower) || null;
}

const PROTECTED_PATTERNS: readonly RegExp[] = [
  /\bAMBOSELI MANJARO\s*[—–-]\s*GAME LODGE\s*(?:&|&amp;)\s*CAMPING SITE\b/gi,
  /\bAMBOSELI MANJARO GAME LODGE\s*(?:&|&amp;)\s*CAMPING SITE\b/gi,
  /\bAMBOSELI MANJARO\b/gi,
  /\bManjaro Wildlife Eco Camp\b/gi,
  /\bAMJ-[A-Z0-9]{3,}(?:-[A-Z0-9]+)*\b/g,
  /\bRES-[A-Z0-9]{3,}(?:-[A-Z0-9]+)*\b/g,
  /https?:\/\/[^\s<>()]+/gi,
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
  /(?:^|(?<=\s))(?:\+?\d[\d\s()-]{6,}\d)(?=$|(?=\s|[.,;!?]))/g,
  /\b(?:USD|KES|EUR|GBP)\s?\d[\d,]*(?:\.\d{1,2})?\b/gi,
  /\b\d[\d,]*(?:\.\d{1,2})?\s?(?:USD|KES|EUR|GBP)\b/gi,
  /(?:[$€£])\s?\d[\d,]*(?:\.\d{1,2})?/g,
  /-?\d{1,3}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}/g,
  /\b\d{4}-\d{2}-\d{2}\b/g,
  /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g,
];

export interface MaskedTextResult {
  masked: string;
  tokens: string[];
}

export function maskProtectedTokens(input: string): MaskedTextResult {
  const spans: Array<{ start: number; end: number; value: string }> = [];

  for (const baseRegex of PROTECTED_PATTERNS) {
    const regex = new RegExp(baseRegex.source, baseRegex.flags);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(input)) !== null) {
      if (!match[0]) {
        regex.lastIndex += 1;
        continue;
      }
      const start = match.index;
      const end = start + match[0].length;
      const overlaps = spans.some((s) => !(end <= s.start || start >= s.end));
      if (!overlaps) {
        spans.push({ start, end, value: match[0] });
      }
    }
  }

  if (spans.length === 0) {
    return { masked: input, tokens: [] };
  }

  spans.sort((a, b) => a.start - b.start);
  const tokens: string[] = [];
  let cursor = 0;
  let masked = '';

  for (const span of spans) {
    masked += input.slice(cursor, span.start);
    const tokenIndex = tokens.length;
    tokens.push(span.value);
    masked += `__MT_${tokenIndex}__`;
    cursor = span.end;
  }
  masked += input.slice(cursor);

  return { masked, tokens };
}

export function restoreProtectedTokens(translated: string, tokens: string[]): string {
  if (tokens.length === 0) return translated;
  let output = translated;
  for (let i = 0; i < tokens.length; i += 1) {
    const tokenPattern = new RegExp(`__\\s*MT_${i}\\s*__`, 'gi');
    output = output.replace(tokenPattern, tokens[i]);
  }
  return output;
}

function readCleanSecret(raw: string | undefined): string {
  const val = (raw || '').trim();
  if (!val) return '';
  if (/^(MY_GEMINI_API_KEY|YOUR_.*|REPLACE_.*)$/i.test(val)) return '';
  return val;
}

export interface TranslationEnv {
  GEMINI_API_KEY?: string;
}

export type TranslationProviderKind = 'gemini' | 'none';

export interface TranslationIntegrationStatus {
  configured: boolean;
  provider: TranslationProviderKind;
  supportedLanguages: readonly SupportedLanguageMeta[];
}

export function getTranslationIntegrationStatus(
  env: TranslationEnv = process.env
): TranslationIntegrationStatus {
  const geminiKey = readCleanSecret(env.GEMINI_API_KEY);
  if (geminiKey) {
    return {
      configured: true,
      provider: 'gemini',
      supportedLanguages: SUPPORTED_LANGUAGES,
    };
  }

  return {
    configured: false,
    provider: 'none',
    supportedLanguages: SUPPORTED_LANGUAGES,
  };
}

const MAX_STRINGS_PER_REQUEST = 60;
const MAX_CHARS_PER_STRING = 1200;
const MAX_TOTAL_CHARS_PER_REQUEST = 16000;
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 4000;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 60;
const MAX_GEMINI_ATTEMPTS = 2;

interface CacheEntry {
  value: string;
  expiresAt: number;
}

export interface TranslationServiceDeps {
  env?: TranslationEnv;
  geminiTranslateImpl?: (
    maskedTexts: string[],
    targetLanguage: SupportedLanguageMeta,
    apiKey: string
  ) => Promise<string[]>;
  cache?: Map<string, CacheEntry>;
  rateMap?: Map<string, number[]>;
  nowMs?: () => number;
}

const globalTranslationCache = new Map<string, CacheEntry>();
const globalRateMap = new Map<string, number[]>();

function checkRateLimit(clientIp: string, rateMap: Map<string, number[]>, now: number): void {
  const ipKey = (clientIp || 'unknown').trim() || 'unknown';
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  const existing = (rateMap.get(ipKey) || []).filter((ts) => ts > cutoff);
  if (existing.length >= RATE_LIMIT_MAX_REQUESTS) {
    throw new AuthorizationError(
      429,
      'RATE_LIMIT_EXCEEDED',
      'Too many translation requests. Please wait a moment and try again.'
    );
  }
  existing.push(now);
  rateMap.set(ipKey, existing);
}

function getUpstreamErrorStatus(err: unknown): number | null {
  if (typeof err === 'object' && err !== null && 'status' in err) {
    const raw = (err as { status?: unknown }).status;
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  }
  return null;
}

function isRetryableGeminiError(err: unknown): boolean {
  if (err instanceof AuthorizationError) return false;
  const status = getUpstreamErrorStatus(err);
  if (status === 429 || (status !== null && status >= 500)) return true;
  if (status !== null && status >= 400 && status < 500) return false;
  return true;
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractSafeUpstreamReason(err: unknown): string {
  const raw = err instanceof Error ? err.message : '';
  if (!raw) return '';
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string; status?: string } };
    if (parsed?.error?.message) {
      return parsed.error.message.slice(0, 180);
    }
  } catch {
    // Plain-text error message
  }
  return raw.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted]').slice(0, 180);
}

const GEMINI_TRANSLATION_MODELS = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;

async function callGeminiTranslate(
  maskedTexts: string[],
  targetLanguage: SupportedLanguageMeta,
  apiKey: string
): Promise<string[]> {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const prompt = [
    `Translate each string in the JSON array below from English into ${targetLanguage.label} (${targetLanguage.code}) for a luxury Amboseli safari lodge & camping website.`,
    'Rules:',
    '1. Return ONLY a JSON array of strings with the EXACT same length and order as the input array.',
    '2. Preserve every placeholder token matching __MT_0__, __MT_1__, etc. verbatim with no edits.',
    '3. Keep punctuation, capitalization tone, and hospitality warmth natural in the target language.',
    `Input JSON:\n${JSON.stringify(maskedTexts)}`,
  ].join('\n\n');

  let lastError: unknown = null;
  let rawText = '';

  modelLoop: for (const modelName of GEMINI_TRANSLATION_MODELS) {
    for (let attempt = 0; attempt < MAX_GEMINI_ATTEMPTS; attempt += 1) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config: {
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
        });
        rawText = (response.text || '').trim();
        lastError = null;
        break modelLoop;
      } catch (err) {
        lastError = err;
        const status = getUpstreamErrorStatus(err);
        if (status === 401 || status === 403 || status === 400) {
          throw new AuthorizationError(
            status === 400 ? 502 : 503,
            'TRANSLATION_UPSTREAM_ERROR',
            `Gemini translation service rejected the request (${status}): ${extractSafeUpstreamReason(err) || 'check Gemini API key access'}.`
          );
        }
        if (attempt + 1 < MAX_GEMINI_ATTEMPTS && isRetryableGeminiError(err)) {
          await waitMs(250 * (attempt + 1));
          continue;
        }
        if (status === 404 || status === 429 || (status !== null && status >= 500) || status === null) {
          // Try secondary Gemini Flash-Lite model if primary model is unavailable/overloaded
          break;
        }
      }
    }
  }

  if (lastError) {
    const status = getUpstreamErrorStatus(lastError);
    const detail = extractSafeUpstreamReason(lastError);
    throw new AuthorizationError(
      502,
      'TRANSLATION_UPSTREAM_ERROR',
      status
        ? `Gemini translation request failed (${status})${detail ? `: ${detail}` : '.'}`
        : `Unable to reach the Gemini translation service right now${detail ? `: ${detail}` : '.'}`
    );
  }

  if (!rawText) {
    throw new AuthorizationError(
      502,
      'TRANSLATION_UPSTREAM_ERROR',
      'Translation model returned an empty response.'
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new AuthorizationError(
      502,
      'TRANSLATION_UPSTREAM_ERROR',
      'Translation model returned malformed output.'
    );
  }

  if (!Array.isArray(parsed) || parsed.length !== maskedTexts.length) {
    throw new AuthorizationError(
      502,
      'TRANSLATION_UPSTREAM_ERROR',
      'Translation model output length did not match requested items.'
    );
  }

  return parsed.map((val, idx) => (typeof val === 'string' ? val : maskedTexts[idx]));
}

export interface TranslateBatchResult {
  targetLanguage: string;
  dir: TranslationDirection;
  provider: TranslationProviderKind;
  translations: string[];
  cacheHits: number;
}

export async function handleTranslateRequest(
  body: Record<string, unknown>,
  clientIp: string,
  deps: TranslationServiceDeps = {}
): Promise<TranslateBatchResult> {
  const env = deps.env ?? process.env;
  const cache = deps.cache ?? globalTranslationCache;
  const rateMap = deps.rateMap ?? globalRateMap;
  const now = (deps.nowMs ?? Date.now)();

  const targetMeta = normalizeSupportedLanguage(body.targetLanguage);
  if (!targetMeta) {
    throw new AuthorizationError(
      400,
      'INVALID_LANGUAGE',
      'Requested target language is not supported.'
    );
  }

  if (!Array.isArray(body.texts) || body.texts.length === 0) {
    throw new AuthorizationError(
      400,
      'INVALID_TEXTS',
      'Provide a non-empty array of strings to translate.'
    );
  }

  if (body.texts.length > MAX_STRINGS_PER_REQUEST) {
    throw new AuthorizationError(
      400,
      'BATCH_TOO_LARGE',
      `A maximum of ${MAX_STRINGS_PER_REQUEST} strings can be translated per request.`
    );
  }

  const normalizedTexts: string[] = [];
  let totalChars = 0;
  for (const item of body.texts) {
    if (typeof item !== 'string') {
      throw new AuthorizationError(400, 'INVALID_TEXTS', 'All translation items must be strings.');
    }
    if (item.length > MAX_CHARS_PER_STRING) {
      throw new AuthorizationError(
        400,
        'STRING_TOO_LONG',
        `Each string must be at most ${MAX_CHARS_PER_STRING} characters.`
      );
    }
    totalChars += item.length;
    if (totalChars > MAX_TOTAL_CHARS_PER_REQUEST) {
      throw new AuthorizationError(
        400,
        'PAYLOAD_TOO_LARGE',
        `Combined text exceeds ${MAX_TOTAL_CHARS_PER_REQUEST} characters per request.`
      );
    }
    normalizedTexts.push(item);
  }

  // English identity fast path
  if (targetMeta.code === 'en') {
    return {
      targetLanguage: 'en',
      dir: 'ltr',
      provider: getTranslationIntegrationStatus(env).provider,
      translations: normalizedTexts,
      cacheHits: normalizedTexts.length,
    };
  }

  const status = getTranslationIntegrationStatus(env);
  if (!status.configured) {
    throw new AuthorizationError(
      503,
      'TRANSLATION_UNCONFIGURED',
      'Live Gemini translation service access is not configured on this server.'
    );
  }

  checkRateLimit(clientIp, rateMap, now);

  const output = new Array<string>(normalizedTexts.length);
  const missIndexes: number[] = [];
  const missMasked: string[] = [];
  const missTokens: string[][] = [];
  let cacheHits = 0;

  for (let i = 0; i < normalizedTexts.length; i += 1) {
    const raw = normalizedTexts[i];
    if (!raw.trim()) {
      output[i] = raw;
      cacheHits += 1;
      continue;
    }

    const cacheKey = `${targetMeta.code}::${raw}`;
    const hit = cache.get(cacheKey);
    if (hit && hit.expiresAt > now) {
      output[i] = hit.value;
      cacheHits += 1;
      continue;
    }

    const { masked, tokens } = maskProtectedTokens(raw);
    if (/^(?:__MT_\d+__\s*)+$/.test(masked.trim())) {
      // Entire text consists strictly of protected tokens (brand/price/code/email/date)
      output[i] = raw;
      cacheHits += 1;
      continue;
    }

    missIndexes.push(i);
    missMasked.push(masked);
    missTokens.push(tokens);
  }

  if (missIndexes.length > 0) {
    const geminiKey = readCleanSecret(env.GEMINI_API_KEY);
    if (!geminiKey) {
      throw new AuthorizationError(
        503,
        'TRANSLATION_UNCONFIGURED',
        'Live Gemini translation service access is not configured on this server.'
      );
    }

    const translatedMasked = deps.geminiTranslateImpl
      ? await deps.geminiTranslateImpl(missMasked, targetMeta, geminiKey)
      : await callGeminiTranslate(missMasked, targetMeta, geminiKey);

    for (let j = 0; j < missIndexes.length; j += 1) {
      const idx = missIndexes[j];
      const restored = restoreProtectedTokens(translatedMasked[j] ?? missMasked[j], missTokens[j]);
      output[idx] = restored;

      if (cache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = cache.keys().next().value;
        if (typeof oldestKey === 'string') {
          cache.delete(oldestKey);
        }
      }
      cache.set(`${targetMeta.code}::${normalizedTexts[idx]}`, {
        value: restored,
        expiresAt: now + CACHE_TTL_MS,
      });
    }
  }

  return {
    targetLanguage: targetMeta.code,
    dir: targetMeta.dir,
    provider: status.provider,
    translations: output,
    cacheHits,
  };
}
