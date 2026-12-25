/**
 * src/app/api/admin/submissions/export/route.ts
 * Backward-Compatible Submissions CSV Export Endpoint (LBW-39, LBW-63)
 *
 * Defaults to real database-backed volunteer export (VOLUNTEERS:EXPORT).
 * Supports `?type=inquiries` or `?dataset=inquiries` delegating to inquiry export (INQUIRIES:EXPORT).
 */

import { GET as exportVolunteers } from '../volunteers/export/route.ts';
import { GET as exportInquiries } from '../inquiries/export/route.ts';

export async function GET(request: Request) {
  if (request && 'url' in request && request.url) {
    const url = new URL(request.url);
    const dataset = (url.searchParams.get('dataset') ?? '').trim().toLowerCase();
    const rawType = (url.searchParams.get('type') ?? '').trim().toLowerCase();
    if (dataset === 'inquiries' || rawType === 'inquiries' || rawType === 'inquiry') {
      return exportInquiries(request);
    }
  }

  return exportVolunteers(request);
}
