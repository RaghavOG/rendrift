import { test, expect } from '@playwright/test';

test.describe('Public Video Feed & Showcase Discovery', () => {
  test('renders homepage showcase with Cursor editorial styling', async ({ page }) => {
    await page.goto('/');

    // Check editorial banner headline
    const headline = page.locator('h1');
    await expect(headline).toContainText('High-fidelity video streams');

    // Check brand elements in navigation
    await expect(page.getByRole('banner').getByText('Rendrift')).toBeVisible();
    await expect(page.getByRole('banner').getByText('Cloud', { exact: true })).toBeVisible();

    // Verify search bar and filter controls exist
    const searchInput = page.getByPlaceholder('Search videos or creators...');
    await expect(searchInput).toBeVisible();

    const allFilter = page.getByRole('button', { name: 'All Tiers' });
    const fhdFilter = page.getByRole('button', { name: '1080p' });
    const hdFilter = page.getByRole('button', { name: '720p' });
    await expect(allFilter).toBeVisible();
    await expect(fhdFilter).toBeVisible();
    await expect(hdFilter).toBeVisible();
  });

  test('filters video showcase by search query and tier', async ({ page }) => {
    await page.goto('/explore');

    const searchInput = page.getByPlaceholder('Search videos or creators...');
    await searchInput.fill('NonExistentVideoQuery12345XYZ');

    // Verify empty state is displayed gracefully
    await expect(page.getByText('No public videos found')).toBeVisible();

    // Clear search query
    await searchInput.clear();

    // Click 1080p filter
    const fhdFilter = page.getByRole('button', { name: '1080p' });
    await fhdFilter.click();
    await expect(fhdFilter).toHaveClass(/bg-ink/);
  });

  test('navigates from showcase feed to dynamic watch cinema', async ({ page }) => {
    await page.goto('/explore');

    // Check if any video cards exist
    const videoCards = page.locator('div.group.bg-surface-card');
    const count = await videoCards.count();

    if (count > 0) {
      const firstCard = videoCards.first();
      await firstCard.click();

      // Expect navigation to /watch/[id]
      await expect(page).toHaveURL(/\/watch\/[a-zA-Z0-9-]+/);
      await expect(page.getByRole('heading', { name: /Adaptive Bitrate Player/i })).toBeVisible();
    } else {
      // If no videos yet, clicking "Upload First Video" should direct to studio / login
      const uploadBtn = page.getByRole('button', { name: /Upload First Video|Studio Ingest Pipeline/i });
      await uploadBtn.first().click();
      await expect(page).toHaveURL(/\/(studio|login)/);
    }
  });
});
