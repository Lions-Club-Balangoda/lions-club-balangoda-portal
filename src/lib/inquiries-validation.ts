/**
 * src/lib/inquiries-validation.ts
 * Server-Side Input Sanitization and Field Validation for General Inquiries
 *
 * Story: LBW-52 (General inquiry & sponsorship intake form)
 * Security Standards: SEC-02 (Input Validation & Sanitization), SEC-01 (Privacy)
 *
 * Documented field limits aligned with general_inquiries schema:
 * - senderName: 2-150 characters (VARCHAR(150) NOT NULL)
 * - senderEmail: max 255 characters, normalized lowercase (VARCHAR(255) NOT NULL)
 * - contactNumber: optional; when provided, 7-25 format chars up to max 50 (VARCHAR(50) NULL)
 * - organizationName: optional; max 150 characters (VARCHAR(150) NULL)
 * - inquiryType: enum ('GENERAL', 'SPONSORSHIP', 'PARTNERSHIP', 'DONATION', 'FEEDBACK')
 * - subject: optional; max 255 characters (VARCHAR(255) NOT NULL with server default)
 * - messageContent: required; max 5,000 characters (database column is TEXT NOT NULL;
 *   upper bound prevents oversized payload abuse while allowing detailed sponsor proposals)
 */

import { INQUIRY_TYPES, type InquiryType, type InquiryValidationResult } from '../types/inquiry.ts';

// 32 KB ceiling allows a 5,000-char UTF-8 message + optional metadata while preventing oversized payloads
export const MAX_INQUIRY_REQUEST_BYTES = 32 * 1024;

export const MIN_SENDER_NAME_LENGTH = 2;
export const MAX_SENDER_NAME_LENGTH = 150;
export const MAX_SENDER_EMAIL_LENGTH = 255;
export const MIN_PHONE_DIGITS = 7;
export const MAX_PHONE_DIGITS = 15;
export const MAX_CONTACT_NUMBER_LENGTH = 50;
export const MAX_ORGANIZATION_NAME_LENGTH = 150;
export const MAX_SUBJECT_LENGTH = 255;
export const MAX_MESSAGE_LENGTH = 5000;

// RFC 5322 compliant email regex matching volunteers-validation.ts
const RFC_5322_EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

// Allowed phone characters plus separate 7-15 digit count validation to reject punctuation-only strings
const PHONE_REGEX = /^[+0-9\s\-()]{7,25}$/;

const PROTECTED_INQUIRY_FIELDS = new Set([
  'status',
  'assigned_to',
  'assignedTo',
  'internal_notes',
  'internalNotes',
  'resolved_at',
  'resolvedAt',
  'inquiry_id',
  'inquiryId',
  'submitted_at',
  'submittedAt',
  'updated_at',
  'updatedAt',
]);

const PROTOTYPE_POLLUTION_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const HONEYPOT_FIELDS = ['website', 'honeypot', 'companyWebsite'] as const;

const DEFAULT_SUBJECTS_BY_TYPE: Record<InquiryType, string> = {
  GENERAL: 'General Inquiry',
  SPONSORSHIP: 'Sponsorship Inquiry',
  PARTNERSHIP: 'Partnership Inquiry',
  DONATION: 'Donation Inquiry',
  FEEDBACK: 'Feedback Inquiry',
};

const EMPTY_SANITIZED_DATA: InquiryValidationResult['sanitizedData'] = {
  senderName: '',
  senderEmail: '',
  contactNumber: null,
  organizationName: null,
  inquiryType: 'GENERAL',
  subject: '',
  messageContent: '',
};

/**
 * Generates a safe default subject derived from a validated inquiry type.
 */
export function getDefaultInquirySubject(inquiryType: InquiryType): string {
  return DEFAULT_SUBJECTS_BY_TYPE[inquiryType] || DEFAULT_SUBJECTS_BY_TYPE.GENERAL;
}

/**
 * Sanitizes plain text input by stripping scripts, styles, HTML tags, dangerous schemes,
 * inline event attributes, and control characters while keeping normal punctuation intact.
 */
