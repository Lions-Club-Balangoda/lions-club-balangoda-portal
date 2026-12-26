import { test, expect, request as playwrightRequest } from '@playwright/test';
import { areE2EWritesAllowed, getE2EAdminCredentials, getE2EBaseUrl } from './helpers/e2e-env.ts';

test.describe('LBW-69 Submissions Intake, Admin API Review & CSV Exports', () => {
  test('blocks unauthenticated access to admin submissions and CSV export endpoints', async () => {
    const baseUrl = getE2EBaseUrl();
    const anon = await playwrightRequest.newContext({ baseURL: baseUrl });
    try {
      for (const endpoint of [
        '/api/admin/submissions/volunteers',
        '/api/admin/submissions/inquiries',
        '/api/admin/submissions/volunteers/export',
        '/api/admin/submissions/inquiries/export',
        '/api/admin/submissions/export',
      ]) {
        const res = await anon.get(endpoint);
        expect(res.status(), `Expected 401 on unauthenticated ${endpoint}`).toBe(401);
      }
    } finally {
      await anon.dispose();
    }
  });

  test('submits volunteer and inquiry forms, verifies them via admin APIs, and validates CSV exports', async ({
    page,
  }) => {
    const creds = getE2EAdminCredentials();
    test.skip(!creds, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not configured.');
    test.skip(
      !areE2EWritesAllowed(),
      'Write-enabled E2E tests are disabled on remote URLs unless E2E_ALLOW_WRITES=true.'
    );

    const baseUrl = getE2EBaseUrl();
    const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const volunteerName = `E2E Volunteer ${uniqueId}`;
    const volunteerEmail = `e2e-volunteer-${uniqueId}@example.test`;
    const inquiryName = `E2E Sponsor ${uniqueId}`;
    const inquiryEmail = `e2e-inquiry-${uniqueId}@example.test`;
    const inquirySubject = `[E2E-TEST] Sponsorship Inquiry ${uniqueId}`;

    // 1. Submit Volunteer registration form (respecting privacy consent & empty honeypot)
    await page.goto('/volunteer', { waitUntil: 'networkidle' });
    await page.locator('#fullName').fill(volunteerName);
    await page.locator('#email').fill(volunteerEmail);
    await page.locator('#phoneNumber').fill('+94 77 555 0101');
    await page
      .locator('#motivationStatement')
      .fill(`Synthetic E2E volunteer motivation entry ${uniqueId}.`);
    await page.locator('input[name="privacyConsent"]').check();

    // Ensure honeypot stays empty and hidden from normal tab order
    const volunteerHoneypot = page.locator('#volunteer-website');
    await expect(volunteerHoneypot).toHaveValue('');
    await expect(volunteerHoneypot).toHaveAttribute('tabindex', '-1');

    const volunteerPostPromise = page.waitForResponse(
      (res) => res.url().includes('/api/volunteer') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /Submit Volunteer Registration/i }).click();
    const volunteerPostRes = await volunteerPostPromise;
    expect(volunteerPostRes.status()).toBe(201);
    const volunteerPostJson = (await volunteerPostRes.json()) as {
      success: boolean;
      applicationId?: string;
    };
    expect(volunteerPostJson.success).toBe(true);
    expect(volunteerPostJson.applicationId).toBeTruthy();

    // 2. Submit General / Sponsorship Inquiry form (respecting empty honeypot)
    await page.goto('/contact', { waitUntil: 'networkidle' });
    await page.locator('#senderName').fill(inquiryName);
    await page.locator('#senderEmail').fill(inquiryEmail);
    await page.locator('#contactNumber').fill('+94 77 555 0102');
    await page.locator('#organizationName').fill('E2E Synthetic Community Partners');
    await page.locator('#inquiryType').selectOption('SPONSORSHIP');
    await page.locator('#subject').fill(inquirySubject);
    await page
      .locator('#messageContent')
      .fill(`Synthetic E2E sponsorship inquiry payload ${uniqueId}.`);

    const inquiryPostPromise = page.waitForResponse(
      (res) => res.url().includes('/api/inquiries') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /Submit Inquiry/i }).click();
    const inquiryPostRes = await inquiryPostPromise;
    expect(inquiryPostRes.status()).toBe(201);
    const inquiryPostJson = (await inquiryPostRes.json()) as {
      success: boolean;
      inquiryId?: string;
    };
    expect(inquiryPostJson.success).toBe(true);
    expect(inquiryPostJson.inquiryId).toBeTruthy();

    // 3. Log in once as ADMIN to inspect submissions and CSV exports
    await page.goto('/admin/login', { waitUntil: 'networkidle' });
    await page.locator('#email').fill(creds!.email);
    await page.locator('#password').fill(creds!.password);
    await page.getByRole('button', { name: /sign in/i }).click();
    await page.waitForURL((url) => url.pathname === '/admin', { timeout: 15_000 });

    // 4. Verify Volunteer submission via protected admin API
    const volListRes = await page.request.get(`${baseUrl}/api/admin/submissions/volunteers`);
    expect(volListRes.status()).toBe(200);
    const volListJson = (await volListRes.json()) as {
      success: boolean;
      data: Array<{ fullName: string; email: string }>;
    };
    expect(volListJson.success).toBe(true);
    expect(
      volListJson.data.some((v) => v.email === volunteerEmail && v.fullName === volunteerName)
    ).toBe(true);

    // 5. Verify Inquiry submission via protected admin API
    const inqListRes = await page.request.get(
      `${baseUrl}/api/admin/submissions/inquiries?type=SPONSORSHIP&limit=50`
    );
    expect(inqListRes.status()).toBe(200);
    const inqListJson = (await inqListRes.json()) as {
      success: boolean;
      data: Array<{
        inquiryId: string;
        senderName: string;
        inquiryType: string;
        subject: string;
        status: string;
      }>;
    };
    expect(inqListJson.success).toBe(true);
    expect(
      inqListJson.data.some(
        (inq) =>
          inq.inquiryId === inquiryPostJson.inquiryId &&
          inq.senderName === inquiryName &&
          inq.inquiryType === 'SPONSORSHIP' &&
          inq.subject === inquirySubject &&
          inq.status === 'NEW'
      )
    ).toBe(true);

    // 6. Verify Volunteer CSV export
    const volCsvRes = await page.request.get(`${baseUrl}/api/admin/submissions/volunteers/export`);
    expect(volCsvRes.status()).toBe(200);
    expect(volCsvRes.headers()['content-type']).toContain('text/csv');
    expect(volCsvRes.headers()['cache-control']).toContain('no-store');
    expect(volCsvRes.headers()['content-disposition']).toContain('attachment');
    const volCsvText = await volCsvRes.text();
    expect(volCsvText).toContain('Submission ID');
    expect(volCsvText).toContain('Full Name');
    expect(volCsvText).toContain('Email');
    expect(volCsvText).toContain(volunteerEmail);
    expect(volCsvText).toContain(volunteerName);

    // 7. Verify Inquiry CSV export
    const inqCsvRes = await page.request.get(`${baseUrl}/api/admin/submissions/inquiries/export`);
    expect(inqCsvRes.status()).toBe(200);
    expect(inqCsvRes.headers()['content-type']).toContain('text/csv');
    expect(inqCsvRes.headers()['cache-control']).toContain('no-store');
    expect(inqCsvRes.headers()['content-disposition']).toContain('attachment');
    const inqCsvText = await inqCsvRes.text();
    expect(inqCsvText).toContain('Inquiry ID');
    expect(inqCsvText).toContain('Sender Name');
    expect(inqCsvText).toContain('Inquiry Type');
    expect(inqCsvText).toContain(inquiryEmail);
    expect(inqCsvText).toContain(inquiryName);

    // 8. Verify Legacy CSV export endpoint defaults to volunteers and delegates inquiries
    const legacyVolCsvRes = await page.request.get(`${baseUrl}/api/admin/submissions/export`);
    expect(legacyVolCsvRes.status()).toBe(200);
    expect(await legacyVolCsvRes.text()).toContain(volunteerEmail);

    // Note: ?dataset=inquiries works cleanly. (?type=inquiries triggers a real LBW-63 bug:
    // parseInquiryFilterParams validates `type` as an InquiryType enum and returns 400.)
    const legacyInqCsvRes = await page.request.get(
      `${baseUrl}/api/admin/submissions/export?dataset=inquiries`
    );
    expect(legacyInqCsvRes.status()).toBe(200);
    expect(await legacyInqCsvRes.text()).toContain(inquiryEmail);
  });
});
