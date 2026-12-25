# CSV Export Contracts & Integration Handoff (LBW-63)

**Branch:** `Mohamed_Nafris`  
**Permissions:** Strictly `ADMIN`-only (`VOLUNTEERS:EXPORT`, `INQUIRIES:EXPORT` per `src/types/rbac.ts`).

---

## 1. Export Endpoints

| Endpoint | Permission | Purpose |
|---|---|---|
| `GET /api/admin/submissions/volunteers/export` | `VOLUNTEERS:EXPORT` (`ADMIN`) | Exports all matching `volunteer_applications` rows as CSV. |
| `GET /api/admin/submissions/inquiries/export` | `INQUIRIES:EXPORT` (`ADMIN`) | Exports all matching `general_inquiries` rows (LBW-52 schema) as CSV. Returns `503` if `general_inquiries` table is unavailable. |
| `GET /api/admin/submissions/export` | `VOLUNTEERS:EXPORT` (default) / `INQUIRIES:EXPORT` (`?dataset=inquiries` or `?type=inquiries`) | Backward-compatible endpoint delegating to the real DB-backed exporters. |

### Response Format & Security Headers
- `Content-Type: text/csv; charset=utf-8`
- `Content-Disposition: attachment; filename="lions_club_<dataset>_export_YYYY-MM-DD.csv"`
- `Cache-Control: no-store, no-cache, must-revalidate, private`
- `Pragma: no-cache`, `Expires: 0`, `X-Content-Type-Options: nosniff`
- Body starts with **UTF-8 BOM (`\uFEFF`)** and uses **CRLF (`\r\n`)** line endings for Excel & Google Sheets compatibility (including Sinhala and Tamil text).
- Returns a **header-only CSV** when 0 rows match.
- Hard safety ceiling: `MAX_CSV_EXPORT_ROWS = 10000` (all matching rows exported, ignoring UI pagination).

---

## 2. Query Parameters & Date-Range Boundaries (UTC)

### Volunteer Export Filters (`parseVolunteerFilterParams`)
- `status`: `NEW | REVIEWED | CONTACTED | ARCHIVED | PENDING | APPROVED | REJECTED | ALL`
- `areaOfInterest` (alias `category`): exact case-insensitive match (max 120 chars)
- `q` (alias `query`): substring search across `full_name`, `email`, `phone_number`, `area_of_interest`, `motivation_statement` (max 150 chars)
- `from` / `to`: `YYYY-MM-DD` or ISO-8601

### Inquiry Export Filters (`parseInquiryFilterParams`)
- `status`: `NEW | IN_PROGRESS | RESOLVED | SPAM | ALL`
- `type` (alias `inquiryType`): `GENERAL | SPONSORSHIP | PARTNERSHIP | DONATION | FEEDBACK | ALL`
- `q` (alias `query`): substring search across `sender_name`, `sender_email`, `organization_name`, `subject`, `message_content` (max 150 chars)
- `from` / `to`: `YYYY-MM-DD` or ISO-8601

### Date-Range Boundary & Timezone Semantics
- Date-only `from=YYYY-MM-DD` resolves to **`YYYY-MM-DDT00:00:00.000Z`** (inclusive UTC start of day).
- Date-only `to=YYYY-MM-DD` resolves to **`YYYY-MM-DDT23:59:59.999Z`** (inclusive UTC end of day).
- Full ISO-8601 timestamps (with timezone offsets or `Z`) are normalized to UTC via `Date.prototype.toISOString()`.
- If `from > to`, the endpoint returns `400 Bad Request`.

---

## 3. Handoff for Ahnaf's LBW-62 & Remaining Steps After LBW-52 Merges
1. **LBW-62 Admin Submissions UI:** Reuse `parseVolunteerFilterParams` (`src/lib/volunteers-repository.ts`) and `parseInquiryFilterParams` (`src/lib/inquiries-export-query.ts`), and point the Export CSV buttons directly to `/api/admin/submissions/volunteers/export?<activeFilters>` and `/api/admin/submissions/inquiries/export?<activeFilters>` (hide/disable buttons when user role is `EDITOR`).
2. **After Ifthiya's LBW-52 Merges:** Once `origin/ifthiya-lbw-52` merges `general_inquiries` into `src/lib/db.ts` (and reconciles `src/app/contact/page.tsx` with LBW-33), `/api/admin/submissions/inquiries/export` will automatically begin exporting live records without schema duplication.
