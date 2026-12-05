import { EdgeHttpError } from './firebaseJwt.ts';

export type EdgeTranslationDirection = 'ltr' | 'rtl';

export interface EdgeSupportedLanguageMeta {
  code: string;
  label: string;
  nativeLabel: string;
  shortCode: string;
  dir: EdgeTranslationDirection;
}

export const EDGE_SUPPORTED_LANGUAGES: readonly EdgeSupportedLanguageMeta[] = [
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

const EDGE_LANGUAGE_MAP = new Map<string, EdgeSupportedLanguageMeta>(
  EDGE_SUPPORTED_LANGUAGES.map((entry) => [entry.code.toLowerCase(), entry])
);

const EDGE_LANGUAGE_ALIASES: Record<string, string> = {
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

export function normalizeEdgeLanguage(raw: unknown): EdgeSupportedLanguageMeta | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const aliasTarget = EDGE_LANGUAGE_ALIASES[lower];
  if (aliasTarget) {
    return EDGE_LANGUAGE_MAP.get(aliasTarget.toLowerCase()) || null;
  }
  return EDGE_LANGUAGE_MAP.get(lower) || null;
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

function maskProtectedTokensEdge(input: string): { masked: string; tokens: string[] } {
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
      if (!spans.some((s) => !(end <= s.start || start >= s.end))) {
        spans.push({ start, end, value: match[0] });
      }
    }
  }
  if (spans.length === 0) return { masked: input, tokens: [] };

  spans.sort((a, b) => a.start - b.start);
  const tokens: string[] = [];
  let cursor = 0;
  let masked = '';
  for (const span of spans) {
    masked += input.slice(cursor, span.start);
    tokens.push(span.value);
    masked += `__MT_${tokens.length - 1}__`;
    cursor = span.end;
  }
  masked += input.slice(cursor);
  return { masked, tokens };
}

function restoreProtectedTokensEdge(translated: string, tokens: string[]): string {
  if (tokens.length === 0) return translated;
  let output = translated;
  for (let i = 0; i < tokens.length; i += 1) {
    output = output.replace(new RegExp(`__\\s*MT_${i}\\s*__`, 'gi'), tokens[i]);
  }
  return output;
}

function cleanSecret(raw: string | undefined): string {
  const val = (raw || '').trim();
  if (!val) return '';
  if (/^(MY_GEMINI_API_KEY|YOUR_.*|REPLACE_.*)$/i.test(val)) return '';
  return val;
}

export interface EdgeTranslationEnv {
  GEMINI_API_KEY?: string;
}

export interface EdgeTranslationStatus {
  configured: boolean;
  provider: 'gemini' | 'none';
  supportedLanguages: readonly EdgeSupportedLanguageMeta[];
}

export function getEdgeTranslationStatus(env: EdgeTranslationEnv = {}): EdgeTranslationStatus {
  if (cleanSecret(env.GEMINI_API_KEY)) {
    return {
      configured: true,
      provider: 'gemini',
      supportedLanguages: EDGE_SUPPORTED_LANGUAGES,
    };
  }
  return {
    configured: false,
    provider: 'none',
    supportedLanguages: EDGE_SUPPORTED_LANGUAGES,
  };
}

const MAX_STRINGS = 100;
const MAX_STRING_LEN = 1200;
const MAX_TOTAL_CHARS = 30000;
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 4000;

const edgeTranslationCache = new Map<string, { value: string; expiresAt: number }>();

