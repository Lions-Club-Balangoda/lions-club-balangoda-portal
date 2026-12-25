# Production Smoke Test Checklist & Rollback Plan (LBW-74)

**Project:** Lions Club of Balangoda Web Portal & Content Management System  
**Jira Issue:** `LBW-74` (EPIC 10 – Deployment, Documentation, Training, and Handover)  
**Priority:** Highest | **Story Points:** 2 | **Reviewer:** M.J.A Jinos  
**Author:** M.P Asmad Sahee (Branch: `Zahi`, synced with `Dev` commit `b5422ca`)  
**Last Executed (Local Baseline):** December 23, 2026  
**Overall Release Status:** **READY FOR STAGING / BLOCKED FOR LIVE PRODUCTION SIGN-OFF** (see Section 2)

---

## 1. Purpose & Acceptance Criteria Coverage

This document provides:
1. An executable smoke-test script ([`scripts/smoke-test.mjs`](../../scripts/smoke-test.mjs)) and checklist covering every critical workflow required by `LBW-74`.
2. Step-by-step **application, database, and configuration rollback procedures**.
3. Recorded baseline evidence from local verification on December 23, 2026 ([`evidence/lbw-74-local-smoke-evidence.json`](evidence/lbw-74-local-smoke-evidence.json)).

| Acceptance Criterion | Current Status | Notes |
|---|---|---|
| Smoke checklist passes on production (homepage, projects search/filter/detail, news, board, forms submit & appear in admin, admin login/logout, image upload, CSV export, notification email) | **Blocked (Local baseline done)** | **21/21 runnable checks PASS, 0 FAIL, 6 SKIP** locally (`next dev`). Live production run awaits `LBW-72`, `LBW-73`, and unmerged features. |
| Rollback steps (previous deployment restore & database restore point) written and tested on staging | **Written & SQLite drill PASS** | Full deployment + Supabase/PostgreSQL + SQLite rollback runbook below. Local SQLite backup/restore drill passed; live staging/Supabase restore drill pending `LBW-72`. |
| Results recorded as release evidence | **Baseline recorded** | Machine-readable JSON stored at [`Docs/QA/evidence/lbw-74-local-smoke-evidence.json`](evidence/lbw-74-local-smoke-evidence.json). |

---

## 2. Active Release Blockers & Known Defects (Honest Status)

Before live production smoke tests can pass, the following blockers must be resolved:

| Blocker / Ticket | Severity | Owner / Branch | Impact on `LBW-74` |
|---|---|---|---|
| **P1 Build Failure on `Dev` (`b5422ca`)** | Critical (P1) | `origin/Mohamed_Nafris` (`8dbae41`) | `npm run build` fails prerendering `/admin/news/[id]` (`useParams()` outside `<Suspense>` under `cacheComponents: true`). Already fixed in Nafris's commit `8dbae41` (`LBW-55`); needs merge to `Dev`. |
| **`LBW-72` (To Do)** | Critical (P1) | Ahnaf | Production DB migration, verified club data load, and initial admin account are not yet finalized on the live app runtime. (Note: `001_initial_schema.sql` & `001_initial_seed.sql` are deployed in Supabase `mpjmyovkkttcqfxrpehp`, while Next.js routes on `Dev` still read `.data/portal.sqlite`.) |
| **`LBW-73` (To Do)** | Critical (P1) | Zeenath | Custom domain, DNS, TLS certificate auto-renewal, HSTS, and Resend SPF/DKIM domain verification are not yet live. |
| **`LBW-52` (Unmerged)** | High (P2) | `origin/ifthiya-lbw-52` | `/contact` & general inquiry intake route returned `404` on `Dev`. |
| **`LBW-47` / `LBW-63` (Unmerged)** | High (P2) | `origin/Mohamed_Nafris` | Live Cloudinary gallery management and real DB-backed CSV export (currently mock data in `src/app/api/admin/submissions/export/route.ts` on `Dev`). |
| **`LBW-61` (To Do)** | High (P2) | Yoosuf | Automated email notification delivery on volunteer/inquiry submission is not yet implemented. |
| **`LBW-62` (To Do)** | High (P2) | Ahnaf | Admin submissions review/management UI is not yet implemented. |

---

## 3. Running the Automated Smoke Test Script

The repository includes a zero-dependency smoke-test runner at [`scripts/smoke-test.mjs`](../../scripts/smoke-test.mjs).

