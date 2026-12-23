/**
 * src/lib/inquiries-export-query.ts
 * Parameterized Inquiry Export Query Helper (LBW-63)
 *
 * Matches Ifthiya's verified LBW-52 `general_inquiries` schema contract:
 *   inquiry_id, sender_name, sender_email, contact_number, organization_name,
 *   inquiry_type, subject, message_content, status, submitted_at, updated_at, resolved_at
 *
 * NOTE: Does NOT create or duplicate the `general_inquiries` table in src/lib/db.ts.
 * If the table is unavailable, returns `{ available: false }` so callers can return 503.
 */

import type { DatabaseSync } from 'node:sqlite';
import { getDatabase } from './db.ts';
import {
  CsvExportLimitExceededError,
  MAX_CSV_EXPORT_ROWS,
  parseIsoDateBoundary,
} from './csv-export.ts';

export const VALID_INQUIRY_STATUSES = ['NEW', 'IN_PROGRESS', 'RESOLVED', 'SPAM'] as const;
export const VALID_INQUIRY_TYPES = [
  'GENERAL',
  'SPONSORSHIP',
  'PARTNERSHIP',
  'DONATION',
  'FEEDBACK',
] as const;

export interface InquiryExportFilters {
  status?: string;
  type?: string;
  q?: string;
  from?: string;
  to?: string;
}

export interface InquiryExportRow {
  inquiryId: string;
  senderName: string;
  senderEmail: string;
  contactNumber: string | null;
  organizationName: string | null;
  inquiryType: string;
  subject: string;
  messageContent: string;
  status: string;
  submittedAt: string;
  resolvedAt: string | null;
  updatedAt: string;
}

let customInquiriesDb: DatabaseSync | null = null;

export function setInquiriesExportDatabase(db: DatabaseSync | null): void {
  if (db !== null && process.env.NODE_ENV === 'production') {
    throw new Error('Overriding the inquiries export database is prohibited in production.');
  }
  customInquiriesDb = db;
}

function getDb(override?: DatabaseSync): DatabaseSync {
  if (override) return override;
  if (process.env.NODE_ENV !== 'production' && customInquiriesDb) return customInquiriesDb;
  return getDatabase();
}

/**
 * Validates and parses inquiry filter query parameters (reusable for LBW-62).
 */
export function parseInquiryFilterParams(searchParams: URLSearchParams): {
  filters: InquiryExportFilters;
  errors: Record<string, string>;
} {
  const filters: InquiryExportFilters = {};
  const errors: Record<string, string> = {};

  const rawStatus = searchParams.get('status')?.trim().toUpperCase();
  if (rawStatus && rawStatus !== 'ALL') {
    if ((VALID_INQUIRY_STATUSES as readonly string[]).includes(rawStatus)) {
      filters.status = rawStatus;
    } else {
      errors.status = `Invalid status filter. Allowed: ${VALID_INQUIRY_STATUSES.join(', ')}.`;
    }
  }

  const rawType = (searchParams.get('type') ?? searchParams.get('inquiryType'))
    ?.trim()
    .toUpperCase();
  if (rawType && rawType !== 'ALL') {
    if ((VALID_INQUIRY_TYPES as readonly string[]).includes(rawType)) {
      filters.type = rawType;
    } else {
      errors.type = `Invalid inquiry type filter. Allowed: ${VALID_INQUIRY_TYPES.join(', ')}.`;
    }
  }

  const rawQuery = (searchParams.get('q') ?? searchParams.get('query'))?.trim();
  if (rawQuery) {
    if (rawQuery.length > 150) {
      errors.q = 'Search query cannot exceed 150 characters.';
    } else {
      filters.q = rawQuery;
    }
  }

  const fromRes = parseIsoDateBoundary(searchParams.get('from'), 'from');
  if (fromRes.error) errors.from = fromRes.error;
  else if (fromRes.value) filters.from = fromRes.value;

  const toRes = parseIsoDateBoundary(searchParams.get('to'), 'to');
  if (toRes.error) errors.to = toRes.error;
  else if (toRes.value) filters.to = toRes.value;

  if (filters.from && filters.to && filters.from > filters.to) {
    errors.dateRange = '"from" date must be earlier than or equal to "to" date.';
  }

  return { filters, errors };
}

function hasGeneralInquiriesTable(db: DatabaseSync): boolean {
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'general_inquiries'")
    .get() as { name?: string } | undefined;
  return Boolean(row?.name);
}

/**
 * Queries filtered general inquiries matching LBW-52 schema using parameterized SQL.
 */
export function getFilteredInquiriesForExport(
  filters: InquiryExportFilters = {},
  customDb?: DatabaseSync
): { available: true; rows: InquiryExportRow[] } | { available: false } {
  const db = getDb(customDb);
  if (!hasGeneralInquiriesTable(db)) {
    return { available: false };
  }

  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (filters.status) {
    conditions.push('UPPER(status) = ?');
    params.push(filters.status.toUpperCase());
  }

  if (filters.type) {
    conditions.push('UPPER(inquiry_type) = ?');
    params.push(filters.type.toUpperCase());
  }

  if (filters.q && filters.q.trim()) {
    const likePattern = `%${filters.q.trim()}%`;
    conditions.push(
      '(sender_name LIKE ? OR sender_email LIKE ? OR COALESCE(organization_name, \'\') LIKE ? OR subject LIKE ? OR message_content LIKE ?)'
    );
    params.push(likePattern, likePattern, likePattern, likePattern, likePattern);
  }

  if (filters.from) {
    conditions.push('submitted_at >= ?');
    params.push(filters.from);
  }

  if (filters.to) {
    conditions.push('submitted_at <= ?');
    params.push(filters.to);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT
      inquiry_id AS inquiryId,
      sender_name AS senderName,
      sender_email AS senderEmail,
      contact_number AS contactNumber,
      organization_name AS organizationName,
      inquiry_type AS inquiryType,
      subject,
      message_content AS messageContent,
      status,
      submitted_at AS submittedAt,
      resolved_at AS resolvedAt,
      updated_at AS updatedAt
    FROM general_inquiries
    ${whereClause}
    ORDER BY submitted_at DESC
    LIMIT ?
  `;

  const rows = db
    .prepare(sql)
    .all(...params, MAX_CSV_EXPORT_ROWS + 1) as unknown as InquiryExportRow[];

  if (rows.length > MAX_CSV_EXPORT_ROWS) {
    throw new CsvExportLimitExceededError(MAX_CSV_EXPORT_ROWS);
  }

  return { available: true, rows };
}
