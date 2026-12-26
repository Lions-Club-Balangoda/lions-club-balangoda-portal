# Production Domain, DNS & HTTPS/TLS Readiness Guide (LBW-73)

- **Project:** Lions Club of Balangoda Web Portal & Content Management System
- **Jira Issue:** `LBW-73` (Connect domain, DNS and verify HTTPS/TLS in production)
- **Branch:** `ifthiya-lbw-73` (from `Dev` commit `6bc4f38`)
- **Last Reviewed:** December 26, 2026
- **Overall Status:** **DOCUMENTATION FALLBACK COMPLETE — LIVE DOMAIN, DNS & HTTPS VERIFICATION PENDING**

> **Honest Status Notice:** The club has **not** yet provided a registered custom domain name, DNS zone access, or a confirmed live production/staging URL. Accordingly, custom-domain DNS resolution, HTTP-to-HTTPS redirects on production hosting, TLS certificate validity, automatic certificate renewal, and live HSTS responses have **not** been verified. This document captures what is already configured in the repository and defines the exact verification and cut-over procedures to execute once hosting and domain access are granted.

---

## 1. Status Matrix: Verified vs. Configured vs. Pending

| Area | Status | Evidence / Exact Notes |
| --- | --- | --- |
| Application HTTPS redirect middleware (`308`) | **Configured — Not Verified Live** | `src/middleware.ts` (`shouldEnforceHttpsRedirect()`) redirects non-localhost `http:` requests to `https:` with HTTP `308` when `NODE_ENV=production`, `APP_ENV=staging`, or `ENFORCE_HTTPS=true`. |
| Trusted proxy header handling (`TRUST_PROXY`) | **Configured — Not Verified Live** | `src/middleware.ts` ignores `X-Forwarded-Proto` unless `TRUST_PROXY=true` is explicitly set. Proxy header stripping has not been verified against live hosting. |
| HSTS header configuration | **Configured — Not Verified Live** | `next.config.ts` and `src/lib/security/headers.ts` emit `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` in production (`headers.ts` also enables it when `APP_ENV=staging` or `ENFORCE_HTTPS=true`). |
| CSP `upgrade-insecure-requests` directive | **Configured — Not Verified Live** | `next.config.ts` (when `NODE_ENV=production`) and `src/lib/security/headers.ts` (when `NODE_ENV=production`, `APP_ENV=staging`, or `ENFORCE_HTTPS=true`). |
| `Secure` `HttpOnly` session cookies | **Configured — Not Verified Live** | `src/app/api/admin/auth/login/route.ts` and `src/app/api/auth/login/route.ts` set `lions_session_token` with `httpOnly: true`, `sameSite: 'lax'`, and `secure: true` when `NODE_ENV=production`, `APP_ENV=staging`, or `ENFORCE_HTTPS=true`. |
| CSRF `Origin` / `Referer` validation | **Configured — Not Verified Live** | `src/lib/security/csrf.ts` validates state-changing requests against `Host` and `NEXT_PUBLIC_APP_URL`. |
| Local security headers baseline (`CSP`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) | **Verified (Local Only)** | Recorded as `PASS` in `Docs/QA/evidence/lbw-74-local-smoke-evidence.json` (`SMK-SEC-01`, `http://127.0.0.1:3005`, `next dev`). |
| Automated TLS / HSTS smoke check script | **Verified (Tooling Ready)** | `scripts/smoke-test.mjs` supports `--strict-https` (`SMK-TLS-01` + `strict-transport-security` check in `SMK-SEC-01`). Local baseline skipped `SMK-TLS-01` because target was non-HTTPS localhost. |
| Production / staging hosting URL | **Pending (Unavailable)** | No deployment manifest (`vercel.json`, `render.yaml`, `netlify.toml`, `railway.json`) or confirmed live platform URL exists in this repository. |
| Custom domain registration & ownership | **Pending (Unavailable)** | Tracker item **D7** (`Docs/club-data-handover-tracker.md`) and **OQ-01** (`Docs/mvp-scope-specification.md`) record domain choice/payment as incomplete. |
| DNS zone access & records (`A`/`AAAA`/`CNAME`) | **Pending (Unavailable)** | No DNS records created or verified. |
| Live HTTP-to-HTTPS redirect (`301`/`308`) | **Pending (Unavailable)** | Cannot be executed without a live deployed host. |
| TLS certificate validity & auto-renewal | **Pending (Unavailable)** | Cannot be verified until DNS points to hosting and a certificate is issued. |
| Live HSTS header & subdomain safety | **Pending (Unavailable)** | Cannot be verified without a live HTTPS domain. |
| Resend email domain DNS (`SPF`/`DKIM`/`DMARC`) | **Pending (Unavailable)** | Required for verified `EMAIL_FROM` in `src/lib/email.ts`; pending DNS zone access. |

