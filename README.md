# Failure Triage with Playwright Cli and n8n with Gemini

A browser test automation and CI observability project. It runs Playwright and Cucumber tests against SauceDemo, saves failure reports and screenshots, and can use n8n, Gemini, and Slack to summarize failures automatically. The application under test is the public SauceDemo demo site; this repository is the test and triage system, not a storefront to deploy.

## Demo

[Watch the project demo](./docs/videos/demo.mp4)

## Project overview

The test suite demonstrates two complementary styles:

- **Playwright Test (TypeScript):** login succeeds for the standard user, and a locked-out user receives the expected error. Runs Chromium, Firefox, and WebKit locally; CI uses Chromium to keep the feedback loop focused.
- **Cucumber BDD (JavaScript):** readable feature scenarios cover checkout, locked-out login, invalid credentials, and a deliberately failing `@broken` scenario for exercising the alert pipeline. A page object holds browser interactions, and an API helper checks site availability before each scenario.
- **Failure evidence:** Playwright JSON/HTML reports, Cucumber JSON/HTML reports, failure screenshots, and scenario screenshots are collected as GitHub Actions artifacts. Generated reports and screenshots are ignored by Git.
- **Optional AI triage:** after a failed CI run, n8n downloads the reports from the run's `triage-data` artifact, extracts failures, asks Gemini for a classification, and posts a summary to Slack.

```mermaid
flowchart LR
  A[GitHub Actions] --> B[Playwright Test + Cucumber]
  B --> C{Any suite failed?}
  C -->|No| D[Keep reports as artifacts]
  C -->|Yes, triage configured| E[n8n webhook]
  E --> F[Download GitHub artifact]
  F --> G[Parse test failures]
  G --> H[Gemini classification]
  H --> I[Slack alert]
```

The classifier returns one of `real_bug`, `flaky_test`, `environment_issue`, `outdated_locator`, `config_issue`, or `test_bug`, alongside a confidence score, likely cause, suggested fix, and severity. Treat this as a triage hint, not a definitive diagnosis.

## Repository map

| Path | Purpose |
|---|---|
| `tests/saucedemo-login.spec.ts` | Playwright login checks |
| `playwright.config.ts` | Browser projects, reports, retries, base URL, and local `.env` loading |
| `features/saucedemo.feature` | Cucumber scenarios, including the opt-in intentional failure |
| `step-definitions/` | Maps feature steps to page-object actions |
| `pages/saucedemo.page.js` | Reusable SauceDemo UI actions and assertions |
| `apis/home.api.js` | Homepage availability smoke check |
| `support/` | Cucumber World and browser/API lifecycle hooks |
| `n8n-workflows/failure_triage.json` | Exported n8n workflow to import |
| `docker-compose.yml` | Optional self-hosted n8n and containerized Cucumber runner |
| `.github/workflows/playwright.yml` | CI, scheduled/manual runs, artifact publishing, and failure notification |
| `specs/saucedemo.plan.md` | Human-readable scenario plan |

## Requirements

- Node.js 24 (the Cucumber dependency requires Node 20, 22, or 24+; the CI workflow uses 24)
- npm
- Docker Compose only if running n8n or the optional containerized test runner

## Run locally

From the repository root in PowerShell:

```powershell
Copy-Item .env.example .env
npm ci
npx playwright install
npm test
npm run test:bdd
```

`npm test` runs the Playwright suite. Locally it uses all three browser engines; set `CI=true` to limit the run to Chromium. `npm run test:bdd` runs the normal Cucumber scenarios and creates Cucumber reports. The `.env` file is optional with the demo defaults, is ignored by Git, and can override `SAUCEDEMO_USERNAME`, `SAUCEDEMO_PASSWORD`, and `SAUCEDEMO_BASE_URL`. On Linux CI machines, install browser system dependencies with `npx playwright install --with-deps`.

To run only the deliberately failing scenario and generate a failure report:

```powershell
npm run test:bdd:broken
```

This command is expected to exit with a failure; it is intended to test reporting and notification, not as part of the normal passing suite.

The optional Compose test runner executes the normal Cucumber suite in the matching Playwright container:

```powershell
docker compose --profile tests run --rm tests
```

