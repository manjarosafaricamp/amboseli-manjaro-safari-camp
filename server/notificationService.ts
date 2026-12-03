import nodemailer from 'nodemailer';
import type {
  DeliveryChannelStatus,
  ReservationRecord,
} from '../src/types/cms.ts';
import {
  resolveCampDocumentContact,
  type CampBookingPdfSettings,
  type CampDocumentContactInfo,
} from './pdfService.ts';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const STRICT_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface EmailAttachmentPayload {
  filename: string;
  content: Buffer;
  contentType: string;
}

export interface EmailDispatchPayload {
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  attachments?: EmailAttachmentPayload[];
}

export interface SmsDispatchPayload {
  to: string;
  body: string;
}

export interface ChannelDeliveryResult {
  status: DeliveryChannelStatus;
  detail: string;
  deliveredAt: string | null;
}

export interface NotificationTransportHooks {
  sendEmail?: (payload: EmailDispatchPayload) => Promise<ChannelDeliveryResult>;
  sendSms?: (payload: SmsDispatchPayload) => Promise<ChannelDeliveryResult>;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

export function validateEmailAddress(raw: string): { valid: boolean; normalized: string } {
  const normalized = raw.trim().toLowerCase();
  if (!normalized || normalized.length > 160 || !STRICT_EMAIL_REGEX.test(normalized)) {
    return { valid: false, normalized: '' };
  }
  return { valid: true, normalized };
}

export function normalizePhoneForSms(raw: string): { valid: boolean; normalized: string } {
  const trimmed = raw.trim();
  const stripped = trimmed.replace(/[\s\-().]/g, '');
  const digitsOnly = stripped.startsWith('+') ? stripped.slice(1) : stripped;
  if (!/^\d{7,15}$/.test(digitsOnly)) {
    return { valid: false, normalized: '' };
  }
  return {
    valid: true,
    normalized: stripped.startsWith('+') ? `+${digitsOnly}` : `+${digitsOnly}`,
  };
}

function resolveAppOrigin(): string {
  const raw = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (raw && /^https?:\/\/[^/\s]+/i.test(raw) && !raw.includes('MY_APP_URL')) {
    return raw;
  }
  return 'https://manjarowildlife.com';
}

export async function dispatchEmailViaConfiguredProvider(
  payload: EmailDispatchPayload,
  hooks?: NotificationTransportHooks
): Promise<ChannelDeliveryResult> {
  const nowStr = new Date(hooks?.now ? hooks.now() : Date.now()).toISOString();
  if (hooks?.sendEmail) {
    return hooks.sendEmail(payload);
  }

  const emailCheck = validateEmailAddress(payload.to);
  if (!emailCheck.valid) {
    return {
      status: 'failed',
      detail: 'Guest email address format is invalid for automated email delivery.',
      deliveredAt: null,
    };
  }

  // Provider 1: Resend HTTPS API
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const resendFrom = (
    process.env.RESEND_FROM ||
    process.env.SMTP_FROM ||
    'AMBOSELI MANJARO <info@manjarowildlife.com>'
  ).trim();
  const replyToCheck = payload.replyTo ? validateEmailAddress(payload.replyTo) : null;
  if (resendKey) {
    try {
      const fetchImpl = hooks?.fetchImpl ?? fetch;
      const res = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: resendFrom,
          to: [emailCheck.normalized],
          ...(replyToCheck?.valid ? { reply_to: replyToCheck.normalized } : {}),
          subject: payload.subject,
          text: payload.text,
          html: payload.html,
          attachments: (payload.attachments || []).map((a) => ({
            filename: a.filename,
            content: a.content.toString('base64'),
          })),
        }),
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        return {
          status: 'failed',
          detail: `Email provider rejected delivery (HTTP ${res.status})${
            errBody ? `: ${errBody.slice(0, 160)}` : ''
          }.`,
          deliveredAt: null,
        };
      }
      return {
        status: 'sent',
        detail: `Confirmation email delivered to ${emailCheck.normalized} with PDF attachments.`,
        deliveredAt: nowStr,
      };
    } catch (err) {
      return {
        status: 'failed',
        detail: err instanceof Error ? err.message : 'Email provider request failed.',
        deliveredAt: null,
      };
    }
  }

  // Provider 2: SMTP via nodemailer
  const smtpHost = (process.env.SMTP_HOST || '').trim();
  if (smtpHost) {
    const smtpPort = Number(process.env.SMTP_PORT || '587');
    const smtpSecure = String(process.env.SMTP_SECURE || '').toLowerCase() === 'true';
    const smtpUser = (process.env.SMTP_USER || '').trim();
    const smtpPass = (process.env.SMTP_PASS || '').trim();
    const smtpFrom = (
      process.env.SMTP_FROM ||
      smtpUser ||
      'info@manjarowildlife.com'
    ).trim();

    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: Number.isFinite(smtpPort) ? smtpPort : 587,
        secure: smtpSecure,
        auth: smtpUser && smtpPass ? { user: smtpUser, pass: smtpPass } : undefined,
      });

      await transporter.sendMail({
        from: smtpFrom,
        to: emailCheck.normalized,
        ...(replyToCheck?.valid ? { replyTo: replyToCheck.normalized } : {}),
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
        attachments: (payload.attachments || []).map((a) => ({
          filename: a.filename,
          content: a.content,
          contentType: a.contentType,
        })),
      });

      return {
        status: 'sent',
        detail: `SMTP confirmation email delivered to ${emailCheck.normalized}.`,
        deliveredAt: nowStr,
      };
    } catch (err) {
      return {
        status: 'failed',
        detail: err instanceof Error ? err.message : 'SMTP delivery failed.',
        deliveredAt: null,
      };
    }
  }

  return {
    status: 'unconfigured',
    detail:
      'Automated email provider is not configured on the server (set SMTP_HOST or RESEND_API_KEY). Official PDF documents are preserved in Management Portal for manual delivery.',
    deliveredAt: null,
  };
}

