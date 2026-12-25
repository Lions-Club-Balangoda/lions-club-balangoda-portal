import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { createTestDatabase } from '../src/lib/db.ts';
import { setVolunteersDatabase } from '../src/lib/volunteers-repository.ts';
import { setInquiriesDatabase } from '../src/lib/inquiries-repository.ts';
import { setEmailTransportForTests } from '../src/lib/email.ts';
import { resetRateLimitStore } from '../src/lib/security/form-abuse-protection.ts';
import { CLUB_CONTACT_INFO } from '../src/data/navigation.ts';
import {
  escapeHtml,
  sanitizeEmailHeaderText,
  getClubNotificationEmail,
  isSenderAcknowledgementEnabled,
  buildVolunteerClubNotificationEmail,
  buildVolunteerAcknowledgementEmail,
  buildInquiryClubNotificationEmail,
  buildInquiryAcknowledgementEmail,
} from '../src/lib/submission-notifications.ts';
import { POST as volunteerPost } from '../src/app/api/volunteer/route.ts';
import { POST as inquiryPost } from '../src/app/api/inquiries/route.ts';

let requestCounter = 1;

function createJsonPostRequest(url, body, extraHeaders = {}) {
  const ip = `198.51.100.${requestCounter++}`;
  return new Request(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': ip,
      'user-agent': 'submission-notifications-test/1.0',
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });
}

