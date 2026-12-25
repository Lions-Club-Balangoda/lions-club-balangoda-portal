/**
 * src/lib/submission-notifications.ts
 * Automated Email Notification Service for Volunteer & Inquiry Submissions
 *
 * Security & Reliability Standards:
 * - Escapes all user-supplied fields in HTML emails (XSS / markup injection prevention).
 * - Strips CR/LF and control characters from email subjects/headers (header injection prevention).
 * - Never embeds secrets, API keys, or connection strings in email content or logs.
 * - Never throws on provider failure or missing credentials; logs safe fallback metadata
 *   without exposing applicant/sender PII or message bodies.
 */

import { CLUB_CONTACT_INFO } from '../data/navigation.ts';
import { INQUIRY_TYPE_LABELS, type InquiryType } from '../types/inquiry.ts';
import { sendTransactionalEmail, type EmailMessage, type EmailSendResult } from './email.ts';

export interface VolunteerSubmissionNotificationPayload {
  applicationId: string;
  fullName: string;
  email: string;
  phoneNumber: string;
  areaOfInterest: string;
  motivationStatement?: string;
}

export interface InquirySubmissionNotificationPayload {
  inquiryId: string;
  senderName: string;
  senderEmail: string;
  contactNumber?: string | null;
  organizationName?: string | null;
  inquiryType: InquiryType;
  subject: string;
  messageContent: string;
}

export interface NotificationDispatchOptions {
  sendAcknowledgement?: boolean;
  clubEmail?: string;
}

export interface NotificationDispatchSummary {
  clubNotification: EmailSendResult;
  senderAcknowledgement: EmailSendResult | null;
}

const PLACEHOLDER_EMAIL_PATTERN = /placeholder|example\.com|changeme|your[_-]/i;

/**
 * Escapes HTML special characters so user-supplied strings render safely in HTML emails.
 */
export function escapeHtml(value: string | null | undefined): string {
  if (!value) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/\//g, '&#x2F;');
}

/**
 * Strips CR, LF, and ASCII control characters to prevent email header/subject injection.
 */
export function sanitizeEmailHeaderText(value: string | null | undefined): string {
  if (!value) return '';
  return String(value)
    .replace(/[\r\n\x00-\x1F\x7F]+/g, ' ')
    .trim();
}

/**
 * Resolves the target club notification email address from environment configuration,
 * falling back to the verified club secretariat address when unset.
 */
export function getClubNotificationEmail(): string {
  const configured = process.env.ADMIN_NOTIFICATION_EMAIL?.trim();
  if (configured && !PLACEHOLDER_EMAIL_PATTERN.test(configured) && configured.includes('@')) {
    return configured;
  }
  return CLUB_CONTACT_INFO.email;
}

/**
 * Checks whether automated sender acknowledgement emails are enabled.
 * Enabled by default unless explicitly disabled via ENABLE_SUBMISSION_ACKNOWLEDGEMENT=false.
 */
export function isSenderAcknowledgementEnabled(): boolean {
  const raw = process.env.ENABLE_SUBMISSION_ACKNOWLEDGEMENT?.trim().toLowerCase();
  if (raw === 'false' || raw === '0' || raw === 'no') {
    return false;
  }
  return true;
}

/**
 * Logs dispatch failure or log-only fallback safely without PII, bodies, or secrets.
 */
function logNotificationFallback(
  submissionKind: 'volunteer' | 'inquiry',
  submissionId: string,
  targetKind: 'club_notification' | 'sender_acknowledgement',
  reason: string
): void {
  console.warn(
    `[SubmissionNotifications] Log-only fallback (${submissionKind}:${targetKind}) id=${sanitizeEmailHeaderText(submissionId)} reason="${sanitizeEmailHeaderText(reason)}"`
  );
}

async function dispatchSafe(
  message: EmailMessage,
  submissionKind: 'volunteer' | 'inquiry',
  submissionId: string,
  targetKind: 'club_notification' | 'sender_acknowledgement'
): Promise<EmailSendResult> {
  try {
    const result = await sendTransactionalEmail(message);
    if (!result.sent) {
      logNotificationFallback(
        submissionKind,
        submissionId,
        targetKind,
        result.error || 'Email transport returned unsent status.'
      );
    }
    return result;
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Unexpected email dispatch error.';
    logNotificationFallback(submissionKind, submissionId, targetKind, reason);
    return { sent: false, error: reason };
  }
}

