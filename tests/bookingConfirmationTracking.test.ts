import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { createApp } from '../server.ts';
import {
  DEFAULT_PAYMENT_SETTINGS,
  type ReservationServiceDeps,
} from '../server/reservationService.ts';
import { resolveCampDocumentContact } from '../server/pdfService.ts';
import { PRIMARY_OWNER_EMAIL } from '../server/staffAuthService.ts';
import type { ChannelDeliveryResult } from '../server/notificationService.ts';
import { DEFAULT_CONTACT } from '../src/lib/defaults.ts';
import { normalizeSectionData } from '../src/lib/cmsNormalization.ts';

process.env.MANJARO_DISABLE_LISTEN = '1';

const AMJ_CODE_REGEX = /^AMJ-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{6}$/;

function extractPdfText(buf: Buffer): string {
  const raw = buf.toString('latin1');
  const hexDecoded = Array.from(raw.matchAll(/<([0-9a-fA-F]+)>/g))
    .map((m) => (m[1].length % 2 === 0 ? Buffer.from(m[1], 'hex').toString('latin1') : ''))
    .join('');
  return `${raw}\n${hexDecoded}`;
}

async function startTestServer(deps: ReservationServiceDeps) {
  const app = createApp(undefined, undefined, deps);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      ),
  };
}

function makeAuthMock() {
  return {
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
      throw new Error('Invalid token');
    },
    async setCustomUserClaims() {},
    async revokeRefreshTokens() {},
  };
}

