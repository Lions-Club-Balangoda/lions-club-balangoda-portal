/**
 * src/lib/security/form-abuse-protection.ts
 * Reusable Spam & Abuse Protection for Public Intake Forms (LBW-53)
 *
 * Provides:
 * 1. Accessible honeypot detection with neutral success-shaped responses.
 * 2. Proxy-safe client IP resolution (never blindly trusting forwarded headers).
 * 3. Bounded in-memory per-IP rate limiting with configurable thresholds.
 * 4. PII-free security event logging (no raw IPs, no ordinary IP hashes, no form data).
 */

import crypto from 'node:crypto';
import { NextResponse } from 'next/server.js';

export const HONEYPOT_FIELD_NAME = 'website';

export const DEFAULT_RATE_LIMIT_MAX_REQUESTS = 5;
export const DEFAULT_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
export const DEFAULT_RATE_LIMIT_MAX_ENTRIES = 10_000;

export interface RateLimitPolicy {
  maxRequests: number;
  windowMs: number;
  maxEntries: number;
}

export interface RateLimitEntry {
  count: number;
  resetAt: number;
  lastSeenAt: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  resetAt: number;
}

export interface ClientIpResolution {
  ip: string | null;
  source: 'trusted-forwarded' | 'dev-fallback' | 'unresolved';
}

export type SecurityAbuseEventType =
  | 'HONEYPOT_TRIGGERED'
  | 'RATE_LIMIT_EXCEEDED'
  | 'IP_RESOLUTION_UNAVAILABLE';

export interface SecurityAbuseEvent {
  type: SecurityAbuseEventType;
  endpoint: string;
  clientIp?: string | null;
  retryAfterSeconds?: number;
  logger?: (message: string) => void;
}

export interface AbuseProtectionOptions {
  endpoint: string;
  neutralSuccessResponse: {
    status?: number;
    body: Record<string, unknown>;
  };
  policy?: Partial<RateLimitPolicy>;
  trustProxy?: boolean;
  trustedProxyHops?: number;
  isProduction?: boolean;
  now?: number;
  logger?: (message: string) => void;
}

export type AbuseProtectionResult =
  | { blocked: false }
  | {
      blocked: true;
      reason: 'honeypot' | 'rate_limit';
      response: NextResponse;
    };

const rateLimitStore = new Map<string, RateLimitEntry>();

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Resolves configurable rate-limit policy from environment variables and overrides.
 */
export function getDefaultRateLimitPolicy(
  overrides?: Partial<RateLimitPolicy>
): RateLimitPolicy {
  return {
    maxRequests:
      overrides?.maxRequests ??
      parsePositiveInt(process.env.RATE_LIMIT_MAX_REQUESTS, DEFAULT_RATE_LIMIT_MAX_REQUESTS),
    windowMs:
      overrides?.windowMs ??
      parsePositiveInt(process.env.RATE_LIMIT_WINDOW_MS, DEFAULT_RATE_LIMIT_WINDOW_MS),
    maxEntries:
      overrides?.maxEntries ??
      parsePositiveInt(process.env.RATE_LIMIT_MAX_ENTRIES, DEFAULT_RATE_LIMIT_MAX_ENTRIES),
  };
}

/**
 * Checks whether the decoy honeypot field was populated in a submission payload.
 */
export function isHoneypotTriggered(body: unknown): boolean {
  if (!body || typeof body !== 'object') return false;
  const record = body as Record<string, unknown>;
  const value = record[HONEYPOT_FIELD_NAME];
  return typeof value === 'string' && value.trim().length > 0;
}

function isPlausibleIp(candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.length > 45) return false;
  // IPv4 or IPv6 character set check
  const ipv4 = /^(?:\d{1,3}\.){3}\d{1,3}$/;
  const ipv6 = /^[0-9a-fA-F:]+$/;
  return ipv4.test(trimmed) || (trimmed.includes(':') && ipv6.test(trimmed));
}

/**
 * Resolves the client IP safely without blindly trusting user-controlled headers.
 * Forwarded headers are trusted ONLY when TRUST_PROXY=true (or options.trustProxy=true).
 * In production without trusted proxy IP resolution, returns { ip: null, source: 'unresolved' }
 * rather than collapsing all users into a single shared bucket.
 */
export function resolveClientIp(
  request: Request,
  options?: {
    trustProxy?: boolean;
    trustedProxyHops?: number;
    isProduction?: boolean;
  }
): ClientIpResolution {
  const trustProxy = options?.trustProxy ?? process.env.TRUST_PROXY === 'true';
  const isProduction = options?.isProduction ?? process.env.NODE_ENV === 'production';

  if (trustProxy) {
    const hops = Math.max(
      1,
      options?.trustedProxyHops ?? parsePositiveInt(process.env.TRUSTED_PROXY_HOPS, 1)
    );
    const forwardedFor = request.headers.get('x-forwarded-for');
    if (forwardedFor) {
      const chain = forwardedFor
        .split(',')
        .map((part) => part.trim())
        .filter((part) => isPlausibleIp(part));
      if (chain.length > 0) {
        const index = Math.max(0, chain.length - hops);
        return { ip: chain[index], source: 'trusted-forwarded' };
      }
    }

    const realIp = request.headers.get('x-real-ip');
    if (realIp && isPlausibleIp(realIp)) {
      return { ip: realIp.trim(), source: 'trusted-forwarded' };
    }
  }

  if (!isProduction) {
    return { ip: '127.0.0.1', source: 'dev-fallback' };
  }

  return { ip: null, source: 'unresolved' };
}

