/**
 * tests/inquiries.test.mjs
 * Automated Test Suite for General Inquiry & Sponsorship Intake [LBW-52]
 *
 * Covers Phase 1 (Schema, Types, Validation) and Phase 2 (Repository, Public API, Admin API):
 * - Type definitions, canonical statuses, and user-facing label mapping
 * - Server-side validation & plain-text sanitization
 * - Length bounds, unexpected field types, protected fields, honeypot rejection
 * - SQLite general_inquiries schema initialization, constraints, indexes, and foreign keys
 * - Repository persistence, duplicate detection, bounded pagination, and deterministic ordering
 * - Public POST /api/inquiries contract, size limits, safe errors, and GET blocking
 * - Protected GET /api/admin/submissions/inquiries RBAC, filtering, pagination, and cache headers
 */

import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import { DatabaseSync } from 'node:sqlite';
import { getRevocationStore, setSharedRevocationStore } from '../src/lib/auth/revocation.ts';

import {
  INQUIRY_TYPES,
  INQUIRY_TYPE_LABELS,
  INQUIRY_STATUSES,
  formatInquiryStatus,
} from '../src/types/inquiry.ts';
import {
  MIN_SENDER_NAME_LENGTH,
  MAX_SENDER_NAME_LENGTH,
  MAX_SENDER_EMAIL_LENGTH,
  MAX_CONTACT_NUMBER_LENGTH,
  MAX_ORGANIZATION_NAME_LENGTH,
  MAX_SUBJECT_LENGTH,
  MAX_MESSAGE_LENGTH,
  getDefaultInquirySubject,
  sanitizePlainText,
  validateInquiryInput,
} from '../src/lib/inquiries-validation.ts';
import { createTestDatabase } from '../src/lib/db.ts';
import {
  MAX_INQUIRY_PAGE_LIMIT,
  setInquiriesDatabase,
  saveGeneralInquiry,
  getGeneralInquiries,
  getGeneralInquirySummaries,
  isRapidDuplicateInquiry,
} from '../src/lib/inquiries-repository.ts';
import { MAX_INQUIRY_REQUEST_BYTES } from '../src/lib/inquiries-validation.ts';
import {
  POST as publicInquiriesPost,
  GET as publicInquiriesGet,
} from '../src/app/api/inquiries/route.ts';
import { GET as adminInquiriesGet } from '../src/app/api/admin/submissions/inquiries/route.ts';
import { createSessionToken } from '../src/lib/auth/session.ts';
import {
  readCsrfTokenFromCookie,
  extractSafeFieldErrors,
  resolveSafeHttpErrorMessage,
  submitInquiryRequest,
} from '../src/lib/inquiries-client.ts';
import { verifyCsrfRequest } from '../src/lib/security/csrf.ts';
import { CLUB_CONTACT_INFO, NAV_ITEMS } from '../src/data/navigation.ts';

const VALID_GENERAL_INPUT = {
  senderName: 'Amaya Perera',
  senderEmail: 'Amaya.Perera@Example.com',
  contactNumber: '+94 77 234 5678',
  inquiryType: 'GENERAL',
  subject: 'Community eye camp schedule',
  messageContent: 'Could you share the dates for the upcoming vision camp in Balangoda?',
};

const VALID_SPONSORSHIP_INPUT = {
  senderName: 'Ruwan Wickramasinghe',
  senderEmail: 'ruwan@balangodaexports.lk',
  contactNumber: '+94 45 228 7001',
  organizationName: 'Balangoda Exports Pvt Ltd',
  inquiryType: 'SPONSORSHIP',
  subject: 'Annual School Book Drive Sponsorship',
  messageContent: 'We would like to sponsor 200 school supply packs for rural primary students.',
};

