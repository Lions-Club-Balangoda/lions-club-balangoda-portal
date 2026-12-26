/**
 * src/app/api/admin/submissions/volunteers/route.ts
 * Protected Volunteer Submissions Review Endpoint for Club Officers
 *
 * Story: LBW-51 (AC6: Personal data readable only by authorized administrators via CMS)
 * Security Standard: SEC-01 (Data Privacy), SEC-04 (Access Control)
 */

import { NextResponse } from 'next/server.js';
import { requirePermission } from '../../../../../lib/auth/guards.ts';
import { getVolunteerApplications } from '../../../../../lib/volunteers-repository.ts';

export async function GET(request: Request) {
  // AC6: Enforce server-side authorization (VOLUNTEERS:READ)
  const auth = await requirePermission(request, 'VOLUNTEERS', 'READ');
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  let limit = 50;
  let offset = 0;

  if (request && 'url' in request && request.url) {
    const url = new URL(request.url);
    const rawLimit = Number.parseInt(url.searchParams.get('limit') || '', 10);
    const rawOffset = Number.parseInt(url.searchParams.get('offset') || '', 10);
    if (Number.isFinite(rawLimit) && rawLimit > 0) {
      limit = Math.min(rawLimit, 100);
    }
    if (Number.isFinite(rawOffset) && rawOffset >= 0) {
      offset = rawOffset;
    }
  }

  const applications = getVolunteerApplications(limit, offset);

  return NextResponse.json({
    success: true,
    count: applications.length,
    limit,
    offset,
    data: applications,
  });
}
