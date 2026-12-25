# System Architecture & Technical Design (LBW-78)

**Project:** Lions Club of Balangoda Web Portal & Content Management System  
**Branch:** `Mohamed_Nafris`  

---

## 1. Current vs. Proposed Production Architecture

| Layer | Current Implemented Runtime (`Mohamed_Nafris`) | Proposed Production Target (Pending LBW-28 / LBW-72 / LBW-73) |
|---|---|---|
| **Web & API Runtime** | Next.js `16.4.5` App Router (`src/app/**`, `src/app/api/**`) | Cloud Node.js / Next.js hosting (`LBW-28`) behind HTTPS & trusted reverse proxy (`LBW-73`) |
| **Database** | Local SQLite via Node `node:sqlite` (`DatabaseSync`) at `.data/portal.sqlite` (`src/lib/db.ts`) | Managed PostgreSQL (`DATABASE_URL`) using `database/migrations/001_initial_schema.sql` (`LBW-72`) |
| **Session Revocation** | Bounded in-memory `Map` (`src/lib/auth/revocation.ts`) — dev/test only | Persistent shared store registered via `setSharedRevocationStore()` (Redis or DB table) |
| **Rate Limiting** | Bounded in-memory `Map` (`form-abuse-protection.ts`, `login-rate-limit.ts`) | Shared external rate-limit store (Redis/Upstash) for multi-instance enforcement |
| **Media Storage** | Cloudinary REST API (`src/lib/media.ts`) with dev/test mock fallback | Cloudinary production credentials (`CLOUDINARY_*`, fail-closed when missing) |
| **Transactional Email** | Resend HTTPS API (`src/lib/email.ts`) via `RESEND_API_KEY` | Resend with verified custom domain SPF/DKIM (`EMAIL_FROM`, `LBW-73`) |
| **Express Scaffold** | `server/` exists as an unmounted TypeScript scaffold (`npm run server:dev`) | Not active in the current Next.js request path |

---

## 2. Technology Stack & Installed Versions

Verified from [`package.json`](../package.json):
- **Framework:** `next` `16.4.5` (App Router, Turbopack, `cacheComponents: true`, `partialPrefetching: true`)
- **UI:** `react` `19.3.1`, `react-dom` `19.3.1`, `tailwindcss` `^4` (`@tailwindcss/turbopack` `^4`)
- **Language:** `typescript` `^5`
- **Security & Auth:** `bcryptjs` `^3.0.3`, Node.js `node:crypto` (HMAC-SHA256 JWTs & SHA-256 token hashing)
- **Database (Active Runtime):** Node.js built-in `node:sqlite` (`DatabaseSync`)
- **Testing & Quality:** Node.js built-in test runner (`node --experimental-strip-types --test`), `@playwright/test` `^1.66.1`, `eslint` `^9` (`eslint-config-next` `16.4.2`), `prettier` `^3`

---

## 3. Repository Structure

```text
lions-club-balangoda-portal/
├── .env.example                 # Empty environment template (SEC-04 / LBW-71)
├── .github/workflows/           # CI (lint, test, build) & Security (npm audit, Gitleaks)
├── Docs/                        # Architecture, API, QA, CMS specs, runbooks & handover
├── database/                    # PostgreSQL/MySQL SQL schemas, migrations & seed SQL
├── scripts/                     # migrate.ts, seed.ts, check-env.ts (npm run env:check)
├── server/                      # Scaffolded Express API (not mounted by Next.js runtime)
├── src/
│   ├── middleware.ts            # Edge-compatible HTTPS redirect, CSRF, admin auth gate & headers
│   ├── app/                     # Public pages, Admin CMS pages, and API route handlers
│   ├── components/              # Public & Admin React components (including HoneypotField)
│   ├── data/                    # Verified static club data (About/Contact, Board, Nav)
│   ├── lib/                     # Repositories, auth, RBAC, email, media, CSV, rate limiting
│   └── types/                   # Shared TypeScript interfaces & RBAC permission matrix
└── tests/
    ├── *.test.mjs               # 26 Node.js unit/integration test files (383 tests)
    └── e2e/                     # Playwright responsive browser tests (42 Chrome tests)
```

---

## 4. System Architecture Diagram

