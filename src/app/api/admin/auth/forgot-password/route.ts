import { NextResponse } from 'next/server.js';
import { reserveLoginAttempt } from '../../../../../lib/auth/login-rate-limit.ts';
import {
  GENERIC_FORGOT_PASSWORD_MESSAGE,
  requestPasswordReset,
} from '../../../../../lib/auth/password-reset.ts';
import { createSafeErrorResponse } from '../../../../../lib/security/safe-error.ts';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
  Pragma: 'no-cache',
  'Referrer-Policy': 'no-referrer',
};

/**
 * API Route: POST /api/admin/auth/forgot-password
 * Initiates administrator password recovery with rate limiting and generic non-enumerating responses.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const rawEmail = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';

    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please enter a valid officer email address.',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    // Rate-limit password recovery requests by trusted IP + email bucket
    const rateCheck = reserveLoginAttempt(request, `pwd-forgot:${rawEmail}`, {
      endpoint: '/api/admin/auth/forgot-password',
    });
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: 'Too many password reset requests. Please wait a few minutes and try again.',
        },
        {
          status: 429,
          headers: {
            ...NO_STORE_HEADERS,
            'Retry-After': String(rateCheck.retryAfterSeconds),
          },
        }
      );
    }

    await requestPasswordReset(rawEmail);

    return NextResponse.json(
      {
        success: true,
        message: GENERIC_FORGOT_PASSWORD_MESSAGE,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Unable to process password reset request at this time.',
      trackingPrefix: 'API /api/admin/auth/forgot-password',
    });
  }
}
