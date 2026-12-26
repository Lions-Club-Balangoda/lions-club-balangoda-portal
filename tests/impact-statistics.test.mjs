/**
 * tests/impact-statistics.test.mjs
 * Automated Test Suite for LBW-57 Phase 1 — Schema, Provenance & Verified Statistics Repository
 *
 * Strictly uses isolated in-memory SQLite databases and clearly marked synthetic fixtures.
 */

import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { createTestDatabase, initSchema } from '../src/lib/db.ts';
import {
  formatImpactStatisticValue,
  hasContradictoryAffixes,
  normalizeStatisticAffix,
} from '../src/lib/impact-statistics-format.ts';
import {
  ImpactStatisticDuplicateKeyError,
  ImpactStatisticNotFoundError,
  createImpactStatistic,
  deleteImpactStatistic,
  getAllImpactStatisticsForAdmin,
  getImpactStatisticById,
  getVerifiedImpactStatistics,
  reorderImpactStatistics,
  setImpactStatisticsDatabase,
  updateImpactStatistic,
} from '../src/lib/impact-statistics-repository.ts';
import {
  validateImpactStatisticCreateInput,
  validateImpactStatisticReorderInput,
  validateImpactStatisticUpdateInput,
} from '../src/lib/impact-statistics-validation.ts';
import { createSessionToken } from '../src/lib/auth/session.ts';
import {
  GET as adminListGET,
  POST as adminCreatePOST,
} from '../src/app/api/admin/impact-statistics/route.ts';
import {
  GET as adminItemGET,
  PUT as adminItemPUT,
  PATCH as adminItemPATCH,
  DELETE as adminItemDELETE,
} from '../src/app/api/admin/impact-statistics/[id]/route.ts';
import { POST as adminReorderPOST } from '../src/app/api/admin/impact-statistics/reorder/route.ts';
import {
  getCounterTypographyClass,
  resolveImpactIconEmoji,
} from '../src/lib/impact-statistics-display.ts';
import {
  interpolateCounterValue,
  shouldAnimateCounter,
  runCounterAnimation,
} from '../src/lib/impact-counter-animation.ts';
import { SERVICE_PILLARS } from '../src/data/club-pillars.ts';

