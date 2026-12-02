import type { User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import type {
  AccommodationItem,
  PaymentMethodConfig,
  PaymentSettingsConfig,
  PublicTrackedReservation,
  ReservationAuditEntry,
  ReservationIntegrationStatus,
  ReservationQuote,
  ReservationRecord,
} from '../types/cms';

export class ReservationApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ReservationApiError';
    this.status = status;
    this.code = code;
  }
}

async function parseApiResponse<T>(res: Response): Promise<T> {
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ReservationApiError(
      res.status,
      typeof json.code === 'string' ? json.code : 'RESERVATION_API_ERROR',
      typeof json.error === 'string'
        ? json.error
        : `Reservation request failed (${res.status}).`
    );
  }
  return json as T;
}

async function authorizedJsonFetch<T>(
  user: User,
  url: string,
  options: RequestInit = {},
  retryExpired = true
): Promise<T> {
  const token = await user.getIdToken(!retryExpired);
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`,
    },
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.status === 401 && json.code === 'TOKEN_EXPIRED' && retryExpired) {
    return authorizedJsonFetch<T>(user, url, options, false);
  }
  if (!res.ok) {
    throw new ReservationApiError(
      res.status,
      typeof json.code === 'string' ? json.code : 'RESERVATION_API_ERROR',
      typeof json.error === 'string'
        ? json.error
        : `Reservation staff request failed (${res.status}).`
    );
  }
  return json as T;
}

export interface AvailabilitySuiteSummary {
  id: string;
  name: string;
  subtitle: string;
  capacityAdults: number;
  capacityChildren: number;
  nightlyRate: number | null;
  currency: string;
  unitCount: number;
  occupiedUnits: number;
  availableUnits: number;
  available: boolean;
}

export async function fetchPublicAvailability(params?: {
  accommodationId?: string;
  checkIn?: string;
  checkOut?: string;
}): Promise<{
  suites: AvailabilitySuiteSummary[];
  settings: PaymentSettingsConfig;
}> {
  const qs = new URLSearchParams();
  if (params?.accommodationId) qs.set('accommodationId', params.accommodationId);
  if (params?.checkIn) qs.set('checkIn', params.checkIn);
  if (params?.checkOut) qs.set('checkOut', params.checkOut);
  const url = `/api/reservations/availability${qs.toString() ? `?${qs.toString()}` : ''}`;
  const res = await fetch(url);
  return parseApiResponse(res);
}

export async function requestReservationQuote(payload: {
  accommodationId: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
}): Promise<ReservationQuote> {
  const res = await fetch('/api/reservations/quote', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseApiResponse<{ quote: ReservationQuote }>(res);
  return data.quote;
}

export async function createGuestReservationHold(payload: {
  accommodationId: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  guestName: string;
  guestEmail: string;
  guestTelephone: string;
  specialRequests?: string;
}): Promise<{
  reservation: ReservationRecord;
  enabledPaymentMethods: PaymentMethodConfig[];
  paymentSettings: PaymentSettingsConfig;
}> {
  const res = await fetch('/api/reservations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseApiResponse(res);
}

export async function lookupReservationByReference(
  reference: string,
  email: string
): Promise<{
  reservation: ReservationRecord;
  enabledPaymentMethods: PaymentMethodConfig[];
  paymentSettings: PaymentSettingsConfig;
}> {
  const res = await fetch('/api/reservations/lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reference, email }),
  });
  return parseApiResponse(res);
}

export async function encodeEvidenceFileToBase64(file: File): Promise<{
  fileName: string;
  mimeType: string;
  dataBase64: string;
}> {
  const allowed = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'application/pdf',
  ]);
  if (!allowed.has(file.type.toLowerCase())) {
    throw new Error('Payment proof must be a JPG, PNG, WEBP image, or PDF document.');
  }
  if (file.size <= 0 || file.size > 8 * 1024 * 1024) {
    throw new Error('Payment proof file must be under 8 MB.');
  }
  const dataBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Unable to read selected file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read payment evidence file.'));
    reader.readAsDataURL(file);
  });

  return {
    fileName: file.name,
    mimeType: file.type.toLowerCase(),
    dataBase64,
  };
}

export async function submitPaymentConfirmation(
  reservationReference: string,
  payload: {
    guestName: string;
    guestEmail?: string;
    paymentMethodId: string;
    amountPaid: number;
    transactionReference: string;
    confirmationMessage: string;
    evidenceFile?: {
      fileName: string;
      mimeType: string;
      dataBase64: string;
    } | null;
  }
): Promise<{ reservation: ReservationRecord }> {
  const res = await fetch(
    `/api/reservations/${encodeURIComponent(reservationReference)}/payment-confirmation`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return parseApiResponse(res);
}

// Staff / Owner Admin Helpers
export async function syncAccommodationTariffsToServer(
  user: User,
  accommodations: AccommodationItem[]
): Promise<void> {
  const suites = accommodations.map((a) => ({
    id: a.id,
    name: a.name,
    subtitle: a.subtitle || '',
    capacityAdults: a.capacityAdults,
    capacityChildren: a.capacityChildren,
    nightlyRate: typeof a.nightlyRate === 'number' ? a.nightlyRate : null,
    currency: a.currency || 'USD',
    unitCount: typeof a.unitCount === 'number' && a.unitCount >= 1 ? a.unitCount : 1,
    additionalCharges: Array.isArray(a.additionalCharges) ? a.additionalCharges : [],
    priceDisplay: a.priceDisplay || '',
    published: Boolean(a.published),
  }));
  await authorizedJsonFetch(user, '/api/admin/tariffs/sync', {
    method: 'POST',
    body: JSON.stringify({ suites }),
  });
}

export async function removeAccommodationTariffFromServer(
  user: User,
  suiteId: string
): Promise<void> {
  await authorizedJsonFetch(user, `/api/admin/tariffs/${encodeURIComponent(suiteId)}`, {
    method: 'DELETE',
  });
}

export async function fetchAdminPaymentSettingsBundle(
  user: User
): Promise<{
  settings: PaymentSettingsConfig;
  integrations: ReservationIntegrationStatus;
}> {
  return authorizedJsonFetch<{
    settings: PaymentSettingsConfig;
    integrations: ReservationIntegrationStatus;
  }>(user, '/api/admin/payment-settings');
}

export async function fetchAdminPaymentSettings(
  user: User
): Promise<PaymentSettingsConfig> {
  const data = await fetchAdminPaymentSettingsBundle(user);
  return data.settings;
}

export async function saveAdminPaymentSettingsBundle(
  user: User,
  settings: PaymentSettingsConfig
): Promise<{
  settings: PaymentSettingsConfig;
  integrations: ReservationIntegrationStatus;
}> {
  const data = await authorizedJsonFetch<{
    settings: PaymentSettingsConfig;
    integrations: ReservationIntegrationStatus;
  }>(user, '/api/admin/payment-settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });

  // Also mirror sanitized public payment configuration to Firestore /paymentSettings/public (best effort, strictly schema-whitelisted)
  try {
    await setDoc(doc(db, 'paymentSettings', 'public'), {
      defaultCurrency: data.settings.defaultCurrency,
      supportedCurrencies: data.settings.supportedCurrencies,
      paymentHoldMinutes: data.settings.paymentHoldMinutes,
      verificationDeadlineHours: data.settings.verificationDeadlineHours,
      globalCharges: data.settings.globalCharges,
      methods: data.settings.methods.map((m) => ({
        id: m.id,
        type: m.type,
        label: m.label,
        enabled: m.enabled,
        instructions: m.instructions,
        accountDetails:
          m.accountDetails ||
          (m.paybillOrTillNumber ? `Paybill / Till: ${m.paybillOrTillNumber}` : ''),
        referenceRules: m.referenceRules,
        requireTransactionRef: m.requireTransactionRef,
        ...(m.type === 'card' ? { gatewayConfigured: Boolean(m.gatewayConfigured) } : {}),
      })),
      updatedBy: user.email || user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Firestore paymentSettings public mirror skipped:', err);
  }

  return data;
}

export async function saveAdminPaymentSettings(
  user: User,
  settings: PaymentSettingsConfig
): Promise<PaymentSettingsConfig> {
  const data = await saveAdminPaymentSettingsBundle(user, settings);
  return data.settings;
}

export async function fetchAdminReservations(
  user: User,
  filters?: { search?: string; reservationStatus?: string; paymentStatus?: string }
): Promise<{
  reservations: ReservationRecord[];
  auditLogs: ReservationAuditEntry[];
  expiredSweptCount: number;
}> {
  const qs = new URLSearchParams();
  if (filters?.search) qs.set('search', filters.search);
  if (filters?.reservationStatus) qs.set('reservationStatus', filters.reservationStatus);
  if (filters?.paymentStatus) qs.set('paymentStatus', filters.paymentStatus);
  const url = `/api/admin/reservations${qs.toString() ? `?${qs.toString()}` : ''}`;
  return authorizedJsonFetch(user, url);
}

export async function expireOverdueHoldsNow(user: User): Promise<number> {
  const res = await authorizedJsonFetch<{ expiredCount: number }>(
    user,
    '/api/admin/reservations/expire-overdue',
    { method: 'POST', body: '{}' }
  );
  return res.expiredCount;
}

export async function fetchPrivateEvidenceBlobUrl(
  user: User,
  reservationId: string,
  evidenceId: string
): Promise<string> {
  const token = await user.getIdToken(false);
  const res = await fetch(
    `/api/admin/reservations/${encodeURIComponent(reservationId)}/evidence/${encodeURIComponent(
      evidenceId
    )}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    throw new ReservationApiError(
      res.status,
      typeof json.code === 'string' ? json.code : 'EVIDENCE_FETCH_FAILED',
      typeof json.error === 'string' ? json.error : 'Unable to load private payment evidence.'
    );
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function markReservationUnderVerification(
  user: User,
  reservationId: string,
  verificationNotes: string
): Promise<ReservationRecord> {
  const res = await authorizedJsonFetch<{ reservation: ReservationRecord }>(
    user,
    `/api/admin/reservations/${encodeURIComponent(reservationId)}/under-verification`,
    { method: 'POST', body: JSON.stringify({ verificationNotes }) }
  );
  return res.reservation;
}

export async function acceptReservation(
  user: User,
  reservationId: string,
  payload: { verificationNotes: string; assignedUnitLabel: string }
): Promise<ReservationRecord> {
  const res = await authorizedJsonFetch<{ reservation: ReservationRecord }>(
    user,
    `/api/admin/reservations/${encodeURIComponent(reservationId)}/accept`,
    { method: 'POST', body: JSON.stringify(payload) }
  );
  return res.reservation;
}

export async function rejectReservationPayment(
  user: User,
  reservationId: string,
  payload: { reason: string; verificationNotes?: string; extendHoldMinutes?: number }
): Promise<ReservationRecord> {
  const res = await authorizedJsonFetch<{ reservation: ReservationRecord }>(
    user,
    `/api/admin/reservations/${encodeURIComponent(reservationId)}/reject`,
    { method: 'POST', body: JSON.stringify(payload) }
  );
  return res.reservation;
}

export async function checkInReservation(
  user: User,
  reservationId: string
): Promise<ReservationRecord> {
  const res = await authorizedJsonFetch<{ reservation: ReservationRecord }>(
    user,
    `/api/admin/reservations/${encodeURIComponent(reservationId)}/check-in`,
    { method: 'POST', body: '{}' }
  );
  return res.reservation;
}

export async function checkOutReservation(
  user: User,
  reservationId: string
): Promise<ReservationRecord> {
  const res = await authorizedJsonFetch<{ reservation: ReservationRecord }>(
    user,
    `/api/admin/reservations/${encodeURIComponent(reservationId)}/check-out`,
    { method: 'POST', body: '{}' }
  );
  return res.reservation;
}

export async function cancelReservation(
  user: User,
  reservationId: string,
  reason: string
): Promise<ReservationRecord> {
  const res = await authorizedJsonFetch<{ reservation: ReservationRecord }>(
    user,
    `/api/admin/reservations/${encodeURIComponent(reservationId)}/cancel`,
    { method: 'POST', body: JSON.stringify({ reason }) }
  );
  return res.reservation;
}

// ---------------------------------------------------------------------------
// Public Booking Tracking (OTP-verified session kept in React memory only)
// ---------------------------------------------------------------------------
export interface PublicTrackingCapabilities {
  emailConfigured: boolean;
  smsConfigured: boolean;
  anyConfigured: boolean;
}

export async function fetchPublicTrackingCapabilities(): Promise<PublicTrackingCapabilities> {
  const res = await fetch('/api/booking/track/capabilities');
  return parseApiResponse(res);
}

export async function requestPublicTrackingOtp(
  identifier: string,
  channel: 'email' | 'sms'
): Promise<{
  accepted: boolean;
  challengeId: string | null;
  maskedDestination: string;
  expiresInMinutes: number;
  message: string;
}> {
  const res = await fetch('/api/booking/track/request-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, channel }),
  });
  return parseApiResponse(res);
}

