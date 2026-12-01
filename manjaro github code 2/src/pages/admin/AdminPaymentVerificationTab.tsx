import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Eye,
  FileText,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useCampData } from '../../contexts/CampDataContext';
import {
  acceptReservation,
  cancelReservation,
  checkInReservation,
  checkOutReservation,
  expireOverdueHoldsNow,
  fetchAdminReservations,
  fetchPrivateEvidenceBlobUrl,
  markReservationUnderVerification,
  rejectReservationPayment,
} from '../../lib/reservationClient';
import {
  PaymentStatus,
  ReservationAuditEntry,
  ReservationRecord,
  ReservationStatus,
} from '../../types/cms';

const STATUS_FILTER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'All Reservations' },
  { value: 'Under Verification', label: 'Under Verification' },
  { value: 'Awaiting Payment', label: 'Awaiting Payment' },
  { value: 'Confirmed', label: 'Confirmed' },
  { value: 'Checked In', label: 'Checked In' },
  { value: 'Checked Out', label: 'Checked Out' },
  { value: 'Booking Expired', label: 'Booking Expired' },
  { value: 'Cancelled', label: 'Cancelled' },
];

function badgeClass(status: PaymentStatus | ReservationStatus): string {
  switch (status) {
    case 'Confirmed':
    case 'Payment Verified':
    case 'Checked In':
      return 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]';
    case 'Payment Submitted':
    case 'Under Verification':
      return 'bg-[#C5A267]/20 text-[#6C523B] border-[#C5A267]';
    case 'Payment Rejected':
    case 'Booking Expired':
    case 'Cancelled':
      return 'bg-red-50 text-red-900 border-red-300';
    case 'Checked Out':
      return 'bg-[#EFEAE0] text-[#1D201D] border-[#1D201D]/25';
    default:
      return 'bg-[#F6F3EC] text-[#1B3328] border-[#1D201D]/20';
  }
}

