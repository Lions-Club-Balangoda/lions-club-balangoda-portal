import type { MetadataRoute } from 'next';
import { getSiteUrl } from '../lib/seo.ts';

/**
 * Robots Directives (/robots.txt)
 *
 * Story: LBW-87
 * Allows crawling of public pages while blocking all administrative and API routes.
 */
export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/admin/', '/api/'],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
