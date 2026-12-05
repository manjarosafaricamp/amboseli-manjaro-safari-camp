import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server.ts';
import { handleCloudflareApiRequest } from '../functions/api/[[path]].ts';
import { normalizeSectionData } from '../src/lib/cmsNormalization.ts';
import {
  DEFAULT_LOCATION,
  OFFICIAL_CAMP_LATITUDE,
  OFFICIAL_CAMP_LONGITUDE,
  OFFICIAL_CAMP_MAPS_URL,
} from '../src/lib/defaults.ts';
import {
  getTranslationIntegrationStatus,
  handleTranslateRequest,
  maskProtectedTokens,
  restoreProtectedTokens,
} from '../server/translationService.ts';

process.env.MANJARO_DISABLE_LISTEN = '1';

async function startTestServer(
  env: Record<string, string | undefined>,
  extraDeps?: {
    geminiTranslateImpl?: (
      maskedTexts: string[],
      targetLanguage: { code: string; label: string },
      apiKey: string
    ) => Promise<string[]>;
  }
) {
  const cache = new Map();
  const rateMap = new Map();
  const app = createApp(undefined, undefined, undefined, {
    env,
    geminiTranslateImpl: extraDeps?.geminiTranslateImpl,
    cache,
    rateMap,
  });
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

async function runTests() {
  // 1. Verified Official Camp Google Maps Location & Legacy Upgrade
  {
    assert.equal(
      OFFICIAL_CAMP_MAPS_URL,
      'https://maps.app.goo.gl/xxoKzDMUZTGYNUCm8?g_st=aw'
    );
    assert.equal(OFFICIAL_CAMP_LATITUDE, -2.7428214);
    assert.equal(OFFICIAL_CAMP_LONGITUDE, 37.3807833);
    assert.equal(DEFAULT_LOCATION.coordinatesVerified, true);
    assert.equal(DEFAULT_LOCATION.latitude, -2.7428214);
    assert.equal(DEFAULT_LOCATION.longitude, 37.3807833);
    assert.equal(DEFAULT_LOCATION.mapsUrl, OFFICIAL_CAMP_MAPS_URL);

    // Legacy placeholder pin must auto-upgrade to authoritative verified coordinates
    const normalizedLegacy = normalizeSectionData('location', {
      latitude: -2.6527,
      longitude: 37.2606,
      coordinatesVerified: false,
    });
    assert.equal(normalizedLegacy.coordinatesVerified, true);
    assert.equal(normalizedLegacy.latitude, -2.7428214);
    assert.equal(normalizedLegacy.longitude, 37.3807833);
    assert.equal(normalizedLegacy.mapsUrl, OFFICIAL_CAMP_MAPS_URL);
    assert.ok(
      DEFAULT_LOCATION.directionsText.includes(
        "approximately 7 minutes' drive from Amboseli National Park Gate"
      )
    );
    assert.ok(!DEFAULT_LOCATION.directionsText.toLowerCase().includes('3 km'));
  }

  // 2. Protected Token Masking & Restoration
  {
    const sample =
      'Book AMBOSELI MANJARO GAME LODGE & CAMPING SITE from USD 280/night via info@manjarowildlife.com ref AMJ-20260715-AB12CD at -2.7428214, 37.3807833.';
    const { masked, tokens } = maskProtectedTokens(sample);
    assert.equal(tokens.length, 5);
    assert.ok(!masked.includes('info@manjarowildlife.com'));
    assert.ok(!masked.includes('USD 280'));
    assert.ok(!masked.includes('AMJ-20260715-AB12CD'));
    assert.ok(!masked.includes('AMBOSELI MANJARO'));
    const restored = restoreProtectedTokens(masked.replace('Book ', 'Réservez '), tokens);
    assert.equal(
      restored,
      'Réservez AMBOSELI MANJARO GAME LODGE & CAMPING SITE from USD 280/night via info@manjarowildlife.com ref AMJ-20260715-AB12CD at -2.7428214, 37.3807833.'
    );
  }

  // 3. Supported Languages, Removal of Google Cloud Translate, & Honest Unconfigured Status (503)
  {
    const status = getTranslationIntegrationStatus({});
    assert.equal(status.configured, false);
    assert.equal(status.provider, 'none');

    // Legacy GOOGLE_TRANSLATE_API_KEY env var must no longer activate paid Google Cloud Translation
    const legacyIgnoredStatus = getTranslationIntegrationStatus({
      GOOGLE_TRANSLATE_API_KEY: 'legacy-paid-key',
    } as Record<string, string>);
    assert.equal(legacyIgnoredStatus.configured, false);
    assert.equal(legacyIgnoredStatus.provider, 'none');

    const codes = status.supportedLanguages.map((l) => l.code);
    for (const required of ['en', 'fr', 'de', 'es', 'it', 'zh-CN', 'pl', 'nl', 'ar', 'sw', 'pt']) {
      assert.ok(codes.includes(required), `Missing required language: ${required}`);
    }

    const srv = await startTestServer({});
    try {
      const statusRes = await fetch(`${srv.baseUrl}/api/translate/status`);
      assert.equal(statusRes.status, 200);
      const statusJson = (await statusRes.json()) as { configured: boolean; provider: string };
      assert.equal(statusJson.configured, false);
      assert.equal(statusJson.provider, 'none');

      const getMethodRes = await fetch(`${srv.baseUrl}/api/translate`);
      assert.equal(getMethodRes.status, 405);
      assert.equal(getMethodRes.headers.get('allow'), 'POST');

      const unconfRes = await fetch(`${srv.baseUrl}/api/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetLanguage: 'fr', texts: ['Welcome to our safari camp'] }),
      });
      assert.equal(unconfRes.status, 503);
      const unconfJson = (await unconfRes.json()) as { code: string };
      assert.equal(unconfJson.code, 'TRANSLATION_UNCONFIGURED');

      // English fast-path works cleanly without consuming upstream quota
      const enRes = await fetch(`${srv.baseUrl}/api/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetLanguage: 'en', texts: ['Camp Grounds'] }),
      });
      assert.equal(enRes.status, 200);
      const enJson = (await enRes.json()) as { translations: string[] };
      assert.deepEqual(enJson.translations, ['Camp Grounds']);
    } finally {
      await srv.close();
    }
  }

  // 4. Primary Gemini Translation Flow, Protected Tokens, Cache Hits, Arabic RTL, Polish Alias & Rate Limit
  {
    let upstreamCalls = 0;
    const srv = await startTestServer(
      { GEMINI_API_KEY: 'test-gemini-key' },
      {
        geminiTranslateImpl: async (maskedTexts, targetLang, apiKey) => {
          upstreamCalls += 1;
          assert.equal(apiKey, 'test-gemini-key');
          if (targetLang.code === 'fr') {
            return maskedTexts.map((s) =>
              s.replace('Explore rooms at', 'Découvrez les chambres à')
            );
          }
          return maskedTexts.map((t) => `[${targetLang.code}] ${t}`);
        },
      }
    );
    try {
      const statusRes = await fetch(`${srv.baseUrl}/api/translate/status`);
      assert.equal(statusRes.status, 200);
      const statusJson = (await statusRes.json()) as { configured: boolean; provider: string };
      assert.equal(statusJson.configured, true);
      assert.equal(statusJson.provider, 'gemini');

      const payload = {
        targetLanguage: 'fr',
        texts: ['Explore rooms at AMBOSELI MANJARO from USD 250 or email info@manjarowildlife.com'],
      };
      const res1 = await fetch(`${srv.baseUrl}/api/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      assert.equal(res1.status, 200);
      const json1 = (await res1.json()) as {
        targetLanguage: string;
        dir: string;
        provider: string;
        translations: string[];
      };
      assert.equal(json1.provider, 'gemini');
      assert.equal(json1.dir, 'ltr');
      assert.equal(
        json1.translations[0],
        'Découvrez les chambres à AMBOSELI MANJARO from USD 250 or email info@manjarowildlife.com'
      );
      assert.equal(upstreamCalls, 1);

      // Second identical request hits in-memory cache without calling Gemini API again
      const res2 = await fetch(`${srv.baseUrl}/api/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      assert.equal(res2.status, 200);
      const json2 = (await res2.json()) as { cacheHits: number; translations: string[] };
      assert.equal(json2.cacheHits, 1);
      assert.equal(upstreamCalls, 1);

      const arRes = await fetch(`${srv.baseUrl}/api/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetLanguage: 'ar',
          texts: ['Safari lodge inside Amboseli for AMJ-2026-XYZ'],
        }),
      });
      assert.equal(arRes.status, 200);
      const arJson = (await arRes.json()) as {
        dir: string;
        provider: string;
        translations: string[];
      };
      assert.equal(arJson.dir, 'rtl');
      assert.equal(arJson.provider, 'gemini');
      assert.ok(arJson.translations[0].includes('AMJ-2026-XYZ'));

      const plRes = await fetch(`${srv.baseUrl}/api/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetLanguage: 'pollard', texts: ['Camp Grounds'] }),
      });
      assert.equal(plRes.status, 200);
      const plJson = (await plRes.json()) as { targetLanguage: string };
      assert.equal(plJson.targetLanguage, 'pl');

      const invalidLangRes = await fetch(`${srv.baseUrl}/api/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetLanguage: 'klingon', texts: ['Hello'] }),
      });
      assert.equal(invalidLangRes.status, 400);
    } finally {
      await srv.close();
    }

    // Rate limiting check directly on service
    const rateMap = new Map<string, number[]>();
    rateMap.set('10.0.0.5', new Array(90).fill(100000));
    await assert.rejects(
      () =>
        handleTranslateRequest(
          { targetLanguage: 'de', texts: ['Hello'] },
          '10.0.0.5',
          {
            env: { GEMINI_API_KEY: 'k' },
            rateMap,
            nowMs: () => 100500,
          }
        ),
      (err: unknown) =>
        typeof err === 'object' &&
        err !== null &&
        (err as { statusCode?: number }).statusCode === 429
    );
  }

  // 5. Cloudflare Pages Function Edge Parity (Gemini-only + Retry Recovery)
  {
    const unconfResp = await handleCloudflareApiRequest({
      request: new Request('https://manjarowildlife.com/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetLanguage: 'es', texts: ['Wildlife'] }),
      }),
      env: {},
    });
    assert.equal(unconfResp.status, 503);

    const statusResp = await handleCloudflareApiRequest({
      request: new Request('https://manjarowildlife.com/api/translate/status'),
      env: { GEMINI_API_KEY: 'edge-gemini-secret' },
    });
    assert.equal(statusResp.status, 200);
    const statusBody = (await statusResp.json()) as { configured: boolean; provider: string };
    assert.equal(statusBody.configured, true);
    assert.equal(statusBody.provider, 'gemini');

    let edgeAttempts = 0;
    const edgeGeminiResp = await handleCloudflareApiRequest(
      {
        request: new Request('https://manjarowildlife.com/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetLanguage: 'de',
            texts: ['Welcome to AMBOSELI MANJARO', 'Welcome to AMBOSELI MANJARO'],
          }),
        }),
        env: { GEMINI_API_KEY: 'edge-gemini-secret' },
      },
      {
        translationFetchImpl: async (input, init) => {
          edgeAttempts += 1;
          const url = String(input);
          assert.ok(!url.includes('edge-gemini-secret'));
          const headers = new Headers(init?.headers);
          assert.equal(headers.get('x-goog-api-key'), 'edge-gemini-secret');
          assert.equal(headers.get('user-agent'), 'aistudio-build');
          const parsedBody = JSON.parse(String(init?.body || '{}')) as {
            generationConfig?: { thinkingConfig?: { thinkingLevel?: string } };
          };
          assert.equal(parsedBody.generationConfig?.thinkingConfig?.thinkingLevel, 'LOW');

          if (edgeAttempts === 1) {
            assert.ok(url.includes('/models/gemini-4-hydrogen:generateContent'));
            return new Response('Transient overload', { status: 503 });
          }

          assert.ok(url.includes('/models/gemini-3.1-flash-lite:generateContent'));
          return new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [{ text: JSON.stringify([{ id: 0, text: 'Willkommen bei __MT_0__' }]) }],
                  },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        },
      }
    );
    assert.equal(edgeAttempts, 2);
    assert.equal(edgeGeminiResp.status, 200);
    const edgeJson = (await edgeGeminiResp.json()) as { provider: string; translations: string[] };
    assert.equal(edgeJson.provider, 'gemini');
    assert.deepEqual(edgeJson.translations, [
      'Willkommen bei AMBOSELI MANJARO',
      'Willkommen bei AMBOSELI MANJARO',
    ]);
  }

  console.log('All Maps location & Gemini translation tests passed.');
}

void runTests();