export const AdminPaymentVerificationTab: React.FC = () => {
  const { user, canManageBookings } = useCampData();

  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<ReservationAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Action inputs
  const [assignedUnitLabel, setAssignedUnitLabel] = useState('');
  const [verificationNotes, setVerificationNotes] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [extendHoldMinutes, setExtendHoldMinutes] = useState(45);
  const [showCancelBox, setShowCancelBox] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  // Private evidence state
  const [evidenceUrl, setEvidenceUrl] = useState<string | null>(null);
  const [evidenceLoading, setEvidenceLoading] = useState(false);
  const [evidenceError, setEvidenceError] = useState<string | null>(null);

  const loadReservations = useCallback(async () => {
    if (!user || !canManageBookings) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminReservations(user, {
        search: searchTerm.trim(),
        reservationStatus: statusFilter,
      });
      setReservations(res.reservations);
      setAuditLogs(res.auditLogs);
      if (res.expiredSweptCount > 0) {
        setNotice(`Swept ${res.expiredSweptCount} overdue unpaid hold(s) to Booking Expired.`);
      }
      setSelectedId((prev) => {
        if (prev && res.reservations.some((r) => r.id === prev)) return prev;
        return res.reservations[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch reservation records.');
    } finally {
      setLoading(false);
    }
  }, [user, canManageBookings, searchTerm, statusFilter]);

  useEffect(() => {
    void loadReservations();
  }, [loadReservations]);

  const selected = useMemo(
    () => reservations.find((r) => r.id === selectedId) || null,
    [reservations, selectedId]
  );

  // Sync inspector fields & revoke private Blob URL whenever selected reservation changes
  useEffect(() => {
    setShowRejectBox(false);
    setRejectionReason('');
    setShowCancelBox(false);
    setCancelReason('');
    setEvidenceError(null);
    setEvidenceUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    if (selected) {
      setAssignedUnitLabel(selected.assignedUnitLabel || '');
      setVerificationNotes(selected.verificationNotes || '');
    } else {
      setAssignedUnitLabel('');
      setVerificationNotes('');
    }
  }, [selected?.id]);

  // Cleanup Blob URL on unmount
  useEffect(() => {
    return () => {
      if (evidenceUrl) {
        URL.revokeObjectURL(evidenceUrl);
      }
    };
  }, [evidenceUrl]);

  const handleLoadEvidence = async () => {
    if (!user || !selected?.evidence) return;
    setEvidenceLoading(true);
    setEvidenceError(null);
    try {
      const url = await fetchPrivateEvidenceBlobUrl(
        user,
        selected.id,
        selected.evidence.evidenceId
      );
      setEvidenceUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    } catch (err) {
      setEvidenceError(
        err instanceof Error ? err.message : 'Unable to load private payment evidence.'
      );
    } finally {
      setEvidenceLoading(false);
    }
  };

  const applyUpdatedReservation = async (updated: ReservationRecord, message: string) => {
    setReservations((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    setNotice(message);
    setShowRejectBox(false);
    setShowCancelBox(false);
    await loadReservations();
  };

  const handleAccept = async () => {
    if (!user || !selected) return;
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await acceptReservation(user, selected.id, {
        assignedUnitLabel: assignedUnitLabel.trim(),
        verificationNotes: verificationNotes.trim(),
      });
      await applyUpdatedReservation(
        updated,
        `Reservation ${updated.reservationReference} verified & confirmed (${updated.confirmationReference}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify and accept reservation.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleUnderVerification = async () => {
    if (!user || !selected) return;
    setActionBusy(true);
    setError(null);
    try {
      const updated = await markReservationUnderVerification(
        user,
        selected.id,
        verificationNotes.trim()
      );
      await applyUpdatedReservation(
        updated,
        `Marked ${updated.reservationReference} as Under Verification.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update status.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleReject = async () => {
    if (!user || !selected) return;
    if (rejectionReason.trim().length < 4) {
      setError('Enter a clear rejection reason before rejecting payment.');
      return;
    }
    setActionBusy(true);
    setError(null);
    try {
      const updated = await rejectReservationPayment(user, selected.id, {
        reason: rejectionReason.trim(),
        verificationNotes: verificationNotes.trim(),
        extendHoldMinutes,
      });
      await applyUpdatedReservation(
        updated,
        `Payment rejected for ${updated.reservationReference}; stay remains unconfirmed.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reject payment.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCheckIn = async () => {
    if (!user || !selected) return;
    setActionBusy(true);
    setError(null);
    try {
      const updated = await checkInReservation(user, selected.id);
      await applyUpdatedReservation(
        updated,
        `Guest checked in for ${updated.confirmationReference || updated.reservationReference}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check guest in.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCheckOut = async () => {
    if (!user || !selected) return;
    setActionBusy(true);
    setError(null);
    try {
      const updated = await checkOutReservation(user, selected.id);
      await applyUpdatedReservation(
        updated,
        `Guest checked out for ${updated.confirmationReference || updated.reservationReference}; accommodation released.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check guest out.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!user || !selected) return;
    if (cancelReason.trim().length < 4) {
      setError('Enter a cancellation reason.');
      return;
    }
    setActionBusy(true);
    setError(null);
    try {
      const updated = await cancelReservation(user, selected.id, cancelReason.trim());
      await applyUpdatedReservation(
        updated,
        `Reservation ${updated.reservationReference} cancelled and availability released.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel reservation.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSweepExpired = async () => {
    if (!user) return;
    setActionBusy(true);
    setError(null);
    try {
      const count = await expireOverdueHoldsNow(user);
      setNotice(
        count > 0
          ? `Released ${count} expired unpaid hold(s).`
          : 'No overdue unpaid holds found.'
      );
      await loadReservations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sweep expired holds.');
    } finally {
      setActionBusy(false);
    }
  };

  const metrics = useMemo(() => {
    const pendingVerification = reservations.filter(
      (r) =>
        r.paymentStatus === 'Payment Submitted' || r.paymentStatus === 'Under Verification'
    ).length;
    const confirmed = reservations.filter((r) => r.reservationStatus === 'Confirmed').length;
    const checkedIn = reservations.filter((r) => r.reservationStatus === 'Checked In').length;
    const awaitingPayment = reservations.filter(
      (r) => r.reservationStatus === 'Awaiting Payment'
    ).length;
    return { pendingVerification, confirmed, checkedIn, awaitingPayment };
  }, [reservations]);

  const selectedAuditLogs = useMemo(() => {
    if (!selected) return auditLogs.slice(0, 20);
    return auditLogs.filter(
      (a) =>
        a.reservationId === selected.id ||
        a.reservationReference === selected.reservationReference
    );
  }, [auditLogs, selected]);

  if (!canManageBookings) {
    return (
      <div className="bg-white border border-[#1D201D]/12 p-8 text-sm text-[#1D201D]/75">
        Booking management permission is required to inspect payment confirmations and verify
        reservations.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Metrics Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#C5A267] p-5">
          <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-1">
            Awaiting Staff Verification
          </p>
          <p className="font-mono text-3xl text-[#1B3328] tabular-nums">
            {metrics.pendingVerification}
          </p>
        </div>
        <div className="bg-white border border-[#1D201D]/12 p-5">
          <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-1">Awaiting Payment</p>
          <p className="font-mono text-3xl text-[#1B3328] tabular-nums">
            {metrics.awaitingPayment}
          </p>
        </div>
        <div className="bg-white border border-[#1D201D]/12 p-5">
          <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-1">
            Confirmed (Paid in Full)
          </p>
          <p className="font-mono text-3xl text-[#1B3328] tabular-nums">{metrics.confirmed}</p>
        </div>
        <div className="bg-white border border-[#1D201D]/12 p-5">
          <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-1">Checked In</p>
          <p className="font-mono text-3xl text-[#1B3328] tabular-nums">{metrics.checkedIn}</p>
        </div>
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

      {/* Search & Status Filters */}
      <div className="bg-white border border-[#1D201D]/12 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setStatusFilter(opt.value)}
              className={`px-3 py-1.5 text-[11px] uppercase tracking-wider border cursor-pointer ${
                statusFilter === opt.value
                  ? 'bg-[#1B3328] text-[#F6F3EC] border-[#1B3328]'
                  : 'border-[#1D201D]/15 text-[#1D201D]/75 hover:border-[#1B3328]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6C523B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search ref, guest, or transaction code..."
              className="pl-8 pr-3 py-1.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-xs w-64"
            />
          </div>
          <button
            type="button"
            disabled={actionBusy}
            onClick={() => void handleSweepExpired()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#1D201D]/20 text-[11px] uppercase tracking-wider hover:border-[#1B3328] cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Sweep Expired Holds</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadReservations()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#1D201D]/20 text-[11px] uppercase tracking-wider hover:border-[#1B3328] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Main Master-Detail Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List */}
        <div className="lg:col-span-5 space-y-3">
          {loading ? (
            <div className="bg-white border border-[#1D201D]/12 p-8 text-center text-xs uppercase tracking-wider text-[#6C523B]">
              Loading reservation queue...
            </div>
          ) : reservations.length === 0 ? (
            <div className="bg-white border border-[#1D201D]/12 p-8 text-center">
              <p className="font-serif text-2xl text-[#1B3328] mb-1">No matching reservations</p>
              <p className="text-xs text-[#1D201D]/65">
                Adjust filters or wait for new guest reservations and payment confirmations.
              </p>
            </div>
          ) : (
            reservations.map((item) => {
              const isSelected = selected?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left bg-white border p-4 transition-colors cursor-pointer space-y-2 ${
                    isSelected
                      ? 'border-[#1B3328] ring-1 ring-[#1B3328]'
                      : 'border-[#1D201D]/12 hover:border-[#1B3328]/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#1B3328]">
                      {item.confirmationReference || item.reservationReference}
                    </span>
                    <span
                      className={`px-2 py-0.5 border text-[10px] uppercase tracking-wider font-medium ${badgeClass(
                        item.paymentStatus
                      )}`}
                    >
                      {item.paymentStatus}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between gap-2">
                    <p className="font-serif text-lg text-[#1B3328] truncate">{item.guestName}</p>
                    <p className="font-mono text-xs font-medium text-[#1B3328] tabular-nums shrink-0">
                      {item.currency} {item.totalAmount.toLocaleString()}
                    </p>
                  </div>

                  <p className="text-xs text-[#1D201D]/70 truncate">
                    {item.accommodationName} ·{' '}
                    <span className="font-mono tabular-nums">
                      {item.checkIn} → {item.checkOut}
                    </span>
                  </p>

                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span
                      className={`px-2 py-0.5 border uppercase tracking-wider ${badgeClass(
                        item.reservationStatus
                      )}`}
                    >
                      {item.reservationStatus}
                    </span>
                    {item.transactionReference && (
                      <span className="font-mono text-[#6C523B] truncate">
                        Tx: {item.transactionReference}
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right Verification & Lifecycle Inspector */}
        <div className="lg:col-span-7">
          {!selected ? (
            <div className="bg-white border border-[#1D201D]/12 p-10 text-center text-sm text-[#1D201D]/65">
              Select a reservation from the left queue to inspect payment evidence, verify funds,
              assign units, or check guests in/out.
            </div>
          ) : (
            <div className="bg-white border border-[#1D201D]/15 p-6 md:p-8 space-y-6">
              {/* Top Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#1D201D]/10">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-[#6C523B] mb-1">
                    Verification Inspector
                  </p>
                  <h3 className="font-serif text-3xl text-[#1B3328]">{selected.guestName}</h3>
                  <p className="text-xs font-mono text-[#1D201D]/75 mt-1 tabular-nums">
                    Hold Ref: {selected.reservationReference}
                    {selected.confirmationReference && (
                      <>
                        {' '}
                        · Confirmation Code:{' '}
                        <strong className="text-[#1B3328]">
                          {selected.confirmationReference}
                        </strong>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <span
                    className={`px-2.5 py-1 border text-[11px] uppercase tracking-wider font-medium ${badgeClass(
                      selected.paymentStatus
                    )}`}
                  >
                    {selected.paymentStatus}
                  </span>
                  <span
                    className={`px-2.5 py-1 border text-[11px] uppercase tracking-wider font-medium ${badgeClass(
                      selected.reservationStatus
                    )}`}
                  >
                    {selected.reservationStatus}
                  </span>
                </div>
              </div>

              {/* Financial & Guest Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-[#FAF8F3] border border-[#1D201D]/10 p-4">
                <div className="space-y-1">
                  <p className="uppercase tracking-wider text-[#6C523B]">Accommodation &amp; Stay</p>
                  <p className="text-sm font-medium text-[#1B3328]">{selected.accommodationName}</p>
                  <p className="font-mono tabular-nums text-[#1D201D]/80">
                    {selected.checkIn} to {selected.checkOut} ({selected.nights} nights)
                  </p>
                  <p className="text-[#1D201D]/75">
                    Party: {selected.adults} Adults, {selected.children} Children
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="uppercase tracking-wider text-[#6C523B]">Guest Contact</p>
                  <p className="font-medium text-[#1B3328]">{selected.guestEmail}</p>
                  <p className="font-mono text-[#1D201D]/80">{selected.guestTelephone}</p>
                  {selected.specialRequests && (
                    <p className="text-[#1D201D]/70 italic">Note: {selected.specialRequests}</p>
                  )}
                </div>

                <div className="space-y-1 pt-2 border-t border-[#1D201D]/10">
                  <p className="uppercase tracking-wider text-[#6C523B]">Total Payable (100%)</p>
                  <p className="font-mono text-lg font-semibold text-[#1B3328] tabular-nums">
                    {selected.currency} {selected.totalAmount.toLocaleString()}
                  </p>
                  <p className="font-mono text-[11px] text-[#1D201D]/65 tabular-nums">
                    Nightly: {selected.currency} {selected.nightlyRate.toLocaleString()} ×{' '}
                    {selected.nights}
                    {selected.additionalChargesTotal > 0
                      ? ` + Fees: ${selected.currency} ${selected.additionalChargesTotal.toLocaleString()}`
                      : ''}
                  </p>
                </div>

                <div className="space-y-1 pt-2 border-t border-[#1D201D]/10">
                  <p className="uppercase tracking-wider text-[#6C523B]">Reported Guest Payment</p>
                  {selected.paymentSubmittedAt ? (
                    <>
                      <p className="font-mono text-lg font-semibold text-[#1B3328] tabular-nums">
                        {selected.currency}{' '}
                        {(selected.reportedAmountPaid ?? 0).toLocaleString()}
                      </p>
                      <p className="font-mono text-[11px] text-[#6C523B]">
                        {selected.paymentMethodLabel} · Tx: {selected.transactionReference}
                      </p>
                    </>
                  ) : (
                    <p className="text-[#1D201D]/65">
                      No payment confirmation submitted yet. Hold expires{' '}
                      {new Date(selected.holdExpiresAt).toLocaleString()}.
                    </p>
                  )}
                </div>
              </div>

              {/* Guest Payment Confirmation Message & Private Evidence */}
              {selected.paymentSubmittedAt && (
                <div className="border border-[#1D201D]/12 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs uppercase tracking-wider font-semibold text-[#6C523B]">
                      Guest Payment Confirmation Message
                    </h4>
                    <span className="text-[11px] font-mono text-[#1D201D]/60 tabular-nums">
                      Submitted {new Date(selected.paymentSubmittedAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-sm text-[#1D201D] whitespace-pre-wrap bg-[#F6F3EC] p-3 border border-[#1D201D]/10">
                    {selected.paymentConfirmationMessage}
                  </p>

                  {selected.evidence && (
                    <div className="pt-2 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-mono text-[#1B3328]">
                          Private Evidence: {selected.evidence.fileName} (
                          {Math.round(selected.evidence.fileSize / 1024)} KB)
                        </span>
                        <button
                          type="button"
                          disabled={evidenceLoading}
                          onClick={() => void handleLoadEvidence()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#1B3328] text-xs uppercase tracking-wider text-[#1B3328] hover:bg-[#EFEAE0] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>
                            {evidenceLoading
                              ? 'Decrypting Stream...'
                              : evidenceUrl
                              ? 'Reload Evidence'
                              : 'View Private Receipt'}
                          </span>
                        </button>
                      </div>

                      {evidenceError && (
                        <p className="text-xs text-red-700">{evidenceError}</p>
                      )}

                      {evidenceUrl && (
                        <div className="border border-[#1D201D]/15 bg-[#FAF8F3] p-3">
                          {selected.evidence.mimeType === 'application/pdf' ? (
                            <div className="flex items-center justify-between text-xs">
                              <span className="inline-flex items-center gap-2 text-[#1B3328]">
                                <FileText className="w-4 h-4" />
                                PDF Receipt Ready
                              </span>
                              <a
                                href={evidenceUrl}
                                download={selected.evidence.fileName}
                                className="px-3 py-1.5 bg-[#1B3328] text-[#F6F3EC] uppercase tracking-wider"
                              >
                                Download PDF
                              </a>
                            </div>
                          ) : (
                            <img
                              src={evidenceUrl}
                              alt={`Payment evidence for ${selected.reservationReference}`}
                              className="max-h-96 w-auto mx-auto object-contain"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Staff Verification Notes & Unit Assignment */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                    Assigned Unit / Tent Label
                  </label>
                  <input
                    type="text"
                    value={assignedUnitLabel}
                    onChange={(e) => setAssignedUnitLabel(e.target.value)}
                    placeholder="Auto-assign next free unit if blank"
                    disabled={
                      selected.reservationStatus === 'Confirmed' ||
                      selected.reservationStatus === 'Checked In' ||
                      selected.reservationStatus === 'Checked Out'
                    }
                    className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1">
                    Staff Verification Notes
                  </label>
                  <input
                    type="text"
                    value={verificationNotes}
                    onChange={(e) => setVerificationNotes(e.target.value)}
                    placeholder="e.g., Confirmed on camp bank/M-PESA statement"
                    className="w-full px-3.5 py-2 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                  />
                </div>
              </div>

              {/* Action Controls */}
              <div className="pt-2 border-t border-[#1D201D]/10 space-y-4">
                <div className="flex flex-wrap gap-3">
                  {(selected.paymentStatus === 'Payment Submitted' ||
                    selected.paymentStatus === 'Under Verification') &&
                    selected.reservationStatus !== 'Confirmed' && (
                      <>
                        {selected.paymentStatus === 'Payment Submitted' && (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => void handleUnderVerification()}
                            className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#C5A267] text-[#6C523B] text-xs uppercase tracking-wider hover:bg-[#FAF8F3] cursor-pointer"
                          >
                            <ShieldCheck className="w-4 h-4" />
                            <span>Mark Under Verification</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => void handleAccept()}
                          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#11211A] disabled:opacity-50 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          <span>Accept Reservation</span>
                        </button>
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => {
                            setShowRejectBox((prev) => !prev);
                            setShowCancelBox(false);
                          }}
                          className="inline-flex items-center gap-2 px-4 py-2.5 border border-red-300 text-red-900 text-xs uppercase tracking-wider hover:bg-red-50 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                          <span>Reject Payment</span>
                        </button>
                      </>
                    )}

                  {selected.reservationStatus === 'Confirmed' &&
                    selected.paymentStatus === 'Payment Verified' && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleCheckIn()}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#11211A] cursor-pointer"
                      >
                        <LogIn className="w-4 h-4" />
                        <span>Check In Guest</span>
                      </button>
                    )}

                  {selected.reservationStatus === 'Checked In' && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleCheckOut()}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#6C523B] text-[#F6F3EC] text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#533E2C] cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Check Out &amp; Release Unit</span>
                    </button>
                  )}

                  {selected.reservationStatus !== 'Cancelled' &&
                    selected.reservationStatus !== 'Booking Expired' &&
                    selected.reservationStatus !== 'Checked Out' && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => {
                          setShowCancelBox((prev) => !prev);
                          setShowRejectBox(false);
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#1D201D]/25 text-xs uppercase tracking-wider text-[#1D201D]/80 hover:border-red-400 hover:text-red-900 cursor-pointer"
                      >
                        <span>Cancel Reservation</span>
                      </button>
                    )}
                </div>

                {/* Inline Rejection Reason Panel */}
                {showRejectBox && (
                  <div className="p-4 bg-red-50 border border-red-200 space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-red-950 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Reject Payment Confirmation (Keeps Reservation Unconfirmed)</span>
                    </p>
                    <input
                      type="text"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Reason (e.g., Transaction code not found on statement, insufficient amount)"
                      className="w-full px-3.5 py-2 bg-white border border-red-300 text-xs"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="text-xs text-red-900 inline-flex items-center gap-2">
                        <span>Re-submission hold window (minutes):</span>
                        <input
                          type="number"
                          min={5}
                          max={1440}
                          value={extendHoldMinutes}
                          onChange={(e) => setExtendHoldMinutes(Number(e.target.value))}
                          className="w-20 px-2 py-1 bg-white border border-red-300 font-mono tabular-nums"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleReject()}
                        className="px-4 py-2 bg-red-800 text-white text-xs uppercase tracking-wider hover:bg-red-900 cursor-pointer"
                      >
                        Confirm Rejection
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline Cancel Panel */}
                {showCancelBox && (
                  <div className="p-4 bg-[#FAF8F3] border border-[#1D201D]/20 space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#6C523B]">
                      Cancel Reservation &amp; Release Inventory
                    </p>
                    <input
                      type="text"
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder="Cancellation reason for audit trail..."
                      className="w-full px-3.5 py-2 bg-white border border-[#1D201D]/20 text-xs"
                    />
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleCancel()}
                      className="px-4 py-2 bg-red-800 text-white text-xs uppercase tracking-wider hover:bg-red-900 cursor-pointer"
                    >
                      Confirm Cancellation
                    </button>
                  </div>
                )}

                {/* Confirmation Notification Status / Honest Follow-up */}
                <div className="p-3.5 bg-[#FAF8F3] border border-[#1D201D]/10 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="uppercase tracking-wider text-[#6C523B] mr-2">
                      Notification State:
                    </span>
                    <span className="font-mono text-[#1B3328]">{selected.notificationStatus}</span>
                    <p className="text-[#1D201D]/70 mt-0.5">{selected.notificationDetail}</p>
                  </div>
                  {selected.reservationStatus === 'Confirmed' && (
                    <a
                      href={`mailto:${selected.guestEmail}?subject=${encodeURIComponent(
                        `AMBOSELI MANJARO Reservation Confirmed (${selected.confirmationReference})`
                      )}&body=${encodeURIComponent(
                        `Dear ${selected.guestName},\n\nYour full payment has been verified and your reservation is confirmed.\nConfirmation Code: ${selected.confirmationReference}\nAccommodation: ${selected.accommodationName} (${selected.assignedUnitLabel})\nDates: ${selected.checkIn} to ${selected.checkOut}\n\nWarm regards,\nAMBOSELI MANJARO Management`
                      )}`}
                      className="px-3.5 py-2 border border-[#1B3328] text-[#1B3328] uppercase tracking-wider shrink-0 hover:bg-[#EFEAE0]"
                    >
                      Send Confirmation Email
                    </a>
                  )}
                </div>
              </div>

              {/* Chronological Audit Log for this Reservation */}
              <div className="pt-4 border-t border-[#1D201D]/10 space-y-3">
                <h4 className="text-xs uppercase tracking-wider font-semibold text-[#6C523B]">
                  Verification &amp; Stay Audit Log ({selectedAuditLogs.length})
                </h4>
                <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                  {selectedAuditLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className="p-2.5 bg-[#F6F3EC] border border-[#1D201D]/10 text-xs space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[#6C523B]">
                        <span>
                          {entry.action} · {entry.actorType} ({entry.actorIdentifier})
                        </span>
                        <span className="tabular-nums">
                          {new Date(entry.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-[#1D201D]/85">{entry.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
