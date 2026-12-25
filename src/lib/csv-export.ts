/**
 * src/lib/csv-export.ts
 * Reusable RFC 4180 CSV Serialization & Formula-Injection Protection (LBW-63)
 *
 * Security & Compatibility:
 * - Prepends UTF-8 BOM (\uFEFF) for reliable Sinhala/Tamil rendering in Excel & Google Sheets.
 * - Uses CRLF (\r\n) line endings per RFC 4180.
 * - Neutralizes formula injection across leading dangerous ASCII chars (=, +, -, @, \t, \r, \n),
 *   leading whitespace/control chars before them, and full-width variants (＝, ＋, －, ＠).
 * - Never logs cell contents or personal data.
 */

export const UTF8_BOM = '\uFEFF';
export const MAX_CSV_EXPORT_ROWS = 10_000;

export class CsvExportLimitExceededError extends Error {
  readonly maxRows: number;
  constructor(maxRows = MAX_CSV_EXPORT_ROWS) {
    super(
      `Export exceeds the maximum limit of ${maxRows.toLocaleString()} records. Please narrow your filters and try again.`
    );
    this.name = 'CsvExportLimitExceededError';
    this.maxRows = maxRows;
  }
}

export const CSV_PRIVATE_NO_CACHE_HEADERS: Record<string, string> = {
  'Content-Type': 'text/csv; charset=utf-8',
  'Cache-Control': 'no-store, no-cache, must-revalidate, private',
  Pragma: 'no-cache',
  Expires: '0',
  'X-Content-Type-Options': 'nosniff',
};

/**
 * Matches formula-triggering characters at the start of a cell, even after
 * leading ASCII whitespace or control characters, including full-width variants.
 */
const DANGEROUS_FORMULA_PREFIX =
  /^[\u0000-\u0020\u00A0\u2000-\u200B\uFEFF]*[=+\-@\t\r\n\uFF1D\uFF0B\uFF0D\uFF20]/;

/**
 * Neutralizes spreadsheet formula injection in untrusted text values.
 */
export function neutralizeCsvFormula(value: string): string {
  if (!value) return '';
  if (DANGEROUS_FORMULA_PREFIX.test(value)) {
    return `'${value}`;
  }
  return value;
}

/**
 * Formats and quotes a single cell value safely per RFC 4180 with formula neutralization.
 */
export function escapeCsvCell(rawValue: unknown): string {
  if (rawValue === null || rawValue === undefined) {
    return '';
  }

  const stringValue = String(rawValue);
  const safeValue = neutralizeCsvFormula(stringValue);

  const needsQuoting =
    safeValue.includes('"') ||
    safeValue.includes(',') ||
    safeValue.includes('\n') ||
    safeValue.includes('\r') ||
    safeValue.startsWith("'");

  if (needsQuoting) {
    return `"${safeValue.replace(/"/g, '""')}"`;
  }

  return safeValue;
}

/**
 * Serializes headers and rows into a UTF-8 BOM + CRLF RFC 4180 CSV string.
 * When rows is empty, returns a header-only CSV.
 */
export function serializeCsv(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<unknown>>
): string {
  const lines: string[] = [headers.map((h) => escapeCsvCell(h)).join(',')];
  for (const row of rows) {
    lines.push(row.map((cell) => escapeCsvCell(cell)).join(','));
  }
  return `${UTF8_BOM}${lines.join('\r\n')}`;
}

/**
 * Builds a dated attachment filename safe for Content-Disposition headers.
 */
export function buildCsvFilename(prefix: 'volunteers' | 'inquiries', date = new Date()): string {
  const isoDay = date.toISOString().slice(0, 10);
  return `lions_club_${prefix}_export_${isoDay}.csv`;
}

/**
 * Parses a YYYY-MM-DD or ISO-8601 date-range boundary into a normalized UTC ISO string.
 * - `from` with YYYY-MM-DD becomes YYYY-MM-DDT00:00:00.000Z (inclusive start of UTC day).
 * - `to` with YYYY-MM-DD becomes YYYY-MM-DDT23:59:59.999Z (inclusive end of UTC day).
 */
export function parseIsoDateBoundary(
  raw: string | null | undefined,
  bound: 'from' | 'to'
): { value?: string; error?: string } {
  if (!raw || !raw.trim()) return {};
  const trimmed = raw.trim();

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const suffix = bound === 'from' ? 'T00:00:00.000Z' : 'T23:59:59.999Z';
    const parsed = new Date(`${trimmed}${suffix}`);
    if (Number.isNaN(parsed.getTime())) {
      return { error: `Invalid "${bound}" date value.` };
    }
    return { value: parsed.toISOString() };
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return { error: `Invalid "${bound}" date format. Use YYYY-MM-DD or ISO-8601.` };
  }
  return { value: parsed.toISOString() };
}
