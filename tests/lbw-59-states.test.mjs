import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function readAppFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('LBW-59: Consistent loading, empty, and error states', async (t) => {
  await t.test('AC1 & AC4: Loading states exist with ARIA status/busy announcements', () => {
    const loadingFiles = [
      'src/app/projects/loading.tsx',
      'src/app/projects/[slug]/loading.tsx',
      'src/app/news/loading.tsx',
      'src/app/news/[slug]/loading.tsx',
      'src/app/board/loading.tsx',
    ];

    for (const file of loadingFiles) {
      assert.ok(fs.existsSync(path.join(ROOT, file)), `${file} should exist`);
    }

    for (const file of [
      'src/app/projects/loading.tsx',
      'src/app/news/loading.tsx',
      'src/app/board/loading.tsx',
    ]) {
      const content = readAppFile(file);
      assert.match(content, /role="status"/, `${file} should have role="status"`);
      assert.match(content, /aria-busy="true"/, `${file} should have aria-busy="true"`);
    }
  });

  await t.test('AC2 & AC3: Styled 404 and 500 error pages exist and offer a link home', () => {
    const notFound = readAppFile('src/app/not-found.tsx');
    assert.match(notFound, /404/, 'Root not-found.tsx should indicate 404');
    assert.match(notFound, /href="\/"/, 'Root not-found.tsx should link home');
    assert.match(notFound, /role="status"/, 'Root not-found.tsx should announce to AT');

    const rootError = readAppFile('src/app/error.tsx');
    assert.match(rootError, /href="\/"/, 'Root error.tsx should link home');

    const projectDetailError = readAppFile('src/app/projects/[slug]/error.tsx');
    assert.match(
      projectDetailError,
      /role="alert"/,
      'Project detail error should have role="alert"'
    );
    assert.match(projectDetailError, /reset\(\)/, 'Project detail error should offer retry');
    assert.match(projectDetailError, /href="\/"/, 'Project detail error should link home');

    const newsDetailError = readAppFile('src/app/news/[slug]/error.tsx');
    assert.match(newsDetailError, /role="alert"/, 'News detail error should have role="alert"');
    assert.match(newsDetailError, /reset\(\)/, 'News detail error should offer retry');
    assert.match(newsDetailError, /href="\/"/, 'News detail error should link home');

    const newsNotFound = readAppFile('src/app/news/[slug]/not-found.tsx');
    assert.match(newsNotFound, /404/, 'News not-found.tsx should indicate 404');
    assert.match(newsNotFound, /href="\/"/, 'News not-found.tsx should link home');
  });

  await t.test('AC4: Forms announce status and errors to assistive technology', () => {
    const inquiryForm = readAppFile('src/components/forms/InquiryForm.tsx');
    assert.match(inquiryForm, /role="status"/);
    assert.match(inquiryForm, /role="alert"/);
    assert.match(inquiryForm, /aria-busy=\{isSubmitting\}/);

    const volunteerPage = readAppFile('src/app/volunteer/page.tsx');
    assert.match(volunteerPage, /role="alert"/);
  });
});
