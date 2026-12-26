# Production Environment Configuration & Secrets Management (LBW-71)

This guide documents environment variables, secrets management, runtime validation (`npm run env:check`), and production readiness boundaries for the **Lions Club of Balangoda Web Portal & CMS**.

---

## 1. Environment Variable Inventory

### Public vs. Server-Only Rules
- Only variables prefixed with `NEXT_PUBLIC_` are exposed to the browser bundle.
- **Never** prefix secrets (`NEXTAUTH_SECRET`, `DATABASE_URL`, `CLOUDINARY_API_SECRET`, `RESEND_API_KEY`, `SUPABASE_SECRET_KEY`, `RATE_LIMIT_LOG_HMAC_KEY`) with `NEXT_PUBLIC_`. `isClientSafeVariableName()` in `src/lib/auth/secrets.ts` enforces this rule.
- `.env.example` must list variable names with **empty values only**. Never commit `.env`, `.env.local`, `.env.production.local`, or real credentials.

### Complete Variable Matrix

| Variable | Scope | Classification | Staging / Prod | Notes |
|---|---|---|---|---|
| `NODE_ENV` | Server-only | Config | **Required** (`production`) | Enables HSTS, CSP `upgrade-insecure-requests`, strict Cloudinary checks, disables dev seeding |
| `APP_ENV` | Server-only | Config | **Required** (`staging` / `production`) | Controls staging/prod HTTPS, cookie `Secure`, and revocation enforcement |
| `NEXT_PUBLIC_APP_ENV` | Public | Config | Optional (must match `APP_ENV`) | Used by `src/lib/board.ts` to gate verified club data |
| `NEXT_PUBLIC_APP_URL` | Public | Config | **Required** (`https://...`) | Canonical origin for CSRF validation and password reset links |
| `PORT` | Server-only | Config | Optional | Express (`server/index.ts`) reads `PORT` (default `4000`); Next.js uses CLI `-p` or `PORT` |
| `API_PORT` | Server-only | Config | Optional (legacy) | Documented in `.env.example`; `server/index.ts` reads `PORT` |
| `NEXT_PUBLIC_API_URL` | Public | Config | Optional | Public API URL if Express API is deployed separately |
| `DATABASE_URL` | Server-only | **Sensitive Secret** | Required for Express/scripts | Used by `server/config/database.ts` and `scripts/migrate.ts` (not Next.js SQLite) |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` | Server-only | Config | Optional fallback | Fallback parameters for `server/config/database.ts` |
| `DB_PASSWORD` | Server-only | **Sensitive Secret** | Optional fallback | Fallback password for `server/config/database.ts` |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Config | Optional | Optional async volunteer sync (`src/lib/volunteers-repository.ts`) |
| `SUPABASE_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY` | Server-only | **Sensitive Secret** | Optional | Optional async volunteer sync only; **never** used for JWT signing |
| `NEXTAUTH_SECRET` | Server-only | **Sensitive Secret** | **Required** (>= 32 chars) | Dedicated HMAC-SHA256 signing/verification secret for admin JWTs |
| `NEXTAUTH_URL` | Server-only | Config | Optional (`https://...`) | Fallback canonical URL for auth links |
| `PASSWORD_RESET_EXPIRY_MINUTES` | Server-only | Config | Optional (default `30`) | Positive integer lifetime for reset tokens |
| `ALLOW_DEV_MOCK_AUTH` | Server-only | Config | **Forbidden** (`false`/unset) | Strictly blocked when `NODE_ENV=production` or `APP_ENV=staging` |
| `SESSION_REVOCATION_STORE` | Server-only | Config | **Blocker** (`shared` + adapter) | Env var alone is insufficient; requires `setSharedRevocationStore()` |
| `CLOUDINARY_CLOUD_NAME` | Server-only | Config | **Required** | Required together with API key and secret |
| `CLOUDINARY_API_KEY` | Server-only | Config | **Required** | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Server-only | **Sensitive Secret** | **Required** | Server-side upload/delete signature secret |
| `RESEND_API_KEY` | Server-only | **Sensitive Secret** | **Required** | Active email provider (`src/lib/email.ts` via Resend HTTPS API) |
| `EMAIL_FROM` | Server-only | Config | Recommended | Verified Resend sender identity |
| `ADMIN_NOTIFICATION_EMAIL` | Server-only | Config | Optional | Club recipient email for intake notifications |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_SECURE` | Server-only | Legacy / Optional | Not required | Unused by `src/lib/email.ts`; retained until team confirms removal |
| `RATE_LIMIT_MAX_REQUESTS`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX_ENTRIES` | Server-only | Config | Optional | Public form rate limiter (`5`, `900000`, `10000` defaults) |
| `RATE_LIMIT_LOG_HMAC_KEY` | Server-only | **Sensitive Secret** | Optional | Keyed HMAC-SHA256 pseudonymization for rate-limit logs |
| `LOGIN_RATE_LIMIT_MAX_ATTEMPTS`, `LOGIN_RATE_LIMIT_WINDOW_MS`, `LOGIN_RATE_LIMIT_MAX_ENTRIES` | Server-only | Config | Optional | Admin login throttling (`5`, `900000`, `10000` defaults) |
| `ENFORCE_HTTPS` | Server-only | Config | Optional (`true`) | Automatically enforced in `NODE_ENV=production` or `APP_ENV=staging` |
| `TRUST_PROXY` | Server-only | Config | **Required behind proxy** | Must be `'true'` only when a trusted proxy/CDN strips spoofed headers |
| `TRUSTED_PROXY_HOPS` | Server-only | Config | Optional (default `1`) | Positive integer hop count from right of `X-Forwarded-For` |

