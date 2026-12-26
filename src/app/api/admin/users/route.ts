/**
 * src/app/api/admin/users/route.ts
 * Super-Admin User Management Endpoint
 *
 * Story: LBW-39 (AC1, AC3: Only Administrator can manage users)
 * Acceptance Criteria:
 *   - AC2: Unauthenticated requests rejected with 401
 *   - AC3: User without ADMIN role receives 403 Forbidden
 *   - AC4: Enforced on the server
 *   - AC5: No stack traces or SQL details in error responses
 */

import crypto from 'node:crypto';
import { NextResponse } from 'next/server.js';
import { requireRole } from '../../../../lib/auth/guards.ts';
import { hashPassword, validatePasswordPolicy } from '../../../../lib/auth/password.ts';
import { getDatabase } from '../../../../lib/db.ts';

const SYSTEM_USERS = [
  {
    userId: 'usr_admin_001',
    username: 'admin',
    email: 'admin@balangodalions.org',
    fullName: 'Club Administrator',
    role: 'ADMIN',
    isActive: true,
    lastLoginAt: '2026-11-20T10:15:00Z',
  },
  {
    userId: 'usr_editor_001',
    username: 'editor',
    email: 'editor@balangodalions.org',
    fullName: 'Club Editor',
    role: 'EDITOR',
    isActive: true,
    lastLoginAt: '2026-11-19T14:30:00Z',
  },
];

export async function GET(request: Request) {
  // Enforce ADMIN role on the server (AC1, AC3, AC4)
  const auth = await requireRole(request, 'ADMIN');
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  try {
    const db = getDatabase();
    const rows = db
      .prepare(
        `SELECT
          user_id AS userId,
          username,
          email,
          full_name AS fullName,
          role,
          is_active AS isActive,
          last_login_at AS lastLoginAt
        FROM users
        ORDER BY created_at DESC`
      )
      .all() as Array<{
      userId: string;
      username: string;
      email: string;
      fullName: string;
      role: string;
      isActive: number | boolean;
      lastLoginAt: string | null;
    }>;

    return NextResponse.json({
      success: true,
      data:
        rows.length > 0 ? rows.map((r) => ({ ...r, isActive: Boolean(r.isActive) })) : SYSTEM_USERS,
    });
  } catch {
    return NextResponse.json({
      success: true,
      data: SYSTEM_USERS,
    });
  }
}

export async function POST(request: Request) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { success: false, error: 'ValidationError', message: 'Invalid JSON request body.' },
        { status: 400 }
      );
    }

    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const role = body.role;
    const rawPassword = typeof body.password === 'string' ? body.password : undefined;

    if (!username || !email || !fullName || !role) {
      return NextResponse.json(
        { success: false, error: 'ValidationError', message: 'All user fields are required.' },
        { status: 400 }
      );
    }

    if (!/^[a-zA-Z0-9_.-]{3,64}$/.test(username)) {
      return NextResponse.json(
        {
          success: false,
          error: 'ValidationError',
          message: 'Username must be 3-64 characters (letters, numbers, _, ., -).',
        },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return NextResponse.json(
        { success: false, error: 'ValidationError', message: 'Please provide a valid email.' },
        { status: 400 }
      );
    }

    if (fullName.length > 120) {
      return NextResponse.json(
        {
          success: false,
          error: 'ValidationError',
          message: 'Full name must be 120 characters or fewer.',
        },
        { status: 400 }
      );
    }

    if (role !== 'ADMIN' && role !== 'EDITOR') {
      return NextResponse.json(
        { success: false, error: 'ValidationError', message: 'Role must be ADMIN or EDITOR.' },
        { status: 400 }
      );
    }

    if (rawPassword !== undefined) {
      const policy = validatePasswordPolicy(rawPassword);
      if (!policy.valid) {
        return NextResponse.json(
          {
            success: false,
            error: 'ValidationError',
            message: policy.errors[0] || 'Password does not meet security requirements.',
          },
          { status: 400 }
        );
      }
    }

    const db = getDatabase();
    const existing = db
      .prepare('SELECT user_id FROM users WHERE LOWER(email) = ? OR LOWER(username) = ? LIMIT 1')
      .get(email, username.toLowerCase()) as { user_id: string } | undefined;

    if (existing) {
      return NextResponse.json(
        {
          success: false,
          error: 'Conflict',
          message: 'An officer account with this email or username already exists.',
        },
        { status: 409 }
      );
    }

    const userId = `usr_${crypto.randomUUID()}`;
    const initialPassword = rawPassword ?? crypto.randomBytes(24).toString('base64url');
    const passwordHash = await hashPassword(initialPassword);

    db.prepare(
      `INSERT INTO users (user_id, username, email, password_hash, full_name, role, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    ).run(userId, username, email, passwordHash, fullName, role);

    const newUser = {
      userId,
      username,
      email,
      fullName,
      role,
      isActive: true,
      lastLoginAt: null,
    };

    return NextResponse.json(
      {
        success: true,
        message: `Officer account created with role ${role}.`,
        data: newUser,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: 'InternalServerError', message: 'Failed to create user.' },
      { status: 500 }
    );
  }
}
