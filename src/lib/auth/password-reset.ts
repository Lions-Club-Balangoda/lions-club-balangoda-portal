/**
 * src/lib/auth/password-reset.ts
 * Administrator Password Recovery Service & Repository (LBW-60)
 *
 * Security Standards:
 * - 32-byte cryptographically random reset tokens (only SHA-256 hash stored).
 * - Configurable expiry (default 30 minutes).
 * - Atomic single-use consumption + invalidation of all remaining tokens for user.
 * - Reuses validatePasswordPolicy(), hashPassword() (bcrypt cost 12), and
 *   revokeAllUserSessions() from LBW-38.
 * - Never logs raw tokens, hashes, passwords, or email addresses.
 */

import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { getDatabase } from '../db.ts';
import { sendTransactionalEmail } from '../email.ts';
import { hashPassword, validatePasswordPolicy } from './password.ts';
import { revokeAllUserSessions } from './session.ts';
import { isRevocationStoreAvailable } from './revocation.ts';

export const DEFAULT_RESET_EXPIRY_MINUTES = 30;

export const GENERIC_FORGOT_PASSWORD_MESSAGE =
  'If an active officer account matches that email address, a password reset link has been sent.';

let customResetDb: DatabaseSync | null = null;

export function setPasswordResetDatabase(db: DatabaseSync | null): void {
  customResetDb = db;
}

function getResetDb(override?: DatabaseSync): DatabaseSync {
  return override || customResetDb || getDatabase();
}

export function getResetExpiryMinutes(): number {
  const raw = process.env.PASSWORD_RESET_EXPIRY_MINUTES;
  if (!raw) return DEFAULT_RESET_EXPIRY_MINUTES;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_RESET_EXPIRY_MINUTES;
}

export function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

/**
 * Builds a reset URL strictly from trusted application configuration (never Host header).
 * Enforces HTTPS in staging and production environments.
 */
export function buildTrustedResetUrl(rawToken: string): string {
  const baseRaw =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.NEXTAUTH_URL?.trim() ||
    'http://localhost:3000';

  const url = new URL('/admin/reset-password', baseRaw);
  const isHttpsEnforced =
    process.env.NODE_ENV === 'production' ||
    process.env.APP_ENV === 'staging' ||
    process.env.ENFORCE_HTTPS === 'true';

  if (
    isHttpsEnforced &&
    url.hostname !== 'localhost' &&
    url.hostname !== '127.0.0.1' &&
    url.protocol === 'http:'
  ) {
    url.protocol = 'https:';
  }

  url.searchParams.set('token', rawToken);
  return url.toString();
}

export interface ForgotPasswordResult {
  success: true;
  message: string;
  emailDispatched: boolean;
}

/**
 * Initiates password recovery for an officer email.
 * Always returns the same generic success message to prevent account enumeration.
 */
export async function requestPasswordReset(
  emailInput: string,
  customDb?: DatabaseSync
): Promise<ForgotPasswordResult> {
  const normalizedEmail = typeof emailInput === 'string' ? emailInput.trim().toLowerCase() : '';
  if (!normalizedEmail) {
    return {
      success: true,
      message: GENERIC_FORGOT_PASSWORD_MESSAGE,
      emailDispatched: false,
    };
  }

  const db = getResetDb(customDb);
  const userRow = db
    .prepare(
      `SELECT user_id, email, full_name, is_active
       FROM users
       WHERE LOWER(email) = ?
       LIMIT 1`
    )
    .get(normalizedEmail) as
    { user_id: string; email: string; full_name: string; is_active: number } | undefined;

  if (!userRow || userRow.is_active !== 1) {
    // Perform equivalent lightweight work to avoid trivial timing differences
    crypto.createHash('sha256').update(crypto.randomBytes(32)).digest('hex');
    return {
      success: true,
      message: GENERIC_FORGOT_PASSWORD_MESSAGE,
      emailDispatched: false,
    };
  }

  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashResetToken(rawToken);
  const tokenId = `rst_${crypto.randomUUID()}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + getResetExpiryMinutes() * 60 * 1000).toISOString();
  const nowIso = now.toISOString();

  // Invalidate prior unused tokens for this user and store only the hashed token
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `UPDATE password_reset_tokens
       SET used_at = ?
       WHERE user_id = ? AND used_at IS NULL`
    ).run(nowIso, userRow.user_id);

    db.prepare(
      `INSERT INTO password_reset_tokens (token_id, user_id, token_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(tokenId, userRow.user_id, tokenHash, expiresAt, nowIso);
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw err;
  }

  const resetUrl = buildTrustedResetUrl(rawToken);
  const expiryMinutes = getResetExpiryMinutes();
  const sendResult = await sendTransactionalEmail({
    to: userRow.email,
    subject: 'Lions Club of Balangoda CMS — Password Reset Request',
    text: [
      `Hello ${userRow.full_name},`,
      '',
      'A password reset was requested for your Lions Club of Balangoda CMS officer account.',
      `Use the link below within ${expiryMinutes} minutes to set a new password:`,
      resetUrl,
      '',
      'If you did not request this reset, you can safely ignore this email.',
    ].join('\n'),
    html: `<p>Hello ${userRow.full_name},</p><p>A password reset was requested for your Lions Club of Balangoda CMS officer account.</p><p><a href="${resetUrl}">Reset your password</a> (valid for ${expiryMinutes} minutes).</p><p>If you did not request this reset, you can safely ignore this email.</p>`,
  });

  if (!sendResult.sent) {
    console.warn('[PasswordReset] Email delivery unavailable; manual admin reset may be required.');
  }

  return {
    success: true,
    message: GENERIC_FORGOT_PASSWORD_MESSAGE,
    emailDispatched: sendResult.sent,
  };
}

