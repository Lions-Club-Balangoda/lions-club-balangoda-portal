# Club Officer Training Session Pack (`LBW-79`)

**Project:** Lions Club of Balangoda Web Portal & Content Management System  
**Jira Issue:** `LBW-79` (EPIC 10 – Deployment, Documentation, Training, and Handover)  
**Priority:** Highest | **Story Points:** 2 | **Facilitators:** All Group 14 Members (Lead: M.P Asmad Sahee)  
**Dependencies:** `LBW-14` (Done), `LBW-77` (Administrator & User Manual), Production-like staging/live environment  
**Status:** Ready for live manual delivery with club officers

---

## 1. Session Details & Prerequisites

| Field | Details |
|---|---|
| **Format** | Hands-on live walkthrough (On-site or Online screen share) |
| **Target Duration** | 60–75 minutes |
| **Attendees** | Club President, Secretary, Treasurer, and designated CMS Editors |
| **Environment URL** | `https://<staging-or-production-domain>` *(no `[DEV-TEST]` data)* |
| **Companion Document** | Administrator & User Manual (`LBW-77`) + [Privacy & Data Retention Procedure](privacy-and-data-retention.md) |

### Facilitator Pre-Session Checklist
- [ ] Staging/production URL is reachable over HTTPS and passes `npm run smoke-test`.
- [ ] Each attending officer has their own CMS account (`ADMIN` or `EDITOR`) and understands how to change their initial password.
- [ ] Sample draft project and draft news item are prepared for live practice (to be removed or unpublished after training).
- [ ] Printed or shared digital copies of this pack and the user manual (`LBW-77`) are ready.

---

## 2. Timed Hands-On Agenda

| Time | Segment | Owner | Key Topics |
|---|---|---|---|
| `00–05 min` | Welcome & Goals | All | Portal overview, public site vs. Admin CMS, `ADMIN` vs. `EDITOR` roles |
| `05–15 min` | Login & Navigation | Facilitator | Signing in (`/admin/login`), dashboard overview, mobile drawer, signing out securely |
| `15–30 min` | Projects CMS | Officer (Hands-on) | Create draft project, format narrative using the WYSIWYG Rich-Text Editor (`LBW-82`), add impact metrics/cover image, save draft, publish, verify on `/projects` |
| `30–40 min` | News & Announcements | Officer (Hands-on) | Create news item/announcement, use headings/lists/links safely, pin/set expiry, publish, verify on `/news`, unpublish practice item |
| `40–50 min` | Executive Board Directory | Officer (Hands-on) | Navigate board terms, add/edit an officer entry, verify Lionistic year filter on `/board` |
| `50–60 min` | Submissions, CSV & Privacy | Officer (Hands-on) | Review volunteer/inquiry submissions, export RFC 4180 CSV (`ADMIN` only), review consent fields & data removal procedure (`LBW-64`) |
| `60–75 min` | Q&A & Feedback | All | Officer questions, confidence check, collect attendance & feedback below |

---

## 3. Core Task Verification Checklist (`LBW-79` AC)

At least **one club officer** must independently complete each core task live during the session:

| # | Core CMS Task | Role Required | Completed Live By | Result |
|---:|---|:---:|---|:---:|
| 1 | Log in at `/admin/login` and inspect the dashboard | `ADMIN` / `EDITOR` | *TBD* | `[ ] Pass` |
| 2 | Create, format (WYSIWYG editor), and publish a project; verify on `/projects` | `ADMIN` / `EDITOR` | *TBD* | `[ ] Pass` |
| 3 | Create, format, and publish a news/announcement item; verify on `/news` | `ADMIN` / `EDITOR` | *TBD* | `[ ] Pass` |
| 4 | Unpublish or return a draft item so it is hidden from public pages | `ADMIN` / `EDITOR` | *TBD* | `[ ] Pass` |
| 5 | Update/add an executive board member record and verify on `/board` | `ADMIN` | *TBD* | `[ ] Pass` |
| 6 | Review volunteer/inquiry submissions & export CSV file | `ADMIN` | *TBD* | `[ ] Pass` |
| 7 | Explain how to handle a personal data removal request (`LBW-64`) | `ADMIN` | *TBD* | `[ ] Pass` |
| 8 | Log out cleanly and confirm protected `/admin` redirects to login | `ADMIN` / `EDITOR` | *TBD* | `[ ] Pass` |

---

## 4. Attendance Record

| # | Officer Name | Club Designation | CMS Role | Attended (Yes/No) | Signature / Confirmation |
|---:|---|---|:---:|:---:|---|
| 1 | | Club President | `ADMIN` | | |
| 2 | | Club Secretary | `ADMIN` | | |
| 3 | | Club Treasurer | `ADMIN` / `EDITOR` | | |
| 4 | | | `EDITOR` | | |
| 5 | | | `EDITOR` | | |

**Session Date:** `____ / ____ / 2026` · **Location / Meeting Link:** `_______________________`

---

## 5. Officer Feedback & Follow-Up Log

### Quick Confidence Survey (1 = Needs Help, 5 = Very Confident)

| Area | Rating (1–5) | Notes |
|---|:---:|---|
| Logging in & navigating the CMS dashboard | | |
| Creating & publishing projects with the rich-text editor | | |
| Creating & publishing news/announcements | | |
| Updating the executive board directory | | |
| Reviewing & exporting submissions (CSV) safely | | |
| Understanding privacy & data removal requests | | |

### Follow-Up Questions & Action Items

| # | Question / Feedback Raised | Owner | Target Resolution Date | Status |
|---:|---|---|---|:---:|
| 1 | | | | Open |
| 2 | | | | Open |
| 3 | | | | Open |

---

## 6. Post-Session Completion Record

Once the live session finishes:
- [ ] Attach completed attendance table and feedback summary to `LBW-79` and link in `LBW-81` (Final Handover).
- [ ] Delete/archive any practice draft records created during the walkthrough.
- [ ] Confirm club custodians have secure access to passwords, domain, hosting, database, Cloudinary, and email accounts (`LBW-81`).