describe('General Inquiry & Sponsorship Intake Phase 1 [LBW-52]', () => {
  describe('Types & Canonical Status Display', () => {
    it('supports all documented inquiry types and canonical statuses', () => {
      assert.deepStrictEqual(
        [...INQUIRY_TYPES],
        ['GENERAL', 'SPONSORSHIP', 'PARTNERSHIP', 'DONATION', 'FEEDBACK']
      );
      assert.deepStrictEqual([...INQUIRY_STATUSES], ['NEW', 'IN_PROGRESS', 'RESOLVED', 'SPAM']);
      assert.strictEqual(formatInquiryStatus('NEW'), 'New');
      assert.strictEqual(formatInquiryStatus('IN_PROGRESS'), 'In Progress');
      assert.strictEqual(formatInquiryStatus('RESOLVED'), 'Resolved');
      assert.strictEqual(formatInquiryStatus('SPAM'), 'Spam');
    });
  });

  describe('Valid General & Sponsorship Inquiries', () => {
    it('accepts a valid general inquiry and normalizes email & whitespace', () => {
      const result = validateInquiryInput({
        ...VALID_GENERAL_INPUT,
        senderName: '  Amaya Perera  ',
        senderEmail: '  AMAYA.PERERA@Example.COM  ',
      });

      assert.strictEqual(result.isValid, true);
      assert.deepStrictEqual(result.errors, {});
      assert.strictEqual(result.sanitizedData.senderName, 'Amaya Perera');
      assert.strictEqual(result.sanitizedData.senderEmail, 'amaya.perera@example.com');
      assert.strictEqual(result.sanitizedData.inquiryType, 'GENERAL');
      assert.strictEqual(result.sanitizedData.organizationName, null);
    });

    it('accepts a valid sponsorship inquiry with organization name', () => {
      const result = validateInquiryInput(VALID_SPONSORSHIP_INPUT);

      assert.strictEqual(result.isValid, true);
      assert.deepStrictEqual(result.errors, {});
      assert.strictEqual(result.sanitizedData.inquiryType, 'SPONSORSHIP');
      assert.strictEqual(result.sanitizedData.organizationName, 'Balangoda Exports Pvt Ltd');
      assert.strictEqual(result.sanitizedData.contactNumber, '+94 45 228 7001');
    });

    it('accepts all documented inquiry types case-insensitively', () => {
      for (const inquiryType of INQUIRY_TYPES) {
        const result = validateInquiryInput({
          ...VALID_GENERAL_INPUT,
          inquiryType: inquiryType.toLowerCase(),
          subject: undefined,
        });
        assert.strictEqual(result.isValid, true, `Expected ${inquiryType} to be valid`);
        assert.strictEqual(result.sanitizedData.inquiryType, inquiryType);
      }
    });
  });

  describe('Required Fields, Email, Phone & Enum Validation', () => {
    it('rejects missing required fields with clear field-level errors', () => {
      const result = validateInquiryInput({});

      assert.strictEqual(result.isValid, false);
      assert.ok(result.errors.senderName);
      assert.ok(result.errors.senderEmail);
      assert.ok(result.errors.inquiryType);
      assert.ok(result.errors.messageContent);
    });

    it('rejects malformed or non-object payloads', () => {
      for (const badPayload of [null, undefined, 'string', 42, true, ['array']]) {
        const result = validateInquiryInput(badPayload);
        assert.strictEqual(result.isValid, false);
        assert.ok(result.errors.form);
      }
    });

    it('rejects invalid email addresses', () => {
      for (const badEmail of [
        '',
        '   ',
        'invalid-email',
        'user@',
        '@example.com',
        'a b@test.com',
      ]) {
        const result = validateInquiryInput({
          ...VALID_GENERAL_INPUT,
          senderEmail: badEmail,
        });
        assert.strictEqual(result.isValid, false);
        assert.ok(result.errors.senderEmail, `Expected email error for "${badEmail}"`);
      }
    });

    it('allows optional phone to be omitted, null, or blank whitespace', () => {
      const omitted = validateInquiryInput({
        senderName: VALID_GENERAL_INPUT.senderName,
        senderEmail: VALID_GENERAL_INPUT.senderEmail,
        inquiryType: VALID_GENERAL_INPUT.inquiryType,
        messageContent: VALID_GENERAL_INPUT.messageContent,
      });
      assert.strictEqual(omitted.isValid, true);
      assert.strictEqual(omitted.sanitizedData.contactNumber, null);

      const asNull = validateInquiryInput({ ...VALID_GENERAL_INPUT, contactNumber: null });
      assert.strictEqual(asNull.isValid, true);
      assert.strictEqual(asNull.sanitizedData.contactNumber, null);

      const asBlank = validateInquiryInput({ ...VALID_GENERAL_INPUT, contactNumber: '   ' });
      assert.strictEqual(asBlank.isValid, true);
      assert.strictEqual(asBlank.sanitizedData.contactNumber, null);
    });

    it('rejects invalid phone numbers when provided', () => {
      for (const badPhone of ['123', 'call-me-now', '+94-abc-1234', '123456']) {
        const result = validateInquiryInput({
          ...VALID_GENERAL_INPUT,
          contactNumber: badPhone,
        });
        assert.strictEqual(result.isValid, false);
        assert.ok(result.errors.contactNumber, `Expected phone error for "${badPhone}"`);
      }
    });

    it('rejects invalid inquiry types', () => {
      for (const badType of ['', '   ', 'VOLUNTEER', 'OTHER', 'SUPPORT']) {
        const result = validateInquiryInput({
          ...VALID_GENERAL_INPUT,
          inquiryType: badType,
        });
        assert.strictEqual(result.isValid, false);
        assert.ok(result.errors.inquiryType, `Expected type error for "${badType}"`);
      }
    });

    it('rejects unexpected non-string field types', () => {
      const result = validateInquiryInput({
        senderName: 12345,
        senderEmail: ['bad@example.com'],
        contactNumber: 771234567,
        organizationName: { name: 'Org' },
        inquiryType: true,
        subject: 99,
        messageContent: { text: 'Hello' },
      });

      assert.strictEqual(result.isValid, false);
      assert.ok(result.errors.senderName);
      assert.ok(result.errors.senderEmail);
      assert.ok(result.errors.contactNumber);
      assert.ok(result.errors.organizationName);
      assert.ok(result.errors.inquiryType);
      assert.ok(result.errors.subject);
      assert.ok(result.errors.messageContent);
    });
  });

  describe('Field Length Boundaries', () => {
    it('enforces documented min/max length bounds without unnecessary restrictions', () => {
      const tooShortName = validateInquiryInput({
        ...VALID_GENERAL_INPUT,
        senderName: 'A'.repeat(MIN_SENDER_NAME_LENGTH - 1),
      });
      assert.strictEqual(tooShortName.isValid, false);
      assert.ok(tooShortName.errors.senderName);

      const exactMaxPayload = validateInquiryInput({
        senderName: 'N'.repeat(MAX_SENDER_NAME_LENGTH),
        senderEmail: `${'e'.repeat(MAX_SENDER_EMAIL_LENGTH - 12)}@example.com`,
        contactNumber: '+1 (234) 567-8901   23-45',
        organizationName: 'O'.repeat(MAX_ORGANIZATION_NAME_LENGTH),
        inquiryType: 'PARTNERSHIP',
        subject: 'S'.repeat(MAX_SUBJECT_LENGTH),
        messageContent: 'M'.repeat(MAX_MESSAGE_LENGTH),
      });
      assert.strictEqual(exactMaxPayload.isValid, true);

      const overName = validateInquiryInput({
        ...VALID_GENERAL_INPUT,
        senderName: 'N'.repeat(MAX_SENDER_NAME_LENGTH + 1),
      });
      assert.strictEqual(overName.isValid, false);
      assert.ok(overName.errors.senderName);

      const overEmail = validateInquiryInput({
        ...VALID_GENERAL_INPUT,
        senderEmail: `${'e'.repeat(MAX_SENDER_EMAIL_LENGTH - 11)}@example.com`,
      });
      assert.strictEqual(overEmail.isValid, false);
      assert.ok(overEmail.errors.senderEmail);

      const overPhone = validateInquiryInput({
        ...VALID_GENERAL_INPUT,
        contactNumber: '1'.repeat(MAX_CONTACT_NUMBER_LENGTH + 1),
      });
      assert.strictEqual(overPhone.isValid, false);
      assert.ok(overPhone.errors.contactNumber);

      const overOrg = validateInquiryInput({
        ...VALID_GENERAL_INPUT,
        organizationName: 'O'.repeat(MAX_ORGANIZATION_NAME_LENGTH + 1),
      });
      assert.strictEqual(overOrg.isValid, false);
      assert.ok(overOrg.errors.organizationName);

      const overSubject = validateInquiryInput({
        ...VALID_GENERAL_INPUT,
        subject: 'S'.repeat(MAX_SUBJECT_LENGTH + 1),
      });
      assert.strictEqual(overSubject.isValid, false);
      assert.ok(overSubject.errors.subject);

      const overMessage = validateInquiryInput({
        ...VALID_GENERAL_INPUT,
        messageContent: 'M'.repeat(MAX_MESSAGE_LENGTH + 1),
      });
      assert.strictEqual(overMessage.isValid, false);
      assert.ok(overMessage.errors.messageContent);
    });
  });

  describe('Sanitization, Default Subject, Honeypot & Protected Fields', () => {
    it('strips HTML tags, scripts, event handlers and dangerous schemes safely', () => {
      assert.strictEqual(
        sanitizePlainText('Hello <script>alert(1)</script><b>World</b>'),
        'Hello World'
      );

      const result = validateInquiryInput({
        senderName: 'Dr. Nimal <script>alert("xss")</script>Silva',
        senderEmail: 'nimal.silva@example.com',
        organizationName: '<img src=x onerror=alert(1)>Lions Partner Org',
        inquiryType: 'DONATION',
        subject: 'Support <a href="javascript:alert(1)">Clinic</a>',
        messageContent: 'We offer <b>medical</b> supplies & support for 2026!',
      });

      assert.strictEqual(result.isValid, true);
      assert.strictEqual(result.sanitizedData.senderName, 'Dr. Nimal Silva');
      assert.strictEqual(result.sanitizedData.organizationName, 'Lions Partner Org');
      assert.strictEqual(result.sanitizedData.subject, 'Support Clinic');
      assert.strictEqual(
        result.sanitizedData.messageContent,
        'We offer medical supplies & support for 2026!'
      );
    });

    it('rejects messages that become empty after script/tag stripping', () => {
      const result = validateInquiryInput({
        ...VALID_GENERAL_INPUT,
        messageContent: '<script>fetch("https://evil.test")</script>',
      });

      assert.strictEqual(result.isValid, false);
      assert.ok(result.errors.messageContent);
    });

    it('generates default subjects per inquiry type when subject is omitted or blank', () => {
      assert.strictEqual(getDefaultInquirySubject('GENERAL'), 'General Inquiry');
      assert.strictEqual(getDefaultInquirySubject('SPONSORSHIP'), 'Sponsorship Inquiry');
      assert.strictEqual(getDefaultInquirySubject('PARTNERSHIP'), 'Partnership Inquiry');
      assert.strictEqual(getDefaultInquirySubject('DONATION'), 'Donation Inquiry');
      assert.strictEqual(getDefaultInquirySubject('FEEDBACK'), 'Feedback Inquiry');

      const result = validateInquiryInput({
        senderName: VALID_SPONSORSHIP_INPUT.senderName,
        senderEmail: VALID_SPONSORSHIP_INPUT.senderEmail,
        inquiryType: 'SPONSORSHIP',
        subject: '   ',
        messageContent: VALID_SPONSORSHIP_INPUT.messageContent,
      });

      assert.strictEqual(result.isValid, true);
      assert.strictEqual(result.sanitizedData.subject, 'Sponsorship Inquiry');
    });

    it('rejects honeypot spam payloads safely without internal hints', () => {
      const botSubmission = validateInquiryInput({
        ...VALID_GENERAL_INPUT,
        website: 'https://spam.example.com',
      });
      assert.strictEqual(botSubmission.isValid, false);
      assert.strictEqual(botSubmission.isSpam, true);
      assert.ok(botSubmission.errors.form);
      assert.ok(!botSubmission.errors.form.toLowerCase().includes('honeypot'));

      const humanEmptyHoneypot = validateInquiryInput({
        ...VALID_GENERAL_INPUT,
        website: '',
      });
      assert.strictEqual(humanEmptyHoneypot.isValid, true);
    });

    it('rejects attempts to supply protected fields or prototype pollution keys', () => {
      for (const protectedField of [
        'status',
        'assigned_to',
        'assignedTo',
        'internal_notes',
        'internalNotes',
      ]) {
        const payload = { ...VALID_GENERAL_INPUT, [protectedField]: 'SPAM' };
        const result = validateInquiryInput(payload);
        assert.strictEqual(result.isValid, false, `Expected ${protectedField} to be rejected`);
        assert.ok(result.errors[protectedField]);
      }

      const protoPayload = JSON.parse(
        '{"__proto__":{"isAdmin":true},"senderName":"Test User","senderEmail":"t@example.com","inquiryType":"GENERAL","messageContent":"Hello"}'
      );
      const protoResult = validateInquiryInput(protoPayload);
      assert.strictEqual(protoResult.isValid, false);
      assert.ok(protoResult.errors.form);
    });
  });

  describe('SQLite Schema Initialization, Default Status & Constraints', () => {
    it('initializes general_inquiries columns and indexes idempotently', () => {
      const db = createTestDatabase();

      const columns = db.prepare('PRAGMA table_info(general_inquiries)').all();
      const columnNames = columns.map((col) => col.name);

      const expectedColumns = [
        'inquiry_id',
        'sender_name',
        'sender_email',
        'contact_number',
        'organization_name',
        'inquiry_type',
        'subject',
        'message_content',
        'status',
        'internal_notes',
        'assigned_to',
        'resolved_at',
        'submitted_at',
        'updated_at',
      ];

      assert.deepStrictEqual(columnNames, expectedColumns);

      const indexes = db.prepare('PRAGMA index_list(general_inquiries)').all();
      const indexNames = indexes.map((idx) => idx.name);
      assert.ok(indexNames.includes('idx_inquiries_status_date'));
      assert.ok(indexNames.includes('idx_inquiries_type_status'));
      assert.ok(indexNames.includes('idx_inquiries_email'));

      // Verify schema alignment against migration SQL
      const migrationPath = path.join(
        process.cwd(),
        'database',
        'migrations',
        '001_initial_schema.sql'
      );
      const migrationSql = fs.readFileSync(migrationPath, 'utf8');
      for (const col of expectedColumns) {
        assert.ok(
          migrationSql.includes(col),
          `SQLite column ${col} must align with 001_initial_schema.sql`
        );
      }
      for (const typeVal of INQUIRY_TYPES) {
        assert.ok(migrationSql.includes(`'${typeVal}'`));
      }
      for (const statusVal of INQUIRY_STATUSES) {
        assert.ok(migrationSql.includes(`'${statusVal}'`));
      }
    });

    it('defaults status to NEW and populates timestamps automatically', () => {
      const db = createTestDatabase();
      db.prepare(
        `
        INSERT INTO general_inquiries (
          inquiry_id, sender_name, sender_email, inquiry_type, subject, message_content
        ) VALUES (?, ?, ?, ?, ?, ?)
      `
      ).run(
        'inq-test-001',
        'Amaya Perera',
        'amaya@example.com',
        'GENERAL',
        'General Inquiry',
        'Hello Lions Club of Balangoda.'
      );

      const saved = db
        .prepare(
          'SELECT status, submitted_at, updated_at, contact_number FROM general_inquiries WHERE inquiry_id = ?'
        )
        .get('inq-test-001');

      assert.strictEqual(saved.status, 'NEW');
      assert.strictEqual(formatInquiryStatus(saved.status), 'New');
      assert.strictEqual(saved.contact_number, null);
      assert.ok(saved.submitted_at);
      assert.ok(saved.updated_at);
    });

    it('enforces CHECK, NOT NULL, and assigned_to ON DELETE SET NULL foreign key constraints', () => {
      const db = createTestDatabase();
      db.exec('PRAGMA foreign_keys = ON;');

      // Invalid inquiry_type check constraint
      assert.throws(() => {
        db.prepare(
          `
          INSERT INTO general_inquiries (
            inquiry_id, sender_name, sender_email, inquiry_type, subject, message_content
          ) VALUES (?, ?, ?, ?, ?, ?)
        `
        ).run('inq-bad-type', 'User', 'u@example.com', 'INVALID_TYPE', 'Subject', 'Body');
      });

      // Invalid status check constraint
      assert.throws(() => {
        db.prepare(
          `
          INSERT INTO general_inquiries (
            inquiry_id, sender_name, sender_email, inquiry_type, subject, message_content, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `
        ).run('inq-bad-status', 'User', 'u@example.com', 'GENERAL', 'Subject', 'Body', 'OPEN');
      });

      // NOT NULL subject constraint
      assert.throws(() => {
        db.prepare(
          `
          INSERT INTO general_inquiries (
            inquiry_id, sender_name, sender_email, inquiry_type, subject, message_content
          ) VALUES (?, ?, ?, ?, ?, ?)
        `
        ).run('inq-null-subject', 'User', 'u@example.com', 'GENERAL', null, 'Body');
      });

      // Missing assigned_to user violates foreign key
      assert.throws(() => {
        db.prepare(
          `
          INSERT INTO general_inquiries (
            inquiry_id, sender_name, sender_email, inquiry_type, subject, message_content, assigned_to
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `
        ).run('inq-bad-fk', 'User', 'u@example.com', 'GENERAL', 'Subject', 'Body', 'missing-user');
      });

      // Valid assigned_to user is cleared to NULL on delete (ON DELETE SET NULL)
      db.prepare(
        `INSERT INTO users (user_id, username, email, password_hash, full_name, role) VALUES (?, ?, ?, ?, ?, ?)`
      ).run('usr-inq-1', 'admin_inq', 'admin_inq@example.com', 'hash', 'Admin User', 'ADMIN');

      db.prepare(
        `
        INSERT INTO general_inquiries (
          inquiry_id, sender_name, sender_email, inquiry_type, subject, message_content, assigned_to
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `
      ).run('inq-fk-ok', 'User', 'u@example.com', 'SPONSORSHIP', 'Sponsor', 'Body', 'usr-inq-1');

      db.prepare('DELETE FROM users WHERE user_id = ?').run('usr-inq-1');

      const row = db
        .prepare('SELECT assigned_to FROM general_inquiries WHERE inquiry_id = ?')
        .get('inq-fk-ok');
      assert.strictEqual(row.assigned_to, null);
    });
  });
});

