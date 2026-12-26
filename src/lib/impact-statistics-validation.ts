/**
 * src/lib/impact-statistics-validation.ts
 * Shared Client & Server Validation for Admin Homepage Impact Statistics (LBW-83)
 *
 * Security Standards: SEC-02 (Strict Input Validation & Sanitization)
 */

import {
  MAX_STATISTIC_AFFIX_LENGTH,
  hasContradictoryAffixes,
  normalizeStatisticAffix,
} from './impact-statistics-format.ts';
import type {
  ImpactStatisticCreateInput,
  ImpactStatisticReorderInput,
  ImpactStatisticUpdateInput,
  ImpactStatisticValidationResult,
} from '../types/homepage.ts';

export const MAX_STATISTIC_LABEL_LENGTH = 120;
export const MAX_STATISTIC_KEY_LENGTH = 80;
export const MAX_STATISTIC_SOURCE_LENGTH = 500;
export const MAX_STATISTIC_PERIOD_LENGTH = 100;
export const MAX_STATISTIC_ICON_LENGTH = 50;
export const MAX_STATISTIC_VALUE = 1_000_000_000_000;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Strips script tags, HTML tags, and ASCII control characters while collapsing outer whitespace.
 */
export function sanitizeStatisticText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<\/?[^>]+>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();
}

/**
 * Generates a safe snake_case metric_key from a human-readable statistic label.
 */
export function slugifyMetricKey(label: string): string {
  const cleaned = sanitizeStatisticText(label)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!cleaned) {
    return `metric_${Date.now().toString(36)}`;
  }
  return cleaned.slice(0, MAX_STATISTIC_KEY_LENGTH).replace(/_+$/g, '') || 'metric';
}

function parseNonNegativeInteger(
  raw: unknown,
  fieldLabel: string
): { valid: true; value: number } | { valid: false; error: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { valid: false, error: `${fieldLabel} is required.` };
  }

  let parsed: number;
  if (typeof raw === 'number') {
    parsed = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) {
      return { valid: false, error: `${fieldLabel} is required.` };
    }
    if (!/^-?\d+(\.\d+)?$/.test(trimmed)) {
      return { valid: false, error: `${fieldLabel} must be a valid non-negative whole number.` };
    }
    parsed = Number(trimmed);
  } else {
    return { valid: false, error: `${fieldLabel} must be a number.` };
  }

  if (!Number.isFinite(parsed)) {
    return { valid: false, error: `${fieldLabel} must be a finite number.` };
  }
  if (parsed < 0) {
    return { valid: false, error: `${fieldLabel} cannot be negative.` };
  }
  if (!Number.isInteger(parsed)) {
    return { valid: false, error: `${fieldLabel} must be a whole number.` };
  }
  if (parsed > MAX_STATISTIC_VALUE) {
    return {
      valid: false,
      error: `${fieldLabel} cannot exceed ${MAX_STATISTIC_VALUE.toLocaleString('en-US')}.`,
    };
  }

  return { valid: true, value: parsed };
}

function validateAffixField(
  raw: unknown,
  kind: 'prefix' | 'suffix',
  errors: Record<string, string>
): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  if (typeof raw !== 'string') {
    errors[kind] = `${kind === 'prefix' ? 'Prefix' : 'Suffix'} must be text.`;
    return null;
  }
  // Remove HTML/script/control chars while preserving intentional inner/edge spacing
  const stripped = raw
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<\/?[^>]+>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '');
  if (!stripped.trim()) {
    return null;
  }
  const normalized = normalizeStatisticAffix(stripped, kind);
  if (normalized === null) {
    errors[kind] =
      `${kind === 'prefix' ? 'Prefix' : 'Suffix'} must be ${MAX_STATISTIC_AFFIX_LENGTH} characters or fewer.`;
    return null;
  }
  return normalized;
}

/**
 * Validates and sanitizes payload for creating a new homepage impact statistic.
 */
