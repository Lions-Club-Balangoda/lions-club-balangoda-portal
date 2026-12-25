/**
 * src/app/api/admin/submissions/volunteers/export/route.ts
 * Dedicated Administrator-Only Volunteer Submissions CSV Export (LBW-63)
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
  getFilteredVolunteerApplications,
  parseVolunteerFilterParams,
} from '../../../../../../lib/volunteers-repository.ts';

const VOLUNTEER_CSV_HEADERS = [
  'Submission ID',
  'Full Name',
  'Email',
  'Phone Number',
  'Area of Interest',
  'Motivation Statement',
  'Status',
  'Submitted At (UTC)',
] as const;

export async function GET(request: Request) {
  const auth = await requirePermission(request, 'VOLUNTEERS', 'EXPORT');
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  try {
    const searchParams =
      request && 'url' in request && request.url
        ? new URL(request.url).searchParams
        : new URLSearchParams();

    const { filters, errors } = parseVolunteerFilterParams(searchParams);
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

    const records = getFilteredVolunteerApplications(filters);
    const rows = records.map((s) => [
      s.applicationId,
      s.fullName,
      s.email,
      s.phoneNumber,
      s.areaOfInterest,
      s.motivationStatement ?? '',
      s.status,
      s.submittedAt,
    ]);

    const csvContent = serializeCsv(VOLUNTEER_CSV_HEADERS, rows);
    const filename = buildCsvFilename('volunteers');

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
      { success: false, error: 'Failed to export volunteer submissions.' },
      { status: 500, headers: { 'Cache-Control': 'no-store, private' } }
    );
  }
}
