import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { resolveCampMapsHref } from '../components/AmboseliMap';
import {
  PublicTrackingCapabilities,
  ReservationApiError,
  downloadTrackedBookingPdfBlob,
  fetchPublicTrackingCapabilities,
  fetchTrackedBookingSession,
  requestPublicTrackingOtp,
  verifyPublicTrackingOtp,
} from '../lib/reservationClient';
import { PublicTrackedReservation } from '../types/cms';
import { FloatingReveal, FloatingWords } from '../components/FloatingText';

const FULL_PAYMENT_POLICY_HEADING = 'FULL PAYMENT REQUIRED TO CONFIRM YOUR RESERVATION';
const FULL_PAYMENT_POLICY_TEXT =
  'All reservations require payment in full. We do not accept deposits or partial payments. Your booking is confirmed only after full payment has been received, verified and accepted by our management team.';

function getTrackingBannerClasses(r: PublicTrackedReservation): {
  container: string;
  badge: string;
  label: string;
} {
  if (r.displayStatus === 'Confirmed — Valid Reservation') {
    return {
      container: 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]',
      badge: 'bg-[#C5A267] text-[#11211A]',
      label: 'VALID FOR ARRIVAL',
    };
  }
  if (r.displayStatus === 'Checked In') {
    return {
      container: 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]',
      badge: 'bg-[#C5A267] text-[#11211A]',
      label: 'ACTIVE STAY · CHECKED IN',
    };
  }
  if (r.displayStatus === 'Checked Out') {
    return {
      container: 'bg-[#EFEAE0] text-[#1D201D] border-[#1D201D]/20',
      badge: 'bg-[#1B3328] text-[#F6F3EC]',
      label: 'COMPLETED STAY',
    };
  }
  if (
    r.displayStatus === 'Cancelled' ||
    r.displayStatus === 'Booking Expired' ||
    r.displayStatus === 'Payment Rejected'
  ) {
    return {
      container: 'bg-red-50 text-red-950 border-red-300',
      badge: 'bg-red-800 text-white',
      label: 'NOT VALID FOR ARRIVAL',
    };
  }
  return {
    container: 'bg-[#FAF8F3] text-[#1B3328] border-[#C5A267]',
    badge: 'bg-[#C5A267]/25 text-[#6C523B] border border-[#C5A267]',
    label: 'VERIFICATION PENDING',
  };
}

