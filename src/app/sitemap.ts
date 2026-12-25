import type { MetadataRoute } from 'next';
import { getPublishedProjects } from '../lib/projects-repository.ts';
import { getPublishedNewsFromDb } from '../lib/news-repository.ts';
import { buildCanonicalUrl } from '../lib/seo.ts';

/**
 * Dynamic XML Sitemap (/sitemap.xml)
 *
 * Story: LBW-87
 * Lists only public, published pages. Strictly excludes DRAFT/ARCHIVED items and /admin routes.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: buildCanonicalUrl('/'), lastModified: now, changeFrequency: 'weekly', priority: 1.0 },
    {
      url: buildCanonicalUrl('/projects'),
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: buildCanonicalUrl('/news'),
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: buildCanonicalUrl('/board'),
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: buildCanonicalUrl('/volunteer'),
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
  ];

  let projectEntries: MetadataRoute.Sitemap = [];
  try {
    const publishedProjects = getPublishedProjects().filter(
      (p) => p.status === 'PUBLISHED' && p.slug
    );
    projectEntries = publishedProjects.map((project) => ({
      url: buildCanonicalUrl(`/projects/${encodeURIComponent(project.slug)}`),
      lastModified: project.updatedAt ? new Date(project.updatedAt) : now,
      changeFrequency: 'monthly',
      priority: 0.7,
    }));
  } catch {
    // Graceful degradation if database is unavailable during build/prerender
  }

  let newsEntries: MetadataRoute.Sitemap = [];
  try {
    const publishedNews = getPublishedNewsFromDb().filter(
      (n) => n.status === 'PUBLISHED' && n.slug
    );
    newsEntries = publishedNews.map((article) => ({
      url: buildCanonicalUrl(`/news/${encodeURIComponent(article.slug)}`),
      lastModified: article.updatedAt ? new Date(article.updatedAt) : now,
      changeFrequency: 'monthly',
      priority: 0.6,
    }));
  } catch {
    // Graceful degradation if database is unavailable during build/prerender
  }

  return [...staticRoutes, ...projectEntries, ...newsEntries];
}
