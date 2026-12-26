# LBW-69 — End-to-End (E2E) Test Execution & Triage Guide

## 1. Overview
Automated Playwright end-to-end tests cover the critical workflows required for **LBW-69**:
- **Public projects** ([`tests/e2e/public-projects.spec.ts`](../../tests/e2e/public-projects.spec.ts)): browse listing, keyword search, category & year filters, URL persistence, empty state, reset, and detail page rendering.
- **Admin CMS lifecycle** ([`tests/e2e/admin-projects-cms.spec.ts`](../../tests/e2e/admin-projects-cms.spec.ts)): login via env credentials, create `[E2E-TEST]` draft, confirm draft is hidden publicly (`404`), publish, confirm public visibility, and delete created test record in `finally`.
- **Submissions & CSV exports** ([`tests/e2e/submissions-and-export.spec.ts`](../../tests/e2e/submissions-and-export.spec.ts)): verify `401` on unauthenticated admin routes, submit synthetic volunteer & sponsorship inquiry forms, verify records via protected admin APIs, and validate volunteer, inquiry, and legacy CSV exports.
- **Responsive & cross-browser baseline** ([`tests/e2e/responsive-cross-browser.spec.ts`](../../tests/e2e/responsive-cross-browser.spec.ts)): static and dynamic viewport overflow checks across `360px`–`1920px`.

## 2. Configuration & Running Locally

### Prerequisites
```bash
npm ci
npx playwright install chromium
```

### Local isolated run (recommended)
```bash
npm run test:e2e
```
By default, `playwright.config.ts`:
- Targets `http://127.0.0.1:3000`.
- Generates an ephemeral `NEXTAUTH_SECRET`, random `E2E_ADMIN_PASSWORD`, and isolated temporary SQLite path under `os.tmpdir()`.
- Runs `tests/e2e/helpers/setup-e2e-db.mjs` to initialize the schema, seed `[DEV-TEST]` projects, and insert one dedicated `ADMIN` user with a runtime `bcryptjs` hash.
- Starts `next dev` (`NODE_ENV=development`) via `tests/e2e/helpers/start-e2e-server.mjs` and cleans up the temp SQLite file in `tests/e2e/helpers/global-teardown.ts`.

### Running against an external staging URL (read-only by default)
```bash
E2E_BASE_URL=https://staging.example.org \
E2E_ADMIN_EMAIL=staging-e2e-admin@example.org \
E2E_ADMIN_PASSWORD="<secret>" \
npm run test:e2e
```
Write-enabled tests (`admin-projects-cms.spec.ts` and `submissions-and-export.spec.ts`) are automatically skipped on remote URLs unless `E2E_ALLOW_WRITES=true` is explicitly set. **Never run write-enabled E2E tests against production.**

## 3. Environment Variables

| Variable | Purpose | Default (local/CI) |
| --- | --- | --- |
| `E2E_BASE_URL` | Target application URL (fallback: `SMOKE_BASE_URL`) | `http://127.0.0.1:3000` |
| `E2E_PORT` | Local server port when launching isolated `next dev` | Parsed from `E2E_BASE_URL` (`3000`) |
| `E2E_SQLITE_DB_PATH` | Isolated temp SQLite file (ignored when `NODE_ENV=production`) | `os.tmpdir()/lions-club-lbw69-e2e.sqlite` |
| `E2E_CLEANUP_DB` | Removes temp SQLite file inside `os.tmpdir()` after run | `'true'` (when auto-generated) |
| `E2E_ADMIN_EMAIL` | Dedicated test `ADMIN` email (fallback: `SMOKE_ADMIN_EMAIL`) | `e2e-admin@lionsbalangoda.test` |
| `E2E_ADMIN_PASSWORD` | Dedicated test `ADMIN` password (fallback: `SMOKE_ADMIN_PASSWORD`) | Random per-run value |
| `NEXTAUTH_SECRET` | `>= 32` char JWT signing secret | Random per-run value |
| `E2E_ALLOW_WRITES` | Explicit opt-in for write tests against remote staging | Unset (`false` on remote URLs) |
| `E2E_BROWSER_CHANNEL` | Optional system browser channel (e.g. `msedge`, `chrome`) | Unset (uses bundled Chromium) |

## 4. CI Execution, Reports & Failure Artifacts
- CI runs the **`e2e`** job in [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) after `lint` and `test` pass.
- Any failing E2E assertion fails the CI workflow (pre-release gate).
- On every CI run (`if: always()`), the **`playwright-e2e-artifacts`** artifact is uploaded (14-day retention):
  - `playwright-report/` — interactive HTML report (`npx playwright show-report`).
  - `test-results/` — failure screenshots (`screenshot: 'only-on-failure'`) and traces (`trace: 'retain-on-failure'`).

## 5. Bug Reporting & Triage Template
Classify severity using [`Docs/QA/bug-severity-scale.md`](./bug-severity-scale.md) (`S1 Critical`, `S2 High`, `S3 Medium`, `S4 Low`).

| Field | Details |
| --- | --- |
| **Run Date / Commit / Branch** | `YYYY-MM-DD` / `<sha>` / `<branch>` |
| **Environment** | `CI` / `Local isolated` / `Staging (<url>)` |
| **Failing Spec & Test Name** | e.g., `tests/e2e/admin-projects-cms.spec.ts > ...` |
| **Severity** | `S1` / `S2` / `S3` / `S4` |
| **Expected Result** | ... |
| **Actual Result / Error** | ... |
| **Artifact Evidence** | Screenshot / trace path from `test-results/` |
| **Jira Ticket & Owner** | `LBW-XX` / `<assignee>` |

## 6. Known Architectural Limitations
1. **No `/admin/submissions` UI page yet:** `src/app/admin/page.tsx` links to `/admin/submissions`, but that page belongs to a separate backlog story (`LBW-62`). LBW-69 verifies volunteer and inquiry submissions directly against `GET /api/admin/submissions/volunteers` and `GET /api/admin/submissions/inquiries`.
2. **Production revocation store not yet wired:** `src/lib/auth/revocation.ts` fails closed under `NODE_ENV=production` / `APP_ENV=staging` until a persistent shared `SessionRevocationStore` is registered via `setSharedRevocationStore(...)`. Therefore, local/CI E2E runs against `next dev` (`NODE_ENV=development`) without modifying or weakening production auth checks.
3. **No staging environment provisioned in repo:** Remote staging execution requires team-provided `E2E_BASE_URL` and pre-seeded dedicated `ADMIN` credentials in GitHub secrets.
4. **No `DELETE` API for submissions:** Created projects are deleted in `finally`, while synthetic volunteer/inquiry submissions are isolated inside the per-run temp SQLite database (dropped automatically in `globalTeardown`).
5. **Rate limits (`LBW-53`, `LBW-38`):** Public forms enforce per-IP rate limiting (`5 req / 15 min` on `/api/volunteer`), and login routes enforce shared throttling. Keep tests to one submission per form and single login per spec.
6. **Legacy CSV export query param bug (`LBW-63`):** `GET /api/admin/submissions/export?type=inquiries` returns `400 Invalid export filter parameters` because `src/app/api/admin/submissions/export/route.ts` forwards the query string to `exportInquiries`, where `parseInquiryFilterParams` validates `type` as an `InquiryType` enum. The E2E test uses `?dataset=inquiries` (`200`) and leaves `export/route.ts` untouched pending triage.
