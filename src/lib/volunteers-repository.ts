/**
 * src/lib/volunteers-repository.ts
 * Volunteer Intake Database & Repository Layer
 *
 * Story: LBW-51 (Prospective volunteer registration public form)
 * Acceptance Criteria:
 *   - AC1: Valid submissions stored with timestamp and status "New"
 *   - AC4: Duplicate rapid re-submissions (same email within short window) handled with friendly message
 *   - AC6: Personal data readable only by authorized administrators via CMS
 *
 * Security Standard: SEC-01 (Data Privacy), SEC-02 (Parameterised Queries)
 */

import type { DatabaseSync } from 'node:sqlite';
import { getDatabase } from './db.ts';
import { PRIVACY_NOTICE_VERSION } from './privacy.ts';
import {
  CsvExportLimitExceededError,
  MAX_CSV_EXPORT_ROWS,
  parseIsoDateBoundary,
} from './csv-export.ts';
import type {
  VolunteerRegistrationInput,
  VolunteerApplicationRecord,
  VolunteerStatus,
} from '../types/volunteer.ts';

let customVolunteersDb: DatabaseSync | null = null;

export function setVolunteersDatabase(db: DatabaseSync | null): void {
  if (db !== null && process.env.NODE_ENV === 'production') {
    throw new Error('Overriding the volunteers database is prohibited in production.');
  }
  customVolunteersDb = db;
}

function getVolunteersDb(override?: DatabaseSync): DatabaseSync {
  if (override) return override;
  if (process.env.NODE_ENV !== 'production' && customVolunteersDb) return customVolunteersDb;
  return getDatabase();
}

// 5-minute rapid submission window (AC4)
export const RAPID_SUBMISSION_WINDOW_SECONDS = 300;

export interface SaveVolunteerResult {
  success: boolean;
  isDuplicate: boolean;
  applicationId?: string;
  message: string;
}

/**
 * Checks if a duplicate submission exists for this email within the rate-limit window.
 */
export function isRapidDuplicateSubmission(
  email: string,
  windowSeconds = RAPID_SUBMISSION_WINDOW_SECONDS
): boolean {
  const db = getVolunteersDb();
  const normalizedEmail = email.trim().toLowerCase();
  const cutoffTime = new Date(Date.now() - windowSeconds * 1000).toISOString();

  const row = db
    .prepare(
      `
    SELECT application_id, submitted_at
    FROM volunteer_applications
    WHERE LOWER(email) = ? AND submitted_at >= ?
    ORDER BY submitted_at DESC
    LIMIT 1
  `
    )
    .get(normalizedEmail, cutoffTime) as { application_id: string } | undefined;

  return !!row;
}

/**
 * Stores a prospective volunteer registration in the database.
 * Enforces default status "New" (AC1) and prevents rapid duplicates (AC4).
 */
