/**
 * src/lib/seo.ts
 * Shared SEO Configuration, Metadata & Canonical URL Helpers
 *
 * Story: LBW-87 (SEO basics: titles, meta descriptions, Open Graph, sitemap, robots.txt)
 */

export const SITE_NAME = 'Lions Club of Balangoda';
export const DEFAULT_SITE_URL = 'https://lionsclubbalangoda.org';
export const DEFAULT_OG_DESCRIPTION =
  'Official community portal for Lions Club of Balangoda (District 306). Explore humanitarian service projects, news, leadership directory, and volunteer opportunities.';

/**
 * Resolves the canonical site base URL without a trailing slash.
 * Uses NEXT_PUBLIC_APP_URL when configured, falling back to the club's primary domain.
 */
export function getSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!configured) {
    return DEFAULT_SITE_URL;
  }

  try {
    const parsed = new URL(configured);
    return `${parsed.protocol}//${parsed.host}${parsed.pathname}`.replace(/\/+$/, '');
  } catch {
    return DEFAULT_SITE_URL;
  }
}

/**
 * Builds an absolute canonical URL for a given route path.
 */
export function buildCanonicalUrl(routePath: string): string {
  const base = getSiteUrl();
  const normalizedPath = routePath.startsWith('/') ? routePath : `/${routePath}`;
  return normalizedPath === '/' ? base : `${base}${normalizedPath}`;
}

/**
 * Normalizes a meta description to clean plain text within ~160 characters.
 */
export function normalizeMetaDescription(
  raw: string | null | undefined,
  fallback = DEFAULT_OG_DESCRIPTION,
  maxLength = 160
): string {
  const cleaned = (raw || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return fallback;
  }

  if (cleaned.length <= maxLength) {
    return cleaned;
  }

  return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`;
}

/**
 * Ensures an image URL is absolute for Open Graph consumers.
 */
export function resolveOgImageUrl(imageUrl: string | null | undefined): string | undefined {
  if (!imageUrl || !imageUrl.trim()) {
    return undefined;
  }

  const trimmed = imageUrl.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }

  return buildCanonicalUrl(trimmed);
}
