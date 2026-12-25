# Privacy Notice, Consent & Data Retention Procedure (`LBW-64`)

**Project:** Lions Club of Balangoda Web Portal & Content Management System  
**Jira Issue:** `LBW-64` (EPIC 8 – Volunteer and Inquiry Management)  
**Security Standard:** `SEC-01` (Privacy & Data Protection)  
**Reviewer:** M.J.A Jinos  
**Wording Approval Status:** **DRAFT — PENDING CONFIRMATION BY CLUB CONTACT OFFICER**

> **Important:** The notice wording and retention periods below are implemented as `2026-12-draft-v1` (`PRIVACY_NOTICE_APPROVED = false` in [`src/lib/privacy.ts`](../../src/lib/privacy.ts)). Once the Club Secretary / President confirms the final wording and retention duration, update `src/lib/privacy.ts`, set `PRIVACY_NOTICE_APPROVED = true`, increment `PRIVACY_NOTICE_VERSION`, and record the sign-off date in Section 5 below.

---

## 1. Public Form Privacy Notice (Draft for Club Review)

Rendered via the shared [`PrivacyConsentField`](../../src/components/forms/PrivacyConsentField.tsx) component on public forms:

| Section | Volunteer Form (`/volunteer`) | General Inquiry Form (`/contact`, pending `LBW-52` merge) |
|---|---|---|
| **What we collect** | Full name, email address, phone number, selected area of service interest, and optional motivation/skills message. | Name, email address, optional phone number or organization name, inquiry category, subject, and message. |
| **Why** | To review your volunteer application and contact you about upcoming Lions Club of Balangoda community service activities. | To respond to your inquiry, sponsorship request, partnership proposal, or feedback. |
| **Who can see it** | Only authorized Lions Club of Balangoda administrators through the secured CMS portal. Personal details are never sold or published. | Same — restricted strictly to authorized club administrators via the CMS. |
| **Proposed retention** | Up to **24 months** after last contact or completion of volunteering interest *(pending club confirmation)*. | Up to **12 months** after resolution *(pending club confirmation)*. |
| **Removal requests** | Email `secretary@lionsclubbalangoda.org` at any time to request access, correction, or deletion. | Same (`secretary@lionsclubbalangoda.org`). |

### Required Consent Storage Fields

Every valid submission stores explicit proof of consent alongside the record (both SQLite runtime and PostgreSQL/Supabase migration [`002_privacy_consent_columns.sql`](../../database/migrations/002_privacy_consent_columns.sql)):

- `privacy_consent`: `BOOLEAN` (`true` / `1` required; server rejects missing/`false` with HTTP `400`).
- `privacy_consent_at`: `TIMESTAMPTZ` / ISO-8601 UTC timestamp when consent was recorded.
- `privacy_notice_version`: `VARCHAR(50)` (e.g. `2026-12-draft-v1`) so admins know which wording the submitter accepted.

---

## 2. Recommended Data Retention Schedule (For Club Administrators)

| Record Category | Proposed Retention Period | Trigger to Review / Purge |
|---|---|---|
| Volunteer applications (`PENDING`, `REVIEWED`, `INTERVIEWED`, `ACCEPTED`) | **24 months** from submission or last active contact | Quarterly CMS review |
| Volunteer applications (`REJECTED`) | **6 months** from decision date | Quarterly CMS review |
| General inquiries (`NEW`, `IN_PROGRESS`) | Until resolved | Monthly CMS review |
| General inquiries (`RESOLVED`) | **12 months** from resolution date | Quarterly CMS review |
| Spam / invalid submissions (`SPAM`) | **30 days** | Monthly cleanup |
| Exported CSV files (`LBW-63`) | **30 days** after committee use; store encrypted/access-controlled, never email unencrypted to public lists | After committee meeting |

*(Adjust durations once confirmed by the Lions Club of Balangoda committee.)*

---

## 3. Administrator Procedure: Access, Correction & Removal Requests

When a member of the public contacts `secretary@lionsclubbalangoda.org` (or a club officer directly) requesting access, correction, or deletion of their submitted personal data:

1. **Log & Acknowledge (Within 3 business days):**
   - Verify the request came from the same email address used in the submission (or confirm identity through a known club officer). Never disclose data to an unverified third party.
   - Reply confirming the request was received and give an expected completion date (**within 14 calendar days**).
2. **Locate All Copies:**
   - Check `volunteer_applications` and `general_inquiries` for matching email address (case-insensitive).
   - Check any recently downloaded CSV exports (`LBW-63`) held by officers.
   - Check club email inbox threads containing notification copies (once `LBW-61` is active).
3. **Execute Correction or Permanent Deletion:**
   - **Correction:** Update only the requested fields using parameterized SQL or the CMS UI (`LBW-62` when available).
   - **Deletion (SQLite local runtime or PostgreSQL/Supabase):** Use parameterized queries (`$1` / `?`) inside a database client:
     ```sql
     -- PostgreSQL / Supabase (always inspect SELECT first before DELETE!)
     SELECT application_id, submitted_at FROM volunteer_applications WHERE LOWER(email) = LOWER($1);
     DELETE FROM volunteer_applications WHERE LOWER(email) = LOWER($1);

     SELECT inquiry_id, submitted_at FROM general_inquiries WHERE LOWER(sender_email) = LOWER($1);
     DELETE FROM general_inquiries WHERE LOWER(sender_email) = LOWER($1);
     ```
   - Remove the matching row from any retained CSV export files or delete expired CSV copies completely.
4. **Keep Minimal Audit Proof (No Personal Data):**
   - Record only: request date, completion date, record count removed (e.g., `1 volunteer row`), and initials of the handling administrator — **do not store the requester's deleted name, phone, or email in the audit note**.
5. **Confirm Completion:**
   - Send a short confirmation email to the requester stating their data has been corrected or removed. (Backups rotate out according to the weekly/provider backup retention window.)

---

## 4. Wiring `PrivacyConsentField` into the General Inquiry Form (`LBW-52`)

`src/components/forms/InquiryForm.tsx` and `src/app/api/inquiries/route.ts` currently live on unmerged teammate branch `origin/ifthiya-lbw-52`. Once `LBW-52` merges into `Dev`, apply these exact 4 steps to complete both forms:

1. Import `<PrivacyConsentField idPrefix="inquiry" context="inquiry" ... />` in `src/components/forms/InquiryForm.tsx` and bind required `privacyConsent` state.
2. Call `validatePrivacyConsent(input.privacyConsent)` from `src/lib/privacy.ts` inside `src/lib/inquiries-validation.ts`.
3. Add `privacy_consent`, `privacy_consent_at`, `privacy_notice_version` to the `general_inquiries` SQLite table in `src/lib/db.ts` and `src/lib/inquiries-repository.ts`. (PostgreSQL/Supabase columns are already included in `002_privacy_consent_columns.sql`.)
4. Add inquiry consent test cases mirroring `tests/privacy-consent-lbw64.test.mjs`.

---

## 5. Club Contact Wording & Retention Sign-Off

| Field | Status |
|---|---|
| Club Representative Name | *Pending confirmation (e.g., Lion H.M. Bandara, Club Secretary)* |
| Confirmed Notice Version | `2026-12-draft-v1` *(Draft)* |
| Confirmed Retention Periods | Volunteer: *TBD (proposed 24 mo)* · Inquiry: *TBD (proposed 12 mo)* |
| Approval Date & Method | *Pending written/email confirmation* |
| Code Flag Updated (`PRIVACY_NOTICE_APPROVED = true`) | `[ ]` |