export function buildVolunteerClubNotificationEmail(
  payload: VolunteerSubmissionNotificationPayload,
  clubEmail: string
): EmailMessage {
  const safeId = sanitizeEmailHeaderText(payload.applicationId);
  const safeNameHeader = sanitizeEmailHeaderText(payload.fullName);
  const safeAreaHeader = sanitizeEmailHeaderText(payload.areaOfInterest);

  const motivation = payload.motivationStatement?.trim() || 'Not provided';

  const text = [
    'New Volunteer Registration — Lions Club of Balangoda',
    '',
    `Application ID: ${safeId}`,
    `Full Name: ${sanitizeEmailHeaderText(payload.fullName)}`,
    `Email: ${sanitizeEmailHeaderText(payload.email)}`,
    `Phone: ${sanitizeEmailHeaderText(payload.phoneNumber)}`,
    `Area of Interest: ${safeAreaHeader}`,
    '',
    'Motivation / Skills:',
    motivation,
    '',
    'Review this application in the CMS Admin portal under Submissions & Inquiries.',
  ].join('\n');

  const html = [
    '<h2>New Volunteer Registration</h2>',
    '<p>A prospective volunteer has submitted a registration on the Lions Club of Balangoda portal.</p>',
    '<table cellpadding="6" cellspacing="0" border="0">',
    `<tr><td><strong>Application ID</strong></td><td>${escapeHtml(payload.applicationId)}</td></tr>`,
    `<tr><td><strong>Full Name</strong></td><td>${escapeHtml(payload.fullName)}</td></tr>`,
    `<tr><td><strong>Email</strong></td><td>${escapeHtml(payload.email)}</td></tr>`,
    `<tr><td><strong>Phone</strong></td><td>${escapeHtml(payload.phoneNumber)}</td></tr>`,
    `<tr><td><strong>Area of Interest</strong></td><td>${escapeHtml(payload.areaOfInterest)}</td></tr>`,
    `<tr><td><strong>Motivation</strong></td><td>${escapeHtml(motivation)}</td></tr>`,
    '</table>',
    '<p>Please sign in to the CMS Admin portal to review and update the application status.</p>',
  ].join('');

  return {
    to: clubEmail,
    subject: `New Volunteer Application: ${safeNameHeader} (${safeAreaHeader})`,
    text,
    html,
  };
}

export function buildVolunteerAcknowledgementEmail(
  payload: VolunteerSubmissionNotificationPayload
): EmailMessage {
  const safeId = sanitizeEmailHeaderText(payload.applicationId);
  const safeName = sanitizeEmailHeaderText(payload.fullName);
  const safeArea = sanitizeEmailHeaderText(payload.areaOfInterest);

  const text = [
    `Dear ${safeName},`,
    '',
    'Thank you for registering to volunteer with the Lions Club of Balangoda (District 306).',
    `We have received your application (Reference: ${safeId}) for "${safeArea}".`,
    '',
    'Our club officers will review your details and contact you soon.',
    '',
    'Warm regards,',
    'Lions Club of Balangoda Secretariat',
  ].join('\n');

  const html = [
    `<p>Dear ${escapeHtml(payload.fullName)},</p>`,
    '<p>Thank you for registering to volunteer with the <strong>Lions Club of Balangoda</strong> (District 306).</p>',
    `<p>We have received your application (Reference: <code>${escapeHtml(payload.applicationId)}</code>) for <strong>${escapeHtml(payload.areaOfInterest)}</strong>.</p>`,
    '<p>Our club officers will review your details and reach out to you shortly.</p>',
    '<p>Warm regards,<br/>Lions Club of Balangoda Secretariat</p>',
  ].join('');

  return {
    to: payload.email.trim(),
    subject: 'Thank you for volunteering — Lions Club of Balangoda',
    text,
    html,
  };
}

export function buildInquiryClubNotificationEmail(
  payload: InquirySubmissionNotificationPayload,
  clubEmail: string
): EmailMessage {
  const safeId = sanitizeEmailHeaderText(payload.inquiryId);
  const typeLabel = INQUIRY_TYPE_LABELS[payload.inquiryType] || payload.inquiryType;
  const safeTypeLabel = sanitizeEmailHeaderText(typeLabel);
  const safeSubjectHeader = sanitizeEmailHeaderText(payload.subject);
  const org = payload.organizationName?.trim() || 'Not provided';
  const phone = payload.contactNumber?.trim() || 'Not provided';

  const text = [
    'New Public / Sponsorship Inquiry — Lions Club of Balangoda',
    '',
    `Inquiry ID: ${safeId}`,
    `Type: ${safeTypeLabel}`,
    `Subject: ${safeSubjectHeader}`,
    `Sender Name: ${sanitizeEmailHeaderText(payload.senderName)}`,
    `Sender Email: ${sanitizeEmailHeaderText(payload.senderEmail)}`,
    `Contact Number: ${sanitizeEmailHeaderText(phone)}`,
    `Organization: ${sanitizeEmailHeaderText(org)}`,
    '',
    'Message:',
    payload.messageContent,
    '',
    'Review this inquiry in the CMS Admin portal under Submissions & Inquiries.',
  ].join('\n');

  const html = [
    `<h2>New ${escapeHtml(typeLabel)}</h2>`,
    '<p>A new inquiry has been submitted through the Lions Club of Balangoda contact form.</p>',
    '<table cellpadding="6" cellspacing="0" border="0">',
    `<tr><td><strong>Inquiry ID</strong></td><td>${escapeHtml(payload.inquiryId)}</td></tr>`,
    `<tr><td><strong>Category</strong></td><td>${escapeHtml(typeLabel)}</td></tr>`,
    `<tr><td><strong>Subject</strong></td><td>${escapeHtml(payload.subject)}</td></tr>`,
    `<tr><td><strong>Sender Name</strong></td><td>${escapeHtml(payload.senderName)}</td></tr>`,
    `<tr><td><strong>Sender Email</strong></td><td>${escapeHtml(payload.senderEmail)}</td></tr>`,
    `<tr><td><strong>Contact Number</strong></td><td>${escapeHtml(phone)}</td></tr>`,
    `<tr><td><strong>Organization</strong></td><td>${escapeHtml(org)}</td></tr>`,
    '</table>',
    '<h3>Message</h3>',
    `<p>${escapeHtml(payload.messageContent).replace(/\n/g, '<br/>')}</p>`,
    '<p>Please sign in to the CMS Admin portal to review and respond.</p>',
  ].join('');

  return {
    to: clubEmail,
    subject: `[${safeTypeLabel}] ${safeSubjectHeader}`,
    text,
    html,
  };
}

