import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  AuthorizationError,
  deleteStaffAccountByOwner,
  deleteStaffInviteByOwner,
  issueStaffInviteByOwner,
  syncStaffClaimsByOwner,
  updateStaffAccountByOwner,
  updateStaffInviteByOwner,
  verifyAndSyncCallerSession,
  verifyBearerToken,
  type StaffAuthDeps,
} from './server/staffAuthService.ts';
import { isAdminIamOrCredentialError } from './server/firebaseAdmin.ts';
import {
  createGbpAuthUrl,
  disconnectGbpAccount,
  fetchGbpLocationReviews,
  getGbpConnectionStatus,
  handleGbpOAuthCallback,
  listGbpLocations,
  verifyGbpAdminCaller,
  type GbpServiceDeps,
} from './server/googleBusinessService.ts';
import {
  acceptReservationByStaff,
  calculateServerReservationQuote,
  cancelReservationByStaff,
  createReservationHold,
  expireOverdueHolds,
  getPrivateEvidenceFileForStaff,
  getPublicAvailabilityOverview,
  getPublicTrackingCapabilities,
  getReservationDocumentPdf,
  getReservationForIntegration,
  getServerIntegrationStatus,
  getStoredPaymentSettings,
  getVerifiedTrackedPdf,
  getVerifiedTrackedReservation,
  hydrateFromFirestorePublicRest,
  listReservationsForStaff,
  lookupGuestReservation,
  markPaymentUnderVerificationByStaff,
  notifyCampOfBookingEnquiry,
  performCheckIn,
  performCheckOut,
  regenerateReservationDocumentsByStaff,
  rejectPaymentByStaff,
  removeSuiteTariffByStaff,
  requestTrackingOtpChallenge,
  resendConfirmationByStaff,
  submitGuestPaymentConfirmation,
  syncSuiteTariffsByStaff,
  updatePaymentSettingsByOwner,
  verifyBookingCodeForStaff,
  verifyBookingStaffCaller,
  verifyIntegrationCaller,
  verifyTrackingOtpChallenge,
  type ReservationServiceDeps,
} from './server/reservationService.ts';
import { fetchPartnerWebsiteMetadata } from './server/partnerMetadataService.ts';
import {
  getTranslationIntegrationStatus,
  handleTranslateRequest,
  type TranslationServiceDeps,
} from './server/translationService.ts';

const CANONICAL_SEO_ORIGIN = 'https://manjarowildlife.com';

const PUBLIC_SITEMAP_ROUTES = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/about', changefreq: 'monthly', priority: '0.8' },
  { path: '/accommodation', changefreq: 'weekly', priority: '0.9' },
  { path: '/camping', changefreq: 'weekly', priority: '0.9' },
  { path: '/rates', changefreq: 'weekly', priority: '0.9' },
  { path: '/our-camp', changefreq: 'weekly', priority: '0.9' },
  { path: '/experiences', changefreq: 'monthly', priority: '0.8' },
  { path: '/dining', changefreq: 'monthly', priority: '0.7' },
  { path: '/gallery', changefreq: 'weekly', priority: '0.8' },
  { path: '/partners', changefreq: 'monthly', priority: '0.7' },
  { path: '/location', changefreq: 'monthly', priority: '0.8' },
  { path: '/contact', changefreq: 'monthly', priority: '0.9' },
  { path: '/reviews', changefreq: 'weekly', priority: '0.8' },
  { path: '/community', changefreq: 'weekly', priority: '0.8' },
  { path: '/careers', changefreq: 'weekly', priority: '0.7' },
  { path: '/reserve', changefreq: 'weekly', priority: '0.9' },
] as const;

function resolveClientIp(req: express.Request): string {
  return (req.ip || req.socket?.remoteAddress || 'unknown').toString().trim();
}

function extractBearerValue(authorizationHeader: string | undefined): string {
  if (typeof authorizationHeader !== 'string') return '';
  return authorizationHeader.startsWith('Bearer ')
    ? authorizationHeader.slice('Bearer '.length).trim()
    : '';
}

