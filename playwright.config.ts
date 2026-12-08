import { defineConfig, devices } from '@playwright/test';

const CI = Boolean(process.env['CI']);
// E2E_PORT lets parallel runs (tools/evals) each serve their own build.
const PORT = Number(process.env['E2E_PORT'] ?? 4173);

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: CI,
  // One retry in CI, and a test that only passes on retry fails the run:
  // a flaky signal is worthless to an agent, so it must be fixed, not ignored.
  retries: CI ? 1 : 0,
  failOnFlakyTests: CI,
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // `verify` builds in an earlier phase and sets E2E_SKIP_BUILD=1.
    command: `${process.env['E2E_SKIP_BUILD'] ? '' : 'vite build --logLevel warn && '}vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !CI,
  },
});
