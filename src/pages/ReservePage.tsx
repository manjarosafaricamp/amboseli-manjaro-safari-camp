import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck2,
  Lock,
  MapPin,
  Search,
  Upload,
} from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { resolveCampMapsHref } from '../components/AmboseliMap';
import {
  ReservationApiError,
  createGuestReservationHold,
  encodeEvidenceFileToBase64,
  fetchPublicAvailability,
  lookupReservationByReference,
  requestReservationQuote,
  submitPaymentConfirmation,
} from '../lib/reservationClient';
import { CAMP_ASSETS } from '../lib/defaults';
import { SafeImage } from '../components/SafeImage';
import { FloatingReveal, FloatingWords } from '../components/FloatingText';
import {
  ChargeCalculationType,
  PaymentMethodConfig,
  PaymentSettingsConfig,
  ReservationQuote,
  ReservationRecord,
  VALIDATION_LIMITS,
} from '../types/cms';

const CHARGE_TYPE_LABELS: Record<ChargeCalculationType, string> = {
  per_stay: 'Per stay',
  per_night: 'Per night',
  per_guest: 'Per guest',
  per_guest_per_night: 'Per guest / night',
};

const FULL_PAYMENT_POLICY_HEADING = 'FULL PAYMENT REQUIRED TO CONFIRM YOUR RESERVATION';
const FULL_PAYMENT_POLICY_TEXT =
  'All reservations require payment in full. We do not accept deposits or partial payments. Your booking is confirmed only after full payment has been received, verified and accepted by our management team.';

