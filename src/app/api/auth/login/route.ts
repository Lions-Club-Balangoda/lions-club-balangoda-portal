import { NextResponse, type NextRequest } from 'next/server.js';
import {
  authenticateUser,
  DEFAULT_SESSION_EXPIRY_SECONDS,
  SESSION_COOKIE_NAME,
} from '../../../../lib/auth/session.ts';
import {
  clearAccountLoginFailures,
  reserveLoginAttempt,
} from '../../../../lib/auth/login-rate-limit.ts';
import { createSafeErrorResponse } from '../../../../lib/security/safe-error.ts';

/**
 * API Route: POST /api/auth/login
 * Handles officer authentication into the CMS.
 *
 * Security Requirements:
 * - Failed-login rate limiting (per-account + per-trusted-IP) BEFORE bcrypt.
 * - Constant-time bcrypt password verification (SEC-04).
 * - Generic error messages to prevent username/account-status enumeration.
 * - Secure HTTP-only session cookie set upon successful authentication.
 */
export async function POST(request: Request | NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const rawIdentifier = body.identifier || body.email || body.username;
    const identifier = typeof rawIdentifier === 'string' ? rawIdentifier : '';
    const password = typeof body.password === 'string' ? body.password : '';

    // 1. Atomically reserve login attempt BEFORE expensive bcrypt verification (prevents concurrent bypass)
    const rateCheck = reserveLoginAttempt(request, identifier, {
      endpoint: '/api/auth/login',
    });
    if (!rateCheck.allowed) {
      return rateCheck.response;
    }

    // 2. Authenticate against database
    const authResult = await authenticateUser(identifier, password);

    if (!authResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: authResult.error,
        },
        { status: authResult.statusCode }
      );
    }

    clearAccountLoginFailures(identifier, request);

    const response = NextResponse.json(
      {
        success: true,
        user: authResult.user,
        token: authResult.token,
      },
      { status: 200 }
    );

    const isSecureCookie =
      process.env.NODE_ENV === 'production' ||
      process.env.APP_ENV === 'staging' ||
      process.env.ENFORCE_HTTPS === 'true';

    // Set secure HTTP-only session cookie
    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: authResult.token,
      httpOnly: true,
      secure: isSecureCookie,
      sameSite: 'lax',
      path: '/',
      maxAge: DEFAULT_SESSION_EXPIRY_SECONDS,
    });

    return response;
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Authentication service temporarily unavailable. Please try again.',
      trackingPrefix: 'API /api/auth/login',
    });
  }
}
