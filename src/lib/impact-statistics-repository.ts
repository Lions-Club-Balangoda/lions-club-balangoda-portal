/**
 * src/lib/impact-statistics-repository.ts
 * Verified Club Impact Statistics Repository Layer
 *
 * Story: LBW-57 (Homepage dynamic verified impact counters)
 * Security Standards: SEC-02 (Parameterized SQL), Safe Degradation
 */

import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { getDatabase } from './db.ts';
import {
  formatImpactStatisticValue,
  hasContradictoryAffixes,
  normalizeStatisticAffix,
} from './impact-statistics-format.ts';
import { slugifyMetricKey } from './impact-statistics-validation.ts';
import type {
  ImpactStatisticCreateInput,
  ImpactStatisticUpdateInput,
  StoredImpactStatistic,
  VerifiedImpactStatistic,
} from '../types/homepage.ts';

export class ImpactStatisticDuplicateKeyError extends Error {
  constructor(metricKey: string) {
    super(`An impact statistic with key "${metricKey}" already exists.`);
    this.name = 'ImpactStatisticDuplicateKeyError';
  }
}

export class ImpactStatisticNotFoundError extends Error {
  constructor(statId: string) {
    super(`Impact statistic "${statId}" was not found.`);
    this.name = 'ImpactStatisticNotFoundError';
  }
}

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

const ADMIN_SELECT_COLUMNS = `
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
`;

function resolveValidUpdatedBy(db: DatabaseSync, updatedBy?: string | null): string | null {
  if (!updatedBy || typeof updatedBy !== 'string' || !updatedBy.trim()) {
    return null;
  }
  const existingUser = db
    .prepare('SELECT user_id FROM users WHERE user_id = ? LIMIT 1')
    .get(updatedBy.trim()) as { user_id: string } | undefined;
  return existingUser ? existingUser.user_id : null;
}

/**
 * Returns all impact statistics (including inactive and unverified records) for the Admin CMS,
 * ordered deterministically by display_order ASC.
 */
export function getAllImpactStatisticsForAdmin(customDb?: DatabaseSync): StoredImpactStatistic[] {
  const db = resolveDb(customDb);
  const rows = db
    .prepare(
      `
      SELECT ${ADMIN_SELECT_COLUMNS}
      FROM impact_statistics
      ORDER BY display_order ASC, created_at ASC, metric_key ASC
    `
    )
    .all() as unknown as RawImpactStatisticRow[];

  const results: StoredImpactStatistic[] = [];
  for (const row of rows) {
    const mapped = mapRowToStoredImpactStatistic(row);
    if (mapped) {
      results.push(mapped);
    }
  }
  return results;
}

/**
 * Retrieves a single impact statistic by its primary stat_id.
 */
export function getImpactStatisticById(
  statId: string,
  customDb?: DatabaseSync
): StoredImpactStatistic | null {
  if (!statId || typeof statId !== 'string') return null;
  const db = resolveDb(customDb);
  const row = db
    .prepare(
      `
      SELECT ${ADMIN_SELECT_COLUMNS}
      FROM impact_statistics
      WHERE stat_id = ?
      LIMIT 1
    `
    )
    .get(statId.trim()) as unknown as RawImpactStatisticRow | undefined;

  return row ? mapRowToStoredImpactStatistic(row) : null;
}

/**
 * Creates a new impact statistic record using parameterized SQL.
 */
