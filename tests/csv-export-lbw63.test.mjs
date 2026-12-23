import { after, afterEach, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';

const ORIGINAL_NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET;
before(() => {
  process.env.NEXTAUTH_SECRET = 'test-only-csv-export-signing-secret-at-least-32-chars!';
});
after(() => {
  if (ORIGINAL_NEXTAUTH_SECRET === undefined) {
    delete process.env.NEXTAUTH_SECRET;
  } else {
    process.env.NEXTAUTH_SECRET = ORIGINAL_NEXTAUTH_SECRET;
  }
});
import { DatabaseSync } from 'node:sqlite';

import { createSessionToken } from '../src/lib/auth/session.ts';
import { getAuthSecret } from '../src/lib/auth/guards.ts';
import { getRevocationStore } from '../src/lib/auth/revocation.ts';
import {
  escapeCsvCell,
  neutralizeCsvFormula,
  serializeCsv,
  UTF8_BOM,
} from '../src/lib/csv-export.ts';
import { setVolunteersDatabase } from '../src/lib/volunteers-repository.ts';
import { setInquiriesExportDatabase } from '../src/lib/inquiries-export-query.ts';
import { GET as volunteersExportRoute } from '../src/app/api/admin/submissions/volunteers/export/route.ts';
import { GET as inquiriesExportRoute } from '../src/app/api/admin/submissions/inquiries/export/route.ts';
import { GET as legacyExportRoute } from '../src/app/api/admin/submissions/export/route.ts';

function createIsolatedDb(includeInquiries = true) {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE volunteer_applications (
      application_id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone_number TEXT NOT NULL,
      area_of_interest TEXT NOT NULL,
      motivation_statement TEXT,
      status TEXT NOT NULL DEFAULT 'New',
      submitted_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  db.prepare(
    `INSERT INTO volunteer_applications (
      application_id, full_name, email, phone_number, area_of_interest,
      motivation_statement, status, submitted_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'vol-1',
    'සිංහල නම / தமிழ் பெயர்',
    'saman@test.lk',
    '+94 77 111 2222',
    'Healthcare',
    'Line 1\nLine 2, "quoted"',
    'NEW',
    '2026-10-10T10:00:00.000Z',
    '2026-10-10T10:00:00.000Z'
  );

  db.prepare(
    `INSERT INTO volunteer_applications (
      application_id, full_name, email, phone_number, area_of_interest,
      motivation_statement, status, submitted_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'vol-2',
    '=CMD("calc")',
    'bot@test.lk',
    '+94 77 333 4444',
    'Education',
    '  +SUM(A1:A2)',
    'REVIEWED',
    '2026-11-15T12:00:00.000Z',
    '2026-11-15T12:00:00.000Z'
  );

  if (includeInquiries) {
    db.exec(`
      CREATE TABLE general_inquiries (
        inquiry_id TEXT PRIMARY KEY,
        sender_name TEXT NOT NULL,
        sender_email TEXT NOT NULL,
        contact_number TEXT,
        organization_name TEXT,
        inquiry_type TEXT NOT NULL DEFAULT 'GENERAL',
        subject TEXT NOT NULL,
        message_content TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'NEW',
        internal_notes TEXT,
        assigned_to TEXT,
        resolved_at TEXT,
        submitted_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    db.prepare(
      `INSERT INTO general_inquiries (
        inquiry_id, sender_name, sender_email, contact_number, organization_name,
        inquiry_type, subject, message_content, status, submitted_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'inq-1',
      '＠Sponsor Org',
      'sponsor@test.lk',
      '+94 11 222 3333',
      'Balangoda Co, "Ltd"',
      'SPONSORSHIP',
      'Eye Camp Sponsorship',
      '＝1+1 multiline\ninquiry body',
      'NEW',
      '2026-10-20T08:00:00.000Z',
      '2026-10-20T08:00:00.000Z'
    );
  }

  return db;
}

function makeAdminToken() {
  return createSessionToken(
    {
      userId: 'usr_admin_csv',
      username: 'admin_csv',
      email: 'admin@lions.lk',
      fullName: 'Admin CSV',
      role: 'ADMIN',
    },
    getAuthSecret()
  );
}

function makeEditorToken() {
  return createSessionToken(
    {
      userId: 'usr_editor_csv',
      username: 'editor_csv',
      email: 'editor@lions.lk',
      fullName: 'Editor CSV',
      role: 'EDITOR',
    },
    getAuthSecret()
  );
}

afterEach(() => {
  setVolunteersDatabase(null);
  setInquiriesExportDatabase(null);
  getRevocationStore().clear();
});

describe('CSV Export for Volunteer & Inquiry Submissions (LBW-63) Test Suite', () => {
  it('TC-LBW63-001: Enforces ADMIN-only RBAC (401 unauth, 403 EDITOR) across all export endpoints', async () => {
    const editorToken = makeEditorToken();

    for (const [fn, url] of [
      [volunteersExportRoute, 'http://localhost:3000/api/admin/submissions/volunteers/export'],
      [inquiriesExportRoute, 'http://localhost:3000/api/admin/submissions/inquiries/export'],
      [legacyExportRoute, 'http://localhost:3000/api/admin/submissions/export'],
      [legacyExportRoute, 'http://localhost:3000/api/admin/submissions/export?dataset=inquiries'],
    ]) {
      const unauthRes = await fn(new Request(url));
      assert.strictEqual(unauthRes.status, 401);

      const editorRes = await fn(
        new Request(url, { headers: { authorization: `Bearer ${editorToken}` } })
      );
      assert.strictEqual(editorRes.status, 403);
    }
  });

  it('TC-LBW63-002: Formula injection neutralization covers ASCII, leading whitespace/control chars, and full-width variants', () => {
    assert.strictEqual(neutralizeCsvFormula('=SUM(A1)'), "'=SUM(A1)");
    assert.strictEqual(neutralizeCsvFormula('+1+1'), "'+1+1");
    assert.strictEqual(neutralizeCsvFormula('-1+1'), "'-1+1");
    assert.strictEqual(neutralizeCsvFormula('@HYPERLINK("x")'), "'@HYPERLINK(\"x\")");
    assert.strictEqual(neutralizeCsvFormula('  =CMD()'), "'  =CMD()");
    assert.strictEqual(neutralizeCsvFormula('\t=CMD()'), "'\t=CMD()");
    assert.strictEqual(neutralizeCsvFormula('＝1+1'), "'＝1+1");
    assert.strictEqual(neutralizeCsvFormula('＋1'), "'＋1");
    assert.strictEqual(neutralizeCsvFormula('－1'), "'－1");
    assert.strictEqual(neutralizeCsvFormula('＠test'), "'＠test");
    assert.strictEqual(neutralizeCsvFormula('Normal Name'), 'Normal Name');

    assert.strictEqual(escapeCsvCell('Line 1\nLine 2, "q"'), '"Line 1\nLine 2, ""q"""');
    const bomCsv = serializeCsv(['Col A', 'Col B'], [['සිංහල', 'தமிழ்']]);
    assert.ok(bomCsv.startsWith(UTF8_BOM));
    assert.ok(bomCsv.includes('\r\n'));
  });

  it('TC-LBW63-003: Volunteer CSV export returns DB-backed records with UTF-8 BOM, Sinhala/Tamil, escaping, filtering, and no-cache headers', async () => {
    const db = createIsolatedDb(true);
    setVolunteersDatabase(db);
    const adminToken = makeAdminToken();

    const res = await volunteersExportRoute(
      new Request('http://localhost:3000/api/admin/submissions/volunteers/export', {
        headers: { authorization: `Bearer ${adminToken}` },
      })
    );
    assert.strictEqual(res.status, 200);
    assert.ok(res.headers.get('content-type')?.includes('text/csv; charset=utf-8'));
    assert.ok(res.headers.get('cache-control')?.includes('no-store'));
    assert.ok(res.headers.get('cache-control')?.includes('private'));
    assert.strictEqual(res.headers.get('x-content-type-options'), 'nosniff');

    const bytes = Buffer.from(await res.arrayBuffer());
    assert.deepStrictEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    const csv = bytes.toString('utf8');
    assert.ok(csv.startsWith(UTF8_BOM));
    assert.ok(csv.includes('සිංහල නම / தமிழ் பெயர்'));
    assert.ok(csv.includes('"\'=CMD(""calc"")"'));
    assert.ok(csv.includes('"\'  +SUM(A1:A2)"'));
    assert.ok(csv.includes('"Line 1\nLine 2, ""quoted"""'));

    // Filtered by status + date range returns only vol-1
    const filteredRes = await volunteersExportRoute(
      new Request(
        'http://localhost:3000/api/admin/submissions/volunteers/export?status=NEW&from=2026-10-01&to=2026-10-31',
        { headers: { authorization: `Bearer ${adminToken}` } }
      )
    );
    assert.strictEqual(filteredRes.status, 200);
    const filteredCsv = await filteredRes.text();
    assert.ok(filteredCsv.includes('vol-1'));
    assert.strictEqual(filteredCsv.includes('vol-2'), false);

    // Empty result returns header-only CSV
    const emptyRes = await volunteersExportRoute(
      new Request(
        'http://localhost:3000/api/admin/submissions/volunteers/export?q=no-such-person-xyz',
        { headers: { authorization: `Bearer ${adminToken}` } }
      )
    );
    assert.strictEqual(emptyRes.status, 200);
    const emptyBytes = Buffer.from(await emptyRes.arrayBuffer());
    assert.deepStrictEqual([...emptyBytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    const emptyCsv = emptyBytes.toString('utf8');
    assert.ok(emptyCsv.startsWith(UTF8_BOM));
    assert.strictEqual(emptyCsv.split('\r\n').length, 1);

    // Backward-compatible legacy route returns real DB volunteer records
    const legacyRes = await legacyExportRoute(
      new Request('http://localhost:3000/api/admin/submissions/export', {
        headers: { authorization: `Bearer ${adminToken}` },
      })
    );
    assert.strictEqual(legacyRes.status, 200);
    const legacyCsv = await legacyRes.text();
    assert.ok(legacyCsv.includes('vol-1'));
    assert.strictEqual(legacyCsv.includes('kamal.perera@example.com'), false);
    db.close();
  });

  it('TC-LBW63-004: Inquiry CSV export uses LBW-52 schema, filters cleanly, and returns 503 when table is unavailable', async () => {
    const dbWithInquiries = createIsolatedDb(true);
    setInquiriesExportDatabase(dbWithInquiries);
    const adminToken = makeAdminToken();

    const res = await inquiriesExportRoute(
      new Request(
        'http://localhost:3000/api/admin/submissions/inquiries/export?type=SPONSORSHIP&status=NEW',
        { headers: { authorization: `Bearer ${adminToken}` } }
      )
    );
    assert.strictEqual(res.status, 200);
    const bytes = Buffer.from(await res.arrayBuffer());
    assert.deepStrictEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    const csv = bytes.toString('utf8');
    assert.ok(csv.startsWith(UTF8_BOM));
    assert.ok(csv.includes('inq-1'));
    assert.ok(csv.includes('"\'＠Sponsor Org"'));
    assert.ok(csv.includes('"\'＝1+1 multiline\ninquiry body"'));
    assert.ok(csv.includes('"Balangoda Co, ""Ltd"""'));
    dbWithInquiries.close();

    // Unavailable general_inquiries schema must return 503 (never a fake success CSV)
    const dbWithoutInquiries = createIsolatedDb(false);
    setInquiriesExportDatabase(dbWithoutInquiries);
    const unavailRes = await inquiriesExportRoute(
      new Request('http://localhost:3000/api/admin/submissions/inquiries/export', {
        headers: { authorization: `Bearer ${adminToken}` },
      })
    );
    assert.strictEqual(unavailRes.status, 503);
    dbWithoutInquiries.close();
  });

  it('TC-LBW63-005: Exports exceeding 10,000 rows return explicit 413 error and DB overrides are blocked in production', async () => {
    const db = createIsolatedDb(true);
    setVolunteersDatabase(db);
    const adminToken = makeAdminToken();
    const editorToken = makeEditorToken();

    // Legacy ?type=inquiries also enforces INQUIRIES:EXPORT (403 for EDITOR)
    const legacyEditorInq = await legacyExportRoute(
      new Request('http://localhost:3000/api/admin/submissions/export?type=inquiries', {
        headers: { authorization: `Bearer ${editorToken}` },
      })
    );
    assert.strictEqual(legacyEditorInq.status, 403);

    // Insert 10,001 rows total (already have 2 rows in createIsolatedDb)
    db.exec('BEGIN');
    const stmt = db.prepare(
      `INSERT INTO volunteer_applications (
        application_id, full_name, email, phone_number, area_of_interest,
        motivation_statement, status, submitted_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (let i = 0; i < 9999; i += 1) {
      stmt.run(
        `vol-bulk-${i}`,
        `Bulk User ${i}`,
        `bulk${i}@test.lk`,
        '+94 77 000 0000',
        'Healthcare',
        null,
        'NEW',
        '2026-10-01T00:00:00.000Z',
        '2026-10-01T00:00:00.000Z'
      );
    }
    db.exec('COMMIT');

    const limitRes = await volunteersExportRoute(
      new Request('http://localhost:3000/api/admin/submissions/volunteers/export', {
        headers: { authorization: `Bearer ${adminToken}` },
      })
    );
    assert.strictEqual(limitRes.status, 413);
    const limitJson = await limitRes.json();
    assert.strictEqual(limitJson.success, false);
    assert.ok(limitJson.error.includes('10,000'));

    // Production DB override must throw
    const prevEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'production';
      assert.throws(() => setVolunteersDatabase(db), /prohibited in production/i);
      assert.throws(() => setInquiriesExportDatabase(db), /prohibited in production/i);
    } finally {
      process.env.NODE_ENV = prevEnv;
    }

    db.close();
  });
});
