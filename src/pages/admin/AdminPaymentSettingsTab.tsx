import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  Lock,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Shield,
  Trash2,
} from 'lucide-react';
import { useCampData } from '../../contexts/CampDataContext';
import {
  fetchAdminDocumentPdfBlobUrl,
  fetchAdminPaymentSettingsBundle,
  fetchAdminReservations,
  regenerateAdminReservationDocuments,
  resendAdminBookingConfirmation,
  saveAdminPaymentSettingsBundle,
} from '../../lib/reservationClient';
import {
  AdditionalChargeConfig,
  BookingPdfContactConfig,
  ChargeCalculationType,
  DeliveryChannelStatus,
  PaymentMethodConfig,
  PaymentMethodType,
  PaymentSettingsConfig,
  ReservationAuditEntry,
  ReservationIntegrationStatus,
  ReservationRecord,
} from '../../types/cms';

const CHARGE_TYPE_LABELS: Record<ChargeCalculationType, string> = {
  per_stay: 'Flat per stay',
  per_night: 'Per night',
  per_guest: 'Per guest',
  per_guest_per_night: 'Per guest / night',
};

const DEFAULT_PDF_CONTACT: BookingPdfContactConfig = {
  businessName: 'AMBOSELI MANJARO – Game Lodge & Camping Site',
  secondaryBrand: 'Manjaro Wildlife Eco Camp',
  email: 'info@manjarowildlife.com',
  phone: '',
  whatsapp: '',
  website: 'manjarowildlife.com',
  locationLine:
    "Inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate, Kenya",
};

function deliveryBadgeClasses(status: DeliveryChannelStatus): string {
  switch (status) {
    case 'sent':
      return 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]';
    case 'failed':
      return 'bg-red-50 text-red-900 border-red-300';
    case 'unconfigured':
      return 'bg-amber-50 text-amber-950 border-amber-300';
    default:
      return 'bg-[#F6F3EC] text-[#6C523B] border-[#1D201D]/20';
  }
}

