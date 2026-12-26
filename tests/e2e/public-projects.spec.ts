import { test, expect } from '@playwright/test';

test.describe('LBW-69 Public Projects Workflow', () => {
  test('browses projects, searches by keyword, filters by category & year, persists URL state, resets, and opens project detail', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const response = await page.goto('/projects', { waitUntil: 'networkidle' });
    expect(response?.status()).toBe(200);

    await expect(
      page.getByRole('heading', { name: /Our Community Service Projects/i })
    ).toBeVisible();

    const grid = page.getByTestId('projects-grid');
    await expect(grid).toBeVisible();

    const initialCount = await grid.locator('a[href^="/projects/"]').count();
    expect(initialCount).toBeGreaterThan(0);

    // Capture a real published card title & href to test keyword search + detail navigation
    const firstCardLink = grid.locator('a[href^="/projects/"]').first();
    const firstHref = await firstCardLink.getAttribute('href');
    expect(firstHref).toBeTruthy();

    const firstHeadingText = (await grid.locator('h2, h3').first().innerText()).trim();
    const searchKeyword =
      firstHeadingText
        .replace(/\[DEV-TEST\]/gi, '')
        .replace(/\[E2E-TEST\]/gi, '')
        .split(/[^a-zA-Z0-9]+/)
        .find((word) => word.length >= 5) || 'Camp';

    // 1. Keyword search updates URL (?q=...) and narrows/keeps matching result
    const searchInput = page.getByTestId('project-search-input');
    await searchInput.fill(searchKeyword);
    await expect(page).toHaveURL(new RegExp(`q=${searchKeyword}`, 'i'));
    await expect(grid).toBeVisible();

    // 2. Category filter updates URL (?category=...)
    const categoryTab = page
      .locator('[data-testid^="filter-btn-"]:not([data-testid="filter-btn-all"])')
      .first();
    if (await categoryTab.isVisible().catch(() => false)) {
      const testId = (await categoryTab.getAttribute('data-testid')) || '';
      const categoryParam = testId.replace('filter-btn-', '').toUpperCase();
      await categoryTab.click();
      await expect(page).toHaveURL(new RegExp(`category=${categoryParam}`));
    }

    // 3. Year filter updates URL (?year=...)
    const yearSelect = page.getByTestId('project-year-filter');
    if (await yearSelect.isVisible().catch(() => false)) {
      const nonAllYear = await yearSelect
        .locator('option:not([value="ALL"])')
        .first()
        .getAttribute('value');
      if (nonAllYear) {
        await yearSelect.selectOption(nonAllYear);
        await expect(page).toHaveURL(new RegExp(`year=${nonAllYear}`));

        // Reload to confirm URL persistence restores active filters
        await page.reload({ waitUntil: 'networkidle' });
        await expect(page).toHaveURL(new RegExp(`year=${nonAllYear}`));
        await expect(page.getByTestId('project-search-input')).toHaveValue(searchKeyword);
      }
    }

    // 4. Empty search results state
    await page.getByTestId('project-search-input').fill('zzznonexistentprojectlbw69xyz');
    await expect(page.getByTestId('no-search-results')).toBeVisible();

    // 5. Reset restores full published listing and clears URL query string
    await page.getByTestId('reset-filters-btn').click();
    await expect(page).toHaveURL(/\/projects$/);
    await expect(page.getByTestId('projects-grid')).toBeVisible();
    const restoredCount = await page
      .getByTestId('projects-grid')
      .locator('a[href^="/projects/"]')
      .count();
    expect(restoredCount).toBe(initialCount);

    // 6. Open published project detail page and verify content
    await page.goto(firstHref!, { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('project-detail-article')).toBeVisible();
    await expect(page.getByTestId('project-title')).toBeVisible();
    await expect(page.getByTestId('project-description')).toBeVisible();
    await expect(page.getByTestId('back-to-projects-link')).toBeVisible();
  });
});
