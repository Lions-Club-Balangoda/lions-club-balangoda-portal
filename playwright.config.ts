import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { defineConfig } from '@playwright/test';
import { isLocalBaseUrl } from './tests/e2e/helpers/e2e-env.ts';

const rawBaseUrl =
  process.env.E2E_BASE_URL || process.env.SMOKE_BASE_URL || 'http://127.0.0.1:3000';
const baseURL = rawBaseUrl.replace(/\/+$/, '');

const isExternalTarget = !isLocalBaseUrl(baseURL);
const parsedPort = (() => {
  try {
    const u = new URL(baseURL);
    return u.port || (u.protocol === 'https:' ? '443' : '80');
  } catch {
    return '3000';
  }
})();

// Provision ephemeral, non-production credentials and an isolated SQLite DB once for local/CI runs
if (!isExternalTarget) {
  process.env.E2E_PORT = process.env.E2E_PORT || parsedPort;
  if (!process.env.E2E_SQLITE_DB_PATH) {
    process.env.E2E_SQLITE_DB_PATH = path.join(os.tmpdir(), 'lions-club-lbw69-e2e.sqlite');
    process.env.E2E_CLEANUP_DB = 'true';
  }
  if (!process.env.E2E_ADMIN_EMAIL && !process.env.SMOKE_ADMIN_EMAIL) {
    process.env.E2E_ADMIN_EMAIL = 'e2e-admin@lionsbalangoda.test';
  }
  if (!process.env.E2E_ADMIN_PASSWORD && !process.env.SMOKE_ADMIN_PASSWORD) {
    process.env.E2E_ADMIN_PASSWORD = crypto.randomBytes(18).toString('base64url');
  }
  if (!process.env.NEXTAUTH_SECRET) {
    process.env.NEXTAUTH_SECRET = crypto.randomBytes(32).toString('base64url');
  }
}

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  globalTeardown: isExternalTarget ? undefined : './tests/e2e/helpers/global-teardown.ts',
  use: {
    baseURL,
    browserName: 'chromium',
    channel: process.env.E2E_BROWSER_CHANNEL || undefined,
    headless: true,
    trace: 'retain-on-failure',
    video: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        channel: process.env.E2E_BROWSER_CHANNEL || undefined,
      },
    },
  ],
  webServer: isExternalTarget
    ? undefined
    : {
        command: 'node --experimental-strip-types tests/e2e/helpers/start-e2e-server.mjs',
        url: baseURL,
        reuseExistingServer: false,
        timeout: 120_000,
        env: {
          NODE_ENV: 'development',
          E2E_PORT: process.env.E2E_PORT || parsedPort,
          E2E_SQLITE_DB_PATH: process.env.E2E_SQLITE_DB_PATH || '',
          E2E_ADMIN_EMAIL: process.env.E2E_ADMIN_EMAIL || process.env.SMOKE_ADMIN_EMAIL || '',
          E2E_ADMIN_PASSWORD:
            process.env.E2E_ADMIN_PASSWORD || process.env.SMOKE_ADMIN_PASSWORD || '',
          NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET || '',
          NEXT_PUBLIC_APP_URL: baseURL,
          NEXTAUTH_URL: baseURL,
          ENFORCE_HTTPS: 'false',
        },
      },
});
