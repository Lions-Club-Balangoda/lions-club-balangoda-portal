# Submission Email Notifications Runbook

This runbook documents the automated email notification flow for public volunteer registrations (`POST /api/volunteer`) and general/sponsorship inquiries (`POST /api/inquiries`).

## Architecture Overview

1. **Persistence First**: Both `POST /api/volunteer` and `POST /api/inquiries` validate input, check rate limits/duplicates, and persist the submission to the database **before** dispatching any email.
2. **Notification Dispatcher** (`src/lib/submission-notifications.ts`):
   - `notifyNewVolunteerSubmission(...)`
   - `notifyNewInquirySubmission(...)`
3. **Transactional Email Transport** (`src/lib/email.ts`):
   - Uses the Resend HTTPS API (`https://api.resend.com/emails`) via `sendTransactionalEmail()`.
   - Never throws on missing credentials or provider errors; returns `{ sent: false, error }`.

## Environment Variables

Configure these server-only variables in your deployment environment (and `.env.local` for local testing):

| Variable | Required | Default / Fallback | Purpose |
| --- | --- | --- | --- |
| `RESEND_API_KEY` | Yes (for live delivery) | None (triggers log-only fallback) | Resend API key (`re_...`) used by `src/lib/email.ts`. |
| `EMAIL_FROM` | Recommended | `Lions Club of Balangoda <onboarding@resend.dev>` | Verified sender identity shown in outgoing emails. |
| `ADMIN_NOTIFICATION_EMAIL` | Recommended | `CLUB_CONTACT_INFO.email` (`lionsbalangoda@gmail.com`) | Club officer inbox that receives new submission alerts. |
| `ENABLE_SUBMISSION_ACKNOWLEDGEMENT` | Optional | Enabled (`true`) | Set to `'false'` to disable confirmation emails to the submitter. |

## Security & Content Guarantees

- **No Secrets in Emails or Logs**: API keys, database URLs, and session secrets are never included in email bodies, subjects, or fallback log entries.
- **XSS / HTML Injection Protection**: All user-supplied fields (`fullName`, `email`, `phone`, `subject`, `message`, `skills`, `availability`, `organization`, `sponsorshipTier`, etc.) are escaped with `escapeHtml()` before interpolation into HTML email templates.
- **Header Injection Protection**: Email subjects and display names strip CR (`\r`), LF (`\n`), and control characters via `sanitizeEmailHeaderText()`.
- **Non-Blocking Failure Handling**: If `sendTransactionalEmail()` fails or throws, the error is caught, logged safely (without PII or secrets), and the API still returns `201 Created` because the submission is already stored.

## Log-Only Fallback Behavior (Unconfigured / Local / Offline)

When `RESEND_API_KEY` is missing or still set to a placeholder value:

1. `sendTransactionalEmail()` skips any network call and returns `{ sent: false, error: 'Email service is not configured.' }`.
2. `src/lib/submission-notifications.ts` logs a structured warning via `console.warn` containing:
   - Event type (`volunteer` or `inquiry`)
   - Audience (`club` or `acknowledgement`)
   - Submission ID (`applicationId` or `inquiryId`)
   - Reason (provider error message, without PII or secrets)
3. The submission remains persisted in SQLite/Supabase and the endpoint returns HTTP `201`.

## Staging Verification Procedure

1. Set `RESEND_API_KEY`, `EMAIL_FROM` (verified domain in Resend), `ADMIN_NOTIFICATION_EMAIL`, and optionally `ENABLE_SUBMISSION_ACKNOWLEDGEMENT=true` in staging environment variables.
2. Submit a test volunteer registration via `/volunteer` (or `POST /api/volunteer`) and a test inquiry via `/contact` (or `POST /api/inquiries`).
3. Confirm:
   - Both endpoints return `201 Created` and records appear in `/admin/volunteers` and `/admin/inquiries`.
   - The club inbox receives escaped HTML + plain-text notification emails with the submitter's details and contact email.
   - Unless `ENABLE_SUBMISSION_ACKNOWLEDGEMENT=false`, the submitter receives an acknowledgement email without internal/secret data.
   - Resend Dashboard -> Logs shows `200` delivery status for the dispatched emails.
4. If Resend credentials are unavailable in an environment, verify the log-only fallback warning appears in server logs while the submission still succeeds with `201`.