function formatIsoDateInput(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatMoney(currency: string, amount: number): string {
  return `${currency} ${amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatCountdown(deadlineIso: string, nowMs: number): string {
  const diffMs = new Date(deadlineIso).getTime() - nowMs;
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Expired';
  const totalSec = Math.floor(diffMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
  }
  return `${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
}

function getStatusBadgeClasses(status: string): string {
  switch (status) {
    case 'Confirmed':
    case 'Payment Verified':
    case 'Checked In':
      return 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]';
    case 'Under Verification':
    case 'Payment Submitted':
      return 'bg-[#C5A267]/20 text-[#6C523B] border-[#C5A267]';
    case 'Payment Rejected':
    case 'Booking Expired':
    case 'Cancelled':
      return 'bg-red-50 text-red-900 border-red-300';
    default:
      return 'bg-[#EFEAE0] text-[#1B3328] border-[#1D201D]/20';
  }
}

export const ReservePage: React.FC = () => {
  const { accommodations, contact, location } = useCampData();
  const campMapsHref = resolveCampMapsHref(location);
  const [searchParams] = useSearchParams();
  const initialSuiteParam = searchParams.get('suite') || '';
  const initialRefParam = searchParams.get('ref') || '';

  const publishedSuites = useMemo(
    () => accommodations.filter((a) => a.published),
    [accommodations]
  );

  const defaultDates = useMemo(() => {
    const start = new Date();
    start.setDate(start.getDate() + 14);
    const end = new Date(start);
    end.setDate(end.getDate() + 2);
    return {
      checkIn: formatIsoDateInput(start),
      checkOut: formatIsoDateInput(end),
    };
  }, []);

  const [mode, setMode] = useState<'new' | 'lookup'>(initialRefParam ? 'lookup' : 'new');

  // Availability overview & public settings
  const [publicSettings, setPublicSettings] = useState<PaymentSettingsConfig | null>(null);
  const [availabilityMap, setAvailabilityMap] = useState<
    Record<string, { availableUnits: number; unitCount: number; available: boolean }>
  >({});

  // Step 1: Selection & Quote
  const [selectedSuiteId, setSelectedSuiteId] = useState('');
  const [checkIn, setCheckIn] = useState(defaultDates.checkIn);
  const [checkOut, setCheckOut] = useState(defaultDates.checkOut);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);

  const [quote, setQuote] = useState<ReservationQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  // Step 2: Guest details -> Hold creation
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestTelephone, setGuestTelephone] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [reservingHold, setReservingHold] = useState(false);
  const [holdError, setHoldError] = useState<string | null>(null);

  // Active reservation & Step 3 payment confirmation state
  const [activeReservation, setActiveReservation] = useState<ReservationRecord | null>(null);
  const [enabledMethods, setEnabledMethods] = useState<PaymentMethodConfig[]>([]);
  const [selectedMethodId, setSelectedMethodId] = useState('');
  const [payGuestName, setPayGuestName] = useState('');
  const [payAmountPaid, setPayAmountPaid] = useState('');
  const [payTxRef, setPayTxRef] = useState('');
  const [payMessage, setPayMessage] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<{
    fileName: string;
    mimeType: string;
    dataBase64: string;
  } | null>(null);
  const [evidenceError, setEvidenceError] = useState<string | null>(null);
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  // Lookup state
  const [lookupRef, setLookupRef] = useState(initialRefParam);
  const [lookupEmail, setLookupEmail] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Pre-select suite from query param or first bookable suite
  useEffect(() => {
    if (publishedSuites.length === 0) return;
    if (selectedSuiteId && publishedSuites.some((s) => s.id === selectedSuiteId)) return;

    if (initialSuiteParam) {
      const matched = publishedSuites.find(
        (s) =>
          s.id === initialSuiteParam ||
          s.name.toLowerCase() === initialSuiteParam.toLowerCase()
      );
      if (matched) {
        setSelectedSuiteId(matched.id);
        return;
      }
    }

    const withRate = publishedSuites.find(
      (s) => typeof s.nightlyRate === 'number' && s.nightlyRate > 0
    );
    setSelectedSuiteId((withRate || publishedSuites[0]).id);
  }, [publishedSuites, initialSuiteParam, selectedSuiteId]);

  const selectedSuite = useMemo(
    () => publishedSuites.find((s) => s.id === selectedSuiteId) || null,
    [publishedSuites, selectedSuiteId]
  );

  // Refresh public availability & quote whenever dates or party change
  useEffect(() => {
    let cancelled = false;
    if (!checkIn || !checkOut || checkOut <= checkIn) return;

    void fetchPublicAvailability({ checkIn, checkOut })
      .then((overview) => {
        if (cancelled) return;
        setPublicSettings(overview.settings);
        const nextMap: Record<
          string,
          { availableUnits: number; unitCount: number; available: boolean }
        > = {};
        for (const s of overview.suites) {
          nextMap[s.id] = {
            availableUnits: s.availableUnits,
            unitCount: s.unitCount,
            available: s.available,
          };
        }
        setAvailabilityMap(nextMap);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [checkIn, checkOut]);

  useEffect(() => {
    let cancelled = false;
    setQuote(null);
    setQuoteError(null);

    if (!selectedSuiteId || !checkIn || !checkOut) return;
    if (checkOut <= checkIn) {
      setQuoteError('Check-out date must be after your check-in date.');
      return;
    }

    setQuoteLoading(true);
    void requestReservationQuote({
      accommodationId: selectedSuiteId,
      checkIn,
      checkOut,
      adults: Number(adults) || 1,
      children: Number(children) || 0,
    })
      .then((q) => {
        if (!cancelled) setQuote(q);
      })
      .catch((err) => {
        if (!cancelled) {
          setQuoteError(
            err instanceof Error
              ? err.message
              : 'Unable to calculate reservation total for these dates.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setQuoteLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedSuiteId, checkIn, checkOut, adults, children]);

  const primePaymentForm = (
    resRecord: ReservationRecord,
    methods: PaymentMethodConfig[]
  ) => {
    setActiveReservation(resRecord);
    setEnabledMethods(methods);
    setSelectedMethodId((prev) =>
      methods.some((m) => m.id === prev) ? prev : methods[0]?.id || ''
    );
    setPayGuestName(resRecord.guestName);
    setPayAmountPaid(String(resRecord.totalAmount));
    setPayTxRef('');
    setPayMessage('');
    setEvidenceFile(null);
    setEvidenceError(null);
    setPaymentError(null);
  };

  const handleReserveHold = async (e: React.FormEvent) => {
    e.preventDefault();
    setHoldError(null);

    if (!quote || !quote.available) {
      setHoldError('Selected accommodation is not available for these dates.');
      return;
    }
    if (guestName.trim().length < 2) {
      setHoldError('Please enter your full name.');
      return;
    }
    if (!VALIDATION_LIMITS.EMAIL_REGEX.test(guestEmail.trim())) {
      setHoldError('Please enter a valid email address.');
      return;
    }
    if (guestTelephone.trim().length < 5) {
      setHoldError('Please enter a valid telephone or WhatsApp number.');
      return;
    }

    setReservingHold(true);
    try {
      const result = await createGuestReservationHold({
        accommodationId: selectedSuiteId,
        checkIn,
        checkOut,
        adults: Number(adults) || 1,
        children: Number(children) || 0,
        guestName: guestName.trim(),
        guestEmail: guestEmail.trim(),
        guestTelephone: guestTelephone.trim(),
        specialRequests: specialRequests.trim(),
      });
      primePaymentForm(result.reservation, result.enabledPaymentMethods);
    } catch (err) {
      setHoldError(
        err instanceof ReservationApiError
          ? err.message
          : 'Unable to create reservation hold. Please verify availability and try again.'
      );
    } finally {
      setReservingHold(false);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setLookupLoading(true);
    try {
      const result = await lookupReservationByReference(lookupRef, lookupEmail);
      primePaymentForm(result.reservation, result.enabledPaymentMethods);
    } catch (err) {
      setLookupError(
        err instanceof Error ? err.message : 'Unable to locate matching reservation.'
      );
    } finally {
      setLookupLoading(false);
    }
  };

  const handleEvidenceUploadChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setEvidenceError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setEvidenceFile(null);
      return;
    }
    try {
      const encoded = await encodeEvidenceFileToBase64(file);
      setEvidenceFile(encoded);
    } catch (err) {
      setEvidenceFile(null);
      setEvidenceError(err instanceof Error ? err.message : 'Invalid payment proof file.');
    }
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReservation) return;
    setPaymentError(null);

    const amountNum = Number(payAmountPaid);
    if (!Number.isFinite(amountNum) || amountNum + 0.001 < activeReservation.totalAmount) {
      setPaymentError(
        `Full payment (100%) of ${formatMoney(
          activeReservation.currency,
          activeReservation.totalAmount
        )} is required before submission.`
      );
      return;
    }

    if (!selectedMethodId) {
      setPaymentError('Please select the payment method you used.');
      return;
    }

    if (payTxRef.trim().length < 3) {
      setPaymentError('Please enter your unique payment transaction reference or receipt code.');
      return;
    }

    if (payMessage.trim().length < 4) {
      setPaymentError('Please enter a confirmation message or transfer narrative.');
      return;
    }

    setSubmittingPayment(true);
    try {
      const result = await submitPaymentConfirmation(activeReservation.reservationReference, {
        guestName: payGuestName.trim(),
        guestEmail: activeReservation.guestEmail,
        paymentMethodId: selectedMethodId,
        amountPaid: amountNum,
        transactionReference: payTxRef.trim(),
        confirmationMessage: payMessage.trim(),
        evidenceFile,
      });
      setActiveReservation(result.reservation);
    } catch (err) {
      setPaymentError(
        err instanceof Error ? err.message : 'Failed to submit payment confirmation.'
      );
    } finally {
      setSubmittingPayment(false);
    }
  };

  const selectedMethod = useMemo(
    () => enabledMethods.find((m) => m.id === selectedMethodId) || null,
    [enabledMethods, selectedMethodId]
  );

  const canSubmitPayment =
    activeReservation &&
    activeReservation.reservationStatus === 'Awaiting Payment' &&
    (activeReservation.paymentStatus === 'Awaiting Payment' ||
      activeReservation.paymentStatus === 'Payment Rejected');

  return (
    <div className="pt-16 md:pt-[72px] bg-[#F6F3EC] text-[#1D201D] min-h-screen">
      {/* Header */}
      <section className="py-14 md:py-20 border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div>
            <FloatingReveal immediate delay={0}>
              <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-3">
                AMBOSELI MANJARO · DIRECT RESERVATIONS
              </p>
            </FloatingReveal>
            <FloatingWords
              as="h1"
              immediate
              delay={0.07}
              text="Reserve & Confirm Full Payment"
              className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] leading-[1.06] tracking-[0.02em] mb-4"
            />
            <div className="w-12 h-px bg-[#C5A267]/65 mb-4" aria-hidden="true" />
            <FloatingReveal immediate delay={0.16}>
              <p className="text-sm md:text-base text-[#1D201D]/80 max-w-2xl leading-[1.7]">
                Select your accommodation and dates to view the exact itemized total, place a temporary
                hold, and submit full payment confirmation for management verification.
              </p>
            </FloatingReveal>
            <FloatingReveal immediate delay={0.22}>
              <div className="mt-5 max-w-2xl rounded-xl bg-[#FAF8F3] border border-[#C5A267] p-4 space-y-1.5">
              <h2 className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1B3328]">
                {FULL_PAYMENT_POLICY_HEADING}
              </h2>
              <p className="text-xs md:text-sm text-[#1D201D]/85 leading-relaxed">
                {publicSettings?.fullPaymentPolicyText || FULL_PAYMENT_POLICY_TEXT}
              </p>
              {(publicSettings?.checkInTime || publicSettings?.checkOutTime) && (
                <p className="text-xs text-[#6C523B] pt-1 font-mono tabular-nums">
                  Standard Check-in:{' '}
                  <span translate="no" className="notranslate">
                    {publicSettings?.checkInTime || '12:00 PM'}
                  </span>{' '}
                  · Check-out:{' '}
                  <span translate="no" className="notranslate">
                    {publicSettings?.checkOutTime || '10:00 AM'}
                  </span>
                </p>
              )}
              </div>
            </FloatingReveal>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMode('new')}
              className={`px-5 py-3 rounded-lg text-xs tracking-[0.16em] uppercase border transition-colors cursor-pointer ${
                mode === 'new'
                  ? 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]'
                  : 'bg-white text-[#1B3328] border-[#1D201D]/20 hover:border-[#1B3328]'
              }`}
            >
              New Reservation
            </button>
            <button
              type="button"
              onClick={() => setMode('lookup')}
              className={`px-5 py-3 rounded-lg text-xs tracking-[0.16em] uppercase border transition-colors cursor-pointer inline-flex items-center gap-2 ${
                mode === 'lookup'
                  ? 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]'
                  : 'bg-white text-[#1B3328] border-[#1D201D]/20 hover:border-[#1B3328]'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span>Complete Unpaid Hold</span>
            </button>
            <Link
              to="/booking/track"
              className="px-5 py-3 rounded-lg text-xs tracking-[0.16em] uppercase border border-[#1B3328]/35 bg-white text-[#1B3328] hover:border-[#1B3328] transition-colors inline-flex items-center gap-2"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Check Reservation / Download PDF</span>
            </Link>
            <a
              href={campMapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-3 rounded-lg text-xs tracking-[0.16em] uppercase border border-[#C5A267] bg-[#FAF8F3] text-[#1B3328] hover:bg-[#1B3328] hover:text-[#F6F3EC] transition-colors inline-flex items-center gap-2"
            >
              <MapPin className="w-3.5 h-3.5 text-[#6C523B]" aria-hidden="true" />
              <span>Get Directions</span>
              <ExternalLink className="w-3 h-3 opacity-75" aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      <section className="py-12 md:py-16">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12">
          {/* Active Reservation Payment / Verification Screen */}
          {activeReservation ? (
            <div className="space-y-8">
              <div className="bg-white border border-[#1D201D]/15 p-6 md:p-10">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 pb-6 border-b border-[#1D201D]/10">
                  <div>
                    <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B] mb-2">
                      Reservation Record
                    </p>
                    <h2 className="font-serif text-3xl md:text-4xl text-[#1B3328]">
                      {activeReservation.accommodationName}
                    </h2>
                    <p className="font-mono text-xs md:text-sm text-[#1D201D]/75 mt-2 tabular-nums">
                      Reservation Ref:{' '}
                      <strong translate="no" className="notranslate">
                        {activeReservation.reservationReference}
                      </strong>
                      {activeReservation.confirmationReference && (
                        <>
                          {' '}
                          · Confirmation Code:{' '}
                          <strong translate="no" className="notranslate text-[#1B3328]">
                            {activeReservation.confirmationReference}
                          </strong>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <div className={`px-3 py-1.5 border text-xs uppercase tracking-wider font-medium ${getStatusBadgeClasses(activeReservation.paymentStatus)}`}>
                      Payment: {activeReservation.paymentStatus}
                    </div>
                    <div className={`px-3 py-1.5 border text-xs uppercase tracking-wider font-medium ${getStatusBadgeClasses(activeReservation.reservationStatus)}`}>
                      Reservation: {activeReservation.reservationStatus}
                    </div>
                  </div>
                </div>

                {/* Stay & Cost Summary */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6 py-6 border-b border-[#1D201D]/10 text-sm">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-1">Stay Dates</p>
                    <p translate="no" className="notranslate font-mono tabular-nums text-[#1B3328] font-medium">
                      {activeReservation.checkIn} → {activeReservation.checkOut}
                    </p>
                    <p className="text-xs text-[#1D201D]/65 tabular-nums mt-0.5">
                      {activeReservation.nights} {activeReservation.nights === 1 ? 'night' : 'nights'} ·{' '}
                      {activeReservation.adults} Adults, {activeReservation.children} Children
                    </p>
                  </div>

                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-1">Guest</p>
                    <p translate="no" className="notranslate font-medium text-[#1B3328]">{activeReservation.guestName}</p>
                    <p translate="no" className="notranslate text-xs text-[#1D201D]/65">{activeReservation.guestEmail}</p>
                  </div>

                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                      100% Full Payment Required
                    </p>
                    <p translate="no" className="notranslate font-mono text-xl font-semibold text-[#1B3328] tabular-nums">
                      {formatMoney(activeReservation.currency, activeReservation.totalAmount)}
                    </p>
                    <p className="text-xs text-[#1D201D]/65">No partial deposit accepted</p>
                  </div>

                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                      {activeReservation.reservationStatus === 'Awaiting Payment'
                        ? 'Payment Hold Countdown'
                        : activeReservation.assignedUnitLabel
                        ? 'Assigned Camp Unit'
                        : 'Status Update'}
                    </p>
                    {activeReservation.reservationStatus === 'Awaiting Payment' ? (
                      <>
                        <p translate="no" className="notranslate font-mono text-lg font-semibold text-[#6C523B] tabular-nums flex items-center gap-1.5">
                          <Clock className="w-4 h-4 shrink-0" />
                          <span>{formatCountdown(activeReservation.holdExpiresAt, nowMs)}</span>
                        </p>
                        <p className="text-[11px] text-[#1D201D]/60 font-mono tabular-nums">
                          Hold expires{' '}
                          <span translate="no" className="notranslate">
                            {new Date(activeReservation.holdExpiresAt).toLocaleString()}
                          </span>
                        </p>
                      </>
                    ) : activeReservation.assignedUnitLabel ? (
                      <p translate="no" className="notranslate font-mono text-base font-semibold text-[#1B3328]">
                        {activeReservation.assignedUnitLabel}
                      </p>
                    ) : (
                      <p className="text-xs text-[#1D201D]/75">{activeReservation.notificationDetail}</p>
                    )}
                  </div>
                </div>

                {/* Rejection Banner if previously rejected */}
                {activeReservation.paymentStatus === 'Payment Rejected' &&
                  activeReservation.rejectionReason && (
                    <div
                      role="alert"
                      className="mt-6 p-4 bg-red-50 border border-red-200 text-red-950 text-sm space-y-1"
                    >
                      <p className="font-semibold text-xs uppercase tracking-wider">
                        Previous Payment Submission Requires Attention
                      </p>
                      <p>{activeReservation.rejectionReason}</p>
                      <p className="text-xs text-red-800">
                        Your stay remains unconfirmed until a corrected full-payment confirmation is
                        verified by camp management.
                      </p>
                    </div>
                  )}

                {/* Submitted / Awaiting Staff Verification Banner */}
                {(activeReservation.reservationStatus === 'Under Verification' ||
                  activeReservation.paymentStatus === 'Payment Submitted' ||
                  activeReservation.paymentStatus === 'Under Verification') && (
                  <div className="mt-6 p-6 bg-[#FAF8F3] border border-[#C5A267] space-y-3">
                    <div className="flex items-center gap-2 text-[#1B3328]">
                      <CheckCircle2 className="w-5 h-5 text-[#C5A267] shrink-0" />
                      <h3 className="font-serif text-2xl">
                        PAYMENT SUBMITTED — AWAITING VERIFICATION
                      </h3>
                    </div>
                    <p className="text-sm text-[#1D201D]/80 leading-relaxed">
                      Thank you, {activeReservation.guestName}. Your full-payment confirmation has
                      been received and your suite hold is protected while camp management verifies
                      the transaction. Reservations become <strong>Confirmed</strong> only after staff
                      acceptance.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 text-xs font-mono tabular-nums">
                      <div>
                        <span className="text-[#6C523B] block uppercase">Method</span>
                        <span>{activeReservation.paymentMethodLabel}</span>
                      </div>
                      <div>
                        <span className="text-[#6C523B] block uppercase">Amount Submitted</span>
                        <span>
                          {formatMoney(
                            activeReservation.currency,
                            activeReservation.reportedAmountPaid ?? activeReservation.totalAmount
                          )}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#6C523B] block uppercase">Transaction Ref</span>
                        <span>{activeReservation.transactionReference}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Confirmed Banner */}
                {(activeReservation.reservationStatus === 'Confirmed' ||
                  activeReservation.reservationStatus === 'Checked In' ||
                  activeReservation.reservationStatus === 'Checked Out') && (
                  <div className="mt-6 p-6 bg-[#1B3328] text-[#F6F3EC] space-y-3">
                    <p className="text-xs tracking-[0.2em] uppercase text-[#C5A267]">
                      Full Payment Verified · Official Stay Confirmed
                    </p>
                    <h3 className="font-serif text-2xl md:text-3xl">
                      Booking Verification Code:{' '}
                      <span translate="no" className="notranslate font-mono">
                        {activeReservation.confirmationReference}
                      </span>
                    </h3>
                    <p className="text-sm text-[#E8E1D3]/85 leading-relaxed">
                      Assigned unit:{' '}
                      <strong translate="no" className="notranslate">
                        {activeReservation.assignedUnitLabel || 'Assigned at camp'}
                      </strong>
                      . Verified by camp staff on{' '}
                      <span translate="no" className="notranslate">
                        {activeReservation.verifiedAt
                          ? new Date(activeReservation.verifiedAt).toLocaleString()
                          : 'record'}
                      </span>
                      .
                    </p>
                    <div className="pt-1 flex flex-wrap gap-3">
                      <Link
                        to={`/booking/track?ref=${encodeURIComponent(
                          activeReservation.confirmationReference ||
                            activeReservation.reservationReference
                        )}`}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#C5A267] text-[#11211A] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#D7B882] transition-colors"
                      >
                        <span>Verify Booking &amp; Download Official PDFs</span>
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                      <a
                        href={campMapsHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-5 py-2.5 border border-[#C5A267]/60 text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#C5A267] hover:text-[#11211A] transition-colors"
                      >
                        <MapPin className="w-4 h-4" aria-hidden="true" />
                        <span>Get Directions (Google Maps)</span>
                        <ExternalLink className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                )}

                {/* Expired / Cancelled Notice */}
                {(activeReservation.reservationStatus === 'Booking Expired' ||
                  activeReservation.reservationStatus === 'Cancelled') && (
                  <div className="mt-6 p-5 bg-red-50 border border-red-200 text-red-900 text-sm">
                    <p className="font-semibold mb-1">
                      This reservation is {activeReservation.reservationStatus}.
                    </p>
                    <p className="text-xs">
                      {activeReservation.notificationDetail ||
                        'Please start a fresh availability check to reserve accommodation.'}
                    </p>
                  </div>
                )}

                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveReservation(null);
                      setMode('new');
                    }}
                    className="px-5 py-2.5 border border-[#1D201D]/25 text-xs uppercase tracking-wider hover:border-[#1B3328] cursor-pointer"
                  >
                    Check Another Date or Suite
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLookupRef(activeReservation.reservationReference);
                      setLookupEmail(activeReservation.guestEmail);
                      void lookupReservationByReference(
                        activeReservation.reservationReference,
                        activeReservation.guestEmail
                      )
                        .then((r) => {
                          setActiveReservation(r.reservation);
                          setEnabledMethods(r.enabledPaymentMethods);
                        })
                        .catch(() => undefined);
                    }}
                    className="px-5 py-2.5 border border-[#1B3328] text-[#1B3328] text-xs uppercase tracking-wider hover:bg-[#EFEAE0] cursor-pointer"
                  >
                    Refresh Status
                  </button>
                </div>
              </div>

              {/* Payment Instructions & Confirmation Submission Form */}
              {canSubmitPayment && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  {/* Left: Configured Payment Methods */}
                  <div className="lg:col-span-5 bg-white border border-[#1D201D]/15 p-6 md:p-8 space-y-5">
                    <div>
                      <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B] mb-1">
                        Step 1 of Payment
                      </p>
                      <h3 className="font-serif text-2xl text-[#1B3328]">
                        Approved Camp Payment Methods
                      </h3>
                      <p className="text-xs text-[#1D201D]/70 mt-1">
                        Pay 100% ({formatMoney(activeReservation.currency, activeReservation.totalAmount)})
                        using one of management&apos;s active channels below, quoting reference{' '}
                        <strong className="font-mono">{activeReservation.reservationReference}</strong>.
                      </p>
                      <div className="mt-3 p-3.5 bg-[#FAF8F3] border border-[#C5A267] space-y-1">
                        <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#1B3328]">
                          {FULL_PAYMENT_POLICY_HEADING}
                        </p>
                        <p className="text-xs text-[#1D201D]/80 leading-relaxed">
                          {FULL_PAYMENT_POLICY_TEXT}
                        </p>
                      </div>
                    </div>

                    {enabledMethods.length === 0 ? (
                      <div className="p-4 bg-amber-50 border border-amber-200 text-amber-950 text-xs">
                        No online payment methods are currently enabled by management. Please{' '}
                        <Link to="/contact" className="underline font-semibold">
                          contact camp management directly
                        </Link>
                        .
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {enabledMethods.map((method) => {
                          const isSelected = method.id === selectedMethodId;
                          return (
                            <label
                              key={method.id}
                              className={`block border p-4 cursor-pointer transition-colors ${
                                isSelected
                                  ? 'border-[#1B3328] bg-[#FAF8F3]'
                                  : 'border-[#1D201D]/15 hover:border-[#1B3328]/50'
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                <input
                                  type="radio"
                                  name="paymentMethodSelect"
                                  value={method.id}
                                  checked={isSelected}
                                  onChange={() => setSelectedMethodId(method.id)}
                                  className="mt-1"
                                />
                                <div className="flex-1 min-w-0 space-y-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-serif text-lg text-[#1B3328]">
                                      {method.label}
                                    </span>
                                    <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 bg-[#EFEAE0] text-[#6C523B]">
                                      {method.type.replace('_', ' ')}
                                    </span>
                                  </div>
                                  {method.paybillOrTillNumber && (
                                    <div className="p-2.5 bg-[#EFEAE0]/60 border border-[#C5A267]/50 text-xs font-mono text-[#1B3328]">
                                      Paybill / Till Number:{' '}
                                      <strong>{method.paybillOrTillNumber}</strong>
                                    </div>
                                  )}
                                  {method.accountDetails && (
                                    <div className="p-2.5 bg-white border border-[#1D201D]/10 text-xs font-mono whitespace-pre-wrap text-[#1B3328]">
                                      {method.accountDetails}
                                    </div>
                                  )}
                                  {method.instructions && (
                                    <p className="text-xs text-[#1D201D]/80 whitespace-pre-wrap leading-relaxed">
                                      {method.instructions}
                                    </p>
                                  )}
                                  {method.referenceRules && (
                                    <p className="text-[11px] text-[#6C523B]">
                                      Reference Rule: {method.referenceRules}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Right: Payment Confirmation Form */}
                  <form
                    onSubmit={handlePaymentSubmit}
                    className="lg:col-span-7 bg-white border border-[#1D201D]/15 p-6 md:p-8 space-y-5"
                  >
                    <div className="pb-4 border-b border-[#1D201D]/10">
                      <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B] mb-1">
                        Step 2 of Payment
                      </p>
                      <h3 className="font-serif text-2xl md:text-3xl text-[#1B3328]">
                        Submit Full Payment Confirmation
                      </h3>
                      <p className="text-xs text-[#1D201D]/70 mt-1">
                        Uploaded receipts are stored in private camp management storage and are only
                        accessible to authorized booking staff.
                      </p>
                    </div>

                    {paymentError && (
                      <div
                        role="alert"
                        className="p-3.5 bg-red-50 border border-red-200 text-red-900 text-xs"
                      >
                        {paymentError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                          Guest Full Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={payGuestName}
                          onChange={(e) => setPayGuestName(e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                          Reservation Reference *
                        </label>
                        <input
                          type="text"
                          readOnly
                          value={activeReservation.reservationReference}
                          className="w-full px-3.5 py-2.5 bg-[#EFEAE0] border border-[#1D201D]/15 text-sm font-mono tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                          Payment Method Used *
                        </label>
                        <select
                          required
                          value={selectedMethodId}
                          onChange={(e) => setSelectedMethodId(e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                        >
                          {enabledMethods.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                          Full Amount Paid ({activeReservation.currency}) *
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min={activeReservation.totalAmount}
                          required
                          value={payAmountPaid}
                          onChange={(e) => setPayAmountPaid(e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono tabular-nums"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                        Transaction Reference / Receipt Code *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={140}
                        value={payTxRef}
                        onChange={(e) => setPayTxRef(e.target.value)}
                        placeholder={
                          selectedMethod?.type === 'mpesa'
                            ? 'e.g., M-PESA confirmation code (exact code from SMS)'
                            : 'Unique bank transfer or transaction reference code'
                        }
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                        Confirmation Message / SMS Copy *
                      </label>
                      <textarea
                        rows={3}
                        required
                        maxLength={2500}
                        value={payMessage}
                        onChange={(e) => setPayMessage(e.target.value)}
                        placeholder="Paste the full M-PESA confirmation text or transfer details (sender name, date, time, reference)."
                        className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                      />
                    </div>

                    <div className="p-4 bg-[#FAF8F3] border border-[#1D201D]/12 space-y-2">
                      <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[#6C523B]">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Optional Private Payment Proof (JPG, PNG, WEBP or PDF · max 8 MB)</span>
                      </div>
                      <label className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#1D201D]/20 text-xs uppercase tracking-wider text-[#1B3328] hover:border-[#1B3328] cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{evidenceFile ? 'Replace Receipt File' : 'Attach Payment Screenshot / PDF'}</span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                          onChange={handleEvidenceUploadChange}
                          className="sr-only"
                        />
                      </label>
                      {evidenceFile && (
                        <p className="text-xs text-[#1B3328] font-mono flex items-center gap-1.5">
                          <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Attached privately: {evidenceFile.fileName}</span>
                        </p>
                      )}
                      {evidenceError && <p className="text-xs text-red-700">{evidenceError}</p>}
                    </div>

                    <button
                      type="submit"
                      disabled={submittingPayment || enabledMethods.length === 0}
                      className="w-full min-h-[48px] py-3.5 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#11211A] disabled:opacity-50 cursor-pointer"
                    >
                      {submittingPayment
                        ? 'Submitting Payment Confirmation...'
                        : 'Submit Full Payment Confirmation'}
                    </button>
                  </form>
                </div>
              )}
            </div>
          ) : mode === 'lookup' ? (
            /* Lookup Existing Reservation */
            <div className="max-w-xl mx-auto bg-white border border-[#1D201D]/15 p-8 md:p-10 space-y-6">
              <div>
                <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B] mb-2">
                  Guest Reservation Lookup
                </p>
                <h2 className="font-serif text-3xl text-[#1B3328] mb-2">
                  Check Status or Complete Payment
                </h2>
                <p className="text-sm text-[#1D201D]/75">
                  Enter your reservation reference (or confirmation code) and the guest email address
                  used when creating the hold.
                </p>
              </div>

              {lookupError && (
                <div role="alert" className="p-3.5 bg-red-50 border border-red-200 text-red-900 text-xs">
                  {lookupError}
                </div>
              )}

              <form onSubmit={handleLookup} className="space-y-4">
                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                    Reservation or Confirmation Reference *
                  </label>
                  <input
                    type="text"
                    required
                    value={lookupRef}
                    onChange={(e) => setLookupRef(e.target.value.toUpperCase())}
                    placeholder="AMJ-YYYYMMDD-XXXXXX"
                    className="w-full px-4 py-3 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                    Guest Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={lookupEmail}
                    onChange={(e) => setLookupEmail(e.target.value)}
                    placeholder="guest@example.com"
                    className="w-full px-4 py-3 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="w-full min-h-[46px] py-3 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#11211A] disabled:opacity-50 cursor-pointer"
                >
                  {lookupLoading ? 'Searching Reservation...' : 'Retrieve Reservation'}
                </button>
              </form>
            </div>
          ) : (
            /* Step 1 + Step 2: Suite Selection, Live Full Cost Calculation & Hold */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              {/* Left: Selection & Cost Breakdown */}
              <div className="lg:col-span-7 space-y-6">
                <div className="bg-white border border-[#1D201D]/15 p-6 md:p-8 space-y-6">
                  <div className="pb-4 border-b border-[#1D201D]/10 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B] mb-1">
                        Step 1 · Stay &amp; Cost Calculation
                      </p>
                      <h2 className="font-serif text-3xl text-[#1B3328]">
                        Select Accommodation &amp; Dates
                      </h2>
                    </div>
                    <CalendarDays className="w-6 h-6 text-[#6C523B] shrink-0" />
                  </div>

                  {publishedSuites.length === 0 ? (
                    <div className="p-6 bg-[#FAF8F3] border border-[#1D201D]/10 space-y-3">
                      <p className="text-sm text-[#1D201D]/80">
                        Accommodation listings are currently managed via direct enquiry. Contact our
                        reservations team for current availability and tariffs.
                      </p>
                      <Link
                        to="/contact"
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs uppercase tracking-wider"
                      >
                        <span>Go to Stay Enquiry</span>
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                    </div>
                  ) : (
                    <>
                      <div>
                        <label
                          htmlFor="reserveSuiteSelect"
                          className="block text-xs uppercase tracking-wider text-[#6C523B] mb-2"
                        >
                          Accommodation *
                        </label>
                        <select
                          id="reserveSuiteSelect"
                          value={selectedSuiteId}
                          onChange={(e) => setSelectedSuiteId(e.target.value)}
                          className="w-full px-4 py-3 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                        >
                          {publishedSuites.map((suite) => {
                            const avail = availabilityMap[suite.id];
                            const hasNumericRate =
                              typeof suite.nightlyRate === 'number' && suite.nightlyRate > 0;
                            const rateTag = hasNumericRate
                              ? `${suite.currency || 'USD'} ${suite.nightlyRate!.toLocaleString()}/night`
                              : 'Enquiry only (rate not set)';
                            const availTag = avail
                              ? avail.availableUnits > 0
                                ? `${avail.availableUnits} available`
                                : 'Fully booked'
                              : '';
                            return (
                              <option key={suite.id} value={suite.id}>
                                {suite.name} — {rateTag}
                                {availTag ? ` (${availTag})` : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>

                      {selectedSuite && (
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 p-4 bg-[#FAF8F3] border border-[#1D201D]/10">
                          <div className="sm:col-span-4 aspect-[4/3] overflow-hidden bg-[#E8E1D3]">
                            <SafeImage
                              src={selectedSuite.imageUrls?.[0] || CAMP_ASSETS.luxuryTent}
                              alt={selectedSuite.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="sm:col-span-8 space-y-1.5">
                            <h3 className="font-serif text-xl text-[#1B3328]">{selectedSuite.name}</h3>
                            {selectedSuite.subtitle && (
                              <p className="text-xs italic font-serif text-[#6C523B]">
                                {selectedSuite.subtitle}
                              </p>
                            )}
                            <p className="text-xs text-[#1D201D]/75 line-clamp-2">
                              {selectedSuite.description}
                            </p>
                            <p className="text-xs font-mono text-[#6C523B] pt-1 tabular-nums">
                              Max {selectedSuite.capacityAdults} Adults,{' '}
                              {selectedSuite.capacityChildren} Children ·{' '}
                              {availabilityMap[selectedSuite.id]?.availableUnits ??
                                selectedSuite.unitCount ??
                                1}{' '}
                              of {selectedSuite.unitCount ?? 1} unit(s) open
                            </p>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                        <div>
                          <label
                            htmlFor="reserveCheckIn"
                            className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5"
                          >
                            Check-in Date *
                          </label>
                          <input
                            id="reserveCheckIn"
                            type="date"
                            required
                            value={checkIn}
                            onChange={(e) => setCheckIn(e.target.value)}
                            className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono tabular-nums"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="reserveCheckOut"
                            className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5"
                          >
                            Check-out Date *
                          </label>
                          <input
                            id="reserveCheckOut"
                            type="date"
                            required
                            value={checkOut}
                            onChange={(e) => setCheckOut(e.target.value)}
                            className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono tabular-nums"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="reserveAdults"
                            className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5"
                          >
                            Adults *
                          </label>
                          <input
                            id="reserveAdults"
                            type="number"
                            min={1}
                            max={selectedSuite?.capacityAdults || 20}
                            value={adults}
                            onChange={(e) => setAdults(Number(e.target.value))}
                            className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono tabular-nums"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="reserveChildren"
                            className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5"
                          >
                            Children
                          </label>
                          <input
                            id="reserveChildren"
                            type="number"
                            min={0}
                            max={selectedSuite?.capacityChildren ?? 20}
                            value={children}
                            onChange={(e) => setChildren(Number(e.target.value))}
                            className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono tabular-nums"
                          />
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Live Server Cost Breakdown */}
                {quoteLoading && (
                  <div className="bg-white border border-[#1D201D]/15 p-6 text-xs uppercase tracking-widest text-[#6C523B]">
                    Calculating live availability &amp; total payable...
                  </div>
                )}

                {quoteError && (
                  <div className="bg-white border border-amber-300 p-6 space-y-3">
                    <div className="flex items-start gap-2.5 text-amber-950 text-sm">
                      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>{quoteError}</span>
                    </div>
                    <Link
                      to={`/contact?suite=${encodeURIComponent(selectedSuite?.name || '')}`}
                      className="inline-flex items-center gap-2 text-xs uppercase tracking-wider text-[#1B3328] underline"
                    >
                      <span>Submit a Stay Enquiry to Camp Management</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                )}

                {quote && (
                  <div className="bg-white border border-[#1B3328]/30 p-6 md:p-8 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-[#1D201D]/10">
                      <h3 className="font-serif text-2xl text-[#1B3328]">
                        Complete Amount Payable (100%)
                      </h3>
                      <span
                        className={`px-2.5 py-1 border text-[11px] uppercase tracking-wider font-medium ${
                          quote.available
                            ? 'bg-[#1B3328]/10 text-[#1B3328] border-[#1B3328]/30'
                            : 'bg-red-50 text-red-900 border-red-300'
                        }`}
                      >
                        {quote.available
                          ? `${quote.availableUnits} Unit(s) Available`
                          : 'No Units Available for Selected Dates'}
                      </span>
                    </div>

                    <dl className="space-y-2.5 text-sm">
                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-[#1D201D]/80">
                          {quote.accommodationName} ({quote.nights}{' '}
                          {quote.nights === 1 ? 'night' : 'nights'} ×{' '}
                          <span translate="no" className="notranslate font-mono tabular-nums">
                            {formatMoney(quote.currency, quote.nightlyRate)}
                          </span>
                          )
                        </dt>
                        <dd translate="no" className="notranslate font-mono tabular-nums text-[#1B3328] font-medium">
                          {formatMoney(quote.currency, quote.accommodationSubtotal)}
                        </dd>
                      </div>

                      {quote.additionalCharges.map((line) => (
                        <div key={line.id} className="flex items-center justify-between gap-4">
                          <dt className="text-[#1D201D]/75">
                            {line.label}{' '}
                            <span className="text-xs text-[#6C523B]">
                              ({CHARGE_TYPE_LABELS[line.chargeType]})
                            </span>
                          </dt>
                          <dd translate="no" className="notranslate font-mono tabular-nums text-[#1D201D]">
                            {formatMoney(quote.currency, line.computedAmount)}
                          </dd>
                        </div>
                      ))}

                      <div className="pt-3 mt-3 border-t border-[#1D201D]/15 flex items-baseline justify-between gap-4">
                        <dt className="font-serif text-xl text-[#1B3328]">
                          Total Payable in Full
                        </dt>
                        <dd translate="no" className="notranslate font-mono text-2xl font-semibold text-[#1B3328] tabular-nums">
                          {formatMoney(quote.currency, quote.totalAmount)}
                        </dd>
                      </div>
                    </dl>

                    <div className="p-4 bg-[#FAF8F3] border border-[#C5A267] space-y-1.5">
                      <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#1B3328]">
                        {FULL_PAYMENT_POLICY_HEADING}
                      </p>
                      <p className="text-xs text-[#1D201D]/85 leading-relaxed">
                        {publicSettings?.fullPaymentPolicyText || FULL_PAYMENT_POLICY_TEXT}
                      </p>
                      <p className="text-[11px] text-[#6C523B] pt-1">
                        Temporary payment holds remain active for{' '}
                        {publicSettings?.paymentHoldMinutes ?? 30} minutes unless full payment
                        confirmation is submitted. Check-in:{' '}
                        {publicSettings?.checkInTime || '12:00 PM'} · Check-out:{' '}
                        {publicSettings?.checkOutTime || '10:00 AM'}.
                      </p>
                      {publicSettings?.cancellationInstructions && (
                        <p className="text-[11px] text-[#1D201D]/75 pt-1 border-t border-[#C5A267]/30">
                          <strong>Cancellation Policy:</strong>{' '}
                          {publicSettings.cancellationInstructions}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Right: Guest Details & RESERVE Action */}
              <div className="lg:col-span-5">
                <form
                  onSubmit={handleReserveHold}
                  className="bg-white border border-[#1D201D]/15 p-6 md:p-8 space-y-5"
                >
                  <div className="pb-4 border-b border-[#1D201D]/10">
                    <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B] mb-1">
                      Step 2 · Place Temporary Hold &amp; Pay
                    </p>
                    <h2 className="font-serif text-3xl text-[#1B3328]">Guest Details</h2>
                    <p className="text-xs text-[#1D201D]/70 mt-1">
                      Click RESERVE to lock your unit temporarily and view payment channels.
                    </p>
                  </div>

                  {holdError && (
                    <div
                      role="alert"
                      className="p-3.5 bg-red-50 border border-red-200 text-red-900 text-xs"
                    >
                      {holdError}
                    </div>
                  )}

                  {publicSettings && publicSettings.methods.length === 0 && (
                    <div className="p-3.5 bg-amber-50 border border-amber-200 text-amber-950 text-xs">
                      No payment methods have been enabled by camp management yet. Online holds are
                      paused until management configures active payment instructions, or you can email{' '}
                      <a href={`mailto:${contact.officialEmail}`} className="underline">
                        {contact.officialEmail}
                      </a>
                      .
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="reserveGuestName"
                      className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1"
                    >
                      Guest Full Name *
                    </label>
                    <input
                      id="reserveGuestName"
                      type="text"
                      required
                      maxLength={120}
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Full name as on passport / ID"
                      className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reserveGuestEmail"
                      className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1"
                    >
                      Email Address *
                    </label>
                    <input
                      id="reserveGuestEmail"
                      type="email"
                      required
                      maxLength={160}
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="guest@example.com"
                      className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reserveGuestPhone"
                      className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1"
                    >
                      Telephone / WhatsApp *
                    </label>
                    <input
                      id="reserveGuestPhone"
                      type="tel"
                      required
                      maxLength={40}
                      value={guestTelephone}
                      onChange={(e) => setGuestTelephone(e.target.value)}
                      placeholder="+254 ..."
                      className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reserveRequests"
                      className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1"
                    >
                      Arrival Notes / Dietary Requests
                    </label>
                    <textarea
                      id="reserveRequests"
                      rows={3}
                      maxLength={2000}
                      value={specialRequests}
                      onChange={(e) => setSpecialRequests(e.target.value)}
                      placeholder="Optional transfer notes or dietary requirements..."
                      className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                    />
                  </div>

                  <div className="p-3.5 bg-[#FAF8F3] border border-[#C5A267] space-y-1">
                    <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#1B3328]">
                      {FULL_PAYMENT_POLICY_HEADING}
                    </p>
                    <p className="text-xs text-[#1D201D]/80 leading-relaxed">
                      {FULL_PAYMENT_POLICY_TEXT}
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={
                      reservingHold ||
                      !quote ||
                      !quote.available ||
                      (publicSettings !== null && publicSettings.methods.length === 0)
                    }
                    className="w-full min-h-[48px] py-3.5 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.2em] uppercase hover:bg-[#11211A] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <span>
                      {reservingHold
                        ? 'Creating Reservation Hold...'
                        : quote
                        ? `Reserve · Pay ${formatMoney(quote.currency, quote.totalAmount)}`
                        : 'Reserve'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