---

## 2. Current Deployment & Hosting/Platform URL Status

- **Confirmed Production URL:** *None.* No live production URL is configured or recorded in repository files.
- **Confirmed Staging URL:** *None.* Staging provisioning is tracked under **`LBW-28`** (`Docs/production-env-and-secrets.md`).
- **Hosting Platform Files in Repository:** None (`vercel.json`, `render.yaml`, `railway.json`, and `netlify.toml` are absent).
- **Proposed Hosting Target (Unconfirmed):** `README.md` mentions Vercel (frontend) and Render/VPS (API), and `Docs/system-architecture.md` lists cloud Node.js/Next.js hosting under `LBW-28`.
- **Important Runtime Persistence Caveat:** As documented in `Docs/production-env-and-secrets.md`, the active Next.js App Router runtime currently persists to local `node:sqlite` (`.data/portal.sqlite` via `src/lib/db.ts`). Serverless/ephemeral platforms (such as Vercel) do **not** persist local SQLite files across deployments or instances. Confirm the persistent database migration (`LBW-72`) and shared session revocation store (`LBW-38` / `LBW-60`) before final production cut-over.

### Placeholder Domain Discrepancy Found in Repository
Existing repository files reference different placeholder domain strings — **none** of these are confirmed as registered or owned by the club:

| Domain String | Where Referenced | Note |
| --- | --- | --- |
| `lionsclubbalangoda.org` | `src/lib/seo.ts` (`DEFAULT_SITE_URL`), `Docs/CMS-Admin/privacy-and-data-retention.md`, `README.md` (local dev admin seed email) | Fallback canonical URL for SEO metadata when `NEXT_PUBLIC_APP_URL` is unset. |
| `lionsbalangoda.org` | `.env.example`, `Docs/mvp-scope-specification.md` (`OQ-01`), `Docs/club-data-handover-tracker.md` (`D7`), `Docs/password-recovery-runbook.md` | Proposed domain in handover docs. |
| `lionsbalangoda.lk` | `Docs/mvp-scope-specification.md` (`OQ-01`) | Optional secondary reservation pending board decision. |

Once the club registers its final domain, standardize `NEXT_PUBLIC_APP_URL`, `NEXTAUTH_URL`, `EMAIL_FROM`, `DEFAULT_SITE_URL` (`src/lib/seo.ts`), and privacy contact addresses (`Docs/CMS-Admin/privacy-and-data-retention.md`) to match the exact registered domain.

---

## 3. Current HTTPS Verification Status

- **Live Production / Staging HTTPS:** **Not verified** (no deployed host or custom domain is available).
- **Local Baseline (`Docs/QA/evidence/lbw-74-local-smoke-evidence.json`, `2026-12-23T17:41:56Z`):**
  - Target: `http://127.0.0.1:3005` (`next dev`).
  - `SMK-TLS-01`: **SKIP** (`Non-HTTPS local target; re-run with --strict-https on staging/prod (blocked by LBW-73)`).
  - `SMK-SEC-01`: **PASS** for `content-security-policy`, `x-content-type-options`, `x-frame-options`, and `referrer-policy` (HSTS is intentionally omitted on local non-production dev servers).

