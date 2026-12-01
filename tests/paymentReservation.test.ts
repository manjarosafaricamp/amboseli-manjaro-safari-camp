import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { createApp } from '../server.ts';
import type { ReservationServiceDeps } from '../server/reservationService.ts';
import { PRIMARY_OWNER_EMAIL } from '../server/staffAuthService.ts';

process.env.MANJARO_DISABLE_LISTEN = '1';

const PNG_1X1_BASE64 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

async function startTestServer(deps: ReservationServiceDeps) {
  const app = createApp(undefined, undefined, deps);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

async function runPaymentReservationTests() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'manjaro-res-test-'));
  const dbPath = path.join(tmpDir, 'reservations.db');
  const evidenceDir = path.join(tmpDir, 'private-evidence');
  let simulatedNowMs = Date.parse('2026-12-01T10:00:00.000Z');
  const webhookPayloads: Array<Record<string, unknown>> = [];

  const deps: ReservationServiceDeps = {
    dbPath,
    evidenceDir,
    integrationApiKey: 'test-camp-pms-secret-key-9876',
    webhookUrl: 'https://hooks.manjaro.test/reservation-confirmed',
    now: () => simulatedNowMs,
    fetchImpl: (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.startsWith('https://hooks.manjaro.test/')) {
        webhookPayloads.push(JSON.parse(String(init?.body || '{}')) as Record<string, unknown>);
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      // Return 404 for REST hydration so tests are deterministic without touching network
      return new Response('{}', { status: 404 });
    }) as typeof fetch,
    auth: {
      async verifyIdToken(token: string) {
        if (token === 'owner-token') {
          return {
            uid: 'owner_uid_1',
            email: PRIMARY_OWNER_EMAIL,
            email_verified: true,
          } as unknown as DecodedIdToken;
        }
        if (token === 'booking-mgr-token') {
          return {
            uid: 'booking_mgr_1',
            email: 'bookings@manjaro.test',
            email_verified: true,
          } as unknown as DecodedIdToken;
        }
        if (token === 'content-admin-token') {
          return {
            uid: 'content_admin_1',
            email: 'editor@manjaro.test',
            email_verified: true,
          } as unknown as DecodedIdToken;
        }
        if (token === 'guest-token') {
          return {
            uid: 'guest_uid_1',
            email: 'guest@example.com',
            email_verified: true,
          } as unknown as DecodedIdToken;
        }
        throw new Error('Invalid token');
      },
      async setCustomUserClaims() {},
      async revokeRefreshTokens() {},
    },
    firestoreDb: {
      collection(name: string) {
        return {
          doc(docId: string) {
            return {
              async get() {
                if (name !== 'staff') return { exists: false, data: () => undefined };
                if (docId === 'booking_mgr_1') {
                  return {
                    exists: true,
                    data: () => ({
                      uid: 'booking_mgr_1',
                      email: 'bookings@manjaro.test',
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
                if (docId === 'content_admin_1') {
                  return {
                    exists: true,
                    data: () => ({
                      uid: 'content_admin_1',
                      email: 'editor@manjaro.test',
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
                return { exists: false, data: () => undefined };
              },
            };
          },
        };
      },
    } as unknown as ReservationServiceDeps['firestoreDb'],
  };

  const srv = await startTestServer(deps);

  try {
    // -------------------------------------------------------------------------
    // 1. Authorization & Tariff Synchronization
    // -------------------------------------------------------------------------
    // Public or content admin without owner/booking role cannot save payment settings or view reservations
    const unauthSettingsRes = await fetch(`${srv.baseUrl}/api/admin/payment-settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer booking-mgr-token',
      },
      body: JSON.stringify({ defaultCurrency: 'USD' }),
    });
    assert.equal(unauthSettingsRes.status, 403);

    const contentAdminQueueRes = await fetch(`${srv.baseUrl}/api/admin/reservations`, {
      headers: { Authorization: 'Bearer content-admin-token' },
    });
    assert.equal(contentAdminQueueRes.status, 403);

    // Owner configures payment methods, currency, hold deadline (30 min), and a global levy ($15/stay)
    const saveSettingsRes = await fetch(`${srv.baseUrl}/api/admin/payment-settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer owner-token',
      },
      body: JSON.stringify({
        defaultCurrency: 'USD',
        supportedCurrencies: ['USD', 'KES'],
        paymentHoldMinutes: 30,
        verificationDeadlineHours: 24,
        globalCharges: [
          { id: 'levy_stay', label: 'Camp Conservation Fee', amount: 15, chargeType: 'per_stay' },
        ],
        methods: [
          {
            id: 'mpesa',
            type: 'mpesa',
            label: 'M-PESA Paybill',
            enabled: true,
            instructions: 'Pay full total via Lipa na M-PESA using Reservation Reference.',
            accountDetails: 'Paybill configured in portal',
            referenceRules: 'Use Reservation Reference',
            requireTransactionRef: true,
          },
          {
            id: 'bank_transfer',
            type: 'bank_transfer',
            label: 'Bank Transfer',
            enabled: true,
            instructions: 'Transfer 100% total and attach bank slip.',
            accountDetails: 'Camp Bank Account',
            referenceRules: 'Reservation Ref',
            requireTransactionRef: true,
          },
          {
            id: 'card',
            type: 'card',
            label: 'Card Payment',
            enabled: false,
            instructions: '',
            accountDetails: '',
            referenceRules: '',
            requireTransactionRef: true,
            gatewayConfigured: false,
          },
        ],
      }),
    });
    assert.equal(saveSettingsRes.status, 200);

    // Sync two suites: one priced with unitCount=1, one unpriced (nightlyRate=null)
    const syncTariffsRes = await fetch(`${srv.baseUrl}/api/admin/tariffs/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer content-admin-token',
      },
      body: JSON.stringify({
        suites: [
          {
            id: 'suite_kibo',
            name: 'Kilimanjaro Ridge Tent',
            subtitle: 'Mountain View',
            capacityAdults: 2,
            capacityChildren: 1,
            nightlyRate: 250,
            currency: 'USD',
            unitCount: 1,
            additionalCharges: [
              { id: 'clean', label: 'Linen & Prep Fee', amount: 20, chargeType: 'per_stay' },
            ],
            priceDisplay: 'USD 250 / night',
            published: true,
          },
          {
            id: 'suite_unpriced',
            name: 'Custom Expedition Camp',
            subtitle: 'Enquiry only',
            capacityAdults: 4,
            capacityChildren: 2,
            nightlyRate: null,
            currency: 'USD',
            unitCount: 1,
            additionalCharges: [],
            priceDisplay: 'Upon Enquiry',
            published: true,
          },
        ],
      }),
    });
    assert.equal(syncTariffsRes.status, 200);
    console.log('✓ 1. Owner payment settings, RBAC restrictions & suite tariffs verified');

    // -------------------------------------------------------------------------
    // 2. Cost Calculation & Unconfigured Price Guardrail
    // -------------------------------------------------------------------------
    // Unconfigured rate suite must fail honestly instead of inventing a price
    const unpricedQuoteRes = await fetch(`${srv.baseUrl}/api/reservations/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accommodationId: 'suite_unpriced',
        checkIn: '2026-12-20',
        checkOut: '2026-12-22',
        adults: 2,
        children: 0,
      }),
    });
    assert.equal(unpricedQuoteRes.status, 400);
    const unpricedBody = (await unpricedQuoteRes.json()) as { code: string };
    assert.equal(unpricedBody.code, 'RATE_NOT_CONFIGURED');

    // Configured suite: 2 nights * $250 = $500 + $20 suite charge + $15 global charge = $535
    const quoteRes = await fetch(`${srv.baseUrl}/api/reservations/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accommodationId: 'suite_kibo',
        checkIn: '2026-12-20',
        checkOut: '2026-12-22',
        adults: 2,
        children: 0,
      }),
    });
    assert.equal(quoteRes.status, 200);
    const { quote } = (await quoteRes.json()) as {
      quote: { nights: number; totalAmount: number; availableUnits: number };
    };
    assert.equal(quote.nights, 2);
    assert.equal(quote.totalAmount, 535);
    assert.equal(quote.availableUnits, 1);
    console.log('✓ 2. Exact accommodation cost calculation (no invented rates) verified');

    // -------------------------------------------------------------------------
    // 3. Temporary Hold, Unpaid Hold Expiry & Overlap Prevention
    // -------------------------------------------------------------------------
    const hold1Res = await fetch(`${srv.baseUrl}/api/reservations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accommodationId: 'suite_kibo',
        checkIn: '2026-12-20',
        checkOut: '2026-12-22',
        adults: 2,
        children: 0,
        guestName: 'Expired Guest',
        guestEmail: 'expired@guest.test',
        guestTelephone: '+254700000001',
      }),
    });
    assert.equal(hold1Res.status, 201);

    // Concurrent booking for overlapping dates must be rejected while hold1 is active (unitCount=1)
    const doubleBookRes = await fetch(`${srv.baseUrl}/api/reservations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accommodationId: 'suite_kibo',
        checkIn: '2026-12-21',
        checkOut: '2026-12-23',
        adults: 2,
        children: 0,
        guestName: 'Blocked Overlap Guest',
        guestEmail: 'blocked@guest.test',
        guestTelephone: '+254700000002',
      }),
    });
    assert.equal(doubleBookRes.status, 409);

    // Advance clock 31 minutes -> hold1 expires automatically & releases unit!
    simulatedNowMs += 31 * 60 * 1000;
    const hold2Res = await fetch(`${srv.baseUrl}/api/reservations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accommodationId: 'suite_kibo',
        checkIn: '2026-12-20',
        checkOut: '2026-12-22',
        adults: 2,
        children: 0,
        guestName: 'Amina Wanjiku',
        guestEmail: 'amina@safari.test',
        guestTelephone: '+254712345678',
        specialRequests: 'Vegetarian dining',
      }),
    });
    assert.equal(hold2Res.status, 201);
    const hold2Data = (await hold2Res.json()) as {
      reservation: { id: string; reservationReference: string; totalAmount: number; paymentStatus: string; reservationStatus: string };
      enabledPaymentMethods: Array<{ id: string }>;
    };
    assert.equal(hold2Data.reservation.paymentStatus, 'Awaiting Payment');
    assert.equal(hold2Data.reservation.reservationStatus, 'Awaiting Payment');
    assert.equal(hold2Data.reservation.totalAmount, 535);
    assert.equal(hold2Data.enabledPaymentMethods.length, 2);
    console.log('✓ 3. Atomic overlap locking & expired unpaid hold automatic release verified');

    const ref2 = hold2Data.reservation.reservationReference;
    const id2 = hold2Data.reservation.id;

    // -------------------------------------------------------------------------
    // 4. Full Payment Validation, Private Evidence & Verification Isolation
    // -------------------------------------------------------------------------
    // Partial payment (less than $535) MUST be rejected
    const partialRes = await fetch(`${srv.baseUrl}/api/reservations/${ref2}/payment-confirmation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        guestName: 'Amina Wanjiku',
        paymentMethodId: 'mpesa',
        amountPaid: 250,
        transactionReference: 'MPESA-PARTIAL-01',
        confirmationMessage: 'Deposit sent',
      }),
    });
    assert.equal(partialRes.status, 400);
    assert.equal(((await partialRes.json()) as { code: string }).code, 'PARTIAL_PAYMENT_NOT_ALLOWED');

    // Missing transaction ref must be rejected
    const missingTxRes = await fetch(`${srv.baseUrl}/api/reservations/${ref2}/payment-confirmation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        guestName: 'Amina Wanjiku',
        paymentMethodId: 'mpesa',
        amountPaid: 535,
        transactionReference: '',
        confirmationMessage: 'Paid full total',
      }),
    });
    assert.equal(missingTxRes.status, 400);

    // Valid full payment (100% = $535) with PNG receipt proof -> Payment Submitted / Under Verification (NOT Confirmed!)
    const submitPayRes = await fetch(`${srv.baseUrl}/api/reservations/${ref2}/payment-confirmation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        guestName: 'Amina Wanjiku',
        guestEmail: 'amina@safari.test',
        paymentMethodId: 'mpesa',
        amountPaid: 535,
        transactionReference: 'SL99MPESA535',
        confirmationMessage: 'SL99MPESA535 Confirmed USD 535 sent to Amboseli Manjaro.',
        evidenceFile: {
          fileName: 'mpesa-receipt.png',
          mimeType: 'image/png',
          dataBase64: PNG_1X1_BASE64,
        },
      }),
    });
    assert.equal(submitPayRes.status, 201);
    const submitPayBody = (await submitPayRes.json()) as {
      reservation: {
        paymentStatus: string;
        reservationStatus: string;
        confirmationReference: string | null;
        evidence: { evidenceId: string };
      };
    };
    assert.equal(submitPayBody.reservation.paymentStatus, 'Payment Submitted');
    assert.equal(submitPayBody.reservation.reservationStatus, 'Under Verification');
    assert.equal(submitPayBody.reservation.confirmationReference, null);
    const evidenceId = submitPayBody.reservation.evidence.evidenceId;

    // Hold with submitted payment must NOT expire even if paymentHoldMinutes passes!
    simulatedNowMs += 45 * 60 * 1000;
    const sweepWhileUnderReview = await fetch(`${srv.baseUrl}/api/admin/reservations/expire-overdue`, {
      method: 'POST',
      headers: { Authorization: 'Bearer booking-mgr-token', 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(((await sweepWhileUnderReview.json()) as { expiredCount: number }).expiredCount, 0);

    // Unauthenticated & non-booking user CANNOT access private payment evidence
    const unauthEvRes = await fetch(
      `${srv.baseUrl}/api/admin/reservations/${id2}/evidence/${evidenceId}`
    );
    assert.equal(unauthEvRes.status, 401);
    const forbiddenEvRes = await fetch(
      `${srv.baseUrl}/api/admin/reservations/${id2}/evidence/${evidenceId}`,
      { headers: { Authorization: 'Bearer guest-token' } }
    );
    assert.equal(forbiddenEvRes.status, 403);

    // Booking Manager CAN retrieve private evidence bytes
    const staffEvRes = await fetch(
      `${srv.baseUrl}/api/admin/reservations/${id2}/evidence/${evidenceId}`,
      { headers: { Authorization: 'Bearer booking-mgr-token' } }
    );
    assert.equal(staffEvRes.status, 200);
    assert.equal(staffEvRes.headers.get('content-type'), 'image/png');
    console.log('✓ 4. Full payment rule, hold preservation & private evidence isolation verified');

    // -------------------------------------------------------------------------
    // 5. External Check-In Blocked Before Verification + Payment Rejection Flow
    // -------------------------------------------------------------------------
    // Unverified reservation CANNOT be checked in by external camp software
    const earlyCheckInRes = await fetch(
      `${srv.baseUrl}/api/integrations/reservations/${ref2}/check-in`,
      {
        method: 'POST',
        headers: { 'X-Camp-Api-Key': 'test-camp-pms-secret-key-9876' },
      }
    );
    assert.equal(earlyCheckInRes.status, 409);

    // Wrong external API key MUST be rejected (401)
    const badApiKeyRes = await fetch(`${srv.baseUrl}/api/integrations/reservations/${ref2}`, {
      headers: { 'X-Camp-Api-Key': 'wrong-key' },
    });
    assert.equal(badApiKeyRes.status, 401);

    // Rejection requires a reason, keeps reservation unconfirmed, and allows corrected resubmission
    const rejectMissingReason = await fetch(`${srv.baseUrl}/api/admin/reservations/${id2}/reject`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer booking-mgr-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ reason: '' }),
    });
    assert.equal(rejectMissingReason.status, 400);

    const rejectRes = await fetch(`${srv.baseUrl}/api/admin/reservations/${id2}/reject`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer booking-mgr-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ reason: 'Screenshot unclear; please re-confirm transaction code.' }),
    });
    assert.equal(rejectRes.status, 200);
    const rejectedData = (await rejectRes.json()) as {
      reservation: { paymentStatus: string; reservationStatus: string };
    };
    assert.equal(rejectedData.reservation.paymentStatus, 'Payment Rejected');
    assert.equal(rejectedData.reservation.reservationStatus, 'Awaiting Payment');

    // Corrected resubmission succeeds (reuses a fresh Tx code; duplicate rejected tx already released)
    const resubmitRes = await fetch(
      `${srv.baseUrl}/api/reservations/${ref2}/payment-confirmation`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guestName: 'Amina Wanjiku',
          paymentMethodId: 'mpesa',
          amountPaid: 535,
          transactionReference: 'SL99MPESA535-VERIFIED',
          confirmationMessage: 'Re-submitted with full M-PESA message.',
        }),
      }
    );
    assert.equal(resubmitRes.status, 201);
    console.log('✓ 5. Payment rejection preservation, unverified check-in block & API key checks verified');

    // -------------------------------------------------------------------------
    // 6. Staff Acceptance -> Webhook Dispatch -> Duplicate Lock -> Check-In & Check-Out
    // -------------------------------------------------------------------------
    const acceptRes = await fetch(`${srv.baseUrl}/api/admin/reservations/${id2}/accept`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer booking-mgr-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        assignedUnitLabel: 'Ridge Tent 01',
        verificationNotes: 'Matched against camp M-PESA statement.',
      }),
    });
    assert.equal(acceptRes.status, 200);
    const acceptedBody = (await acceptRes.json()) as {
      reservation: {
        paymentStatus: string;
        reservationStatus: string;
        confirmationReference: string;
        assignedUnitLabel: string;
        verifiedByEmail: string;
        notificationStatus: string;
      };
    };
    assert.equal(acceptedBody.reservation.paymentStatus, 'Payment Verified');
    assert.equal(acceptedBody.reservation.reservationStatus, 'Confirmed');
    assert.match(acceptedBody.reservation.confirmationReference, /^AMJ-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{6}$/);
    assert.equal(acceptedBody.reservation.assignedUnitLabel, 'Ridge Tent 01');
    assert.equal(acceptedBody.reservation.verifiedByEmail, 'bookings@manjaro.test');
    assert.equal(acceptedBody.reservation.notificationStatus, 'webhook_dispatched');
    assert.equal(webhookPayloads.length, 1);

    // Duplicate staff acceptance MUST fail
    const dupAcceptRes = await fetch(`${srv.baseUrl}/api/admin/reservations/${id2}/accept`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer booking-mgr-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });
    assert.equal(dupAcceptRes.status, 409);

    // External camp software checks reservation by confirmation code, checks guest in, then checks out
    const confCode = acceptedBody.reservation.confirmationReference;
    const extFetchRes = await fetch(`${srv.baseUrl}/api/integrations/reservations/${confCode}`, {
      headers: { Authorization: 'Bearer test-camp-pms-secret-key-9876' },
    });
    assert.equal(extFetchRes.status, 200);

    const extCheckInRes = await fetch(
      `${srv.baseUrl}/api/integrations/reservations/${confCode}/check-in`,
      {
        method: 'POST',
        headers: { 'X-Camp-Api-Key': 'test-camp-pms-secret-key-9876' },
      }
    );
    assert.equal(extCheckInRes.status, 200);
    assert.equal(
      ((await extCheckInRes.json()) as { reservation: { reservationStatus: string } }).reservation
        .reservationStatus,
      'Checked In'
    );

    const extCheckOutRes = await fetch(
      `${srv.baseUrl}/api/integrations/reservations/${confCode}/check-out`,
      {
        method: 'POST',
        headers: { 'X-Camp-Api-Key': 'test-camp-pms-secret-key-9876' },
      }
    );
    assert.equal(extCheckOutRes.status, 200);
    assert.equal(
      ((await extCheckOutRes.json()) as { reservation: { reservationStatus: string } }).reservation
        .reservationStatus,
      'Checked Out'
    );

    // Once checked out, unit availability is released for those dates
    const postCheckoutQuote = await fetch(`${srv.baseUrl}/api/reservations/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accommodationId: 'suite_kibo',
        checkIn: '2026-12-20',
        checkOut: '2026-12-22',
        adults: 2,
        children: 0,
      }),
    });
    assert.equal(postCheckoutQuote.status, 200);
    assert.equal(
      ((await postCheckoutQuote.json()) as { quote: { available: boolean; availableUnits: number } })
        .quote.availableUnits,
      1
    );
    console.log(
      '✓ 6. Staff verification acceptance, webhook dispatch, external PMS check-in/check-out & availability release verified'
    );
  } finally {
    await srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

void runPaymentReservationTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
