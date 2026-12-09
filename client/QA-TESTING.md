# CampusFind Playwright QA

This suite is separate from the original Playwright demo files. It targets the real CampusFind application and starts a disposable test API backed by MongoMemoryServer.

## Safety

- The E2E API starts a fresh in-memory database.
- It overrides MONGODB_URI before importing application configuration.
- It does not read or use the production Atlas URI.
- E2E tests use local Vite and the isolated test API.
- Stop any manually started API process on port 5000 before testing. The config deliberately does not reuse an API process.

## Install Playwright

From the client directory:

```bash
npm install --no-save --package-lock=false @playwright/test@1.65.1
npx playwright install chromium
```

For a committed developer dependency, run npm install --save-dev @playwright/test@1.65.1 and commit the resulting package.json and package-lock.json changes.

## Run the CampusFind suite

```bash
npx playwright test --config=playwright.qa.config.js
```

The config starts the in-memory API on port 5000 and Vite on port 5173.

Run Playwright UI Mode in Codespaces:

```bash
npx playwright test --config=playwright.qa.config.js --ui --ui-host=0.0.0.0
```

Open the forwarded port shown by Codespaces; do not browse to 0.0.0.0 directly.

## Reports

The suite creates:
- playwright-report/index.html — interactive HTML report.
- test-results/results.json — machine-readable results.
- test-results/CAMPUSFIND-TEST-REPORT.md — generated QA report.
- test-results/evidence/ — screenshots of actual CampusFind pages.
- test-results/artifacts/ — failure screenshots, traces and videos.

Generate or regenerate the Markdown report after a run:

```bash
node scripts/generate-test-report.mjs
```

GitHub Actions installs the pinned Playwright runner in its temporary CI environment and uploads reports as a workflow artifact.
