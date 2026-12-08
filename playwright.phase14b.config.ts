import { defineConfig, devices } from '@playwright/test';

// Phase 14B runs the existing Phase 13E-13H reliability suites against the
// live Cloudflare Pages deployment. The specs read these variables to target
// the live origin instead of the local CSP server.
const LIVE = process.env.PRISMEX_PHASE14B_URL ?? 'https://prismex.pages.dev';
process.env.PRISMEX_PHASE13E_URL = LIVE;
process.env.PRISMEX_PHASE13F_URL = LIVE;
process.env.PRISMEX_PHASE13G_URL = LIVE;
process.env.PRISMEX_PHASE13H_URL = LIVE;

export default defineConfig({
  testDir: './e2e',
  testMatch:
    /(phase13e.*|phase13f.*|phase13g.*|phase13h.*|prismex|phase14b-production)\.spec\.ts/,
  timeout: 240_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  use: {
    baseURL: LIVE,
    headless: true,
    acceptDownloads: true,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
