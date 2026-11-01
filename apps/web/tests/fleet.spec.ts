import { test, expect } from '@playwright/test';

test.describe('Cluster Fleet Telemetry & Worker Health', () => {
  test('displays real-time worker fleet nodes and PostgreSQL audit trail', async ({ page }) => {
    await page.goto('/fleet');

    // Verify Telemetry Hero Banner
    await expect(page.getByText('Distributed Cluster Telemetry')).toBeVisible();
    await expect(page.getByRole('heading', { name: /Transcode Fleet Nodes & Worker Heartbeats/i })).toBeVisible();

    // Verify node stats
    await expect(page.getByText('Active Nodes')).toBeVisible();
    await expect(page.getByText('Uptime', { exact: true })).toBeVisible();

    // Verify Worker Nodes cards
    await expect(page.getByRole('heading', { name: /Worker Fleet Health & Heartbeats/i })).toBeVisible();
    const onlineBadges = page.locator('span:has-text("Online")');
    await expect(onlineBadges.first()).toBeVisible();

    // Verify Job Audit Trail card
    await expect(page.getByRole('heading', { name: /Job Audit Trail/i })).toBeVisible();
  });
});
