import { test, expect } from '@playwright/test';

test.describe('Authentication & Edge Middleware Security', () => {
  test('redirects unauthenticated users from /studio to /login', async ({ page }) => {
    await page.goto('/studio');
    await expect(page).toHaveURL(/\/login\?redirect=%2Fstudio/);
    await expect(page.locator('h1')).toContainText('Sign in to Rendrift');
  });

  test('handles URL aliases /signin and /signup correctly', async ({ page }) => {
    await page.goto('/signin');
    await expect(page).toHaveURL('/login');

    await page.goto('/signup');
    await expect(page).toHaveURL('/register');
  });

  test('completes 1-click demo login and unlocks protected studio route', async ({ page }) => {
    await page.goto('/login');

    // Click 1-Click Demo Account button
    const demoButton = page.getByRole('button', { name: /1-Click Demo Account/i });
    await expect(demoButton).toBeVisible();
    await demoButton.click();

    // Verify redirect to studio
    await expect(page).toHaveURL('/studio');
    await expect(page.getByRole('heading', { name: /Ingest Source Video/i })).toBeVisible();

    // Verify creator attribution in top navbar
    await expect(page.getByRole('banner').getByText('Alex Rivers')).toBeVisible();

    // Verify cookie rendrift_token exists
    const cookies = await page.context().cookies();
    const tokenCookie = cookies.find((c) => c.name === 'rendrift_token');
    expect(tokenCookie).toBeDefined();
    expect(tokenCookie?.value.length).toBeGreaterThan(20);
  });

  test('authenticates with manual email and password credentials', async ({ page }) => {
    await page.goto('/login');

    // Fill credentials form
    await page.fill('input[type="email"]', 'demo@rendrift.io');
    await page.fill('input[type="password"]', 'password123');
    await page.click('button[type="submit"]:has-text("Sign In")');

    // Verify successful login navigation
    await expect(page).toHaveURL('/studio');
    await expect(page.getByRole('banner').getByText('Alex Rivers')).toBeVisible();
  });

  test('logs out and revokes access to protected routes', async ({ page }) => {
    // Start logged in
    await page.goto('/login');
    await page.getByRole('button', { name: /1-Click Demo Account/i }).click();
    await expect(page).toHaveURL('/studio');

    // Click sign out button in Navbar
    const signOutBtn = page.locator('button[title="Sign Out"]');
    await expect(signOutBtn).toBeVisible();
    await signOutBtn.click();

    // Navigate to studio again and verify edge middleware redirects
    await page.goto('/studio');
    await expect(page).toHaveURL(/\/login\?redirect=%2Fstudio/);
  });
});