describe('General Inquiry & Sponsorship Intake Phase 2 [LBW-52]', () => {
  let testDb;
  let adminToken;
  let editorToken;

  before(() => {
    process.env.NEXTAUTH_SECRET =
      process.env.NEXTAUTH_SECRET ||
      'inquiries-test-suite-ephemeral-signing-secret-key-2026-32bytes';
    testDb = createTestDatabase();
    setInquiriesDatabase(testDb);

    adminToken = createSessionToken({
      userId: 'usr-inq-admin',
      username: 'inq_admin',
      email: 'admin@balangodalions.org',
      fullName: 'Club Administrator',
      role: 'ADMIN',
      isActive: true,
    });

    editorToken = createSessionToken({
      userId: 'usr-inq-editor',
      username: 'inq_editor',
      email: 'editor@balangodalions.org',
      fullName: 'Club Editor',
      role: 'EDITOR',
      isActive: true,
    });
  });

  beforeEach(() => {
    setInquiriesDatabase(testDb);
    testDb.exec('DELETE FROM general_inquiries;');
  });

  after(() => {
    setInquiriesDatabase(null);
    testDb.close();
  });

  describe('Repository Persistence, Ordering, Filtering & Duplicate Protection', () => {
    it('persists valid inquiries with generated IDs, timestamps, and canonical NEW status', () => {
      const saveRes = saveGeneralInquiry(VALID_SPONSORSHIP_INPUT);

      assert.strictEqual(saveRes.success, true);
      assert.strictEqual(saveRes.isDuplicate, false);
      assert.ok(saveRes.inquiryId && saveRes.inquiryId.startsWith('inq_'));

      const page = getGeneralInquiries();
      assert.strictEqual(page.total, 1);
      assert.strictEqual(page.items.length, 1);

      const stored = page.items[0];
      assert.strictEqual(stored.inquiryId, saveRes.inquiryId);
      assert.strictEqual(stored.senderName, VALID_SPONSORSHIP_INPUT.senderName);
      assert.strictEqual(stored.senderEmail, 'ruwan@balangodaexports.lk');
      assert.strictEqual(stored.contactNumber, VALID_SPONSORSHIP_INPUT.contactNumber);
      assert.strictEqual(stored.organizationName, VALID_SPONSORSHIP_INPUT.organizationName);
      assert.strictEqual(stored.inquiryType, 'SPONSORSHIP');
      assert.strictEqual(stored.subject, VALID_SPONSORSHIP_INPUT.subject);
      assert.strictEqual(stored.messageContent, VALID_SPONSORSHIP_INPUT.messageContent);
      assert.strictEqual(stored.status, 'NEW');
      assert.strictEqual(stored.internalNotes, null);
      assert.strictEqual(stored.assignedTo, null);
      assert.strictEqual(stored.resolvedAt, null);
      assert.ok(!Number.isNaN(Date.parse(stored.submittedAt)));
      assert.ok(!Number.isNaN(Date.parse(stored.updatedAt)));
    });

    it('detects rapid duplicate submissions while permitting distinct inquiries from the same email', () => {
      const first = saveGeneralInquiry(VALID_GENERAL_INPUT);
      assert.strictEqual(first.success, true);

      assert.strictEqual(isRapidDuplicateInquiry(VALID_GENERAL_INPUT), true);

      const duplicate = saveGeneralInquiry(VALID_GENERAL_INPUT);
      assert.strictEqual(duplicate.success, false);
      assert.strictEqual(duplicate.isDuplicate, true);

      // Distinct subject/type from same email must be allowed immediately
      const secondLegit = saveGeneralInquiry({
        ...VALID_GENERAL_INPUT,
        inquiryType: 'SPONSORSHIP',
        subject: 'Sponsorship support for school supplies',
        messageContent: 'Our company also wishes to sponsor 50 book packs.',
      });
      assert.strictEqual(secondLegit.success, true);
      assert.strictEqual(secondLegit.isDuplicate, false);
      assert.notStrictEqual(secondLegit.inquiryId, first.inquiryId);
      assert.strictEqual(getGeneralInquiries().total, 2);
    });

    it('supports bounded pagination and deterministic newest-first ordering', () => {
      const ids = [];
      for (let i = 1; i <= 5; i += 1) {
        const saved = saveGeneralInquiry({
          ...VALID_GENERAL_INPUT,
          senderEmail: `sender${i}@example.com`,
          subject: `Inquiry #${i}`,
          messageContent: `Inquiry message body #${i}`,
        });
        assert.strictEqual(saved.success, true);
        ids.push(saved.inquiryId);
      }

      const page1 = getGeneralInquiries({ limit: 2, offset: 0 });
      const page2 = getGeneralInquiries({ limit: 2, offset: 2 });
      const clampedHigh = getGeneralInquiries({ limit: 500, offset: -5 });

      assert.strictEqual(page1.total, 5);
      assert.strictEqual(page1.limit, 2);
      assert.strictEqual(page1.offset, 0);
      assert.deepStrictEqual(
        page1.items.map((item) => item.inquiryId),
        [ids[4], ids[3]]
      );
      assert.deepStrictEqual(
        page2.items.map((item) => item.inquiryId),
        [ids[2], ids[1]]
      );
      assert.strictEqual(clampedHigh.limit, MAX_INQUIRY_PAGE_LIMIT);
      assert.strictEqual(clampedHigh.offset, 0);
    });
  });

  describe('Public Intake API: POST & GET /api/inquiries', () => {
    it('accepts anonymous general inquiry submission with 201 and minimal response payload', async () => {
      const req = new Request('https://portal.balangodalions.org/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName: VALID_GENERAL_INPUT.senderName,
          senderEmail: VALID_GENERAL_INPUT.senderEmail,
          inquiryType: 'GENERAL',
          messageContent: VALID_GENERAL_INPUT.messageContent,
        }),
      });

      const res = await publicInquiriesPost(req);
      assert.strictEqual(res.status, 201);

      const json = await res.json();
      assert.strictEqual(json.success, true);
      assert.ok(json.inquiryId && json.inquiryId.startsWith('inq_'));
      assert.ok(json.message);
      // Do not echo personal data unnecessarily
      assert.strictEqual(json.senderEmail, undefined);
      assert.strictEqual(json.contactNumber, undefined);
      assert.strictEqual(json.messageContent, undefined);

      const saved = getGeneralInquiries().items[0];
      assert.strictEqual(saved.inquiryId, json.inquiryId);
      assert.strictEqual(saved.status, 'NEW');
      assert.strictEqual(saved.contactNumber, null);
      assert.strictEqual(saved.subject, 'General Inquiry');
    });

    it('accepts sponsorship inquiry submission and stores optional fields', async () => {
      const req = new Request('https://portal.balangodalions.org/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(VALID_SPONSORSHIP_INPUT),
      });

      const res = await publicInquiriesPost(req);
      assert.strictEqual(res.status, 201);

      const json = await res.json();
      const saved = getGeneralInquiries().items.find((item) => item.inquiryId === json.inquiryId);
      assert.ok(saved);
      assert.strictEqual(saved.inquiryType, 'SPONSORSHIP');
      assert.strictEqual(saved.organizationName, VALID_SPONSORSHIP_INPUT.organizationName);
      assert.strictEqual(saved.contactNumber, VALID_SPONSORSHIP_INPUT.contactNumber);
      assert.strictEqual(saved.status, 'NEW');
    });

    it('rejects malformed or empty JSON with 400 Bad Request', async () => {
      for (const badBody of ['{broken-json', '', 'null', '[]']) {
        const req = new Request('https://portal.balangodalions.org/api/inquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: badBody,
        });
        const res = await publicInquiriesPost(req);
        assert.strictEqual(res.status, 400);
        const json = await res.json();
        assert.strictEqual(json.success, false);
        assert.ok(json.message);
      }
    });

    it('returns 400 with field-level validation errors on invalid submission', async () => {
      const req = new Request('https://portal.balangodalions.org/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName: 'A',
          senderEmail: 'not-valid',
          contactNumber: 'bad-phone',
          inquiryType: 'INVALID',
          messageContent: '',
          status: 'RESOLVED',
        }),
      });

      const res = await publicInquiriesPost(req);
      assert.strictEqual(res.status, 400);

      const json = await res.json();
      assert.strictEqual(json.success, false);
      assert.strictEqual(json.error, 'ValidationError');
      assert.ok(json.errors.senderName);
      assert.ok(json.errors.senderEmail);
      assert.ok(json.errors.contactNumber);
      assert.ok(json.errors.inquiryType);
      assert.ok(json.errors.messageContent);
      assert.ok(json.errors.status);
      assert.strictEqual(getGeneralInquiries().total, 0);
    });

    it('returns 413 Payload Too Large when request exceeds size limit and 400 for >5000 char message', async () => {
      const oversizedPayload = JSON.stringify({
        ...VALID_GENERAL_INPUT,
        messageContent: 'X'.repeat(MAX_INQUIRY_REQUEST_BYTES + 1024),
      });

      const reqTooLarge = new Request('https://portal.balangodalions.org/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: oversizedPayload,
      });
      const res413 = await publicInquiriesPost(reqTooLarge);
      assert.strictEqual(res413.status, 413);
      const json413 = await res413.json();
      assert.strictEqual(json413.success, false);
      assert.strictEqual(json413.error, 'PayloadTooLarge');

      const headerReqTooLarge = new Request('https://portal.balangodalions.org/api/inquiries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': String(MAX_INQUIRY_REQUEST_BYTES + 500),
        },
        body: JSON.stringify(VALID_GENERAL_INPUT),
      });
      const resHeader413 = await publicInquiriesPost(headerReqTooLarge);
      assert.strictEqual(resHeader413.status, 413);

      const overMsgReq = new Request('https://portal.balangodalions.org/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...VALID_GENERAL_INPUT,
          messageContent: 'M'.repeat(MAX_MESSAGE_LENGTH + 1),
        }),
      });
      const res400 = await publicInquiriesPost(overMsgReq);
      assert.strictEqual(res400.status, 400);
      const json400 = await res400.json();
      assert.ok(json400.errors.messageContent);
      assert.strictEqual(getGeneralInquiries().total, 0);
    });

    it('rejects honeypot spam without writing to the database', async () => {
      const req = new Request('https://portal.balangodalions.org/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...VALID_GENERAL_INPUT,
          website: 'https://bot-promo.example.com',
        }),
      });

      const res = await publicInquiriesPost(req);
      assert.strictEqual(res.status, 400);
      const json = await res.json();
      assert.strictEqual(json.success, false);
      assert.ok(!json.message.toLowerCase().includes('honeypot'));
      assert.strictEqual(getGeneralInquiries().total, 0);
    });

    it('returns 429 for rapid duplicate submission but accepts distinct inquiry from same email', async () => {
      const req1 = new Request('https://portal.balangodalions.org/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(VALID_GENERAL_INPUT),
      });
      const res1 = await publicInquiriesPost(req1);
      assert.strictEqual(res1.status, 201);

      const reqDup = new Request('https://portal.balangodalions.org/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(VALID_GENERAL_INPUT),
      });
      const resDup = await publicInquiriesPost(reqDup);
      assert.strictEqual(resDup.status, 429);
      const jsonDup = await resDup.json();
      assert.strictEqual(jsonDup.duplicate, true);

      const reqDistinct = new Request('https://portal.balangodalions.org/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...VALID_GENERAL_INPUT,
          inquiryType: 'PARTNERSHIP',
          subject: 'District School Partnership',
          messageContent: 'Following up with a separate partnership proposal.',
        }),
      });
      const resDistinct = await publicInquiriesPost(reqDistinct);
      assert.strictEqual(resDistinct.status, 201);
      assert.strictEqual(getGeneralInquiries().total, 2);
    });

    it('resists SQL injection strings safely using parameterized queries', async () => {
      const sqliPayload = {
        senderName: "Robert'); DROP TABLE general_inquiries; --",
        senderEmail: 'sqli@example.com',
        inquiryType: 'GENERAL',
        subject: "Test' OR '1'='1",
        messageContent: "Message with SQL '; DELETE FROM users WHERE '1'='1",
      };

      const req = new Request('https://portal.balangodalions.org/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sqliPayload),
      });

      const res = await publicInquiriesPost(req);
      assert.strictEqual(res.status, 201);

      const page = getGeneralInquiries();
      assert.strictEqual(page.total, 1);
      assert.strictEqual(page.items[0].senderName, sqliPayload.senderName);
      assert.strictEqual(page.items[0].subject, sqliPayload.subject);
    });

    it('returns generic 500 error in both development and production when DB fails', async () => {
      const brokenDb = new DatabaseSync(':memory:');
      const originalEnv = process.env.NODE_ENV;

      try {
        setInquiriesDatabase(brokenDb);
        setSharedRevocationStore(getRevocationStore());

        for (const envMode of ['development', 'production']) {
          process.env.NODE_ENV = envMode;
          const req = new Request('https://portal.balangodalions.org/api/inquiries', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(VALID_GENERAL_INPUT),
          });

          const res = await publicInquiriesPost(req);
          assert.strictEqual(res.status, 500);
          const rawText = await res.text();
          const json = JSON.parse(rawText);

          assert.strictEqual(json.success, false);
          assert.ok(json.trackingId);
          assert.ok(!rawText.includes('SQLITE'));
          assert.ok(!rawText.includes('no such table'));
          assert.ok(!rawText.includes('general_inquiries'));
          assert.ok(!rawText.includes('src/lib'));
        }
      } finally {
        process.env.NODE_ENV = originalEnv;
        setSharedRevocationStore(null);
        setInquiriesDatabase(testDb);
        brokenDb.close();
      }
    });

    it('blocks public GET /api/inquiries enumeration with 405 Method Not Allowed', async () => {
      saveGeneralInquiry(VALID_GENERAL_INPUT);

      const res = await publicInquiriesGet();
      assert.strictEqual(res.status, 405);
      assert.ok(res.headers.get('cache-control')?.includes('no-store'));

      const json = await res.json();
      assert.strictEqual(json.success, false);
      assert.strictEqual(json.data, undefined);
    });
  });

  describe('Protected Admin API: GET /api/admin/submissions/inquiries', () => {
    it('rejects unauthenticated and forged/invalid session requests with 401', async () => {
      const unauthReq = new Request(
        'https://portal.balangodalions.org/api/admin/submissions/inquiries'
      );
      const unauthRes = await adminInquiriesGet(unauthReq);
      assert.strictEqual(unauthRes.status, 401);
      assert.ok(unauthRes.headers.get('cache-control')?.includes('no-store'));

      const forgedReq = new Request(
        'https://portal.balangodalions.org/api/admin/submissions/inquiries',
        { headers: { Authorization: 'Bearer forged.invalid.signature' } }
      );
      const forgedRes = await adminInquiriesGet(forgedReq);
      assert.strictEqual(forgedRes.status, 401);

      const tamperedParts = adminToken.split('.');
      tamperedParts[2] = 'tamperedSignatureValue';
      const tamperedReq = new Request(
        'https://portal.balangodalions.org/api/admin/submissions/inquiries',
        { headers: { Authorization: `Bearer ${tamperedParts.join('.')}` } }
      );
      const tamperedRes = await adminInquiriesGet(tamperedReq);
      assert.strictEqual(tamperedRes.status, 401);
    });

    it('rejects EDITOR role requests with 403 Forbidden', async () => {
      saveGeneralInquiry(VALID_GENERAL_INPUT);

      const editorReq = new Request(
        'https://portal.balangodalions.org/api/admin/submissions/inquiries',
        { headers: { Authorization: `Bearer ${editorToken}` } }
      );
      const editorRes = await adminInquiriesGet(editorReq);
      assert.strictEqual(editorRes.status, 403);
      assert.ok(editorRes.headers.get('cache-control')?.includes('no-store'));

      const json = await editorRes.json();
      assert.strictEqual(json.success, false);
      assert.strictEqual(json.data, undefined);
    });

    it('allows authorized ADMIN retrieval with Bearer token or session cookie and enforces private cache headers', async () => {
      saveGeneralInquiry(VALID_GENERAL_INPUT);
      saveGeneralInquiry(VALID_SPONSORSHIP_INPUT);

      const bearerReq = new Request(
        'https://portal.balangodalions.org/api/admin/submissions/inquiries',
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
      const bearerRes = await adminInquiriesGet(bearerReq);
      assert.strictEqual(bearerRes.status, 200);
      assert.strictEqual(
        bearerRes.headers.get('cache-control'),
        'no-store, no-cache, must-revalidate, private'
      );
      assert.strictEqual(bearerRes.headers.get('pragma'), 'no-cache');
      assert.strictEqual(bearerRes.headers.get('expires'), '0');
      assert.strictEqual(bearerRes.headers.get('x-content-type-options'), 'nosniff');

      const bearerJson = await bearerRes.json();
      assert.strictEqual(bearerJson.success, true);
      assert.strictEqual(bearerJson.count, 2);
      assert.strictEqual(bearerJson.pagination.total, 2);

      const cookieReq = new Request(
        'https://portal.balangodalions.org/api/admin/submissions/inquiries',
        { headers: { Cookie: `lions_session_token=${adminToken}` } }
      );
      const cookieRes = await adminInquiriesGet(cookieReq);
      assert.strictEqual(cookieRes.status, 200);
      const cookieJson = await cookieRes.json();
      assert.strictEqual(cookieJson.count, 2);
    });

    it('supports filtered pagination and rejects invalid status, type, limit, and offset query parameters', async () => {
      saveGeneralInquiry(VALID_GENERAL_INPUT);
      saveGeneralInquiry(VALID_SPONSORSHIP_INPUT);
      saveGeneralInquiry({
        ...VALID_GENERAL_INPUT,
        senderEmail: 'donor@example.com',
        inquiryType: 'DONATION',
        subject: 'Medical equipment donation',
        messageContent: 'Can we donate wheelchairs?',
      });

      const filteredReq = new Request(
        'https://portal.balangodalions.org/api/admin/submissions/inquiries?status=NEW&type=SPONSORSHIP&limit=10&offset=0',
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
      const filteredRes = await adminInquiriesGet(filteredReq);
      assert.strictEqual(filteredRes.status, 200);
      const filteredJson = await filteredRes.json();
      assert.strictEqual(filteredJson.count, 1);
      assert.strictEqual(filteredJson.pagination.total, 1);
      assert.strictEqual(filteredJson.data[0].inquiryType, 'SPONSORSHIP');

      for (const badQuery of [
        'status=OPEN',
        'type=UNKNOWN',
        'limit=0',
        'limit=101',
        'limit=abc',
        'offset=-1',
        'offset=xyz',
      ]) {
        const badReq = new Request(
          `https://portal.balangodalions.org/api/admin/submissions/inquiries?${badQuery}`,
          { headers: { Authorization: `Bearer ${adminToken}` } }
        );
        const badRes = await adminInquiriesGet(badReq);
        assert.strictEqual(badRes.status, 400, `Expected 400 for query "${badQuery}"`);
        const badJson = await badRes.json();
        assert.strictEqual(badJson.success, false);
        assert.strictEqual(badJson.error, 'ValidationError');
      }
    });

    it('returns safe 500 errors without DB internals on admin GET failures in dev and prod', async () => {
      const brokenDb = new DatabaseSync(':memory:');
      const originalEnv = process.env.NODE_ENV;

      try {
        setInquiriesDatabase(brokenDb);
        setSharedRevocationStore(getRevocationStore());

        for (const envMode of ['development', 'production']) {
          process.env.NODE_ENV = envMode;
          const req = new Request(
            'https://portal.balangodalions.org/api/admin/submissions/inquiries',
            { headers: { Authorization: `Bearer ${adminToken}` } }
          );
          const res = await adminInquiriesGet(req);
          assert.strictEqual(res.status, 500);
          assert.strictEqual(
            res.headers.get('cache-control'),
            'no-store, no-cache, must-revalidate, private'
          );

          const rawText = await res.text();
          const json = JSON.parse(rawText);
          assert.strictEqual(json.success, false);
          assert.ok(json.trackingId);
          assert.ok(!rawText.includes('SQLITE'));
          assert.ok(!rawText.includes('no such table'));
          assert.ok(!rawText.includes('general_inquiries'));
        }
      } finally {
        process.env.NODE_ENV = originalEnv;
        setSharedRevocationStore(null);
        setInquiriesDatabase(testDb);
        brokenDb.close();
      }
    });
  });
});

