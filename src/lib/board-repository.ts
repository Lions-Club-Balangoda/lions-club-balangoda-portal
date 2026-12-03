import { DatabaseSync } from 'node:sqlite';
import { getDatabase, query } from './db.ts';
import { getBoardTermsSorted, sanitizeMemberText, resolveBoardDirectoryState } from './board.ts';
import { BOARD_TERMS, VERIFIED_BOARD_MEMBERS } from '../data/board-members.ts';
import { SEED_BOARD_TERMS, SEED_EXECUTIVE_MEMBERS } from '../data/mock-board.ts';
import type {
  BoardTerm,
  ExecutiveMember,
  MemberStatus,
  BoardDirectoryViewModel,
  BoardDirectoryData,
} from '../types/board.ts';

interface RawBoardTermRow {
  termId: string;
  termLabel: string;
  startDate: string;
  endDate: string;
  isCurrent: number | boolean;
  theme: string | null;
  memberCount?: number;
}

interface RawExecutiveMemberRow {
  memberId?: string;
  id?: string;
  termId: string;
  fullName: string;
  designation: string;
  lionTitle: string | null;
  bio: string | null;
  profileImageUrl: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  displayOrder: number;
  status: string;
  isVerified?: number | boolean;
}

function mapTermRow(row: RawBoardTermRow): BoardTerm {
  return {
    termId: row.termId,
    termLabel: row.termLabel,
    startDate: row.startDate,
    endDate: row.endDate,
    isCurrent: Boolean(row.isCurrent),
    theme: row.theme,
    memberCount: row.memberCount ? Number(row.memberCount) : undefined,
  };
}

function mapMemberRow(row: RawExecutiveMemberRow): ExecutiveMember {
  const memberId = row.memberId || row.id || '';
  return {
    id: memberId,
    memberId: memberId,
    termId: row.termId,
    fullName: row.fullName,
    designation: row.designation,
    lionTitle: row.lionTitle,
    bio: row.bio ? sanitizeMemberText(row.bio) : null,
    profileImageUrl: row.profileImageUrl,
    contactEmail: row.contactEmail,
    contactPhone: row.contactPhone,
    displayOrder: Number(row.displayOrder) || 0,
    status: (row.status as MemberStatus) || 'ACTIVE',
    isVerified: row.isVerified !== undefined ? Boolean(row.isVerified) : true,
  };
}

/**
 * Retrieves only Lionistic terms that contain active board records.
 *
 * Acceptance criteria:
 * - A year selector lists only years that have board records.
 * - Empty years are strictly not offered.
 * - Queries are parameterised and protected against SQL injection.
 */
export function getTermsWithBoardRecords(customDb?: DatabaseSync): BoardTerm[] {
  try {
    const db = customDb || getDatabase();

    const sql = `
      SELECT
        t.term_id AS termId,
        t.term_label AS termLabel,
        t.start_date AS startDate,
        t.end_date AS endDate,
        t.is_current AS isCurrent,
        t.theme,
        COUNT(m.member_id) AS memberCount
      FROM board_terms t
      INNER JOIN executive_members m ON t.term_id = m.term_id
      WHERE m.status = ?
      GROUP BY t.term_id, t.term_label, t.start_date, t.end_date, t.is_current, t.theme
      HAVING COUNT(m.member_id) > 0
      ORDER BY t.start_date DESC
    `;

    const rows = query<RawBoardTermRow>(sql, ['ACTIVE'], db);

    return rows.map((row) => ({
      termId: row.termId,
      termLabel: row.termLabel,
      startDate: row.startDate,
      endDate: row.endDate,
      isCurrent: Boolean(row.isCurrent),
      theme: row.theme,
      memberCount: Number(row.memberCount),
    }));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown database error';
    console.error('[BoardRepository] Error fetching board terms:', message);
    return resolveBoardDirectoryState(SEED_BOARD_TERMS, SEED_EXECUTIVE_MEMBERS).terms;
  }
}

/**
 * Retrieves all Lionistic board terms sorted with current term first, then newest first (LBW-48).
 */
