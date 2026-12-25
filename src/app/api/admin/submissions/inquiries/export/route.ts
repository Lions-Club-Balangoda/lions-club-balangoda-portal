/**
 * src/app/api/admin/submissions/inquiries/export/route.ts
 * Dedicated Administrator-Only General Inquiries CSV Export (LBW-63)
 */

import { NextResponse } from 'next/server.js';
import { requirePermission } from '../../../../../../lib/auth/guards.ts';
import {
  buildCsvFilename,
  CSV_PRIVATE_NO_CACHE_HEADERS,
  CsvExportLimitExceededError,
  serializeCsv,
} from '../../../../../../lib/csv-export.ts';
import {
  getFilteredInquiriesForExport,
  parseInquiryFilterParams,
} from '../../../../../../lib/inquiries-export-query.ts';

const INQUIRY_CSV_HEADERS = [
  'Inquiry ID',
  'Sender Name',
  'Sender Email',
  'Contact Number',
  'Organization',
  'Inquiry Type',
  'Subject',
  'Message Content',
  'Status',
  'Submitted At (UTC)',
  'Resolved At (UTC)',
] as const;

export async function GET(request: Request) {
  const auth = await requirePermission(request, 'INQUIRIES', 'EXPORT');
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  try {
    const searchParams =
      request && 'url' in request && request.url
        ? new URL(request.url).searchParams
        : new URLSearchParams();

    const { filters, errors } = parseInquiryFilterParams(searchParams);
    if (Object.keys(errors).length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid export filter parameters.',
          errors,
        },
        { status: 400, headers: { 'Cache-Control': 'no-store, private' } }
      );
    }

    const result = getFilteredInquiriesForExport(filters);
    if (!result.available) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Inquiry export is temporarily unavailable because the general_inquiries schema is not initialized in this environment.',
        },
        { status: 503, headers: { 'Cache-Control': 'no-store, private' } }
      );
    }

    const rows = result.rows.map((r) => [
      r.inquiryId,
      r.senderName,
      r.senderEmail,
      r.contactNumber ?? '',
      r.organizationName ?? '',
      r.inquiryType,
      r.subject,
      r.messageContent,
      r.status,
      r.submittedAt,
      r.resolvedAt ?? '',
    ]);

    const csvContent = serializeCsv(INQUIRY_CSV_HEADERS, rows);
    const filename = buildCsvFilename('inquiries');

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        ...CSV_PRIVATE_NO_CACHE_HEADERS,
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    if (err instanceof CsvExportLimitExceededError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: 413, headers: { 'Cache-Control': 'no-store, private' } }
      );
    }
    return NextResponse.json(
      { success: false, error: 'Failed to export inquiry submissions.' },
      { status: 500, headers: { 'Cache-Control': 'no-store, private' } }
    );
  }
}
