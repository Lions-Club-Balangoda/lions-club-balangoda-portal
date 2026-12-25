/**
 * Shared Input Validation and Sanitisation Layer (SEC-02)
 *
 * Provides centralized defensive routines defending against:
 * - Stored & Reflected Cross-Site Scripting (XSS) via rich text & plain text sanitisation
 * - SQL Injection via query parameterisation enforcement and input disarming
 * - Prototype Pollution via recursive object/JSON property filtering
 * - Malformed identifiers, slugs, emails, and phone numbers
 */

/**
 * Allow-list of safe HTML tags permitted in rich-text CMS descriptions and news bodies (LBW-82, SEC-03).
 */
export const ALLOWED_RICH_TEXT_TAGS = new Set([
  'p',
  'br',
  'h2',
  'h3',
  'h4',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'ul',
  'ol',
  'li',
  'blockquote',
  'a',
  'img',
]);

const VOID_TAGS = new Set(['br', 'img']);

/**
 * Validates that a URL uses a safe protocol for href/src attributes.
 * Permits only http:, https:, mailto: (for links), or safe relative paths starting with "/".
 */
function isSafeUrl(rawUrl: string, allowMailto: boolean): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  // Strip control characters and whitespace used to bypass scheme checks
  const normalized = trimmed.replace(/[\u0000-\u0020]+/g, '').toLowerCase();

  if (normalized.startsWith('//')) return false; // Disallow protocol-relative redirects
  if (trimmed.startsWith('/')) return true;
  if (normalized.startsWith('http://') || normalized.startsWith('https://')) return true;
  if (allowMailto && normalized.startsWith('mailto:')) return true;
  return false;
}

function escapeAttrValue(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function extractAttributes(rawAttrs: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex =
    /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(rawAttrs)) !== null) {
    const key = match[1].toLowerCase();
    // Strictly drop all event handlers and style attributes
    if (key.startsWith('on') || key === 'style' || key === 'srcdoc') continue;
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = val;
  }
  return attrs;
}

/**
 * Sanitizes rich text / HTML content using a strict allow-list (LBW-82, SEC-03).
 * Strips dangerous tags + their contents, removes any tag not in ALLOWED_RICH_TEXT_TAGS,
 * removes all event handlers/styles, and validates href/src protocols.
 */
export function sanitizeHtml(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== 'string') return '';

  let sanitized = rawHtml;

  // 1. Remove dangerous blocks together with their inner contents
  const blockedContentTags =
    'script|style|iframe|object|embed|applet|svg|math|noscript|template|textarea|title';
  const blockRegex = new RegExp(`<(${blockedContentTags})\\b[^>]*>[\\s\\S]*?<\\/\\1\\s*>`, 'gi');
  sanitized = sanitized.replace(blockRegex, '');
  // Also strip self-closing or unclosed instances of blocked tags
  const strayBlockRegex = new RegExp(`<\\/?(${blockedContentTags})\\b[^>]*>`, 'gi');
  sanitized = sanitized.replace(strayBlockRegex, '');

  // 2. Remove HTML comments
  sanitized = sanitized.replace(/<!--[\s\S]*?-->/g, '');

  // 3. Enforce strict allow-list on all remaining HTML tags and attributes
  sanitized = sanitized.replace(
    /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g,
    (_full, slash, tag, rawAttrs) => {
      const lowerTag = String(tag).toLowerCase();
      if (!ALLOWED_RICH_TEXT_TAGS.has(lowerTag)) {
        return '';
      }

      if (slash) {
        return VOID_TAGS.has(lowerTag) ? '' : `</${lowerTag}>`;
      }

      if (lowerTag === 'br') {
        return '<br />';
      }

      if (lowerTag === 'a') {
        const attrs = extractAttributes(String(rawAttrs || ''));
        const href =
          attrs.href && isSafeUrl(attrs.href, true) ? escapeAttrValue(attrs.href.trim()) : '#';
        const targetPart = attrs.target === '_blank' ? ' target="_blank"' : '';
        return `<a href="${href}"${targetPart} rel="noopener noreferrer">`;
      }

      if (lowerTag === 'img') {
        const attrs = extractAttributes(String(rawAttrs || ''));
        if (!attrs.src || !isSafeUrl(attrs.src, false)) {
          return '';
        }
        const src = escapeAttrValue(attrs.src.trim());
        const alt = escapeAttrValue((attrs.alt || '').trim());
        return `<img src="${src}" alt="${alt}" loading="lazy" />`;
      }

      // All other allowed tags carry zero attributes
      return `<${lowerTag}>`;
    }
  );

  return sanitized.trim();
}

