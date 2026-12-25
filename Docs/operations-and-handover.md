# Operations, Maintenance & System Handover Guide (LBW-78)

This guide enables an incoming developer or club maintainer to set up, verify, maintain, and hand over the **Lions Club of Balangoda Web Portal & CMS**.

---

## 1. Local Setup & Verification Commands

### Prerequisites
- Node.js `20+` (Node `22` used in CI; `node:sqlite` requires Node `22.5+` / `24+`), `npm 10+`, Git, and Google Chrome (for `test:e2e`).

### Installation & Environment Setup
1. Install locked dependencies: `npm ci`
2. Copy template: `cp .env.example .env.local`
3. Generate a local signing secret (`openssl rand -base64 32`) and set `NEXTAUTH_SECRET` in `.env.local`.
4. Validate environment configuration (never prints secret values):
   ```bash
   npm run env:check
   ```

### Database Initialization
- **Active Next.js Runtime:** Automatically creates and initializes `.data/portal.sqlite` on first request via `getDatabase()` (`src/lib/db.ts`), seeding dev-only test records when `NODE_ENV !== 'production'`.
- **PostgreSQL Migration Scripts (for `DATABASE_URL` target):** `npm run db:migrate` and `npm run db:seed` (`scripts/migrate.ts`, `scripts/seed.ts`).

### Common Commands
| Purpose | Command |
|---|---|
| Start Next.js dev server | `npm run dev` |
| Production Next.js build | `npm run build` |
| Serve production build | `npm run start` |
| Validate environment config | `npm run env:check` |
| Run unit & integration suite | `npm test` |
| Run Chrome responsive E2E tests | `npm run test:e2e` |
| Run ESLint & Prettier check | `npm run lint` / `npm run format:check` |
| TypeScript type check | `npx tsc --noEmit` |

---

## 2. Backup, Recovery & Secret Rotation

