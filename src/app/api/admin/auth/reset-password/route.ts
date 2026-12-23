import { NextResponse } from 'next/server.js';
import { reserveLoginAttempt } from '../../../../../lib/auth/login-rate-limit.ts';
import {
  confirmPasswordReset,
  hashResetToken,
} from '../../../../../lib/auth/password-reset.ts';
import { createSafeErrorResponse } from '../../../../../lib/security/safe-error.ts';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
  Pragma: 'no-cache',
  'Referrer-Policy': 'no-referrer',
};

/**
 * API Route: POST /api/admin/auth/reset-password
 * Atomically verifies single-use reset token, updates password, and revokes all user sessions.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const rawToken = typeof body?.token === 'string' ? body.token.trim() : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
    const confirmPassword =
      typeof body?.confirmPassword === 'string' ? body.confirmPassword : undefined;

    if (!rawToken) {
      return NextResponse.json(
        { success: false, error: 'Reset token is required.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return NextResponse.json(
        { success: false, error: 'Passwords do not match.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    // Rate-limit reset confirmation attempts by trusted IP + hashed token prefix
    const tokenKey = `pwd-reset:${hashResetToken(rawToken).slice(0, 16)}`;
    const rateCheck = reserveLoginAttempt(request, tokenKey, {
      endpoint: '/api/admin/auth/reset-password',
    });
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: 'Too many password reset attempts. Please wait a few minutes and try again.',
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

    const result = await confirmPasswordReset(rawToken, newPassword);
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.message },
        { status: result.statusCode, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: result.message,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Unable to complete password reset at this time.',
      trackingPrefix: 'API /api/admin/auth/reset-password',
    });
  }
}
