import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  adminAuth,
  adminDb,
  FIREBASE_PROJECT_ID,
  FIRESTORE_DATABASE_ID,
  isAdminIamOrCredentialError,
} from './firebaseAdmin.ts';
import {
  AuthorizationError,
  PRIMARY_OWNER_EMAIL,
  type StaffAccountRecord,
  type StaffAuthDeps,
  verifyBearerToken,
} from './staffAuthService.ts';
import {
  FULL_PAYMENT_POLICY_HEADING,
  FULL_PAYMENT_POLICY_TEXT,
  generateBookingConfirmationPdfBuffer,
  generatePaymentReceiptPdfBuffer,
  resolveCampDocumentContact,
  type CampBookingPdfSettings,
  type CampDocumentContactInfo,
} from './pdfService.ts';
import {
  dispatchBookingEnquiryNotification,
  dispatchConfirmedBookingNotifications,
  dispatchTrackingOtpNotification,
  normalizePhoneForSms,
  validateEmailAddress,
  type ChannelDeliveryResult,
  type NotificationTransportHooks,
} from './notificationService.ts';
import type {
  AdditionalChargeConfig,
  BookingPdfContactConfig,
  ChargeCalculationType,
  DeliveryChannelStatus,
  PaymentEvidenceMetadata,
  PaymentMethodConfig,
  PaymentMethodType,
  PaymentSettingsConfig,
  PaymentStatus,
  PaymentSubmissionRecord,
  PublicTrackedReservation,
  QuoteChargeLine,
  ReservationAuditEntry,
  ReservationIntegrationStatus,
  ReservationQuote,
  ReservationRecord,
  ReservationStatus,
  TrackingDisplayStatus,
} from '../src/types/cms.ts';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EVIDENCE_ID_REGEX = /^[a-f0-9]{24,64}$/;
const MAX_EVIDENCE_BYTES = 8 * 1024 * 1024; // 8 MB
const TRACKING_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

const ALLOWED_EVIDENCE_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

export interface StoredSuiteTariff {
  id: string;
  name: string;
  subtitle: string;
  capacityAdults: number;
  capacityChildren: number;
  nightlyRate: number | null;
  currency: string;
  unitCount: number;
  additionalCharges: AdditionalChargeConfig[];
  priceDisplay: string;
  published: boolean;
  updatedAt: string;
}

export interface ReservationServiceDeps {
  dbPath?: string;
  evidenceDir?: string;
  auth?: StaffAuthDeps['auth'];
  firestoreDb?: StaffAuthDeps['db'];
  fetchImpl?: typeof fetch;
  integrationApiKey?: string;
  webhookUrl?: string;
  now?: () => number;
  sendEmail?: NotificationTransportHooks['sendEmail'];
  sendSms?: NotificationTransportHooks['sendSms'];
  sendOtpNotification?: (params: {
    reservationReference: string;
    channel: 'email' | 'sms';
    destination: string;
    otpCode: string;
    expiresInMinutes: number;
  }) => Promise<ChannelDeliveryResult>;
  trackingTokenSecret?: string;
  contactOverrides?: Partial<CampDocumentContactInfo>;
  skipFirestoreMirror?: boolean;
}

export interface VerifiedBookingStaff {
  uid: string;
  email: string;
  role: string;
}

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettingsConfig = {
  defaultCurrency: 'USD',
  supportedCurrencies: ['USD', 'KES', 'EUR'],
  paymentHoldMinutes: 30,
  verificationDeadlineHours: 24,
  fullPaymentRequired: true,
  fullPaymentPolicyText: FULL_PAYMENT_POLICY_TEXT,
  checkInTime: '12:00 PM',
  checkOutTime: '10:00 AM',
  cancellationInstructions:
    'Full payment (100%) is required to confirm reservations. Cancellation or date-change requests must be submitted in writing with your reservation reference prior to arrival.',
  guestConfirmationMessage:
    'Thank you for confirming your reservation at AMBOSELI MANJARO. Your full payment has been verified and we look forward to welcoming you.',
  arrivalInstructions:
    'Present your Unique Booking Verification Code (AMJ-XXXX-XXXXXX) and a valid passport or national ID at the Amboseli National Park gate and camp reception.',
  autoSendEmailOnConfirm: true,
  autoSendSmsOnConfirm: true,
  pdfContact: resolveCampDocumentContact(),
  globalCharges: [],
  methods: [
    {
      id: 'mpesa',
      type: 'mpesa',
      label: 'M-PESA Mobile Money',
      enabled: false,
      paybillOrTillNumber: '',
      instructions: '',
      accountDetails: '',
      referenceRules: 'Enter your Reservation Reference as the M-PESA Account / Reference.',
      requireTransactionRef: true,
    },
    {
      id: 'bank_transfer',
      type: 'bank_transfer',
      label: 'Bank Transfer (EFT / Swift)',
      enabled: false,
      instructions: '',
      accountDetails: '',
      referenceRules: 'Include your Reservation Reference in the bank transfer narration.',
      requireTransactionRef: true,
    },
    {
      id: 'card',
      type: 'card',
      label: 'Card Payment',
      enabled: false,
      instructions: '',
      accountDetails: '',
      referenceRules: 'Enter the authorised card payment transaction reference.',
      requireTransactionRef: true,
      gatewayConfigured: false,
    },
    {
      id: 'other',
      type: 'other',
      label: 'Other Approved Method',
      enabled: false,
      instructions: '',
      accountDetails: '',
      referenceRules: 'Include your Reservation Reference and payment confirmation code.',
      requireTransactionRef: true,
    },
  ],
};

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function nowMs(deps?: ReservationServiceDeps): number {
  return deps?.now ? deps.now() : Date.now();
}

function nowIso(deps?: ReservationServiceDeps): string {
  return new Date(nowMs(deps)).toISOString();
}

function parseUtcDate(dateStr: string): number {
  if (!DATE_REGEX.test(dateStr)) {
    throw new AuthorizationError(400, 'INVALID_DATE', `Invalid date format "${dateStr}". Use YYYY-MM-DD.`);
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const ts = Date.UTC(y, m - 1, d);
  const check = new Date(ts);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    throw new AuthorizationError(400, 'INVALID_DATE', `Calendar date "${dateStr}" does not exist.`);
  }
  return ts;
}

function calculateNights(checkIn: string, checkOut: string): number {
  const startMs = parseUtcDate(checkIn);
  const endMs = parseUtcDate(checkOut);
  const diffDays = Math.round((endMs - startMs) / (24 * 60 * 60 * 1000));
  if (diffDays < 1) {
    throw new AuthorizationError(
      400,
      'INVALID_DATE_RANGE',
      'Check-out date must be at least 1 night after check-in date.'
    );
  }
  if (diffDays > 90) {
    throw new AuthorizationError(
      400,
      'MAX_STAY_EXCEEDED',
      'Online reservations are supported up to 90 nights per booking.'
    );
  }
  return diffDays;
}

function sanitizeCurrency(raw: unknown, fallback = 'USD'): string {
  const s = typeof raw === 'string' ? raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
  return s.length >= 3 && s.length <= 10 ? s : fallback;
}

function sanitizeChargeList(raw: unknown): AdditionalChargeConfig[] {
  if (!Array.isArray(raw)) return [];
  const validTypes = new Set<ChargeCalculationType>([
    'per_stay',
    'per_night',
    'per_guest',
    'per_guest_per_night',
  ]);
  const out: AdditionalChargeConfig[] = [];
  for (const entry of raw.slice(0, 10)) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const label = typeof rec.label === 'string' ? rec.label.trim().slice(0, 120) : '';
    const amount = typeof rec.amount === 'number' ? rec.amount : Number(rec.amount);
    const chargeType = validTypes.has(rec.chargeType as ChargeCalculationType)
      ? (rec.chargeType as ChargeCalculationType)
      : 'per_stay';
    if (!label || !Number.isFinite(amount) || amount < 0 || amount > 10_000_000) continue;
    out.push({
      id:
        typeof rec.id === 'string' && rec.id.trim()
          ? rec.id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
          : `chg_${out.length + 1}`,
      label,
      amount: roundMoney(amount),
      chargeType,
    });
  }
  return out;
}

function computeChargeLines(
  charges: AdditionalChargeConfig[],
  nights: number,
  adults: number,
  children: number
): QuoteChargeLine[] {
  const guests = Math.max(1, adults + children);
  return charges.map((c) => {
    let multiplier = 1;
    switch (c.chargeType) {
      case 'per_night':
        multiplier = nights;
        break;
      case 'per_guest':
        multiplier = guests;
        break;
      case 'per_guest_per_night':
        multiplier = guests * nights;
        break;
      case 'per_stay':
      default:
        multiplier = 1;
        break;
    }
    return {
      id: c.id,
      label: c.label,
      chargeType: c.chargeType,
      unitAmount: roundMoney(c.amount),
      computedAmount: roundMoney(c.amount * multiplier),
    };
  });
}

function getDefaultDbPath(deps?: ReservationServiceDeps): string {
  return (
    deps?.dbPath ||
    process.env.MANJARO_RESERVATION_DB_PATH ||
    path.resolve(process.cwd(), 'data/manjaro_reservations.db')
  );
}

function getDefaultEvidenceDir(deps?: ReservationServiceDeps): string {
  return (
    deps?.evidenceDir ||
    process.env.MANJARO_EVIDENCE_DIR ||
    path.resolve(process.cwd(), 'data/private-evidence')
  );
}

const dbCache = new Map<string, DatabaseSync>();