### SQLite Backup & Restore (Current Runtime — Verified Procedure)
Because Next.js currently stores data in `.data/portal.sqlite`, always quiesce writes (stop the Next.js server or use SQLite's online backup API) before copying so WAL/journal state is consistent:
1. **Backup:** Stop the app process, copy `.data/portal.sqlite` (and any `-wal`/`-shm` files if present) to an encrypted off-host backup location with timestamped naming.
2. **Restore:** Stop the app process, replace `.data/portal.sqlite` from the verified backup, restart the server, and run smoke checks against `/api/projects` and `/admin/login`.
- *Note:* Production PostgreSQL (`LBW-72`) and Cloudinary asset recovery procedures are **proposed only** and have **not been executed/tested** against live cloud infrastructure yet.

### Cloudinary Media Considerations
- `media_assets` in SQLite stores `public_id` and `secure_url`. Keep database backups synchronized with Cloudinary folder retention (`lions-balangoda`). Enable Cloudinary's backup/versioning option in the Cloudinary console for production.

### Secret Rotation & Admin Account Management
- See [Docs/production-env-and-secrets.md](production-env-and-secrets.md) for secret generation and rotation (`NEXTAUTH_SECRET` rotation immediately invalidates all active sessions).
- See [Docs/password-recovery-runbook.md](password-recovery-runbook.md) for Resend password reset and the out-of-band manual administrator reset fallback.
- CMS user accounts (`ADMIN` / `EDITOR`) are managed via `/api/admin/users` (`ADMIN` role only).

---

## 3. Git Workflow & Troubleshooting

### Team Git Workflow
- Follow [CONTRIBUTING.md](../CONTRIBUTING.md): feature/personal branches PR into `Dev`/`main`, commit format `type(scope): message [LBW-XX]`, independent peer review required, and Gitleaks + CI must pass.

### Common Errors & Troubleshooting
- **`Authentication configuration error: NEXTAUTH_SECRET is missing`:** Set a non-placeholder 32+ char `NEXTAUTH_SECRET` in `.env.local` (or shell env) and run `npm run env:check`.
- **`503` on password reset or login in staging/prod:** Persistent shared session revocation store is not registered (`isRevocationStoreAvailable() === false`). See [Docs/production-env-and-secrets.md](production-env-and-secrets.md).
- **`503` on `/api/admin/submissions/inquiries/export`:** Expected until `LBW-52` merges `general_inquiries` into `src/lib/db.ts`.
- **Playwright `test:e2e` fails to launch browser:** Configured for local Google Chrome (`channel: 'chrome'`). Ensure Google Chrome is installed; Playwright Chromium/Firefox/WebKit binaries are not bundled.

---

## 4. Requirements Traceability & Outstanding Dependencies

### Implemented Tasks on `Mohamed_Nafris`
| Ticket | Scope | Status | Notes / Remaining Gaps |
|---|---|---|---|
| **LBW-33** | About & Contact pages | Implemented | Uses mailto launcher pending `LBW-52` inquiry endpoint. |
| **LBW-53** | Public form abuse protection | Implemented | Volunteer form protected; inquiry helper ready for `LBW-52`. Shared store needed for multi-instance prod. |
| **LBW-38** | Secure admin login & logout | Implemented (Local) | **Prod blocker:** persistent shared session revocation adapter pending. |
| **LBW-47** | Project cover & gallery CMS | Implemented | Browser upload/delete against live Cloudinary pending prod creds. |
| **LBW-60** | Admin password recovery | Implemented (Local) | **Prod blocker:** persistent shared revocation adapter & Resend domain setup (`LBW-73`). |
| **LBW-63** | Volunteer & inquiry CSV export | Implemented | Inquiry export awaits `LBW-52` table & `LBW-62` UI integration. |
| **LBW-55** | Staging readiness & build fix | Verified Build | `Suspense` prerender fix applied; staging deployment awaits `LBW-28`. |
| **LBW-66** | Cross-browser & responsive QA | Partial (Chrome) | 42/42 Chrome E2E pass; Firefox/WebKit/Safari/Edge/physical devices pending. |
| **LBW-71** | Prod env & secrets hardening | Implemented | `npm run env:check` & secret hardening complete; live secrets pending `LBW-28`/`LBW-72`/`LBW-73`. |
| **LBW-78** | Technical docs & handover | Implemented | Documentation & checklist complete (self-reviewed; independent dev walkthrough pending). |

### Unresolved Dependencies & Blockers
- **Teammate Integrations:** `LBW-52` (inquiry form & DB table), `LBW-61` (automated email notifications), `LBW-62` (admin submissions management UI).
- **Infrastructure Blockers:** `LBW-28` (staging hosting & proxy config), `LBW-72` (PostgreSQL migration & production admin seed), `LBW-73` (DNS, TLS & Resend SPF/DKIM), persistent shared session revocation adapter, and shared production rate-limit store.

---

## 5. Maintenance & Independent Developer Handover Checklist

### Monthly / Release Maintenance
- [ ] Run `npm audit --audit-level=high` and review Dependabot PRs.
- [ ] Run `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`, and `npm run test:e2e`.
- [ ] Verify database backups and review `RESEND_API_KEY` / `CLOUDINARY_API_SECRET` rotation schedule.

### Independent Developer Handover Checklist
- [ ] Cloned repository and checked out target branch; Node.js `22+` and `npm` verified.
- [ ] `.env.local` created from [`.env.example`](../.env.example) with generated `NEXTAUTH_SECRET`.
- [ ] `npm run env:check` passes for local development (`exit 0`).
- [ ] `npm test` (`383` tests), `npm run lint`, `npx tsc --noEmit`, and `npm run build` all pass locally.
- [ ] Reviewed [Docs/system-architecture.md](system-architecture.md), [Docs/api-reference.md](api-reference.md), and [Docs/production-env-and-secrets.md](production-env-and-secrets.md).
- [ ] Verified awareness of production blockers (persistent revocation store, `LBW-72` PostgreSQL migration, `LBW-28`, `LBW-73`).