export interface ConfirmPasswordResetResult {
  success: boolean;
  statusCode: number;
  message: string;
  userId?: string;
}

/**
 * Validates a reset token and new password, atomically updates the password,
 * consumes the token, invalidates remaining user reset tokens, and revokes all active sessions.
 */
export async function confirmPasswordReset(
  rawToken: string,
  newPassword: string,
  customDb?: DatabaseSync
): Promise<ConfirmPasswordResetResult> {
  if (!rawToken || typeof rawToken !== 'string' || rawToken.trim().length < 16) {
    return {
      success: false,
      statusCode: 400,
      message: 'This password reset link is invalid or has expired.',
    };
  }

  const policyCheck = validatePasswordPolicy(newPassword);
  if (!policyCheck.valid) {
    return {
      success: false,
      statusCode: 400,
      message: policyCheck.errors[0] || 'Password does not meet security requirements.',
    };
  }

  // Fail safely in staging/production if persistent session revocation is unavailable
  if (!isRevocationStoreAvailable()) {
    return {
      success: false,
      statusCode: 503,
      message:
        'Password recovery is temporarily unavailable because session revocation storage is not configured.',
    };
  }

  const db = getResetDb(customDb);
  const tokenHash = hashResetToken(rawToken.trim());
  const nowIso = new Date().toISOString();

  // Compute bcrypt hash before acquiring immediate write lock
  const newPasswordHash = await hashPassword(newPassword);

  let updatedUserId: string | null = null;

  db.exec('BEGIN IMMEDIATE');
  try {
    const tokenRow = db
      .prepare(
        `SELECT t.token_id, t.user_id, t.expires_at, t.used_at, u.is_active
         FROM password_reset_tokens t
         JOIN users u ON u.user_id = t.user_id
         WHERE t.token_hash = ?
         LIMIT 1`
      )
      .get(tokenHash) as
      | {
          token_id: string;
          user_id: string;
          expires_at: string;
          used_at: string | null;
          is_active: number;
        }
      | undefined;

    if (
      !tokenRow ||
      tokenRow.used_at !== null ||
      tokenRow.expires_at <= nowIso ||
      tokenRow.is_active !== 1
    ) {
      db.exec('ROLLBACK');
      return {
        success: false,
        statusCode: 400,
        message: 'This password reset link is invalid or has expired.',
      };
    }

    // Atomic single-use token consumption
    const consumeRes = db
      .prepare(
        `UPDATE password_reset_tokens
         SET used_at = ?
         WHERE token_id = ? AND used_at IS NULL`
      )
      .run(nowIso, tokenRow.token_id);

    if (consumeRes.changes !== 1) {
      db.exec('ROLLBACK');
      return {
        success: false,
        statusCode: 400,
        message: 'This password reset link is invalid or has expired.',
      };
    }

    // Update password hash
    db.prepare(
      `UPDATE users
       SET password_hash = ?, updated_at = CURRENT_TIMESTAMP
       WHERE user_id = ?`
    ).run(newPasswordHash, tokenRow.user_id);

    // Invalidate all remaining unused reset tokens for this user
    db.prepare(
      `UPDATE password_reset_tokens
       SET used_at = ?
       WHERE user_id = ? AND used_at IS NULL`
    ).run(nowIso, tokenRow.user_id);

    // Invalidate all active JWT sessions BEFORE committing so revocation failure rolls back the reset
    revokeAllUserSessions(tokenRow.user_id, Math.floor(Date.now() / 1000));

    db.exec('COMMIT');
    updatedUserId = tokenRow.user_id;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    if (err instanceof Error && err.message.includes('Revocation')) {
      return {
        success: false,
        statusCode: 503,
        message:
          'Password reset could not be completed safely because session invalidation failed.',
      };
    }
    throw err;
  }

  return {
    success: true,
    statusCode: 200,
    message: 'Your password has been reset successfully. Please sign in with your new password.',
    userId: updatedUserId,
  };
}