export function getBoardTermsFromDb(customDb?: DatabaseSync): BoardTerm[] {
  try {
    const db = customDb || getDatabase();
    const sql = `
      SELECT
        term_id AS termId,
        term_label AS termLabel,
        start_date AS startDate,
        end_date AS endDate,
        is_current AS isCurrent,
        theme
      FROM board_terms
      ORDER BY is_current DESC, start_date DESC
    `;
    const rows = db.prepare(sql).all() as unknown as RawBoardTermRow[];
    if (!rows || rows.length === 0) {
      return getBoardTermsSorted(BOARD_TERMS);
    }
    return rows.map(mapTermRow);
  } catch (err) {
    console.error('[BoardRepository] Error loading terms:', (err as Error)?.message);
    return getBoardTermsSorted(BOARD_TERMS);
  }
}

/**
 * Retrieves active executive members for a specific lionistic term, sorted by display_order ASC.
 * Strictly parameterised to prevent SQL injection.
 */
export function getExecutiveMembersByTerm(
  termId: string,
  customDb?: DatabaseSync
): ExecutiveMember[] {
  if (!termId || typeof termId !== 'string') {
    return [];
  }

  try {
    const db = customDb || getDatabase();

    const sql = `
      SELECT
        member_id AS memberId,
        member_id AS id,
        term_id AS termId,
        full_name AS fullName,
        designation,
        lion_title AS lionTitle,
        bio,
        profile_image_url AS profileImageUrl,
        contact_email AS contactEmail,
        contact_phone AS contactPhone,
        display_order AS displayOrder,
        status,
        is_verified AS isVerified
      FROM executive_members
      WHERE term_id = ? AND status = ?
      ORDER BY display_order ASC
    `;

    const rows = query<RawExecutiveMemberRow>(sql, [termId.trim(), 'ACTIVE'], db);
    return rows.map(mapMemberRow);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown database error';
    console.error(`[BoardRepository] Error fetching members for term ${termId}:`, message);
    return SEED_EXECUTIVE_MEMBERS.filter((m) => m.termId === termId && m.status === 'ACTIVE').sort(
      (a, b) => a.displayOrder - b.displayOrder
    );
  }
}

/**
 * Retrieves verified, active executive committee members ordered by display_order ASC (LBW-48).
 * Strictly blocks INACTIVE or unverified records (AC-4, AC-5).
 */
export function getExecutiveMembersFromDb(
  termId?: string,
  customDb?: DatabaseSync
): ExecutiveMember[] {
  try {
    const db = customDb || getDatabase();
    let sql = `
      SELECT
        member_id AS id,
        member_id AS memberId,
        term_id AS termId,
        full_name AS fullName,
        designation,
        lion_title AS lionTitle,
        bio,
        profile_image_url AS profileImageUrl,
        contact_email AS contactEmail,
        contact_phone AS contactPhone,
        display_order AS displayOrder,
        status,
        is_verified AS isVerified
      FROM executive_members
      WHERE status = 'ACTIVE' AND is_verified = 1
    `;

    const params: string[] = [];
    if (termId) {
      sql += ' AND term_id = ?';
      params.push(termId);
    }

    sql += ' ORDER BY display_order ASC';

    const rows = db.prepare(sql).all(...params) as unknown as RawExecutiveMemberRow[];
    if (!rows || rows.length === 0) {
      const fallback = VERIFIED_BOARD_MEMBERS.filter(
        (m) => m.status === 'ACTIVE' && m.isVerified && (!termId || m.termId === termId)
      );
      return [...fallback].sort((a, b) => a.displayOrder - b.displayOrder);
    }

    return rows.map(mapMemberRow);
  } catch (err) {
    console.error('[BoardRepository] Error loading members:', (err as Error)?.message);
    const fallback = VERIFIED_BOARD_MEMBERS.filter(
      (m) => m.status === 'ACTIVE' && m.isVerified && (!termId || m.termId === termId)
    );
    return [...fallback].sort((a, b) => a.displayOrder - b.displayOrder);
  }
}

/**
 * Resolves the full board directory data for the page, coordinating term selection and member fetching.
 *
 * Acceptance criteria:
 * 1. A year selector lists only years that have board records.
 * 2. Selecting a year shows that term's members; current year is preselected by default.
 * 3. Empty years are not offered; an invalid year in the URL shows a friendly message.
 */