export function validateImpactStatisticCreateInput(
  raw: unknown
): ImpactStatisticValidationResult<ImpactStatisticCreateInput> {
  if (!isPlainObject(raw)) {
    return {
      isValid: false,
      errors: { form: 'Request payload must be a JSON object.' },
    };
  }

  const errors: Record<string, string> = {};

  // Label (required)
  const label = typeof raw.label === 'string' ? sanitizeStatisticText(raw.label) : '';
  if (!label) {
    errors.label = 'Statistic label is required.';
  } else if (label.length > MAX_STATISTIC_LABEL_LENGTH) {
    errors.label = `Statistic label must be ${MAX_STATISTIC_LABEL_LENGTH} characters or fewer.`;
  }

  // Metric key (optional; generated from label when omitted)
  let metricKey: string | undefined;
  if (raw.metricKey !== undefined && raw.metricKey !== null && raw.metricKey !== '') {
    if (typeof raw.metricKey !== 'string') {
      errors.metricKey = 'Metric key must be text.';
    } else {
      const cleanedKey = sanitizeStatisticText(raw.metricKey).toLowerCase();
      if (!/^[a-z0-9][a-z0-9_-]*$/.test(cleanedKey)) {
        errors.metricKey =
          'Metric key may contain only lowercase letters, numbers, hyphens, and underscores.';
      } else if (cleanedKey.length > MAX_STATISTIC_KEY_LENGTH) {
        errors.metricKey = `Metric key must be ${MAX_STATISTIC_KEY_LENGTH} characters or fewer.`;
      } else {
        metricKey = cleanedKey;
      }
    }
  } else if (label) {
    metricKey = slugifyMetricKey(label);
  }

  // Numeric value (required, non-negative integer)
  const valueCheck = parseNonNegativeInteger(raw.metricValue, 'Numeric value');
  if (!valueCheck.valid) {
    errors.metricValue = valueCheck.error;
  }

  // Prefix / Suffix (optional)
  const prefix = validateAffixField(raw.prefix, 'prefix', errors);
  const suffix = validateAffixField(raw.suffix, 'suffix', errors);
  if (!errors.prefix && !errors.suffix && hasContradictoryAffixes(prefix, suffix)) {
    errors.prefix = 'Prefix and suffix combination is contradictory.';
  }

  // Icon name (optional)
  let iconName: string | null = null;
  if (raw.iconName !== undefined && raw.iconName !== null && raw.iconName !== '') {
    if (typeof raw.iconName !== 'string') {
      errors.iconName = 'Icon name must be text.';
    } else {
      const cleanedIcon = sanitizeStatisticText(raw.iconName);
      if (cleanedIcon.length > MAX_STATISTIC_ICON_LENGTH) {
        errors.iconName = `Icon name must be ${MAX_STATISTIC_ICON_LENGTH} characters or fewer.`;
      } else {
        iconName = cleanedIcon || null;
      }
    }
  }

  // Display order (optional)
  let displayOrder: number | undefined;
  if (raw.displayOrder !== undefined && raw.displayOrder !== null && raw.displayOrder !== '') {
    const orderCheck = parseNonNegativeInteger(raw.displayOrder, 'Display order');
    if (!orderCheck.valid) {
      errors.displayOrder = orderCheck.error;
    } else {
      displayOrder = orderCheck.value;
    }
  }

  // Active / Verified flags
  let isActive = true;
  if (raw.isActive !== undefined) {
    if (typeof raw.isActive !== 'boolean') {
      errors.isActive = 'Active status must be a boolean.';
    } else {
      isActive = raw.isActive;
    }
  }

  let sourceReference: string | null = null;
  if (raw.sourceReference !== undefined && raw.sourceReference !== null) {
    if (typeof raw.sourceReference !== 'string') {
      errors.sourceReference = 'Source note must be text.';
    } else {
      const cleanedSource = sanitizeStatisticText(raw.sourceReference);
      if (cleanedSource.length > MAX_STATISTIC_SOURCE_LENGTH) {
        errors.sourceReference = `Source note must be ${MAX_STATISTIC_SOURCE_LENGTH} characters or fewer.`;
      } else {
        sourceReference = cleanedSource || null;
      }
    }
  }

  let isVerified = Boolean(sourceReference);
  if (raw.isVerified !== undefined) {
    if (typeof raw.isVerified !== 'boolean') {
      errors.isVerified = 'Verified status must be a boolean.';
    } else {
      isVerified = raw.isVerified;
    }
  }

  if (isVerified && !sourceReference) {
    errors.sourceReference = 'A source note is required for verified homepage statistics.';
  }

  let reportingPeriod: string | null = null;
  if (raw.reportingPeriod !== undefined && raw.reportingPeriod !== null) {
    if (typeof raw.reportingPeriod !== 'string') {
      errors.reportingPeriod = 'Reporting period must be text.';
    } else {
      const cleanedPeriod = sanitizeStatisticText(raw.reportingPeriod);
      if (cleanedPeriod.length > MAX_STATISTIC_PERIOD_LENGTH) {
        errors.reportingPeriod = `Reporting period must be ${MAX_STATISTIC_PERIOD_LENGTH} characters or fewer.`;
      } else {
        reportingPeriod = cleanedPeriod || null;
      }
    }
  }

  if (Object.keys(errors).length > 0 || !valueCheck.valid) {
    return { isValid: false, errors };
  }

  return {
    isValid: true,
    errors: {},
    sanitizedData: {
      metricKey,
      label,
      metricValue: valueCheck.value,
      prefix,
      suffix,
      iconName,
      displayOrder,
      isActive,
      isVerified,
      sourceReference,
      reportingPeriod,
    },
  };
}