export function buildInquiryAcknowledgementEmail(
  payload: InquirySubmissionNotificationPayload
): EmailMessage {
  const safeId = sanitizeEmailHeaderText(payload.inquiryId);
  const safeName = sanitizeEmailHeaderText(payload.senderName);
  const typeLabel = INQUIRY_TYPE_LABELS[payload.inquiryType] || payload.inquiryType;

  const text = [
    `Dear ${safeName},`,
    '',
    'Thank you for contacting the Lions Club of Balangoda (District 306).',
    `We have received your ${sanitizeEmailHeaderText(typeLabel).toLowerCase()} (Reference: ${safeId}).`,
    '',
    'Our secretariat will review your message and respond promptly.',
    '',
    'Warm regards,',
    'Lions Club of Balangoda Secretariat',
  ].join('\n');

  const html = [
    `<p>Dear ${escapeHtml(payload.senderName)},</p>`,
    '<p>Thank you for contacting the <strong>Lions Club of Balangoda</strong> (District 306).</p>',
    `<p>We have received your ${escapeHtml(typeLabel.toLowerCase())} regarding <strong>${escapeHtml(payload.subject)}</strong> (Reference: <code>${escapeHtml(payload.inquiryId)}</code>).</p>`,
    '<p>Our secretariat will review your message and respond promptly.</p>',
    '<p>Warm regards,<br/>Lions Club of Balangoda Secretariat</p>',
  ].join('');

  return {
    to: payload.senderEmail.trim(),
    subject: 'We received your inquiry — Lions Club of Balangoda',
    text,
    html,
  };
}

/**
 * Dispatches club notification and optional sender acknowledgement for a stored volunteer application.
 * Never throws; failures are logged safely without dropping the persisted submission.
 */
export async function notifyNewVolunteerSubmission(
  payload: VolunteerSubmissionNotificationPayload,
  options: NotificationDispatchOptions = {}
): Promise<NotificationDispatchSummary> {
  const clubEmail = options.clubEmail?.trim() || getClubNotificationEmail();
  const shouldAck = options.sendAcknowledgement ?? isSenderAcknowledgementEnabled();

  const clubNotification = await dispatchSafe(
    buildVolunteerClubNotificationEmail(payload, clubEmail),
    'volunteer',
    payload.applicationId,
    'club_notification'
  );

  let senderAcknowledgement: EmailSendResult | null = null;
  if (shouldAck && payload.email?.trim()) {
    senderAcknowledgement = await dispatchSafe(
      buildVolunteerAcknowledgementEmail(payload),
      'volunteer',
      payload.applicationId,
      'sender_acknowledgement'
    );
  }

  return { clubNotification, senderAcknowledgement };
}

/**
 * Dispatches club notification and optional sender acknowledgement for a stored general/sponsor inquiry.
 * Never throws; failures are logged safely without dropping the persisted submission.
 */
export async function notifyNewInquirySubmission(
  payload: InquirySubmissionNotificationPayload,
  options: NotificationDispatchOptions = {}
): Promise<NotificationDispatchSummary> {
  const clubEmail = options.clubEmail?.trim() || getClubNotificationEmail();
  const shouldAck = options.sendAcknowledgement ?? isSenderAcknowledgementEnabled();

  const clubNotification = await dispatchSafe(
    buildInquiryClubNotificationEmail(payload, clubEmail),
    'inquiry',
    payload.inquiryId,
    'club_notification'
  );

  let senderAcknowledgement: EmailSendResult | null = null;
  if (shouldAck && payload.senderEmail?.trim()) {
    senderAcknowledgement = await dispatchSafe(
      buildInquiryAcknowledgementEmail(payload),
      'inquiry',
      payload.inquiryId,
      'sender_acknowledgement'
    );
  }

  return { clubNotification, senderAcknowledgement };
}
