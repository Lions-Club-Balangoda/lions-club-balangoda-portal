/**
 * src/lib/inquiries-repository.ts
 * General Inquiry & Sponsorship Database Repository Layer
 *
 * Story: LBW-52 (General inquiry & sponsorship intake form)
 * Blocks: LBW-62 (Admin submissions & inquiries management)
 * Security Standards: SEC-01 (Privacy Protection), SEC-02 (Parameterized Queries)
 */

import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { getDatabase } from './db.ts';
import { getDefaultInquirySubject } from './inquiries-validation.ts';
import {
  INQUIRY_STATUSES,
  INQUIRY_TYPES,
  type GeneralInquiryRecord,
  type GeneralInquirySummary,
  type InquiryStatus,
  type InquirySubmissionInput,
  type InquiryType,
} from '../types/inquiry.ts';

// 5-minute window for accidental rapid duplicate submission protection
export const RAPID_SUBMISSION_WINDOW_SECONDS = 300;

export const DEFAULT_INQUIRY_PAGE_LIMIT = 20;
export const MAX_INQUIRY_PAGE_LIMIT = 100;

export interface SaveInquiryResult {
  success: boolean;
  isDuplicate: boolean;
  isBusy?: boolean;
  inquiryId?: string;
  message: string;
}

export interface GetInquiriesFilters {
  status?: InquiryStatus | 'ALL';
  inquiryType?: InquiryType | 'ALL';
  limit?: number;
  offset?: number;
}

export interface PaginatedInquiriesResult {
  items: GeneralInquiryRecord[];
  total: number;
  limit: number;
  offset: number;
}

export interface PaginatedInquirySummariesResult {
  items: GeneralInquirySummary[];
  total: number;
  limit: number;
  offset: number;
}

interface RawInquirySummaryRow {
  inquiryId: string;
  senderName: string;
  inquiryType: InquiryType;
  subject: string;
  status: InquiryStatus;
  submittedAt: string;
}

interface RawInquiryRow {
  inquiryId: string;
  senderName: string;
  senderEmail: string;
  contactNumber: string | null;
  organizationName: string | null;
  inquiryType: InquiryType;
  subject: string;
  messageContent: string;
  status: InquiryStatus;
  internalNotes: string | null;
  assignedTo: string | null;
  resolvedAt: string | null;
  submittedAt: string;
  updatedAt: string;
}

let defaultInquiriesDb: DatabaseSync | null = null;

/**
 * Overrides the repository database instance (used by automated tests with in-memory SQLite).
 */
export function setInquiriesDatabase(db: DatabaseSync | null): void {
  defaultInquiriesDb = db;
}

function resolveDb(customDb?: DatabaseSync): DatabaseSync {
  return customDb || defaultInquiriesDb || getDatabase();
}

/**
 * Maps a raw SQLite query row into a typed GeneralInquiryRecord.
 */
