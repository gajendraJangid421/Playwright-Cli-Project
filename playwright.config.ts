import { defineConfig, devices } from '@playwright/test';

// CI runs chromium only (one failure = one triage alert).
// Locally, or with ALL_BROWSERS=true, all three engines run.
const allBrowsers = process.env.ALL_BROWSERS === 'true' || !process.env.CI;

const projects = [
  { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ...(allBrowsers
    ? [
        { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
        { name: 'webkit', use: { ...devices['Desktop Safari'] } },
      ]
    : []),
];

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'results.json' }]],
  use: {
    baseURL: process.env.SAUCEDEMO_BASE_URL ?? 'https://www.saucedemo.com',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects,
});