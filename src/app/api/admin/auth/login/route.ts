/**
 * src/app/api/admin/auth/login/route.ts
 * Admin CMS Login Route Handler
 *
 * Workflow: WF-AUTH-01 (Admin Login & Session Initialization)
 * Security Standard: SEC-01, SEC-04, LBW-38
 */

import { NextResponse } from 'next/server.js';
import {
  authenticateUser,
  DEFAULT_SESSION_EXPIRY_SECONDS,
  SESSION_COOKIE_NAME,
  signSessionToken,
} from '../../../../../lib/auth/session.ts';
import { createDefensiveAuthResponse, getAuthSecret } from '../../../../../lib/auth/guards.ts';
import { verifyPassword } from '../../../../../lib/auth/password.ts';
import {
  clearAccountLoginFailures,
  reserveLoginAttempt,
} from '../../../../../lib/auth/login-rate-limit.ts';
import type { AuthUser } from '../../../../../types/rbac.ts';

// Isolated development-only fixture accounts (NEVER active in staging or production)
const DEV_ONLY_MOCK_USERS: Array<AuthUser & { passwordHash: string; isActive: boolean }> = [
  {
    userId: 'usr_admin_001',
    username: 'admin',
    email: 'admin@balangodalions.org',
    fullName: 'Club Administrator',
    role: 'ADMIN',
    // bcrypt hash of "lion123456" (cost 12)
    passwordHash: '$2a$12$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
    isActive: true,
  },
];

function isDevMockAuthAllowed(): boolean {
  return (
    process.env.NODE_ENV !== 'production' &&
    process.env.APP_ENV !== 'staging' &&
    process.env.ALLOW_DEV_MOCK_AUTH === 'true'
  );
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return createDefensiveAuthResponse(401, 'Invalid email or password.');
    }

    const { email, password } = body as Record<string, unknown>;
    if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
      return createDefensiveAuthResponse(401, 'Email and password are required.');
    }

    const normalizedEmail = email.trim().toLowerCase();

    // 1. Atomically reserve login attempt BEFORE expensive bcrypt verification (prevents concurrent bypass)
    const rateCheck = reserveLoginAttempt(request, normalizedEmail, {
      endpoint: '/api/admin/auth/login',
    });
    if (!rateCheck.allowed) {
      return rateCheck.response;
    }

    // 2. Authenticate via shared database-backed authentication logic
    const dbAuth = await authenticateUser(normalizedEmail, password);
    let authenticatedUser: AuthUser | null = dbAuth.success
      ? {
          userId: dbAuth.user.userId,
          username: dbAuth.user.username,
          email: dbAuth.user.email,
          fullName: dbAuth.user.fullName,
          role: dbAuth.user.role,
        }
      : null;
    let token: string | null = dbAuth.success ? dbAuth.token : null;

    // 3. Isolated dev-only fallback (strictly disabled in staging and production)
    if (!authenticatedUser && isDevMockAuthAllowed()) {
      const devUser = DEV_ONLY_MOCK_USERS.find(
        (u) => u.email.toLowerCase() === normalizedEmail && u.isActive
      );
      if (devUser && (await verifyPassword(password, devUser.passwordHash))) {
        authenticatedUser = {
          userId: devUser.userId,
          username: devUser.username,
          email: devUser.email,
          fullName: devUser.fullName,
          role: devUser.role,
        };
        token = signSessionToken(
          authenticatedUser,
          getAuthSecret(),
          DEFAULT_SESSION_EXPIRY_SECONDS
        );
      }
    }

    if (!authenticatedUser || !token) {
      return createDefensiveAuthResponse(401, 'Invalid email or password.');
    }

    clearAccountLoginFailures(normalizedEmail, request);

    const response = NextResponse.json({
      success: true,
      message: 'Authentication successful.',
      user: authenticatedUser,
    });

    const isSecureCookie =
      process.env.NODE_ENV === 'production' ||
      process.env.APP_ENV === 'staging' ||
      process.env.ENFORCE_HTTPS === 'true';

    // Set secure HTTP-only cookie
    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: isSecureCookie,
      sameSite: 'lax',
      path: '/',
      maxAge: DEFAULT_SESSION_EXPIRY_SECONDS,
    });

    return response;
  } catch {
    // Zero internal stack traces leaked (AC5)
    return createDefensiveAuthResponse(500);
  }
}
