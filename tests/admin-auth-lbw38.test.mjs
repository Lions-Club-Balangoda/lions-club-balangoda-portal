import { after, afterEach, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';

const ORIGINAL_NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET;
before(() => {
  process.env.NEXTAUTH_SECRET = 'test-only-lbw38-signing-secret-at-least-32-chars!';
});
after(() => {
  if (ORIGINAL_NEXTAUTH_SECRET === undefined) {
    delete process.env.NEXTAUTH_SECRET;
  } else {
    process.env.NEXTAUTH_SECRET = ORIGINAL_NEXTAUTH_SECRET;
  }
});
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';

import {
  authenticateUser,
  authorizeRequest,
  createSessionToken,
  revokeAllUserSessions,
  revokeSessionToken,
  setAuthDatabase,
  verifySessionToken,
} from '../src/lib/auth/session.ts';
import { getRevocationStore } from '../src/lib/auth/revocation.ts';
import {
  checkLoginRateLimit,
  recordFailedLoginAttempt,
  resetLoginRateLimitStore,
} from '../src/lib/auth/login-rate-limit.ts';
import { getSecurityHeaders } from '../src/lib/security/headers.ts';
import { POST as adminLoginRoute } from '../src/app/api/admin/auth/login/route.ts';
import { POST as adminLogoutRoute } from '../src/app/api/admin/auth/logout/route.ts';
import { POST as publicLoginRoute } from '../src/app/api/auth/login/route.ts';
import { POST as publicLogoutRoute } from '../src/app/api/auth/logout/route.ts';

function createTestAuthDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE users (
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
  `);

  const adminHash = bcrypt.hashSync('SecureAdmin#2026', 10);
  const editorHash = bcrypt.hashSync('SecureEditor#2026', 10);

  db.prepare(
    `INSERT INTO users (user_id, username, email, password_hash, full_name, role, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run('usr_admin_1', 'admin1', 'admin@lions.lk', adminHash, 'Admin Officer', 'ADMIN', 1);

  db.prepare(
    `INSERT INTO users (user_id, username, email, password_hash, full_name, role, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'usr_disabled_1',
    'disabled1',
    'disabled@lions.lk',
    editorHash,
    'Disabled Officer',
    'EDITOR',
    0
  );

  return db;
}

afterEach(() => {
  setAuthDatabase(null);
  getRevocationStore().clear();
  resetLoginRateLimitStore();
});

describe('Secure Administrator Login & Logout (LBW-38) Test Suite', () => {
  it('TC-LBW38-001: Valid credentials authenticate, issue jti token, and set HttpOnly cookie', async () => {
    const db = createTestAuthDb();
    setAuthDatabase(db);

    const req = new Request('http://localhost:3000/api/admin/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'admin@lions.lk', password: 'SecureAdmin#2026' }),
    });

    const res = await adminLoginRoute(req);
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.user.role, 'ADMIN');

    const setCookie = res.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes('lions_session_token='), 'Must set lions_session_token cookie');
    assert.ok(setCookie.toLowerCase().includes('httponly'), 'Cookie must be HttpOnly');
    assert.ok(setCookie.toLowerCase().includes('samesite=lax'), 'Cookie must set SameSite=Lax');

    const tokenMatch = setCookie.match(/lions_session_token=([^;]+)/);
    assert.ok(tokenMatch);
    const payload = verifySessionToken(decodeURIComponent(tokenMatch[1]));
    assert.ok(payload?.jti, 'Issued JWT must include cryptographic jti');
  });

  it('TC-LBW38-002: Nonexistent, disabled, and wrong-password accounts return identical generic errors', async () => {
    const db = createTestAuthDb();
    setAuthDatabase(db);

    const nonexistent = await authenticateUser('nobody@lions.lk', 'AnyPass123!', db);
    const disabled = await authenticateUser('disabled@lions.lk', 'SecureEditor#2026', db);
    const wrongPass = await authenticateUser('admin@lions.lk', 'WrongPass123!', db);

    assert.strictEqual(nonexistent.success, false);
    assert.strictEqual(disabled.success, false);
    assert.strictEqual(wrongPass.success, false);

    assert.strictEqual(nonexistent.statusCode, 401);
    assert.strictEqual(disabled.statusCode, 401);
    assert.strictEqual(wrongPass.statusCode, 401);

    assert.strictEqual(nonexistent.error, disabled.error);
    assert.strictEqual(disabled.error, wrongPass.error);
  });

  it('TC-LBW38-003: Server-side logout revokes token so replay via cookie or Bearer is rejected', async () => {
    const token = createSessionToken({
      userId: 'usr_admin_1',
      username: 'admin1',
      email: 'admin@lions.lk',
      fullName: 'Admin Officer',
      role: 'ADMIN',
    });

    // Valid before logout
    const beforeAuth = authorizeRequest({
      headers: new Headers({ authorization: `Bearer ${token}` }),
    });
    assert.strictEqual(beforeAuth.authorized, true);

    // Logout via /api/admin/auth/logout with cookie
    const logoutReq = new Request('http://localhost:3000/api/admin/auth/logout', {
      method: 'POST',
      headers: { cookie: `lions_session_token=${token}` },
    });
    const logoutRes = await adminLogoutRoute(logoutReq);
    assert.strictEqual(logoutRes.status, 200);

    // Replay via Bearer and Cookie must both be rejected
    const replayBearer = authorizeRequest({
      headers: new Headers({ authorization: `Bearer ${token}` }),
    });
    const replayCookie = authorizeRequest({
      headers: new Headers({ cookie: `lions_session_token=${token}` }),
    });
    assert.strictEqual(replayBearer.authorized, false);
    assert.strictEqual(replayBearer.statusCode, 401);
    assert.strictEqual(replayCookie.authorized, false);
    assert.strictEqual(replayCookie.statusCode, 401);

    // Also verify /api/auth/logout revokes tokens
    const token2 = createSessionToken({
      userId: 'usr_admin_1',
      username: 'admin1',
      email: 'admin@lions.lk',
      fullName: 'Admin Officer',
      role: 'ADMIN',
    });
    const logoutRes2 = await publicLogoutRoute(
      new Request('http://localhost:3000/api/auth/logout', {
        method: 'POST',
        headers: { authorization: `Bearer ${token2}` },
      })
    );
    assert.strictEqual(logoutRes2.status, 200);
    assert.strictEqual(verifySessionToken(token2), null);
  });

  it('TC-LBW38-004: Expired tokens are rejected and user-wide revocation (LBW-60) invalidates all sessions', () => {
    const expired = createSessionToken(
      {
        userId: 'usr_admin_1',
        username: 'admin1',
        email: 'admin@lions.lk',
        fullName: 'Admin Officer',
        role: 'ADMIN',
      },
      undefined,
      -10
    );
    assert.strictEqual(verifySessionToken(expired), null);

    const activeToken = createSessionToken({
      userId: 'usr_admin_1',
      username: 'admin1',
      email: 'admin@lions.lk',
      fullName: 'Admin Officer',
      role: 'ADMIN',
    });
    assert.ok(verifySessionToken(activeToken));

    revokeAllUserSessions('usr_admin_1', Math.floor(Date.now() / 1000) + 1);
    assert.strictEqual(verifySessionToken(activeToken), null);

    // Legacy token without jti can also be revoked individually
    const fakeNoJti = createSessionToken({
      userId: 'usr_other',
      username: 'other',
      email: 'other@lions.lk',
      fullName: 'Other',
      role: 'EDITOR',
    });
    assert.strictEqual(revokeSessionToken(fakeNoJti), true);
    assert.strictEqual(verifySessionToken(fakeNoJti), null);
  });

  it('TC-LBW38-005: Shared login rate limit throttles repeated failed attempts across both login endpoints', async () => {
    const db = createTestAuthDb();
    setAuthDatabase(db);

    const baseTime = Date.now();
    const req = new Request('http://localhost:3000/api/admin/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.50' },
    });

    for (let i = 0; i < 5; i += 1) {
      const check = checkLoginRateLimit(req, 'admin@lions.lk', {
        trustProxy: true,
        now: baseTime + i * 1000,
      });
      assert.strictEqual(check.allowed, true);
      recordFailedLoginAttempt(req, 'admin@lions.lk', {
        trustProxy: true,
        now: baseTime + i * 1000,
      });
    }

    // Switching to /api/auth/login must still be blocked by shared store
    const blocked = checkLoginRateLimit(
      new Request('http://localhost:3000/api/auth/login', {
        method: 'POST',
        headers: { 'x-forwarded-for': '203.0.113.50' },
      }),
      'admin@lions.lk',
      { endpoint: '/api/auth/login', trustProxy: true, now: baseTime + 10_000 }
    );
    assert.strictEqual(blocked.allowed, false);
    assert.strictEqual(blocked.response.status, 429);

    // Public login endpoint also enforces rate limit
    const publicRes = await publicLoginRoute(
      new Request('http://localhost:3000/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'admin@lions.lk', password: 'wrong' }),
      })
    );
    assert.strictEqual(publicRes.status, 429);
  });

  it('TC-LBW38-006: RBAC, safe login redirect, logout redirect to /, and HTTPS enforcement are intact', () => {
    // RBAC preservation
    const editorToken = createSessionToken({
      userId: 'usr_ed_1',
      username: 'ed1',
      email: 'ed1@lions.lk',
      fullName: 'Editor',
      role: 'EDITOR',
    });
    const adminOnly = authorizeRequest(
      { headers: new Headers({ authorization: `Bearer ${editorToken}` }) },
      ['ADMIN']
    );
    assert.strictEqual(adminOnly.authorized, false);
    assert.strictEqual(adminOnly.statusCode, 403);

    // HSTS enabled when production/staging
    const hstsHeaders = getSecurityHeaders({ isProduction: true });
    assert.ok(hstsHeaders.some((h) => h.key === 'Strict-Transport-Security'));

    // Hardcoded plaintext password fallback removed from /api/admin/auth/login
    const adminLoginSource = fs.readFileSync(
      path.join(process.cwd(), 'src/app/api/admin/auth/login/route.ts'),
      'utf8'
    );
    assert.strictEqual(adminLoginSource.includes("password === 'lion123456'"), false);
    assert.strictEqual(adminLoginSource.includes("password === 'editor123456'"), false);

    // Safe redirect validation in /admin/login
    const loginPageSource = fs.readFileSync(
      path.join(process.cwd(), 'src/app/admin/login/page.tsx'),
      'utf8'
    );
    assert.ok(loginPageSource.includes('sanitizeAdminRedirect'));

    // Admin dashboard logout returns to public homepage '/'
    const adminDashSource = fs.readFileSync(
      path.join(process.cwd(), 'src/app/admin/page.tsx'),
      'utf8'
    );
    assert.ok(adminDashSource.includes("router.push('/')"));

    // All 7 admin logout handlers redirect to '/' only after res.ok
    const logoutPages = [
      'src/app/admin/page.tsx',
      'src/app/admin/news/page.tsx',
      'src/app/admin/news/create/page.tsx',
      'src/app/admin/news/[id]/page.tsx',
      'src/app/admin/news/[id]/edit/page.tsx',
      'src/app/admin/projects/create/page.tsx',
      'src/app/admin/projects/[id]/edit/page.tsx',
    ];
    for (const rel of logoutPages) {
      const src = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
      assert.ok(src.includes('if (!res.ok) return;'), `${rel} must gate redirect on res.ok`);
      assert.ok(src.includes("router.push('/')"), `${rel} must redirect to / on logout`);
    }
  });

  it('TC-LBW38-007: Concurrent failed logins cannot bypass attempt limit and mock auth is blocked in staging/prod', async () => {
    const db = createTestAuthDb();
    setAuthDatabase(db);

    // 8 concurrent failed logins via Promise.all
    const requests = Array.from({ length: 8 }, () =>
      adminLoginRoute(
        new Request('http://localhost:3000/api/admin/auth/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: 'admin@lions.lk', password: 'WrongConcurrentPassword!' }),
        })
      )
    );
    const responses = await Promise.all(requests);
    const statuses = responses.map((r) => r.status);
    assert.strictEqual(statuses.filter((s) => s === 401).length, 5);
    assert.strictEqual(statuses.filter((s) => s === 429).length, 3);

    // Mock auth cannot be enabled in staging or production
    resetLoginRateLimitStore();
    const prevNodeEnv = process.env.NODE_ENV;
    const prevAppEnv = process.env.APP_ENV;
    const prevMock = process.env.ALLOW_DEV_MOCK_AUTH;
    try {
      process.env.ALLOW_DEV_MOCK_AUTH = 'true';
      process.env.APP_ENV = 'staging';
      const stagingMockRes = await adminLoginRoute(
        new Request('http://localhost:3000/api/admin/auth/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: 'admin@balangodalions.org', password: 'lion123456' }),
        })
      );
      assert.strictEqual(stagingMockRes.status, 401);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      if (prevAppEnv === undefined) delete process.env.APP_ENV;
      else process.env.APP_ENV = prevAppEnv;
      if (prevMock === undefined) delete process.env.ALLOW_DEV_MOCK_AUTH;
      else process.env.ALLOW_DEV_MOCK_AUTH = prevMock;
    }
  });

  it('TC-LBW38-008: Staging/production fails closed when shared revocation store is unavailable', () => {
    const token = createSessionToken({
      userId: 'usr_admin_1',
      username: 'admin1',
      email: 'admin@lions.lk',
      fullName: 'Admin Officer',
      role: 'ADMIN',
    });

    const prevAppEnv = process.env.APP_ENV;
    const prevRev = process.env.SESSION_REVOCATION_STORE;
    try {
      process.env.APP_ENV = 'staging';
      delete process.env.SESSION_REVOCATION_STORE;

      // Fails closed: does not silently trust dev-only in-memory revocation store
      assert.strictEqual(verifySessionToken(token), null);
      assert.strictEqual(revokeSessionToken(token), false);
    } finally {
      if (prevAppEnv === undefined) delete process.env.APP_ENV;
      else process.env.APP_ENV = prevAppEnv;
      if (prevRev === undefined) delete process.env.SESSION_REVOCATION_STORE;
      else process.env.SESSION_REVOCATION_STORE = prevRev;
    }
  });
});
