/**
 * src/lib/inquiries-client.ts
 * Client-side submission, CSRF header resolution, and safe error-mapping helpers for InquiryForm.
 *
 * Story: LBW-52 (Phase 3 - Public Contact & Inquiry Form)
 */

import { validateInquiryInput } from './inquiries-validation.ts';

export const INQUIRY_CSRF_COOKIE_NAME = 'lions_csrf_token';

const KNOWN_FIELD_ERROR_KEYS = new Set([
  'senderName',
  'senderEmail',
  'contactNumber',
  'organizationName',
  'inquiryType',
  'subject',
  'messageContent',
]);

export interface InquiryFormFields {
  senderName: string;
  senderEmail: string;
  contactNumber: string;
  organizationName: string;
  inquiryType: string;
  subject: string;
  messageContent: string;
  website: string;
}

export interface SubmitInquiryOutcome {
  ok: boolean;
  inquiryId: string | null;
  message: string;
  fieldErrors: Record<string, string>;
  generalError: string | null;
}

/**
 * Reads an active CSRF token cookie if present in the browser (e.g. authenticated sessions)
 * so global CSRF verification stays satisfied on POST /api/inquiries.
 */
export function readCsrfTokenFromCookie(cookieString?: string): string | null {
  const source =
    cookieString !== undefined
      ? cookieString
      : typeof document !== 'undefined'
        ? document.cookie
        : '';

  if (!source) return null;

  for (const part of source.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const name = trimmed.slice(0, eqIndex).trim();
    if (name === INQUIRY_CSRF_COOKIE_NAME) {
      try {
        return decodeURIComponent(trimmed.slice(eqIndex + 1).trim());
      } catch {
        return trimmed.slice(eqIndex + 1).trim();
      }
    }
  }

  return null;
}

/**
 * Filters server/validation error maps to known public form fields only.
 */
export function extractSafeFieldErrors(rawErrors: unknown): Record<string, string> {
  if (!rawErrors || typeof rawErrors !== 'object' || Array.isArray(rawErrors)) {
    return {};
  }

  const mapped: Record<string, string> = {};
  for (const [key, val] of Object.entries(rawErrors as Record<string, unknown>)) {
    if (KNOWN_FIELD_ERROR_KEYS.has(key) && typeof val === 'string' && val.trim().length > 0) {
      mapped[key] = val;
    }
  }
  return mapped;
}

/**
 * Maps HTTP failure status codes to safe, non-technical client-facing feedback.
 */
export function resolveSafeHttpErrorMessage(status: number, serverMessage?: unknown): string {
  const safeServerMsg =
    typeof serverMessage === 'string' && serverMessage.trim().length > 0
      ? serverMessage.trim()
      : null;

  switch (status) {
    case 400:
      return safeServerMsg || 'Please review the highlighted fields and try again.';
    case 403:
      return 'Your submission could not be verified by our security check. Please refresh the page and try again.';
    case 413:
      return 'Your submission exceeds the maximum allowed size. Please shorten your message and try again.';
    case 429:
      return (
        safeServerMsg ||
        'A matching inquiry was submitted moments ago. Please wait a few minutes before resending.'
      );
    default:
      if (status >= 500) {
        return 'We could not save your inquiry due to a temporary server issue. Please try again later.';
      }
      return 'Unable to submit your inquiry right now. Please try again.';
  }
}

/**
 * Validates form fields and executes POST /api/inquiries using the exact Phase 2 API contract.
 */
export async function submitInquiryRequest(
  fields: InquiryFormFields,
  options: {
    fetchImpl?: typeof fetch;
    cookieString?: string;
  } = {}
): Promise<SubmitInquiryOutcome> {
  const validationPayload = {
    senderName: fields.senderName,
    senderEmail: fields.senderEmail,
    contactNumber: fields.contactNumber.trim() ? fields.contactNumber : undefined,
    organizationName: fields.organizationName.trim() ? fields.organizationName : undefined,
    inquiryType: fields.inquiryType,
    subject: fields.subject.trim() ? fields.subject : undefined,
    messageContent: fields.messageContent,
    website: fields.website,
  };

  const clientValidation = validateInquiryInput(validationPayload);
  if (!clientValidation.isValid) {
    return {
      ok: false,
      inquiryId: null,
      message: '',
      fieldErrors: extractSafeFieldErrors(clientValidation.errors),
      generalError: clientValidation.errors.form || null,
    };
  }

  const fetchFn = options.fetchImpl ?? fetch;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const csrfToken = readCsrfTokenFromCookie(options.cookieString);
  if (csrfToken) {
    headers['x-csrf-token'] = csrfToken;
  }

  try {
    const res = await fetchFn('/api/inquiries', {
      method: 'POST',
      headers,
      credentials: 'same-origin',
      body: JSON.stringify({
        senderName: clientValidation.sanitizedData.senderName,
        senderEmail: clientValidation.sanitizedData.senderEmail,
        contactNumber: clientValidation.sanitizedData.contactNumber ?? undefined,
        organizationName: clientValidation.sanitizedData.organizationName ?? undefined,
        inquiryType: clientValidation.sanitizedData.inquiryType,
        subject: fields.subject.trim() ? clientValidation.sanitizedData.subject : undefined,
        messageContent: clientValidation.sanitizedData.messageContent,
        website: fields.website,
      }),
    });

    let data: Record<string, unknown> | null = null;
    try {
      const parsed = await res.json();
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        data = parsed as Record<string, unknown>;
      }
    } catch {
      data = null;
    }

    if (!res.ok || !data || data.success !== true) {
      if (res.status === 400 && data?.errors) {
        const parsedFieldErrors = extractSafeFieldErrors(data.errors);
        if (Object.keys(parsedFieldErrors).length > 0) {
          return {
            ok: false,
            inquiryId: null,
            message: '',
            fieldErrors: parsedFieldErrors,
            generalError: null,
          };
        }
      }

      return {
        ok: false,
        inquiryId: null,
        message: '',
        fieldErrors: {},
        generalError: resolveSafeHttpErrorMessage(res.status, data?.message),
      };
    }

    return {
      ok: true,
      inquiryId: typeof data.inquiryId === 'string' ? data.inquiryId : null,
      message:
        typeof data.message === 'string' && data.message.trim().length > 0
          ? data.message
          : 'Your inquiry has been received by the Lions Club of Balangoda.',
      fieldErrors: {},
      generalError: null,
    };
  } catch {
    return {
      ok: false,
      inquiryId: null,
      message: '',
      fieldErrors: {},
      generalError:
        'Network connection issue. Please check your internet connection and try again.',
    };
  }
}
