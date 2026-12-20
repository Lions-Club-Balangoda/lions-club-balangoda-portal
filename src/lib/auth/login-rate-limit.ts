/**
 * src/lib/auth/login-rate-limit.ts
 * Shared Failed-Login Rate Limiting (LBW-38)
 *
 * - Enforces configurable per-account and per-trusted-IP limits across BOTH
 *   /api/admin/auth/login and /api/auth/login.
 * - Checked BEFORE expensive bcrypt verification to mitigate DoS.
 * - Reuses proxy-safe IP resolution and PII-free security logging from LBW-53
 *   without altering public form limits or behavior.
 * - Temporary window-based throttling only (no permanent account lockouts).
 */

import { NextResponse } from 'next/server.js';
import {
  logSecurityAbuseEvent,
  resolveClientIp,
} from '../security/form-abuse-protection.ts';

export const DEFAULT_LOGIN_MAX_ATTEMPTS = 5;
export const DEFAULT_LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
export const DEFAULT_LOGIN_MAX_ENTRIES = 10_000;

export interface LoginRateLimitPolicy {
  maxAttempts: number;
  windowMs: number;
  maxEntries: number;
}

interface LoginLimitEntry {
  failures: number;
  resetAt: number;
  lastSeenAt: number;
}

const loginLimitStore = new Map<string, LoginLimitEntry>();

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getLoginRateLimitPolicy(
  overrides?: Partial<LoginRateLimitPolicy>
): LoginRateLimitPolicy {
  return {
    maxAttempts:
      overrides?.maxAttempts ??
      parsePositiveInt(process.env.LOGIN_RATE_LIMIT_MAX_ATTEMPTS, DEFAULT_LOGIN_MAX_ATTEMPTS),
    windowMs:
      overrides?.windowMs ??
      parsePositiveInt(process.env.LOGIN_RATE_LIMIT_WINDOW_MS, DEFAULT_LOGIN_WINDOW_MS),
    maxEntries:
      overrides?.maxEntries ??
      parsePositiveInt(process.env.LOGIN_RATE_LIMIT_MAX_ENTRIES, DEFAULT_LOGIN_MAX_ENTRIES),
  };
}

function pruneAndCapStore(maxEntries: number, now: number): void {
  for (const [key, entry] of loginLimitStore.entries()) {
    if (entry.resetAt <= now) {
      loginLimitStore.delete(key);
    }
  }
  while (loginLimitStore.size >= maxEntries) {
    let oldestKey: string | null = null;
    let oldestSeen = Infinity;
    for (const [key, entry] of loginLimitStore.entries()) {
      if (entry.lastSeenAt < oldestSeen) {
        oldestSeen = entry.lastSeenAt;
        oldestKey = key;
      }
    }
    if (!oldestKey) break;
    loginLimitStore.delete(oldestKey);
  }
}

function getBucketKeys(
  request: Request,
  identifier: string | undefined,
  options?: { trustProxy?: boolean; trustedProxyHops?: number; isProduction?: boolean }
): { keys: string[]; clientIp: string | null; ipUnresolvedInProd: boolean } {
  const keys: string[] = [];
  const resolution = resolveClientIp(request, options);

  if (resolution.ip) {
    keys.push(`login-ip:${resolution.ip}`);
  }

  if (identifier && identifier.trim().length > 0) {
    keys.push(`login-acct:${identifier.trim().toLowerCase()}`);
  }

  return {
    keys,
    clientIp: resolution.ip,
    ipUnresolvedInProd: resolution.source === 'unresolved',
  };
}

/**
 * Checks whether the current IP or account is already throttled BEFORE running bcrypt.
 */