```bash
# Local development / staging dry run (read-only)
npm run smoke-test -- --base-url http://127.0.0.1:3005 --json Docs/QA/evidence/lbw-74-local-smoke-evidence.json

# Production / staging verification (enforces HTTPS + HSTS)
npm run smoke-test -- --base-url https://<production-domain> --strict-https --json Docs/QA/evidence/lbw-74-prod-smoke-evidence.json

# Full authenticated + write-check run (staging / approved test window only)
# Never pass credentials on the command line or commit them to Git.
SMOKE_ADMIN_EMAIL="<admin-email>" SMOKE_ADMIN_PASSWORD="<admin-password>" \
  npm run smoke-test -- --base-url https://<staging-or-prod-domain> --strict-https --allow-writes
```

*(In Windows PowerShell, set `$env:SMOKE_ADMIN_EMAIL` and `$env:SMOKE_ADMIN_PASSWORD` in your session before invoking `npm run smoke-test`, then clear them with `Remove-Item Env:SMOKE_ADMIN_EMAIL, Env:SMOKE_ADMIN_PASSWORD`.)*

---

## 4. Production Smoke Test Checklist & Recorded Results

### 4.1 Automated Local Baseline (`http://127.0.0.1:3005`, `next dev`, 2026-12-23T17:41:56Z)

- **Result:** `21 passed`, `0 failed`, `6 skipped` (`27 total`)
- **Evidence File:** [`Docs/QA/evidence/lbw-74-local-smoke-evidence.json`](evidence/lbw-74-local-smoke-evidence.json)
- **Production Build Check (`npm run build` on `Dev` `b5422ca`):** **FAILED** at static prerendering of `/admin/news/[id]` (`CLIENT_HOOK_DYNAMIC: useParams() outside <Suspense>`). Also logged prerender bailout warnings for `request.url` on `/api/news` and `/api/projects`.

| ID | Check | Local Baseline | Status / HTTP | Prod Verification |
|---|---|---|:---:|:---:|
| `SMK-TLS-01` | HTTPS enforced on target URL & HSTS header active | SKIP | Non-HTTPS local | `[ ]` (blocked by `LBW-73`) |
| `SMK-PUB-01` | Homepage (`/`) loads cleanly | PASS (4869ms) | `200` | `[ ]` |
| `SMK-PUB-02` | Projects archive (`/projects`) loads cleanly | PASS (1854ms) | `200` | `[ ]` |
| `SMK-PUB-03` | News & announcements (`/news`) loads cleanly | PASS (1983ms) | `200` | `[ ]` |
| `SMK-PUB-04` | Executive board directory (`/board`) loads cleanly | PASS (1372ms) | `200` | `[ ]` |
| `SMK-PUB-05` | Volunteer registration (`/volunteer`) loads cleanly | PASS (1269ms) | `200` | `[ ]` |
| `SMK-PUB-06` | Admin login (`/admin/login`) loads cleanly | PASS (763ms) | `200` | `[ ]` |
| `SMK-PUB-07` | Contact / general inquiry page (`/contact`) | SKIP | `404` (unmerged) | `[ ]` (pending `LBW-52`) |
| `SMK-SEC-01` | Security headers (`CSP`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) | PASS | All 4 present | `[ ]` (+ HSTS in prod) |
| `SMK-API-01` | `GET /api/projects` returns published projects | PASS (153ms) | `200` (4 items) | `[ ]` |
| `SMK-API-02` | Projects search & category filter (`?q=vision&category=HEALTHCARE`) | PASS (108ms) | `200` (1 match) | `[ ]` |
| `SMK-API-03` | Project detail page & API route | PASS (9586ms) | `200` | `[ ]` |
| `SMK-API-04` | `GET /api/news` returns published news | PASS (684ms) | `200` (4 items) | `[ ]` |
| `SMK-API-05` | News detail page & API route | PASS (5596ms) | `200` | `[ ]` |
| `SMK-FRM-01` | Public `GET /api/volunteer` blocked (privacy) | PASS (209ms) | `405` | `[ ]` |
| `SMK-FRM-02` | Invalid `POST /api/volunteer` rejected server-side | PASS (60ms) | `400` | `[ ]` |
| `SMK-SEC-02` | Cross-site `POST` blocked by CSRF middleware | PASS (11ms) | `403` | `[ ]` |
| `SMK-AUTH-01` | Unauthenticated `/admin` redirects to `/admin/login` | PASS (9ms) | `307` | `[ ]` |
| `SMK-AUTH-02` | Unauthenticated `GET /api/admin/projects` rejected | PASS (256ms) | `401` | `[ ]` |
| `SMK-AUTH-03` | Unauthenticated `GET /api/admin/news` rejected | PASS (230ms) | `401` | `[ ]` |
| `SMK-AUTH-04` | Unauthenticated `GET /api/admin/submissions/volunteers` rejected | PASS (249ms) | `401` | `[ ]` |
| `SMK-AUTH-05` | Unauthenticated `GET /api/admin/submissions/export` rejected | PASS (225ms) | `401` | `[ ]` |
| `SMK-AUTH-06` | Unauthenticated `GET /api/admin/users` rejected | PASS (430ms) | `401` | `[ ]` |
| `SMK-FRM-03` | Valid volunteer submission stored & visible in admin | SKIP | Needs `--allow-writes` | `[ ]` |
| `SMK-AUTH-07` | Admin login → CSV export (`text/csv`) → logout | SKIP | Needs env creds | `[ ]` |
| `SMK-MED-01` | Live Cloudinary image upload & deletion | SKIP | Pending `LBW-47` | `[ ]` |
| `SMK-EML-01` | Automated notification email on submission | SKIP | Pending `LBW-61`/`LBW-73` | `[ ]` |

