import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const LOOPBACK_HOSTNAMES = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function normalizeForComparison(filePath: string): string {
  const resolved = path.resolve(filePath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function isStrictlyInsideDir(candidatePath: string, rootDir: string): boolean {
  const rel = path.relative(rootDir, candidatePath);
  if (
    !rel ||
    rel === '.' ||
    rel === '..' ||
    rel.startsWith(`..${path.sep}`) ||
    path.isAbsolute(rel)
  ) {
    return false;
  }
  return true;
}

function resolveCanonicalCandidate(candidatePath: string): string {
  const trailingParts: string[] = [];
  let probe = candidatePath;

  while (true) {
    try {
      const realAncestor = fs.realpathSync(probe);
      return trailingParts.length > 0
        ? path.join(realAncestor, ...trailingParts.reverse())
        : realAncestor;
    } catch {
      const parent = path.dirname(probe);
      if (parent === probe) {
        return candidatePath;
      }
      trailingParts.push(path.basename(probe));
      probe = parent;
    }
  }
}

export function assertSafeE2ESidecar(filePath: string): void {
  try {
    const stat = fs.lstatSync(filePath);
    if (stat.isSymbolicLink()) {
      throw new Error(`Refusing to touch symlink path for E2E database: ${filePath}`);
    }
    if (stat.isDirectory()) {
      throw new Error(`Refusing to treat directory as E2E database file: ${filePath}`);
    }
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && err.code === 'ENOENT') {
      return;
    }
    throw err;
  }
}

export function resolveSafeE2EDbPath(
  rawDbPath: string | undefined,
  options?: { tmpRoot?: string; cwd?: string }
): string {
  const trimmed = rawDbPath?.trim();
  if (!trimmed) {
    throw new Error('E2E_SQLITE_DB_PATH must be set to an isolated temporary SQLite file path.');
  }
  if (trimmed.includes('\0')) {
    throw new Error('E2E_SQLITE_DB_PATH must not contain null bytes.');
  }

  const resolvedCandidate = path.resolve(trimmed);
  const rawTmpRoot = path.resolve(options?.tmpRoot ?? os.tmpdir());
  const canonicalTmpRoot = fs.existsSync(rawTmpRoot) ? fs.realpathSync(rawTmpRoot) : rawTmpRoot;

  const mainDbPath = path.resolve(options?.cwd ?? process.cwd(), '.data', 'portal.sqlite');
  const canonicalMainDbPath = fs.existsSync(mainDbPath) ? fs.realpathSync(mainDbPath) : mainDbPath;

  const candidateCmp = normalizeForComparison(resolvedCandidate);
  const mainDbCmp = normalizeForComparison(mainDbPath);
  const canonicalMainDbCmp = normalizeForComparison(canonicalMainDbPath);
  if (candidateCmp === mainDbCmp || candidateCmp === canonicalMainDbCmp) {
    throw new Error('Refusing to use or delete the main application SQLite database.');
  }

  const insideRawTmp = isStrictlyInsideDir(resolvedCandidate, rawTmpRoot);
  const insideCanonicalTmp = isStrictlyInsideDir(resolvedCandidate, canonicalTmpRoot);
  if (!insideRawTmp && !insideCanonicalTmp) {
    throw new Error(
      `E2E_SQLITE_DB_PATH must resolve strictly inside the temporary directory (${canonicalTmpRoot}).`
    );
  }

  // Reject symlinked database files or sidecars before resolving ancestors
  for (const suffix of ['', '-wal', '-shm']) {
    assertSafeE2ESidecar(`${resolvedCandidate}${suffix}`);
  }

  // Resolve the deepest existing ancestor to defeat symlinked subdirectories / traversal escapes
  const canonicalCandidate = resolveCanonicalCandidate(resolvedCandidate);
  const canonicalCandidateCmp = normalizeForComparison(canonicalCandidate);
  if (canonicalCandidateCmp === mainDbCmp || canonicalCandidateCmp === canonicalMainDbCmp) {
    throw new Error('Refusing to use or delete the main application SQLite database.');
  }

  if (!isStrictlyInsideDir(canonicalCandidate, canonicalTmpRoot)) {
    throw new Error(
      `E2E_SQLITE_DB_PATH resolves outside the temporary directory (${canonicalTmpRoot}).`
    );
  }

  return canonicalCandidate;
}

export function isLocalBaseUrl(urlString: string): boolean {
  const trimmed = urlString?.trim();
  if (!trimmed) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    return LOOPBACK_HOSTNAMES.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function getE2EBaseUrl(): string {
  const raw = process.env.E2E_BASE_URL || process.env.SMOKE_BASE_URL || 'http://127.0.0.1:3000';
  return raw.replace(/\/+$/, '');
}

export function areE2EWritesAllowed(): boolean {
  if (isLocalBaseUrl(getE2EBaseUrl())) {
    return true;
  }
  return process.env.E2E_ALLOW_WRITES === 'true';
}

export function getE2EAdminCredentials(): { email: string; password: string } | null {
  const email = (process.env.E2E_ADMIN_EMAIL || process.env.SMOKE_ADMIN_EMAIL || '').trim();
  const password = process.env.E2E_ADMIN_PASSWORD || process.env.SMOKE_ADMIN_PASSWORD || '';
  if (!email || !password) {
    return null;
  }
  return { email, password };
}