export function getBoardDirectoryData(
  requestedYear?: string | null,
  customDb?: DatabaseSync
): BoardDirectoryViewModel {
  const terms = getTermsWithBoardRecords(customDb);

  if (terms.length === 0) {
    return resolveBoardDirectoryState(SEED_BOARD_TERMS, SEED_EXECUTIVE_MEMBERS, requestedYear);
  }

  const currentTerm = terms.find((t) => t.isCurrent) || terms[0];

  // If no year requested in URL: preselect current year
  if (!requestedYear || !requestedYear.trim()) {
    const members = getExecutiveMembersByTerm(currentTerm.termId, customDb);
    return {
      terms,
      selectedTerm: currentTerm,
      members,
      isInvalidYear: false,
      invalidYearRequested: null,
    };
  }

  const cleanRequestedYear = requestedYear.trim();
  const matchedTerm = terms.find(
    (t) => t.termId.toLowerCase() === cleanRequestedYear.toLowerCase()
  );

  // If valid year with board records found
  if (matchedTerm) {
    const members = getExecutiveMembersByTerm(matchedTerm.termId, customDb);
    return {
      terms,
      selectedTerm: matchedTerm,
      members,
      isInvalidYear: false,
      invalidYearRequested: null,
    };
  }

  // Invalid year requested (e.g. invalid format, not existing, or empty year without members)
  const members = getExecutiveMembersByTerm(currentTerm.termId, customDb);
  return {
    terms,
    selectedTerm: currentTerm,
    members,
    isInvalidYear: true,
    invalidYearRequested: cleanRequestedYear,
  };
}

/**
 * Loads complete directory data (terms + verified active members) safely for SSR (LBW-48).
 */
export function getBoardDirectoryFromDb(customDb?: DatabaseSync): BoardDirectoryData {
  const terms = getBoardTermsFromDb(customDb);
  const members = getExecutiveMembersFromDb(undefined, customDb);
  return { terms, members };
}

/**
 * Retrieves all active board members across all terms for public directory filtering.
 * Strips contactEmail so it is not exposed publicly unless explicitly allowed.
 */
export function getAllActiveBoardMembers(customDb?: DatabaseSync): ExecutiveMember[] {
  try {
    const db = customDb || getDatabase();
    const sql = `
      SELECT
        member_id AS memberId,
        term_id AS termId,
        full_name AS fullName,
        designation,
        lion_title AS lionTitle,
        bio,
        profile_image_url AS profileImageUrl,
        NULL AS contactEmail,
        contact_phone AS contactPhone,
        display_order AS displayOrder,
        status
      FROM executive_members
      WHERE status = ?
      ORDER BY term_id DESC, display_order ASC
    `;
    const rows = query<RawExecutiveMemberRow>(sql, ['ACTIVE'], db);
    return rows.map(mapMemberRow);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown database error';
    console.error('[BoardRepository] Error fetching all active board members:', message);
    return SEED_EXECUTIVE_MEMBERS.filter((m) => m.status === 'ACTIVE').map((m) => ({
      ...m,
      contactEmail: null,
    }));
  }
}

export interface CreateBoardMemberInput {
  fullName: string;
  designation: string;
  termId: string;
  lionTitle?: string | null;
  bio?: string | null;
  profileImageUrl?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  displayOrder?: number;
  status?: MemberStatus;
}

export interface UpdateBoardMemberInput {
  fullName?: string;
  designation?: string;
  termId?: string;
  lionTitle?: string | null;
  bio?: string | null;
  profileImageUrl?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  displayOrder?: number;
  status?: MemberStatus;
}

/**
 * Ensures a board_terms row exists for the given termId (e.g. "2026-2027").
 */
function ensureBoardTermExists(termId: string, db: DatabaseSync): void {
  const existing = query<{ termId: string }>(
    'SELECT term_id AS termId FROM board_terms WHERE term_id = ?',
    [termId],
    db
  );
  if (existing.length > 0) return;

  const [startYear, endYear] = termId.split('-');
  const termLabel = `Lionistic Year ${startYear}/${endYear}`;
  const startDate = `${startYear}-07-01`;
  const endDate = `${endYear}-06-30`;

  db.prepare(
    `INSERT INTO board_terms (term_id, term_label, start_date, end_date, is_current)
     VALUES (?, ?, ?, ?, 0)`
  ).run(termId, termLabel, startDate, endDate);
}

/**
 * Lists all board terms for admin management.
 */
export function getAllBoardTermsForAdmin(customDb?: DatabaseSync): BoardTerm[] {
  const db = customDb || getDatabase();
  const rows = query<RawBoardTermRow>(
    `SELECT
      term_id AS termId,
      term_label AS termLabel,
      start_date AS startDate,
      end_date AS endDate,
      is_current AS isCurrent,
      theme
    FROM board_terms
    ORDER BY start_date DESC`,
    [],
    db
  );
  return rows.map(mapTermRow);
}