export async function dispatchSmsViaConfiguredProvider(
  payload: SmsDispatchPayload,
  hooks?: NotificationTransportHooks
): Promise<ChannelDeliveryResult> {
  const nowStr = new Date(hooks?.now ? hooks.now() : Date.now()).toISOString();
  if (hooks?.sendSms) {
    return hooks.sendSms(payload);
  }

  const phoneCheck = normalizePhoneForSms(payload.to);
  if (!phoneCheck.valid) {
    return {
      status: 'failed',
      detail: 'Guest phone number format is invalid for SMS delivery.',
      deliveredAt: null,
    };
  }

  // Provider 1: Twilio REST API
  const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = (process.env.TWILIO_FROM_NUMBER || '').trim();
  if (twilioSid && twilioToken && twilioFrom) {
    try {
      const fetchImpl = hooks?.fetchImpl ?? fetch;
      const bodyParams = new URLSearchParams({
        To: phoneCheck.normalized,
        From: twilioFrom,
        Body: payload.body,
      });
      const authHeader = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const res = await fetchImpl(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authHeader}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: bodyParams.toString(),
        }
      );
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        return {
          status: 'failed',
          detail: `SMS gateway rejected delivery (HTTP ${res.status})${
            errBody ? `: ${errBody.slice(0, 140)}` : ''
          }.`,
          deliveredAt: null,
        };
      }
      return {
        status: 'sent',
        detail: `SMS confirmation delivered to ${phoneCheck.normalized}.`,
        deliveredAt: nowStr,
      };
    } catch (err) {
      return {
        status: 'failed',
        detail: err instanceof Error ? err.message : 'SMS delivery failed.',
        deliveredAt: null,
      };
    }
  }

  // Provider 2: Custom HTTPS SMS Webhook
  const smsWebhook = (process.env.RESERVATION_SMS_WEBHOOK_URL || '').trim();
  if (smsWebhook) {
    try {
      const parsed = new URL(smsWebhook);
      if (parsed.protocol !== 'https:') {
        return {
          status: 'failed',
          detail: 'RESERVATION_SMS_WEBHOOK_URL must use https://.',
          deliveredAt: null,
        };
      }
      const fetchImpl = hooks?.fetchImpl ?? fetch;
      const res = await fetchImpl(smsWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: phoneCheck.normalized,
          message: payload.body,
        }),
      });
      if (!res.ok) {
        return {
          status: 'failed',
          detail: `SMS webhook returned HTTP ${res.status}.`,
          deliveredAt: null,
        };
      }
      return {
        status: 'sent',
        detail: `SMS delivered via configured HTTPS SMS gateway to ${phoneCheck.normalized}.`,
        deliveredAt: nowStr,
      };
    } catch (err) {
      return {
        status: 'failed',
        detail: err instanceof Error ? err.message : 'SMS gateway request failed.',
        deliveredAt: null,
      };
    }
  }

  return {
    status: 'unconfigured',
    detail:
      'Automated SMS gateway is not configured on the server (set TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN/TWILIO_FROM_NUMBER or RESERVATION_SMS_WEBHOOK_URL).',
    deliveredAt: null,
  };
}

