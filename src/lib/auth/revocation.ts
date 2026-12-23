/**
 * src/lib/auth/revocation.ts
 * Server-Side Session Token Revocation Store (LBW-38, LBW-60)
 *
 * Design:
 * - Supports per-token revocation by `jti` (and signature-digest fallback for legacy
 *   tokens without `jti` claims).
 * - Supports user-wide session invalidation (`revokeAllUserSessions`) for LBW-60
 *   password recovery / account compromise handling.
 * - Never evicts unexpired revoked tokens; only expired entries (`expiresAt <= now`)
 *   are pruned.
 * - NOTE: The default in-memory adapter is restricted to local development/testing
 *   and single-instance runtimes. Production/staging multi-instance deployments
 *   require a persistent shared store (e.g. Redis or DB-backed revocation table).
 */

import crypto from 'node:crypto';

export interface SessionRevocationStore {
  revokeToken(tokenKey: string, expiresAtSeconds: number): void;
  isTokenRevoked(tokenKey: string, nowSeconds?: number): boolean;
  revokeAllUserSessions(userId: string, revokedAtSeconds?: number): void;
  isUserSessionRevoked(userId: string, issuedAtSeconds?: number): boolean;
  pruneExpired(nowSeconds?: number): number;
  clear(): void;
}

class InMemorySessionRevocationStore implements SessionRevocationStore {
  private readonly revokedTokens = new Map<string, number>();
  private readonly userRevokedBefore = new Map<string, number>();

  revokeToken(tokenKey: string, expiresAtSeconds: number): void {
    const now = Math.floor(Date.now() / 1000);
    this.pruneExpired(now);
    const safeExpiry = Math.max(expiresAtSeconds, now);
    this.revokedTokens.set(tokenKey, safeExpiry);
  }

  isTokenRevoked(tokenKey: string, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
    const expiresAt = this.revokedTokens.get(tokenKey);
    if (expiresAt === undefined) return false;
    if (expiresAt <= nowSeconds) {
      this.revokedTokens.delete(tokenKey);
      return false;
    }
    return true;
  }

  revokeAllUserSessions(
    userId: string,
    revokedAtSeconds = Math.floor(Date.now() / 1000)
  ): void {
    const existing = this.userRevokedBefore.get(userId) ?? 0;
    this.userRevokedBefore.set(userId, Math.max(existing, revokedAtSeconds));
  }

  isUserSessionRevoked(userId: string, issuedAtSeconds?: number): boolean {
    const revokedBefore = this.userRevokedBefore.get(userId);
    if (revokedBefore === undefined) return false;
    if (typeof issuedAtSeconds !== 'number') return true;
    return issuedAtSeconds <= revokedBefore;
  }

  pruneExpired(nowSeconds = Math.floor(Date.now() / 1000)): number {
    let removed = 0;
    for (const [key, expiresAt] of this.revokedTokens.entries()) {
      if (expiresAt <= nowSeconds) {
        this.revokedTokens.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  clear(): void {
    this.revokedTokens.clear();
    this.userRevokedBefore.clear();
  }
}

const defaultStore: SessionRevocationStore = new InMemorySessionRevocationStore();
let sharedStoreAdapter: SessionRevocationStore | null = null;

/**
 * Registers a persistent shared revocation store adapter for staging/production
 * (or an isolated test adapter in automated tests).
 */
export function setSharedRevocationStore(store: SessionRevocationStore | null): void {
  sharedStoreAdapter = store;
}

/**
 * Computes a deterministic revocation key for a JWT.
 * Uses `jti:<jti>` when present, or `sig:<sha256(signature)>` for legacy tokens without `jti`.
 */
export function getTokenRevocationKey(
  token: string,
  jti?: string
): string {
  if (jti && jti.trim().length > 0) {
    return `jti:${jti.trim()}`;
  }
  const parts = token.split('.');
  const sigPart = parts.length === 3 ? parts[2] : token;
  const digest = crypto.createHash('sha256').update(sigPart).digest('hex');
  return `sig:${digest}`;
}

/**
 * Indicates whether an actual persistent shared revocation store adapter is registered.
 * Setting SESSION_REVOCATION_STORE=shared alone CANNOT bypass this requirement.
 */
export function isSharedRevocationConfigured(): boolean {
  return sharedStoreAdapter !== null;
}

/**
 * Returns true only when a valid revocation store is available for the current environment.
 * In staging/production, the dev-only in-memory store is NOT permitted to be used silently.
 */
export function isRevocationStoreAvailable(): boolean {
  const requiresSharedStore =
    process.env.NODE_ENV === 'production' || process.env.APP_ENV === 'staging';
  if (requiresSharedStore) {
    return isSharedRevocationConfigured();
  }
  return true;
}

export function getRevocationStore(): SessionRevocationStore {
  return sharedStoreAdapter ?? defaultStore;
}