export function checkLoginRateLimit(
  request: Request,
  identifier?: string,
  options?: {
    endpoint?: string;
    policy?: Partial<LoginRateLimitPolicy>;
    trustProxy?: boolean;
    trustedProxyHops?: number;
    isProduction?: boolean;
    now?: number;
    logger?: (message: string) => void;
  }
): { allowed: true } | { allowed: false; retryAfterSeconds: number; response: NextResponse } {
  const now = options?.now ?? Date.now();
  const policy = getLoginRateLimitPolicy(options?.policy);
  const { keys, clientIp, ipUnresolvedInProd } = getBucketKeys(request, identifier, options);

  if (ipUnresolvedInProd) {
    logSecurityAbuseEvent({
      type: 'IP_RESOLUTION_UNAVAILABLE',
      endpoint: options?.endpoint ?? '/api/auth/login',
      logger: options?.logger,
    });
  }

  let maxRetrySeconds = 0;
  for (const key of keys) {
    const entry = loginLimitStore.get(key);
    if (!entry) continue;
    if (entry.resetAt <= now) {
      loginLimitStore.delete(key);
      continue;
    }
    if (entry.failures >= policy.maxAttempts) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      if (retryAfter > maxRetrySeconds) {
        maxRetrySeconds = retryAfter;
      }
    }
  }

  if (maxRetrySeconds > 0) {
    logSecurityAbuseEvent({
      type: 'RATE_LIMIT_EXCEEDED',
      endpoint: options?.endpoint ?? '/api/auth/login',
      clientIp,
      retryAfterSeconds: maxRetrySeconds,
      logger: options?.logger,
    });

    return {
      allowed: false,
      retryAfterSeconds: maxRetrySeconds,
      response: NextResponse.json(
        {
          success: false,
          error: 'Too many failed login attempts. Please wait a few minutes and try again.',
          message: 'Too many failed login attempts. Please wait a few minutes and try again.',
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(maxRetrySeconds),
          },
        }
      ),
    };
  }

  return { allowed: true };
}

/**
 * Records a failed login attempt for both the account and trusted IP buckets.
 */
export function recordFailedLoginAttempt(
  request: Request,
  identifier?: string,
  options?: {
    policy?: Partial<LoginRateLimitPolicy>;
    trustProxy?: boolean;
    trustedProxyHops?: number;
    isProduction?: boolean;
    now?: number;
  }
): void {
  const now = options?.now ?? Date.now();
  const policy = getLoginRateLimitPolicy(options?.policy);
  const { keys } = getBucketKeys(request, identifier, options);

  pruneAndCapStore(policy.maxEntries, now);

  for (const key of keys) {
    const existing = loginLimitStore.get(key);
    if (existing && existing.resetAt > now) {
      existing.failures += 1;
      existing.lastSeenAt = now;
    } else {
      loginLimitStore.set(key, {
        failures: 1,
        resetAt: now + policy.windowMs,
        lastSeenAt: now,
      });
    }
  }
}

/**
 * Clears account-level failure count and refunds the pre-reserved IP slot on valid login.
 */
export function clearAccountLoginFailures(
  identifier?: string,
  request?: Request,
  options?: { trustProxy?: boolean; trustedProxyHops?: number; isProduction?: boolean }
): void {
  if (identifier && identifier.trim()) {
    loginLimitStore.delete(`login-acct:${identifier.trim().toLowerCase()}`);
  }
  if (request) {
    const resolution = resolveClientIp(request, options);
    if (resolution.ip) {
      const ipKey = `login-ip:${resolution.ip}`;
      const entry = loginLimitStore.get(ipKey);
      if (entry) {
        if (entry.failures <= 1) {
          loginLimitStore.delete(ipKey);
        } else {
          entry.failures -= 1;
        }
      }
    }
  }
}

/**
 * Atomically checks the login rate limit and reserves an attempt slot BEFORE
 * async bcrypt verification so concurrent requests cannot bypass the limit.
 */
export function reserveLoginAttempt(
  request: Request,
  identifier?: string,
  options?: {
    endpoint?: string;
    policy?: Partial<LoginRateLimitPolicy>;
    trustProxy?: boolean;
    trustedProxyHops?: number;
    isProduction?: boolean;
    now?: number;
    logger?: (message: string) => void;
  }
): { allowed: true } | { allowed: false; retryAfterSeconds: number; response: NextResponse } {
  const check = checkLoginRateLimit(request, identifier, options);
  if (!check.allowed) {
    return check;
  }
  recordFailedLoginAttempt(request, identifier, options);
  return { allowed: true };
}

export function resetLoginRateLimitStore(): void {
  loginLimitStore.clear();
}
