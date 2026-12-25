import { test, expect } from '@playwright/test';

const VIEWPORTS = [
  { name: '360px-mobile', width: 360, height: 800 },
  { name: '768px-tablet', width: 768, height: 1024 },
  { name: '1280px-laptop', width: 1280, height: 800 },
  { name: '1920px-desktop', width: 1920, height: 1080 },
] as const;

const STATIC_ROUTES = [
  { name: 'Homepage', path: '/' },
  { name: 'About', path: '/about' },
  { name: 'Contact', path: '/contact' },
  { name: 'Projects Listing', path: '/projects' },
  { name: 'News Listing', path: '/news' },
  { name: 'Executive Board', path: '/board' },
  { name: 'Volunteer Application', path: '/volunteer' },
  { name: 'Admin Login', path: '/admin/login' },
  { name: 'Forgot Password', path: '/admin/forgot-password' },
  { name: 'Reset Password', path: '/admin/reset-password' },
] as const;

test.describe('LBW-66 Responsive & Chrome Compatibility Suite', () => {
  for (const vp of VIEWPORTS) {
    test.describe(`Viewport ${vp.name} (${vp.width}x${vp.height})`, () => {
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
      });

      for (const route of STATIC_ROUTES) {
        test(`${route.name} (${route.path}) renders without horizontal overflow or runtime errors`, async ({
          page,
        }) => {
          const pageErrors: string[] = [];
          page.on('pageerror', (err) => pageErrors.push(err.message));

          const response = await page.goto(route.path, { waitUntil: 'domcontentloaded' });
          expect(response, `Expected HTTP response for ${route.path}`).not.toBeNull();
          expect(response!.status(), `Unexpected status on ${route.path}`).toBeLessThan(400);

          await page.waitForLoadState('networkidle').catch(() => null);

          const heading = page.locator('h1').first();
          await expect(heading).toBeVisible();
          const headingText = (await heading.innerText()).trim();
          expect(headingText.length).toBeGreaterThan(0);

          const overflow = await page.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
          }));
          expect(
            overflow.scrollWidth,
            `Horizontal overflow on ${route.path} at ${vp.width}px: scrollWidth=${overflow.scrollWidth}, innerWidth=${overflow.innerWidth}`
          ).toBeLessThanOrEqual(overflow.innerWidth + 1);

          expect(pageErrors, `Uncaught page errors on ${route.path}`).toEqual([]);
        });
      }
    });
  }

  test('Dynamic project detail, gallery lightbox, and news detail render cleanly at 360px and 1280px', async ({
    page,
    request,
  }) => {
    const projectsRes = await request.get('/api/projects');
    const projectsJson = await projectsRes.json().catch(() => null);
    const firstProjectSlug = projectsJson?.data?.[0]?.slug;

    if (firstProjectSlug) {
      for (const vp of [
        { width: 360, height: 800 },
        { width: 1280, height: 800 },
      ]) {
        await page.setViewportSize(vp);
        const res = await page.goto(`/projects/${firstProjectSlug}`, {
          waitUntil: 'domcontentloaded',
        });
        expect(res?.status()).toBe(200);
        await expect(page.locator('h1').first()).toBeVisible();
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1);
      }

      // Open lightbox if gallery items are present
      const firstGalleryBtn = page.locator('[data-testid="gallery-item-0"] button').first();
      if (await firstGalleryBtn.isVisible().catch(() => false)) {
        await firstGalleryBtn.click();
        await page.keyboard.press('Escape');
      }
    }

    const newsRes = await request.get('/api/news');
    const newsJson = await newsRes.json().catch(() => null);
    const firstNewsSlug = newsJson?.data?.[0]?.slug;

    if (firstNewsSlug) {
      await page.setViewportSize({ width: 360, height: 800 });
      const res = await page.goto(`/news/${firstNewsSlug}`, { waitUntil: 'domcontentloaded' });
      expect(res?.status()).toBe(200);
      await expect(page.locator('h1').first()).toBeVisible();
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1);
    }
  });

  test('Mobile menu, volunteer honeypot accessibility, contact topic selector, and admin redirect work', async ({
    page,
  }) => {
    // 1. Mobile navbar toggle at 360px
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const menuBtn = page.locator('button[aria-expanded]').first();
    if (await menuBtn.isVisible().catch(() => false)) {
      await menuBtn.click();
      await expect(menuBtn).toHaveAttribute('aria-expanded', 'true');
      await menuBtn.click();
    }

    // 2. Volunteer honeypot excluded from normal tab/AT
    await page.goto('/volunteer', { waitUntil: 'domcontentloaded' });
    const honeypot = page.locator('#volunteer-website');
    await expect(honeypot).toHaveAttribute('tabindex', '-1');
    await expect(honeypot).toHaveAttribute('autocomplete', 'off');

    // 3. Contact page inquiry topic selector updates mailto href
    await page.goto('/contact', { waitUntil: 'domcontentloaded' });
    const topicSelect = page.locator('#inquiry-topic-select');
    await expect(topicSelect).toBeVisible();
    await topicSelect.selectOption('Sponsorship & Community Partnership');
    const mailtoLink = page.locator('a[href^="mailto:lionsbalangoda@gmail.com?subject="]').first();
    await expect(mailtoLink).toHaveAttribute('href', /Sponsorship/);

    // 4. Unauthenticated /admin redirects to /admin/login
    await page.goto('/admin', { waitUntil: 'domcontentloaded' });
    expect(page.url()).toContain('/admin/login');
  });
});
