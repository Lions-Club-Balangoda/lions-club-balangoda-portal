import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  areE2EWritesAllowed,
  isLocalBaseUrl,
  resolveSafeE2EDbPath,
} from './e2e/helpers/e2e-env.ts';
import globalTeardown from './e2e/helpers/global-teardown.ts';

function withTempWorkspace(fn) {
  const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lbw69-safety-test-'));
  try {
    return fn(baseDir);
  } finally {
    fs.rmSync(baseDir, { recursive: true, force: true });
  }
}

function createDirLink(targetDir, linkPath) {
  try {
    fs.symlinkSync(targetDir, linkPath, process.platform === 'win32' ? 'junction' : 'dir');
    return true;
  } catch {
    return false;
  }
}

describe('LBW-69 E2E URL safety guards', () => {
  it('accepts only valid http/https loopback URLs as local', () => {
    assert.equal(isLocalBaseUrl('http://127.0.0.1:3000'), true);
    assert.equal(isLocalBaseUrl('http://localhost:3000'), true);
    assert.equal(isLocalBaseUrl('https://localhost'), true);
    assert.equal(isLocalBaseUrl('http://[::1]:3000'), true);
  });

  it('rejects invalid, empty, non-http, lookalike, and remote URLs', () => {
    const nonLocalCases = [
      '',
      '   ',
      'not-a-url',
      'http://',
      '://127.0.0.1:3000',
      'file:///tmp/test.sqlite',
      'ftp://localhost/file',
      'javascript:alert(1)',
      'https://staging.example.org',
      'http://127.0.0.1.evil.com',
      'http://localhost.example.com',
    ];
    for (const value of nonLocalCases) {
      assert.equal(
        isLocalBaseUrl(value),
        false,
        `Expected non-local for: ${JSON.stringify(value)}`
      );
    }
  });

  it('disables write-enabled tests on invalid or remote URLs unless E2E_ALLOW_WRITES=true', () => {
    const prevBase = process.env.E2E_BASE_URL;
    const prevSmoke = process.env.SMOKE_BASE_URL;
    const prevWrites = process.env.E2E_ALLOW_WRITES;

    try {
      delete process.env.SMOKE_BASE_URL;
      delete process.env.E2E_ALLOW_WRITES;

      process.env.E2E_BASE_URL = 'not-a-valid-url';
      assert.equal(areE2EWritesAllowed(), false);

      process.env.E2E_BASE_URL = 'https://staging.example.org';
      assert.equal(areE2EWritesAllowed(), false);

      process.env.E2E_ALLOW_WRITES = 'true';
      assert.equal(areE2EWritesAllowed(), true);

      delete process.env.E2E_ALLOW_WRITES;
      process.env.E2E_BASE_URL = 'http://127.0.0.1:3000';
      assert.equal(areE2EWritesAllowed(), true);
    } finally {
      if (prevBase === undefined) delete process.env.E2E_BASE_URL;
      else process.env.E2E_BASE_URL = prevBase;
      if (prevSmoke === undefined) delete process.env.SMOKE_BASE_URL;
      else process.env.SMOKE_BASE_URL = prevSmoke;
      if (prevWrites === undefined) delete process.env.E2E_ALLOW_WRITES;
      else process.env.E2E_ALLOW_WRITES = prevWrites;
    }
  });

  it('playwright.config.ts reuses isLocalBaseUrl and does not fall back to local on invalid URLs', () => {
    const configSource = fs.readFileSync(path.join(process.cwd(), 'playwright.config.ts'), 'utf8');
    assert.match(
      configSource,
      /import\s+\{\s*isLocalBaseUrl\s*\}\s+from\s+'\.\/tests\/e2e\/helpers\/e2e-env\.ts';/
    );
    assert.match(configSource, /const\s+isExternalTarget\s*=\s*!isLocalBaseUrl\(baseURL\);/);
    assert.equal(configSource.includes('function isLocalUrl('), false);
  });
});