/**
 * Validates and sanitizes payload for updating an existing homepage impact statistic.
 * Accepts partial updates while validating every supplied field.
 */
export function validateImpactStatisticUpdateInput(
  raw: unknown
): ImpactStatisticValidationResult<ImpactStatisticUpdateInput> {
  if (!isPlainObject(raw)) {
    return {
      isValid: false,
      errors: { form: 'Request payload must be a JSON object.' },
    };
  }

  const errors: Record<string, string> = {};
  const sanitized: ImpactStatisticUpdateInput = {};

  if ('label' in raw && raw.label !== undefined) {
    const label = typeof raw.label === 'string' ? sanitizeStatisticText(raw.label) : '';
    if (!label) {
      errors.label = 'Statistic label is required.';
    } else if (label.length > MAX_STATISTIC_LABEL_LENGTH) {
      errors.label = `Statistic label must be ${MAX_STATISTIC_LABEL_LENGTH} characters or fewer.`;
    } else {
      sanitized.label = label;
    }
  }

  if ('metricKey' in raw && raw.metricKey !== undefined) {
    if (typeof raw.metricKey !== 'string') {
      errors.metricKey = 'Metric key must be text.';
    } else {
      const cleanedKey = sanitizeStatisticText(raw.metricKey).toLowerCase();
      if (!/^[a-z0-9][a-z0-9_-]*$/.test(cleanedKey)) {
        errors.metricKey =
          'Metric key may contain only lowercase letters, numbers, hyphens, and underscores.';
      } else if (cleanedKey.length > MAX_STATISTIC_KEY_LENGTH) {
        errors.metricKey = `Metric key must be ${MAX_STATISTIC_KEY_LENGTH} characters or fewer.`;
      } else {
        sanitized.metricKey = cleanedKey;
      }
    }
  }

  if ('metricValue' in raw && raw.metricValue !== undefined) {
    const valueCheck = parseNonNegativeInteger(raw.metricValue, 'Numeric value');
    if (!valueCheck.valid) {
      errors.metricValue = valueCheck.error;
    } else {
      sanitized.metricValue = valueCheck.value;
    }
  }

  if ('prefix' in raw && raw.prefix !== undefined) {
    sanitized.prefix = validateAffixField(raw.prefix, 'prefix', errors);
  }
  if ('suffix' in raw && raw.suffix !== undefined) {
    sanitized.suffix = validateAffixField(raw.suffix, 'suffix', errors);
  }
  if (
    !errors.prefix &&
    !errors.suffix &&
    'prefix' in sanitized &&
    'suffix' in sanitized &&
    hasContradictoryAffixes(sanitized.prefix, sanitized.suffix)
  ) {
    errors.prefix = 'Prefix and suffix combination is contradictory.';
  }

  if ('iconName' in raw && raw.iconName !== undefined) {
    if (raw.iconName === null || raw.iconName === '') {
      sanitized.iconName = null;
    } else if (typeof raw.iconName !== 'string') {
      errors.iconName = 'Icon name must be text.';
    } else {
      const cleanedIcon = sanitizeStatisticText(raw.iconName);
      if (cleanedIcon.length > MAX_STATISTIC_ICON_LENGTH) {
        errors.iconName = `Icon name must be ${MAX_STATISTIC_ICON_LENGTH} characters or fewer.`;
      } else {
        sanitized.iconName = cleanedIcon || null;
      }
    }
  }

  if ('displayOrder' in raw && raw.displayOrder !== undefined) {
    const orderCheck = parseNonNegativeInteger(raw.displayOrder, 'Display order');
    if (!orderCheck.valid) {
      errors.displayOrder = orderCheck.error;
    } else {
      sanitized.displayOrder = orderCheck.value;
    }
  }

  if ('isActive' in raw && raw.isActive !== undefined) {
    if (typeof raw.isActive !== 'boolean') {
      errors.isActive = 'Active status must be a boolean.';
    } else {
      sanitized.isActive = raw.isActive;
    }
  }

  if ('isVerified' in raw && raw.isVerified !== undefined) {
    if (typeof raw.isVerified !== 'boolean') {
      errors.isVerified = 'Verified status must be a boolean.';
    } else {
      sanitized.isVerified = raw.isVerified;
    }
  }

  if ('sourceReference' in raw && raw.sourceReference !== undefined) {
    if (raw.sourceReference === null) {
      sanitized.sourceReference = null;
    } else if (typeof raw.sourceReference !== 'string') {
      errors.sourceReference = 'Source note must be text.';
    } else {
      const cleanedSource = sanitizeStatisticText(raw.sourceReference);
      if (cleanedSource.length > MAX_STATISTIC_SOURCE_LENGTH) {
        errors.sourceReference = `Source note must be ${MAX_STATISTIC_SOURCE_LENGTH} characters or fewer.`;
      } else {
        sanitized.sourceReference = cleanedSource || null;
      }
    }
  }

  if ('reportingPeriod' in raw && raw.reportingPeriod !== undefined) {
    if (raw.reportingPeriod === null) {
      sanitized.reportingPeriod = null;
    } else if (typeof raw.reportingPeriod !== 'string') {
      errors.reportingPeriod = 'Reporting period must be text.';
    } else {
      const cleanedPeriod = sanitizeStatisticText(raw.reportingPeriod);
      if (cleanedPeriod.length > MAX_STATISTIC_PERIOD_LENGTH) {
        errors.reportingPeriod = `Reporting period must be ${MAX_STATISTIC_PERIOD_LENGTH} characters or fewer.`;
      } else {
        sanitized.reportingPeriod = cleanedPeriod || null;
      }
    }
  }

  if (Object.keys(sanitized).length === 0 && Object.keys(errors).length === 0) {
    errors.form = 'At least one field must be provided for update.';
  }

  if (Object.keys(errors).length > 0) {
    return { isValid: false, errors };
  }

  return { isValid: true, errors: {}, sanitizedData: sanitized };
}