/**
 * Lists all executive board members (ACTIVE & INACTIVE) for admin management.
 */
export function getAllBoardMembersForAdmin(customDb?: DatabaseSync): ExecutiveMember[] {
  const db = customDb || getDatabase();
  const rows = query<RawExecutiveMemberRow>(
    `SELECT
      member_id AS memberId,
      term_id AS termId,
      full_name AS fullName,
      designation,
      lion_title AS lionTitle,
      bio,
      profile_image_url AS profileImageUrl,
      contact_email AS contactEmail,
      contact_phone AS contactPhone,
      display_order AS displayOrder,
      status
    FROM executive_members
    ORDER BY term_id DESC, display_order ASC, full_name ASC`,
    [],
    db
  );
  return rows.map(mapMemberRow);
}

/**
 * Retrieves a single executive board member by ID.
 */
export function getBoardMemberById(
  id: string,
  customDb?: DatabaseSync
): ExecutiveMember | null {
  const db = customDb || getDatabase();
  const rows = query<RawExecutiveMemberRow>(
    `SELECT
      member_id AS memberId,
      term_id AS termId,
      full_name AS fullName,
      designation,
      lion_title AS lionTitle,
      bio,
      profile_image_url AS profileImageUrl,
      contact_email AS contactEmail,
      contact_phone AS contactPhone,
      display_order AS displayOrder,
      status
    FROM executive_members
    WHERE member_id = ?`,
    [id],
    db
  );
  if (rows.length === 0) return null;
  return mapMemberRow(rows[0]);
}

/**
 * Creates a new executive board member record.
 */
export function createBoardMember(
  input: CreateBoardMemberInput,
  customDb?: DatabaseSync
): ExecutiveMember {
  const db = customDb || getDatabase();
  ensureBoardTermExists(input.termId, db);

  const memberId = `mem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO executive_members (
      member_id, term_id, full_name, designation, lion_title,
      bio, profile_image_url, contact_email, contact_phone,
      display_order, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    memberId,
    input.termId,
    input.fullName,
    input.designation,
    input.lionTitle ?? null,
    input.bio ?? null,
    input.profileImageUrl ?? null,
    input.contactEmail ?? null,
    input.contactPhone ?? null,
    input.displayOrder ?? 0,
    input.status ?? 'ACTIVE',
    now,
    now
  );

  return getBoardMemberById(memberId, db)!;
}

/**
 * Updates an existing executive board member record.
 */
export function updateBoardMember(
  id: string,
  input: UpdateBoardMemberInput,
  customDb?: DatabaseSync
): ExecutiveMember | null {
  const db = customDb || getDatabase();
  const existing = getBoardMemberById(id, db);
  if (!existing) return null;

  const nextTermId = input.termId ?? existing.termId;
  ensureBoardTermExists(nextTermId, db);

  const now = new Date().toISOString();

  db.prepare(
    `UPDATE executive_members SET
      term_id = ?,
      full_name = ?,
      designation = ?,
      lion_title = ?,
      bio = ?,
      profile_image_url = ?,
      contact_email = ?,
      contact_phone = ?,
      display_order = ?,
      status = ?,
      updated_at = ?
    WHERE member_id = ?`
  ).run(
    nextTermId,
    input.fullName ?? existing.fullName,
    input.designation ?? existing.designation,
    input.lionTitle !== undefined ? input.lionTitle : (existing.lionTitle ?? null),
    input.bio !== undefined ? input.bio : (existing.bio ?? null),
    input.profileImageUrl !== undefined
      ? input.profileImageUrl
      : (existing.profileImageUrl ?? null),
    input.contactEmail !== undefined ? input.contactEmail : (existing.contactEmail ?? null),
    input.contactPhone !== undefined ? input.contactPhone : (existing.contactPhone ?? null),
    input.displayOrder !== undefined ? input.displayOrder : existing.displayOrder,
    input.status ?? existing.status,
    now,
    id
  );

  return getBoardMemberById(id, db);
}

/**
 * Permanently deletes an executive board member record.
 */
export function deleteBoardMember(id: string, customDb?: DatabaseSync): boolean {
  const db = customDb || getDatabase();
  const result = db.prepare('DELETE FROM executive_members WHERE member_id = ?').run(id);
  return Number(result.changes) > 0;
}
