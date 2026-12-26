import { test, expect } from '@playwright/test';
import { areE2EWritesAllowed, getE2EAdminCredentials, getE2EBaseUrl } from './helpers/e2e-env.ts';

test.describe('LBW-69 Admin CMS Project Workflow', () => {
  test('logs in as ADMIN, creates a draft project, blocks public access, publishes it, verifies publicly, and cleans up', async ({
    page,
  }) => {
    // Allow extra time for Next.js dev server cold compilation across 7 distinct routes on first run
    test.setTimeout(120_000);
    const creds = getE2EAdminCredentials();
    test.skip(!creds, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not configured.');
    test.skip(
      !areE2EWritesAllowed(),
      'Write-enabled E2E tests are disabled on remote URLs unless E2E_ALLOW_WRITES=true.'
    );

    const baseUrl = getE2EBaseUrl();
    const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const projectTitle = `[E2E-TEST] LBW-69 Community Drive ${uniqueId}`;
    const projectSlug = `e2e-test-lbw69-community-drive-${uniqueId}`;
    let createdProjectId: string | null = null;

    try {
      // 1. Authenticate via /admin/login form
      await page.goto('/admin/login', { waitUntil: 'networkidle' });
      await page.locator('#email').fill(creds!.email);
      await page.locator('#password').fill(creds!.password);
      await page.getByRole('button', { name: /sign in/i }).click();
      await page.waitForURL((url) => url.pathname === '/admin', { timeout: 15_000 });

      // 2. Navigate to /admin/projects/create and save as DRAFT
      await page.goto('/admin/projects/create', { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('project-title-input')).toBeVisible();

      await page.getByTestId('project-title-input').fill(projectTitle);
      await page.getByTestId('project-slug-input').fill(projectSlug);
      await page.getByTestId('project-category-select').selectOption('HEALTHCARE');
      await page.getByTestId('project-date-input').fill('2026-06-15');
      await page.getByTestId('project-location-input').fill('Balangoda E2E Test Hall');
      await page
        .getByTestId('project-summary-textarea')
        .fill('Synthetic E2E test summary verifying draft isolation and publishing workflow.');

      const descriptionBox = page.getByTestId('project-description-textarea');
      await descriptionBox.click();
      await page.keyboard.type(
        'Synthetic automated E2E project narrative created and cleaned up by LBW-69.'
      );

      const createResponsePromise = page.waitForResponse(
        (res) => res.url().includes('/api/admin/projects') && res.request().method() === 'POST'
      );
      await page.getByTestId('save-draft-button').click();
      const createRes = await createResponsePromise;
      expect(createRes.status()).toBe(201);
      const createJson = (await createRes.json()) as {
        success: boolean;
        data?: { id?: string; slug?: string; status?: string };
      };
      expect(createJson.success).toBe(true);
      expect(createJson.data?.status).toBe('DRAFT');
      createdProjectId = createJson.data?.id || null;
      expect(createdProjectId).toBeTruthy();

      // 3. Verify DRAFT project is NOT publicly accessible
      const publicDraftApiRes = await page.request.get(`${baseUrl}/api/projects/${projectSlug}`);
      expect(publicDraftApiRes.status()).toBe(404);

      await page.goto(`/projects/${projectSlug}`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(page.getByTestId('project-not-found')).toBeVisible();
      await expect(page.locator('body')).not.toContainText(projectTitle);

      // 4. Publish project via /admin/projects table action
      await page.goto('/admin/projects', { waitUntil: 'networkidle' });
      const row = page.locator('tr', { hasText: projectTitle });
      await expect(row).toBeVisible();
      await expect(row).toContainText('DRAFT');

      const publishResPromise = page.waitForResponse(
        (res) =>
          res.url().includes(`/api/admin/projects/${createdProjectId}`) &&
          (res.request().method() === 'PATCH' || res.request().method() === 'PUT'),
        { timeout: 15_000 }
      );
      await row.getByRole('button', { name: 'Publish', exact: true }).click();
      const publishRes = await publishResPromise;
      expect(publishRes.status()).toBe(200);
      await expect(row).toContainText('PUBLISHED');

      // 5. Verify project now appears publicly in listing & detail page
      await page.goto('/projects', { waitUntil: 'networkidle' });
      await page.getByTestId('project-search-input').fill(uniqueId);
      await expect(page.getByTestId('projects-grid')).toContainText(projectTitle);

      const detailRes = await page.goto(`/projects/${projectSlug}`, {
        waitUntil: 'networkidle',
      });
      expect(detailRes?.status()).toBe(200);
      await expect(page.getByTestId('project-title')).toContainText(projectTitle);
      await expect(page.getByTestId('project-description')).toContainText(
        'Synthetic automated E2E project narrative'
      );
    } finally {
      // 6. Always clean up created project even if assertions fail
      if (createdProjectId) {
        const delRes = await page.request.delete(
          `${baseUrl}/api/admin/projects/${createdProjectId}`,
          {
            headers: {
              Origin: baseUrl,
            },
            timeout: 15_000,
          }
        );
        expect([200, 404]).toContain(delRes.status());
      }
    }
  });
});