/**
 * Validates and sanitizes payload for reordering homepage impact statistics.
 */
export function validateImpactStatisticReorderInput(
  raw: unknown
): ImpactStatisticValidationResult<ImpactStatisticReorderInput> {
  if (!isPlainObject(raw)) {
    return {
      isValid: false,
      errors: { form: 'Request payload must be a JSON object.' },
    };
  }

  if (!Array.isArray(raw.orderedIds) || raw.orderedIds.length === 0) {
    return {
      isValid: false,
      errors: { orderedIds: 'orderedIds must be a non-empty array of statistic IDs.' },
    };
  }

  const seen = new Set<string>();
  const orderedIds: string[] = [];

  for (const item of raw.orderedIds) {
    if (typeof item !== 'string') {
      return {
        isValid: false,
        errors: { orderedIds: 'Every statistic ID in orderedIds must be a string.' },
      };
    }
    const cleanId = item.trim();
    if (!cleanId) {
      return {
        isValid: false,
        errors: { orderedIds: 'Statistic IDs in orderedIds cannot be blank.' },
      };
    }
    if (seen.has(cleanId)) {
      return {
        isValid: false,
        errors: { orderedIds: 'orderedIds must not contain duplicate statistic IDs.' },
      };
    }
    seen.add(cleanId);
    orderedIds.push(cleanId);
  }

  return {
    isValid: true,
    errors: {},
    sanitizedData: { orderedIds },
  };
}
