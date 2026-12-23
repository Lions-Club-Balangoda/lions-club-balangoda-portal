import { after, afterEach, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';

const ORIGINAL_NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET;
before(() => {
  process.env.NEXTAUTH_SECRET = 'test-only-recovery-signing-secret-at-least-32-chars!';
});
after(() => {
  if (ORIGINAL_NEXTAUTH_SECRET === undefined) {
    delete process.env.NEXTAUTH_SECRET;
  } else {
    process.env.NEXTAUTH_SECRET = ORIGINAL_NEXTAUTH_SECRET;
  }
});
import { DatabaseSync } from 'node:sqlite';
import { NextRequest } from 'next/server.js';
import bcrypt from 'bcryptjs';

import {
  authenticateUser,
  createSessionToken,
  setAuthDatabase,
  verifySessionToken,
} from '../src/lib/auth/session.ts';
import {
  getRevocationStore,
  isRevocationStoreAvailable,
  setSharedRevocationStore,
} from '../src/lib/auth/revocation.ts';
import { resetLoginRateLimitStore } from '../src/lib/auth/login-rate-limit.ts';
import {
  confirmPasswordReset,
  GENERIC_FORGOT_PASSWORD_MESSAGE,
  hashResetToken,
  requestPasswordReset,
  setPasswordResetDatabase,
} from '../src/lib/auth/password-reset.ts';
import { setEmailTransportForTests } from '../src/lib/email.ts';
import { middleware } from '../src/middleware.ts';
import { POST as forgotPasswordRoute } from '../src/app/api/admin/auth/forgot-password/route.ts';
import { POST as resetPasswordRoute } from '../src/app/api/admin/auth/reset-password/route.ts';

function createRecoveryTestDb() {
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
    CREATE TABLE password_reset_tokens (
      token_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    );
  `);

  const hash = bcrypt.hashSync('OldOfficer#2026', 10);
  db.prepare(
    `INSERT INTO users (user_id, username, email, password_hash, full_name, role, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run('usr_rec_1', 'officer1', 'officer1@lions.lk', hash, 'Officer One', 'ADMIN', 1);

  db.prepare(
    `INSERT INTO users (user_id, username, email, password_hash, full_name, role, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'usr_rec_disabled',
    'disabled1',
    'disabled@lions.lk',
    hash,
    'Disabled Officer',
    'EDITOR',
    0
  );

  return db;
}

afterEach(() => {
  setPasswordResetDatabase(null);
  setAuthDatabase(null);
  setEmailTransportForTests(null);
  getRevocationStore().clear();
  resetLoginRateLimitStore();
});

describe('Administrator Password Recovery (LBW-60) Test Suite', () => {
  it('TC-LBW60-001: Forgot-password returns identical generic response for active, disabled, and nonexistent accounts', async () => {
    const db = createRecoveryTestDb();
    setPasswordResetDatabase(db);

    const sentEmails = [];
    setEmailTransportForTests(async (msg) => {
      sentEmails.push(msg);
      return { sent: true, messageId: 'mock-msg-1' };
    });

    const activeRes = await requestPasswordReset('officer1@lions.lk', db);
    const disabledRes = await requestPasswordReset('disabled@lions.lk', db);
    const missingRes = await requestPasswordReset('nobody@lions.lk', db);

    assert.strictEqual(activeRes.message, GENERIC_FORGOT_PASSWORD_MESSAGE);
    assert.strictEqual(disabledRes.message, GENERIC_FORGOT_PASSWORD_MESSAGE);
    assert.strictEqual(missingRes.message, GENERIC_FORGOT_PASSWORD_MESSAGE);

    // Only active account triggered an email
    assert.strictEqual(sentEmails.length, 1);
    assert.strictEqual(sentEmails[0].to, 'officer1@lions.lk');

    // Extract raw token from email link and verify only its SHA-256 hash is stored in DB
    const urlMatch = sentEmails[0].text.match(/token=([A-Za-z0-9_-]+)/);
    assert.ok(urlMatch, 'Email must include reset token URL');
    const rawToken = urlMatch[1];
    assert.ok(rawToken.length >= 40, 'Token must be 32 random bytes base64url encoded');

    const row = db
      .prepare('SELECT token_hash, used_at FROM password_reset_tokens WHERE user_id = ?')
      .get('usr_rec_1');
    assert.ok(row);
    assert.strictEqual(row.token_hash, hashResetToken(rawToken));
    assert.notStrictEqual(row.token_hash, rawToken);
    assert.strictEqual(row.used_at, null);
  });

  it('TC-LBW60-002: Valid reset updates password, consumes token, invalidates old sessions, and rejects token reuse', async () => {
    const db = createRecoveryTestDb();
    setPasswordResetDatabase(db);
    setAuthDatabase(db);

    let capturedToken = '';
    setEmailTransportForTests(async (msg) => {
      const m = msg.text.match(/token=([A-Za-z0-9_-]+)/);
      if (m) capturedToken = m[1];
      return { sent: true, messageId: 'mock-msg-2' };
    });

    // Issue an active session BEFORE password reset
    const priorSessionToken = createSessionToken({
      userId: 'usr_rec_1',
      username: 'officer1',
      email: 'officer1@lions.lk',
      fullName: 'Officer One',
      role: 'ADMIN',
    });
    assert.ok(verifySessionToken(priorSessionToken));

    await requestPasswordReset('officer1@lions.lk', db);
    assert.ok(capturedToken);

    const resetResult = await confirmPasswordReset(capturedToken, 'NewStrongPass#2026', db);
    assert.strictEqual(resetResult.success, true);
    assert.strictEqual(resetResult.statusCode, 200);

    // Old session must be invalidated
    assert.strictEqual(verifySessionToken(priorSessionToken), null);

    // New password authenticates; old password fails
    const newLogin = await authenticateUser('officer1@lions.lk', 'NewStrongPass#2026', db);
    assert.strictEqual(newLogin.success, true);
    const oldLogin = await authenticateUser('officer1@lions.lk', 'OldOfficer#2026', db);
    assert.strictEqual(oldLogin.success, false);

    // Reusing the same token must fail
    const reuseResult = await confirmPasswordReset(capturedToken, 'AnotherPass#2026', db);
    assert.strictEqual(reuseResult.success, false);
    assert.strictEqual(reuseResult.statusCode, 400);
  });

  it('TC-LBW60-003: Expired, invalid, and concurrent reset attempts are safely rejected', async () => {
    const db = createRecoveryTestDb();
    setPasswordResetDatabase(db);

    let capturedToken = '';
    setEmailTransportForTests(async (msg) => {
      const m = msg.text.match(/token=([A-Za-z0-9_-]+)/);
      if (m) capturedToken = m[1];
      return { sent: true };
    });

    await requestPasswordReset('officer1@lions.lk', db);

    // Concurrent attempts with the same token: only 1 may succeed
    const [resA, resB] = await Promise.all([
      confirmPasswordReset(capturedToken, 'ConcurrentPass1#2026', db),
      confirmPasswordReset(capturedToken, 'ConcurrentPass2#2026', db),
    ]);
    const successes = [resA, resB].filter((r) => r.success);
    assert.strictEqual(successes.length, 1);

    // Expired token rejected
    const expiredRaw = 'expired_token_value_at_least_32_bytes_long_12345';
    db.prepare(
      `INSERT INTO password_reset_tokens (token_id, user_id, token_hash, expires_at)
       VALUES (?, ?, ?, ?)`
    ).run(
      'rst_expired',
      'usr_rec_1',
      hashResetToken(expiredRaw),
      new Date(Date.now() - 60_000).toISOString()
    );
    const expRes = await confirmPasswordReset(expiredRaw, 'ValidPass#2026', db);
    assert.strictEqual(expRes.success, false);
    assert.strictEqual(expRes.statusCode, 400);

    // Password policy (> 72 bytes / < 8 chars) enforced
    const shortRes = await confirmPasswordReset(expiredRaw, 'short', db);
    assert.strictEqual(shortRes.success, false);
    const longRes = await confirmPasswordReset(expiredRaw, 'a'.repeat(73), db);
    assert.strictEqual(longRes.success, false);
  });

  it('TC-LBW60-004: Rate limiting, email delivery failure handling, and staging/prod revocation check', async () => {
    const db = createRecoveryTestDb();
    setPasswordResetDatabase(db);

    // Email failure does not crash or leak token
    setEmailTransportForTests(async () => ({ sent: false, error: 'Provider outage' }));
    const failEmailRes = await requestPasswordReset('officer1@lions.lk', db);
    assert.strictEqual(failEmailRes.success, true);
    assert.strictEqual(failEmailRes.emailDispatched, false);

    // Rate limit on /api/admin/auth/forgot-password (5 requests allowed, 6th returns 429)
    for (let i = 0; i < 5; i += 1) {
      const r = await forgotPasswordRoute(
        new Request('http://localhost:3000/api/admin/auth/forgot-password', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: 'officer1@lions.lk' }),
        })
      );
      assert.strictEqual(r.status, 200);
      assert.ok(r.headers.get('cache-control')?.includes('no-store'));
    }

    const throttledForgot = await forgotPasswordRoute(
      new Request('http://localhost:3000/api/admin/auth/forgot-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'officer1@lions.lk' }),
      })
    );
    assert.strictEqual(throttledForgot.status, 429);

    // Rate limit on /api/admin/auth/reset-password
    resetLoginRateLimitStore();
    for (let i = 0; i < 5; i += 1) {
      const r = await resetPasswordRoute(
        new Request('http://localhost:3000/api/admin/auth/reset-password', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            token: 'invalid_token_12345678901234567890',
            newPassword: 'ValidPassword#2026',
            confirmPassword: 'ValidPassword#2026',
          }),
        })
      );
      assert.strictEqual(r.status, 400);
    }
    const throttledReset = await resetPasswordRoute(
      new Request('http://localhost:3000/api/admin/auth/reset-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          token: 'invalid_token_12345678901234567890',
          newPassword: 'ValidPassword#2026',
          confirmPassword: 'ValidPassword#2026',
        }),
      })
    );
    assert.strictEqual(throttledReset.status, 429);

    // Staging/production without shared revocation store fails safely (503)
    const prevAppEnv = process.env.APP_ENV;
    const prevRev = process.env.SESSION_REVOCATION_STORE;
    try {
      process.env.APP_ENV = 'staging';
      delete process.env.SESSION_REVOCATION_STORE;
      const blocked = await confirmPasswordReset(
        'some_valid_looking_token_1234567890123456',
        'ValidPassword#2026',
        db
      );
      assert.strictEqual(blocked.success, false);
      assert.strictEqual(blocked.statusCode, 503);
    } finally {
      if (prevAppEnv === undefined) delete process.env.APP_ENV;
      else process.env.APP_ENV = prevAppEnv;
      if (prevRev === undefined) delete process.env.SESSION_REVOCATION_STORE;
      else process.env.SESSION_REVOCATION_STORE = prevRev;
    }
  });

  it('TC-LBW60-005: Unauthenticated users can access recovery pages while /admin remains protected', () => {
    const forgotRes = middleware(new NextRequest('http://localhost:3000/admin/forgot-password'));
    assert.strictEqual(forgotRes.status, 200);
    assert.ok(forgotRes.headers.get('cache-control')?.includes('no-store'));
    assert.strictEqual(forgotRes.headers.get('referrer-policy'), 'no-referrer');

    const resetRes = middleware(
      new NextRequest('http://localhost:3000/admin/reset-password?token=abc')
    );
    assert.strictEqual(resetRes.status, 200);
    assert.ok(resetRes.headers.get('cache-control')?.includes('no-store'));
    assert.strictEqual(resetRes.headers.get('referrer-policy'), 'no-referrer');

    const adminRes = middleware(new NextRequest('http://localhost:3000/admin'));
    assert.strictEqual(adminRes.status, 307);
    assert.ok(adminRes.headers.get('location')?.includes('/admin/login'));
  });

  it('TC-LBW60-006: SESSION_REVOCATION_STORE=shared alone cannot bypass persistent storage, and revocation failure rolls back reset', async () => {
    const db = createRecoveryTestDb();
    setPasswordResetDatabase(db);
    setAuthDatabase(db);

    // 1. Env var SESSION_REVOCATION_STORE='shared' alone must NOT enable staging/prod revocation
    const prevAppEnv = process.env.APP_ENV;
    const prevRevEnv = process.env.SESSION_REVOCATION_STORE;
    try {
      process.env.APP_ENV = 'staging';
      process.env.SESSION_REVOCATION_STORE = 'shared';
      assert.strictEqual(isRevocationStoreAvailable(), false);
    } finally {
      if (prevAppEnv === undefined) delete process.env.APP_ENV;
      else process.env.APP_ENV = prevAppEnv;
      if (prevRevEnv === undefined) delete process.env.SESSION_REVOCATION_STORE;
      else process.env.SESSION_REVOCATION_STORE = prevRevEnv;
    }

    // 2. If session revocation throws, DB password update and token consumption are rolled back
    let capturedToken = '';
    setEmailTransportForTests(async (msg) => {
      const m = msg.text.match(/token=([A-Za-z0-9_-]+)/);
      if (m) capturedToken = m[1];
      return { sent: true };
    });
    await requestPasswordReset('officer1@lions.lk', db);

    const failingStore = {
      revokeToken() {},
      isTokenRevoked() {
        return false;
      },
      revokeAllUserSessions() {
        throw new Error('Revocation backend unavailable');
      },
      isUserSessionRevoked() {
        return false;
      },
      pruneExpired() {
        return 0;
      },
      clear() {},
    };

    try {
      setSharedRevocationStore(failingStore);
      const res = await confirmPasswordReset(capturedToken, 'RolledBackPass#2026', db);
      assert.strictEqual(res.success, false);
      assert.strictEqual(res.statusCode, 503);

      // Password was NOT updated and token was NOT consumed
      const oldLogin = await authenticateUser('officer1@lions.lk', 'OldOfficer#2026', db);
      assert.strictEqual(oldLogin.success, true);
      const tokenRow = db
        .prepare('SELECT used_at FROM password_reset_tokens WHERE token_hash = ?')
        .get(hashResetToken(capturedToken));
      assert.strictEqual(tokenRow.used_at, null);
    } finally {
      setSharedRevocationStore(null);
    }
  });
});