describe('Submission Email Notifications (LBW-XX)', () => {
  let db;
  const savedEnv = {
    ADMIN_NOTIFICATION_EMAIL: process.env.ADMIN_NOTIFICATION_EMAIL,
    ENABLE_SUBMISSION_ACKNOWLEDGEMENT: process.env.ENABLE_SUBMISSION_ACKNOWLEDGEMENT,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET,
    DATABASE_URL: process.env.DATABASE_URL,
  };

  before(() => {
    db = createTestDatabase();
    setVolunteersDatabase(db);
    setInquiriesDatabase(db);
  });

  after(() => {
    setEmailTransportForTests(null);
    setVolunteersDatabase(null);
    setInquiriesDatabase(null);
    resetRateLimitStore();
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
    db.close();
  });

  beforeEach(() => {
    resetRateLimitStore();
    process.env.ADMIN_NOTIFICATION_EMAIL = 'club-alerts@lionsbalangoda.org';
    process.env.ENABLE_SUBMISSION_ACKNOWLEDGEMENT = 'true';
    process.env.RESEND_API_KEY = 're_test_mock_key_for_unit_suite';
    process.env.EMAIL_FROM = 'Lions Club of Balangoda <noreply@lionsbalangoda.org>';
  });

  afterEach(() => {
    setEmailTransportForTests(null);
  });

  describe('AC1: Triggers club notification and optional sender acknowledgement', () => {
    it('dispatches club notification and sender acknowledgement on POST /api/volunteer', async () => {
      const sentMessages = [];
      setEmailTransportForTests(async (message) => {
        sentMessages.push(message);
        return { sent: true, messageId: `mock-${sentMessages.length}` };
      });

      const req = createJsonPostRequest('http://localhost:3000/api/volunteer', {
        fullName: 'Kasun Jayawardena',
        email: 'kasun.j@example.org',
        phoneNumber: '+94 77 555 1234',
        areaOfInterest: 'Community Health & Vision',
        motivationStatement: 'Happy to assist with eye camps in Balangoda.',
        privacyConsent: true,
      });

      const res = await volunteerPost(req);
      assert.strictEqual(res.status, 201);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(data.applicationId);

      assert.strictEqual(sentMessages.length, 2);

      const [clubMsg, ackMsg] = sentMessages;
      assert.strictEqual(clubMsg.to, 'club-alerts@lionsbalangoda.org');
      assert.match(clubMsg.subject, /New Volunteer Application/i);
      assert.match(clubMsg.text, /Kasun Jayawardena/);
      assert.match(clubMsg.html, /Community Health &amp; Vision/);

      assert.strictEqual(ackMsg.to, 'kasun.j@example.org');
      assert.match(ackMsg.subject, /Thank you for volunteering/i);
      assert.match(ackMsg.text, new RegExp(data.applicationId));
    });

    it('dispatches only club notification on POST /api/inquiries when acknowledgement is disabled', async () => {
      process.env.ENABLE_SUBMISSION_ACKNOWLEDGEMENT = 'false';
      assert.strictEqual(isSenderAcknowledgementEnabled(), false);

      const sentMessages = [];
      setEmailTransportForTests(async (message) => {
        sentMessages.push(message);
        return { sent: true, messageId: `mock-inq-${sentMessages.length}` };
      });

      const req = createJsonPostRequest('http://localhost:3000/api/inquiries', {
        senderName: 'Nimali Fernando',
        senderEmail: 'nimali@balangodagroup.lk',
        contactNumber: '+94 45 228 9900',
        organizationName: 'Balangoda Tea Exports',
        inquiryType: 'SPONSORSHIP',
        subject: 'Annual SightFirst Camp Sponsorship',
        messageContent: 'We would like to sponsor 200 reading glasses for the upcoming camp.',
      });

      const res = await inquiryPost(req);
      assert.strictEqual(res.status, 201);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(data.inquiryId);

      assert.strictEqual(sentMessages.length, 1);
      const [clubMsg] = sentMessages;
      assert.strictEqual(clubMsg.to, 'club-alerts@lionsbalangoda.org');
      assert.match(clubMsg.subject, /\[Sponsorship\]/i);
      assert.match(clubMsg.text, /Balangoda Tea Exports/);
      assert.match(clubMsg.html, /Annual SightFirst Camp Sponsorship/);
    });

    it('falls back to CLUB_CONTACT_INFO.email when ADMIN_NOTIFICATION_EMAIL is unset or placeholder', () => {
      delete process.env.ADMIN_NOTIFICATION_EMAIL;
      assert.strictEqual(getClubNotificationEmail(), CLUB_CONTACT_INFO.email);

      process.env.ADMIN_NOTIFICATION_EMAIL = 'admin@example.com';
      assert.strictEqual(getClubNotificationEmail(), CLUB_CONTACT_INFO.email);
    });
  });

  describe('AC2: Email content is escaped and contains no secrets', () => {
    it('escapes HTML markup and strips CR/LF header injection characters', () => {
      const xss = '<script>alert("xss")</script><img src=x onerror=alert(1)>';
      const escaped = escapeHtml(xss);
      assert.ok(!escaped.includes('<script>'));
      assert.ok(!escaped.includes('<img'));
      assert.ok(escaped.includes('&lt;script&gt;'));
      assert.ok(escaped.includes('&quot;xss&quot;'));

      const injectedHeader = 'Hello\r\nBcc: attacker@evil.com\nSubject: Hijacked';
      const safeHeader = sanitizeEmailHeaderText(injectedHeader);
      assert.ok(!safeHeader.includes('\r'));
      assert.ok(!safeHeader.includes('\n'));
      assert.strictEqual(safeHeader, 'Hello Bcc: attacker@evil.com Subject: Hijacked');
    });

    it('escapes user fields in built emails and never embeds server secrets', () => {
      const secretApiKey = 're_super_secret_live_key_99999';
      const secretJwt = 'jwt_super_secret_signing_token_88888';
      const secretDbUrl = 'postgresql://admin:TopSecretPass@db.internal:5432/lions';

      process.env.RESEND_API_KEY = secretApiKey;
      process.env.NEXTAUTH_SECRET = secretJwt;
      process.env.DATABASE_URL = secretDbUrl;

      const volunteerEmails = [
        buildVolunteerClubNotificationEmail(
          {
            applicationId: 'vol-xss-1',
            fullName: '<script>alert(1)</script>\r\nBcc: evil@attacker.org',
            email: 'attacker@test.lk',
            phoneNumber: '+94 77 000 0000',
            areaOfInterest: 'Youth & <b>Leo</b>',
            motivationStatement: '<img src=x onerror="fetch(\'https://evil.test\')">',
          },
          'club@lionsbalangoda.org'
        ),
        buildVolunteerAcknowledgementEmail({
          applicationId: 'vol-xss-1',
          fullName: '<b>Applicant</b>',
          email: 'attacker@test.lk',
          phoneNumber: '+94 77 000 0000',
          areaOfInterest: 'Youth',
        }),
      ];

      const inquiryEmails = [
        buildInquiryClubNotificationEmail(
          {
            inquiryId: 'inq-xss-1',
            senderName: '<svg onload=alert(1)>',
            senderEmail: 'sender@test.lk',
            contactNumber: '+94 77 111 2222',
            organizationName: 'Acme <script>Corp</script>',
            inquiryType: 'GENERAL',
            subject: 'Subject\r\nCc: leak@evil.org',
            messageContent: '<iframe src="javascript:alert(1)"></iframe>',
          },
          'club@lionsbalangoda.org'
        ),
        buildInquiryAcknowledgementEmail({
          inquiryId: 'inq-xss-1',
          senderName: '<script>name</script>',
          senderEmail: 'sender@test.lk',
          inquiryType: 'GENERAL',
          subject: '<img src=x>',
          messageContent: 'Hello',
        }),
      ];

      for (const msg of [...volunteerEmails, ...inquiryEmails]) {
        assert.ok(!msg.subject.includes('\r') && !msg.subject.includes('\n'));
        assert.ok(!msg.html.includes('<script'));
        assert.ok(!msg.html.includes('<img'));
        assert.ok(!msg.html.includes('<svg'));
        assert.ok(!msg.html.includes('<iframe'));

        const serialized = `${msg.subject}\n${msg.text}\n${msg.html}`;
        assert.ok(!serialized.includes(secretApiKey));
        assert.ok(!serialized.includes(secretJwt));
        assert.ok(!serialized.includes(secretDbUrl));
      }
    });
  });

  describe('AC3: Failed email send does not lose submission and logs safely', () => {
    it('persists volunteer submission and returns 201 when email transport returns failure', async () => {
      const warnLogs = [];
      const originalWarn = console.warn;
      console.warn = (...args) => {
        warnLogs.push(args.map((a) => String(a)).join(' '));
      };

      try {
        setEmailTransportForTests(async () => ({
          sent: false,
          error: 'Simulated provider 503 error',
        }));

        const req = createJsonPostRequest('http://localhost:3000/api/volunteer', {
          fullName: 'Dilshan Perera',
          email: 'dilshan.perera@example.org',
          phoneNumber: '+94 71 888 4444',
          areaOfInterest: 'Disaster Relief',
          motivationStatement: 'Confidential personal motivation text',
          privacyConsent: true,
        });

        const res = await volunteerPost(req);
        assert.strictEqual(res.status, 201);
        const data = await res.json();
        assert.strictEqual(data.success, true);

        const row = db
          .prepare(
            'SELECT application_id, full_name, email FROM volunteer_applications WHERE application_id = ?'
          )
          .get(data.applicationId);
        assert.ok(row, 'Volunteer application must remain stored in database');
        assert.strictEqual(row.full_name, 'Dilshan Perera');
        assert.strictEqual(row.email, 'dilshan.perera@example.org');

        assert.ok(warnLogs.length >= 1, 'Failure must be logged via console.warn');
        const combinedLogs = warnLogs.join('\n');
        assert.match(combinedLogs, /volunteer/);
        assert.ok(!combinedLogs.includes('dilshan.perera@example.org'));
        assert.ok(!combinedLogs.includes('Confidential personal motivation text'));
        assert.ok(!combinedLogs.includes(process.env.RESEND_API_KEY));
      } finally {
        console.warn = originalWarn;
      }
    });

    it('persists inquiry submission and returns 201 when email transport throws', async () => {
      const warnLogs = [];
      const originalWarn = console.warn;
      console.warn = (...args) => {
        warnLogs.push(args.map((a) => String(a)).join(' '));
      };

      try {
        setEmailTransportForTests(async () => {
          throw new Error('Simulated network timeout');
        });

        const req = createJsonPostRequest('http://localhost:3000/api/inquiries', {
          senderName: 'Samanthi Silva',
          senderEmail: 'samanthi.silva@example.org',
          contactNumber: '+94 76 333 2211',
          inquiryType: 'PARTNERSHIP',
          subject: 'School Supplies Drive',
          messageContent: 'Private partnership budget details',
        });

        const res = await inquiryPost(req);
        assert.strictEqual(res.status, 201);
        const data = await res.json();
        assert.strictEqual(data.success, true);

        const row = db
          .prepare(
            'SELECT inquiry_id, sender_name, sender_email FROM general_inquiries WHERE inquiry_id = ?'
          )
          .get(data.inquiryId);
        assert.ok(row, 'Inquiry must remain stored in database');
        assert.strictEqual(row.sender_name, 'Samanthi Silva');
        assert.strictEqual(row.sender_email, 'samanthi.silva@example.org');

        assert.ok(warnLogs.length >= 1, 'Thrown transport error must be logged via console.warn');
        const combinedLogs = warnLogs.join('\n');
        assert.match(combinedLogs, /inquiry/);
        assert.ok(!combinedLogs.includes('samanthi.silva@example.org'));
        assert.ok(!combinedLogs.includes('Private partnership budget details'));
      } finally {
        console.warn = originalWarn;
      }
    });
  });

  describe('AC4: Log-only fallback when email credentials are unavailable', () => {
    it('stores submissions and logs safe fallback when RESEND_API_KEY is missing', async () => {
      delete process.env.RESEND_API_KEY;
      setEmailTransportForTests(null);

      const warnLogs = [];
      const originalWarn = console.warn;
      console.warn = (...args) => {
        warnLogs.push(args.map((a) => String(a)).join(' '));
      };

      try {
        const volRes = await volunteerPost(
          createJsonPostRequest('http://localhost:3000/api/volunteer', {
            fullName: 'Tharindu Bandara',
            email: 'tharindu.b@example.org',
            phoneNumber: '+94 77 999 0011',
            areaOfInterest: 'Environment',
            motivationStatement: 'Tree planting volunteer',
            privacyConsent: true,
          })
        );
        assert.strictEqual(volRes.status, 201);
        const volData = await volRes.json();

        const inqRes = await inquiryPost(
          createJsonPostRequest('http://localhost:3000/api/inquiries', {
            senderName: 'Roshani De Silva',
            senderEmail: 'roshani@example.org',
            inquiryType: 'GENERAL',
            subject: 'Club Meeting Times',
            messageContent: 'When does the club meet this month?',
          })
        );
        assert.strictEqual(inqRes.status, 201);
        const inqData = await inqRes.json();

        assert.ok(
          db
            .prepare('SELECT application_id FROM volunteer_applications WHERE application_id = ?')
            .get(volData.applicationId)
        );
        assert.ok(
          db
            .prepare('SELECT inquiry_id FROM general_inquiries WHERE inquiry_id = ?')
            .get(inqData.inquiryId)
        );

        const combinedLogs = warnLogs.join('\n');
        assert.match(combinedLogs, /Email service is not configured/);
        assert.match(combinedLogs, new RegExp(volData.applicationId));
        assert.match(combinedLogs, new RegExp(inqData.inquiryId));
        assert.ok(!combinedLogs.includes('tharindu.b@example.org'));
        assert.ok(!combinedLogs.includes('roshani@example.org'));
      } finally {
        console.warn = originalWarn;
      }
    });
  });
});
