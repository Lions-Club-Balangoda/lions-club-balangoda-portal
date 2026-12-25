/**
 * tests/privacy-consent-lbw64.test.mjs
 * Automated Test Suite for Privacy Notice & Consent on Public Forms [LBW-64]
 *
 * Acceptance Criteria Covered:
 *   - AC1: Notice and required consent checkbox appear on public forms and are stored with submission
 *   - AC2: Wording prepared for club contact confirmation (flagged explicitly as draft until approved)
 *   - AC3: Retention/removal procedure for submissions is documented for admins
 *
 * Security Standard: SEC-01 (Privacy & Data Protection)
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  PRIVACY_NOTICE_VERSION,
  PRIVACY_CONTACT_EMAIL,
  PRIVACY_CONSENT_ERROR_MESSAGE,
  getPrivacyNoticeContent,
  validatePrivacyConsent,
} from '../src/lib/privacy.ts';
import { validateVolunteerInput } from '../src/lib/volunteers-validation.ts';
import {
  saveVolunteerApplication,
  getVolunteerApplications,
} from '../src/lib/volunteers-repository.ts';
import { POST as volunteerPost } from '../src/app/api/volunteer/route.ts';

const VALID_BASE_INPUT = {
  fullName: 'Nadeesha Perera',
  email: 'nadeesha.perera@example.com',
  phoneNumber: '+94 71 234 5678',
  areaOfInterest: 'Youth Education & Literacy',
  motivationStatement: 'Happy to assist with weekend tuition workshops.',
};

describe('Privacy Notice & Consent Test Suite [LBW-64]', () => {
  describe('Shared Privacy Notice Content & Versioning', () => {
    it('explains what is collected, why, who can see it, retention, and removal contact for both forms', () => {
      for (const context of ['volunteer', 'inquiry']) {
        const notice = getPrivacyNoticeContent(context);
        assert.ok(notice.heading.length > 0);
        assert.ok(notice.whatWeCollect.toLowerCase().includes('email'));
        assert.ok(notice.whyWeCollect.length > 10);
        assert.ok(notice.whoCanSeeIt.toLowerCase().includes('administrators'));
        assert.ok(notice.retentionAndRemoval.includes(PRIVACY_CONTACT_EMAIL));
        assert.ok(notice.checkboxLabel.toLowerCase().includes('consent'));
      }
    });

    it('strictly accepts only boolean true for affirmative consent', () => {
      assert.strictEqual(validatePrivacyConsent(true).valid, true);

      for (const invalidValue of [false, undefined, null, '', 'true', 'false', 1, 0]) {
        const res = validatePrivacyConsent(invalidValue);
        assert.strictEqual(res.valid, false, `Expected ${String(invalidValue)} to be rejected`);
        assert.strictEqual(res.error, PRIVACY_CONSENT_ERROR_MESSAGE);
      }
    });
  });

  describe('AC1: Server-Side Validation & Consent Persistence (Volunteer Flow)', () => {
    it('rejects volunteer registration without privacyConsent', () => {
      const result = validateVolunteerInput({ ...VALID_BASE_INPUT, privacyConsent: false });
      assert.strictEqual(result.isValid, false);
      assert.strictEqual(result.errors.privacyConsent, PRIVACY_CONSENT_ERROR_MESSAGE);
    });

    it('API POST /api/volunteer returns 400 when consent checkbox is omitted', async () => {
      const req = new Request('https://portal.balangodalions.org/api/volunteer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...VALID_BASE_INPUT,
          email: `no_consent_${Date.now()}@example.com`,
        }),
      });

      const res = await volunteerPost(req);
      assert.strictEqual(res.status, 400);
      const json = await res.json();
      assert.strictEqual(json.success, false);
      assert.strictEqual(json.errors.privacyConsent, PRIVACY_CONSENT_ERROR_MESSAGE);
    });

    it('stores privacyConsent, timestamp, and notice version with valid submission', async () => {
      const uniqueEmail = `consent_ok_${Date.now()}@example.com`;
      const saveResult = await saveVolunteerApplication({
        ...VALID_BASE_INPUT,
        email: uniqueEmail,
        privacyConsent: true,
      });

      assert.strictEqual(saveResult.success, true);
      const records = getVolunteerApplications(20, 0);
      const saved = records.find((r) => r.applicationId === saveResult.applicationId);

      assert.ok(saved, 'Saved volunteer record must exist');
      assert.strictEqual(saved.privacyConsent, true);
      assert.ok(saved.privacyConsentAt, 'privacyConsentAt timestamp must be stored');
      assert.strictEqual(saved.privacyNoticeVersion, PRIVACY_NOTICE_VERSION);
    });
  });

  describe('UI Component & Database Migrations', () => {
    it('reusable PrivacyConsentField renders accessible checkbox and error alert', () => {
      const compPath = path.join(
        process.cwd(),
        'src',
        'components',
        'forms',
        'PrivacyConsentField.tsx'
      );
      assert.ok(fs.existsSync(compPath), 'PrivacyConsentField.tsx must exist');
      const content = fs.readFileSync(compPath, 'utf8');

      assert.ok(content.includes('type="checkbox"'), 'Must render checkbox input');
      assert.ok(content.includes('required'), 'Checkbox must be required');
      assert.ok(content.includes('aria-invalid'), 'Must expose aria-invalid for screen readers');
      assert.ok(content.includes('aria-describedby'), 'Must link checkbox to notice/error text');
      assert.ok(content.includes('role="alert"'), 'Must expose validation error as role=alert');
    });

    it('SQL up/down migrations cover both volunteer_applications and general_inquiries', () => {
      const upSql = fs.readFileSync(
        path.join(process.cwd(), 'database', 'migrations', '002_privacy_consent_columns.sql'),
        'utf8'
      );
      const downSql = fs.readFileSync(
        path.join(process.cwd(), 'database', 'migrations', '002_privacy_consent_columns.down.sql'),
        'utf8'
      );

      for (const table of ['volunteer_applications', 'general_inquiries']) {
        assert.ok(upSql.includes(table), `Up migration must alter ${table}`);
        assert.ok(downSql.includes(table), `Down migration must alter ${table}`);
      }
      assert.ok(upSql.includes('privacy_consent'));
      assert.ok(upSql.includes('privacy_consent_at'));
      assert.ok(upSql.includes('privacy_notice_version'));
    });

    it('admin retention and removal procedure document exists and uses sender_email for inquiries', () => {
      const docPath = path.join(
        process.cwd(),
        'Docs',
        'CMS-Admin',
        'privacy-and-data-retention.md'
      );
      assert.ok(fs.existsSync(docPath), 'privacy-and-data-retention.md must exist');
      const doc = fs.readFileSync(docPath, 'utf8');

      assert.ok(doc.includes('PENDING CONFIRMATION BY CLUB CONTACT OFFICER'));
      assert.ok(doc.includes('sender_email'));
      assert.ok(doc.includes('volunteer_applications'));
      assert.ok(doc.includes('general_inquiries'));
      assert.ok(doc.includes('InquiryForm.tsx'));
    });
  });
});
