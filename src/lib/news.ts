import type { NewsItem, NewsFilterCriteria } from '../types/news.ts';
import { SEED_NEWS } from '../data/mock-news.ts';

/**
 * Sanitizes rich text / HTML content to defend against XSS attacks (SEC-02, SEC-03).
 * Removes executable script tags, event handlers, and unsafe protocols while preserving safe formatting tags.
 */
import { sanitizeHtml } from './security/sanitization.ts';

/**
 * Sanitizes news content using the shared strict allow-list HTML sanitizer (LBW-82, SEC-03).
 */
export function sanitizeNewsContent(rawHtml: string): string {
  return sanitizeHtml(rawHtml);
}

/**
 * Sanitizes search/filter queries to defeat injection and XSS
 */
export function sanitizeNewsQuery(query: string): string {
  if (!query) return '';
  return query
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
    .trim();
}

/**
 * Formats an ISO date string to a human-readable community format (e.g. "October 15, 2026")
 */
export function formatNewsDate(dateString: string): string {
  if (!dateString) return '';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(date);
  } catch {
    return dateString;
  }
}

/**
 * Checks whether a news item or announcement has passed its optional expiry timestamp.
 */
export function isNewsItemExpired(
  item: Pick<NewsItem, 'expireDate'>,
  now: Date = new Date()
): boolean {
  if (!item.expireDate) return false;
  const expiryMs = new Date(item.expireDate).getTime();
  if (Number.isNaN(expiryMs)) return false;
  return expiryMs <= now.getTime();
}

/**
 * Filters and sorts news items for public presentation.
 *
 * Acceptance criteria satisfied:
 * - Public news page lists published items newest first with title, date and summary.
 * - Draft/unpublished and expired items are NEVER exposed.
 * - Pinned announcements are given prominence while maintaining chronological order.
 */
export function filterPublishedNews(
  items: NewsItem[] = SEED_NEWS,
  criteria: NewsFilterCriteria = {}
): NewsItem[] {
  const { newsType = 'ALL', query = '', status = 'PUBLISHED' } = criteria;
  const sanitizedQuery = query ? sanitizeNewsQuery(query).toLowerCase() : '';

  return items
    .filter((item) => {
      // 1. Strict status check: Public portal MUST only display PUBLISHED items
      if (status !== 'ALL' && item.status !== status) {
        return false;
      }

      // 2. Exclude expired announcements from public lists
      if (isNewsItemExpired(item)) {
        return false;
      }

      // 2. Filter by News Type
      if (newsType !== 'ALL' && item.newsType !== newsType) {
        return false;
      }

      // 3. Keyword query matching title and summary
      if (sanitizedQuery) {
        const titleMatch = item.title.toLowerCase().includes(sanitizedQuery);
        const summaryMatch = item.summary.toLowerCase().includes(sanitizedQuery);
        if (!titleMatch && !summaryMatch) {
          return false;
        }
      }

      return true;
    })
    .sort((a, b) => {
      // Pinned announcements appear first
      if (a.isPinned !== b.isPinned) {
        return a.isPinned ? -1 : 1;
      }
      // Newest first by publishedAt date
      const dateA = new Date(a.publishedAt).getTime();
      const dateB = new Date(b.publishedAt).getTime();
      return dateB - dateA;
    });
}

/**
 * Retrieves a single published news item by its slug.
 *
 * Acceptance criteria:
 * - Each item has a detail page; draft/unpublished items are never exposed.
 * Returns null if the item does not exist or is in DRAFT/ARCHIVED status.
 */
export function getNewsBySlug(slug: string, items: NewsItem[] = SEED_NEWS): NewsItem | null {
  if (!slug) return null;
  const normalizedSlug = slug.trim().toLowerCase();

  const found = items.find((item) => item.slug.toLowerCase() === normalizedSlug);
  if (!found) return null;

  // Strict defense: Reject if not published or already expired
  if (found.status !== 'PUBLISHED' || isNewsItemExpired(found)) {
    return null;
  }

  return {
    ...found,
    content: sanitizeNewsContent(found.content),
  };
}