export async function verifyPublicTrackingOtp(
  challengeId: string | null,
  identifier: string,
  otpCode: string
): Promise<{
  trackingToken: string;
  expiresAt: string;
  reservation: PublicTrackedReservation;
}> {
  const res = await fetch('/api/booking/track/verify-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ challengeId, identifier, otpCode }),
  });
  return parseApiResponse(res);
}

export async function fetchTrackedBookingSession(
  trackingToken: string
): Promise<PublicTrackedReservation> {
  const res = await fetch('/api/booking/track/session', {
    headers: { Authorization: `Bearer ${trackingToken}` },
  });
  const data = await parseApiResponse<{ reservation: PublicTrackedReservation }>(res);
  return data.reservation;
}

function parseDownloadFilename(res: Response, fallbackName: string): string {
  const disp = res.headers.get('Content-Disposition') || '';
  const match = disp.match(/filename="([^"]+)"/i);
  return match?.[1] ? match[1] : fallbackName;
}

export async function downloadTrackedBookingPdfBlob(
  trackingToken: string,
  docType: 'confirmation' | 'receipt'
): Promise<{ blobUrl: string; filename: string }> {
  const res = await fetch(`/api/booking/track/document/${docType}`, {
    headers: { Authorization: `Bearer ${trackingToken}` },
  });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    throw new ReservationApiError(
      res.status,
      typeof json.code === 'string' ? json.code : 'PDF_DOWNLOAD_FAILED',
      typeof json.error === 'string'
        ? json.error
        : 'Unable to download booking document.'
    );
  }
  const blob = await res.blob();
  const filename = parseDownloadFilename(res, `Amboseli-Manjaro-${docType}.pdf`);
  return { blobUrl: URL.createObjectURL(blob), filename };
}

