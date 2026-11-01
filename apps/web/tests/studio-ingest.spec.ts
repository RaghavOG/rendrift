import { test, expect } from '@playwright/test';
import path from 'path';

test.describe('Studio Ingest & Video Transcode Pipeline (Actual Data)', () => {
  test.beforeEach(async ({ page }) => {
    // Authenticate with 1-click demo account
    await page.goto('/login');
    const demoButton = page.getByRole('button', { name: /1-Click Demo Account/i });
    await demoButton.click();
    await expect(page).toHaveURL('/studio');
  });

  test('uploads actual MP4 video file and initializes distributed DAG state machine', async ({ page }) => {
    // Locate the hidden file input
    const fileInput = page.locator('input[type="file"]');
    const sampleVideoPath = path.resolve(__dirname, 'fixtures/test_sample.mp4');

    // Attach actual MP4 video fixture
    await fileInput.setInputFiles(sampleVideoPath);

    // Verify selected file name and format size display
    await expect(page.getByText('test_sample.mp4')).toBeVisible();

    // Verify and customize the video title
    const titleInput = page.getByPlaceholder('Descriptive video title...');
    await expect(titleInput).toBeVisible();
    await titleInput.fill('Playwright Automated E2E Stream');

    // Change queue priority to VIP
    const prioritySelect = page.locator('select');
    await prioritySelect.selectOption('1');

    // Submit upload pipeline
    const submitBtn = page.getByRole('button', { name: /Start Processing Pipeline/i });
    await expect(submitBtn).toBeEnabled();
    await submitBtn.click();

    // Verify Task DAG Monitor receives real Job ID
    const jobIdElement = page.locator('span.select-all');
    await expect(jobIdElement).toBeVisible({ timeout: 20000 });
    const jobIdText = await jobIdElement.textContent();
    expect(jobIdText?.trim().length).toBeGreaterThan(10);

    // Verify all 6 DAG subtasks are rendered
    await expect(page.getByText('Transcode 1080p (FHD)')).toBeVisible();
    await expect(page.getByText('Transcode 720p (HD)')).toBeVisible();
    await expect(page.getByText('Transcode 480p (SD)')).toBeVisible();
    await expect(page.getByText('Transcode 360p (Mobile)')).toBeVisible();
    await expect(page.getByText('AI Smart Thumbnail Gallery')).toBeVisible();
    await expect(page.getByText('HLS Master Packager (Fan-in)')).toBeVisible();

    // Verify Job Audit Trail registers the new job
    const auditCard = page.locator('div.bg-surface-card').filter({ hasText: /Job Audit Trail/i });
    await expect(auditCard).toBeVisible();
  });
});