Docker Compose validates the n8n service settings even when only the `tests` profile is selected, so set `N8N_VERSION` and `N8N_ENCRYPTION_KEY` in `.env` before using this command. For test-only work without Docker, the npm commands above do not require those n8n settings.

## Set up the n8n triage service

The test suite and GitHub Actions can run without n8n. To enable triage:

![n8n failure-triage workflow](./docs/images/n8n-failure-triage.png)

1. Copy `.env.example` to `.env`. Set `N8N_VERSION` to an exact n8n image version and generate a persistent encryption key, for example with `openssl rand -hex 24`. Keep the same key across restarts; stored n8n credentials depend on it.
2. Start n8n locally with `docker compose up -d n8n`, then open `http://localhost:5678`.
3. Import [`n8n-workflows/failure_triage.json`](./n8n-workflows/failure_triage.json). In n8n, configure the webhook Header Auth credential (`x-webhook-token`), a GitHub token scoped to Actions read access for this repository, a Gemini API key, and a Slack credential/channel. Invite the Slack app to the destination channel.
4. To expose local n8n with a temporary Cloudflare Quick Tunnel, open a **separate terminal** and run:

   ```powershell
   cloudflared tunnel --url http://localhost:5678
   ```

   Keep this command running. Copy the HTTPS URL it prints (for example, `https://example.trycloudflare.com`), set `WEBHOOK_URL=https://example.trycloudflare.com/` in `.env`, then apply the setting with `docker compose up -d n8n`.
5. Activate the workflow and copy its **production** webhook URL.
6. Add repository Actions secrets `N8N_WEBHOOK_URL` (the production webhook URL) and `N8N_WEBHOOK_TOKEN` (the matching Header Auth value). The workflow skips notification if either secret is missing, and successful test runs never call the webhook.
7. Optionally add Actions secret values `SAUCEDEMO_USERNAME` and `SAUCEDEMO_PASSWORD`, or the Actions variable `SAUCEDEMO_BASE_URL`, if you use a non-default test environment.

For an HTTPS deployment, set `N8N_SECURE_COOKIE=true` and configure the proxy/tunnel with TLS and the correct external webhook URL. The Compose service binds its editor port to localhost; keep it behind a trusted reverse proxy rather than exposing the editor port directly. Use a fixed n8n image version and persistent storage for credentials.

Cloudflare Quick Tunnels are temporary: the URL changes when the tunnel stops, so update `WEBHOOK_URL` and `N8N_WEBHOOK_URL` when you start a new one. Use a named tunnel or hosted n8n for a stable deployment.

## GitHub Actions behavior

The workflow runs on pushes and pull requests targeting `main` or `master`, on its daily schedule, and on a manual `workflow_dispatch`. It installs dependencies, runs both test suites, and uploads reports even when tests fail. `RUN_BROKEN_TESTS` is a repository Actions variable: set it to `true` to replace the normal BDD run with the intentional failing scenario and verify end-to-end triage. The job should fail in that test mode; reset the variable to `false` or remove it afterward.

The workflow sends failure metadata to n8n only when a suite fails and both notification secrets are configured. The reports remain available as workflow artifacts if triage is not configured or is skipped (for example, on pull requests from forks, where repository secrets are unavailable).

## Resume-ready project entry

**Playwright CI Failure Triage | TypeScript, Playwright, Cucumber, GitHub Actions, Docker, n8n, Gemini, Slack**

- Built cross-browser UI automation and BDD coverage for authentication and checkout, with reusable page objects, API smoke checks, and captured failure evidence.
- Automated CI report publishing and an optional AI-assisted failure-triage pipeline that classifies Playwright/Cucumber failures and sends actionable summaries to Slack.
- Containerized the local n8n service and test runner; documented secure configuration and repeatable local/CI workflows.

## Limitations

- Classification is based primarily on error text, so categories and suggested fixes can be wrong; verify against the run logs.
- Repeated failures are not deduplicated and can generate repeated alerts.
- The triage workflow requires GitHub, Gemini, Slack, and a publicly reachable n8n webhook; these services and credentials are intentionally not provisioned by this repository.
- SauceDemo is an external demo site, so availability or behavior changes can affect tests.