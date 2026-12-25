/**
 * scripts/smoke-test.mjs
 * Automated Smoke Test Runner for Lions Club of Balangoda Web Portal & CMS
 *
 * Story: LBW-74 (Run production smoke tests and prepare rollback plan)
 *
 * Usage:
 *   node scripts/smoke-test.mjs --base-url https://your-production-domain
 *   node scripts/smoke-test.mjs --base-url http://localhost:3000 --json Docs/QA/evidence/lbw-74-smoke.json
 *   node scripts/smoke-test.mjs --base-url https://staging.example.org --strict-https --allow-writes
 *
 * Optional Environment Variables (never passed via CLI or logged):
 *   SMOKE_ADMIN_EMAIL     Admin account email for authenticated CMS checks
 *   SMOKE_ADMIN_PASSWORD  Admin account password for authenticated CMS checks
 */

import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = {
    baseUrl: process.env.SMOKE_BASE_URL || 'http://localhost:3000',
    jsonPath: null,
    strictHttps: false,
    allowWrites: false,
    timeoutMs: 10000,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--base-url' && argv[i + 1]) {
      args.baseUrl = argv[++i];
    } else if (arg === '--json' && argv[i + 1]) {
      args.jsonPath = argv[++i];
    } else if (arg === '--strict-https') {
      args.strictHttps = true;
    } else if (arg === '--allow-writes') {
      args.allowWrites = true;
    } else if (arg === '--timeout-ms' && argv[i + 1]) {
      const parsed = Number.parseInt(argv[++i], 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        args.timeoutMs = parsed;
      }
    }
  }

  args.baseUrl = args.baseUrl.replace(/\/+$/, '');
  return args;
}