### 4.2 Manual Production Checks (Post-Deployment)

- [ ] Homepage displays verified club content (no `[DEV-TEST]` placeholders).
- [ ] Board directory filters by Lionistic year (`2025-2026` preselected).
- [ ] Project detail page opens lightbox photos cleanly at 360px, 768px, 1280px, and 1920px.
- [ ] Test volunteer & general inquiry submissions appear in admin submissions table, then are deleted/archived.
- [ ] CSV export downloads valid UTF-8 RFC 4180 CSV containing real records (not mock rows).
- [ ] Notification email arrives at the club inbox with valid SPF/DKIM alignment.
- [ ] Test image uploaded via CMS appears on public page and is cleaned up afterward.
- [ ] Admin logout invalidates session; browser back-navigation cannot access protected data.

---

## 5. Rollback Plan

### 5.1 Rollback Triggers & Decision Authority

Trigger an immediate rollback if **any** of the following occur after deployment:
1. **Critical (P1):** Site-wide `5xx` errors (> 1% sustained for 5 minutes), database outage, failed migration, broken admin authentication, exposed secrets, or data corruption.
2. **High (P2):** Public volunteer/inquiry form submissions fail silently or lose data; security headers/HTTPS redirect fail; unauthorized access to `/admin` or `/api/admin/*`.

- **Decision Authority:** Sprint 3 Facilitation Lead (**Jinos**) or Technical Architecture Lead (**Yoosuf**), coordinated with **Ahnaf** (Deployment Readiness) and **Asmad** (Testing Lead).
- **Target Recovery Objectives:**
  - Application rollback: **< 5 minutes** (instant platform promotion)
  - Database restore: **< 30 minutes** (snapshot/PITR restore + schema reload)

### 5.2 Application Deployment Rollback

#### Option A: Hosting Platform Instant Rollback (Preferred — Vercel / Render)
1. Open the hosting project dashboard → **Deployments** (Vercel) or **Events / Deploys** (Render).
2. Identify the last known-good production deployment (tagged release commit / SHA recorded before release).
3. Select **Promote to Production** / **Rollback to this deploy**.
4. Confirm the active deployment SHA matches the known-good release.
5. Re-run `npm run smoke-test -- --base-url https://<production-domain> --strict-https`.

#### Option B: Git Revert Fallback (When Platform Rollback Unavailable)
```bash
# On a hotfix branch from main/Dev:
git checkout -b rollback/release-<date> origin/main
git revert -m 1 <bad-merge-commit-sha>
git push -u origin rollback/release-<date>
# Open emergency PR -> obtain 1 peer review -> merge to trigger redeploy
```

### 5.3 Database Rollback & Restore Procedures

> **Pre-Release Rule:** Never apply schema migrations or destructive updates without first recording a timestamped database backup or restore point.

#### A. PostgreSQL / Supabase Production Database (`mpjmyovkkttcqfxrpehp`)
1. **Pause Writes:** Temporarily enable maintenance mode or roll back the app deployment first so no new writes race with restoration.
2. **Option 1 — Supabase Point-in-Time Recovery / Backup Restore (Preferred for Data Loss):**
   - Open Supabase Dashboard → **Database → Backups**.
   - Select the pre-deployment backup snapshot (or PITR timestamp immediately prior to the migration).
   - Restore to a **new branch/staging project first** when possible to verify row counts before overwriting production.
3. **Option 2 — Manual `pg_dump` / `pg_restore` (If Taken Pre-Release):**
   ```bash
   # Pre-release snapshot (run before any migration)
   pg_dump "$DATABASE_URL" --format=custom --file="backup-pre-release-$(date +%Y%m%d-%H%M%S).dump"

   # Restore (after confirming target database!)
   pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL" "backup-pre-release-<timestamp>.dump"
   ```