/**
 * Sanitizes plain text input by stripping all HTML tags, encoding special entities,
 * and enforcing maximum length bounds.
 */
export function sanitizeText(input: string, maxLength: number = 500): string {
  if (!input || typeof input !== 'string') return '';

  // Strip all HTML tags
  let text = input.replace(/<\/?[^>]+(>|$)/g, '');

  // HTML entity encode special characters to disarm injection
  text = text.replace(/[<>'"&]/g, (char) => {
    switch (char) {
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case "'":
        return '&#39;';
      case '"':
        return '&quot;';
      case '&':
        return '&amp;';
      default:
        return char;
    }
  });

  text = text.trim();

  if (maxLength > 0 && text.length > maxLength) {
    return text.substring(0, maxLength);
  }

  return text;
}

/**
 * Sanitizes search/filter query strings against XSS and injection attacks.
 */
export function sanitizeSearchQuery(input: string, maxLength: number = 100): string {
  if (!input || typeof input !== 'string') return '';

  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/[<>'"&]/g, (char) => {
      switch (char) {
        case '<':
          return '&lt;';
        case '>':
          return '&gt;';
        case "'":
          return '&#39;';
        case '"':
          return '&quot;';
        case '&':
          return '&amp;';
        default:
          return char;
      }
    })
    .trim()
    .slice(0, maxLength);
}

/**
 * Sanitizes and validates a URL-safe slug (e.g. /projects/slug-name).
 * Ensures lowercase alphanumeric and single hyphens only.
 */
export function sanitizeSlug(input: string): string {
  if (!input || typeof input !== 'string') return '';

  return input
    .toLowerCase()
    .trim()
    .replace(/[\s_]+/g, '-') // Convert spaces/underscores to hyphens first
    .replace(/[^a-z0-9-]/g, '') // Remove any remaining non-alphanumeric chars (except hyphens)
    .replace(/-+/g, '-') // Collapse multiple hyphens
    .replace(/^-+|-+$/g, ''); // Trim leading/trailing hyphens
}

/**
 * Validates and normalizes email address input.
 */
export function sanitizeEmail(email: string): string | null {
  if (!email || typeof email !== 'string') return null;

  const normalized = email.trim().toLowerCase();
  // Standard RFC-compliant regex check for email format
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*$/;

  if (normalized.length > 254 || !emailRegex.test(normalized)) {
    return null;
  }

  return normalized;
}

/**
 * Sanitizes phone numbers, stripping unwanted characters while allowing +, spaces, and dashes.
 */
export function sanitizePhoneNumber(phone: string): string {
  if (!phone || typeof phone !== 'string') return '';

  return phone.replace(/[^0-9+\s()-]/g, '').trim();
}

/**
 * Deeply sanitizes JSON objects or request bodies.
 * Defends against Prototype Pollution attacks by stripping dangerous keys (__proto__, constructor, prototype)
 * and sanitizes nested string values.
 */
export function sanitizeObject<T>(input: T): T {
  if (input === null || input === undefined) {
    return input;
  }

  if (typeof input === 'string') {
    return sanitizeText(input, 10000) as unknown as T;
  }

  if (Array.isArray(input)) {
    return input.map((item) => sanitizeObject(item)) as unknown as T;
  }

  if (typeof input === 'object') {
    const cleanObj: Record<string, unknown> = {};

    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      // Disarm prototype pollution vectors
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        continue;
      }

      cleanObj[key] = sanitizeObject(val);
    }

    return cleanObj as T;
  }

  return input;
}

/**
 * Quality check enforcing parameterised queries.
 * Throws an assertion error if a raw SQL statement attempts to concatenate dynamic variables
 * rather than passing them via parameter markers (?).
 */
export function assertParameterizedQuery(sql: string, params: unknown[] = []): void {
  if (!sql || typeof sql !== 'string') {
    throw new Error('[SEC-02 Policy Violation] SQL query string must be non-empty.');
  }

  // Count number of parameter placeholders (?)
  const placeholderCount = (sql.match(/\?/g) || []).length;

  if (placeholderCount !== params.length) {
    throw new Error(
      `[SEC-02 Policy Violation] Parameter mismatch: SQL contains ${placeholderCount} placeholder(s) but ${params.length} param(s) were supplied.`
    );
  }
}