---

## 4. HTTP-to-HTTPS Redirect Verification Procedure

Execute once the hosting URL and/or custom domain is live. Replace `<DOMAIN>` with the actual registered hostname (do **not** run against placeholder domains).

### 4.1 Verify Edge & App Redirect Behavior
```bash
# 1. Root path over plain HTTP — expect 301 or 308 with Location: https://<DOMAIN>/
curl -sS -I --max-redirs 0 "http://<DOMAIN>/"

# 2. Deep public path — confirm path and query string are preserved
curl -sS -I --max-redirs 0 "http://<DOMAIN>/projects?category=HEALTHCARE"

# 3. Admin and API paths — confirm plain HTTP is redirected before serving content
curl -sS -I --max-redirs 0 "http://<DOMAIN>/admin/login"
curl -sS -I --max-redirs 0 "http://<DOMAIN>/api/projects"

# 4. Canonical host check (www <-> apex, depending on club choice)
curl -sS -I --max-redirs 0 "http://www.<DOMAIN>/"
curl -sS -I --max-redirs 0 "https://www.<DOMAIN>/"
```

### 4.2 Expected Pass Criteria
- Every `http://` request responds with `301` or `308` (application middleware in `src/middleware.ts` emits `308`) and a `Location` header pointing to `https://<CANONICAL_DOMAIN>...`.
- No redirect loops (`ERR_TOO_MANY_REDIRECTS`). Verify that `TRUST_PROXY=true` is set **only** when the hosting reverse proxy/CDN overwrites or strips spoofed client `X-Forwarded-Proto` headers.
- Path and query parameters are preserved through the redirect.
- Non-canonical host (`www` or apex, whichever is secondary) redirects in a single hop to the canonical `https://` origin.

### 4.3 Note on `src/middleware.ts` Loopback Exception
`shouldEnforceHttpsRedirect()` skips HTTPS redirects only for `localhost` and `127.0.0.1` (not public hostnames). Do not disable `ENFORCE_HTTPS` or set `NODE_ENV=development` in staging/production.

---

## 5. TLS Certificate & Auto-Renewal Verification Procedure

Execute once DNS resolves to the production host and TLS has been provisioned:

```bash
# 1. Inspect certificate subject, issuer, SANs, and validity dates
echo | openssl s_client -servername "<DOMAIN>" -connect "<DOMAIN>:443" 2>/dev/null \
  | openssl x509 -noout -subject -issuer -dates -ext subjectAltName

# 2. Verify full trust chain and hostname match (expect: Verify return code: 0 (ok))
echo | openssl s_client -servername "<DOMAIN>" -connect "<DOMAIN>:443" \
  -verify_hostname "<DOMAIN>" </dev/null 2>&1 | grep -E "Protocol|Cipher|Verify return code"

# 3. Verify legacy protocols are rejected (expect handshake failure / alert)
openssl s_client -servername "<DOMAIN>" -connect "<DOMAIN>:443" -tls1 </dev/null 2>&1 | head -n 10
openssl s_client -servername "<DOMAIN>" -connect "<DOMAIN>:443" -tls1_1 </dev/null 2>&1 | head -n 10
```