describe('LBW-69 E2E database path containment', () => {
  it('allows valid database paths strictly inside the temp directory', () => {
    withTempWorkspace((baseDir) => {
      const tmpRoot = path.join(baseDir, 'tmp');
      const appDir = path.join(baseDir, 'app');
      fs.mkdirSync(tmpRoot, { recursive: true });
      fs.mkdirSync(appDir, { recursive: true });

      const validPath = path.join(tmpRoot, 'nested', 'e2e.sqlite');
      const resolved = resolveSafeE2EDbPath(validPath, { tmpRoot, cwd: appDir });
      assert.equal(resolved, path.join(fs.realpathSync(tmpRoot), 'nested', 'e2e.sqlite'));

      // File name starting with ".." inside tmpdir should still be allowed
      const dotDotName = path.join(tmpRoot, '..valid.sqlite');
      assert.equal(
        resolveSafeE2EDbPath(dotDotName, { tmpRoot, cwd: appDir }),
        path.join(fs.realpathSync(tmpRoot), '..valid.sqlite')
      );
    });
  });

  it('rejects empty, null-byte, tmpdir root, sibling-prefix, traversal, outside, and main DB paths', () => {
    withTempWorkspace((baseDir) => {
      const tmpRoot = path.join(baseDir, 'tmp');
      const siblingPrefixDir = path.join(baseDir, 'tmp-evil');
      const appDir = path.join(baseDir, 'app');
      const mainDb = path.join(appDir, '.data', 'portal.sqlite');
      fs.mkdirSync(tmpRoot, { recursive: true });
      fs.mkdirSync(siblingPrefixDir, { recursive: true });
      fs.mkdirSync(path.dirname(mainDb), { recursive: true });
      fs.writeFileSync(mainDb, 'sentinel');

      assert.throws(() => resolveSafeE2EDbPath('', { tmpRoot, cwd: appDir }));
      assert.throws(() => resolveSafeE2EDbPath('   ', { tmpRoot, cwd: appDir }));
      assert.throws(() =>
        resolveSafeE2EDbPath(path.join(tmpRoot, 'bad\0.sqlite'), { tmpRoot, cwd: appDir })
      );
      assert.throws(() => resolveSafeE2EDbPath(tmpRoot, { tmpRoot, cwd: appDir }));
      assert.throws(() =>
        resolveSafeE2EDbPath(path.join(siblingPrefixDir, 'e2e.sqlite'), { tmpRoot, cwd: appDir })
      );
      assert.throws(() =>
        resolveSafeE2EDbPath(path.join(tmpRoot, '..', 'escape.sqlite'), { tmpRoot, cwd: appDir })
      );
      assert.throws(() =>
        resolveSafeE2EDbPath(path.join(tmpRoot, 'a', '..', '..', 'escape.sqlite'), {
          tmpRoot,
          cwd: appDir,
        })
      );
      assert.throws(() => resolveSafeE2EDbPath(mainDb, { tmpRoot, cwd: appDir }));
      // Even if tmpRoot encloses the project dir, main app DB must be rejected
      assert.throws(() => resolveSafeE2EDbPath(mainDb, { tmpRoot: baseDir, cwd: appDir }));
    });
  });

  it('rejects directory junctions/symlinks escaping the temp directory and rejects directories', () => {
    withTempWorkspace((baseDir) => {
      const tmpRoot = path.join(baseDir, 'tmp');
      const outsideDir = path.join(baseDir, 'outside');
      const appDir = path.join(baseDir, 'app');
      fs.mkdirSync(tmpRoot, { recursive: true });
      fs.mkdirSync(outsideDir, { recursive: true });
      fs.mkdirSync(appDir, { recursive: true });

      const existingDirAsDb = path.join(tmpRoot, 'dir-as-db.sqlite');
      fs.mkdirSync(existingDirAsDb);
      assert.throws(() => resolveSafeE2EDbPath(existingDirAsDb, { tmpRoot, cwd: appDir }));

      const linkPath = path.join(tmpRoot, 'escape-link');
      if (createDirLink(outsideDir, linkPath)) {
        assert.throws(() =>
          resolveSafeE2EDbPath(path.join(linkPath, 'e2e.sqlite'), { tmpRoot, cwd: appDir })
        );
      }

      // Best-effort file symlink test (may require elevated privileges on Windows)
      const outsideFile = path.join(outsideDir, 'sentinel.sqlite');
      fs.writeFileSync(outsideFile, 'keep');
      const fileLink = path.join(tmpRoot, 'linked.sqlite');
      let fileLinkCreated = false;
      try {
        fs.symlinkSync(outsideFile, fileLink, 'file');
        fileLinkCreated = true;
      } catch {
        // Symlink creation not permitted on this host
      }
      if (fileLinkCreated) {
        assert.throws(() => resolveSafeE2EDbPath(fileLink, { tmpRoot, cwd: appDir }));
      }
    });
  });

  it('setup-e2e-db.mjs refuses unsafe paths without deleting existing files', () => {
    const outsideDir = fs.mkdtempSync(path.join(process.cwd(), '.tmp-lbw69-check-'));
    const outsideSentinel = path.join(outsideDir, 'keep.sqlite');
    fs.writeFileSync(outsideSentinel, 'do-not-delete');
    try {
      const result = spawnSync(
        process.execPath,
        ['--experimental-strip-types', 'tests/e2e/helpers/setup-e2e-db.mjs'],
        {
          encoding: 'utf8',
          env: {
            ...process.env,
            NODE_ENV: 'development',
            E2E_SQLITE_DB_PATH: outsideSentinel,
            E2E_ADMIN_EMAIL: 'e2e-admin@lionsbalangoda.test',
            E2E_ADMIN_PASSWORD: 'RuntimeTestPassword123!',
          },
        }
      );

      assert.notEqual(result.status, 0);
      assert.equal(fs.existsSync(outsideSentinel), true);
      assert.equal(fs.readFileSync(outsideSentinel, 'utf8'), 'do-not-delete');
    } finally {
      fs.rmSync(outsideDir, { recursive: true, force: true });
    }
  });

  it('globalTeardown deletes safe temp DB sidecars and refuses unsafe paths', async () => {
    const prevCleanup = process.env.E2E_CLEANUP_DB;
    const prevDbPath = process.env.E2E_SQLITE_DB_PATH;
    const outsideDir = fs.mkdtempSync(path.join(process.cwd(), '.tmp-lbw69-teardown-'));
    const outsideSentinel = path.join(outsideDir, 'keep.sqlite');
    const safeTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lbw69-safe-teardown-'));
    const safeDb = path.join(safeTmpDir, 'temp.sqlite');
    const escapeLink = path.join(safeTmpDir, 'escape-link');

    try {
      process.env.E2E_CLEANUP_DB = 'true';

      // Unsafe path outside os.tmpdir() must remain untouched
      fs.writeFileSync(outsideSentinel, 'do-not-delete');
      process.env.E2E_SQLITE_DB_PATH = outsideSentinel;
      await globalTeardown();
      assert.equal(fs.existsSync(outsideSentinel), true);

      // Junction/symlink escaping os.tmpdir() must leave target untouched
      if (createDirLink(outsideDir, escapeLink)) {
        process.env.E2E_SQLITE_DB_PATH = path.join(escapeLink, 'keep.sqlite');
        await globalTeardown();
        assert.equal(fs.existsSync(outsideSentinel), true);
      }

      // Safe temp DB + sidecars should be cleaned up
      fs.writeFileSync(safeDb, 'db');
      fs.writeFileSync(`${safeDb}-wal`, 'wal');
      fs.writeFileSync(`${safeDb}-shm`, 'shm');
      process.env.E2E_SQLITE_DB_PATH = safeDb;
      await globalTeardown();
      assert.equal(fs.existsSync(safeDb), false);
      assert.equal(fs.existsSync(`${safeDb}-wal`), false);
      assert.equal(fs.existsSync(`${safeDb}-shm`), false);
    } finally {
      if (prevCleanup === undefined) delete process.env.E2E_CLEANUP_DB;
      else process.env.E2E_CLEANUP_DB = prevCleanup;
      if (prevDbPath === undefined) delete process.env.E2E_SQLITE_DB_PATH;
      else process.env.E2E_SQLITE_DB_PATH = prevDbPath;
      fs.rmSync(outsideDir, { recursive: true, force: true });
      fs.rmSync(safeTmpDir, { recursive: true, force: true });
    }
  });
});