function resolveSiteOrigin(req: express.Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\/[^/\s]+/i.test(configured) && !configured.includes('MY_APP_URL')) {
    return configured;
  }
  const forwardedHost = (req.get('x-forwarded-host') || req.get('host') || 'localhost:3000').split(',')[0].trim();
  const forwardedProto = (req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
  return `${forwardedProto}://${forwardedHost}`;
}

function resolveCanonicalSeoOrigin(): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https:\/\/manjarowildlife\.com$/i.test(configured.replace(/^https:\/\/www\./i, 'https://'))) {
    return CANONICAL_SEO_ORIGIN;
  }
  return CANONICAL_SEO_ORIGIN;
}

function handleRouteError(res: express.Response, err: unknown): void {
  if (err instanceof AuthorizationError) {
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
    });
    return;
  }

  if (isAdminIamOrCredentialError(err)) {
    res.status(503).json({
      error:
        'Firebase Admin SDK IAM permissions (roles/datastore.user and roles/firebaseauth.admin) or Blaze project upgrade are required in Google Cloud before custom claims can be issued from this server.',
      code: 'ADMIN_IAM_REQUIRED',
    });
    return;
  }

  console.error('Staff authorization service error:', err instanceof Error ? err.message : 'Unknown error');
  res.status(500).json({
    error: 'Internal staff authorization service error.',
    code: 'INTERNAL_ERROR',
  });
}

function sendMethodNotAllowed(
  req: express.Request,
  res: express.Response,
  allowedMethods: string[]
): void {
  const allowHeader = allowedMethods.join(', ');
  res.setHeader('Allow', allowHeader);
  res.status(405).json({
    error: `HTTP ${req.method} is not allowed on this endpoint. Use ${allowHeader}.`,
    code: 'METHOD_NOT_ALLOWED',
  });
}

