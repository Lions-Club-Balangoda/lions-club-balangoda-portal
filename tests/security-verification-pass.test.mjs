import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server.js';

import { createTestDatabase } from '../src/lib/db.ts';
import { createSessionToken } from '../src/lib/auth/session.ts';
import { setNewsDatabase } from '../src/lib/news-repository.ts';
import { setProjectsDatabase } from '../src/lib/projects-repository.ts';
import { getSecurityHeaders, buildContentSecurityPolicy } from '../src/lib/security/headers.ts';
import { verifyCsrfRequest, CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from '../src/lib/security/csrf.ts';
import { sanitizeFileName, validateImageBuffer } from '../src/lib/media.ts';
import { formatSafeErrorForClient } from '../src/lib/security/safe-error.ts';
import { middleware } from '../src/middleware.ts';

import { GET as meGet } from '../src/app/api/auth/me/route.ts';
import { GET as adminUsersGet } from '../src/app/api/admin/users/route.ts';
import { GET as adminVolunteersGet } from '../src/app/api/admin/submissions/volunteers/route.ts';
import { GET as adminInquiriesGet } from '../src/app/api/admin/submissions/inquiries/route.ts';
import { GET as adminExportGet } from '../src/app/api/admin/submissions/export/route.ts';
import {
  GET as adminProjectsGet,
  POST as adminProjectsPost,
} from '../src/app/api/admin/projects/route.ts';
import { DELETE as adminProjectDelete } from '../src/app/api/admin/projects/[id]/route.ts';
import { GET as adminNewsGet, POST as adminNewsPost } from '../src/app/api/admin/news/route.ts';
import { DELETE as adminNewsDelete } from '../src/app/api/admin/news/[id]/route.ts';
import { GET as adminBoardGet } from '../src/app/api/admin/board/route.ts';
import { DELETE as adminBoardDelete } from '../src/app/api/admin/board/[id]/route.ts';
import { POST as mediaUploadPost } from '../src/app/api/media/upload/route.ts';
import { DELETE as mediaDelete } from '../src/app/api/media/[assetId]/route.ts';
import { GET as publicProjectsGet } from '../src/app/api/projects/route.ts';
import { GET as publicNewsGet } from '../src/app/api/news/route.ts';

describe('Security Verification & Authorisation Test Pass', () => {
  let db;
  let adminToken;
  let editorToken;
  const savedAuthSecret = process.env.NEXTAUTH_SECRET;

  before(() => {
    process.env.NEXTAUTH_SECRET = 'sec-verification-test-secret-minimum-32-chars-long';
    db = createTestDatabase();
    setNewsDatabase(db);
    setProjectsDatabase(db);

    const insertUser = db.prepare(`
      INSERT INTO users (user_id, username, email, password_hash, full_name, role, is_active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `);
    insertUser.run(
      'sec-admin-1',
      'sec_admin',
      'sec-admin@lionsbalangoda.org',
      'hash-not-used',
      'Security Admin',
      'ADMIN'
    );
    insertUser.run(
      'sec-editor-1',
      'sec_editor',
      'sec-editor@lionsbalangoda.org',
      'hash-not-used',
      'Security Editor',
      'EDITOR'
    );

    adminToken = createSessionToken({
      userId: 'sec-admin-1',
      username: 'sec_admin',
      email: 'sec-admin@lionsbalangoda.org',
      role: 'ADMIN',
    });

    editorToken = createSessionToken({
      userId: 'sec-editor-1',
      username: 'sec_editor',
      email: 'sec-editor@lionsbalangoda.org',
      role: 'EDITOR',
    });
  });

  after(() => {
    setNewsDatabase(null);
    setProjectsDatabase(null);
    if (savedAuthSecret === undefined) {
      delete process.env.NEXTAUTH_SECRET;
    } else {
      process.env.NEXTAUTH_SECRET = savedAuthSecret;
    }
    db.close();
  });

  describe('1. Authentication & Protected Routes / APIs (401)', () => {
    it('rejects unauthenticated requests to all protected admin and session APIs with 401', async () => {
      const checks = [
        () => meGet(new Request('http://localhost:3000/api/auth/me')),
        () => adminUsersGet(new Request('http://localhost:3000/api/admin/users')),
        () =>
          adminVolunteersGet(new Request('http://localhost:3000/api/admin/submissions/volunteers')),
        () =>
          adminInquiriesGet(new Request('http://localhost:3000/api/admin/submissions/inquiries')),
        () => adminExportGet(new Request('http://localhost:3000/api/admin/submissions/export')),
        () => adminProjectsGet(new Request('http://localhost:3000/api/admin/projects')),
        () => adminNewsGet(new Request('http://localhost:3000/api/admin/news')),
        () => adminBoardGet(new Request('http://localhost:3000/api/admin/board')),
        () =>
          mediaUploadPost(
            new Request('http://localhost:3000/api/media/upload', { method: 'POST' })
          ),
        () =>
          mediaDelete(
            new Request('http://localhost:3000/api/media/asset-1', { method: 'DELETE' }),
            {
              params: Promise.resolve({ assetId: 'asset-1' }),
            }
          ),
      ];

      for (const invoke of checks) {
        const res = await invoke();
        assert.strictEqual(res.status, 401);
      }
    });

    it('redirects unauthenticated browser requests to /admin routes to /admin/login', () => {
      const req = new NextRequest('http://localhost:3000/admin/news');
      const res = middleware(req);
      assert.strictEqual(res.status, 307);
      const location = res.headers.get('location') || '';
      assert.match(location, /\/admin\/login\?redirect=%2Fadmin%2Fnews/);
    });
  });

  describe('2. Role-Based Access Control (403)', () => {
    it('blocks EDITOR from ADMIN-only endpoints with 403 Forbidden', async () => {
      const headers = { authorization: `Bearer ${editorToken}` };

      const adminOnlyCalls = [
        () => adminUsersGet(new Request('http://localhost:3000/api/admin/users', { headers })),
        () =>
          adminInquiriesGet(
            new Request('http://localhost:3000/api/admin/submissions/inquiries', { headers })
          ),
        () =>
          adminExportGet(
            new Request('http://localhost:3000/api/admin/submissions/export', { headers })
          ),
        () =>
          adminProjectDelete(
            new Request('http://localhost:3000/api/admin/projects/proj-1', {
              method: 'DELETE',
              headers,
            }),
            { params: Promise.resolve({ id: 'proj-1' }) }
          ),
        () =>
          adminNewsDelete(
            new Request('http://localhost:3000/api/admin/news/news-1', {
              method: 'DELETE',
              headers,
            }),
            { params: Promise.resolve({ id: 'news-1' }) }
          ),
        () =>
          adminBoardDelete(
            new Request('http://localhost:3000/api/admin/board/mem-1', {
              method: 'DELETE',
              headers,
            }),
            { params: Promise.resolve({ id: 'mem-1' }) }
          ),
        () =>
          mediaDelete(
            new Request('http://localhost:3000/api/media/asset-1', {
              method: 'DELETE',
              headers,
            }),
            { params: Promise.resolve({ assetId: 'asset-1' }) }
          ),
      ];

      for (const invoke of adminOnlyCalls) {
        const res = await invoke();
        assert.strictEqual(res.status, 403);
      }
    });

    it('allows ADMIN on user management endpoint', async () => {
      const res = await adminUsersGet(
        new Request('http://localhost:3000/api/admin/users', {
          headers: { authorization: `Bearer ${adminToken}` },
        })
      );
      assert.strictEqual(res.status, 200);
    });
  });

  describe('3. SQL Injection & XSS Defenses', () => {
    it('parameterizes SQL injection probes on public search endpoints without error or table loss', async () => {
      const sqliPayloads = [
        "' OR '1'='1",
        "'; DROP TABLE projects; --",
        '1 UNION SELECT password_hash FROM users --',
      ];

      for (const payload of sqliPayloads) {
        const projRes = await publicProjectsGet(
          new Request(`http://localhost:3000/api/projects?q=${encodeURIComponent(payload)}`)
        );
        assert.strictEqual(projRes.status, 200);

        const newsRes = await publicNewsGet(
          new Request(`http://localhost:3000/api/news?q=${encodeURIComponent(payload)}`)
        );
        assert.strictEqual(newsRes.status, 200);
      }

      const tables = db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='projects'")
        .get();
      assert.ok(tables, 'projects table must remain intact after SQLi probes');
    });

    it('sanitizes XSS payloads on CMS project and news creation', async () => {
      const headers = {
        authorization: `Bearer ${editorToken}`,
        'content-type': 'application/json',
      };

      const newsRes = await adminNewsPost(
        new Request('http://localhost:3000/api/admin/news', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            title: 'Security Verification XSS Test',
            newsType: 'ANNOUNCEMENT',
            content:
              '<p>Safe</p><script>alert(1)</script><img src="x" onerror="alert(2)"><a href="javascript:alert(3)">link</a>',
            status: 'DRAFT',
          }),
        })
      );
      assert.strictEqual(newsRes.status, 201);
      const newsJson = await newsRes.json();
      assert.ok(!newsJson.data.content.includes('<script'));
      assert.ok(!newsJson.data.content.includes('onerror='));
      assert.ok(!newsJson.data.content.includes('javascript:'));

      const projRes = await adminProjectsPost(
        new Request('http://localhost:3000/api/admin/projects', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            title: 'Security XSS Project Test',
            category: 'HEALTHCARE',
            eventDate: '2026-12-20',
            location: 'Balangoda Town Hall',
            summary: 'Valid summary with <script>alert(1)</script> sanitized safely.',
            description: '<p>Detailed community project report.</p><svg onload="alert(1)"></svg>',
            status: 'DRAFT',
          }),
        })
      );
      assert.strictEqual(projRes.status, 201);
      const projJson = await projRes.json();
      assert.ok(!projJson.data.description.includes('<svg'));
      assert.ok(!projJson.data.description.includes('onload='));
    });
  });

  describe('4. CSRF, Security Headers & HTTPS/HSTS', () => {
    it('blocks cross-site, mismatched origin, and missing/invalid CSRF tokens on state-changing requests', () => {
      const crossSite = verifyCsrfRequest({
        method: 'POST',
        headers: { 'sec-fetch-site': 'cross-site', host: 'portal.lionsbalangoda.org' },
      });
      assert.strictEqual(crossSite.valid, false);
      assert.strictEqual(crossSite.statusCode, 403);

      const badOrigin = verifyCsrfRequest({
        method: 'DELETE',
        headers: { origin: 'https://evil.attacker.test', host: 'portal.lionsbalangoda.org' },
      });
      assert.strictEqual(badOrigin.valid, false);
      assert.strictEqual(badOrigin.statusCode, 403);

      const missingToken = verifyCsrfRequest({
        method: 'POST',
        headers: {
          host: 'portal.lionsbalangoda.org',
          origin: 'https://portal.lionsbalangoda.org',
          cookie: `${CSRF_COOKIE_NAME}=validtoken123`,
        },
      });
      assert.strictEqual(missingToken.valid, false);
      assert.strictEqual(missingToken.statusCode, 403);

      const validCsrf = verifyCsrfRequest({
        method: 'POST',
        headers: {
          host: 'portal.lionsbalangoda.org',
          origin: 'https://portal.lionsbalangoda.org',
          cookie: `${CSRF_COOKIE_NAME}=validtoken123`,
          [CSRF_HEADER_NAME]: 'validtoken123',
        },
      });
      assert.strictEqual(validCsrf.valid, true);
    });

    it('emits required security headers and production HSTS + upgrade-insecure-requests', () => {
      const req = new NextRequest('http://localhost:3000/projects');
      const res = middleware(req);
      assert.strictEqual(res.headers.get('X-Content-Type-Options'), 'nosniff');
      assert.strictEqual(res.headers.get('X-Frame-Options'), 'DENY');
      assert.ok(res.headers.get('Content-Security-Policy')?.includes("frame-ancestors 'none'"));
      assert.ok(res.headers.get('Referrer-Policy'));
      assert.ok(res.headers.get('Permissions-Policy'));

      const prodHeaders = getSecurityHeaders({ isProduction: true });
      const hsts = prodHeaders.find((h) => h.key === 'Strict-Transport-Security');
      assert.ok(hsts && hsts.value.includes('max-age=63072000'));
      assert.ok(buildContentSecurityPolicy().includes("object-src 'none'"));
    });
  });

  describe('5. Safe Error Responses & File-Upload Abuse Protection', () => {
    it('returns sanitized safe error without leaking internal details on malformed upload request', async () => {
      const res = await mediaUploadPost(
        new Request('http://localhost:3000/api/media/upload', {
          method: 'POST',
          headers: {
            authorization: `Bearer ${editorToken}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({}),
        })
      );
      assert.strictEqual(res.status, 500);
      const body = await res.json();
      assert.strictEqual(body.success, false);
      assert.ok(body.trackingId);
      assert.ok(!String(body.error).startsWith('Upload error:'));

      const prodSafe = formatSafeErrorForClient(
        new Error('SQLITE_ERROR: internal table leak'),
        'Unable to process media upload at this time.',
        true
      );
      assert.strictEqual(prodSafe.error, 'Unable to process media upload at this time.');
      assert.ok(prodSafe.trackingId);
    });

    it('blocks spoofed non-image files, oversized files, and traversal filenames', () => {
      const fakeImage = Buffer.from('<script>alert(1)</script>');
      const magicCheck = validateImageBuffer(fakeImage, 'evil.jpg');
      assert.strictEqual(magicCheck.valid, false);

      const oversized = Buffer.alloc(6 * 1024 * 1024, 0xff);
      oversized[0] = 0xff;
      oversized[1] = 0xd8;
      oversized[2] = 0xff;
      const sizeCheck = validateImageBuffer(oversized, 'huge.jpg');
      assert.strictEqual(sizeCheck.valid, false);
      assert.match(sizeCheck.error || '', /exceeds/);

      assert.strictEqual(sanitizeFileName('../../etc/passwd'), 'etcpasswd');
    });
  });
});
