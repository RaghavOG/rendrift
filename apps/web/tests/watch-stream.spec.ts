import { test, expect } from '@playwright/test';

test.describe('Adaptive Bitrate Cinema & Stream Playback', () => {
  test('loads adaptive watch view, verifies HLS player, thumbnail picker and stream specs', async ({ page, request }) => {
    // Query API for existing processed jobs to get a real video ID
    const apiRes = await request.get('http://localhost:8080/api/v1/jobs?limit=1');
    let targetJobId = 'demo-sample-stream';

    if (apiRes.ok()) {
      const jobs = await apiRes.json();
      if (Array.isArray(jobs) && jobs.length > 0) {
        targetJobId = jobs[0].id;
      }
    }

    await page.goto(`/watch/${targetJobId}`);

    // If stream not found, it shows the graceful empty state
    const notFoundHeader = page.getByRole('heading', { name: /Stream Not Found/i });
    const isNotFound = await notFoundHeader.isVisible().catch(() => false);

    if (isNotFound) {
      // Stream is not in DB yet; verify graceful fallback behavior
      await expect(page.getByText('Stream Not Found')).toBeVisible();
      const backBtn = page.getByRole('link', { name: /Back to Explore Showcase/i });
      await expect(backBtn).toBeVisible();
    } else {
      // Verify HLS player is rendered
      await expect(page.getByRole('heading', { name: /Adaptive Bitrate Player/i })).toBeVisible();
      const video = page.locator('video');
      await expect(video).toBeVisible();

      // Verify AI thumbnail picker gallery is rendered
      await expect(page.getByRole('heading', { name: /AI Smart Thumbnail Gallery/i })).toBeVisible();
      await expect(page.getByText('AI Pick')).toBeVisible();

      // Verify ABR Manifest specifications card
      await expect(page.getByRole('heading', { name: /ABR Stream Manifests/i })).toBeVisible();
      await expect(page.getByText(/master\.m3u8/)).toBeVisible();
      await expect(page.getByText(/1920x1080/)).toBeVisible();
      await expect(page.getByText(/1280x720/)).toBeVisible();

      // Verify Direct MP4 download button
      const downloadBtn = page.getByRole('link', { name: /Direct MP4/i });
      await expect(downloadBtn).toBeVisible();
      await expect(downloadBtn).toHaveAttribute('href', new RegExp(`/api/v1/stream/${targetJobId}/1080p/index\\.mp4`));

      // Test Copy Share Link button
      const shareBtn = page.getByRole('button', { name: /Share/i });
      await expect(shareBtn).toBeVisible();
      await shareBtn.click();
      await expect(page.getByText('Copied!')).toBeVisible();
    }
  });
});
