/**
 * tests/e2e/helpers/setup-e2e-db.mjs
 * Initializes an isolated SQLite database for local/CI Playwright E2E runs
 * and seeds one dedicated test ADMIN account with a runtime bcrypt hash.
 */

import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { DatabaseSync } from 'node:sqlite';
import { initSchema, seedDevelopmentTestData } from '../../../src/lib/db.ts';
import { assertSafeE2ESidecar, resolveSafeE2EDbPath } from './e2e-env.ts';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Refusing to run E2E database setup with NODE_ENV=production.');
}

// Validate path containment, main DB exclusion, and symlink safety before any filesystem writes/deletes
const dbPath = resolveSafeE2EDbPath(process.env.E2E_SQLITE_DB_PATH);

const adminEmail = (process.env.E2E_ADMIN_EMAIL || '').trim().toLowerCase();
const adminPassword = process.env.E2E_ADMIN_PASSWORD || '';
if (!adminEmail || !adminPassword) {
  throw new Error('E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD must be provided at runtime.');
}

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

// Start from a clean database file for deterministic local/CI runs
for (const suffix of ['', '-wal', '-shm']) {
  const candidate = `${dbPath}${suffix}`;
  assertSafeE2ESidecar(candidate);
  if (fs.existsSync(candidate)) {
    fs.rmSync(candidate, { force: true });
  }
}

const db = new DatabaseSync(dbPath);
try {
  db.exec('PRAGMA busy_timeout = 5000;');
  initSchema(db);
  seedDevelopmentTestData(db);

  // Use a real bcrypt hash generated at runtime (never hardcoded in source)
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  db.prepare(
    `
    INSERT INTO users (user_id, username, email, password_hash, full_name, role, is_active)
    VALUES (?, ?, ?, ?, ?, 'ADMIN', 1)
    ON CONFLICT(email) DO UPDATE SET
      password_hash = excluded.password_hash,
      role = 'ADMIN',
      is_active = 1,
      updated_at = CURRENT_TIMESTAMP
  `
  ).run('usr-e2e-admin', 'e2e_admin', adminEmail, passwordHash, 'E2E Test Administrator');

  console.log(`[e2e-db] Isolated SQLite database ready at ${dbPath}`);
} finally {
  db.close();
}
