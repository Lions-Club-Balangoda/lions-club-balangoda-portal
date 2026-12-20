/**
 * src/app/api/admin/auth/logout/route.ts
 * Admin CMS Logout Route Handler
 *
 * Workflow: WF-AUTH-03 (Admin Logout, LBW-38)
 */

import { NextResponse } from 'next/server.js';
import {
  extractTokenFromRequest,
  revokeSessionToken,
  SESSION_COOKIE_NAME,
} from '../../../../../lib/auth/session.ts';

export async function POST(request?: Request) {
  const token = extractTokenFromRequest(request);
  revokeSessionToken(token);

  const response = NextResponse.json({
    success: true,
    message: 'You have safely signed out.',
  });

  // Clear HTTP-only session cookie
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
