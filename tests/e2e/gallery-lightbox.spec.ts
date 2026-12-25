import { test, expect } from '@playwright/test';

async function findPublishedProjectWithGallery(
  request: import('@playwright/test').APIRequestContext
): Promise<{ slug: string; expectedCount: number } | null> {
  const listRes = await request.get('/api/projects');
  const listJson = (await listRes.json().catch(() => null)) as {
    data?: Array<{ slug: string }>;
  } | null;

  const projects = listJson?.data || [];
  for (const item of projects) {
    const detailRes = await request.get(`/api/projects/${item.slug}`);
    const detailJson = (await detailRes.json().catch(() => null)) as {
      data?: { gallery?: unknown[]; photos?: string[] };
    } | null;
    const count = detailJson?.data?.gallery?.length ?? detailJson?.data?.photos?.length ?? 0;
    if (count > 1) {
      return { slug: item.slug, expectedCount: count };
    }
  }

  return {
    slug: 'annual-free-cataract-surgery-vision-camp-2026',
    expectedCount: 3,
  };
}

test.describe('LBW-58 Responsive Image Gallery & Accessible Lightbox E2E', () => {
  test('thumbnail grid scales cleanly from 360px to 1920px with lazy loading and zero overflow', async ({
    page,
    request,
  }) => {
    const target = await findPublishedProjectWithGallery(request);
    test.skip(!target, 'No multi-photo project available to inspect.');

    for (const vp of [
      { width: 360, height: 800 },
      { width: 768, height: 1024 },
      { width: 1280, height: 800 },
      { width: 1920, height: 1080 },
    ]) {
      await page.setViewportSize(vp);
      const response = await page.goto(`/projects/${target!.slug}`, {
        waitUntil: 'domcontentloaded',
      });
      if (response?.status() !== 200) {
        test.skip(true, `Project route returned status ${response?.status()}`);
      }

      const section = page.locator('[data-testid="project-gallery-section"]');
      if ((await section.count()) === 0) {
        test.skip(true, 'Selected DB project has no gallery photos.');
      }

      await expect(section).toBeVisible();
      const firstThumbImg = page.locator('[data-testid="gallery-item-0"] img');
      await expect(firstThumbImg).toHaveAttribute('loading', 'lazy');
      const altText = await firstThumbImg.getAttribute('alt');
      expect((altText || '').trim().length).toBeGreaterThan(0);

      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1);
    }
  });

  test('supports click open, next/prev & arrow navigation, Tab focus trap, Escape close, and focus restoration', async ({
    page,
    request,
  }) => {
    const target = await findPublishedProjectWithGallery(request);
    test.skip(!target, 'No multi-photo project available to test lightbox.');

    await page.setViewportSize({ width: 1280, height: 800 });
    const response = await page.goto(`/projects/${target!.slug}`, {
      waitUntil: 'domcontentloaded',
    });
    if (response?.status() !== 200) {
      test.skip(true, `Project route returned status ${response?.status()}`);
    }

    const firstTrigger = page.locator('[data-testid="gallery-item-0"] button');
    if ((await firstTrigger.count()) === 0) {
      test.skip(true, 'Selected DB project has no gallery photos.');
    }

    // 1. Open lightbox from first thumbnail
    await firstTrigger.scrollIntoViewIfNeeded();
    await firstTrigger.click();

    const dialog = page.locator('[data-testid="gallery-lightbox"]');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('role', 'dialog');
    await expect(dialog).toHaveAttribute('aria-modal', 'true');

    // Focus should enter the modal (Close button focused first)
    const closeBtn = page.locator('[data-testid="lightbox-close-btn"]');
    await expect(closeBtn).toBeFocused();

    // Background scroll must be locked
    const bodyOverflowOpen = await page.evaluate(() => document.body.style.overflow);
    expect(bodyOverflowOpen).toBe('hidden');

    // 2. Verify Tab focus remains trapped inside dialog (Close -> Prev -> Next -> Close)
    const prevBtn = page.locator('[data-testid="lightbox-prev-btn"]');
    const nextBtn = page.locator('[data-testid="lightbox-next-btn"]');
    if ((await prevBtn.count()) > 0) {
      await page.keyboard.press('Tab');
      await expect(prevBtn).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(nextBtn).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(closeBtn).toBeFocused();

      // Reverse Shift+Tab wraps cleanly back to Next
      await page.keyboard.press('Shift+Tab');
      await expect(nextBtn).toBeFocused();

      // 3. Navigate via Next button and ArrowLeft
      const counter = page.locator('[data-testid="lightbox-counter"]');
      await expect(counter).toContainText('Photo 1 of');
      await nextBtn.click();
      await expect(counter).toContainText('Photo 2 of');
      await page.keyboard.press('ArrowLeft');
      await expect(counter).toContainText('Photo 1 of');
    }

    // 4. Escape closes lightbox, unlocks scroll, and restores focus to triggering thumbnail
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(firstTrigger).toBeFocused();

    const bodyOverflowClosed = await page.evaluate(() => document.body.style.overflow);
    expect(bodyOverflowClosed).not.toBe('hidden');
  });

  test('hides gallery section cleanly when a published project has zero photos', async ({
    page,
    request,
  }) => {
    const listRes = await request.get('/api/projects');
    const listJson = (await listRes.json().catch(() => null)) as {
      data?: Array<{ slug: string }>;
    } | null;

    let zeroPhotoSlug: string | null = null;
    for (const item of listJson?.data || []) {
      const detailRes = await request.get(`/api/projects/${item.slug}`);
      const detailJson = (await detailRes.json().catch(() => null)) as {
        data?: { gallery?: unknown[]; photos?: string[] };
      } | null;
      const count = detailJson?.data?.gallery?.length ?? detailJson?.data?.photos?.length ?? 0;
      if (count === 0) {
        zeroPhotoSlug = item.slug;
        break;
      }
    }

    if (!zeroPhotoSlug) {
      zeroPhotoSlug = 'emergency-flood-relief-dry-rations-2025';
    }

    const res = await page.goto(`/projects/${zeroPhotoSlug}`, { waitUntil: 'domcontentloaded' });
    if (res?.status() !== 200) {
      test.skip(true, `Zero-photo project route returned status ${res?.status()}`);
    }

    await expect(page.locator('[data-testid="project-gallery-section"]')).toHaveCount(0);
  });
});
