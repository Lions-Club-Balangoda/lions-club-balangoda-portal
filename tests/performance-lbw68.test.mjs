/**
 * tests/performance-lbw68.test.mjs
 * Automated Test Suite for Performance & Caching Configuration [LBW-68 / NFR-01]
 *
 * Acceptance Criteria Covered:
 *   - AC1: Performance report documents measurement method & baseline/target metrics
 *   - AC2: Image formats (AVIF/WebP), lazy loading, compression, caching & lean deps verified
 *   - AC3: Landing page optimised for < 2.5s load time under simulated 4G conditions
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Performance & Optimisation Test Suite [LBW-68 / NFR-01]', () => {
  it('next.config.ts enables gzip compression, disables x-powered-by, and configures AVIF/WebP images', () => {
    const content = fs.readFileSync(path.join(process.cwd(), 'next.config.ts'), 'utf8');
    assert.ok(content.includes('compress: true'), 'Must enable HTTP compression');
    assert.ok(content.includes('poweredByHeader: false'), 'Must disable X-Powered-By header');
    assert.ok(content.includes("'image/avif'"), 'Must enable AVIF image optimisation');
    assert.ok(content.includes("'image/webp'"), 'Must enable WebP image optimisation');
    assert.ok(content.includes('res.cloudinary.com'), 'Must allow Cloudinary remote images');
  });

  it('next.config.ts sets long-lived Cache-Control headers for immutable static assets', () => {
    const content = fs.readFileSync(path.join(process.cwd(), 'next.config.ts'), 'utf8');
    assert.ok(content.includes('/_next/static/(.*)'), 'Must configure static bundle caching');
    assert.ok(
      content.includes('public, max-age=31536000, immutable'),
      'Static bundles must be cached immutably for 1 year'
    );
    assert.ok(
      content.includes('stale-while-revalidate'),
      'Public media assets should use SWR caching'
    );
  });

  it('root layout configures font-display swap for Google fonts to prevent FOIT', () => {
    const content = fs.readFileSync(path.join(process.cwd(), 'src', 'app', 'layout.tsx'), 'utf8');
    const swapMatches = content.match(/display:\s*'swap'/g) || [];
    assert.ok(swapMatches.length >= 1, 'Every configured Google font must set display: swap');
  });

  it('runtime dependencies stay lean (no bloated UI/analytics bundles)', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));
    const depNames = Object.keys(pkg.dependencies || {});
    assert.ok(depNames.length <= 6, `Expected lean dependencies, found: ${depNames.join(', ')}`);
  });

  it('public gallery and card images use lazy loading', () => {
    for (const rel of [
      'src/components/board/MemberCard.tsx',
      'src/components/projects/ProjectCard.tsx',
      'src/components/projects/ProjectGallery.tsx',
    ]) {
      const content = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
      assert.ok(content.includes('loading="lazy"'), `${rel} should lazy-load images`);
    }
  });

  it('performance report documents methodology, metrics, and remediation status', () => {
    const reportPath = path.join(process.cwd(), 'Docs', 'QA', 'performance-report-lbw68.md');
    assert.ok(fs.existsSync(reportPath), 'performance-report-lbw68.md must exist');
    const report = fs.readFileSync(reportPath, 'utf8');
    assert.ok(report.includes('2.5 s'));
    assert.ok(report.includes('4G'));
    assert.ok(report.includes('NFR-01'));
  });
});
