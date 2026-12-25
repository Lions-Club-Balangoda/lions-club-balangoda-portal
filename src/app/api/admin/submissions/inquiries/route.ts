/**
 * src/app/api/admin/submissions/inquiries/route.ts
 * Protected Admin Inquiry Submissions Retrieval Endpoint
 *
 * Story: LBW-52 (AC-6: Submissions visible only to authorized admins)
 * Blocks: LBW-62 (Admin submissions & inquiries dashboard)
 * Security Standards: SEC-01 (Privacy Protection), SEC-02 (Validation), SEC-04 (Access Control)
 */

import { NextResponse } from 'next/server.js';
import { authorizeRequest } from '../../../../../lib/auth/session.ts';
import {
  DEFAULT_INQUIRY_PAGE_LIMIT,
  MAX_INQUIRY_PAGE_LIMIT,
  getGeneralInquirySummaries,
} from '../../../../../lib/inquiries-repository.ts';
import { createSafeErrorResponse } from '../../../../../lib/security/safe-error.ts';
import {
  INQUIRY_STATUSES,
  INQUIRY_TYPES,
  type InquiryStatus,
  type InquiryType,
} from '../../../../../types/inquiry.ts';

const PRIVATE_NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, private',
  Pragma: 'no-cache',
  Expires: '0',
  'X-Content-Type-Options': 'nosniff',
};

function applyPrivateHeaders(response: NextResponse): NextResponse {
  for (const [key, value] of Object.entries(PRIVATE_NO_CACHE_HEADERS)) {
    response.headers.set(key, value);
  }
  return response;
}

/**
 * Lists general and sponsorship inquiries with validated filters and bounded pagination.
 * Strictly restricted to ADMIN role pending LBW-62 / EDITOR permission clarification.
 */
export async function GET(request: Request) {
  const auth = authorizeRequest(request, ['ADMIN']);
  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.statusCode, headers: PRIVATE_NO_CACHE_HEADERS }
    );
  }

  try {
    const errors: Record<string, string> = {};
    let statusFilter: InquiryStatus | 'ALL' = 'ALL';
    let typeFilter: InquiryType | 'ALL' = 'ALL';
    let limit = DEFAULT_INQUIRY_PAGE_LIMIT;
    let offset = 0;

    if (request && 'url' in request && request.url) {
      const url = new URL(request.url);
      const rawStatus = url.searchParams.get('status');
      const rawType = url.searchParams.get('type') ?? url.searchParams.get('inquiryType');
      const rawLimit = url.searchParams.get('limit');
      const rawOffset = url.searchParams.get('offset');

      if (rawStatus !== null && rawStatus.trim() !== '') {
        const normalizedStatus = rawStatus.trim().toUpperCase();
        if (normalizedStatus === 'ALL') {
          statusFilter = 'ALL';
        } else if (INQUIRY_STATUSES.includes(normalizedStatus as InquiryStatus)) {
          statusFilter = normalizedStatus as InquiryStatus;
        } else {
          errors.status = `Invalid status filter. Allowed values: ALL, ${INQUIRY_STATUSES.join(', ')}.`;
        }
      }

      if (rawType !== null && rawType.trim() !== '') {
        const normalizedType = rawType.trim().toUpperCase();
        if (normalizedType === 'ALL') {
          typeFilter = 'ALL';
        } else if (INQUIRY_TYPES.includes(normalizedType as InquiryType)) {
          typeFilter = normalizedType as InquiryType;
        } else {
          errors.type = `Invalid inquiry type filter. Allowed values: ALL, ${INQUIRY_TYPES.join(', ')}.`;
        }
      }

      if (rawLimit !== null && rawLimit.trim() !== '') {
        const trimmedLimit = rawLimit.trim();
        if (!/^\d+$/.test(trimmedLimit)) {
          errors.limit = `Limit must be an integer between 1 and ${MAX_INQUIRY_PAGE_LIMIT}.`;
        } else {
          const parsedLimit = Number(trimmedLimit);
          if (parsedLimit < 1 || parsedLimit > MAX_INQUIRY_PAGE_LIMIT) {
            errors.limit = `Limit must be an integer between 1 and ${MAX_INQUIRY_PAGE_LIMIT}.`;
          } else {
            limit = parsedLimit;
          }
        }
      }

      if (rawOffset !== null && rawOffset.trim() !== '') {
        const trimmedOffset = rawOffset.trim();
        if (!/^\d+$/.test(trimmedOffset)) {
          errors.offset = 'Offset must be a non-negative integer.';
        } else {
          offset = Number(trimmedOffset);
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'ValidationError',
          message: 'Invalid query parameters.',
          errors,
        },
        { status: 400, headers: PRIVATE_NO_CACHE_HEADERS }
      );
    }

    const result = getGeneralInquirySummaries({
      status: statusFilter,
      inquiryType: typeFilter,
      limit,
      offset,
    });

    return NextResponse.json(
      {
        success: true,
        count: result.items.length,
        data: result.items,
        pagination: {
          total: result.total,
          limit: result.limit,
          offset: result.offset,
        },
      },
      { status: 200, headers: PRIVATE_NO_CACHE_HEADERS }
    );
  } catch (err) {
    const response = createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to retrieve inquiry submissions.',
      trackingPrefix: 'API /api/admin/submissions/inquiries GET',
      isProduction: true,
    });
    return applyPrivateHeaders(response);
  }
}
