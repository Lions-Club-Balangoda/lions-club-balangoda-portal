import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import {
  checkAndConsumeRateLimit,
  evaluateFormAbuseProtection,
  getDefaultRateLimitPolicy,
  getRateLimitStoreSize,
  HONEYPOT_FIELD_NAME,
  isHoneypotTriggered,
  resetRateLimitStore,
  resolveClientIp,
} from '../src/lib/security/form-abuse-protection.ts';
import { validateVolunteerInput } from '../src/lib/volunteers-validation.ts';

function makeRequest(headers = {}) {
  return new Request('http://localhost:3000/api/volunteer', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
  });
}

afterEach(() => {
  resetRateLimitStore();
});

describe('Public Form Spam & Abuse Protection (LBW-53) Test Suite', () => {
  it('TC-ABUSE-001: Legitimate volunteer submission passes abuse check and validation without regression', async () => {
    const payload = {
      fullName: 'Nimal Perera',
      email: 'nimal@lions-test.lk',
      phoneNumber: '+94 77 123 4567',
      areaOfInterest: 'Vision Care & Healthcare',
      motivationStatement: 'Happy to assist with eye camps.',
      privacyConsent: true,
      [HONEYPOT_FIELD_NAME]: '',
    };

    const logs = [];
    const result = evaluateFormAbuseProtection(makeRequest(), payload, {
      endpoint: '/api/volunteer',
      neutralSuccessResponse: { status: 201, body: { success: true } },
      logger: (msg) => logs.push(msg),
    });

    assert.strictEqual(result.blocked, false);
    assert.strictEqual(logs.length, 0);

    const validation = validateVolunteerInput(payload);
    assert.strictEqual(validation.isValid, true);
  });

  it('TC-ABUSE-002: Populated honeypot returns neutral 201 success response without leaking detection or logging PII', async () => {
    const payload = {
      fullName: 'Bot User',
      email: 'bot-secret-email@spam.invalid',
      phoneNumber: '+94 77 999 8888',
      [HONEYPOT_FIELD_NAME]: 'https://spam-links.example',
    };

    assert.strictEqual(isHoneypotTriggered(payload), true);

    const logs = [];
    const result = evaluateFormAbuseProtection(makeRequest(), payload, {
      endpoint: '/api/volunteer',
      neutralSuccessResponse: {
        status: 201,
        body: {
          success: true,
          message: 'Thank you for volunteering with Lions Club of Balangoda!',
          applicationId: 'vol_neutral_123',
        },
      },
      logger: (msg) => logs.push(msg),
    });

    assert.strictEqual(result.blocked, true);
    assert.strictEqual(result.reason, 'honeypot');
    assert.strictEqual(result.response.status, 201);

    const json = await result.response.json();
    assert.strictEqual(json.success, true);
    assert.strictEqual(json.applicationId, 'vol_neutral_123');

    assert.strictEqual(logs.length, 1);
    assert.ok(logs[0].includes('HONEYPOT_TRIGGERED'));
    assert.strictEqual(logs[0].includes('bot-secret-email@spam.invalid'), false);
    assert.strictEqual(logs[0].includes('Bot User'), false);
    assert.strictEqual(logs[0].includes('spam-links.example'), false);
  });

  it('TC-ABUSE-003: Per-IP rate limiter enforces configurable threshold, returns 429 + Retry-After, and resets after window', async () => {
    const logs = [];
    const baseTime = 1_700_000_000_000;
    const policy = { maxRequests: 5, windowMs: 15 * 60 * 1000, maxEntries: 100 };

    for (let i = 0; i < 5; i += 1) {
      const res = evaluateFormAbuseProtection(
        makeRequest({ 'x-forwarded-for': '203.0.113.10' }),
        { [HONEYPOT_FIELD_NAME]: '' },
        {
          endpoint: '/api/volunteer',
          neutralSuccessResponse: { status: 201, body: { success: true } },
          policy,
          trustProxy: true,
          now: baseTime + i * 1000,
          logger: (msg) => logs.push(msg),
        }
      );
      assert.strictEqual(res.blocked, false, `Request ${i + 1} within limit should be allowed`);
    }

    // 6th request within window must be blocked with 429
    const blocked = evaluateFormAbuseProtection(
      makeRequest({ 'x-forwarded-for': '203.0.113.10' }),
      { [HONEYPOT_FIELD_NAME]: '' },
      {
        endpoint: '/api/volunteer',
        neutralSuccessResponse: { status: 201, body: { success: true } },
        policy,
        trustProxy: true,
        now: baseTime + 10_000,
        logger: (msg) => logs.push(msg),
      }
    );

    assert.strictEqual(blocked.blocked, true);
    assert.strictEqual(blocked.reason, 'rate_limit');
    assert.strictEqual(blocked.response.status, 429);
    assert.ok(Number(blocked.response.headers.get('Retry-After')) > 0);

    const body = await blocked.response.json();
    assert.strictEqual(body.success, false);
    assert.strictEqual(body.error, 'RateLimitExceeded');

    // Security log must NOT contain raw IP or ordinary SHA-256 of IP
    assert.strictEqual(logs.length, 1);
    assert.ok(logs[0].includes('RATE_LIMIT_EXCEEDED'));
    assert.strictEqual(logs[0].includes('203.0.113.10'), false);
    const plainSha256 = crypto.createHash('sha256').update('203.0.113.10').digest('hex');
    assert.strictEqual(logs[0].includes(plainSha256.slice(0, 16)), false);

    // After window expires, requests from same IP are allowed again
    const afterReset = evaluateFormAbuseProtection(
      makeRequest({ 'x-forwarded-for': '203.0.113.10' }),
      { [HONEYPOT_FIELD_NAME]: '' },
      {
        endpoint: '/api/volunteer',
        neutralSuccessResponse: { status: 201, body: { success: true } },
        policy,
        trustProxy: true,
        now: baseTime + policy.windowMs + 1,
        logger: (msg) => logs.push(msg),
      }
    );
    assert.strictEqual(afterReset.blocked, false);
  });

  it('TC-ABUSE-004: Bounded store enforces maxEntries capacity and cleans up expired entries', () => {
    const policy = { maxRequests: 5, windowMs: 60_000, maxEntries: 3 };
    const t0 = 1_700_000_000_000;

    checkAndConsumeRateLimit('/api/volunteer', '198.51.100.1', policy, t0);
    checkAndConsumeRateLimit('/api/volunteer', '198.51.100.2', policy, t0 + 10);
    checkAndConsumeRateLimit('/api/volunteer', '198.51.100.3', policy, t0 + 20);
    assert.strictEqual(getRateLimitStoreSize(), 3);

    // 4th distinct IP evicts oldest to stay within maxEntries=3
    checkAndConsumeRateLimit('/api/volunteer', '198.51.100.4', policy, t0 + 30);
    assert.strictEqual(getRateLimitStoreSize(), 3);

    // After expiry, adding a new IP prunes all expired entries
    checkAndConsumeRateLimit('/api/volunteer', '198.51.100.5', policy, t0 + 70_000);
    assert.strictEqual(getRateLimitStoreSize(), 1);
  });

  it('TC-ABUSE-005: Reverse-proxy IP resolution rejects spoofed headers when untrusted and never collapses prod users into one bucket', () => {
    const reqWithSpoofedHeader = makeRequest({
      'x-forwarded-for': '1.2.3.4, 198.51.100.99',
      'x-real-ip': '5.6.7.8',
    });

    // Untrusted in production: ignores forwarded headers and returns unresolved (not shared bucket)
    const prodUntrusted = resolveClientIp(reqWithSpoofedHeader, {
      trustProxy: false,
      isProduction: true,
    });
    assert.strictEqual(prodUntrusted.ip, null);
    assert.strictEqual(prodUntrusted.source, 'unresolved');

    // Trusted proxy with 1 hop: reads rightmost IP appended by reverse proxy, not spoofed left IP
    const trustedOneHop = resolveClientIp(reqWithSpoofedHeader, {
      trustProxy: true,
      trustedProxyHops: 1,
      isProduction: true,
    });
    assert.strictEqual(trustedOneHop.ip, '198.51.100.99');
    assert.strictEqual(trustedOneHop.source, 'trusted-forwarded');

    // Default policy uses 5 requests / 15 minutes
    const defaults = getDefaultRateLimitPolicy();
    assert.strictEqual(defaults.maxRequests, 5);
    assert.strictEqual(defaults.windowMs, 15 * 60 * 1000);
  });

  it('TC-ABUSE-006: HoneypotField component is excluded from keyboard focus and assistive technology', () => {
    const honeypotPath = path.join(process.cwd(), 'src/components/forms/HoneypotField.tsx');
    const source = fs.readFileSync(honeypotPath, 'utf8');
    assert.ok(source.includes('aria-hidden="true"'));
    assert.ok(source.includes('tabIndex={-1}'));
    assert.ok(source.includes('autoComplete="off"'));
  });
});
