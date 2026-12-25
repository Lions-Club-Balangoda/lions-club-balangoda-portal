/**
 * tests/seo-lbw87.test.mjs
 * Automated Test Suite for SEO Basics [LBW-87]
 *
 * Acceptance Criteria Covered:
 *   - AC1: Every public page has a unique title & meta description; project & news pages have Open Graph tags
 *   - AC2: sitemap.xml lists only published pages; robots.txt blocks admin routes
 *   - AC3: Lighthouse SEO check recorded / metadata hygiene verified
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  DEFAULT_SITE_URL,
  getSiteUrl,
  buildCanonicalUrl,
  normalizeMetaDescription,
  resolveOgImageUrl,
} from '../src/lib/seo.ts';
import sitemap from '../src/app/sitemap.ts';
import robots from '../src/app/robots.ts';

describe('SEO Basics Test Suite [LBW-87]', () => {
  describe('Shared SEO Helpers (src/lib/seo.ts)', () => {
    it('falls back to primary club domain when NEXT_PUBLIC_APP_URL is unset or malformed', () => {
      const prev = process.env.NEXT_PUBLIC_APP_URL;
      try {
        delete process.env.NEXT_PUBLIC_APP_URL;
        assert.strictEqual(getSiteUrl(), DEFAULT_SITE_URL);

        process.env.NEXT_PUBLIC_APP_URL = 'not-a-valid-url';
        assert.strictEqual(getSiteUrl(), DEFAULT_SITE_URL);

        process.env.NEXT_PUBLIC_APP_URL = 'https://portal.balangodalions.org/';
        assert.strictEqual(getSiteUrl(), 'https://portal.balangodalions.org');
        assert.strictEqual(
          buildCanonicalUrl('/projects'),
          'https://portal.balangodalions.org/projects'
        );
        assert.strictEqual(buildCanonicalUrl('/'), 'https://portal.balangodalions.org');
      } finally {
        if (prev === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
        else process.env.NEXT_PUBLIC_APP_URL = prev;
      }
    });

    it('strips HTML and caps meta descriptions to 160 characters', () => {
      const html = '<p>Free <strong>eye care</strong> camp in Balangoda.</p>';
      assert.strictEqual(normalizeMetaDescription(html), 'Free eye care camp in Balangoda.');

      const longText = 'A'.repeat(250);
      const shortened = normalizeMetaDescription(longText);
      assert.ok(shortened.length <= 160);
      assert.ok(shortened.endsWith('…'));
    });

    it('resolves relative OG image paths to absolute URLs', () => {
      assert.strictEqual(resolveOgImageUrl(''), undefined);
      assert.strictEqual(
        resolveOgImageUrl('https://res.cloudinary.com/demo/image/upload/v1/camp.jpg'),
        'https://res.cloudinary.com/demo/image/upload/v1/camp.jpg'
      );
      assert.ok(resolveOgImageUrl('/images/hero.jpg')?.endsWith('/images/hero.jpg'));
      assert.ok(resolveOgImageUrl('/images/hero.jpg')?.startsWith('http'));
    });
  });

  describe('AC1: Public Page Titles, Descriptions & Open Graph Tags', () => {
    it('defines metadataBase and default Open Graph / Twitter metadata in root layout', () => {
      const content = fs.readFileSync(path.join(process.cwd(), 'src', 'app', 'layout.tsx'), 'utf8');
      assert.ok(content.includes('metadataBase'));
      assert.ok(content.includes('openGraph'));
      assert.ok(content.includes('twitter'));
    });

    it('every public page/layout defines a unique title and description', () => {
      const files = [
        'src/app/page.tsx',
        'src/app/projects/page.tsx',
        'src/app/news/page.tsx',
        'src/app/board/page.tsx',
        'src/app/volunteer/layout.tsx',
      ];
      const titles = new Set();

      for (const rel of files) {
        const content = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
        const titleMatch = content.match(/title:\s*(['"`])(.+?)\1/);
        assert.ok(titleMatch, `${rel} must export metadata.title`);
        assert.ok(content.includes('description:'), `${rel} must export metadata.description`);
        assert.ok(!titles.has(titleMatch[2]), `Duplicate title found in ${rel}: ${titleMatch[2]}`);
        titles.add(titleMatch[2]);
      }
    });

    it('project and news detail pages export Open Graph tags and canonical URLs', () => {
      for (const rel of ['src/app/projects/[slug]/page.tsx', 'src/app/news/[slug]/page.tsx']) {
        const content = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
        assert.ok(content.includes('openGraph:'), `${rel} must include openGraph metadata`);
        assert.ok(content.includes('twitter:'), `${rel} must include twitter metadata`);
        assert.ok(content.includes('canonical:'), `${rel} must include canonical URL`);
      }
    });

    it('admin layout sets robots noindex/nofollow', () => {
      const content = fs.readFileSync(
        path.join(process.cwd(), 'src', 'app', 'admin', 'layout.tsx'),
        'utf8'
      );
      assert.ok(content.includes('index: false'));
      assert.ok(content.includes('follow: false'));
    });
  });

  describe('AC2: sitemap.xml & robots.txt Directives', () => {
    it('sitemap() includes public routes and excludes admin/api routes', () => {
      const entries = sitemap();
      assert.ok(Array.isArray(entries) && entries.length >= 5);

      const urls = entries.map((e) => e.url);
      for (const requiredPath of ['/projects', '/news', '/board', '/volunteer']) {
        assert.ok(
          urls.some((u) => u.endsWith(requiredPath)),
          `sitemap must include ${requiredPath}`
        );
      }
      assert.ok(
        urls.every((u) => !u.includes('/admin') && !u.includes('/api/')),
        'sitemap must never expose /admin or /api/ URLs'
      );
    });

    it('robots() allows public crawling, blocks /admin and /api/, and links sitemap.xml', () => {
      const config = robots();
      const rule = Array.isArray(config.rules) ? config.rules[0] : config.rules;
      assert.strictEqual(rule.userAgent, '*');
      assert.strictEqual(rule.allow, '/');
      assert.ok(Array.isArray(rule.disallow));
      assert.ok(rule.disallow.includes('/admin'));
      assert.ok(rule.disallow.includes('/admin/'));
      assert.ok(rule.disallow.includes('/api/'));
      assert.ok(String(config.sitemap).endsWith('/sitemap.xml'));
    });
  });
});
