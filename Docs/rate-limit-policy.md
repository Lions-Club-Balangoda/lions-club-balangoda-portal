# Public Form Rate-Limit Policy & Abuse Protection (LBW-53)

**Scope:** Public intake endpoints (`POST /api/volunteer` and upcoming `POST /api/inquiries` under LBW-52).  
**Implementation:** `src/lib/security/form-abuse-protection.ts` & `src/components/forms/HoneypotField.tsx`

---

## 1. Rate-Limit Thresholds & Rationale

| Parameter | Default Value | Environment Variable | Rationale |
|---|---|---|---|
| Max requests per window | `5` | `RATE_LIMIT_MAX_REQUESTS` | Allows legitimate retries/corrections or multiple family members while blocking automated burst spam. |
| Window duration | `900000` ms (15 min) | `RATE_LIMIT_WINDOW_MS` | Balances short-term cooldown against prolonged lockout for genuine community applicants. |
| Max in-memory entries | `10000` | `RATE_LIMIT_MAX_ENTRIES` | Caps memory growth; expired entries are pruned first and oldest entries are evicted if capacity is reached. |

### Shared-Network Limitations
Per-IP rate limiting treats all users behind a single public IPv4 address (e.g., mobile carrier CGNAT, school computer labs, community centres, or multi-member households in Balangoda) as one bucket. Setting the initial threshold to **5 requests per 15 minutes** reduces false positives on shared networks while still bounding automated floods.

---

## 2. Reverse-Proxy Trust & Deployment Requirements

- **No Blind Header Trust:** `X-Forwarded-For` and `X-Real-IP` are **ignored** unless `TRUST_PROXY=true` is explicitly configured in the server environment. Platform flags (such as `VERCEL=1`) do **not** automatically enable header trust.
- **Trusted Hops:** When `TRUST_PROXY=true`, `TRUSTED_PROXY_HOPS` (default `1`) selects the client IP from the right-hand side of `X-Forwarded-For` (`chain[chain.length - hops]`), preventing client-side header spoofing on the left-hand side.
- **Missing IP Resolution (Deployment Blocker):** In `NODE_ENV=production`, if `TRUST_PROXY` is not configured and no trusted client IP can be resolved, the limiter does **not** collapse all production users into a single shared `"unidentified"` bucket. Instead, it logs an `IP_RESOLUTION_UNAVAILABLE` security warning and allows the request to proceed to honeypot, validation, and duplicate-email checks. **Production deployments behind a reverse proxy or CDN must explicitly set `TRUST_PROXY=true` and `TRUSTED_PROXY_HOPS` after verifying proxy header stripping.**
- **In-Memory Store Scope:** The current in-memory `Map` store is suitable for local development and single-instance persistent Node.js deployments. **Multi-instance or serverless deployments** require a shared external store (e.g., Redis/Upstash) to enforce consistent cross-instance limits; no external service is introduced in this task.

---

## 3. Security Logging & Privacy (SEC-01)

- Security events (`HONEYPOT_TRIGGERED`, `RATE_LIMIT_EXCEEDED`, `IP_RESOLUTION_UNAVAILABLE`) are logged as structured JSON without raw IP addresses, ordinary SHA-256 IP hashes (which are enumerable over IPv4), submission personal data (name, email, phone, message), or secrets.
- Optional correlation tagging can be enabled by setting `RATE_LIMIT_LOG_HMAC_KEY` (uses keyed HMAC-SHA256 truncated to 16 hex chars).

---

## 4. CAPTCHA Decision Record

**Decision:** **Deferred / Not Added** in LBW-53.  
**Rationale:** Combining an accessible off-screen honeypot (`HoneypotField`), bounded per-IP rate limiting, and existing 5-minute duplicate-email checks provides layered abuse protection without introducing third-party script dependencies, accessibility barriers, or user friction. CAPTCHA (e.g., Cloudflare Turnstile) will only be added if production telemetry demonstrates automated bypasses and the team agrees.

---

## 5. Integration Guide for LBW-52 Inquiry Form & `/api/inquiries`

1. **Client Form:** Import `<HoneypotField value={website} onChange={setWebsite} id="inquiry-website" />` from `src/components/forms/HoneypotField.tsx` and include `website` in the `POST /api/inquiries` JSON body.
2. **API Route (`src/app/api/inquiries/route.ts`):** Call `evaluateFormAbuseProtection(request, body, { endpoint: '/api/inquiries', neutralSuccessResponse: { status: 201, body: { success: true, message: '...', inquiryId: ... } } })` before validation and database persistence.
