/**
 * src/lib/impact-statistics-repository.ts
 * Verified Club Impact Statistics Repository Layer
 *
 * Story: LBW-57 (Homepage dynamic verified impact counters)
 * Security Standards: SEC-02 (Parameterized SQL), Safe Degradation
 */

import type { DatabaseSync } from 'node:sqlite';
import { getDatabase } from './db.ts';
import {
  formatImpactStatisticValue,
  hasContradictoryAffixes,
  normalizeStatisticAffix,
} from './impact-statistics-format.ts';
import type { StoredImpactStatistic, VerifiedImpactStatistic } from '../types/homepage.ts';

export {
  formatImpactStatisticValue,
  hasContradictoryAffixes,
  normalizeStatisticAffix,
} from './impact-statistics-format.ts';

interface RawImpactStatisticRow {
  statId: string;
  metricKey: string;
  label: string;
  metricValue: unknown;
  prefix: string | null;
  suffix: string | null;
  iconName: string | null;
  displayOrder: unknown;
  isActive: unknown;
  isVerified: unknown;
  sourceReference: string | null;
  reportingPeriod: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

let defaultImpactDb: DatabaseSync | null = null;

/**
 * Overrides the repository SQLite connection (used by automated tests with :memory: DBs).
 */
export function setImpactStatisticsDatabase(db: DatabaseSync | null): void {
  defaultImpactDb = db;
}

function resolveDb(customDb?: DatabaseSync): DatabaseSync {
  return customDb || defaultImpactDb || getDatabase();
}

function sanitizeLabelText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<\/?[^>]+>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();
}

function isValidIntegerMetric(value: unknown): value is number {
  return (
    typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value) && value >= 0
  );
}

/**
 * Maps a raw SQLite row to StoredImpactStatistic when structurally valid.
 */
export function mapRowToStoredImpactStatistic(
  row: RawImpactStatisticRow
): StoredImpactStatistic | null {
  if (!row || !isValidIntegerMetric(row.metricValue)) {
    return null;
  }

  const metricKey = sanitizeLabelText(row.metricKey);
  const label = sanitizeLabelText(row.label);
  if (!metricKey || !label) {
    return null;
  }

  const rawDisplayOrder =
    typeof row.displayOrder === 'number' && Number.isFinite(row.displayOrder)
      ? Math.trunc(row.displayOrder)
      : 0;

  return {
    statId: String(row.statId || ''),
    metricKey,
    label,
    metricValue: row.metricValue,
    prefix: normalizeStatisticAffix(row.prefix, 'prefix'),
    suffix: normalizeStatisticAffix(row.suffix, 'suffix'),
    iconName: sanitizeLabelText(row.iconName) || null,
    displayOrder: rawDisplayOrder,
    isActive: Boolean(row.isActive),
    isVerified: Boolean(row.isVerified),
    sourceReference: sanitizeLabelText(row.sourceReference) || null,
    reportingPeriod: sanitizeLabelText(row.reportingPeriod) || null,
    updatedBy: typeof row.updatedBy === 'string' && row.updatedBy ? row.updatedBy : null,
    createdAt: String(row.createdAt || ''),
    updatedAt: String(row.updatedAt || ''),
  };
}

/**
 * Maps and validates a stored impact statistic row into a public VerifiedImpactStatistic.
 * Excludes unverified, inactive, sourceless, or invalid/contradictory records.
 */
export function toVerifiedPublicImpactStatistic(
  stored: StoredImpactStatistic
): VerifiedImpactStatistic | null {
  if (!stored.isActive || !stored.isVerified) {
    return null;
  }

  if (!stored.sourceReference || stored.sourceReference.trim().length === 0) {
    return null;
  }

  if (!isValidIntegerMetric(stored.metricValue)) {
    return null;
  }

  if (hasContradictoryAffixes(stored.prefix, stored.suffix)) {
    return null;
  }

  // Validate explicitly against non-null raw prefix/suffix overflow or invalid formatting
  const formattedValue = formatImpactStatisticValue(
    stored.metricValue,
    stored.prefix,
    stored.suffix
  );

  return {
    key: stored.metricKey,
    label: stored.label,
    value: stored.metricValue,
    prefix: stored.prefix,
    suffix: stored.suffix,
    formattedValue,
    iconName: stored.iconName,
    displayOrder: stored.displayOrder,
    provenance: {
      sourceReference: stored.sourceReference,
      reportingPeriod: stored.reportingPeriod,
    },
  };
}

/**
 * Retrieves only active, explicitly verified club statistics that have a documented
 * source reference, ordered deterministically by display_order ASC.
 *
 * - Never falls back to hardcoded mock IMPACT_METRICS constants.
 * - Never aggregates project_impact_metrics automatically.
 * - Degrades safely to [] on empty datasets or database errors.
 */
export function getVerifiedImpactStatistics(customDb?: DatabaseSync): VerifiedImpactStatistic[] {
  try {
    const db = resolveDb(customDb);

    const rows = db
      .prepare(
        `
        SELECT
          stat_id AS statId,
          metric_key AS metricKey,
          label,
          metric_value AS metricValue,
          prefix,
          suffix,
          icon_name AS iconName,
          display_order AS displayOrder,
          is_active AS isActive,
          is_verified AS isVerified,
          source_reference AS sourceReference,
          reporting_period AS reportingPeriod,
          updated_by AS updatedBy,
          created_at AS createdAt,
          updated_at AS updatedAt
        FROM impact_statistics
        WHERE is_active = ?
          AND is_verified = ?
          AND source_reference IS NOT NULL
          AND TRIM(source_reference) != ?
          AND metric_value >= ?
        ORDER BY display_order ASC, created_at ASC, metric_key ASC
      `
      )
      .all(1, 1, '', 0) as unknown as RawImpactStatisticRow[];

    const verifiedStats: VerifiedImpactStatistic[] = [];

    for (const row of rows) {
      // Preserve explicit null/overflow rejection when raw non-empty affixes exceed max length
      if (
        (typeof row.prefix === 'string' &&
          row.prefix.trim().length > 0 &&
          normalizeStatisticAffix(row.prefix, 'prefix') === null) ||
        (typeof row.suffix === 'string' &&
          row.suffix.trim().length > 0 &&
          normalizeStatisticAffix(row.suffix, 'suffix') === null)
      ) {
        continue;
      }

      if (hasContradictoryAffixes(row.prefix, row.suffix)) {
        continue;
      }

      const stored = mapRowToStoredImpactStatistic(row);
      if (!stored) continue;

      const publicStat = toVerifiedPublicImpactStatistic(stored);
      if (publicStat) {
        verifiedStats.push(publicStat);
      }
    }

    return verifiedStats;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown database error';
    console.error('[ImpactStatisticsRepository] Failed to fetch verified statistics:', message);
    return [];
  }
}