export async function handleEdgeTranslate(
  body: Record<string, unknown>,
  env: EdgeTranslationEnv,
  fetchImpl: typeof fetch = fetch
) {
  const targetMeta = normalizeEdgeLanguage(body.targetLanguage);
  if (!targetMeta) {
    throw new EdgeHttpError(400, 'INVALID_LANGUAGE', 'Requested target language is not supported.');
  }

  if (!Array.isArray(body.texts) || body.texts.length === 0) {
    throw new EdgeHttpError(400, 'INVALID_TEXTS', 'Provide a non-empty array of strings to translate.');
  }

  if (body.texts.length > MAX_STRINGS) {
    throw new EdgeHttpError(
      400,
      'BATCH_TOO_LARGE',
      `A maximum of ${MAX_STRINGS} strings can be translated per request.`
    );
  }

  const normalizedTexts: string[] = [];
  let totalChars = 0;
  for (const item of body.texts) {
    if (typeof item !== 'string') {
      throw new EdgeHttpError(400, 'INVALID_TEXTS', 'All translation items must be strings.');
    }
    if (item.length > MAX_STRING_LEN) {
      throw new EdgeHttpError(
        400,
        'STRING_TOO_LONG',
        `Each string must be at most ${MAX_STRING_LEN} characters.`
      );
    }
    totalChars += item.length;
    if (totalChars > MAX_TOTAL_CHARS) {
      throw new EdgeHttpError(
        400,
        'PAYLOAD_TOO_LARGE',
        `Combined text exceeds ${MAX_TOTAL_CHARS} characters per request.`
      );
    }
    normalizedTexts.push(item);
  }

  const status = getEdgeTranslationStatus(env);
  if (targetMeta.code === 'en') {
    return {
      targetLanguage: 'en',
      dir: 'ltr' as EdgeTranslationDirection,
      provider: status.provider,
      translations: normalizedTexts,
      cacheHits: normalizedTexts.length,
    };
  }

  if (!status.configured) {
    throw new EdgeHttpError(
      503,
      'TRANSLATION_UNCONFIGURED',
      'Live Gemini translation service access is not configured on this server.'
    );
  }

  const now = Date.now();
  const output = new Array<string>(normalizedTexts.length);
  const missIndexesByUnique = new Map<string, number[]>();
  const uniqueMissSources: string[] = [];
  const uniqueMissMasked: string[] = [];
  const uniqueMissTokens: string[][] = [];
  let cacheHits = 0;

  for (let i = 0; i < normalizedTexts.length; i += 1) {
    const raw = normalizedTexts[i];
    if (!raw.trim()) {
      output[i] = raw;
      cacheHits += 1;
      continue;
    }

    const hit = edgeTranslationCache.get(`${targetMeta.code}::${raw}`);
    if (hit && hit.expiresAt > now) {
      output[i] = hit.value;
      cacheHits += 1;
      continue;
    }

    const { masked, tokens } = maskProtectedTokensEdge(raw);
    if (/^(?:__MT_\d+__\s*)+$/.test(masked.trim())) {
      output[i] = raw;
      cacheHits += 1;
      continue;
    }

    const bucket = missIndexesByUnique.get(raw);
    if (bucket) {
      bucket.push(i);
    } else {
      missIndexesByUnique.set(raw, [i]);
      uniqueMissSources.push(raw);
      uniqueMissMasked.push(masked);
      uniqueMissTokens.push(tokens);
    }
  }

  if (uniqueMissMasked.length > 0) {
    const geminiKey = cleanSecret(env.GEMINI_API_KEY);
    if (!geminiKey) {
      throw new EdgeHttpError(
        503,
        'TRANSLATION_UNCONFIGURED',
        'Live Gemini translation service access is not configured on this server.'
      );
    }

    const indexedInput = uniqueMissMasked.map((text, id) => ({ id, text }));
    const prompt = [
      `Translate each item's "text" field in the JSON array below from English into ${targetMeta.label} (${targetMeta.code}) for a luxury Amboseli safari lodge & camping website.`,
      'Rules:',
      '1. Return ONLY a JSON array of objects with {"id": number, "text": string} covering every input id.',
      '2. Preserve every placeholder token matching __MT_0__, __MT_1__, etc. verbatim with no edits.',
      '3. Keep punctuation, capitalization tone, and hospitality warmth natural in the target language.',
      `Input JSON:\n${JSON.stringify(indexedInput)}`,
    ].join('\n\n');

    let resp: Response | null = null;
    const edgeModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
    edgeModelLoop: for (let mIdx = 0; mIdx < edgeModels.length; mIdx += 1) {
      const modelName = edgeModels[mIdx];
      const maxAttempts = mIdx === edgeModels.length - 1 ? 2 : 1;
      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        try {
          const signal =
            typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
              ? AbortSignal.timeout(10000)
              : undefined;
          const candidateResp = await fetchImpl(
            `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`,
            {
              method: 'POST',
              signal,
              headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'x-goog-api-key': geminiKey,
                'User-Agent': 'aistudio-build',
              },
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: {
                  thinkingConfig: { thinkingLevel: 'LOW' },
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: 'ARRAY',
                    items: {
                      type: 'OBJECT',
                      properties: {
                        id: { type: 'INTEGER' },
                        text: { type: 'STRING' },
                      },
                      required: ['id', 'text'],
                    },
                  },
                },
              }),
            }
          );
          if (candidateResp.ok) {
            resp = candidateResp;
            break edgeModelLoop;
          }
          resp = candidateResp;
          if (candidateResp.status === 401 || candidateResp.status === 403 || candidateResp.status === 400) {
            break edgeModelLoop;
          }
          if (attempt + 1 < maxAttempts) {
            await new Promise((resolve) =>
              setTimeout(resolve, candidateResp.status === 429 ? 1200 : 400)
            );
            continue;
          }
        } catch (err) {
          if (attempt + 1 < maxAttempts) {
            await new Promise((resolve) => setTimeout(resolve, 400));
            continue;
          }
          if (mIdx === edgeModels.length - 1) {
            throw new EdgeHttpError(
              502,
              'TRANSLATION_UPSTREAM_ERROR',
              err instanceof Error && err.message
                ? 'Unable to reach Gemini translation service.'
                : 'Translation request failed.'
            );
          }
        }
      }
    }

    if (!resp || !resp.ok) {
      const statusCode = resp?.status ?? 502;
      if (statusCode === 429) {
        throw new EdgeHttpError(
          429,
          'TRANSLATION_RATE_LIMITED',
          'Gemini translation quota momentarily busy (429).'
        );
      }
      throw new EdgeHttpError(
        statusCode === 401 || statusCode === 403 || statusCode === 503 ? 503 : 502,
        'TRANSLATION_UPSTREAM_ERROR',
        `Gemini translation service rejected the request (${statusCode}).`
      );
    }

    const json = (await resp.json().catch(() => null)) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    } | null;
    const rawText = (json?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
    let parsed: unknown = null;
    try {
      parsed = rawText ? JSON.parse(rawText) : null;
    } catch {
      parsed = null;
    }
    if (!Array.isArray(parsed)) {
      throw new EdgeHttpError(
        502,
        'TRANSLATION_UPSTREAM_ERROR',
        'Translation model returned unexpected format.'
      );
    }

    const mapped = new Map<number, string>();
    for (let i = 0; i < parsed.length; i += 1) {
      const entry = parsed[i];
      if (typeof entry === 'string' && i < uniqueMissMasked.length) {
        mapped.set(i, entry);
        continue;
      }
      if (entry && typeof entry === 'object') {
        const id = (entry as { id?: unknown }).id;
        const text = (entry as { text?: unknown }).text;
        if (typeof id === 'number' && Number.isInteger(id) && typeof text === 'string') {
          mapped.set(id, text);
        }
      }
    }

    if (mapped.size === 0 || mapped.size < Math.ceil(uniqueMissMasked.length * 0.5)) {
      throw new EdgeHttpError(
        502,
        'TRANSLATION_UPSTREAM_ERROR',
        'Translation model output did not match requested items.'
      );
    }

    for (let j = 0; j < uniqueMissSources.length; j += 1) {
      const source = uniqueMissSources[j];
      const translatedText = mapped.get(j) ?? uniqueMissMasked[j];
      const restored = restoreProtectedTokensEdge(translatedText, uniqueMissTokens[j]);
      const indexes = missIndexesByUnique.get(source) || [];
      for (const idx of indexes) {
        output[idx] = restored;
      }
      if (edgeTranslationCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = edgeTranslationCache.keys().next().value;
        if (typeof oldestKey === 'string') edgeTranslationCache.delete(oldestKey);
      }
      edgeTranslationCache.set(`${targetMeta.code}::${source}`, {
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
