import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { createApp } from '../server.ts';
import {
  clearGbpTestStores,
  mapGoogleStarRating,
  normalizeGoogleDateString,
  type GbpServiceDeps,
} from '../server/googleBusinessService.ts';
import {
  fetchPartnerWebsiteMetadata,
  extractPartnerMetadataFromHtml,
} from '../server/partnerMetadataService.ts';
import {
  AuthorizationError,
  PRIMARY_OWNER_EMAIL,
  type StaffAuthDeps,
} from '../server/staffAuthService.ts';
import { handleCloudflareApiRequest } from '../functions/api/[[path]].ts';
import {
  FIREBASE_PROJECT_ID,
  FIRESTORE_DATABASE_ID,
  GOOGLE_SECURETOKEN_JWKS_URL,
  clearEdgeJwksCache,
} from '../server/edge/firebaseJwt.ts';
import {
  computeReviewDedupeKey,
  computeSeparateSourceRatings,
  parseCsvReviews,
  parseJsonReviews,
  validateResumeHttpsUrl,
} from '../src/lib/reviewsImport.ts';
import { isVacancyAcceptingApplications } from '../src/components/CareersSection.tsx';
import type { GuestReview, JobVacancy } from '../src/types/cms.ts';

process.env.MANJARO_DISABLE_LISTEN = '1';

function createMockGbpDeps(opts?: {
  clientId?: string;
  clientSecret?: string;
  fetchImpl?: typeof fetch;
}): GbpServiceDeps {
  return {
    auth: {
      async verifyIdToken(token: string) {
        if (token === 'owner-token') {
          return {
            uid: 'owner_uid_1',
            email: PRIMARY_OWNER_EMAIL,
            email_verified: true,
          } as unknown as DecodedIdToken;
        }
        if (token === 'web-admin-token') {
          return {
            uid: 'web_admin_uid_1',
            email: 'admin@manjarowildlife.com',
            email_verified: true,
          } as unknown as DecodedIdToken;
        }
        if (token === 'booking-mgr-token') {
          return {
            uid: 'booking_mgr_uid_1',
            email: 'bookings@manjarowildlife.com',
            email_verified: true,
          } as unknown as DecodedIdToken;
        }
        if (token === 'gallery-mgr-token') {
          return {
            uid: 'gallery_mgr_uid_1',
            email: 'gallery@manjarowildlife.com',
            email_verified: true,
          } as unknown as DecodedIdToken;
        }
        if (token === 'stranger-token') {
          return {
            uid: 'stranger_uid_1',
            email: 'stranger@guest.test',
            email_verified: true,
          } as unknown as DecodedIdToken;
        }
        throw new Error('Invalid token');
      },
    },
    db: {
      collection(name: string) {
        return {
          doc(docId: string) {
            return {
              async get() {
                if (name === 'staff') {
                  if (docId === 'web_admin_uid_1') {
                    return {
                      exists: true,
                      data: () => ({
                        uid: 'web_admin_uid_1',
                        email: 'admin@manjarowildlife.com',
                        role: 'WEBSITE_ADMIN',
                        status: 'active',
                        permissions: {
                          canEditContent: true,
                          canManageMedia: true,
                          canManageBookings: false,
                          canManageSeo: true,
                          canManageStaff: false,
                        },
                      }),
                    };
                  }
                  if (docId === 'booking_mgr_uid_1') {
                    return {
                      exists: true,
                      data: () => ({
                        uid: 'booking_mgr_uid_1',
                        email: 'bookings@manjarowildlife.com',
                        role: 'BOOKING_MANAGER',
                        status: 'active',
                        permissions: {
                          canEditContent: false,
                          canManageMedia: false,
                          canManageBookings: true,
                          canManageSeo: false,
                          canManageStaff: false,
                        },
                      }),
                    };
                  }
                  if (docId === 'gallery_mgr_uid_1') {
                    return {
                      exists: true,
                      data: () => ({
                        uid: 'gallery_mgr_uid_1',
                        email: 'gallery@manjarowildlife.com',
                        role: 'GALLERY_MANAGER',
                        status: 'active',
                        permissions: {
                          canEditContent: true,
                          canManageMedia: true,
                          canManageBookings: false,
                          canManageSeo: false,
                          canManageStaff: false,
                        },
                      }),
                    };
                  }
                }
                return { exists: false, data: () => undefined };
              },
            };
          },
        };
      },
    } as unknown as GbpServiceDeps['db'],
    clientId: opts?.clientId ?? 'test-gbp-client-id',
    clientSecret: opts?.clientSecret ?? 'test-gbp-client-secret',
    fetchImpl: opts?.fetchImpl,
  };
}