export async function saveVolunteerApplication(
  input: VolunteerRegistrationInput
): Promise<SaveVolunteerResult> {
  const normalizedEmail = input.email.trim().toLowerCase();

  // 1. Check for rapid duplicate submission (AC4)
  if (isRapidDuplicateSubmission(normalizedEmail)) {
    return {
      success: false,
      isDuplicate: true,
      message:
        'You have already submitted a volunteer application recently. Our club committee will review your submission and contact you shortly.',
    };
  }

  const applicationId = `vol_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  const submittedAt = new Date().toISOString();
  const defaultStatus: VolunteerStatus = 'New';
  const privacyConsent = input.privacyConsent === true;
  const privacyConsentAt = privacyConsent ? submittedAt : null;
  const privacyNoticeVersion = privacyConsent ? PRIVACY_NOTICE_VERSION : null;

  // 2. Persist locally to SQLite database
  const db = getVolunteersDb();
  const stmt = db.prepare(`
    INSERT INTO volunteer_applications (
      application_id, full_name, email, phone_number,
      area_of_interest, motivation_statement, status,
      privacy_consent, privacy_consent_at, privacy_notice_version,
      submitted_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    applicationId,
    input.fullName.trim(),
    normalizedEmail,
    input.phoneNumber.trim(),
    input.areaOfInterest,
    input.motivationStatement ? input.motivationStatement.trim() : null,
    defaultStatus,
    privacyConsent ? 1 : 0,
    privacyConsentAt,
    privacyNoticeVersion,
    submittedAt,
    submittedAt
  );

  // 3. Attempt async sync to Supabase if credentials are active
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (supabaseUrl && supabaseKey && !supabaseUrl.includes('placeholder')) {
    try {
      await fetch(`${supabaseUrl}/rest/v1/volunteer_applications`, {
        method: 'POST',
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({
          application_id: undefined, // Let Supabase generate or map
          full_name: input.fullName.trim(),
          email: normalizedEmail,
          phone_number: input.phoneNumber.trim(),
          area_of_interest: input.areaOfInterest,
          motivation_statement: input.motivationStatement ? input.motivationStatement.trim() : null,
          status: defaultStatus,
          privacy_consent: privacyConsent,
          privacy_consent_at: privacyConsentAt,
          privacy_notice_version: privacyNoticeVersion,
        }),
      });
    } catch {
      // Local persistence guaranteed; background sync failure does not break user experience
    }
  }

  return {
    success: true,
    isDuplicate: false,
    applicationId,
    message:
      'Thank you for volunteering with Lions Club of Balangoda! Your registration has been received successfully. Our team will review your application and reach out to you shortly.',
  };
}

/**
 * Retrieves volunteer applications. Strictly restricted to CMS Administrator (AC6).
 */
export function getVolunteerApplications(limit = 50, offset = 0): VolunteerApplicationRecord[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `
    SELECT
      application_id AS applicationId,
      full_name AS fullName,
      email,
      phone_number AS phoneNumber,
      area_of_interest AS areaOfInterest,
      motivation_statement AS motivationStatement,
      status,
      privacy_consent AS privacyConsent,
      privacy_consent_at AS privacyConsentAt,
      privacy_notice_version AS privacyNoticeVersion,
      submitted_at AS submittedAt,
      updated_at AS updatedAt
    FROM volunteer_applications
    ORDER BY submitted_at DESC
    LIMIT ? OFFSET ?
  `
    )
    .all(limit, offset) as Array<
    Omit<VolunteerApplicationRecord, 'privacyConsent'> & { privacyConsent: number | boolean }
  >;

  return rows.map((row) => ({
    ...row,
    privacyConsent: Boolean(row.privacyConsent),
  }));
}

export const VALID_VOLUNTEER_STATUSES = [
  'NEW',
  'REVIEWED',
  'CONTACTED',
  'ARCHIVED',
  'PENDING',
  'APPROVED',
  'REJECTED',
] as const;

export interface VolunteerExportFilters {
  status?: string;
  areaOfInterest?: string;
  q?: string;
  from?: string;
  to?: string;
}

/**
 * Validates and parses volunteer filter query parameters (reusable for LBW-62).
 */
