import PDFDocument from 'pdfkit';
import type { ReservationRecord } from '../src/types/cms.ts';

export const FULL_PAYMENT_POLICY_HEADING =
  'FULL PAYMENT REQUIRED TO CONFIRM YOUR RESERVATION';

export const FULL_PAYMENT_POLICY_TEXT =
  'All reservations require payment in full. We do not accept deposits or partial payments. Your booking is confirmed only after full payment has been received, verified and accepted by our management team.';

export interface CampDocumentContactInfo {
  businessName: string;
  secondaryBrand: string;
  email: string;
  phone: string;
  whatsapp: string;
  website: string;
  locationLine: string;
}

export interface CampBookingPdfSettings {
  checkInTime?: string;
  checkOutTime?: string;
  cancellationInstructions?: string;
  guestConfirmationMessage?: string;
  arrivalInstructions?: string;
  fullPaymentPolicyText?: string;
}

export function resolveCampDocumentContact(
  overrides?: Partial<CampDocumentContactInfo>
): CampDocumentContactInfo {
  const email = (
    overrides?.email ||
    process.env.CAMP_PUBLIC_EMAIL ||
    'info@manjarowildlife.com'
  ).trim();
  const phone = (overrides?.phone || process.env.CAMP_PUBLIC_PHONE || '').trim();
  const whatsapp = (overrides?.whatsapp || process.env.CAMP_PUBLIC_WHATSAPP || '').trim();
  const rawWebsite = (
    overrides?.website ||
    process.env.APP_URL ||
    'https://manjarowildlife.com'
  ).trim();
  const website =
    rawWebsite && !rawWebsite.includes('MY_APP_URL')
      ? rawWebsite.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
      : 'manjarowildlife.com';

  return {
    businessName: overrides?.businessName || 'AMBOSELI MANJARO – Game Lodge & Camping Site',
    secondaryBrand: overrides?.secondaryBrand || 'Manjaro Wildlife Eco Camp',
    email,
    phone,
    whatsapp,
    website,
    locationLine:
      overrides?.locationLine ||
      "Inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate, Kenya",
  };
}