function createRunner(config) {
  const results = [];
  const startedAt = new Date().toISOString();

  async function request(route, init = {}) {
    const url = `${config.baseUrl}${route}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);
    const start = Date.now();

    try {
      const res = await fetch(url, {
        ...init,
        signal: controller.signal,
        headers: {
          'User-Agent': 'LionsClubBalangoda-SmokeTest/1.0',
          ...(init.headers || {}),
        },
      });
      const durationMs = Date.now() - start;
      return { res, durationMs, url };
    } finally {
      clearTimeout(timer);
    }
  }

  function record(id, category, name, status, details = {}) {
    const entry = { id, category, name, status, ...details };
    results.push(entry);
    const icon = status === 'PASS' ? '[PASS]' : status === 'SKIP' ? '[SKIP]' : '[FAIL]';
    const timing = typeof details.durationMs === 'number' ? ` (${details.durationMs}ms)` : '';
    const extra = details.message ? ` — ${details.message}` : '';
    console.log(`${icon} ${id} ${name}${timing}${extra}`);
    return entry;
  }

  async function runCheck(id, category, name, fn) {
    try {
      await fn((status, details) => record(id, category, name, status, details));
    } catch (err) {
      record(id, category, name, 'FAIL', {
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  function summary() {
    const passed = results.filter((r) => r.status === 'PASS').length;
    const failed = results.filter((r) => r.status === 'FAIL').length;
    const skipped = results.filter((r) => r.status === 'SKIP').length;
    return {
      story: 'LBW-74',
      baseUrl: config.baseUrl,
      strictHttps: config.strictHttps,
      allowWrites: config.allowWrites,
      startedAt,
      completedAt: new Date().toISOString(),
      totals: { total: results.length, passed, failed, skipped },
      results,
    };
  }

  return { request, record, runCheck, summary };
}

function hasFrameworkError(html) {
  return (
    html.includes('__next_error__') ||
    html.includes('NEXT_HTTP_ERROR_FALLBACK') ||
    html.includes('__NEXT_ERROR_CODE')
  );
}

async function main() {
  const config = parseArgs(process.argv.slice(2));
  const runner = createRunner(config);
  let baseOrigin;

  try {
    baseOrigin = new URL(config.baseUrl).origin;
  } catch {
    console.error(`Invalid --base-url: ${config.baseUrl}`);
    process.exit(1);
  }

  const isHttps = config.baseUrl.startsWith('https://');
  console.log(`\nRunning LBW-74 Smoke Tests against ${config.baseUrl}`);
  console.log(`Options: strictHttps=${config.strictHttps}, allowWrites=${config.allowWrites}\n`);

  // ── 1. TLS / HTTPS Policy Check (LBW-73 dependency) ────────────────────────
  await runner.runCheck(
    'SMK-TLS-01',
    'Transport & Security',
    'HTTPS enforced on target URL',
    async (rec) => {
      if (isHttps) {
        rec('PASS', { message: 'Target URL uses HTTPS' });
      } else if (config.strictHttps) {
        rec('FAIL', { message: 'Target URL is not HTTPS while --strict-https is enabled' });
      } else {
        rec('SKIP', {
          message:
            'Non-HTTPS local target; re-run with --strict-https on staging/prod (blocked by LBW-73)',
        });
      }
    }
  );

  // ── 2. Public Page Routes ──────────────────────────────────────────────────
  let homeHeaders = null;
  const publicPages = [
    { id: 'SMK-PUB-01', route: '/', name: 'Homepage loads cleanly' },
    { id: 'SMK-PUB-02', route: '/projects', name: 'Projects archive page loads cleanly' },
    { id: 'SMK-PUB-03', route: '/news', name: 'News & announcements page loads cleanly' },
    { id: 'SMK-PUB-04', route: '/board', name: 'Executive board directory loads cleanly' },
    { id: 'SMK-PUB-05', route: '/volunteer', name: 'Volunteer registration page loads cleanly' },
    { id: 'SMK-PUB-06', route: '/admin/login', name: 'Admin login page loads cleanly' },
  ];

  for (const page of publicPages) {
    await runner.runCheck(page.id, 'Public Pages', page.name, async (rec) => {
      const { res, durationMs } = await runner.request(page.route, { redirect: 'follow' });
      const html = await res.text();
      if (page.route === '/') {
        homeHeaders = res.headers;
      }

      if (res.status !== 200) {
        rec('FAIL', {
          httpStatus: res.status,
          durationMs,
          message: `Expected 200, got ${res.status}`,
        });
        return;
      }
      if (hasFrameworkError(html)) {
        rec('FAIL', {
          httpStatus: res.status,
          durationMs,
          message: 'Response contains Next.js error boundary marker',
        });
        return;
      }
      rec('PASS', { httpStatus: res.status, durationMs, message: 'HTTP 200 OK, no error marker' });
    });
  }

  // Contact/inquiry page is delivered by LBW-33 / LBW-52 (not yet merged to Dev)
  await runner.runCheck(
    'SMK-PUB-07',
    'Public Pages',
    'Contact / general inquiry page (/contact)',
    async (rec) => {
      const { res, durationMs } = await runner.request('/contact', { redirect: 'follow' });
      if (res.status === 200) {
        rec('PASS', { httpStatus: res.status, durationMs, message: 'HTTP 200 OK' });
      } else if (res.status === 404) {
        rec('SKIP', {
          httpStatus: res.status,
          durationMs,
          message: 'Route /contact not yet merged on this build (pending LBW-33 / LBW-52 PR merge)',
        });
      } else {
        rec('FAIL', {
          httpStatus: res.status,
          durationMs,
          message: `Unexpected status ${res.status}`,
        });
      }
    }
  );

  // ── 3. Security Headers Check ──────────────────────────────────────────────
  await runner.runCheck(
    'SMK-SEC-01',
    'Transport & Security',
    'Core security response headers present',
    async (rec) => {
      if (!homeHeaders) {
        rec('FAIL', { message: 'Homepage headers unavailable' });
        return;
      }

      const required = [
        'content-security-policy',
        'x-content-type-options',
        'x-frame-options',
        'referrer-policy',
      ];
      if (config.strictHttps || isHttps) {
        required.push('strict-transport-security');
      }

      const missing = required.filter((h) => !homeHeaders.get(h));
      if (missing.length > 0) {
        rec('FAIL', { message: `Missing security headers: ${missing.join(', ')}` });
        return;
      }

      rec('PASS', {
        message: `All ${required.length} required headers present`,
        headers: Object.fromEntries(required.map((h) => [h, homeHeaders.get(h)])),
      });
    }
  );

  // ── 4. Public APIs: Projects & News ────────────────────────────────────────
  let sampleProjectSlug = null;
  let sampleNewsSlug = null;

  await runner.runCheck(
    'SMK-API-01',
    'Public APIs',
    'GET /api/projects returns published projects',
    async (rec) => {
      const { res, durationMs } = await runner.request('/api/projects');
      const json = await res.json();
      if (res.status !== 200 || !json.success || !Array.isArray(json.data)) {
        rec('FAIL', {
          httpStatus: res.status,
          durationMs,
          message: `Unexpected payload or status ${res.status}`,
        });
        return;
      }
      if (json.data.length > 0 && json.data[0].slug) {
        sampleProjectSlug = json.data[0].slug;
      }
      rec('PASS', {
        httpStatus: res.status,
        durationMs,
        message: `Returned ${json.data.length} published project(s)`,
      });
    }
  );

  await runner.runCheck(
    'SMK-API-02',
    'Public APIs',
    'Projects search & category filter API',
    async (rec) => {
      const { res, durationMs } = await runner.request(
        '/api/projects?q=vision&category=HEALTHCARE'
      );
      const json = await res.json();
      if (res.status !== 200 || !json.success || !Array.isArray(json.data)) {
        rec('FAIL', {
          httpStatus: res.status,
          durationMs,
          message: `Unexpected payload or status ${res.status}`,
        });
        return;
      }
      rec('PASS', {
        httpStatus: res.status,
        durationMs,
        message: `Filter query succeeded (${json.data.length} match(es))`,
      });
    }
  );

  await runner.runCheck(
    'SMK-API-03',
    'Public APIs',
    'Project detail page & API route',
    async (rec) => {
      if (!sampleProjectSlug) {
        rec('SKIP', { message: 'No published project slug returned by /api/projects' });
        return;
      }
      const apiCall = await runner.request(
        `/api/projects/${encodeURIComponent(sampleProjectSlug)}`
      );
      const pageCall = await runner.request(`/projects/${encodeURIComponent(sampleProjectSlug)}`);
      const html = await pageCall.res.text();
      if (apiCall.res.status !== 200 || pageCall.res.status !== 200 || hasFrameworkError(html)) {
        rec('FAIL', {
          httpStatus: pageCall.res.status,
          durationMs: apiCall.durationMs + pageCall.durationMs,
          message: `API status=${apiCall.res.status}, Page status=${pageCall.res.status}`,
        });
        return;
      }
      rec('PASS', {
        httpStatus: 200,
        durationMs: apiCall.durationMs + pageCall.durationMs,
        message: `Verified slug "${sampleProjectSlug}"`,
      });
    }
  );

  await runner.runCheck(
    'SMK-API-04',
    'Public APIs',
    'GET /api/news returns published news',
    async (rec) => {
      const { res, durationMs } = await runner.request('/api/news');
      const json = await res.json();
      if (res.status !== 200 || !json.success || !Array.isArray(json.data)) {
        rec('FAIL', {
          httpStatus: res.status,
          durationMs,
          message: `Unexpected payload or status ${res.status}`,
        });
        return;
      }
      if (json.data.length > 0 && json.data[0].slug) {
        sampleNewsSlug = json.data[0].slug;
      }
      rec('PASS', {
        httpStatus: res.status,
        durationMs,
        message: `Returned ${json.data.length} published news item(s)`,
      });
    }
  );

  await runner.runCheck(
    'SMK-API-05',
    'Public APIs',
    'News detail page & API route',
    async (rec) => {
      if (!sampleNewsSlug) {
        rec('SKIP', { message: 'No published news slug returned by /api/news' });
        return;
      }
      const apiCall = await runner.request(`/api/news/${encodeURIComponent(sampleNewsSlug)}`);
      const pageCall = await runner.request(`/news/${encodeURIComponent(sampleNewsSlug)}`);
      const html = await pageCall.res.text();
      if (apiCall.res.status !== 200 || pageCall.res.status !== 200 || hasFrameworkError(html)) {
        rec('FAIL', {
          httpStatus: pageCall.res.status,
          durationMs: apiCall.durationMs + pageCall.durationMs,
          message: `API status=${apiCall.res.status}, Page status=${pageCall.res.status}`,
        });
        return;
      }
      rec('PASS', {
        httpStatus: 200,
        durationMs: apiCall.durationMs + pageCall.durationMs,
        message: `Verified slug "${sampleNewsSlug}"`,
      });
    }
  );

  // ── 5. Privacy & Public Form Validation Checks ─────────────────────────────
  await runner.runCheck(
    'SMK-FRM-01',
    'Forms & Privacy',
    'Public GET /api/volunteer blocked (405)',
    async (rec) => {
      const { res, durationMs } = await runner.request('/api/volunteer');
      if (res.status === 405 || res.status === 401 || res.status === 403) {
        rec('PASS', {
          httpStatus: res.status,
          durationMs,
          message: `Correctly blocked with HTTP ${res.status}`,
        });
      } else {
        rec('FAIL', {
          httpStatus: res.status,
          durationMs,
          message: `Expected 405/401/403, got ${res.status}`,
        });
      }
    }
  );

  await runner.runCheck(
    'SMK-FRM-02',
    'Forms & Privacy',
    'Invalid POST /api/volunteer rejected with 400',
    async (rec) => {
      const { res, durationMs } = await runner.request('/api/volunteer', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: baseOrigin,
        },
        body: JSON.stringify({ fullName: '', email: 'invalid-email' }),
      });
      if (res.status === 400) {
        rec('PASS', {
          httpStatus: res.status,
          durationMs,
          message: 'Server-side validation rejected malformed input (400)',
        });
      } else {
        rec('FAIL', {
          httpStatus: res.status,
          durationMs,
          message: `Expected 400, got ${res.status}`,
        });
      }
    }
  );

  // ── 6. CSRF & Auth Boundary Checks ─────────────────────────────────────────
  await runner.runCheck(
    'SMK-SEC-02',
    'Transport & Security',
    'Cross-site POST rejected by CSRF middleware (403)',
    async (rec) => {
      const { res, durationMs } = await runner.request('/api/volunteer', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil-attacker.example',
        },
        body: JSON.stringify({ fullName: 'CSRF Test' }),
      });
      if (res.status === 403) {
        rec('PASS', {
          httpStatus: res.status,
          durationMs,
          message: 'Cross-origin state-changing request blocked (403)',
        });
      } else {
        rec('FAIL', {
          httpStatus: res.status,
          durationMs,
          message: `Expected 403, got ${res.status}`,
        });
      }
    }
  );

  await runner.runCheck(
    'SMK-AUTH-01',
    'Auth & RBAC',
    'Unauthenticated /admin redirects to /admin/login',
    async (rec) => {
      const { res, durationMs } = await runner.request('/admin', { redirect: 'manual' });
      const location = res.headers.get('location') || '';
      if ([302, 303, 307, 308].includes(res.status) && location.includes('/admin/login')) {
        rec('PASS', {
          httpStatus: res.status,
          durationMs,
          message: `Redirected (${res.status}) to ${location}`,
        });
      } else {
        rec('FAIL', {
          httpStatus: res.status,
          durationMs,
          message: `Expected redirect to /admin/login, got ${res.status} (${location})`,
        });
      }
    }
  );

  const protectedEndpoints = [
    { id: 'SMK-AUTH-02', method: 'GET', route: '/api/admin/projects' },
    { id: 'SMK-AUTH-03', method: 'GET', route: '/api/admin/news' },
    { id: 'SMK-AUTH-04', method: 'GET', route: '/api/admin/submissions/volunteers' },
    { id: 'SMK-AUTH-05', method: 'GET', route: '/api/admin/submissions/export' },
    { id: 'SMK-AUTH-06', method: 'GET', route: '/api/admin/users' },
  ];

  for (const ep of protectedEndpoints) {
    await runner.runCheck(
      ep.id,
      'Auth & RBAC',
      `Unauthenticated ${ep.method} ${ep.route} rejected`,
      async (rec) => {
        const { res, durationMs } = await runner.request(ep.route, { method: ep.method });
        if (res.status === 401 || res.status === 403) {
          rec('PASS', {
            httpStatus: res.status,
            durationMs,
            message: `Correctly rejected with HTTP ${res.status}`,
          });
        } else {
          rec('FAIL', {
            httpStatus: res.status,
            durationMs,
            message: `Expected 401/403, got ${res.status}`,
          });
        }
      }
    );
  }

  // ── 7. Optional Write & Authenticated Flows ────────────────────────────────
  await runner.runCheck(
    'SMK-FRM-03',
    'Forms & Privacy',
    'Valid volunteer submission persisted & visible in admin',
    async (rec) => {
      if (!config.allowWrites) {
        rec('SKIP', {
          message: 'Skipped write check (pass --allow-writes on staging/test window)',
        });
        return;
      }
      const email = `smoke.lbw74.${Date.now()}@example.com`;
      const { res, durationMs } = await runner.request('/api/volunteer', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: baseOrigin,
        },
        body: JSON.stringify({
          fullName: 'Smoke Test Applicant',
          email,
          phoneNumber: '+94 77 000 0000',
          areaOfInterest: 'Vision Care & Healthcare',
          motivationStatement: 'Automated LBW-74 smoke test submission (safe to delete).',
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.status === 201 && json?.success && json?.applicationId) {
        rec('PASS', {
          httpStatus: res.status,
          durationMs,
          message: `Created application ${json.applicationId}`,
        });
      } else {
        rec('FAIL', {
          httpStatus: res.status,
          durationMs,
          message: `Expected 201 Created, got ${res.status}`,
        });
      }
    }
  );

  const adminEmail = process.env.SMOKE_ADMIN_EMAIL;
  const adminPassword = process.env.SMOKE_ADMIN_PASSWORD;

  await runner.runCheck(
    'SMK-AUTH-07',
    'Auth & RBAC',
    'Authenticated admin login, CSV export & logout flow',
    async (rec) => {
      if (!adminEmail || !adminPassword) {
        rec('SKIP', {
          message:
            'Set SMOKE_ADMIN_EMAIL and SMOKE_ADMIN_PASSWORD to execute authenticated CMS smoke flow',
        });
        return;
      }

      const loginCall = await runner.request('/api/admin/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: baseOrigin,
        },
        body: JSON.stringify({ email: adminEmail, password: adminPassword }),
      });

      if (loginCall.res.status !== 200) {
        rec('FAIL', {
          httpStatus: loginCall.res.status,
          durationMs: loginCall.durationMs,
          message: `Admin login failed with status ${loginCall.res.status}`,
        });
        return;
      }

      const rawSetCookie = loginCall.res.headers.get('set-cookie') || '';
      const cookiePair = rawSetCookie.split(';')[0];
      const loginJson = await loginCall.res.json().catch(() => null);
      const authHeaders = cookiePair
        ? { Cookie: cookiePair }
        : loginJson?.token
          ? { Authorization: `Bearer ${loginJson.token}` }
          : {};

      const exportCall = await runner.request('/api/admin/submissions/export', {
        headers: authHeaders,
      });
      const contentType = exportCall.res.headers.get('content-type') || '';
      if (exportCall.res.status !== 200 || !contentType.includes('text/csv')) {
        rec('FAIL', {
          httpStatus: exportCall.res.status,
          durationMs: loginCall.durationMs + exportCall.durationMs,
          message: `CSV export failed: status=${exportCall.res.status}, content-type=${contentType}`,
        });
        return;
      }

      const logoutCall = await runner.request('/api/admin/auth/logout', {
        method: 'POST',
        headers: {
          Origin: baseOrigin,
          ...authHeaders,
        },
      });
      if (logoutCall.res.status !== 200) {
        rec('FAIL', {
          httpStatus: logoutCall.res.status,
          durationMs: loginCall.durationMs + exportCall.durationMs + logoutCall.durationMs,
          message: `Admin logout failed with status ${logoutCall.res.status}`,
        });
        return;
      }

      rec('PASS', {
        httpStatus: 200,
        durationMs: loginCall.durationMs + exportCall.durationMs + logoutCall.durationMs,
        message: 'Login -> CSV export (text/csv) -> Logout succeeded',
      });
    }
  );

  // ── 8. Explicitly Track Pending Cross-Ticket Checks ────────────────────────
  runner.record(
    'SMK-MED-01',
    'External Integrations',
    'Live Cloudinary image upload & deletion',
    'SKIP',
    {
      message: 'Pending live Cloudinary credentials & LBW-47 merge on Dev',
    }
  );
  runner.record(
    'SMK-EML-01',
    'External Integrations',
    'Notification email delivery on submission',
    'SKIP',
    {
      message: 'Pending LBW-61 implementation & LBW-73 verified Resend domain (SPF/DKIM)',
    }
  );

  const report = runner.summary();
  console.log(
    `\nSummary: ${report.totals.passed} passed, ${report.totals.failed} failed, ${report.totals.skipped} skipped (${report.totals.total} total)\n`
  );

  if (config.jsonPath) {
    const outPath = path.resolve(config.jsonPath);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`Saved JSON evidence to ${outPath}`);
  }

  if (report.totals.failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal smoke test error:', err);
  process.exit(1);
});