function getReservationDb(deps?: ReservationServiceDeps): DatabaseSync {
  const dbPath = getDefaultDbPath(deps);
  const existing = dbCache.get(dbPath);
  if (existing) return existing;

  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS accommodation_tariffs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      capacity_adults INTEGER NOT NULL DEFAULT 2,
      capacity_children INTEGER NOT NULL DEFAULT 0,
      nightly_rate REAL,
      currency TEXT NOT NULL DEFAULT 'USD',
      unit_count INTEGER NOT NULL DEFAULT 1,
      additional_charges_json TEXT NOT NULL DEFAULT '[]',
      price_display TEXT NOT NULL DEFAULT '',
      published INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_settings (
      id TEXT PRIMARY KEY,
      settings_json TEXT NOT NULL,
      updated_by TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reservations (
      id TEXT PRIMARY KEY,
      reservation_reference TEXT NOT NULL UNIQUE,
      confirmation_reference TEXT UNIQUE,
      accommodation_id TEXT NOT NULL,
      accommodation_name TEXT NOT NULL,
      assigned_unit_label TEXT,
      check_in TEXT NOT NULL,
      check_out TEXT NOT NULL,
      nights INTEGER NOT NULL,
      adults INTEGER NOT NULL,
      children INTEGER NOT NULL,
      nightly_rate REAL NOT NULL,
      currency TEXT NOT NULL,
      accommodation_subtotal REAL NOT NULL,
      additional_charges_json TEXT NOT NULL,
      additional_charges_total REAL NOT NULL,
      total_amount REAL NOT NULL,
      guest_name TEXT NOT NULL,
      guest_email TEXT NOT NULL,
      guest_telephone TEXT NOT NULL,
      special_requests TEXT NOT NULL DEFAULT '',
      payment_status TEXT NOT NULL,
      reservation_status TEXT NOT NULL,
      hold_expires_at TEXT NOT NULL,
      verification_deadline_at TEXT NOT NULL,
      payment_method_id TEXT,
      payment_method_label TEXT,
      reported_amount_paid REAL,
      transaction_reference TEXT,
      payment_confirmation_message TEXT,
      payment_submitted_at TEXT,
      evidence_json TEXT,
      verified_by_uid TEXT,
      verified_by_email TEXT,
      verified_at TEXT,
      verification_notes TEXT NOT NULL DEFAULT '',
      rejection_reason TEXT NOT NULL DEFAULT '',
      checked_in_at TEXT,
      checked_out_at TEXT,
      notification_status TEXT NOT NULL DEFAULT 'pending',
      notification_detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_res_dates ON reservations (accommodation_id, check_in, check_out);
    CREATE INDEX IF NOT EXISTS idx_res_status ON reservations (reservation_status, payment_status);
    CREATE INDEX IF NOT EXISTS idx_res_tx ON reservations (transaction_reference);

    CREATE TABLE IF NOT EXISTS payment_submissions (
      id TEXT PRIMARY KEY,
      reservation_id TEXT NOT NULL,
      reservation_reference TEXT NOT NULL,
      guest_name TEXT NOT NULL,
      payment_method_id TEXT NOT NULL,
      payment_method_label TEXT NOT NULL,
      amount_paid REAL NOT NULL,
      currency TEXT NOT NULL,
      transaction_reference TEXT NOT NULL,
      normalized_tx_ref TEXT NOT NULL,
      confirmation_message TEXT NOT NULL,
      evidence_json TEXT,
      status TEXT NOT NULL,
      rejection_reason TEXT NOT NULL DEFAULT '',
      submitted_at TEXT NOT NULL,
      FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reservation_audit_logs (
      id TEXT PRIMARY KEY,
      reservation_id TEXT,
      reservation_reference TEXT,
      action TEXT NOT NULL,
      actor_type TEXT NOT NULL,
      actor_identifier TEXT NOT NULL,
      summary TEXT NOT NULL,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_audit_res ON reservation_audit_logs (reservation_id, created_at);

    CREATE TABLE IF NOT EXISTS reservation_documents (
      id TEXT PRIMARY KEY,
      reservation_id TEXT NOT NULL,
      doc_type TEXT NOT NULL,
      document_number TEXT NOT NULL,
      pdf_blob BLOB NOT NULL,
      sha256 TEXT NOT NULL,
      created_at TEXT NOT NULL,
      invalidated_at TEXT,
      UNIQUE(reservation_id, doc_type),
      FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tracking_otp_challenges (
      id TEXT PRIMARY KEY,
      reservation_id TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      channel TEXT NOT NULL,
      destination_masked TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 5,
      expires_at TEXT NOT NULL,
      verified_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tracking_rate_limits (
      rate_key TEXT PRIMARY KEY,
      window_start_ms INTEGER NOT NULL,
      attempt_count INTEGER NOT NULL DEFAULT 0,
      locked_until_ms INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS server_secrets (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const existingCols = new Set(
    (
      db.prepare('PRAGMA table_info(reservations)').all() as Array<{ name: string }>
    ).map((col) => col.name)
  );
  const migrations: Array<[string, string]> = [
    ['confirmation_document_number', 'TEXT'],
    ['receipt_number', 'TEXT'],
    ['documents_generated_at', 'TEXT'],
    ['email_delivery_status', "TEXT NOT NULL DEFAULT 'not_sent'"],
    ['email_delivery_detail', "TEXT NOT NULL DEFAULT ''"],
    ['email_delivered_at', 'TEXT'],
    ['sms_delivery_status', "TEXT NOT NULL DEFAULT 'not_sent'"],
    ['sms_delivery_detail', "TEXT NOT NULL DEFAULT ''"],
    ['sms_delivered_at', 'TEXT'],
  ];
  for (const [colName, colDef] of migrations) {
    if (!existingCols.has(colName)) {
      db.exec(`ALTER TABLE reservations ADD COLUMN ${colName} ${colDef}`);
    }
  }

  dbCache.set(dbPath, db);
  return db;
}

function appendAuditLog(
  db: DatabaseSync,
  entry: {
    reservationId?: string | null;
    reservationReference?: string | null;
    action: string;
    actorType: 'guest' | 'staff' | 'system' | 'integration';
    actorIdentifier: string;
    summary: string;
    details?: Record<string, unknown>;
    createdAt: string;
  }
): void {
  const id = `aud_${crypto.randomBytes(10).toString('hex')}`;
  db.prepare(
    `INSERT INTO reservation_audit_logs
      (id, reservation_id, reservation_reference, action, actor_type, actor_identifier, summary, details_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    entry.reservationId ?? null,
    entry.reservationReference ?? null,
    entry.action,
    entry.actorType,
    entry.actorIdentifier.slice(0, 160),
    entry.summary.slice(0, 500),
    JSON.stringify(entry.details ?? {}),
    entry.createdAt
  );
}

function rowToReservation(row: Record<string, unknown>): ReservationRecord {
  let additionalCharges: QuoteChargeLine[] = [];
  let evidence: PaymentEvidenceMetadata | null = null;
  try {
    additionalCharges = JSON.parse(String(row.additional_charges_json || '[]')) as QuoteChargeLine[];
  } catch {
    additionalCharges = [];
  }
  try {
    evidence = row.evidence_json
      ? (JSON.parse(String(row.evidence_json)) as PaymentEvidenceMetadata)
      : null;
  } catch {
    evidence = null;
  }

  return {
    id: String(row.id),
    reservationReference: String(row.reservation_reference),
    confirmationReference: row.confirmation_reference ? String(row.confirmation_reference) : null,
    accommodationId: String(row.accommodation_id),
    accommodationName: String(row.accommodation_name),
    assignedUnitLabel: row.assigned_unit_label ? String(row.assigned_unit_label) : null,
    checkIn: String(row.check_in),
    checkOut: String(row.check_out),
    nights: Number(row.nights),
    adults: Number(row.adults),
    children: Number(row.children),
    nightlyRate: Number(row.nightly_rate),
    currency: String(row.currency),
    accommodationSubtotal: Number(row.accommodation_subtotal),
    additionalCharges,
    additionalChargesTotal: Number(row.additional_charges_total),
    totalAmount: Number(row.total_amount),
    guestName: String(row.guest_name),
    guestEmail: String(row.guest_email),
    guestTelephone: String(row.guest_telephone),
    specialRequests: String(row.special_requests || ''),
    paymentStatus: String(row.payment_status) as PaymentStatus,
    reservationStatus: String(row.reservation_status) as ReservationStatus,
    holdExpiresAt: String(row.hold_expires_at),
    verificationDeadlineAt: String(row.verification_deadline_at),
    paymentMethodId: row.payment_method_id ? String(row.payment_method_id) : null,
    paymentMethodLabel: row.payment_method_label ? String(row.payment_method_label) : null,
    reportedAmountPaid:
      row.reported_amount_paid === null || row.reported_amount_paid === undefined
        ? null
        : Number(row.reported_amount_paid),
    transactionReference: row.transaction_reference ? String(row.transaction_reference) : null,
    paymentConfirmationMessage: row.payment_confirmation_message
      ? String(row.payment_confirmation_message)
      : null,
    paymentSubmittedAt: row.payment_submitted_at ? String(row.payment_submitted_at) : null,
    evidence,
    verifiedByUid: row.verified_by_uid ? String(row.verified_by_uid) : null,
    verifiedByEmail: row.verified_by_email ? String(row.verified_by_email) : null,
    verifiedAt: row.verified_at ? String(row.verified_at) : null,
    verificationNotes: String(row.verification_notes || ''),
    rejectionReason: String(row.rejection_reason || ''),
    checkedInAt: row.checked_in_at ? String(row.checked_in_at) : null,
    checkedOutAt: row.checked_out_at ? String(row.checked_out_at) : null,
    notificationStatus: String(row.notification_status || 'pending'),
    notificationDetail: String(row.notification_detail || ''),
    confirmationDocumentNumber: row.confirmation_document_number
      ? String(row.confirmation_document_number)
      : null,
    receiptNumber: row.receipt_number ? String(row.receipt_number) : null,
    documentsGeneratedAt: row.documents_generated_at ? String(row.documents_generated_at) : null,
    emailDeliveryStatus: (row.email_delivery_status
      ? String(row.email_delivery_status)
      : 'not_sent') as DeliveryChannelStatus,
    emailDeliveryDetail: String(row.email_delivery_detail || ''),
    emailDeliveredAt: row.email_delivered_at ? String(row.email_delivered_at) : null,
    smsDeliveryStatus: (row.sms_delivery_status
      ? String(row.sms_delivery_status)
      : 'not_sent') as DeliveryChannelStatus,
    smsDeliveryDetail: String(row.sms_delivery_detail || ''),
    smsDeliveredAt: row.sms_delivered_at ? String(row.sms_delivered_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function rowToSuiteTariff(row: Record<string, unknown>): StoredSuiteTariff {
  let additionalCharges: AdditionalChargeConfig[] = [];
  try {
    additionalCharges = sanitizeChargeList(JSON.parse(String(row.additional_charges_json || '[]')));
  } catch {
    additionalCharges = [];
  }
  return {
    id: String(row.id),
    name: String(row.name),
    subtitle: String(row.subtitle || ''),
    capacityAdults: Number(row.capacity_adults),
    capacityChildren: Number(row.capacity_children),
    nightlyRate:
      row.nightly_rate === null || row.nightly_rate === undefined ? null : Number(row.nightly_rate),
    currency: String(row.currency || 'USD'),
    unitCount: Math.max(1, Number(row.unit_count || 1)),
    additionalCharges,
    priceDisplay: String(row.price_display || ''),
    published: Boolean(row.published),
    updatedAt: String(row.updated_at),
  };
}

function decodeFirestoreValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return undefined;
  const v = val as Record<string, unknown>;
  if ('stringValue' in v) return String(v.stringValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return String(v.timestampValue);
  if ('arrayValue' in v) {
    const arr = (v.arrayValue as { values?: unknown[] })?.values;
    return Array.isArray(arr) ? arr.map(decodeFirestoreValue) : [];
  }
  if ('mapValue' in v) {
    const fields = (v.mapValue as { fields?: Record<string, unknown> })?.fields || {};
    const obj: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(fields)) {
      obj[k] = decodeFirestoreValue(fv);
    }
    return obj;
  }
  return undefined;
}

function decodeFirestoreDocument(docObj: Record<string, unknown>): Record<string, unknown> {
  const fields = (docObj.fields as Record<string, unknown>) || {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeFirestoreValue(v);
  }
  const namePath = typeof docObj.name === 'string' ? docObj.name : '';
  out.id = namePath.split('/').pop() || '';
  return out;
}

export async function hydrateFromFirestorePublicRest(deps?: ReservationServiceDeps): Promise<void> {
  const fetchImpl = deps?.fetchImpl ?? fetch;
  const db = getReservationDb(deps);
  const ts = nowIso(deps);

  try {
    const accCountRow = db
      .prepare('SELECT COUNT(*) as cnt FROM accommodation_tariffs')
      .get() as { cnt: number };

    if (accCountRow.cnt === 0) {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        FIREBASE_PROJECT_ID
      )}/databases/${encodeURIComponent(FIRESTORE_DATABASE_ID)}/documents/accommodations?pageSize=100`;
      const resp = await fetchImpl(url);
      if (resp.ok) {
        const json = (await resp.json().catch(() => ({}))) as {
          documents?: Record<string, unknown>[];
        };
        if (Array.isArray(json.documents)) {
          for (const rawDoc of json.documents) {
            const parsed = decodeFirestoreDocument(rawDoc);
            if (!parsed.id || !parsed.name || parsed.published !== true) continue;
            upsertSuiteTariffInDb(
              db,
              {
                id: String(parsed.id),
                name: String(parsed.name),
                subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle : '',
                capacityAdults: Number(parsed.capacityAdults || 2),
                capacityChildren: Number(parsed.capacityChildren || 0),
                nightlyRate:
                  typeof parsed.nightlyRate === 'number' && Number.isFinite(parsed.nightlyRate)
                    ? parsed.nightlyRate
                    : null,
                currency: typeof parsed.currency === 'string' ? parsed.currency : 'USD',
                unitCount: typeof parsed.unitCount === 'number' ? parsed.unitCount : 1,
                additionalCharges: sanitizeChargeList(parsed.additionalCharges),
                priceDisplay: typeof parsed.priceDisplay === 'string' ? parsed.priceDisplay : '',
                published: true,
              },
              ts
            );
          }
        }
      }
    }

    const settingsRow = db
      .prepare('SELECT id FROM payment_settings WHERE id = ?')
      .get('public') as { id: string } | undefined;

    if (!settingsRow) {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        FIREBASE_PROJECT_ID
      )}/databases/${encodeURIComponent(FIRESTORE_DATABASE_ID)}/documents/paymentSettings/public`;
      const resp = await fetchImpl(url);
      if (resp.ok) {
        const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
        if (json.fields) {
          const parsed = decodeFirestoreDocument(json);
          const sanitized = sanitizePaymentSettingsInput(parsed, ts);
          db.prepare(
            `INSERT OR REPLACE INTO payment_settings (id, settings_json, updated_by, updated_at)
             VALUES (?, ?, ?, ?)`
          ).run('public', JSON.stringify(sanitized), sanitized.updatedBy || 'firestore_sync', ts);
        }
      }
    }
  } catch {
    // Public hydration is best-effort for offline/isolated test environments
  }
}

function upsertSuiteTariffInDb(
  db: DatabaseSync,
  suite: Omit<StoredSuiteTariff, 'updatedAt'>,
  ts: string
): void {
  const cleanId = suite.id.trim().slice(0, 128);
  const cleanName = suite.name.trim().slice(0, 140);
  if (!cleanId || !cleanName) {
    throw new AuthorizationError(400, 'INVALID_SUITE', 'Accommodation ID and name are required.');
  }
  const rate =
    suite.nightlyRate === null || suite.nightlyRate === undefined
      ? null
      : Number(suite.nightlyRate);
  if (rate !== null && (!Number.isFinite(rate) || rate < 0 || rate > 10_000_000)) {
    throw new AuthorizationError(400, 'INVALID_RATE', 'Nightly rate must be a non-negative number.');
  }
  const unitCount = Math.max(1, Math.min(200, Math.floor(Number(suite.unitCount || 1))));
  const charges = sanitizeChargeList(suite.additionalCharges);

  db.prepare(
    `INSERT INTO accommodation_tariffs
      (id, name, subtitle, capacity_adults, capacity_children, nightly_rate, currency, unit_count, additional_charges_json, price_display, published, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      subtitle = excluded.subtitle,
      capacity_adults = excluded.capacity_adults,
      capacity_children = excluded.capacity_children,
      nightly_rate = excluded.nightly_rate,
      currency = excluded.currency,
      unit_count = excluded.unit_count,
      additional_charges_json = excluded.additional_charges_json,
      price_display = excluded.price_display,
      published = excluded.published,
      updated_at = excluded.updated_at`
  ).run(
    cleanId,
    cleanName,
    (suite.subtitle || '').trim().slice(0, 200),
    Math.max(1, Math.min(20, Math.floor(Number(suite.capacityAdults || 2)))),
    Math.max(0, Math.min(20, Math.floor(Number(suite.capacityChildren || 0)))),
    rate !== null ? roundMoney(rate) : null,
    sanitizeCurrency(suite.currency, 'USD'),
    unitCount,
    JSON.stringify(charges),
    (suite.priceDisplay || '').trim().slice(0, 120),
    suite.published ? 1 : 0,
    ts
  );
}

function sanitizePdfContactInput(raw: unknown): BookingPdfContactConfig {
  const defaults = resolveCampDocumentContact();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }
  const c = raw as Record<string, unknown>;
  const cleanWebsite =
    typeof c.website === 'string' && c.website.trim()
      ? c.website
          .trim()
          .replace(/^https?:\/\//i, '')
          .replace(/\/+$/, '')
          .slice(0, 160)
      : defaults.website;

  const rawEmail = typeof c.email === 'string' && c.email.trim() ? c.email.trim().slice(0, 160) : '';
  const resolvedEmail =
    rawEmail && rawEmail.toLowerCase() !== 'manjarowildlife@gmail.com'
      ? rawEmail
      : defaults.email;

  return {
    businessName:
      typeof c.businessName === 'string' && c.businessName.trim()
        ? c.businessName.trim().slice(0, 160)
        : defaults.businessName,
    secondaryBrand:
      typeof c.secondaryBrand === 'string' && c.secondaryBrand.trim()
        ? c.secondaryBrand.trim().slice(0, 160)
        : defaults.secondaryBrand,
    email: resolvedEmail,
    phone: typeof c.phone === 'string' ? c.phone.trim().slice(0, 80) : defaults.phone,
    whatsapp: typeof c.whatsapp === 'string' ? c.whatsapp.trim().slice(0, 80) : defaults.whatsapp,
    website: cleanWebsite,
    locationLine:
      typeof c.locationLine === 'string' && c.locationLine.trim()
        ? c.locationLine.trim().slice(0, 240)
        : defaults.locationLine,
  };
}

export function sanitizePaymentSettingsInput(
  raw: Record<string, unknown>,
  ts: string,
  updatedBy?: string
): PaymentSettingsConfig {
  const defaultCurrency = sanitizeCurrency(raw.defaultCurrency, 'USD');
  const rawSupported = Array.isArray(raw.supportedCurrencies)
    ? raw.supportedCurrencies.map((c) => sanitizeCurrency(c, '')).filter(Boolean)
    : ['USD', 'KES', 'EUR'];
  const supportedCurrencies = Array.from(new Set([defaultCurrency, ...rawSupported])).slice(0, 12);

  const holdNum = Number(raw.paymentHoldMinutes);
  const paymentHoldMinutes =
    Number.isFinite(holdNum) && holdNum >= 5 && holdNum <= 1440 ? Math.round(holdNum) : 30;

  const verifyNum = Number(raw.verificationDeadlineHours);
  const verificationDeadlineHours =
    Number.isFinite(verifyNum) && verifyNum >= 1 && verifyNum <= 168
      ? Math.round(verifyNum)
      : 24;

  const globalCharges = sanitizeChargeList(raw.globalCharges);

  const fullPaymentPolicyText =
    typeof raw.fullPaymentPolicyText === 'string' && raw.fullPaymentPolicyText.trim()
      ? raw.fullPaymentPolicyText.trim().slice(0, 1000)
      : DEFAULT_PAYMENT_SETTINGS.fullPaymentPolicyText;
  const checkInTime =
    typeof raw.checkInTime === 'string' && raw.checkInTime.trim()
      ? raw.checkInTime.trim().slice(0, 60)
      : DEFAULT_PAYMENT_SETTINGS.checkInTime;
  const checkOutTime =
    typeof raw.checkOutTime === 'string' && raw.checkOutTime.trim()
      ? raw.checkOutTime.trim().slice(0, 60)
      : DEFAULT_PAYMENT_SETTINGS.checkOutTime;
  const cancellationInstructions =
    typeof raw.cancellationInstructions === 'string'
      ? raw.cancellationInstructions.trim().slice(0, 2000)
      : DEFAULT_PAYMENT_SETTINGS.cancellationInstructions;
  const guestConfirmationMessage =
    typeof raw.guestConfirmationMessage === 'string'
      ? raw.guestConfirmationMessage.trim().slice(0, 2000)
      : DEFAULT_PAYMENT_SETTINGS.guestConfirmationMessage;
  const arrivalInstructions =
    typeof raw.arrivalInstructions === 'string'
      ? raw.arrivalInstructions.trim().slice(0, 2000)
      : DEFAULT_PAYMENT_SETTINGS.arrivalInstructions;

  const autoSendEmailOnConfirm = raw.autoSendEmailOnConfirm !== false;
  const autoSendSmsOnConfirm = raw.autoSendSmsOnConfirm !== false;
  const pdfContact = sanitizePdfContactInput(raw.pdfContact);

  const validMethodTypes = new Set<PaymentMethodType>(['mpesa', 'bank_transfer', 'card', 'other']);
  const methods: PaymentMethodConfig[] = [];
  if (Array.isArray(raw.methods)) {
    for (const item of raw.methods.slice(0, 12)) {
      if (!item || typeof item !== 'object') continue;
      const m = item as Record<string, unknown>;
      const type = validMethodTypes.has(m.type as PaymentMethodType)
        ? (m.type as PaymentMethodType)
        : 'other';
      const label = typeof m.label === 'string' ? m.label.trim().slice(0, 100) : '';
      if (!label) continue;
      const id =
        typeof m.id === 'string' && m.id.trim()
          ? m.id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
          : `${type}_${methods.length + 1}`;
      const gatewayConfigured = type === 'card' ? Boolean(m.gatewayConfigured) : undefined;
      // Do not allow enabling Card Payment without authorized gateway flag
      const enabled =
        type === 'card'
          ? Boolean(m.enabled) && Boolean(gatewayConfigured)
          : Boolean(m.enabled);
      const paybillOrTillNumber =
        typeof m.paybillOrTillNumber === 'string'
          ? m.paybillOrTillNumber.trim().slice(0, 80)
          : '';
      methods.push({
        id,
        type,
        label,
        enabled,
        ...(type === 'mpesa' || paybillOrTillNumber ? { paybillOrTillNumber } : {}),
        instructions: typeof m.instructions === 'string' ? m.instructions.trim().slice(0, 2000) : '',
        accountDetails:
          typeof m.accountDetails === 'string' ? m.accountDetails.trim().slice(0, 1000) : '',
        referenceRules:
          typeof m.referenceRules === 'string' ? m.referenceRules.trim().slice(0, 500) : '',
        requireTransactionRef: m.requireTransactionRef !== false,
        ...(type === 'card' ? { gatewayConfigured: Boolean(gatewayConfigured) } : {}),
      });
    }
  }

  return {
    defaultCurrency,
    supportedCurrencies,
    paymentHoldMinutes,
    verificationDeadlineHours,
    fullPaymentRequired: true, // Strictly enforced 100% full payment — no deposits
    fullPaymentPolicyText,
    checkInTime,
    checkOutTime,
    cancellationInstructions,
    guestConfirmationMessage,
    arrivalInstructions,
    autoSendEmailOnConfirm,
    autoSendSmsOnConfirm,
    pdfContact,
    globalCharges,
    methods: methods.length > 0 ? methods : DEFAULT_PAYMENT_SETTINGS.methods,
    updatedBy: updatedBy || (typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined),
    updatedAt: ts,
  };
}

export function getStoredPaymentSettings(deps?: ReservationServiceDeps): PaymentSettingsConfig {
  const db = getReservationDb(deps);
  const row = db
    .prepare('SELECT settings_json FROM payment_settings WHERE id = ?')
    .get('public') as { settings_json: string } | undefined;

  if (!row) {
    return {
      ...DEFAULT_PAYMENT_SETTINGS,
      pdfContact: resolveCampDocumentContact(),
    };
  }
  try {
    const parsed = JSON.parse(row.settings_json) as PaymentSettingsConfig;
    return {
      ...DEFAULT_PAYMENT_SETTINGS,
      ...parsed,
      fullPaymentRequired: true,
      fullPaymentPolicyText: parsed.fullPaymentPolicyText?.trim() || FULL_PAYMENT_POLICY_TEXT,
      checkInTime: parsed.checkInTime?.trim() || DEFAULT_PAYMENT_SETTINGS.checkInTime,
      checkOutTime: parsed.checkOutTime?.trim() || DEFAULT_PAYMENT_SETTINGS.checkOutTime,
      cancellationInstructions:
        typeof parsed.cancellationInstructions === 'string'
          ? parsed.cancellationInstructions
          : DEFAULT_PAYMENT_SETTINGS.cancellationInstructions,
      guestConfirmationMessage:
        typeof parsed.guestConfirmationMessage === 'string'
          ? parsed.guestConfirmationMessage
          : DEFAULT_PAYMENT_SETTINGS.guestConfirmationMessage,
      arrivalInstructions:
        typeof parsed.arrivalInstructions === 'string'
          ? parsed.arrivalInstructions
          : DEFAULT_PAYMENT_SETTINGS.arrivalInstructions,
      autoSendEmailOnConfirm: parsed.autoSendEmailOnConfirm !== false,
      autoSendSmsOnConfirm: parsed.autoSendSmsOnConfirm !== false,
      pdfContact: sanitizePdfContactInput(parsed.pdfContact),
      methods: Array.isArray(parsed.methods) && parsed.methods.length > 0
        ? parsed.methods
        : DEFAULT_PAYMENT_SETTINGS.methods,
      globalCharges: Array.isArray(parsed.globalCharges) ? parsed.globalCharges : [],
    };
  } catch {
    return {
      ...DEFAULT_PAYMENT_SETTINGS,
      pdfContact: resolveCampDocumentContact(),
    };
  }
}

export function getServerIntegrationStatus(
  deps?: ReservationServiceDeps
): ReservationIntegrationStatus {
  const hasResend = Boolean((process.env.RESEND_API_KEY || '').trim());
  const hasSmtp = Boolean((process.env.SMTP_HOST || '').trim());
  const emailConfigured = hasResend || hasSmtp || Boolean(deps?.sendEmail);

  const hasTwilio = Boolean(
    (process.env.TWILIO_ACCOUNT_SID || '').trim() &&
      (process.env.TWILIO_AUTH_TOKEN || '').trim() &&
      (process.env.TWILIO_FROM_NUMBER || '').trim()
  );
  const rawSmsWebhook = (process.env.RESERVATION_SMS_WEBHOOK_URL || '').trim();
  const hasSmsWebhook = Boolean(rawSmsWebhook && /^https:\/\//i.test(rawSmsWebhook));
  const smsConfigured = hasTwilio || hasSmsWebhook || Boolean(deps?.sendSms);

  const rawWebhook = (deps?.webhookUrl ?? process.env.RESERVATION_WEBHOOK_URL ?? '').trim();
  const webhookConfigured = Boolean(rawWebhook && /^https:\/\//i.test(rawWebhook));

  return {
    email: {
      configured: emailConfigured,
      provider: hasResend ? 'Resend API' : hasSmtp ? 'SMTP Server' : 'Not Configured',
      missingEnvVars: emailConfigured ? [] : ['RESEND_API_KEY', 'SMTP_HOST'],
    },
    sms: {
      configured: smsConfigured,
      provider: hasTwilio
        ? 'Twilio SMS'
        : hasSmsWebhook
        ? 'HTTPS SMS Webhook'
        : 'Not Configured',
      missingEnvVars: smsConfigured
        ? []
        : [
            'TWILIO_ACCOUNT_SID',
            'TWILIO_AUTH_TOKEN',
            'TWILIO_FROM_NUMBER',
            'RESERVATION_SMS_WEBHOOK_URL',
          ],
    },
    otpVerification: {
      configured: emailConfigured || smsConfigured || Boolean(deps?.sendOtpNotification),
      note:
        emailConfigured || smsConfigured
          ? 'Guests can verify identity via one-time 6-digit code at /booking/track.'
          : 'NOT CONFIGURED — Optional Email or SMS provider not yet configured on server.',
    },
    pmsWebhook: {
      configured: webhookConfigured,
    },
    externalPmsKey: {
      configured: Boolean(
        (deps?.integrationApiKey ?? process.env.CAMP_INTEGRATION_API_KEY ?? '').trim()
      ),
    },
  };
}

function resolveEffectiveDocumentSettings(deps?: ReservationServiceDeps): {
  settings: PaymentSettingsConfig;
  contactOverrides: Partial<CampDocumentContactInfo>;
  bookingSettings: CampBookingPdfSettings;
} {
  const settings = getStoredPaymentSettings(deps);
  const baseContact = sanitizePdfContactInput(settings.pdfContact);
  const contactOverrides: Partial<CampDocumentContactInfo> = {
    ...baseContact,
    ...(deps?.contactOverrides || {}),
  };
  const bookingSettings: CampBookingPdfSettings = {
    checkInTime: settings.checkInTime,
    checkOutTime: settings.checkOutTime,
    cancellationInstructions: settings.cancellationInstructions,
    guestConfirmationMessage: settings.guestConfirmationMessage,
    arrivalInstructions: settings.arrivalInstructions,
    fullPaymentPolicyText: settings.fullPaymentPolicyText,
  };
  return { settings, contactOverrides, bookingSettings };
}

function expireOverdueHoldsInTx(db: DatabaseSync, ts: string): number {
  const overdue = db
    .prepare(
      `SELECT id, reservation_reference, accommodation_name, hold_expires_at
       FROM reservations
       WHERE reservation_status = 'Awaiting Payment'
         AND payment_status IN ('Awaiting Payment', 'Payment Rejected')
         AND hold_expires_at <= ?`
    )
    .all(ts) as Array<{
    id: string;
    reservation_reference: string;
    accommodation_name: string;
    hold_expires_at: string;
  }>;

  if (overdue.length === 0) return 0;

  const updateStmt = db.prepare(
    `UPDATE reservations
     SET reservation_status = 'Booking Expired',
         updated_at = ?
     WHERE id = ?
       AND reservation_status = 'Awaiting Payment'
       AND payment_status IN ('Awaiting Payment', 'Payment Rejected')`
  );

  const invalidateDocStmt = db.prepare(
    `UPDATE reservation_documents
     SET invalidated_at = ?
     WHERE reservation_id = ? AND invalidated_at IS NULL`
  );

  for (const rec of overdue) {
    updateStmt.run(ts, rec.id);
    invalidateDocStmt.run(ts, rec.id);
    appendAuditLog(db, {
      reservationId: rec.id,
      reservationReference: rec.reservation_reference,
      action: 'HOLD_EXPIRED',
      actorType: 'system',
      actorIdentifier: 'hold_expiry_monitor',
      summary: `Temporary payment hold expired at ${rec.hold_expires_at}; availability released for ${rec.accommodation_name}.`,
      details: { holdExpiresAt: rec.hold_expires_at },
      createdAt: ts,
    });
  }

  return overdue.length;
}

export function expireOverdueHolds(deps?: ReservationServiceDeps): number {
  const db = getReservationDb(deps);
  const ts = nowIso(deps);
  db.exec('BEGIN IMMEDIATE');
  try {
    const count = expireOverdueHoldsInTx(db, ts);
    db.exec('COMMIT');
    return count;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function countOverlappingActiveReservations(
  db: DatabaseSync,
  accommodationId: string,
  checkIn: string,
  checkOut: string,
  excludeReservationId?: string
): Array<Record<string, unknown>> {
  // Active reservations that occupy inventory:
  // Confirmed, Checked In, Under Verification, or non-expired Awaiting Payment (already swept before calling).
  const sql = `
    SELECT id, reservation_reference, assigned_unit_label, reservation_status, payment_status
    FROM reservations
    WHERE accommodation_id = ?
      AND check_in < ?
      AND check_out > ?
      AND reservation_status IN ('Awaiting Payment', 'Under Verification', 'Confirmed', 'Checked In')
      ${excludeReservationId ? 'AND id != ?' : ''}
  `;
  return (
    excludeReservationId
      ? db.prepare(sql).all(accommodationId, checkOut, checkIn, excludeReservationId)
      : db.prepare(sql).all(accommodationId, checkOut, checkIn)
  ) as Array<Record<string, unknown>>;
}

function buildQuoteInternal(
  db: DatabaseSync,
  input: {
    accommodationId: string;
    checkIn: string;
    checkOut: string;
    adults: number;
    children: number;
  },
  settings: PaymentSettingsConfig
): { quote: ReservationQuote; suite: StoredSuiteTariff } {
  const suiteRow = db
    .prepare('SELECT * FROM accommodation_tariffs WHERE id = ?')
    .get(input.accommodationId) as Record<string, unknown> | undefined;

  if (!suiteRow) {
    throw new AuthorizationError(
      404,
      'SUITE_NOT_FOUND',
      'Selected accommodation could not be found in camp tariffs.'
    );
  }
  const suite = rowToSuiteTariff(suiteRow);
  if (!suite.published) {
    throw new AuthorizationError(
      400,
      'SUITE_UNAVAILABLE',
      'Selected accommodation is not currently open for booking.'
    );
  }

  if (suite.nightlyRate === null || !Number.isFinite(suite.nightlyRate) || suite.nightlyRate <= 0) {
    throw new AuthorizationError(
      400,
      'RATE_NOT_CONFIGURED',
      `${suite.name} does not have a nightly tariff configured for instant online payment yet. Please submit a Stay Enquiry or contact camp management.`
    );
  }

  const nights = calculateNights(input.checkIn, input.checkOut);
  const adults = Math.floor(Number(input.adults));
  const children = Math.floor(Number(input.children || 0));

  if (!Number.isFinite(adults) || adults < 1 || adults > suite.capacityAdults) {
    throw new AuthorizationError(
      400,
      'CAPACITY_EXCEEDED',
      `${suite.name} accommodates 1 to ${suite.capacityAdults} adult(s).`
    );
  }
  if (!Number.isFinite(children) || children < 0 || children > suite.capacityChildren) {
    throw new AuthorizationError(
      400,
      'CAPACITY_EXCEEDED',
      `${suite.name} accommodates up to ${suite.capacityChildren} child(ren).`
    );
  }

  const accommodationSubtotal = roundMoney(nights * suite.nightlyRate);
  const combinedCharges = [...suite.additionalCharges, ...settings.globalCharges];
  const chargeLines = computeChargeLines(combinedCharges, nights, adults, children);
  const additionalChargesTotal = roundMoney(
    chargeLines.reduce((acc, line) => acc + line.computedAmount, 0)
  );
  const totalAmount = roundMoney(accommodationSubtotal + additionalChargesTotal);

  const overlaps = countOverlappingActiveReservations(
    db,
    suite.id,
    input.checkIn,
    input.checkOut
  );
  const occupiedUnits = overlaps.length;
  const availableUnits = Math.max(0, suite.unitCount - occupiedUnits);

  return {
    suite,
    quote: {
      accommodationId: suite.id,
      accommodationName: suite.name,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      nights,
      adults,
      children,
      nightlyRate: suite.nightlyRate,
      currency: sanitizeCurrency(suite.currency, settings.defaultCurrency),
      accommodationSubtotal,
      additionalCharges: chargeLines,
      additionalChargesTotal,
      totalAmount,
      totalUnits: suite.unitCount,
      occupiedUnits,
      availableUnits,
      available: availableUnits > 0,
    },
  };
}

export async function getPublicAvailabilityOverview(
  params: {
    accommodationId?: string;
    checkIn?: string;
    checkOut?: string;
  },
  deps?: ReservationServiceDeps
): Promise<{
  suites: Array<{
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
    additionalCharges: AdditionalChargeConfig[];
  }>;
  settings: PaymentSettingsConfig;
}> {
  await hydrateFromFirestorePublicRest(deps);
  const db = getReservationDb(deps);
  const ts = nowIso(deps);

  db.exec('BEGIN IMMEDIATE');
  try {
    expireOverdueHoldsInTx(db, ts);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const settings = getStoredPaymentSettings(deps);
  const hasRange = Boolean(params.checkIn && params.checkOut);
  if (hasRange) {
    calculateNights(params.checkIn!, params.checkOut!);
  }

  const rows = params.accommodationId
    ? (db
        .prepare('SELECT * FROM accommodation_tariffs WHERE id = ? AND published = 1')
        .all(params.accommodationId) as Array<Record<string, unknown>>)
    : (db
        .prepare('SELECT * FROM accommodation_tariffs WHERE published = 1 ORDER BY name ASC')
        .all() as Array<Record<string, unknown>>);

  const suites = rows.map((row) => {
    const suite = rowToSuiteTariff(row);
    const overlaps = hasRange
      ? countOverlappingActiveReservations(db, suite.id, params.checkIn!, params.checkOut!)
      : [];
    const occupiedUnits = overlaps.length;
    const availableUnits = Math.max(0, suite.unitCount - occupiedUnits);
    return {
      id: suite.id,
      name: suite.name,
      subtitle: suite.subtitle,
      capacityAdults: suite.capacityAdults,
      capacityChildren: suite.capacityChildren,
      nightlyRate: suite.nightlyRate,
      currency: suite.currency,
      unitCount: suite.unitCount,
      occupiedUnits,
      availableUnits,
      available: availableUnits > 0,
      additionalCharges: suite.additionalCharges,
    };
  });

  const publicSettings: PaymentSettingsConfig = {
    ...settings,
    methods: settings.methods.filter((m) => m.enabled),
  };

  return { suites, settings: publicSettings };
}

export async function calculateServerReservationQuote(
  input: {
    accommodationId: unknown;
    checkIn: unknown;
    checkOut: unknown;
    adults: unknown;
    children?: unknown;
  },
  deps?: ReservationServiceDeps
): Promise<ReservationQuote> {
  await hydrateFromFirestorePublicRest(deps);
  const db = getReservationDb(deps);
  const ts = nowIso(deps);

  const accommodationId =
    typeof input.accommodationId === 'string' ? input.accommodationId.trim() : '';
  const checkIn = typeof input.checkIn === 'string' ? input.checkIn.trim() : '';
  const checkOut = typeof input.checkOut === 'string' ? input.checkOut.trim() : '';

  if (!accommodationId) {
    throw new AuthorizationError(400, 'SUITE_REQUIRED', 'Please select an accommodation.');
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    expireOverdueHoldsInTx(db, ts);
    const settings = getStoredPaymentSettings(deps);
    const { quote } = buildQuoteInternal(
      db,
      {
        accommodationId,
        checkIn,
        checkOut,
        adults: Number(input.adults ?? 1),
        children: Number(input.children ?? 0),
      },
      settings
    );
    db.exec('COMMIT');
    return quote;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export async function createReservationHold(
  input: {
    accommodationId: unknown;
    checkIn: unknown;
    checkOut: unknown;
    adults: unknown;
    children?: unknown;
    guestName: unknown;
    guestEmail: unknown;
    guestTelephone: unknown;
    specialRequests?: unknown;
  },
  deps?: ReservationServiceDeps
): Promise<{
  reservation: ReservationRecord;
  enabledPaymentMethods: PaymentMethodConfig[];
  paymentSettings: PaymentSettingsConfig;
}> {
  await hydrateFromFirestorePublicRest(deps);
  const db = getReservationDb(deps);

  const accommodationId =
    typeof input.accommodationId === 'string' ? input.accommodationId.trim() : '';
  const checkIn = typeof input.checkIn === 'string' ? input.checkIn.trim() : '';
  const checkOut = typeof input.checkOut === 'string' ? input.checkOut.trim() : '';
  const guestName = typeof input.guestName === 'string' ? input.guestName.trim().slice(0, 120) : '';
  const guestEmail =
    typeof input.guestEmail === 'string' ? input.guestEmail.trim().toLowerCase().slice(0, 160) : '';
  const guestTelephone =
    typeof input.guestTelephone === 'string' ? input.guestTelephone.trim().slice(0, 40) : '';
  const specialRequests =
    typeof input.specialRequests === 'string' ? input.specialRequests.trim().slice(0, 2000) : '';

  if (!accommodationId) {
    throw new AuthorizationError(400, 'SUITE_REQUIRED', 'Please select an accommodation.');
  }
  if (guestName.length < 2) {
    throw new AuthorizationError(400, 'INVALID_GUEST_NAME', 'Guest full name is required.');
  }
  const emailValidation = validateEmailAddress(guestEmail);
  if (!emailValidation.valid) {
    throw new AuthorizationError(400, 'INVALID_EMAIL', 'Please enter a valid email address.');
  }
  const phoneValidation = normalizePhoneForSms(guestTelephone);
  if (!phoneValidation.valid) {
    throw new AuthorizationError(
      400,
      'INVALID_PHONE',
      'Please enter a valid international telephone or WhatsApp number (7–15 digits).'
    );
  }

  const currentMs = nowMs(deps);
  const ts = new Date(currentMs).toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    expireOverdueHoldsInTx(db, ts);
    const settings = getStoredPaymentSettings(deps);
    const enabledMethods = settings.methods.filter((m) => m.enabled);
    if (enabledMethods.length === 0) {
      throw new AuthorizationError(
        503,
        'NO_PAYMENT_METHODS_CONFIGURED',
        'Online payment methods have not been configured by camp management yet. Please submit a Stay Enquiry or contact camp management.'
      );
    }

    const { quote } = buildQuoteInternal(
      db,
      {
        accommodationId,
        checkIn,
        checkOut,
        adults: Number(input.adults ?? 1),
        children: Number(input.children ?? 0),
      },
      settings
    );

    if (!quote.available || quote.availableUnits < 1) {
      throw new AuthorizationError(
        409,
        'ACCOMMODATION_UNAVAILABLE',
        `${quote.accommodationName} has no units available for ${checkIn} to ${checkOut}. Please select different dates or another accommodation.`
      );
    }

    const id = `res_${crypto.randomBytes(10).toString('hex')}`;
    const dateStamp = ts.slice(0, 10).replace(/-/g, '');
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const reservationReference = `AMJ-${dateStamp}-${suffix}`;

    const holdExpiresAt = new Date(
      currentMs + settings.paymentHoldMinutes * 60 * 1000
    ).toISOString();
    const verificationDeadlineAt = new Date(
      currentMs + settings.verificationDeadlineHours * 60 * 60 * 1000
    ).toISOString();

    db.prepare(
      `INSERT INTO reservations (
        id, reservation_reference, confirmation_reference, accommodation_id, accommodation_name,
        assigned_unit_label, check_in, check_out, nights, adults, children, nightly_rate, currency,
        accommodation_subtotal, additional_charges_json, additional_charges_total, total_amount,
        guest_name, guest_email, guest_telephone, special_requests,
        payment_status, reservation_status, hold_expires_at, verification_deadline_at,
        notification_status, notification_detail, created_at, updated_at
      ) VALUES (?, ?, NULL, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      reservationReference,
      quote.accommodationId,
      quote.accommodationName,
      quote.checkIn,
      quote.checkOut,
      quote.nights,
      quote.adults,
      quote.children,
      quote.nightlyRate,
      quote.currency,
      quote.accommodationSubtotal,
      JSON.stringify(quote.additionalCharges),
      quote.additionalChargesTotal,
      quote.totalAmount,
      guestName,
      guestEmail,
      guestTelephone,
      specialRequests,
      'Awaiting Payment',
      'Awaiting Payment',
      holdExpiresAt,
      verificationDeadlineAt,
      'awaiting_payment',
      'Reservation hold created; full payment confirmation required before deadline.',
      ts,
      ts
    );

    appendAuditLog(db, {
      reservationId: id,
      reservationReference,
      action: 'RESERVATION_HOLD_CREATED',
      actorType: 'guest',
      actorIdentifier: guestEmail,
      summary: `Created temporary hold for ${quote.accommodationName} (${quote.checkIn} to ${quote.checkOut}, ${quote.currency} ${quote.totalAmount}). Hold expires ${holdExpiresAt}.`,
      details: {
        nights: quote.nights,
        totalAmount: quote.totalAmount,
        currency: quote.currency,
        holdExpiresAt,
      },
      createdAt: ts,
    });

    const row = db.prepare('SELECT * FROM reservations WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    db.exec('COMMIT');

    return {
      reservation: rowToReservation(row),
      enabledPaymentMethods: enabledMethods,
      paymentSettings: {
        ...settings,
        methods: enabledMethods,
      },
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export async function lookupGuestReservation(
  reference: string,
  guestEmail: string,
  deps?: ReservationServiceDeps
): Promise<{
  reservation: ReservationRecord;
  enabledPaymentMethods: PaymentMethodConfig[];
  paymentSettings: PaymentSettingsConfig;
}> {
  const cleanRef = reference.trim().toUpperCase();
  const cleanEmail = guestEmail.trim().toLowerCase();
  if (!cleanRef || !EMAIL_REGEX.test(cleanEmail)) {
    throw new AuthorizationError(
      400,
      'INVALID_LOOKUP',
      'Valid reservation reference and email address are required.'
    );
  }

  const db = getReservationDb(deps);
  const ts = nowIso(deps);
  db.exec('BEGIN IMMEDIATE');
  try {
    expireOverdueHoldsInTx(db, ts);
    const row = db
      .prepare(
        `SELECT * FROM reservations
         WHERE (UPPER(reservation_reference) = ? OR UPPER(confirmation_reference) = ?)
           AND LOWER(guest_email) = ?`
      )
      .get(cleanRef, cleanRef, cleanEmail) as Record<string, unknown> | undefined;
    db.exec('COMMIT');

    if (!row) {
      throw new AuthorizationError(
        404,
        'RESERVATION_NOT_FOUND',
        'No reservation matched that reference and email address.'
      );
    }

    const settings = getStoredPaymentSettings(deps);
    const enabled = settings.methods.filter((m) => m.enabled);
    return {
      reservation: rowToReservation(row),
      enabledPaymentMethods: enabled,
      paymentSettings: { ...settings, methods: enabled },
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore if already committed
    }
    throw err;
  }
}

function validateAndDecodeEvidence(
  evidenceInput: unknown,
  deps?: ReservationServiceDeps
): { meta: PaymentEvidenceMetadata; buffer: Buffer; ext: string } | null {
  if (!evidenceInput || typeof evidenceInput !== 'object') return null;
  const raw = evidenceInput as Record<string, unknown>;
  const dataBase64 = typeof raw.dataBase64 === 'string' ? raw.dataBase64.trim() : '';
  const mimeType = typeof raw.mimeType === 'string' ? raw.mimeType.trim().toLowerCase() : '';
  const origName = typeof raw.fileName === 'string' ? raw.fileName.trim() : 'payment-proof';

  if (!dataBase64) return null;
  const ext = ALLOWED_EVIDENCE_MIME[mimeType];
  if (!ext) {
    throw new AuthorizationError(
      400,
      'INVALID_EVIDENCE_TYPE',
      'Payment evidence must be a JPG, PNG, WEBP image, or PDF receipt.'
    );
  }

  const stripped = dataBase64.replace(/^data:[^;]+;base64,/i, '');
  const buffer = Buffer.from(stripped, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_EVIDENCE_BYTES) {
    throw new AuthorizationError(
      400,
      'INVALID_EVIDENCE_SIZE',
      'Payment evidence file must be non-empty and under 8 MB.'
    );
  }

  // Verify magic bytes match allowed image or PDF headers
  const isJpg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  const isPdf = buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';

  const magicValid =
    (ext === '.jpg' && isJpg) ||
    (ext === '.png' && isPng) ||
    (ext === '.webp' && isWebp) ||
    (ext === '.pdf' && isPdf);

  if (!magicValid) {
    throw new AuthorizationError(
      400,
      'INVALID_EVIDENCE_SIGNATURE',
      'Uploaded file content does not match its declared JPG, PNG, WEBP, or PDF format.'
    );
  }

  const safeBaseName = path
    .basename(origName)
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);
  const evidenceId = crypto.randomBytes(20).toString('hex');

  return {
    ext,
    buffer,
    meta: {
      evidenceId,
      fileName: safeBaseName || `evidence${ext}`,
      mimeType,
      fileSize: buffer.length,
      uploadedAt: nowIso(deps),
    },
  };
}

export async function submitGuestPaymentConfirmation(
  referenceParam: string,
  input: {
    guestName: unknown;
    guestEmail?: unknown;
    paymentMethodId: unknown;
    amountPaid: unknown;
    transactionReference: unknown;
    confirmationMessage: unknown;
    evidenceFile?: unknown;
  },
  deps?: ReservationServiceDeps
): Promise<{
  reservation: ReservationRecord;
  submission: PaymentSubmissionRecord;
}> {
  const db = getReservationDb(deps);
  const cleanRef = referenceParam.trim().toUpperCase();
  const guestName = typeof input.guestName === 'string' ? input.guestName.trim().slice(0, 120) : '';
  const paymentMethodId =
    typeof input.paymentMethodId === 'string' ? input.paymentMethodId.trim() : '';
  const transactionReference =
    typeof input.transactionReference === 'string'
      ? input.transactionReference.trim().slice(0, 140)
      : '';
  const confirmationMessage =
    typeof input.confirmationMessage === 'string'
      ? input.confirmationMessage.trim().slice(0, 2500)
      : '';
  const amountPaidNum = Number(input.amountPaid);

  if (!cleanRef) {
    throw new AuthorizationError(400, 'REFERENCE_REQUIRED', 'Reservation reference is required.');
  }
  if (guestName.length < 2) {
    throw new AuthorizationError(400, 'INVALID_GUEST_NAME', 'Guest full name is required.');
  }
  if (!paymentMethodId) {
    throw new AuthorizationError(400, 'PAYMENT_METHOD_REQUIRED', 'Please select the payment method used.');
  }
  if (!Number.isFinite(amountPaidNum) || amountPaidNum <= 0) {
    throw new AuthorizationError(400, 'INVALID_AMOUNT', 'Please enter a valid payment amount.');
  }
  if (transactionReference.length < 3) {
    throw new AuthorizationError(
      400,
      'TX_REF_REQUIRED',
      'A valid payment transaction reference / code is required.'
    );
  }
  if (confirmationMessage.length < 4) {
    throw new AuthorizationError(
      400,
      'CONFIRMATION_MESSAGE_REQUIRED',
      'Please enter your payment confirmation message or transfer details.'
    );
  }

  // Decode & verify optional screenshot BEFORE acquiring write transaction
  const decodedEvidence = validateAndDecodeEvidence(input.evidenceFile, deps);
  let writtenEvidencePath: string | null = null;

  const ts = nowIso(deps);
  const normalizedTxRef = transactionReference.toLowerCase().replace(/\s+/g, '');

  db.exec('BEGIN IMMEDIATE');
  try {
    expireOverdueHoldsInTx(db, ts);

    const row = db
      .prepare('SELECT * FROM reservations WHERE UPPER(reservation_reference) = ?')
      .get(cleanRef) as Record<string, unknown> | undefined;

    if (!row) {
      throw new AuthorizationError(
        404,
        'RESERVATION_NOT_FOUND',
        'No reservation matched that reservation reference.'
      );
    }

    const reservation = rowToReservation(row);

    // Optional email check if caller provided guestEmail
    if (typeof input.guestEmail === 'string' && input.guestEmail.trim()) {
      if (input.guestEmail.trim().toLowerCase() !== reservation.guestEmail.toLowerCase()) {
        throw new AuthorizationError(
          403,
          'RESERVATION_EMAIL_MISMATCH',
          'Guest email does not match the reservation record.'
        );
      }
    }

    if (reservation.reservationStatus === 'Booking Expired') {
      throw new AuthorizationError(
        410,
        'HOLD_EXPIRED',
        'This temporary accommodation hold has expired. Please start a new reservation check to confirm current availability.'
      );
    }
    if (reservation.reservationStatus === 'Cancelled') {
      throw new AuthorizationError(
        409,
        'RESERVATION_CANCELLED',
        'This reservation has been cancelled.'
      );
    }
    if (
      reservation.reservationStatus === 'Confirmed' ||
      reservation.reservationStatus === 'Checked In' ||
      reservation.reservationStatus === 'Checked Out'
    ) {
      throw new AuthorizationError(
        409,
        'RESERVATION_ALREADY_CONFIRMED',
        'This reservation is already confirmed and paid in full.'
      );
    }

    if (
      reservation.paymentStatus === 'Payment Submitted' ||
      reservation.paymentStatus === 'Under Verification' ||
      reservation.paymentStatus === 'Payment Verified'
    ) {
      throw new AuthorizationError(
        409,
        'PAYMENT_ALREADY_SUBMITTED',
        'A payment confirmation has already been submitted for this reservation and is awaiting staff verification.'
      );
    }

    // Require 100% full payment
    const roundedPaid = roundMoney(amountPaidNum);
    if (roundedPaid + 0.001 < reservation.totalAmount) {
      throw new AuthorizationError(
        400,
        'PARTIAL_PAYMENT_NOT_ALLOWED',
        `Full payment (100%) of ${reservation.currency} ${reservation.totalAmount.toFixed(2)} is required. Reported amount ${reservation.currency} ${roundedPaid.toFixed(2)} is insufficient.`
      );
    }

    // Prevent duplicate use of the same transaction reference across active/verified submissions
    const duplicateTx = db
      .prepare(
        `SELECT id, reservation_reference, status
         FROM payment_submissions
         WHERE normalized_tx_ref = ?
           AND status IN ('submitted', 'under_verification', 'verified')`
      )
      .get(normalizedTxRef) as
      | { id: string; reservation_reference: string; status: string }
      | undefined;

    if (duplicateTx) {
      throw new AuthorizationError(
        409,
        'DUPLICATE_TRANSACTION_REF',
        `Transaction reference "${transactionReference}" has already been submitted on reservation ${duplicateTx.reservation_reference}.`
      );
    }

    const settings = getStoredPaymentSettings(deps);
    const chosenMethod = settings.methods.find((m) => m.id === paymentMethodId && m.enabled);
    if (!chosenMethod) {
      throw new AuthorizationError(
        400,
        'INVALID_PAYMENT_METHOD',
        'Selected payment method is not enabled by camp management.'
      );
    }

    if (decodedEvidence) {
      const evidenceDir = getDefaultEvidenceDir(deps);
      fs.mkdirSync(evidenceDir, { recursive: true });
      const targetPath = path.resolve(
        evidenceDir,
        `${decodedEvidence.meta.evidenceId}${decodedEvidence.ext}`
      );
      if (!targetPath.startsWith(path.resolve(evidenceDir) + path.sep)) {
        throw new AuthorizationError(500, 'EVIDENCE_PATH_ERROR', 'Invalid evidence storage path.');
      }
      fs.writeFileSync(targetPath, decodedEvidence.buffer, { mode: 0o600 });
      writtenEvidencePath = targetPath;
    }

    const submissionId = `pay_${crypto.randomBytes(10).toString('hex')}`;
    const evidenceJson = decodedEvidence ? JSON.stringify(decodedEvidence.meta) : null;

    db.prepare(
      `INSERT INTO payment_submissions (
        id, reservation_id, reservation_reference, guest_name, payment_method_id,
        payment_method_label, amount_paid, currency, transaction_reference, normalized_tx_ref,
        confirmation_message, evidence_json, status, rejection_reason, submitted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', '', ?)`
    ).run(
      submissionId,
      reservation.id,
      reservation.reservationReference,
      guestName,
      chosenMethod.id,
      chosenMethod.label,
      roundedPaid,
      reservation.currency,
      transactionReference,
      normalizedTxRef,
      confirmationMessage,
      evidenceJson,
      ts
    );

    // Move reservation to Under Verification (Hold preserved past payment deadline!)
    // Payment status becomes Payment Submitted — NEVER Payment Verified / Confirmed!
    db.prepare(
      `UPDATE reservations
       SET payment_status = 'Payment Submitted',
           reservation_status = 'Under Verification',
           payment_method_id = ?,
           payment_method_label = ?,
           reported_amount_paid = ?,
           transaction_reference = ?,
           payment_confirmation_message = ?,
           payment_submitted_at = ?,
           evidence_json = ?,
           rejection_reason = '',
           notification_status = 'awaiting_verification',
           notification_detail = 'PAYMENT SUBMITTED — AWAITING VERIFICATION by camp staff.',
           updated_at = ?
       WHERE id = ?`
    ).run(
      chosenMethod.id,
      chosenMethod.label,
      roundedPaid,
      transactionReference,
      confirmationMessage,
      ts,
      evidenceJson,
      ts,
      reservation.id
    );

    appendAuditLog(db, {
      reservationId: reservation.id,
      reservationReference: reservation.reservationReference,
      action: 'PAYMENT_CONFIRMATION_SUBMITTED',
      actorType: 'guest',
      actorIdentifier: reservation.guestEmail,
      summary: `Guest submitted full payment confirmation (${chosenMethod.label}, ${reservation.currency} ${roundedPaid.toFixed(2)}, Tx: ${transactionReference}).`,
      details: {
        submissionId,
        paymentMethodId: chosenMethod.id,
        amountPaid: roundedPaid,
        transactionReference,
        hasEvidence: Boolean(decodedEvidence),
      },
      createdAt: ts,
    });

    const updatedRow = db
      .prepare('SELECT * FROM reservations WHERE id = ?')
      .get(reservation.id) as Record<string, unknown>;

    db.exec('COMMIT');

    return {
      reservation: rowToReservation(updatedRow),
      submission: {
        id: submissionId,
        reservationId: reservation.id,
        reservationReference: reservation.reservationReference,
        guestName,
        paymentMethodId: chosenMethod.id,
        paymentMethodLabel: chosenMethod.label,
        amountPaid: roundedPaid,
        currency: reservation.currency,
        transactionReference,
        confirmationMessage,
        evidence: decodedEvidence?.meta ?? null,
        status: 'submitted',
        submittedAt: ts,
      },
    };
  } catch (err) {
    db.exec('ROLLBACK');
    if (writtenEvidencePath && fs.existsSync(writtenEvidencePath)) {
      try {
        fs.unlinkSync(writtenEvidencePath);
      } catch {
        // best effort cleanup
      }
    }
    throw err;
  }
}

export async function verifyBookingStaffCaller(
  authorizationHeader: string | undefined,
  deps?: ReservationServiceDeps,
  options?: { requireOwner?: boolean; allowContentManager?: boolean; requireContentManager?: boolean }
): Promise<VerifiedBookingStaff> {
  const caller = await verifyBearerToken(authorizationHeader, deps?.auth ?? adminAuth);
  const rawToken = (authorizationHeader || '').slice('Bearer '.length).trim();

  if (caller.email === PRIMARY_OWNER_EMAIL && caller.emailVerified) {
    return {
      uid: caller.uid,
      email: caller.email,
      role: 'OWNER',
    };
  }

  let staffRecord: Partial<StaffAccountRecord> | null = null;
  const firestoreDb = deps?.firestoreDb ?? adminDb;

  try {
    const snap = await firestoreDb.collection('staff').doc(caller.uid).get();
    if (snap.exists) {
      staffRecord = snap.data() as StaffAccountRecord;
    }
  } catch (err) {
    if (!isAdminIamOrCredentialError(err)) {
      throw err;
    }
    // Starter Tier fallback: read the caller's own authoritative /staff/{uid} via Firestore REST API
    // using their verified Firebase ID token (permitted by firestore.rules: request.auth.uid == uid)
    const fetchImpl = deps?.fetchImpl ?? fetch;
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_PROJECT_ID
    )}/databases/${encodeURIComponent(FIRESTORE_DATABASE_ID)}/documents/staff/${encodeURIComponent(
      caller.uid
    )}`;
    const resp = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${rawToken}` },
    });
    if (resp.ok) {
      const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
      if (json.fields) {
        staffRecord = decodeFirestoreDocument(json) as unknown as Partial<StaffAccountRecord>;
      }
    }
  }

  // Fallback to signed token claims if custom claims were populated in tests
  if (!staffRecord && caller.tokenClaims.campStatus) {
    staffRecord = {
      uid: caller.uid,
      email: caller.email,
      status: caller.tokenClaims.campStatus === 'active' ? 'active' : 'suspended',
      role: caller.tokenClaims.campRole as StaffAccountRecord['role'],
      permissions: {
        canEditContent: Boolean(caller.tokenClaims.canEditContent),
        canManageMedia: Boolean(caller.tokenClaims.canManageMedia),
        canManageBookings: Boolean(caller.tokenClaims.canManageBookings),
        canManageSeo: Boolean(caller.tokenClaims.canManageSeo),
        canManageStaff: Boolean(caller.tokenClaims.canManageStaff),
      },
    };
  }

  if (!staffRecord || staffRecord.status !== 'active') {
    throw new AuthorizationError(
      403,
      'STAFF_UNAUTHORIZED',
      'An active authorized camp staff account is required.'
    );
  }

  if (options?.requireOwner) {
    if (staffRecord.role !== 'OWNER') {
      throw new AuthorizationError(
        403,
        'OWNER_REQUIRED',
        'Only the camp owner may modify payment methods or financial settings.'
      );
    }
    return { uid: caller.uid, email: caller.email, role: 'OWNER' };
  }

  if (options?.requireContentManager) {
    const canManageContent =
      staffRecord.role === 'OWNER' ||
      (staffRecord.role !== 'GALLERY_MANAGER' && staffRecord.permissions?.canEditContent === true);
    if (!canManageContent) {
      throw new AuthorizationError(
        403,
        'CONTENT_PERMISSION_REQUIRED',
        'Content or Travel Partner management authorization is required.'
      );
    }
    return {
      uid: caller.uid,
      email: caller.email,
      role: String(staffRecord.role || 'WEBSITE_ADMIN'),
    };
  }

  const canVerifyBookings =
    staffRecord.role === 'OWNER' ||
    (staffRecord.role !== 'GALLERY_MANAGER' && staffRecord.permissions?.canManageBookings === true);

  const canEditContent =
    Boolean(options?.allowContentManager) &&
    staffRecord.role !== 'GALLERY_MANAGER' &&
    staffRecord.permissions?.canEditContent === true;

  if (!canVerifyBookings && !canEditContent) {
    throw new AuthorizationError(
      403,
      'BOOKING_PERMISSION_REQUIRED',
      'Booking management authorization is required to verify payments or manage reservations.'
    );
  }

  return {
    uid: caller.uid,
    email: caller.email,
    role: String(staffRecord.role || 'BOOKING_MANAGER'),
  };
}

export async function verifyIntegrationCaller(
  reqHeaders: Record<string, string | string[] | undefined>,
  deps?: ReservationServiceDeps
): Promise<{ type: 'integration' | 'staff'; actor: string }> {
  const configuredKey = (deps?.integrationApiKey ?? process.env.CAMP_INTEGRATION_API_KEY ?? '').trim();
  const xKeyHeader = typeof reqHeaders['x-camp-api-key'] === 'string'
    ? reqHeaders['x-camp-api-key'].trim()
    : '';
  const authHeader = typeof reqHeaders.authorization === 'string'
    ? reqHeaders.authorization.trim()
    : '';
  const bearerValue = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  const providedApiKey = xKeyHeader || (bearerValue && !bearerValue.includes('.') ? bearerValue : '');

  if (providedApiKey) {
    if (!configuredKey) {
      throw new AuthorizationError(
        503,
        'INTEGRATION_KEY_NOT_CONFIGURED',
        'CAMP_INTEGRATION_API_KEY is not configured on the server.'
      );
    }
    const a = crypto.createHash('sha256').update(providedApiKey).digest();
    const b = crypto.createHash('sha256').update(configuredKey).digest();
    if (!crypto.timingSafeEqual(a, b)) {
      throw new AuthorizationError(
        401,
        'INVALID_INTEGRATION_KEY',
        'Invalid external camp software API key.'
      );
    }
    return { type: 'integration', actor: 'external_camp_pms' };
  }

  if (authHeader.startsWith('Bearer ')) {
    const staff = await verifyBookingStaffCaller(authHeader, deps);
    return { type: 'staff', actor: staff.email };
  }

  throw new AuthorizationError(
    401,
    'INTEGRATION_AUTH_REQUIRED',
    'Valid Bearer API key, X-Camp-Api-Key, or authorized booking staff token is required.'
  );
}

export function syncSuiteTariffsByStaff(
  suites: Array<Omit<StoredSuiteTariff, 'updatedAt'>>,
  staff: VerifiedBookingStaff,
  deps?: ReservationServiceDeps
): { syncedCount: number } {
  const db = getReservationDb(deps);
  const ts = nowIso(deps);
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const suite of suites) {
      upsertSuiteTariffInDb(db, suite, ts);
    }
    appendAuditLog(db, {
      action: 'SUITE_TARIFFS_SYNCED',
      actorType: 'staff',
      actorIdentifier: staff.email,
      summary: `Synchronized ${suites.length} accommodation tariff(s) on reservation server.`,
      details: { suiteIds: suites.map((s) => s.id) },
      createdAt: ts,
    });
    db.exec('COMMIT');
    return { syncedCount: suites.length };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function removeSuiteTariffByStaff(
  suiteId: string,
  deps?: ReservationServiceDeps
): void {
  const db = getReservationDb(deps);
  db.prepare('DELETE FROM accommodation_tariffs WHERE id = ?').run(suiteId.trim());
}

export function updatePaymentSettingsByOwner(
  rawSettings: Record<string, unknown>,
  owner: VerifiedBookingStaff,
  deps?: ReservationServiceDeps
): PaymentSettingsConfig {
  const db = getReservationDb(deps);
  const ts = nowIso(deps);
  const sanitized = sanitizePaymentSettingsInput(rawSettings, ts, owner.email);

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `INSERT OR REPLACE INTO payment_settings (id, settings_json, updated_by, updated_at)
       VALUES ('public', ?, ?, ?)`
    ).run(JSON.stringify(sanitized), owner.email, ts);

    appendAuditLog(db, {
      action: 'PAYMENT_SETTINGS_UPDATED',
      actorType: 'staff',
      actorIdentifier: owner.email,
      summary: `Updated camp payment settings (currency ${sanitized.defaultCurrency}, hold ${sanitized.paymentHoldMinutes}m, ${sanitized.methods.filter((m) => m.enabled).length} enabled payment methods).`,
      details: {
        defaultCurrency: sanitized.defaultCurrency,
        paymentHoldMinutes: sanitized.paymentHoldMinutes,
        verificationDeadlineHours: sanitized.verificationDeadlineHours,
        enabledMethods: sanitized.methods.filter((m) => m.enabled).map((m) => m.id),
      },
      createdAt: ts,
    });

    db.exec('COMMIT');
    return sanitized;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function listReservationsForStaff(
  filters: {
    search?: string;
    reservationStatus?: string;
    paymentStatus?: string;
  },
  deps?: ReservationServiceDeps
): {
  reservations: ReservationRecord[];
  auditLogs: ReservationAuditEntry[];
  expiredSweptCount: number;
} {
  const db = getReservationDb(deps);
  const ts = nowIso(deps);

  db.exec('BEGIN IMMEDIATE');
  let expiredSweptCount = 0;
  try {
    expiredSweptCount = expireOverdueHoldsInTx(db, ts);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  let rows = db
    .prepare('SELECT * FROM reservations ORDER BY created_at DESC')
    .all() as Array<Record<string, unknown>>;

  const q = (filters.search || '').trim().toLowerCase();
  if (q) {
    rows = rows.filter((r) => {
      return (
        String(r.reservation_reference || '').toLowerCase().includes(q) ||
        String(r.confirmation_reference || '').toLowerCase().includes(q) ||
        String(r.guest_name || '').toLowerCase().includes(q) ||
        String(r.guest_email || '').toLowerCase().includes(q) ||
        String(r.transaction_reference || '').toLowerCase().includes(q)
      );
    });
  }
  if (filters.reservationStatus && filters.reservationStatus !== 'all') {
    rows = rows.filter((r) => r.reservation_status === filters.reservationStatus);
  }
  if (filters.paymentStatus && filters.paymentStatus !== 'all') {
    rows = rows.filter((r) => r.payment_status === filters.paymentStatus);
  }

  const logRows = db
    .prepare('SELECT * FROM reservation_audit_logs ORDER BY created_at DESC LIMIT 200')
    .all() as Array<Record<string, unknown>>;

  const auditLogs: ReservationAuditEntry[] = logRows.map((l) => {
    let details: Record<string, unknown> = {};
    try {
      details = JSON.parse(String(l.details_json || '{}')) as Record<string, unknown>;
    } catch {
      details = {};
    }
    return {
      id: String(l.id),
      reservationId: l.reservation_id ? String(l.reservation_id) : null,
      reservationReference: l.reservation_reference ? String(l.reservation_reference) : null,
      action: String(l.action),
      actorType: String(l.actor_type) as ReservationAuditEntry['actorType'],
      actorIdentifier: String(l.actor_identifier),
      summary: String(l.summary),
      details,
      createdAt: String(l.created_at),
    };
  });

  return {
    reservations: rows.map(rowToReservation),
    auditLogs,
    expiredSweptCount,
  };
}

export function getPrivateEvidenceFileForStaff(
  reservationId: string,
  evidenceId: string,
  deps?: ReservationServiceDeps
): { filePath: string; mimeType: string; fileName: string } {
  if (!EVIDENCE_ID_REGEX.test(evidenceId)) {
    throw new AuthorizationError(400, 'INVALID_EVIDENCE_ID', 'Invalid payment evidence identifier.');
  }

  const db = getReservationDb(deps);
  const row = db.prepare('SELECT evidence_json FROM reservations WHERE id = ?').get(reservationId) as
    | { evidence_json?: string | null }
    | undefined;

  if (!row || !row.evidence_json) {
    throw new AuthorizationError(404, 'EVIDENCE_NOT_FOUND', 'Payment evidence record not found.');
  }

  const meta = JSON.parse(row.evidence_json) as PaymentEvidenceMetadata;
  if (meta.evidenceId !== evidenceId) {
    throw new AuthorizationError(
      404,
      'EVIDENCE_MISMATCH',
      'Requested evidence does not belong to this reservation.'
    );
  }

  const ext = ALLOWED_EVIDENCE_MIME[meta.mimeType];
  if (!ext) {
    throw new AuthorizationError(400, 'INVALID_EVIDENCE_MIME', 'Unsupported evidence file type.');
  }

  const evidenceDir = path.resolve(getDefaultEvidenceDir(deps));
  const resolved = path.resolve(evidenceDir, `${evidenceId}${ext}`);
  if (!resolved.startsWith(evidenceDir + path.sep) || !fs.existsSync(resolved)) {
    throw new AuthorizationError(404, 'EVIDENCE_FILE_MISSING', 'Private evidence file not found.');
  }

  return {
    filePath: resolved,
    mimeType: meta.mimeType,
    fileName: meta.fileName,
  };
}

async function dispatchConfirmationNotification(
  reservation: ReservationRecord,
  deps?: ReservationServiceDeps
): Promise<{ status: string; detail: string }> {
  const webhookUrl = (deps?.webhookUrl ?? process.env.RESERVATION_WEBHOOK_URL ?? '').trim();
  if (!webhookUrl) {
    return {
      status: 'manual_follow_up_pending',
      detail:
        'Confirmation reference generated. No automated email/SMS webhook configured on server; use guest email or WhatsApp confirmation channel.',
    };
  }

  try {
    const parsed = new URL(webhookUrl);
    if (parsed.protocol !== 'https:') {
      return {
        status: 'webhook_skipped',
        detail: 'RESERVATION_WEBHOOK_URL must use https://.',
      };
    }
    const fetchImpl = deps?.fetchImpl ?? fetch;
    const resp = await fetchImpl(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'reservation.confirmed',
        confirmationReference: reservation.confirmationReference,
        reservationReference: reservation.reservationReference,
        guestName: reservation.guestName,
        guestEmail: reservation.guestEmail,
        guestTelephone: reservation.guestTelephone,
        accommodationName: reservation.accommodationName,
        assignedUnitLabel: reservation.assignedUnitLabel,
        checkIn: reservation.checkIn,
        checkOut: reservation.checkOut,
        nights: reservation.nights,
        totalAmount: reservation.totalAmount,
        currency: reservation.currency,
        verifiedAt: reservation.verifiedAt,
      }),
    });
    if (resp.ok) {
      return {
        status: 'webhook_dispatched',
        detail: `Confirmation payload delivered to notification webhook (HTTP ${resp.status}).`,
      };
    }
    return {
      status: 'webhook_failed',
      detail: `Notification webhook responded with HTTP ${resp.status}.`,
    };
  } catch (err) {
    return {
      status: 'webhook_failed',
      detail: err instanceof Error ? err.message : 'Notification webhook delivery failed.',
    };
  }
}

function generateRandomVerificationSegment(length: number): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += TRACKING_CODE_ALPHABET[crypto.randomInt(0, TRACKING_CODE_ALPHABET.length)];
  }
  return out;
}

function generateUniqueVerificationCodeInTx(db: DatabaseSync): string {
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const candidate = `AMJ-${generateRandomVerificationSegment(4)}-${generateRandomVerificationSegment(6)}`;
    const exists = db
      .prepare('SELECT 1 FROM reservations WHERE UPPER(confirmation_reference) = ?')
      .get(candidate);
    if (!exists) {
      return candidate;
    }
  }
  throw new AuthorizationError(
    500,
    'VERIFICATION_CODE_GENERATION_FAILED',
    'Unable to allocate a unique booking verification code.'
  );
}

