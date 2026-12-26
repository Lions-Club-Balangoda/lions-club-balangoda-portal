import { NextResponse, type NextRequest } from 'next/server.js';
import { verifyCsrfRequest } from './lib/security/csrf.ts';
import { getSecurityHeaders } from './lib/security/headers.ts';

/**
 * Global Edge Security Middleware (SEC-01, SEC-03, SEC-05)
 *
 * Enforces:
 * 1. Anti-CSRF verification on all state-changing requests (POST, PUT, PATCH, DELETE).
 * 2. Origin and Sec-Fetch-Site validation.
 * 3. Security response headers (CSP, HSTS, frame protections, nosniff, referrer policy).
 */
function shouldEnforceHttpsRedirect(request: NextRequest): boolean {
  const enforceHttps =
    process.env.NODE_ENV === 'production' ||
    process.env.APP_ENV === 'staging' ||
    process.env.ENFORCE_HTTPS === 'true';
  if (!enforceHttps) return false;

  const hostname = request.nextUrl.hostname;
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return false;
  }

  // Only trust x-forwarded-proto when TRUST_PROXY=true is explicitly configured
  const forwardedProto =
    process.env.TRUST_PROXY === 'true'
      ? request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase()
      : null;

  if (forwardedProto) {
    return forwardedProto === 'http';
  }

  return request.nextUrl.protocol === 'http:';
}

export function middleware(request: NextRequest) {
  // 0. Enforce HTTPS in staging and production when configured
  if (shouldEnforceHttpsRedirect(request)) {
    const httpsUrl = request.nextUrl.clone();
    httpsUrl.protocol = 'https:';
    return NextResponse.redirect(httpsUrl, 308);
  }

  // 1. Anti-CSRF check for state-changing HTTP requests
  const csrfResult = verifyCsrfRequest(request);
  if (!csrfResult.valid) {
    return NextResponse.json(
      {
        success: false,
        error: csrfResult.reason || 'CSRF verification failed: Request blocked.',
      },
      {
        status: csrfResult.statusCode || 403,
      }
    );
  }

  // 2. Admin Route Protection & Authentication Redirection (LBW-43 AC-3, LBW-60 public recovery routes)
  const { pathname } = request.nextUrl;
  const isPublicAdminAuthRoute =
    pathname.startsWith('/admin/login') ||
    pathname.startsWith('/admin/forgot-password') ||
    pathname.startsWith('/admin/reset-password');

  if (pathname.startsWith('/admin') && !isPublicAdminAuthRoute) {
    const sessionCookie =
      request.cookies.get('lions_session_token')?.value ||
      request.cookies.get('session_token')?.value ||
      request.cookies.get('lbw_session')?.value;

    const authHeader = request.headers.get('authorization');
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    const token = sessionCookie || bearerToken;
    let hasValidToken = false;

    if (token && typeof token === 'string' && token.includes('.')) {
      const parts = token.split('.');
      if (parts.length === 3 && parts[2].length > 0) {
        try {
          let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
          while (base64.length % 4) {
            base64 += '=';
          }
          const payloadJson = atob(base64);
          const payload = JSON.parse(payloadJson);
          const now = Math.floor(Date.now() / 1000);
          if (payload && payload.sub && (!payload.exp || payload.exp > now)) {
            hasValidToken = true;
          }
        } catch {
          hasValidToken = false;
        }
      }
    }

    if (!hasValidToken) {
      const loginUrl = new URL('/admin/login', request.url);
      loginUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // 3. Proceed with request processing
  const response = NextResponse.next();

  // 4. Attach standard security headers
  const securityHeaders = getSecurityHeaders();
  for (const header of securityHeaders) {
    response.headers.set(header.key, header.value);
  }

  // Extra no-store and no-referrer protection for password recovery routes (LBW-60)
  if (
    pathname.startsWith('/admin/forgot-password') ||
    pathname.startsWith('/admin/reset-password') ||
    pathname.startsWith('/api/admin/auth/forgot-password') ||
    pathname.startsWith('/api/admin/auth/reset-password')
  ) {
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Referrer-Policy', 'no-referrer');
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Apply middleware to all request paths except:
     * - _next/static (static client bundles)
     * - _next/image (image optimization files)
     * - favicon.ico (metadata icon)
     */
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