---

## 2. Staging vs. Production Separation
- Next.js builds run with `NODE_ENV=production` in both staging and production.
- Differentiate environments with `APP_ENV=staging` + `NEXT_PUBLIC_APP_ENV=staging` for staging, and `APP_ENV=production` + `NEXT_PUBLIC_APP_ENV=production` for production.
- Use separate secrets (`NEXTAUTH_SECRET`, `CLOUDINARY_*`, `RESEND_API_KEY`, `DATABASE_URL`) and separate domains (`NEXT_PUBLIC_APP_URL`) per environment.
- Run `npm run env:check` against target environment variables before starting staging or production runtimes. CI builds (`.github/workflows/ci.yml`) remain decoupled from production secrets.

---

## 3. Secret Generation, Rotation, & Session Invalidation
- Generate `NEXTAUTH_SECRET` and `RATE_LIMIT_LOG_HMAC_KEY` using a CSPRNG:
  ```bash
  openssl rand -base64 32
  ```
- Store production and staging secrets exclusively in the hosting provider's encrypted secret manager (never in Git, CI logs, client bundles, or `Docs/`).
- **Rotating `NEXTAUTH_SECRET`:** Immediately invalidates all active admin JWT cookies and Bearer tokens across every instance. Schedule rotation during maintenance windows or immediately on suspected compromise.
- **Rotating `CLOUDINARY_API_SECRET` / `RESEND_API_KEY`:** Create a new key in the provider dashboard, update the hosting environment variable, redeploy, and revoke the old key.

---

## 4. Service & Infrastructure Configuration

### Resend Email Delivery (`src/lib/email.ts`)
- Resend (`https://api.resend.com/emails`) is the active transactional email provider.
- Requires `RESEND_API_KEY` and a domain-verified `EMAIL_FROM` (pending **LBW-73** DNS SPF/DKIM records).
- If Resend is unavailable, follow the manual administrator fallback in `Docs/password-recovery-runbook.md`.

### Cloudinary Media Storage (`src/lib/media.ts`)
- Requires all three variables: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
- In `NODE_ENV=production`, missing or partial credentials fail closed rather than falling back to local mock URLs.

### HTTPS & Trusted Proxy (`src/middleware.ts`, `src/lib/security/form-abuse-protection.ts`)
- `NODE_ENV=production` and `APP_ENV=staging` enforce `308` HTTPS redirects, `Secure` `HttpOnly` `SameSite=Lax` cookies, and HSTS (`max-age=63072000; includeSubDomains; preload`).
- `X-Forwarded-Proto` and `X-Forwarded-For` are **ignored** unless `TRUST_PROXY=true` is explicitly configured. Set `TRUST_PROXY=true` and `TRUSTED_PROXY_HOPS` only after verifying the hosting proxy strips client-supplied headers.

---

## 5. Architecture Limitations & Deployment Blockers
1. **Database Persistence (LBW-72):** Next.js App Router API routes currently use local `node:sqlite` (`.data/portal.sqlite`) via `src/lib/db.ts`, not `DATABASE_URL`. Ephemeral/serverless platforms (e.g., Vercel) will not persist SQLite files across deployments or instances.
2. **Persistent Session Revocation (LBW-38 & LBW-60 Blocker):** `src/lib/auth/revocation.ts` requires a persistent shared store adapter registered via `setSharedRevocationStore()`. Setting `SESSION_REVOCATION_STORE=shared` alone does **not** satisfy staging/production; `confirmPasswordReset()` (`503`) and revocation checks remain blocked until a durable adapter is wired.
3. **Shared Rate Limiting (LBW-38 & LBW-53):** `form-abuse-protection.ts` and `login-rate-limit.ts` use bounded in-memory `Map` stores; multi-instance or serverless deployments require a shared external store (e.g., Redis/Upstash) for cross-instance enforcement.

---

## 6. Teammate Responsibilities & Dependencies
- **LBW-28 (Staging Environment):** Provision staging hosting, configure staging environment variables, and verify proxy header behavior (`TRUST_PROXY`, `TRUSTED_PROXY_HOPS`).
- **LBW-72 (Production Database & Admin Setup):** Provision the persistent production database, run schema migrations, and create the initial production administrator account (replacing dev seed data).
- **LBW-73 (DNS & TLS Configuration):** Configure custom domain DNS, TLS certificates, and Resend domain verification (SPF/DKIM) before finalizing `NEXT_PUBLIC_APP_URL`, `NEXTAUTH_URL`, and `EMAIL_FROM`. See [Docs/domain-dns-https-readiness.md](domain-dns-https-readiness.md) for current readiness status, verification commands, and the post-release cut-over checklist.

---

## 7. Production Deployment Checklist
- [ ] `LBW-28`, `LBW-72`, and `LBW-73` completed and verified.
- [ ] Persistent database and persistent shared session revocation adapter wired (`isRevocationStoreAvailable() === true`).
- [ ] Unique `NEXTAUTH_SECRET` (>= 32 chars, CSPRNG) set in hosting secret manager; `ALLOW_DEV_MOCK_AUTH` unset/`false`.
- [ ] `NODE_ENV=production`, `APP_ENV=production`, `NEXT_PUBLIC_APP_ENV=production`, `NEXT_PUBLIC_APP_URL=https://...` configured.
- [ ] `CLOUDINARY_*` and `RESEND_API_KEY` + verified `EMAIL_FROM` configured.
- [ ] `TRUST_PROXY` and `TRUSTED_PROXY_HOPS` verified against the actual reverse proxy/CDN.
- [ ] `npm run env:check` exits `0` in the target environment without errors.