function savePdfDocumentToDb(
  db: DatabaseSync,
  reservationId: string,
  docType: 'confirmation' | 'receipt',
  documentNumber: string,
  pdfBuffer: Buffer,
  ts: string
): void {
  const sha256 = crypto.createHash('sha256').update(pdfBuffer).digest('hex');
  const id = `doc_${crypto.randomBytes(10).toString('hex')}`;
  db.prepare(
    `INSERT INTO reservation_documents (id, reservation_id, doc_type, document_number, pdf_blob, sha256, created_at, invalidated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL)
     ON CONFLICT(reservation_id, doc_type) DO UPDATE SET
       document_number = excluded.document_number,
       pdf_blob = excluded.pdf_blob,
       sha256 = excluded.sha256,
       created_at = excluded.created_at,
       invalidated_at = NULL`
  ).run(id, reservationId, docType, documentNumber, pdfBuffer, sha256, ts);
}

async function mirrorReservationToFirestoreBestEffort(
  reservation: ReservationRecord,
  deps?: ReservationServiceDeps
): Promise<void> {
  if (deps?.skipFirestoreMirror) return;
  const firestoreDb = deps?.firestoreDb ?? adminDb;
  if (!firestoreDb) return;
  try {
    await firestoreDb
      .collection('reservations')
      .doc(reservation.id)
      .set({
        id: reservation.id,
        reservationReference: reservation.reservationReference,
        confirmationReference: reservation.confirmationReference,
        confirmationDocumentNumber: reservation.confirmationDocumentNumber,
        receiptNumber: reservation.receiptNumber,
        accommodationId: reservation.accommodationId,
        accommodationName: reservation.accommodationName,
        assignedUnitLabel: reservation.assignedUnitLabel,
        checkIn: reservation.checkIn,
        checkOut: reservation.checkOut,
        nights: reservation.nights,
        adults: reservation.adults,
        children: reservation.children,
        currency: reservation.currency,
        totalAmount: reservation.totalAmount,
        reportedAmountPaid: reservation.reportedAmountPaid,
        paymentStatus: reservation.paymentStatus,
        reservationStatus: reservation.reservationStatus,
        emailDeliveryStatus: reservation.emailDeliveryStatus,
        smsDeliveryStatus: reservation.smsDeliveryStatus,
        verifiedAt: reservation.verifiedAt,
        updatedAt: reservation.updatedAt,
      });
  } catch (err) {
    if (!isAdminIamOrCredentialError(err)) {
      console.warn(
        'Firestore reservation mirror skipped:',
        err instanceof Error ? err.message : 'Unknown error'
      );
    }
  }
}

