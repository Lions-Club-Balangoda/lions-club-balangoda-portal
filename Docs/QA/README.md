# Quality Assurance & Testing Framework

**Project:** Lions Club of Balangoda Web Portal & Content Management System  
**Course:** IS5109 Information Systems Project for Community  
**Team:** Group 14 (Sabaragamuwa University of Sri Lanka)  
**Client:** Lions Club of Balangoda (Lions Clubs International District 306)  
**Assigned QA Reviewer:** M.N.M Nafris (22FIS0545)  
**Author:** Ahmed Ahnaf (Branch: `ahmed_ahnaf`)  

---

## QA Framework Overview

This directory contains the complete Quality Assurance strategy, test case templates, bug severity classification, and test suites for the Lions Club of Balangoda Web Portal & CMS.

### Published Documentation

| Document | Purpose & Description |
|---|---|
| [test-strategy.md](test-strategy.md) | **Test Strategy Specification:** Defines the 4 test levels (Unit, API/Integration, E2E, Manual), tooling aligned with Next.js/React/Node, test case locations, and CI/CD quality gates. |
| [test-case-template.md](test-case-template.md) | **Standardized Test Case Template:** Reusable template for authoring manual and automated test specifications with field guidelines and concrete examples. |
| [bug-severity-scale.md](bug-severity-scale.md) | **Bug Severity Scale & Release Gate Policy:** Formal definitions of Critical (P1), High (P2), Medium (P3), and Low (P4) severities, detailing exactly what blocks release. |
| [projects-list-test-cases.md](projects-list-test-cases.md) | **Initial Test Cases (Projects List Slice):** 12 formal test specifications with execution verification for the Community Projects search and filtering vertical slice (`FR-02`). |
| [projects-search-test-cases.md](projects-search-test-cases.md) | **Keyword Search Test Cases (Sprint 2):** 17 formal test specifications with execution verification covering AC1–AC6 for the published projects search slice. |
| [password-and-secrets-specification.md](password-and-secrets-specification.md) | **Password Hashing & Secrets Management (SEC-04):** 27 formal test specifications verifying salted bcrypt hashing (work factor >= 10), server-side password policy, secret scanning, and `.env.example` governance. |
| [production-smoke-test-and-rollback-plan.md](production-smoke-test-and-rollback-plan.md) | **Production Smoke Tests & Rollback Plan (`LBW-74`):** Executable smoke checklist, recorded local baseline evidence, and deployment/database/config rollback procedures. |
| [performance-report-lbw68.md](performance-report-lbw68.md) | **Performance Report (`LBW-68` / `NFR-01`):** Homepage 4G benchmark, compression/caching config, and remediation plan. |
| [csrf-and-security-specification.md](csrf-and-security-specification.md) | **CSRF & Security Specification (SEC-01 / SEC-03 / SEC-05):** Security headers, origin checks, and middleware protections. |
| [lbw-66-cross-browser-test-report.md](lbw-66-cross-browser-test-report.md) | **Cross-Browser & Responsive QA Report (LBW-66):** Playwright responsive verification across `360px`, `768px`, `1280px`, and `1920px`. |

---

## Executing Automated Tests

All automated unit and integration tests are located in [`tests/`](../../tests/) and can be run using the standard npm test script:

```bash
# Run all automated test suites
npm test

# Run the projects-list vertical slice test directly
node --experimental-strip-types --test tests/projects-list.test.mjs

# Run automated smoke tests against a running local, staging, or production server
npm run smoke-test -- --base-url http://127.0.0.1:3005

# Run Playwright responsive browser tests (uses local Google Chrome channel)
npm run test:e2e
```

### Browser Compatibility Coverage (`LBW-66`)
- **Verified:** Local Google Chrome (`42/42` Playwright tests passing across `360px`, `768px`, `1280px`, and `1920px`).
- **Pending:** Playwright Chromium/Firefox/WebKit binaries, actual Safari, actual Microsoft Edge, and physical mobile/tablet devices (see [lbw-66-cross-browser-test-report.md](lbw-66-cross-browser-test-report.md)).