export async function dispatchConfirmedBookingNotifications(
  reservation: ReservationRecord,
  confirmationPdf: Buffer,
  receiptPdf: Buffer | null,
  hooks?: NotificationTransportHooks,
  contactOverrides?: Partial<CampDocumentContactInfo>,
  bookingOptions?: CampBookingPdfSettings & {
    sendEmailOnConfirm?: boolean;
    sendSmsOnConfirm?: boolean;
  }
): Promise<{
  email: ChannelDeliveryResult;
  sms: ChannelDeliveryResult;
}> {
  const contact = resolveCampDocumentContact(contactOverrides);
  const origin = resolveAppOrigin();
  const trackUrl = `${origin}/booking/track`;
  const code = reservation.confirmationReference || reservation.reservationReference;
  const confirmMessage = bookingOptions?.guestConfirmationMessage?.trim();
  const arrivalNotes = bookingOptions?.arrivalInstructions?.trim();
  const cancellationNotes = bookingOptions?.cancellationInstructions?.trim();
  const checkInSuffix = bookingOptions?.checkInTime?.trim()
    ? ` (From ${bookingOptions.checkInTime.trim()})`
    : '';
  const checkOutSuffix = bookingOptions?.checkOutTime?.trim()
    ? ` (By ${bookingOptions.checkOutTime.trim()})`
    : '';

  const subject = `AMBOSELI MANJARO — Official Booking Confirmation (${code})`;
  const textBody = [
    `Dear ${reservation.guestName},`,
    '',
    confirmMessage ||
      'Your full payment has been received, verified, and accepted by AMBOSELI MANJARO management.',
    '',
    `Reservation Status: Confirmed — Valid Reservation`,
    `Booking Verification Code: ${code}`,
    `Reservation Reference: ${reservation.reservationReference}`,
    `Accommodation: ${reservation.accommodationName}${
      reservation.assignedUnitLabel ? ` (${reservation.assignedUnitLabel})` : ''
    }`,
    `Check-In: ${reservation.checkIn}${checkInSuffix}`,
    `Check-Out: ${reservation.checkOut}${checkOutSuffix}`,
    `Nights: ${reservation.nights}`,
    `Guests: ${reservation.adults} Adult(s), ${reservation.children} Child(ren)`,
    `Total Paid in Full: ${reservation.currency} ${reservation.totalAmount.toLocaleString()}`,
    `Transaction Reference: ${reservation.transactionReference || 'Verified'}`,
    ...(arrivalNotes ? ['', `Arrival Instructions: ${arrivalNotes}`] : []),
    ...(cancellationNotes ? ['', `Cancellation Policy: ${cancellationNotes}`] : []),
    '',
    'Attached: Your Official Booking Confirmation PDF' +
      (receiptPdf ? ' and Official Payment Receipt PDF.' : '.'),
    `Verify or download your booking documents online anytime at: ${trackUrl}`,
    '',
    `Warm regards,`,
    `${contact.businessName}`,
    `${contact.email}${contact.phone ? ` | ${contact.phone}` : ''}${
      contact.whatsapp ? ` | WhatsApp: ${contact.whatsapp}` : ''
    }`,
    `${contact.website}`,
  ].join('\n');

  const htmlBody = `
    <div style="font-family: Georgia, serif; color: #1D201D; max-width: 640px; margin: 0 auto; background: #FAF8F3; border: 1px solid #D7D0C3;">
      <div style="background: #11211A; color: #F6F3EC; padding: 24px 28px; border-bottom: 3px solid #C5A267;">
        <p style="margin: 0 0 6px; font-family: sans-serif; font-size: 11px; letter-spacing: 0.2em; color: #C5A267; text-transform: uppercase;">${escapeHtml(contact.businessName)}</p>
        <h1 style="margin: 0; font-size: 24px; font-weight: normal;">Official Booking Confirmation</h1>
      </div>
      <div style="padding: 24px 28px; font-family: sans-serif; font-size: 14px; line-height: 1.6;">
        <p>Dear ${escapeHtml(reservation.guestName)},</p>
        <p>${escapeHtml(
          confirmMessage ||
            'Your 100% full payment has been received, verified, and accepted by management. Your reservation inside Amboseli National Park is Confirmed.'
        )}</p>
        <div style="background: #EFEAE0; border: 1px solid #1B3328; padding: 14px 18px; margin: 18px 0;">
          <p style="margin: 0 0 4px; font-size: 11px; letter-spacing: 0.14em; color: #6C523B; text-transform: uppercase;">Unique Booking Verification Code</p>
          <p style="margin: 0; font-family: monospace; font-size: 20px; font-weight: bold; color: #1B3328;">${escapeHtml(code)}</p>
        </div>
        <p><strong>Accommodation:</strong> ${escapeHtml(reservation.accommodationName)} (${escapeHtml(reservation.assignedUnitLabel || 'Assigned at camp')})<br/>
        <strong>Check-In:</strong> ${escapeHtml(reservation.checkIn + checkInSuffix)}<br/>
        <strong>Check-Out:</strong> ${escapeHtml(reservation.checkOut + checkOutSuffix)} (${reservation.nights} nights)<br/>
        <strong>Full Amount Verified:</strong> ${escapeHtml(reservation.currency)} ${reservation.totalAmount.toLocaleString()}</p>
        ${
          arrivalNotes
            ? `<p><strong>Arrival Instructions:</strong> ${escapeHtml(arrivalNotes)}</p>`
            : ''
        }
        ${
          cancellationNotes
            ? `<p style="font-size: 12px; color: #4A4A44;"><strong>Cancellation &amp; Amendment Policy:</strong> ${escapeHtml(cancellationNotes)}</p>`
            : ''
        }
        <p>Verify your booking or download your Official Confirmation PDF anytime at:<br/>
        <a href="${escapeHtml(trackUrl)}" style="color: #1B3328; font-weight: bold;">${escapeHtml(trackUrl)}</a></p>
        <p style="margin-top: 18px; padding-top: 14px; border-top: 1px solid #D7D0C3; font-size: 12px; color: #4A4A44;">
          <strong>${escapeHtml(contact.businessName)}</strong><br/>
          Email: <a href="mailto:${escapeHtml(contact.email)}" style="color: #1B3328;">${escapeHtml(contact.email)}</a>${
            contact.phone ? ` &nbsp;|&nbsp; Tel: ${escapeHtml(contact.phone)}` : ''
          }${contact.whatsapp ? ` &nbsp;|&nbsp; WhatsApp: ${escapeHtml(contact.whatsapp)}` : ''}
        </p>
      </div>
    </div>
  `.trim();

  const attachments: EmailAttachmentPayload[] = [
    {
      filename: `Amboseli-Manjaro-Confirmation-${code}.pdf`,
      content: confirmationPdf,
      contentType: 'application/pdf',
    },
  ];
  if (receiptPdf) {
    attachments.push({
      filename: `Amboseli-Manjaro-Receipt-${reservation.reservationReference}.pdf`,
      content: receiptPdf,
      contentType: 'application/pdf',
    });
  }

  const smsText = `AMBOSELI MANJARO: Reservation Confirmed. Verification Code: ${code} (Ref: ${reservation.reservationReference}). Check-in: ${reservation.checkIn}${
    bookingOptions?.checkInTime?.trim() ? ` (${bookingOptions.checkInTime.trim()})` : ''
  }. Verify & download PDF: ${trackUrl}`;

  const shouldSendEmail = bookingOptions?.sendEmailOnConfirm !== false;
  const shouldSendSms = bookingOptions?.sendSmsOnConfirm !== false;

  const [email, sms] = await Promise.all([
    shouldSendEmail
      ? dispatchEmailViaConfiguredProvider(
          {
            to: reservation.guestEmail,
            replyTo: contact.email,
            subject,
            text: textBody,
            html: htmlBody,
            attachments,
          },
          hooks
        )
      : Promise.resolve<ChannelDeliveryResult>({
          status: 'not_sent',
          detail: 'Auto-send email on confirmation is disabled in Booking Confirmation Settings.',
          deliveredAt: null,
        }),
    shouldSendSms
      ? dispatchSmsViaConfiguredProvider(
          {
            to: reservation.guestTelephone,
            body: smsText,
          },
          hooks
        )
      : Promise.resolve<ChannelDeliveryResult>({
          status: 'not_sent',
          detail: 'Auto-send SMS on confirmation is disabled in Booking Confirmation Settings.',
          deliveredAt: null,
        }),
  ]);

  return { email, sms };
}

