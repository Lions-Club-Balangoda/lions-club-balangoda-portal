/**
 * tests/e2e/helpers/start-e2e-server.mjs
 * Seeds the isolated E2E SQLite database, then launches Next.js dev server
 * (`NODE_ENV=development`) so the built-in in-memory revocation store works
 * without modifying or weakening production/staging security checks.
 */

import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';

const setupScript = path.join(process.cwd(), 'tests', 'e2e', 'helpers', 'setup-e2e-db.mjs');
const setupResult = spawnSync(process.execPath, ['--experimental-strip-types', setupScript], {
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_ENV: 'development',
  },
});

if (setupResult.status !== 0) {
  process.exit(setupResult.status ?? 1);
}

const port = process.env.E2E_PORT || '3000';
const host = '127.0.0.1';
const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');

const server = spawn(process.execPath, [nextBin, 'dev', '-H', host, '-p', port], {
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_ENV: 'development',
    NEXT_PUBLIC_APP_URL: `http://${host}:${port}`,
    NEXTAUTH_URL: `http://${host}:${port}`,
    ENFORCE_HTTPS: 'false',
  },
});

const shutdown = (signal) => {
  if (!server.killed) {
    server.kill(signal);
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

server.on('exit', (code) => {
  process.exit(code ?? 0);
});