4. **Option 3 — Schema-Only Migration Rollback (Empty / Newly Initialized Schema Only):**
   - Run `database/migrations/001_initial_schema.down.sql` **ONLY** when reverting a freshly deployed migration with no live user data (it uses `DROP TABLE ... CASCADE` and permanently destroys data).
   - Reload PostgREST schema cache afterward:
     ```sql
     NOTIFY pgrst, 'reload schema';
     ```
5. **Post-Restore Verification Queries:**
   ```sql
   SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;
   SELECT 'users' AS tbl, count(*) FROM users
   UNION ALL SELECT 'board_terms', count(*) FROM board_terms
   UNION ALL SELECT 'executive_members', count(*) FROM executive_members
   UNION ALL SELECT 'projects', count(*) FROM projects
   UNION ALL SELECT 'news_announcements', count(*) FROM news_announcements
   UNION ALL SELECT 'volunteer_applications', count(*) FROM volunteer_applications;
   ```

#### B. SQLite Runtime Database (`.data/portal.sqlite` — Current Local/Dev Runtime)
1. Stop the running Node.js / Next.js process so WAL/journal writes are quiesced.
2. Back up the current database (and any `-wal`/`-shm` files) before overwriting:
   ```bash
   cp .data/portal.sqlite ".data/portal.sqlite.pre-rollback-$(date +%Y%m%d-%H%M%S)"
   ```
3. Restore the verified pre-release backup copy into `.data/portal.sqlite`.
4. Verify SHA-256 checksum and run `PRAGMA integrity_check;` (must return `ok`).
5. Restart the server and execute `npm run smoke-test`.

### 5.4 Environment Variables & Secrets Rollback
1. Compare current hosting platform environment variables against the pre-release snapshot (names/versions only — never paste secret values into tickets or Git).
2. Restore reverted variable values and trigger a **fresh build/redeploy** (Next.js bakes `NEXT_PUBLIC_*` at build time).
3. **Important:** Rotating or reverting `NEXTAUTH_SECRET` immediately invalidates all active admin sessions; officers will need to sign in again.

### 5.5 Post-Rollback Verification Checklist
- [ ] Application health & public pages (`/`, `/projects`, `/news`, `/board`, `/volunteer`) return HTTP `200`.
- [ ] `npm run smoke-test -- --base-url https://<production-domain> --strict-https` exits `0` with `0` failures.
- [ ] Database table row counts match the pre-deployment baseline.
- [ ] Admin login succeeds and `/api/admin/*` rejects unauthenticated requests (`401`).
- [ ] Incident summary, root cause, and follow-up fix ticket are logged in Jira and linked to `LBW-81`.

---

## 6. Executed SQLite Backup & Restore Drill Evidence (Local)

A full backup, restore, SHA-256 checksum, `PRAGMA integrity_check`, and table row-count verification drill was executed on December 23, 2026 (`2026-12-23T17:39:50.045Z`) using a temporary copy of `.data/portal.sqlite` (original file untouched):

| Metric | Result |
|---|---|
| Source Database Size | `151,552` bytes |
| Backup SHA-256 | `3fa1116a18dc79283f0d66ae5b8019b4840af57caaa1ba53715cc7e996d3cee3` |
| Restored SHA-256 | `3fa1116a18dc79283f0d66ae5b8019b4840af57caaa1ba53715cc7e996d3cee3` |
| Checksum Match | **PASS** (`true`) |
| `PRAGMA integrity_check` | **PASS** (`ok`) |
| Row Count Verification | **PASS** (`board_terms: 3`, `executive_members: 9`, `media_assets: 1`, `news_announcements: 0`, `projects: 6`, `users: 1`, `volunteer_applications: 15`) |

> **Staging/Production Follow-Up:** Once `LBW-72` and `LBW-73` are complete, repeat the PostgreSQL/Supabase restore drill on staging and append the live production smoke JSON evidence here before moving `LBW-74` to **Done** and unblocking `LBW-81`.

---

## 7. Live Production Sign-Off Record (Pending `LBW-72` & `LBW-73`)

| Field | Value |
|---|---|
| Target Production URL | *Pending `LBW-73`* |
| Deployed Git Commit SHA | *Pending `LBW-72` / `LBW-73`* |
| Database Restore Point ID | *Pending `LBW-72`* |
| Smoke Test Run Timestamp | *Pending* |
| Evidence JSON Path | `Docs/QA/evidence/lbw-74-prod-smoke-evidence.json` |
| Executed By | M.P Asmad Sahee (22FIS0543) |
| Peer Reviewer | M.J.A Jinos (22FIS0572) — *Pending Review* |
| Final Decision | `[ ] PASS (Unblocks LBW-81)`  `[ ] FAIL (Rollback Triggered)` |
