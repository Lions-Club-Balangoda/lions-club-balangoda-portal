/**
 * scripts/create-first-admin.ts
 * Repeatable CLI script to create the first production ADMIN account with a strong
 * one-time password that must be changed at first login.
 *
 * Usage:
 *   DATABASE_URL="postgres://..." npx tsx scripts/create-first-admin.ts
 *   Optional env overrides:
 *     FIRST_ADMIN_EMAIL (default: president@lionsbalangoda.org)
 *     FIRST_ADMIN_USERNAME (default: clubadmin)
 *     FIRST_ADMIN_NAME (default: Club Administrator)
 *     FIRST_ADMIN_PASSWORD (optional; if omitted, a strong 20-char random password is generated)
 */

import crypto from 'crypto';
import bcrypt from 'bcryptjs';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('[create-first-admin] DATABASE_URL is not set.');
  process.exit(1);
}

function generateStrongOneTimePassword(length = 20): string {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += charset[bytes[i] % charset.length];
  }
  return out;
}

async function main(): Promise<void> {
  let Client: typeof import('pg').Client;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ({ Client } = require('pg'));
  } catch {
    console.error(
      '[create-first-admin] The "pg" package is not installed. Run: npm install pg @types/pg'
    );
    process.exit(1);
  }

  const email = (process.env.FIRST_ADMIN_EMAIL || 'president@lionsbalangoda.org')
    .trim()
    .toLowerCase();
  const username = (process.env.FIRST_ADMIN_USERNAME || 'clubadmin').trim();
  const fullName = (process.env.FIRST_ADMIN_NAME || 'Club Administrator').trim();
  const oneTimePassword = process.env.FIRST_ADMIN_PASSWORD || generateStrongOneTimePassword(20);
  const passwordHash = await bcrypt.hash(oneTimePassword, 12);

  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();

  try {
    const existing = await client.query(
      'SELECT user_id, email FROM users WHERE email = $1 OR username = $2 LIMIT 1',
      [email, username]
    );

    if (existing.rows.length > 0) {
      console.log(
        `[create-first-admin] Admin account already exists (${existing.rows[0].email}). No changes made.`
      );
      return;
    }

    await client.query(
      `INSERT INTO users (username, email, password_hash, full_name, role, is_active)
       VALUES ($1, $2, $3, $4, 'ADMIN', TRUE)`,
      [username, email, passwordHash, fullName]
    );

    console.log('[create-first-admin] First ADMIN account created successfully.');
    console.log(`  Username: ${username}`);
    console.log(`  Email:    ${email}`);
    console.log(`  One-Time Password: ${oneTimePassword}`);
    console.log(
      '  IMPORTANT: Share this one-time password securely with the club and change it at first login.'
    );
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('[create-first-admin] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
