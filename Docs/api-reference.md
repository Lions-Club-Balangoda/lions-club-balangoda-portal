# API Reference (LBW-78)

All active API endpoints are Next.js App Router route handlers under `src/app/api/`.  
State-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) are subject to global CSRF origin/Sec-Fetch-Site validation in `src/middleware.ts`.

---

## 1. Public & Intake Endpoints

### `GET /api/projects`
- **Purpose:** List published community projects with optional category, year, and keyword filters.
- **Auth / RBAC:** Public (no auth).
- **Query Params:** `category` (`HEALTHCARE | EDUCATION | ENVIRONMENT | POVERTY_RELIEF | ALL`), `year`, `q` (search keyword).
- **Responses:** `200 OK` `{ success: true, data: Project[] }` (strictly `status = 'PUBLISHED'`).

### `GET /api/projects/[slug]`
- **Purpose:** Retrieve a single published project by slug, including `impactMetrics` and ordered `gallery` (`ProjectGalleryImage[]`).
- **Auth / RBAC:** Public (no auth).
- **Responses:** `200 OK` `{ success: true, data: Project }`, `400` invalid slug, `404` not found / unpublished.

### `GET /api/news`
- **Purpose:** List active published news and announcements.
- **Auth / RBAC:** Public (no auth).
- **Query Params:** `type`, `q`.
- **Responses:** `200 OK` `{ success: true, data: NewsItem[] }`.

### `GET /api/news/[slug]`
- **Purpose:** Retrieve a single published news/announcement item by slug.
- **Auth / RBAC:** Public (no auth).
- **Responses:** `200 OK` `{ success: true, data: NewsItem }`, `400` invalid slug, `404` not found / unpublished.

### `POST /api/volunteer` (`GET` returns `405`)
- **Purpose:** Submit a public volunteer registration (`LBW-53` abuse protection + `volunteer_applications` persistence).
- **Auth / RBAC:** Public (no auth).
- **Rate Limiting:** `evaluateFormAbuseProtection()` — default `5` requests per `15` minutes per trusted IP (`429` with `Retry-After` on limit).
- **Request Body (synthetic):**
  ```json
  {
    "fullName": "Kasun Perera",
    "email": "kasun@example.test",
    "phoneNumber": "+94 77 000 0000",
    "areaOfInterest": "Healthcare",
    "motivationStatement": "Interested in community health camps.",
    "website": ""
  }
  ```
- **Validation & Responses:**
  - Honeypot (`website` non-empty): `201 Created` neutral success response without DB write.
  - Valid submission: `201 Created` `{ success: true, applicationId, message }`.
  - Validation error: `400 Bad Request` `{ success: false, errors }`.
  - Rate limit exceeded: `429 Too Many Requests`.
  - Server error: `500 Internal Server Error`.

---

## 2. Authentication & Password Recovery Endpoints

### `POST /api/admin/auth/login` & `POST /api/auth/login`
- **Purpose:** Authenticate administrator/editor and set `lions_session_token` `HttpOnly` cookie (`SameSite=Lax`, `Secure` in staging/prod).
- **Rate Limiting:** Shared `reserveLoginAttempt()` policy (`LOGIN_RATE_LIMIT_MAX_ATTEMPTS`, default `5` per `15` min per account + trusted IP) checked before bcrypt verification (`429` on limit).
- **Request Body:** `{ "email": "admin@example.test", "password": "<credential>" }` (or `username` on `/api/auth/login`).
- **Responses:**
  - `200 OK` `{ success: true, user }` (`/api/auth/login` also returns `token`).
  - `401 Unauthorized` generic error message (identical for nonexistent, disabled, or wrong password).
  - `429 Too Many Requests` when throttled.
  - `503 Service Unavailable` in staging/prod if persistent shared revocation store is unavailable.

### `POST /api/admin/auth/logout` & `POST /api/auth/logout`
- **Purpose:** Revoke current session token server-side (`revokeSessionToken()`) and clear `lions_session_token` cookie.
- **Responses:** `200 OK` `{ success: true, message }`.

### `GET /api/auth/me`
- **Purpose:** Return currently authenticated user profile from session token.
- **Auth / RBAC:** Authenticated session (`ADMIN` or `EDITOR`).
- **Responses:** `200 OK` `{ success: true, user }`, `401 Unauthorized`.

### `POST /api/admin/auth/forgot-password`
- **Purpose:** Request a single-use, 30-minute password reset link via Resend (`LBW-60`).
- **Rate Limiting:** Throttled via `reserveLoginAttempt()` (`429` on limit).
- **Request Body:** `{ "email": "officer@example.test" }`.
- **Responses:** `200 OK` generic confirmation message regardless of account existence/status (`Cache-Control: no-store`), `400` malformed email, `429` throttled.