describe('General Inquiry & Sponsorship Intake Phase 3 [LBW-52]', () => {
  const CONTACT_PAGE_PATH = path.join(process.cwd(), 'src', 'app', 'contact', 'page.tsx');
  const INQUIRY_FORM_PATH = path.join(
    process.cwd(),
    'src',
    'components',
    'forms',
    'InquiryForm.tsx'
  );

  describe('Behavioral Client Submission, Error Mapping & CSRF Tests', () => {
    let phase3Db;

    before(() => {
      phase3Db = createTestDatabase();
      setInquiriesDatabase(phase3Db);
    });

    beforeEach(() => {
      setInquiriesDatabase(phase3Db);
      phase3Db.exec('DELETE FROM general_inquiries;');
    });

    after(() => {
      setInquiriesDatabase(null);
      phase3Db.close();
    });

    const baseFormFields = {
      senderName: 'Amaya Perera',
      senderEmail: 'Amaya.Perera@Example.com',
      contactNumber: '+94 77 234 5678',
      organizationName: 'Balangoda Business Guild',
      inquiryType: 'SPONSORSHIP',
      subject: '',
      messageContent: 'We would like to sponsor the upcoming medical camp.',
      website: '',
    };

    it('supports all documented inquiry type labels including Sponsorship', () => {
      assert.strictEqual(INQUIRY_TYPE_LABELS.GENERAL, 'General Inquiry');
      assert.strictEqual(INQUIRY_TYPE_LABELS.SPONSORSHIP, 'Sponsorship');
      assert.strictEqual(INQUIRY_TYPE_LABELS.PARTNERSHIP, 'Partnership');
      assert.strictEqual(INQUIRY_TYPE_LABELS.DONATION, 'Donation');
      assert.strictEqual(INQUIRY_TYPE_LABELS.FEEDBACK, 'Feedback');
      assert.ok(INQUIRY_TYPES.includes('SPONSORSHIP'));
    });

    it('submits exact Phase 2 payload to POST /api/inquiries and handles 201 confirmation', async () => {
      let capturedUrl = '';
      let capturedInit = null;

      const mockFetch = async (url, init) => {
        capturedUrl = String(url);
        capturedInit = init;
        const req = new Request(`https://portal.balangodalions.org${url}`, init);
        return publicInquiriesPost(req);
      };

      const outcome = await submitInquiryRequest(baseFormFields, { fetchImpl: mockFetch });

      assert.strictEqual(capturedUrl, '/api/inquiries');
      assert.strictEqual(capturedInit.method, 'POST');
      assert.strictEqual(capturedInit.credentials, 'same-origin');

      const sentBody = JSON.parse(capturedInit.body);
      assert.deepStrictEqual(Object.keys(sentBody).sort(), [
        'contactNumber',
        'inquiryType',
        'messageContent',
        'organizationName',
        'senderEmail',
        'senderName',
        'website',
      ]);
      assert.strictEqual(sentBody.inquiryType, 'SPONSORSHIP');
      assert.strictEqual(sentBody.senderEmail, 'amaya.perera@example.com');

      assert.strictEqual(outcome.ok, true);
      assert.ok(outcome.inquiryId && outcome.inquiryId.startsWith('inq_'));
      assert.ok(outcome.message.includes('Lions Club of Balangoda'));
      assert.deepStrictEqual(outcome.fieldErrors, {});
      assert.strictEqual(outcome.generalError, null);
    });

    it('blocks invalid client inputs without calling fetch and returns field-level errors', async () => {
      let fetchCalled = false;
      const outcome = await submitInquiryRequest(
        {
          senderName: '',
          senderEmail: 'bad-email',
          contactNumber: '',
          organizationName: '',
          inquiryType: '',
          subject: '',
          messageContent: '',
          website: '',
        },
        {
          fetchImpl: async () => {
            fetchCalled = true;
            return new Response();
          },
        }
      );

      assert.strictEqual(fetchCalled, false);
      assert.strictEqual(outcome.ok, false);
      assert.ok(outcome.fieldErrors.senderName);
      assert.ok(outcome.fieldErrors.senderEmail);
      assert.ok(outcome.fieldErrors.inquiryType);
      assert.ok(outcome.fieldErrors.messageContent);
    });

    it('maps HTTP 400 field errors cleanly and filters unknown error keys', async () => {
      assert.deepStrictEqual(
        extractSafeFieldErrors({
          senderEmail: 'Enter a valid email.',
          internalStack: 'should be stripped',
          status: 'ignored',
        }),
        { senderEmail: 'Enter a valid email.' }
      );

      const outcome = await submitInquiryRequest(baseFormFields, {
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              success: false,
              error: 'ValidationError',
              errors: {
                senderEmail: 'Server rejected email domain.',
                sqlQuery: 'SELECT * FROM general_inquiries',
              },
            }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          ),
      });

      assert.strictEqual(outcome.ok, false);
      assert.deepStrictEqual(outcome.fieldErrors, {
        senderEmail: 'Server rejected email domain.',
      });
      assert.strictEqual(outcome.generalError, null);
    });

    it('maps HTTP 403, 413, 429, 500, malformed JSON, and network failures to safe user messages', async () => {
      for (const statusCode of [403, 413, 429, 500]) {
        const outcome = await submitInquiryRequest(baseFormFields, {
          fetchImpl: async () =>
            new Response(
              JSON.stringify({
                success: false,
                message:
                  statusCode === 500
                    ? 'SQLITE_ERROR: raw internal detail'
                    : statusCode === 429
                      ? 'Please wait a few minutes before resending.'
                      : undefined,
              }),
              { status: statusCode, headers: { 'Content-Type': 'application/json' } }
            ),
        });

        assert.strictEqual(outcome.ok, false);
        assert.ok(outcome.generalError);
        assert.ok(!outcome.generalError.includes('SQLITE_ERROR'));
      }

      assert.ok(resolveSafeHttpErrorMessage(403).includes('security check'));
      assert.ok(resolveSafeHttpErrorMessage(413).includes('maximum allowed size'));
      assert.ok(resolveSafeHttpErrorMessage(500, 'raw stack').includes('temporary server issue'));

      const malformedJsonOutcome = await submitInquiryRequest(baseFormFields, {
        fetchImpl: async () => new Response('<html>502 Bad Gateway</html>', { status: 502 }),
      });
      assert.strictEqual(malformedJsonOutcome.ok, false);
      assert.ok(malformedJsonOutcome.generalError?.includes('temporary server issue'));
      assert.ok(!malformedJsonOutcome.generalError?.includes('Bad Gateway'));

      const networkErrorOutcome = await submitInquiryRequest(baseFormFields, {
        fetchImpl: async () => {
          throw new TypeError('Failed to fetch');
        },
      });
      assert.strictEqual(networkErrorOutcome.ok, false);
      assert.ok(networkErrorOutcome.generalError?.includes('internet connection'));
    });

    it('reads CSRF cookie and attaches matching x-csrf-token accepted by verifyCsrfRequest', async () => {
      const token = 'csrf-token-value-123456';
      assert.strictEqual(
        readCsrfTokenFromCookie(`other=1; lions_csrf_token=${encodeURIComponent(token)}; a=b`),
        token
      );
      assert.strictEqual(readCsrfTokenFromCookie('session=abc'), null);

      let sentHeaders = {};
      await submitInquiryRequest(baseFormFields, {
        cookieString: `lions_csrf_token=${token}`,
        fetchImpl: async (_url, init) => {
          sentHeaders = init.headers;
          return new Response(JSON.stringify({ success: true, inquiryId: 'inq_1' }), {
            status: 201,
          });
        },
      });

      assert.strictEqual(sentHeaders['x-csrf-token'], token);

      const csrfPass = verifyCsrfRequest({
        method: 'POST',
        headers: {
          host: 'portal.balangodalions.org',
          origin: 'https://portal.balangodalions.org',
          'sec-fetch-site': 'same-origin',
          cookie: `lions_csrf_token=${token}`,
          'x-csrf-token': token,
        },
      });
      assert.strictEqual(csrfPass.valid, true);

      const csrfCrossSite = verifyCsrfRequest({
        method: 'POST',
        headers: {
          host: 'portal.balangodalions.org',
          origin: 'https://evil.example',
          'sec-fetch-site': 'cross-site',
        },
      });
      assert.strictEqual(csrfCrossSite.valid, false);
      assert.strictEqual(csrfCrossSite.statusCode, 403);
    });
  });

  describe('Static Source Assertions: Contact Page & InquiryForm Structure', () => {
    it('contact page exists, connects to CLUB_CONTACT_INFO and InquiryForm, and links /contact in navigation', () => {
      assert.ok(fs.existsSync(CONTACT_PAGE_PATH), 'src/app/contact/page.tsx must exist');
      assert.ok(
        NAV_ITEMS.some((item) => item.href === '/contact'),
        'Navbar/Footer NAV_ITEMS must link to /contact'
      );

      const pageSource = fs.readFileSync(CONTACT_PAGE_PATH, 'utf8');
      assert.ok(pageSource.includes('CLUB_CONTACT_INFO'));
      assert.ok(pageSource.includes(`mailto:\${CLUB_CONTACT_INFO.email}`));
      assert.ok(pageSource.includes('<InquiryForm />'));
      assert.ok(pageSource.includes('overflow-x-hidden'));
      assert.ok(pageSource.includes('href="/volunteer"'));
      assert.ok(!pageSource.includes('<main'), 'Contact page must not nest a duplicate <main> tag');
      // Ensure no fictional telephone numbers were invented on contact page
      assert.ok(!pageSource.includes('+94 45 228'));
      assert.ok(CLUB_CONTACT_INFO.email.length > 0);
    });

    it('InquiryForm declares all required/optional fields, sponsorship options, labels, and ARIA states', () => {
      assert.ok(fs.existsSync(INQUIRY_FORM_PATH), 'InquiryForm.tsx must exist');
      const formSource = fs.readFileSync(INQUIRY_FORM_PATH, 'utf8');

      for (const fieldId of [
        'senderName',
        'senderEmail',
        'contactNumber',
        'organizationName',
        'inquiryType',
        'subject',
        'messageContent',
      ]) {
        assert.ok(formSource.includes(`id="${fieldId}"`), `Missing id="${fieldId}"`);
        assert.ok(
          formSource.includes(`htmlFor="${fieldId}"`),
          `Missing label htmlFor="${fieldId}"`
        );
      }

      assert.ok(formSource.includes('INQUIRY_TYPES'));
      assert.ok(formSource.includes('INQUIRY_TYPE_LABELS'));
      assert.ok(formSource.includes('Sponsorship'));
      assert.ok(formSource.includes('(Optional)'));
      assert.ok(formSource.includes('aria-invalid'));
      assert.ok(formSource.includes('aria-describedby'));
      assert.ok(formSource.includes('role="alert"'));
      assert.ok(formSource.includes('role="status"'));
      assert.ok(formSource.includes('aria-live="polite"'));
      assert.ok(formSource.includes('aria-busy={isSubmitting}'));
      assert.ok(formSource.includes('focus-visible:'));
    });

    it('InquiryForm enforces accessible honeypot, double-submit guard, reset flow, and privacy notice', () => {
      const formSource = fs.readFileSync(INQUIRY_FORM_PATH, 'utf8');

      assert.ok(formSource.includes('id="website"'));
      assert.ok(formSource.includes('tabIndex={-1}'));
      assert.ok(formSource.includes('aria-hidden="true"'));
      assert.ok(formSource.includes('autoComplete="off"'));

      assert.ok(formSource.includes('submittingRef.current'));
      assert.ok(formSource.includes('disabled={isSubmitting}'));
      assert.ok(formSource.includes('Submit Another Inquiry'));
      assert.ok(formSource.includes('handleReset'));
      assert.ok(formSource.includes('Inquiry Reference ID'));
      assert.ok(formSource.includes('authorized Lions Club of Balangoda administrators'));
      assert.ok(!formSource.includes('24 hours'));
      assert.ok(!formSource.includes('within 2 business days'));
    });
  });
});