### Expected Pass Criteria
- Certificate is issued by a publicly trusted CA (e.g., Let's Encrypt / managed platform CA) and **not** self-signed.
- `subjectAltName` covers both `<DOMAIN>` and `www.<DOMAIN>` (or separate valid certs exist for each).
- Current date is well within `notBefore` / `notAfter` validity window.
- `Verify return code: 0 (ok)` with a complete intermediate chain.
- Only **TLS 1.2** and **TLS 1.3** are accepted; TLS 1.0 and TLS 1.1 are rejected.
- **Automatic Renewal Confirmed:** In the hosting/CDN TLS dashboard, verify managed auto-renewal is enabled and confirm DNS validation / HTTP-01 challenge paths (`/.well-known/acme-challenge/*`) are not blocked by redirects, firewall rules, or auth gates.
- Optional external check once public: run an automated TLS scan (e.g., Qualys SSL Labs) and confirm grade `A` or `A+`.
- Set a renewal/expiry monitoring alert (e.g., 30 days and 7 days before expiry) via the hosting platform or uptime monitor.

---

## 6. HSTS Verification Procedure

### Current Code Configuration
Both `next.config.ts` and `src/lib/security/headers.ts` emit:

```text
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
```

- `max-age=63072000` equals 2 years (`730` days).
- Enabled when `NODE_ENV=production` (`next.config.ts`), and also when `APP_ENV=staging` or `ENFORCE_HTTPS=true` (`src/lib/security/headers.ts`).

### Verification Commands (Once Live)
```bash
# Confirm HSTS is present on HTTPS responses (NOT on plain HTTP responses)
curl -sS -D - -o /dev/null "https://<DOMAIN>/" | grep -i "strict-transport-security"
curl -sS -D - -o /dev/null "https://<DOMAIN>/admin/login" | grep -i "strict-transport-security"
curl -sS -D - -o /dev/null "https://<DOMAIN>/api/projects" | grep -i "strict-transport-security"

# Confirm HSTS is NOT returned on plain HTTP responses (per RFC 6797)
curl -sS -D - -o /dev/null --max-redirs 0 "http://<DOMAIN>/" | grep -i "strict-transport-security"

# Confirm automated smoke test passes strict HTTPS + HSTS checks
npm run smoke-test -- --base-url "https://<DOMAIN>" --strict-https \
  --json Docs/QA/evidence/lbw-73-https-smoke-evidence.json
```

> **Preload & Subdomain Caution:** Because `includeSubDomains; preload` is configured, **do not** submit the domain to `https://hstspreload.org/` until the club confirms that **every** subdomain under `<DOMAIN>` serves valid HTTPS permanently (browsers cache preload entries for months/years). For initial rollout, verify on staging first and confirm no HTTP-only subdomains exist.

---

## 7. Confirmation: Admin & API Access Must Use HTTPS in Production

All administrative UI routes (`/admin/*`) and API endpoints (`/api/*`, especially `/api/admin/*`, `/api/auth/*`, `/api/volunteer`, and `/api/inquiries`) **must** be accessed exclusively over HTTPS in staging and production:

1. **Middleware Enforcement (`src/middleware.ts`):** Matches `/((?!_next/static|_next/image|favicon.ico).*)` and enforces `308` redirects from `http:` to `https:` for all public, admin, and API routes in staging/production.
2. **Cookie Confidentiality (`src/app/api/admin/auth/login/route.ts`, `src/app/api/auth/login/route.ts`):** The `lions_session_token` JWT cookie sets `httpOnly: true`, `sameSite: 'lax'`, and `secure: true` in staging/production — browsers refuse to transmit it over unencrypted HTTP.
3. **CSRF Origin Alignment (`src/lib/security/csrf.ts`):** State-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) check `Sec-Fetch-Site`, `Origin`, and `Referer` against `Host` and `NEXT_PUBLIC_APP_URL`. Setting `NEXT_PUBLIC_APP_URL` and `NEXTAUTH_URL` to the exact `https://<CANONICAL_DOMAIN>` prevents origin mismatches.
4. **Mixed-Content Prevention (`next.config.ts`, `src/lib/security/headers.ts`):** CSP includes `upgrade-insecure-requests` in staging/production.
5. **Password Recovery & Sensitive Routes (`src/middleware.ts`):** `/admin/forgot-password`, `/admin/reset-password`, and matching API routes additionally enforce `Cache-Control: no-store, no-cache, must-revalidate` and `Referrer-Policy: no-referrer`.
6. **No Temporary Bypasses:** Never disable `ENFORCE_HTTPS`, strip `Secure` cookie flags, or weaken CSRF/HSTS checks to work around an incomplete domain or TLS setup.

---

## 8. Custom Domain Registration & DNS Configuration Requirements