export const AdminPaymentSettingsTab: React.FC = () => {
  const { user, isOwner } = useCampData();

  const [settings, setSettings] = useState<PaymentSettingsConfig | null>(null);
  const [integrations, setIntegrations] = useState<ReservationIntegrationStatus | null>(null);
  const [currenciesText, setCurrenciesText] = useState('USD, KES');
  const [newChargeLabel, setNewChargeLabel] = useState('');
  const [newChargeAmount, setNewChargeAmount] = useState('');
  const [newChargeType, setNewChargeType] = useState<ChargeCalculationType>('per_stay');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Delivery controls, Payment Records & Audit History search
  const [txSearch, setTxSearch] = useState('');
  const [confirmSearch, setConfirmSearch] = useState('');
  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<ReservationAuditEntry[]>([]);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [docPreview, setDocPreview] = useState<{
    reservationId: string;
    docType: 'confirmation' | 'receipt';
    blobUrl: string;
    filename: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (docPreview?.blobUrl) {
        URL.revokeObjectURL(docPreview.blobUrl);
      }
    };
  }, [docPreview]);

  const loadData = useCallback(async () => {
    if (!user || !isOwner) return;
    setLoading(true);
    setError(null);
    try {
      const [bundle, list] = await Promise.all([
        fetchAdminPaymentSettingsBundle(user),
        fetchAdminReservations(user, {}),
      ]);
      const loadedContact = bundle.settings.pdfContact || DEFAULT_PDF_CONTACT;
      const normalizedPdfEmail =
        loadedContact.email?.trim().toLowerCase() === 'manjarowildlife@gmail.com'
          ? DEFAULT_PDF_CONTACT.email
          : loadedContact.email || DEFAULT_PDF_CONTACT.email;
      setSettings({
        ...bundle.settings,
        pdfContact: {
          ...loadedContact,
          email: normalizedPdfEmail,
        },
      });
      setIntegrations(bundle.integrations);
      setCurrenciesText(
        (bundle.settings.supportedCurrencies || [bundle.settings.defaultCurrency]).join(', ')
      );
      setReservations(list.reservations);
      setAuditLogs(list.auditLogs);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load booking & payment settings.'
      );
    } finally {
      setLoading(false);
    }
  }, [user, isOwner]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const updateMethod = (methodId: string, patch: Partial<PaymentMethodConfig>) => {
    setSettings((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        methods: prev.methods.map((m) => (m.id === methodId ? { ...m, ...patch } : m)),
      };
    });
  };

  const updatePdfContact = (patch: Partial<BookingPdfContactConfig>) => {
    setSettings((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        pdfContact: {
          ...(prev.pdfContact || DEFAULT_PDF_CONTACT),
          ...patch,
        },
      };
    });
  };

  const handleAddOtherMethod = () => {
    setSettings((prev) => {
      if (!prev || prev.methods.length >= 12) return prev;
      const newMethod: PaymentMethodConfig = {
        id: `other_${Date.now()}`,
        type: 'other' as PaymentMethodType,
        label: 'Administrator-Approved Method',
        enabled: false,
        instructions: '',
        accountDetails: '',
        referenceRules: 'Quote reservation reference',
        requireTransactionRef: true,
      };
      return {
        ...prev,
        methods: [...prev.methods, newMethod],
      };
    });
  };

  const handleRemoveMethod = (id: string) => {
    setSettings((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        methods: prev.methods.filter((m) => m.id !== id),
      };
    });
  };

  const handleAddGlobalCharge = () => {
    setError(null);
    const label = newChargeLabel.trim();
    const amount = Number(newChargeAmount);
    if (!label) {
      setError('Enter a charge label before adding a global charge.');
      return;
    }
    if (!Number.isFinite(amount) || amount < 0) {
      setError('Enter a valid non-negative global charge amount.');
      return;
    }
    setSettings((prev) => {
      if (!prev || prev.globalCharges.length >= 10) return prev;
      const nextCharge: AdditionalChargeConfig = {
        id: `global_chg_${Date.now()}`,
        label: label.slice(0, 120),
        amount: Math.round(amount * 100) / 100,
        chargeType: newChargeType,
      };
      return {
        ...prev,
        globalCharges: [...prev.globalCharges, nextCharge],
      };
    });
    setNewChargeLabel('');
    setNewChargeAmount('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !settings) return;
    setError(null);
    setNotice(null);

    const parsedCurrencies = currenciesText
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s) => s.length >= 3 && s.length <= 12);

    const payload: PaymentSettingsConfig = {
      ...settings,
      fullPaymentRequired: true,
      defaultCurrency: settings.defaultCurrency.trim().toUpperCase() || 'USD',
      supportedCurrencies:
        parsedCurrencies.length > 0 ? parsedCurrencies.slice(0, 12) : [settings.defaultCurrency],
      paymentHoldMinutes: Math.max(
        5,
        Math.min(1440, Math.floor(Number(settings.paymentHoldMinutes) || 30))
      ),
      verificationDeadlineHours: Math.max(
        1,
        Math.min(168, Math.floor(Number(settings.verificationDeadlineHours) || 24))
      ),
    };

    // Guardrail: cannot enable card method without authorized gateway confirmation
    for (const m of payload.methods) {
      if (m.type === 'card' && m.enabled && !m.gatewayConfigured) {
        setError(
          'Card payment can only be enabled once an authorized server payment gateway is configured.'
        );
        return;
      }
      if (
        m.enabled &&
        !m.accountDetails.trim() &&
        !m.instructions.trim() &&
        !(m.paybillOrTillNumber || '').trim()
      ) {
        setError(`Enter official account details, Paybill/Till, or instructions before enabling "${m.label}".`);
        return;
      }
    }

    setSaving(true);
    try {
      const savedBundle = await saveAdminPaymentSettingsBundle(user, payload);
      setSettings(savedBundle.settings);
      setIntegrations(savedBundle.integrations);
      setCurrenciesText(savedBundle.settings.supportedCurrencies.join(', '));
      setNotice(
        'Booking, payment & confirmation settings saved and applied to live reservations, PDFs & notifications.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleResendConfirmation = async (rec: ReservationRecord) => {
    if (!user) return;
    setResendingId(rec.id);
    setError(null);
    setNotice(null);
    try {
      const updated = await resendAdminBookingConfirmation(user, rec.id);
      setReservations((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setNotice(
        `Confirmation resend processed for ${updated.confirmationReference || updated.reservationReference} — Email: ${updated.emailDeliveryStatus}, SMS: ${updated.smsDeliveryStatus}.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to resend booking confirmation.'
      );
    } finally {
      setResendingId(null);
    }
  };

  const handleRegeneratePdfs = async (rec: ReservationRecord) => {
    if (!user) return;
    setRegeneratingId(rec.id);
    setError(null);
    setNotice(null);
    try {
      const updated = await regenerateAdminReservationDocuments(user, rec.id);
      setReservations((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setNotice(
        `Regenerated Official Confirmation & Receipt PDFs for ${
          updated.confirmationReference || updated.reservationReference
        } using current contact & booking details.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to regenerate PDFs.');
    } finally {
      setRegeneratingId(null);
    }
  };

  const handlePreviewPdf = async (
    rec: ReservationRecord,
    docType: 'confirmation' | 'receipt'
  ) => {
    if (!user) return;
    setError(null);
    try {
      const res = await fetchAdminDocumentPdfBlobUrl(user, rec.id, docType, 'inline');
      setDocPreview({
        reservationId: rec.id,
        docType,
        blobUrl: res.blobUrl,
        filename: res.filename,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open PDF preview.');
    }
  };

  const confirmedReservations = useMemo(() => {
    const active = reservations.filter(
      (r) =>
        r.paymentStatus === 'Payment Verified' &&
        (r.reservationStatus === 'Confirmed' || r.reservationStatus === 'Checked In')
    );
    const q = confirmSearch.trim().toLowerCase();
    if (!q) return active;
    return active.filter(
      (r) =>
        r.guestName.toLowerCase().includes(q) ||
        r.guestEmail.toLowerCase().includes(q) ||
        r.reservationReference.toLowerCase().includes(q) ||
        (r.confirmationReference || '').toLowerCase().includes(q)
    );
  }, [reservations, confirmSearch]);

  const filteredPayments = useMemo(() => {
    const withPayment = reservations.filter(
      (r) => r.paymentSubmittedAt || r.transactionReference
    );
    const q = txSearch.trim().toLowerCase();
    if (!q) return withPayment;
    return withPayment.filter(
      (r) =>
        (r.transactionReference || '').toLowerCase().includes(q) ||
        r.reservationReference.toLowerCase().includes(q) ||
        (r.confirmationReference || '').toLowerCase().includes(q) ||
        r.guestName.toLowerCase().includes(q)
    );
  }, [reservations, txSearch]);

  if (!isOwner) {
    return (
      <div className="bg-white border border-[#1D201D]/12 p-8 text-sm text-[#1D201D]/75">
        Only camp owners may modify everyday booking rules, official payment instructions, PDF
        contact details, or automated confirmation notification settings.
      </div>
    );
  }

  if (loading || !settings) {
    return (
      <div className="bg-white border border-[#1D201D]/12 p-8 text-xs uppercase tracking-widest text-[#6C523B]">
        Loading booking &amp; payment settings...
      </div>
    );
  }

  const pdfContact = settings.pdfContact || DEFAULT_PDF_CONTACT;

  return (
    <div className="space-y-8">
      <form
        onSubmit={handleSave}
        className="bg-white border border-[#1D201D]/15 p-6 md:p-8 space-y-10"
      >
        {/* Top Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#1D201D]/10">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[#6C523B] mb-1">
              Owner Everyday Operations
            </p>
            <h2 className="font-serif text-3xl text-[#1B3328]">
              Booking, Payment &amp; Confirmation Settings
            </h2>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-3 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#11211A] disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving Settings...' : 'Save All Settings'}</span>
          </button>
        </div>

        {error && (
          <div role="alert" className="p-3.5 bg-red-50 border border-red-200 text-red-900 text-xs">
            {error}
          </div>
        )}
        {notice && (
          <div
            role="status"
            className="p-3.5 bg-[#1B3328]/10 border border-[#1B3328]/25 text-[#1B3328] text-xs font-medium"
          >
            {notice}
          </div>
        )}

        {/* ================================================================= */}
        {/* 1. BOOKING SETTINGS                                               */}
        {/* ================================================================= */}
        <section className="space-y-5">
          <div className="border-b border-[#1D201D]/10 pb-2">
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#6C523B]">Section 1</p>
            <h3 className="font-serif text-2xl text-[#1B3328]">Booking Settings</h3>
          </div>

          {/* Enforced Full Payment Rule */}
          <div className="p-4 bg-[#FAF8F3] border border-[#C5A267] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#1B3328]">
                <Lock className="w-3.5 h-3.5 text-[#C5A267]" />
                <span>Full-Payment Requirement: 100% Upfront (No Deposits Permitted)</span>
              </div>
              <span className="px-2.5 py-0.5 bg-[#1B3328] text-[#F6F3EC] text-[10px] font-mono uppercase tracking-wider">
                Strictly Enforced
              </span>
            </div>
            <div>
              <label
                htmlFor="fullPaymentPolicyText"
                className="block text-[11px] uppercase tracking-wider text-[#6C523B] mb-1"
              >
                Full-Payment Guest Notice (Displayed at Reservation Checkout &amp; on Confirmation PDFs)
              </label>
              <textarea
                id="fullPaymentPolicyText"
                rows={2}
                maxLength={1000}
                value={settings.fullPaymentPolicyText || ''}
                onChange={(e) =>
                  setSettings({ ...settings, fullPaymentPolicyText: e.target.value })
                }
                className="w-full px-3.5 py-2 bg-white border border-[#1D201D]/15 text-xs leading-relaxed"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <div>
              <label
                htmlFor="paymentHoldMinutes"
                className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1"
              >
                Temporary Booking Hold Duration (Minutes)
              </label>
              <input
                id="paymentHoldMinutes"
                type="number"
                min={5}
                max={1440}
                value={settings.paymentHoldMinutes}
                onChange={(e) =>
                  setSettings({ ...settings, paymentHoldMinutes: Number(e.target.value) })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="verificationDeadlineHours"
                className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1"
              >
                Payment &amp; Verification Deadline (Hours)
              </label>
              <input
                id="verificationDeadlineHours"
                type="number"
                min={1}
                max={168}
                value={settings.verificationDeadlineHours}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    verificationDeadlineHours: Number(e.target.value),
                  })
                }
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono tabular-nums"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="checkInTime"
                  className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1"
                >
                  Check-In Time
                </label>
                <input
                  id="checkInTime"
                  type="text"
                  maxLength={60}
                  value={settings.checkInTime || ''}
                  onChange={(e) => setSettings({ ...settings, checkInTime: e.target.value })}
                  placeholder="12:00 PM"
                  className="w-full px-3 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="checkOutTime"
                  className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1"
                >
                  Check-Out Time
                </label>
                <input
                  id="checkOutTime"
                  type="text"
                  maxLength={60}
                  value={settings.checkOutTime || ''}
                  onChange={(e) => setSettings({ ...settings, checkOutTime: e.target.value })}
                  placeholder="10:00 AM"
                  className="w-full px-3 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="defaultCurrency"
                className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1"
              >
                Default Currency
              </label>
              <input
                id="defaultCurrency"
                type="text"
                value={settings.defaultCurrency}
                onChange={(e) =>
                  setSettings({ ...settings, defaultCurrency: e.target.value.toUpperCase() })
                }
                maxLength={12}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono uppercase"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="supportedCurrencies"
                className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1"
              >
                Supported Currencies (Comma-Separated)
              </label>
              <input
                id="supportedCurrencies"
                type="text"
                value={currenciesText}
                onChange={(e) => setCurrenciesText(e.target.value.toUpperCase())}
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono uppercase"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="cancellationInstructions"
              className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1"
            >
              Cancellation &amp; Date-Modification Instructions
            </label>
            <textarea
              id="cancellationInstructions"
              rows={2}
              maxLength={2000}
              value={settings.cancellationInstructions || ''}
              onChange={(e) =>
                setSettings({ ...settings, cancellationInstructions: e.target.value })
              }
              placeholder="Explain cancellation notice periods and amendment procedure..."
              className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
            />
          </div>

          {/* Global Camp-Wide Additional Charges */}
          <div className="p-5 bg-[#FAF8F3] border border-[#1D201D]/12 space-y-4">
            <div>
              <h4 className="font-serif text-lg text-[#1B3328]">
                Camp-Wide Additional Charges (Optional)
              </h4>
              <p className="text-xs text-[#1D201D]/70 mt-0.5">
                Applied automatically on top of suite rates and suite-specific fees (for example,
                conservation levies or park transfer charges). Leave empty if none apply.
              </p>
            </div>

            {settings.globalCharges.length > 0 && (
              <ul className="space-y-2">
                {settings.globalCharges.map((chg) => (
                  <li
                    key={chg.id}
                    className="flex items-center justify-between gap-4 bg-white border border-[#1D201D]/10 px-3.5 py-2 text-xs"
                  >
                    <div>
                      <span className="font-medium text-[#1B3328]">{chg.label}</span>
                      <span className="ml-3 font-mono tabular-nums text-[#6C523B]">
                        {settings.defaultCurrency} {chg.amount.toLocaleString()} (
                        {CHARGE_TYPE_LABELS[chg.chargeType]})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSettings({
                          ...settings,
                          globalCharges: settings.globalCharges.filter((c) => c.id !== chg.id),
                        })
                      }
                      className="text-red-700 hover:text-red-900 p-1 cursor-pointer"
                      aria-label={`Remove ${chg.label}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                value={newChargeLabel}
                onChange={(e) => setNewChargeLabel(e.target.value)}
                placeholder="Charge label"
                className="px-3 py-2 bg-white border border-[#1D201D]/15 text-xs"
              />
              <input
                type="number"
                min={0}
                step="0.01"
                value={newChargeAmount}
                onChange={(e) => setNewChargeAmount(e.target.value)}
                placeholder="Amount"
                className="px-3 py-2 bg-white border border-[#1D201D]/15 text-xs font-mono tabular-nums"
              />
              <select
                value={newChargeType}
                onChange={(e) => setNewChargeType(e.target.value as ChargeCalculationType)}
                className="px-3 py-2 bg-white border border-[#1D201D]/15 text-xs"
              >
                <option value="per_stay">Flat per stay</option>
                <option value="per_night">Per night</option>
                <option value="per_guest">Per guest</option>
                <option value="per_guest_per_night">Per guest / night</option>
              </select>
              <button
                type="button"
                onClick={handleAddGlobalCharge}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 border border-[#1B3328] text-xs uppercase tracking-wider text-[#1B3328] hover:bg-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Charge</span>
              </button>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* 2. PAYMENT SETTINGS                                               */}
        {/* ================================================================= */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1D201D]/10 pb-2">
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#6C523B]">Section 2</p>
              <h3 className="font-serif text-2xl text-[#1B3328]">
                Payment Settings (M-PESA, Bank Transfer &amp; Approved Methods)
              </h3>
              <p className="text-xs text-[#1D201D]/70 mt-0.5">
                Enable or disable channels and enter verified account details. Keep API secrets in
                server environment variables only.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddOtherMethod}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#1B3328]/35 text-xs uppercase tracking-wider text-[#1B3328] hover:bg-[#FAF8F3] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Approved Method</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {settings.methods.map((method) => (
              <div
                key={method.id}
                className={`border p-5 space-y-4 ${
                  method.enabled
                    ? 'bg-[#FAF8F3] border-[#1B3328]/40'
                    : 'bg-white border-[#1D201D]/12'
                }`}
              >
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#1D201D]/10">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 bg-[#EFEAE0] text-[#6C523B] shrink-0">
                      {method.type.replace('_', ' ')}
                    </span>
                    <input
                      type="text"
                      value={method.label}
                      onChange={(e) => updateMethod(method.id, { label: e.target.value })}
                      className="font-serif text-xl text-[#1B3328] bg-transparent border-b border-transparent focus:border-[#1B3328] focus:outline-none min-w-0 w-full"
                    />
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={method.enabled}
                        onChange={(e) => updateMethod(method.id, { enabled: e.target.checked })}
                      />
                      <span>{method.enabled ? 'Enabled' : 'Disabled'}</span>
                    </label>
                    {method.type === 'other' && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMethod(method.id)}
                        className="text-red-700 hover:text-red-900 p-1 cursor-pointer"
                        aria-label={`Delete ${method.label}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {method.type === 'card' && (
                  <label className="flex items-center gap-2 text-xs text-[#6C523B] bg-white p-2.5 border border-[#1D201D]/10">
                    <input
                      type="checkbox"
                      checked={Boolean(method.gatewayConfigured)}
                      onChange={(e) =>
                        updateMethod(method.id, {
                          gatewayConfigured: e.target.checked,
                          enabled: e.target.checked ? method.enabled : false,
                        })
                      }
                    />
                    <span>
                      Authorized payment gateway is configured on the server (required before
                      enabling card payments)
                    </span>
                  </label>
                )}

                {method.type === 'mpesa' && (
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-[#6C523B] mb-1">
                      M-PESA Paybill or Till Number
                    </label>
                    <input
                      type="text"
                      value={method.paybillOrTillNumber || ''}
                      onChange={(e) =>
                        updateMethod(method.id, { paybillOrTillNumber: e.target.value })
                      }
                      placeholder="Enter official camp Paybill or Buy Goods Till number"
                      className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-xs font-mono"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-[#6C523B] mb-1">
                    {method.type === 'bank_transfer'
                      ? 'Bank Transfer Details (Bank Name, Account Name, Account No., Swift/Branch)'
                      : method.type === 'mpesa'
                      ? 'M-PESA Account Name / Recipient Details'
                      : 'Official Account / Payment Channel Details'}
                  </label>
                  <textarea
                    rows={2}
                    value={method.accountDetails}
                    onChange={(e) => updateMethod(method.id, { accountDetails: e.target.value })}
                    placeholder={
                      method.type === 'bank_transfer'
                        ? 'Enter bank name, account name, account number, branch & SWIFT code'
                        : 'Official camp account details entered by management'
                    }
                    className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-[#6C523B] mb-1">
                    {method.type === 'mpesa'
                      ? 'M-PESA Payment Instructions'
                      : 'Guest Payment Instructions'}
                  </label>
                  <textarea
                    rows={2}
                    value={method.instructions}
                    onChange={(e) => updateMethod(method.id, { instructions: e.target.value })}
                    placeholder="Step-by-step instructions shown after the guest clicks RESERVE"
                    className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-[#6C523B] mb-1">
                    Payment Reference Instructions
                  </label>
                  <input
                    type="text"
                    value={method.referenceRules}
                    onChange={(e) => updateMethod(method.id, { referenceRules: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-xs"
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ================================================================= */}
        {/* 3. BOOKING CONFIRMATION SETTINGS                                  */}
        {/* ================================================================= */}
        <section className="space-y-6">
          <div className="border-b border-[#1D201D]/10 pb-2">
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#6C523B]">Section 3</p>
            <h3 className="font-serif text-2xl text-[#1B3328]">
              Booking Confirmation Settings &amp; PDF Contact Information
            </h3>
            <p className="text-xs text-[#1D201D]/70 mt-0.5">
              Controls official business details printed on Confirmation &amp; Payment Receipt PDFs,
              welcome/arrival notes, and automated email/SMS confirmation alerts.
            </p>
          </div>

          {/* Official Business Contact on Booking PDFs */}
          <div className="p-5 bg-[#FAF8F3] border border-[#1D201D]/12 space-y-4">
            <h4 className="font-serif text-lg text-[#1B3328]">
              Official Business Contact Information Displayed on Booking PDFs
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#6C523B] mb-1">
                  Primary Business Name
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={pdfContact.businessName}
                  onChange={(e) => updatePdfContact({ businessName: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#6C523B] mb-1">
                  Secondary Camp Brand
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={pdfContact.secondaryBrand}
                  onChange={(e) => updatePdfContact({ secondaryBrand: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#6C523B] mb-1">
                  Official Contact Email
                </label>
                <input
                  type="email"
                  maxLength={160}
                  value={pdfContact.email}
                  onChange={(e) => updatePdfContact({ email: e.target.value })}
                  placeholder="info@manjarowildlife.com"
                  className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#6C523B] mb-1">
                  Official Telephone
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={pdfContact.phone}
                  onChange={(e) => updatePdfContact({ phone: e.target.value })}
                  placeholder="+254 ..."
                  className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#6C523B] mb-1">
                  Official WhatsApp
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={pdfContact.whatsapp}
                  onChange={(e) => updatePdfContact({ whatsapp: e.target.value })}
                  placeholder="+254 ..."
                  className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#6C523B] mb-1">
                  Official Website Domain
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={pdfContact.website}
                  onChange={(e) => updatePdfContact({ website: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-xs font-mono"
                />
              </div>

              <div className="md:col-span-2 lg:col-span-3">
                <label className="block text-[11px] uppercase tracking-wider text-[#6C523B] mb-1">
                  Camp Location Line (Printed on Confirmation &amp; Receipt Headers)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={pdfContact.locationLine}
                  onChange={(e) => updatePdfContact({ locationLine: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-[#1D201D]/15 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div>
              <label
                htmlFor="guestConfirmationMessage"
                className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1"
              >
                Guest Confirmation Message
              </label>
              <textarea
                id="guestConfirmationMessage"
                rows={3}
                maxLength={2000}
                value={settings.guestConfirmationMessage || ''}
                onChange={(e) =>
                  setSettings({ ...settings, guestConfirmationMessage: e.target.value })
                }
                placeholder="Welcome message printed on the Official Confirmation PDF and confirmation email..."
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs leading-relaxed"
              />
            </div>

            <div>
              <label
                htmlFor="arrivalInstructions"
                className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1"
              >
                Arrival Instructions
              </label>
              <textarea
                id="arrivalInstructions"
                rows={3}
                maxLength={2000}
                value={settings.arrivalInstructions || ''}
                onChange={(e) =>
                  setSettings({ ...settings, arrivalInstructions: e.target.value })
                }
                placeholder="Park gate entry, ID checks, or transfer coordination guidance..."
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs leading-relaxed"
              />
            </div>
          </div>

          {/* Email & SMS Preferences + Honest Server Diagnostics */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="p-5 bg-[#FAF8F3] border border-[#1D201D]/12 space-y-3">
              <h4 className="font-serif text-lg text-[#1B3328]">
                Email &amp; SMS Notification Settings
              </h4>
              <label
                className={`flex items-start gap-2.5 text-xs text-[#1D201D] ${
                  integrations && !integrations.email.configured
                    ? 'opacity-70 cursor-not-allowed'
                    : 'cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={Boolean(integrations && !integrations.email.configured)}
                  checked={settings.autoSendEmailOnConfirm !== false}
                  onChange={(e) =>
                    setSettings({ ...settings, autoSendEmailOnConfirm: e.target.checked })
                  }
                  className="mt-0.5"
                />
                <span className="space-y-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <strong>Auto-send Confirmation Email with PDFs</strong>
                    {integrations && !integrations.email.configured && (
                      <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase bg-amber-50 text-amber-950 border border-amber-300">
                        NOT CONFIGURED
                      </span>
                    )}
                  </span>
                  <span className="block text-[#1D201D]/75">
                    Official Confirmation PDF + Official Payment Receipt PDF dispatched when
                    management verifies full payment.
                  </span>
                </span>
              </label>
              <label
                className={`flex items-start gap-2.5 text-xs text-[#1D201D] ${
                  integrations && !integrations.sms.configured
                    ? 'opacity-70 cursor-not-allowed'
                    : 'cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={Boolean(integrations && !integrations.sms.configured)}
                  checked={settings.autoSendSmsOnConfirm !== false}
                  onChange={(e) =>
                    setSettings({ ...settings, autoSendSmsOnConfirm: e.target.checked })
                  }
                  className="mt-0.5"
                />
                <span className="space-y-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <strong>Auto-send Confirmation SMS</strong>
                    {integrations && !integrations.sms.configured && (
                      <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase bg-amber-50 text-amber-950 border border-amber-300">
                        NOT CONFIGURED
                      </span>
                    )}
                  </span>
                  <span className="block text-[#1D201D]/75">
                    Sends the unique verification code (
                    <code className="font-mono">AMJ-XXXX-XXXXXX</code>) and{' '}
                    <code className="font-mono">/booking/track</code> link upon acceptance.
                  </span>
                </span>
              </label>
            </div>

            {integrations && (
              <div className="p-5 bg-white border border-[#1D201D]/15 space-y-3">
                <h4 className="font-serif text-lg text-[#1B3328]">
                  Optional Server Integrations &amp; Delivery Status
                </h4>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 py-1 border-b border-[#1D201D]/8">
                    <span className="flex items-center gap-1.5 font-medium text-[#1B3328]">
                      <Mail className="w-3.5 h-3.5 text-[#6C523B]" />
                      <span>Email Transport ({integrations.email.provider})</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-mono uppercase border ${
                        integrations.email.configured
                          ? 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]'
                          : 'bg-amber-50 text-amber-950 border-amber-300'
                      }`}
                    >
                      {integrations.email.configured ? 'CONNECTED' : 'NOT CONFIGURED'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 py-1 border-b border-[#1D201D]/8">
                    <span className="flex items-center gap-1.5 font-medium text-[#1B3328]">
                      <MessageSquare className="w-3.5 h-3.5 text-[#6C523B]" />
                      <span>SMS Gateway ({integrations.sms.provider})</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-mono uppercase border ${
                        integrations.sms.configured
                          ? 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]'
                          : 'bg-amber-50 text-amber-950 border-amber-300'
                      }`}
                    >
                      {integrations.sms.configured ? 'CONNECTED' : 'NOT CONFIGURED'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 py-1 border-b border-[#1D201D]/8">
                    <span className="flex items-center gap-1.5 font-medium text-[#1B3328]">
                      <Send className="w-3.5 h-3.5 text-[#6C523B]" />
                      <span>Reservation Webhook</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-mono uppercase border ${
                        integrations.pmsWebhook.configured
                          ? 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]'
                          : 'bg-amber-50 text-amber-950 border-amber-300'
                      }`}
                    >
                      {integrations.pmsWebhook.configured ? 'CONNECTED' : 'NOT CONFIGURED'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 py-1">
                    <span className="flex items-center gap-1.5 font-medium text-[#1B3328]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#6C523B]" />
                      <span>Public Tracking OTP (/booking/track)</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-mono uppercase border ${
                        integrations.otpVerification.configured
                          ? 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]'
                          : 'bg-amber-50 text-amber-950 border-amber-300'
                      }`}
                    >
                      {integrations.otpVerification.configured ? 'READY' : 'NOT CONFIGURED'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#1D201D]/65 pt-1">
                    All external credentials remain optional and strictly server-side (
                    <code className="font-mono">RESEND_API_KEY</code> /{' '}
                    <code className="font-mono">SMTP_HOST</code>,{' '}
                    <code className="font-mono">TWILIO_*</code>,{' '}
                    <code className="font-mono">RESERVATION_WEBHOOK_URL</code>). Internal bookings,
                    payment verification, and official PDFs work without any external providers.
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>
      </form>

      {/* ================================================================= */}
      {/* CONFIRMED BOOKINGS · DELIVERY STATUS & RESEND CONTROLS            */}
      {/* ================================================================= */}
      <div className="bg-white border border-[#1D201D]/15 p-6 md:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#1D201D]/10">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[#6C523B] mb-1">
              Confirmation Delivery Status &amp; Resend Controls
            </p>
            <h3 className="font-serif text-2xl text-[#1B3328]">
              Active Confirmed Reservations ({confirmedReservations.length})
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#6C523B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={confirmSearch}
                onChange={(e) => setConfirmSearch(e.target.value)}
                placeholder="Search AMJ code, guest, ref..."
                className="pl-8 pr-3 py-1.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs w-60"
              />
            </div>
            <button
              type="button"
              onClick={() => void loadData()}
              className="p-2 border border-[#1D201D]/20 text-[#1B3328] hover:border-[#1B3328] cursor-pointer"
              title="Refresh delivery statuses"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {confirmedReservations.length === 0 ? (
          <p className="text-xs text-[#1D201D]/65 py-6 text-center">
            No confirmed reservations match your search yet.
          </p>
        ) : (
          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {confirmedReservations.map((rec) => (
              <div
                key={rec.id}
                className="p-4 bg-[#FAF8F3] border border-[#1D201D]/12 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-serif text-base text-[#1B3328] font-medium">
                      {rec.guestName}
                    </span>
                    <span className="font-mono text-[11px] px-2 py-0.5 bg-[#EFEAE0] text-[#1B3328]">
                      {rec.confirmationReference || rec.reservationReference}
                    </span>
                    <span className="text-[#6C523B]">
                      {rec.accommodationName} ({rec.checkIn} → {rec.checkOut})
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span
                      className={`px-2 py-0.5 border font-mono text-[10px] uppercase ${deliveryBadgeClasses(
                        rec.emailDeliveryStatus
                      )}`}
                    >
                      Email:{' '}
                      {rec.emailDeliveryStatus === 'unconfigured'
                        ? 'NOT CONFIGURED'
                        : rec.emailDeliveryStatus}
                    </span>
                    <span
                      className={`px-2 py-0.5 border font-mono text-[10px] uppercase ${deliveryBadgeClasses(
                        rec.smsDeliveryStatus
                      )}`}
                    >
                      SMS:{' '}
                      {rec.smsDeliveryStatus === 'unconfigured'
                        ? 'NOT CONFIGURED'
                        : rec.smsDeliveryStatus}
                    </span>
                    {(rec.emailDeliveryDetail || rec.smsDeliveryDetail) && (
                      <span className="text-[11px] text-[#1D201D]/65 truncate max-w-xl">
                        {rec.emailDeliveryDetail || rec.smsDeliveryDetail}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handlePreviewPdf(rec, 'confirmation')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-[#1D201D]/20 text-[11px] uppercase tracking-wider text-[#1B3328] hover:border-[#1B3328] cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Confirmation PDF</span>
                  </button>
                  <button
                    type="button"
                    disabled={regeneratingId === rec.id}
                    onClick={() => void handleRegeneratePdfs(rec)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-[#1D201D]/20 text-[11px] uppercase tracking-wider text-[#6C523B] hover:border-[#1B3328] hover:text-[#1B3328] disabled:opacity-50 cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{regeneratingId === rec.id ? 'Updating...' : 'Refresh PDFs'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={
                      resendingId === rec.id ||
                      Boolean(
                        integrations &&
                          !integrations.email.configured &&
                          !integrations.sms.configured
                      )
                    }
                    onClick={() => void handleResendConfirmation(rec)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#1B3328] text-[#F6F3EC] text-[11px] uppercase tracking-wider hover:bg-[#11211A] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {resendingId === rec.id ? 'Resending...' : 'Resend Confirmation'}
                    </span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {docPreview && (
          <div className="mt-4 p-4 bg-[#FAF8F3] border border-[#1B3328]/25 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-mono text-[#1B3328] font-medium">
                {docPreview.filename}
              </p>
              <button
                type="button"
                onClick={() => setDocPreview(null)}
                className="text-xs uppercase tracking-wider text-[#6C523B] hover:text-[#1B3328] cursor-pointer"
              >
                Close Preview
              </button>
            </div>
            <iframe
              title={docPreview.filename}
              src={docPreview.blobUrl}
              className="w-full h-[460px] bg-white border border-[#1D201D]/15"
            />
          </div>
        )}
      </div>

      {/* Searchable Payment Records & Full Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-white border border-[#1D201D]/15 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#1D201D]/10">
            <h3 className="font-serif text-2xl text-[#1B3328]">Payment Records Search</h3>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#6C523B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Transaction ref, reservation ref, guest..."
                className="pl-8 pr-3 py-1.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs w-64"
              />
            </div>
          </div>

          {filteredPayments.length === 0 ? (
            <p className="text-xs text-[#1D201D]/65 py-6 text-center">
              No submitted payment records match your search.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {filteredPayments.map((rec) => (
                <div
                  key={rec.id}
                  className="p-3 bg-[#FAF8F3] border border-[#1D201D]/10 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 font-mono">
                    <span className="font-semibold text-[#1B3328]">
                      Tx: {rec.transactionReference || '—'}
                    </span>
                    <span className="text-[#6C523B]">{rec.paymentStatus}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>
                      {rec.guestName} · {rec.reservationReference}
                    </span>
                    <span className="font-mono tabular-nums">
                      {rec.currency} {(rec.reportedAmountPaid ?? rec.totalAmount).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#1D201D]/65">
                    {rec.paymentMethodLabel}
                    {rec.verifiedByEmail ? ` · Verified by ${rec.verifiedByEmail}` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white border border-[#1D201D]/15 p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#1D201D]/10">
            <Shield className="w-4 h-4 text-[#6C523B]" />
            <h3 className="font-serif text-2xl text-[#1B3328]">Verification &amp; Stay Audit Log</h3>
          </div>

          {auditLogs.length === 0 ? (
            <p className="text-xs text-[#1D201D]/65 py-6 text-center">
              No reservation or verification audit activity recorded yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {auditLogs.slice(0, 60).map((entry) => (
                <div
                  key={entry.id}
                  className="p-2.5 bg-[#F6F3EC] border border-[#1D201D]/10 text-xs space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[#6C523B]">
                    <span>
                      {entry.action}
                      {entry.reservationReference ? ` · ${entry.reservationReference}` : ''}
                    </span>
                    <span className="tabular-nums">
                      {new Date(entry.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[#1D201D]/85">{entry.summary}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* External Camp Software Integration Architecture Reference */}
      <div className="bg-[#11211A] text-[#E8E1D3] border border-[#C5A267]/25 p-6 md:p-8 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[#C5A267]">
              External Camp PMS / Integration Architecture
            </p>
            <h3 className="font-serif text-2xl text-[#F6F3EC]">
              Protected Integration Endpoints (Server Key Optional Until Activated)
            </h3>
          </div>
          {integrations && (
            <span
              className={`px-3 py-1 text-[10px] font-mono uppercase tracking-wider border ${
                integrations.externalPmsKey.configured
                  ? 'bg-[#1B3328] text-[#C5A267] border-[#C5A267]/50'
                  : 'bg-[#1B3328]/60 text-[#E8E1D3]/75 border-[#E8E1D3]/20'
              }`}
            >
              {integrations.externalPmsKey.configured
                ? 'CAMP_INTEGRATION_API_KEY: ACTIVE'
                : 'CAMP_INTEGRATION_API_KEY: NOT CONFIGURED'}
            </span>
          )}
        </div>
        <p className="text-xs text-[#E8E1D3]/80 max-w-3xl leading-relaxed">
          Camp PMS / check-in software integrates via server-authenticated endpoints using{' '}
          <code className="text-[#C5A267]">CAMP_INTEGRATION_API_KEY</code> (set in server
          environment variables) passed via <code className="text-[#C5A267]">X-Camp-Api-Key</code>{' '}
          or <code className="text-[#C5A267]">Authorization: Bearer</code>. Check-in is strictly
          enforced only when <code className="text-[#C5A267]">paymentStatus == Payment Verified</code>{' '}
          and <code className="text-[#C5A267]">reservationStatus == Confirmed</code>.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono pt-1">
          <div className="bg-[#1B3328] px-3 py-2 border border-[#C5A267]/20">
            GET /api/integrations/availability
          </div>
          <div className="bg-[#1B3328] px-3 py-2 border border-[#C5A267]/20">
            GET /api/integrations/reservations/:reference
          </div>
          <div className="bg-[#1B3328] px-3 py-2 border border-[#C5A267]/20">
            POST /api/integrations/reservations/:reference/check-in
          </div>
          <div className="bg-[#1B3328] px-3 py-2 border border-[#C5A267]/20">
            POST /api/integrations/reservations/:reference/check-out
          </div>
        </div>
      </div>
    </div>
  );
};
