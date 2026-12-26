import fs from 'node:fs';
import { assertSafeE2ESidecar, resolveSafeE2EDbPath } from './e2e-env.ts';

/**
 * Removes the isolated temporary SQLite database created for local/CI E2E runs.
 */
export default async function globalTeardown() {
  if (process.env.E2E_CLEANUP_DB !== 'true') {
    return;
  }

  let dbPath: string;
  try {
    dbPath = resolveSafeE2EDbPath(process.env.E2E_SQLITE_DB_PATH);
  } catch {
    // Refuse to delete any path that fails strict tmpdir / main-DB / symlink checks
    return;
  }

  for (const suffix of ['', '-wal', '-shm']) {
    const candidate = `${dbPath}${suffix}`;
    try {
      assertSafeE2ESidecar(candidate);
      if (fs.existsSync(candidate)) {
        fs.rmSync(candidate, { force: true });
      }
    } catch {
      // Ignore unsafe sidecars or transient Windows file locks during process shutdown
    }
  }
}
