/**
 * src/lib/impact-statistics-format.ts
 * Deterministic Server & Client Number Formatting for Club Impact Statistics
 *
 * Story: LBW-57 (Homepage verified impact statistics counters)
 */

const INTEGER_FORMATTER = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
});

export const MAX_STATISTIC_AFFIX_LENGTH = 10;

/**
 * Normalizes an optional prefix or suffix while preserving deliberate trailing spaces
 * in word/currency prefixes (e.g. 'Over ', 'LKR ') and deliberate leading spaces in
 * unit suffixes (e.g. ' km', ' trees'), while collapsing blank strings to null.
 */
export function normalizeStatisticAffix(raw: unknown, kind: 'prefix' | 'suffix'): string | null {
  if (typeof raw !== 'string') return null;

  const normalized = kind === 'prefix' ? raw.trimStart() : raw.trimEnd();
  if (!normalized || !normalized.trim()) {
    return null;
  }

  if (normalized.length > MAX_STATISTIC_AFFIX_LENGTH) {
    return null;
  }

  return normalized;
}

/**
 * Detects contradictory or nonsensical prefix/suffix combinations
 * (e.g. '<' with '+', duplicate '+' symbols, or negative '-' prefix).
 */
export function hasContradictoryAffixes(prefix?: string | null, suffix?: string | null): boolean {
  const cleanPrefix = typeof prefix === 'string' ? prefix.trim() : '';
  const cleanSuffix = typeof suffix === 'string' ? suffix.trim() : '';

  if (cleanPrefix.startsWith('-')) {
    return true;
  }
  if (cleanPrefix === '<' && cleanSuffix === '+') {
    return true;
  }
  if (cleanPrefix === '+' && cleanSuffix === '+') {
    return true;
  }
  if (
    (cleanPrefix === '>' && cleanSuffix === '<') ||
    (cleanPrefix === '<' && cleanSuffix === '>')
  ) {
    return true;
  }
  if (cleanPrefix && cleanPrefix === cleanSuffix) {
    return true;
  }

  return false;
}

/**
 * Deterministically formats a verified non-negative integer statistic with
 * en-US thousands separators and optional verified prefix/suffix affixes.
 * Does not automatically inject '+' when no suffix is specified.
 */
export function formatImpactStatisticValue(
  value: number,
  prefix?: string | null,
  suffix?: string | null
): string {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    !Number.isInteger(value) ||
    value < 0
  ) {
    throw new RangeError('Impact statistic metric_value must be a finite non-negative integer.');
  }

  const normalizedPrefix = normalizeStatisticAffix(prefix, 'prefix');
  const normalizedSuffix = normalizeStatisticAffix(suffix, 'suffix');

  if (hasContradictoryAffixes(normalizedPrefix, normalizedSuffix)) {
    throw new Error('Contradictory prefix and suffix affixes are not permitted.');
  }

  const formattedNumber = INTEGER_FORMATTER.format(value);
  return `${normalizedPrefix ?? ''}${formattedNumber}${normalizedSuffix ?? ''}`;
}
