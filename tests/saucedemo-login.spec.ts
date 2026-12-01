import { test, expect } from '@playwright/test';

const ENV = (globalThis as typeof globalThis & {
  process?: { env?: Record<string, string | undefined> };
}).process?.env ?? {};
const USER = ENV.SAUCEDEMO_USERNAME ?? 'standard_user';
const PASS = ENV.SAUCEDEMO_PASSWORD ?? 'secret_sauce';

test.describe('SauceDemo login', () => {
  test('standard user can log in', async ({ page }) => {
    await page.goto('https://www.saucedemo.com/');
    await page.locator('[data-test="username"]').fill(USER);
    await page.locator('[data-test="password"]').fill(PASS);
    await page.locator('[data-test="login-button"]').click();

    await expect(page).toHaveURL(/inventory\.html/);
    await expect(page.locator('[data-test="title"]')).toHaveText('Products');
  });

  test('locked out user sees an error', async ({ page }) => {
    await page.goto('https://www.saucedemo.com/');
    await page.locator('[data-test="username"]').fill('locked_out_user');
    await page.locator('[data-test="password"]').fill(PASS);
    await page.locator('[data-test="login-button"]').click();

    await expect(page.locator('[data-test="error"]')).toContainText('locked out');
  });
});