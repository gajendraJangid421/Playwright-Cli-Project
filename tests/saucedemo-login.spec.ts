import { test, expect } from '@playwright/test';

const USER = process.env.SAUCEDEMO_USERNAME ?? 'standard_user';
const PASS = process.env.SAUCEDEMO_PASSWORD ?? 'secret_sauce';

test.describe('SauceDemo login', () => {
  test('standard user can log in', async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-test="username"]').fill(USER);
    await page.locator('[data-test="password"]').fill(PASS);
    await page.locator('[data-test="login-button"]').click();

    await expect(page).toHaveURL(/inventory\.html/);
    await expect(page.locator('[data-test="title"]')).toHaveText('Products');
  });

  test('locked out user sees an error', async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-test="username"]').fill('locked_out_user');
    await page.locator('[data-test="password"]').fill(PASS);
    await page.locator('[data-test="login-button"]').click();

    await expect(page.locator('[data-test="error"]')).toContainText('locked out');
  });
});