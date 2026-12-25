/**
 * src/app/api/inquiries/route.ts
 * Public General Inquiry & Sponsorship Intake API Endpoint
 *
 * Story: LBW-52 (General inquiry & sponsorship intake form)
 * Security Standards: SEC-01 (Privacy Protection), SEC-02 (Validation & Safe Errors), SEC-05 (CSRF via middleware)
 */

import { NextResponse } from 'next/server.js';
import {
  MAX_INQUIRY_REQUEST_BYTES,
  validateInquiryInput,
} from '../../../lib/inquiries-validation.ts';
import { saveGeneralInquiry } from '../../../lib/inquiries-repository.ts';
import { createSafeErrorResponse } from '../../../lib/security/safe-error.ts';
import { notifyNewInquirySubmission } from '../../../lib/submission-notifications.ts';

const PRIVATE_NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
};

interface BoundedBodyResult {
  tooLarge: boolean;
  rawBody: string;
}

/**
 * Incrementally reads a UTF-8 request body up to maxBytes, cancelling the stream
 * immediately if cumulative bytes exceed the configured limit.
 */
async function readBoundedUtf8Body(request: Request, maxBytes: number): Promise<BoundedBodyResult> {
  if (!request.body) {
    return { tooLarge: false, rawBody: '' };
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: false });
  let totalBytes = 0;
  let rawBody = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }

      if (value && value.byteLength > 0) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel('Request payload exceeds maximum allowed size.').catch(() => {});
          return { tooLarge: true, rawBody: '' };
        }
        rawBody += decoder.decode(value, { stream: true });
      }
    }

    rawBody += decoder.decode();
    return { tooLarge: false, rawBody };
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Reader lock already released or stream errored/cancelled
    }
  }
}

/**
 * Allows anonymous community members and sponsors to submit a general inquiry.
 */
export async function POST(request: Request) {
  try {
    const contentLengthHeader = request.headers.get('content-length');
    if (contentLengthHeader !== null) {
      const declaredBytes = Number(contentLengthHeader);
      if (Number.isFinite(declaredBytes) && declaredBytes > MAX_INQUIRY_REQUEST_BYTES) {
        return NextResponse.json(
          {
            success: false,
            error: 'PayloadTooLarge',
            message: 'Request payload exceeds the maximum allowed size.',
          },
          { status: 413, headers: PRIVATE_NO_STORE_HEADERS }
        );
      }
    }

    const bodyResult = await readBoundedUtf8Body(request, MAX_INQUIRY_REQUEST_BYTES);
    if (bodyResult.tooLarge) {
      return NextResponse.json(
        {
          success: false,
          error: 'PayloadTooLarge',
          message: 'Request payload exceeds the maximum allowed size.',
        },
        { status: 413, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const rawBody = bodyResult.rawBody;

    if (!rawBody.trim()) {
      return NextResponse.json(
        {
          success: false,
          error: 'ValidationError',
          message: 'Invalid request body. Inquiry form data is required.',
          errors: { form: 'Invalid request body. Inquiry form data is required.' },
        },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: 'InvalidJson',
          message: 'Malformed JSON request body. Please check your submission and try again.',
          errors: { form: 'Malformed JSON request body.' },
        },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const validation = validateInquiryInput(parsedBody);
    if (!validation.isValid) {
      if (validation.isSpam) {
        return NextResponse.json(
          {
            success: false,
            error: 'ValidationError',
            message:
              validation.errors.form ||
              'Unable to submit your inquiry right now. Please try again.',
          },
          { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
        );
      }

      return NextResponse.json(
        {
          success: false,
          error: 'ValidationError',
          message: 'Please review and correct the errors below.',
          errors: validation.errors,
        },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const result = saveGeneralInquiry(validation.sanitizedData);

    if (result.isDuplicate) {
      return NextResponse.json(
        {
          success: false,
          duplicate: true,
          error: 'DuplicateSubmission',
          message: result.message,
        },
        { status: 429, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    if (result.isBusy || !result.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'ServiceUnavailable',
          message:
            result.message || 'Our inquiry service is temporarily busy. Please try again soon.',
        },
        { status: 503, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    await notifyNewInquirySubmission({
      inquiryId: result.inquiryId!,
      ...validation.sanitizedData,
    });

    return NextResponse.json(
      {
        success: true,
        message: result.message,
        inquiryId: result.inquiryId,
      },
      { status: 201, headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (err) {
    const response = createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage:
        'An unexpected error occurred while saving your inquiry. Please try again later.',
      trackingPrefix: 'API /api/inquiries POST',
      isProduction: true,
    });
    response.headers.set('Cache-Control', PRIVATE_NO_STORE_HEADERS['Cache-Control']);
    response.headers.set(
      'X-Content-Type-Options',
      PRIVATE_NO_STORE_HEADERS['X-Content-Type-Options']
    );
    return response;
  }
}

/**
 * Blocks public enumeration of submitted inquiry records (LBW-52 AC-6, SEC-01).
 */
export async function GET() {
  return NextResponse.json(
    {
      success: false,
      error: 'MethodNotAllowed',
      message:
        'Public retrieval of inquiry submissions is not permitted. Submissions are accessible only to authorized administrators.',
    },
    { status: 405, headers: PRIVATE_NO_STORE_HEADERS }
  );
}