export const BookingTrackPage: React.FC = () => {
  const { contact, location } = useCampData();
  const campMapsHref = resolveCampMapsHref(location);
  const [searchParams] = useSearchParams();
  const initialRef = (searchParams.get('ref') || '').trim().toUpperCase();

  // Step 1 & Step 2 verification inputs
  const [identifier, setIdentifier] = useState(initialRef);
  const [channel, setChannel] = useState<'email' | 'sms'>('email');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [challengeSent, setChallengeSent] = useState(false);
  const [maskedDestination, setMaskedDestination] = useState('');
  const [challengeInfo, setChallengeInfo] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');

  // Verified tracking session kept exclusively in React memory (never localStorage)
  const [trackingToken, setTrackingToken] = useState<string | null>(null);
  const [trackedReservation, setTrackedReservation] =
    useState<PublicTrackedReservation | null>(null);

  const [requestingOtp, setRequestingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [refreshingSession, setRefreshingSession] = useState(false);
  const [downloadingDoc, setDownloadingDoc] = useState<'confirmation' | 'receipt' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deliveryUnavailable, setDeliveryUnavailable] = useState(false);
  const [capabilities, setCapabilities] = useState<PublicTrackingCapabilities | null>(null);

  useEffect(() => {
    if (initialRef && !identifier && !trackingToken) {
      setIdentifier(initialRef);
    }
  }, [initialRef, identifier, trackingToken]);

  useEffect(() => {
    let active = true;
    fetchPublicTrackingCapabilities()
      .then((caps) => {
        if (!active) return;
        setCapabilities(caps);
        if (!caps.emailConfigured && caps.smsConfigured) {
          setChannel('sms');
        } else if (!caps.smsConfigured && caps.emailConfigured) {
          setChannel('email');
        }
      })
      .catch(() => {
        // Optional capabilities check must never block the page
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setDeliveryUnavailable(false);
    setChallengeInfo(null);

    const cleanId = identifier.trim().toUpperCase();
    if (cleanId.length < 5) {
      setErrorMsg(
        'Please enter your booking verification code (AMJ-XXXX-XXXXXX) or reservation reference.'
      );
      return;
    }

    setRequestingOtp(true);
    try {
      const res = await requestPublicTrackingOtp(cleanId, channel);
      setChallengeId(res.challengeId);
      setMaskedDestination(res.maskedDestination);
      setChallengeInfo(res.message);
      setChallengeSent(true);
      setOtpCode('');
    } catch (err) {
      if (
        err instanceof ReservationApiError &&
        (err.code === 'OTP_DELIVERY_UNAVAILABLE' || err.status === 503)
      ) {
        setDeliveryUnavailable(true);
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to send one-time verification code right now.'
      );
    } finally {
      setRequestingOtp(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanOtp = otpCode.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setErrorMsg('Please enter the 6-digit verification code sent to your contact.');
      return;
    }

    setVerifyingOtp(true);
    try {
      const res = await verifyPublicTrackingOtp(
        challengeId,
        identifier.trim().toUpperCase(),
        cleanOtp
      );
      setTrackingToken(res.trackingToken);
      setTrackedReservation(res.reservation);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to verify one-time code.'
      );
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleRefreshStatus = async () => {
    if (!trackingToken) return;
    setRefreshingSession(true);
    setErrorMsg(null);
    try {
      const fresh = await fetchTrackedBookingSession(trackingToken);
      setTrackedReservation(fresh);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Session expired. Please verify again.'
      );
    } finally {
      setRefreshingSession(false);
    }
  };

  const handleDownloadPdf = async (docType: 'confirmation' | 'receipt') => {
    if (!trackingToken) return;
    setDownloadingDoc(docType);
    setErrorMsg(null);
    try {
      const { blobUrl, filename } = await downloadTrackedBookingPdfBlob(
        trackingToken,
        docType
      );
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to download booking document.'
      );
    } finally {
      setDownloadingDoc(null);
    }
  };

  const handleResetSession = () => {
    setTrackingToken(null);
    setTrackedReservation(null);
    setChallengeSent(false);
    setChallengeId(null);
    setChallengeInfo(null);
    setOtpCode('');
    setErrorMsg(null);
  };

  const bannerStyles = trackedReservation
    ? getTrackingBannerClasses(trackedReservation)
    : null;

  return (
    <div className="pt-16 md:pt-[72px] bg-[#F6F3EC] text-[#1D201D] min-h-screen">
      {/* Header */}
      <section className="py-14 md:py-20 border-b border-[#1D201D]/10">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="max-w-2xl">
            <FloatingReveal immediate delay={0}>
              <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-3">
                AMBOSELI MANJARO · RESERVATION VERIFICATION
              </p>
            </FloatingReveal>
            <FloatingWords
              as="h1"
              immediate
              delay={0.07}
              text="CHECK YOUR RESERVATION"
              className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] leading-[1.06] tracking-[0.02em] mb-4"
            />
            <div className="w-12 h-px bg-[#C5A267]/65 mb-4" aria-hidden="true" />
            <FloatingReveal immediate delay={0.16}>
              <p className="text-sm md:text-base text-[#1D201D]/80 leading-[1.7]">
                Enter your booking reference to verify your reservation and view its current status.
              </p>
            </FloatingReveal>
          </div>

          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              to="/reserve"
              className="px-5 py-3 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors inline-flex items-center gap-2"
            >
              <span>Make a Reservation</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <a
              href={campMapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-3 rounded-lg border border-[#C5A267] bg-[#FAF8F3] text-[#1B3328] text-xs tracking-[0.16em] uppercase hover:bg-[#1B3328] hover:text-[#F6F3EC] transition-colors inline-flex items-center gap-2"
            >
              <MapPin className="w-3.5 h-3.5 text-[#6C523B]" aria-hidden="true" />
              <span>Get Directions</span>
              <ExternalLink className="w-3 h-3 opacity-75" aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      <section className="py-12 md:py-16">
        <div className="max-w-[1040px] mx-auto px-6 md:px-12 space-y-8">
          {errorMsg && (
            <div
              role="alert"
              className="p-4 bg-red-50 border border-red-200 text-red-950 text-sm flex items-start gap-3"
            >
              <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <p>{errorMsg}</p>
                {deliveryUnavailable && (
                  <p className="text-xs text-red-900">
                    Direct verification assistance:{' '}
                    <a
                      href={`mailto:${contact.officialEmail}`}
                      translate="no"
                      className="notranslate underline font-semibold"
                    >
                      {contact.officialEmail}
                    </a>{' '}
                    {(contact.officialPhone || contact.whatsappNumber) ? (
                      <span translate="no" className="notranslate">
                        {' '}
                        · Tel / WhatsApp: {contact.officialPhone || contact.whatsappNumber}
                      </span>
                    ) : (
                      ''
                    )}
                  </p>
                )}
              </div>
            </div>
          )}

          {trackedReservation && bannerStyles ? (
            /* Verified Booking Status & PDF Download Panel */
            <div className="space-y-6">
              <div className={`border p-6 md:p-8 space-y-4 ${bannerStyles.container}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span
                    className={`px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] ${bannerStyles.badge}`}
                  >
                    {bannerStyles.label}
                  </span>
                  <span className="text-xs font-mono uppercase tracking-wider opacity-80">
                    OTP Verified Session
                  </span>
                </div>

                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-[0.2em] opacity-75 mb-1">
                      Current Reservation Status
                    </p>
                    <h2 className="font-serif text-3xl md:text-4xl">
                      {trackedReservation.displayStatus}
                    </h2>
                  </div>
                  {trackedReservation.confirmationReference && (
                    <div className="text-left md:text-right">
                      <p className="text-[11px] uppercase tracking-wider opacity-75">
                        Booking Verification Code
                      </p>
                      <p translate="no" className="notranslate font-mono text-xl md:text-2xl font-semibold tracking-wider">
                        {trackedReservation.confirmationReference}
                      </p>
                    </div>
                  )}
                </div>

                {!trackedReservation.isValidForArrival && trackedReservation.invalidReason && (
                  <div className="pt-2 flex items-start gap-2.5 text-sm">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <p>{trackedReservation.invalidReason}</p>
                  </div>
                )}

                {trackedReservation.isValidForArrival && (
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3 text-sm opacity-95">
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#C5A267]" />
                      <p>
                        Full payment has been verified and accepted by Amboseli Manjaro management.
                        Present code{' '}
                        <strong translate="no" className="notranslate font-mono">
                          {trackedReservation.confirmationReference ||
                            trackedReservation.reservationReference}
                        </strong>{' '}
                        upon arrival at camp reception.
                      </p>
                    </div>
                    <a
                      href={campMapsHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 bg-[#C5A267] text-[#11211A] text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#D7B882] transition-colors shrink-0"
                    >
                      <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Get Directions</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </div>
                )}
              </div>

              {/* Masked Safe Reservation Summary */}
              <div className="bg-white border border-[#1D201D]/15 p-6 md:p-8 space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 text-sm">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                      Registered Guest (Masked)
                    </p>
                    <p translate="no" className="notranslate font-serif text-xl text-[#1B3328]">
                      {trackedReservation.maskedGuestName}
                    </p>
                    <p className="text-xs font-mono text-[#1D201D]/65 mt-0.5">
                      Ref:{' '}
                      <span translate="no" className="notranslate">
                        {trackedReservation.reservationReference}
                      </span>
                    </p>
                  </div>

                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                      Accommodation &amp; Assigned Unit
                    </p>
                    <p className="font-medium text-[#1B3328]">
                      {trackedReservation.accommodationName}
                    </p>
                    <p className="text-xs text-[#6C523B] mt-0.5">
                      {trackedReservation.assignedUnitLabel ? (
                        <>
                          Assigned Unit:{' '}
                          <span translate="no" className="notranslate font-mono">
                            {trackedReservation.assignedUnitLabel}
                          </span>
                        </>
                      ) : (
                        'Assigned upon confirmation'
                      )}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                      Stay Dates &amp; Occupancy
                    </p>
                    <p translate="no" className="notranslate font-mono tabular-nums text-[#1B3328] font-medium">
                      {trackedReservation.checkIn} → {trackedReservation.checkOut}
                    </p>
                    <p className="text-xs text-[#1D201D]/70 mt-0.5">
                      {trackedReservation.nights}{' '}
                      {trackedReservation.nights === 1 ? 'night' : 'nights'} ·{' '}
                      {trackedReservation.adults} Adults, {trackedReservation.children} Children
                    </p>
                    {(trackedReservation.checkInTime || trackedReservation.checkOutTime) && (
                      <p className="text-[11px] font-mono text-[#6C523B] mt-0.5 tabular-nums">
                        Check-in:{' '}
                        <span translate="no" className="notranslate">
                          {trackedReservation.checkInTime || '12:00 PM'}
                        </span>{' '}
                        · Check-out:{' '}
                        <span translate="no" className="notranslate">
                          {trackedReservation.checkOutTime || '10:00 AM'}
                        </span>
                      </p>
                    )}
                  </div>

                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                      Total Payable &amp; Payment Status
                    </p>
                    <p translate="no" className="notranslate font-mono text-lg font-semibold text-[#1B3328] tabular-nums">
                      {trackedReservation.currency}{' '}
                      {trackedReservation.totalAmount.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </p>
                    <p className="text-xs text-[#1D201D]/70 mt-0.5">
                      {trackedReservation.paymentStatus}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                      Verification Timestamp
                    </p>
                    <p className="text-xs font-mono text-[#1D201D]/80 tabular-nums">
                      {trackedReservation.verifiedAt ? (
                        <span translate="no" className="notranslate">
                          {new Date(trackedReservation.verifiedAt).toLocaleString()}
                        </span>
                      ) : (
                        'Pending management verification'
                      )}
                    </p>
                  </div>
                </div>

                {(trackedReservation.arrivalInstructions ||
                  trackedReservation.cancellationInstructions) && (
                  <div className="pt-4 border-t border-[#1D201D]/10 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-[#1D201D]/80">
                    {trackedReservation.arrivalInstructions && (
                      <div className="p-3.5 bg-[#FAF8F3] border border-[#1D201D]/10 space-y-1">
                        <p className="text-[11px] uppercase tracking-wider font-semibold text-[#6C523B]">
                          Arrival Instructions
                        </p>
                        <p className="leading-relaxed">{trackedReservation.arrivalInstructions}</p>
                      </div>
                    )}
                    {trackedReservation.cancellationInstructions && (
                      <div className="p-3.5 bg-[#FAF8F3] border border-[#1D201D]/10 space-y-1">
                        <p className="text-[11px] uppercase tracking-wider font-semibold text-[#6C523B]">
                          Cancellation &amp; Amendment Policy
                        </p>
                        <p className="leading-relaxed">
                          {trackedReservation.cancellationInstructions}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Official PDF Downloads */}
                <div className="pt-6 border-t border-[#1D201D]/10 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap gap-3">
                    {trackedReservation.confirmationDocumentAvailable && (
                      <button
                        type="button"
                        disabled={downloadingDoc !== null}
                        onClick={() => void handleDownloadPdf('confirmation')}
                        className="inline-flex items-center gap-2 px-5 py-3 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] disabled:opacity-50 cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        <span>
                          {downloadingDoc === 'confirmation'
                            ? 'Preparing Confirmation PDF...'
                            : 'DOWNLOAD BOOKING CONFIRMATION'}
                        </span>
                      </button>
                    )}

                    {trackedReservation.receiptDocumentAvailable && (
                      <button
                        type="button"
                        disabled={downloadingDoc !== null}
                        onClick={() => void handleDownloadPdf('receipt')}
                        className="inline-flex items-center gap-2 px-5 py-3 border border-[#1B3328] text-[#1B3328] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#EFEAE0] disabled:opacity-50 cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        <span>
                          {downloadingDoc === 'receipt'
                            ? 'Preparing Receipt PDF...'
                            : 'Download Payment Receipt PDF'}
                        </span>
                      </button>
                    )}

                    {!trackedReservation.confirmationDocumentAvailable &&
                      !trackedReservation.receiptDocumentAvailable && (
                        <p className="text-xs text-[#6C523B] py-2">
                          Official Booking Confirmation and Payment Receipt PDFs are unavailable
                          unless full payment is verified and the reservation is active.
                        </p>
                      )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={refreshingSession}
                      onClick={() => void handleRefreshStatus()}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-[#1D201D]/20 text-xs uppercase tracking-wider text-[#1B3328] hover:border-[#1B3328] cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${refreshingSession ? 'animate-spin' : ''}`}
                      />
                      <span>Refresh Status</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleResetSession}
                      className="px-4 py-2.5 border border-[#1D201D]/20 text-xs uppercase tracking-wider text-[#6C523B] hover:border-[#1B3328] hover:text-[#1B3328] cursor-pointer"
                    >
                      Check Another Booking
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Step 1 / Step 2: Reference Entry & OTP Verification */
            <div className="bg-white border border-[#1D201D]/15 p-8 md:p-10 space-y-8">
              <div className="flex items-start gap-3 pb-5 border-b border-[#1D201D]/10">
                <Lock className="w-5 h-5 text-[#C5A267] shrink-0 mt-1" />
                <div>
                  <h2 className="font-serif text-2xl md:text-3xl text-[#1B3328]">
                    {challengeSent ? 'Step 2 · Enter Verification Code' : 'Step 1 · Verify Identity'}
                  </h2>
                  <p className="text-xs md:text-sm text-[#1D201D]/75 mt-1">
                    For guest privacy, booking details and official PDF documents unlock only after
                    verifying a one-time 6-digit code sent to the email or phone number on your
                    reservation.
                  </p>
                </div>
              </div>

              {!challengeSent ? (
                <form onSubmit={handleRequestOtp} className="space-y-5 max-w-xl">
                  {capabilities && !capabilities.anyConfigured && (
                    <div
                      role="status"
                      className="p-4 bg-amber-50 border border-amber-300 text-amber-950 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold uppercase tracking-wider">
                          Automated OTP Verification
                        </p>
                        <span className="px-2 py-0.5 text-[10px] font-mono uppercase bg-white text-amber-950 border border-amber-300">
                          NOT CONFIGURED
                        </span>
                      </div>
                      <p className="leading-relaxed">
                        Automated Email and SMS OTP delivery is currently not configured on this
                        server. Contact camp management directly for reservation verification
                        assistance
                        {contact.officialEmail ? (
                          <>
                            {' '}
                            at{' '}
                            <a
                              href={`mailto:${contact.officialEmail}`}
                              translate="no"
                              className="notranslate underline font-semibold"
                            >
                              {contact.officialEmail}
                            </a>
                          </>
                        ) : (
                          ''
                        )}
                        {(contact.officialPhone || contact.whatsappNumber) && (
                          <span translate="no" className="notranslate">
                            {' '}
                            ({contact.officialPhone || contact.whatsappNumber})
                          </span>
                        )}
                        .
                      </p>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="trackBookingRef"
                      className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5"
                    >
                      Booking Verification Code or Reservation Reference *
                    </label>
                    <input
                      id="trackBookingRef"
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value.toUpperCase())}
                      placeholder="AMJ-XXXX-XXXXXX or AMJ-YYYYMMDD-XXXXXX"
                      className="w-full px-4 py-3 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm font-mono uppercase"
                    />
                  </div>

                  <div>
                    <p className="block text-xs uppercase tracking-wider text-[#6C523B] mb-2">
                      Receive One-Time Verification Code Via *
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label
                        className={`flex items-center justify-between gap-2 p-3.5 border ${
                          capabilities && !capabilities.emailConfigured
                            ? 'border-[#1D201D]/10 bg-[#F6F3EC]/60 opacity-65 cursor-not-allowed'
                            : channel === 'email'
                            ? 'border-[#1B3328] bg-[#FAF8F3] cursor-pointer'
                            : 'border-[#1D201D]/15 cursor-pointer'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <input
                            type="radio"
                            name="otpChannel"
                            value="email"
                            disabled={Boolean(capabilities && !capabilities.emailConfigured)}
                            checked={channel === 'email'}
                            onChange={() => setChannel('email')}
                          />
                          <Mail className="w-4 h-4 text-[#6C523B]" />
                          <span className="text-xs uppercase tracking-wider font-medium">
                            Registered Email
                          </span>
                        </span>
                        {capabilities && !capabilities.emailConfigured && (
                          <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 bg-amber-50 text-amber-950 border border-amber-300 shrink-0">
                            NOT CONFIGURED
                          </span>
                        )}
                      </label>

                      <label
                        className={`flex items-center justify-between gap-2 p-3.5 border ${
                          capabilities && !capabilities.smsConfigured
                            ? 'border-[#1D201D]/10 bg-[#F6F3EC]/60 opacity-65 cursor-not-allowed'
                            : channel === 'sms'
                            ? 'border-[#1B3328] bg-[#FAF8F3] cursor-pointer'
                            : 'border-[#1D201D]/15 cursor-pointer'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <input
                            type="radio"
                            name="otpChannel"
                            value="sms"
                            disabled={Boolean(capabilities && !capabilities.smsConfigured)}
                            checked={channel === 'sms'}
                            onChange={() => setChannel('sms')}
                          />
                          <MessageSquare className="w-4 h-4 text-[#6C523B]" />
                          <span className="text-xs uppercase tracking-wider font-medium">
                            Registered SMS
                          </span>
                        </span>
                        {capabilities && !capabilities.smsConfigured && (
                          <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 bg-amber-50 text-amber-950 border border-amber-300 shrink-0">
                            NOT CONFIGURED
                          </span>
                        )}
                      </label>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={
                      requestingOtp ||
                      Boolean(capabilities && !capabilities.anyConfigured)
                    }
                    className="min-h-[48px] px-7 py-3 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#11211A] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer inline-flex items-center gap-2"
                  >
                    <span>
                      {requestingOtp ? 'Sending Verification Code...' : 'Request Verification Code'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-5 max-w-xl">
                  <div className="p-4 bg-[#FAF8F3] border border-[#C5A267] text-xs text-[#1B3328] space-y-1">
                    <p className="font-semibold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#C5A267]" />
                      <span>Verification Code Requested ({maskedDestination})</span>
                    </p>
                    <p className="text-[#1D201D]/75">{challengeInfo}</p>
                  </div>

                  <div>
                    <label
                      htmlFor="trackOtpInput"
                      className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5"
                    >
                      6-Digit Verification Code *
                    </label>
                    <input
                      id="trackOtpInput"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D+/g, '').slice(0, 6))}
                      placeholder="123456"
                      className="w-full px-4 py-3 bg-[#F6F3EC] border border-[#1D201D]/15 text-lg font-mono tracking-[0.35em] tabular-nums"
                    />
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <button
                      type="submit"
                      disabled={verifyingOtp}
                      className="min-h-[48px] px-7 py-3 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#11211A] disabled:opacity-50 cursor-pointer"
                    >
                      {verifyingOtp ? 'Verifying Code...' : 'Verify & View Booking'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setChallengeSent(false);
                        setChallengeId(null);
                        setOtpCode('');
                        setErrorMsg(null);
                      }}
                      className="px-5 py-3 border border-[#1D201D]/20 text-xs uppercase tracking-wider text-[#6C523B] hover:border-[#1B3328] cursor-pointer"
                    >
                      Request New Code / Change Ref
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Full-Payment Policy Box */}
          <div className="bg-[#FAF8F3] border border-[#C5A267] p-6 md:p-8 space-y-2">
            <h3 className="text-xs font-semibold tracking-[0.2em] uppercase text-[#1B3328]">
              {FULL_PAYMENT_POLICY_HEADING}
            </h3>
            <p className="text-xs md:text-sm text-[#1D201D]/80 leading-relaxed">
              {FULL_PAYMENT_POLICY_TEXT}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