function makeFirestoreMock() {
  return {
    collection(name: string) {
      return {
        doc(docId: string) {
          return {
            async get() {
              if (name === 'staff' && docId === 'booking_mgr_1') {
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
              return { exists: false, data: () => undefined };
            },
            async set() {},
          };
        },
      };
    },
  } as unknown as ReservationServiceDeps['firestoreDb'];
}

async function runConfirmationAndTrackingTests() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'manjaro-confirm-track-'));
  const dbPath = path.join(tmpDir, 'reservations.db');
  const evidenceDir = path.join(tmpDir, 'private-evidence');
  let simulatedNowMs = Date.parse('2026-12-05T08:00:00.000Z');

  const sentEmails: Array<{
    to: string;
    replyTo?: string;
    subject: string;
    text: string;
    attachments?: Array<{ filename: string; content: Buffer; contentType: string }>;
  }> = [];
  const sentSmsMessages: Array<{ to: string; body: string }> = [];
  const sentOtps: Array<{
    reservationReference: string;
    channel: 'email' | 'sms';
    destination: string;
    otpCode: string;
  }> = [];

  let forceEmailFailure = false;
  let forceSmsFailure = false;

  const deps: ReservationServiceDeps = {
    dbPath,
    evidenceDir,
    trackingTokenSecret: 'test-tracking-hmac-secret-at-least-32-chars',
    skipFirestoreMirror: true,
    now: () => simulatedNowMs,
    fetchImpl: (async () => new Response('{}', { status: 404 })) as typeof fetch,
    auth: makeAuthMock(),
    firestoreDb: makeFirestoreMock(),
    sendEmail: async (payload): Promise<ChannelDeliveryResult> => {
      if (forceEmailFailure) {
        return {
          status: 'failed',
          detail: 'Simulated SMTP rejection',
          deliveredAt: null,
        };
      }
      sentEmails.push({
        to: payload.to,
        replyTo: payload.replyTo,
        subject: payload.subject,
        text: payload.text,
        attachments: payload.attachments,
      });
      return {
        status: 'sent',
        detail: `Delivered email with ${payload.attachments?.length || 0} PDF attachment(s).`,
        deliveredAt: new Date(simulatedNowMs).toISOString(),
      };
    },
    sendSms: async (payload): Promise<ChannelDeliveryResult> => {
      if (forceSmsFailure) {
        return {
          status: 'failed',
          detail: 'Simulated SMS carrier failure',
          deliveredAt: null,
        };
      }
      sentSmsMessages.push({ to: payload.to, body: payload.body });
      return {
        status: 'sent',
        detail: `Delivered SMS to ${payload.to}.`,
        deliveredAt: new Date(simulatedNowMs).toISOString(),
      };
    },
    sendOtpNotification: async (payload): Promise<ChannelDeliveryResult> => {
      sentOtps.push({
        reservationReference: payload.reservationReference,
        channel: payload.channel,
        destination: payload.destination,
        otpCode: payload.otpCode,
      });
      return {
        status: 'sent',
        detail: `Delivered OTP via ${payload.channel}.`,
        deliveredAt: new Date(simulatedNowMs).toISOString(),
      };
    },
  };

  const srv = await startTestServer(deps);

  try {
    // 1. Seed accommodation tariff & payment settings
    const tariffSync = await fetch(`${srv.baseUrl}/api/admin/tariffs/sync`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer owner-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        suites: [
          {
            id: 'luxury-kilimanjaro-tent',
            name: 'Kilimanjaro View Tent',
            subtitle: 'Canvas sanctuary facing Kibo Peak',
            capacityAdults: 2,
            capacityChildren: 2,
            nightlyRate: 300,
            currency: 'USD',
            unitCount: 2,
            additionalCharges: [
              {
                id: 'conservancy-fee',
                label: 'Park Entrance & Conservancy Fee',
                amount: 50,
                chargeType: 'per_stay',
                enabled: true,
              },
            ],
            priceDisplay: 'USD 300 / night',
            published: true,
          },
        ],
      }),
    });
    assert.equal(tariffSync.status, 200);

    const paySettingsRes = await fetch(`${srv.baseUrl}/api/admin/payment-settings`, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer owner-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        defaultCurrency: 'USD',
        supportedCurrencies: ['USD', 'KES'],
        paymentHoldMinutes: 60,
        verificationDeadlineHours: 24,
        globalCharges: [],
        methods: [
          {
            id: 'mpesa-till',
            type: 'mpesa',
            label: 'Official M-PESA Business Till',
            enabled: true,
            instructions: 'Pay 100% total before hold expires.',
            accountDetails: 'Till Configured By Owner',
            referenceRules: 'Quote reservation reference',
            requireTransactionRef: true,
          },
        ],
      }),
    });
    assert.equal(paySettingsRes.status, 200);

    // 2. Guest creates hold -> partial payment rejected -> full payment submitted
    const holdRes = await fetch(`${srv.baseUrl}/api/reservations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accommodationId: 'luxury-kilimanjaro-tent',
        checkIn: '2026-12-20',
        checkOut: '2026-12-22',
        adults: 2,
        children: 0,
        guestName: 'Amina Wanjiku',
        guestEmail: 'amina.wanjiku@example.com',
        guestTelephone: '+254712345678',
      }),
    });
    assert.equal(holdRes.status, 201);
    const holdData = (await holdRes.json()) as {
      reservation: { id: string; reservationReference: string; totalAmount: number };
    };
    const { id: resId, reservationReference: holdRef, totalAmount } = holdData.reservation;
    assert.equal(totalAmount, 650); // 2 * 300 + 50

    // Partial payment MUST fail
    const partialRes = await fetch(
      `${srv.baseUrl}/api/reservations/${encodeURIComponent(holdRef)}/payment-confirmation`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guestName: 'Amina Wanjiku',
          guestEmail: 'amina.wanjiku@example.com',
          paymentMethodId: 'mpesa-till',
          amountPaid: 325,
          transactionReference: 'MPESA-PARTIAL-01',
          confirmationMessage: 'Attempted 50% deposit.',
        }),
      }
    );
    assert.equal(partialRes.status, 400);

    // Receipt PDF MUST be blocked prior to payment verification
    const prematureReceipt = await fetch(
      `${srv.baseUrl}/api/admin/reservations/${resId}/documents/receipt`,
      { headers: { Authorization: 'Bearer booking-mgr-token' } }
    );
    assert.equal(prematureReceipt.status, 409);

    // Submit 100% full payment confirmation
    const fullPayRes = await fetch(
      `${srv.baseUrl}/api/reservations/${encodeURIComponent(holdRef)}/payment-confirmation`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guestName: 'Amina Wanjiku',
          guestEmail: 'amina.wanjiku@example.com',
          paymentMethodId: 'mpesa-till',
          amountPaid: 650,
          transactionReference: 'MPESA-FULL-20261205-ABC',
          confirmationMessage: 'MPESA confirmed USD 650 paid in full.',
        }),
      }
    );
    assert.equal(fullPayRes.status, 201);

    // 3. Staff accepts reservation -> Generates AMJ-XXXX-XXXXXX, 2 PDFs, Email + SMS
    const privateNoteSecret = 'PRIVATE-ADMIN-BANK-TRACE-88412-DO-NOT-PRINT';
    const acceptRes = await fetch(`${srv.baseUrl}/api/admin/reservations/${resId}/accept`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer booking-mgr-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        assignedUnitLabel: 'Kilimanjaro Tent 02',
        verificationNotes: privateNoteSecret,
      }),
    });
    assert.equal(acceptRes.status, 200);
    const acceptData = (await acceptRes.json()) as {
      reservation: {
        confirmationReference: string;
        confirmationDocumentNumber: string;
        receiptNumber: string;
        emailDeliveryStatus: string;
        smsDeliveryStatus: string;
      };
    };

    const verificationCode = acceptData.reservation.confirmationReference;
    assert.match(verificationCode, AMJ_CODE_REGEX);
    assert.equal(acceptData.reservation.confirmationDocumentNumber, `CONF-${verificationCode}`);
    assert.equal(acceptData.reservation.receiptNumber, `RCP-${holdRef}`);
    assert.equal(acceptData.reservation.emailDeliveryStatus, 'sent');
    assert.equal(acceptData.reservation.smsDeliveryStatus, 'sent');

    // Verify Email attachments & SMS payload content
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].to, 'amina.wanjiku@example.com');
    assert.equal(sentEmails[0].attachments?.length, 2);
    assert.ok(sentEmails[0].text.includes(verificationCode));
    assert.ok(sentEmails[0].text.includes('/booking/track'));

    assert.equal(sentSmsMessages.length, 1);
    assert.equal(sentSmsMessages[0].to, '+254712345678');
    assert.ok(sentSmsMessages[0].body.includes(verificationCode));
    assert.ok(sentSmsMessages[0].body.includes('/booking/track'));

    // Inspect PDF content directly: valid PDF headers, confirmation text present, private admin notes ABSENT!
    const confPdfBuf = sentEmails[0].attachments![0].content;
    const receiptPdfBuf = sentEmails[0].attachments![1].content;
    assert.ok(confPdfBuf.subarray(0, 5).toString('utf8') === '%PDF-');
    assert.ok(receiptPdfBuf.subarray(0, 5).toString('utf8') === '%PDF-');

    const confPdfRaw = extractPdfText(confPdfBuf);
    const receiptPdfRaw = extractPdfText(receiptPdfBuf);
    assert.ok(confPdfRaw.includes('OFFICIAL BOOKING CONFIRMATION'));
    assert.ok(confPdfRaw.includes('FULL PAYMENT REQUIRED TO CONFIRM YOUR RESERVATION'));
    assert.ok(confPdfRaw.includes(verificationCode));
    assert.ok(confPdfRaw.includes('Kilimanjaro Tent 02'));
    assert.ok(!confPdfRaw.includes(privateNoteSecret), 'Private verificationNotes MUST NOT appear on Confirmation PDF');
    assert.ok(receiptPdfRaw.includes('OFFICIAL PAYMENT RECEIPT'));
    assert.ok(receiptPdfRaw.includes('Payment Verified') || receiptPdfRaw.includes('VERIFIED'));
    assert.ok(!receiptPdfRaw.includes(privateNoteSecret), 'Private verificationNotes MUST NOT appear on Receipt PDF');

    // 4. Staff Verify Code Lookup + Admin PDF Preview/Download + Regenerate + Resend
    const staffVerifyRes = await fetch(
      `${srv.baseUrl}/api/admin/reservations/verify-code/${encodeURIComponent(verificationCode)}`,
      { headers: { Authorization: 'Bearer booking-mgr-token' } }
    );
    assert.equal(staffVerifyRes.status, 200);
    const staffVerifyData = (await staffVerifyRes.json()) as {
      found: boolean;
      valid: boolean;
      verdict: string;
    };
    assert.equal(staffVerifyData.found, true);
    assert.equal(staffVerifyData.valid, true);

    const adminConfPdfRes = await fetch(
      `${srv.baseUrl}/api/admin/reservations/${resId}/documents/confirmation?disposition=inline`,
      { headers: { Authorization: 'Bearer booking-mgr-token' } }
    );
    assert.equal(adminConfPdfRes.status, 200);
    assert.equal(adminConfPdfRes.headers.get('content-type'), 'application/pdf');

    const regenRes = await fetch(
      `${srv.baseUrl}/api/admin/reservations/${resId}/documents/regenerate`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer booking-mgr-token',
          'Content-Type': 'application/json',
        },
        body: '{}',
      }
    );
    assert.equal(regenRes.status, 200);

    // Simulate failed SMS on Resend Confirmation -> reports failed honestly
    forceSmsFailure = true;
    const resendFailRes = await fetch(
      `${srv.baseUrl}/api/admin/reservations/${resId}/resend-confirmation`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer booking-mgr-token',
          'Content-Type': 'application/json',
        },
        body: '{}',
      }
    );
    assert.equal(resendFailRes.status, 200);
    const resendData = (await resendFailRes.json()) as {
      reservation: { emailDeliveryStatus: string; smsDeliveryStatus: string };
    };
    assert.equal(resendData.reservation.emailDeliveryStatus, 'sent');
    assert.equal(resendData.reservation.smsDeliveryStatus, 'failed');
    forceSmsFailure = false;

    // 5. Public /booking/track OTP Anti-Enumeration, Brute-Force Lockout, Masked Response & PDF Download
    // Unauthenticated access without OTP token MUST fail
    const noTokenSessionRes = await fetch(`${srv.baseUrl}/api/booking/track/session`);
    assert.equal(noTokenSessionRes.status, 401);

    // Unknown reference returns 200 non-enumerating response without issuing OTP
    const unknownReq = await fetch(`${srv.baseUrl}/api/booking/track/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'AMJ-ZZZZ-999999', channel: 'email' }),
    });
    assert.equal(unknownReq.status, 200);
    const unknownData = (await unknownReq.json()) as { challengeId: string | null };
    assert.equal(unknownData.challengeId, null);
    assert.equal(sentOtps.length, 0);

    // Valid OTP request
    const validOtpReq = await fetch(`${srv.baseUrl}/api/booking/track/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: verificationCode, channel: 'sms' }),
    });
    assert.equal(validOtpReq.status, 200);
    const otpReqData = (await validOtpReq.json()) as {
      challengeId: string;
      maskedDestination: string;
    };
    assert.ok(otpReqData.challengeId);
    assert.ok(!otpReqData.maskedDestination.includes('712345678'));
    assert.equal(sentOtps.length, 1);

    // Brute-force wrong OTP test (attempts 1..4 -> 401, 5th wrong attempt -> 429 lock, 6th even if valid -> 429)
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const wrongRes = await fetch(`${srv.baseUrl}/api/booking/track/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: otpReqData.challengeId,
          identifier: verificationCode,
          otpCode: '000000',
        }),
      });
      assert.equal(wrongRes.status, 401);
    }
    const fifthWrongAttempt = await fetch(`${srv.baseUrl}/api/booking/track/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeId: otpReqData.challengeId,
        identifier: verificationCode,
        otpCode: '000000',
      }),
    });
    assert.equal(fifthWrongAttempt.status, 429);

    const sixthValidAttempt = await fetch(`${srv.baseUrl}/api/booking/track/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeId: otpReqData.challengeId,
        identifier: verificationCode,
        otpCode: sentOtps[0].otpCode, // Even correct code fails once locked on 5th failed attempt
      }),
    });
    assert.equal(sixthValidAttempt.status, 429);

    // Fresh OTP succeeds
    const validOtpReq2 = await fetch(`${srv.baseUrl}/api/booking/track/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: verificationCode, channel: 'email' }),
    });
    assert.equal(validOtpReq2.status, 200);
    const otpReqData2 = (await validOtpReq2.json()) as { challengeId: string };
    assert.equal(sentOtps.length, 2);

    const verifyOkRes = await fetch(`${srv.baseUrl}/api/booking/track/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeId: otpReqData2.challengeId,
        identifier: verificationCode,
        otpCode: sentOtps[1].otpCode,
      }),
    });
    assert.equal(verifyOkRes.status, 200);
    const trackedBody = (await verifyOkRes.json()) as {
      trackingToken: string;
      reservation: {
        maskedGuestName: string;
        displayStatus: string;
        isValidForArrival: boolean;
        confirmationDocumentAvailable: boolean;
        receiptDocumentAvailable: boolean;
        guestEmail?: string;
        guestTelephone?: string;
        verificationNotes?: string;
      };
    };

    assert.ok(trackedBody.trackingToken);
    assert.equal(trackedBody.reservation.displayStatus, 'Confirmed — Valid Reservation');
    assert.equal(trackedBody.reservation.isValidForArrival, true);
    assert.equal(trackedBody.reservation.confirmationDocumentAvailable, true);
    assert.equal(trackedBody.reservation.receiptDocumentAvailable, true);
    // Privacy assertions: masked guest name & NO private PII or staff notes exposed
    assert.notEqual(trackedBody.reservation.maskedGuestName, 'Amina Wanjiku');
    assert.ok(trackedBody.reservation.maskedGuestName.startsWith('A'));
    assert.equal(trackedBody.reservation.guestEmail, undefined);
    assert.equal(trackedBody.reservation.guestTelephone, undefined);
    assert.equal(trackedBody.reservation.verificationNotes, undefined);

    // Public verified PDF Confirmation & Receipt downloads succeed while Confirmed
    const pubConfPdf = await fetch(`${srv.baseUrl}/api/booking/track/document/confirmation`, {
      headers: { Authorization: `Bearer ${trackedBody.trackingToken}` },
    });
    assert.equal(pubConfPdf.status, 200);
    const pubConfBuf = Buffer.from(await pubConfPdf.arrayBuffer());
    assert.equal(pubConfBuf.subarray(0, 5).toString('utf8'), '%PDF-');

    const pubReceiptPdf = await fetch(`${srv.baseUrl}/api/booking/track/document/receipt`, {
      headers: { Authorization: `Bearer ${trackedBody.trackingToken}` },
    });
    assert.equal(pubReceiptPdf.status, 200);

    // 6. Staff Cancels Reservation -> Immediate Public Tracking & PDF Download Invalidation
    const cancelRes = await fetch(`${srv.baseUrl}/api/admin/reservations/${resId}/cancel`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer booking-mgr-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ reason: 'Guest cancelled prior to arrival' }),
    });
    assert.equal(cancelRes.status, 200);

    // Tracked session immediately reflects Cancelled & disables documents
    const afterCancelSession = await fetch(`${srv.baseUrl}/api/booking/track/session`, {
      headers: { Authorization: `Bearer ${trackedBody.trackingToken}` },
    });
    assert.equal(afterCancelSession.status, 200);
    const afterCancelData = (await afterCancelSession.json()) as {
      reservation: {
        displayStatus: string;
        isValidForArrival: boolean;
        confirmationDocumentAvailable: boolean;
        receiptDocumentAvailable: boolean;
      };
    };
    assert.equal(afterCancelData.reservation.displayStatus, 'Cancelled');
    assert.equal(afterCancelData.reservation.isValidForArrival, false);
    assert.equal(afterCancelData.reservation.confirmationDocumentAvailable, false);
    assert.equal(afterCancelData.reservation.receiptDocumentAvailable, false);

    // Public PDF download is now strictly blocked (409)
    const cancelledPublicPdf = await fetch(
      `${srv.baseUrl}/api/booking/track/document/confirmation`,
      { headers: { Authorization: `Bearer ${trackedBody.trackingToken}` } }
    );
    assert.equal(cancelledPublicPdf.status, 409);

    // Staff Verify Code immediately reports invalid
    const staffVerifyCancelled = await fetch(
      `${srv.baseUrl}/api/admin/reservations/verify-code/${encodeURIComponent(verificationCode)}`,
      { headers: { Authorization: 'Bearer booking-mgr-token' } }
    );
    assert.equal(staffVerifyCancelled.status, 200);
    const verifyCancelledData = (await staffVerifyCancelled.json()) as { valid: boolean };
    assert.equal(verifyCancelledData.valid, false);

    // Archival staff PDF inspection remains available with explicit CANCELLED / ARCHIVAL SNAPSHOT
    const staffArchivalPdf = await fetch(
      `${srv.baseUrl}/api/admin/reservations/${resId}/documents/confirmation`,
      { headers: { Authorization: 'Bearer booking-mgr-token' } }
    );
    assert.equal(staffArchivalPdf.status, 200);
    const staffArchivalRaw = extractPdfText(Buffer.from(await staffArchivalPdf.arrayBuffer()));
    assert.ok(staffArchivalRaw.includes('CANCELLED'));

    // 7. Honest Unconfigured Delivery Test (no Email/SMS providers configured)
    const unconfiguredDeps: ReservationServiceDeps = {
      dbPath: path.join(tmpDir, 'unconfigured.db'),
      evidenceDir: path.join(tmpDir, 'evidence-unconf'),
      trackingTokenSecret: 'test-tracking-hmac-secret-at-least-32-chars',
      skipFirestoreMirror: true,
      now: () => simulatedNowMs,
      fetchImpl: (async () => new Response('{}', { status: 404 })) as typeof fetch,
      auth: makeAuthMock(),
      firestoreDb: makeFirestoreMock(),
    };
    const srvUnconf = await startTestServer(unconfiguredDeps);
    try {
      // Optional integrations check: /api/booking/track/capabilities reports false without blocking
      const capsUnconfRes = await fetch(`${srvUnconf.baseUrl}/api/booking/track/capabilities`);
      assert.equal(capsUnconfRes.status, 200);
      const capsUnconfBody = (await capsUnconfRes.json()) as {
        emailConfigured: boolean;
        smsConfigured: boolean;
        anyConfigured: boolean;
      };
      assert.deepEqual(capsUnconfBody, {
        emailConfigured: false,
        smsConfigured: false,
        anyConfigured: false,
      });

      const unconfSettingsRes = await fetch(`${srvUnconf.baseUrl}/api/admin/payment-settings`, {
        headers: { Authorization: 'Bearer owner-token' },
      });
      assert.equal(unconfSettingsRes.status, 200);
      const unconfSettingsBody = (await unconfSettingsRes.json()) as {
        integrations: {
          email: { configured: boolean };
          sms: { configured: boolean };
          otpVerification: { configured: boolean; note: string };
          pmsWebhook: { configured: boolean };
          externalPmsKey: { configured: boolean };
        };
      };
      assert.equal(unconfSettingsBody.integrations.email.configured, false);
      assert.equal(unconfSettingsBody.integrations.sms.configured, false);
      assert.equal(unconfSettingsBody.integrations.otpVerification.configured, false);
      assert.equal(
        unconfSettingsBody.integrations.otpVerification.note.includes('NOT CONFIGURED'),
        true
      );
      assert.equal(unconfSettingsBody.integrations.pmsWebhook.configured, false);
      assert.equal(unconfSettingsBody.integrations.externalPmsKey.configured, false);

      // Public OTP request returns honest 503 OTP_DELIVERY_UNAVAILABLE without leaking env var names
      const unconfOtpRes = await fetch(`${srvUnconf.baseUrl}/api/booking/track/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: 'AMJ-20261205-TEST01', channel: 'email' }),
      });
      assert.equal(unconfOtpRes.status, 503);
      const unconfOtpBody = (await unconfOtpRes.json()) as { code: string; error: string };
      assert.equal(unconfOtpBody.code, 'OTP_DELIVERY_UNAVAILABLE');
      assert.equal(unconfOtpBody.error.includes('RESEND_'), false);
      assert.equal(unconfOtpBody.error.includes('TWILIO_'), false);

      // Tariff, hold, pay, accept with unconfigured providers -> reports 'unconfigured' honestly
      await fetch(`${srvUnconf.baseUrl}/api/admin/tariffs/sync`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer owner-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          suites: [
            {
              id: 'luxury-kilimanjaro-tent',
              name: 'Kilimanjaro View Tent',
              capacityAdults: 2,
              capacityChildren: 1,
              nightlyRate: 250,
              currency: 'USD',
              unitCount: 1,
              additionalCharges: [],
              published: true,
            },
          ],
        }),
      });
      await fetch(`${srvUnconf.baseUrl}/api/admin/payment-settings`, {
        method: 'PUT',
        headers: {
          Authorization: 'Bearer owner-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          defaultCurrency: 'USD',
          supportedCurrencies: ['USD'],
          paymentHoldMinutes: 45,
          verificationDeadlineHours: 24,
          globalCharges: [],
          methods: [
            {
              id: 'bank-wire',
              type: 'bank_transfer',
              label: 'Bank Transfer',
              enabled: true,
              instructions: 'Pay full total.',
              accountDetails: 'Camp Bank Account',
              referenceRules: 'Quote ref',
              requireTransactionRef: true,
            },
          ],
        }),
      });
      const h2 = (await (
        await fetch(`${srvUnconf.baseUrl}/api/reservations`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            accommodationId: 'luxury-kilimanjaro-tent',
            checkIn: '2026-12-25',
            checkOut: '2026-12-26',
            adults: 1,
            children: 0,
            guestName: 'Daniel Lekishon',
            guestEmail: 'daniel@example.com',
            guestTelephone: '+254700000111',
          }),
        })
      ).json()) as { reservation: { id: string; reservationReference: string } };

      await fetch(
        `${srvUnconf.baseUrl}/api/reservations/${h2.reservation.reservationReference}/payment-confirmation`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            guestName: 'Daniel Lekishon',
            guestEmail: 'daniel@example.com',
            paymentMethodId: 'bank-wire',
            amountPaid: 250,
            transactionReference: 'WIRE-UNCONF-01',
            confirmationMessage: 'Bank transfer sent in full.',
          }),
        }
      );

      const acceptUnconf = (await (
        await fetch(`${srvUnconf.baseUrl}/api/admin/reservations/${h2.reservation.id}/accept`, {
          method: 'POST',
          headers: {
            Authorization: 'Bearer booking-mgr-token',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({}),
        })
      ).json()) as {
        reservation: {
          confirmationReference: string;
          emailDeliveryStatus: string;
          smsDeliveryStatus: string;
        };
      };
      assert.match(acceptUnconf.reservation.confirmationReference, AMJ_CODE_REGEX);
      assert.equal(acceptUnconf.reservation.emailDeliveryStatus, 'unconfigured');
      assert.equal(acceptUnconf.reservation.smsDeliveryStatus, 'unconfigured');

      // Admin PDF download STILL works even when Email/SMS/Webhook/GBP/PMS providers aren't configured
      const adminPdfUnconf = await fetch(
        `${srvUnconf.baseUrl}/api/admin/reservations/${h2.reservation.id}/documents/confirmation`,
        { headers: { Authorization: 'Bearer booking-mgr-token' } }
      );
      assert.equal(adminPdfUnconf.status, 200);

      // Internal check-in & check-out also succeed with zero optional external integrations
      const checkInUnconf = await fetch(
        `${srvUnconf.baseUrl}/api/admin/reservations/${h2.reservation.id}/check-in`,
        {
          method: 'POST',
          headers: { Authorization: 'Bearer booking-mgr-token', 'Content-Type': 'application/json' },
          body: '{}',
        }
      );
      assert.equal(checkInUnconf.status, 200);
      const checkOutUnconf = await fetch(
        `${srvUnconf.baseUrl}/api/admin/reservations/${h2.reservation.id}/check-out`,
        {
          method: 'POST',
          headers: { Authorization: 'Bearer booking-mgr-token', 'Content-Type': 'application/json' },
          body: '{}',
        }
      );
      assert.equal(checkOutUnconf.status, 200);
    } finally {
      await srvUnconf.close();
    }

    // 7b. Partial channel server (Email configured, SMS NOT configured)
    const emailOnlyDeps: ReservationServiceDeps = {
      dbPath: path.join(tmpDir, 'email-only.db'),
      evidenceDir: path.join(tmpDir, 'evidence-email-only'),
      trackingTokenSecret: 'test-tracking-hmac-secret-at-least-32-chars',
      skipFirestoreMirror: true,
      now: () => simulatedNowMs,
      fetchImpl: (async () => new Response('{}', { status: 404 })) as typeof fetch,
      auth: makeAuthMock(),
      firestoreDb: makeFirestoreMock(),
      sendEmail: deps.sendEmail,
    };
    const srvEmailOnly = await startTestServer(emailOnlyDeps);
    try {
      const capsRes = await fetch(`${srvEmailOnly.baseUrl}/api/booking/track/capabilities`);
      assert.equal(capsRes.status, 200);
      const caps = (await capsRes.json()) as {
        emailConfigured: boolean;
        smsConfigured: boolean;
        anyConfigured: boolean;
      };
      assert.deepEqual(caps, {
        emailConfigured: true,
        smsConfigured: false,
        anyConfigured: true,
      });

      const smsBlockedRes = await fetch(`${srvEmailOnly.baseUrl}/api/booking/track/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: 'AMJ-20261205-TEST01', channel: 'sms' }),
      });
      assert.equal(smsBlockedRes.status, 503);
      const smsBlockedBody = (await smsBlockedRes.json()) as { code: string; error: string };
      assert.equal(smsBlockedBody.code, 'OTP_CHANNEL_UNAVAILABLE');
      assert.equal(smsBlockedBody.error.includes('TWILIO_'), false);

      const emailAllowedRes = await fetch(`${srvEmailOnly.baseUrl}/api/booking/track/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: 'AMJ-20261205-TEST01', channel: 'email' }),
      });
      assert.equal(emailAllowedRes.status, 200);
    } finally {
      await srvEmailOnly.close();
    }

    // Configured server capabilities endpoint check
    const capsFullRes = await fetch(`${srv.baseUrl}/api/booking/track/capabilities`);
    assert.equal(capsFullRes.status, 200);
    assert.deepEqual(await capsFullRes.json(), {
      emailConfigured: true,
      smsConfigured: true,
      anyConfigured: true,
    });

    // 8. Owner Booking, Payment & Booking Confirmation Settings + Integrations + PDF Refresh + Auto-Send Controls
    const getInitialSettingsRes = await fetch(`${srv.baseUrl}/api/admin/payment-settings`, {
      headers: { Authorization: 'Bearer owner-token' },
    });
    assert.equal(getInitialSettingsRes.status, 200);
    const initialBundle = (await getInitialSettingsRes.json()) as {
      settings: {
        fullPaymentRequired: boolean;
        checkInTime: string;
        checkOutTime: string;
      };
      integrations: {
        email: { configured: boolean; provider: string };
        sms: { configured: boolean; provider: string };
        otpVerification: { configured: boolean };
        pmsWebhook: { configured: boolean };
        externalPmsKey: { configured: boolean };
      };
    };
    assert.equal(initialBundle.settings.fullPaymentRequired, true);
    assert.equal(initialBundle.integrations.email.configured, true);
    assert.equal(initialBundle.integrations.sms.configured, true);
    assert.equal(JSON.stringify(initialBundle.integrations).includes('secret'), false);

    // Non-owner booking manager MUST NOT be allowed to overwrite owner settings
    const forbiddenPutRes = await fetch(`${srv.baseUrl}/api/admin/payment-settings`, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer booking-mgr-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });
    assert.equal(forbiddenPutRes.status, 403);

    // Owner updates Booking, Payment & Confirmation Settings (with autoSendSmsOnConfirm disabled)
    const customUpdateRes = await fetch(`${srv.baseUrl}/api/admin/payment-settings`, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer owner-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        defaultCurrency: 'USD',
        supportedCurrencies: ['USD', 'KES'],
        paymentHoldMinutes: 90,
        verificationDeadlineHours: 12,
        fullPaymentRequired: false, // Server MUST ignore attempts to weaken 100% full-payment rule
        fullPaymentPolicyText: '100% full upfront payment required prior to gate check-in.',
        checkInTime: '13:30 EAT',
        checkOutTime: '10:30 EAT',
        cancellationInstructions: 'Notify Manjaro reservations desk 7 days before arrival.',
        guestConfirmationMessage: 'Karibu Amboseli Manjaro — your Kibo suite is ready!',
        arrivalInstructions: 'Report to Kimana Wildlife Gate with AMJ code and ID.',
        autoSendEmailOnConfirm: true,
        autoSendSmsOnConfirm: false,
        pdfContact: {
          businessName: 'AMBOSELI MANJARO SANCTUARY',
          secondaryBrand: 'AMBOSELI MANJARO LUXURY CAMP',
          email: 'bookings@amboselimanjari.example',
          phone: '+254799111222',
          whatsapp: '+254799111222',
          website: 'www.amboselimanjari.example',
          locationLine: 'Kimana Corridor, Amboseli',
        },
        globalCharges: [],
        methods: [
          {
            id: 'mpesa-paybill',
            type: 'mpesa',
            label: 'Official M-PESA Paybill',
            enabled: true,
            paybillOrTillNumber: '522533',
            instructions: 'Use Lipa na M-PESA Paybill option.',
            accountDetails: 'Paybill 522533 — Account: Reservation Ref',
            referenceRules: 'Enter AMJ reference as Account No.',
            requireTransactionRef: true,
          },
          {
            id: 'card-disabled',
            type: 'card',
            label: 'Card Gateway',
            enabled: false,
            instructions: 'Disabled',
            accountDetails: '',
            referenceRules: '',
            requireTransactionRef: true,
            gatewayConfigured: false,
          },
        ],
      }),
    });
    assert.equal(customUpdateRes.status, 200);
    const updatedBundle = (await customUpdateRes.json()) as {
      settings: {
        fullPaymentRequired: boolean;
        paymentHoldMinutes: number;
        verificationDeadlineHours: number;
        checkInTime: string;
        checkOutTime: string;
        cancellationInstructions: string;
        guestConfirmationMessage: string;
        arrivalInstructions: string;
        autoSendEmailOnConfirm: boolean;
        autoSendSmsOnConfirm: boolean;
        pdfContact: { businessName: string; phone: string };
        methods: Array<{ id: string; paybillOrTillNumber?: string }>;
      };
      integrations: { email: { configured: boolean } };
    };
    assert.equal(updatedBundle.settings.fullPaymentRequired, true);
    assert.equal(updatedBundle.settings.paymentHoldMinutes, 90);
    assert.equal(updatedBundle.settings.verificationDeadlineHours, 12);
    assert.equal(updatedBundle.settings.checkInTime, '13:30 EAT');
    assert.equal(updatedBundle.settings.checkOutTime, '10:30 EAT');
    assert.equal(updatedBundle.settings.autoSendSmsOnConfirm, false);
    assert.equal(updatedBundle.settings.pdfContact.businessName, 'AMBOSELI MANJARO SANCTUARY');
    assert.equal(updatedBundle.settings.methods[0].paybillOrTillNumber, '522533');

    // Create, pay, and accept a booking under updated settings
    const holdRes2 = await fetch(`${srv.baseUrl}/api/reservations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accommodationId: 'luxury-kilimanjaro-tent',
        checkIn: '2026-12-27',
        checkOut: '2026-12-28',
        adults: 2,
        children: 0,
        guestName: 'Samuel Kiprop',
        guestEmail: 'samuel.kiprop@example.com',
        guestTelephone: '+254722987654',
      }),
    });
    assert.equal(holdRes2.status, 201);
    const holdData2 = (await holdRes2.json()) as {
      reservation: { id: string; reservationReference: string; totalAmount: number };
      enabledPaymentMethods: Array<{ id: string; paybillOrTillNumber?: string }>;
    };
    assert.equal(holdData2.enabledPaymentMethods[0].paybillOrTillNumber, '522533');

    const payRes2 = await fetch(
      `${srv.baseUrl}/api/reservations/${encodeURIComponent(holdData2.reservation.reservationReference)}/payment-confirmation`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guestName: 'Samuel Kiprop',
          guestEmail: 'samuel.kiprop@example.com',
          paymentMethodId: 'mpesa-paybill',
          amountPaid: holdData2.reservation.totalAmount,
          transactionReference: 'MPESA-PAYBILL-9910',
          confirmationMessage: 'Paid in full via Paybill 522533.',
        }),
      }
    );
    assert.equal(payRes2.status, 201);

    const emailCountBefore = sentEmails.length;
    const smsCountBefore = sentSmsMessages.length;

    const acceptRes2 = await fetch(
      `${srv.baseUrl}/api/admin/reservations/${holdData2.reservation.id}/accept`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer booking-mgr-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ assignedUnitLabel: 'Kilimanjaro Tent 01' }),
      }
    );
    assert.equal(acceptRes2.status, 200);
    const acceptData2 = (await acceptRes2.json()) as {
      reservation: {
        confirmationReference: string;
        emailDeliveryStatus: string;
        smsDeliveryStatus: string;
      };
    };
    assert.equal(acceptData2.reservation.emailDeliveryStatus, 'sent');
    assert.equal(acceptData2.reservation.smsDeliveryStatus, 'not_sent');
    assert.equal(sentEmails.length, emailCountBefore + 1);
    assert.equal(sentSmsMessages.length, smsCountBefore); // SMS auto-send was disabled

    const latestEmail = sentEmails[sentEmails.length - 1];
    assert.ok(latestEmail.text.includes('13:30 EAT'));
    assert.ok(latestEmail.text.includes('10:30 EAT'));
    assert.ok(latestEmail.text.includes('Karibu Amboseli Manjaro'));
    assert.ok(latestEmail.text.includes('Report to Kimana Wildlife Gate'));

    const latestConfPdfRaw = extractPdfText(latestEmail.attachments![0].content);
    assert.ok(latestConfPdfRaw.includes('AMBOSELI MANJARO SANCTUARY'));
    assert.ok(latestConfPdfRaw.includes('+254799111222'));
    assert.ok(latestConfPdfRaw.includes('13:30 EAT'));
    assert.ok(latestConfPdfRaw.includes('Report to Kimana Wildlife Gate'));

    // Manual Resend Confirmation explicitly dispatches both Email & SMS even if autoSendSmsOnConfirm is off
    const manualResendRes = await fetch(
      `${srv.baseUrl}/api/admin/reservations/${holdData2.reservation.id}/resend-confirmation`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer booking-mgr-token',
          'Content-Type': 'application/json',
        },
        body: '{}',
      }
    );
    assert.equal(manualResendRes.status, 200);
    const manualResendData = (await manualResendRes.json()) as {
      reservation: { emailDeliveryStatus: string; smsDeliveryStatus: string };
    };
    assert.equal(manualResendData.reservation.emailDeliveryStatus, 'sent');
    assert.equal(manualResendData.reservation.smsDeliveryStatus, 'sent');
    assert.equal(sentSmsMessages.length, smsCountBefore + 1);

    // Public OTP tracking session returns updated check-in/out times, arrival & cancellation instructions without leaking PII
    const otpReq3 = await fetch(`${srv.baseUrl}/api/booking/track/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: acceptData2.reservation.confirmationReference,
        channel: 'email',
      }),
    });
    assert.equal(otpReq3.status, 200);
    const otpData3 = (await otpReq3.json()) as { challengeId: string };
    const otpVerify3 = await fetch(`${srv.baseUrl}/api/booking/track/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeId: otpData3.challengeId,
        identifier: acceptData2.reservation.confirmationReference,
        otpCode: sentOtps[sentOtps.length - 1].otpCode,
      }),
    });
    assert.equal(otpVerify3.status, 200);
    const tracked3 = (await otpVerify3.json()) as {
      reservation: {
        checkInTime: string;
        checkOutTime: string;
        arrivalInstructions: string;
        cancellationInstructions: string;
        guestEmail?: string;
      };
    };
    assert.equal(tracked3.reservation.checkInTime, '13:30 EAT');
    assert.equal(tracked3.reservation.checkOutTime, '10:30 EAT');
    assert.equal(
      tracked3.reservation.arrivalInstructions,
      'Report to Kimana Wildlife Gate with AMJ code and ID.'
    );
    assert.equal(
      tracked3.reservation.cancellationInstructions,
      'Notify Manjaro reservations desk 7 days before arrival.'
    );
    assert.equal(tracked3.reservation.guestEmail, undefined);

    // 9. Official public contact email (info@manjarowildlife.com) across defaults, CMS normalization, PDF contact, and enquiry notifications
    assert.equal(DEFAULT_CONTACT.officialEmail, 'info@manjarowildlife.com');
    assert.equal(DEFAULT_PAYMENT_SETTINGS.pdfContact?.email, 'info@manjarowildlife.com');
    assert.equal(resolveCampDocumentContact().email, 'info@manjarowildlife.com');
    assert.equal(
      normalizeSectionData('contact', { officialEmail: 'manjarowildlife@gmail.com' }).officialEmail,
      'info@manjarowildlife.com'
    );
    assert.equal(sentEmails[0].replyTo, 'info@manjarowildlife.com');
    assert.equal(sentEmails[sentEmails.length - 1].replyTo, 'bookings@amboselimanjari.example');

    const freshDefaultSrv = await startTestServer({
      dbPath: path.join(tmpDir, 'fresh-enquiry-default.db'),
      evidenceDir: path.join(tmpDir, 'evidence-fresh-enquiry'),
      trackingTokenSecret: 'test-tracking-hmac-secret-at-least-32-chars',
      skipFirestoreMirror: true,
      now: () => simulatedNowMs,
      fetchImpl: (async () => new Response('{}', { status: 404 })) as typeof fetch,
      auth: makeAuthMock(),
      firestoreDb: makeFirestoreMock(),
      sendEmail: deps.sendEmail,
    });
    try {
      const enquiryNotifyRes = await fetch(`${freshDefaultSrv.baseUrl}/api/enquiries/notify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enquiryReference: 'enq_test_01',
          guestName: 'Safari Traveller',
          email: 'traveller@example.com',
          telephone: '+254712345678',
          arrivalDate: '2026-12-12',
          departureDate: '2026-12-15',
          adults: 2,
          children: 0,
          accommodationPreference: 'Luxury Tented Suite',
          specialRequests: 'Airport transfer quote',
        }),
      });
      assert.equal(enquiryNotifyRes.status, 200);
      const enquiryNotifyData = (await enquiryNotifyRes.json()) as {
        ok: boolean;
        delivery: { status: string };
      };
      assert.equal(enquiryNotifyData.ok, true);
      assert.equal(enquiryNotifyData.delivery.status, 'sent');
      const enquiryEmailPayload = sentEmails[sentEmails.length - 1];
      assert.equal(enquiryEmailPayload.to, 'info@manjarowildlife.com');
      assert.equal(enquiryEmailPayload.replyTo, 'traveller@example.com');
      assert.equal(enquiryEmailPayload.text.includes('enq_test_01'), true);
    } finally {
      await freshDefaultSrv.close();
    }

    console.log(
      '✓ All Confirmation PDF, Receipt PDF, Email/SMS dispatch, AMJ-XXXX-XXXXXX, OTP tracking, masking, lockout, settings & cancellation invalidation tests passed'
    );
  } finally {
    await srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

runConfirmationAndTrackingTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