export function parseVolunteerFilterParams(searchParams: URLSearchParams): {
  filters: VolunteerExportFilters;
  errors: Record<string, string>;
} {
  const filters: VolunteerExportFilters = {};
  const errors: Record<string, string> = {};

  const rawStatus = searchParams.get('status')?.trim().toUpperCase();
  if (rawStatus && rawStatus !== 'ALL') {
    if ((VALID_VOLUNTEER_STATUSES as readonly string[]).includes(rawStatus)) {
      filters.status = rawStatus;
    } else {
      errors.status = `Invalid status filter. Allowed: ${VALID_VOLUNTEER_STATUSES.join(', ')}.`;
    }
  }

  const rawArea = (searchParams.get('areaOfInterest') ?? searchParams.get('category'))?.trim();
  if (rawArea && rawArea.toUpperCase() !== 'ALL') {
    if (rawArea.length > 120) {
      errors.areaOfInterest = 'Area of interest filter cannot exceed 120 characters.';
    } else {
      filters.areaOfInterest = rawArea;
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

/**
 * Retrieves all volunteer applications matching the given filters (up to MAX_CSV_EXPORT_ROWS).
 * Uses strictly parameterized SQL queries.
 */
export function getFilteredVolunteerApplications(
  filters: VolunteerExportFilters = {},
  customDb?: DatabaseSync
): VolunteerApplicationRecord[] {
  const db = getVolunteersDb(customDb);
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (filters.status) {
    conditions.push('UPPER(status) = ?');
    params.push(filters.status.toUpperCase());
  }

  if (filters.areaOfInterest) {
    conditions.push('LOWER(area_of_interest) = ?');
    params.push(filters.areaOfInterest.toLowerCase());
  }

  if (filters.q && filters.q.trim()) {
    const likePattern = `%${filters.q.trim()}%`;
    conditions.push(
      "(full_name LIKE ? OR email LIKE ? OR phone_number LIKE ? OR area_of_interest LIKE ? OR COALESCE(motivation_statement, '') LIKE ?)"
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
      application_id AS applicationId,
      full_name AS fullName,
      email,
      phone_number AS phoneNumber,
      area_of_interest AS areaOfInterest,
      motivation_statement AS motivationStatement,
      status,
      submitted_at AS submittedAt,
      updated_at AS updatedAt
    FROM volunteer_applications
    ${whereClause}
    ORDER BY submitted_at DESC
    LIMIT ?
  `;

  const rows = db
    .prepare(sql)
    .all(...params, MAX_CSV_EXPORT_ROWS + 1) as unknown as VolunteerApplicationRecord[];

  if (rows.length > MAX_CSV_EXPORT_ROWS) {
    throw new CsvExportLimitExceededError(MAX_CSV_EXPORT_ROWS);
  }

  return rows;
}

function ensureVolunteerAdminNotesColumn(db: DatabaseSync): void {
  try {
    db.exec('ALTER TABLE volunteer_applications ADD COLUMN admin_notes TEXT NULL');
  } catch {
    // Column already exists
  }
}

export function getVolunteerApplicationById(
  applicationId: string,
  customDb?: DatabaseSync
): (VolunteerApplicationRecord & { adminNotes?: string | null }) | null {
  const db = getVolunteersDb(customDb);
  ensureVolunteerAdminNotesColumn(db);
  const row = db
    .prepare(
      `SELECT
        application_id AS applicationId,
        full_name AS fullName,
        email,
        phone_number AS phoneNumber,
        area_of_interest AS areaOfInterest,
        motivation_statement AS motivationStatement,
        status,
        admin_notes AS adminNotes,
        submitted_at AS submittedAt,
        updated_at AS updatedAt
      FROM volunteer_applications
      WHERE application_id = ?`
    )
    .get(applicationId) as
    (VolunteerApplicationRecord & { adminNotes?: string | null }) | undefined;
  return row ?? null;
}

export function updateVolunteerApplication(
  applicationId: string,
  updates: { status?: string; adminNotes?: string | null },
  customDb?: DatabaseSync
): (VolunteerApplicationRecord & { adminNotes?: string | null }) | null {
  const db = getVolunteersDb(customDb);
  const existing = getVolunteerApplicationById(applicationId, db);
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextStatus = updates.status ?? existing.status;
  const nextNotes =
    updates.adminNotes !== undefined ? updates.adminNotes : (existing.adminNotes ?? null);

  db.prepare(
    `UPDATE volunteer_applications
     SET status = ?, admin_notes = ?, updated_at = ?
     WHERE application_id = ?`
  ).run(nextStatus, nextNotes, now, applicationId);

  return getVolunteerApplicationById(applicationId, db);
}

export function deleteVolunteerApplication(
  applicationId: string,
  customDb?: DatabaseSync
): boolean {
  const db = getVolunteersDb(customDb);
  const result = db
    .prepare('DELETE FROM volunteer_applications WHERE application_id = ?')
    .run(applicationId);
  return Number(result.changes) > 0;
}