describe('General Inquiry & Sponsorship Intake Phase 4 Hardening [LBW-52]', () => {
  let testDb;
  let adminToken;
  let editorToken;

  before(() => {
    process.env.NEXTAUTH_SECRET =
      process.env.NEXTAUTH_SECRET ||
      'inquiries-test-suite-ephemeral-signing-secret-key-2026-32bytes';
    testDb = createTestDatabase();
    setInquiriesDatabase(testDb);

    adminToken = createSessionToken({
      userId: 'usr-inq-admin-p4',
      username: 'inq_admin_p4',
      email: 'admin-p4@balangodalions.org',
      fullName: 'Phase 4 Admin',
      role: 'ADMIN',
      isActive: true,
    });

    editorToken = createSessionToken({
      userId: 'usr-inq-editor-p4',
      username: 'inq_editor_p4',
      email: 'editor-p4@balangodalions.org',
      fullName: 'Phase 4 Editor',
      role: 'EDITOR',
      isActive: true,
    });
  });

  beforeEach(() => {
    setInquiriesDatabase(testDb);
    testDb.exec('DELETE FROM general_inquiries;');
  });

  after(() => {
    setInquiriesDatabase(null);
    testDb.close();
  });

  describe('Task 1: Streaming Request Body Size Protection', () => {
    it('accepts valid streamed JSON without Content-Length and decodes split multibyte UTF-8 chunks', async () => {
      const payloadText = JSON.stringify({
        senderName: 'කසුන් පෙරේරා',
        senderEmail: 'kasun.utf8@example.com',
        inquiryType: 'SPONSORSHIP',
        subject: 'සිංහල 🦁 Sponsorship Proposal',
        messageContent: 'අපගේ ආයතනය බලංගොඩ සිංහ සමාජයේ ව්‍යාපෘතියට දායක වීමට කැමතියි 🦁.',
      });
      const encoded = Buffer.from(payloadText, 'utf8');
      // Split right inside multi-byte UTF-8 characters to verify incremental TextDecoder state
      const chunk1 = encoded.subarray(0, 23);
      const chunk2 = encoded.subarray(23, 61);
      const chunk3 = encoded.subarray(61);

      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(chunk1);
          controller.enqueue(chunk2);
          controller.enqueue(chunk3);
          controller.close();
        },
      });

      const req = new Request('https://portal.balangodalions.org/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        duplex: 'half',
        body: stream,
      });

      const res = await publicInquiriesPost(req);
      assert.strictEqual(res.status, 201);
      const json = await res.json();
      assert.strictEqual(json.success, true);

      const saved = getGeneralInquiries().items[0];
      assert.strictEqual(saved.senderName, 'කසුන් පෙරේරා');
      assert.strictEqual(saved.subject, 'සිංහල 🦁 Sponsorship Proposal');
      assert.strictEqual(saved.status, 'NEW');
    });

    it('cancels stream immediately with 413 for oversized streams without Content-Length or spoofed small Content-Length', async () => {
      for (const declaredHeader of [undefined, '128']) {
        let chunksPulled = 0;
        let streamCancelled = false;

        const bigStream = new ReadableStream({
          pull(controller) {
            chunksPulled += 1;
            controller.enqueue(new Uint8Array(8192).fill(97)); // 8 KB chunks
          },
          cancel() {
            streamCancelled = true;
          },
        });

        const headers = { 'Content-Type': 'application/json' };
        if (declaredHeader) {
          headers['Content-Length'] = declaredHeader;
        }

        const req = new Request('https://portal.balangodalions.org/api/inquiries', {
          method: 'POST',
          headers,
          duplex: 'half',
          body: bigStream,
        });

        const res = await publicInquiriesPost(req);
        assert.strictEqual(res.status, 413);
        const json = await res.json();
        assert.strictEqual(json.error, 'PayloadTooLarge');
        assert.strictEqual(
          streamCancelled,
          true,
          'Stream must be cancelled once limit is exceeded'
        );
        assert.ok(
          chunksPulled <= 6,
          `Stream should abort near 32 KB (${MAX_INQUIRY_REQUEST_BYTES} B), pulled ${chunksPulled} chunks`
        );
        assert.strictEqual(getGeneralInquiries().total, 0);
      }
    });

    it('handles empty streamed bodies and mid-stream read errors safely without leaking internals', async () => {
      const emptyStream = new ReadableStream({
        start(controller) {
          controller.close();
        },
      });
      const emptyReq = new Request('https://portal.balangodalions.org/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        duplex: 'half',
        body: emptyStream,
      });
      const emptyRes = await publicInquiriesPost(emptyReq);
      assert.strictEqual(emptyRes.status, 400);

      const failingStream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"senderName":'));
        },
        pull() {
          throw new Error('ECONNRESET secret-internal-stream-path /srv/portal/socket');
        },
      });
      const failReq = new Request('https://portal.balangodalions.org/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        duplex: 'half',
        body: failingStream,
      });
      const failRes = await publicInquiriesPost(failReq);
      assert.strictEqual(failRes.status, 500);
      const rawText = await failRes.text();
      const failJson = JSON.parse(rawText);
      assert.strictEqual(failJson.success, false);
      assert.ok(failJson.trackingId);
      assert.ok(!rawText.includes('ECONNRESET'));
      assert.ok(!rawText.includes('secret-internal-stream-path'));
    });
  });

  describe('Task 2: Atomic Duplicate Protection & Transaction Safety', () => {
    it('detects rapid duplicates atomically without leaving an open transaction', () => {
      const first = saveGeneralInquiry(VALID_GENERAL_INPUT);
      assert.strictEqual(first.success, true);
      assert.strictEqual(testDb.isTransaction, false);

      const second = saveGeneralInquiry(VALID_GENERAL_INPUT);
      assert.strictEqual(second.success, false);
      assert.strictEqual(second.isDuplicate, true);
      assert.strictEqual(testDb.isTransaction, false);
      assert.strictEqual(getGeneralInquiries().total, 1);

      // Distinct inquiry from same email still succeeds immediately
      const third = saveGeneralInquiry({
        ...VALID_GENERAL_INPUT,
        subject: 'Follow-up inquiry',
        messageContent: 'Second separate inquiry message.',
      });
      assert.strictEqual(third.success, true);
      assert.strictEqual(testDb.isTransaction, false);
      assert.strictEqual(getGeneralInquiries().total, 2);
    });

    it('rolls back cleanly when insertion fails and allows subsequent valid submissions', () => {
      const brokenTxnDb = createTestDatabase();
      brokenTxnDb.exec(`
        CREATE TRIGGER block_inquiry_insert
        BEFORE INSERT ON general_inquiries
        BEGIN
          SELECT RAISE(ABORT, 'simulated insert constraint failure');
        END;
      `);

      try {
        assert.throws(() => {
          saveGeneralInquiry(VALID_GENERAL_INPUT, brokenTxnDb);
        }, /simulated insert constraint failure/);

        assert.strictEqual(
          brokenTxnDb.isTransaction,
          false,
          'Failed insert must roll back and leave no open transaction'
        );
        assert.strictEqual(getGeneralInquiries({}, brokenTxnDb).total, 0);

        // Drop failure trigger and verify next submission succeeds cleanly
        brokenTxnDb.exec('DROP TRIGGER block_inquiry_insert;');
        const recovery = saveGeneralInquiry(VALID_GENERAL_INPUT, brokenTxnDb);
        assert.strictEqual(recovery.success, true);
        assert.strictEqual(brokenTxnDb.isTransaction, false);
        assert.strictEqual(getGeneralInquiries({}, brokenTxnDb).total, 1);
      } finally {
        brokenTxnDb.close();
      }
    });

    it('uses savepoints so caller-owned outer transactions are never disrupted', () => {
      testDb.exec('BEGIN IMMEDIATE');
      try {
        testDb
          .prepare(
            `
            INSERT INTO users (user_id, username, email, password_hash, full_name, role)
            VALUES (?, ?, ?, ?, ?, ?)
          `
          )
          .run('usr-outer-txn', 'outer_user', 'outer@example.com', 'hash', 'Outer User', 'EDITOR');

        const first = saveGeneralInquiry(VALID_GENERAL_INPUT);
        assert.strictEqual(first.success, true);
        assert.strictEqual(testDb.isTransaction, true, 'Caller transaction must stay active');

        const dup = saveGeneralInquiry(VALID_GENERAL_INPUT);
        assert.strictEqual(dup.isDuplicate, true);
        assert.strictEqual(testDb.isTransaction, true, 'Duplicate check must preserve outer txn');

        testDb.exec('COMMIT');
        assert.strictEqual(testDb.isTransaction, false);
        const outerUser = testDb
          .prepare('SELECT user_id FROM users WHERE user_id = ?')
          .get('usr-outer-txn');
        assert.strictEqual(outerUser.user_id, 'usr-outer-txn');
        assert.strictEqual(getGeneralInquiries().total, 1);
      } finally {
        if (testDb.isTransaction) {
          testDb.exec('ROLLBACK');
        }
        testDb.prepare('DELETE FROM users WHERE user_id = ?').run('usr-outer-txn');
      }
    });

    it('handles database busy/lock errors safely across independent connections without leaving open transactions', async () => {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lbw52-busy-'));
      const dbFile = path.join(tempDir, 'busy.sqlite');

      const connA = createTestDatabaseForFile(dbFile);
      const connB = createTestDatabaseForFile(dbFile);
      connB.exec('PRAGMA busy_timeout = 0;');

      try {
        connA.exec('BEGIN IMMEDIATE');
        const lockRes = saveGeneralInquiry(VALID_GENERAL_INPUT, connB);

        assert.strictEqual(lockRes.success, false);
        assert.strictEqual(lockRes.isDuplicate, false);
        assert.strictEqual(lockRes.isBusy, true);
        assert.strictEqual(connB.isTransaction, false);
        assert.ok(!lockRes.message.includes('SQLITE_BUSY'));

        // Verify POST /api/inquiries maps locked DB to safe 503
        setInquiriesDatabase(connB);
        const req = new Request('https://portal.balangodalions.org/api/inquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(VALID_GENERAL_INPUT),
        });
        const res = await publicInquiriesPost(req);
        assert.strictEqual(res.status, 503);
        const rawText = await res.text();
        assert.ok(!rawText.includes('SQLITE_BUSY'));

        connA.exec('COMMIT');
      } finally {
        setInquiriesDatabase(testDb);
        if (connA.isTransaction) connA.exec('ROLLBACK');
        connA.close();
        connB.close();
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    });

    it('serializes true concurrent duplicate requests from independent worker_threads connections', async () => {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lbw52-concurrent-'));
      const dbFile = path.join(tempDir, 'concurrent.sqlite');
      const setupConn = createTestDatabaseForFile(dbFile);
      setupConn.close();

      const repoUrl = pathToFileURL(
        path.join(process.cwd(), 'src', 'lib', 'inquiries-repository.ts')
      ).href;

      const workerScript = `
        import { parentPort, workerData } from 'node:worker_threads';
        import { DatabaseSync } from 'node:sqlite';
        const { saveGeneralInquiry } = await import(workerData.repoUrl);
        const db = new DatabaseSync(workerData.dbFile);
        db.exec('PRAGMA busy_timeout = 3000;');
        try {
          const res = saveGeneralInquiry(workerData.payload, db);
          parentPort.postMessage(res);
        } finally {
          db.close();
        }
      `;

      try {
        const runWorker = () =>
          new Promise((resolve, reject) => {
            const worker = new Worker(workerScript, {
              eval: true,
              type: 'module',
              workerData: {
                dbFile,
                repoUrl,
                payload: VALID_GENERAL_INPUT,
              },
            });
            worker.on('message', resolve);
            worker.on('error', reject);
          });

        const results = await Promise.all([runWorker(), runWorker()]);
        const successes = results.filter((r) => r.success === true);
        const duplicates = results.filter((r) => r.isDuplicate === true);

        assert.strictEqual(successes.length, 1, 'Exactly one concurrent duplicate insert may win');
        assert.strictEqual(
          duplicates.length,
          1,
          'Concurrent duplicate worker must detect collision after lock release'
        );

        const verifyDb = new DatabaseSync(dbFile);
        try {
          const countRow = verifyDb
            .prepare('SELECT COUNT(*) AS count FROM general_inquiries')
            .get();
          assert.strictEqual(countRow.count, 1);
        } finally {
          verifyDb.close();
        }
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    });
  });

  describe('Task 3: Admin Response Data Minimization (SCR-16 vs SCR-18)', () => {
    it('returns only SCR-16 list summary fields and omits PII, full messages, and internal notes', async () => {
      const saved = saveGeneralInquiry({
        ...VALID_SPONSORSHIP_INPUT,
        messageContent: 'Confidential sponsorship budget: $25,000 for rural vision camps.',
      });
      testDb
        .prepare(
          `UPDATE general_inquiries SET internal_notes = ?, resolved_at = ? WHERE inquiry_id = ?`
        )
        .run('Secret committee note', '2026-12-01T12:00:00Z', saved.inquiryId);

      // Summary helper preserves strict SCR-16 projection
      const summaryPage = getGeneralInquirySummaries();
      assert.strictEqual(summaryPage.total, 1);
      assert.deepStrictEqual(Object.keys(summaryPage.items[0]).sort(), [
        'inquiryId',
        'inquiryType',
        'senderName',
        'status',
        'subject',
        'submittedAt',
      ]);

      const req = new Request(
        'https://portal.balangodalions.org/api/admin/submissions/inquiries?limit=10&offset=0&type=SPONSORSHIP&status=NEW',
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
      const res = await adminInquiriesGet(req);
      assert.strictEqual(res.status, 200);
      assert.strictEqual(
        res.headers.get('cache-control'),
        'no-store, no-cache, must-revalidate, private'
      );

      const json = await res.json();
      assert.strictEqual(json.success, true);
      assert.strictEqual(json.count, 1);
      assert.strictEqual(json.pagination.total, 1);

      const item = json.data[0];
      assert.deepStrictEqual(Object.keys(item).sort(), [
        'inquiryId',
        'inquiryType',
        'senderName',
        'status',
        'subject',
        'submittedAt',
      ]);
      assert.strictEqual('senderEmail' in item, false);
      assert.strictEqual('contactNumber' in item, false);
      assert.strictEqual('organizationName' in item, false);
      assert.strictEqual('messageContent' in item, false);
      assert.strictEqual('internalNotes' in item, false);
      assert.strictEqual('assignedTo' in item, false);
      assert.strictEqual('resolvedAt' in item, false);
      assert.strictEqual('updatedAt' in item, false);

      // Verify EDITOR still blocked with 403 and unauthenticated blocked with 401
      const editorRes = await adminInquiriesGet(
        new Request('https://portal.balangodalions.org/api/admin/submissions/inquiries', {
          headers: { Authorization: `Bearer ${editorToken}` },
        })
      );
      assert.strictEqual(editorRes.status, 403);

      const unauthRes = await adminInquiriesGet(
        new Request('https://portal.balangodalions.org/api/admin/submissions/inquiries')
      );
      assert.strictEqual(unauthRes.status, 401);
    });
  });

  describe('Task 4: Hardened Phone Validation & Client Parity', () => {
    it('accepts valid Sri Lankan, international, and formatted numbers, plus omitted optional phone', () => {
      for (const validPhone of [
        '+94 77 123 4567',
        '0771234567',
        '+94 45 228 7001',
        '+1 (650) 555-0199',
        '+44 20 7946 0958',
        '(045) 228-7001',
      ]) {
        const res = validateInquiryInput({
          ...VALID_GENERAL_INPUT,
          contactNumber: validPhone,
        });
        assert.strictEqual(res.isValid, true, `Expected valid phone "${validPhone}"`);
        assert.strictEqual(res.sanitizedData.contactNumber, validPhone);
      }

      const omitted = validateInquiryInput({
        senderName: VALID_GENERAL_INPUT.senderName,
        senderEmail: VALID_GENERAL_INPUT.senderEmail,
        inquiryType: 'GENERAL',
        messageContent: VALID_GENERAL_INPUT.messageContent,
      });
      assert.strictEqual(omitted.isValid, true);
      assert.strictEqual(omitted.sanitizedData.contactNumber, null);
    });

    it('rejects punctuation-only, too few digits, too many digits, and alphabetic inputs consistently across frontend and backend', async () => {
      for (const invalidPhone of [
        '-------',
        '()()()()',
        '+ - () -',
        '+++++++',
        '123-456',
        '123456',
        '1234567890123456', // 16 digits (> 15 max digits)
        '+94-call-me',
        '077abc1234',
      ]) {
        const serverVal = validateInquiryInput({
          ...VALID_GENERAL_INPUT,
          contactNumber: invalidPhone,
        });
        assert.strictEqual(
          serverVal.isValid,
          false,
          `Expected server validation to reject "${invalidPhone}"`
        );
        assert.ok(serverVal.errors.contactNumber);

        let fetchCalled = false;
        const clientOutcome = await submitInquiryRequest(
          {
            senderName: VALID_GENERAL_INPUT.senderName,
            senderEmail: VALID_GENERAL_INPUT.senderEmail,
            contactNumber: invalidPhone,
            organizationName: '',
            inquiryType: 'GENERAL',
            subject: '',
            messageContent: VALID_GENERAL_INPUT.messageContent,
            website: '',
          },
          {
            fetchImpl: async () => {
              fetchCalled = true;
              return new Response();
            },
          }
        );
        assert.strictEqual(fetchCalled, false, `Client should reject "${invalidPhone}" pre-submit`);
        assert.strictEqual(clientOutcome.ok, false);
        assert.ok(clientOutcome.fieldErrors.contactNumber);
      }
    });
  });
});

function createTestDatabaseForFile(dbPath) {
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      user_id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'EDITOR',
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS general_inquiries (
      inquiry_id TEXT PRIMARY KEY,
      sender_name TEXT NOT NULL,
      sender_email TEXT NOT NULL,
      contact_number TEXT,
      organization_name TEXT,
      inquiry_type TEXT NOT NULL DEFAULT 'GENERAL' CHECK (
        inquiry_type IN ('GENERAL', 'SPONSORSHIP', 'PARTNERSHIP', 'DONATION', 'FEEDBACK')
      ),
      subject TEXT NOT NULL,
      message_content TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'NEW' CHECK (
        status IN ('NEW', 'IN_PROGRESS', 'RESOLVED', 'SPAM')
      ),
      internal_notes TEXT,
      assigned_to TEXT,
      resolved_at TEXT,
      submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (assigned_to) REFERENCES users(user_id) ON DELETE SET NULL
    );
  `);
  return db;
}