async function runTests() {
  // ---------------------------------------------------------------------------
  // 1. CSV & JSON Previous Website Review Migration + Duplicate Key Stability
  // ---------------------------------------------------------------------------
  const csvSample = [
    'reviewerName,rating,reviewText,originalDate,originalUrl,externalReviewId',
    '"Elena K.",5,"Waking up to Mount Kilimanjaro from the viewing deck was unforgettable.",2024-08-14,https://manjaro.example/reviews/1,legacy-1',
    '"David M.",4,"Warm hospitality, very quiet inside the park, spotted a genet near dinner.",15/09/2024,https://manjaro.example/reviews/2,legacy-2',
    '"Bad",5,"Too short",2024-10-01,,',
    '"Http Bad",5,"This review has an insecure http link that must be flagged.",2024-10-01,http://insecure.example/1,',
  ].join('\n');

  const csvResult = parseCsvReviews(csvSample, 'PREVIOUS_WEBSITE');
  assert.equal(csvResult.candidates.length, 2);
  assert.equal(csvResult.errors.length, 2);
  assert.equal(csvResult.candidates[0].originalDate, '2024-08-14');
  assert.equal(csvResult.candidates[1].originalDate, '2024-09-15');
  assert.equal(
    csvResult.candidates[0].dedupeKey,
    computeReviewDedupeKey({
      sourcePlatform: 'PREVIOUS_WEBSITE',
      externalReviewId: 'legacy-1',
      reviewerName: 'Elena K.',
      originalDate: '2024-08-14',
      originalReviewText: 'Waking up to Mount Kilimanjaro from the viewing deck was unforgettable.',
    })
  );

  const jsonResult = parseJsonReviews(
    JSON.stringify({
      reviews: [
        {
          author: 'Amina Hassan',
          stars: 5,
          comment: 'Clean tents, friendly staff, and clear morning Kilimanjaro view.',
          date: '2025-02-01',
        },
      ],
    }),
    'PREVIOUS_WEBSITE'
  );
  assert.equal(jsonResult.candidates.length, 1);
  assert.equal(jsonResult.errors.length, 0);
  assert.equal(jsonResult.candidates[0].sourcePlatform, 'PREVIOUS_WEBSITE');
  console.log('✓ 1. Previous Website CSV/JSON import parsing & deduplication keys verified');

  // ---------------------------------------------------------------------------
  // 2. Separate Source Rating Calculation (Never Blended Across Platforms)
  // ---------------------------------------------------------------------------
  const sampleReviews: GuestReview[] = [
    {
      id: 'r1',
      sourcePlatform: 'MANJARO_WEBSITE',
      sourcePlatformLabel: 'Manjaro Website',
      externalReviewId: '',
      dedupeKey: 'k1',
      reviewerName: 'Guest 1',
      rating: 5,
      originalReviewText: 'Wonderful camp stay inside Amboseli.',
      reviewText: 'Wonderful camp stay inside Amboseli.',
      visitDate: '2026-01-10',
      originalDate: '2026-01-10',
      originalUrl: '',
      replyText: '',
      replyDate: '',
      status: 'published',
      moderationNote: '',
    },
    {
      id: 'r2',
      sourcePlatform: 'MANJARO_WEBSITE',
      sourcePlatformLabel: 'Manjaro Website',
      externalReviewId: '',
      dedupeKey: 'k2',
      reviewerName: 'Guest 2',
      rating: 1,
      originalReviewText: 'Unpublished pending submission must not skew published average.',
      reviewText: 'Unpublished pending submission must not skew published average.',
      visitDate: '2026-01-11',
      originalDate: '2026-01-11',
      originalUrl: '',
      replyText: '',
      replyDate: '',
      status: 'pending',
      moderationNote: '',
    },
    {
      id: 'r3',
      sourcePlatform: 'GOOGLE_BUSINESS_PROFILE',
      sourcePlatformLabel: 'Google Reviews',
      externalReviewId: 'g-1',
      dedupeKey: 'k3',
      reviewerName: 'Google Guest',
      rating: 4,
      originalReviewText: 'Great views of Mount Kilimanjaro at sunrise.',
      reviewText: 'Great views of Mount Kilimanjaro at sunrise.',
      visitDate: '2026-02-05',
      originalDate: '2026-02-05',
      originalUrl: 'https://maps.google.com/?cid=123',
      replyText: '',
      replyDate: '',
      status: 'published',
      moderationNote: '',
    },
  ];
  const ratings = computeSeparateSourceRatings(sampleReviews);
  assert.equal(ratings.MANJARO_WEBSITE.averagePublishedRating, 5.0);
  assert.equal(ratings.MANJARO_WEBSITE.publishedCount, 1);
  assert.equal(ratings.GOOGLE_BUSINESS_PROFILE.averagePublishedRating, 4.0);
  assert.equal(ratings.FACEBOOK.averagePublishedRating, null);
  console.log('✓ 2. Source-separated rating summaries keep Website vs Google vs Social separate');

  // ---------------------------------------------------------------------------
  // 3. Resume HTTPS Validation & Vacancy Closed / Deadline Enforcement
  // ---------------------------------------------------------------------------
  assert.equal(
    validateResumeHttpsUrl('https://drive.google.com/file/d/cv123/view').valid,
    true
  );
  assert.equal(validateResumeHttpsUrl('http://drive.google.com/cv.pdf').valid, false);
  assert.equal(validateResumeHttpsUrl('javascript:alert(1)').valid, false);
  assert.equal(validateResumeHttpsUrl('https://example.com/../secret').valid, false);

  const baseVacancy: JobVacancy = {
    id: 'v1',
    title: 'Safari Guide',
    department: 'Guiding',
    location: 'Amboseli',
    employmentType: 'Full-time',
    shortIntro: 'Lead drives.',
    description: 'Certified Amboseli safari guide.',
    responsibilities: [],
    requirements: [],
    applicationDeadline: '2026-12-31',
    status: 'open',
    published: true,
    sortOrder: 1,
  };
  assert.equal(isVacancyAcceptingApplications(baseVacancy, '2026-11-30'), true);
  assert.equal(
    isVacancyAcceptingApplications({ ...baseVacancy, status: 'closed' }, '2026-11-30'),
    false
  );
  assert.equal(
    isVacancyAcceptingApplications({ ...baseVacancy, published: false }, '2026-11-30'),
    false
  );
  assert.equal(
    isVacancyAcceptingApplications(
      { ...baseVacancy, applicationDeadline: '2026-10-01' },
      '2026-11-30'
    ),
    false
  );
  console.log('✓ 3. Career HTTPS CV validation & vacancy open/closed/deadline checks verified');

  // ---------------------------------------------------------------------------
  // 4. Google Business Profile Helper Normalization & Express OAuth/Sync Routes
  // ---------------------------------------------------------------------------
  assert.equal(mapGoogleStarRating('FIVE'), 5);
  assert.equal(mapGoogleStarRating('THREE'), 3);
  assert.equal(normalizeGoogleDateString('2025-11-04T09:15:22.000Z'), '2025-11-04');

  clearGbpTestStores();
  const mockFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url === 'https://oauth2.googleapis.com/token') {
      return new Response(
        JSON.stringify({
          access_token: 'mock_gbp_access_token_xyz',
          refresh_token: 'mock_gbp_refresh_token_abc',
          expires_in: 3600,
          scope: 'https://www.googleapis.com/auth/business.manage',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.startsWith('https://mybusinessaccountmanagement.googleapis.com/v1/accounts')) {
      return new Response(
        JSON.stringify({
          accounts: [{ name: 'accounts/101', accountName: 'Manjaro Wildlife Eco Camp' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.startsWith('https://mybusinessbusinessinformation.googleapis.com/v1/accounts/101/locations')) {
      return new Response(
        JSON.stringify({
          locations: [
            {
              name: 'locations/202',
              title: 'Amboseli Manjaro Game Lodge & Camping Site',
              metadata: { mapsUri: 'https://maps.google.com/?cid=999888' },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.startsWith('https://mybusiness.googleapis.com/v4/accounts/101/locations/202/reviews')) {
      const parsed = new URL(url);
      if (!parsed.searchParams.get('pageToken')) {
        return new Response(
          JSON.stringify({
            averageRating: 4.8,
            totalReviewCount: 2,
            nextPageToken: 'page-2',
            reviews: [
              {
                reviewId: 'gbp_rev_1',
                reviewer: { displayName: 'Samuel N.' },
                starRating: 'FIVE',
                comment: 'Direct Kilimanjaro views from camp and attentive hosts.',
                createTime: '2025-07-02T10:00:00Z',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          averageRating: 4.8,
          totalReviewCount: 2,
          reviews: [
            {
              reviewId: 'gbp_rev_2',
              reviewer: { displayName: 'Claire D.' },
              starRating: 'FOUR',
              comment: 'Quiet campsite inside Amboseli, great evening viewing deck.',
              createTime: '2025-08-19T16:30:00Z',
              reviewReply: {
                comment: 'Thank you for visiting Amboseli Manjaro!',
                updateTime: '2025-08-20T08:00:00Z',
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ error: { message: 'Unexpected URL' } }), { status: 404 });
  };

  const gbpDeps = createMockGbpDeps({ fetchImpl: mockFetch });
  const app = createApp(
    {
      auth: gbpDeps.auth as StaffAuthDeps['auth'],
      db: gbpDeps.db as StaffAuthDeps['db'],
    },
    gbpDeps
  );
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));

  try {
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    // Unauthorized caller rejected
    const unauthStatus = await fetch(`${baseUrl}/api/gbp/status`);
    assert.equal(unauthStatus.status, 401);

    const strangerStatus = await fetch(`${baseUrl}/api/gbp/status`, {
      headers: { Authorization: 'Bearer stranger-token' },
    });
    assert.equal(strangerStatus.status, 403);

    // Owner checks initial status (configured=true, connected=false)
    const statusRes = await fetch(`${baseUrl}/api/gbp/status`, {
      headers: { Authorization: 'Bearer owner-token' },
    });
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as Record<string, unknown>;
    assert.equal(statusJson.configured, true);
    assert.equal(statusJson.connected, false);
    assert.equal('accessToken' in statusJson, false);

    // Generate OAuth URL and verify CSRF state
    const authUrlRes = await fetch(`${baseUrl}/api/gbp/auth-url`, {
      headers: { Authorization: 'Bearer owner-token' },
    });
    assert.equal(authUrlRes.status, 200);
    const authUrlJson = (await authUrlRes.json()) as { authUrl: string; callbackUrl: string };
    const parsedGoogleUrl = new URL(authUrlJson.authUrl);
    const state = parsedGoogleUrl.searchParams.get('state') || '';
    assert.ok(state.length >= 20);
    assert.equal(
      parsedGoogleUrl.searchParams.get('scope'),
      'https://www.googleapis.com/auth/business.manage'
    );

    // Tampered state rejected
    const badCbRes = await fetch(`${baseUrl}/auth/google-gbp/callback?code=abc&state=tampered`);
    assert.equal(badCbRes.status, 400);

    // Valid callback exchanges code server-side & stores token strictly on server
    const goodCbRes = await fetch(
      `${baseUrl}/auth/google-gbp/callback?code=auth_code_123&state=${encodeURIComponent(state)}`
    );
    assert.equal(goodCbRes.status, 200);
    const cbHtml = await goodCbRes.text();
    assert.equal(cbHtml.includes('GBP_OAUTH_SUCCESS'), true);
    assert.equal(cbHtml.includes('mock_gbp_access_token_xyz'), false);

    // Connected status still never leaks tokens
    const statusAfter = await fetch(`${baseUrl}/api/gbp/status`, {
      headers: { Authorization: 'Bearer owner-token' },
    });
    const statusAfterJson = (await statusAfter.json()) as Record<string, unknown>;
    assert.equal(statusAfterJson.connected, true);
    assert.equal(statusAfterJson.connectedEmail, PRIMARY_OWNER_EMAIL);
    assert.equal(JSON.stringify(statusAfterJson).includes('mock_gbp_access_token_xyz'), false);

    // Load locations
    const locRes = await fetch(`${baseUrl}/api/gbp/locations`, {
      headers: { Authorization: 'Bearer owner-token' },
    });
    assert.equal(locRes.status, 200);
    const locJson = (await locRes.json()) as {
      locations: Array<{ name: string; title: string; mapsUri?: string }>;
    };
    assert.equal(locJson.locations.length, 1);
    assert.equal(locJson.locations[0].name, 'accounts/101/locations/202');

    // Sync paginated reviews
    const syncRes = await fetch(`${baseUrl}/api/gbp/sync-reviews`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer owner-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        locationName: locJson.locations[0].name,
        locationTitle: locJson.locations[0].title,
        locationMapsUri: locJson.locations[0].mapsUri,
      }),
    });
    assert.equal(syncRes.status, 200);
    const syncJson = (await syncRes.json()) as {
      googleAverageRating: number;
      googleTotalReviewCount: number;
      reviews: Array<{ externalReviewId: string; rating: number; replyText: string }>;
    };
    assert.equal(syncJson.googleAverageRating, 4.8);
    assert.equal(syncJson.googleTotalReviewCount, 2);
    assert.equal(syncJson.reviews.length, 2);
    assert.equal(syncJson.reviews[0].rating, 5);
    assert.equal(syncJson.reviews[1].rating, 4);
    assert.equal(syncJson.reviews[1].replyText, 'Thank you for visiting Amboseli Manjaro!');

    // SEO & Google Search Console: dynamic + static sitemap.xml & robots.txt
    const expectedCanonicalRoutes = [
      '/',
      '/about',
      '/accommodation',
      '/camping',
      '/our-camp',
      '/experiences',
      '/dining',
      '/gallery',
      '/rates',
      '/partners',
      '/location',
      '/contact',
      '/reviews',
      '/community',
      '/careers',
      '/reserve',
    ];
    const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
    assert.equal(sitemapRes.status, 200);
    assert.equal(
      (sitemapRes.headers.get('content-type') || '').includes('application/xml'),
      true
    );
    const sitemapXml = await sitemapRes.text();
    for (const routePath of expectedCanonicalRoutes) {
      const expectedLoc =
        routePath === '/'
          ? '<loc>https://manjarowildlife.com/</loc>'
          : `<loc>https://manjarowildlife.com${routePath}</loc>`;
      assert.equal(
        sitemapXml.includes(expectedLoc),
        true,
        `Dynamic /sitemap.xml missing ${expectedLoc}`
      );
    }
    // Zero relative <loc>/...</loc> and no www or private routes in sitemap
    assert.equal(/<loc>\s*\/[^<]*<\/loc>/i.test(sitemapXml), false);
    assert.equal(sitemapXml.includes('www.manjarowildlife.com'), false);
    assert.equal(sitemapXml.includes('/admin'), false);
    assert.equal(sitemapXml.includes('/booking/track'), false);
    assert.equal(sitemapXml.includes('/api/'), false);
    assert.equal(sitemapXml.includes('/auth/'), false);

    const robotsRes = await fetch(`${baseUrl}/robots.txt`);
    assert.equal(robotsRes.status, 200);
    assert.equal((robotsRes.headers.get('content-type') || '').includes('text/plain'), true);
    const robotsTxt = await robotsRes.text();
    assert.equal(robotsTxt.includes('User-agent: *'), true);
    assert.equal(robotsTxt.includes('Allow: /'), true);
    assert.equal(robotsTxt.includes('Disallow: /admin'), true);
    assert.equal(robotsTxt.includes('Disallow: /api/'), true);
    assert.equal(robotsTxt.includes('Disallow: /auth/'), true);
    assert.equal(robotsTxt.includes('Sitemap: https://manjarowildlife.com/sitemap.xml'), true);

    const robotsHead = await fetch(`${baseUrl}/robots.txt`, { method: 'HEAD' });
    assert.equal(robotsHead.status, 200);
    assert.equal((robotsHead.headers.get('content-type') || '').includes('text/plain'), true);

    const sitemapHead = await fetch(`${baseUrl}/sitemap.xml`, { method: 'HEAD' });
    assert.equal(sitemapHead.status, 200);
    assert.equal((sitemapHead.headers.get('content-type') || '').includes('application/xml'), true);

    const trackHeaderProbe = await fetch(`${baseUrl}/booking/track`);
    assert.equal(trackHeaderProbe.headers.get('x-robots-tag'), 'noindex, nofollow');

    const staticSitemapXml = fs.readFileSync(
      path.resolve(process.cwd(), 'public/sitemap.xml'),
      'utf8'
    );
    const staticRobotsTxt = fs.readFileSync(
      path.resolve(process.cwd(), 'public/robots.txt'),
      'utf8'
    );
    const staticHeaders = fs.readFileSync(
      path.resolve(process.cwd(), 'public/_headers'),
      'utf8'
    );
    const staticRedirects = fs.readFileSync(
      path.resolve(process.cwd(), 'public/_redirects'),
      'utf8'
    );
    for (const routePath of expectedCanonicalRoutes) {
      const expectedLoc =
        routePath === '/'
          ? '<loc>https://manjarowildlife.com/</loc>'
          : `<loc>https://manjarowildlife.com${routePath}</loc>`;
      assert.equal(
        staticSitemapXml.includes(expectedLoc),
        true,
        `public/sitemap.xml missing ${expectedLoc}`
      );
    }
    assert.equal(/<loc>\s*\/[^<]*<\/loc>/i.test(staticSitemapXml), false);
    assert.equal(staticSitemapXml.includes('/booking/track'), false);
    assert.equal(staticSitemapXml.includes('/admin'), false);
    assert.equal(staticRobotsTxt.includes('Sitemap: https://manjarowildlife.com/sitemap.xml'), true);
    assert.equal(staticRobotsTxt.includes('Disallow: /admin'), true);
    assert.equal(staticRobotsTxt.includes('Disallow: /api/'), true);
    assert.equal(staticRobotsTxt.includes('Disallow: /auth/'), true);
    assert.equal(staticHeaders.includes('X-Robots-Tag: noindex, nofollow'), true);
    assert.equal(staticRedirects.includes('/robots.txt/   /robots.txt   301'), true);

    console.log(
      '✓ 4. Google Business Profile OAuth CSRF, location listing, paginated sync, sitemap.xml & robots.txt verified'
    );

    // ---------------------------------------------------------------------------
    // 5. Travel Partner Metadata Fetch Endpoint & SSRF Defense
    // ---------------------------------------------------------------------------
    const unauthPartnerRes = await fetch(`${baseUrl}/api/admin/partners/fetch-metadata`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ websiteUrl: 'https://safari-partner.example' }),
    });
    assert.equal(unauthPartnerRes.status, 401);

    const strangerPartnerRes = await fetch(`${baseUrl}/api/admin/partners/fetch-metadata`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer stranger-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ websiteUrl: 'https://safari-partner.example' }),
    });
    assert.equal(strangerPartnerRes.status, 403);

    for (const unsafeUrl of [
      'http://127.0.0.1/admin',
      'http://localhost:3000',
      'http://169.254.169.254/latest/meta-data',
      'https://10.0.0.1',
      'javascript:alert(1)',
      'https://example.com:8443',
    ]) {
      const ssrfRes = await fetch(`${baseUrl}/api/admin/partners/fetch-metadata`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer owner-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ websiteUrl: unsafeUrl }),
      });
      assert.equal(ssrfRes.status, 400, `Expected 400 SSRF block for ${unsafeUrl}`);
    }

    await assert.rejects(
      () =>
        fetchPartnerWebsiteMetadata('https://private-dns.example', {
          dnsLookup: async () => [{ address: '192.168.1.10', family: 4 }],
          fetchImpl: async () => new Response('<html></html>', { status: 200 }),
        }),
      (err: unknown) => err instanceof AuthorizationError && err.statusCode === 400
    );

    const extracted = extractPartnerMetadataFromHtml(
      `<!doctype html><html><head>
        <title>Savannah &amp; Co Safaris | Home</title>
        <meta property="og:site_name" content="Savannah &amp; Co Safaris" />
        <meta property="og:image:secure_url" content="/assets/hero-card.jpg" />
        <link rel="icon" href="/favicon.ico" />
        <link rel="apple-touch-icon" href="http://cdn.savannah.example/apple-icon.png" />
      </head></html>`,
      'https://savannah.example/en'
    );
    assert.equal(extracted.companyName, 'Savannah & Co Safaris');
    assert.equal(extracted.previewImageUrl, 'https://savannah.example/assets/hero-card.jpg');
    assert.equal(extracted.logoUrl, 'https://cdn.savannah.example/apple-icon.png');

    await assert.rejects(
      () =>
        fetchPartnerWebsiteMetadata('https://public-redirect.example', {
          dnsLookup: async (host) =>
            host === '127.0.0.1'
              ? [{ address: '127.0.0.1', family: 4 }]
              : [{ address: '93.184.216.34', family: 4 }],
          fetchImpl: async () =>
            new Response('', {
              status: 302,
              headers: { Location: 'http://127.0.0.1/secret' },
            }),
        }),
      (err: unknown) => err instanceof AuthorizationError && err.statusCode === 400
    );

    const fallbackMeta = await fetchPartnerWebsiteMetadata('https://www.kibo-expeditions.com', {
      dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
      fetchImpl: async () => new Response('Forbidden', { status: 403 }),
    });
    assert.equal(fallbackMeta.fetchStatus, 'fallback');
    assert.equal(fallbackMeta.companyName, 'Kibo Expeditions');
    assert.equal(fallbackMeta.websiteUrl, 'https://www.kibo-expeditions.com/');
    assert.equal(fallbackMeta.logoUrl, '');
    assert.equal(fallbackMeta.previewImageUrl, '');

    // Role RBAC + alias + 405 Method Not Allowed checks on Express backend
    for (const metaPath of ['/api/staff/fetch-metadata', '/api/admin/partners/fetch-metadata']) {
      const bookingMgrMetaRes = await fetch(`${baseUrl}${metaPath}`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer booking-mgr-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ websiteUrl: 'https://safari-partner.example' }),
      });
      assert.equal(bookingMgrMetaRes.status, 403, `Expected 403 for BOOKING_MANAGER on ${metaPath}`);

      const galleryMgrMetaRes = await fetch(`${baseUrl}${metaPath}`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer gallery-mgr-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ websiteUrl: 'https://safari-partner.example' }),
      });
      assert.equal(galleryMgrMetaRes.status, 403, `Expected 403 for GALLERY_MANAGER on ${metaPath}`);

      const webAdminSsrfRes = await fetch(`${baseUrl}${metaPath}`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer web-admin-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ websiteUrl: 'http://127.0.0.1/admin' }),
      });
      assert.equal(webAdminSsrfRes.status, 400, `Expected 400 SSRF block for WEBSITE_ADMIN on ${metaPath}`);

      const getMetaRes = await fetch(`${baseUrl}${metaPath}`, { method: 'GET' });
      assert.equal(getMetaRes.status, 405);
      assert.equal(getMetaRes.headers.get('allow'), 'POST');
    }

    for (const syncPath of ['/api/staff/sync', '/api/staff/sync-claims']) {
      const unauthSync = await fetch(`${baseUrl}${syncPath}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid: 'web_admin_uid_1' }),
      });
      assert.equal(unauthSync.status, 401);

      const nonOwnerSync = await fetch(`${baseUrl}${syncPath}`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer web-admin-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ uid: 'web_admin_uid_1' }),
      });
      assert.equal(nonOwnerSync.status, 403);

      const getSync = await fetch(`${baseUrl}${syncPath}`, { method: 'GET' });
      assert.equal(getSync.status, 405);
      assert.equal(getSync.headers.get('allow'), 'POST');
    }

    const getVerifyRes = await fetch(`${baseUrl}/api/staff/verify-session`, { method: 'GET' });
    assert.equal(getVerifyRes.status, 405);
    assert.equal(getVerifyRes.headers.get('allow'), 'POST');

    console.log(
      '✓ 5. Travel partner metadata extraction, SSRF protections & fallback behavior verified'
    );

    // ---------------------------------------------------------------------------
    // 6. Cloudflare Pages Functions (/functions/api/[[path]].ts) RS256 JWT + RBAC + SSRF
    // ---------------------------------------------------------------------------
    clearEdgeJwksCache();
    const { privateKey, publicKey } = await crypto.subtle.generateKey(
      {
        name: 'RSASSA-PKCS1-v1_5',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256',
      },
      true,
      ['sign', 'verify']
    );
    const exportedPublicJwk = (await crypto.subtle.exportKey('jwk', publicKey)) as JsonWebKey & {
      kid?: string;
      alg?: string;
      use?: string;
    };
    exportedPublicJwk.kid = 'test-kid-1';
    exportedPublicJwk.alg = 'RS256';
    exportedPublicJwk.use = 'sig';

    const toBase64Url = (input: string | Uint8Array): string => {
      const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    };

    const signTestJwt = async (overrides: Record<string, unknown>): Promise<string> => {
      const nowSec = Math.floor(Date.now() / 1000);
      const headerPart = toBase64Url(
        JSON.stringify({ alg: 'RS256', kid: 'test-kid-1', typ: 'JWT' })
      );
      const payloadPart = toBase64Url(
        JSON.stringify({
          aud: FIREBASE_PROJECT_ID,
          iss: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
          sub: 'default_uid',
          email: 'default@example.com',
          email_verified: true,
          iat: nowSec - 60,
          auth_time: nowSec - 60,
          exp: nowSec + 3600,
          ...overrides,
        })
      );
      const signingInput = `${headerPart}.${payloadPart}`;
      const sigBuffer = await crypto.subtle.sign(
        'RSASSA-PKCS1-v1_5',
        privateKey,
        new TextEncoder().encode(signingInput)
      );
      return `${signingInput}.${toBase64Url(new Uint8Array(sigBuffer))}`;
    };

    const edgeStaffDocs: Record<string, Record<string, unknown>> = {
      web_admin_uid_1: {
        uid: { stringValue: 'web_admin_uid_1' },
        email: { stringValue: 'admin@manjarowildlife.com' },
        displayName: { stringValue: 'Content Admin' },
        role: { stringValue: 'WEBSITE_ADMIN' },
        status: { stringValue: 'active' },
        authVersion: { integerValue: '2' },
        permissions: {
          mapValue: {
            fields: {
              canEditContent: { booleanValue: true },
              canManageMedia: { booleanValue: true },
              canManageBookings: { booleanValue: false },
              canManageSeo: { booleanValue: true },
              canManageStaff: { booleanValue: false },
            },
          },
        },
      },
      booking_mgr_uid_1: {
        uid: { stringValue: 'booking_mgr_uid_1' },
        email: { stringValue: 'bookings@manjarowildlife.com' },
        role: { stringValue: 'BOOKING_MANAGER' },
        status: { stringValue: 'active' },
        permissions: {
          mapValue: {
            fields: {
              canEditContent: { booleanValue: false },
              canManageMedia: { booleanValue: false },
              canManageBookings: { booleanValue: true },
              canManageSeo: { booleanValue: false },
              canManageStaff: { booleanValue: false },
            },
          },
        },
      },
      gallery_mgr_uid_1: {
        uid: { stringValue: 'gallery_mgr_uid_1' },
        email: { stringValue: 'gallery@manjarowildlife.com' },
        role: { stringValue: 'GALLERY_MANAGER' },
        status: { stringValue: 'active' },
        permissions: {
          mapValue: {
            fields: {
              canEditContent: { booleanValue: true },
              canManageMedia: { booleanValue: true },
              canManageBookings: { booleanValue: false },
              canManageSeo: { booleanValue: false },
              canManageStaff: { booleanValue: false },
            },
          },
        },
      },
      suspended_uid_1: {
        uid: { stringValue: 'suspended_uid_1' },
        email: { stringValue: 'suspended@manjarowildlife.com' },
        role: { stringValue: 'WEBSITE_ADMIN' },
        status: { stringValue: 'suspended' },
        permissions: {
          mapValue: {
            fields: {
              canEditContent: { booleanValue: true },
              canManageMedia: { booleanValue: false },
              canManageBookings: { booleanValue: false },
              canManageSeo: { booleanValue: false },
              canManageStaff: { booleanValue: false },
            },
          },
        },
      },
    };

    const edgeFetchMock: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url === GOOGLE_SECURETOKEN_JWKS_URL) {
        return new Response(JSON.stringify({ keys: [exportedPublicJwk] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' },
        });
      }

      const firestoreDocPrefix = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIRESTORE_DATABASE_ID}/documents/staff/`;
      if (url.startsWith(firestoreDocPrefix)) {
        const uid = decodeURIComponent(url.slice(firestoreDocPrefix.length));
        const fields = edgeStaffDocs[uid];
        if (!fields) {
          return new Response(JSON.stringify({ error: { code: 404, message: 'Not found' } }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ name: `staff/${uid}`, fields }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (
        url ===
        `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIRESTORE_DATABASE_ID}/documents:runQuery`
      ) {
        const bodyText = typeof init?.body === 'string' ? init.body : '';
        if (bodyText.includes('invited@manjarowildlife.com')) {
          return new Response(
            JSON.stringify([
              {
                document: {
                  fields: {
                    email: { stringValue: 'invited@manjarowildlife.com' },
                    status: { stringValue: 'active' },
                    expiresAt: {
                      timestampValue: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
                    },
                  },
                },
              },
            ]),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.startsWith('https://cloudflare-dns.com/dns-query')) {
        const parsedDns = new URL(url);
        const qName = parsedDns.searchParams.get('name');
        const qType = parsedDns.searchParams.get('type');
        if (qName === 'private-dns.example' && qType === 'A') {
          return new Response(JSON.stringify({ Answer: [{ type: 1, data: '192.168.1.10' }] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (qType === 'A') {
          return new Response(JSON.stringify({ Answer: [{ type: 1, data: '93.184.216.34' }] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ Answer: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url === 'https://public-redirect.example/') {
        return new Response('', {
          status: 302,
          headers: { Location: 'http://127.0.0.1/secret' },
        });
      }

      if (url === 'https://savannah.example/') {
        return new Response(
          `<!doctype html><html><head>
            <title>Savannah &amp; Co Safaris | Home</title>
            <meta property="og:site_name" content="Savannah &amp; Co Safaris" />
            <meta property="og:image:secure_url" content="/assets/hero-card.jpg" />
            <link rel="apple-touch-icon" href="http://cdn.savannah.example/apple-icon.png" />
          </head></html>`,
          { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        );
      }

      return new Response('Not Found', { status: 404 });
    };

    const ownerJwt = await signTestJwt({
      sub: 'owner_uid_1',
      email: PRIMARY_OWNER_EMAIL,
      name: 'Manjaro Owner',
    });
    const webAdminJwt = await signTestJwt({
      sub: 'web_admin_uid_1',
      email: 'admin@manjarowildlife.com',
    });
    const bookingMgrJwt = await signTestJwt({
      sub: 'booking_mgr_uid_1',
      email: 'bookings@manjarowildlife.com',
    });
    const galleryMgrJwt = await signTestJwt({
      sub: 'gallery_mgr_uid_1',
      email: 'gallery@manjarowildlife.com',
    });
    const suspendedJwt = await signTestJwt({
      sub: 'suspended_uid_1',
      email: 'suspended@manjarowildlife.com',
    });
    const invitedJwt = await signTestJwt({
      sub: 'invited_uid_1',
      email: 'invited@manjarowildlife.com',
    });
    const strangerJwt = await signTestJwt({
      sub: 'stranger_uid_1',
      email: 'stranger@guest.test',
    });
    const unverifiedJwt = await signTestJwt({
      sub: 'unverified_uid_1',
      email: PRIMARY_OWNER_EMAIL,
      email_verified: false,
    });
    const expiredJwt = await signTestJwt({
      sub: 'owner_uid_1',
      email: PRIMARY_OWNER_EMAIL,
      exp: Math.floor(Date.now() / 1000) - 30,
    });
    const wrongAudJwt = await signTestJwt({
      sub: 'owner_uid_1',
      email: PRIMARY_OWNER_EMAIL,
      aud: 'other-firebase-project',
    });

    const invokeEdge = (
      method: string,
      pathname: string,
      opts?: { token?: string; body?: Record<string, unknown> }
    ) => {
      const headers: Record<string, string> = {};
      if (opts?.token) headers.Authorization = `Bearer ${opts.token}`;
      if (opts?.body) headers['Content-Type'] = 'application/json';
      return handleCloudflareApiRequest(
        {
          request: new Request(`https://manjarowildlife.com${pathname}`, {
            method,
            headers,
            body: opts?.body ? JSON.stringify(opts.body) : undefined,
          }),
          env: {},
        },
        {
          authDeps: { fetchImpl: edgeFetchMock },
          metadataDeps: { fetchImpl: edgeFetchMock },
        }
      );
    };

    // verify-session checks
    assert.equal((await invokeEdge('POST', '/api/staff/verify-session')).status, 401);
    const expResp = await invokeEdge('POST', '/api/staff/verify-session', { token: expiredJwt });
    assert.equal(expResp.status, 401);
    assert.equal(((await expResp.json()) as { code: string }).code, 'TOKEN_EXPIRED');
    assert.equal(
      (await invokeEdge('POST', '/api/staff/verify-session', { token: wrongAudJwt })).status,
      401
    );
    assert.equal(
      (await invokeEdge('POST', '/api/staff/verify-session', { token: unverifiedJwt })).status,
      403
    );
    assert.equal(
      (await invokeEdge('POST', '/api/staff/verify-session', { token: strangerJwt })).status,
      403
    );
    const suspResp = await invokeEdge('POST', '/api/staff/verify-session', { token: suspendedJwt });
    assert.equal(suspResp.status, 403);
    assert.equal(((await suspResp.json()) as { code: string }).code, 'STAFF_SUSPENDED');

    const ownerVerify = await invokeEdge('POST', '/api/staff/verify-session', { token: ownerJwt });
    assert.equal(ownerVerify.status, 200);
    const ownerVerifyJson = (await ownerVerify.json()) as {
      authorized: boolean;
      claims: { campRole: string };
    };
    assert.equal(ownerVerifyJson.authorized, true);
    assert.equal(ownerVerifyJson.claims.campRole, 'OWNER');

    const adminVerify = await invokeEdge('POST', '/api/staff/verify-session', { token: webAdminJwt });
    assert.equal(adminVerify.status, 200);
    assert.equal(
      ((await adminVerify.json()) as { staff: { role: string } }).staff.role,
      'WEBSITE_ADMIN'
    );

    const inviteVerify = await invokeEdge('POST', '/api/staff/verify-session', { token: invitedJwt });
    assert.equal(inviteVerify.status, 200);
    assert.equal(
      ((await inviteVerify.json()) as { invitePendingClaim: boolean }).invitePendingClaim,
      true
    );

    const verifyGet = await invokeEdge('GET', '/api/staff/verify-session');
    assert.equal(verifyGet.status, 405);
    assert.equal(verifyGet.headers.get('allow'), 'POST');

    // /api/staff/sync and /api/staff/sync-claims checks
    for (const syncPath of ['/api/staff/sync', '/api/staff/sync-claims']) {
      assert.equal((await invokeEdge('POST', syncPath, { body: { uid: 'web_admin_uid_1' } })).status, 401);
      assert.equal(
        (
          await invokeEdge('POST', syncPath, {
            token: webAdminJwt,
            body: { uid: 'web_admin_uid_1' },
          })
        ).status,
        403
      );
      const okSync = await invokeEdge('POST', syncPath, {
        token: ownerJwt,
        body: { uid: 'web_admin_uid_1' },
      });
      assert.equal(okSync.status, 200);
      const okSyncJson = (await okSync.json()) as {
        ok: boolean;
        synced: boolean;
        claims: { canEditContent: boolean };
      };
      assert.equal(okSyncJson.ok, true);
      assert.equal(okSyncJson.synced, true);
      assert.equal(okSyncJson.claims.canEditContent, true);

      const getSyncEdge = await invokeEdge('GET', syncPath);
      assert.equal(getSyncEdge.status, 405);
      assert.equal(getSyncEdge.headers.get('allow'), 'POST');
    }

    // /api/staff/sync defaults empty uid to caller.uid, while /api/staff/sync-claims requires uid
    const ownerSelfSync = await invokeEdge('POST', '/api/staff/sync', { token: ownerJwt, body: {} });
    assert.equal(ownerSelfSync.status, 200);
    assert.equal(((await ownerSelfSync.json()) as { uid: string }).uid, 'owner_uid_1');
    const missingUidSyncClaims = await invokeEdge('POST', '/api/staff/sync-claims', {
      token: ownerJwt,
      body: {},
    });
    assert.equal(missingUidSyncClaims.status, 400);

    // /api/staff/fetch-metadata and /api/admin/partners/fetch-metadata checks
    for (const metaPath of ['/api/staff/fetch-metadata', '/api/admin/partners/fetch-metadata']) {
      assert.equal(
        (
          await invokeEdge('POST', metaPath, {
            body: { websiteUrl: 'https://savannah.example' },
          })
        ).status,
        401
      );
      assert.equal(
        (
          await invokeEdge('POST', metaPath, {
            token: strangerJwt,
            body: { websiteUrl: 'https://savannah.example' },
          })
        ).status,
        403
      );
      assert.equal(
        (
          await invokeEdge('POST', metaPath, {
            token: galleryMgrJwt,
            body: { websiteUrl: 'https://savannah.example' },
          })
        ).status,
        403
      );
      assert.equal(
        (
          await invokeEdge('POST', metaPath, {
            token: bookingMgrJwt,
            body: { websiteUrl: 'https://savannah.example' },
          })
        ).status,
        403
      );

      for (const unsafeUrl of [
        'http://127.0.0.1/admin',
        'http://169.254.169.254/latest/meta-data',
        'https://10.0.0.1',
        'https://private-dns.example',
        'https://public-redirect.example',
      ]) {
        const blockedRes = await invokeEdge('POST', metaPath, {
          token: ownerJwt,
          body: { websiteUrl: unsafeUrl },
        });
        assert.equal(blockedRes.status, 400, `Edge SSRF expected 400 for ${unsafeUrl}`);
      }

      const validMetaRes = await invokeEdge('POST', metaPath, {
        token: webAdminJwt,
        body: { websiteUrl: 'https://savannah.example' },
      });
      assert.equal(validMetaRes.status, 200);
      const validMetaJson = (await validMetaRes.json()) as {
        fetchStatus: string;
        companyName: string;
        logoUrl: string;
        previewImageUrl: string;
      };
      assert.equal(validMetaJson.fetchStatus, 'fetched');
      assert.equal(validMetaJson.companyName, 'Savannah & Co Safaris');
      assert.equal(validMetaJson.logoUrl, 'https://cdn.savannah.example/apple-icon.png');
      assert.equal(validMetaJson.previewImageUrl, 'https://savannah.example/assets/hero-card.jpg');

      const getMetaEdge = await invokeEdge('GET', metaPath);
      assert.equal(getMetaEdge.status, 405);
      assert.equal(getMetaEdge.headers.get('allow'), 'POST');
    }

    const unknownEdgeApi = await invokeEdge('GET', '/api/unknown-endpoint');
    assert.equal(unknownEdgeApi.status, 404);
    assert.equal(((await unknownEdgeApi.json()) as { code: string }).code, 'NOT_FOUND');

    console.log(
      '✓ 6. Cloudflare Pages Function staff auth, RS256 verification, claims sync & partner metadata SSRF checks verified'
    );
  } finally {
    clearEdgeJwksCache();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    clearGbpTestStores();
  }
}

void runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