Exact record values (IPs and target hostnames) **must be copied from the chosen hosting provider and Resend dashboards** — do not guess or invent DNS targets.

### 8.1 Domain Registration Requirements
- Finalize the board decision between `.org` (e.g., `lionsbalangoda.org` or `lionsclubbalangoda.org`) and optional `.lk` reservation (`Docs/mvp-scope-specification.md`, `OQ-01`).
- Register the domain under a **club-owned registrar account** tied to the official club email (not a student's personal account) with registrar lock / 2FA and auto-renewal enabled.
- Decide the single canonical host (`https://<DOMAIN>` apex vs. `https://www.<DOMAIN>`).

### 8.2 Required DNS Records (Templates — Populate From Provider Dashboards)

| Purpose | Record Type | Host / Name | Target / Value | Notes |
| --- | --- | --- | --- | --- |
| Primary web app (apex) | `A` / `AAAA` (or `ALIAS`/`ANAME`) | `@` | *From hosting provider* | Use low TTL (e.g., `300s`) during initial cut-over; raise after verification. |
| `www` hostname | `CNAME` | `www` | *From hosting provider* | Configure single-hop redirect to canonical host if apex is primary (or vice versa). |
| Separate staging host (if needed) | `CNAME` | `staging` | *From staging host (`LBW-28`)* | Keep separate secrets & `APP_ENV=staging`. |
| Resend email sending (SPF / Return-Path) | `TXT` / `MX` | *Exact host from Resend* | *Exact value from Resend* | Required for `EMAIL_FROM` domain verification (`src/lib/email.ts`). |
| Resend email signing (DKIM) | `TXT` or `CNAME` | *Exact selector from Resend* | *Exact value from Resend* | Required for inbox deliverability and password recovery emails. |
| Email anti-spoofing (DMARC) | `TXT` | `_dmarc` | `v=DMARC1; p=none; rua=mailto:<club-inbox>` | Start with `p=none` monitoring; tighten to `quarantine`/`reject` after confirming SPF/DKIM alignment. |
| Optional CA restriction (CAA) | `CAA` | `@` | `0 issue "<hosting-ca>"` | Optional hardening; ensure it permits the hosting provider's CA so auto-renewal never fails. |

### 8.3 Environment Variables to Align on Cut-Over
Update in the hosting platform's secret manager (never commit values to Git):
- `NODE_ENV=production`
- `APP_ENV=production` (and `NEXT_PUBLIC_APP_ENV=production`)
- `NEXT_PUBLIC_APP_URL=https://<CANONICAL_DOMAIN>`
- `NEXTAUTH_URL=https://<CANONICAL_DOMAIN>`
- `EMAIL_FROM=Lions Club of Balangoda <noreply@<DOMAIN>>` *(only after Resend shows **Verified**)*
- `TRUST_PROXY=true` + verified `TRUSTED_PROXY_HOPS` *(only after confirming the proxy strips spoofed headers)*
- Re-run `npm run env:check` in the target environment after updating variables.

---

## 9. Pending DNS Cut-Over Tasks & Required Club-Side Access

| Dependency / Access Needed | Owner | Related Ticket | Why Required |
| --- | --- | --- | --- |
| Domain choice approval & payment receipt | Lion K.G. Wijeratne (Treasurer) / Club Board | `OQ-01`, `D7` | Required before registering the domain. |
| Registrar account ownership & 2FA handover | Club Secretary / Treasurer | `LBW-73` | Ensures club retains permanent control after student handover. |
| DNS zone edit access (Registrar or Cloudflare/etc.) | Club / Domain Administrator | `LBW-73` | Required to add hosting records and Resend SPF/DKIM/DMARC records. |
| Staging & production hosting account access | Deployment Lead (`LBW-28`) | `LBW-28`, `LBW-73` | Required to attach custom domain, verify proxy behavior, and confirm TLS auto-renewal. |
| Persistent production DB & revocation store | Ahnaf / Backend Lead | `LBW-72`, `LBW-38`, `LBW-60` | Required so production auth, revocation, and data persist safely. |
| Resend dashboard access for domain verification | Club / Tech Lead | `LBW-60`, `LBW-61`, `LBW-73` | Required to generate and verify SPF/DKIM records for `EMAIL_FROM`. |
| Production smoke test & final handover sign-off | Asmad / Jinos | `LBW-74`, `LBW-81` | Blocked until `LBW-72` and `LBW-73` are verified live. |

---

## 10. Post-Release Custom-Domain Setup Checklist

### A. Pre-Cut-Over Preparation
- [ ] Club approves final domain extension and registers it under a club-owned account with 2FA and auto-renewal enabled.
- [ ] `LBW-28` (hosting & trusted proxy verified) and `LBW-72` (persistent production DB + admin account) are complete.
- [ ] Persistent shared session revocation store is wired (`isRevocationStoreAvailable() === true`).
- [ ] Canonical origin (`apex` vs. `www`) is chosen and agreed.
- [ ] If the chosen domain differs from `https://lionsclubbalangoda.org`, update `DEFAULT_SITE_URL` in `src/lib/seo.ts` and privacy contact references in `Docs/CMS-Admin/privacy-and-data-retention.md` via PR.
- [ ] Hosting environment variables updated (`NEXT_PUBLIC_APP_URL`, `NEXTAUTH_URL`, `APP_ENV`, `NEXT_PUBLIC_APP_ENV`, `TRUST_PROXY`, `TRUSTED_PROXY_HOPS`) and `npm run env:check` exits `0`.

### B. DNS Cut-Over & TLS Issuance
- [ ] Add hosting DNS records (`A`/`AAAA` or `ALIAS` for `@`, `CNAME` for `www`) using low TTL (`300s`).
- [ ] Confirm public DNS propagation from multiple resolvers (e.g., `dig +short <DOMAIN>` / `nslookup <DOMAIN>`).
- [ ] Attach `<DOMAIN>` and `www.<DOMAIN>` in the hosting dashboard and wait for managed TLS certificate issuance.
- [ ] Confirm managed certificate auto-renewal is enabled and expiry alerting is active.
- [ ] Add Resend SPF/DKIM/DMARC records and confirm domain shows **Verified** in Resend before switching `EMAIL_FROM`.

### C. Live HTTPS, Redirect, HSTS & Security Verification
- [ ] Verify HTTP-to-HTTPS redirect (`301`/`308`) on `/`, `/projects?category=HEALTHCARE`, `/admin/login`, and `/api/projects`.
- [ ] Verify single-hop canonical redirect between apex and `www`.
- [ ] Verify certificate chain, hostname SANs, expiry window, and TLS 1.2/1.3 only (`openssl s_client` commands in Section 5).
- [ ] Verify `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` is returned on HTTPS responses and omitted on HTTP responses.
- [ ] Confirm **all** subdomains serve valid HTTPS before considering HSTS preload list submission.
- [ ] Verify `lions_session_token` cookie has `Secure`, `HttpOnly`, and `SameSite=Lax` flags in browser DevTools on `/admin/login`.
- [ ] Verify CSRF checks accept same-origin `https://<CANONICAL_DOMAIN>` writes and reject cross-origin requests (`403`).
- [ ] Test one real transactional email (volunteer/inquiry alert or password reset) and confirm SPF/DKIM pass in mail headers.

### D. Evidence Recording & Handover
- [ ] Run `npm run smoke-test -- --base-url https://<CANONICAL_DOMAIN> --strict-https --json Docs/QA/evidence/lbw-73-https-smoke-evidence.json` and confirm `SMK-TLS-01` and `SMK-SEC-01` pass.
- [ ] Record final domain, deployed commit SHA, and TLS verification timestamp in `Docs/QA/production-smoke-test-and-rollback-plan.md` (Section 7).
- [ ] Raise DNS TTL back to normal production value once stable and notify the team (`LBW-74` / `LBW-81`).