export async function acceptReservationByStaff(
  reservationId: string,
  input: {
    verificationNotes?: unknown;
    assignedUnitLabel?: unknown;
  },
  staff: VerifiedBookingStaff,
  deps?: ReservationServiceDeps
): Promise<ReservationRecord> {
  const db = getReservationDb(deps);
  const ts = nowIso(deps);
  const notes =
    typeof input.verificationNotes === 'string'
      ? input.verificationNotes.trim().slice(0, 2000)
      : '';
  const requestedUnit =
    typeof input.assignedUnitLabel === 'string'
      ? input.assignedUnitLabel.trim().slice(0, 80)
      : '';

  db.exec('BEGIN IMMEDIATE');
  let confirmedRecord: ReservationRecord;
  let confCode = '';
  let confDocNum = '';
  let receiptDocNum = '';
  try {
    expireOverdueHoldsInTx(db, ts);

    const row = db
      .prepare('SELECT * FROM reservations WHERE id = ?')
      .get(reservationId) as Record<string, unknown> | undefined;

    if (!row) {
      throw new AuthorizationError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found.');
    }

    const current = rowToReservation(row);

    if (
      current.reservationStatus === 'Confirmed' ||
      current.reservationStatus === 'Checked In' ||
      current.reservationStatus === 'Checked Out' ||
      current.paymentStatus === 'Payment Verified'
    ) {
      throw new AuthorizationError(
        409,
        'ALREADY_CONFIRMED',
        'This reservation has already been verified and accepted.'
      );
    }

    if (current.reservationStatus === 'Cancelled') {
      throw new AuthorizationError(409, 'RESERVATION_CANCELLED', 'Cancelled bookings cannot be accepted.');
    }
    if (current.reservationStatus === 'Booking Expired') {
      throw new AuthorizationError(
        409,
        'HOLD_EXPIRED',
        'This unpaid hold has expired. Re-check availability or have the guest create a fresh reservation.'
      );
    }

    if (
      current.paymentStatus !== 'Payment Submitted' &&
      current.paymentStatus !== 'Under Verification'
    ) {
      throw new AuthorizationError(
        400,
        'PAYMENT_CONFIRMATION_REQUIRED',
        'Cannot accept reservation until guest full payment confirmation has been submitted.'
      );
    }

    if (
      current.reportedAmountPaid === null ||
      current.reportedAmountPaid + 0.001 < current.totalAmount
    ) {
      throw new AuthorizationError(
        400,
        'FULL_PAYMENT_REQUIRED',
        'Reported payment amount does not satisfy the full 100% reservation balance.'
      );
    }

    // Re-check accommodation inventory & assign unit slot atomically
    const suiteRow = db
      .prepare('SELECT * FROM accommodation_tariffs WHERE id = ?')
      .get(current.accommodationId) as Record<string, unknown> | undefined;
    const unitCount = suiteRow ? Math.max(1, Number(suiteRow.unit_count || 1)) : 1;

    const overlappingConfirmed = db
      .prepare(
        `SELECT id, assigned_unit_label
         FROM reservations
         WHERE accommodation_id = ?
           AND check_in < ?
           AND check_out > ?
           AND id != ?
           AND reservation_status IN ('Confirmed', 'Checked In')`
      )
      .all(current.accommodationId, current.checkOut, current.checkIn, current.id) as Array<{
      id: string;
      assigned_unit_label: string | null;
    }>;

    if (overlappingConfirmed.length >= unitCount) {
      throw new AuthorizationError(
        409,
        'ACCOMMODATION_UNAVAILABLE',
        `All ${unitCount} unit(s) for ${current.accommodationName} are already confirmed for these dates.`
      );
    }

    const usedUnits = new Set(
      overlappingConfirmed.map((u) => (u.assigned_unit_label || '').trim().toLowerCase()).filter(Boolean)
    );
    let assignedUnit = requestedUnit;
    if (assignedUnit && usedUnits.has(assignedUnit.toLowerCase())) {
      throw new AuthorizationError(
        409,
        'UNIT_ALREADY_ASSIGNED',
        `Unit "${assignedUnit}" is already occupied for these dates.`
      );
    }
    if (!assignedUnit) {
      for (let i = 1; i <= unitCount; i += 1) {
        const candidate = `Unit ${i}`;
        if (!usedUnits.has(candidate.toLowerCase())) {
          assignedUnit = candidate;
          break;
        }
      }
      if (!assignedUnit) assignedUnit = `Unit ${overlappingConfirmed.length + 1}`;
    }

    confCode = generateUniqueVerificationCodeInTx(db);
    confDocNum = `CONF-${confCode}`;
    receiptDocNum = `RCP-${current.reservationReference}`;

    db.prepare(
      `UPDATE reservations
       SET payment_status = 'Payment Verified',
           reservation_status = 'Confirmed',
           confirmation_reference = ?,
           confirmation_document_number = ?,
           receipt_number = ?,
           documents_generated_at = ?,
           assigned_unit_label = ?,
           verified_by_uid = ?,
           verified_by_email = ?,
           verified_at = ?,
           verification_notes = ?,
           rejection_reason = '',
           updated_at = ?
       WHERE id = ?`
    ).run(
      confCode,
      confDocNum,
      receiptDocNum,
      ts,
      assignedUnit,
      staff.uid,
      staff.email,
      ts,
      notes,
      ts,
      current.id
    );

    db.prepare(
      `UPDATE payment_submissions
       SET status = 'verified'
       WHERE reservation_id = ? AND status IN ('submitted', 'under_verification')`
    ).run(current.id);

    appendAuditLog(db, {
      reservationId: current.id,
      reservationReference: current.reservationReference,
      action: 'RESERVATION_ACCEPTED',
      actorType: 'staff',
      actorIdentifier: staff.email,
      summary: `Payment verified & reservation accepted (${confCode}, assigned ${assignedUnit}).`,
      details: {
        confirmationReference: confCode,
        confirmationDocumentNumber: confDocNum,
        receiptNumber: receiptDocNum,
        assignedUnit,
        verificationNotes: notes,
        verifiedByUid: staff.uid,
      },
      createdAt: ts,
    });

    const freshRow = db
      .prepare('SELECT * FROM reservations WHERE id = ?')
      .get(current.id) as Record<string, unknown>;
    confirmedRecord = rowToReservation(freshRow);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const { settings, contactOverrides, bookingSettings } =
    resolveEffectiveDocumentSettings(deps);

  // Generate Official Confirmation PDF + Separate Official Payment Receipt PDF
  const confirmationPdf = await generateBookingConfirmationPdfBuffer(
    confirmedRecord,
    contactOverrides,
    { bookingSettings }
  );
  const receiptPdf = await generatePaymentReceiptPdfBuffer(
    confirmedRecord,
    contactOverrides
  );

  savePdfDocumentToDb(
    db,
    confirmedRecord.id,
    'confirmation',
    confDocNum,
    confirmationPdf,
    ts
  );
  savePdfDocumentToDb(
    db,
    confirmedRecord.id,
    'receipt',
    receiptDocNum,
    receiptPdf,
    ts
  );

  // Dispatch Email (with PDFs), SMS (with AMJ-XXXX-XXXXXX + /booking/track), and optional webhook
  const [channelOutcomes, webhookOutcome] = await Promise.all([
    dispatchConfirmedBookingNotifications(
      confirmedRecord,
      confirmationPdf,
      receiptPdf,
      {
        sendEmail: deps?.sendEmail,
        sendSms: deps?.sendSms,
        fetchImpl: deps?.fetchImpl,
        now: deps?.now,
      },
      contactOverrides,
      {
        ...bookingSettings,
        sendEmailOnConfirm: settings.autoSendEmailOnConfirm !== false,
        sendSmsOnConfirm: settings.autoSendSmsOnConfirm !== false,
      }
    ),
    dispatchConfirmationNotification(confirmedRecord, deps),
  ]);

  const combinedStatus =
    webhookOutcome.status === 'webhook_dispatched'
      ? 'webhook_dispatched'
      : channelOutcomes.email.status === 'sent' || channelOutcomes.sms.status === 'sent'
      ? 'notifications_sent'
      : channelOutcomes.email.status === 'failed' || channelOutcomes.sms.status === 'failed'
      ? 'notification_delivery_failed'
      : webhookOutcome.status;

  const combinedDetail = [
    `Email: ${channelOutcomes.email.detail}`,
    `SMS: ${channelOutcomes.sms.detail}`,
    webhookOutcome.status === 'webhook_dispatched' ? webhookOutcome.detail : '',
  ]
    .filter(Boolean)
    .join(' | ');

  db.prepare(
    `UPDATE reservations
     SET notification_status = ?,
         notification_detail = ?,
         email_delivery_status = ?,
         email_delivery_detail = ?,
         email_delivered_at = ?,
         sms_delivery_status = ?,
         sms_delivery_detail = ?,
         sms_delivered_at = ?,
         updated_at = ?
     WHERE id = ?`
  ).run(
    combinedStatus,
    combinedDetail,
    channelOutcomes.email.status,
    channelOutcomes.email.detail,
    channelOutcomes.email.deliveredAt,
    channelOutcomes.sms.status,
    channelOutcomes.sms.detail,
    channelOutcomes.sms.deliveredAt,
    ts,
    confirmedRecord.id
  );

  appendAuditLog(db, {
    reservationId: confirmedRecord.id,
    reservationReference: confirmedRecord.reservationReference,
    action: 'DOCUMENTS_AND_NOTIFICATIONS_PROCESSED',
    actorType: 'system',
    actorIdentifier: staff.email,
    summary: `Generated Confirmation PDF (${confDocNum}) & Receipt PDF (${receiptDocNum}). Email: ${channelOutcomes.email.status}; SMS: ${channelOutcomes.sms.status}.`,
    details: {
      emailStatus: channelOutcomes.email.status,
      smsStatus: channelOutcomes.sms.status,
    },
    createdAt: ts,
  });

  const finalRow = db
    .prepare('SELECT * FROM reservations WHERE id = ?')
    .get(confirmedRecord.id) as Record<string, unknown>;
  const finalRecord = rowToReservation(finalRow);
  await mirrorReservationToFirestoreBestEffort(finalRecord, deps);
  return finalRecord;
}

export function rejectPaymentByStaff(
  reservationId: string,
  input: {
    reason: unknown;
    verificationNotes?: unknown;
    extendHoldMinutes?: unknown;
  },
  staff: VerifiedBookingStaff,
  deps?: ReservationServiceDeps
): ReservationRecord {
  const reason = typeof input.reason === 'string' ? input.reason.trim().slice(0, 1000) : '';
  const notes =
    typeof input.verificationNotes === 'string'
      ? input.verificationNotes.trim().slice(0, 2000)
      : '';
  if (reason.length < 4) {
    throw new AuthorizationError(
      400,
      'REJECTION_REASON_REQUIRED',
      'Please enter a clear reason for rejecting this payment submission.'
    );
  }

  const db = getReservationDb(deps);
  const currentMs = nowMs(deps);
  const ts = new Date(currentMs).toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db
      .prepare('SELECT * FROM reservations WHERE id = ?')
      .get(reservationId) as Record<string, unknown> | undefined;

    if (!row) {
      throw new AuthorizationError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found.');
    }

    const current = rowToReservation(row);
    if (
      current.reservationStatus === 'Confirmed' ||
      current.reservationStatus === 'Checked In' ||
      current.reservationStatus === 'Checked Out'
    ) {
      throw new AuthorizationError(
        409,
        'ALREADY_CONFIRMED',
        'Confirmed or checked-in reservations cannot have their payment rejected here.'
      );
    }

    const settings = getStoredPaymentSettings(deps);
    const extendMins = Number.isFinite(Number(input.extendHoldMinutes))
      ? Math.max(5, Math.min(1440, Math.round(Number(input.extendHoldMinutes))))
      : settings.paymentHoldMinutes;

    const newHoldExpiry = new Date(currentMs + extendMins * 60 * 1000).toISOString();

    db.prepare(
      `UPDATE reservations
       SET payment_status = 'Payment Rejected',
           reservation_status = 'Awaiting Payment',
           rejection_reason = ?,
           verification_notes = ?,
           verified_by_uid = ?,
           verified_by_email = ?,
           verified_at = ?,
           hold_expires_at = ?,
           notification_status = 'payment_rejected',
           notification_detail = ?,
           updated_at = ?
       WHERE id = ?`
    ).run(
      reason,
      notes || current.verificationNotes,
      staff.uid,
      staff.email,
      ts,
      newHoldExpiry,
      `Payment rejected: ${reason}. Guest requested to submit corrected payment confirmation before ${newHoldExpiry}.`,
      ts,
      current.id
    );

    db.prepare(
      `UPDATE payment_submissions
       SET status = 'rejected',
           rejection_reason = ?
       WHERE reservation_id = ? AND status IN ('submitted', 'under_verification')`
    ).run(reason, current.id);

    appendAuditLog(db, {
      reservationId: current.id,
      reservationReference: current.reservationReference,
      action: 'PAYMENT_REJECTED',
      actorType: 'staff',
      actorIdentifier: staff.email,
      summary: `Payment submission rejected (${reason}). Reservation kept unconfirmed; corrected confirmation requested.`,
      details: { reason, verificationNotes: notes, extendedHoldUntil: newHoldExpiry },
      createdAt: ts,
    });

    const freshRow = db
      .prepare('SELECT * FROM reservations WHERE id = ?')
      .get(current.id) as Record<string, unknown>;
    db.exec('COMMIT');
    return rowToReservation(freshRow);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function markPaymentUnderVerificationByStaff(
  reservationId: string,
  notesInput: unknown,
  staff: VerifiedBookingStaff,
  deps?: ReservationServiceDeps
): ReservationRecord {
  const db = getReservationDb(deps);
  const ts = nowIso(deps);
  const notes = typeof notesInput === 'string' ? notesInput.trim().slice(0, 2000) : '';

  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db
      .prepare('SELECT * FROM reservations WHERE id = ?')
      .get(reservationId) as Record<string, unknown> | undefined;
    if (!row) {
      throw new AuthorizationError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found.');
    }
    const current = rowToReservation(row);
    if (current.paymentStatus !== 'Payment Submitted' && current.paymentStatus !== 'Under Verification') {
      throw new AuthorizationError(
        409,
        'INVALID_STATUS_TRANSITION',
        'Only submitted payment confirmations can be placed under verification.'
      );
    }

    db.prepare(
      `UPDATE reservations
       SET payment_status = 'Under Verification',
           reservation_status = 'Under Verification',
           verification_notes = ?,
           updated_at = ?
       WHERE id = ?`
    ).run(notes || current.verificationNotes, ts, current.id);

    db.prepare(
      `UPDATE payment_submissions
       SET status = 'under_verification'
       WHERE reservation_id = ? AND status = 'submitted'`
    ).run(current.id);

    appendAuditLog(db, {
      reservationId: current.id,
      reservationReference: current.reservationReference,
      action: 'PAYMENT_UNDER_VERIFICATION',
      actorType: 'staff',
      actorIdentifier: staff.email,
      summary: 'Staff began reviewing payment confirmation.',
      details: { verificationNotes: notes },
      createdAt: ts,
    });

    const freshRow = db
      .prepare('SELECT * FROM reservations WHERE id = ?')
      .get(current.id) as Record<string, unknown>;
    db.exec('COMMIT');
    return rowToReservation(freshRow);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function performCheckIn(
  identifier: string,
  byReference: boolean,
  actorType: 'staff' | 'integration',
  actorIdentifier: string,
  deps?: ReservationServiceDeps
): ReservationRecord {
  const db = getReservationDb(deps);
  const ts = nowIso(deps);

  db.exec('BEGIN IMMEDIATE');
  try {
    expireOverdueHoldsInTx(db, ts);

    const row = (byReference
      ? db
          .prepare(
            `SELECT * FROM reservations
             WHERE UPPER(reservation_reference) = ? OR UPPER(confirmation_reference) = ?`
          )
          .get(identifier.trim().toUpperCase(), identifier.trim().toUpperCase())
      : db.prepare('SELECT * FROM reservations WHERE id = ?').get(identifier)) as
      | Record<string, unknown>
      | undefined;

    if (!row) {
      throw new AuthorizationError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found.');
    }

    const current = rowToReservation(row);
    if (current.reservationStatus === 'Checked In') {
      throw new AuthorizationError(409, 'ALREADY_CHECKED_IN', 'Guest is already checked in.');
    }
    if (
      current.paymentStatus !== 'Payment Verified' ||
      current.reservationStatus !== 'Confirmed'
    ) {
      throw new AuthorizationError(
        409,
        'CHECK_IN_NOT_ELIGIBLE',
        `Check-in blocked: payment must be verified (${current.paymentStatus}) and reservation confirmed (${current.reservationStatus}).`
      );
    }

    db.prepare(
      `UPDATE reservations
       SET reservation_status = 'Checked In',
           checked_in_at = ?,
           updated_at = ?
       WHERE id = ?`
    ).run(ts, ts, current.id);

    appendAuditLog(db, {
      reservationId: current.id,
      reservationReference: current.reservationReference,
      action: 'GUEST_CHECKED_IN',
      actorType,
      actorIdentifier,
      summary: `Guest checked in to ${current.accommodationName} (${current.assignedUnitLabel || 'Assigned Unit'}).`,
      details: { assignedUnit: current.assignedUnitLabel },
      createdAt: ts,
    });

    const freshRow = db
      .prepare('SELECT * FROM reservations WHERE id = ?')
      .get(current.id) as Record<string, unknown>;
    db.exec('COMMIT');
    return rowToReservation(freshRow);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function performCheckOut(
  identifier: string,
  byReference: boolean,
  actorType: 'staff' | 'integration',
  actorIdentifier: string,
  deps?: ReservationServiceDeps
): ReservationRecord {
  const db = getReservationDb(deps);
  const ts = nowIso(deps);

  db.exec('BEGIN IMMEDIATE');
  try {
    const row = (byReference
      ? db
          .prepare(
            `SELECT * FROM reservations
             WHERE UPPER(reservation_reference) = ? OR UPPER(confirmation_reference) = ?`
          )
          .get(identifier.trim().toUpperCase(), identifier.trim().toUpperCase())
      : db.prepare('SELECT * FROM reservations WHERE id = ?').get(identifier)) as
      | Record<string, unknown>
      | undefined;

    if (!row) {
      throw new AuthorizationError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found.');
    }
    const current = rowToReservation(row);

    if (current.reservationStatus !== 'Checked In') {
      throw new AuthorizationError(
        409,
        'CHECK_OUT_NOT_ELIGIBLE',
        `Only Checked In reservations may be checked out (current status: ${current.reservationStatus}).`
      );
    }

    db.prepare(
      `UPDATE reservations
       SET reservation_status = 'Checked Out',
           checked_out_at = ?,
           updated_at = ?
       WHERE id = ?`
    ).run(ts, ts, current.id);

    appendAuditLog(db, {
      reservationId: current.id,
      reservationReference: current.reservationReference,
      action: 'GUEST_CHECKED_OUT',
      actorType,
      actorIdentifier,
      summary: `Guest checked out from ${current.accommodationName} (${current.assignedUnitLabel || 'Assigned Unit'}); unit availability released.`,
      details: { assignedUnit: current.assignedUnitLabel },
      createdAt: ts,
    });

    const freshRow = db
      .prepare('SELECT * FROM reservations WHERE id = ?')
      .get(current.id) as Record<string, unknown>;
    db.exec('COMMIT');
    return rowToReservation(freshRow);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function cancelReservationByStaff(
  reservationId: string,
  reasonInput: unknown,
  staff: VerifiedBookingStaff,
  deps?: ReservationServiceDeps
): ReservationRecord {
  const db = getReservationDb(deps);
  const ts = nowIso(deps);
  const reason = typeof reasonInput === 'string' ? reasonInput.trim().slice(0, 500) : 'Cancelled by management';

  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db
      .prepare('SELECT * FROM reservations WHERE id = ?')
      .get(reservationId) as Record<string, unknown> | undefined;
    if (!row) {
      throw new AuthorizationError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found.');
    }
    const current = rowToReservation(row);
    if (current.reservationStatus === 'Checked Out') {
      throw new AuthorizationError(
        409,
        'CANNOT_CANCEL_COMPLETED',
        'Checked-out stays cannot be cancelled.'
      );
    }

    db.prepare(
      `UPDATE reservations
       SET reservation_status = 'Cancelled',
           verification_notes = ?,
           updated_at = ?
       WHERE id = ?`
    ).run(
      reason
        ? `${current.verificationNotes ? current.verificationNotes + '\n' : ''}Cancelled: ${reason}`
        : current.verificationNotes,
      ts,
      current.id
    );

    // Immediately invalidate active downloadable documents for public tracking
    db.prepare(
      `UPDATE reservation_documents
       SET invalidated_at = ?
       WHERE reservation_id = ? AND invalidated_at IS NULL`
    ).run(ts, current.id);

    appendAuditLog(db, {
      reservationId: current.id,
      reservationReference: current.reservationReference,
      action: 'RESERVATION_CANCELLED',
      actorType: 'staff',
      actorIdentifier: staff.email,
      summary: `Reservation cancelled (${reason || 'Cancelled by staff'}); dates released & confirmation code ${current.confirmationReference || current.reservationReference} marked invalid.`,
      details: { reason, previousConfirmationCode: current.confirmationReference },
      createdAt: ts,
    });

    const freshRow = db
      .prepare('SELECT * FROM reservations WHERE id = ?')
      .get(current.id) as Record<string, unknown>;
    db.exec('COMMIT');
    const updated = rowToReservation(freshRow);
    void mirrorReservationToFirestoreBestEffort(updated, deps);
    return updated;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getReservationForIntegration(
  reference: string,
  deps?: ReservationServiceDeps
): {
  reservationReference: string;
  confirmationReference: string | null;
  accommodationId: string;
  accommodationName: string;
  assignedUnitLabel: string | null;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  currency: string;
  totalAmount: number;
  reportedAmountPaid: number | null;
  paymentStatus: PaymentStatus;
  reservationStatus: ReservationStatus;
  isConfirmed: boolean;
  eligibleForCheckIn: boolean;
  guestName: string;
  guestEmail: string;
  guestTelephone: string;
  verifiedAt: string | null;
  checkedInAt: string | null;
  checkedOutAt: string | null;
} {
  const db = getReservationDb(deps);
  const ts = nowIso(deps);
  db.exec('BEGIN IMMEDIATE');
  try {
    expireOverdueHoldsInTx(db, ts);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const cleanRef = reference.trim().toUpperCase();
  const row = db
    .prepare(
      `SELECT * FROM reservations
       WHERE UPPER(reservation_reference) = ? OR UPPER(confirmation_reference) = ?`
    )
    .get(cleanRef, cleanRef) as Record<string, unknown> | undefined;

  if (!row) {
    throw new AuthorizationError(404, 'RESERVATION_NOT_FOUND', 'Reservation reference not found.');
  }
  const r = rowToReservation(row);
  return {
    reservationReference: r.reservationReference,
    confirmationReference: r.confirmationReference,
    accommodationId: r.accommodationId,
    accommodationName: r.accommodationName,
    assignedUnitLabel: r.assignedUnitLabel,
    checkIn: r.checkIn,
    checkOut: r.checkOut,
    nights: r.nights,
    adults: r.adults,
    children: r.children,
    currency: r.currency,
    totalAmount: r.totalAmount,
    reportedAmountPaid: r.reportedAmountPaid,
    paymentStatus: r.paymentStatus,
    reservationStatus: r.reservationStatus,
    isConfirmed:
      r.paymentStatus === 'Payment Verified' &&
      (r.reservationStatus === 'Confirmed' ||
        r.reservationStatus === 'Checked In' ||
        r.reservationStatus === 'Checked Out'),
    eligibleForCheckIn:
      r.paymentStatus === 'Payment Verified' && r.reservationStatus === 'Confirmed',
    guestName: r.guestName,
    guestEmail: r.guestEmail,
    guestTelephone: r.guestTelephone,
    verifiedAt: r.verifiedAt,
    checkedInAt: r.checkedInAt,
    checkedOutAt: r.checkedOutAt,
  };
}

// =============================================================================
// BOOKING DOCUMENTS, STAFF CODE VERIFICATION, & PUBLIC OTP TRACKING
// =============================================================================

function mapReservationToPublicTrackingStatus(r: ReservationRecord): {
  displayStatus: TrackingDisplayStatus;
  isValidForArrival: boolean;
  invalidReason: string | null;
} {
  if (r.reservationStatus === 'Cancelled') {
    return {
      displayStatus: 'Cancelled',
      isValidForArrival: false,
      invalidReason:
        'This reservation has been cancelled and is no longer valid for arrival or check-in.',
    };
  }
  if (r.reservationStatus === 'Booking Expired') {
    return {
      displayStatus: 'Booking Expired',
      isValidForArrival: false,
      invalidReason:
        'The temporary unpaid hold expired before full payment was received. This booking is not valid for arrival.',
    };
  }
  if (r.paymentStatus === 'Payment Rejected') {
    return {
      displayStatus: 'Payment Rejected',
      isValidForArrival: false,
      invalidReason:
        'Payment verification was rejected. This reservation is not confirmed until full payment is submitted and verified.',
    };
  }
  if (r.reservationStatus === 'Checked Out') {
    return {
      displayStatus: 'Checked Out',
      isValidForArrival: false,
      invalidReason: 'This stay has already been completed and checked out.',
    };
  }
  if (r.reservationStatus === 'Checked In' && r.paymentStatus === 'Payment Verified') {
    return {
      displayStatus: 'Checked In',
      isValidForArrival: true,
      invalidReason: null,
    };
  }
  if (r.reservationStatus === 'Confirmed' && r.paymentStatus === 'Payment Verified') {
    return {
      displayStatus: 'Confirmed — Valid Reservation',
      isValidForArrival: true,
      invalidReason: null,
    };
  }
  if (r.paymentStatus === 'Under Verification') {
    return {
      displayStatus: 'Under Verification',
      isValidForArrival: false,
      invalidReason:
        'Full payment confirmation is currently under management verification. Confirmation is pending acceptance.',
    };
  }
  if (r.paymentStatus === 'Payment Submitted') {
    return {
      displayStatus: 'Payment Submitted',
      isValidForArrival: false,
      invalidReason:
        'Payment confirmation has been submitted and awaits management verification.',
    };
  }
  return {
    displayStatus: 'Awaiting Payment',
    isValidForArrival: false,
    invalidReason:
      'Full 100% upfront payment is still awaiting submission and verification.',
  };
}

export function maskGuestName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Verified Guest';
  return parts
    .map((part) => {
      if (part.length <= 1) return `${part}***`;
      return `${part[0]}${'*'.repeat(Math.min(5, Math.max(2, part.length - 1)))}`;
    })
    .join(' ');
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\s+/g, '');
  if (digits.length <= 4) return '****';
  return `${digits.slice(0, 4)}***${digits.slice(-2)}`;
}

function getOrCreateTrackingSecret(db: DatabaseSync, deps?: ReservationServiceDeps): string {
  const envSecret = (deps?.trackingTokenSecret || process.env.TRACKING_TOKEN_SECRET || '').trim();
  if (envSecret.length >= 16) return envSecret;

  const row = db
    .prepare('SELECT value FROM server_secrets WHERE key = ?')
    .get('tracking_hmac_secret') as { value: string } | undefined;
  if (row?.value) return row.value;

  const generated = crypto.randomBytes(32).toString('hex');
  db.prepare(
    'INSERT OR IGNORE INTO server_secrets (key, value, created_at) VALUES (?, ?, ?)'
  ).run('tracking_hmac_secret', generated, nowIso(deps));

  const persisted = db
    .prepare('SELECT value FROM server_secrets WHERE key = ?')
    .get('tracking_hmac_secret') as { value: string } | undefined;
  return persisted?.value || generated;
}

function signTrackingSessionToken(
  reservationId: string,
  db: DatabaseSync,
  deps?: ReservationServiceDeps
): { token: string; expiresAt: string } {
  const secret = getOrCreateTrackingSecret(db, deps);
  const currentMs = nowMs(deps);
  const expMs = currentMs + 30 * 60 * 1000;
  const payload = Buffer.from(
    JSON.stringify({ rid: reservationId, iat: currentMs, exp: expMs, nonce: crypto.randomBytes(8).toString('hex') }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return {
    token: `${payload}.${sig}`,
    expiresAt: new Date(expMs).toISOString(),
  };
}

function verifyTrackingSessionToken(
  token: string | undefined,
  db: DatabaseSync,
  deps?: ReservationServiceDeps
): string {
  const clean = (token || '').trim();
  const dotIdx = clean.indexOf('.');
  if (!clean || dotIdx <= 0) {
    throw new AuthorizationError(
      401,
      'TRACKING_SESSION_REQUIRED',
      'A valid OTP-verified reservation session is required.'
    );
  }
  const payloadPart = clean.slice(0, dotIdx);
  const sigPart = clean.slice(dotIdx + 1);
  const secret = getOrCreateTrackingSecret(db, deps);
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payloadPart)
    .digest('base64url');

  const sigBuf = Buffer.from(sigPart);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    throw new AuthorizationError(
      401,
      'INVALID_TRACKING_SESSION',
      'Invalid or expired verification session.'
    );
  }

  let parsed: { rid?: string; exp?: number };
  try {
    parsed = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8')) as {
      rid?: string;
      exp?: number;
    };
  } catch {
    throw new AuthorizationError(401, 'INVALID_TRACKING_SESSION', 'Malformed verification session.');
  }

  if (!parsed.rid || typeof parsed.exp !== 'number' || nowMs(deps) > parsed.exp) {
    throw new AuthorizationError(
      401,
      'TRACKING_SESSION_EXPIRED',
      'Your verification session has expired. Please request a fresh one-time verification code.'
    );
  }

  return parsed.rid;
}

function checkAndIncrementRateLimit(
  db: DatabaseSync,
  rateKey: string,
  maxAttempts: number,
  windowMs: number,
  currentMs: number
): void {
  const row = db
    .prepare('SELECT window_start_ms, attempt_count, locked_until_ms FROM tracking_rate_limits WHERE rate_key = ?')
    .get(rateKey) as
    | { window_start_ms: number; attempt_count: number; locked_until_ms: number }
    | undefined;

  if (row && row.locked_until_ms > currentMs) {
    throw new AuthorizationError(
      429,
      'RATE_LIMIT_EXCEEDED',
      'Too many verification attempts. Please wait 15 minutes before trying again.'
    );
  }

  if (!row || currentMs - row.window_start_ms > windowMs) {
    db.prepare(
      `INSERT OR REPLACE INTO tracking_rate_limits (rate_key, window_start_ms, attempt_count, locked_until_ms)
       VALUES (?, ?, 1, 0)`
    ).run(rateKey, currentMs);
    return;
  }

  const nextCount = row.attempt_count + 1;
  if (nextCount > maxAttempts) {
    const lockedUntil = currentMs + windowMs;
    db.prepare(
      `UPDATE tracking_rate_limits SET attempt_count = ?, locked_until_ms = ? WHERE rate_key = ?`
    ).run(nextCount, lockedUntil, rateKey);
    throw new AuthorizationError(
      429,
      'RATE_LIMIT_EXCEEDED',
      'Too many verification attempts. Please wait 15 minutes before trying again.'
    );
  }

  db.prepare(`UPDATE tracking_rate_limits SET attempt_count = ? WHERE rate_key = ?`).run(
    nextCount,
    rateKey
  );
}

export function getPublicTrackingCapabilities(deps?: ReservationServiceDeps): {
  emailConfigured: boolean;
  smsConfigured: boolean;
  anyConfigured: boolean;
} {
  const emailConfigured = Boolean(
    deps?.sendOtpNotification ||
      deps?.sendEmail ||
      (process.env.RESEND_API_KEY || '').trim() ||
      (process.env.SMTP_HOST || '').trim()
  );
  const smsWebhookRaw = (process.env.RESERVATION_SMS_WEBHOOK_URL || '').trim();
  const smsConfigured = Boolean(
    deps?.sendOtpNotification ||
      deps?.sendSms ||
      ((process.env.TWILIO_ACCOUNT_SID || '').trim() &&
        (process.env.TWILIO_AUTH_TOKEN || '').trim() &&
        (process.env.TWILIO_FROM_NUMBER || '').trim()) ||
      (smsWebhookRaw && /^https:\/\//i.test(smsWebhookRaw))
  );
  return {
    emailConfigured,
    smsConfigured,
    anyConfigured: emailConfigured || smsConfigured,
  };
}

function isAnyOtpTransportConfigured(deps?: ReservationServiceDeps): boolean {
  return getPublicTrackingCapabilities(deps).anyConfigured;
}

function toPublicTrackedReservation(
  r: ReservationRecord,
  settings?: PaymentSettingsConfig
): PublicTrackedReservation {
  const statusInfo = mapReservationToPublicTrackingStatus(r);
  const isActiveConfirmed =
    r.paymentStatus === 'Payment Verified' &&
    (r.reservationStatus === 'Confirmed' ||
      r.reservationStatus === 'Checked In' ||
      r.reservationStatus === 'Checked Out');
  const receiptEligible =
    r.paymentStatus === 'Payment Verified' &&
    r.reservationStatus !== 'Cancelled' &&
    r.reservationStatus !== 'Booking Expired';

  return {
    reservationReference: r.reservationReference,
    confirmationReference: r.confirmationReference,
    maskedGuestName: maskGuestName(r.guestName),
    accommodationName: r.accommodationName,
    assignedUnitLabel: isActiveConfirmed ? r.assignedUnitLabel : null,
    checkIn: r.checkIn,
    checkOut: r.checkOut,
    checkInTime: settings?.checkInTime || DEFAULT_PAYMENT_SETTINGS.checkInTime,
    checkOutTime: settings?.checkOutTime || DEFAULT_PAYMENT_SETTINGS.checkOutTime,
    nights: r.nights,
    adults: r.adults,
    children: r.children,
    currency: r.currency,
    totalAmount: r.totalAmount,
    reportedAmountPaid: r.reportedAmountPaid,
    paymentStatus: r.paymentStatus,
    reservationStatus: r.reservationStatus,
    displayStatus: statusInfo.displayStatus,
    isValidForArrival: statusInfo.isValidForArrival,
    invalidReason: statusInfo.invalidReason,
    verifiedAt: r.verifiedAt,
    confirmationDocumentAvailable: isActiveConfirmed,
    receiptDocumentAvailable: receiptEligible,
    fullPaymentPolicyHeading: FULL_PAYMENT_POLICY_HEADING,
    fullPaymentPolicyText: settings?.fullPaymentPolicyText?.trim() || FULL_PAYMENT_POLICY_TEXT,
    arrivalInstructions: settings?.arrivalInstructions || DEFAULT_PAYMENT_SETTINGS.arrivalInstructions,
    cancellationInstructions:
      settings?.cancellationInstructions || DEFAULT_PAYMENT_SETTINGS.cancellationInstructions,
  };
}

export async function requestTrackingOtpChallenge(
  input: {
    identifier: unknown;
    channel?: unknown;
  },
  clientIp: string,
  deps?: ReservationServiceDeps
): Promise<{
  accepted: boolean;
  challengeId: string | null;
  maskedDestination: string;
  expiresInMinutes: number;
  message: string;
}> {
  const cleanIdentifier =
    typeof input.identifier === 'string'
      ? input.identifier.trim().toUpperCase().slice(0, 64)
      : '';
  const channel: 'email' | 'sms' = input.channel === 'sms' ? 'sms' : 'email';

  if (cleanIdentifier.length < 5) {
    throw new AuthorizationError(
      400,
      'INVALID_BOOKING_REFERENCE',
      'Please enter a valid booking verification code (AMJ-XXXX-XXXXXX) or reservation reference.'
    );
  }

  const db = getReservationDb(deps);
  const currentMs = nowMs(deps);
  const ts = new Date(currentMs).toISOString();

  // Enforce IP and identifier rate limits even if delivery is unconfigured
  checkAndIncrementRateLimit(db, `otp_req_ip:${clientIp || 'unknown'}`, 10, 15 * 60 * 1000, currentMs);
  checkAndIncrementRateLimit(db, `otp_req_id:${cleanIdentifier}`, 5, 15 * 60 * 1000, currentMs);

  const otpCaps = getPublicTrackingCapabilities(deps);
  if (!otpCaps.anyConfigured) {
    throw new AuthorizationError(
      503,
      'OTP_DELIVERY_UNAVAILABLE',
      'Automated email and SMS verification is not configured on this server yet. Please contact Amboseli Manjaro management directly to verify your booking.'
    );
  }
  if (channel === 'sms' && !otpCaps.smsConfigured) {
    throw new AuthorizationError(
      503,
      'OTP_CHANNEL_UNAVAILABLE',
      'SMS verification is not configured on this server. Please choose Registered Email verification or contact Amboseli Manjaro management directly.'
    );
  }
  if (channel === 'email' && !otpCaps.emailConfigured) {
    throw new AuthorizationError(
      503,
      'OTP_CHANNEL_UNAVAILABLE',
      'Email verification is not configured on this server. Please choose Registered SMS verification or contact Amboseli Manjaro management directly.'
    );
  }

  db.exec('BEGIN IMMEDIATE');
  let matched: ReservationRecord | null = null;
  try {
    expireOverdueHoldsInTx(db, ts);
    const row = db
      .prepare(
        `SELECT * FROM reservations
         WHERE UPPER(reservation_reference) = ? OR UPPER(confirmation_reference) = ?`
      )
      .get(cleanIdentifier, cleanIdentifier) as Record<string, unknown> | undefined;
    if (row) {
      matched = rowToReservation(row);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  // Constant non-enumerating response when reservation doesn't exist
  if (!matched) {
    return {
      accepted: true,
      challengeId: null,
      maskedDestination: 'registered contact',
      expiresInMinutes: 10,
      message:
        'If a matching reservation exists, a one-time verification code has been sent to your registered contact.',
    };
  }

  const otpCode = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto
    .createHmac('sha256', salt)
    .update(otpCode)
    .digest('hex');
  const codeHash = `${salt}:${hash}`;
  const challengeId = `otp_${crypto.randomBytes(10).toString('hex')}`;
  const expiresAt = new Date(currentMs + 10 * 60 * 1000).toISOString();
  const maskedDestination =
    channel === 'sms' ? maskPhone(matched.guestTelephone) : maskEmail(matched.guestEmail);

  db.prepare(
    `INSERT INTO tracking_otp_challenges
      (id, reservation_id, code_hash, channel, destination_masked, attempts, max_attempts, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, 0, 5, ?, ?)`
  ).run(challengeId, matched.id, codeHash, channel, maskedDestination, expiresAt, ts);

  const deliveryOutcome = deps?.sendOtpNotification
    ? await deps.sendOtpNotification({
        reservationReference: matched.confirmationReference || matched.reservationReference,
        channel,
        destination: channel === 'sms' ? matched.guestTelephone : matched.guestEmail,
        otpCode,
        expiresInMinutes: 10,
      })
    : await dispatchTrackingOtpNotification(
        {
          email: matched.guestEmail,
          phone: matched.guestTelephone,
          channel,
          otpCode,
          reservationReference: matched.confirmationReference || matched.reservationReference,
          expiresInMinutes: 10,
        },
        {
          sendEmail: deps?.sendEmail,
          sendSms: deps?.sendSms,
          fetchImpl: deps?.fetchImpl,
          now: deps?.now,
        }
      );

  if (deliveryOutcome.status !== 'sent') {
    throw new AuthorizationError(
      deliveryOutcome.status === 'unconfigured' ? 503 : 502,
      deliveryOutcome.status === 'unconfigured'
        ? 'OTP_DELIVERY_UNAVAILABLE'
        : 'OTP_DELIVERY_FAILED',
      deliveryOutcome.status === 'unconfigured'
        ? 'Selected verification channel is not configured on this server. Please contact Amboseli Manjaro management directly.'
        : deliveryOutcome.detail || 'Unable to deliver verification code right now.'
    );
  }

  return {
    accepted: true,
    challengeId,
    maskedDestination,
    expiresInMinutes: 10,
    message:
      'If a matching reservation exists, a one-time verification code has been sent to your registered contact.',
  };
}

export function verifyTrackingOtpChallenge(
  input: {
    challengeId: unknown;
    identifier: unknown;
    otpCode: unknown;
  },
  clientIp: string,
  deps?: ReservationServiceDeps
): {
  trackingToken: string;
  expiresAt: string;
  reservation: PublicTrackedReservation;
} {
  const challengeId = typeof input.challengeId === 'string' ? input.challengeId.trim() : '';
  const cleanIdentifier =
    typeof input.identifier === 'string'
      ? input.identifier.trim().toUpperCase().slice(0, 64)
      : '';
  const otpCode = typeof input.otpCode === 'string' ? input.otpCode.trim() : '';

  const db = getReservationDb(deps);
  const currentMs = nowMs(deps);
  const ts = new Date(currentMs).toISOString();

  checkAndIncrementRateLimit(db, `otp_verify_ip:${clientIp || 'unknown'}`, 15, 15 * 60 * 1000, currentMs);

  if (!challengeId || !cleanIdentifier || !/^\d{6}$/.test(otpCode)) {
    throw new AuthorizationError(
      401,
      'INVALID_OTP',
      'Invalid or expired one-time verification code.'
    );
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    expireOverdueHoldsInTx(db, ts);

    const ch = db
      .prepare('SELECT * FROM tracking_otp_challenges WHERE id = ?')
      .get(challengeId) as
      | {
          id: string;
          reservation_id: string;
          code_hash: string;
          attempts: number;
          max_attempts: number;
          expires_at: string;
          verified_at: string | null;
        }
      | undefined;

    if (!ch || ch.verified_at) {
      throw new AuthorizationError(
        401,
        'INVALID_OTP',
        'Invalid or expired one-time verification code.'
      );
    }

    if (Date.parse(ch.expires_at) < currentMs) {
      throw new AuthorizationError(
        401,
        'OTP_EXPIRED',
        'This one-time verification code has expired. Please request a new code.'
      );
    }

    if (ch.attempts >= ch.max_attempts) {
      throw new AuthorizationError(
        429,
        'OTP_ATTEMPTS_EXCEEDED',
        'Maximum verification attempts exceeded for this code. Please request a new verification code.'
      );
    }

    const resRow = db
      .prepare('SELECT * FROM reservations WHERE id = ?')
      .get(ch.reservation_id) as Record<string, unknown> | undefined;

    if (!resRow) {
      throw new AuthorizationError(401, 'INVALID_OTP', 'Invalid or expired verification code.');
    }

    const reservation = rowToReservation(resRow);
    const matchesRef =
      reservation.reservationReference.toUpperCase() === cleanIdentifier ||
      (reservation.confirmationReference || '').toUpperCase() === cleanIdentifier;

    if (!matchesRef) {
      throw new AuthorizationError(401, 'INVALID_OTP', 'Verification reference mismatch.');
    }

    const [salt, storedHash] = ch.code_hash.split(':');
    const candidateHash = crypto
      .createHmac('sha256', salt || '')
      .update(otpCode)
      .digest('hex');

    const a = Buffer.from(candidateHash, 'utf8');
    const b = Buffer.from(storedHash || '', 'utf8');
    const matched = a.length === b.length && crypto.timingSafeEqual(a, b);

    if (!matched) {
      const nextAttempts = ch.attempts + 1;
      db.prepare('UPDATE tracking_otp_challenges SET attempts = ? WHERE id = ?').run(
        nextAttempts,
        ch.id
      );
      db.exec('COMMIT');
      if (nextAttempts >= ch.max_attempts) {
        throw new AuthorizationError(
          429,
          'OTP_ATTEMPTS_EXCEEDED',
          'Maximum verification attempts exceeded for this code. Please request a new verification code.'
        );
      }
      throw new AuthorizationError(
        401,
        'INVALID_OTP',
        'Invalid one-time verification code.'
      );
    }

    db.prepare('UPDATE tracking_otp_challenges SET verified_at = ? WHERE id = ?').run(ts, ch.id);
    const { token, expiresAt } = signTrackingSessionToken(reservation.id, db, deps);
    db.exec('COMMIT');

    const storedSettings = getStoredPaymentSettings(deps);
    return {
      trackingToken: token,
      expiresAt,
      reservation: toPublicTrackedReservation(reservation, storedSettings),
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore if already committed on invalid attempt increment
    }
    throw err;
  }
}

export function getVerifiedTrackedReservation(
  trackingToken: string | undefined,
  deps?: ReservationServiceDeps
): PublicTrackedReservation {
  const db = getReservationDb(deps);
  const reservationId = verifyTrackingSessionToken(trackingToken, db, deps);
  const ts = nowIso(deps);

  db.exec('BEGIN IMMEDIATE');
  try {
    expireOverdueHoldsInTx(db, ts);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const row = db
    .prepare('SELECT * FROM reservations WHERE id = ?')
    .get(reservationId) as Record<string, unknown> | undefined;
  if (!row) {
    throw new AuthorizationError(404, 'RESERVATION_NOT_FOUND', 'Reservation record not found.');
  }
  const storedSettings = getStoredPaymentSettings(deps);
  return toPublicTrackedReservation(rowToReservation(row), storedSettings);
}

export async function getReservationDocumentPdf(
  reservationId: string,
  docType: 'confirmation' | 'receipt',
  options?: { allowArchivedForStaff?: boolean },
  deps?: ReservationServiceDeps
): Promise<{
  buffer: Buffer;
  filename: string;
  documentNumber: string;
}> {
  const db = getReservationDb(deps);
  const ts = nowIso(deps);

  db.exec('BEGIN IMMEDIATE');
  try {
    expireOverdueHoldsInTx(db, ts);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const row = db
    .prepare('SELECT * FROM reservations WHERE id = ?')
    .get(reservationId) as Record<string, unknown> | undefined;

  if (!row) {
    throw new AuthorizationError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found.');
  }

  const reservation = rowToReservation(row);
  const statusInfo = mapReservationToPublicTrackingStatus(reservation);

  if (docType === 'receipt') {
    if (reservation.paymentStatus !== 'Payment Verified') {
      throw new AuthorizationError(
        409,
        'PAYMENT_NOT_VERIFIED',
        'A Payment Receipt PDF can only be generated once full payment has been verified.'
      );
    }
    if (
      !options?.allowArchivedForStaff &&
      (reservation.reservationStatus === 'Cancelled' ||
        reservation.reservationStatus === 'Booking Expired')
    ) {
      throw new AuthorizationError(
        409,
        'RESERVATION_INVALID_OR_CANCELLED',
        statusInfo.invalidReason || 'Receipt download is unavailable for this reservation.'
      );
    }
  } else {
    const isActiveConfirmed =
      reservation.paymentStatus === 'Payment Verified' &&
      (reservation.reservationStatus === 'Confirmed' ||
        reservation.reservationStatus === 'Checked In' ||
        reservation.reservationStatus === 'Checked Out');
    if (!isActiveConfirmed && !options?.allowArchivedForStaff) {
      throw new AuthorizationError(
        409,
        'RESERVATION_INVALID_OR_CANCELLED',
        statusInfo.invalidReason ||
          'An Official Booking Confirmation PDF is only available for active confirmed reservations.'
      );
    }
    if (
      !isActiveConfirmed &&
      reservation.paymentStatus !== 'Payment Verified' &&
      !reservation.confirmationReference
    ) {
      throw new AuthorizationError(
        409,
        'CONFIRMATION_NOT_ISSUED',
        'No Official Booking Confirmation has been issued for this reservation yet.'
      );
    }
  }

  const docNum =
    docType === 'receipt'
      ? reservation.receiptNumber || `RCP-${reservation.reservationReference}`
      : reservation.confirmationDocumentNumber ||
        `CONF-${reservation.confirmationReference || reservation.reservationReference}`;

  // Use stored un-invalidated PDF buffer for active confirmed stays
  const stored = db
    .prepare(
      `SELECT pdf_blob, document_number, invalidated_at
       FROM reservation_documents
       WHERE reservation_id = ? AND doc_type = ?`
    )
    .get(reservation.id, docType) as
    | { pdf_blob: Uint8Array; document_number: string; invalidated_at: string | null }
    | undefined;

  if (stored && !stored.invalidated_at) {
    const code = reservation.confirmationReference || reservation.reservationReference;
    return {
      buffer: Buffer.from(stored.pdf_blob),
      documentNumber: stored.document_number,
      filename:
        docType === 'receipt'
          ? `Amboseli-Manjaro-Receipt-${reservation.reservationReference}.pdf`
          : `Amboseli-Manjaro-Confirmation-${code}.pdf`,
    };
  }

  // Generate fresh PDF on demand (active or archival staff snapshot)
  const { contactOverrides, bookingSettings } = resolveEffectiveDocumentSettings(deps);
  const freshBuffer =
    docType === 'receipt'
      ? await generatePaymentReceiptPdfBuffer(reservation, contactOverrides, {
          allowCancelledArchival: Boolean(options?.allowArchivedForStaff),
        })
      : await generateBookingConfirmationPdfBuffer(reservation, contactOverrides, {
          allowArchivalSnapshot: Boolean(options?.allowArchivedForStaff),
          bookingSettings,
        });

  if (
    reservation.reservationStatus === 'Confirmed' ||
    reservation.reservationStatus === 'Checked In' ||
    reservation.reservationStatus === 'Checked Out'
  ) {
    savePdfDocumentToDb(db, reservation.id, docType, docNum, freshBuffer, ts);
  }

  const code = reservation.confirmationReference || reservation.reservationReference;
  return {
    buffer: freshBuffer,
    documentNumber: docNum,
    filename:
      docType === 'receipt'
        ? `Amboseli-Manjaro-Receipt-${reservation.reservationReference}.pdf`
        : `Amboseli-Manjaro-Confirmation-${code}.pdf`,
  };
}

export async function getVerifiedTrackedPdf(
  trackingToken: string | undefined,
  docType: 'confirmation' | 'receipt',
  deps?: ReservationServiceDeps
): Promise<{ buffer: Buffer; filename: string }> {
  const db = getReservationDb(deps);
  const reservationId = verifyTrackingSessionToken(trackingToken, db, deps);
  const result = await getReservationDocumentPdf(
    reservationId,
    docType,
    { allowArchivedForStaff: false },
    deps
  );
  return { buffer: result.buffer, filename: result.filename };
}

export async function regenerateReservationDocumentsByStaff(
  reservationId: string,
  staff: VerifiedBookingStaff,
  deps?: ReservationServiceDeps
): Promise<ReservationRecord> {
  const db = getReservationDb(deps);
  const ts = nowIso(deps);
  const row = db
    .prepare('SELECT * FROM reservations WHERE id = ?')
    .get(reservationId) as Record<string, unknown> | undefined;
  if (!row) {
    throw new AuthorizationError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found.');
  }
  const current = rowToReservation(row);
  if (
    current.paymentStatus !== 'Payment Verified' ||
    (current.reservationStatus !== 'Confirmed' &&
      current.reservationStatus !== 'Checked In' &&
      current.reservationStatus !== 'Checked Out')
  ) {
    throw new AuthorizationError(
      409,
      'DOCUMENTS_NOT_ELIGIBLE',
      'Official confirmation and receipt PDFs can only be regenerated for active Payment Verified & Confirmed stays.'
    );
  }

  const confCode = current.confirmationReference || current.reservationReference;
  const confDocNum = current.confirmationDocumentNumber || `CONF-${confCode}`;
  const receiptDocNum = current.receiptNumber || `RCP-${current.reservationReference}`;

  const { contactOverrides, bookingSettings } = resolveEffectiveDocumentSettings(deps);
  const [confPdf, receiptPdf] = await Promise.all([
    generateBookingConfirmationPdfBuffer(current, contactOverrides, { bookingSettings }),
    generatePaymentReceiptPdfBuffer(current, contactOverrides),
  ]);

  db.exec('BEGIN IMMEDIATE');
  try {
    savePdfDocumentToDb(db, current.id, 'confirmation', confDocNum, confPdf, ts);
    savePdfDocumentToDb(db, current.id, 'receipt', receiptDocNum, receiptPdf, ts);

    db.prepare(
      `UPDATE reservations
       SET confirmation_document_number = ?,
           receipt_number = ?,
           documents_generated_at = ?,
           updated_at = ?
       WHERE id = ?`
    ).run(confDocNum, receiptDocNum, ts, ts, current.id);

    appendAuditLog(db, {
      reservationId: current.id,
      reservationReference: current.reservationReference,
      action: 'DOCUMENTS_REGENERATED',
      actorType: 'staff',
      actorIdentifier: staff.email,
      summary: `Regenerated Official Booking Confirmation PDF (${confDocNum}) and Payment Receipt PDF (${receiptDocNum}).`,
      details: { confDocNum, receiptDocNum },
      createdAt: ts,
    });
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const fresh = db.prepare('SELECT * FROM reservations WHERE id = ?').get(current.id) as Record<
    string,
    unknown
  >;
  return rowToReservation(fresh);
}

export async function resendConfirmationByStaff(
  reservationId: string,
  staff: VerifiedBookingStaff,
  deps?: ReservationServiceDeps
): Promise<ReservationRecord> {
  const db = getReservationDb(deps);
  const ts = nowIso(deps);
  const row = db
    .prepare('SELECT * FROM reservations WHERE id = ?')
    .get(reservationId) as Record<string, unknown> | undefined;
  if (!row) {
    throw new AuthorizationError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found.');
  }
  const current = rowToReservation(row);
  if (
    current.paymentStatus !== 'Payment Verified' ||
    (current.reservationStatus !== 'Confirmed' &&
      current.reservationStatus !== 'Checked In')
  ) {
    throw new AuthorizationError(
      409,
      'RESEND_NOT_ELIGIBLE',
      'Confirmations may only be resent for active Confirmed bookings with verified payment.'
    );
  }

  const confDoc = await getReservationDocumentPdf(
    current.id,
    'confirmation',
    { allowArchivedForStaff: false },
    deps
  );
  const receiptDoc = await getReservationDocumentPdf(
    current.id,
    'receipt',
    { allowArchivedForStaff: false },
    deps
  );

  const { contactOverrides, bookingSettings } = resolveEffectiveDocumentSettings(deps);
  const outcomes = await dispatchConfirmedBookingNotifications(
    current,
    confDoc.buffer,
    receiptDoc.buffer,
    {
      sendEmail: deps?.sendEmail,
      sendSms: deps?.sendSms,
      fetchImpl: deps?.fetchImpl,
      now: deps?.now,
    },
    contactOverrides,
    {
      ...bookingSettings,
      sendEmailOnConfirm: true,
      sendSmsOnConfirm: true,
    }
  );

  const combinedStatus =
    outcomes.email.status === 'sent' || outcomes.sms.status === 'sent'
      ? 'notifications_sent'
      : outcomes.email.status === 'failed' || outcomes.sms.status === 'failed'
      ? 'notification_delivery_failed'
      : 'manual_follow_up_pending';
  const combinedDetail = `Email: ${outcomes.email.detail} | SMS: ${outcomes.sms.detail}`;

  db.prepare(
    `UPDATE reservations
     SET notification_status = ?,
         notification_detail = ?,
         email_delivery_status = ?,
         email_delivery_detail = ?,
         email_delivered_at = COALESCE(?, email_delivered_at),
         sms_delivery_status = ?,
         sms_delivery_detail = ?,
         sms_delivered_at = COALESCE(?, sms_delivered_at),
         updated_at = ?
     WHERE id = ?`
  ).run(
    combinedStatus,
    combinedDetail,
    outcomes.email.status,
    outcomes.email.detail,
    outcomes.email.deliveredAt,
    outcomes.sms.status,
    outcomes.sms.detail,
    outcomes.sms.deliveredAt,
    ts,
    current.id
  );

  appendAuditLog(db, {
    reservationId: current.id,
    reservationReference: current.reservationReference,
    action: 'CONFIRMATION_RESENT',
    actorType: 'staff',
    actorIdentifier: staff.email,
    summary: `Resent confirmation notifications (Email: ${outcomes.email.status}; SMS: ${outcomes.sms.status}).`,
    details: { emailStatus: outcomes.email.status, smsStatus: outcomes.sms.status },
    createdAt: ts,
  });

  const fresh = db.prepare('SELECT * FROM reservations WHERE id = ?').get(current.id) as Record<
    string,
    unknown
  >;
  return rowToReservation(fresh);
}

export function verifyBookingCodeForStaff(
  codeInput: string,
  deps?: ReservationServiceDeps
): {
  found: boolean;
  valid: boolean;
  verdict: string;
  reservation: ReservationRecord | null;
} {
  const clean = codeInput.trim().toUpperCase();
  if (!clean) {
    throw new AuthorizationError(400, 'CODE_REQUIRED', 'Please enter a confirmation or booking code.');
  }

  const db = getReservationDb(deps);
  const ts = nowIso(deps);
  db.exec('BEGIN IMMEDIATE');
  try {
    expireOverdueHoldsInTx(db, ts);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const row = db
    .prepare(
      `SELECT * FROM reservations
       WHERE UPPER(confirmation_reference) = ? OR UPPER(reservation_reference) = ?`
    )
    .get(clean, clean) as Record<string, unknown> | undefined;

  if (!row) {
    return {
      found: false,
      valid: false,
      verdict: 'No reservation record matched this verification code.',
      reservation: null,
    };
  }

  const record = rowToReservation(row);
  const statusInfo = mapReservationToPublicTrackingStatus(record);
  return {
    found: true,
    valid: statusInfo.isValidForArrival,
    verdict: statusInfo.isValidForArrival
      ? `${statusInfo.displayStatus} — Assigned: ${record.assignedUnitLabel || 'Camp Unit'}`
      : statusInfo.invalidReason || statusInfo.displayStatus,
    reservation: record,
  };
}

export async function notifyCampOfBookingEnquiry(
  rawInput: Record<string, unknown>,
  deps?: ReservationServiceDeps
): Promise<ChannelDeliveryResult> {
  const guestName =
    typeof rawInput.guestName === 'string' ? rawInput.guestName.trim().slice(0, 120) : '';
  const emailCheck = validateEmailAddress(
    typeof rawInput.email === 'string' ? rawInput.email : ''
  );
  const telephone =
    typeof rawInput.telephone === 'string' ? rawInput.telephone.trim().slice(0, 40) : '';
  const arrivalDate =
    typeof rawInput.arrivalDate === 'string' ? rawInput.arrivalDate.trim().slice(0, 20) : '';
  const departureDate =
    typeof rawInput.departureDate === 'string' ? rawInput.departureDate.trim().slice(0, 20) : '';
  const adultsRaw = Number(rawInput.adults);
  const childrenRaw = Number(rawInput.children);
  const adults = Number.isFinite(adultsRaw) ? Math.max(1, Math.min(30, Math.floor(adultsRaw))) : 1;
  const children = Number.isFinite(childrenRaw)
    ? Math.max(0, Math.min(30, Math.floor(childrenRaw)))
    : 0;

  if (guestName.length < 2 || !emailCheck.valid || telephone.length < 5) {
    throw new AuthorizationError(
      400,
      'INVALID_ENQUIRY',
      'Guest name, valid email address, and telephone number are required.'
    );
  }
  if (!DATE_REGEX.test(arrivalDate) || !DATE_REGEX.test(departureDate) || departureDate <= arrivalDate) {
    throw new AuthorizationError(
      400,
      'INVALID_DATES',
      'Valid arrival and departure dates are required.'
    );
  }

  const { contactOverrides } = resolveEffectiveDocumentSettings(deps);
  return dispatchBookingEnquiryNotification(
    {
      enquiryReference:
        typeof rawInput.enquiryReference === 'string'
          ? rawInput.enquiryReference.trim().slice(0, 80)
          : undefined,
      guestName,
      email: emailCheck.normalized,
      telephone,
      arrivalDate,
      departureDate,
      adults,
      children,
      accommodationPreference:
        typeof rawInput.accommodationPreference === 'string'
          ? rawInput.accommodationPreference.trim().slice(0, 160)
          : undefined,
      specialRequests:
        typeof rawInput.specialRequests === 'string'
          ? rawInput.specialRequests.trim().slice(0, 2000)
          : undefined,
    },
    {
      sendEmail: deps?.sendEmail,
      sendSms: deps?.sendSms,
      fetchImpl: deps?.fetchImpl,
      now: deps?.now,
    },
    contactOverrides
  );
}