export function createImpactStatistic(
  input: ImpactStatisticCreateInput,
  updatedBy?: string | null,
  customDb?: DatabaseSync
): StoredImpactStatistic {
  const db = resolveDb(customDb);
  const statId = `stat-${crypto.randomUUID()}`;
  const metricKey = (input.metricKey && input.metricKey.trim()) || slugifyMetricKey(input.label);

  const existingKey = db
    .prepare('SELECT stat_id FROM impact_statistics WHERE metric_key = ? LIMIT 1')
    .get(metricKey) as { stat_id: string } | undefined;
  if (existingKey) {
    throw new ImpactStatisticDuplicateKeyError(metricKey);
  }

  const maxOrderRow = db
    .prepare('SELECT COALESCE(MAX(display_order), -1) AS maxOrder FROM impact_statistics')
    .get() as { maxOrder: number };
  const displayOrder =
    typeof input.displayOrder === 'number' && Number.isInteger(input.displayOrder)
      ? input.displayOrder
      : Number(maxOrderRow?.maxOrder ?? -1) + 1;

  const prefix = normalizeStatisticAffix(input.prefix, 'prefix');
  const suffix = normalizeStatisticAffix(input.suffix, 'suffix');
  if (hasContradictoryAffixes(prefix, suffix)) {
    throw new Error('Contradictory prefix and suffix affixes are not permitted.');
  }

  const safeUpdatedBy = resolveValidUpdatedBy(db, updatedBy);
  const sourceReference = input.sourceReference?.trim() || null;
  const reportingPeriod = input.reportingPeriod?.trim() || null;
  const iconName = input.iconName?.trim() || null;
  const isActive = input.isActive !== undefined ? (input.isActive ? 1 : 0) : 1;
  const isVerified = input.isVerified !== undefined ? (input.isVerified ? 1 : 0) : 0;

  if (isVerified === 1 && !sourceReference) {
    throw new Error('A source note is required for verified homepage statistics.');
  }

  db.prepare(
    `
    INSERT INTO impact_statistics (
      stat_id, metric_key, label, metric_value, prefix, suffix, icon_name,
      display_order, is_active, is_verified, source_reference, reporting_period, updated_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
  ).run(
    statId,
    metricKey,
    input.label.trim(),
    input.metricValue,
    prefix,
    suffix,
    iconName,
    displayOrder,
    isActive,
    isVerified,
    sourceReference,
    reportingPeriod,
    safeUpdatedBy
  );

  const created = getImpactStatisticById(statId, db);
  if (!created) {
    throw new Error('Failed to load newly created impact statistic.');
  }
  return created;
}

/**
 * Updates an existing impact statistic record while preserving untouched fields.
 */
export function updateImpactStatistic(
  statId: string,
  input: ImpactStatisticUpdateInput,
  updatedBy?: string | null,
  customDb?: DatabaseSync
): StoredImpactStatistic | null {
  const db = resolveDb(customDb);
  const existing = getImpactStatisticById(statId, db);
  if (!existing) {
    return null;
  }

  const nextMetricKey =
    input.metricKey !== undefined ? input.metricKey.trim().toLowerCase() : existing.metricKey;
  if (nextMetricKey !== existing.metricKey) {
    const conflict = db
      .prepare(
        'SELECT stat_id FROM impact_statistics WHERE metric_key = ? AND stat_id != ? LIMIT 1'
      )
      .get(nextMetricKey, existing.statId) as { stat_id: string } | undefined;
    if (conflict) {
      throw new ImpactStatisticDuplicateKeyError(nextMetricKey);
    }
  }

  const nextPrefix =
    input.prefix !== undefined ? normalizeStatisticAffix(input.prefix, 'prefix') : existing.prefix;
  const nextSuffix =
    input.suffix !== undefined ? normalizeStatisticAffix(input.suffix, 'suffix') : existing.suffix;
  if (hasContradictoryAffixes(nextPrefix, nextSuffix)) {
    throw new Error('Contradictory prefix and suffix affixes are not permitted.');
  }

  const nextLabel = input.label !== undefined ? input.label.trim() : existing.label;
  const nextMetricValue =
    input.metricValue !== undefined ? input.metricValue : existing.metricValue;
  const nextIconName =
    input.iconName !== undefined ? input.iconName?.trim() || null : existing.iconName;
  const nextDisplayOrder =
    input.displayOrder !== undefined ? input.displayOrder : existing.displayOrder;
  const nextIsActive = input.isActive !== undefined ? input.isActive : existing.isActive;
  const nextSourceReference =
    input.sourceReference !== undefined
      ? input.sourceReference?.trim() || null
      : existing.sourceReference;
  const nextIsVerified = input.isVerified !== undefined ? input.isVerified : existing.isVerified;
  const nextReportingPeriod =
    input.reportingPeriod !== undefined
      ? input.reportingPeriod?.trim() || null
      : existing.reportingPeriod;

  if (nextIsVerified && !nextSourceReference) {
    throw new Error('A source note is required for verified homepage statistics.');
  }

  const safeUpdatedBy = resolveValidUpdatedBy(db, updatedBy);

  db.prepare(
    `
    UPDATE impact_statistics
    SET
      metric_key = ?,
      label = ?,
      metric_value = ?,
      prefix = ?,
      suffix = ?,
      icon_name = ?,
      display_order = ?,
      is_active = ?,
      is_verified = ?,
      source_reference = ?,
      reporting_period = ?,
      updated_by = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE stat_id = ?
  `
  ).run(
    nextMetricKey,
    nextLabel,
    nextMetricValue,
    nextPrefix,
    nextSuffix,
    nextIconName,
    nextDisplayOrder,
    nextIsActive ? 1 : 0,
    nextIsVerified ? 1 : 0,
    nextSourceReference,
    nextReportingPeriod,
    safeUpdatedBy,
    existing.statId
  );

  return getImpactStatisticById(existing.statId, db);
}

/**
 * Atomically updates display_order for the supplied statistic IDs inside a transaction.
 * Rejects any missing ID without mutating existing ordering.
 */
export function reorderImpactStatistics(
  orderedIds: string[],
  updatedBy?: string | null,
  customDb?: DatabaseSync
): StoredImpactStatistic[] {
  const db = resolveDb(customDb);
  const safeUpdatedBy = resolveValidUpdatedBy(db, updatedBy);

  db.exec('BEGIN IMMEDIATE;');
  try {
    const checkStmt = db.prepare('SELECT stat_id FROM impact_statistics WHERE stat_id = ? LIMIT 1');
    for (const id of orderedIds) {
      const found = checkStmt.get(id) as { stat_id: string } | undefined;
      if (!found) {
        throw new ImpactStatisticNotFoundError(id);
      }
    }

    const updateStmt = db.prepare(
      `
      UPDATE impact_statistics
      SET display_order = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP
      WHERE stat_id = ?
    `
    );

    for (let i = 0; i < orderedIds.length; i++) {
      updateStmt.run(i, safeUpdatedBy, orderedIds[i]);
    }

    db.exec('COMMIT;');
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // Ignore rollback error if transaction is already closed
    }
    throw err;
  }

  return getAllImpactStatisticsForAdmin(db);
}

/**
 * Deletes an impact statistic by stat_id. Returns true if a row was removed.
 */
export function deleteImpactStatistic(statId: string, customDb?: DatabaseSync): boolean {
  if (!statId || typeof statId !== 'string') return false;
  const db = resolveDb(customDb);
  const result = db.prepare('DELETE FROM impact_statistics WHERE stat_id = ?').run(statId.trim());
  return Number(result.changes || 0) > 0;
}