export async function dispatchTrackingOtpNotification(
  params: {
    email: string;
    phone: string;
    channel: 'email' | 'sms';
    otpCode: string;
    reservationReference: string;
    expiresInMinutes: number;
  },
  hooks?: NotificationTransportHooks
): Promise<ChannelDeliveryResult> {
  if (params.channel === 'sms') {
    return dispatchSmsViaConfiguredProvider(
      {
        to: params.phone,
        body: `AMBOSELI MANJARO verification code: ${params.otpCode} for booking ${params.reservationReference}. Valid for ${params.expiresInMinutes} minutes. Do not share this code.`,
      },
      hooks
    );
  }

  const contact = resolveCampDocumentContact();
  return dispatchEmailViaConfiguredProvider(
    {
      to: params.email,
      replyTo: contact.email,
      subject: `AMBOSELI MANJARO — One-Time Verification Code (${params.reservationReference})`,
      text: [
        `Your one-time verification code to view booking ${params.reservationReference} is:`,
        '',
        params.otpCode,
        '',
        `This code expires in ${params.expiresInMinutes} minutes. If you did not request this verification, you can safely ignore this message.`,
        '',
        `Camp Assistance: ${contact.email}`,
      ].join('\n'),
      html: `<div style="font-family: sans-serif; color: #1D201D; max-width: 520px; padding: 20px; background: #FAF8F3; border: 1px solid #D7D0C3;">
        <p style="font-size: 11px; letter-spacing: 0.16em; text-transform: uppercase; color: #6C523B;">AMBOSELI MANJARO</p>
        <h2 style="font-family: Georgia, serif; color: #1B3328;">Booking Verification Code</h2>
        <p>Enter this one-time code to access booking <strong>${params.reservationReference}</strong>:</p>
        <p style="font-family: monospace; font-size: 26px; font-weight: bold; letter-spacing: 0.2em; color: #1B3328; background: #EFEAE0; padding: 12px 16px; display: inline-block;">${params.otpCode}</p>
        <p style="font-size: 12px; color: #6C523B;">Expires in ${params.expiresInMinutes} minutes.</p>
        <p style="font-size: 12px; color: #4A4A44; margin-top: 14px; border-top: 1px solid #D7D0C3; padding-top: 10px;">Questions? Contact <a href="mailto:${escapeHtml(contact.email)}" style="color: #1B3328;">${escapeHtml(contact.email)}</a></p>
      </div>`,
    },
    hooks
  );
}

