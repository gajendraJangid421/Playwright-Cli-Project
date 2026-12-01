const {
  After,
  AfterAll,
  Before,
  BeforeAll,
  Status,
  setDefaultTimeout,
} = require('@cucumber/cucumber');
const { chromium, request } = require('playwright');
const path = require('node:path');
const fs = require('node:fs/promises');
const { SauceDemoPage } = require('../pages/saucedemo.page');
const { SauceDemoApi } = require('../apis/home.api');

setDefaultTimeout(30_000);

// One browser for the whole run; each scenario gets its own isolated context.
let browser;

BeforeAll(async function () {
  browser = await chromium.launch({ headless: process.env.CI === 'true' });
});

AfterAll(async function () {
  if (browser) {
    await browser.close();
  }
});

Before(async function () {
  this.context = await browser.newContext();
  this.page = await this.context.newPage();
  this.sauceDemoPage = new SauceDemoPage(this.page, this.baseUrl);

  const requestContext = await request.newContext({ baseURL: this.baseUrl });
  this.api = new SauceDemoApi(requestContext);
});

After(async function (scenario) {
  try {
    if (scenario.result?.status === Status.FAILED && this.page) {
      const screenshot = await this.page.screenshot({ fullPage: true });

      // Show the failure screenshot inside the Cucumber HTML report.
      await this.attach(screenshot, 'image/png');

      const filename = scenario.pickle.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const screenshotPath = path.resolve(
        process.cwd(),
        'artifacts',
        'saucedemo',
        'failures',
        `${filename}.png`,
      );
      await fs.mkdir(path.dirname(screenshotPath), { recursive: true });
      await fs.writeFile(screenshotPath, screenshot);
    }
  } finally {
    try {
      if (this.api) {
        await this.api.dispose();
      }
    } finally {
      if (this.context) {
        await this.context.close();
      }
    }
  }
});