export function createApp(
  deps?: StaffAuthDeps,
  gbpDeps?: GbpServiceDeps,
  reservationDeps?: ReservationServiceDeps,
  translationDeps?: TranslationServiceDeps
): express.Express {
  const effectiveGbpDeps: GbpServiceDeps = {
    auth: deps?.auth,
    db: deps?.db,
    ...gbpDeps,
  };
  const effectiveReservationDeps: ReservationServiceDeps = {
    auth: deps?.auth,
    firestoreDb: deps?.db,
    ...reservationDeps,
  };
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  const uploadJsonParser = express.json({ limit: '12mb' });
  const translateJsonParser = express.json({ limit: '128kb' });
  const defaultJsonParser = express.json({ limit: '32kb' });
  app.use((req, res, next) => {
    if (req.path.endsWith('/payment-confirmation') && req.method === 'POST') {
      uploadJsonParser(req, res, next);
      return;
    }
    if (req.path === '/api/translate' && req.method === 'POST') {
      translateJsonParser(req, res, next);
      return;
    }
    defaultJsonParser(req, res, next);
  });

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (
      req.path === '/booking/track' ||
      req.path.startsWith('/booking/track/') ||
      req.path === '/admin' ||
      req.path.startsWith('/admin/')
    ) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    next();
  });

  // Dynamic robots.txt & sitemap.xml using official canonical domain https://manjarowildlife.com
  app.get('/robots.txt', (_req, res) => {
    const origin = resolveCanonicalSeoOrigin();
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        '',
        'Disallow: /admin',
        'Disallow: /api/',
        'Disallow: /auth/',
        '',
        `Sitemap: ${origin}/sitemap.xml`,
        '',
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', (_req, res) => {
    const origin = resolveCanonicalSeoOrigin();
    const urlsXml = PUBLIC_SITEMAP_ROUTES.map(
      (entry) =>
        `  <url>\n    <loc>${origin}${entry.path === '/' ? '/' : entry.path}</loc>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`
    ).join('\n');

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
    res.send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`
    );
  });

  // Authenticated caller verifies session / claims from authoritative Firestore doc
  app.post('/api/staff/verify-session', async (req, res) => {
    try {
      const caller = await verifyBearerToken(req.headers.authorization, deps?.auth);
      const result = await verifyAndSyncCallerSession(caller, deps);
      if (!result.authorized) {
        res.status(403).json({
          error:
            result.status === 'suspended'
              ? 'Your staff account has been suspended.'
              : 'Account is not authorized for Manjaro Wildlife Eco Camp staff access.',
          code: result.status === 'suspended' ? 'STAFF_SUSPENDED' : 'STAFF_UNAUTHORIZED',
          ...result,
        });
        return;
      }
      res.json(result);
    } catch (err) {
      if (isAdminIamOrCredentialError(err)) {
        res.status(200).json({
          authorized: false,
          status: 'iam_unavailable',
          code: 'ADMIN_IAM_REQUIRED',
          error:
            'Firebase Admin SDK IAM permissions (roles/datastore.user and roles/firebaseauth.admin) or Blaze project upgrade are required in Google Cloud before custom claims can be issued from this server.',
          refreshRequired: false,
        });
        return;
      }
      handleRouteError(res, err);
    }
  });
  app.all('/api/staff/verify-session', (req, res) => sendMethodNotAllowed(req, res, ['POST']));

  // Owner-only: Issue new single-use staff invitation
  app.post('/api/staff/invite', async (req, res) => {
    try {
      const caller = await verifyBearerToken(req.headers.authorization, deps?.auth);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const created = await issueStaffInviteByOwner(
        caller,
        {
          email: body.email,
          displayName: body.displayName,
          role: body.role,
          permissions: body.permissions as Record<string, boolean> | undefined,
        },
        deps
      );
      res.status(201).json(created);
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.all('/api/staff/invite', (req, res) => sendMethodNotAllowed(req, res, ['POST']));

  // Owner-only: Update pending/suspended invitation
  app.post('/api/staff/invite/update', async (req, res) => {
    try {
      const caller = await verifyBearerToken(req.headers.authorization, deps?.auth);
      const body = (req.body ?? {}) as Record<string, unknown>;
      await updateStaffInviteByOwner(
        caller,
        String(body.inviteId || ''),
        {
          displayName: body.displayName,
          role: body.role,
          permissions: body.permissions as Record<string, boolean> | undefined,
          status: body.status,
        },
        deps
      );
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.all('/api/staff/invite/update', (req, res) => sendMethodNotAllowed(req, res, ['POST']));

  // Owner-only: Delete invitation
  app.post('/api/staff/invite/delete', async (req, res) => {
    try {
      const caller = await verifyBearerToken(req.headers.authorization, deps?.auth);
      const body = (req.body ?? {}) as Record<string, unknown>;
      await deleteStaffInviteByOwner(caller, String(body.inviteId || ''), deps);
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.all('/api/staff/invite/delete', (req, res) => sendMethodNotAllowed(req, res, ['POST']));

  // Owner-only: Update staff role/permissions/status and immediately sync/revoke custom claims
  app.post('/api/staff/update', async (req, res) => {
    try {
      const caller = await verifyBearerToken(req.headers.authorization, deps?.auth);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await updateStaffAccountByOwner(
        caller,
        String(body.uid || ''),
        {
          displayName: body.displayName,
          role: body.role,
          permissions: body.permissions as Record<string, boolean> | undefined,
          status: body.status,
        },
        deps
      );
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.all('/api/staff/update', (req, res) => sendMethodNotAllowed(req, res, ['POST']));

  // Owner-only: Delete staff account, revoke all matching invites, clear claims, revoke refresh tokens
  app.post('/api/staff/delete', async (req, res) => {
    try {
      const caller = await verifyBearerToken(req.headers.authorization, deps?.auth);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await deleteStaffAccountByOwner(caller, String(body.uid || ''), deps);
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.all('/api/staff/delete', (req, res) => sendMethodNotAllowed(req, res, ['POST']));

  // Owner-only: Force re-sync custom claims from authoritative Firestore /staff/{uid}
  app.post('/api/staff/sync', async (req, res) => {
    try {
      const caller = await verifyBearerToken(req.headers.authorization, deps?.auth);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawUid = typeof body.uid === 'string' ? body.uid.trim() : '';
      const targetUid = rawUid || caller.uid;
      const result = await syncStaffClaimsByOwner(caller, targetUid, deps);
      res.json({ ok: true, synced: true, uid: targetUid, ...result });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/staff/sync-claims', async (req, res) => {
    try {
      const caller = await verifyBearerToken(req.headers.authorization, deps?.auth);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await syncStaffClaimsByOwner(caller, String(body.uid || ''), deps);
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.all(['/api/staff/sync', '/api/staff/sync-claims'], (req, res) =>
    sendMethodNotAllowed(req, res, ['POST'])
  );

  // Google Business Profile OAuth 2.0 & Reviews Sync (Server-side token isolation)
  app.get('/api/gbp/status', async (req, res) => {
    try {
      const caller = await verifyGbpAdminCaller(req.headers.authorization, effectiveGbpDeps);
      const origin = resolveSiteOrigin(req);
      res.json(getGbpConnectionStatus(caller.uid, origin, effectiveGbpDeps));
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/gbp/auth-url', async (req, res) => {
    try {
      const caller = await verifyGbpAdminCaller(req.headers.authorization, effectiveGbpDeps);
      const origin = resolveSiteOrigin(req);
      res.json(createGbpAuthUrl(caller, origin, effectiveGbpDeps));
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  const handleGbpCallbackRoute = async (req: express.Request, res: express.Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const oauthError = typeof req.query.error === 'string' ? req.query.error : '';

    const renderCallbackHtml = (payload: Record<string, unknown>, targetOrigin: string, heading: string, detail: string) => {
      const safePayloadJson = JSON.stringify(payload).replace(/</g, '\\u003c');
      const safeOriginJson = JSON.stringify(targetOrigin || '*').replace(/</g, '\\u003c');
      const safeHeadingJson = JSON.stringify(heading).replace(/</g, '\\u003c');
      const safeDetailJson = JSON.stringify(detail).replace(/</g, '\\u003c');
      res.type('text/html; charset=utf-8').send(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Google Business Profile Authorization</title></head>
<body style="font-family:system-ui,sans-serif;background:#F6F3EC;color:#1D201D;padding:32px;text-align:center;">
  <h2 id="gbp-heading" style="color:#1B3328;"></h2>
  <p id="gbp-detail" style="font-size:14px;"></p>
  <script>
    (function () {
      document.getElementById('gbp-heading').textContent = ${safeHeadingJson};
      document.getElementById('gbp-detail').textContent = ${safeDetailJson};
      var msg = ${safePayloadJson};
      var origin = ${safeOriginJson};
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(msg, origin === '*' ? '*' : origin);
        }
      } catch (e) {}
      setTimeout(function () { window.close(); }, 600);
    })();
  </script>
</body>
</html>`);
    };

    if (oauthError) {
      renderCallbackHtml(
        { type: 'GBP_OAUTH_ERROR', error: oauthError },
        resolveSiteOrigin(req),
        'Google Business Profile Connection Cancelled',
        'You can close this window and return to the AMBOSELI MANJARO Management Portal.'
      );
      return;
    }

    if (!code || !state) {
      res.status(400);
      renderCallbackHtml(
        { type: 'GBP_OAUTH_ERROR', error: 'Missing OAuth authorization code or state.' },
        resolveSiteOrigin(req),
        'Authorization Incomplete',
        'Missing authorization code or state parameter. Please return to the Management Portal and try again.'
      );
      return;
    }

    try {
      const result = await handleGbpOAuthCallback(code, state, effectiveGbpDeps);
      renderCallbackHtml(
        { type: 'GBP_OAUTH_SUCCESS', email: result.email },
        result.origin,
        'Google Business Profile Connected',
        'Authorization succeeded. Returning to the Management Portal...'
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to complete Google Business Profile authorization.';
      res.status(err instanceof AuthorizationError ? err.statusCode : 500);
      renderCallbackHtml(
        { type: 'GBP_OAUTH_ERROR', error: message },
        resolveSiteOrigin(req),
        'Google Business Profile Connection Failed',
        message
      );
    }
  };

  app.get('/auth/google-gbp/callback', handleGbpCallbackRoute);
  app.get('/auth/google-gbp/callback/', handleGbpCallbackRoute);

  app.get('/api/gbp/locations', async (req, res) => {
    try {
      const caller = await verifyGbpAdminCaller(req.headers.authorization, effectiveGbpDeps);
      const locations = await listGbpLocations(caller.uid, effectiveGbpDeps);
      res.json({ locations });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/gbp/sync-reviews', async (req, res) => {
    try {
      const caller = await verifyGbpAdminCaller(req.headers.authorization, effectiveGbpDeps);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const locationName = typeof body.locationName === 'string' ? body.locationName : '';
      const locationTitle = typeof body.locationTitle === 'string' ? body.locationTitle : '';
      const locationMapsUri = typeof body.locationMapsUri === 'string' ? body.locationMapsUri : '';
      const result = await fetchGbpLocationReviews(
        caller.uid,
        locationName,
        locationTitle,
        locationMapsUri,
        effectiveGbpDeps
      );
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/gbp/disconnect', async (req, res) => {
    try {
      const caller = await verifyGbpAdminCaller(req.headers.authorization, effectiveGbpDeps);
      disconnectGbpAccount(caller.uid);
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // -------------------------------------------------------------------------
  // Full Payment Reservation, Private Evidence & Staff Verification APIs
  // -------------------------------------------------------------------------
  app.get('/api/reservations/availability', async (req, res) => {
    try {
      const overview = await getPublicAvailabilityOverview(
        {
          accommodationId:
            typeof req.query.accommodationId === 'string' ? req.query.accommodationId : undefined,
          checkIn: typeof req.query.checkIn === 'string' ? req.query.checkIn : undefined,
          checkOut: typeof req.query.checkOut === 'string' ? req.query.checkOut : undefined,
        },
        effectiveReservationDeps
      );
      res.json(overview);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/reservations/quote', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const quote = await calculateServerReservationQuote(
        {
          accommodationId: body.accommodationId,
          checkIn: body.checkIn,
          checkOut: body.checkOut,
          adults: body.adults,
          children: body.children,
        },
        effectiveReservationDeps
      );
      res.json({ quote });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/reservations', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const created = await createReservationHold(
        {
          accommodationId: body.accommodationId,
          checkIn: body.checkIn,
          checkOut: body.checkOut,
          adults: body.adults,
          children: body.children,
          guestName: body.guestName,
          guestEmail: body.guestEmail,
          guestTelephone: body.guestTelephone,
          specialRequests: body.specialRequests,
        },
        effectiveReservationDeps
      );
      res.status(201).json(created);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/reservations/lookup', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await lookupGuestReservation(
        String(body.reference || ''),
        String(body.email || ''),
        effectiveReservationDeps
      );
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/reservations/:reference/payment-confirmation', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await submitGuestPaymentConfirmation(
        String(req.params.reference || ''),
        {
          guestName: body.guestName,
          guestEmail: body.guestEmail,
          paymentMethodId: body.paymentMethodId,
          amountPaid: body.amountPaid,
          transactionReference: body.transactionReference,
          confirmationMessage: body.confirmationMessage,
          evidenceFile: body.evidenceFile,
        },
        effectiveReservationDeps
      );
      res.status(201).json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/enquiries/notify', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const delivery = await notifyCampOfBookingEnquiry(body, effectiveReservationDeps);
      res.status(200).json({ ok: true, delivery });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Public Verified Booking Tracking & PDF Download Routes (OTP-verified Bearer session)
  app.get('/api/booking/track/capabilities', (_req, res) => {
    res.json(getPublicTrackingCapabilities(effectiveReservationDeps));
  });

  app.post('/api/booking/track/request-otp', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await requestTrackingOtpChallenge(
        {
          identifier: body.identifier,
          channel: body.channel,
        },
        resolveClientIp(req),
        effectiveReservationDeps
      );
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/booking/track/verify-otp', (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = verifyTrackingOtpChallenge(
        {
          challengeId: body.challengeId,
          identifier: body.identifier,
          otpCode: body.otpCode,
        },
        resolveClientIp(req),
        effectiveReservationDeps
      );
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/booking/track/session', (req, res) => {
    try {
      const token = extractBearerValue(req.headers.authorization);
      const reservation = getVerifiedTrackedReservation(token, effectiveReservationDeps);
      res.json({ reservation });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/booking/track/document/:docType', async (req, res) => {
    try {
      const rawDocType = String(req.params.docType || '').toLowerCase();
      if (rawDocType !== 'confirmation' && rawDocType !== 'receipt') {
        throw new AuthorizationError(
          400,
          'INVALID_DOCUMENT_TYPE',
          'Document type must be confirmation or receipt.'
        );
      }
      const token = extractBearerValue(req.headers.authorization);
      const doc = await getVerifiedTrackedPdf(token, rawDocType, effectiveReservationDeps);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('Content-Disposition', `attachment; filename="${doc.filename}"`);
      res.send(doc.buffer);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Authorized Admin Reservation & Payment Verification Routes
  app.post('/api/admin/tariffs/sync', async (req, res) => {
    try {
      const staff = await verifyBookingStaffCaller(
        req.headers.authorization,
        effectiveReservationDeps,
        { allowContentManager: true }
      );
      const body = (req.body ?? {}) as Record<string, unknown>;
      const suites = Array.isArray(body.suites) ? body.suites : [];
      const result = syncSuiteTariffsByStaff(suites, staff, effectiveReservationDeps);
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.delete('/api/admin/tariffs/:suiteId', async (req, res) => {
    try {
      await verifyBookingStaffCaller(req.headers.authorization, effectiveReservationDeps, {
        allowContentManager: true,
      });
      removeSuiteTariffByStaff(String(req.params.suiteId || ''), effectiveReservationDeps);
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  const handlePartnerFetchMetadata = async (req: express.Request, res: express.Response) => {
    try {
      await verifyBookingStaffCaller(req.headers.authorization, effectiveReservationDeps, {
        requireContentManager: true,
      });
      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawUrl = typeof body.websiteUrl === 'string' ? body.websiteUrl : '';
      const result = await fetchPartnerWebsiteMetadata(rawUrl);
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  };

  app.post('/api/staff/fetch-metadata', handlePartnerFetchMetadata);
  app.post('/api/admin/partners/fetch-metadata', handlePartnerFetchMetadata);
  app.all(['/api/staff/fetch-metadata', '/api/admin/partners/fetch-metadata'], (req, res) =>
    sendMethodNotAllowed(req, res, ['POST'])
  );

  app.get('/api/admin/payment-settings', async (req, res) => {
    try {
      await verifyBookingStaffCaller(req.headers.authorization, effectiveReservationDeps);
      await hydrateFromFirestorePublicRest(effectiveReservationDeps);
      res.json({
        settings: getStoredPaymentSettings(effectiveReservationDeps),
        integrations: getServerIntegrationStatus(effectiveReservationDeps),
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.put('/api/admin/payment-settings', async (req, res) => {
    try {
      const owner = await verifyBookingStaffCaller(
        req.headers.authorization,
        effectiveReservationDeps,
        { requireOwner: true }
      );
      const settings = updatePaymentSettingsByOwner(
        (req.body ?? {}) as Record<string, unknown>,
        owner,
        effectiveReservationDeps
      );
      res.json({
        settings,
        integrations: getServerIntegrationStatus(effectiveReservationDeps),
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/admin/reservations', async (req, res) => {
    try {
      await verifyBookingStaffCaller(req.headers.authorization, effectiveReservationDeps);
      const result = listReservationsForStaff(
        {
          search: typeof req.query.search === 'string' ? req.query.search : '',
          reservationStatus:
            typeof req.query.reservationStatus === 'string'
              ? req.query.reservationStatus
              : 'all',
          paymentStatus:
            typeof req.query.paymentStatus === 'string' ? req.query.paymentStatus : 'all',
        },
        effectiveReservationDeps
      );
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/admin/reservations/expire-overdue', async (req, res) => {
    try {
      await verifyBookingStaffCaller(req.headers.authorization, effectiveReservationDeps);
      const expiredCount = expireOverdueHolds(effectiveReservationDeps);
      res.json({ expiredCount });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/admin/reservations/:id/evidence/:evidenceId', async (req, res) => {
    try {
      await verifyBookingStaffCaller(req.headers.authorization, effectiveReservationDeps);
      const fileInfo = getPrivateEvidenceFileForStaff(
        String(req.params.id || ''),
        String(req.params.evidenceId || ''),
        effectiveReservationDeps
      );
      res.setHeader('Content-Type', fileInfo.mimeType);
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('Content-Disposition', `inline; filename="${fileInfo.fileName}"`);
      res.sendFile(fileInfo.filePath);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/admin/reservations/:id/under-verification', async (req, res) => {
    try {
      const staff = await verifyBookingStaffCaller(
        req.headers.authorization,
        effectiveReservationDeps
      );
      const body = (req.body ?? {}) as Record<string, unknown>;
      const reservation = markPaymentUnderVerificationByStaff(
        String(req.params.id || ''),
        body.verificationNotes,
        staff,
        effectiveReservationDeps
      );
      res.json({ reservation });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/admin/reservations/:id/accept', async (req, res) => {
    try {
      const staff = await verifyBookingStaffCaller(
        req.headers.authorization,
        effectiveReservationDeps
      );
      const body = (req.body ?? {}) as Record<string, unknown>;
      const reservation = await acceptReservationByStaff(
        String(req.params.id || ''),
        {
          verificationNotes: body.verificationNotes,
          assignedUnitLabel: body.assignedUnitLabel,
        },
        staff,
        effectiveReservationDeps
      );
      res.json({ reservation });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/admin/reservations/:id/reject', async (req, res) => {
    try {
      const staff = await verifyBookingStaffCaller(
        req.headers.authorization,
        effectiveReservationDeps
      );
      const body = (req.body ?? {}) as Record<string, unknown>;
      const reservation = rejectPaymentByStaff(
        String(req.params.id || ''),
        {
          reason: body.reason,
          verificationNotes: body.verificationNotes,
          extendHoldMinutes: body.extendHoldMinutes,
        },
        staff,
        effectiveReservationDeps
      );
      res.json({ reservation });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/admin/reservations/:id/check-in', async (req, res) => {
    try {
      const staff = await verifyBookingStaffCaller(
        req.headers.authorization,
        effectiveReservationDeps
      );
      const reservation = performCheckIn(
        String(req.params.id || ''),
        false,
        'staff',
        staff.email,
        effectiveReservationDeps
      );
      res.json({ reservation });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/admin/reservations/:id/check-out', async (req, res) => {
    try {
      const staff = await verifyBookingStaffCaller(
        req.headers.authorization,
        effectiveReservationDeps
      );
      const reservation = performCheckOut(
        String(req.params.id || ''),
        false,
        'staff',
        staff.email,
        effectiveReservationDeps
      );
      res.json({ reservation });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/admin/reservations/:id/cancel', async (req, res) => {
    try {
      const staff = await verifyBookingStaffCaller(
        req.headers.authorization,
        effectiveReservationDeps
      );
      const body = (req.body ?? {}) as Record<string, unknown>;
      const reservation = cancelReservationByStaff(
        String(req.params.id || ''),
        body.reason,
        staff,
        effectiveReservationDeps
      );
      res.json({ reservation });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Admin Booking Code Verification, PDF Preview/Download, Regeneration & Re-Dispatch
  app.get('/api/admin/reservations/verify-code/:code', async (req, res) => {
    try {
      await verifyBookingStaffCaller(req.headers.authorization, effectiveReservationDeps);
      const result = verifyBookingCodeForStaff(
        String(req.params.code || ''),
        effectiveReservationDeps
      );
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/admin/reservations/:id/documents/:docType', async (req, res) => {
    try {
      await verifyBookingStaffCaller(req.headers.authorization, effectiveReservationDeps);
      const rawDocType = String(req.params.docType || '').toLowerCase();
      if (rawDocType !== 'confirmation' && rawDocType !== 'receipt') {
        throw new AuthorizationError(
          400,
          'INVALID_DOCUMENT_TYPE',
          'Document type must be confirmation or receipt.'
        );
      }
      const disposition =
        req.query.disposition === 'attachment' ? 'attachment' : 'inline';
      const doc = await getReservationDocumentPdf(
        String(req.params.id || ''),
        rawDocType,
        { allowArchivedForStaff: true },
        effectiveReservationDeps
      );
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('Content-Disposition', `${disposition}; filename="${doc.filename}"`);
      res.send(doc.buffer);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/admin/reservations/:id/documents/regenerate', async (req, res) => {
    try {
      const staff = await verifyBookingStaffCaller(
        req.headers.authorization,
        effectiveReservationDeps
      );
      const reservation = await regenerateReservationDocumentsByStaff(
        String(req.params.id || ''),
        staff,
        effectiveReservationDeps
      );
      res.json({ reservation });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/admin/reservations/:id/resend-confirmation', async (req, res) => {
    try {
      const staff = await verifyBookingStaffCaller(
        req.headers.authorization,
        effectiveReservationDeps
      );
      const reservation = await resendConfirmationByStaff(
        String(req.params.id || ''),
        staff,
        effectiveReservationDeps
      );
      res.json({ reservation });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // External Camp Software Integration API (Authenticated via CAMP_INTEGRATION_API_KEY or Booking Staff)
  app.get('/api/integrations/availability', async (req, res) => {
    try {
      await verifyIntegrationCaller(req.headers, effectiveReservationDeps);
      const overview = await getPublicAvailabilityOverview(
        {
          accommodationId:
            typeof req.query.accommodationId === 'string' ? req.query.accommodationId : undefined,
          checkIn: typeof req.query.checkIn === 'string' ? req.query.checkIn : undefined,
          checkOut: typeof req.query.checkOut === 'string' ? req.query.checkOut : undefined,
        },
        effectiveReservationDeps
      );
      res.json({ suites: overview.suites });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/integrations/reservations/:reference', async (req, res) => {
    try {
      await verifyIntegrationCaller(req.headers, effectiveReservationDeps);
      const details = getReservationForIntegration(
        String(req.params.reference || ''),
        effectiveReservationDeps
      );
      res.json({ reservation: details });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/integrations/reservations/:reference/check-in', async (req, res) => {
    try {
      const caller = await verifyIntegrationCaller(req.headers, effectiveReservationDeps);
      const reservation = performCheckIn(
        String(req.params.reference || ''),
        true,
        caller.type,
        caller.actor,
        effectiveReservationDeps
      );
      res.json({ reservation });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/integrations/reservations/:reference/check-out', async (req, res) => {
    try {
      const caller = await verifyIntegrationCaller(req.headers, effectiveReservationDeps);
      const reservation = performCheckOut(
        String(req.params.reference || ''),
        true,
        caller.type,
        caller.actor,
        effectiveReservationDeps
      );
      res.json({ reservation });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Public Instant Multilingual Translation API (Server-side secrets only)
  app.get('/api/translate/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getTranslationIntegrationStatus(translationDeps?.env));
  });
  app.all('/api/translate/status', (req, res) => sendMethodNotAllowed(req, res, ['GET']));

  app.post('/api/translate', async (req, res) => {
    try {
      const result = await handleTranslateRequest(
        (req.body ?? {}) as Record<string, unknown>,
        resolveClientIp(req),
        translationDeps
      );
      res.setHeader('Cache-Control', 'no-store');
      res.json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });
  app.all('/api/translate', (req, res) => sendMethodNotAllowed(req, res, ['POST']));

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.', code: 'NOT_FOUND' });
  });

  return app;
}

async function startServer(): Promise<void> {
  const app = createApp();
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Production build not found.');
      }
    });
  }

  const port = isProd ? Number(process.env.PORT) || 3000 : 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Manjaro Wildlife Eco Camp server listening on http://0.0.0.0:${port}`);
  });
}

const isDirectEntrypoint =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectEntrypoint && process.env.MANJARO_DISABLE_LISTEN !== '1') {
  void startServer();
}
