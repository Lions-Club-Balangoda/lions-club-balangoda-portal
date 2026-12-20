import { NextResponse, type NextRequest } from 'next/server.js';
import {
  extractTokenFromRequest,
  revokeSessionToken,
  SESSION_COOKIE_NAME,
} from '../../../../lib/auth/session.ts';

/**
 * API Route: POST /api/auth/logout
 * Handles officer logout, revokes session token server-side, and clears cookies.
 */
export async function POST(request?: Request | NextRequest) {
  const token = extractTokenFromRequest(request);
  revokeSessionToken(token);

  const response = NextResponse.json(
    {
      success: true,
      message: 'You have been securely signed out.',
    },
    { status: 200 }
  );

  response.cookies.delete(SESSION_COOKIE_NAME);
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    secure:
      process.env.NODE_ENV === 'production' ||
      process.env.APP_ENV === 'staging' ||
      process.env.ENFORCE_HTTPS === 'true',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    expires: new Date(0),
  });

  return response;
}
