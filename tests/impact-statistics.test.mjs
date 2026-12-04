/**
 * tests/impact-statistics.test.mjs
 * Automated Test Suite for LBW-57 Phase 1 — Schema, Provenance & Verified Statistics Repository
 *
 * Strictly uses isolated in-memory SQLite databases and clearly marked synthetic fixtures.
 */

import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

import { createTestDatabase, initSchema } from '../src/lib/db.ts';
import {
  formatImpactStatisticValue,
  hasContradictoryAffixes,
  getVerifiedImpactStatistics,
  setImpactStatisticsDatabase,
} from '../src/lib/impact-statistics-repository.ts';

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
