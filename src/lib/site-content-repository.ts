import { getDatabase } from './db.ts';
import {
  SITE_CONTENT_DEFAULTS,
  URL_SITE_CONTENT_KEYS,
  VALID_SITE_CONTENT_KEYS,
  type SiteContentMap,
} from './site-content-defaults.ts';

function ensureSiteContentTable() {
  const db = getDatabase();
  db.exec(`
    CREATE TABLE IF NOT EXISTS site_content (
      content_key TEXT PRIMARY KEY,
      content_value TEXT NOT NULL,
      updated_by TEXT,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  return db;
}

export function isSafeHttpUrl(raw: string): boolean {
  if (!raw.trim()) return true;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getSiteContentMap(): SiteContentMap {
  const merged: SiteContentMap = { ...SITE_CONTENT_DEFAULTS };
  try {
    const db = ensureSiteContentTable();
    const rows = db.prepare('SELECT content_key, content_value FROM site_content').all() as Array<{
      content_key: string;
      content_value: string;
    }>;

    for (const row of rows) {
      if (VALID_SITE_CONTENT_KEYS.has(row.content_key)) {
        merged[row.content_key] = row.content_value;
      }
    }
  } catch {
    // Gracefully fall back to defaults if DB is unavailable
  }
  return merged;
}

export function validateSiteContentEntries(
  entries: Record<string, unknown>
): { valid: true; sanitized: SiteContentMap } | { valid: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const sanitized: SiteContentMap = {};

  for (const [key, rawValue] of Object.entries(entries)) {
    if (!VALID_SITE_CONTENT_KEYS.has(key)) {
      errors[key] = `Unknown content key: ${key}`;
      continue;
    }

    if (typeof rawValue !== 'string') {
      errors[key] = 'Value must be text.';
      continue;
    }

    const trimmed = rawValue.trim();
    if (trimmed.length > 2000) {
      errors[key] = 'Value must be 2000 characters or fewer.';
      continue;
    }

    if (URL_SITE_CONTENT_KEYS.has(key) && trimmed && !isSafeHttpUrl(trimmed)) {
      errors[key] = 'Must be a valid http:// or https:// URL.';
      continue;
    }

    sanitized[key] = trimmed;
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return { valid: true, sanitized };
}

export function upsertSiteContent(entries: SiteContentMap, updatedBy?: string): SiteContentMap {
  const db = ensureSiteContentTable();
  const stmt = db.prepare(`
    INSERT INTO site_content (content_key, content_value, updated_by, updated_at)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(content_key) DO UPDATE SET
      content_value = excluded.content_value,
      updated_by = excluded.updated_by,
      updated_at = CURRENT_TIMESTAMP
  `);

  db.exec('BEGIN TRANSACTION;');
  try {
    for (const [key, value] of Object.entries(entries)) {
      if (VALID_SITE_CONTENT_KEYS.has(key)) {
        stmt.run(key, value, updatedBy || null);
      }
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return getSiteContentMap();
}