function formatMoney(currency: string, amount: number): string {
  return `${currency} ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatIsoDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Recorded on confirmation';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

function collectPdfBuffer(
  title: string,
  subject: string,
  draw: (doc: PDFKit.PDFDocument) => void
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 46,
      compress: false,
      info: {
        Title: title,
        Author: 'AMBOSELI MANJARO – Game Lodge & Camping Site',
        Subject: subject,
        Creator: 'manjarowildlife.com Reservation Verification System',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer | Uint8Array) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => reject(err));

    try {
      draw(doc);
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

function drawDocumentHeader(
  doc: PDFKit.PDFDocument,
  subtitle: string,
  docNumber: string,
  contact: CampDocumentContactInfo
): number {
  const left = 46;
  const width = doc.page.width - left * 2;

  // Forest header banner (#11211A)
  doc.save();
  doc.rect(left, 42, width, 92).fill('#11211A');
  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor('#C5A267')
    .text(contact.businessName.toUpperCase(), left + 20, 56, { width: width - 40 });
  doc
    .font('Times-Bold')
    .fontSize(20)
    .fillColor('#F6F3EC')
    .text('AMBOSELI MANJARO', left + 20, 72, { width: width - 190 });
  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .fillColor('#C5A267')
    .text(subtitle, left + 20, 100, { width: width - 190 });

  doc
    .font('Courier-Bold')
    .fontSize(9)
    .fillColor('#F6F3EC')
    .text(`DOC: ${docNumber}`, left + width - 175, 76, {
      width: 155,
      align: 'right',
    });
  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor('#E8E1D3')
    .text(contact.website, left + width - 175, 92, {
      width: 155,
      align: 'right',
    });
  doc.restore();

  // Subtle gold rule under header
  doc.save();
  doc.rect(left, 134, width, 2).fill('#C5A267');
  doc.restore();

  // Official contact bar
  const contactParts = [
    contact.locationLine,
    `Email: ${contact.email}`,
    contact.phone ? `Tel: ${contact.phone}` : '',
    contact.whatsapp ? `WhatsApp: ${contact.whatsapp}` : '',
  ].filter(Boolean);

  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor('#4A4A44')
    .text(contactParts.join('  |  '), left, 144, { width });

  return 168;
}

function drawKeyValueGrid(
  doc: PDFKit.PDFDocument,
  startY: number,
  rows: Array<[string, string]>,
  left = 46
): number {
  const width = doc.page.width - left * 2;
  const labelWidth = 175;
  let y = startY;

  for (let i = 0; i < rows.length; i += 1) {
    const [label, value] = rows[i];
    const rowHeight = Math.max(
      20,
      doc.heightOfString(value, { width: width - labelWidth - 20 }) + 8
    );

    if (i % 2 === 0) {
      doc.save();
      doc.rect(left, y, width, rowHeight).fill('#FAF8F3');
      doc.restore();
    }

    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor('#6C523B')
      .text(label.toUpperCase(), left + 10, y + 6, { width: labelWidth - 10 });
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#1D201D')
      .text(value, left + labelWidth + 6, y + 5, { width: width - labelWidth - 16 });

    y += rowHeight;
  }

  doc.save();
  doc.rect(left, startY, width, y - startY).strokeColor('#D7D0C3').lineWidth(0.75).stroke();
  doc.restore();

  return y + 12;
}

export async function generateBookingConfirmationPdfBuffer(
  reservation: ReservationRecord,
  contactOverrides?: Partial<CampDocumentContactInfo>,
  opts?: { allowArchivalSnapshot?: boolean; bookingSettings?: CampBookingPdfSettings }
): Promise<Buffer> {
  const isConfirmedActive =
    reservation.paymentStatus === 'Payment Verified' &&
    (reservation.reservationStatus === 'Confirmed' ||
      reservation.reservationStatus === 'Checked In' ||
      reservation.reservationStatus === 'Checked Out');

  if (!isConfirmedActive && !opts?.allowArchivalSnapshot) {
    throw new Error(
      `Cannot generate active confirmation PDF for reservation in state "${reservation.reservationStatus}" (${reservation.paymentStatus}).`
    );
  }

  const contact = resolveCampDocumentContact(contactOverrides);
  const bookingSettings = opts?.bookingSettings;
  const verificationCode =
    reservation.confirmationReference || reservation.reservationReference;
  const docNumber =
    reservation.confirmationDocumentNumber || `CONF-${verificationCode}`;

  const drawFooter = (doc: PDFKit.PDFDocument, left: number, width: number) => {
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#6C523B')
      .text(
        `Issued electronically by ${contact.businessName} (${contact.secondaryBrand}) · ${contact.website}`,
        left,
        doc.page.height - 48,
        { width, align: 'center' }
      );
  };

  return collectPdfBuffer(
    `AMBOSELI MANJARO Official Booking Confirmation - ${verificationCode}`,
    `Official Booking Confirmation for ${reservation.guestName}`,
    (doc) => {
      const left = 46;
      const width = doc.page.width - left * 2;
      const pageBottomLimit = doc.page.height - 68;
      let y = drawDocumentHeader(
        doc,
        'OFFICIAL BOOKING CONFIRMATION',
        docNumber,
        contact
      );

      // Verification Highlight Box
      const boxBg = isConfirmedActive ? '#EFEAE0' : '#FDECEC';
      const boxBorder = isConfirmedActive ? '#1B3328' : '#991B1B';
      doc.save();
      doc.rect(left, y, width, 66).fillAndStroke(boxBg, boxBorder);
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor(isConfirmedActive ? '#6C523B' : '#991B1B')
        .text('UNIQUE BOOKING VERIFICATION CODE', left + 14, y + 10);
      doc
        .font('Courier-Bold')
        .fontSize(17)
        .fillColor(isConfirmedActive ? '#1B3328' : '#991B1B')
        .text(verificationCode, left + 14, y + 23);
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor(isConfirmedActive ? '#1B3328' : '#991B1B')
        .text(
          isConfirmedActive
            ? 'STATUS: CONFIRMED — VALID RESERVATION (PAYMENT VERIFIED)'
            : `ARCHIVAL RECORD — STATUS: ${reservation.reservationStatus.toUpperCase()} (NOT VALID FOR ARRIVAL)`,
          left + 14,
          y + 46,
          { width: width - 28 }
        );
      doc.restore();
      y += 78;

      const confirmMsg = bookingSettings?.guestConfirmationMessage?.trim();
      if (confirmMsg) {
        doc.font('Helvetica').fontSize(9);
        const msgHeight = doc.heightOfString(confirmMsg, { width: width - 16, lineGap: 2 }) + 12;
        doc.save();
        doc.rect(left, y, width, msgHeight).fill('#FAF8F3');
        doc
          .font('Helvetica')
          .fontSize(9)
          .fillColor('#1B3328')
          .text(confirmMsg, left + 10, y + 6, { width: width - 20, lineGap: 2 });
        doc.restore();
        y += msgHeight + 10;
      }

      // Stay & Guest Details (Strictly excludes private admin notes / internal fields)
      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor('#1B3328')
        .text('RESERVATION & STAY DETAILS', left, y);
      y += 16;

      const checkInDisplay = bookingSettings?.checkInTime?.trim()
        ? `${reservation.checkIn} (Check-in from ${bookingSettings.checkInTime.trim()})`
        : reservation.checkIn;
      const checkOutDisplay = bookingSettings?.checkOutTime?.trim()
        ? `${reservation.checkOut} (Check-out by ${bookingSettings.checkOutTime.trim()})`
        : reservation.checkOut;

      y = drawKeyValueGrid(
        doc,
        y,
        [
          ['Guest Full Name', reservation.guestName],
          ['Reservation Reference', reservation.reservationReference],
          ['Booking Verification Code', verificationCode],
          ['Accommodation', reservation.accommodationName],
          [
            'Assigned Camp Unit',
            reservation.assignedUnitLabel || 'Assigned at Camp Check-In',
          ],
          ['Check-In Date & Time', checkInDisplay],
          ['Check-Out Date & Time', checkOutDisplay],
          [
            'Duration & Party',
            `${reservation.nights} ${reservation.nights === 1 ? 'Night' : 'Nights'} · ${
              reservation.adults
            } Adult(s), ${reservation.children} Child(ren)`,
          ],
          [
            'Confirmation Date',
            formatIsoDateTime(reservation.verifiedAt || reservation.documentsGeneratedAt),
          ],
        ],
        left
      );

      // Full Payment Summary
      if (y + 120 > pageBottomLimit) {
        drawFooter(doc, left, width);
        doc.addPage();
        y = 48;
      }
      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor('#1B3328')
        .text('FULL PAYMENT & VERIFICATION SUMMARY', left, y);
      y += 16;

      const paidAmount =
        reservation.reportedAmountPaid !== null
          ? reservation.reportedAmountPaid
          : reservation.totalAmount;

      y = drawKeyValueGrid(
        doc,
        y,
        [
          [
            'Payment Verification Status',
            reservation.paymentStatus === 'Payment Verified'
              ? 'Payment Verified — 100% Full Payment Received'
              : reservation.paymentStatus,
          ],
          [
            'Total Paid in Full',
            formatMoney(reservation.currency, paidAmount),
          ],
          [
            'Payment Channel',
            reservation.paymentMethodLabel || 'Verified Direct Payment',
          ],
          [
            'Transaction Reference',
            reservation.transactionReference || 'Verified on Camp Statement',
          ],
        ],
        left
      );

      // Required Full-Payment Policy Box (Section D #5)
      const policyText =
        bookingSettings?.fullPaymentPolicyText?.trim() || FULL_PAYMENT_POLICY_TEXT;
      doc.font('Helvetica').fontSize(8.5);
      const policyTextHeight = doc.heightOfString(policyText, {
        width: width - 24,
        lineGap: 2,
      });
      const policyHeight = Math.max(58, policyTextHeight + 32);

      if (y + policyHeight + 14 > pageBottomLimit) {
        drawFooter(doc, left, width);
        doc.addPage();
        y = 48;
      }

      doc.save();
      doc.rect(left, y, width, policyHeight).fillAndStroke('#F6F3EC', '#C5A267');
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor('#1B3328')
        .text(FULL_PAYMENT_POLICY_HEADING, left + 12, y + 9, { width: width - 24 });
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor('#1D201D')
        .text(policyText, left + 12, y + 23, {
          width: width - 24,
          lineGap: 2,
        });
      doc.restore();
      y += policyHeight + 14;

      // Arrival & Public Verification Instructions
      const customArrival = bookingSettings?.arrivalInstructions?.trim();
      const arrivalBlockText =
        `1. Location & Gate Arrival: ${contact.businessName} is located ${contact.locationLine}. Present this confirmation code (${verificationCode}) and a valid passport or national ID upon arrival.\n` +
        `2. Verify Booking Online: Guests and travel partners can verify live reservation validity anytime at ${contact.website}/booking/track using Booking Verification Code ${verificationCode} or Reservation Reference ${reservation.reservationReference}.\n` +
        `3. Guest Assistance: Contact ${contact.email}${
          contact.phone ? ` or ${contact.phone}` : ''
        }${contact.whatsapp ? ` (WhatsApp: ${contact.whatsapp})` : ''} for transfer coordination or dietary arrangements.` +
        (customArrival ? `\n4. Camp Arrival Notes: ${customArrival}` : '');

      doc.font('Helvetica').fontSize(8.8);
      const arrivalHeight =
        18 + doc.heightOfString(arrivalBlockText, { width, lineGap: 3 }) + 10;

      if (y + arrivalHeight > pageBottomLimit) {
        drawFooter(doc, left, width);
        doc.addPage();
        y = 48;
      }

      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor('#1B3328')
        .text('ARRIVAL & ONLINE VERIFICATION INSTRUCTIONS', left, y);
      y += 15;

      doc
        .font('Helvetica')
        .fontSize(8.8)
        .fillColor('#1D201D')
        .text(arrivalBlockText, left, y, { width, lineGap: 3 });
      y += doc.heightOfString(arrivalBlockText, { width, lineGap: 3 }) + 12;

      const cancelText = bookingSettings?.cancellationInstructions?.trim();
      if (cancelText) {
        doc.font('Helvetica').fontSize(8.5);
        const cancelHeight = 16 + doc.heightOfString(cancelText, { width, lineGap: 2 });
        if (y + cancelHeight > pageBottomLimit) {
          drawFooter(doc, left, width);
          doc.addPage();
          y = 48;
        }
        doc
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .fillColor('#1B3328')
          .text('CANCELLATION & AMENDMENT POLICY', left, y);
        y += 14;
        doc
          .font('Helvetica')
          .fontSize(8.5)
          .fillColor('#4A4A44')
          .text(cancelText, left, y, { width, lineGap: 2 });
      }

      drawFooter(doc, left, width);
    }
  );
}

export async function generatePaymentReceiptPdfBuffer(
  reservation: ReservationRecord,
  contactOverrides?: Partial<CampDocumentContactInfo>,
  opts?: { allowCancelledArchival?: boolean }
): Promise<Buffer> {
  if (reservation.paymentStatus !== 'Payment Verified') {
    throw new Error(
      'Payment Receipt PDF can only be generated once full payment is verified by management.'
    );
  }
  if (
    !opts?.allowCancelledArchival &&
    (reservation.reservationStatus === 'Cancelled' ||
      reservation.reservationStatus === 'Booking Expired')
  ) {
    throw new Error(
      `Public receipt download unavailable for ${reservation.reservationStatus} reservation.`
    );
  }

  const contact = resolveCampDocumentContact(contactOverrides);
  const verificationCode =
    reservation.confirmationReference || reservation.reservationReference;
  const receiptNumber =
    reservation.receiptNumber ||
    `RCP-${reservation.reservationReference}`;

  return collectPdfBuffer(
    `AMBOSELI MANJARO Official Payment Receipt - ${receiptNumber}`,
    `Official Payment Receipt for ${reservation.guestName}`,
    (doc) => {
      const left = 46;
      const width = doc.page.width - left * 2;
      let y = drawDocumentHeader(
        doc,
        'OFFICIAL PAYMENT RECEIPT',
        receiptNumber,
        contact
      );

      // Verified Payment Highlight
      doc.save();
      doc.rect(left, y, width, 54).fillAndStroke('#EFEAE0', '#1B3328');
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor('#6C523B')
        .text('PAYMENT VERIFICATION STATUS', left + 14, y + 10);
      doc
        .font('Helvetica-Bold')
        .fontSize(13)
        .fillColor('#1B3328')
        .text(
          'PAID IN FULL — 100% PAYMENT RECEIVED & VERIFIED',
          left + 14,
          y + 26
        );
      doc.restore();
      y += 68;

      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor('#1B3328')
        .text('RECEIPT & PAYER DETAILS', left, y);
      y += 16;

      y = drawKeyValueGrid(
        doc,
        y,
        [
          ['Receipt Number', receiptNumber],
          ['Reservation Reference', reservation.reservationReference],
          ['Booking Verification Code', verificationCode],
          ['Received From (Guest)', reservation.guestName],
          ['Accommodation', reservation.accommodationName],
          ['Stay Dates', `${reservation.checkIn} to ${reservation.checkOut} (${reservation.nights} nights)`],
          ['Payment Method', reservation.paymentMethodLabel || 'Verified Direct Transfer'],
          ['Transaction Reference', reservation.transactionReference || 'Verified'],
          ['Date Verified', formatIsoDateTime(reservation.verifiedAt)],
        ],
        left
      );

      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor('#1B3328')
        .text('ITEMIZED FULL PAYMENT BREAKDOWN', left, y);
      y += 16;

      const chargeRows: Array<[string, string]> = [
        [
          `${reservation.accommodationName} (${reservation.nights} night(s) x ${formatMoney(
            reservation.currency,
            reservation.nightlyRate
          )})`,
          formatMoney(reservation.currency, reservation.accommodationSubtotal),
        ],
      ];

      for (const ch of reservation.additionalCharges) {
        chargeRows.push([
          ch.label,
          formatMoney(reservation.currency, ch.computedAmount),
        ]);
      }

      const paidAmount =
        reservation.reportedAmountPaid !== null
          ? reservation.reportedAmountPaid
          : reservation.totalAmount;

      chargeRows.push([
        'Total Reservation Amount (100% Upfront)',
        formatMoney(reservation.currency, reservation.totalAmount),
      ]);
      chargeRows.push([
        'Amount Verified & Receipted',
        formatMoney(reservation.currency, paidAmount),
      ]);
      chargeRows.push([
        'Outstanding Balance Due',
        formatMoney(reservation.currency, Math.max(0, reservation.totalAmount - paidAmount)),
      ]);

      y = drawKeyValueGrid(doc, y, chargeRows, left);

      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor('#4A4A44')
        .text(
          'This receipt confirms full payment verification for the above reservation at AMBOSELI MANJARO. ' +
            `Verify booking status anytime at ${contact.website}/booking/track.`,
          left,
          y + 4,
          { width, lineGap: 3 }
        );

      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#6C523B')
        .text(
          `Issued by ${contact.businessName} · ${contact.email} · ${contact.website}`,
          left,
          doc.page.height - 54,
          { width, align: 'center' }
        );
    }
  );
}