export interface BookingEnquiryNotificationInput {
  enquiryReference?: string;
  guestName: string;
  email: string;
  telephone: string;
  arrivalDate: string;
  departureDate: string;
  adults: number;
  children: number;
  accommodationPreference?: string;
  specialRequests?: string;
}

export async function dispatchBookingEnquiryNotification(
  enquiry: BookingEnquiryNotificationInput,
  hooks?: NotificationTransportHooks,
  contactOverrides?: Partial<CampDocumentContactInfo>
): Promise<ChannelDeliveryResult> {
  const contact = resolveCampDocumentContact(contactOverrides);
  const recipientCheck = validateEmailAddress(contact.email);
  const targetEmail = recipientCheck.valid ? recipientCheck.normalized : 'info@manjarowildlife.com';
  const refLabel = enquiry.enquiryReference?.trim() || 'Direct Web Enquiry';
  const preference = enquiry.accommodationPreference?.trim() || 'Management Recommendation';
  const requests = enquiry.specialRequests?.trim() || 'None provided';

  const subject = `AMBOSELI MANJARO — New Stay Enquiry (${enquiry.guestName} · ${enquiry.arrivalDate} to ${enquiry.departureDate})`;
  const textBody = [
    `New stay enquiry received via AMBOSELI MANJARO website.`,
    '',
    `Enquiry Reference: ${refLabel}`,
    `Guest Name: ${enquiry.guestName}`,
    `Guest Email: ${enquiry.email}`,
    `Telephone / WhatsApp: ${enquiry.telephone}`,
    `Dates: ${enquiry.arrivalDate} to ${enquiry.departureDate}`,
    `Party: ${enquiry.adults} Adult(s), ${enquiry.children} Child(ren)`,
    `Accommodation Preference: ${preference}`,
    `Special Requests: ${requests}`,
    '',
    `Reply directly to this email to respond to ${enquiry.guestName} (${enquiry.email}).`,
  ].join('\n');

  const htmlBody = `
    <div style="font-family: Georgia, serif; color: #1D201D; max-width: 620px; margin: 0 auto; background: #FAF8F3; border: 1px solid #D7D0C3;">
      <div style="background: #11211A; color: #F6F3EC; padding: 20px 24px; border-bottom: 3px solid #C5A267;">
        <p style="margin: 0 0 4px; font-family: sans-serif; font-size: 11px; letter-spacing: 0.18em; color: #C5A267; text-transform: uppercase;">AMBOSELI MANJARO · STAY ENQUIRY</p>
        <h2 style="margin: 0; font-size: 22px; font-weight: normal;">New Booking &amp; Availability Enquiry</h2>
      </div>
      <div style="padding: 22px 24px; font-family: sans-serif; font-size: 14px; line-height: 1.6;">
        <p><strong>Reference:</strong> ${escapeHtml(refLabel)}<br/>
        <strong>Guest Name:</strong> ${escapeHtml(enquiry.guestName)}<br/>
        <strong>Guest Email:</strong> <a href="mailto:${escapeHtml(enquiry.email)}" style="color: #1B3328;">${escapeHtml(enquiry.email)}</a><br/>
        <strong>Telephone / WhatsApp:</strong> ${escapeHtml(enquiry.telephone)}<br/>
        <strong>Check-In / Check-Out:</strong> ${escapeHtml(enquiry.arrivalDate)} to ${escapeHtml(enquiry.departureDate)}<br/>
        <strong>Party Size:</strong> ${enquiry.adults} Adult(s), ${enquiry.children} Child(ren)<br/>
        <strong>Accommodation Preference:</strong> ${escapeHtml(preference)}</p>
        <p><strong>Special Requests:</strong><br/>${escapeHtml(requests)}</p>
      </div>
    </div>
  `.trim();

  return dispatchEmailViaConfiguredProvider(
    {
      to: targetEmail,
      replyTo: enquiry.email,
      subject,
      text: textBody,
      html: htmlBody,
    },
    hooks
  );
}
