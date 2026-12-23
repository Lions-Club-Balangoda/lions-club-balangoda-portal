import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

import {
  createSessionToken,
  getAuthSecret,
  verifySessionToken,
} from '../src/lib/auth/session.ts';
import {
  getAuthSecret as getGuardAuthSecret,
  requireAuth,
} from '../src/lib/auth/guards.ts';
import { validateEnvironment } from '../src/lib/env-validation.ts';

const ORIGINAL_ENV = { ...process.env };

function restoreEnv() {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, ORIGINAL_ENV);
}

const VALID_TEST_SECRET = 'valid-test-signing-secret-with-more-than-32-chars!';
const LEGACY_SESSION_DEFAULT = ['ci-test-secret-must-be-at-least', '32-chars-long-balangoda-portal'].join('-');
const LEGACY_GUARD_DEFAULT = ['balangoda-dev-session-signing', 'secret-key-32chars!'].join('-');

describe('LBW-71 Production Environment & Auth Secret Hardening', () => {
  afterEach(() => {
    restoreEnv();
  });

  it('rejects missing signing secret in getAuthSecret and createSessionToken', () => {
    delete process.env.NEXTAUTH_SECRET;
    process.env.NODE_ENV = 'production';

    assert.throws(() => getAuthSecret(), /NEXTAUTH_SECRET is missing/);
    assert.throws(() => getGuardAuthSecret(), /NEXTAUTH_SECRET is missing/);
    assert.throws(
      () =>
        createSessionToken({
          userId: 'u1',
          username: 'admin',
          email: 'admin@test.lk',
          fullName: 'Admin',
          role: 'ADMIN',
        }),
      /NEXTAUTH_SECRET is missing/
    );
  });

  it('never uses SUPABASE_SECRET_KEY as an authentication signing secret', () => {
    delete process.env.NEXTAUTH_SECRET;
    process.env.SUPABASE_SECRET_KEY = VALID_TEST_SECRET;
    process.env.NODE_ENV = 'production';

    assert.throws(() => getGuardAuthSecret(), /NEXTAUTH_SECRET is missing/);
  });

  it('rejects placeholder and short signing secrets', () => {
    process.env.NEXTAUTH_SECRET = 'your_super_secret_placeholder_value_123456';
    assert.throws(() => getAuthSecret(), /placeholder/);

    process.env.NEXTAUTH_SECRET = 'too-short-secret';
    assert.throws(() => getAuthSecret(), /at least 32 characters/);
  });

  it('rejects tokens signed with legacy fallback secrets', () => {
    const legacyToken = createSessionToken(
      {
        userId: 'u1',
        username: 'admin',
        email: 'admin@test.lk',
        fullName: 'Admin',
        role: 'ADMIN',
      },
      LEGACY_SESSION_DEFAULT
    );

    const legacyGuardToken = createSessionToken(
      {
        userId: 'u1',
        username: 'admin',
        email: 'admin@test.lk',
        fullName: 'Admin',
        role: 'ADMIN',
      },
      LEGACY_GUARD_DEFAULT
    );

    // Configuring NEXTAUTH_SECRET to the legacy defaults must itself be rejected
    process.env.NEXTAUTH_SECRET = LEGACY_SESSION_DEFAULT;
    assert.throws(() => getAuthSecret(), /legacy fallback/);
    assert.strictEqual(verifySessionToken(legacyToken), null);

    process.env.NEXTAUTH_SECRET = LEGACY_GUARD_DEFAULT;
    assert.throws(() => getAuthSecret(), /legacy fallback/);
    assert.strictEqual(verifySessionToken(legacyGuardToken), null);

    // Even with a valid NEXTAUTH_SECRET, tokens signed with old fallbacks are rejected
    process.env.NEXTAUTH_SECRET = VALID_TEST_SECRET;
    assert.strictEqual(verifySessionToken(legacyToken), null);
    assert.strictEqual(verifySessionToken(legacyGuardToken), null);
  });

  it('signs and verifies tokens consistently with an explicitly configured NEXTAUTH_SECRET and preserves RBAC', async () => {
    process.env.NEXTAUTH_SECRET = VALID_TEST_SECRET;

    const token = createSessionToken({
      userId: 'usr-admin-1',
      username: 'lions_admin',
      email: 'admin@lionsbalangoda.org',
      fullName: 'Club Admin',
      role: 'ADMIN',
    });

    const decoded = verifySessionToken(token);
    assert.ok(decoded);
    assert.strictEqual(decoded.sub, 'usr-admin-1');
    assert.strictEqual(decoded.role, 'ADMIN');

    const headers = new Headers({ authorization: `Bearer ${token}` });
    const guardResult = await requireAuth(headers);
    assert.strictEqual(guardResult.errorResponse, null);
    assert.strictEqual(guardResult.user?.role, 'ADMIN');
  });

  it('requireAuth fails closed with 500 without leaking config when NEXTAUTH_SECRET is missing', async () => {
    delete process.env.NEXTAUTH_SECRET;
    const headers = new Headers({ authorization: 'Bearer some.fake.token' });
    const guardResult = await requireAuth(headers);
    assert.strictEqual(guardResult.user, null);
    assert.ok(guardResult.errorResponse);
    assert.strictEqual(guardResult.errorResponse.status, 500);
    const body = await guardResult.errorResponse.json();
    assert.ok(!JSON.stringify(body).includes('NEXTAUTH_SECRET'));
  });

  it('validates staging configuration, HTTPS requirements, and persistent revocation fail-closed behavior', () => {
    const result = validateEnvironment(
      {
        NODE_ENV: 'production',
        APP_ENV: 'staging',
        NEXT_PUBLIC_APP_ENV: 'staging',
        NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
        NEXTAUTH_SECRET: VALID_TEST_SECRET,
        SESSION_REVOCATION_STORE: 'shared',
        ALLOW_DEV_MOCK_AUTH: 'true',
      },
      { sharedRevocationStoreAvailable: false }
    );

    assert.strictEqual(result.environment, 'staging');
    assert.strictEqual(result.valid, false);
    const codes = new Set(result.errors.map((e) => e.code));
    assert.ok(codes.has('INSECURE_APP_URL'));
    assert.ok(codes.has('LOCALHOST_APP_URL'));
    assert.ok(codes.has('UNSAFE_DEV_MOCK_AUTH'));
    assert.ok(codes.has('PERSISTENT_REVOCATION_UNAVAILABLE'));
    assert.ok(codes.has('MISSING_CLOUDINARY_CONFIG'));
    assert.ok(codes.has('MISSING_RESEND_API_KEY'));
  });

  it('passes strict production validation when all required services and shared revocation are configured and excludes secret values', () => {
    const secretVal = 'super-unique-secret-value-never-to-appear-in-logs-123456';
    const resendVal = 're_unique_test_key_never_to_appear_in_logs_123456';
    const cloudVal = 'cloud_unique_secret_never_to_appear_in_logs_123456';

    const result = validateEnvironment(
      {
        NODE_ENV: 'production',
        APP_ENV: 'production',
        NEXT_PUBLIC_APP_ENV: 'production',
        NEXT_PUBLIC_APP_URL: 'https://lionsbalangoda.org',
        NEXTAUTH_SECRET: secretVal,
        CLOUDINARY_CLOUD_NAME: 'balangoda-lions',
        CLOUDINARY_API_KEY: '1234567890',
        CLOUDINARY_API_SECRET: cloudVal,
        RESEND_API_KEY: resendVal,
        EMAIL_FROM: 'Lions Club <noreply@lionsbalangoda.org>',
        TRUST_PROXY: 'true',
        TRUSTED_PROXY_HOPS: '1',
      },
      { sharedRevocationStoreAvailable: true }
    );

    assert.strictEqual(result.valid, true, JSON.stringify(result.errors));
    const serialized = JSON.stringify(result);
    assert.ok(!serialized.includes(secretVal));
    assert.ok(!serialized.includes(resendVal));
    assert.ok(!serialized.includes(cloudVal));
  });

  it('npm run env:check CLI exits non-zero on blocking errors and never prints secret values', () => {
    const badSecret = 'short-secret-leak-check-xyz';
    const proc = spawnSync(
      'node',
      ['--experimental-strip-types', 'scripts/check-env.ts'],
      {
        env: {
          ...process.env,
          NODE_ENV: 'production',
          APP_ENV: 'production',
          NEXTAUTH_SECRET: badSecret,
        },
        encoding: 'utf8',
      }
    );

    assert.notStrictEqual(proc.status, 0);
    const combinedOutput = `${proc.stdout}\n${proc.stderr}`;
    assert.ok(combinedOutput.includes('INVALID_AUTH_SECRET'));
    assert.ok(!combinedOutput.includes(badSecret));
  });
});
