/**
 * tests/rich-text-lbw82.test.mjs
 * Automated Test Suite for WYSIWYG Rich-Text Editor & Allow-List HTML Sanitizer [LBW-82]
 *
 * Acceptance Criteria Covered:
 *   - AC1: WYSIWYG editor supports headings, bold/italic, lists, links, and inline images
 *   - AC2: Saved HTML is sanitised on the server with an allow-list; scripts & event handlers stripped
 *   - AC3: Public pages render sanitised content safely; XSS test payloads are neutralised
 *   - AC4: Editor is wired into both projects and news CMS forms for non-technical officers
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { sanitizeHtml, ALLOWED_RICH_TEXT_TAGS } from '../src/lib/security/sanitization.ts';
import { sanitizeNewsContent } from '../src/lib/news.ts';
import { sanitizeProjectDescription } from '../src/lib/projects.ts';

describe('Rich-Text Editor & Allow-List Sanitization Suite [LBW-82]', () => {
  describe('AC2 & AC3: Allow-List HTML Sanitization & XSS Neutralization', () => {
    it('preserves safe formatting tags (headings, bold, italic, lists, quotes, links, images)', () => {
      const safe = [
        '<h2>Camp Summary</h2>',
        '<p>Over <strong>300</strong> residents received <em>free</em> glasses.</p>',
        '<ul><li>Screening</li><li>Referrals</li></ul>',
        '<blockquote>We Serve.</blockquote>',
        '<a href="https://lionsclubbalangoda.org">Visit portal</a>',
        '<img src="https://res.cloudinary.com/demo/image/upload/v1/camp.jpg" alt="Eye camp">',
      ].join('');

      const clean = sanitizeHtml(safe);
      assert.ok(clean.includes('<h2>Camp Summary</h2>'));
      assert.ok(clean.includes('<strong>300</strong>'));
      assert.ok(clean.includes('<em>free</em>'));
      assert.ok(clean.includes('<ul><li>Screening</li><li>Referrals</li></ul>'));
      assert.ok(clean.includes('<blockquote>We Serve.</blockquote>'));
      assert.ok(clean.includes('href="https://lionsclubbalangoda.org"'));
      assert.ok(clean.includes('rel="noopener noreferrer"'));
      assert.ok(
        clean.includes(
          '<img src="https://res.cloudinary.com/demo/image/upload/v1/camp.jpg" alt="Eye camp" loading="lazy" />'
        )
      );
    });

    it('strips scripts, SVGs, iframes, styles, and disallowed tags', () => {
      const payload = [
        '<p>Safe intro</p>',
        '<script>alert("xss")</script>',
        '<style>body{display:none}</style>',
        '<svg onload="alert(1)"><circle /></svg>',
        '<iframe srcdoc="<script>alert(2)</script>"></iframe>',
        '<details open ontoggle="alert(3)"><span>Click</span></details>',
      ].join('');

      const clean = sanitizeHtml(payload);
      assert.ok(clean.includes('<p>Safe intro</p>'));
      assert.ok(!clean.toLowerCase().includes('<script'));
      assert.ok(!clean.toLowerCase().includes('<style'));
      assert.ok(!clean.toLowerCase().includes('<svg'));
      assert.ok(!clean.toLowerCase().includes('<iframe'));
      assert.ok(!clean.toLowerCase().includes('<details'));
      assert.ok(!clean.toLowerCase().includes('alert('));
      assert.ok(!clean.toLowerCase().includes('onerror'));
      assert.ok(!clean.toLowerCase().includes('onload'));
      assert.ok(!clean.toLowerCase().includes('ontoggle'));
    });

    it('disarms javascript:, vbscript:, data:, and protocol-relative URLs', () => {
      const badLink = sanitizeHtml('<a href="javascript:alert(1)" onclick="alert(2)">Bad</a>');
      assert.ok(badLink.includes('href="#"'));
      assert.ok(!badLink.toLowerCase().includes('javascript:'));
      assert.ok(!badLink.toLowerCase().includes('onclick'));

      const badImg = sanitizeHtml(
        '<img src="data:image/svg+xml,<svg onload=alert(1)>" onerror="alert(2)" />'
      );
      assert.strictEqual(badImg, '');

      const protoRel = sanitizeHtml('<a href="//evil.example/phish">Phish</a>');
      assert.ok(protoRel.includes('href="#"'));
    });

    it('shares allow-list sanitizer across news and project helpers', () => {
      const xss = '<h3>Title</h3><svg/onload=alert(1)><p onclick="evil()">Body</p>';
      assert.strictEqual(sanitizeNewsContent(xss), sanitizeHtml(xss));
      assert.strictEqual(sanitizeProjectDescription(xss), sanitizeHtml(xss));
      assert.ok(ALLOWED_RICH_TEXT_TAGS.has('h2'));
      assert.ok(ALLOWED_RICH_TEXT_TAGS.has('img'));
      assert.ok(!ALLOWED_RICH_TEXT_TAGS.has('script'));
      assert.ok(!ALLOWED_RICH_TEXT_TAGS.has('svg'));
    });
  });

  describe('AC1 & AC4: WYSIWYG Editor Component & CMS Integration', () => {
    it('RichTextEditor provides toolbar controls for headings, bold, italic, lists, links, and images', () => {
      const editorPath = path.join(
        process.cwd(),
        'src',
        'components',
        'admin',
        'RichTextEditor.tsx'
      );
      assert.ok(fs.existsSync(editorPath), 'RichTextEditor.tsx must exist');
      const content = fs.readFileSync(editorPath, 'utf8');

      for (const marker of [
        "runCommand('formatBlock', 'H2')",
        "runCommand('formatBlock', 'H3')",
        "runCommand('bold')",
        "runCommand('italic')",
        "runCommand('insertUnorderedList')",
        "runCommand('insertOrderedList')",
        'handleInsertLink',
        'handleInsertImage',
        'contentEditable',
      ]) {
        assert.ok(content.includes(marker), `RichTextEditor must include ${marker}`);
      }
    });

    it('is wired into ProjectForm, News Create, and News Edit pages, and news detail sanitizes on render', () => {
      for (const rel of [
        'src/components/admin/ProjectForm.tsx',
        'src/app/admin/news/create/page.tsx',
        'src/app/admin/news/[id]/edit/page.tsx',
      ]) {
        const content = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
        assert.ok(content.includes('<RichTextEditor'), `${rel} must render <RichTextEditor />`);
      }

      const newsDetail = fs.readFileSync(
        path.join(process.cwd(), 'src', 'app', 'news', '[slug]', 'page.tsx'),
        'utf8'
      );
      assert.ok(
        newsDetail.includes('sanitizeNewsContent(news.content)'),
        'News detail page must sanitize content on render'
      );
    });
  });
});