function insertStatRow(
  db,
  {
    statId,
    metricKey,
    label = '[SYNTHETIC-TEST] Verified Metric',
    metricValue = 100,
    prefix = null,
    suffix = null,
    iconName = 'Users',
    displayOrder = 1,
    isActive = 1,
    isVerified = 1,
    sourceReference = '[SYNTHETIC-TEST] Verified Club Ledger Ref #1',
    reportingPeriod = 'FY 2025/2026',
    updatedBy = null,
  }
) {
  db.prepare(
    `
    INSERT INTO impact_statistics (
      stat_id, metric_key, label, metric_value, prefix, suffix,
      icon_name, display_order, is_active, is_verified,
      source_reference, reporting_period, updated_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
  ).run(
    statId,
    metricKey,
    label,
    metricValue,
    prefix,
    suffix,
    iconName,
    displayOrder,
    isActive,
    isVerified,
    sourceReference,
    reportingPeriod,
    updatedBy
  );
}

describe('Verified Impact Statistics Phase 1 [LBW-57]', () => {
  describe('SQLite Schema, Constraints, Compatibility & Idempotency', () => {
    it('initializes impact_statistics schema, columns, indexes, and foreign key cleanly', () => {
      const db = createTestDatabase();
      db.exec('PRAGMA foreign_keys = ON;');

      try {
        const columns = db.prepare('PRAGMA table_info(impact_statistics)').all();
        const columnNames = columns.map((c) => c.name);

        assert.deepStrictEqual(columnNames, [
          'stat_id',
          'metric_key',
          'label',
          'metric_value',
          'prefix',
          'suffix',
          'icon_name',
          'display_order',
          'is_active',
          'is_verified',
          'source_reference',
          'reporting_period',
          'updated_by',
          'created_at',
          'updated_at',
        ]);

        const indexes = db.prepare('PRAGMA index_list(impact_statistics)').all();
        const indexNames = indexes.map((i) => i.name);
        assert.ok(indexNames.includes('idx_impact_stats_order'));
        assert.ok(indexNames.includes('idx_impact_stats_verified_order'));

        // Foreign key ON DELETE SET NULL for updated_by
        db.prepare(
          `INSERT INTO users (user_id, username, email, password_hash, full_name, role)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run('usr-stat-1', 'stat_admin', 'stat_admin@example.com', 'hash', 'Stat Admin', 'ADMIN');

        insertStatRow(db, {
          statId: 'stat-fk-1',
          metricKey: 'TEST_FK_KEY',
          updatedBy: 'usr-stat-1',
        });

        db.prepare('DELETE FROM users WHERE user_id = ?').run('usr-stat-1');
        const row = db
          .prepare('SELECT updated_by FROM impact_statistics WHERE stat_id = ?')
          .get('stat-fk-1');
        assert.strictEqual(row.updated_by, null);
      } finally {
        db.close();
      }
    });

    it('runs schema initialization idempotently and migrates legacy tables without auto-verifying rows', () => {
      const legacyDb = new DatabaseSync(':memory:');
      try {
        // Simulate pre-existing SQLite impact_statistics table before provenance columns existed
        legacyDb.exec(`
          CREATE TABLE impact_statistics (
            stat_id TEXT PRIMARY KEY,
            metric_key TEXT NOT NULL UNIQUE,
            label TEXT NOT NULL,
            metric_value INTEGER NOT NULL DEFAULT 0,
            prefix TEXT,
            suffix TEXT,
            icon_name TEXT,
            display_order INTEGER NOT NULL DEFAULT 0,
            is_active INTEGER NOT NULL DEFAULT 1,
            updated_by TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
          INSERT INTO impact_statistics (stat_id, metric_key, label, metric_value)
          VALUES ('legacy-1', 'LEGACY_METRIC', '[SYNTHETIC-TEST] Legacy Row', 500);
        `);

        // First and second initSchema runs must preserve data and default is_verified to 0
        initSchema(legacyDb);
        initSchema(legacyDb);

        const migratedRow = legacyDb
          .prepare(
            'SELECT label, metric_value, is_verified, source_reference, reporting_period FROM impact_statistics WHERE stat_id = ?'
          )
          .get('legacy-1');

        assert.strictEqual(migratedRow.label, '[SYNTHETIC-TEST] Legacy Row');
        assert.strictEqual(migratedRow.metric_value, 500);
        assert.strictEqual(migratedRow.is_verified, 0);
        assert.strictEqual(migratedRow.source_reference, null);
        assert.strictEqual(migratedRow.reporting_period, null);

        // Migrated legacy row without verification must stay excluded from public retrieval
        assert.deepStrictEqual(getVerifiedImpactStatistics(legacyDb), []);
      } finally {
        legacyDb.close();
      }
    });

    it('defaults new rows to unverified (is_verified = 0) and enforces uniqueness and integer >= 0 checks', () => {
      const db = createTestDatabase();
      try {
        db.prepare(
          `INSERT INTO impact_statistics (stat_id, metric_key, label, metric_value)
           VALUES (?, ?, ?, ?)`
        ).run('stat-def-1', 'SYNTHETIC_DEFAULT', '[SYNTHETIC-TEST] Default Status', 25);

        const row = db
          .prepare('SELECT is_active, is_verified FROM impact_statistics WHERE stat_id = ?')
          .get('stat-def-1');
        assert.strictEqual(row.is_active, 1);
        assert.strictEqual(row.is_verified, 0);

        // Unique metric_key enforced
        assert.throws(() => {
          db.prepare(
            `INSERT INTO impact_statistics (stat_id, metric_key, label, metric_value)
             VALUES (?, ?, ?, ?)`
          ).run('stat-def-2', 'SYNTHETIC_DEFAULT', '[SYNTHETIC-TEST] Duplicate Key', 30);
        });

        // Negative integer rejected
        assert.throws(() => {
          insertStatRow(db, {
            statId: 'stat-neg',
            metricKey: 'SYNTHETIC_NEG',
            metricValue: -1,
          });
        });

        // Non-integer float rejected
        assert.throws(() => {
          insertStatRow(db, {
            statId: 'stat-float',
            metricKey: 'SYNTHETIC_FLOAT',
            metricValue: 12.5,
          });
        });

        // Non-integer text rejected
        assert.throws(() => {
          insertStatRow(db, {
            statId: 'stat-text',
            metricKey: 'SYNTHETIC_TEXT',
            metricValue: 'abc',
          });
        });
      } finally {
        db.close();
      }
    });
  });

  describe('Number & Affix Formatting Helper', () => {
    it('formats non-negative integers with deterministic thousands separators and verified affixes', () => {
      assert.strictEqual(formatImpactStatisticValue(0, null, null), '0');
      assert.strictEqual(formatImpactStatisticValue(42, null, null), '42');
      assert.strictEqual(formatImpactStatisticValue(1500, null, null), '1,500');
      assert.strictEqual(formatImpactStatisticValue(1000000, null, null), '1,000,000');

      // Does not auto-append '+' unless explicitly supplied
      assert.strictEqual(formatImpactStatisticValue(120, null, null), '120');
      assert.strictEqual(formatImpactStatisticValue(3500, null, '+'), '3,500+');
      assert.strictEqual(formatImpactStatisticValue(15000, '>', '+'), '>15,000+');
      assert.strictEqual(formatImpactStatisticValue(250, '~', ' families'), '~250 families');
      assert.strictEqual(formatImpactStatisticValue(85, '  ', '   '), '85');
    });

    it('rejects negative, fractional, non-finite numbers and contradictory affixes', () => {
      assert.throws(() => formatImpactStatisticValue(-5, null, null), RangeError);
      assert.throws(() => formatImpactStatisticValue(12.34, null, null), RangeError);
      assert.throws(() => formatImpactStatisticValue(Number.NaN, null, null), RangeError);

      assert.strictEqual(hasContradictoryAffixes('<', '+'), true);
      assert.strictEqual(hasContradictoryAffixes('+', '+'), true);
      assert.strictEqual(hasContradictoryAffixes('-', '+'), true);
      assert.strictEqual(hasContradictoryAffixes('>', '<'), true);
      assert.strictEqual(hasContradictoryAffixes('>', '+'), false);

      assert.throws(() => formatImpactStatisticValue(100, '<', '+'));
      assert.throws(() => formatImpactStatisticValue(100, '+', '+'));
      assert.throws(() => formatImpactStatisticValue(100, '-', null));
    });
  });

  describe('Repository Verified Statistics Retrieval & Safety Guarantees', () => {
    let testDb;

    before(() => {
      testDb = createTestDatabase();
      setImpactStatisticsDatabase(testDb);
    });

    beforeEach(() => {
      setImpactStatisticsDatabase(testDb);
      testDb.exec(
        'DELETE FROM project_impact_metrics; DELETE FROM projects; DELETE FROM impact_statistics;'
      );
    });

    after(() => {
      setImpactStatisticsDatabase(null);
      testDb.close();
    });

    it('returns empty array on empty dataset without falling back to hardcoded mock metrics', () => {
      const result = getVerifiedImpactStatistics();
      assert.deepStrictEqual(result, []);
    });

    it('never aggregates project_impact_metrics automatically when impact_statistics is empty', () => {
      testDb
        .prepare(
          `INSERT INTO users (user_id, username, email, password_hash, full_name, role)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run('usr-proj-1', 'proj_author', 'proj_author@example.com', 'hash', 'Author', 'ADMIN');

      testDb
        .prepare(
          `INSERT INTO projects (project_id, title, slug, category, summary, description, event_date, location, status, published_at, author_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          'proj-syn-1',
          '[SYNTHETIC-TEST] Sample Project',
          'synthetic-sample-project',
          'HEALTHCARE',
          'Sample summary',
          '<p>Sample description</p>',
          '2026-04-01',
          'Balangoda',
          'PUBLISHED',
          '2026-04-01T10:00:00Z',
          'usr-proj-1'
        );

      testDb
        .prepare(
          `INSERT INTO project_impact_metrics (metric_id, project_id, label, metric_value, prefix, suffix, display_order)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run('pim-1', 'proj-syn-1', 'Screenings', '999', null, '+', 1);

      assert.deepStrictEqual(getVerifiedImpactStatistics(), []);
      testDb.exec('DELETE FROM projects;');
      testDb.prepare('DELETE FROM users WHERE user_id = ?').run('usr-proj-1');
    });

    it('retrieves only active, verified statistics with non-empty source reference in deterministic display order', () => {
      insertStatRow(testDb, {
        statId: 'stat-3',
        metricKey: 'SYNTHETIC_TREES',
        label: '[SYNTHETIC-TEST] Saplings Planted',
        metricValue: 450,
        suffix: null,
        displayOrder: 3,
        sourceReference: '[SYNTHETIC-TEST] Club Forestry Ledger 2026',
        reportingPeriod: '2025–2026',
      });

      insertStatRow(testDb, {
        statId: 'stat-1',
        metricKey: 'SYNTHETIC_SCREENINGS',
        label: '[SYNTHETIC-TEST] Eye Screenings',
        metricValue: 1250,
        prefix: '>',
        suffix: '+',
        displayOrder: 1,
        sourceReference: '[SYNTHETIC-TEST] Base Hospital Camp Sheet 2026',
        reportingPeriod: 'FY 2025/2026',
      });

      insertStatRow(testDb, {
        statId: 'stat-2',
        metricKey: 'SYNTHETIC_STUDENTS',
        label: '[SYNTHETIC-TEST] Students Assisted',
        metricValue: 300,
        suffix: '+',
        displayOrder: 2,
        sourceReference: '[SYNTHETIC-TEST] Education Committee Report',
        reportingPeriod: null,
      });

      // Unverified row -> MUST BE EXCLUDED
      insertStatRow(testDb, {
        statId: 'stat-unverified',
        metricKey: 'SYNTHETIC_UNVERIFIED',
        label: '[SYNTHETIC-TEST] Unverified Count',
        metricValue: 99999,
        displayOrder: 0,
        isVerified: 0,
        sourceReference: '[SYNTHETIC-TEST] Unconfirmed Estimate',
      });

      // Inactive row -> MUST BE EXCLUDED
      insertStatRow(testDb, {
        statId: 'stat-inactive',
        metricKey: 'SYNTHETIC_INACTIVE',
        label: '[SYNTHETIC-TEST] Archived Count',
        metricValue: 88888,
        displayOrder: 0,
        isActive: 0,
        isVerified: 1,
        sourceReference: '[SYNTHETIC-TEST] Old Report',
      });

      // Missing / blank source_reference -> MUST BE EXCLUDED
      insertStatRow(testDb, {
        statId: 'stat-no-src',
        metricKey: 'SYNTHETIC_NO_SRC',
        label: '[SYNTHETIC-TEST] Missing Source',
        metricValue: 777,
        displayOrder: 0,
        isVerified: 1,
        sourceReference: null,
      });
      insertStatRow(testDb, {
        statId: 'stat-blank-src',
        metricKey: 'SYNTHETIC_BLANK_SRC',
        label: '[SYNTHETIC-TEST] Blank Source',
        metricValue: 778,
        displayOrder: 0,
        isVerified: 1,
        sourceReference: '   ',
      });

      const results = getVerifiedImpactStatistics();
      assert.strictEqual(results.length, 3);
      assert.deepStrictEqual(
        results.map((r) => r.key),
        ['SYNTHETIC_SCREENINGS', 'SYNTHETIC_STUDENTS', 'SYNTHETIC_TREES']
      );

      assert.strictEqual(results[0].formattedValue, '>1,250+');
      assert.strictEqual(results[1].formattedValue, '300+');
      assert.strictEqual(results[2].formattedValue, '450');

      assert.deepStrictEqual(results[0].provenance, {
        sourceReference: '[SYNTHETIC-TEST] Base Hospital Camp Sheet 2026',
        reportingPeriod: 'FY 2025/2026',
      });

      // Ensure internal DB columns are not unnecessarily exposed on public-facing type
      assert.strictEqual('statId' in results[0], false);
      assert.strictEqual('updatedBy' in results[0], false);
      assert.strictEqual('createdAt' in results[0], false);
      assert.strictEqual('updatedAt' in results[0], false);
    });

    it('preserves a genuinely verified statistic with value 0', () => {
      insertStatRow(testDb, {
        statId: 'stat-zero',
        metricKey: 'SYNTHETIC_ZERO_EVENT',
        label: '[SYNTHETIC-TEST] Unresolved Complaints',
        metricValue: 0,
        prefix: null,
        suffix: null,
        displayOrder: 1,
        isActive: 1,
        isVerified: 1,
        sourceReference: '[SYNTHETIC-TEST] Annual Audit Report 2026',
      });

      const results = getVerifiedImpactStatistics();
      assert.strictEqual(results.length, 1);
      assert.strictEqual(results[0].value, 0);
      assert.strictEqual(results[0].formattedValue, '0');
    });

    it('defensively filters invalid values, blank script labels, or contradictory affixes from unconstrained sources', () => {
      const unconstrainedDb = new DatabaseSync(':memory:');
      try {
        unconstrainedDb.exec(`
          CREATE TABLE impact_statistics (
            stat_id TEXT PRIMARY KEY,
            metric_key TEXT NOT NULL,
            label TEXT NOT NULL,
            metric_value,
            prefix TEXT,
            suffix TEXT,
            icon_name TEXT,
            display_order INTEGER DEFAULT 0,
            is_active INTEGER DEFAULT 1,
            is_verified INTEGER DEFAULT 1,
            source_reference TEXT,
            reporting_period TEXT,
            updated_by TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP
          );
          INSERT INTO impact_statistics (stat_id, metric_key, label, metric_value, prefix, suffix, display_order, source_reference)
          VALUES
            ('bad-float', 'BAD_FLOAT', '[SYNTHETIC-TEST] Float', 12.5, NULL, NULL, 1, 'Src'),
            ('bad-text', 'BAD_TEXT', '[SYNTHETIC-TEST] Text', 'invalid', NULL, NULL, 2, 'Src'),
            ('bad-neg', 'BAD_NEG', '[SYNTHETIC-TEST] Neg', -10, NULL, NULL, 3, 'Src'),
            ('bad-script', 'BAD_SCRIPT', '<script>alert(1)</script>', 50, NULL, NULL, 4, 'Src'),
            ('bad-affix', 'BAD_AFFIX', '[SYNTHETIC-TEST] Bad Affix', 50, '<', '+', 5, 'Src'),
            ('good-row', 'GOOD_ROW', '[SYNTHETIC-TEST] Valid <b>Row</b>', 500, NULL, NULL, 6, '[SYNTHETIC-TEST] Valid Source');
        `);

        const results = getVerifiedImpactStatistics(unconstrainedDb);
        assert.strictEqual(results.length, 1);
        assert.strictEqual(results[0].key, 'GOOD_ROW');
        assert.strictEqual(results[0].label, '[SYNTHETIC-TEST] Valid Row');
        assert.strictEqual(results[0].formattedValue, '500');
      } finally {
        unconstrainedDb.close();
      }
    });

    it('degrades safely to an empty array without throwing or exposing SQL details on database failure', () => {
      const brokenDb = new DatabaseSync(':memory:');
      try {
        const results = getVerifiedImpactStatistics(brokenDb);
        assert.deepStrictEqual(results, []);
      } finally {
        brokenDb.close();
      }
    });
  });
});

describe('Verified Impact Statistics Phase 2 [LBW-57]', () => {
  describe('Behavioral Counter Animation, Reduced Motion, Fallback & Cleanup Tests', () => {
    it('disables counter animation when prefers-reduced-motion is enabled, IntersectionObserver is unavailable, or verified value is 0', () => {
      assert.strictEqual(
        shouldAnimateCounter({
          targetValue: 1250,
          prefersReducedMotion: true,
          hasIntersectionObserver: true,
        }),
        false
      );
      assert.strictEqual(
        shouldAnimateCounter({
          targetValue: 1250,
          prefersReducedMotion: false,
          hasIntersectionObserver: false,
        }),
        false
      );
      assert.strictEqual(
        shouldAnimateCounter({
          targetValue: 0,
          prefersReducedMotion: false,
          hasIntersectionObserver: true,
        }),
        false
      );
      assert.strictEqual(
        shouldAnimateCounter({
          targetValue: 1250,
          prefersReducedMotion: false,
          hasIntersectionObserver: true,
        }),
        true
      );
    });

    it('animates from 0 to the exact final verified integer with affixes intact', () => {
      assert.strictEqual(interpolateCounterValue(1250, 0), 0);
      assert.strictEqual(interpolateCounterValue(1250, 1), 1250);
      assert.strictEqual(interpolateCounterValue(1250, 1.5), 1250);

      let clockMs = 0;
      const updates = [];
      let completedCount = 0;
      const scheduled = [];

      runCounterAnimation({
        targetValue: 1250,
        prefix: '>',
        suffix: '+',
        durationMs: 1000,
        now: () => clockMs,
        requestFrame: (cb) => {
          scheduled.push(cb);
          return scheduled.length;
        },
        cancelFrame: () => {},
        onUpdate: (val) => updates.push(val),
        onComplete: () => {
          completedCount += 1;
        },
      });

      assert.strictEqual(updates[0], '>0+');

      // Mid-animation at 500ms -> easeOutCubic(0.5) = 0.875 -> Math.round(1250 * 0.875) = 1094
      clockMs = 500;
      scheduled.shift()(500);
      assert.strictEqual(updates[updates.length - 1], '>1,094+');

      // Completion at 1000ms -> exact final value
      clockMs = 1000;
      scheduled.shift()(1000);
      assert.strictEqual(updates[updates.length - 1], '>1,250+');
      assert.strictEqual(completedCount, 1);
      assert.strictEqual(scheduled.length, 0);
    });

    it('stops immediately on cleanup or mid-animation reduced-motion toggle', () => {
      let clockMs = 0;
      const updates = [];
      const cancelledHandles = [];
      let nextHandle = 1;
      const callbacks = new Map();

      const controller = runCounterAnimation({
        targetValue: 800,
        prefix: null,
        suffix: '+',
        durationMs: 1000,
        now: () => clockMs,
        requestFrame: (cb) => {
          const handle = nextHandle++;
          callbacks.set(handle, cb);
          return handle;
        },
        cancelFrame: (handle) => {
          cancelledHandles.push(handle);
          callbacks.delete(handle);
        },
        onUpdate: (val) => updates.push(val),
      });

      assert.strictEqual(updates[0], '0+');
      clockMs = 200;
      const firstCb = callbacks.get(1);
      callbacks.delete(1);
      firstCb(200);

      // Simulate OS prefers-reduced-motion flipping true mid-animation
      controller.completeImmediately();
      assert.strictEqual(updates[updates.length - 1], '800+');
      assert.ok(cancelledHandles.length >= 1, 'Pending frame handle must be cancelled');

      // Subsequent unmount cancel is idempotent
      const countBeforeCancel = updates.length;
      controller.cancel();
      assert.strictEqual(updates.length, countBeforeCancel);
    });

    it('removes unverified numeric highlights from SERVICE_PILLARS while keeping non-empty qualitative text', () => {
      for (const pillar of SERVICE_PILLARS) {
        assert.ok(pillar.impactHighlight.length > 10);
        assert.ok(
          !/\d{3,}/.test(pillar.impactHighlight),
          `Unexpected large number in ${pillar.id}`
        );
      }
    });
  });

  describe('Static Source Assertions: Homepage Cache Components, Section & Counter Accessibility', () => {
    const ROOT = process.cwd();
    const PAGE_PATH = path.join(ROOT, 'src', 'app', 'page.tsx');
    const SECTION_PATH = path.join(ROOT, 'src', 'components', 'home', 'ImpactMetricsSection.tsx');
    const COUNTER_PATH = path.join(ROOT, 'src', 'components', 'home', 'ImpactCounterValue.tsx');
    const PILLARS_PATH = path.join(ROOT, 'src', 'data', 'club-pillars.ts');

    it('homepage uses connection() + Suspense under Cache Components without force-dynamic or fallback numbers', () => {
      const pageSrc = fs.readFileSync(PAGE_PATH, 'utf8');

      assert.ok(pageSrc.includes("import { connection } from 'next/server'"));
      assert.ok(pageSrc.includes('await connection()'));
      assert.ok(pageSrc.includes('<Suspense fallback={null}>'));
      assert.ok(pageSrc.includes('getVerifiedImpactStatistics'));
      assert.ok(!pageSrc.includes('force-dynamic'), 'Must not use dynamic = force-dynamic');
      assert.ok(!pageSrc.includes('IMPACT_METRICS'));

      // Verify redesigned section ordering
      const heroIdx = pageSrc.indexOf('<HeroSection');
      const missionIdx = pageSrc.indexOf('<MissionVisionSection');
      const impactIdx = pageSrc.indexOf('<VerifiedImpactMetricsLoader');
      const pillarsIdx = pageSrc.indexOf('<ServicePillarsSection');
      const historyIdx = pageSrc.indexOf('<HistorySection');
      assert.ok(heroIdx > -1 && heroIdx < missionIdx);
      assert.ok(missionIdx < impactIdx && impactIdx < pillarsIdx && pillarsIdx < historyIdx);
    });

    it('ImpactMetricsSection hides empty dataset, adapts responsive grid 360px-1920px, and shields internal source references', () => {
      const sectionSrc = fs.readFileSync(SECTION_PATH, 'utf8');

      assert.ok(sectionSrc.includes('if (!metrics || metrics.length === 0)'));
      assert.ok(sectionSrc.includes('return null;'));
      assert.ok(!sectionSrc.includes('IMPACT_METRICS'));
      assert.ok(sectionSrc.includes('formatImpactStatisticValue'));
      assert.ok(sectionSrc.includes('getCounterTypographyClass'));
      assert.ok(sectionSrc.includes('reportingPeriod'));
      assert.ok(
        !sectionSrc.includes('sourceReference'),
        'Must not expose internal sourceReference documents on the client UI'
      );
      assert.ok(sectionSrc.includes('grid-cols-1'));
      assert.ok(sectionSrc.includes('sm:grid-cols-2'));
      assert.ok(sectionSrc.includes('lg:grid-cols-3'));
      assert.ok(sectionSrc.includes('lg:grid-cols-4'));
      assert.ok(sectionSrc.includes('overflow-x-hidden'));
      assert.ok(sectionSrc.includes('aria-labelledby="impact-heading"'));
    });

    it('ImpactCounterValue exposes final value cleanly for SSR/SR and supports reduced-motion & cleanup', () => {
      const counterSrc = fs.readFileSync(COUNTER_PATH, 'utf8');

      assert.ok(counterSrc.includes("'use client'"));
      assert.ok(counterSrc.includes('useState(formattedValue)'));
      assert.ok(counterSrc.includes('<span className="sr-only">{formattedValue}</span>'));
      assert.ok(counterSrc.includes('aria-hidden="true"'));
      assert.ok(counterSrc.includes('invisible select-none'));
      assert.ok(counterSrc.includes('tabular-nums'));
      assert.ok(counterSrc.includes('IntersectionObserver'));
      assert.ok(counterSrc.includes('prefers-reduced-motion: reduce'));
      assert.ok(counterSrc.includes('removeEventListener'));
      assert.ok(counterSrc.includes('observer?.disconnect()'));
      assert.ok(counterSrc.includes('animationController?.cancel()'));
    });

    it('club-pillars.ts no longer exports hardcoded IMPACT_METRICS fallback', () => {
      const pillarsSrc = fs.readFileSync(PILLARS_PATH, 'utf8');
      assert.ok(!pillarsSrc.includes('IMPACT_METRICS'));
    });
  });
});

describe('Verified Impact Statistics Phase 4 [LBW-57] — Prefix Spacing, Icon Normalization & Responsive Sizing', () => {
  describe('Behavioral Prefix/Suffix Formatting & Validation Tests', () => {
    it('preserves intentional trailing spaces in word/currency prefixes without adding spaces to symbols', () => {
      assert.strictEqual(formatImpactStatisticValue(1420, 'Over ', '+'), 'Over 1,420+');
      assert.strictEqual(formatImpactStatisticValue(1420, '  Over ', '+'), 'Over 1,420+');
      assert.strictEqual(formatImpactStatisticValue(250000, 'LKR ', null), 'LKR 250,000');

      // Symbol and inequality prefixes must not have spaces injected
      assert.strictEqual(formatImpactStatisticValue(250000, '$', null), '$250,000');
      assert.strictEqual(formatImpactStatisticValue(1500, '₹', '+'), '₹1,500+');
      assert.strictEqual(formatImpactStatisticValue(1500, '>', null), '>1,500');
      assert.strictEqual(formatImpactStatisticValue(50, '<', null), '<50');
    });

    it('preserves leading spacing in unit suffixes and keeps animation formatting identical', () => {
      assert.strictEqual(formatImpactStatisticValue(85, null, ' trees'), '85 trees');
      assert.strictEqual(formatImpactStatisticValue(42, null, ' km  '), '42 km');
      assert.strictEqual(formatImpactStatisticValue(0, null, '%'), '0%');

      const frames = [];
      let clockMs = 0;
      const queuedFrames = [];
      runCounterAnimation({
        targetValue: 1420,
        prefix: 'Over ',
        suffix: '+',
        durationMs: 1000,
        now: () => clockMs,
        requestFrame: (cb) => {
          queuedFrames.push(cb);
          return queuedFrames.length;
        },
        cancelFrame: () => {},
        onUpdate: (val) => frames.push(val),
      });
      clockMs = 1000;
      queuedFrames.shift()(1000);
      assert.strictEqual(frames[0], 'Over 0+');
      assert.strictEqual(frames[frames.length - 1], 'Over 1,420+');
    });

    it('collapses blank or oversized affixes cleanly and rejects contradictory combinations', () => {
      assert.strictEqual(normalizeStatisticAffix('   ', 'prefix'), null);
      assert.strictEqual(normalizeStatisticAffix('', 'suffix'), null);
      assert.strictEqual(normalizeStatisticAffix('12345678901', 'prefix'), null);
      assert.strictEqual(normalizeStatisticAffix(' 12345678901', 'prefix'), null);

      assert.strictEqual(hasContradictoryAffixes('<', '+'), true);
      assert.strictEqual(hasContradictoryAffixes('+', '+'), true);
      assert.strictEqual(hasContradictoryAffixes('- ', '+'), true);
      assert.throws(() => formatImpactStatisticValue(100, '- ', '+'));
      assert.throws(() => formatImpactStatisticValue(100, '<', '+'));
    });
  });

  describe('Behavioral Icon Normalization & Typography Sizing Tests', () => {
    it('resolves PascalCase, lowercase, snake_case, and kebab-case icon names with safe fallback', () => {
      assert.strictEqual(resolveImpactIconEmoji('Users'), '👥');
      assert.strictEqual(resolveImpactIconEmoji('Eye'), '👁️');
      assert.strictEqual(resolveImpactIconEmoji('TreePine'), '🌲');
      assert.strictEqual(resolveImpactIconEmoji('Trees'), '🌲');
      assert.strictEqual(resolveImpactIconEmoji('HeartHandshake'), '🤝');
      assert.strictEqual(resolveImpactIconEmoji('GraduationCap'), '🎓');
      assert.strictEqual(resolveImpactIconEmoji('Award'), '🏅');
      assert.strictEqual(resolveImpactIconEmoji('Heart'), '❤️');
      assert.strictEqual(resolveImpactIconEmoji('Sparkles'), '✨');

      // Lowercase & documented aliases including leaf
      assert.strictEqual(resolveImpactIconEmoji('eye'), '👁️');
      assert.strictEqual(resolveImpactIconEmoji('heart'), '❤️');
      assert.strictEqual(resolveImpactIconEmoji('leaf'), '🌿');
      assert.strictEqual(resolveImpactIconEmoji('award'), '🏅');
      assert.strictEqual(resolveImpactIconEmoji('heart_handshake'), '🤝');
      assert.strictEqual(resolveImpactIconEmoji('heart-handshake'), '🤝');
      assert.strictEqual(resolveImpactIconEmoji('tree_pine'), '🌲');
      assert.strictEqual(resolveImpactIconEmoji('tree-pine'), '🌲');
      assert.strictEqual(resolveImpactIconEmoji('graduation_cap'), '🎓');
      assert.strictEqual(resolveImpactIconEmoji('graduation-cap'), '🎓');

      // Unknown/blank fallback
      assert.strictEqual(resolveImpactIconEmoji('nonexistent_icon'), '✨');
      assert.strictEqual(resolveImpactIconEmoji('   '), '✨');
      assert.strictEqual(resolveImpactIconEmoji(null), '✨');
    });

    it('calibrates responsive typography tiers for long formatted counters without truncation classes', () => {
      const shortCls = getCounterTypographyClass('0%', 4);
      const long4ColCls = getCounterTypographyClass('LKR 250,000', 4);
      const veryLongCls = getCounterTypographyClass('Approx. 10,000,000+', 4);

      assert.ok(shortCls.includes('xl:text-5xl'));
      assert.ok(!long4ColCls.includes('lg:text-5xl'), 'Dense 4-col long counter must scale down');
      assert.ok(!long4ColCls.includes('truncate'));
      assert.ok(!veryLongCls.includes('truncate'));
      assert.ok(veryLongCls.includes('break-words'));
    });
  });
});

describe('Admin Homepage Impact Statistics Management [LBW-83]', () => {
  let db;
  let originalSecret;
  let adminToken;
  let editorToken;

  before(() => {
    originalSecret = process.env.NEXTAUTH_SECRET;
    process.env.NEXTAUTH_SECRET = 'lbw83-test-only-signing-secret-at-least-32-chars!';
    adminToken = createSessionToken({
      userId: 'usr-lbw83-admin',
      username: 'lbw83_admin',
      email: 'admin-lbw83@lionsbalangoda.test',
      fullName: 'LBW-83 Test Admin',
      role: 'ADMIN',
    });
    editorToken = createSessionToken({
      userId: 'usr-lbw83-editor',
      username: 'lbw83_editor',
      email: 'editor-lbw83@lionsbalangoda.test',
      fullName: 'LBW-83 Test Editor',
      role: 'EDITOR',
    });
  });

  after(() => {
    setImpactStatisticsDatabase(null);
    if (originalSecret === undefined) delete process.env.NEXTAUTH_SECRET;
    else process.env.NEXTAUTH_SECRET = originalSecret;
  });

  beforeEach(() => {
    db = createTestDatabase();
    db.prepare(
      `
      INSERT INTO users (user_id, username, email, password_hash, full_name, role, is_active)
      VALUES (?, ?, ?, ?, ?, 'ADMIN', 1)
    `
    ).run(
      'usr-lbw83-admin',
      'lbw83_admin',
      'admin-lbw83@lionsbalangoda.test',
      '$2a$10$syntheticplaceholderhash',
      'LBW-83 Test Admin'
    );
    setImpactStatisticsDatabase(db);
  });

  function makeAuthRequest(url, method = 'GET', token = null, body = undefined) {
    const headers = new Headers();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    if (body !== undefined) {
      headers.set('Content-Type', 'application/json');
    }
    return new Request(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  describe('Validation Rules (Client & Server Shared)', () => {
    it('rejects negative, decimal, NaN, missing, blank, and oversized numeric values', () => {
      for (const badVal of [
        -1,
        -100,
        '-5',
        12.5,
        '3.14',
        NaN,
        Infinity,
        '',
        '   ',
        null,
        undefined,
        'abc',
        1e15,
      ]) {
        const res = validateImpactStatisticCreateInput({
          label: 'Test Metric',
          metricValue: badVal,
          sourceReference: 'Annual Report',
          isVerified: true,
        });
        assert.strictEqual(
          res.isValid,
          false,
          `Expected rejection for metricValue=${String(badVal)}`
        );
        assert.ok(res.errors.metricValue, `Expected metricValue error for ${String(badVal)}`);
      }
    });

    it('accepts valid zero value, sanitizes HTML, and preserves deliberate affix spaces', () => {
      const res = validateImpactStatisticCreateInput({
        label: '<b>Eye Camps</b><script>alert(1)</script>',
        metricValue: '0',
        prefix: 'Over ',
        suffix: '+',
        sourceReference: '<i>Verified Minutes</i>',
        isVerified: true,
        isActive: true,
      });
      assert.strictEqual(res.isValid, true);
      assert.strictEqual(res.sanitizedData.label, 'Eye Camps');
      assert.strictEqual(res.sanitizedData.metricValue, 0);
      assert.strictEqual(res.sanitizedData.prefix, 'Over ');
      assert.strictEqual(res.sanitizedData.suffix, '+');
      assert.strictEqual(res.sanitizedData.sourceReference, 'Verified Minutes');
    });

    it('requires a source note for verified statistics and rejects contradictory affixes', () => {
      const noSource = validateImpactStatisticCreateInput({
        label: 'Missing Source',
        metricValue: 100,
        isVerified: true,
        sourceReference: '   ',
      });
      assert.strictEqual(noSource.isValid, false);
      assert.ok(noSource.errors.sourceReference);

      const badAffix = validateImpactStatisticCreateInput({
        label: 'Bad Affix',
        metricValue: 100,
        prefix: '<',
        suffix: '+',
        isVerified: true,
        sourceReference: 'Club Report',
      });
      assert.strictEqual(badAffix.isValid, false);
      assert.ok(badAffix.errors.prefix);
    });

    it('rejects invalid update and reorder payloads', () => {
      assert.strictEqual(validateImpactStatisticUpdateInput({}).isValid, false);
      assert.strictEqual(validateImpactStatisticUpdateInput(null).isValid, false);
      assert.strictEqual(validateImpactStatisticReorderInput({ orderedIds: [] }).isValid, false);
      assert.strictEqual(
        validateImpactStatisticReorderInput({ orderedIds: ['a', 'a'] }).isValid,
        false
      );
      assert.strictEqual(
        validateImpactStatisticReorderInput({ orderedIds: ['a', '   '] }).isValid,
        false
      );
    });
  });

  describe('Repository CRUD & Atomic Reorder', () => {
    it('creates, edits, reorders, and deletes statistics while updating public homepage query', () => {
      const first = createImpactStatistic(
        {
          label: '[SYNTHETIC-TEST] Vision Screenings',
          metricValue: 1200,
          suffix: '+',
          iconName: 'Eye',
          sourceReference: 'Annual Report 2025/2026',
          isActive: true,
          isVerified: true,
        },
        'usr-lbw83-admin',
        db
      );
      const second = createImpactStatistic(
        {
          label: '[SYNTHETIC-TEST] Trees Planted',
          metricValue: 450,
          iconName: 'Leaf',
          sourceReference: 'Environment Chair Log',
          isActive: true,
          isVerified: true,
        },
        'usr-lbw83-admin',
        db
      );

      assert.strictEqual(first.displayOrder, 0);
      assert.strictEqual(second.displayOrder, 1);

      // Duplicate key rejected
      assert.throws(
        () =>
          createImpactStatistic(
            {
              metricKey: first.metricKey,
              label: 'Duplicate Key',
              metricValue: 10,
              sourceReference: 'Report',
              isVerified: true,
            },
            'usr-lbw83-admin',
            db
          ),
        ImpactStatisticDuplicateKeyError
      );

      // Edit label, numeric value, and source note (preserving untouched iconName/suffix)
      const updated = updateImpactStatistic(
        first.statId,
        {
          label: '[SYNTHETIC-TEST] Eye Screenings Completed',
          metricValue: 1350,
          sourceReference: 'Audited Annual Report 2025/2026',
        },
        'usr-lbw83-admin',
        db
      );
      assert.strictEqual(updated.label, '[SYNTHETIC-TEST] Eye Screenings Completed');
      assert.strictEqual(updated.metricValue, 1350);
      assert.strictEqual(updated.sourceReference, 'Audited Annual Report 2025/2026');
      assert.strictEqual(updated.iconName, 'Eye');
      assert.strictEqual(updated.suffix, '+');

      // Reorder atomically
      const reordered = reorderImpactStatistics(
        [second.statId, first.statId],
        'usr-lbw83-admin',
        db
      );
      assert.deepStrictEqual(
        reordered.map((s) => s.statId),
        [second.statId, first.statId]
      );

      // Public homepage query reflects edited values and new order
      const publicAfterReorder = getVerifiedImpactStatistics(db);
      assert.strictEqual(publicAfterReorder.length, 2);
      assert.strictEqual(publicAfterReorder[0].label, '[SYNTHETIC-TEST] Trees Planted');
      assert.strictEqual(publicAfterReorder[1].value, 1350);
      assert.strictEqual(publicAfterReorder[1].formattedValue, '1,350+');
      assert.strictEqual(
        publicAfterReorder[1].provenance.sourceReference,
        'Audited Annual Report 2025/2026'
      );

      // Atomic reorder rollback on unknown ID preserves prior ordering
      assert.throws(
        () => reorderImpactStatistics([first.statId, 'stat-missing'], 'usr-lbw83-admin', db),
        ImpactStatisticNotFoundError
      );
      assert.deepStrictEqual(
        getAllImpactStatisticsForAdmin(db).map((s) => s.statId),
        [second.statId, first.statId]
      );

      // Delete removes record from admin and public homepage
      assert.strictEqual(deleteImpactStatistic(second.statId, db), true);
      assert.strictEqual(deleteImpactStatistic(second.statId, db), false);
      assert.strictEqual(getImpactStatisticById(second.statId, db), null);
      assert.strictEqual(getVerifiedImpactStatistics(db).length, 1);
    });
  });

  describe('Admin API RBAC, CRUD, Reorder & Error Handling', () => {
    it('rejects unauthenticated (401) and EDITOR (403) requests across every endpoint', async () => {
      const unauthChecks = [
        adminListGET(makeAuthRequest('http://localhost/api/admin/impact-statistics')),
        adminCreatePOST(
          makeAuthRequest('http://localhost/api/admin/impact-statistics', 'POST', null, {
            label: 'Unauth',
            metricValue: 1,
            sourceReference: 'Src',
          })
        ),
        adminItemGET(makeAuthRequest('http://localhost/api/admin/impact-statistics/stat-1'), {
          params: Promise.resolve({ id: 'stat-1' }),
        }),
        adminItemPUT(
          makeAuthRequest('http://localhost/api/admin/impact-statistics/stat-1', 'PUT', null, {
            metricValue: 5,
          }),
          { params: Promise.resolve({ id: 'stat-1' }) }
        ),
        adminItemPATCH(
          makeAuthRequest('http://localhost/api/admin/impact-statistics/stat-1', 'PATCH', null, {
            metricValue: 5,
          }),
          { params: Promise.resolve({ id: 'stat-1' }) }
        ),
        adminItemDELETE(
          makeAuthRequest('http://localhost/api/admin/impact-statistics/stat-1', 'DELETE'),
          { params: Promise.resolve({ id: 'stat-1' }) }
        ),
        adminReorderPOST(
          makeAuthRequest('http://localhost/api/admin/impact-statistics/reorder', 'POST', null, {
            orderedIds: ['stat-1'],
          })
        ),
      ];
      for (const res of await Promise.all(unauthChecks)) {
        assert.strictEqual(res.status, 401);
        assert.match(res.headers.get('cache-control') || '', /no-store/i);
      }

      const editorChecks = [
        adminListGET(
          makeAuthRequest('http://localhost/api/admin/impact-statistics', 'GET', editorToken)
        ),
        adminCreatePOST(
          makeAuthRequest('http://localhost/api/admin/impact-statistics', 'POST', editorToken, {
            label: 'Editor Denied',
            metricValue: 1,
            sourceReference: 'Src',
          })
        ),
        adminItemGET(
          makeAuthRequest(
            'http://localhost/api/admin/impact-statistics/stat-1',
            'GET',
            editorToken
          ),
          { params: Promise.resolve({ id: 'stat-1' }) }
        ),
        adminItemPUT(
          makeAuthRequest(
            'http://localhost/api/admin/impact-statistics/stat-1',
            'PUT',
            editorToken,
            { metricValue: 5 }
          ),
          { params: Promise.resolve({ id: 'stat-1' }) }
        ),
        adminItemDELETE(
          makeAuthRequest(
            'http://localhost/api/admin/impact-statistics/stat-1',
            'DELETE',
            editorToken
          ),
          { params: Promise.resolve({ id: 'stat-1' }) }
        ),
        adminReorderPOST(
          makeAuthRequest(
            'http://localhost/api/admin/impact-statistics/reorder',
            'POST',
            editorToken,
            { orderedIds: ['stat-1'] }
          )
        ),
      ];
      for (const res of await Promise.all(editorChecks)) {
        assert.strictEqual(res.status, 403);
        assert.match(res.headers.get('cache-control') || '', /no-store/i);
      }
    });

    it('supports full ADMIN lifecycle with validation errors and safe 404/409 responses', async () => {
      // Negative value rejected
      const badCreate = await adminCreatePOST(
        makeAuthRequest('http://localhost/api/admin/impact-statistics', 'POST', adminToken, {
          label: 'Invalid',
          metricValue: -20,
          sourceReference: 'Src',
        })
      );
      assert.strictEqual(badCreate.status, 400);

      // Create two statistics
      const create1 = await adminCreatePOST(
        makeAuthRequest('http://localhost/api/admin/impact-statistics', 'POST', adminToken, {
          label: '[SYNTHETIC-TEST] Meals Served',
          metricValue: 500,
          sourceReference: 'Club Ledger A',
          isVerified: true,
          isActive: true,
        })
      );
      assert.strictEqual(create1.status, 201);
      const body1 = await create1.json();
      assert.strictEqual(body1.success, true);

      const create2 = await adminCreatePOST(
        makeAuthRequest('http://localhost/api/admin/impact-statistics', 'POST', adminToken, {
          label: '[SYNTHETIC-TEST] Books Donated',
          metricValue: 300,
          sourceReference: 'Club Ledger B',
          isVerified: true,
          isActive: true,
        })
      );
      assert.strictEqual(create2.status, 201);
      const body2 = await create2.json();

      // Update label & value
      const updateRes = await adminItemPUT(
        makeAuthRequest(
          `http://localhost/api/admin/impact-statistics/${body1.data.statId}`,
          'PUT',
          adminToken,
          { metricValue: 750, sourceReference: 'Club Ledger A (Revised)' }
        ),
        { params: Promise.resolve({ id: body1.data.statId }) }
      );
      assert.strictEqual(updateRes.status, 200);
      const updatedBody = await updateRes.json();
      assert.strictEqual(updatedBody.data.metricValue, 750);

      // Clearing source note on a verified stat is rejected with 400
      const clearSourceRes = await adminItemPUT(
        makeAuthRequest(
          `http://localhost/api/admin/impact-statistics/${body1.data.statId}`,
          'PUT',
          adminToken,
          { sourceReference: '' }
        ),
        { params: Promise.resolve({ id: body1.data.statId }) }
      );
      assert.strictEqual(clearSourceRes.status, 400);

      // Reorder via API
      const reorderRes = await adminReorderPOST(
        makeAuthRequest(
          'http://localhost/api/admin/impact-statistics/reorder',
          'POST',
          adminToken,
          { orderedIds: [body2.data.statId, body1.data.statId] }
        )
      );
      assert.strictEqual(reorderRes.status, 200);

      const publicStats = getVerifiedImpactStatistics(db);
      assert.strictEqual(publicStats[0].label, '[SYNTHETIC-TEST] Books Donated');
      assert.strictEqual(publicStats[1].value, 750);

      // Delete & verify 404 on second delete
      const delRes = await adminItemDELETE(
        makeAuthRequest(
          `http://localhost/api/admin/impact-statistics/${body2.data.statId}`,
          'DELETE',
          adminToken
        ),
        { params: Promise.resolve({ id: body2.data.statId }) }
      );
      assert.strictEqual(delRes.status, 200);

      const delMissing = await adminItemDELETE(
        makeAuthRequest(
          `http://localhost/api/admin/impact-statistics/${body2.data.statId}`,
          'DELETE',
          adminToken
        ),
        { params: Promise.resolve({ id: body2.data.statId }) }
      );
      assert.strictEqual(delMissing.status, 404);
      assert.strictEqual(getVerifiedImpactStatistics(db).length, 1);
    });
  });

  describe('Admin UI Structure (Static Source Assertions)', () => {
    it('includes add/edit validation, reorder buttons, delete confirmation dialog, and empty/error states', () => {
      const pagePath = path.join(process.cwd(), 'src/app/admin/impact-statistics/page.tsx');
      const source = fs.readFileSync(pagePath, 'utf8');

      assert.ok(source.includes('validateImpactStatisticCreateInput'));
      assert.ok(source.includes('validateImpactStatisticUpdateInput'));
      assert.ok(source.includes('/api/admin/impact-statistics/reorder'));
      assert.ok(source.includes('role="alertdialog"'));
      assert.ok(source.includes('confirm-delete-statistic-button'));
      assert.ok(source.includes('impact-stats-empty'));
      assert.ok(source.includes('impact-stats-error'));
      assert.ok(source.includes('impact-admin-forbidden'));
    });
  });
});