export function mapRowToGeneralInquiry(row: RawInquiryRow): GeneralInquiryRecord {
  return {
    inquiryId: row.inquiryId,
    senderName: row.senderName,
    senderEmail: row.senderEmail,
    contactNumber: row.contactNumber ?? null,
    organizationName: row.organizationName ?? null,
    inquiryType: row.inquiryType,
    subject: row.subject,
    messageContent: row.messageContent,
    status: row.status,
    internalNotes: row.internalNotes ?? null,
    assignedTo: row.assignedTo ?? null,
    resolvedAt: row.resolvedAt ?? null,
    submittedAt: row.submittedAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * Checks whether an identical inquiry (same sender email, inquiry type, subject, and message)
 * was already submitted within the rapid-submission window.
 * Distinct legitimate inquiries from the same email are not blocked.
 */
export function isRapidDuplicateInquiry(
  input: Pick<InquirySubmissionInput, 'senderEmail' | 'inquiryType' | 'subject' | 'messageContent'>,
  windowSeconds: number = RAPID_SUBMISSION_WINDOW_SECONDS,
  customDb?: DatabaseSync
): boolean {
  const db = resolveDb(customDb);
  const normalizedEmail = input.senderEmail.trim().toLowerCase();
  const normalizedSubject = (
    input.subject?.trim() || getDefaultInquirySubject(input.inquiryType)
  ).toLowerCase();
  const normalizedMessage = input.messageContent.trim().toLowerCase();
  const cutoffTime = new Date(Date.now() - windowSeconds * 1000).toISOString();

  const row = db
    .prepare(
      `
      SELECT inquiry_id
      FROM general_inquiries
      WHERE LOWER(sender_email) = ?
        AND inquiry_type = ?
        AND LOWER(TRIM(subject)) = ?
        AND LOWER(TRIM(message_content)) = ?
        AND submitted_at >= ?
      ORDER BY submitted_at DESC
      LIMIT 1
    `
    )
    .get(normalizedEmail, input.inquiryType, normalizedSubject, normalizedMessage, cutoffTime) as
    { inquiry_id: string } | undefined;

  return Boolean(row);
}

function isSqliteBusyError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  const message = err instanceof Error ? err.message : '';
  return (
    code === 'SQLITE_BUSY' ||
    code === 'SQLITE_LOCKED' ||
    /database is locked|database table is locked|SQLITE_BUSY/i.test(message)
  );
}

/**
 * Persists a validated general or sponsorship inquiry in SQLite atomically.
 * Acquires an immediate write lock (or nested SAVEPOINT when caller owns a transaction)
 * so duplicate detection and insertion execute atomically, and rolls back cleanly on failure.
 */
export function saveGeneralInquiry(
  input: InquirySubmissionInput,
  customDb?: DatabaseSync
): SaveInquiryResult {
  const db = resolveDb(customDb);
  const dbWithTxn = db as DatabaseSync & { isTransaction?: boolean };
  const normalizedEmail = input.senderEmail.trim().toLowerCase();
  const normalizedSubject = input.subject?.trim() || getDefaultInquirySubject(input.inquiryType);
  const normalizedMessage = input.messageContent.trim();

  const callerOwnsTransaction = Boolean(dbWithTxn.isTransaction);
  const savepointName = 'lbw52_save_inquiry';
  let startedOwnedTxn = false;
  let createdSavepoint = false;

  try {
    if (callerOwnsTransaction) {
      db.exec(`SAVEPOINT ${savepointName}`);
      createdSavepoint = true;
    } else {
      db.exec('BEGIN IMMEDIATE');
      startedOwnedTxn = true;
    }

    if (
      isRapidDuplicateInquiry(
        {
          senderEmail: normalizedEmail,
          inquiryType: input.inquiryType,
          subject: normalizedSubject,
          messageContent: normalizedMessage,
        },
        RAPID_SUBMISSION_WINDOW_SECONDS,
        db
      )
    ) {
      if (createdSavepoint) {
        db.exec(`RELEASE SAVEPOINT ${savepointName}`);
        createdSavepoint = false;
      } else if (startedOwnedTxn && dbWithTxn.isTransaction) {
        db.exec('ROLLBACK');
        startedOwnedTxn = false;
      }

      return {
        success: false,
        isDuplicate: true,
        message:
          'A matching inquiry was submitted moments ago. Please wait a few minutes before resending the same message.',
      };
    }

    const inquiryId = `inq_${crypto.randomUUID()}`;
    const submittedAt = new Date().toISOString();
    const defaultStatus: InquiryStatus = 'NEW';
    const contactNumber = input.contactNumber?.trim() || null;
    const organizationName = input.organizationName?.trim() || null;

    db.prepare(
      `
      INSERT INTO general_inquiries (
        inquiry_id,
        sender_name,
        sender_email,
        contact_number,
        organization_name,
        inquiry_type,
        subject,
        message_content,
        status,
        submitted_at,
        updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    ).run(
      inquiryId,
      input.senderName.trim(),
      normalizedEmail,
      contactNumber,
      organizationName,
      input.inquiryType,
      normalizedSubject,
      normalizedMessage,
      defaultStatus,
      submittedAt,
      submittedAt
    );

    if (createdSavepoint) {
      db.exec(`RELEASE SAVEPOINT ${savepointName}`);
      createdSavepoint = false;
    } else if (startedOwnedTxn) {
      db.exec('COMMIT');
      startedOwnedTxn = false;
    }

    return {
      success: true,
      isDuplicate: false,
      inquiryId,
      message:
        'Thank you for contacting Lions Club of Balangoda! Your inquiry has been received and our team will respond shortly.',
    };
  } catch (err) {
    if (createdSavepoint) {
      try {
        db.exec(`ROLLBACK TO SAVEPOINT ${savepointName}; RELEASE SAVEPOINT ${savepointName};`);
      } catch {
        // Outer transaction already aborted by SQLite
      }
      createdSavepoint = false;
    } else if (startedOwnedTxn && dbWithTxn.isTransaction) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // Transaction already rolled back
      }
      startedOwnedTxn = false;
    }

    if (isSqliteBusyError(err)) {
      return {
        success: false,
        isDuplicate: false,
        isBusy: true,
        message: 'Our inquiry service is temporarily busy. Please try again in a moment.',
      };
    }

    throw err;
  }
}

function buildInquiryQueryParts(filters: GetInquiriesFilters): {
  limit: number;
  offset: number;
  whereClause: string;
  filterParams: string[];
} {
  const rawLimit =
    typeof filters.limit === 'number' && Number.isFinite(filters.limit)
      ? Math.trunc(filters.limit)
      : DEFAULT_INQUIRY_PAGE_LIMIT;
  const limit = Math.min(Math.max(rawLimit, 1), MAX_INQUIRY_PAGE_LIMIT);

  const rawOffset =
    typeof filters.offset === 'number' && Number.isFinite(filters.offset)
      ? Math.trunc(filters.offset)
      : 0;
  const offset = Math.max(rawOffset, 0);

  const conditions: string[] = [];
  const filterParams: string[] = [];

  if (
    filters.status &&
    filters.status !== 'ALL' &&
    INQUIRY_STATUSES.includes(filters.status as InquiryStatus)
  ) {
    conditions.push('status = ?');
    filterParams.push(filters.status);
  }

  if (
    filters.inquiryType &&
    filters.inquiryType !== 'ALL' &&
    INQUIRY_TYPES.includes(filters.inquiryType as InquiryType)
  ) {
    conditions.push('inquiry_type = ?');
    filterParams.push(filters.inquiryType);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  return { limit, offset, whereClause, filterParams };
}

/**
 * Retrieves minimized inquiry summary records required by the SCR-16 admin submissions list.
 * Excludes full message bodies, sender contact PII, and internal administrative notes.
 */
export function getGeneralInquirySummaries(
  filters: GetInquiriesFilters = {},
  customDb?: DatabaseSync
): PaginatedInquirySummariesResult {
  const db = resolveDb(customDb);
  const { limit, offset, whereClause, filterParams } = buildInquiryQueryParts(filters);

  const countRow = db
    .prepare(`SELECT COUNT(*) AS total FROM general_inquiries ${whereClause}`)
    .get(...filterParams) as { total: number } | undefined;

  const rows = db
    .prepare(
      `
      SELECT
        inquiry_id AS inquiryId,
        sender_name AS senderName,
        inquiry_type AS inquiryType,
        subject,
        status,
        submitted_at AS submittedAt
      FROM general_inquiries
      ${whereClause}
      ORDER BY submitted_at DESC, rowid DESC, inquiry_id DESC
      LIMIT ? OFFSET ?
    `
    )
    .all(...filterParams, limit, offset) as unknown as RawInquirySummaryRow[];

  return {
    items: rows.map((row) => ({
      inquiryId: row.inquiryId,
      senderName: row.senderName,
      inquiryType: row.inquiryType,
      subject: row.subject,
      status: row.status,
      submittedAt: row.submittedAt,
    })),
    total: countRow ? countRow.total : 0,
    limit,
    offset,
  };
}

/**
 * Retrieves full inquiry records with bounded pagination, validated filters, and newest-first ordering.
 */
export function getGeneralInquiries(
  filters: GetInquiriesFilters = {},
  customDb?: DatabaseSync
): PaginatedInquiriesResult {
  const db = resolveDb(customDb);
  const { limit, offset, whereClause, filterParams } = buildInquiryQueryParts(filters);

  const countRow = db
    .prepare(`SELECT COUNT(*) AS total FROM general_inquiries ${whereClause}`)
    .get(...filterParams) as { total: number } | undefined;

  const rows = db
    .prepare(
      `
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
        internal_notes AS internalNotes,
        assigned_to AS assignedTo,
        resolved_at AS resolvedAt,
        submitted_at AS submittedAt,
        updated_at AS updatedAt
      FROM general_inquiries
      ${whereClause}
      ORDER BY submitted_at DESC, rowid DESC, inquiry_id DESC
      LIMIT ? OFFSET ?
    `
    )
    .all(...filterParams, limit, offset) as unknown as RawInquiryRow[];

  return {
    items: rows.map(mapRowToGeneralInquiry),
    total: countRow ? countRow.total : 0,
    limit,
    offset,
  };
}

export function getGeneralInquiryById(
  inquiryId: string,
  customDb?: DatabaseSync
): GeneralInquiryRecord | null {
  const db = customDb || defaultInquiriesDb || getDatabase();
  const row = db
    .prepare(
      `SELECT
        inquiry_id AS inquiryId,
        sender_name AS senderName,
        sender_email AS senderEmail,
        contact_number AS contactNumber,
        organization_name AS organizationName,
        inquiry_type AS inquiryType,
        subject,
        message_content AS messageContent,
        status,
        internal_notes AS internalNotes,
        assigned_to AS assignedTo,
        resolved_at AS resolvedAt,
        submitted_at AS submittedAt,
        updated_at AS updatedAt
      FROM general_inquiries
      WHERE inquiry_id = ?`
    )
    .get(inquiryId) as unknown as RawInquiryRow | undefined;

  return row ? mapRowToGeneralInquiry(row) : null;
}

export function updateGeneralInquiry(
  inquiryId: string,
  updates: { status?: InquiryStatus; internalNotes?: string | null },
  customDb?: DatabaseSync
): GeneralInquiryRecord | null {
  const db = customDb || defaultInquiriesDb || getDatabase();
  const existing = getGeneralInquiryById(inquiryId, db);
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextStatus = updates.status ?? existing.status;
  const nextNotes =
    updates.internalNotes !== undefined ? updates.internalNotes : (existing.internalNotes ?? null);
  const resolvedAt =
    nextStatus === 'RESOLVED' ? (existing.resolvedAt ?? now) : null;

  db.prepare(
    `UPDATE general_inquiries
     SET status = ?, internal_notes = ?, resolved_at = ?, updated_at = ?
     WHERE inquiry_id = ?`
  ).run(nextStatus, nextNotes, resolvedAt, now, inquiryId);

  return getGeneralInquiryById(inquiryId, db);
}

export function deleteGeneralInquiry(
  inquiryId: string,
  customDb?: DatabaseSync
): boolean {
  const db = customDb || defaultInquiriesDb || getDatabase();
  const result = db
    .prepare('DELETE FROM general_inquiries WHERE inquiry_id = ?')
    .run(inquiryId);
  return Number(result.changes) > 0;
}
