# Verified Impact Statistics — Data Provenance & Seed Procedure (LBW-57)

**Status:** Active Procedure (No club-verified numerical statistics committed yet)  
**Target Table:** `impact_statistics` (`database/migrations/001_initial_schema.sql` & `src/lib/db.ts`)

---

## 1. Verification & Provenance Policy

To comply with **LBW-57 Acceptance Criteria 1 and 2**:

- Homepage statistics **must** represent audited or officer-signed figures supplied by the Lions Club of Balangoda.
- Existing sample numbers in `database/seeds/001_initial_seed.sql` (`15000`, `3500`, `2000`, `120`) and `src/data/club-pillars.ts` are **unverified placeholders** and must **never** be marked `is_verified = TRUE` / `1` without written club verification.
- Until verified records are supplied, the verified dataset remains empty and the homepage hides the impact counters section cleanly.

---

## 2. Required Fields for Each Verified Statistic

Every record loaded into `impact_statistics` must supply:

| Field | Requirement | Example Format |
|---|---|---|
| `metric_key` | Unique uppercase identifier (`VARCHAR(50)`) | `'BENEFICIARIES_SERVED'` |
| `label` | Clear human-readable label (`VARCHAR(100)`) | `'Beneficiaries Served'` |
| `metric_value` | Exact non-negative integer (`INTEGER >= 0`) | Verified integer from club ledger |
| `prefix` | Optional unit/qualifier prefix (`<= 10` chars, or `NULL`) | `'>'`, `'~'`, or `NULL` |
| `suffix` | Optional unit/qualifier suffix (`<= 10` chars, or `NULL`) | `'+'`, `' km'`, or `NULL` |
| `reporting_period` | Documented period covered (or explicit cumulative timeframe) | `'2021–2026'` or `'FY 2025/2026'` |
| `source_reference` | **Required** non-empty pointer to club source + signer | `'Club Annual Service Ledger 2025/2026 (Signed by Lion Secretary H.M. Bandara, 2026-11-10)'` |
| `icon_name` | Optional supported UI icon key | `'Users'`, `'Eye'`, `'TreePine'`, `'HeartHandshake'` |
| `display_order` | Non-negative integer controlling sort order | `1`, `2`, `3`, `4` |
| `is_active` | Explicit public visibility toggle (`TRUE` / `1`) | `TRUE` (`1`) |
| `is_verified` | Explicit officer verification gate (`TRUE` / `1`; defaults `FALSE`/`0`) | `TRUE` (`1`) |

---

## 3. Agreed Ingestion / Migration Procedure

1. **Collect Signed Source Record:** Obtain written confirmation (club annual report, District 306 MyLCI service summary, or signed secretariat sheet) specifying exact labels, integer counts, affixes, and reporting period.
2. **Validate Formatting & Affixes:** Confirm numbers are non-negative integers, suffixes do not invent `'+'` unless verified (e.g., an exact count of `42` has `suffix = NULL`), and prefix/suffix are non-contradictory.
3. **Update Handover Ledger:** Record the delivered dataset and verification owner in `Docs/club-data-handover-tracker.md`.
4. **Author Idempotent Verified Seed Migration:** Once PostgreSQL/MySQL schema alignment adds `is_verified`, `source_reference`, and `reporting_period` (approved by database owner Asmad), add an idempotent migration/seed script using `ON CONFLICT (metric_key) DO UPDATE` **strictly excluding** placeholder numbers:

```sql
-- Template only — populate exclusively with club-signed values
INSERT INTO impact_statistics (
  stat_id,
  metric_key,
  label,
  metric_value,
  prefix,
  suffix,
  icon_name,
  display_order,
  is_active,
  is_verified,
  source_reference,
  reporting_period
) VALUES (
  '<uuid>',
  '<METRIC_KEY>',
  '<Verified Label>',
  0,          -- Replace with exact club-verified non-negative integer
  NULL,       -- Optional prefix only if club-confirmed
  NULL,       -- Optional suffix only if club-confirmed
  '<Icon>',
  1,
  TRUE,
  TRUE,
  '<Signed Club Document & Officer Name, Date>',
  '<Reporting Period>'
)
ON CONFLICT (metric_key) DO UPDATE SET
  label = EXCLUDED.label,
  metric_value = EXCLUDED.metric_value,
  prefix = EXCLUDED.prefix,
  suffix = EXCLUDED.suffix,
  icon_name = EXCLUDED.icon_name,
  display_order = EXCLUDED.display_order,
  is_active = EXCLUDED.is_active,
  is_verified = EXCLUDED.is_verified,
  source_reference = EXCLUDED.source_reference,
  reporting_period = EXCLUDED.reporting_period;
```