export function sanitizePlainText(val: string): string {
  if (typeof val !== 'string') return '';

  return val
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<(script|style)\b[^>]*$/gi, '')
    .replace(/<\/?[^>]+>/g, '')
    .replace(/(?:javascript|vbscript):/gi, '')
    .replace(/data:\s*text\/html/gi, '')
    .replace(/\bon\w+\s*=/gi, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  if (!val || typeof val !== 'object' || Array.isArray(val)) {
    return false;
  }
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

function buildFailure(errors: Record<string, string>, isSpam?: boolean): InquiryValidationResult {
  return {
    isValid: false,
    ...(isSpam ? { isSpam: true } : {}),
    errors,
    sanitizedData: { ...EMPTY_SANITIZED_DATA },
  };
}

/**
 * Validates and sanitizes a public general or sponsorship inquiry payload.
 */
export function validateInquiryInput(raw: unknown): InquiryValidationResult {
  if (!isPlainObject(raw)) {
    return buildFailure({ form: 'Invalid request body. Inquiry form data is required.' });
  }

  const ownKeys = Object.getOwnPropertyNames(raw);
  for (const key of ownKeys) {
    if (PROTOTYPE_POLLUTION_KEYS.has(key)) {
      return buildFailure({ form: 'Invalid request payload.' });
    }
  }

  const errors: Record<string, string> = {};

  // Reject attempts to supply protected system-managed fields
  for (const key of ownKeys) {
    if (PROTECTED_INQUIRY_FIELDS.has(key) && raw[key] !== undefined) {
      errors[key] = 'System-managed fields cannot be supplied in public inquiry submissions.';
    }
  }

  // Honeypot spam check: silently fail validation without persisting submission
  for (const hpField of HONEYPOT_FIELDS) {
    if (
      Object.prototype.hasOwnProperty.call(raw, hpField) &&
      raw[hpField] !== undefined &&
      raw[hpField] !== null
    ) {
      const hpValue = raw[hpField];
      if (typeof hpValue !== 'string' || hpValue.trim().length > 0) {
        return buildFailure(
          { form: 'Unable to submit your inquiry right now. Please try again.' },
          true
        );
      }
    }
  }

  // 1. Sender Name (Required, 2-150 chars)
  let senderName = '';
  if (raw.senderName === undefined || raw.senderName === null) {
    errors.senderName = 'Name is required.';
  } else if (typeof raw.senderName !== 'string') {
    errors.senderName = 'Name must be a valid text value.';
  } else {
    senderName = sanitizePlainText(raw.senderName);
    if (!senderName) {
      errors.senderName = 'Name is required.';
    } else if (senderName.length < MIN_SENDER_NAME_LENGTH) {
      errors.senderName = `Name must be at least ${MIN_SENDER_NAME_LENGTH} characters.`;
    } else if (senderName.length > MAX_SENDER_NAME_LENGTH) {
      errors.senderName = `Name cannot exceed ${MAX_SENDER_NAME_LENGTH} characters.`;
    }
  }

  // 2. Sender Email (Required, normalized lowercase, RFC 5322 format, max 255 chars)
  let senderEmail = '';
  if (raw.senderEmail === undefined || raw.senderEmail === null) {
    errors.senderEmail = 'Email address is required.';
  } else if (typeof raw.senderEmail !== 'string') {
    errors.senderEmail = 'Email address must be a valid text value.';
  } else {
    senderEmail = sanitizePlainText(raw.senderEmail).toLowerCase();
    if (!senderEmail) {
      errors.senderEmail = 'Email address is required.';
    } else if (senderEmail.length > MAX_SENDER_EMAIL_LENGTH) {
      errors.senderEmail = `Email address cannot exceed ${MAX_SENDER_EMAIL_LENGTH} characters.`;
    } else if (!RFC_5322_EMAIL_REGEX.test(senderEmail)) {
      errors.senderEmail = 'Please enter a valid email address (e.g. name@example.com).';
    }
  }

  // 3. Contact Number (Optional, validated when provided, 7-15 digits, max 50 chars)
  let contactNumber: string | null = null;
  if (raw.contactNumber !== undefined && raw.contactNumber !== null) {
    if (typeof raw.contactNumber !== 'string') {
      errors.contactNumber = 'Phone number must be a valid text value.';
    } else {
      const cleanedPhone = sanitizePlainText(raw.contactNumber);
      if (cleanedPhone.length > 0) {
        const digitCount = cleanedPhone.replace(/\D/g, '').length;
        if (cleanedPhone.length > MAX_CONTACT_NUMBER_LENGTH) {
          errors.contactNumber = `Phone number cannot exceed ${MAX_CONTACT_NUMBER_LENGTH} characters.`;
        } else if (
          !PHONE_REGEX.test(cleanedPhone) ||
          digitCount < MIN_PHONE_DIGITS ||
          digitCount > MAX_PHONE_DIGITS
        ) {
          errors.contactNumber =
            'Please enter a valid phone number containing 7 to 15 digits (e.g. +94 77 123 4567).';
        } else {
          contactNumber = cleanedPhone;
        }
      }
    }
  }

  // 4. Organization Name (Optional, max 150 chars)
  let organizationName: string | null = null;
  if (raw.organizationName !== undefined && raw.organizationName !== null) {
    if (typeof raw.organizationName !== 'string') {
      errors.organizationName = 'Organization name must be a valid text value.';
    } else {
      const cleanedOrg = sanitizePlainText(raw.organizationName);
      if (cleanedOrg.length > 0) {
        if (cleanedOrg.length > MAX_ORGANIZATION_NAME_LENGTH) {
          errors.organizationName = `Organization name cannot exceed ${MAX_ORGANIZATION_NAME_LENGTH} characters.`;
        } else {
          organizationName = cleanedOrg;
        }
      }
    }
  }

  // 5. Inquiry Type (Required, allowed enum values only)
  let inquiryType: InquiryType = 'GENERAL';
  let hasValidInquiryType = false;
  if (raw.inquiryType === undefined || raw.inquiryType === null) {
    errors.inquiryType = 'Please select an inquiry type.';
  } else if (typeof raw.inquiryType !== 'string') {
    errors.inquiryType = 'Inquiry type must be a valid selection.';
  } else {
    const normalizedType = sanitizePlainText(raw.inquiryType).toUpperCase();
    if (!normalizedType) {
      errors.inquiryType = 'Please select an inquiry type.';
    } else if (!INQUIRY_TYPES.includes(normalizedType as InquiryType)) {
      errors.inquiryType = `Invalid inquiry type. Allowed values: ${INQUIRY_TYPES.join(', ')}.`;
    } else {
      inquiryType = normalizedType as InquiryType;
      hasValidInquiryType = true;
    }
  }

  // 6. Subject (Optional; defaults safely from inquiry type, max 255 chars)
  let subject = hasValidInquiryType ? getDefaultInquirySubject(inquiryType) : 'General Inquiry';
  if (raw.subject !== undefined && raw.subject !== null) {
    if (typeof raw.subject !== 'string') {
      errors.subject = 'Subject must be a valid text value.';
    } else {
      const cleanedSubject = sanitizePlainText(raw.subject);
      if (cleanedSubject.length > MAX_SUBJECT_LENGTH) {
        errors.subject = `Subject cannot exceed ${MAX_SUBJECT_LENGTH} characters.`;
      } else if (cleanedSubject.length > 0) {
        subject = cleanedSubject;
      }
    }
  }

  // 7. Message Content (Required, max 5000 chars)
  let messageContent = '';
  if (raw.messageContent === undefined || raw.messageContent === null) {
    errors.messageContent = 'Message is required.';
  } else if (typeof raw.messageContent !== 'string') {
    errors.messageContent = 'Message must be a valid text value.';
  } else {
    messageContent = sanitizePlainText(raw.messageContent);
    if (!messageContent) {
      errors.messageContent = 'Message is required.';
    } else if (messageContent.length > MAX_MESSAGE_LENGTH) {
      errors.messageContent = `Message cannot exceed ${MAX_MESSAGE_LENGTH.toLocaleString('en-US')} characters.`;
    }
  }

  const isValid = Object.keys(errors).length === 0;

  return {
    isValid,
    errors,
    sanitizedData: {
      senderName,
      senderEmail,
      contactNumber,
      organizationName,
      inquiryType,
      subject,
      messageContent,
    },
  };
}