```mermaid
flowchart TD
  Client["Browser / Public & Admin Users"] --> MW["src/middleware.ts (HTTPS Redirect, CSRF, Admin Auth Gate, Security Headers)"]
  MW --> Pages["Next.js App Router Pages (src/app/**/page.tsx)"]
  MW --> Api["Next.js API Route Handlers (src/app/api/**/route.ts)"]

  Api --> Auth["Auth & RBAC (session.ts, guards.ts, secrets.ts)"]
  Auth --> Revocation["Session Revocation (revocation.ts - In-Memory Dev / Shared Store Blocker)"]
  Api --> RateLimit["Abuse & Login Throttling (form-abuse-protection.ts, login-rate-limit.ts)"]
  Api --> Repos["Repositories (projects, news, media, volunteers, password-reset)"]

  Repos --> SQLite[("Local SQLite (.data/portal.sqlite via src/lib/db.ts)")]
  Repos --> Cloudinary["Cloudinary Media API (src/lib/media.ts)"]
  Repos --> Resend["Resend HTTPS Email API (src/lib/email.ts)"]
```

---

## 5. Core Request & Security Flows

### 5.1 Public Website Request Flow
1. Request enters `src/middleware.ts`: enforces HTTPS redirect (`NODE_ENV=production`, `APP_ENV=staging`, or `ENFORCE_HTTPS=true`, checking `x-forwarded-proto` only when `TRUST_PROXY=true`) and attaches security headers (`CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `HSTS` in production).
2. Public pages (`/`, `/about`, `/contact`, `/projects`, `/projects/[slug]`, `/news`, `/news/[slug]`, `/board`, `/volunteer`) render server/client components using verified static club data (`src/data/`) and published-only database queries (`status = 'PUBLISHED'`).
3. `POST /api/volunteer` passes CSRF verification in middleware, runs `evaluateFormAbuseProtection()` (honeypot + bounded per-IP rate limit), validates inputs, checks 5-minute duplicate emails, and persists to `volunteer_applications` (with optional best-effort Supabase REST sync).

### 5.2 Admin Authentication & Authorization Flow
1. `POST /api/admin/auth/login` and `POST /api/auth/login` share `reserveLoginAttempt()` (`src/lib/auth/login-rate-limit.ts`) **before** `bcryptjs` password verification (prevents concurrent brute-force bypass and CPU exhaustion).
2. `authenticateUser()` verifies password hashes (`bcrypt` cost >= 10) and active account status, returning generic `401` errors without account/timing enumeration.
3. `createSessionToken()` signs an `HS256` JWT containing `sub`, unique `jti`, `role` (`ADMIN` | `EDITOR`), `iat`, and `exp` (8 hours) using `NEXTAUTH_SECRET` exclusively (`getAuthSecret()`, zero hardcoded fallbacks).
4. Token is set in `lions_session_token` cookie (`HttpOnly`, `SameSite=Lax`, `Secure` in staging/production).
5. Protected API routes enforce server-side RBAC via `requireAuth()`, `requireRole()`, `requirePermission()` (`src/lib/auth/guards.ts`), or `authorizeRequest()` (`src/lib/auth/session.ts`).
6. `POST /api/admin/auth/logout` and `POST /api/auth/logout` revoke the token server-side (`revokeSessionToken()`) and clear the cookie; all admin CMS logout buttons wait for server confirmation before redirecting to `/`.

### 5.3 Database, Media, Email, Revocation & Rate Limiting
- **Database (`src/lib/db.ts`):** Lazily initializes `.data/portal.sqlite` via `getDatabase()` and runs `initSchema()` (`users`, `password_reset_tokens`, `media_assets`, `projects`, `project_gallery`, `project_impact_metrics`, `news_announcements`, `volunteer_applications`). `seedDevelopmentTestData()` runs only when `NODE_ENV !== 'production'`.
- **Cloudinary Media (`src/lib/media.ts`, `src/lib/media-repository.ts`):** Validates MIME type/magic bytes and file size (5 MB max), uploads to Cloudinary, persists metadata to `media_assets`, and rolls back remote uploads on DB failure. Unsaved gallery removals are deferred until save; deletions block assets still referenced by any project (`cover_asset_id` or `project_gallery`), news item, or board member.
- **Resend Email (`src/lib/email.ts`):** Dispatches password recovery emails (`LBW-60`) via `POST https://api.resend.com/emails` using `RESEND_API_KEY`. If unconfigured, `confirmPasswordReset` / `requestPasswordReset` fails safely and `Docs/password-recovery-runbook.md` documents the manual admin fallback.
- **Session Revocation (`src/lib/auth/revocation.ts`):** Supports per-`jti` revocation, legacy signature-digest revocation, and user-wide revocation (`revokeAllUserSessions()`). In `NODE_ENV=production` or `APP_ENV=staging`, `isRevocationStoreAvailable()` fails closed unless a real persistent adapter is registered via `setSharedRevocationStore()`.
- **Rate Limiting (`form-abuse-protection.ts`, `login-rate-limit.ts`):** Bounded `Map` stores (default `5` requests / `15` min, max `10000` entries) with right-side `X-Forwarded-For` parsing gated behind `TRUST_PROXY=true` and `TRUSTED_PROXY_HOPS`.