/**
 * Removes expired entries and enforces the bounded maxEntries capacity.
 */
function pruneAndEnforceCapacity(maxEntries: number, now: number): void {
  for (const [key, entry] of rateLimitStore.entries()) {
    if (entry.resetAt <= now) {
      rateLimitStore.delete(key);
    }
  }

  while (rateLimitStore.size >= maxEntries) {
    let oldestKey: string | null = null;
    let oldestSeen = Infinity;
    for (const [key, entry] of rateLimitStore.entries()) {
      if (entry.lastSeenAt < oldestSeen) {
        oldestSeen = entry.lastSeenAt;
        oldestKey = key;
      }
    }
    if (!oldestKey) break;
    rateLimitStore.delete(oldestKey);
  }
}

/**
 * Consumes one request token from the bounded in-memory per-IP rate limiter.
 */
export function checkAndConsumeRateLimit(
  endpoint: string,
  clientIp: string,
  policy: RateLimitPolicy,
  now = Date.now()
): RateLimitResult {
  const key = `${endpoint}:${clientIp}`;
  const existing = rateLimitStore.get(key);

  if (existing && existing.resetAt > now) {
    if (existing.count >= policy.maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
        resetAt: existing.resetAt,
      };
    }

    existing.count += 1;
    existing.lastSeenAt = now;
    return {
      allowed: true,
      remaining: policy.maxRequests - existing.count,
      retryAfterSeconds: 0,
      resetAt: existing.resetAt,
    };
  }

  pruneAndEnforceCapacity(policy.maxEntries, now);

  const resetAt = now + policy.windowMs;
  rateLimitStore.set(key, {
    count: 1,
    resetAt,
    lastSeenAt: now,
  });

  return {
    allowed: true,
    remaining: Math.max(0, policy.maxRequests - 1),
    retryAfterSeconds: 0,
    resetAt,
  };
}

/**
 * Clears the in-memory rate-limit store (for deterministic testing).
 */
export function resetRateLimitStore(): void {
  rateLimitStore.clear();
}

/**
 * Returns the current number of active entries in the rate-limit store.
 */
export function getRateLimitStoreSize(): number {
  return rateLimitStore.size;
}

/**
 * Emits a PII-free security log entry.
 * Never logs raw IP addresses, ordinary SHA-256 IP hashes, form fields, or secrets.
 * If RATE_LIMIT_LOG_HMAC_KEY is configured, attaches a keyed HMAC tag for correlation.
 */
export function logSecurityAbuseEvent(event: SecurityAbuseEvent): void {
  const hmacKey = process.env.RATE_LIMIT_LOG_HMAC_KEY;
  const payload: Record<string, unknown> = {
    securityEvent: event.type,
    endpoint: event.endpoint,
    timestamp: new Date().toISOString(),
  };

  if (typeof event.retryAfterSeconds === 'number') {
    payload.retryAfterSeconds = event.retryAfterSeconds;
  }

  if (hmacKey && hmacKey.trim().length > 0 && event.clientIp) {
    payload.clientTag = crypto
      .createHmac('sha256', hmacKey)
      .update(event.clientIp)
      .digest('hex')
      .slice(0, 16);
  }

  const line = `[SecurityAbuseProtection] ${JSON.stringify(payload)}`;
  if (event.logger) {
    event.logger(line);
  } else {
    console.warn(line);
  }
}

/**
 * Evaluates honeypot and per-IP rate limiting for a public form submission endpoint.
 */
export function evaluateFormAbuseProtection(
  request: Request,
  body: unknown,
  options: AbuseProtectionOptions
): AbuseProtectionResult {
  // 1. Honeypot check: return neutral success-shaped response without DB persistence
  if (isHoneypotTriggered(body)) {
    logSecurityAbuseEvent({
      type: 'HONEYPOT_TRIGGERED',
      endpoint: options.endpoint,
      logger: options.logger,
    });
    return {
      blocked: true,
      reason: 'honeypot',
      response: NextResponse.json(options.neutralSuccessResponse.body, {
        status: options.neutralSuccessResponse.status ?? 201,
      }),
    };
  }

  // 2. Proxy-safe IP resolution & per-IP rate limiting
  const policy = getDefaultRateLimitPolicy(options.policy);
  const resolution = resolveClientIp(request, {
    trustProxy: options.trustProxy,
    trustedProxyHops: options.trustedProxyHops,
    isProduction: options.isProduction,
  });

  if (!resolution.ip) {
    // Production deployment missing trusted proxy IP resolution:
    // Do NOT collapse all users into one shared bucket; log deployment misconfiguration.
    logSecurityAbuseEvent({
      type: 'IP_RESOLUTION_UNAVAILABLE',
      endpoint: options.endpoint,
      logger: options.logger,
    });
    return { blocked: false };
  }

  const rateResult = checkAndConsumeRateLimit(
    options.endpoint,
    resolution.ip,
    policy,
    options.now
  );

  if (!rateResult.allowed) {
    logSecurityAbuseEvent({
      type: 'RATE_LIMIT_EXCEEDED',
      endpoint: options.endpoint,
      clientIp: resolution.ip,
      retryAfterSeconds: rateResult.retryAfterSeconds,
      logger: options.logger,
    });
    return {
      blocked: true,
      reason: 'rate_limit',
      response: NextResponse.json(
        {
          success: false,
          error: 'RateLimitExceeded',
          message: 'Too many requests. Please wait a few minutes before trying again.',
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(rateResult.retryAfterSeconds),
          },
        }
      ),
    };
  }

  return { blocked: false };
}