### `POST /api/admin/auth/reset-password`
- **Purpose:** Validate reset token, enforce password policy (`8–72` chars), update bcrypt hash atomically, consume token, and revoke all user sessions (`revokeAllUserSessions()`).
- **Rate Limiting:** Throttled (`429` on limit).
- **Request Body:** `{ "token": "<reset-token>", "newPassword": "<new-password>" }`.
- **Responses:** `200 OK`, `400` invalid/expired/used token or policy violation, `429` throttled, `503` if persistent shared revocation store is unavailable in staging/prod.

---

## 3. Admin CMS Endpoints

### Projects (`/api/admin/projects` & `/api/admin/projects/[id]`)
- `GET /api/admin/projects` — Auth: `ADMIN` or `EDITOR`. Returns all projects (`200`).
- `POST /api/admin/projects` — Auth: `ADMIN` or `EDITOR`. Validates title, slug, category, summary, description, status, `coverImageUrl`/`coverAssetId`, `impactMetrics`, and `gallery` (`ProjectGalleryImage[]`). Returns `201`, `400` (validation/duplicate slug), `401`.
- `GET /api/admin/projects/[id]` — Auth: `ADMIN` or `EDITOR`. Returns `200` or `404`.
- `PUT /api/admin/projects/[id]` — Auth: `ADMIN` or `EDITOR`. Updates project & syncs `project_gallery` (`200`, `400`, `401`, `404`).
- `DELETE /api/admin/projects/[id]` — Auth: **`ADMIN` only**. Permanently deletes project (`200`, `404`).

### News (`/api/admin/news` & `/api/admin/news/[id]`)
- `GET /api/admin/news` — Auth: `ADMIN` or `EDITOR`. Returns all news items (`200`).
- `POST /api/admin/news` — Auth: `ADMIN` or `EDITOR`. Creates sanitized news item (`201`, `400`).
- `GET /api/admin/news/[id]` — Auth: `ADMIN` or `EDITOR`. Returns `200` or `404`.
- `PUT /api/admin/news/[id]` — Auth: `ADMIN` or `EDITOR`. Updates news item (`200`, `400`, `404`).
- `DELETE /api/admin/news/[id]` — Auth: **`ADMIN` only**. Permanently deletes news item (`200`, `404`).

### Media (`/api/media/upload` & `/api/media/[assetId]`)
- `POST /api/media/upload` — Auth: `ADMIN` or `EDITOR`. `multipart/form-data` (`file`, optional `folder`, `altText`). Validates image type & size (`<= 5 MB`), uploads to Cloudinary, persists to `media_assets` (rolls back Cloudinary on DB failure). Returns `201`, `400`, `413`, `415`, `500`.
- `DELETE /api/media/[assetId]` — Auth: **`ADMIN` only**. Checks cross-entity references (`projects`, `project_gallery`, `news_announcements`, `executive_members`); returns `409 Conflict` if still referenced, `502` on Cloudinary failure, `404` if missing, `200` on success.

### Users (`/api/admin/users`)
- `GET /api/admin/users` — Auth: **`ADMIN` only**. Lists CMS users without `password_hash` (`200`).
- `POST /api/admin/users` — Auth: **`ADMIN` only**. Creates new `ADMIN` or `EDITOR` account (`201`, `400`).

### Submissions & CSV Exports (`/api/admin/submissions/...`)
- `GET /api/admin/submissions/volunteers` — Auth: `VOLUNTEERS:READ` (`ADMIN` or `EDITOR`). Lists volunteer submissions (`200`).
- `GET /api/admin/submissions/volunteers/export` — Auth: `VOLUNTEERS:EXPORT` (**`ADMIN` only**). Exports matching rows as UTF-8 BOM + CRLF CSV with formula-injection neutralization (`200`, `400`, `413` if > `10,000` rows, `500`).
- `GET /api/admin/submissions/inquiries/export` — Auth: `INQUIRIES:EXPORT` (**`ADMIN` only**). Exports matching `general_inquiries` rows as CSV (`200`, `400`, `413`, `503` if `general_inquiries` table is unavailable).
- `GET /api/admin/submissions/export` — Backward-compatible export delegating to volunteer or inquiry exporter (`?dataset=inquiries` enforces `INQUIRIES:EXPORT`).

---

## 4. Pending Teammate Integrations
- **LBW-52 (`POST /api/inquiries` & `general_inquiries`):** Pending merge from `origin/ifthiya-lbw-52`. `/api/admin/submissions/inquiries/export` returns `503` until `general_inquiries` is merged.
- **LBW-61 (Automated Intake Notification Emails):** Pending teammate implementation.
- **LBW-62 (Admin Submissions Management UI):** Pending teammate implementation; export handoff is documented in [Docs/csv-export-handoff.md](csv-export-handoff.md).