// ---------------------------------------------------------------------------
// Admin Booking Documents & Verification Code Lookup
// ---------------------------------------------------------------------------
export async function fetchAdminDocumentPdfBlobUrl(
  user: User,
  reservationId: string,
  docType: 'confirmation' | 'receipt',
  disposition: 'inline' | 'attachment' = 'inline',
  retryExpired = true
): Promise<{ blobUrl: string; filename: string }> {
  const token = await user.getIdToken(!retryExpired);
  const res = await fetch(
    `/api/admin/reservations/${encodeURIComponent(
      reservationId
    )}/documents/${docType}?disposition=${disposition}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (res.status === 401 && retryExpired) {
    return fetchAdminDocumentPdfBlobUrl(user, reservationId, docType, disposition, false);
  }
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    throw new ReservationApiError(
      res.status,
      typeof json.code === 'string' ? json.code : 'ADMIN_PDF_FETCH_FAILED',
      typeof json.error === 'string' ? json.error : 'Unable to load booking document PDF.'
    );
  }
  const blob = await res.blob();
  const filename = parseDownloadFilename(res, `Amboseli-Manjaro-${docType}.pdf`);
  return { blobUrl: URL.createObjectURL(blob), filename };
}

export async function regenerateAdminReservationDocuments(
  user: User,
  reservationId: string
): Promise<ReservationRecord> {
  const res = await authorizedJsonFetch<{ reservation: ReservationRecord }>(
    user,
    `/api/admin/reservations/${encodeURIComponent(reservationId)}/documents/regenerate`,
    { method: 'POST', body: '{}' }
  );
  return res.reservation;
}

export async function resendAdminBookingConfirmation(
  user: User,
  reservationId: string
): Promise<ReservationRecord> {
  const res = await authorizedJsonFetch<{ reservation: ReservationRecord }>(
    user,
    `/api/admin/reservations/${encodeURIComponent(reservationId)}/resend-confirmation`,
    { method: 'POST', body: '{}' }
  );
  return res.reservation;
}

export async function verifyAdminBookingCode(
  user: User,
  code: string
): Promise<{
  found: boolean;
  valid: boolean;
  verdict: string;
  reservation: ReservationRecord | null;
}> {
  return authorizedJsonFetch(
    user,
    `/api/admin/reservations/verify-code/${encodeURIComponent(code.trim())}`
  );
}

